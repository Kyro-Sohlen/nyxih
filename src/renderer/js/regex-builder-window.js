'use strict';

import AFFIXES from './regex-affixes.js';
import { POE1_AFFIXES } from './regex-affixes-poe1.js';
import POE2_AFFIXES from './regex-affixes-poe2.js';
import {
  GAME_LABEL,
  LOGBOOK_FACTIONS,
  POE1_CATEGORIES,
  POE2_CATEGORIES,
  QUICK_AVOID,
  TABLET_TYPES,
  CATEGORY_PROFILES,
  buildRegex as buildRegexCore,
  parseSavedRegex,
  wantedAffixGroups
} from './regex-core.js';
import { enhanceSelects } from './select-menu.js';

/**
 * PoE stash search is not full regex: each quoted segment is a required match
 * (AND), while alternatives inside one quoted segment are OR. The affix data
 * below is the same generated GGG data used by poe.re (MIT).
 */
const AFFIX_DATA = new Map(
  [...AFFIXES, ...POE1_AFFIXES, ...POE2_AFFIXES].map((entry) => [
    entry.name,
    entry.tokens.map((token) => ({ avoidable: true, ...token }))
  ])
);

let gameProfile = 'poe2';
let appProfile = 'poe2';
let profileOverride = '';
let CATEGORIES = POE2_CATEGORIES;

const state = {
  category: 'waystone',
  core: {
    normal: false,
    magic: false,
    rare: false,
    corrupted: false,
    uncorrupted: false,
    delirious: false,
    unidentified: false,
    blighted: false,
    ravaged: false
  },
  types: new Set(),
  affixes: new Map(),
  affixGroups: [],
  avoid: new Map(),
  hideT17: false,
  sockets: { links: 0, r: 0, g: 0, b: 0 },
  affixSearch: '',
  mode: 'any',
  presetGroup: 'Universal',
  showPresets: false,
  groupTarget: '',
  anyGroupIndex: -1,
  templateLocked: false,
  copySource: '',
  name: '',
  custom: '',
  categories: [],
  regexCategory: '',
  newCategory: false,
  categoryInput: '',
  editingId: '',
  editingName: '',
  extraRaw: [],
  parseNotice: ''
};

const nav = document.getElementById('rb-nav');
const main = document.getElementById('rb-main');
let statusTimer = null;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function category() {
  return CATEGORIES.find((entry) => entry.id === state.category) || CATEGORIES[0];
}

function affixTokensFor(active) {
  const kinds = Array.isArray(active.affixKinds) && active.affixKinds.length ? active.affixKinds : [active.kind];
  const seen = new Set();
  const tokens = [];
  for (const kind of kinds) {
    for (const token of AFFIX_DATA.get(kind) || []) {
      if (seen.has(token.id)) continue;
      seen.add(token.id);
      tokens.push(token);
    }
  }
  return tokens;
}

function affixMarker(token) {
  const kind = token?.affix === 'prefix' || token?.prefix === true
    ? 'prefix'
    : token?.affix === 'suffix' || token?.prefix === false
      ? 'suffix'
      : '';
  if (!kind) return '';
  const label = kind === 'prefix' ? 'Prefix' : 'Suffix';
  return `<b class="rb-affix-tag is-${kind}" title="${label}" aria-label="${label}">${kind === 'prefix' ? 'P' : 'S'}</b>`;
}

function presetTokenMap(entries, tokens) {
  const map = new Map();
  for (const entry of entries || []) {
    if (typeof entry === 'number' && Number.isFinite(entry)) {
      map.set(entry, true);
      continue;
    }
    const needle = String(entry || '').toLowerCase();
    if (!needle) continue;
    for (const token of tokens) {
      if ((token.text || '').toLowerCase().includes(needle) || (token.regex || '').toLowerCase() === needle) {
        map.set(token.id, true);
      }
    }
  }
  return map;
}

function presetTokenGroups(groups, tokens) {
  const result = [];
  for (const group of groups || []) {
    const ids = [...presetTokenMap(group?.ids || group?.tokens || group?.affixes || [], tokens).keys()];
    if (!ids.length) continue;
    const role = group?.role === 'any' || (!group?.role && ids.length > 1) ? 'any' : 'required';
    result.push({ label: String(group?.label || 'Any of these'), ids, role });
  }
  return result;
}

function blankCore(active, overrides = {}) {
  return {
    normal: false,
    magic: false,
    rare: false,
    corrupted: false,
    uncorrupted: false,
    delirious: false,
    unidentified: false,
    blighted: false,
    ravaged: false,
    base: active.base,
    baseToggle: Boolean(active.base),
    ...overrides
  };
}

function buildRegex() {
  const active = category();
  return buildRegexCore({
    active,
    state,
    affixTokens: affixTokensFor(active),
    gameProfile
  });
}

function renderNav() {
  nav.innerHTML = `<div class="rb-nav-heading">Categories</div>` + CATEGORIES.map((entry) => `
    <button class="rb-nav-item ${entry.id === state.category ? 'is-active' : ''}" data-category="${esc(entry.id)}" type="button">
      <strong>${esc(entry.label)}</strong><span>${esc(entry.description)}</span>
    </button>`).join('');
  nav.querySelectorAll('[data-category]').forEach((button) => button.addEventListener('click', () => {
    const next = CATEGORIES.find((entry) => entry.id === button.dataset.category);
    if (!next) return;
    state.category = next.id;
    state.core = blankCore(next);
    state.types = new Set();
    state.affixes = new Map();
    state.affixGroups = [];
    state.groupTarget = '';
    state.anyGroupIndex = -1;
    state.avoid = new Map();
    state.hideT17 = false;
    state.sockets = { links: 0, r: 0, g: 0, b: 0 };
    state.affixSearch = '';
    if (!state.editingId) state.name = '';
    state.preset = '';
    state.presetGroup = 'Universal';
    state.showPresets = false;
    state.templateLocked = false;
    state.copySource = '';
    renderAll();
  }));
}

function coreFieldHtml(field) {
  return `<label class="rb-core-field"><span>${esc(field.label)} <em>min</em></span><input class="rb-input" data-core="${esc(field.key)}" value="${esc(state.core[field.key] ?? '')}" placeholder="${esc(field.placeholder || 'any')}" inputmode="numeric" /></label>`;
}

