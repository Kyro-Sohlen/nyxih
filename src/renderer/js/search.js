'use strict';

const GROUP_LABELS = {
  status_filters: 'Status',
  type_filters: 'Type Filters',
  equipment_filters: 'Equipment Filters',
  req_filters: 'Requirements',
  map_filters: 'Endgame Filters',
  misc_filters: 'Miscellaneous',
  trade_filters: 'Trade Filters'
};
const GROUP_ORDER = ['type_filters', 'equipment_filters', 'req_filters', 'map_filters', 'misc_filters', 'trade_filters'];

const filtersPane = document.getElementById('filters-pane');
const suggestionsEl = document.getElementById('stat-suggestions');
const statQueryEl = document.getElementById('stat-query');
const selectedStatsEl = document.getElementById('selected-stats');
const resultsEl = document.getElementById('results');
const resultsCount = document.getElementById('results-count');
const noteEl = document.getElementById('search-note');
const savedList = document.getElementById('saved-list');
const itemSuggestionsEl = document.getElementById('item-suggestions');
const queryNameEl = document.getElementById('query-name');
const saveDialog = document.getElementById('save-dialog');
const saveDialogName = document.getElementById('save-dialog-name');
const saveDialogCategory = document.getElementById('save-dialog-category');
const saveIconPicker = document.getElementById('save-icon-picker');
const saveColorPresets = document.getElementById('save-color-presets');
const saveColorCustom = document.getElementById('save-color-custom');
const categoryDialog = document.getElementById('category-dialog');
const categoryDialogList = document.getElementById('category-dialog-list');
const categoryDialogNew = document.getElementById('category-dialog-new-name');
const MATTE_COLORS = ['#c9ccd1', '#93a8e0', '#8fbf9f', '#e0b46a', '#d08a4a', '#c98a8a', '#b18ad0', '#7fb7b3'];
const MOD_COLORS = {  explicit: '#8888ff',
  implicit: '#8888ff',
  unique: '#8888ff',
  prefix: '#8888ff',
  suffix: '#8888ff',
  rune: '#b0d8e8',
  corrupted: '#b0d8e8',
  crafted: '#b4b4ff',
  enchant: '#b4b4ff',
  fractured: '#a29162',
  desecrated: '#c58be0',
  sanctified: '#e5c07b',
  searing: '#e06a3a',
  eater: '#5fd3c4',
  shaper: '#7aa7ff',
  elder: '#b18cff',
  crusader: '#e0c26a',
  redeemer: '#7fd9e8',
  hunter: '#8fbf6a',
  warlord: '#e05a5a',
  synthesised: '#8ab4ff',
  foulborn: '#c81080',
  soulcore: '#b0d8e8',
  augment: '#b0d8e8',
  perfect: '#e5c07b'
};

const STAT_DEFS = [
  ['dps', 'DPS'],
  ['pdps', 'pDPS'],
  ['edps', 'eDPS'],
  ['aps', 'APS'],
  ['crit', 'Crit'],
  ['block', 'Block'],
  ['armour', 'Armour'],
  ['evasion', 'Evasion'],
  ['energyShield', 'ES'],
  ['ward', 'Ward'],
  ['spirit', 'Spirit']
];

// Statistics that can also be expressed as a real trade query filter. Used for
// deep sorting: raise/lower the threshold and ask GGG for a new server page.
const STAT_QUERY_FILTERS = {
  armour: ['armour_filters', 'ar'],
  evasion: ['armour_filters', 'ev'],
  energyShield: ['armour_filters', 'es'],
  ward: ['armour_filters', 'ward'],
  block: ['armour_filters', 'block'],
  dps: ['weapon_filters', 'dps'],
  pdps: ['weapon_filters', 'pdps'],
  edps: ['weapon_filters', 'edps'],
  aps: ['weapon_filters', 'aps'],
  crit: ['weapon_filters', 'crit'],
  spirit: ['equipment_filters', 'spirit'],
  ilvl: ['misc_filters', 'ilvl'],
  quality: ['misc_filters', 'quality']
};

// Trade API sort keys used by the official site / PoE Overlay.
const SERVER_SORT_KEYS = {
  evasion: 'ev',
  armour: 'ar',
  energyShield: 'es',
  ward: 'ward',
  block: 'block',
  spirit: 'spirit',
  dps: 'dps',
  pdps: 'pdps',
  edps: 'edps',
  aps: 'aps',
  crit: 'crit',
  ilvl: 'ilvl',
  quality: 'quality'
};

