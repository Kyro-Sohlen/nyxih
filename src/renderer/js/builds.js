import {
  parsePobBuild,
  summarizePobItem,
  commonPresetTitles
} from './pob-parser.js';
import { parseSolvedExileBuild } from './solvedexile-parser.js';
import {
  WEAPON_SET_LABELS,
  clampWeaponSet,
  initialWeaponSet,
  weaponSetCount,
  weaponSlotInfo
} from './weapon-sets.js';

const STORAGE_KEY = 'nyxih.pobBuilds.v1';
const SELECTED_KEY = 'nyxih.pobBuilds.selected';
const LAST_POB_KEY = 'nyxih.pobLibrary.lastSelected';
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
const STAT_BY_KEY = new Map(STAT_FIELDS.map((field) => [field.key, field]));
const STAT_SECTIONS = [
  {
    title: 'Defences',
    keys: ['Life', 'EnergyShield', 'EffectiveHP', 'Armour', 'Evasion', 'Mana', 'Spirit']
  },
  { title: 'Damage', keys: ['TotalDPS', 'FullDPS', 'CombinedDPS'] },
  { title: 'Resistances', keys: ['FireResist', 'ColdResist', 'LightningResist', 'ChaosResist'] }
];

const state = {
  builds: [],
  selectedId: null,
  tab: 'items',
  itemSetId: null,
  skillSetId: null,
  treeSpecId: null,
  weaponSet: 1,
  menu: null,
  tradeBusy: false,
  toastTimer: null,
  pobSources: [],
  pobBuilds: [],
  pobExePaths: [],
  pobCurrent: null,
  pobScanning: false,
  pobScanSeq: 0,
  pobLoadingId: null
};