function presetHtml(preset) {
  const active = state.preset === preset.id;
  const builtIn = Array.isArray(preset.wantGroups) && preset.wantGroups.length > 0;
  return `<button class="rb-preset${active ? ' is-active' : ''}${builtIn ? ' is-template' : ''}" data-preset="${esc(preset.id)}" type="button" aria-pressed="${active}"${builtIn ? ' title="Built-in read-only template — select to view, or use Edit a copy to customize"' : ''}><strong>${esc(preset.label)}</strong><span>${esc(preset.hint)}</span>${builtIn ? '<em class="rb-preset-lock">Read-only template</em>' : ''}</button>`;
}

function presetsHtml(active) {
  if (!active.presets.length) return '';
  const groups = [];
  for (const preset of active.presets) {
    if (preset.group && !groups.includes(preset.group)) groups.push(preset.group);
  }
  if (!groups.length) return `<div class="rb-presets">${active.presets.map(presetHtml).join('')}</div>`;
  const selected = groups.includes(state.presetGroup) ? state.presetGroup : 'all';
  const tabs = ['all', ...groups].map((group) => {
    const label = group === 'all' ? 'All recipes' : group;
    return `<button class="rb-preset-tab${selected === group ? ' is-active' : ''}" data-preset-group="${esc(group)}" type="button" aria-pressed="${selected === group}">${esc(label)}</button>`;
  }).join('');
  const visible = selected === 'all' ? active.presets : active.presets.filter((preset) => preset.group === selected);
  return `<div class="rb-preset-tabs" role="group" aria-label="Tablet recipe groups">${tabs}</div><div class="rb-presets">${visible.map(presetHtml).join('')}</div>`;
}

function selectedAffixEntries() {
  const tokens = affixTokensFor(category());
  const byId = new Map(tokens.map((token) => [token.id, token]));
  const entries = [];
  const groups = wantedAffixGroups(state);
  if (groups.some((group) => group.explicit)) {
    for (const group of groups.filter((entry) => entry.role === 'required')) {
      const token = byId.get(group.ids[0]);
      if (!token) continue;
      entries.push({ token, kind: 'want', groupKey: 'want-required', groupLabel: 'Required', groupAny: false, locked: state.templateLocked });
    }
    for (const group of groups.filter((entry) => entry.role === 'any')) {
      for (const id of group.ids) {
        const token = byId.get(id);
        if (!token) continue;
        entries.push({
          token,
          kind: 'want',
          groupKey: `want-any-${group.index}`,
          groupLabel: group.label || 'Any one matches',
          groupAny: true,
          groupIndex: group.index,
          groupTargeted: state.groupTarget === 'anyone' && Number(state.anyGroupIndex) === group.index,
          locked: state.templateLocked
        });
      }
    }
  } else {
    for (const id of state.affixes.keys()) {
      const token = byId.get(id);
      if (token) entries.push({ token, kind: 'want', locked: state.templateLocked });
    }
  }
  for (const id of state.avoid.keys()) {
    const token = byId.get(id);
    if (token) entries.push({ token, kind: 'avoid', locked: state.templateLocked });
  }
  return entries;
}

function selectedAffixHtml({ token, kind, locked }) {
  const label = token.name || token.text;
  const kindLabel = kind === 'want' ? 'Wanted' : 'Avoided';
  const removeKind = kind === 'want' ? 'wanted' : 'avoided';
  return `<div class="rb-selected ${kind === 'want' ? 'is-want' : 'is-avoid'}" data-selected-affix="${esc(token.id)}" data-selected-kind="${kind}">
    <span class="rb-selected-badge">${kindLabel}</span>
    <span class="rb-selected-copy"><strong title="${esc(label)}">${affixMarker(token)}${esc(label)}</strong><code title="${esc(token.regex)}">${esc(token.regex)}</code></span>
    ${locked ? '' : `<button class="rb-selected-remove" data-remove-affix="${esc(token.id)}" data-remove-kind="${kind}" type="button" title="Remove ${esc(label)} from ${removeKind}" aria-label="Remove ${esc(label)} from ${removeKind}">×</button>`}
  </div>`;
}

function selectedListHtml(entries) {
  if (!entries.length) return '<div class="rb-empty rb-selected-empty">Nothing added yet — choose Want or Avoid on a modifier.</div>';
  let html = '';
  let lastGroup = '';
  for (const entry of entries) {
    const groupKey = entry.kind === 'want' ? entry.groupKey || '' : '';
    if (groupKey && groupKey !== lastGroup) {
      html += `<div class="rb-rule-group"><strong>${esc(entry.groupLabel)}</strong><span>${entry.groupAny ? 'any one matches' : 'required'}</span>${entry.groupAny && !entry.locked ? `<button class="rb-group-target${entry.groupTargeted ? ' is-active' : ''}" data-target-affix-group="${esc(entry.groupIndex)}" type="button" title="New modifiers added as Any one matches join this group">${entry.groupTargeted ? 'Adding here' : 'Add here'}</button>` : ''}</div>`;
      lastGroup = groupKey;
    }
    html += selectedAffixHtml(entry);
  }
  return html;
}

function renderSelectedList() {
  const list = document.getElementById('rb-selected-list');
  if (!list) return;
  list.innerHTML = selectedListHtml(selectedAffixEntries());
}

