import {
  parsePobBuild,
  summarizePobItem,
  commonPresetTitles
} from './pob-parser.js';
import { parseSolvedExileBuild } from './solvedexile-parser.js';

const STORAGE_KEY = 'nyxih.pobBuilds.v1';
const SELECTED_KEY = 'nyxih.pobBuilds.selected';
const MAX_BUILDS = 30;

const STAT_FIELDS = [
  { key: 'Life', label: 'Life', tone: 'life' },
  { key: 'EnergyShield', label: 'Energy shield', tone: 'es' },
  { key: 'EffectiveHP', label: 'Effective HP', tone: 'life' },
  { key: 'Armour', label: 'Armour' },
  { key: 'Evasion', label: 'Evasion' },
  { key: 'Mana', label: 'Mana' },
  { key: 'Spirit', label: 'Spirit' },
  { key: 'TotalDPS', label: 'Total DPS', tone: 'dps' },
  { key: 'FullDPS', label: 'Full DPS', tone: 'dps' },
  { key: 'CombinedDPS', label: 'Combined DPS', tone: 'dps' },
  { key: 'FireResist', label: 'Fire res', unit: '%', tone: 'res' },
  { key: 'ColdResist', label: 'Cold res', unit: '%', tone: 'res' },
  { key: 'LightningResist', label: 'Lightning res', unit: '%', tone: 'res' },
  { key: 'ChaosResist', label: 'Chaos res', unit: '%', tone: 'res' }
];

const state = {
  builds: [],
  selectedId: null,
  tab: 'items',
  itemSetId: null,
  skillSetId: null,
  treeSpecId: null,
  menu: null,
  tradeBusy: false,
  toastTimer: null
};