function formatStat(value, key) {
  if (!Number.isFinite(value)) return '';
  if (key === 'crit') return `${value.toFixed(2)}%`;
  if (key === 'aps') return value.toFixed(2);
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

const state = {
  meta: null,
  game: 'poe2',
  league: 'Standard',
  filters: {},
  stats: [],
  saved: [],
  lastUrl: null,
  itemKind: null,
  selectedSavedId: null,
  lastListings: [],
  loadingMore: false,
  lastListingRequestAt: 0,
  scrollBound: false,
  iconChoices: [],
  categories: [],
  suppressCategoryToggle: false,
  collapsedCategories: new Set(),
  openFilterGroups: new Set(['type_filters']),
  ignoredAccounts: new Set(),
  lastCategory: '',
  lastResult: null,
  sortKey: '',
  sortDir: -1,
  sortModKey: '',
  saveDraft: { icon: '', color: '#c9ccd1' }
};

try {
  const stored = JSON.parse(window.localStorage?.getItem('nyxih.trade.collapsedCategories') || '[]');
  if (Array.isArray(stored)) state.collapsedCategories = new Set(stored);
  const storedCategories = JSON.parse(window.localStorage?.getItem('nyxih.trade.categories') || '[]');
  if (Array.isArray(storedCategories)) {
    state.categories = storedCategories
      .map((name) => String(name || '').trim().slice(0, 60))
      .filter(Boolean);
  }
  const ignored = JSON.parse(window.localStorage?.getItem('nyxih.trade.ignoredAccounts') || '[]');
  if (Array.isArray(ignored)) state.ignoredAccounts = new Set(ignored);
} catch {
  /* storage is optional */
}

function saveCollapsedCategories() {
  try {
    window.localStorage?.setItem(
      'nyxih.trade.collapsedCategories',
      JSON.stringify([...state.collapsedCategories])
    );
  } catch {
    /* storage is optional */
  }
}

function saveCategories() {
  try {
    window.localStorage?.setItem('nyxih.trade.categories', JSON.stringify(state.categories));
  } catch {
    /* storage is optional */
  }
}

function categoryNames() {
  const names = state.categories.filter((name) => name !== 'Uncategorized');
  const seen = new Set(names);
  for (const item of state.saved) {
    const name = String(item.category || '').trim().slice(0, 60);
    if (name && name !== 'Uncategorized' && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

async function applyCategoryChange(from, to) {
  const result = await window.nyxih.tradeSearchSetCategory({ from, to });
  if (!result?.ok) {
    note('Could not update category.');
    return false;
  }
  state.categories = state.categories.filter((name) => name !== from);
  if (to && to !== 'Uncategorized' && !state.categories.includes(to)) state.categories.push(to);
  saveCategories();
  await refreshSaved();
  if (!categoryDialog.hidden) renderCategoryDialog();
  note(to ? 'Category renamed.' : 'Category deleted.');
  return true;
}

function startCategoryRename(category) {
  const group = savedList.querySelector(`[data-group-category="${CSS.escape(category)}"]`);
  if (!group || group.querySelector('.saved-category-edit')) return;
  const edit = document.createElement('div');
  edit.className = 'saved-category-edit';
  edit.innerHTML = `
    <input class="input" maxlength="60" value="${esc(category)}" aria-label="Category name" />
    <button class="btn small primary" type="button" data-edit-save>Save</button>
    <button class="btn small" type="button" data-edit-cancel>Cancel</button>`;
  group.querySelector('.saved-group-head').after(edit);
  const input = edit.querySelector('input');
  const finish = () => edit.remove();
  const save = async () => {
    const next = String(input.value || '').trim().slice(0, 60);
    if (!next || next === 'Uncategorized') {
      input.focus();
      return;
    }
    if (next === category) {
      finish();
      return;
    }
    if (await applyCategoryChange(category, next)) finish();
  };
  edit.querySelector('[data-edit-save]').addEventListener('click', save);
  edit.querySelector('[data-edit-cancel]').addEventListener('click', finish);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') save();
    if (event.key === 'Escape') finish();
  });
  input.focus();
  input.select();
}

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function note(message) {
  noteEl.textContent = message || '';
  if (message) setTimeout(() => { if (noteEl.textContent === message) noteEl.textContent = ''; }, 3500);
}

function optionValue(value, selected) {
  return `<option value="${esc(value.id)}" ${value.id === selected ? 'selected' : ''}>${esc(value.text)}</option>`;
}

function filterValue(groupId, fieldId) {
  return state.filters[`${groupId}|${fieldId}`] || {};
}

function fieldHtml(group, field) {
  const key = `${group.id}|${field.id}`;
  const value = filterValue(group.id, field.id);
  const label = `<span class="filter-label" title="${esc(field.tip || '')}">${esc(field.text || field.id)}</span>`;
  if (field.option) {
    const schemaOptions = field.option.options || [];
    const hasAny = schemaOptions.some((option) => /^any$/i.test(String(option.text || '').trim()));
    const anyOption = hasAny ? '' : '<option value="">Any</option>';
    const options = schemaOptions
      .map((option) => optionValue(option, value.option))
      .join('');
    if (field.minMax) {
      return `<div class="filter-row four" data-key="${esc(key)}">${label}
        <select data-filter="${esc(key)}" data-part="option">${anyOption}${options}</select>
        <input type="number" placeholder="MIN" data-filter="${esc(key)}" data-part="min" value="${esc(value.min ?? '')}" />
        <input type="number" placeholder="MAX" data-filter="${esc(key)}" data-part="max" value="${esc(value.max ?? '')}" />
      </div>`;
    }
    return `<div class="filter-row" data-key="${esc(key)}">${label}
      <select class="single" data-filter="${esc(key)}" data-part="option">${anyOption}${options}</select>
    </div>`;
  }
  if (field.minMax) {
    return `<div class="filter-row" data-key="${esc(key)}">${label}
      <input type="number" placeholder="MIN" data-filter="${esc(key)}" data-part="min" value="${esc(value.min ?? '')}" />
      <input type="number" placeholder="MAX" data-filter="${esc(key)}" data-part="max" value="${esc(value.max ?? '')}" />
    </div>`;
  }
  if (field.input) {
    return `<div class="filter-row three" data-key="${esc(key)}">${label}
      <input class="wide" type="text" placeholder="${esc(field.text || 'Value')}" data-filter="${esc(key)}" data-part="input" value="${esc(value.input ?? '')}" />
    </div>`;
  }
  return '';
}

let openSelect = null;

function closeOpenSelect() {
  if (!openSelect) return;
  openSelect.menu.hidden = true;
  openSelect = null;
}

function enhanceSelect(select) {
  if (select.dataset.nyxihSelect === '1') return;
  select.dataset.nyxihSelect = '1';
  const wrap = document.createElement('div');
  wrap.className = `nyxih-select ${select.className || ''}`.trim();
  if (select.id) wrap.classList.add(`nyxih-select-${select.id}`);
  select.parentNode.insertBefore(wrap, select);
  select.style.display = 'none';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nyxih-select-button';
  const menu = document.createElement('div');
  menu.className = 'nyxih-select-menu';
  menu.hidden = true;
  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'nyxih-select-search';
  search.placeholder = 'Type to filter…';
  search.autocomplete = 'off';
  const optionsEl = document.createElement('div');
  optionsEl.className = 'nyxih-select-options';
  menu.append(search, optionsEl);
  wrap.append(select, button, menu);

  const renderOptions = () => {
    const filter = search.value.trim().toLowerCase();
    const seenLabels = new Set();
    optionsEl.innerHTML = [...select.options]
      .filter((option) => {
        const label = option.text.trim().toLowerCase();
        if (seenLabels.has(label)) return false;
        seenLabels.add(label);
        return !filter || label.includes(filter);
      })
      .map((option) => `<button type="button" class="nyxih-select-option ${option.value === select.value ? 'is-selected' : ''}" data-select-value="${esc(option.value)}">${esc(option.text)}</button>`)
      .join('') || '<p class="muted small nyxih-select-empty">No matches.</p>';
    optionsEl.querySelectorAll('[data-select-value]').forEach((optionButton) => {
      optionButton.addEventListener('click', () => {
        select.value = optionButton.dataset.selectValue;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        sync();
        closeOpenSelect();
      });
    });
  };

  const sync = () => {
    const selected = select.selectedOptions[0];
    button.textContent = selected ? selected.text : 'Any';
    renderOptions();
  };
  select._nyxihSync = sync;

  button.addEventListener('click', () => {
    if (openSelect && openSelect.menu === menu) {
      closeOpenSelect();
      return;
    }
    closeOpenSelect();
    const rect = button.getBoundingClientRect();
    menu.style.left = `${Math.max(4, rect.left)}px`;
    menu.style.width = `${Math.max(rect.width, 150)}px`;
    menu.style.top = `${Math.max(4, Math.min(rect.bottom + 3, window.innerHeight - 4 - 252))}px`;
    menu.style.maxHeight = '248px';
    menu.hidden = false;
    openSelect = { wrap, button, menu };
    search.value = '';
    renderOptions();
    search.focus();
  });

  search.addEventListener('input', renderOptions);
  search.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      closeOpenSelect();
      button.focus();
      return;
    }
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
      const first = optionsEl.querySelector('[data-select-value]');
      if (!first) return;
      if (event.key === 'Enter') first.click();
      else first.focus();
    }
  });

  sync();
}

function enhanceSelects(root = document) {
  root.querySelectorAll('select:not([data-nyxih-select])').forEach(enhanceSelect);
}

function syncSelects() {
  document.querySelectorAll('select[data-nyxih-select]').forEach((select) => select._nyxihSync?.());
}

document.addEventListener('mousedown', (event) => {
  if (openSelect && !openSelect.wrap.contains(event.target)) closeOpenSelect();
}, true);

function renderFilters() {
  if (!state.meta) return;
  const groups = new Map(state.meta.filters.map((group) => [group.id, group]));
  filtersPane.innerHTML = GROUP_ORDER.map((groupId) => {
    const group = groups.get(groupId);
    if (!group) return '';
    const rows = (group.filters || []).map((field) => fieldHtml(group, field)).filter(Boolean).join('');
    if (!rows) return '';
    const isOpen = state.openFilterGroups.has(group.id);
    return `<section class="filter-group">
      <button class="filter-group-head" data-group-toggle="${esc(group.id)}" type="button">
        <span>${esc(GROUP_LABELS[group.id] || group.id)}</span><span>${isOpen ? '⌃' : '⌄'}</span>
      </button>
      <div class="filter-group-body" data-group-body="${esc(group.id)}" ${isOpen ? '' : 'hidden'}>${rows}</div>
    </section>`;
  }).join('');

  filtersPane.querySelectorAll('[data-group-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const groupId = button.dataset.groupToggle;
      const body = filtersPane.querySelector(`[data-group-body="${CSS.escape(groupId)}"]`);
      if (!body) return;
      if (state.openFilterGroups.has(groupId)) {
        state.openFilterGroups.delete(groupId);
        body.hidden = true;
        button.querySelector('span:last-child').textContent = '⌄';
      } else {
        state.openFilterGroups.add(groupId);
        body.hidden = false;
        button.querySelector('span:last-child').textContent = '⌃';
      }
    });
  });
  filtersPane.querySelectorAll('[data-filter]').forEach((input) => {
    const eventName = input.tagName === 'SELECT' ? 'change' : 'input';
    input.addEventListener(eventName, () => {
      const key = input.dataset.filter;
      const part = input.dataset.part;
      state.filters[key] = state.filters[key] || {};
      if (part === 'option') {
        if (input.value) state.filters[key].option = input.value;
        else delete state.filters[key].option;
      } else if (part === 'input') {
        if (input.value.trim()) state.filters[key].input = input.value.trim();
        else delete state.filters[key].input;
      } else {
        if (input.value !== '' && Number.isFinite(Number(input.value))) state.filters[key][part] = Number(input.value);
        else delete state.filters[key][part];
      }
      const entry = state.filters[key];
      if (entry && !Object.keys(entry).length) delete state.filters[key];
    });
  });
  enhanceSelects(filtersPane);
}