function renderMain() {
  const active = category();
  const affixes = affixTokensFor(active);
  const availableAffixes = affixes.filter((token) => !state.hideT17 || !token.t17);
  const search = state.affixSearch.trim().toLowerCase();
  const visibleAffixes = availableAffixes.filter((token) => !search || `${token.text} ${token.name} ${token.regex}`.toLowerCase().includes(search));
  const selectedEntries = selectedAffixEntries();
  const selectedCount = selectedEntries.filter((entry) => entry.kind === 'want').length;
  const hiddenCount = selectedEntries.length - selectedCount;
  const groupedEditing = state.groupTarget === 'required' || state.groupTarget === 'anyone';
  const activeEditMode = groupedEditing ? state.groupTarget : (state.mode === 'all' ? 'all' : 'any');
  const t17Count = affixes.filter((token) => token.t17).length;
  const quickAvoid = (active.quickAvoid ? QUICK_AVOID : [])
    .map((group) => ({
      ...group,
      tokens: affixes.filter((token) => group.frags.includes(token.regex))
    }))
    .filter((group) => group.tokens.length);
  main.innerHTML = `
    <div class="rb-main-head">
      <div class="rb-title-row"><div><h2>${esc(active.label)}</h2><p>${esc(active.description)}</p></div>${active.presets.length ? `<button class="rb-preset-tab rb-template-toggle${state.showPresets ? ' is-active' : ''}" id="rb-template-toggle" type="button" aria-expanded="${state.showPresets}">Templates <b>${active.presets.length}</b></button>` : ''}<button class="rb-help" id="rb-help" type="button" title="How this works">?</button></div>
      ${
        state.editingId
          ? `<div class="rb-editing-bar" role="status">
              <span>Editing saved regex <strong id="rb-editing-name">${esc(state.editingName || state.name || 'Untitled')}</strong> — updates save over this file.</span>
              <button class="btn btn-ghost btn-small" id="rb-start-new" type="button">Start new</button>
            </div>`
          : ''
      }
      ${state.templateLocked ? '<div class="rb-editing-bar rb-template-lock-bar" role="status"><span><strong>Built-in template · read-only.</strong> Use <em>Save copy</em> to keep it in your library, or <em>Edit a copy</em> to customize a new version. The original never changes.</span></div>' : ''}
      ${state.copySource ? `<div class="rb-editing-bar rb-copy-bar" role="status"><span>Editing a new copy of <strong>${esc(state.copySource)}</strong> — the built-in template is unchanged. Save to keep your editable copy.</span></div>` : ''}
      ${state.parseNotice ? `<div class="rb-notice" role="status">${esc(state.parseNotice)}</div>` : ''}
      ${state.showPresets ? presetsHtml(active) : ''}
      <div class="rb-options">
        <label class="rb-check"><input type="checkbox" data-core="baseToggle" ${state.core.baseToggle !== false ? 'checked' : ''} /> Require base</label>
        <input class="rb-input rb-base" id="rb-base" value="${esc(state.core.base ?? active.base)}" placeholder="Base type contains…" />
      </div>
    </div>
    <div class="rb-scroll">
      <div class="rb-help-box" id="rb-help-box" hidden>
        Tick the things you want on the item. Values are minimum rolls. The preview below is the exact string to paste into the in-game stash search.
      </div>
      <section class="rb-block">
        <h3>Quick filters</h3>
        <div class="rb-core-grid">
          <div class="rb-core-field"><span>Rarity</span><div class="rb-checks">
            <label class="rb-check"><input type="checkbox" data-core="normal" ${state.core.normal ? 'checked' : ''} /> Normal</label>
            <label class="rb-check"><input type="checkbox" data-core="magic" ${state.core.magic ? 'checked' : ''} /> Magic</label>
            <label class="rb-check"><input type="checkbox" data-core="rare" ${state.core.rare ? 'checked' : ''} /> Rare</label>
          </div></div>
          ${active.kind === 'waystone' || active.kind === 'map' ? `
            <label class="rb-core-field"><span>Tier <em>min – max</em></span><div class="rb-pair"><input class="rb-input" data-core="tierMin" value="${esc(state.core.tierMin ?? '')}" placeholder="min" inputmode="numeric" /><input class="rb-input" data-core="tierMax" value="${esc(state.core.tierMax ?? '')}" placeholder="max" inputmode="numeric" /></div></label>
            ${active.kind === 'waystone' ? `
            <label class="rb-core-field"><span>Revives <em>min – max</em></span><div class="rb-pair"><input class="rb-input" data-core="revivesMin" value="${esc(state.core.revivesMin ?? '')}" placeholder="min" inputmode="numeric" /><input class="rb-input" data-core="revivesMax" value="${esc(state.core.revivesMax ?? '')}" placeholder="max" inputmode="numeric" /></div></label>
            ` : ''}
            <div class="rb-core-field"><span>State</span><div class="rb-checks">
              <label class="rb-check"><input type="checkbox" data-core="corrupted" ${state.core.corrupted ? 'checked' : ''} /> Corrupted</label>
              <label class="rb-check"><input type="checkbox" data-core="uncorrupted" ${state.core.uncorrupted ? 'checked' : ''} /> Uncorrupted</label>
              ${active.kind === 'waystone' ? `
                <label class="rb-check"><input type="checkbox" data-core="delirious" ${state.core.delirious ? 'checked' : ''} /> Delirious</label>
                <label class="rb-check"><input type="checkbox" data-core="unidentified" ${state.core.unidentified ? 'checked' : ''} /> Unidentified</label>
              ` : ''}
              ${active.kind === 'map' ? `
                <label class="rb-check"><input type="checkbox" data-core="unidentified" ${state.core.unidentified ? 'checked' : ''} /> Unidentified</label>
                <label class="rb-check"><input type="checkbox" data-core="blighted" ${state.core.blighted ? 'checked' : ''} /> Blighted</label>
                <label class="rb-check"><input type="checkbox" data-core="ravaged" ${state.core.ravaged ? 'checked' : ''} /> Blight-ravaged</label>
                <label class="rb-check"><input type="checkbox" data-core="nightmare" ${state.core.nightmare ? 'checked' : ''} /> Nightmare (T17)</label>
              ` : ''}
            </div></div>` : ''}
          ${active.kind === 'tablet' ? `
            <label class="rb-core-field"><span>Uses remaining <em>min</em></span><input class="rb-input" data-core="usesMin" value="${esc(state.core.usesMin ?? '')}" placeholder="e.g. 8" inputmode="numeric" /></label>
            <div class="rb-core-field rb-core-types"><span>Tablet type</span><div class="rb-types">${TABLET_TYPES.map(([key, label]) => `<button class="rb-type ${state.types.has(key) ? 'is-active' : ''}" data-type="${key}" type="button">${label}</button>`).join('')}</div></div>` : ''}
          ${active.kind === 'logbook' ? `
            <div class="rb-core-field rb-core-types"><span>Expedition faction</span><div class="rb-types">${LOGBOOK_FACTIONS.map(([key, label]) => `<button class="rb-type ${state.types.has(key) ? 'is-active' : ''}" data-type="${key}" type="button">${label}</button>`).join('')}</div></div>` : ''}
          ${active.sockets ? `
            <div class="rb-core-field rb-core-sockets"><span>Linked group &amp; colours</span>
              <div class="rb-sockets-row">
  <select class="rb-input" id="rb-socket-links" data-socket="links" aria-label="Linked group size">
                  ${[0, 2, 3, 4, 5, 6].map((size) => `<option value="${size}" ${Number(state.sockets.links) === size ? 'selected' : ''}>${size === 0 ? 'Any links' : `${size}-link`}</option>`).join('')}
                </select>
                ${[['r', 'R'], ['g', 'G'], ['b', 'B']].map(([key, label]) => `<label class="rb-socket-num"><span>${label}</span><input class="rb-input" type="number" min="0" max="6" data-socket="${key}" value="${Number(state.sockets[key]) || 0}" aria-label="${label} sockets" /></label>`).join('')}
              </div>
            </div>` : ''}
          ${active.coreFields.map(coreFieldHtml).join('')}
          ${(active.coreFlags || []).map((flag) => `<label class="rb-check rb-inline-check"><input type="checkbox" data-core="${esc(flag.key)}" ${state.core[flag.key] ? 'checked' : ''} /> ${esc(flag.label)}</label>`).join('')}
        </div>
      </section>
      ${availableAffixes.length || selectedEntries.length ? `<section class="rb-block">
        <div class="rb-block-head"><h3>Modifiers</h3></div>
        <div class="rb-mod-mode"><span>Match wanted</span>
          <button class="rb-mode-btn ${activeEditMode === 'all' ? 'is-active' : ''}" data-affix-mode="all" type="button" title="Flat matching: every wanted modifier is required">All</button>
          <button class="rb-mode-btn ${activeEditMode === 'any' ? 'is-active' : ''}" data-affix-mode="any" type="button" title="Flat matching: any one wanted modifier is enough">Any</button>
          <button class="rb-mode-btn ${activeEditMode === 'required' ? 'is-active' : ''}" data-affix-mode="required" type="button" title="New Add picks become separate required modifiers">Required</button>
          <button class="rb-mode-btn ${activeEditMode === 'anyone' ? 'is-active' : ''}" data-affix-mode="anyone" type="button" title="New Add picks become alternatives in the active Any one matches group">Any one matches</button>
          ${groupedEditing ? '<em class="rb-group-mode-note">Required modifiers must all match. Any one modifier under an “Any one matches” heading is enough. All / Any switch to flat matching.</em>' : ''}
        </div>
        ${quickAvoid.length ? `<div class="rb-quick-avoid" role="group" aria-label="Quick avoid presets"><span>Quick avoid:</span>${quickAvoid.map((group) => `<button class="rb-quick-btn" data-quick-avoid="${esc(group.id)}" type="button" title="Hide ${group.tokens.length} matching modifier(s)">${esc(group.label)}</button>`).join('')}</div>` : ''}
        <div class="rb-list-tools">
          <input class="rb-input rb-search" id="rb-affix-search" value="${esc(state.affixSearch)}" placeholder="Search modifiers, e.g. thorns, regen, delirium, sentinel…" />
          ${t17Count ? `<label class="rb-check rb-inline-check"><input type="checkbox" id="rb-hide-t17" ${state.hideT17 ? 'checked' : ''} /> Hide T17-only (${t17Count})</label>` : ''}
        </div>
        <div class="rb-affix-split">
          <div class="rb-affix-col rb-affix-col-left">
            <div class="rb-col-head"><h4>Available</h4></div>
            <div class="rb-affix-list" id="rb-affix-list" aria-label="Available modifiers">
              ${visibleAffixes.map((token) => `<div class="rb-affix ${state.affixes.has(token.id) ? 'is-on' : ''} ${state.avoid.has(token.id) ? 'is-avoid' : ''}" data-affix-row="${token.id}">
                ${state.templateLocked
                  ? '<span class="rb-affix-seg rb-affix-lock" title="Built-in template — choose Edit a copy to change modifiers">Locked</span>'
                  : groupedEditing
                    ? `<span class="rb-affix-seg"><button type="button" class="rb-seg-add ${state.affixes.has(token.id) ? 'is-active' : ''}" data-add-affix="${token.id}" title="${state.affixes.has(token.id) ? 'Already added' : `Add to ${state.groupTarget === 'required' ? 'Required' : 'the active Any one matches group'}`}"${state.affixes.has(token.id) ? ' disabled' : ''}>${state.affixes.has(token.id) ? 'Added' : 'Add'}</button></span>`
                    : `<span class="rb-affix-seg"><button type="button" class="rb-seg-want ${state.affixes.has(token.id) ? 'is-active' : ''}" data-affix="${token.id}" title="Want this modifier">Want</button><button type="button" class="rb-seg-avoid ${state.avoid.has(token.id) ? 'is-active' : ''}" data-avoid="${token.id}" title="Hide items with this modifier">Avoid</button></span>`}
                <span class="rb-affix-copy"><strong>${affixMarker(token)}${esc(token.name || token.text)}</strong>${token.t17 ? '<span class="rb-t17-tag" title="Only rolls on Nightmare/T17 maps">T17</span>' : ''}</span>
                <code title="${esc(token.regex)}">${esc(token.regex)}</code>
              </div>`).join('') || `<div class="rb-empty">${search ? 'No modifiers match that search.' : 'No modifiers available.'}</div>`}
            </div>
          </div>
          <div class="rb-affix-col rb-affix-col-right">
            <div class="rb-selected-head">
              <div class="rb-selected-title">
                <h4>Added</h4>
                <span class="rb-count" id="rb-affix-count" aria-live="polite">${selectedCount} wanted · ${hiddenCount} avoided</span>
              </div>
              <button class="rb-clear-all" id="rb-clear-all" type="button" title="Clear all wanted and avoided modifiers" aria-label="Clear all wanted and avoided modifiers"${selectedEntries.length && !state.templateLocked ? '' : ' disabled'}>Clear all</button>
            </div>
            <div class="rb-selected-list" id="rb-selected-list" aria-label="Added modifiers">
              ${selectedListHtml(selectedEntries)}
            </div>
          </div>
        </div>
      </section>` : ''}
      <section class="rb-block">
        <h3>Extra text</h3>
        <input class="rb-input" id="rb-custom" value="${esc(state.custom)}" placeholder="Anything else that must appear, e.g. Breach or a faction name" />
        ${state.extraRaw.length ? `<p class="rb-extra-note">Kept unchanged from the saved regex: <code>${esc(state.extraRaw.join(' '))}</code></p>` : ''}
      </section>
    </div>
    <div class="rb-preview-wrap">
      <div class="rb-preview-head"><span>Your search string</span><em id="rb-length"></em></div>
      <pre class="rb-preview" id="rb-preview"></pre>
      <p class="rb-hint">Paste into the in-game stash search with Ctrl+F. Each quoted part is a required match.${
        gameProfile === 'poe1'
          ? ' Current maps print “Map (Tier N)”; Nightmare/T17 maps use the Nightmare preset (uncheck “Require base”). Want highlights matching items; Avoid hides any item carrying that modifier. Search only highlights item text — if the map tab looks stale, click into the map class sub-tab again or search a regular dump tab.'
          : ' Waystone/tablet modifiers come from the game data; Want highlights matching items and Avoid hides any item carrying that modifier. Required modifiers must all match; under an “Any one matches” heading, any one listed modifier is enough. Vendor stats follow Any/All; linked sockets are always an extra term.'
      }</p>
      <div class="rb-cat-line">
        <span>Save to category</span>
        <select class="rb-input rb-cat-select" id="rb-category" aria-label="Regex category">
          ${categoryOptionsHtml()}
        </select>
        <input class="rb-input rb-cat-new" id="rb-cat-new" type="text" maxlength="40"
          value="${esc(state.categoryInput)}" placeholder="New category name" spellcheck="false" ${state.newCategory ? '' : 'hidden'} />
      </div>
    </div>
    <div class="rb-actions">
      <input class="rb-input rb-name" id="rb-name" value="${esc(state.name)}" placeholder="${esc(autoName())}" />
      <button class="btn" id="rb-copy" type="button">Copy</button>
      ${state.templateLocked
        ? '<button class="btn btn-brass" id="rb-save" type="button">Save copy</button><button class="btn" id="rb-edit-copy" type="button">Edit a copy</button>'
        : `<button class="btn btn-brass" id="rb-save" type="button">${state.editingId ? 'Update regex' : 'Save regex'}</button>`}
      <span class="rb-status" id="rb-status"></span>
    </div>`;
  if (state.templateLocked) {
    main.querySelectorAll('input[data-core], #rb-base, #rb-name, [data-type], [data-affix-mode], [data-quick-avoid], [data-socket], #rb-custom').forEach((control) => { control.disabled = true; });
  }
  bindMain();
  enhanceSelects(main);
  refreshPreview();
}