function byId(id) {
  return document.getElementById(id);
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function uid() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `build-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function isBuildEntry(entry) {
  return (
    entry &&
    typeof entry.id === 'string' &&
    typeof entry.name === 'string' &&
    entry.data &&
    Array.isArray(entry.data.itemSets) &&
    Array.isArray(entry.data.skillSets) &&
    Array.isArray(entry.data.treeSpecs)
  );
}

function loadBuilds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    state.builds = Array.isArray(parsed) ? parsed.filter(isBuildEntry).slice(0, MAX_BUILDS) : [];
  } catch {
    state.builds = [];
  }
  try {
    state.selectedId = localStorage.getItem(SELECTED_KEY) || state.builds[0]?.id || null;
  } catch {
    state.selectedId = state.builds[0]?.id || null;
  }
  if (!state.builds.some((build) => build.id === state.selectedId)) {
    state.selectedId = state.builds[0]?.id || null;
  }
}

function persistBuilds() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.builds));
    return true;
  } catch {
    return false;
  }
}

function persistSelected() {
  try {
    if (state.selectedId) localStorage.setItem(SELECTED_KEY, state.selectedId);
  } catch {
    /* selection is a convenience, not required for saving */
  }
}

function selectedBuild() {
  return state.builds.find((build) => build.id === state.selectedId) || null;
}

function gameLabel(game) {
  return game === 'poe1' ? 'Path of Exile 1' : 'Path of Exile 2';
}

function shortDate(value) {
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function sourceOpenLabel(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === 'pobb.in' || host.endsWith('.pobb.in')) return 'Open on pobb.in';
    if (host.endsWith('solvedexile.com')) return 'Open on SolvedExile';
  } catch {
    /* fall through */
  }
  return 'Open source';
}

function defaultBuildName(data) {
  const className = data.build?.className || 'Imported';
  const skillSet =
    data.skillSets.find((set) => set.id === data.activeSkillSetId) || data.skillSets[0];
  const mainIndex = Math.max(1, Number(data.build?.mainSocketGroup) || 1) - 1;
  const group =
    skillSet?.groups[mainIndex] ||
    skillSet?.groups.find((entry) => entry.enabled) ||
    skillSet?.groups[0];
  const gem = group?.gems.find((entry) => !entry.support && entry.enabled) || group?.gems[0];
  return gem ? `${className} · ${gem.name}` : `${className} build`;
}

function resetPresetState(data) {
  state.tab = 'items';
  state.itemSetId = data?.activeItemSetId || null;
  state.skillSetId = data?.activeSkillSetId || null;
  state.treeSpecId = data?.activeTreeSpecId || null;
  ensureSelections(data);
}

function ensureSelections(data) {
  if (!data) return;
  if (!data.itemSets.some((set) => set.id === state.itemSetId)) {
    state.itemSetId =
      data.activeItemSetId && data.itemSets.some((set) => set.id === data.activeItemSetId)
        ? data.activeItemSetId
        : data.itemSets[0]?.id || null;
  }
  if (!data.skillSets.some((set) => set.id === state.skillSetId)) {
    state.skillSetId =
      data.activeSkillSetId && data.skillSets.some((set) => set.id === data.activeSkillSetId)
        ? data.activeSkillSetId
        : data.skillSets[0]?.id || null;
  }
  if (!data.treeSpecs.some((set) => set.id === state.treeSpecId)) {
    state.treeSpecId =
      data.activeTreeSpecId && data.treeSpecs.some((set) => set.id === data.activeTreeSpecId)
        ? data.activeTreeSpecId
        : data.treeSpecs[0]?.id || null;
  }
}

function currentItemSet(data) {
  return data.itemSets.find((set) => set.id === state.itemSetId) || data.itemSets[0] || null;
}

function currentSkillSet(data) {
  return data.skillSets.find((set) => set.id === state.skillSetId) || data.skillSets[0] || null;
}

function currentTreeSpec(data) {
  return data.treeSpecs.find((set) => set.id === state.treeSpecId) || data.treeSpecs[0] || null;
}

function isActiveCombination(data) {
  return (
    state.itemSetId === data.activeItemSetId &&
    state.skillSetId === data.activeSkillSetId &&
    state.treeSpecId === data.activeTreeSpecId
  );
}

function formatStat(value, unit) {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  let formatted;
  try {
    formatted = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(numeric);
  } catch {
    formatted = Math.round(numeric).toLocaleString();
  }
  return unit === '%' ? `${formatted}%` : formatted;
}

function statChips(data) {
  const stats = data.build?.stats || {};
  const present = STAT_FIELDS.filter(
    (field) =>
      Object.prototype.hasOwnProperty.call(stats, field.key) &&
      stats[field.key] !== null &&
      stats[field.key] !== undefined &&
      Number.isFinite(Number(stats[field.key]))
  );
  if (!present.length) {
    return '<div class="pb-stat-note">This PoB export does not include cached sidebar stats.</div>';
  }
  return `<div class="pb-stats" aria-label="Cached Path of Building sidebar stats">
    ${present
      .map(
        (field) => `<div class="pb-stat${field.tone ? ` is-${field.tone}` : ''}">
          <span class="pb-stat-label">${esc(field.label)}</span>
          <span class="pb-stat-value">${esc(formatStat(stats[field.key], field.unit))}</span>
        </div>`
      )
      .join('')}
  </div>`;
}

function selectHtml(label, attribute, items, selectedId, disabled, placeholder = '') {
  const options = [];
  if (placeholder) {
    options.push(`<option value=""${selectedId ? '' : ' selected'}>${esc(placeholder)}</option>`);
  }
  for (const item of items) {
    options.push(
      `<option value="${esc(item.id)}"${item.id === selectedId ? ' selected' : ''}>${esc(item.title)}</option>`
    );
  }
  return `<label class="pb-select-field${attribute === 'data-common-preset' ? ' is-preset' : ' is-small'}">
    <span>${esc(label)}</span>
    <select class="pb-select" ${attribute}${disabled ? ' disabled' : ''} aria-label="${esc(label)}">
      ${options.join('')}
    </select>
  </label>`;
}

function commonSelectHtml(titles, selectedTitle) {
  return `<label class="pb-select-field is-preset">
    <span>Preset</span>
    <select class="pb-select" data-common-preset aria-label="Build preset">
      <option value=""${selectedTitle ? '' : ' selected'}>${selectedTitle ? 'Custom combination' : 'Choose a preset'}</option>
      ${titles
        .map(
          (title) =>
            `<option value="${esc(title)}"${title === selectedTitle ? ' selected' : ''}>${esc(title)}</option>`
        )
        .join('')}
    </select>
  </label>`;
}

function renderPresets(data) {
  const items = data.itemSets;
  const skills = data.skillSets;
  const trees = data.treeSpecs;
  const common = commonPresetTitles(data);
  const item = currentItemSet(data);
  const skill = currentSkillSet(data);
  const tree = currentTreeSpec(data);
  const sharedTitle =
    item && skill && tree && item.title === skill.title && skill.title === tree.title
      ? item.title
      : '';
  const selectedCommon = common.includes(sharedTitle) ? sharedTitle : '';
  return `<section class="pb-presets" aria-label="Build presets">
    ${common.length ? commonSelectHtml(common, selectedCommon) : ''}
    ${selectHtml('Items', 'data-item-set', items, state.itemSetId, items.length <= 1)}
    ${selectHtml('Tree', 'data-tree-spec', trees, state.treeSpecId, trees.length <= 1)}
    ${selectHtml('Skills', 'data-skill-set', skills, state.skillSetId, skills.length <= 1)}
  </section>`;
}

function buildHeader(build) {
  const data = build.data;
  const cls = data.build?.className || 'Unknown class';
  const ascend =
    data.build?.ascendClassName && data.build.ascendClassName !== 'None'
      ? ` · ${data.build.ascendClassName}`
      : '';
  const level = data.build?.level ? `Level ${data.build.level}` : '';
  const sourceButtons = [];
  if (build.rawInput) {
    const isLink = /^https:\/\//i.test(build.rawInput);
    sourceButtons.push(
      `<button class="pb-btn" type="button" data-copy-source>${isLink ? 'Copy link' : 'Copy build code'}</button>`
    );
  }
  if (build.url) {
    sourceButtons.push(
      `<button class="pb-btn" type="button" data-open-source>${esc(sourceOpenLabel(build.url))}</button>`
    );
  }
  return `<header class="pb-build-head">
    <div class="pb-build-head-main">
      <h2 class="pb-build-title">${esc(build.name)}</h2>
      <div class="pb-build-sub">
        <span class="pb-pill${data.game === 'poe2' ? ' is-poe2' : ''}">${esc(gameLabel(data.game))}</span>
        <span>${esc(cls)}${esc(ascend)}</span>
        ${level ? `<span>${esc(level)}</span>` : ''}
        ${build.importedAt ? `<span>Imported ${esc(shortDate(build.importedAt))}</span>` : ''}
      </div>
    </div>
    <div class="pb-head-actions">${sourceButtons.join('')}</div>
  </header>`;
}

function slotsWithIndex(slots) {
  return slots.map((slot, index) => ({ ...slot, index, summary: summarizePobItem(slot.raw) }));
}

function slotGroup(name) {
  if (/jewel/i.test(name)) return 'Jewels';
  if (/flask|charm/i.test(name)) return 'Flasks & charms';
  return 'Equipment';
}

function itemTradeButton(index) {
  return `<button class="pb-card-trade" type="button" data-trade-item="${index}" title="Search this item on Trade">Trade</button>`;
}

function renderItems(data) {
  const set = currentItemSet(data);
  const slots = slotsWithIndex(set?.slots || []);
  if (!slots.length) return '<div class="pb-empty-note">This item preset has no gear.</div>';
  const groups = new Map();
  for (const slot of slots) {
    const name = slotGroup(slot.name);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(slot);
  }
  return [...groups.entries()]
    .map(
      ([name, groupSlots]) => `<h3 class="pb-section-title">${esc(name)} <span class="pb-badge">${groupSlots.length}</span></h3>
      <div class="pb-item-grid">
        ${groupSlots
          .map((slot) => {
            const summary = slot.summary;
            return `<article class="pb-item-card rarity-${esc(summary.rarity)}" data-slot-index="${slot.index}" title="Right-click to search this item on Trade">
              <span class="pb-item-slot">${esc(slot.name)}</span>
              ${itemTradeButton(slot.index)}
              <div class="pb-item-name">${esc(summary.name)}</div>
              <div class="pb-item-base">${esc(summary.baseType !== summary.name ? summary.baseType : '')}</div>
            </article>`;
          })
          .join('')}
      </div>`
    )
    .join('');
}

function gemClipboardText(gem) {
  const lines = [
    `Item Class: ${gem.support ? 'Support Gems' : 'Skill Gems'}`,
    'Rarity: Gem',
    gem.name,
    '--------',
    `Level: ${gem.level}`,
    `Quality: ${gem.quality}`
  ];
  if (gem.corrupted) lines.push('--------', 'Corrupted');
  return lines.join('\n');
}

function renderGems(data) {
  const set = currentSkillSet(data);
  const groups = set?.groups || [];
  if (!groups.length) return '<div class="pb-empty-note">This skill preset has no gems.</div>';
  return `<div class="pb-gem-groups">${groups
    .map((group, groupIndex) => {
      const main =
        set.id === data.activeSkillSetId &&
        Number(data.build?.mainSocketGroup) === groupIndex + 1;
      return `<section class="pb-gem-group${group.enabled ? '' : ' is-disabled'}">
        <div class="pb-gem-group-head">
          <span class="pb-gem-group-label">${esc(group.label || `Skill group ${groupIndex + 1}`)}</span>
          ${main ? '<span class="pb-badge">Main skill</span>' : ''}
          ${group.enabled ? '' : '<span class="pb-badge is-warn">Disabled</span>'}
        </div>
        <div class="pb-gem-list">
          ${group.gems
            .map((gem, gemIndex) => {
              const key = `${groupIndex}:${gemIndex}`;
              const meta = [
                gem.count > 1 ? `${gem.count}×` : '',
                `Lv ${gem.level}`,
                gem.quality > 0 ? `Q${gem.quality}%` : ''
              ]
                .filter(Boolean)
                .join(' · ');
              return `<div class="pb-gem-row${gem.support ? ' is-support' : ''}${gem.enabled && group.enabled ? '' : ' is-off'}"
                data-gem-key="${key}" title="Right-click to search this gem on Trade">
                <span class="pb-gem-dot" aria-hidden="true"></span>
                <span class="pb-gem-name">${esc(gem.name)}</span>
                ${gem.support ? '<span class="pb-badge is-support">Support</span>' : ''}
                ${gem.corrupted ? '<span class="pb-badge is-warn">Corrupted</span>' : ''}
                <span class="pb-gem-meta">${esc(meta)}</span>
                <button class="pb-gem-trade" type="button" data-trade-gem="${key}" title="Search this gem on Trade">Trade</button>
              </div>`;
            })
            .join('')}
        </div>
      </section>`;
    })
    .join('')}</div>`;
}

function renderTree(build) {
  const data = build.data;
  const spec = currentTreeSpec(data);
  if (!spec) return '<div class="pb-empty-note">This build has no passive tree spec.</div>';
  const cls = data.build?.className || 'Unknown class';
  const ascend =
    data.build?.ascendClassName && data.build.ascendClassName !== 'None'
      ? ` · ${data.build.ascendClassName}`
      : '';
  const sourceLabel = build.rawInput && /^https:\/\//i.test(build.rawInput)
    ? 'Copy build link'
    : 'Copy build code';
  return `<div class="pb-tree-cards">
      <article class="pb-tree-card">
        <h3>${esc(spec.title)}</h3>
        <p>${esc(cls)}${esc(ascend)} · ${esc(gameLabel(data.game))}</p>
        <div class="pb-tree-count"><strong>${spec.nodeCount}</strong><span>allocated nodes</span></div>
        <div class="pb-tree-facts">
          ${spec.masteryCount ? `<span class="pb-pill">${spec.masteryCount} mastery${spec.masteryCount === 1 ? '' : ' selections'}</span>` : ''}
          ${spec.treeVersion ? `<span class="pb-pill">Tree ${esc(spec.treeVersion)}</span>` : ''}
        </div>
      </article>
    </div>
    <div class="pb-tree-note">
      <span class="pb-tree-note-mark" aria-hidden="true">◇</span>
      <div><strong>The tree is imported, but this first Builds view shows its point count instead of the full node drawing.</strong>
      ${build.rawInput
        ? ` Use “${esc(sourceLabel)}” and paste it into Path of Building's Import/Export tab to open and edit every allocated node.`
        : ' Open the original build in Path of Building to see and edit the full tree.'}
      </div>
    </div>`;
}

function renderNotes(data) {
  const notes = data.notes || '';
  return `<pre class="pb-notes${notes ? '' : ' pb-notes-empty'}">${esc(notes || 'No notes in this build.')}</pre>`;
}

function tabCounts(data) {
  const itemSet = currentItemSet(data);
  const skillSet = currentSkillSet(data);
  const treeSpec = currentTreeSpec(data);
  return {
    items: itemSet?.slots.length || 0,
    gems: (skillSet?.groups || []).reduce((sum, group) => sum + group.gems.length, 0),
    tree: treeSpec?.nodeCount || 0
  };
}

function renderTabs(data) {
  const counts = tabCounts(data);
  const tabs = [
    ['items', 'Items', counts.items],
    ['gems', 'Skill Gems', counts.gems],
    ['tree', 'Passive Tree', counts.tree],
    ['notes', 'Notes', null]
  ];
  return `<nav class="pb-tabs" role="tablist" aria-label="Build contents">
    ${tabs
      .map(
        ([id, label, count]) => `<button type="button" role="tab" data-build-tab="${id}" aria-selected="${state.tab === id}" class="${state.tab === id ? 'is-active' : ''}">
          ${label}${count === null ? '' : `<span class="pb-tabs-count">${count}</span>`}
        </button>`
      )
      .join('')}
  </nav>`;
}

function renderMain() {
  const host = byId('pb-main');
  const build = selectedBuild();
  if (!build) {
    host.innerHTML = `<div class="pb-empty">
      <div class="pb-empty-mark" aria-hidden="true">▤</div>
      <h2>Bring a build</h2>
      <p>Import a Path of Building code or a pobb.in link to view gear, gems and notes here. Right-click an item or gem to search Trade.</p>
      <button class="pb-btn pb-btn-accent" type="button" data-open-import>Import build</button>
    </div>`;
    return;
  }
  const data = build.data;
  ensureSelections(data);
  const active = isActiveCombination(data);
  let content;
  if (state.tab === 'gems') content = renderGems(data);
  else if (state.tab === 'tree') content = renderTree(build);
  else if (state.tab === 'notes') content = renderNotes(data);
  else content = renderItems(data);
  host.innerHTML = `${buildHeader(build)}
    ${active ? statChips(data) : '<div class="pb-stat-note">Cached PoB stats are saved only for the active preset. This combination is shown from the build data, not recalculated.</div>'}
    ${renderPresets(data)}
    ${renderTabs(data)}
    <section class="pb-content" role="tabpanel">${content}</section>`;
}

function renderList() {
  const host = byId('pb-build-list');
  const count = byId('pb-build-count');
  if (count) count.textContent = String(state.builds.length);
  if (!host) return;
  if (!state.builds.length) {
    host.innerHTML = '<div class="pb-side-empty">No builds saved yet.</div>';
    return;
  }
  host.innerHTML = state.builds
    .map((build) => {
      const data = build.data;
      const cls = data.build?.className || 'Unknown';
      const level = data.build?.level ? ` ${data.build.level}` : '';
      return `<div class="pb-build-entry${build.id === state.selectedId ? ' is-active' : ''}">
        <button class="pb-build-select" type="button" data-select-build="${esc(build.id)}">
          <span class="pb-build-name">${esc(build.name)}</span>
          <span class="pb-build-meta">${esc(data.game === 'poe1' ? 'PoE 1' : 'PoE 2')} · ${esc(cls)}${esc(level)}${build.importedAt ? ` · ${esc(shortDate(build.importedAt))}` : ''}</span>
        </button>
        <button class="pb-build-remove" type="button" data-remove-build="${esc(build.id)}" title="Remove build" aria-label="Remove ${esc(build.name)}">✕</button>
      </div>`;
    })
    .join('');
}

function renderAll() {
  renderList();
  renderMain();
}

function showToast(message, { tone = '', duration = 2600 } = {}) {
  const toast = byId('pb-toast');
  if (!toast) return;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = null;
  toast.textContent = message;
  toast.className = `pb-toast${tone ? ` is-${tone}` : ''}`;
  toast.hidden = false;
  if (duration > 0) {
    state.toastTimer = setTimeout(() => {
      toast.hidden = true;
      state.toastTimer = null;
    }, duration);
  }
}

function hideMenu() {
  state.menu = null;
  const menu = byId('pb-menu');
  if (menu) menu.hidden = true;
}

function showMenu(x, y, label, actions) {
  const menu = byId('pb-menu');
  if (!menu) return;
  menu.innerHTML = `<div class="pb-menu-label">${esc(label)}</div>
    ${actions
      .map(
        (action) =>
          `<button type="button" role="menuitem" data-menu-action="${esc(action.id)}">${esc(action.label)}${action.hint ? `<small>${esc(action.hint)}</small>` : ''}</button>`
      )
      .join('')}`;
  menu.hidden = false;
  menu.style.left = '0px';
  menu.style.top = '0px';
  const width = menu.offsetWidth || 220;
  const height = menu.offsetHeight || 100;
  menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - width - 6))}px`;
  menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - height - 6))}px`;
}

async function copyText(text, successMessage) {
  try {
    if (window.nyxih?.libraryCopy) await window.nyxih.libraryCopy(text);
    else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else throw new Error('Clipboard unavailable');
    showToast(successMessage);
  } catch {
    showToast('Could not copy to the clipboard.', { tone: 'error' });
  }
}

async function runTrade(payload, workingMessage) {
  if (state.tradeBusy) {
    showToast('A Trade Search is already being prepared.');
    return;
  }
  const api = window.nyxih;
  if (!api?.pobTrade) {
    showToast('Trade Search is not available in this window.', { tone: 'error' });
    return;
  }
  state.tradeBusy = true;
  showToast(workingMessage, { duration: 0 });
  try {
    const result = await api.pobTrade(payload);
    if (result?.ok) showToast('Trade Search opened in a new window.');
    else showToast(result?.message || 'Trade Search could not be opened.', { tone: 'error', duration: 4200 });
  } catch (error) {
    showToast(error?.message || 'Trade Search could not be opened.', { tone: 'error', duration: 4200 });
  } finally {
    state.tradeBusy = false;
  }
}

async function tradeItem(index) {
  const build = selectedBuild();
  if (!build) return;
  const slot = currentItemSet(build.data)?.slots?.[index];
  if (!slot) return;
  const summary = summarizePobItem(slot.raw);
  await runTrade(
    {
      kind: 'item',
      game: build.data.game,
      itemText: slot.raw,
      label: `${summary.name} · ${slot.name}`
    },
    `Preparing Trade Search for ${summary.name}…`
  );
}

async function tradeGem(key) {
  const build = selectedBuild();
  if (!build) return;
  const [groupIndex, gemIndex] = String(key).split(':').map(Number);
  const gem = currentSkillSet(build.data)?.groups?.[groupIndex]?.gems?.[gemIndex];
  if (!gem) return;
  await runTrade(
    {
      kind: 'gem',
      game: build.data.game,
      label: `${gem.name} · Lv ${gem.level}${gem.quality ? ` · Q${gem.quality}%` : ''}`,
      gem: {
        name: gem.name,
        gemId: gem.gemId,
        level: gem.level,
        quality: gem.quality,
        support: gem.support,
        corrupted: gem.corrupted
      }
    },
    `Preparing Trade Search for ${gem.name}…`
  );
}

function openItemMenu(index, x, y) {
  const build = selectedBuild();
  if (!build) return;
  const slot = currentItemSet(build.data)?.slots?.[index];
  if (!slot) return;
  state.menu = { kind: 'item', index };
  const summary = summarizePobItem(slot.raw);
  showMenu(x, y, `${slot.name} · ${summary.name}`, [
    { id: 'trade', label: 'Search item on Trade', hint: 'GGG' },
    { id: 'copy', label: 'Copy item text' }
  ]);
}

function openGemMenu(key, x, y) {
  const build = selectedBuild();
  if (!build) return;
  const [groupIndex, gemIndex] = String(key).split(':').map(Number);
  const gem = currentSkillSet(build.data)?.groups?.[groupIndex]?.gems?.[gemIndex];
  if (!gem) return;
  state.menu = { kind: 'gem', key };
  showMenu(x, y, `${gem.name} · Lv ${gem.level}`, [
    { id: 'trade', label: 'Search gem on Trade', hint: 'GGG' },
    { id: 'copy', label: 'Copy gem text' }
  ]);
}

async function handleMenuAction(action) {
  const target = state.menu;
  hideMenu();
  if (!target) return;
  const build = selectedBuild();
  if (!build) return;
  if (target.kind === 'item') {
    if (action === 'trade') await tradeItem(target.index);
    else if (action === 'copy') {
      const slot = currentItemSet(build.data)?.slots?.[target.index];
      if (slot) await copyText(slot.raw, 'Item text copied.');
    }
    return;
  }
  const [groupIndex, gemIndex] = String(target.key).split(':').map(Number);
  const gem = currentSkillSet(build.data)?.groups?.[groupIndex]?.gems?.[gemIndex];
  if (!gem) return;
  if (action === 'trade') await tradeGem(target.key);
  else if (action === 'copy') await copyText(gemClipboardText(gem), 'Gem text copied.');
}

function openImportModal() {
  const modal = byId('pb-import-modal');
  if (!modal) return;
  hideMenu();
  modal.hidden = false;
  const status = byId('pb-import-status');
  if (status) {
    status.textContent = '';
    status.className = 'pb-import-status';
  }
  const submit = byId('pb-import-submit');
  if (submit) submit.disabled = false;
  const input = byId('pb-import-input');
  input?.focus();
}

function closeImportModal() {
  const modal = byId('pb-import-modal');
  if (modal) modal.hidden = true;
}

function setImportStatus(message, tone = '') {
  const status = byId('pb-import-status');
  if (!status) return;
  status.textContent = message;
  status.className = `pb-import-status${tone ? ` is-${tone}` : ''}`;
}

async function submitImport() {
  const input = byId('pb-import-input');
  const nameInput = byId('pb-import-name');
  const submit = byId('pb-import-submit');
  const rawInput = input?.value.trim() || '';
  if (!rawInput) {
    setImportStatus('Paste a Path of Building code or a pobb.in link first.', 'error');
    input?.focus();
    return;
  }
  if (!window.nyxih?.pobDecode) {
    setImportStatus('PoB import is not available in this window.', 'error');
    return;
  }
  if (submit) submit.disabled = true;
  setImportStatus('Reading Path of Building data…', 'working');
  try {
    const decoded = await window.nyxih.pobDecode({ input: rawInput });
    if (!decoded?.ok) throw new Error(decoded?.message || 'That build could not be read.');
    const data =
      decoded.format === 'solved' || decoded.solved
        ? parseSolvedExileBuild(decoded.solved, decoded.meta || null)
        : parsePobBuild(decoded.xml);
    if (!data.itemSets.length && !data.skillSets.length && !data.treeSpecs.length) {
      throw new Error('This build has no item, skill or passive-tree data.');
    }
    const entry = {
      id: uid(),
      name:
        String(nameInput?.value || '').trim().slice(0, 80) ||
        String(decoded.name || decoded.meta?.name || '').trim().slice(0, 80) ||
        defaultBuildName(data),
      importedAt: new Date().toISOString(),
      source: decoded.source || 'code',
      url: decoded.url || null,
      rawInput: decoded.source === 'xml' ? '' : rawInput,
      data
    };
    state.builds.unshift(entry);
    if (state.builds.length > MAX_BUILDS) state.builds.length = MAX_BUILDS;
    if (!persistBuilds()) {
      const at = state.builds.findIndex((item) => item.id === entry.id);
      if (at >= 0) state.builds.splice(at, 1);
      throw new Error('The build could not be saved — local build storage is full or unavailable.');
    }
    state.selectedId = entry.id;
    persistSelected();
    resetPresetState(data);
    closeImportModal();
    renderAll();
    showToast(`Imported “${entry.name}”.`);
  } catch (error) {
    setImportStatus(error?.message || 'That build could not be read.', 'error');
  } finally {
    if (submit) submit.disabled = false;
  }
}

function selectBuild(id) {
  if (!state.builds.some((build) => build.id === id)) return;
  state.selectedId = id;
  persistSelected();
  hideMenu();
  resetPresetState(selectedBuild().data);
  renderAll();
}

function removeBuild(id) {
  const build = state.builds.find((entry) => entry.id === id);
  if (!build) return;
  if (typeof window.confirm === 'function') {
    const ok = window.confirm(`Remove “${build.name}” from the saved builds?`);
    if (!ok) return;
  }
  state.builds = state.builds.filter((entry) => entry.id !== id);
  if (state.selectedId === id) {
    state.selectedId = state.builds[0]?.id || null;
    const next = selectedBuild();
    if (next) resetPresetState(next.data);
    persistSelected();
  }
  if (!persistBuilds()) {
    showToast('The build could not be removed from local storage.', { tone: 'error' });
    return;
  }
  hideMenu();
  renderAll();
  showToast(`Removed “${build.name}”.`);
}

function bindEvents() {
  byId('pb-import-open')?.addEventListener('click', openImportModal);
  byId('pb-close')?.addEventListener('click', () => window.nyxih?.closeBuilds?.());
  byId('pb-import-x')?.addEventListener('click', closeImportModal);
  byId('pb-import-cancel')?.addEventListener('click', closeImportModal);
  byId('pb-import-submit')?.addEventListener('click', submitImport);
  byId('pb-import-input')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submitImport();
    }
  });
  byId('pb-import-modal')?.addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeImportModal();
  });

  document.addEventListener('click', (event) => {
    const menuAction = event.target.closest?.('[data-menu-action]');
    if (menuAction) {
      void handleMenuAction(menuAction.dataset.menuAction);
      return;
    }
    const remove = event.target.closest?.('[data-remove-build]');
    if (remove) {
      removeBuild(remove.dataset.removeBuild);
      return;
    }
    const select = event.target.closest?.('[data-select-build]');
    if (select) {
      selectBuild(select.dataset.selectBuild);
      return;
    }
    if (event.target.closest?.('[data-open-import]')) {
      openImportModal();
      return;
    }
    const tab = event.target.closest?.('[data-build-tab]');
    if (tab) {
      state.tab = tab.dataset.buildTab || 'items';
      hideMenu();
      renderMain();
      return;
    }
    const itemTrade = event.target.closest?.('[data-trade-item]');
    if (itemTrade) {
      void tradeItem(Number(itemTrade.dataset.tradeItem));
      return;
    }
    const gemTrade = event.target.closest?.('[data-trade-gem]');
    if (gemTrade) {
      void tradeGem(gemTrade.dataset.tradeGem);
      return;
    }
    if (event.target.closest?.('[data-copy-source]')) {
      const build = selectedBuild();
      if (build?.rawInput) {
        void copyText(
          build.rawInput,
          /^https:\/\//i.test(build.rawInput) ? 'Build link copied.' : 'Build code copied.'
        );
      }
      return;
    }
    if (event.target.closest?.('[data-open-source]')) {
      const build = selectedBuild();
      if (build?.url) void window.nyxih?.openExternal?.(build.url);
      return;
    }
    if (!event.target.closest?.('#pb-menu')) hideMenu();
  });

  document.addEventListener('change', (event) => {
    const common = event.target.closest?.('[data-common-preset]');
    if (common) {
      const title = common.value;
      const build = selectedBuild();
      if (!build || !title) return;
      const { data } = build;
      const item = data.itemSets.find((set) => set.title === title);
      const skill = data.skillSets.find((set) => set.title === title);
      const tree = data.treeSpecs.find((set) => set.title === title);
      if (item) state.itemSetId = item.id;
      if (skill) state.skillSetId = skill.id;
      if (tree) state.treeSpecId = tree.id;
      renderMain();
      return;
    }
    const itemSet = event.target.closest?.('[data-item-set]');
    if (itemSet) {
      state.itemSetId = itemSet.value;
      renderMain();
      return;
    }
    const treeSpec = event.target.closest?.('[data-tree-spec]');
    if (treeSpec) {
      state.treeSpecId = treeSpec.value;
      renderMain();
      return;
    }
    const skillSet = event.target.closest?.('[data-skill-set]');
    if (skillSet) {
      state.skillSetId = skillSet.value;
      renderMain();
    }
  });

  document.addEventListener('contextmenu', (event) => {
    const item = event.target.closest?.('#pb-main [data-slot-index]');
    if (item) {
      event.preventDefault();
      openItemMenu(Number(item.dataset.slotIndex), event.clientX, event.clientY);
      return;
    }
    const gem = event.target.closest?.('#pb-main [data-gem-key]');
    if (gem) {
      event.preventDefault();
      openGemMenu(gem.dataset.gemKey, event.clientX, event.clientY);
    }
  });

  document.addEventListener('scroll', hideMenu, true);
  window.addEventListener('resize', hideMenu);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (state.menu) hideMenu();
    else if (!byId('pb-import-modal')?.hidden) closeImportModal();
  });

  window.nyxih?.onBuildsOpen?.(() => {
    hideMenu();
    renderAll();
  });
}

function boot() {
  loadBuilds();
  const build = selectedBuild();
  if (build) resetPresetState(build.data);
  else renderAll();
  bindEvents();
  renderAll();
}

boot();