function renderStats() {
  selectedStatsEl.innerHTML = state.stats.map((stat, index) => {
    const type = stat.type || String(stat.id || '').split('.')[0] || 'stat';
    const isOption = String(stat.id || '').includes('|');
    return `<div class="stat-row${isOption ? ' is-option' : ''}" data-stat-index="${index}">
    <span class="stat-row-main"><span class="stat-kind kind-${esc(kindClass(type))}">${esc(String(type).toUpperCase())}</span><span class="stat-row-label" title="${esc(stat.text)}">${esc(stat.text)}</span></span>
    ${isOption
      ? '<span class="stat-row-option" title="This stat is a fixed option; no roll value is sent">option</span>'
      : `<input type="number" placeholder="MIN" data-stat-min="${index}" value="${esc(stat.min ?? '')}" />
    <input type="number" placeholder="MAX" data-stat-max="${index}" value="${esc(stat.max ?? '')}" />`}
    <button type="button" data-stat-remove="${index}" title="Remove">×</button>
  </div>`;
  }).join('');
  selectedStatsEl.querySelectorAll('[data-stat-min]').forEach((input) => {
    input.addEventListener('input', () => {
      const stat = state.stats[Number(input.dataset.statMin)];
      if (!stat) return;
      if (input.value !== '' && Number.isFinite(Number(input.value))) stat.min = Number(input.value);
      else delete stat.min;
    });
  });
  selectedStatsEl.querySelectorAll('[data-stat-max]').forEach((input) => {
    input.addEventListener('input', () => {
      const stat = state.stats[Number(input.dataset.statMax)];
      if (!stat) return;
      if (input.value !== '' && Number.isFinite(Number(input.value))) stat.max = Number(input.value);
      else delete stat.max;
    });
  });
  selectedStatsEl.querySelectorAll('[data-stat-remove]').forEach((button) => {
    button.addEventListener('click', () => {
      state.stats.splice(Number(button.dataset.statRemove), 1);
      renderStats();
    });
  });
}

function statEntries() {
  if (!state.meta) return [];
  const groups = new Map(state.meta.stats.map((group) => [group.id, group.label || group.id]));
  const out = [];
  for (const group of state.meta.stats) {
    for (const entry of group.entries || []) {
      const prefix = String(entry.id || '').split('.')[0];
      const type = prefix && prefix !== group.id ? prefix : group.id;
      out.push({
        id: entry.id,
        text: entry.text,
        group: groups.get(group.id) || group.id,
        type
      });
    }
  }
  return out;
}

function kindClass(type) {
  const value = String(type || 'stat').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return value || 'stat';
}

function renderSuggestions() {
  const query = statQueryEl.value.trim().toLowerCase();
  if (query.length < 2) {
    suggestionsEl.hidden = true;
    return;
  }
  const matches = statEntries()
    .filter((entry) => entry.text.toLowerCase().includes(query) || entry.id.toLowerCase().includes(query))
    .slice(0, 30);
  suggestionsEl.innerHTML = matches
    .map((entry) => `<button class="stat-suggestion" type="button" data-stat-id="${esc(entry.id)}" data-stat-text="${esc(entry.text)}" data-stat-type="${esc(entry.type || '')}" data-stat-group="${esc(entry.group || '')}">
      <span class="stat-suggestion-main"><span class="stat-kind kind-${esc(kindClass(entry.type))}">${esc(String(entry.type || 'STAT').toUpperCase())}</span><span class="stat-suggestion-text">${esc(entry.text)}</span></span>
      ${String(entry.group || '').toLowerCase() === String(entry.type || '').toLowerCase() ? '' : `<span class="stat-suggestion-group">${esc(entry.group)}</span>`}
    </button>`)
    .join('') || '<p class="muted small" style="padding:7px">No matching stat.</p>';
  suggestionsEl.hidden = false;
  suggestionsEl.querySelectorAll('[data-stat-id]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!state.stats.some((stat) => stat.id === button.dataset.statId)) {
        state.stats.push({
          id: button.dataset.statId,
          text: button.dataset.statText,
          type: button.dataset.statType || '',
          group: button.dataset.statGroup || 'Stat',
          min: '',
          max: ''
        });
        renderStats();
      }
      statQueryEl.value = '';
      suggestionsEl.hidden = true;
    });
  });
}