function autoName() {
  const labels = category().presets.filter((preset) => preset.id === state.preset).map((preset) => preset.label);
  return [category().label, labels[0]].filter(Boolean).join(' · ').slice(0, 80);
}

function categoryOptionsHtml() {
  const names = [...state.categories];
  if (state.regexCategory && !names.some((name) => name.toLowerCase() === state.regexCategory.toLowerCase())) {
    names.push(state.regexCategory);
  }
  const selected = state.newCategory ? '__new__' : state.regexCategory;
  return [
    `<option value="" ${selected ? '' : 'selected'}>Uncategorized</option>`,
    ...names.map(
      (name) =>
        `<option value="${esc(name)}" ${!state.newCategory && selected.toLowerCase() === name.toLowerCase() ? 'selected' : ''}>${esc(name)}</option>`
    ),
    `<option value="__new__" ${state.newCategory ? 'selected' : ''}>+ New category…</option>`
  ].join('');
}

async function loadCategories() {
  if (typeof window.nyxih.regexCategories !== 'function') return false;
  try {
    const list = await window.nyxih.regexCategories();
    const next = Array.isArray(list) ? list.filter((name) => typeof name === 'string' && name) : [];
    const before = JSON.stringify(state.categories);
    state.categories = next;
    if (state.regexCategory && !state.newCategory && !next.some((name) => name.toLowerCase() === state.regexCategory.toLowerCase())) {
      state.regexCategory = '';
    }
    return before !== JSON.stringify(next);
  } catch {
    return false;
  }
}