const artIconCache = new Map();
const artIconPending = new Set();
const ART_AREA_ORDER = [
  'w1',
  'w2',
  'helmet',
  'amulet',
  'body',
  'ring1',
  'ring2',
  'gloves',
  'boots',
  'belt'
];
const ART_EMPTY_LABELS = {
  w1: 'Weapon 1',
  w2: 'Weapon 2',
  helmet: 'Helmet',
  amulet: 'Amulet',
  body: 'Body Armour',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
  gloves: 'Gloves',
  boots: 'Boots',
  belt: 'Belt'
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
  if (state.pobCurrent) return state.pobCurrent;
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
  state.weaponSet = initialWeaponSet(data, currentItemSet(data));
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
        ${build.importedAt ? `<span>${build.source === 'pob-file' ? 'Saved' : 'Imported'} ${esc(shortDate(build.importedAt))}</span>` : ''}
      </div>
    </div>
    <div class="pb-head-actions">${sourceButtons.join('')}</div>
  </header>`;
}

function renderSourceBar() {
  const sources = Array.isArray(state.pobSources) ? state.pobSources : [];
  const builds = Array.isArray(state.pobBuilds) ? state.pobBuilds : [];
  const groups = [];
  for (const source of sources) {
    const entries = builds.filter((build) => build.sourceId === source.id);
    if (!entries.length) continue;
    groups.push(
      `<optgroup label="${esc(`${source.label} — ${entries.length} saved`)}">${entries
        .map((build) => {
          const value = `pob:${build.id}`;
          const selected = state.pobCurrent?.pobBuildId === build.id;
          return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(build.label)}</option>`;
        })
        .join('')}</optgroup>`
    );
  }
  if (state.builds.length) {
    groups.push(
      `<optgroup label="Imported into Nyxih">${state.builds
        .map((build) => {
          const value = `local:${build.id}`;
          const selected = !state.pobCurrent && state.selectedId === build.id;
          return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(build.name)}</option>`;
        })
        .join('')}</optgroup>`
    );
  }
  const options = groups.length
    ? groups.join('')
    : '<option value="">No saved Path of Building builds found</option>';
  const paths = [...new Set(sources.map((source) => source.buildPath).filter(Boolean))];
  const title = sources.length
    ? `Path of Building · ${builds.length} saved`
    : state.pobScanning
      ? 'Path of Building · scanning…'
      : 'Path of Building not detected';
  const pathText = paths.length
    ? `Builds: ${paths.join(' · ')}`
    : 'Locate Path of Building.exe or open PoB, then Refresh.';
  const pathTitle = [
    ...paths,
    ...(Array.isArray(state.pobExePaths) ? state.pobExePaths : []).map((exe) => `PoB: ${exe}`)
  ].join('\n');
  return `<section class="pb-pobbar" aria-label="Path of Building library">
    <div class="pb-pobbar-info">
      <div class="pb-pobbar-title">${esc(title)}</div>
      <div class="pb-pobbar-path" title="${esc(pathTitle)}">${esc(pathText)}</div>
    </div>
    <div class="pb-pobbar-actions">
      <label class="pb-pobbar-select-wrap" for="pb-pob-select">
        <span class="pb-pobbar-select-label">Saved build</span>
        <select class="pb-select pb-pob-select" id="pb-pob-select" aria-label="Saved Path of Building builds"${
          groups.length ? '' : ' disabled'
        }>${options}</select>
      </label>
      <button class="pb-btn" type="button" data-pob-refresh title="Rescan Path of Building folders">Refresh</button>
      <button class="pb-btn" type="button" data-pob-locate title="Select Path of Building.exe">Locate PoB</button>
    </div>
  </section>`;
}

function renderStatsSidebar(build) {
  const host = byId('pb-side-stats');
  const tag = byId('pb-side-tag');
  if (!host) return;
  const data = build?.data;
  if (!data) {
    if (tag) tag.textContent = '';
    host.innerHTML = '<div class="pb-side-note">Load a saved PoB build or import a code to see its cached stats.</div>';
    return;
  }
  const active = isActiveCombination(data);
  if (tag) tag.textContent = active ? 'Active' : 'Off preset';
  if (!active) {
    host.innerHTML =
      '<div class="pb-side-note">Cached stats belong to the exporter\'s active preset. Switching a set here does not recalculate them.</div>';
    return;
  }
  const stats = data.build?.stats || {};
  const sections = [];
  for (const section of STAT_SECTIONS) {
    const rows = [];
    for (const key of section.keys) {
      const field = STAT_BY_KEY.get(key);
      if (!field) continue;
      const value = key === 'EffectiveHP' ? stats.EffectiveHP ?? stats.TotalEHP : stats[key];
      if (value === undefined || value === null || !Number.isFinite(Number(value))) continue;
      rows.push(`<div class="pb-side-stat${field.tone ? ` is-${field.tone}` : ''}">
        <span class="pb-side-stat-label">${esc(field.label)}</span>
        <span class="pb-side-stat-value">${esc(formatStat(value, field.unit))}</span>
      </div>`);
    }
    if (!rows.length) continue;
    sections.push(
      `<section class="pb-stat-section"><h3>${esc(section.title)}</h3>${rows.join('')}</section>`
    );
  }
  host.innerHTML = sections.length
    ? sections.join('')
    : '<div class="pb-side-note">This export does not include cached stats.</div>';
}

function slotsWithIndex(slots) {
  return slots.map((slot, index) => ({ ...slot, index, summary: summarizePobItem(slot.raw) }));
}

function artIconKey(summary, game) {
  return `${game}|${summary.rarity}|${summary.name}|${summary.baseType}`;
}

function artIconUrl(summary, game) {
  return artIconCache.get(artIconKey(summary, game)) || '';
}

function artAreaFor(name) {
  const key = String(name || '').trim().toLowerCase();
  if (key === 'helmet') return 'helmet';
  if (key === 'body armour' || key === 'body armor') return 'body';
  if (key === 'gloves') return 'gloves';
  if (key === 'boots') return 'boots';
  if (key === 'amulet') return 'amulet';
  if (key === 'ring 1') return 'ring1';
  if (key === 'ring 2') return 'ring2';
  if (key === 'belt') return 'belt';
  return '';
}

function collectArtEntries(data) {
  const set = currentItemSet(data);
  const entries = slotsWithIndex(set?.slots || []).map((slot) => ({
    ref: `slot:${slot.index}`,
    kind: 'slot',
    slotName: slot.name,
    raw: slot.raw,
    summary: slot.summary
  }));
  const tree = currentTreeSpec(data);
  for (const [index, jewel] of (Array.isArray(tree?.jewels) ? tree.jewels : []).entries()) {
    entries.push({
      ref: `jewel:${index}`,
      kind: 'jewel',
      slotName: 'Jewel',
      raw: jewel.raw,
      summary: summarizePobItem(jewel.raw)
    });
  }
  return entries;
}

function artEntryForRef(data, ref) {
  const [kind, rawIndex] = String(ref || '').split(':');
  const index = Number(rawIndex);
  if (!Number.isInteger(index) || index < 0) return null;
  if (kind === 'slot') {
    const set = currentItemSet(data);
    const slot = set?.slots?.[index];
    if (!slot) return null;
    return {
      ref,
      kind: 'slot',
      slotName: slot.name,
      raw: slot.raw,
      summary: summarizePobItem(slot.raw)
    };
  }
  if (kind === 'jewel') {
    const jewel = currentTreeSpec(data)?.jewels?.[index];
    if (!jewel) return null;
    return {
      ref,
      kind: 'jewel',
      slotName: 'Jewel',
      raw: jewel.raw,
      summary: summarizePobItem(jewel.raw)
    };
  }
  return null;
}

function artGlyph(slotName) {
  const key = String(slotName || '').toLowerCase();
  if (key.startsWith('weapon')) return 'W';
  if (key.startsWith('flask')) return 'F';
  if (key.startsWith('charm')) return 'C';
  if (key.startsWith('ring')) return 'R';
  if (key.startsWith('jewel')) return 'J';
  if (key.startsWith('gloves')) return 'G';
  if (key.startsWith('boots')) return 'B';
  if (key.startsWith('helmet')) return 'H';
  if (key.startsWith('amulet')) return 'A';
  if (key.startsWith('belt')) return 'B';
  return '◆';
}

function renderArtTile(entry, game, extraClass = '') {
  const summary = entry.summary;
  const rarity = ['normal', 'magic', 'rare', 'unique'].includes(summary.rarity)
    ? summary.rarity
    : 'normal';
  const icon = artIconUrl(summary, game);
  const label = `${entry.slotName} · ${summary.name}${
    summary.baseType !== summary.name ? ` · ${summary.baseType}` : ''
  }`;
  return `<div class="pb-art-slot rarity-${rarity}${icon ? ' has-art' : ''}${extraClass ? ` ${extraClass}` : ''}"
    data-art-item="${esc(entry.ref)}" data-art-slot="${esc(entry.slotName)}" tabindex="0" role="button"
    aria-label="${esc(label)}. Right-click to search Trade">
    ${
      icon
        ? `<img class="pb-art-img" src="${esc(icon)}" alt="" draggable="false" decoding="async" />`
        : `<span class="pb-art-fallback" aria-hidden="true">${artGlyph(entry.slotName)}</span><span class="pb-art-fallback-name">${esc(entry.slotName)}</span>`
    }
  </div>`;
}

function renderEmptyArtSlot(area) {
  const label = ART_EMPTY_LABELS[area] || area;
  return `<div class="pb-art-slot is-empty pb-area-${area}" role="img" aria-label="Empty ${esc(label)}">
    <span class="pb-art-empty-mark" aria-hidden="true">◇</span>
  </div>`;
}

function renderWeaponTabs(data, side) {
  const count = weaponSetCount(data);
  return `<div class="pb-weapon-tabs pb-weapon-tabs-${side}" role="tablist" aria-label="Weapon sets">
    ${WEAPON_SET_LABELS.slice(0, count)
      .map((label, index) => {
        const set = index + 1;
        const active = state.weaponSet === set;
        return `<button class="pb-weapon-tab${active ? ' is-active' : ''}" type="button" role="tab" aria-selected="${active}" data-weapon-set="${set}" title="Weapon set ${label}">${label}</button>`;
      })
      .join('')}
  </div>`;
}

function renderArtRow(entries, variant, game) {
  if (!entries.length) return '';
  return `<div class="pb-art-row pb-art-row-${variant}">
    <div class="pb-art-row-items">${entries.map((entry) => renderArtTile(entry, game)).join('')}</div>
  </div>`;
}

function renderItems(data) {
  const entries = collectArtEntries(data);
  if (!entries.length) return '<div class="pb-empty-note">This item preset has no gear.</div>';
  state.weaponSet = clampWeaponSet(data, state.weaponSet);
  const activeWeaponSet = state.weaponSet;
  const areas = new Map();
  const flasksAndCharms = [];
  const jewels = [];
  const other = [];
  for (const entry of entries) {
    const weapon = entry.kind === 'slot' ? weaponSlotInfo(entry.slotName) : null;
    if (weapon) {
      if (weapon.set === activeWeaponSet) areas.set(weapon.area, entry);
      continue;
    }
    const area = entry.kind === 'slot' ? artAreaFor(entry.slotName) : '';
    if (area) {
      areas.set(area, entry);
    } else if (entry.kind === 'jewel' || /jewel/i.test(entry.slotName)) {
      jewels.push(entry);
    } else if (/flask|charm/i.test(entry.slotName)) {
      flasksAndCharms.push(entry);
    } else {
      other.push(entry);
    }
  }
  const equipment = ART_AREA_ORDER.map((area) => {
    const entry = areas.get(area);
    return entry
      ? renderArtTile(entry, data.game, `pb-area-${area}`)
      : renderEmptyArtSlot(area);
  }).join('');
  return `<div class="pb-paper">
    <div class="pb-doll-frame">
      ${renderWeaponTabs(data, 'left')}
      ${renderWeaponTabs(data, 'right')}
      <div class="pb-paper-doll" role="group" aria-label="Equipment, weapon set ${activeWeaponSet}">${equipment}</div>
    </div>
    ${renderArtRow(flasksAndCharms, 'flask', data.game)}
    ${renderArtRow(jewels, 'jewel', data.game)}
    ${renderArtRow(other, 'other', data.game)}
  </div>`;
}

async function hydrateArtIcons(build) {
  const data = build?.data;
  if (!data) return;
  const descriptors = new Map();
  for (const entry of collectArtEntries(data)) {
    const summary = entry.summary;
    const key = artIconKey(summary, data.game);
    if (!descriptors.has(key)) {
      descriptors.set(key, {
        rarity: summary.rarity,
        name: summary.name,
        baseType: summary.baseType
      });
    }
  }
  const missing = [...descriptors.entries()].filter(
    ([key]) => !artIconCache.has(key) && !artIconPending.has(key)
  );
  if (!missing.length) return;
  if (!window.nyxih?.pobIcons) {
    for (const [key] of descriptors) {
      if (!artIconCache.has(key)) artIconCache.set(key, null);
    }
    return;
  }
  for (const [key] of missing) artIconPending.add(key);
  let changed = false;
  try {
    const result = await window.nyxih.pobIcons({
      game: data.game,
      items: missing.map(([, descriptor]) => descriptor)
    });
    for (let index = 0; index < missing.length; index += 1) {
      const [key] = missing[index];
      const url = result?.ok && Array.isArray(result.icons) ? result.icons[index] || null : null;
      artIconCache.set(key, url);
      if (url) changed = true;
    }
  } catch {
    for (const [key] of missing) artIconCache.set(key, null);
  } finally {
    for (const [key] of missing) artIconPending.delete(key);
    // Icon keys are global (game + rarity + name/base). A previous build's
    // in-flight response can still be the one that fills the current build's
    // cache after a quick selection/import, so redraw the current window rather
    // than tying the redraw to this particular data object.
    if (changed && state.tab === 'items' && selectedBuild()) renderMain();
  }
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
  hideArtTip();
  const build = selectedBuild();
  if (!build) {
    renderStatsSidebar(null);
    host.innerHTML = `${renderSourceBar()}<div class="pb-empty">
      <div class="pb-empty-mark" aria-hidden="true">▤</div>
      <h2>Load a build</h2>
      <p>Pick a saved build from your Path of Building folder above. You can also import a Path of Building code, pobb.in link or SolvedExile link.</p>
      <button class="pb-btn pb-btn-accent" type="button" data-open-import>Import build</button>
    </div>`;
    return;
  }
  const data = build.data;
  ensureSelections(data);
  let content;
  if (state.tab === 'gems') content = renderGems(data);
  else if (state.tab === 'tree') content = renderTree(build);
  else if (state.tab === 'notes') content = renderNotes(data);
  else content = renderItems(data);
  renderStatsSidebar(build);
  host.innerHTML = `${renderSourceBar()}
    ${buildHeader(build)}
    ${renderPresets(data)}
    ${renderTabs(data)}
    <section class="pb-content" role="tabpanel">${content}</section>`;
  if (state.tab === 'items') void hydrateArtIcons(build);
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
  renderMain();
}

function readLastPobSelection() {
  try {
    return localStorage.getItem(LAST_POB_KEY) || '';
  } catch {
    return '';
  }
}

function writeLastPobSelection(id) {
  try {
    if (id) localStorage.setItem(LAST_POB_KEY, id);
    else localStorage.removeItem(LAST_POB_KEY);
  } catch {
    /* selection memory is optional */
  }
}

async function loadPobBuild(id, { silent = false } = {}) {
  const build = state.pobBuilds.find((entry) => entry.id === id);
  if (!build) return false;
  const api = window.nyxih;
  if (!api?.pobRead) {
    showToast('Path of Building files are not available in this window.', { tone: 'error' });
    return false;
  }
  state.pobLoadingId = id;
  try {
    const result = await api.pobRead({ id });
    if (!result?.ok) throw new Error(result?.message || 'That saved build could not be read.');
    const data = parsePobBuild(result.xml);
    if (!data.itemSets.length && !data.skillSets.length && !data.treeSpecs.length) {
      throw new Error('This saved build has no item, skill or passive-tree data.');
    }
    const entry = {
      id: `pob-file:${id}`,
      name: String(build.fileName || build.label || 'Saved build').replace(/\.xml$/i, '').slice(0, 100),
      importedAt: new Date(build.modifiedAt || Date.now()).toISOString(),
      source: 'pob-file',
      url: null,
      rawInput: '',
      data,
      pobBuildId: id,
      pobPath: build.path || '',
      pobSourceId: build.sourceId || ''
    };
    state.pobCurrent = entry;
    resetPresetState(data);
    writeLastPobSelection(id);
    renderAll();
    if (!silent) showToast(`Loaded “${entry.name}”.`);
    return true;
  } catch (error) {
    showToast(error?.message || 'That saved build could not be read.', {
      tone: 'error',
      duration: 4200
    });
    renderAll();
    return false;
  } finally {
    if (state.pobLoadingId === id) state.pobLoadingId = null;
  }
}

async function refreshPobSources({ initial = false, reloadCurrent = false, preferFirst = false } = {}) {
  const api = window.nyxih;
  if (!api?.pobSources) {
    renderAll();
    return false;
  }
  const seq = ++state.pobScanSeq;
  state.pobScanning = true;
  try {
    const result = await api.pobSources();
    if (seq !== state.pobScanSeq) return false;
    if (!result?.ok) throw new Error(result?.message || 'Path of Building folders could not be scanned.');
    state.pobSources = Array.isArray(result.sources) ? result.sources : [];
    state.pobBuilds = Array.isArray(result.builds) ? result.builds : [];
    state.pobExePaths = Array.isArray(result.exePaths) ? result.exePaths : [];
    const currentId = state.pobCurrent?.pobBuildId;
    if (reloadCurrent && currentId && state.pobBuilds.some((build) => build.id === currentId)) {
      return await loadPobBuild(currentId, { silent: true });
    }
    if (initial || preferFirst || !selectedBuild()) {
      const last = readLastPobSelection();
      const preferred = state.pobBuilds.find((build) => build.id === last);
      if (preferred) return await loadPobBuild(preferred.id, { silent: true });
      if ((preferFirst || !selectedBuild()) && state.pobBuilds.length) {
        return await loadPobBuild(state.pobBuilds[0].id, { silent: true });
      }
    }
    renderAll();
    return true;
  } catch (error) {
    if (seq === state.pobScanSeq) {
      showToast(error?.message || 'Path of Building folders could not be scanned.', {
        tone: 'error',
        duration: 4200
      });
      renderAll();
    }
    return false;
  } finally {
    if (seq === state.pobScanSeq) state.pobScanning = false;
  }
}

async function locatePobFolder() {
  const api = window.nyxih;
  if (!api?.pobLocate) {
    showToast('Locating Path of Building is not available in this window.', { tone: 'error' });
    return;
  }
  try {
    const result = await api.pobLocate();
    if (!result || result.canceled) return;
    if (!result.ok) throw new Error(result.message || 'Path of Building could not be located.');
    state.pobSources = Array.isArray(result.sources) ? result.sources : [];
    state.pobBuilds = Array.isArray(result.builds) ? result.builds : [];
    state.pobExePaths = Array.isArray(result.exePaths) ? result.exePaths : [];
    if (state.pobBuilds.length) {
      const currentId = state.pobCurrent?.pobBuildId;
      if (!currentId || !state.pobBuilds.some((build) => build.id === currentId)) {
        const last = readLastPobSelection();
        const chosen = state.pobBuilds.find((build) => build.id === last) || state.pobBuilds[0];
        await loadPobBuild(chosen.id, { silent: true });
      } else {
        renderAll();
      }
      showToast(`Found ${state.pobBuilds.length} saved build${state.pobBuilds.length === 1 ? '' : 's'}.`);
    } else {
      renderAll();
      showToast('Path of Building was located, but no saved builds were found.', {
        tone: 'error',
        duration: 4200
      });
    }
  } catch (error) {
    showToast(error?.message || 'Path of Building could not be located.', {
      tone: 'error',
      duration: 4200
    });
  }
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

async function tradeItem(ref) {
  const build = selectedBuild();
  if (!build) return;
  const entry = artEntryForRef(build.data, ref);
  if (!entry) return;
  const summary = entry.summary;
  await runTrade(
    {
      kind: 'item',
      game: build.data.game,
      itemText: entry.raw,
      label: `${summary.name} · ${entry.slotName}`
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

function openItemMenu(ref, x, y) {
  const build = selectedBuild();
  if (!build) return;
  const entry = artEntryForRef(build.data, ref);
  if (!entry) return;
  state.menu = { kind: 'item', target: ref };
  hideArtTip();
  showMenu(x, y, `${entry.slotName} · ${entry.summary.name}`, [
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
  hideArtTip();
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
    if (action === 'trade') await tradeItem(target.target);
    else if (action === 'copy') {
      const entry = artEntryForRef(build.data, target.target);
      if (entry) await copyText(entry.raw, 'Item text copied.');
    }
    return;
  }
  const [groupIndex, gemIndex] = String(target.key).split(':').map(Number);
  const gem = currentSkillSet(build.data)?.groups?.[groupIndex]?.gems?.[gemIndex];
  if (!gem) return;
  if (action === 'trade') await tradeGem(target.key);
  else if (action === 'copy') await copyText(gemClipboardText(gem), 'Gem text copied.');
}

function artTooltipHtml(entry) {
  const summary = entry.summary;
  const lines = String(entry.raw || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const rarityIndex = lines.findIndex((line) => /^Rarity:/i.test(line));
  const after = lines.slice(rarityIndex >= 0 ? rarityIndex + 1 : 0);
  let cursor = 0;
  if (after[cursor] === summary.name) cursor += 1;
  if (summary.baseType !== summary.name && after[cursor] === summary.baseType) cursor += 1;
  const body = after
    .slice(cursor)
    .filter(
      (line) =>
        line !== '--------' &&
        !/^Implicits:\s*\d+\s*$/i.test(line) &&
        !/^Item Class:/i.test(line)
    );
  const bodyHtml = body
    .map((line) => {
      let className = 'pb-tip-line';
      if (
        /^(Quality|Energy Shield|Evasion|Armour|Ward|Item Level|Requires|Level|Sockets|Str|Dex|Int):/i.test(
          line
        )
      ) {
        className += ' is-prop';
      }
      if (/^(Corrupted|Mirrored|Unidentified|Twice Corrupted)$/i.test(line)) {
        className += ' is-status';
      }
      return `<div class="${className}">${esc(line)}</div>`;
    })
    .join('');
  return `<div class="pb-tip-rarity rarity-${esc(summary.rarity)}">
      <div class="pb-tip-kind">${esc(entry.slotName)}</div>
      <div class="pb-tip-name">${esc(summary.name)}</div>
      ${summary.baseType !== summary.name ? `<div class="pb-tip-base">${esc(summary.baseType)}</div>` : ''}
    </div>
    ${bodyHtml ? `<div class="pb-tip-body">${bodyHtml}</div>` : ''}
    <div class="pb-tip-hint">Right-click to search Trade</div>`;
}

function showArtTip(art) {
  const build = selectedBuild();
  const tip = byId('pb-tip');
  if (!build || !tip || !art) return;
  const entry = artEntryForRef(build.data, art.dataset.artItem || '');
  if (!entry) {
    hideArtTip();
    return;
  }
  tip.innerHTML = artTooltipHtml(entry);
  tip.className = `pb-item-tip rarity-${esc(entry.summary.rarity)}`;
  tip.hidden = false;
  const rect = art.getBoundingClientRect();
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let left = rect.right + 12;
  if (left + width > viewportWidth - 8) left = rect.left - width - 12;
  left = Math.max(8, Math.min(left, viewportWidth - width - 8));
  let top = rect.top;
  if (top + height > viewportHeight - 8) top = viewportHeight - height - 8;
  top = Math.max(8, top);
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
}

function hideArtTip() {
  const tip = byId('pb-tip');
  if (tip) tip.hidden = true;
}

function openImportModal() {
  const modal = byId('pb-import-modal');
  if (!modal) return;
  hideMenu();
  hideArtTip();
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
    state.pobCurrent = null;
    state.selectedId = entry.id;
    persistSelected();
    writeLastPobSelection('');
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
  state.pobCurrent = null;
  state.selectedId = id;
  persistSelected();
  writeLastPobSelection('');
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
    const weaponTab = event.target.closest?.('#pb-main [data-weapon-set]');
    if (weaponTab) {
      const build = selectedBuild();
      const next = Number(weaponTab.dataset.weaponSet);
      if (build && Number.isInteger(next) && next >= 1 && next <= weaponSetCount(build.data)) {
        state.weaponSet = next;
        hideMenu();
        renderMain();
      }
      return;
    }
    if (event.target.closest?.('[data-pob-refresh]')) {
      hideMenu();
      void refreshPobSources({ reloadCurrent: true });
      return;
    }
    if (event.target.closest?.('[data-pob-locate]')) {
      hideMenu();
      void locatePobFolder();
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
    const pobSelect = event.target.closest?.('#pb-pob-select');
    if (pobSelect) {
      const value = pobSelect.value || '';
      if (value.startsWith('pob:')) void loadPobBuild(value.slice(4));
      else if (value.startsWith('local:')) selectBuild(value.slice(6));
      else renderMain();
      return;
    }
    const common = event.target.closest?.('[data-common-preset]');
    if (common) {
      const title = common.value;
      const build = selectedBuild();
      if (!build || !title) return;
      const { data } = build;
      const item = data.itemSets.find((set) => set.title === title);
      const skill = data.skillSets.find((set) => set.title === title);
      const tree = data.treeSpecs.find((set) => set.title === title);
      if (item) {
        state.itemSetId = item.id;
        state.weaponSet = initialWeaponSet(data, item);
      }
      if (skill) state.skillSetId = skill.id;
      if (tree) state.treeSpecId = tree.id;
      renderMain();
      return;
    }
    const itemSet = event.target.closest?.('[data-item-set]');
    if (itemSet) {
      const build = selectedBuild();
      state.itemSetId = itemSet.value;
      if (build) {
        state.weaponSet = initialWeaponSet(
          build.data,
          build.data.itemSets.find((set) => set.id === state.itemSetId)
        );
      }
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
    const item = event.target.closest?.('#pb-main [data-art-item]');
    if (item) {
      event.preventDefault();
      openItemMenu(item.dataset.artItem, event.clientX, event.clientY);
      return;
    }
    const gem = event.target.closest?.('#pb-main [data-gem-key]');
    if (gem) {
      event.preventDefault();
      openGemMenu(gem.dataset.gemKey, event.clientX, event.clientY);
    }
  });

  document.addEventListener('mouseover', (event) => {
    const art = event.target.closest?.('#pb-main [data-art-item]');
    if (!art || art.contains(event.relatedTarget)) return;
    showArtTip(art);
  });
  document.addEventListener('mouseout', (event) => {
    const art = event.target.closest?.('#pb-main [data-art-item]');
    if (!art || art.contains(event.relatedTarget)) return;
    hideArtTip();
  });
  document.addEventListener('focusin', (event) => {
    const art = event.target.closest?.('#pb-main [data-art-item]');
    if (art) showArtTip(art);
  });
  document.addEventListener('focusout', (event) => {
    if (event.target.closest?.('#pb-main [data-art-item]')) hideArtTip();
  });
  document.addEventListener(
    'error',
    (event) => {
      const img = event.target;
      if (!img?.classList?.contains('pb-art-img')) return;
      const art = img.closest?.('[data-art-item]');
      if (!art) return;
      const slotName = art.dataset.artSlot || 'Item';
      art.classList.remove('has-art');
      img.remove();
      const fallback = document.createElement('span');
      fallback.className = 'pb-art-fallback';
      fallback.setAttribute('aria-hidden', 'true');
      fallback.textContent = artGlyph(slotName);
      const name = document.createElement('span');
      name.className = 'pb-art-fallback-name';
      name.textContent = slotName;
      art.append(fallback, name);
    },
    true
  );
  document.addEventListener(
    'scroll',
    () => {
      hideMenu();
      hideArtTip();
    },
    true
  );
  window.addEventListener('resize', () => {
    hideMenu();
    hideArtTip();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (state.menu) hideMenu();
    else if (!byId('pb-tip')?.hidden) hideArtTip();
    else if (!byId('pb-import-modal')?.hidden) closeImportModal();
  });

  window.nyxih?.onBuildsOpen?.(() => {
    hideMenu();
    renderAll();
    void refreshPobSources({ initial: true, reloadCurrent: true });
  });
}

function boot() {
  loadBuilds();
  const build = selectedBuild();
  if (build) resetPresetState(build.data);
  else renderAll();
  bindEvents();
  renderAll();
  void refreshPobSources({ initial: true });
}

boot();