function modSortValue(listing, key) {
  const mod = (listing.mods || []).find((entry) => entry.key === key);
  if (!mod) return NaN;
  const numbers = [...String(mod.text).matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : NaN;
}

function sortValue(listing, key) {
  if (key === 'ilvl') return Number(listing.ilvl);
  if (key === 'price') return Number(listing.price?.amount);
  if (key === 'mod') return modSortValue(listing, state.sortModKey);
  if (key.startsWith('prop:')) {
    const propertyKey = key.slice(5);
    const property = (listing.preview?.properties || []).find((entry) => entry.key === propertyKey);
    return property ? Number(property.value) : NaN;
  }
  return Number(listing.stats?.[key]);
}

function sortListings(listings) {
  if (!state.sortKey) return listings.slice();
  const key = state.sortKey;
  const direction = state.sortDir;
  return listings.slice().sort((a, b) => {
    const av = sortValue(a, key);
    const bv = sortValue(b, key);
    const aValid = Number.isFinite(av);
    const bValid = Number.isFinite(bv);
    if (!aValid && !bValid) return 0;
    if (!aValid) return 1;
    if (!bValid) return -1;
    return (av - bv) * direction;
  });
}

function saveIgnoredAccounts() {
  try {
    window.localStorage?.setItem('nyxih.trade.ignoredAccounts', JSON.stringify([...state.ignoredAccounts]));
  } catch {
    /* storage is optional */
  }
}

async function loadMoreListings({ silent = false, force = false } = {}) {
  const current = state.lastResult;
  if (!current || !current.id || state.loadingMore) return false;
  if (!current.idsTotal || current.nextOffset >= current.idsTotal) return false;
  const wait = 1200 - (Date.now() - state.lastListingRequestAt);
  if (wait > 0) {
    if (!force) return false;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  state.lastListingRequestAt = Date.now();
  state.loadingMore = true;
  if (!silent) note('Loading more listings…');
  try {
    const more = await window.nyxih.tradeSearchMore({
      id: current.id,
      offset: current.nextOffset,
      league: state.league,
      game: state.game
    });
    if (state.lastResult !== current) return false;
    if (!more || more.ok === false) {
      if (!silent) note(more?.message || 'Could not load more listings.');
      return false;
    }
    current.listings = [...(current.listings || []), ...(more.listings || [])];
    current.nextOffset = more.nextOffset;
    current.idsTotal = more.idsTotal || current.idsTotal;
    current.travelReady = (current.travelReady || 0)
      + (more.listings || []).filter((listing) => listing.hideoutToken).length;
    return true;
  } catch (error) {
    if (!silent) note(error.message);
    return false;
  } finally {
    state.loadingMore = false;
  }
}

async function serverSortByKey(deepKey) {
  if (!state.lastResult?.id) return false;
  const sortKey = SERVER_SORT_KEYS[deepKey];
  if (!sortKey) return false;
  const wait = 1200 - (Date.now() - state.lastListingRequestAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  state.lastListingRequestAt = Date.now();
  note('Sorting on the trade server…');
  const result = await window.nyxih.tradeSearchRun({
    ...payloadState(),
    batch: 20,
    sortKey,
    sortDirection: state.sortDir < 0 ? 'desc' : 'asc'
  });
  if (!result?.ok) {
    note(result?.message || 'Server sort failed.');
    return false;
  }
  state.lastResult = result;
  return true;
}

async function serverSortByModifier(key) {
  const statId = findStatIdForModKey(key);
  if (!statId || !state.lastResult?.id) return false;
  const wait = 1200 - (Date.now() - state.lastListingRequestAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  state.lastListingRequestAt = Date.now();
  note('Sorting on the trade server…');
  const result = await window.nyxih.tradeSearchRun({
    ...payloadState(),
    batch: 20,
    sortKey: `stat.${statId}`,
    sortDirection: state.sortDir < 0 ? 'desc' : 'asc'
  });
  if (!result?.ok) {
    note(result?.message || 'Server sort failed.');
    return false;
  }
  state.lastResult = result;
  return true;
}

function findStatIdForModKey(key) {
  const wanted = normalizeStatText(key);
  if (!wanted || !state.meta?.stats) return null;
  for (const group of state.meta.stats) {
    for (const entry of group.entries || []) {
      if (normalizeStatText(entry.text) === wanted) return entry.id;
    }
  }
  for (const group of state.meta.stats) {
    for (const entry of group.entries || []) {
      const text = normalizeStatText(entry.text);
      if (text.includes(wanted) || wanted.includes(text)) return entry.id;
    }
  }
  return null;
}

function renderResults(result) {
  if (result) state.lastResult = result;
  const restoreScroll = result ? 0 : resultsEl.scrollTop;
  const allSource = state.lastResult?.listings || [];
  state.lastListings = allSource;
  const source = allSource.filter((listing) => !state.ignoredAccounts.has(listing.account));
  const listings = sortListings(source);
  state.lastOrdered = listings;
  const clearIgnored = document.getElementById('clear-ignored');
  if (clearIgnored) {
    clearIgnored.hidden = state.ignoredAccounts.size === 0;
    clearIgnored.textContent = `Ignored: ${state.ignoredAccounts.size}`;
  }
  resultsCount.textContent = `${Number(result?.total || state.lastResult?.total || 0).toLocaleString()} found · ${Number(result?.travelReady || state.lastResult?.travelReady || 0)} travel-ready`;
  const openButton = document.getElementById('open-trade');
  if (openButton) openButton.disabled = !(result?.url || state.lastResult?.url);
  state.lastUrl = result?.url || state.lastResult?.url || null;
  if (!listings.length) {
    resultsEl.innerHTML = state.ignoredAccounts.size
      ? '<p class="muted small">All returned listings are from ignored players.</p>'
      : '<p class="muted small">No priced listings came back.</p>';
    return;
  }
  if (!(result?.travelReady ?? state.lastResult?.travelReady)) {
    note('No travel tokens in these results — log in, then run the search again.');
  }
  const rarityClass = (rarity) => {
    const value = String(rarity || '').toLowerCase();
    return ['unique', 'rare', 'magic', 'normal'].includes(value) ? value : 'normal';
  };
  resultsEl.innerHTML = listings.map((listing, index) => {
    const rarity = rarityClass(listing.rarity);
    const fullName = (listing.name || '').trim();
    const typeLine = (listing.typeLine || listing.baseType || '').trim();
    const title = fullName && fullName !== typeLine ? fullName : typeLine || fullName || 'Unknown item';
    const subtitle = typeLine && typeLine !== title ? typeLine : '';
    const icon = listing.icon
      ? `<span class="result-icon-frame rarity-border-${rarity}"><img class="result-icon" src="${esc(listing.icon)}" alt="" loading="lazy" /></span>`
      : `<span class="result-icon-frame result-icon-empty"></span>`;
    const coin = listing.price.icon
      ? `<img class="coin" src="${esc(listing.price.icon)}" alt="" title="${esc(listing.price.currency)}" />`
      : `<span class="result-currency">${esc(listing.price.currency)}</span>`;
    const meta = [
      subtitle,
      Number.isFinite(listing.ilvl) ? `ilvl ${listing.ilvl}` : '',
      listing.corrupted ? 'corrupted' : ''
    ].filter(Boolean).join(' · ');
    const mods = (listing.mods || []).map((mod) => {
      const label = String(mod.label || mod.type || 'explicit').toLowerCase();
      const color = MOD_COLORS[label] || MOD_COLORS[String(mod.type || '').toLowerCase()] || 'var(--muted)';
      const active = state.sortKey === 'mod' && state.sortModKey === mod.key;
      return `<button class="result-mod is-sortable ${active ? 'is-sorted' : ''}" style="color:${color}" type="button" data-mod-key="${esc(mod.key)}" title="Sort by this modifier"><span class="mod-kind kind-${esc(kindClass(label))}">${esc(label.toUpperCase())}</span><span class="result-mod-text">${esc(mod.text)}${active ? (state.sortDir < 0 ? ' ↓' : ' ↑') : ''}</span></button>`;
    }).join('');
    const statChips = STAT_DEFS
      .filter(([key]) => Number.isFinite(Number(listing.stats?.[key])))
      .map(([key, label]) => {
        const active = state.sortKey === key;
        const arrow = active ? (state.sortDir < 0 ? '↓' : '↑') : '';
        return `<button class="result-stat ${active ? 'is-sorted' : ''}" type="button" data-sort-key="${key}" title="Sort by ${label}">${label} <strong>${formatStat(Number(listing.stats[key]), key)}</strong>${arrow ? `<span>${arrow}</span>` : ''}</button>`;
      }).join('');
    const propertyRows = (listing.preview?.properties || [])
      .map((property) => {
        const sortKey = property.key ? `prop:${property.key}` : '';
        const active = sortKey && state.sortKey === sortKey;
        const arrow = active ? (state.sortDir < 0 ? ' ↓' : ' ↑') : '';
        const inner = `<span>${esc(property.name)}:</span>${property.values.map((value) => `<strong>${esc(value)}</strong>`).join(' ')}${arrow}`;
        return `<button class="preview-property is-sortable ${active ? 'is-sorted' : ''}" type="button" data-sort-key="${esc(sortKey)}" title="Sort by ${esc(property.name)}">${inner}</button>`;
      })
      .join('');
    const itemLevelActive = state.sortKey === 'ilvl';
    const itemLevelArrow = itemLevelActive ? (state.sortDir < 0 ? ' ↓' : ' ↑') : '';
    const whisperButton = listing.whisper
      ? `<button class="result-action" type="button" data-whisper-index="${index}" title="Copy whisper" aria-label="Copy whisper">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H8l-4 4V5z" /><path d="M8 9h8M8 12h5" /></svg>
        </button>`
      : '';
    const travelButton = listing.hideoutToken
      ? `<button class="result-action" type="button" data-travel-index="${index}" title="Travel to Hideout" aria-label="Travel to Hideout">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></svg>
        </button>`
      : '';
    // Instant-buyout listings can be both travelled to and whispered. Show both
    // actions when both are available; never hide chat just because travel exists.
    const actions = `${travelButton}${whisperButton}`;
    const requirementText = (listing.preview?.requirements || [])
      .map((requirement) => /^Level$/i.test(requirement.name)
        ? `Level ${requirement.values.join(', ')}`
        : `${requirement.values.join(', ')} ${requirement.name}`)
      .join(', ');
    return `<article class="result-card rarity-border-${rarity} rarity-frame-${rarity}">
      <div class="official-preview rarity-frame-${rarity}">
        <div class="preview-toolbar">
          <span class="preview-icon">${icon}</span>
          <div class="preview-identity">
            <div class="preview-title rarity-${rarity}">${esc(title)}</div>
            ${subtitle ? `<div class="preview-type">${esc(subtitle)}</div>` : ''}
          </div>
          <div class="preview-trade">
            <div class="preview-trade-seller">
              <span class="result-account" title="${esc(listing.account || '')}">${esc(listing.account || '')}</span>
              <button class="result-ignore-icon" type="button" data-ignore-index="${index}" title="Ignore Player" aria-label="Ignore Player">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="m6.4 6.4 11.2 11.2" /></svg>
              </button>
            </div>
            <div class="preview-trade-line">
              <span class="result-price"><strong>${esc(listing.price.amount)}</strong>${coin}</span>
              <span class="result-actions">${actions}</span>
            </div>
            ${Number.isFinite(listing.goldFee) && listing.hideoutToken
              ? `<div class="preview-fee">Fee: <strong>${Number(listing.goldFee).toLocaleString()}</strong> gold</div>`
              : ''}
          </div>
        </div>
        ${listing.preview?.itemClass ? `<div class="preview-class">${esc(listing.preview.itemClass)}</div>` : ''}
        ${propertyRows ? `<div class="preview-properties">${propertyRows}</div>` : ''}
        <div class="preview-divider"></div>
        <button class="preview-meta-line is-sortable ${itemLevelActive ? 'is-sorted' : ''}" type="button" data-sort-key="ilvl" title="Sort by item level">Item Level: <strong>${esc(listing.ilvl ?? '—')}</strong>${itemLevelArrow}</button>
        ${requirementText ? `<div class="preview-meta-line">Requires: <strong>${esc(requirementText)}</strong></div>` : ''}
        ${mods ? `<div class="preview-mods">${mods}</div>` : ''}
        ${statChips ? `<div class="preview-footer">${statChips}</div>` : ''}
      </div>
    </article>`;
  }).join('') + (() => {
    const total = Number(state.lastResult?.idsTotal || state.lastResult?.total || listings.length);
    const nextOffset = Number(state.lastResult?.nextOffset || listings.length);
    const hasMore = Boolean(state.lastResult?.id) && nextOffset < total;
    return `<div class="results-footer"><span>${listings.length.toLocaleString()} of ${total.toLocaleString()} loaded</span>${hasMore ? '<button class="btn small" id="load-more" type="button">Load more</button>' : ''}</div>`;
  })();
  resultsEl.querySelectorAll('[data-sort-key]').forEach((button) => {
    button.addEventListener('click', async () => {
      const key = button.dataset.sortKey;
      if (state.sortKey === key) state.sortDir *= -1;
      else {
        state.sortKey = key;
        state.sortDir = -1;
        state.sortModKey = '';
      }
      const deepKey = canonicalStatKey(key.startsWith('prop:') ? key.slice(5) : key);
      if (SERVER_SORT_KEYS[deepKey]) await serverSortByKey(deepKey);
      renderResults();
    });
  });
  resultsEl.querySelectorAll('[data-mod-key]').forEach((button) => {
    button.addEventListener('click', async () => {
      const key = button.dataset.modKey;
      if (state.sortKey === 'mod' && state.sortModKey === key) state.sortDir *= -1;
      else {
        state.sortKey = 'mod';
        state.sortModKey = key;
        state.sortDir = -1;
      }
      await serverSortByModifier(key);
      renderResults();
    });
  });
  resultsEl.querySelectorAll('[data-ignore-index]').forEach((button) => {
    button.addEventListener('click', () => {
      const listing = listings[Number(button.dataset.ignoreIndex)];
      if (!listing?.account) return;
      state.ignoredAccounts.add(listing.account);
      saveIgnoredAccounts();
      renderResults();
      note(`Ignoring ${listing.account}.`);
    });
  });
  resultsEl.querySelector('#load-more')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    const added = await loadMoreListings({ force: true });
    if (added) renderResults();
    else event.currentTarget.disabled = false;
  });
  resultsEl.querySelectorAll('[data-whisper-index]').forEach((button) => {
    button.addEventListener('click', async () => {
      const listing = listings[Number(button.dataset.whisperIndex)];
      if (!listing?.whisper) return;
      await window.nyxih.libraryCopy(listing.whisper);
      note('Whisper copied — paste it in game chat.');
    });
  });
  resultsEl.querySelectorAll('[data-travel-index]').forEach((button) => {
    button.addEventListener('click', async () => {
      const listing = listings[Number(button.dataset.travelIndex)];
      if (!listing?.hideoutToken) return;
      note('Traveling…');
      const result = await window.nyxih.tradeSearchTravel({ token: listing.hideoutToken });
      if (result?.login) {
        note('Log in with your PoE account first.');
        setLoggedIn(false);
        return;
      }
      note(result?.ok ? 'Travel request sent.' : result?.message || 'Travel failed.');
    });
  });
  // Auto-load the next page when the list is scrolled near the bottom, or when
  // the returned page is too short to create a scrollbar.
  if (!state.scrollBound) {
    state.scrollBound = true;
    resultsEl.addEventListener('scroll', () => {
      if (resultsEl.scrollTop + resultsEl.clientHeight >= resultsEl.scrollHeight - 140) {
        loadMoreListings({ force: true }).then((added) => {
          if (added) renderResults();
        });
      }
    });
  }
  if (
    state.lastResult?.id &&
    state.lastResult.nextOffset < state.lastResult.idsTotal &&
    resultsEl.scrollHeight <= resultsEl.clientHeight + 40
  ) {
    setTimeout(() => {
      loadMoreListings({ force: true }).then((added) => {
        if (added) renderResults();
      });
    }, 60);
  }
  resultsEl.scrollTop = restoreScroll;
}

function payloadState() {
  const term = queryNameEl.value.trim();
  return {
    game: state.game,
    league: document.getElementById('query-league').value.trim() || 'Standard',
    name: state.itemKind === 'base' ? '' : term,
    type: state.itemKind === 'base' ? term : '',
    status: document.getElementById('query-status').value,
    filters: state.filters,
    stats: state.stats
  };
}

function applyState(saved) {
  if (!saved) return;
  state.game = saved.game || state.game;
  state.filters = saved.filters || {};
  state.stats = (saved.stats || []).map((stat) => ({ ...stat }));
  document.getElementById('query-league').value = saved.league || state.league;
  state.itemKind = saved.type ? 'base' : saved.name ? 'unique' : null;
  queryNameEl.value = saved.type || saved.name || '';
  document.getElementById('query-status').value = saved.status || 'available';
  syncSelects();
  renderFilters();
  renderStats();
  resultsEl.innerHTML = '<p class="muted small">Saved filters loaded. Press Search.</p>';
  resultsCount.textContent = 'No search yet';
}

function renderSaved() {
  const groups = new Map();
  for (const category of state.categories) groups.set(category, []);
  for (const item of state.saved) {
    const category = String(item.category || '').trim() || 'Uncategorized';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
  }
  const ordered = [...state.categories];
  for (const category of groups.keys()) {
    if (category !== 'Uncategorized' && !ordered.includes(category)) ordered.push(category);
  }
  ordered.push('Uncategorized');
  if (!groups.size) {
    savedList.innerHTML = '<p class="muted small">No saved searches.</p>';
    return;
  }
  const html = ordered.filter((category) => groups.has(category)).map((category) => {
    const items = groups.get(category);
    const collapsed = state.collapsedCategories.has(category);
    const rows = items.map((item) => {
      const color = item.color || '#c9ccd1';
      const icon = item.icon
        ? `<span class="saved-item-icon"><img src="${esc(item.icon)}" alt="" /></span>`
        : `<span class="saved-item-icon"><span class="saved-item-dot" style="--saved-color:${esc(color)}"></span></span>`;
      return `<div class="saved-item ${state.selectedSavedId === item.id ? 'is-selected' : ''}" style="--saved-color:${esc(color)}">
        <button class="saved-item-main" data-saved-id="${esc(item.id)}" type="button">${icon}<span class="saved-item-name">${esc(item.name)}</span></button>
        <button class="saved-item-run" data-saved-run="${esc(item.id)}" type="button" title="Run this search" aria-label="Run ${esc(item.name)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></svg>
        </button>
      </div>`;
    }).join('');
    return `<div class="saved-group ${items.length ? '' : 'is-empty'}" data-group-category="${esc(category)}">
      <div class="saved-group-head">
        <button class="saved-group-toggle" data-saved-category="${esc(category)}" type="button">
          <span class="saved-group-chevron">${collapsed ? '▸' : '▾'}</span>
          <span class="saved-group-name">${esc(category)}</span>
          <span class="saved-group-count">${items.length}</span>
        </button>
        ${category === 'Uncategorized' ? '' : `<span class="saved-group-actions">
          <button class="saved-group-action" data-category-rename="${esc(category)}" type="button" title="Rename category" aria-label="Rename ${esc(category)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="m13.5 7.5 3 3" /></svg>
          </button>
          <button class="saved-group-action" data-category-delete="${esc(category)}" type="button" title="Delete category" aria-label="Delete ${esc(category)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" /><path d="M10 11v6M14 11v6" /></svg>
          </button>
        </span>`}
      </div>
      ${collapsed ? '' : `<div class="saved-group-items">${rows || '<div class="saved-empty">No saved searches in this category.</div>'}</div>`}
    </div>`;
  }).join('');
  savedList.innerHTML = html;
  savedList.querySelectorAll('[data-saved-category]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.suppressCategoryToggle) {
        state.suppressCategoryToggle = false;
        return;
      }
      const category = button.dataset.savedCategory;
      if (state.collapsedCategories.has(category)) state.collapsedCategories.delete(category);
      else state.collapsedCategories.add(category);
      saveCollapsedCategories();
      renderSaved();
    });
  });
  savedList.querySelectorAll('.saved-group-toggle').forEach((toggle) => {
    const group = toggle.closest('.saved-group');
    const category = group?.dataset.groupCategory;
    if (!group || !category || category === 'Uncategorized') return;
    toggle.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      const startY = event.clientY;
      let moved = false;
      let currentTarget = null;
      const move = (moveEvent) => {
        if (!moved && Math.abs(moveEvent.clientY - startY) < 6) return;
        moved = true;
        const groups = [...savedList.querySelectorAll('.saved-group')].filter(
          (node) => node.dataset.groupCategory && node.dataset.groupCategory !== 'Uncategorized'
        );
        let targetCategory = null;
        for (const node of groups) {
          if (node.dataset.groupCategory === category) continue;
          const rect = node.getBoundingClientRect();
          if (moveEvent.clientY < rect.top + rect.height / 2) {
            targetCategory = node.dataset.groupCategory;
            break;
          }
        }
        const signature = `${category}>${targetCategory || 'end'}`;
        if (signature === currentTarget) return;
        currentTarget = signature;
        const next = categoryNames().filter((name) => name !== category);
        const index = targetCategory ? next.indexOf(targetCategory) : next.length;
        next.splice(index < 0 ? next.length : index, 0, category);
        state.categories = next;
        saveCategories();
        renderSaved();
      };
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        if (moved) {
          state.suppressCategoryToggle = true;
          setTimeout(() => {
            state.suppressCategoryToggle = false;
          }, 80);
        }
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    });
  });
  savedList.querySelectorAll('[data-category-rename]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      startCategoryRename(button.dataset.categoryRename);
    });
  });
  savedList.querySelectorAll('[data-category-delete]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      if (button.dataset.armed !== '1') {
        button.dataset.armed = '1';
        button.classList.add('is-danger');
        button.title = 'Click again to delete category';
        setTimeout(() => {
          if (!button.isConnected) return;
          button.dataset.armed = '';
          button.classList.remove('is-danger');
          button.title = 'Delete category';
        }, 2600);
        return;
      }
      await applyCategoryChange(button.dataset.categoryDelete, '');
    });
  });
  savedList.querySelectorAll('[data-saved-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = state.saved.find((entry) => entry.id === button.dataset.savedId);
      if (!item) return;
      state.selectedSavedId = item.id;
      document.getElementById('save-name').value = item.name;
      renderSaved();
      applyState(item.state);
      note('Loaded.');
    });
  });
  savedList.querySelectorAll('[data-saved-run]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = state.saved.find((entry) => entry.id === button.dataset.savedRun);
      if (!item) return;
      state.selectedSavedId = item.id;
      document.getElementById('save-name').value = item.name;
      renderSaved();
      applyState(item.state);
      runSearch();
    });
  });
}