function syncCategoryControl() {
  const select = document.getElementById('rb-category');
  if (select) {
    select.innerHTML = categoryOptionsHtml();
    const selected = state.newCategory ? '__new__' : state.regexCategory;
    const match = [...select.options].find((option) => option.value === selected);
    select.value = match ? selected : '';
    select._nyxihSync?.();
  }
  const input = document.getElementById('rb-cat-new');
  if (input) {
    input.hidden = !state.newCategory;
    input.value = state.categoryInput;
  }
}

function refreshPreview() {
  const regex = buildRegex();
  const preview = document.getElementById('rb-preview');
  if (preview) preview.textContent = regex || 'Choose a preset or tick a filter above…';
  const length = document.getElementById('rb-length');
  if (length) {
    length.textContent = `${regex.length}/250`;
    length.classList.toggle('is-over', regex.length > 250);
  }
  const selected = selectedAffixEntries();
  const count = document.getElementById('rb-affix-count');
  if (count) {
    const wanted = selected.filter((entry) => entry.kind === 'want').length;
    count.textContent = `${wanted} wanted · ${selected.length - wanted} avoided`;
  }
  const clearAll = document.getElementById('rb-clear-all');
  if (clearAll) clearAll.disabled = !selected.length;
  const nameField = document.getElementById('rb-name');
  if (nameField) nameField.placeholder = autoName();
}

function note(message, kind = '') {
  const element = document.getElementById('rb-status');
  if (!element) return;
  element.textContent = message;
  element.className = `rb-status ${kind === 'good' ? 'is-good' : kind === 'bad' ? 'is-bad' : ''}`.trim();
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    element.textContent = '';
    element.className = 'rb-status';
  }, 2600);
}

function templatePreset(preset) {
  return Boolean(preset && Array.isArray(preset.wantGroups) && preset.wantGroups.length);
}

function editTemplateCopy() {
  if (!state.templateLocked) return false;
  const preset = category().presets.find((entry) => entry.id === state.preset);
  const baseName = state.name.trim() || autoName();
  const copyName = (baseName.endsWith(' (copy)') ? baseName : `${baseName} (copy)`).slice(0, 80);
  state.templateLocked = false;
  state.copySource = preset?.label || 'Tablet recipe';
  state.preset = '';
  state.name = copyName;
  state.editingId = '';
  state.editingName = '';
  renderMain();
  note('Created an editable copy. The original template is unchanged.');
  return true;
}

function beginGroupEditing(target) {
  if (target !== 'required' && target !== 'anyone') return;
  if (!state.affixGroups.length && state.affixes.size) {
    const ids = [...state.affixes.keys()];
    state.affixGroups = state.mode === 'all'
      ? ids.map((id) => ({ label: '', role: 'required', ids: [id] }))
      : [{ label: '', role: 'any', ids }];
  }
  state.groupTarget = target;
  if (target === 'anyone') {
    const index = state.affixGroups.findIndex((group) => group.role === 'any');
    if (!(Number.isInteger(state.anyGroupIndex) && state.affixGroups[state.anyGroupIndex]?.role === 'any')) state.anyGroupIndex = index;
  }
}

