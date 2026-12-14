'use strict';

import AFFIXES from './regex-affixes.js';

/**
 * PoE stash search is not full regex: each quoted segment is a required match
 * (AND), while alternatives inside one quoted segment are OR. The affix data
 * below is the same generated GGG data used by poe.re (MIT).
 */
const AFFIX_DATA = new Map(AFFIXES.map((entry) => [entry.name, entry.tokens]));

const CATEGORIES = [
  {
    id: 'waystone',
    label: 'Waystones / Maps',
    description: 'Pick a preset, or choose exactly which map mods you want to avoid or farm.',
    base: 'Waystone',
    kind: 'waystone',
    coreFields: [
      { key: 'rarityMin', label: 'Item rarity', pattern: 'm rar.*', suffix: '%', placeholder: 'e.g. 50' },
      { key: 'packMin', label: 'Pack size', pattern: 'k s.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'effectivenessMin', label: 'Monster effectiveness', pattern: 'r ef.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'monsterRarityMin', label: 'Monster rarity', pattern: 'r rar.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'dropMin', label: 'Waystone drop chance', pattern: 'p c.*', suffix: '%', placeholder: 'e.g. 100' }
    ],
    presets: [
      { id: 'balanced', label: 'Juicy rare maps', hint: 'Rare, 50%+ rarity, 20%+ pack size', core: { rare: true, rarityMin: '50', packMin: '20' } },
      { id: 'drops', label: 'Waystone drops', hint: 'Rare, 100%+ drop chance', core: { rare: true, dropMin: '100' } },
      { id: 'pack', label: 'Pack size', hint: 'Rare, 25%+ pack size', core: { rare: true, packMin: '25' } }
    ]
  },
  {
    id: 'tablet',
    label: 'Tablets',
    description: 'Filter by tablet mechanic, rarity, uses remaining and specific affixes.',
    base: 'Tablet',
    kind: 'tablet',
    coreFields: [],
    presets: [
      { id: 'breach', label: 'Breach tablets', hint: 'Rare Breach tablets', core: { rare: true }, types: ['breach'] },
      { id: 'expedition', label: 'Expedition tablets', hint: 'Rare Expedition tablets', core: { rare: true }, types: ['expedition'] },
      { id: 'ritual', label: 'Ritual tablets', hint: 'Rare Ritual tablets', core: { rare: true }, types: ['ritual'] }
    ]
  },
  {
    id: 'logbook',
    label: 'Expedition Logbooks',
    description: 'Area level, yield stats, remnants and factions.',
    base: 'Expedition Logbook',
    kind: 'logbook',
    coreFields: [
      { key: 'areaMin', label: 'Area level', pattern: 'Area Level:?\\s*', suffix: '', placeholder: 'e.g. 80' },
      { key: 'rarityMin', label: 'Item rarity', pattern: 'm rar.*', suffix: '%', placeholder: 'e.g. 50' },
      { key: 'packMin', label: 'Pack size', pattern: 'k s.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'effectivenessMin', label: 'Monster effectiveness', pattern: 'r ef.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'monsterRarityMin', label: 'Monster rarity', pattern: 'r rar.*', suffix: '%', placeholder: 'e.g. 20' }
    ],
    presets: [
      { id: 'highlevel', label: 'High area level', hint: 'Level 80+', core: { areaMin: '80' } },
      { id: 'rare', label: 'Rare logbooks', hint: 'Rare', core: { rare: true } }
    ]
  },
  {
    id: 'relic',
    label: 'Relics',
    description: 'Sanctum relics — maximum Life, Honour, Sacred Water, movement and relic drops.',
    base: 'Relic',
    kind: 'relic',
    coreFields: [],
    presets: []
  },
  {
    id: 'other',
    label: 'Other area items',
    description: 'A flexible base for invitations, keys and other searchable items.',
    base: '',
    kind: 'other',
    coreFields: [],
    presets: []
  }
];

const TABLET_TYPES = [
  ['breach', 'Breach', 'eac'],
  ['expedition', 'Expedition', 'xped'],
  ['ritual', 'Ritual', 'tual'],
  ['delirium', 'Delirium', 'liri'],
  ['abyss', 'Abyss', 'byss'],
  ['temple', 'Temple', 'empl'],
  ['overseer', 'Overseer', 'eer'],
  ['irradiated', 'Irradiated', 'rra']
];

const state = {
  category: 'waystone',
  core: { normal: false, magic: false, rare: false, corrupted: false, uncorrupted: false, delirious: false },
  types: new Set(),
  affixes: new Map(),
  affixSearch: '',
  mode: 'any',
  name: '',
  custom: ''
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
function quote(value) {
  return `"${value}"`;
}
function numberValue(value) {
  const number = Number.parseInt(String(value || '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(number) ? Math.max(0, Math.min(999, number)) : null;
}
function minNumberPattern(n) {
  const value = Math.max(0, Math.min(999, n));
  const digits = String(value);
  const length = digits.length;
  const parts = [];
  for (let index = 0; index < length; index += 1) {
    const prefix = digits.slice(0, index);
    const digit = Number(digits[index]);
    // At the first differing position, choose a strictly larger digit, then
    // any suffix. Numbers sharing the exact prefix continue to the next digit.
    if (digit < 9) {
      parts.push(`${prefix}[${digit + 1}-9][0-9]{${length - index - 1}}`);
    }
  }
  parts.push(value.toString());
  // Any number with more digits is necessarily larger.
  parts.push(`[1-9][0-9]{${length},}`);
  return `(?:${[...new Set(parts)].join('|')})`;
}
function rangePattern(raw) {
  const minRaw = numberValue(raw);
  if (minRaw === null) return '';
  return minNumberPattern(minRaw);
}

function generateCoreRegex() {
  const parts = [];
  const active = category();
  const core = state.core;
  const rarity = [];
  if (core.normal) rarity.push('n');
  if (core.magic) rarity.push('m');
  if (core.rare) rarity.push('r');
  if (rarity.length && rarity.length < 3) {
    parts.push(quote(`y: ${rarity.length === 1 ? rarity[0] : `(${rarity.join('|')})`}`));
  }
  if (active.kind === 'waystone') {
    const minTier = numberValue(core.tierMin);
    const maxTier = numberValue(core.tierMax);
    if (minTier !== null || maxTier !== null) {
      const low = Math.min(minTier ?? 1, maxTier ?? 16);
      const high = Math.max(minTier ?? low, maxTier ?? low);
      if (low > 1 || high < 16) parts.push(quote(`er (?:${rangeBetween(low, high)})\\)`));
    }
    const minRevives = numberValue(core.revivesMin);
    const maxRevives = numberValue(core.revivesMax);
    if (minRevives !== null || maxRevives !== null) {
      const low = Math.min(minRevives ?? 0, maxRevives ?? 6);
      const high = Math.max(minRevives ?? low, maxRevives ?? low);
      if (low > 0 || high < 6) parts.push(quote(`le: (?:${rangeBetween(low, high)})`));
    }
  }
  if (active.kind === 'tablet') {
    const minUses = numberValue(core.usesMin);
    if (minUses !== null) parts.push(quote(`${minNumberPattern(minUses)} us`));
    const types = TABLET_TYPES.filter(([key]) => state.types.has(key)).map(([_key, _label, pattern]) => pattern);
    if (types.length) parts.push(quote(types.length === 1 ? types[0] : `(?:${types.join('|')})`));
  }
  for (const field of active.coreFields) {
    const raw = state.core[field.key];
    const number = rangePattern(raw);
    if (!number) continue;
    parts.push(quote(`${field.pattern}${number}${field.suffix || ''}`));
  }
  if (core.delirious) parts.push(quote('delir'));
  if (core.corrupted && !core.uncorrupted) parts.push(quote('corr'));
  if (core.uncorrupted && !core.corrupted) parts.push(quote('!corr'));
  return parts;
}

function rangeBetween(low, high) {
  // Tier and revive ranges are tiny, so enumerate them. This avoids malformed
  // ranges like "89" (which matched the literal text 89 instead of 8 or 9).
  if (high - low <= 80) {
    return `(?:${Array.from({ length: high - low + 1 }, (_value, index) => low + index).join('|')})`;
  }
  return `(?:${minNumberPattern(low)})`;
}

function generateAffixRegex() {
  const tokens = AFFIX_DATA.get(category().kind) || [];
  const selected = tokens.filter((token) => state.affixes.has(token.id));
  if (!selected.length) return null;
  if (state.mode === 'all') return selected.map((token) => quote(token.regex));
  return [quote(selected.map((token) => token.regex).join('|'))];
}

function buildRegex() {
  const parts = [];
  const base = state.core.baseToggle === false ? '' : (state.core.base ?? category().base);
  if (base) parts.push(quote(base));
  parts.push(...generateCoreRegex());
  const affix = generateAffixRegex();
  if (affix) parts.push(...affix);
  if (state.custom.trim()) parts.push(quote(state.custom.trim()));
  return parts.filter(Boolean).join(' ');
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
    state.core = { normal: false, magic: false, rare: false, corrupted: false, uncorrupted: false, delirious: false, base: next.base, baseToggle: Boolean(next.base) };
    state.types = new Set();
    state.affixes = new Map();
    state.affixSearch = '';
    state.name = '';
    state.preset = '';
    renderAll();
  }));
}

function coreFieldHtml(field) {
  return `<label class="rb-core-field"><span>${esc(field.label)} <em>min</em></span><input class="rb-input" data-core="${esc(field.key)}" value="${esc(state.core[field.key] ?? '')}" placeholder="${esc(field.placeholder || 'any')}" inputmode="numeric" /></label>`;
}

function presetHtml(preset) {
  return `<button class="rb-preset" data-preset="${esc(preset.id)}" type="button"><strong>${esc(preset.label)}</strong><span>${esc(preset.hint)}</span></button>`;
}

function renderMain() {
  const active = category();
  const affixes = AFFIX_DATA.get(active.kind) || [];
  const search = state.affixSearch.trim().toLowerCase();
  const visibleAffixes = affixes.filter((token) => !search || `${token.text} ${token.name} ${token.regex}`.toLowerCase().includes(search));
  const selectedCount = [...state.affixes.keys()].filter((id) => affixes.some((token) => token.id === id)).length;
  main.innerHTML = `
    <div class="rb-main-head">
      <div class="rb-title-row"><div><h2>${esc(active.label)}</h2><p>${esc(active.description)}</p></div><button class="rb-help" id="rb-help" type="button" title="How this works">?</button></div>
      ${active.presets.length ? `<div class="rb-presets">${active.presets.map(presetHtml).join('')}</div>` : ''}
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
          ${active.kind === 'waystone' ? `
            <label class="rb-core-field"><span>Tier <em>min – max</em></span><div class="rb-pair"><input class="rb-input" data-core="tierMin" value="${esc(state.core.tierMin ?? '')}" placeholder="min" inputmode="numeric" /><input class="rb-input" data-core="tierMax" value="${esc(state.core.tierMax ?? '')}" placeholder="max" inputmode="numeric" /></div></label>
            <label class="rb-core-field"><span>Revives <em>min – max</em></span><div class="rb-pair"><input class="rb-input" data-core="revivesMin" value="${esc(state.core.revivesMin ?? '')}" placeholder="min" inputmode="numeric" /><input class="rb-input" data-core="revivesMax" value="${esc(state.core.revivesMax ?? '')}" placeholder="max" inputmode="numeric" /></div></label>
            <div class="rb-core-field"><span>State</span><div class="rb-checks">
              <label class="rb-check"><input type="checkbox" data-core="corrupted" ${state.core.corrupted ? 'checked' : ''} /> Corrupted</label>
              <label class="rb-check"><input type="checkbox" data-core="uncorrupted" ${state.core.uncorrupted ? 'checked' : ''} /> Uncorrupted</label>
              <label class="rb-check"><input type="checkbox" data-core="delirious" ${state.core.delirious ? 'checked' : ''} /> Delirious</label>
            </div></div>` : ''}
          ${active.kind === 'tablet' ? `
            <label class="rb-core-field"><span>Uses remaining <em>min</em></span><input class="rb-input" data-core="usesMin" value="${esc(state.core.usesMin ?? '')}" placeholder="e.g. 8" inputmode="numeric" /></label>
            <div class="rb-core-field rb-core-types"><span>Tablet type</span><div class="rb-types">${TABLET_TYPES.map(([key, label]) => `<button class="rb-type ${state.types.has(key) ? 'is-active' : ''}" data-type="${key}" type="button">${label}</button>`).join('')}</div></div>` : ''}
          ${active.coreFields.map(coreFieldHtml).join('')}
        </div>
      </section>
      ${affixes.length ? `<section class="rb-block">
        <div class="rb-block-head"><h3>Specific modifiers</h3><span class="rb-count" id="rb-affix-count">${selectedCount} selected</span></div>
        <div class="rb-mod-mode"><span>Match modifiers</span>
          <button class="rb-mode-btn ${state.mode === 'all' ? 'is-active' : ''}" data-affix-mode="all" type="button">All</button>
          <button class="rb-mode-btn ${state.mode === 'any' ? 'is-active' : ''}" data-affix-mode="any" type="button">Any</button>
        </div>
        <input class="rb-input rb-search" id="rb-affix-search" value="${esc(state.affixSearch)}" placeholder="Search modifiers, e.g. rarity, armour, breach…" />
        <div class="rb-affix-list" id="rb-affix-list">
          ${visibleAffixes.map((token) => `<label class="rb-affix ${state.affixes.has(token.id) ? 'is-on' : ''}" data-affix-row="${token.id}">
            <input type="checkbox" data-affix="${token.id}" ${state.affixes.has(token.id) ? 'checked' : ''} />
            <span class="rb-affix-copy"><strong>${esc(token.name || token.text)}</strong>${token.text && token.text !== token.name ? `<span>${esc(token.text)}</span>` : ''}</span>
            <code>${esc(token.regex)}</code>
          </label>`).join('') || '<div class="rb-empty">No modifiers match that search.</div>'}
        </div>
      </section>` : ''}
      <section class="rb-block">
        <h3>Extra text</h3>
        <input class="rb-input" id="rb-custom" value="${esc(state.custom)}" placeholder="Anything else that must appear, e.g. Breach or a faction name" />
      </section>
    </div>
    <div class="rb-preview-wrap">
      <div class="rb-preview-head"><span>Your search string</span><em id="rb-length"></em></div>
      <pre class="rb-preview" id="rb-preview"></pre>
      <p class="rb-hint">Paste into the in-game stash search with Ctrl+F. Each quoted part is a required match.</p>
    </div>
    <div class="rb-actions">
      <input class="rb-input rb-name" id="rb-name" value="${esc(state.name)}" placeholder="${esc(autoName())}" />
      <button class="btn" id="rb-copy" type="button">Copy</button>
      <button class="btn btn-brass" id="rb-save" type="button">Save regex</button>
      <span class="rb-status" id="rb-status"></span>
    </div>`;
  bindMain();
  refreshPreview();
}

function autoName() {
  const labels = category().presets.filter((preset) => preset.id === state.preset).map((preset) => preset.label);
  return [category().label, labels[0]].filter(Boolean).join(' · ').slice(0, 80);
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
  const count = document.getElementById('rb-affix-count');
  if (count) {
    const tokens = AFFIX_DATA.get(category().kind) || [];
    count.textContent = `${[...state.affixes.keys()].filter((id) => tokens.some((token) => token.id === id)).length} selected`;
  }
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

function bindMain() {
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
  main.querySelectorAll('[data-affix]').forEach((checkbox) => checkbox.addEventListener('change', () => {
    const id = Number(checkbox.dataset.affix);
    if (checkbox.checked) state.affixes.set(id, true);
    else state.affixes.delete(id);
    checkbox.closest('.rb-affix')?.classList.toggle('is-on', checkbox.checked);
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
    state.preset = preset.id;
    state.core = {
      normal: false,
      magic: false,
      rare: false,
      corrupted: false,
      uncorrupted: false,
      delirious: false,
      base: category().base,
      baseToggle: Boolean(category().base),
      ...preset.core
    };
    state.types = new Set(preset.types || []);
    renderMain();
  }));
  main.querySelectorAll('[data-affix-mode]').forEach((button) => button.addEventListener('click', () => {
    state.mode = button.dataset.affixMode;
    main.querySelectorAll('[data-affix-mode]').forEach((entry) => entry.classList.toggle('is-active', entry === button));
    refreshPreview();
  }));
  main.querySelector('#rb-help')?.addEventListener('click', () => {
    const box = main.querySelector('#rb-help-box');
    if (box) box.hidden = !box.hidden;
  });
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
    try {
      await window.nyxih.librarySave({ kind: 'regex', name: (state.name.trim() || autoName() || 'Regex').slice(0, 80), body: regex });
      state.name = '';
      const nameInput = document.getElementById('rb-name');
      if (nameInput) nameInput.value = '';
      note('Saved.', 'good');
    } catch (error) {
      note(`Save failed: ${error.message}`, 'bad');
    }
  });
  main.querySelector('#rb-affix-search')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault();
  });
  document.getElementById('rb-name')?.addEventListener('input', (event) => {
    state.name = event.target.value;
  });
}

function renderAll() {
  renderNav();
  renderMain();
}

document.getElementById('rb-close').addEventListener('click', () => window.nyxih.closeRegexBuilder());
renderAll();