async function loadLeagues() {
  const select = document.getElementById('query-league');
  let leagues = [];
  try {
    leagues = (await window.nyxih.tradeSearchLeagues()) || [];
  } catch {
    leagues = [];
  }
  if (!leagues.length) leagues = [{ id: state.league, text: state.league }];
  select.innerHTML = leagues
    .map((entry) => `<option value="${esc(entry.id)}">${esc(entry.text)}</option>`)
    .join('');
  const available = leagues.some((entry) => entry.id === state.league);
  select.value = available ? state.league : leagues[0].id;
  state.league = select.value;
  renderFilters();
}

async function loadIconChoices() {
  const current = state.lastListings.map((listing) => listing.icon).filter(Boolean);
  let currency = [];
  try {
    currency = ((await window.nyxih.tradeSearchIcons()) || []).map((entry) => entry.url).filter(Boolean);
  } catch {
    currency = [];
  }
  state.iconChoices = [...new Set([...current, ...currency])].slice(0, 48);
}

function renderSaveIcons() {
  const options = [{ icon: '' }, ...state.iconChoices.map((icon) => ({ icon }))];
  saveIconPicker.innerHTML = options.map((option) => `<button class="icon-choice ${state.saveDraft.icon === option.icon ? 'is-selected' : ''}" type="button" data-icon="${esc(option.icon)}" title="${option.icon ? 'Use icon' : 'No icon'}">${option.icon ? `<img src="${esc(option.icon)}" alt="" />` : '<span class="saved-item-dot" style="--saved-color:#c9ccd1"></span>'}</button>`).join('');
  saveIconPicker.querySelectorAll('[data-icon]').forEach((button) => {
    button.addEventListener('click', () => {
      state.saveDraft.icon = button.dataset.icon;
      renderSaveIcons();
    });
  });
}