function addGroupedAffix(id) {
  if (state.affixes.has(id)) return false;
  if (state.groupTarget === 'required') {
    state.affixes.set(id, true);
    state.avoid.delete(id);
    state.affixGroups.push({ label: '', role: 'required', ids: [id] });
    return true;
  }
  if (state.groupTarget === 'anyone') {
    let index = Number(state.anyGroupIndex);
    if (!Number.isInteger(index) || !state.affixGroups[index] || state.affixGroups[index].role !== 'any') {
      state.affixGroups.push({ label: '', role: 'any', ids: [] });
      index = state.affixGroups.length - 1;
      state.anyGroupIndex = index;
    }
    state.affixes.set(id, true);
    state.avoid.delete(id);
    state.affixGroups[index].ids.push(id);
    return true;
  }
  return false;
}

function bindMain() {
  main.querySelector('#rb-start-new')?.addEventListener('click', () => startNewRegex());
  main.querySelectorAll('[data-core]').forEach((input) => input.addEventListener('input', () => {
    const key = input.dataset.core;
    if (input.type === 'checkbox') {
      const value = input.checked;
      if (key === 'baseToggle') state.core.baseToggle = value;
      else state.core[key] = value;
      if (key === 'corrupted' && value) {
        state.core.uncorrupted = false;
        const other = main.querySelector('[data-core="uncorrupted"]');
        if (other) other.checked = false;
      }
      if (key === 'uncorrupted' && value) {
        state.core.corrupted = false;
        const other = main.querySelector('[data-core="corrupted"]');
        if (other) other.checked = false;
      }
      if (key === 'nightmare' && value) {
        // Nightmare maps do not print "Map (Tier N)"; the base term would hide them.
        state.core.baseToggle = false;
        const baseToggle = main.querySelector('[data-core="baseToggle"]');
        if (baseToggle) baseToggle.checked = false;
      }
    } else {
      state.core[key] = input.value.trim();
    }
    refreshPreview();
  }));
  main.querySelector('#rb-base')?.addEventListener('input', (event) => {
    state.core.base = event.target.value;
    refreshPreview();
  });
  main.querySelector('#rb-custom')?.addEventListener('input', (event) => {
    state.custom = event.target.value;
    refreshPreview();
  });
  main.querySelectorAll('[data-type]').forEach((button) => button.addEventListener('click', () => {
    const type = button.dataset.type;
    if (state.types.has(type)) state.types.delete(type);
    else state.types.add(type);
    button.classList.toggle('is-active', state.types.has(type));
    refreshPreview();
  }));
  const syncModifierRow = (row) => {
    if (!row) return;
    const id = Number(row.dataset.affixRow);
    const wanted = state.affixes.has(id);
    const avoided = state.avoid.has(id);
    row.classList.toggle('is-on', wanted);
    row.classList.toggle('is-avoid', avoided);
    row.querySelector('[data-affix]')?.classList.toggle('is-active', wanted);
    row.querySelector('[data-avoid]')?.classList.toggle('is-active', avoided);
  };
  main.querySelectorAll('[data-affix]').forEach((button) => button.addEventListener('click', () => {
    const id = Number(button.dataset.affix);
    if (state.affixes.has(id)) state.affixes.delete(id);
    else {
      state.affixes.set(id, true);
      state.avoid.delete(id);
    }
    for (const group of state.affixGroups || []) group.ids = group.ids.filter((entry) => entry !== id);
    syncModifierRow(button.closest('.rb-affix'));
    renderSelectedList();
    refreshPreview();
  }));
  main.querySelectorAll('[data-avoid]').forEach((button) => button.addEventListener('click', () => {
    const id = Number(button.dataset.avoid);
    if (state.avoid.has(id)) state.avoid.delete(id);
    else {
      state.avoid.set(id, true);
      state.affixes.delete(id);
    }
    for (const group of state.affixGroups || []) group.ids = group.ids.filter((entry) => entry !== id);
    syncModifierRow(button.closest('.rb-affix'));
    renderSelectedList();
    refreshPreview();
  }));
  main.querySelector('#rb-selected-list')?.addEventListener('click', (event) => {
    const target = event.target.closest('[data-target-affix-group]');
    if (target) {
      const index = Number(target.dataset.targetAffixGroup);
      if (Number.isInteger(index) && state.affixGroups[index]?.role === 'any') {
        const scroll = main.querySelector('.rb-scroll')?.scrollTop || 0;
        state.groupTarget = 'anyone';
        state.anyGroupIndex = index;
        renderMain();
        const next = main.querySelector('.rb-scroll');
        if (next) next.scrollTop = scroll;
      }
      return;
    }
    const button = event.target.closest('[data-remove-affix]');
    if (!button) return;
    const id = Number(button.dataset.removeAffix);
    if (!Number.isFinite(id)) return;
    state.affixes.delete(id);
    state.avoid.delete(id);
    for (const group of state.affixGroups || []) group.ids = group.ids.filter((entry) => entry !== id);
    syncModifierRow(main.querySelector(`[data-affix-row="${id}"]`));
    renderSelectedList();
    refreshPreview();
  });
  main.querySelector('#rb-clear-all')?.addEventListener('click', () => {
    if (!state.affixes.size && !state.avoid.size) return;
    state.affixes.clear();
    state.affixGroups = [];
    state.groupTarget = '';
    state.anyGroupIndex = -1;
    state.avoid.clear();
    main.querySelectorAll('[data-affix-row]').forEach((row) => syncModifierRow(row));
    renderSelectedList();
    refreshPreview();
  });
  main.querySelectorAll('[data-quick-avoid]').forEach((button) => button.addEventListener('click', () => {
    const group = QUICK_AVOID.find((entry) => entry.id === button.dataset.quickAvoid);
    if (!group) return;
    for (const token of affixTokensFor(category())) {
      if (!group.frags.includes(token.regex)) continue;
      state.avoid.set(token.id, true);
      state.affixes.delete(token.id);
      for (const group of state.affixGroups || []) group.ids = group.ids.filter((entry) => entry !== token.id);
    }
    renderMain();
  }));
  main.querySelector('#rb-hide-t17')?.addEventListener('change', (event) => {
    state.hideT17 = event.target.checked;
    renderMain();
  });
  main.querySelectorAll('[data-socket]').forEach((input) => input.addEventListener('input', () => {
    const key = input.dataset.socket;
    state.sockets = {
      ...state.sockets,
      [key]: Math.max(0, Math.min(6, Number(input.value) || 0))
    };
    refreshPreview();
  }));
  main.querySelector('#rb-affix-search')?.addEventListener('input', (event) => {
    state.affixSearch = event.target.value;
    const search = state.affixSearch.trim().toLowerCase();
    main.querySelectorAll('[data-affix-row]').forEach((row) => {
      const text = row.textContent.toLowerCase();
      row.hidden = Boolean(search) && !text.includes(search);
    });
  });
  main.querySelectorAll('[data-preset]').forEach((button) => button.addEventListener('click', () => {
    const preset = category().presets.find((entry) => entry.id === button.dataset.preset);
    if (!preset) return;
    const builtIn = templatePreset(preset);
    state.showPresets = false;
    state.preset = preset.id;
    state.templateLocked = builtIn;
    state.copySource = '';
    if (builtIn) {
      state.editingId = '';
      state.editingName = '';
      state.name = '';
    }
    state.core = blankCore(category(), preset.core || {});
    state.types = new Set(preset.types || []);
    const tokens = affixTokensFor(category());
    const affixes = presetTokenMap([...(preset.affixes || []), ...(preset.want || [])], tokens);
    state.affixGroups = presetTokenGroups(preset.wantGroups, tokens);
    for (const group of state.affixGroups) for (const id of group.ids) affixes.set(id, true);
    state.affixes = affixes;
    state.anyGroupIndex = state.affixGroups.findIndex((group) => group.role === 'any');
    state.groupTarget = state.anyGroupIndex >= 0 ? 'anyone' : state.affixGroups.length ? 'required' : '';
    state.avoid = presetTokenMap([...(preset.avoid || []), ...(preset.avoidText || [])], tokens);
    state.mode = preset.mode || 'any';
    state.hideT17 = false;
    state.sockets = { links: 0, r: 0, g: 0, b: 0 };
    state.affixSearch = '';
    renderMain();
  }));
  main.querySelectorAll('[data-affix-mode]').forEach((button) => button.addEventListener('click', () => {
    if (state.templateLocked) return;
    const mode = button.dataset.affixMode;
    if (mode === 'required' || mode === 'anyone') {
      beginGroupEditing(mode);
    } else if (mode === 'all' || mode === 'any') {
      state.mode = mode;
      state.affixGroups = [];
      state.groupTarget = '';
      state.anyGroupIndex = -1;
    } else return;
    renderMain();
  }));
  main.querySelectorAll('[data-add-affix]').forEach((button) => button.addEventListener('click', () => {
    if (state.templateLocked) return;
    const id = Number(button.dataset.addAffix);
    if (!Number.isFinite(id) || !addGroupedAffix(id)) return;
    const scroll = main.querySelector('.rb-scroll')?.scrollTop || 0;
    renderMain();
    const next = main.querySelector('.rb-scroll');
    if (next) next.scrollTop = scroll;
  }));
  main.querySelectorAll('[data-preset-group]').forEach((button) => button.addEventListener('click', () => {
    state.presetGroup = button.dataset.presetGroup;
    renderMain();
  }));
  main.querySelector('#rb-template-toggle')?.addEventListener('click', () => {
    state.showPresets = !state.showPresets;
    renderMain();
  });
  main.querySelector('#rb-help')?.addEventListener('click', () => {
    const box = main.querySelector('#rb-help-box');
    if (box) box.hidden = !box.hidden;
  });
  main.querySelector('#rb-edit-copy')?.addEventListener('click', () => editTemplateCopy());
  document.getElementById('rb-copy')?.addEventListener('click', async () => {
    const regex = buildRegex();
    if (!regex) return note('Nothing to copy yet.', 'bad');
    if (regex.length > 250) return note('Search string is over 250 characters.', 'bad');
    await window.nyxih.libraryCopy(regex);
    note('Copied.', 'good');
  });
  document.getElementById('rb-save')?.addEventListener('click', async () => {
    const regex = buildRegex();
    if (!regex) return note('Nothing to save yet.', 'bad');
    if (regex.length > 250) return note('Search string is over 250 characters.', 'bad');
    let category = state.regexCategory;
    if (state.newCategory) {
      category = state.categoryInput.trim();
      if (!category) return note('Enter a category name.', 'bad');
    }
    const editing = Boolean(state.editingId);
    const savingTemplateCopy = state.templateLocked || Boolean(state.copySource);
    try {
      const payload = {
        kind: 'regex',
        name: (state.name.trim() || autoName() || 'Regex').slice(0, 80),
        body: regex,
        category
      };
      if (editing) payload.id = state.editingId;
      const result = await window.nyxih.librarySave(payload);
      await loadCategories();
      const savedCategory = category
        ? state.categories.find((entry) => entry.toLowerCase() === category.toLowerCase())
        : '';
      state.regexCategory = (result && result.category) || savedCategory || category;
      state.newCategory = false;
      state.categoryInput = '';
      if (savingTemplateCopy) {
        state.templateLocked = false;
        state.copySource = '';
        state.preset = '';
        state.editingId = (result && result.id) || state.editingId;
        state.name = (result && result.name) || state.name;
        state.editingName = state.name;
        renderAll();
        note(state.regexCategory ? `Saved an editable copy to ${state.regexCategory}.` : 'Saved an editable copy.', 'good');
        return;
      }
      if (editing) {
        state.editingId = (result && result.id) || state.editingId;
        state.name = (result && result.name) || state.name;
        state.editingName = state.name;
        const nameInput = document.getElementById('rb-name');
        if (nameInput) nameInput.value = state.name;
        const editingName = document.getElementById('rb-editing-name');
        if (editingName) editingName.textContent = state.name || 'Untitled';
      } else {
        state.name = '';
        const nameInput = document.getElementById('rb-name');
        if (nameInput) nameInput.value = '';
      }
      syncCategoryControl();
      if (editing) note(state.regexCategory ? `Updated in ${state.regexCategory}.` : 'Updated.', 'good');
      else note(state.regexCategory ? `Saved to ${state.regexCategory}.` : 'Saved.', 'good');
    } catch (error) {
      const message = String(error && error.message ? error.message : error || '')
        .replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/i, '')
        .trim();
      note(`Save failed: ${message || 'unknown error'}`, 'bad');
    }
  });
  main.querySelector('#rb-affix-search')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault();
  });
  document.getElementById('rb-name')?.addEventListener('input', (event) => {
    state.name = event.target.value;
    const editingName = document.getElementById('rb-editing-name');
    if (editingName) editingName.textContent = state.name || 'Untitled';
  });
  document.getElementById('rb-category')?.addEventListener('change', (event) => {
    state.newCategory = event.target.value === '__new__';
    if (!state.newCategory) {
      state.regexCategory = event.target.value;
      state.categoryInput = '';
    }
    const input = document.getElementById('rb-cat-new');
    if (input) {
      input.hidden = !state.newCategory;
      if (state.newCategory) input.focus();
      else input.value = '';
    }
  });
  document.getElementById('rb-cat-new')?.addEventListener('input', (event) => {
    state.categoryInput = event.target.value;
  });
}

