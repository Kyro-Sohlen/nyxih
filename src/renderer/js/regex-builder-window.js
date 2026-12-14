'use strict';

import AFFIXES from './regex-affixes.js';
import { POE1_AFFIXES } from './regex-affixes-poe1.js';
import {
  GAME_LABEL,
  POE1_CATEGORIES,
  POE2_CATEGORIES,
  TABLET_TYPES,
  buildRegex as buildRegexCore
} from './regex-core.js';

/**
 * PoE stash search is not full regex: each quoted segment is a required match
 * (AND), while alternatives inside one quoted segment are OR. The affix data
 * below is the same generated GGG data used by poe.re (MIT).
 */
const AFFIX_DATA = new Map([...AFFIXES, ...POE1_AFFIXES].map((entry) => [entry.name, entry.tokens]));

let gameProfile = 'poe2';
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
  avoid: new Map(),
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
    affixTokens: AFFIX_DATA.get(active.kind) || [],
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
    state.avoid = new Map();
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
          ${active.kind === 'waystone' || active.kind === 'map' ? `
            <label class="rb-core-field"><span>Tier <em>min – max</em></span><div class="rb-pair"><input class="rb-input" data-core="tierMin" value="${esc(state.core.tierMin ?? '')}" placeholder="min" inputmode="numeric" /><input class="rb-input" data-core="tierMax" value="${esc(state.core.tierMax ?? '')}" placeholder="max" inputmode="numeric" /></div></label>
            ${active.kind === 'waystone' ? `
            <label class="rb-core-field"><span>Revives <em>min – max</em></span><div class="rb-pair"><input class="rb-input" data-core="revivesMin" value="${esc(state.core.revivesMin ?? '')}" placeholder="min" inputmode="numeric" /><input class="rb-input" data-core="revivesMax" value="${esc(state.core.revivesMax ?? '')}" placeholder="max" inputmode="numeric" /></div></label>
            ` : ''}
            <div class="rb-core-field"><span>State</span><div class="rb-checks">
              <label class="rb-check"><input type="checkbox" data-core="corrupted" ${state.core.corrupted ? 'checked' : ''} /> Corrupted</label>
              <label class="rb-check"><input type="checkbox" data-core="uncorrupted" ${state.core.uncorrupted ? 'checked' : ''} /> Uncorrupted</label>
              ${active.kind === 'waystone' ? `<label class="rb-check"><input type="checkbox" data-core="delirious" ${state.core.delirious ? 'checked' : ''} /> Delirious</label>` : ''}
              ${active.kind === 'map' ? `
                <label class="rb-check"><input type="checkbox" data-core="unidentified" ${state.core.unidentified ? 'checked' : ''} /> Unidentified</label>
                <label class="rb-check"><input type="checkbox" data-core="blighted" ${state.core.blighted ? 'checked' : ''} /> Blighted</label>
                <label class="rb-check"><input type="checkbox" data-core="ravaged" ${state.core.ravaged ? 'checked' : ''} /> Blight-ravaged</label>
              ` : ''}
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
        <input class="rb-input rb-search" id="rb-affix-search" value="${esc(state.affixSearch)}" placeholder="Search modifiers, e.g. thorns, regen, delirium, sentinel…" />
        <div class="rb-affix-list" id="rb-affix-list">
          ${visibleAffixes.map((token) => `<label class="rb-affix ${state.affixes.has(token.id) ? 'is-on' : ''}" data-affix-row="${token.id}">
            <input type="checkbox" data-affix="${token.id}" ${state.affixes.has(token.id) ? 'checked' : ''} />
            <span class="rb-affix-copy"><strong>${esc(token.name || token.text)}</strong>${token.text && token.text !== token.name ? `<span>${esc(token.text)}</span>` : ''}</span>
            <code>${esc(token.regex)}</code>
          </label>`).join('') || '<div class="rb-empty">No modifiers match that search.</div>'}
        </div>
      </section>` : ''}
      ${affixes.some((token) => token.avoidable) ? `<section class="rb-block">
        <div class="rb-block-head"><h3>Avoid modifiers</h3><span class="rb-count" id="rb-avoid-count">${[...state.avoid.keys()].filter((id) => affixes.some((token) => token.id === id)).length} hidden</span></div>
        <p class="rb-hint" style="margin:0 0 6px">Ticked mods are hidden with a leading ! in the search string. A map carrying any of them is skipped.</p>
        <div class="rb-affix-list">
          ${affixes.filter((token) => token.avoidable).map((token) => `<label class="rb-affix ${state.avoid.has(token.id) ? 'is-on' : ''}" data-avoid-row="${token.id}">
            <input type="checkbox" data-avoid="${token.id}" ${state.avoid.has(token.id) ? 'checked' : ''} />
            <span class="rb-affix-copy"><strong>${esc(token.name || token.text)}</strong>${token.text && token.text !== token.name ? `<span>${esc(token.text)}</span>` : ''}</span>
            <code>!${esc(token.regex)}</code>
          </label>`).join('')}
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
      <p class="rb-hint">Paste into the in-game stash search with Ctrl+F. Each quoted part is a required match.${
        gameProfile === 'poe1'
          ? ' Current maps print “Map (Tier N)”. Search only highlights item text — if the map tab looks stale, click into the map class sub-tab again or search a regular dump tab. Use Avoid modifiers (or Extra text) to hide mods, e.g. “!thorns|cannot regenerate”.'
          : ''
      }</p>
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
  const avoidCount = document.getElementById('rb-avoid-count');
  if (avoidCount) {
    const tokens = AFFIX_DATA.get(category().kind) || [];
    avoidCount.textContent = `${[...state.avoid.keys()].filter((id) => tokens.some((token) => token.id === id)).length} hidden`;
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
  main.querySelectorAll('[data-avoid]').forEach((checkbox) => checkbox.addEventListener('change', () => {
    const id = Number(checkbox.dataset.avoid);
    if (checkbox.checked) state.avoid.set(id, true);
    else state.avoid.delete(id);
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
    state.core = blankCore(category(), preset.core || {});
    state.types = new Set(preset.types || []);
    state.affixes = new Map((preset.affixes || []).map((id) => [id, true]));
    state.avoid = new Map((preset.avoid || []).map((id) => [id, true]));
    state.affixSearch = '';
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
  state.avoid = new Map();
  state.affixSearch = '';
  state.name = '';
  state.preset = '';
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
  applyGame(game);
  if (typeof window.nyxih.onState === 'function') {
    window.nyxih.onState((snapshot) => {
      const next = snapshot?.settings?.gameProfile;
      if (next && next !== gameProfile) applyGame(next);
    });
  }
}

document.getElementById('rb-close').addEventListener('click', () => window.nyxih.closeRegexBuilder());
void boot();