function renderSaveColors() {
  saveColorPresets.innerHTML = MATTE_COLORS.map((color) => `<button class="color-swatch ${state.saveDraft.color.toLowerCase() === color ? 'is-selected' : ''}" style="--swatch:${color}" type="button" data-color="${color}" title="${color}"></button>`).join('');
  saveColorCustom.value = state.saveDraft.color;
  saveColorPresets.querySelectorAll('[data-color]').forEach((button) => {
    button.addEventListener('click', () => {
      state.saveDraft.color = button.dataset.color;
      renderSaveColors();
    });
  });
}

async function openSaveDialog() {
  await loadIconChoices();
  state.saveDraft.color = state.saveDraft.color || '#c9ccd1';
  state.saveDraft.icon = state.lastListings.find((listing) => listing.icon)?.icon || '';
  saveDialogName.value = document.getElementById('save-name').value.trim();
  const categories = categoryNames();
  saveDialogCategory.innerHTML = '<option value="">Uncategorized</option>' +
    categories.map((category) => `<option value="${esc(category)}">${esc(category)}</option>`).join('');
  const selected = state.saved.find((item) => item.id === state.selectedSavedId);
  const desiredCategory = selected?.category || state.lastCategory || '';
  if (desiredCategory && !categories.includes(desiredCategory)) {
    const option = document.createElement('option');
    option.value = desiredCategory;
    option.textContent = desiredCategory;
    saveDialogCategory.appendChild(option);
  }
  saveDialogCategory.value = desiredCategory;
  if (saveDialogCategory.dataset.nyxihSelect === '1') saveDialogCategory._nyxihSync?.();
  else enhanceSelect(saveDialogCategory);
  document.getElementById('save-category-new').hidden = true;
  renderSaveIcons();
  renderSaveColors();
  saveDialog.hidden = false;
  saveDialogName.focus();
  saveDialogName.select();
}