function renderAll() {
  renderNav();
  renderMain();
}

function startNewRegex() {
  if (gameProfile !== appProfile) applyGame(appProfile);
  profileOverride = '';
  const active = category();
  state.core = blankCore(active);
  state.types = new Set();
  state.affixes = new Map();
  state.affixGroups = [];
  state.groupTarget = '';
  state.anyGroupIndex = -1;
  state.avoid = new Map();
  state.hideT17 = false;
  state.sockets = { links: 0, r: 0, g: 0, b: 0 };
  state.affixSearch = '';
  state.mode = 'any';
  state.name = '';
  state.custom = '';
  state.extraRaw = [];
  state.preset = '';
  state.presetGroup = 'Universal';
  state.showPresets = false;
  state.templateLocked = false;
  state.copySource = '';
  state.editingId = '';
  state.editingName = '';
  state.parseNotice = '';
  state.regexCategory = '';
  state.newCategory = false;
  state.categoryInput = '';
  renderAll();
  note('Started a new regex.');
}

function applyLoadedRegex(payload) {
  const body = String(payload && payload.body != null ? payload.body : '');
  const parsed = parseSavedRegex({
    regex: body,
    profiles: CATEGORY_PROFILES,
    tokensFor: (active) => affixTokensFor(active),
    preferredProfile: appProfile,
    preferredCategoryId: state.category
  });
  if (!parsed) return false;
  if (parsed.profile !== gameProfile) applyGame(parsed.profile);
  profileOverride = parsed.profile !== appProfile ? parsed.profile : '';
  const active = CATEGORIES.find((entry) => entry.id === parsed.categoryId) || CATEGORIES[0];
  state.category = active.id;
  state.core = { ...blankCore(active), ...(parsed.state.core || {}) };
  state.types = new Set(parsed.state.types || []);
  state.affixes = new Map(parsed.state.affixes || []);
  state.affixGroups = Array.isArray(parsed.state.affixGroups) ? parsed.state.affixGroups.map((group) => ({ label: group.label || '', role: group.role === 'any' ? 'any' : 'required', ids: Array.isArray(group.ids) ? group.ids.slice() : [] })) : [];
  state.anyGroupIndex = state.affixGroups.findIndex((group) => group.role === 'any');
  state.groupTarget = state.anyGroupIndex >= 0 ? 'anyone' : state.affixGroups.length ? 'required' : '';
  state.avoid = new Map(parsed.state.avoid || []);
  state.hideT17 = false;
  state.sockets = { links: 0, r: 0, g: 0, b: 0, ...(parsed.state.sockets || {}) };
  state.affixSearch = '';
  state.mode = parsed.state.mode || 'any';
  state.name = String(payload && payload.name ? payload.name : '');
  state.custom = String(parsed.state.custom || '');
  state.extraRaw = Array.isArray(parsed.state.extraRaw) ? parsed.state.extraRaw.slice() : [];
  state.preset = '';
  state.presetGroup = 'Universal';
  state.showPresets = false;
  state.templateLocked = false;
  state.copySource = '';
  state.regexCategory = String(payload && payload.category ? payload.category : '');
  state.newCategory = false;
  state.categoryInput = '';
  state.editingId = payload && payload.id ? String(payload.id) : '';
  state.editingName = state.name;
  if (state.extraRaw.length) {
    state.parseNotice = "Some terms weren't recognised; they are kept unchanged under Extra text.";
  } else if (!parsed.exact) {
    state.parseNotice = 'Settings were reconstructed from the saved string; the rebuilt regex may differ slightly.';
  } else {
    state.parseNotice = '';
  }
  renderAll();
  if (state.parseNotice) note('Loaded saved regex — check the note under the header.');
  else note('Loaded saved regex settings.', 'good');
  return true;
}