function closeSaveDialog() {
  saveDialog.hidden = true;
}

async function confirmSaveDialog() {
  const name = saveDialogName.value.trim();
  if (!name) {
    saveDialogName.focus();
    return;
  }
  const result = await window.nyxih.tradeSearchSave({
    name,
    icon: state.saveDraft.icon,
    color: state.saveDraft.color,
    category: saveDialogCategory.value.trim(),
    state: payloadState()
  });
  if (!result?.ok) {
    note(result?.reason === 'duplicate' ? 'That name already exists.' : 'Could not save.');
    return;
  }
  state.selectedSavedId = result.item?.id || null;
  state.lastCategory = saveDialogCategory.value.trim();
  saveDialogCategory._nyxihSync?.();
  document.getElementById('save-name').value = name;
  closeSaveDialog();
  await refreshSaved();
  note('Saved.');
}

async function refreshSaved() {
  state.saved = (await window.nyxih.tradeSearchSaved()) || [];
  // Registry entries created outside this pane still need to persist so empty
  // categories and save-dialog options survive restarts.
  const known = new Set(state.categories);
  let changed = false;
  for (const item of state.saved) {
    const category = String(item.category || '').trim().slice(0, 60);
    if (category && category !== 'Uncategorized' && !known.has(category)) {
      known.add(category);
      state.categories.push(category);
      changed = true;
    }
  }
  if (changed) {
    saveCategories();
  }
  renderSaved();
}

function renderCategoryDialog() {
  const categories = categoryNames();
  const counts = new Map();
  for (const item of state.saved) {
    const category = String(item.category || '').trim() || 'Uncategorized';
    counts.set(category, (counts.get(category) || 0) + 1);
  }
  const rows = [
    `<div class="category-row is-reserved">
      <span class="category-name">Uncategorized <em class="category-count">${counts.get('Uncategorized') || 0} saved</em></span>
      <span class="chip">default</span>
    </div>`,
    ...categories.map((category) => `
      <div class="category-row" data-category-row="${esc(category)}">
        <input class="input" data-category-name value="${esc(category)}" maxlength="60" />
        <span class="category-count">${counts.get(category) || 0} saved</span>
        <button class="btn small primary" type="button" data-category-save>Save</button>
        <button class="btn small" type="button" data-category-delete>Delete</button>
      </div>`)
  ];
  categoryDialogList.innerHTML = `
    <p class="category-dialog-heading">Existing categories</p>
    ${rows.join('')}
    ${categories.length ? '' : '<p class="muted small category-empty">No custom categories yet.</p>'}`;

  categoryDialogList.querySelectorAll('[data-category-row]').forEach((row) => {
    const from = row.dataset.categoryRow;
    const input = row.querySelector('[data-category-name]');
    const save = row.querySelector('[data-category-save]');
    const remove = row.querySelector('[data-category-delete]');
    const apply = async (to) => {
      const result = await window.nyxih.tradeSearchSetCategory({ from, to });
      if (!result?.ok) {
        note('Could not update category.');
        return;
      }
      state.categories = state.categories.filter((name) => name !== from);
      if (to && to !== 'Uncategorized' && !state.categories.includes(to)) state.categories.push(to);
      saveCategories();
      await refreshSaved();
      renderCategoryDialog();
      note(to ? 'Category renamed.' : 'Category deleted.');
    };

    save.addEventListener('click', () => {
      const next = String(input.value || '').trim().slice(0, 60);
      if (!next) {
        input.focus();
        return;
      }
      if (next === 'Uncategorized') {
        note('“Uncategorized” is reserved.');
        return;
      }
      if (next === from) return;
      apply(next);
    });

    remove.addEventListener('click', async () => {
      if (remove.dataset.armed !== '1') {
        remove.dataset.armed = '1';
        remove.textContent = 'Confirm';
        remove.classList.add('is-danger');
        setTimeout(() => {
          if (!remove.isConnected) return;
          remove.dataset.armed = '';
          remove.textContent = 'Delete';
          remove.classList.remove('is-danger');
        }, 2600);
        return;
      }
      await apply('');
    });

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') save.click();
      if (event.key === 'Escape') closeCategoryDialog();
    });
  });
}

function openCategoryDialog() {
  renderCategoryDialog();
  categoryDialog.hidden = false;
  categoryDialogNew.value = '';
  categoryDialogNew.focus();
}

function closeCategoryDialog() {
  categoryDialog.hidden = true;
}

async function runSearch() {
  const button = document.getElementById('run-search');
  button.disabled = true;
  note('Searching…');
  try {
    const result = await window.nyxih.tradeSearchRun(payloadState());
    if (!result || result.ok === false) {
      note(result?.message || 'Search failed.');
      return;
    }
    renderResults(result);
    note('');
  } catch (error) {
    note(error.message);
  } finally {
    button.disabled = false;
  }
}

document.getElementById('run-search').addEventListener('click', runSearch);
queryNameEl.addEventListener('input', () => {
  state.itemKind = null;
  clearTimeout(queryNameEl._timer);
  const term = queryNameEl.value.trim();
  if (term.length < 2) {
    itemSuggestionsEl.hidden = true;
    return;
  }
  queryNameEl._timer = setTimeout(async () => {
    try {
      const items = await window.nyxih.tradeSearchSuggest(term);
      if (document.activeElement !== queryNameEl) return;
      itemSuggestionsEl.innerHTML = (items || []).map((item) => `<button class="item-suggestion kind-${esc(item.kind)}" type="button" data-item-name="${esc(item.name)}" data-item-kind="${esc(item.kind)}">${esc(item.name)}<span>${esc(item.group)}</span></button>`).join('') || '<p class="muted small" style="padding:7px">No item match.</p>';
      itemSuggestionsEl.hidden = false;
      itemSuggestionsEl.querySelectorAll('[data-item-name]').forEach((button) => {
        button.addEventListener('click', () => {
          queryNameEl.value = button.dataset.itemName;
          state.itemKind = button.dataset.itemKind;
          itemSuggestionsEl.hidden = true;
          queryNameEl.focus();
        });
      });
    } catch {
      itemSuggestionsEl.hidden = true;
    }
  }, 180);
});
statQueryEl.addEventListener('input', renderSuggestions);
statQueryEl.addEventListener('focus', renderSuggestions);
document.addEventListener('click', (event) => {
  if (!event.target.closest('.stat-search')) suggestionsEl.hidden = true;
  if (!event.target.closest('.live-search')) itemSuggestionsEl.hidden = true;
});

document.getElementById('save-search').addEventListener('click', () => {
  openSaveDialog();
});
const savedNewCategory = document.getElementById('saved-new-category');
const savedNewCategoryName = document.getElementById('saved-new-category-name');
const showNewCategory = () => {
  savedNewCategory.hidden = false;
  savedNewCategoryName.value = '';
  savedNewCategoryName.focus();
};
document.getElementById('manage-categories').addEventListener('click', showNewCategory);
document.getElementById('saved-new-category-cancel').addEventListener('click', () => {
  savedNewCategory.hidden = true;
});
document.getElementById('saved-new-category-add').addEventListener('click', () => {
  const name = String(savedNewCategoryName.value || '').trim().slice(0, 60);
  if (!name || name === 'Uncategorized') {
    savedNewCategoryName.focus();
    return;
  }
  const exists = categoryNames().some((category) => category.toLowerCase() === name.toLowerCase());
  if (!exists) {
    state.categories.push(name);
    saveCategories();
  }
  savedNewCategory.hidden = true;
  renderSaved();
});
savedNewCategoryName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') document.getElementById('saved-new-category-add').click();
  if (event.key === 'Escape') savedNewCategory.hidden = true;
});
document.getElementById('category-dialog-close').addEventListener('click', closeCategoryDialog);
categoryDialog.addEventListener('mousedown', (event) => {
  if (event.target === categoryDialog) closeCategoryDialog();
});
document.getElementById('category-dialog-add').addEventListener('click', () => {
  const name = String(categoryDialogNew.value || '').trim().slice(0, 60);
  if (!name || name === 'Uncategorized') {
    categoryDialogNew.focus();
    return;
  }
  const exists = categoryNames().some((category) => category.toLowerCase() === name.toLowerCase());
  if (!exists) {
    state.categories.push(name);
    saveCategories();
    renderSaved();
  }
  categoryDialogNew.value = '';
  renderCategoryDialog();
  categoryDialogList.querySelector(`[data-category-row="${CSS.escape(name)}"] [data-category-name]`)?.focus();
});
categoryDialogNew.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') document.getElementById('category-dialog-add').click();
  if (event.key === 'Escape') closeCategoryDialog();
});
document.getElementById('save-dialog-close').addEventListener('click', closeSaveDialog);
document.getElementById('save-dialog-cancel').addEventListener('click', closeSaveDialog);
document.getElementById('save-dialog-confirm').addEventListener('click', confirmSaveDialog);
const newCategoryRow = document.getElementById('save-category-new');
const newCategoryName = document.getElementById('save-new-category-name');
document.getElementById('save-new-category').addEventListener('click', () => {
  newCategoryRow.hidden = false;
  newCategoryName.value = '';
  newCategoryName.focus();
});
document.getElementById('save-new-category-cancel').addEventListener('click', () => {
  newCategoryRow.hidden = true;
});
document.getElementById('save-new-category-add').addEventListener('click', () => {
  const name = newCategoryName.value.trim().slice(0, 60);
  if (!name) {
    newCategoryName.focus();
    return;
  }
  let option = [...saveDialogCategory.options].find((entry) => entry.value === name);
  if (!option) {
    option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    saveDialogCategory.appendChild(option);
  }
  if (!state.categories.includes(name)) {
    state.categories.push(name);
    saveCategories();
  }
  saveDialogCategory.value = name;
  saveDialogCategory._nyxihSync?.();
  newCategoryRow.hidden = true;
});
newCategoryName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    document.getElementById('save-new-category-add').click();
  }
});
saveDialogName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') confirmSaveDialog();
});
saveColorCustom.addEventListener('input', () => {
  state.saveDraft.color = saveColorCustom.value;
  renderSaveColors();
});
saveDialog.addEventListener('mousedown', (event) => {
  if (event.target === saveDialog) closeSaveDialog();
});

document.getElementById('delete-search').addEventListener('click', async () => {
  const id = state.selectedSavedId;
  if (!id) { note('Pick a saved search.'); return; }
  await window.nyxih.tradeSearchDelete(id);
  state.selectedSavedId = null;
  await refreshSaved();
  note('Deleted.');
});

document.getElementById('open-trade').addEventListener('click', () => {
  if (state.lastUrl) window.nyxih.openExternal(state.lastUrl);
});
document.getElementById('clear-ignored').addEventListener('click', () => {
  state.ignoredAccounts.clear();
  saveIgnoredAccounts();
  renderResults();
  note('Ignored players cleared.');
});

document.getElementById('win-max').addEventListener('click', () => window.nyxih.windowControl('maximize'));
document.getElementById('win-close').addEventListener('click', () => window.nyxih.tradeSearchClose());
function setLoggedIn(statusOrBoolean) {
  const status = typeof statusOrBoolean === 'object' && statusOrBoolean
    ? statusOrBoolean
    : { loggedIn: Boolean(statusOrBoolean), account: '' };
  const button = document.getElementById('trade-login');
  const logout = document.getElementById('trade-logout');
  button.textContent = status.loggedIn ? (status.account ? `Logged in · ${status.account}` : 'Logged in') : 'Login';
  button.title = status.loggedIn
    ? `Logged in as ${status.account || 'PoE account'}`
    : 'Log in to pathofexile.com for Travel to Hideout';
  button.classList.toggle('is-logged-in', Boolean(status.loggedIn));
  logout.hidden = !status.loggedIn;
}

document.getElementById('trade-login').addEventListener('click', async () => {
  const status = await window.nyxih.tradeSearchLoginStatus();
  if (status?.loggedIn) {
    note(`Already logged in${status.account ? ` as ${status.account}` : ''}. Use Log out to switch account.`);
    return;
  }
  note('Log in with your PoE account, then Travel will work.');
  await window.nyxih.tradeSearchLogin();
});
document.getElementById('trade-logout').addEventListener('click', async () => {
  await window.nyxih.tradeSearchLogout();
  setLoggedIn(false);
  note('Logged out. Click Login to sign in again.');
});
if (window.nyxih.onTradeSearchLogin) {
  window.nyxih.onTradeSearchLogin(() => {
    setLoggedIn(true);
    note('Logged in. Travel to Hideout is ready.');
  });
}
document.getElementById('clear-filters').addEventListener('click', () => {
  state.filters = {};
  state.stats = [];
  state.itemKind = null;
  queryNameEl.value = '';
  document.getElementById('query-status').value = 'available';
  renderFilters();
  renderStats();
  resultsEl.innerHTML = '<p class="muted small">Filters cleared.</p>';
  resultsCount.textContent = 'No search yet';
  note('Filters cleared.');
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!categoryDialog.hidden) {
    closeCategoryDialog();
    return;
  }
  if (!saveDialog.hidden) {
    closeSaveDialog();
    return;
  }
  window.nyxih.tradeSearchClose();
});

let searchInitialized = false;
async function initializeSearch() {
  if (searchInitialized) return;
  searchInitialized = true;
  try {
    const meta = await window.nyxih.tradeSearchMeta();
    state.meta = meta;
    state.game = meta.game || 'poe2';
    const saved = await window.nyxih.getState();
    const settings = saved?.settings || {};
    state.league = settings.trade?.league || 'Standard';
    await loadLeagues();
    enhanceSelects(document.querySelector('.search-fields'));
    syncSelects();
    try {
      setLoggedIn(await window.nyxih.tradeSearchLoginStatus());
    } catch {
      setLoggedIn(false);
    }
    document.getElementById('add-stat-group').disabled = false;
    await refreshSaved();
  } catch (error) {
    searchInitialized = false;
    filtersPane.innerHTML = `<p class="pane-empty">Could not load official filters: ${esc(error.message)}</p>`;
  }
}

if (window.nyxih.onTradeSearchOpen) {
  window.nyxih.onTradeSearchOpen(() => initializeSearch());
}