async function loadSavedRegex(payload) {
  await loadCategories();
  applyLoadedRegex(payload);
}

function applyGame(game) {
  const next = game === 'poe1' ? 'poe1' : 'poe2';
  gameProfile = next;
  CATEGORIES = next === 'poe1' ? POE1_CATEGORIES : POE2_CATEGORIES;
  const label = document.getElementById('rb-game-label');
  if (label) label.textContent = GAME_LABEL[next];
  const active = CATEGORIES[0];
  state.category = active.id;
  state.core = blankCore(active);
  state.types = new Set();
  state.affixes = new Map();
  state.affixGroups = [];
  state.groupTarget = '';
  state.anyGroupIndex = -1;
  state.avoid = new Map();
  state.hideT17 = false;
  state.sockets = { links: 0, r: 0, g: 0, b: 0 };
  state.affixSearch = '';
  state.name = '';
  state.preset = '';
  state.presetGroup = 'Universal';
  state.showPresets = false;
  state.templateLocked = false;
  state.copySource = '';
  state.mode = 'any';
  state.custom = '';
  state.extraRaw = [];
  state.regexCategory = '';
  state.newCategory = false;
  state.categoryInput = '';
  state.editingId = '';
  state.editingName = '';
  state.parseNotice = '';
  renderAll();
}

async function boot() {
  let game = 'poe2';
  try {
    const snapshot = await window.nyxih.getState();
    game = snapshot?.settings?.gameProfile || snapshot?.gameProfile || 'poe2';
  } catch {
    /* default to PoE2 when the main process is unavailable */
  }
  appProfile = game;
  await loadCategories();
  applyGame(game);
  if (typeof window.nyxih.onState === 'function') {
    window.nyxih.onState((snapshot) => {
      const next = snapshot?.settings?.gameProfile;
      if (!next) return;
      appProfile = next;
      if (profileOverride) return;
      if (next !== gameProfile) applyGame(next);
    });
  }
  if (typeof window.nyxih.onRegexBuilderLoad === 'function') {
    window.nyxih.onRegexBuilderLoad((payload) => {
      if (payload) void loadSavedRegex(payload);
    });
  }
  try {
    if (typeof window.nyxih.regexBuilderInitial === 'function') {
      const initial = await window.nyxih.regexBuilderInitial();
      if (initial) await loadSavedRegex(initial);
    }
  } catch {
    /* no initial saved regex to load */
  }
  window.addEventListener('focus', async () => {
    if (await loadCategories()) syncCategoryControl();
  });
}

document.getElementById('rb-close').addEventListener('click', () => window.nyxih.closeRegexBuilder());
void boot();
