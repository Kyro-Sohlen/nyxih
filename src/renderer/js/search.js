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

function richNotePreview(value) {
  return String(value || '').replace(/\\([\\\[\]])/g, '$1').replace(/\[\/?(?:b|i|u)\]/gi, '');
}

// GGG trade stat groups. `type` maps to the trade API; `variant` only changes
// the UI label (WEIGHTED SUM v2 currently uses the same `weight` API group).
const STAT_GROUP_TYPES = [
  { type: 'and', label: 'AND', hint: 'Must match every stat filter in this group' },
  { type: 'not', label: 'NOT', hint: 'Must not match these stat filters' },
  { type: 'if', label: 'IF', hint: 'Conditional group; optional count/range', hasValue: true },
  { type: 'count', label: 'COUNT', hint: 'Must match a number of these stat filters', hasValue: true },
  { type: 'weight', label: 'WEIGHTED SUM', hint: 'Stat values × weights must reach the minimum total', hasValue: true, weighted: true },
  { type: 'weight', variant: 'v2', label: 'WEIGHTED SUM v2', hint: 'Weighted sum with GGG v2 rules (sent as a weight group)', hasValue: true, weighted: true },
  { type: 'crucible', label: 'CRUCIBLE PASSIVE TREE PATH', hint: 'Match Crucible passive tree paths (Path of Exile 1)', domain: 'crucible' },
  { type: 'mercenary', label: 'MERCENARY SKILL GROUP', hint: 'Match mercenary skills and supports (Path of Exile 1)', domain: 'mercenary' }
];
const STAT_GROUP_TYPE_IDS = ['and', 'not', 'if', 'count', 'weight', 'crucible', 'mercenary'];
const STAT_POPULAR_PATTERNS = [
  /maximum life/i,
  /maximum energy shield/i,
  /total elemental resistance/i,
  /maximum mana/i,
  /increased movement speed/i,
  /increased attack speed/i,
  /increased cast speed/i,
  /increased spell damage/i,
  /increased physical damage/i,
  /all attributes/i,
  /critical strike chance/i,
  /increased rarity/i
];
// GGG groups the stat picker by domain and does not repeat the "explicit" tag
// on every normal explicit row; pseudo/implicit/fractured/etc. keep their label.
const STAT_SECTION_ORDER = [
  'pseudo',
  'explicit',
  'implicit',
  'fractured',
  'crafted',
  'enchant',
  'desecrated',
  'augment',
  'rune',
  'sanctum',
  'skill',
  'mercenary',
  'crucible'
];

const filtersPane = document.getElementById('filters-pane');
const filtersGroupHost = document.getElementById('filters-groups');
const suggestionsEl = document.getElementById('stat-suggestions');
const rowSuggestionsEl = document.getElementById('stat-row-suggestions');
const statQueryEl = document.getElementById('stat-query');
let statEdit = null;
const statsHeadActions = document.getElementById('stats-head-actions');
const selectedStatsEl = document.getElementById('selected-stats');
const resultsEl = document.getElementById('results');
const resultsCount = document.getElementById('results-count');
const noteEl = document.getElementById('search-note');
const searchActivityEl = document.getElementById('search-activity');
const searchActivityText = document.getElementById('search-activity-text');
const searchActivityElapsed = document.getElementById('search-activity-elapsed');
const searchActivityClose = document.getElementById('search-activity-close');
const toggleLiveBtn = document.getElementById('toggle-live');
const liveBar = document.getElementById('live-bar');
const liveStatusEl = document.getElementById('live-status');
const liveLeagueEl = document.getElementById('live-league');
const liveHitsEl = document.getElementById('live-hits');
const liveSoundBtn = document.getElementById('live-sound');
const livePopupBtn = document.getElementById('live-popup');
const liveLoginBtn = document.getElementById('live-login');
const tradeAuthBtn = document.getElementById('trade-auth');
const liveRetryBtn = document.getElementById('live-retry');
const liveStopBtn = document.getElementById('live-stop');
const savedList = document.getElementById('saved-list');
const savedHeadRoot = document.getElementById('saved-head-root');
const savedHeadFolder = document.getElementById('saved-head-folder');
const savedFolderTitleRow = document.getElementById('saved-folder-title-row');
const savedFolderTitle = document.getElementById('saved-folder-title');
const savedFolderNote = document.getElementById('saved-folder-note');
const savedNewCategory = document.getElementById('saved-new-category');
const savedNewCategoryName = document.getElementById('saved-new-category-name');
const savedNewFolder = document.getElementById('saved-new-folder');
const savedNewFolderName = document.getElementById('saved-new-folder-name');
const savedFolderEdit = document.getElementById('saved-folder-edit');
const savedFolderEditName = document.getElementById('saved-folder-edit-name');
const categoryMoveMenu = document.getElementById('category-move-menu');
const itemSuggestionsEl = document.getElementById('item-suggestions');
const queryNameEl = document.getElementById('query-name');
const saveDialog = document.getElementById('save-dialog');
const saveDialogName = document.getElementById('save-dialog-name');
const saveDialogFolder = document.getElementById('save-dialog-folder');
const saveDialogCategory = document.getElementById('save-dialog-category');
const saveIconPicker = document.getElementById('save-icon-picker');
const saveColorPresets = document.getElementById('save-color-presets');
const saveColorCustom = document.getElementById('save-color-custom');
const categoryDialog = document.getElementById('category-dialog');
const categoryDialogList = document.getElementById('category-dialog-list');
const categoryDialogNew = document.getElementById('category-dialog-new-name');
const savedItemMenu = document.getElementById('saved-item-menu');
const savedContextMenu = document.getElementById('saved-context-menu');
const savedEditDialog = document.getElementById('saved-edit-dialog');
const savedEditTitle = document.getElementById('saved-edit-title');
const savedEditNameField = document.getElementById('saved-edit-name-field');
const savedEditName = document.getElementById('saved-edit-name');
const savedEditSave = document.getElementById('saved-edit-save');
const savedMoveDialog = document.getElementById('saved-move-dialog');
const savedMoveFolder = document.getElementById('saved-move-folder');
const savedMoveCategory = document.getElementById('saved-move-category');
const shareImportDialog = document.getElementById('share-import-dialog');
const shareImportUrl = document.getElementById('share-import-url');
const shareImportStatus = document.getElementById('share-import-status');
const shareImportConfirm = document.getElementById('share-import-confirm');
const folderShareDialog = document.getElementById('folder-share-dialog');
const folderShareTitle = document.getElementById('folder-share-title');
const folderShareHelp = document.getElementById('folder-share-help');
const folderShareUrl = document.getElementById('folder-share-url');
const folderShareCopy = document.getElementById('folder-share-copy');
const folderShareStatus = document.getElementById('folder-share-status');
const folderShareAction = document.getElementById('folder-share-action');
const MATTE_COLORS = ['#c9ccd1', '#93a8e0', '#8fbf9f', '#e0b46a', '#d08a4a', '#c98a8a', '#b18ad0', '#7fb7b3'];
// Explicit and basic implicit mods use PoE item blue. Mods that come from
// socketed runes / soul cores (and other non-base sources) use the cyan tone
// GGG gives rune modifiers. Tokenised so both dark and light themes stay legible.
const ITEM_BLUE = 'var(--poe-mod-explicit)';
const RUNE_CYAN = 'var(--poe-mod-rune)';
const MOD_COLORS = {
  explicit: ITEM_BLUE,
  implicit: ITEM_BLUE,
  unique: ITEM_BLUE,
  prefix: ITEM_BLUE,
  suffix: ITEM_BLUE,
  rune: RUNE_CYAN,
  bonded: RUNE_CYAN,
  grant: ITEM_BLUE,
  corrupted: RUNE_CYAN,
  crafted: ITEM_BLUE,
  enchant: RUNE_CYAN,
  fractured: 'var(--poe-mod-fractured)',
  forgemarked: 'var(--poe-mod-sanctified)',
  desecrated: 'var(--poe-mod-desecrated)',
  veiled: 'var(--poe-mod-desecrated)',
  sanctified: 'var(--poe-mod-sanctified)',
  searing: 'var(--poe-mod-searing)',
  eater: 'var(--poe-mod-eater)',
  shaper: 'var(--poe-mod-shaper)',
  elder: 'var(--poe-mod-elder)',
  crusader: 'var(--poe-mod-crusader)',
  redeemer: 'var(--poe-mod-redeemer)',
  hunter: 'var(--poe-mod-hunter)',
  warlord: 'var(--poe-mod-warlord)',
  synthesised: 'var(--poe-mod-synthesised)',
  foulborn: 'var(--poe-mod-foulborn)',
  soulcore: RUNE_CYAN,
  augment: RUNE_CYAN,
  perfect: 'var(--poe-mod-sanctified)'
};

const STAT_DEFS = [
  ['dps', 'DPS'],
  ['pdps', 'Physical DPS'],
  ['edps', 'Elemental DPS'],
  ['block', 'Block'],
  ['armour', 'Armour'],
  ['evasion', 'Evasion'],
  ['energyShield', 'ES'],
  ['ward', 'Ward'],
  ['spirit', 'Spirit']
];

// Keep the live "NEW" feed bounded: GGG's own site caps live results at 500,
// but our cards are heavier, so 200 extra cards keeps rendering responsive.
const LIVE_UI_MAX_HITS = 200;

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

// Pure sorting helpers live in search-sort.js (loaded before this script) so
// they can be unit-tested without a browser DOM.
const {
  SERVER_SORT_KEYS,
  canonicalStatKey,
  serverSortPayload,
  sortListings,
  statSortKey,
  statFiltersForMods
} = window.NyxihSearchSort;
const { modAffixes, modHoverText, listedAgo, artSizeFor } = window.NyxihSearchCard;
const { elapsedLabel, label: activityLabel, busyKey } = window.NyxihSearchActivity;

function formatStat(value, key) {
  if (!Number.isFinite(value)) return '';
  if (key === 'crit') return `${value.toFixed(2)}%`;
  if (key === 'aps') return value.toFixed(2);
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

const CURRENCY_NAMES = {
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
  exalted: 'Exalted Orb',
  regal: 'Regal Orb',
  alch: 'Orb of Alchemy',
  alchemy: 'Orb of Alchemy',
  alteration: 'Orb of Alteration',
  annul: 'Orb of Annulment',
  annulment: 'Orb of Annulment',
  vaal: 'Vaal Orb',
  mirror: 'Mirror of Kalandra',
  transmute: 'Orb of Transmutation',
  transmutation: 'Orb of Transmutation',
  aug: 'Orb of Augmentation',
  augment: 'Orb of Augmentation',
  augmentation: 'Orb of Augmentation',
  chance: 'Orb of Chance',
  scouring: 'Orb of Scouring',
  blessed: 'Blessed Orb',
  regret: 'Orb of Regret',
  chromatic: 'Chromatic Orb',
  jeweller: "Jeweller's Orb",
  jewellers: "Jeweller's Orb",
  fusing: 'Orb of Fusing',
  binding: 'Orb of Binding',
  unmaking: 'Orb of Unmaking',
  horizon: 'Orb of Horizons',
  harbinger: "Harbinger's Orb",
  engineers: "Engineer's Orb",
  ancient: 'Ancient Orb',
  scroll: 'Scroll of Wisdom',
  wisdom: 'Scroll of Wisdom',
  exaltedorb: 'Exalted Orb',
  divineorb: 'Divine Orb',
  chaosorb: 'Chaos Orb',
  regalorb: 'Regal Orb'
};

function currencyLabel(code) {
  const raw = String(code || '').trim();
  const key = raw.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (CURRENCY_NAMES[key]) return CURRENCY_NAMES[key];
  if (!raw) return 'Currency';
  const words = raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  return /\borb\b/i.test(words) ? words : `${words} Orb`;
}

/**
 * GGG colours item property values: most are white, elemental rolls use the
 * element colour, and an aggregated "Elemental Damage" line alternates
 * fire / cold / lightning in order.
 */
function propertyValueClass(name, index) {
  const property = String(name || '').toLowerCase();
  if (/fire/.test(property)) return 'ggg-val-fire';
  if (/cold/.test(property)) return 'ggg-val-cold';
  if (/lightning/.test(property)) return 'ggg-val-lightning';
  if (/chaos/.test(property)) return 'ggg-val-chaos';
  if (/elemental/.test(property)) {
    return ['ggg-val-fire', 'ggg-val-cold', 'ggg-val-lightning'][index] || 'ggg-val';
  }
  return 'ggg-val';
}

const state = {
  meta: null,
  game: 'poe2',
  league: 'Standard',
  filters: {},
  stats: [],
  statGroups: [{ id: 'stat-group-1', type: 'and', variant: '', min: '', max: '', filters: [] }],
  activeGroupId: 'stat-group-1',
  nextGroupId: 2,
  saved: [],
  lastUrl: null,
  itemKind: null,
  selectedSavedId: null,
  lastListings: [],
  loadingMore: false,
  searchInitializing: false,
  lastListingRequestAt: 0,
  scrollBound: false,
  iconChoices: [],
  categories: [],
  folders: [],
  categoryFolders: {},
  categoryNotes: {},
  folderShares: {},
  currentFolderId: '',
  suppressCategoryToggle: false,
  collapsedCategories: new Set(),
  draggingSavedId: null,
  openFilterGroups: new Set(['type_filters']),
  ignoredAccounts: new Set(),
  soldTravelTokens: new Set(),
  lastCategory: '',
  lastResult: null,
  sortKey: '',
  sortDir: -1,
  sortModKey: '',
  sortModStatId: '',
  lastPayloadKey: '',
  importedQuery: null,
  lastSearchPayload: null,
  lastSearchLabel: '',
  saveDraft: { icon: '', color: '#c9ccd1' },
  live: {
    active: false,
    visible: false,
    watchId: '',
    game: '',
    league: '',
    searchId: '',
    label: '',
    status: '',
    message: '',
    hits: 0,
    unread: 0,
    pendingStart: false
  },
  liveHitIds: new Set(),
  liveFocus: null,
  liveSettings: { sound: true, popup: true }
};

let savedItemMenuState = null;
let categoryMoveMenuState = null;
let savedEditState = null;
let savedMoveState = null;
let savedContextMenuState = null;
let folderShareState = null;

try {
  const stored = JSON.parse(window.localStorage?.getItem('nyxih.trade.collapsedCategories') || '[]');
  if (Array.isArray(stored)) state.collapsedCategories = new Set(stored);
  const storedCategories = JSON.parse(window.localStorage?.getItem('nyxih.trade.categories') || '[]');
  if (Array.isArray(storedCategories)) {
    state.categories = storedCategories
      .map((name) => String(name || '').trim().slice(0, 60))
      .filter(Boolean);
  }
  const storedFolders = JSON.parse(window.localStorage?.getItem('nyxih.trade.folders') || '[]');
  if (Array.isArray(storedFolders)) {
    for (const entry of storedFolders) {
      if (!entry || typeof entry !== 'object') continue;
      const id = String(entry.id || '').trim();
      const name = String(entry.name || '').trim().slice(0, 60);
      if (
        !name ||
        !/^[A-Za-z0-9_-]{1,48}$/.test(id) ||
        state.folders.some((folder) => folder.id === id) ||
        state.folders.some((folder) => folder.name.toLowerCase() === name.toLowerCase())
      ) {
        continue;
      }
      state.folders.push({
        id,
        name,
        note: String(entry.note || '').trim().slice(0, 1000)
      });
    }
  }
  const storedCategoryFolders = JSON.parse(
    window.localStorage?.getItem('nyxih.trade.categoryFolders') || '{}'
  );
  if (
    storedCategoryFolders &&
    typeof storedCategoryFolders === 'object' &&
    !Array.isArray(storedCategoryFolders)
  ) {
    for (const [category, folderId] of Object.entries(storedCategoryFolders)) {
      const name = String(category || '').trim().slice(0, 60);
      const id = String(folderId || '').trim();
      if (name && state.folders.some((folder) => folder.id === id)) {
        state.categoryFolders[name] = id;
      }
    }
  }
  const storedCategoryNotes = JSON.parse(
    window.localStorage?.getItem('nyxih.trade.categoryNotes') || '{}'
  );
  if (storedCategoryNotes && typeof storedCategoryNotes === 'object' && !Array.isArray(storedCategoryNotes)) {
    for (const [category, note] of Object.entries(storedCategoryNotes)) {
      const name = String(category || '').trim().slice(0, 60);
      if (name && typeof note === 'string') state.categoryNotes[name] = note.slice(0, 1000);
    }
  }
  const storedFolderShares = JSON.parse(
    window.localStorage?.getItem('nyxih.trade.folderShares') || '{}'
  );
  if (storedFolderShares && typeof storedFolderShares === 'object' && !Array.isArray(storedFolderShares)) {
    for (const [folderId, share] of Object.entries(storedFolderShares)) {
      if (!state.folders.some((folder) => folder.id === folderId) || !share || typeof share !== 'object') continue;
      const url = String(share.url || '').trim();
      const id = String(share.id || '').trim();
      const editToken = typeof share.editToken === 'string' && /^[a-f0-9]{64}$/.test(share.editToken)
        ? share.editToken
        : '';
      if (/^https?:\/\//i.test(url) && /^ts_[a-f0-9]{24}$/.test(id)) {
        state.folderShares[folderId] = { url, id, editToken, updatedAt: String(share.updatedAt || '') };
      }
    }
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

function saveFolderState() {
  try {
    window.localStorage?.setItem('nyxih.trade.folders', JSON.stringify(state.folders));
    window.localStorage?.setItem(
      'nyxih.trade.categoryFolders',
      JSON.stringify(state.categoryFolders)
    );
    window.localStorage?.setItem('nyxih.trade.categoryNotes', JSON.stringify(state.categoryNotes));
    window.localStorage?.setItem('nyxih.trade.folderShares', JSON.stringify(state.folderShares));
  } catch {
    /* storage is optional */
  }
}

function validFolderId(folderId) {
  return Boolean(folderId) && state.folders.some((folder) => folder.id === folderId);
}

function folderById(folderId) {
  return state.folders.find((folder) => folder.id === folderId) || null;
}

function currentFolder() {
  return folderById(state.currentFolderId);
}

function categoryFolderId(category) {
  const folderId = state.categoryFolders[category];
  return validFolderId(folderId) ? folderId : '';
}

function categoriesInFolder(folderId) {
  return categoryNames().filter((category) => categoryFolderId(category) === folderId);
}

/** A category determines its folder; folderId carries searches with no category. */
function savedFolderId(item) {
  if (!item) return '';
  const category = savedDisplayCategory(item);
  if (category !== 'Uncategorized') return categoryFolderId(category);
  return validFolderId(item.folderId) ? item.folderId : '';
}

function rootCategories() {
  return categoryNames().filter((category) => !categoryFolderId(category));
}

function newFolderId() {
  let id = '';
  do {
    id = `folder_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  } while (state.folders.some((folder) => folder.id === id));
  return id;
}

function setCategoryFolder(category, folderId) {
  const name = String(category || '').trim().slice(0, 60);
  if (!name || name === 'Uncategorized') return;
  if (!state.categories.includes(name)) state.categories.push(name);
  if (validFolderId(folderId)) state.categoryFolders[name] = folderId;
  else delete state.categoryFolders[name];
  saveCategories();
  saveFolderState();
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
  const fromFolderId = state.categoryFolders[from];
  const fromNote = state.categoryNotes[from] || '';
  state.categories = state.categories.filter((name) => name !== from);
  if (to && to !== 'Uncategorized' && !state.categories.includes(to)) state.categories.push(to);
  if (to && to !== 'Uncategorized' && fromFolderId && !state.categoryFolders[to]) {
    state.categoryFolders[to] = fromFolderId;
  }
  delete state.categoryFolders[from];
  delete state.categoryNotes[from];
  if (to && to !== 'Uncategorized' && fromNote) state.categoryNotes[to] = fromNote;
  saveCategories();
  saveFolderState();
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
    <button class="saved-form-btn" type="button" data-edit-save title="Save category" aria-label="Save category">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7" /></svg>
    </button>
    <button class="saved-form-btn saved-form-cancel" type="button" data-edit-cancel title="Cancel" aria-label="Cancel category edit">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>`;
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

const listingActionTimers = new Map();
/** Short-lived status text directly under a listing's action buttons. */
function setListingActionStatus(index, message, timeout = 0) {
  const element = resultsEl.querySelector(`[data-action-status="${Number(index)}"]`);
  if (!element) return;
  const previous = listingActionTimers.get(String(index));
  if (previous) clearTimeout(previous);
  element.textContent = message || '';
  if (!message || !timeout) return;
  const timer = setTimeout(() => {
    listingActionTimers.delete(String(index));
    if (element.isConnected && element.textContent === message) element.textContent = '';
  }, timeout);
  listingActionTimers.set(String(index), timer);
}

/* ---------- Search activity feedback ---------- */
const searchActivities = new Map();
let sortRequestSeq = 0;
let searchActivityTicker = null;
let searchActivityError = '';
let searchActivityErrorTimer = null;

function activeSearchKey() {
  return busyKey([...searchActivities.keys()]);
}

function searchOperationActive() {
  return ['search', 'import', 'sort'].some((key) => searchActivities.has(key));
}

function updateSearchActivityElapsed() {
  const entries = [...searchActivities.values()];
  if (!entries.length) {
    stopSearchActivityTicker();
    return;
  }
  const startedAt = Math.min(...entries.map((entry) => entry.startedAt));
  const text = elapsedLabel(Date.now() - startedAt);
  if (searchActivityElapsed) searchActivityElapsed.textContent = text;
  resultsEl.querySelectorAll('.search-loading-elapsed').forEach((el) => {
    el.textContent = text;
  });
}

function startSearchActivityTicker() {
  if (searchActivityTicker) return;
  searchActivityTicker = setInterval(updateSearchActivityElapsed, 100);
  updateSearchActivityElapsed();
}

function stopSearchActivityTicker() {
  if (!searchActivityTicker) return;
  clearInterval(searchActivityTicker);
  searchActivityTicker = null;
}

function clearSearchErrorTimer() {
  if (!searchActivityErrorTimer) return;
  clearTimeout(searchActivityErrorTimer);
  searchActivityErrorTimer = null;
}

function clearSearchError() {
  clearSearchErrorTimer();
  searchActivityError = '';
}

function updateLoadMoreButton() {
  const button = resultsEl.querySelector('#load-more');
  if (!button) return;
  button.classList.toggle('is-busy', state.loadingMore);
  button.disabled = state.loadingMore;
  button.textContent = state.loadingMore ? activityLabel('more').button : 'Load more';
}

function renderSearchActivity() {
  const entries = [...searchActivities.values()];
  const busy = entries.length > 0;
  const error = busy ? '' : searchActivityError;
  if (searchActivityEl) {
    searchActivityEl.hidden = !busy && !error;
    searchActivityEl.classList.toggle('is-error', !busy && Boolean(error));
    searchActivityEl.classList.toggle('is-busy', busy);
    searchActivityEl.setAttribute('aria-busy', busy ? 'true' : 'false');
  }
  if (busy) {
    if (searchActivityText) searchActivityText.textContent = entries[entries.length - 1].message;
    if (searchActivityElapsed) searchActivityElapsed.hidden = false;
    if (searchActivityClose) searchActivityClose.hidden = true;
    startSearchActivityTicker();
  } else if (error) {
    if (searchActivityText) searchActivityText.textContent = error;
    if (searchActivityElapsed) searchActivityElapsed.hidden = true;
    if (searchActivityClose) searchActivityClose.hidden = false;
    stopSearchActivityTicker();
  } else {
    stopSearchActivityTicker();
  }
  if (resultsEl) resultsEl.setAttribute('aria-busy', busy ? 'true' : 'false');
  updateDirtyIndicator();
  updateLoadMoreButton();
  setLiveUi();
}

function startSearchActivity(key, message) {
  clearSearchErrorTimer();
  searchActivityError = '';
  searchActivities.set(key, {
    message: message || activityLabel(key).text,
    startedAt: Date.now()
  });
  renderSearchActivity();
}

function stopSearchActivity(key) {
  if (!searchActivities.has(key)) return;
  searchActivities.delete(key);
  renderSearchActivity();
}

function showSearchError(message) {
  const text = String(message || 'Search failed.').trim() || 'Search failed.';
  clearSearchError();
  searchActivityError = text;
  renderSearchActivity();
  searchActivityErrorTimer = setTimeout(() => {
    if (searchActivityError !== text) return;
    searchActivityError = '';
    searchActivityErrorTimer = null;
    renderSearchActivity();
  }, 12000);
}

function renderSearchLoading(key) {
  const info = activityLabel(key);
  resultsEl.innerHTML = `<div class="search-loading" role="status" aria-live="polite">
    <span class="search-spinner" aria-hidden="true"></span>
    <div class="search-loading-title">${esc(info.text)}</div>
    <div class="search-loading-sub">Waiting for the official trade site — <span class="search-loading-elapsed" aria-hidden="true">${esc(elapsedLabel(0))}</span></div>
  </div>`;
  resultsCount.textContent = info.chip || activityLabel('search').chip;
  resultsEl.scrollTop = 0;
  updateSearchActivityElapsed();
}

function renderEmptyResults() {
  resultsEl.innerHTML = '<p class="muted small">Choose filters and press Search.</p>';
  resultsCount.textContent = 'No search yet';
  state.lastUrl = null;
  updateOpenTradeButton();
}

function restoreResultsAfterFailure() {
  if (state.lastResult) renderResults();
  else renderEmptyResults();
}

function optionValue(value, selected) {
  // GGG's schema uses a null option id for booleans' "No" (e.g. Collapse
  // Listings by Account) while the trade query uses { option: "false" }. Map
  // that No option to "false" so No is selectable and imports round-trip.
  const id =
    value.id === null || value.id === undefined
      ? /^no$/i.test(String(value.text || '').trim())
        ? 'false'
        : ''
      : value.id;
  return `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(value.text)}</option>`;
}

function filterValue(groupId, fieldId) {
  return state.filters[`${groupId}|${fieldId}`] || {};
}

function fieldHtml(group, field) {
  const key = `${group.id}|${field.id}`;
  const value = filterValue(group.id, field.id);
  const label = `<span class="filter-label" title="${esc(field.tip || '')}">${esc(field.text || field.id)}</span>`;
  // GGG's wide filter pane: Type Filters keeps category/rarity full width and
  // pairs ilvl/quality; Trade Filters is always full width. Other groups pair
  // their fields two per row (see the wide media query in search-ggg.css).
  const fullClass =
    group.id === 'trade_filters' || (group.id === 'type_filters' && (field.id === 'category' || field.id === 'rarity'))
      ? ' full'
      : '';
  if (field.option) {
    const schemaOptions = field.option.options || [];
    const hasAny = schemaOptions.some((option) => /^any$/i.test(String(option.text || '').trim()));
    const anyOption = hasAny ? '' : '<option value="">Any</option>';
    const options = schemaOptions
      .map((option) => optionValue(option, value.option))
      .join('');
    if (field.minMax) {
      return `<div class="filter-row four${fullClass}" data-key="${esc(key)}">${label}
        <select data-filter="${esc(key)}" data-part="option">${anyOption}${options}</select>
        <input type="number" placeholder="MIN" data-filter="${esc(key)}" data-part="min" value="${esc(value.min ?? '')}" />
        <input type="number" placeholder="MAX" data-filter="${esc(key)}" data-part="max" value="${esc(value.max ?? '')}" />
      </div>`;
    }
    return `<div class="filter-row${fullClass}" data-key="${esc(key)}">${label}
      <select class="single" data-filter="${esc(key)}" data-part="option">${anyOption}${options}</select>
    </div>`;
  }
  if (field.minMax) {
    return `<div class="filter-row${fullClass}" data-key="${esc(key)}">${label}
      <input type="number" placeholder="MIN" data-filter="${esc(key)}" data-part="min" value="${esc(value.min ?? '')}" />
      <input type="number" placeholder="MAX" data-filter="${esc(key)}" data-part="max" value="${esc(value.max ?? '')}" />
    </div>`;
  }
  if (field.input) {
    return `<div class="filter-row three${fullClass}" data-key="${esc(key)}">${label}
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
  const buttonLabel = document.createElement('span');
  buttonLabel.className = 'nyxih-select-label';
  button.append(buttonLabel);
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
    buttonLabel.textContent = selected ? selected.text : 'Any';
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
    // Wide enough for the longest Buyout Price currency labels even when the
    // trigger sits in a narrow four-column filter row.
    menu.style.width = `${Math.max(rect.width, 190)}px`;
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
      if (event.key === 'Enter') {
        first.click();
        if (!searchOperationActive()) void runSearch();
      }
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
  filtersGroupHost.innerHTML = GROUP_ORDER.map((groupId) => {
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

function statGroupTypeInfo(type, variant) {
  const rawType = String(type || 'and').toLowerCase();
  const rawVariant = String(variant || '');
  return (
    STAT_GROUP_TYPES.find((entry) => entry.type === rawType && String(entry.variant || '') === rawVariant) ||
    STAT_GROUP_TYPES.find((entry) => entry.type === rawType && !entry.variant) ||
    STAT_GROUP_TYPES[0]
  );
}

function statGroupLabel(group) {
  return statGroupTypeInfo(group?.type, group?.variant).label;
}

function statGroupSupportsValue(group) {
  return ['count', 'if', 'weight', 'crucible'].includes(String(group?.type || 'and').toLowerCase());
}

function statGroupIsWeighted(group) {
  return String(group?.type || '').toLowerCase() === 'weight';
}

function statGroupIsDomainGroup(group) {
  const type = String(group?.type || '').toLowerCase();
  return type === 'crucible' || type === 'mercenary';
}

/** Whether GGG exposes this stat domain for the active game. */
function statGroupDomainAvailable(domain) {
  const target = String(domain || '').toLowerCase();
  if (!target || !state.meta?.stats) return false;
  return state.meta.stats.some((group) => {
    if (String(group?.id || '').toLowerCase() === target) return true;
    return (group?.entries || []).some((entry) => String(entry?.type || '').toLowerCase() === target);
  });
}

/** Crucible paths / mercenary skill groups only accept their own stat domain. */
function statGroupPickerEntries(entries, group) {
  if (!statGroupIsDomainGroup(group)) return entries;
  const type = String(group.type).toLowerCase();
  return entries.filter((entry) => String(entry.type || '').toLowerCase() === type);
}

function nextStatGroupId() {
  const id = `stat-group-${state.nextGroupId || 1}`;
  state.nextGroupId = (state.nextGroupId || 1) + 1;
  return id;
}

function newStatGroup(type = 'and', variant = '') {
  const rawType = String(type || 'and').toLowerCase();
  return {
    id: nextStatGroupId(),
    type: STAT_GROUP_TYPE_IDS.includes(rawType) ? rawType : 'and',
    variant: rawType === 'weight' ? String(variant || '') : '',
    min: '',
    max: '',
    filters: []
  };
}

function resetStatGroups() {
  state.nextGroupId = 1;
  const group = newStatGroup('and');
  state.statGroups = [group];
  state.activeGroupId = group.id;
  state.stats = [];
}

function ensureStatGroups() {
  if (!Array.isArray(state.statGroups) || !state.statGroups.length) {
    resetStatGroups();
    return state.statGroups;
  }
  for (const group of state.statGroups) {
    if (!group || typeof group !== 'object') continue;
    if (!group.id) group.id = nextStatGroupId();
    const rawType = String(group.type || 'and').toLowerCase();
    group.type = STAT_GROUP_TYPE_IDS.includes(rawType) ? rawType : 'and';
    if (group.type !== 'weight') group.variant = '';
    if (!Array.isArray(group.filters)) group.filters = [];
    if (group.min === undefined || group.min === null) group.min = '';
    if (group.max === undefined || group.max === null) group.max = '';
  }
  if (!state.statGroups.some((group) => group.id === state.activeGroupId)) {
    state.activeGroupId = state.statGroups[0].id;
  }
  return state.statGroups;
}

function statGroupById(id) {
  ensureStatGroups();
  return state.statGroups.find((group) => group.id === id) || null;
}

function activeStatGroup() {
  ensureStatGroups();
  return state.statGroups.find((group) => group.id === state.activeGroupId) || state.statGroups[0];
}

function setActiveStatGroup(id) {
  ensureStatGroups();
  if (!state.statGroups.some((group) => group.id === id) || state.activeGroupId === id) return;
  state.activeGroupId = id;
  selectedStatsEl.querySelectorAll('.stat-group').forEach((element) => {
    element.classList.toggle('is-active', element.dataset.statGroup === id);
  });
}

/** Flat stat list kept for old saved searches, payload consumers and tests. */
function flattenStatGroups() {
  const out = [];
  for (const group of ensureStatGroups()) {
    for (const stat of group.filters) out.push({ ...stat });
  }
  return out;
}

function syncLegacyStats() {
  state.stats = flattenStatGroups();
  return state.stats;
}

/**
 * Load either the new statGroups state or a legacy flat stats list.
 * Legacy searches become a single AND group, preserving every imported row.
 */
function normalizeLoadedStatGroups(saved) {
  state.statGroups = [];
  state.nextGroupId = 1;
  const rawGroups = Array.isArray(saved?.statGroups) ? saved.statGroups.filter(Boolean) : [];
  for (const raw of rawGroups) {
    if (!raw || typeof raw !== 'object') continue;
    const rawType = String(raw.type || 'and').toLowerCase();
    const type = STAT_GROUP_TYPE_IDS.includes(rawType) ? rawType : 'and';
    const group = newStatGroup(type, raw.variant || '');
    group.min = raw.min === undefined || raw.min === null ? '' : raw.min;
    group.max = raw.max === undefined || raw.max === null ? '' : raw.max;
    group.filters = (Array.isArray(raw.filters) ? raw.filters : [])
      .filter((stat) => stat && typeof stat.id === 'string')
      .map((stat) => ({ ...stat }));
    state.statGroups.push(group);
  }
  if (!state.statGroups.length) {
    const group = newStatGroup('and');
    group.filters = (Array.isArray(saved?.stats) ? saved.stats : [])
      .filter((stat) => stat && typeof stat.id === 'string')
      .map((stat) => ({ ...stat }));
    state.statGroups = [group];
  }
  state.activeGroupId = state.statGroups[0].id;
  syncLegacyStats();
}

function statRowHtml(group, stat, index) {
  const type = stat.type || String(stat.id || '').split('.')[0] || 'stat';
  const isOption = String(stat.id || '').includes('|');
  const inactive = stat.disabled === true;
  const weighted = statGroupIsWeighted(group) && !isOption;
  const weightValue = stat.weight === undefined || stat.weight === null || stat.weight === '' ? 1 : stat.weight;
  const kindBadge = showStatKind(type)
    ? `<span class="stat-kind kind-${esc(kindClass(type))}">${esc(String(type).toUpperCase())}</span>`
    : '';
  const values = isOption
    ? '<span class="stat-row-option" title="This stat is a fixed option; no roll value is sent">option</span>'
    : `<input type="number" placeholder="MIN" data-stat-min="${index}" data-stat-group="${esc(group.id)}" aria-label="Minimum ${esc(stat.text || 'stat')}" value="${esc(stat.min ?? '')}" />
    <input type="number" placeholder="MAX" data-stat-max="${index}" data-stat-group="${esc(group.id)}" aria-label="Maximum ${esc(stat.text || 'stat')}" value="${esc(stat.max ?? '')}" />`;
  const weight = weighted
    ? `<input class="stat-weight-input" type="number" step="0.1" min="0.1" max="48" placeholder="WGT" title="Weight" aria-label="Weight for ${esc(stat.text || 'stat')}" data-stat-weight="${index}" data-stat-group="${esc(group.id)}" value="${esc(weightValue)}" />`
    : '';
  return `<div class="stat-row${isOption ? ' is-option' : ''}${weighted ? ' is-weighted' : ''}${inactive ? ' is-inactive' : ''}" data-stat-index="${index}" data-stat-group="${esc(group.id)}">
    <span class="stat-row-main">
      <button class="stat-row-toggle" type="button" data-stat-toggle="${index}" data-stat-group="${esc(group.id)}" aria-pressed="${inactive ? 'false' : 'true'}" title="${inactive ? 'Include this stat in the search' : 'Exclude this stat from the search (kept, not removed)'}" aria-label="${inactive ? 'Enable' : 'Disable'} ${esc(stat.text || 'stat filter')}">${inactive ? '○' : '✓'}</button>
      <button class="stat-row-edit" type="button" data-stat-edit="${index}" data-stat-group="${esc(group.id)}" title="Click to change this stat filter" aria-label="Change ${esc(stat.text || 'stat filter')}">
        ${kindBadge}<span class="stat-row-label" title="${esc(stat.text)}">${esc(stat.text)}</span>
      </button>
    </span>
    ${weight}${values}
    <button type="button" class="stat-row-remove" data-stat-remove="${index}" data-stat-group="${esc(group.id)}" title="Remove stat filter" aria-label="Remove ${esc(stat.text || 'stat filter')}">×</button>
  </div>`;
}

function statGroupValueHtml(group) {
  if (!statGroupSupportsValue(group)) return '';
  const type = String(group.type || '').toLowerCase();
  const label = type === 'weight' ? 'Total' : type === 'count' ? 'Count' : type === 'crucible' ? 'Match' : 'Range';
  const minTitle =
    type === 'weight'
      ? 'Minimum total weight'
      : type === 'count'
        ? 'Minimum matched stat filters'
        : type === 'crucible'
          ? 'Minimum matching Crucible tree nodes (optional)'
          : 'Minimum (optional)';
  const maxTitle =
    type === 'weight'
      ? 'Maximum total weight'
      : type === 'count'
        ? 'Maximum matched stat filters'
        : type === 'crucible'
          ? 'Maximum matching Crucible tree nodes (optional)'
          : 'Maximum (optional)';
  return `<span class="stat-group-value">
    <span class="stat-group-value-label">${esc(label)}</span>
    <input type="number" placeholder="MIN" title="${esc(minTitle)}" aria-label="${esc(minTitle)}" data-group-min="${esc(group.id)}" value="${esc(group.min ?? '')}" />
    <span class="stat-group-value-mark" aria-hidden="true">/</span>
    <input type="number" placeholder="MAX" title="${esc(maxTitle)}" aria-label="${esc(maxTitle)}" data-group-max="${esc(group.id)}" value="${esc(group.max ?? '')}" />
  </span>`;
}

function renderImplicitStatGroupActions(group) {
  return `${statGroupValueHtml(group)}
    <button class="stat-group-edit" type="button" data-group-type-menu="${esc(group.id)}" title="Change stat group type" aria-label="Change stat group type (${esc(statGroupLabel(group))})" aria-haspopup="menu">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="m13.5 7.5 3 3" /></svg>
    </button>
    <button class="stat-group-remove" type="button" data-group-remove="${esc(group.id)}" title="Remove stat group" aria-label="Remove stat group">×</button>`;
}

function renderStatGroupHtml(group, { implicit = false } = {}) {
  const label = statGroupLabel(group);
  const rows = group.filters.map((stat, index) => statRowHtml(group, stat, index)).join('');
  const weightHead =
    statGroupIsWeighted(group) && group.filters.length
      ? '<div class="stat-weight-head" aria-hidden="true"><span></span><span>Weight</span><span>Min</span><span>Max</span><span></span></div>'
      : '';
  const attributes = [
    `class="stat-group${group.id === state.activeGroupId ? ' is-active' : ''}${implicit ? ' is-implicit' : ''}"`,
    `data-stat-group="${esc(group.id)}"`,
    `data-group-type="${esc(group.type)}"`,
    group.variant ? `data-group-variant="${esc(group.variant)}"` : '',
    `aria-label="${esc(label)} stat group"`
  ].filter(Boolean).join(' ');
  const head = implicit ? '' : `<div class="stat-group-head">
      <button class="stat-group-type-btn" type="button" data-group-type-menu="${esc(group.id)}" title="Change stat group type" aria-haspopup="menu">${esc(label)}<span class="stat-group-caret" aria-hidden="true">▾</span></button>
      <div class="stat-group-head-right">
        ${statGroupValueHtml(group)}
        <button class="stat-group-remove" type="button" data-group-remove="${esc(group.id)}" title="Remove stat group" aria-label="Remove ${esc(label)} stat group">×</button>
      </div>
    </div>`;
  return `<section ${attributes}>
    ${head}
    <div class="stat-group-filters">
      ${weightHead}${rows}
    </div>
    <div class="stat-group-foot">
      <button class="stat-group-add" type="button" data-group-add-filter="${esc(group.id)}" title="Add a stat filter to this group"><span>+ Add Stat Filter</span><span class="stat-group-caret" aria-hidden="true">▾</span></button>
    </div>
  </section>`;
}

function renderStats() {
  if (statEdit) cancelStatEdit();
  ensureStatGroups();
  const firstGroup = state.statGroups[0];
  const implicitFirst = Boolean(
    firstGroup && String(firstGroup.type || 'and').toLowerCase() === 'and'
  );
  if (statsHeadActions) {
    statsHeadActions.innerHTML = implicitFirst ? renderImplicitStatGroupActions(firstGroup) : '';
  }
  // Match GGG's clean empty state: the default empty AND group is not drawn
  // until it has stats (or another group makes an empty active group useful).
  const visibleGroups = state.statGroups.filter(
    (group) => group.filters.length > 0 || (state.statGroups.length > 1 && group.id === state.activeGroupId)
  );
  selectedStatsEl.innerHTML = visibleGroups
    .map((group) => renderStatGroupHtml(group, { implicit: implicitFirst && group.id === firstGroup.id }))
    .join('');
  syncLegacyStats();
  const groupById = (id) => state.statGroups.find((group) => group.id === id) || null;

  selectedStatsEl.querySelectorAll('[data-stat-min]').forEach((input) => {
    input.addEventListener('input', () => {
      const stat = groupById(input.dataset.statGroup)?.filters[Number(input.dataset.statMin)];
      if (!stat) return;
      if (input.value !== '' && Number.isFinite(Number(input.value))) stat.min = Number(input.value);
      else delete stat.min;
      syncLegacyStats();
    });
  });
  selectedStatsEl.querySelectorAll('[data-stat-max]').forEach((input) => {
    input.addEventListener('input', () => {
      const stat = groupById(input.dataset.statGroup)?.filters[Number(input.dataset.statMax)];
      if (!stat) return;
      if (input.value !== '' && Number.isFinite(Number(input.value))) stat.max = Number(input.value);
      else delete stat.max;
      syncLegacyStats();
    });
  });
  selectedStatsEl.querySelectorAll('[data-stat-weight]').forEach((input) => {
    input.addEventListener('input', () => {
      const stat = groupById(input.dataset.statGroup)?.filters[Number(input.dataset.statWeight)];
      if (!stat) return;
      if (input.value !== '' && Number.isFinite(Number(input.value)) && Number(input.value) > 0) stat.weight = Number(input.value);
      else delete stat.weight;
      syncLegacyStats();
    });
  });
  selectedStatsEl.querySelectorAll('[data-group-min]').forEach((input) => {
    input.addEventListener('input', () => {
      const group = groupById(input.dataset.groupMin);
      if (!group) return;
      if (input.value !== '' && Number.isFinite(Number(input.value))) group.min = Number(input.value);
      else group.min = '';
    });
  });
  selectedStatsEl.querySelectorAll('[data-group-max]').forEach((input) => {
    input.addEventListener('input', () => {
      const group = groupById(input.dataset.groupMax);
      if (!group) return;
      if (input.value !== '' && Number.isFinite(Number(input.value))) group.max = Number(input.value);
      else group.max = '';
    });
  });
  selectedStatsEl.querySelectorAll('[data-stat-remove]').forEach((button) => {
    button.addEventListener('click', () => {
      const group = groupById(button.dataset.statGroup);
      if (!group) return;
      group.filters.splice(Number(button.dataset.statRemove), 1);
      renderStats();
      updateDirtyIndicator();
    });
  });
  selectedStatsEl.querySelectorAll('[data-stat-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const group = groupById(button.dataset.statGroup);
      const stat = group?.filters[Number(button.dataset.statToggle)];
      if (!stat) return;
      stat.disabled = !stat.disabled;
      renderStats();
      updateDirtyIndicator();
    });
  });
  selectedStatsEl.querySelectorAll('[data-group-remove]').forEach((button) => {
    button.addEventListener('click', () => {
      removeStatGroup(button.dataset.groupRemove);
    });
  });
  selectedStatsEl.querySelectorAll('[data-group-type-menu]').forEach((button) => {
    button.addEventListener('click', () => {
      openStatGroupMenu(button, { mode: 'change', groupId: button.dataset.groupTypeMenu });
    });
  });
  selectedStatsEl.querySelectorAll('[data-group-add-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      openStatPicker(button.dataset.groupAddFilter);
    });
  });
  statsHeadActions?.querySelectorAll('[data-group-type-menu]').forEach((button) => {
    button.addEventListener('click', () => {
      openStatGroupMenu(button, { mode: 'change', groupId: button.dataset.groupTypeMenu });
    });
  });
  statsHeadActions?.querySelectorAll('[data-group-remove]').forEach((button) => {
    button.addEventListener('click', () => {
      removeStatGroup(button.dataset.groupRemove);
    });
  });
}

function removeStatGroup(groupId) {
  ensureStatGroups();
  if (state.statGroups.length <= 1) {
    resetStatGroups();
  } else {
    state.statGroups = state.statGroups.filter((group) => group.id !== groupId);
    if (!state.statGroups.some((group) => group.id === state.activeGroupId)) {
      state.activeGroupId = state.statGroups[0].id;
    }
  }
  renderStats();
  updateDirtyIndicator();
}

function setStatGroupType(groupId, type, variant = '') {
  const group = statGroupById(groupId);
  if (!group) return;
  const previousType = group.type;
  const rawType = String(type || 'and').toLowerCase();
  group.type = STAT_GROUP_TYPE_IDS.includes(rawType) ? rawType : 'and';
  group.variant = group.type === 'weight' ? String(variant || '') : '';
  // COUNT/IF ranges and weighted-sum totals mean different things; clear the
  // old threshold when switching between those families (weight v1 <-> v2 keeps it).
  if (
    (group.type === 'weight') !== (previousType === 'weight') ||
    (group.type === 'crucible') !== (previousType === 'crucible')
  ) {
    group.min = '';
    group.max = '';
  }
  if (!statGroupSupportsValue(group)) {
    group.min = '';
    group.max = '';
  }
  // Crucible/Mercenary groups only accept their own stat domain; switching
  // into or out of them drops stats that GGG would reject for that group.
  if (statGroupIsDomainGroup(group)) {
    group.filters = group.filters.filter(
      (stat) => String(stat.type || '').toLowerCase() === String(group.type).toLowerCase()
    );
  } else {
    group.filters = group.filters.filter(
      (stat) => !['crucible', 'mercenary'].includes(String(stat.type || '').toLowerCase())
    );
  }
  if (group.type === 'weight') {
    for (const stat of group.filters) {
      if (String(stat.id || '').includes('|')) continue;
      if (!(Number(stat.weight) > 0)) stat.weight = 1;
    }
  }
  closeStatGroupMenu();
  renderStats();
  updateDirtyIndicator();
}

function addStatGroup(type = 'and', variant = '') {
  ensureStatGroups();
  const group = newStatGroup(type, variant);
  state.statGroups.push(group);
  state.activeGroupId = group.id;
  closeStatGroupMenu();
  renderStats();
  updateDirtyIndicator();
  const element = selectedStatsEl.querySelector(`[data-stat-group="${CSS.escape(group.id)}"]`);
  element?.scrollIntoView({ block: 'nearest' });
  return group;
}

function addStatToGroup(entry, groupId = state.activeGroupId) {
  ensureStatGroups();
  const group = statGroupById(groupId) || activeStatGroup();
  if (!group) return false;
  if (group.filters.some((stat) => stat.id === entry.id)) return false;
  if (
    statGroupIsDomainGroup(group) &&
    String(entry.type || '').toLowerCase() !== String(group.type).toLowerCase()
  ) {
    return false;
  }
  const stat = {
    id: entry.id,
    text: entry.text,
    type: entry.type || '',
    group: entry.group || '',
    min: '',
    max: ''
  };
  if (statGroupIsWeighted(group) && !String(stat.id).includes('|')) stat.weight = 1;
  group.filters.push(stat);
  state.activeGroupId = group.id;
  renderStats();
  updateDirtyIndicator();
  return true;
}

function filterByItemStats(listing) {
  if (!listing) return;
  const filters = statFiltersForMods(listing.mods, state.meta, {
    itemClass: listing.itemClass || listing.preview?.itemClass || '',
    itemTags: Array.isArray(listing.preview?.tags) ? listing.preview.tags : [],
    game: state.game
  });
  if (!filters.length) {
    note('No filterable item stats were found on that item.');
    return;
  }
  ensureStatGroups();
  const group = state.statGroups[0];
  group.type = 'and';
  group.variant = '';
  group.min = '';
  group.max = '';
  const existing = new Set(group.filters.map((stat) => stat.id));
  const added = filters.filter((stat) => !existing.has(stat.id));
  group.filters.push(...added);
  state.activeGroupId = group.id;
  renderStats();
  updateDirtyIndicator();
  note(`${added.length} item stat${added.length === 1 ? '' : 's'} added to the default filter group.`);
  if (!searchOperationActive()) void runSearch();
}

let statGroupMenuState = null;

function closeStatGroupMenu() {
  const menu = document.getElementById('stat-group-menu');
  if (menu) menu.hidden = true;
  statGroupMenuState = null;
}

function openStatGroupMenu(anchor, { mode = 'add', groupId = '' } = {}) {
  const menu = document.getElementById('stat-group-menu');
  if (!menu || !anchor) return;
  const current = groupId ? statGroupById(groupId) : null;
  const items = STAT_GROUP_TYPES.map((entry) => {
    const selected = Boolean(
      current &&
        String(current.type) === entry.type &&
        String(current.variant || '') === String(entry.variant || '')
    );
    const unavailableDomain = Boolean(entry.domain) && !statGroupDomainAvailable(entry.domain);
    const disabled = Boolean(entry.disabled) || unavailableDomain;
    const hint = unavailableDomain
      ? `Path of Exile 1 only — GGG does not expose these filters for ${gameDisplayName(state.game)}`
      : entry.hint || '';
    return `<button type="button" class="stat-group-menu-item${disabled ? ' is-disabled' : ''}${selected ? ' is-selected' : ''}" role="menuitem" data-group-type-choice="${esc(entry.type)}" data-group-variant="${esc(entry.variant || '')}"${disabled ? ' disabled aria-disabled="true"' : ''} title="${esc(hint)}">
      <span class="stat-group-menu-label">${esc(entry.label)}</span>
      <span class="stat-group-menu-hint">${esc(hint)}</span>
    </button>`;
  }).join('');
  menu.innerHTML = `<div class="stat-group-menu-head">${mode === 'add' ? 'Add stat group' : 'Stat group type'}</div>${items}`;
  menu.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
  let top = rect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - 8) {
    top = Math.max(8, rect.top - menuRect.height - 4);
  }
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  statGroupMenuState = { mode, groupId };
  menu.querySelectorAll('[data-group-type-choice]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled) return;
      const selected = { ...statGroupMenuState };
      closeStatGroupMenu();
      const type = button.dataset.groupTypeChoice;
      const variant = button.dataset.groupVariant || '';
      if (selected.mode === 'add') addStatGroup(type, variant);
      else setStatGroupType(selected.groupId, type, variant);
    });
  });
}

function openStatPicker(groupId = '') {
  ensureStatGroups();
  if (groupId) setActiveStatGroup(groupId);
  closeStatGroupMenu();
  statQueryEl.value = '';
  statQueryEl.focus();
  renderSuggestions({ starter: true });
}

let statEntriesCache = { meta: null, entries: [] };

function statEntries() {
  if (!state.meta) return [];
  if (statEntriesCache.meta === state.meta) return statEntriesCache.entries;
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
  statEntriesCache = { meta: state.meta, entries: out };
  return out;
}

function kindClass(type) {
  const value = String(type || 'stat').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return value || 'stat';
}

function showStatKind(type) {
  const value = String(type || '').toLowerCase();
  return Boolean(value) && value !== 'explicit' && value !== 'stat';
}

/** Group picker rows by GGG stat domain, with pseudo first and explicit second. */
function groupedStatEntries(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const type = String(entry.type || 'stat').toLowerCase();
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push(entry);
  }
  const rank = (type) => {
    const index = STAT_SECTION_ORDER.indexOf(type);
    return index === -1 ? STAT_SECTION_ORDER.length : index;
  };
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}

function popularStatEntries() {
  const entries = statEntries();
  if (!entries.length) return [];
  const picked = [];
  const used = new Set();
  for (const pattern of STAT_POPULAR_PATTERNS) {
    const match = entries.find((entry) => pattern.test(entry.text || '') && !used.has(entry.id));
    if (!match) continue;
    used.add(match.id);
    picked.push(match);
    if (picked.length >= 12) break;
  }
  for (const entry of entries) {
    if (picked.length >= 12) break;
    if (used.has(entry.id)) continue;
    used.add(entry.id);
    picked.push(entry);
  }
  return picked;
}

function renderStatSuggestionList(container, { query = '', target, starter = false, onPick }) {
  const term = String(query || '').trim().toLowerCase();
  if (!term && !starter) {
    container.hidden = true;
    return;
  }
  const domainGroup = statGroupIsDomainGroup(target);
  const entries = statGroupPickerEntries(statEntries(), target);
  const matched = term
    ? entries.filter((entry) => entry.text.toLowerCase().includes(term) || entry.id.toLowerCase().includes(term))
    : domainGroup
      ? entries
      : popularStatEntries();
  const matches = matched.slice(0, term ? 40 : 24);
  // GGG groups the picker under PSEUDO / EXPLICIT / ... headings and prints the
  // domain tag only on non-explicit rows.
  const rows = groupedStatEntries(matches)
    .map(([type, list]) => {
      const heading = `<div class="stat-suggestion-section" role="presentation">${esc(String(type || 'stat').toUpperCase())}</div>`;
      const items = list
        .map((entry) => {
          const rowType = entry.type || type;
          const kind = showStatKind(rowType)
            ? `<span class="stat-kind kind-${esc(kindClass(rowType))}">${esc(String(rowType).toUpperCase())}</span>`
            : '';
          return `<button class="stat-suggestion" type="button" data-stat-id="${esc(entry.id)}" data-stat-text="${esc(entry.text)}" data-stat-type="${esc(entry.type || '')}" data-stat-group="${esc(entry.group || '')}">
            <span class="stat-suggestion-main">${kind}<span class="stat-suggestion-text">${esc(entry.text)}</span></span>
          </button>`;
        })
        .join('');
      return heading + items;
    })
    .join('');
  const emptyMessage = domainGroup
    ? `No ${statGroupLabel(target)} filters are exposed by GGG for ${gameDisplayName(state.game)}.`
    : 'No matching stat.';
  container.innerHTML = rows || `<p class="muted small" style="padding:8px 10px">${esc(emptyMessage)}</p>`;
  container.hidden = false;
  container.querySelectorAll('[data-stat-id]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      onPick?.(
        {
          id: button.dataset.statId,
          text: button.dataset.statText,
          type: button.dataset.statType || '',
          group: button.dataset.statGroup || 'Stat'
        }
      );
    });
  });
}

function renderSuggestions(options = {}) {
  const starter = options && options.starter === true;
  renderStatSuggestionList(suggestionsEl, {
    query: statQueryEl.value,
    target: activeStatGroup(),
    starter,
    onPick: (entry) => {
      addStatToGroup(entry, state.activeGroupId);
      statQueryEl.value = '';
      suggestionsEl.hidden = true;
    }
  });
}

function positionRowStatSuggestions() {
  if (!statEdit || rowSuggestionsEl.hidden) return;
  const input = statEdit.input;
  if (!input || !input.isConnected) return;
  const rect = input.getBoundingClientRect();
  const width = Math.max(240, Math.min(Math.max(rect.width, 320), window.innerWidth - 16));
  const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
  let top = rect.bottom + 2;
  const height = rowSuggestionsEl.offsetHeight;
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 2);
  rowSuggestionsEl.style.left = `${Math.round(left)}px`;
  rowSuggestionsEl.style.top = `${Math.round(top)}px`;
  rowSuggestionsEl.style.width = `${Math.round(width)}px`;
}

function renderRowStatSuggestions({ starter = true } = {}) {
  if (!statEdit) {
    rowSuggestionsEl.hidden = true;
    return;
  }
  const group = statGroupById(statEdit.groupId);
  if (!group || !statEdit.input) {
    rowSuggestionsEl.hidden = true;
    return;
  }
  renderStatSuggestionList(rowSuggestionsEl, {
    query: statEdit.input.value,
    target: group,
    starter,
    onPick: (entry) => replaceEditedStat(entry)
  });
  positionRowStatSuggestions();
}

function beginStatEdit(groupId, index) {
  const group = statGroupById(groupId);
  const stat = group?.filters?.[index];
  if (!group || !stat) return false;
  cancelStatEdit();
  setActiveStatGroup(groupId);
  suggestionsEl.hidden = true;
  if (document.activeElement === statQueryEl) statQueryEl.blur();
  const row = selectedStatsEl.querySelector(
    `.stat-row[data-stat-group="${CSS.escape(groupId)}"][data-stat-index="${index}"]`
  );
  const main = row?.querySelector('.stat-row-main');
  if (!row || !main) return false;
  const previousMainHtml = main.innerHTML;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'stat-row-edit-input';
  input.dataset.statEditInput = String(index);
  input.dataset.statGroup = groupId;
  input.value = stat.text || '';
  input.placeholder = 'Search stats';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', `Change ${stat.text || 'stat filter'}`);
  input.addEventListener('input', () => renderRowStatSuggestions({ starter: true }));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelStatEdit({ focusLabel: true });
      return;
    }
    if (
      event.key !== 'Enter' ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) return;
    event.preventDefault();
    event.stopPropagation();
    const first = rowSuggestionsEl.querySelector('[data-stat-id]');
    if (first) {
      first.click();
      if (!searchOperationActive()) void runSearch();
    } else {
      cancelStatEdit({ focusLabel: true });
    }
  });
  row.classList.add('is-editing');
  main.classList.add('is-editing-slot');
  main.innerHTML = '';
  main.appendChild(input);
  statEdit = { groupId, index, row, main, previousMainHtml, input };
  input.focus();
  input.select();
  renderRowStatSuggestions({ starter: true });
  return true;
}

function cancelStatEdit({ focusLabel = false } = {}) {
  if (!statEdit) return;
  const edit = statEdit;
  statEdit = null;
  rowSuggestionsEl.hidden = true;
  edit.row.classList.remove('is-editing');
  edit.main.classList.remove('is-editing-slot');
  edit.main.innerHTML = edit.previousMainHtml;
  if (focusLabel) edit.main.querySelector('[data-stat-edit]')?.focus();
}

function replaceEditedStat(entry) {
  if (!statEdit || !entry) return false;
  const { groupId, index } = statEdit;
  const group = statGroupById(groupId);
  const old = group?.filters?.[index];
  if (!group || !old) {
    cancelStatEdit();
    return false;
  }
  if (String(entry.id) === String(old.id)) {
    cancelStatEdit();
    return true;
  }
  if (
    statGroupIsDomainGroup(group) &&
    String(entry.type || '').toLowerCase() !== String(group.type).toLowerCase()
  ) return false;
  if (group.filters.some((stat, statIndex) => statIndex !== index && stat.id === entry.id)) {
    note('That stat is already in this group.');
    return false;
  }
  const option = String(entry.id).includes('|');
  const next = {
    id: entry.id,
    text: entry.text,
    type: entry.type || '',
    group: entry.group || '',
    min: option ? '' : (old.min ?? ''),
    max: option ? '' : (old.max ?? '')
  };
  if (statGroupIsWeighted(group) && !option) next.weight = old.weight ?? 1;
  group.filters[index] = next;
  cancelStatEdit();
  state.activeGroupId = group.id;
  renderStats();
  updateDirtyIndicator();
  return true;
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
  if (activeSearchKey()) return false;
  if (!current.idsTotal || current.nextOffset >= current.idsTotal) return false;
  const wait = 1200 - (Date.now() - state.lastListingRequestAt);
  if (wait > 0 && !force) return false;
  state.loadingMore = true;
  startSearchActivity('more', activityLabel('more').text);
  updateLoadMoreButton();
  try {
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    state.lastListingRequestAt = Date.now();
    const more = await window.nyxih.tradeSearchMore({
      id: current.id,
      offset: current.nextOffset,
      league: state.league,
      game: state.game
    });
    if (state.lastResult !== current) return false;
    if (!more || more.ok === false) {
      if (!silent) showSearchError(more?.message || 'Could not load more listings.');
      return false;
    }
    current.listings = [...(current.listings || []), ...(more.listings || [])];
    current.nextOffset = more.nextOffset;
    current.idsTotal = more.idsTotal || current.idsTotal;
    current.travelReady = (current.travelReady || 0)
      + (more.listings || []).filter((listing) => listing.hideoutToken).length;
    return true;
  } catch (error) {
    if (!silent) showSearchError(error?.message || 'Could not load more listings.');
    return false;
  } finally {
    state.loadingMore = false;
    stopSearchActivity('more');
    updateLoadMoreButton();
    updateDirtyIndicator();
  }
}

async function requestServerSort(sortKey) {
  if (state.importedQuery?.queryBody) {
    const query = state.importedQuery.queryBody.query;
    const nextSort = { [sortKey]: state.sortDir < 0 ? 'desc' : 'asc' };
    const result = await window.nyxih.tradeSearchRunImported({
      queryBody: { query, sort: nextSort },
      league: state.importedQuery.league,
      game: state.importedQuery.game
    });
    if (result?.ok) {
      state.importedQuery.queryBody = { query, sort: nextSort };
      state.lastResult = result;
      state.lastPayloadKey = '';
    }
    return result;
  }
  return window.nyxih.tradeSearchRun({
    ...payloadState(),
    batch: 20,
    sortKey,
    sortDirection: state.sortDir < 0 ? 'desc' : 'asc'
  });
}

async function serverSortByKey(deepKey) {
  const direct = String(deepKey || '').startsWith('stat.') ? String(deepKey) : '';
  const sortKey = SERVER_SORT_KEYS[deepKey] || direct;
  if (!sortKey) return false;
  const requestSeq = ++sortRequestSeq;
  // A sort click often lands while Search or an import is still in flight.
  // Wait for that operation and honour the latest sort intent instead of
  // silently dropping the server sort (which used to leave only a local sort
  // of the price-ordered first page).
  for (let waited = 0; waited < 300 && searchOperationActive(); waited += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (requestSeq !== sortRequestSeq) return false;
  }
  if (requestSeq !== sortRequestSeq || searchOperationActive()) return false;
  if (!state.lastResult?.id) return false;
  startSearchActivity('sort', activityLabel('sort').text);
  renderSearchLoading('sort');
  note('');
  try {
    if (state.live.active || state.live.visible) await stopLive({ silent: true });
    const wait = 1200 - (Date.now() - state.lastListingRequestAt);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    state.lastListingRequestAt = Date.now();
    const result = await requestServerSort(sortKey);
    if (requestSeq !== sortRequestSeq) {
      stopSearchActivity('sort');
      return false;
    }
    if (!result?.ok) {
      stopSearchActivity('sort');
      restoreResultsAfterFailure();
      showSearchError(result?.message || 'Server sort failed.');
      return false;
    }
    stopSearchActivity('sort');
    state.lastResult = result;
    if (!state.importedQuery?.queryBody && state.lastSearchPayload) {
      const nextSort = serverSortPayload(state.sortKey, state.sortDir, state.sortModStatId);
      if (nextSort) state.lastSearchPayload = { ...state.lastSearchPayload, ...nextSort };
    }
    return true;
  } catch (error) {
    if (requestSeq !== sortRequestSeq) {
      stopSearchActivity('sort');
      return false;
    }
    stopSearchActivity('sort');
    restoreResultsAfterFailure();
    showSearchError(error?.message || 'Server sort failed.');
    return false;
  } finally {
    stopSearchActivity('sort');
    updateDirtyIndicator();
  }
}

/** Keep the Rapid Buy action in sync with the current result listings. */
function updateOpenTradeButton() {
  const rapid = document.getElementById('open-rapid-buy');
  if (!rapid) return;
  const available = (state.lastResult?.listings || []).some(
    (listing) => !state.ignoredAccounts.has(listing.account)
  );
  rapid.disabled = !available;
  rapid.title = available
    ? 'Open the compact Rapid Buy list from these results'
    : 'Run a search with results first';
}

async function openRapidBuy() {
  if (searchOperationActive()) {
    note('Wait for the current search to finish.');
    return;
  }
  if (!state.lastResult || !(state.lastOrdered?.length || 0)) return;
  try {
    const nextOffset = Number(state.lastResult.nextOffset || 0);
    const total = Number(state.lastResult.idsTotal ?? state.lastResult.total ?? 0);
    if ((state.lastOrdered?.length || 0) < 20 && nextOffset < total) {
      const added = await loadMoreListings({ silent: true, force: true });
      if (added) renderResults();
    }
    const listings = (state.lastOrdered || []).slice(0, 20);
    if (!listings.length) {
      note('There are no listings to Rapid Buy.');
      return;
    }
    let source;
    let searchFilters = {};
    if (state.importedQuery?.queryBody) {
      source = {
        type: 'imported',
        queryBody: JSON.parse(JSON.stringify(state.importedQuery.queryBody)),
        game: state.importedQuery.game || state.game,
        league: state.importedQuery.league || state.league,
        label: state.importedQuery.label || ''
      };
      searchFilters = source.queryBody?.query?.filters || {};
    } else {
      const payload =
        state.lastSearchPayload ||
        {
          ...payloadState(),
          ...(serverSortPayload(state.sortKey, state.sortDir, state.sortModStatId) || {})
        };
      source = {
        type: 'filters',
        payload: JSON.parse(JSON.stringify(payload))
      };
      searchFilters = source.payload?.filters || {};
    }
    const usedStats =
      source.type === 'filters' ? source.payload.stats || [] : state.stats || [];
    const result = await window.nyxih.rapidBuyOpen({
      listings,
      stats: JSON.parse(JSON.stringify(usedStats)),
      filters: JSON.parse(JSON.stringify(searchFilters)),
      source,
      label: state.lastSearchLabel || queryNameEl.value.trim() || state.league,
      total: Number(state.lastResult.idsTotal ?? state.lastResult.total) || 0,
      ignoredAccounts: [...state.ignoredAccounts],
      game: state.lastResult.game || state.game,
      league: state.lastResult.league || state.league,
      url: state.lastUrl || state.lastResult.url || ''
    });
    if (!result?.ok) note(result?.message || 'Rapid Buy could not open.');
  } catch (error) {
    note(error?.message || 'Rapid Buy could not open.');
  } finally {
    updateOpenTradeButton();
  }
}

function renderResults(result) {
  if (result) state.lastResult = result;
  const restoreScroll = result ? 0 : resultsEl.scrollTop;
  const allSource = state.lastResult?.listings || [];
  state.lastListings = allSource;
  const source = allSource.filter((listing) => !state.ignoredAccounts.has(listing.account));
  // New live-search hits stay pinned at the top (newest first) so they cannot
  // be buried by a price/mod sort; sorting all listings once the user clicks a
  // sort header clears the pin and sorts everything normally.
  const liveNew = state.liveHitIds.size
    ? source.filter((listing) => state.liveHitIds.has(listing.id))
    : [];
  const rest = state.liveHitIds.size
    ? source.filter((listing) => !state.liveHitIds.has(listing.id))
    : source;
  // GGG's price order uses each currency's trade value (not the raw amount),
  // and a stat sort uses the trade stat's numeric value. Re-sorting those
  // server-ordered rows with the lightweight local heuristics would corrupt
  // the order, so preserve the server order as returned.
  const serverIndexedSort =
    state.sortKey === 'price' ||
    (state.sortKey === 'mod' && Boolean(state.sortModStatId));
  const listings = [
    ...liveNew,
    ...(serverIndexedSort
      ? rest
      : sortListings(rest, {
          sortKey: state.sortKey,
          sortDir: state.sortDir,
          sortModKey: state.sortModKey
        }))
  ];
  state.lastOrdered = listings;
  const clearIgnored = document.getElementById('clear-ignored');
  if (clearIgnored) {
    clearIgnored.hidden = state.ignoredAccounts.size === 0;
    clearIgnored.textContent = `Ignored: ${state.ignoredAccounts.size}`;
  }
  resultsCount.textContent = `${Number(result?.total || state.lastResult?.total || 0).toLocaleString()} found · ${Number(result?.travelReady || state.lastResult?.travelReady || 0)} travel-ready`;
  state.lastUrl = result?.url || state.lastResult?.url || null;
  updateOpenTradeButton();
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
    const artClass = artSizeFor(listing);
    const fullName = (listing.name || '').trim();
    const typeLine = (listing.typeLine || listing.baseType || '').trim();
    const title = fullName && fullName !== typeLine ? fullName : typeLine || fullName || 'Unknown item';
    const subtitle = typeLine && typeLine !== title ? typeLine : '';
    const preview = listing.preview || {};
    const isGem =
      Boolean(preview.gem) ||
      Boolean(listing.gem) ||
      listing.rarity === 'gem' ||
      /gem/i.test(String(listing.itemClass || ''));
    const gemSockets = Array.isArray(preview.gemSockets) ? preview.gemSockets : [];
    const tags = Array.isArray(preview.tags) ? preview.tags : [];
    const description = String(preview.description || '');
    const icon = listing.icon
      ? `<span class="result-icon-frame rarity-border-${rarity}"><img class="result-icon" src="${esc(listing.icon)}" alt="" loading="lazy" /></span>`
      : `<span class="result-icon-frame result-icon-empty"></span>`;
    const coin = listing.price.icon
      ? `<img class="coin" src="${esc(listing.price.icon)}" alt="" title="${esc(listing.price.currency)}" />`
      : '';
    const priceCurrency = currencyLabel(listing.price.currency);
    const buyoutCurrency = currencyLabel(listing.price.currency);
    const mods = (listing.mods || []).map((mod, modIndex, allMods) => {
      const label = String(mod.label || mod.type || 'explicit').toLowerCase();
      const color = MOD_COLORS[label] || MOD_COLORS[String(mod.type || '').toLowerCase()] || 'var(--muted)';
      const active = state.sortKey === 'mod' && state.sortModKey === mod.key;
      const newGroup = modIndex > 0 && String(allMods[modIndex - 1].type || '') !== String(mod.type || '');
      const origin =
        label === 'grant'
          ? 'Granted skill'
          : mod.bonded || label === 'bonded'
            ? 'Bonded rune modifier'
            : label === 'rune'
              ? 'Socketed rune modifier'
              : label === 'implicit'
                ? 'Item implicit'
                : label === 'fractured'
                  ? 'Fractured modifier'
                  : label === 'forgemarked'
                    ? 'Forgemarked modifier'
                    : label === 'desecrated'
                      ? 'Desecrated (Abyss) modifier'
                      : label === 'veiled'
                        ? 'Unrevealed Abyss modifier'
                      : label === 'crafted'
                        ? 'Crafted modifier'
                        : label === 'enchant'
                          ? 'Enchant modifier'
                          : 'Item explicit modifier';
      if (label === 'grant') {
        return `<div class="ggg-mod ggg-grant ${newGroup ? 'ggg-mod-new-group' : ''}" title="${esc(origin)}">
          <span class="ggg-grant-icon">${mod.icon ? `<img src="${esc(mod.icon)}" alt="" loading="lazy" />` : ''}</span>
          <span class="ggg-mod-text ggg-mod-kind-${esc(kindClass(label))}" style="color:${color}">${esc(mod.text)}</span>
        </div>`;
      }
      const affixes = modAffixes(mod);
      const tierParts = affixes.filter((part) => part.tier);
      const hoverTierParts = affixes.filter((part) => part.hoverTier);
      const hoverNameParts = affixes.filter((part) => part.hoverName);
      const joinParts = (parts, pick) =>
        parts
          .map((part) => `<span class="ggg-tier ggg-tier-${part.cls}">${esc(pick(part))}</span>`)
          .join('<span class="ggg-tier-sep">+</span>');
      // GGG's left column shows affix tiers only for tiered affixes; rune and
      // implicit lines stay blank until hovered (then only a range appears).
      // On hover the tier expands to tier + roll range and the right column
      // reveals the affix name/level, all inside fixed grid tracks.
      const baseTier = tierParts.length ? joinParts(tierParts, (part) => part.tier) : '';
      const hoverTier = hoverTierParts.length ? joinParts(hoverTierParts, (part) => part.hoverTier) : '';
      const hoverName = hoverNameParts.length ? joinParts(hoverNameParts, (part) => part.hoverName) : '';
      const arrow = active ? (state.sortDir < 0 ? ' ↓' : ' ↑') : '';
      const hoverText = modHoverText(mod);
      const titleText = `${origin}${hoverText ? ` · ${hoverText}` : ''} · Click to sort`;
      const abyssClass = label === 'desecrated' || label === 'veiled' ? ' ggg-mod-desecrated' : '';
      return `<button class="ggg-mod is-sortable ${active ? 'is-sorted' : ''} ${newGroup ? 'ggg-mod-new-group' : ''}${abyssClass}" type="button" data-mod-key="${esc(mod.key)}" data-mod-stat-id="${esc(mod.statId || '')}" title="${esc(titleText)}">
        <span class="ggg-mod-tier">
          <span class="ggg-tier-base">${baseTier}</span>
          ${hoverTier ? `<span class="ggg-tier-hover">${hoverTier}</span>` : ''}
        </span>
        <span class="ggg-mod-text ggg-mod-kind-${esc(kindClass(label))}" style="color:${color}">${esc(mod.text)}${arrow ? `<span class="ggg-mod-arrow">${arrow}</span>` : ''}</span>
        <span class="ggg-mod-name">${hoverName ? `<span class="ggg-name-hover">${hoverName}</span>` : ''}</span>
      </button>`;
    }).join('');
    const statChips = STAT_DEFS
      .filter(([key]) => Number.isFinite(Number(listing.stats?.[key])))
      .map(([key, label]) => {
        const active = state.sortKey === key;
        const arrow = active ? (state.sortDir < 0 ? '↓' : '↑') : '';
        return `<button class="ggg-stat is-sortable ${active ? 'is-sorted' : ''}" type="button" data-sort-key="${key}" title="Sort by ${esc(label)}"><span>${esc(label)}:</span><strong>${formatStat(Number(listing.stats[key]), key)}</strong>${arrow ? `<span class="ggg-stat-arrow">${arrow}</span>` : ''}</button>`;
      }).join('');
    const itemStatsButton =
      Array.isArray(listing.mods) && listing.mods.length
        ? `<button class="ggg-filter-stats" type="button" data-item-stats-index="${index}" title="Filter by Item Stats" aria-label="Filter by Item Stats">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h8M5 9h7M5 13h5" /><circle cx="15.2" cy="15.2" r="3.6" /><path d="m18 18 3 3" /></svg>
          </button>`
        : '';
    const propertyRows = (listing.preview?.properties || [])
      .map((property) => {
        const sortKey = property.key ? `prop:${property.key}` : '';
        const active = sortKey && state.sortKey === sortKey;
        const arrow = active ? (state.sortDir < 0 ? ' ↓' : ' ↑') : '';
        if (property.inline) {
          const segments = Array.isArray(property.segments) ? property.segments : [];
          const sentence = segments
            .map((segment) =>
              segment.value
                ? `<strong class="${propertyValueClass(property.name, 0)}${Number(segment.style) === 1 ? ' ggg-val-aug' : ''}">${esc(segment.text)}</strong>`
                : `<span class="ggg-prop-text">${esc(segment.text)}</span>`
            )
            .join('');
          const inner = `<span class="ggg-prop-sentence">${sentence || esc(property.name)}</span>${arrow}`;
          if (!sortKey) return `<div class="ggg-prop ggg-prop-line">${inner}</div>`;
          return `<button class="ggg-prop ggg-prop-line is-sortable ${active ? 'is-sorted' : ''}" type="button" data-sort-key="${esc(sortKey)}" title="Sort by ${esc(property.name)}">${inner}</button>`;
        }
        const values = (property.values || [])
          .map(
            (value, valueIndex) =>
              `<strong class="${propertyValueClass(property.name, valueIndex)}">${esc(value)}</strong>`
          )
          .join('<span class="ggg-prop-sep">, </span>');
        const inner = `<span class="ggg-prop-label">${esc(property.name)}:</span>${values}${arrow}`;
        return `<button class="ggg-prop is-sortable ${active ? 'is-sorted' : ''}" type="button" data-sort-key="${esc(sortKey)}" title="Sort by ${esc(property.name)}">${inner}</button>`;
      })
      .join('');
    const itemLevelActive = state.sortKey === 'ilvl';
    const itemLevelArrow = itemLevelActive ? (state.sortDir < 0 ? ' ↓' : ' ↑') : '';
    const whisperButton = listing.whisper
      ? `<button class="result-action" type="button" data-whisper-index="${index}" title="Copy whisper" aria-label="Copy whisper">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H8l-4 4V5z" /><path d="M8 9h8M8 12h5" /></svg>
        </button>`
      : '';
    const soldTravel = Boolean(listing.hideoutToken && state.soldTravelTokens?.has(listing.hideoutToken));
    const travelButton = listing.hideoutToken
      ? `<button class="result-action${soldTravel ? ' is-sold' : ''}" type="button" data-travel-index="${index}" title="${soldTravel ? 'Item is already sold' : 'Travel to Hideout'}" aria-label="${soldTravel ? 'Item is already sold' : 'Travel to Hideout'}" ${soldTravel ? 'disabled aria-disabled="true"' : ''}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></svg>
        </button>`
      : '';
    // Instant-buyout listings can be both travelled to and whispered. Show both
    // actions when both are available; never hide chat just because travel exists.
    const ignoreButton = `<button class="result-ignore-icon" type="button" data-ignore-index="${index}" title="Ignore Player" aria-label="Ignore Player">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="m6.4 6.4 11.2 11.2" /></svg>
        </button>`;
    const actions = `${travelButton}${whisperButton}${ignoreButton}`;
    const requirementText = (listing.preview?.requirements || [])
      .map((requirement) => /^Level$/i.test(requirement.name)
        ? `Level: ${requirement.values.join(', ')}`
        : `${requirement.values.join(', ')} ${requirement.name}`)
      .join(', ');
    const showIlvl = !(isGem && !(Number(listing.ilvl) > 0));
    const socketsHtml = gemSockets.length
      ? `<div class="ggg-gem-sockets" aria-label="Gem sockets">${gemSockets
          .map(
            (socket) =>
              `<span class="ggg-gem-socket" title="Gem socket${socket && socket !== 'W' ? ` (${esc(socket)})` : ''}"></span>`
          )
          .join('')}</div>`
      : '';
    const tagsHtml = tags.length
      ? `<div class="ggg-tags">${tags.map((tag) => `<span class="ggg-tag">${esc(tag)}</span>`).join('')}</div>`
      : '';
    const descriptionHtml = description
      ? `<div class="ggg-description">${esc(description)}</div>`
      : '';
    const listed = listedAgo(listing.indexed);
    const priceSortActive = state.sortKey === 'price';
    const priceArrow = priceSortActive ? (state.sortDir < 0 ? ' ↓' : ' ↑') : '';
    const buyoutLine =
      Number.isFinite(Number(listing.price?.amount)) && listing.price?.currency
        ? `<div class="ggg-buyout">${esc(`-B/O ${listing.price.amount} ${buyoutCurrency}`)}</div>`
        : '';
    const runes = Array.isArray(listing.runes) ? listing.runes : [];
    const socketCount = Math.max(Number(listing.sockets) || 0, runes.length);
    const socketsRow = socketCount
      ? `<div class="ggg-sockets" data-socket-count="${socketCount}">${Array.from({ length: socketCount }, (_, socketIndex) => {
          const rune = runes[socketIndex];
          const centered = socketCount % 2 === 1 && socketIndex === socketCount - 1 ? ' is-centered' : '';
          if (!rune) return `<span class="ggg-socket is-empty${centered}" title="Empty socket" aria-label="Empty socket"></span>`;
          return `<span class="ggg-socket${centered}" title="${esc(rune.typeLine || '')}">${rune.icon ? `<img src="${esc(rune.icon)}" alt="" loading="lazy" />` : `<span class="ggg-socket-fallback">${esc(String(rune.typeLine || '?').slice(0, 1))}</span>`}</span>`;
        }).join('')}</div>`
      : '';
    const isLiveNew = state.liveHitIds.has(listing.id);
    return `<article class="result-card ggg-card rarity-border-${rarity} rarity-frame-${rarity}${isLiveNew ? ' is-live-new' : ''}" data-listing-id="${esc(listing.id || '')}">
      <div class="ggg-layout">
        <div class="ggg-item${artClass ? ` art-${artClass}` : ''}${itemStatsButton ? ' has-filter-stats' : ''}"><div class="ggg-art">${icon}${socketsRow}</div>${itemStatsButton ? `<div class="ggg-filter-stats-row">${itemStatsButton}</div>` : ''}</div>
        <div class="ggg-info">
          <div class="ggg-head">
            <div class="ggg-title">${esc(title)}${isLiveNew ? '<span class="ggg-live-badge">NEW</span>' : ''}</div>
            ${subtitle ? `<div class="ggg-subtitle">${esc(subtitle)}</div>` : ''}
          </div>
          ${socketsHtml}
          ${tagsHtml}
          ${propertyRows ? `<div class="ggg-props">${propertyRows}</div>` : ''}
          ${propertyRows ? '<div class="ggg-divider ggg-divider-props"></div>' : ''}
          ${
            showIlvl || requirementText
              ? `<div class="ggg-meta">
            ${
              showIlvl
                ? `<button class="ggg-meta-line is-sortable ${itemLevelActive ? 'is-sorted' : ''}" type="button" data-sort-key="ilvl" title="Sort by item level">${esc('Item Level:')} <strong>${esc(listing.ilvl ?? '—')}</strong>${itemLevelArrow}</button>`
                : ''
            }
            ${requirementText ? `<div class="ggg-meta-line">${esc('Requires:')} <strong>${esc(requirementText)}</strong></div>` : ''}
          </div>`
              : ''
          }
          ${mods ? `<div class="ggg-divider"></div><div class="ggg-mods">${mods}</div>` : ''}
          ${descriptionHtml}
          ${listing.corrupted ? `<div class="ggg-corrupt">${esc('Corrupted')}</div>` : ''}
          ${preview.flavourText ? `<div class="ggg-flavour">${esc(preview.flavourText)}</div>` : ''}
          ${buyoutLine}
          ${statChips ? `<div class="ggg-stats">${statChips}</div>` : ''}
        </div>
        <aside class="ggg-side">
          <div class="ggg-pricebox">
            <div class="ggg-side-label">${esc('Negotiable Price:')}</div>
            <button class="ggg-price is-sortable${priceSortActive ? ' is-sorted' : ''}" type="button" data-sort-key="price" title="Sort by price · ${priceSortActive ? (state.sortDir > 0 ? 'lowest to highest' : 'highest to lowest') : 'lowest first'}"><strong>${esc(listing.price.amount)}x</strong>${coin}<span class="ggg-currency">${esc(priceCurrency)}</span>${priceArrow ? `<span class="ggg-price-arrow">${priceArrow}</span>` : ''}</button>
          </div>
          ${Number.isFinite(listing.goldFee)
            ? `<div class="ggg-fee">${esc('Fee:')} <strong>${Number(listing.goldFee).toLocaleString()}</strong> ${esc('gold')}</div>`
            : ''}
          <div class="ggg-seller">
            <span class="result-account" title="${esc(listing.account || '')}">${esc(listing.account || '')}</span>
          </div>
          ${listed ? `<div class="ggg-listed" title="listed ${esc(listed)}">listed ${esc(listed)}</div>` : ''}
          <div class="ggg-actions">${actions}</div>
          <div class="ggg-action-status" data-action-status="${index}" role="status" aria-live="polite"></div>
        </aside>
      </div>
    </article>`;
  }).join('') + (() => {
    const total = Number(state.lastResult?.idsTotal || state.lastResult?.total || listings.length);
    const nextOffset = Number(state.lastResult?.nextOffset || listings.length);
    const hasMore = Boolean(state.lastResult?.id) && nextOffset < total;
    return `<div class="results-footer"><span>${listings.length.toLocaleString()} of ${total.toLocaleString()} loaded</span><span class="results-credit">Typeface: <a href="https://www.exljbris.com/fontin.html" data-external="https://www.exljbris.com/fontin.html" rel="noreferrer">Fontin</a> by Jos Buivenga</span>${hasMore ? '<button class="btn small" id="load-more" type="button">Load more</button>' : ''}</div>`;
  })();
  resultsEl.querySelectorAll('[data-external]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      window.nyxih.openExternal(link.dataset.external);
    });
  });
  resultsEl.querySelectorAll('[data-sort-key]').forEach((button) => {
    button.addEventListener('click', async () => {
      const key = button.dataset.sortKey;
      if (state.sortKey === key) state.sortDir *= -1;
      else {
        state.sortKey = key;
        state.sortDir = key === 'price' ? 1 : -1;
        state.sortModKey = '';
        state.sortModStatId = '';
      }
      state.liveHitIds.clear();
      const deepKey = canonicalStatKey(key.startsWith('prop:') ? key.slice(5) : key);
      renderResults();
      if (SERVER_SORT_KEYS[deepKey]) {
        try {
          if (await serverSortByKey(deepKey)) renderResults();
        } catch (error) {
          note(error?.message || 'Server sort failed.');
        }
      } else {
        // A local-only sort supersedes any queued server sort.
        sortRequestSeq += 1;
      }
    });
  });
    resultsEl.querySelectorAll('[data-mod-key]').forEach((button) => {
      button.addEventListener('click', async () => {
        sortRequestSeq += 1;
        const key = button.dataset.modKey;
        const statId = button.dataset.modStatId || '';
        if (state.sortKey === 'mod' && state.sortModKey === key) state.sortDir *= -1;
        else {
          state.sortKey = 'mod';
          state.sortModKey = key;
          state.sortDir = -1;
        }
        state.sortModStatId = statId;
        state.liveHitIds.clear();
        renderResults();
        if (!statId) return;
        try {
          if (await serverSortByKey(statSortKey(statId))) renderResults();
        } catch (error) {
          note(error?.message || 'Server sort failed.');
        }
      });
    });
  resultsEl.querySelectorAll('[data-item-stats-index]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const listing = listings[Number(button.dataset.itemStatsIndex)];
      if (listing) filterByItemStats(listing);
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
  resultsEl.querySelector('#load-more')?.addEventListener('click', async () => {
    const added = await loadMoreListings({ force: true });
    if (added) renderResults();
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
      const index = Number(button.dataset.travelIndex);
      button.disabled = true;
      button.classList.add('is-traveling');
      setListingActionStatus(index, 'Traveling…');
      let result;
      try {
        result = await window.nyxih.tradeSearchTravel({ token: listing.hideoutToken });
      } catch (error) {
        result = { ok: false, message: String(error?.message || error || 'Travel failed.') };
      }
      if (result?.login) {
        setListingActionStatus(index, 'Log in with your GGG account first.', 5000);
        button.disabled = false;
        button.classList.remove('is-traveling');
        setLoggedIn(false);
        return;
      }
      const message = String(result?.message || '');
      const sold = !result?.ok && (
        Number(result?.status) === 404 ||
        /no longer available|resource not found|already sold|\bsold\b|item not available|expired|removed/i.test(message)
      );
      if (sold) {
        state.soldTravelTokens.add(listing.hideoutToken);
        button.disabled = true;
        button.classList.remove('is-traveling');
        button.classList.add('is-sold');
        button.title = 'Item is already sold';
        button.setAttribute('aria-label', 'Item is already sold');
        setListingActionStatus(index, 'Item is already sold.', 5000);
        return;
      }
      if (result?.ok) {
        button.classList.remove('is-traveling');
        setListingActionStatus(index, 'Travel request sent. Closing Trade Search…', 2000);
        // The trade API has accepted the hideout request. Give the game a
        // moment to pick it up, then close Trade Search and return focus.
        window.setTimeout(() => {
          window.nyxih?.tradeSearchClose?.();
        }, 500);
        return;
      }
      button.disabled = false;
      button.classList.remove('is-traveling');
      setListingActionStatus(
        index,
        message || 'Travel failed.',
        5000
      );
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
  // Keep a listing opened from the live popup focused and visible while new
  // hits continue to arrive; otherwise the next live re-render would discard
  // the highlight and shift it out of view.
  if (state.liveFocus && state.liveFocus.until > Date.now()) {
    const focusedCard = resultsEl.querySelector(
      `[data-listing-id="${CSS.escape(String(state.liveFocus.id))}"]`
    );
    if (focusedCard) {
      focusedCard.classList.add('is-live-focus');
      requestAnimationFrame(() => {
        if (focusedCard.isConnected) focusedCard.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    }
  }
}

function serializeStatGroup(group) {
  return {
    id: group.id,
    type: group.type,
    variant: group.variant || '',
    min: group.min ?? '',
    max: group.max ?? '',
    filters: group.filters.map((stat) => ({ ...stat }))
  };
}

function payloadState() {
  const term = queryNameEl.value.trim();
  ensureStatGroups();
  syncLegacyStats();
  return {
    game: state.game,
    league: document.getElementById('query-league').value.trim() || 'Standard',
    name: state.itemKind === 'base' ? '' : term,
    type: state.itemKind === 'base' ? term : '',
    status: document.getElementById('query-status').value,
    filters: state.filters,
    stats: state.stats,
    statGroups: state.statGroups.map(serializeStatGroup)
  };
}

function searchPayloadKey() {
  try {
    return JSON.stringify(payloadState());
  } catch {
    return '';
  }
}

function updateDirtyIndicator() {
  const button = document.getElementById('run-search');
  if (!button) return;
  const busyKeyName = activeSearchKey();
  const busy = Boolean(busyKeyName);
  const dirty =
    Boolean(state.lastResult) &&
    !state.importedQuery &&
    Boolean(state.lastPayloadKey) &&
    searchPayloadKey() !== state.lastPayloadKey;
  button.classList.toggle('is-busy', busy);
  button.classList.toggle('is-dirty', !busy && dirty);
  button.disabled = busy || Boolean(state.searchInitializing);
  if (busy) {
    button.textContent = activityLabel(busyKeyName).button;
    button.title = activityLabel(busyKeyName).text;
    return;
  }
  button.textContent = dirty ? 'Search •' : 'Search';
  button.title = dirty ? 'Filters changed — run the search' : 'Run the search';
}


function applyState(saved) {
  if (!saved) return;
  state.lastResult = null;
  state.lastSearchPayload = null;
  state.lastUrl = null;
  updateOpenTradeButton();
  state.game = saved.game || state.game;
  state.filters = saved.filters || {};
  normalizeLoadedStatGroups(saved);
  closeStatGroupMenu();
  suggestionsEl.hidden = true;
  document.getElementById('query-league').value = saved.league || state.league;
  state.itemKind = saved.type ? 'base' : saved.name ? 'unique' : null;
  queryNameEl.value = saved.type || saved.name || '';
  document.getElementById('query-status').value = saved.status || 'securable';
  syncSelects();
  renderFilters();
  renderStats();
  resultsEl.innerHTML = '<p class="muted small">Saved filters loaded. Press Search.</p>';
  resultsCount.textContent = 'No search yet';
}

function closeSavedContextMenu() {
  if (!savedContextMenu) return;
  savedContextMenu.hidden = true;
  savedContextMenuState = null;
}

function openSavedContextMenu(event) {
  if (!savedContextMenu) return;
  if (event.target.closest?.('input, textarea, select')) return;
  event.preventDefault();
  closeSavedItemMenu();
  closeCategoryMoveMenu();
  closeStatGroupMenu();
  const folderRow = event.target.closest?.('.saved-folder-row[data-open-folder]');
  const group = event.target.closest?.('.saved-group');
  const itemRow = event.target.closest?.('.saved-item');
  const item = itemRow ? state.saved.find((entry) => entry.id === itemRow.dataset.savedRow) : null;
  const category = group?.dataset.groupCategory && group.dataset.groupCategory !== 'Uncategorized'
    ? group.dataset.groupCategory
    : '';
  let folderId = '';
  if (folderRow) folderId = folderRow.dataset.openFolder || '';
  else if (item) folderId = savedFolderId(item);
  else if (category) folderId = categoryFolderId(category);
  else if (group?.dataset.groupCategory === 'Uncategorized') folderId = currentFolder()?.id || '';
  else folderId = currentFolder()?.id || '';
  const folder = folderById(folderId);
  const folderHasNote = Boolean(String(folder?.note || '').trim());
  const categoryHasNote = Boolean(category && String(state.categoryNotes[category] || '').trim());
  const actions = [
    `<button class="saved-menu-item" type="button" role="menuitem" data-context-action="new-category">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10l3 3v13H5z" /><path d="M12 10v6M9 13h6" /></svg>
      <span>Add new Category</span>
    </button>`,
    `<button class="saved-menu-item" type="button" role="menuitem" data-context-action="new-folder">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M12 11v6M9 14h6" /></svg>
      <span>Add new folder</span>
    </button>`
  ];
  if (folder) {
    actions.push(`<button class="saved-menu-item" type="button" role="menuitem" data-context-action="folder-note">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10l3 3v13H5z" /><path d="M8 10h7M8 14h5" /></svg>
      <span>${folderHasNote ? 'Open folder note' : 'Add note to this folder'}</span>
    </button>`);
  }
  if (category) {
    actions.push(`<button class="saved-menu-item" type="button" role="menuitem" data-context-action="category-note">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10l3 3v13H5z" /><path d="M8 10h7M8 14h5" /></svg>
      <span>${categoryHasNote ? 'Open category note' : 'Add note to category'}</span>
    </button>`);
  }
  const title = category || (folder ? folder.name : 'Saved searches');
  savedContextMenu.innerHTML = `
    <div class="saved-item-menu-head">${esc(title)}</div>
    ${actions.join('')}`;
  savedContextMenu.hidden = false;
  const menuRect = savedContextMenu.getBoundingClientRect();
  const left = Math.max(8, Math.min(event.clientX, window.innerWidth - menuRect.width - 8));
  const top = Math.max(8, Math.min(event.clientY, window.innerHeight - menuRect.height - 8));
  savedContextMenu.style.left = `${Math.round(left)}px`;
  savedContextMenu.style.top = `${Math.round(top)}px`;
  savedContextMenuState = { folderId, category };
  savedContextMenu.querySelectorAll('[data-context-action]').forEach((button) => {
    button.addEventListener('click', (clickEvent) => {
      clickEvent.preventDefault();
      clickEvent.stopPropagation();
      const action = button.dataset.contextAction;
      const contextFolderId = savedContextMenuState?.folderId || '';
      const contextFolder = folderById(contextFolderId);
      const contextCategory = savedContextMenuState?.category || '';
      closeSavedContextMenu();
      if (action === 'new-category') {
        if (contextFolder) {
          if (state.currentFolderId !== contextFolder.id) {
            closeSavedForms();
            state.currentFolderId = contextFolder.id;
            renderSaved();
          }
        } else if (state.currentFolderId) {
          state.currentFolderId = '';
          renderSaved();
        }
        showNewCategory();
      } else if (action === 'new-folder') {
        if (currentFolder()) {
          closeSavedForms();
          state.currentFolderId = '';
          renderSaved();
        }
        showNewFolder();
      } else if (action === 'folder-note' && contextFolder) {
        openSavedNoteDialog('folder', contextFolder.id, contextFolder.name);
      } else if (action === 'category-note' && contextCategory) {
        openSavedNoteDialog('category', contextCategory, contextCategory);
      }
    });
  });
}

function closeSavedItemMenu() {
  if (!savedItemMenu) return;
  if (savedItemMenuState?.anchor?.isConnected) {
    savedItemMenuState.anchor.setAttribute('aria-expanded', 'false');
  }
  savedItemMenu.hidden = true;
  savedItemMenuState = null;
}

function openSavedItemMenu(anchor, item) {
  if (!savedItemMenu || !anchor || !item) return;
  if (savedItemMenuState?.itemId === item.id && savedItemMenuState.anchor === anchor) {
    closeSavedItemMenu();
    return;
  }
  closeStatGroupMenu();
  closeCategoryMoveMenu();
  const noteLabel = String(item.note || '').trim() ? 'Open Note' : 'Add Note';
  const shared = sharedFolderForItem(item);
  savedItemMenu.innerHTML = `
    <div class="saved-item-menu-head">${esc(item.name)}</div>
    <button class="saved-menu-item" type="button" role="menuitem" data-saved-action="update" title="Save the current filters into this search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>
      <span>Update</span>
    </button>
    <button class="saved-menu-item" type="button" role="menuitem" data-saved-action="move" title="Move to a folder or category">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M10 13h7M14 10l3 3-3 3" /></svg>
      <span>Move to folder…</span>
    </button>
    <button class="saved-menu-item" type="button" role="menuitem" data-saved-action="rename">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="m13.5 7.5 3 3" /></svg>
      <span>Rename</span>
    </button>
    <button class="saved-menu-item" type="button" role="menuitem" data-saved-action="note">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10l3 3v13H5z" /><path d="M8 10h7M8 14h5" /></svg>
      <span>${noteLabel}</span>
    </button>
    ${shared ? `<button class="saved-menu-item" type="button" role="menuitem" data-saved-action="shared" title="Shared folder actions">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5" /></svg>
      <span>${shared.share.editToken ? 'Share folder…' : 'Update from shared link'}</span>
    </button>` : ''}
    <button class="saved-menu-item is-danger" type="button" role="menuitem" data-saved-action="delete">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" /><path d="M10 11v6M14 11v6" /></svg>
      <span>Delete</span>
    </button>`;
  savedItemMenu.hidden = false;
  const anchorRect = anchor.getBoundingClientRect();
  const menuRect = savedItemMenu.getBoundingClientRect();
  const left = Math.max(8, Math.min(anchorRect.right - menuRect.width, window.innerWidth - menuRect.width - 8));
  let top = anchorRect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - 8) {
    top = anchorRect.top - menuRect.height - 4;
  }
  savedItemMenu.style.left = `${Math.round(left)}px`;
  savedItemMenu.style.top = `${Math.round(Math.max(8, top))}px`;
  anchor.setAttribute('aria-expanded', 'true');
  savedItemMenuState = { itemId: item.id, anchor };
  savedItemMenu.querySelectorAll('[data-saved-action]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const action = button.dataset.savedAction;
      closeSavedItemMenu();
      if (action === 'update') void updateSavedSearch(item);
      else if (action === 'move') openSavedMoveDialog(item.id);
      else if (action === 'rename') openSavedRenameDialog(item.id);
      else if (action === 'note') {
        void window.nyxih.tradeSearchNoteOpen?.(item.id).then((result) => {
          if (result?.ok === false) note('Could not open note.');
        });
      }
      else if (action === 'shared') {
        const sharedInfo = sharedFolderForItem(item);
        if (sharedInfo) openFolderShareDialog(sharedInfo.folderId);
      }
      else if (action === 'delete') void deleteSavedSearch(item);
    });
  });
}

function closeCategoryMoveMenu() {
  if (!categoryMoveMenu) return;
  if (categoryMoveMenuState?.anchor?.isConnected) {
    categoryMoveMenuState.anchor.setAttribute('aria-expanded', 'false');
  }
  categoryMoveMenu.hidden = true;
  categoryMoveMenuState = null;
}

function openCategoryMoveMenu(anchor, category) {
  if (!categoryMoveMenu || !anchor || !category) return;
  if (categoryMoveMenuState?.category === category && categoryMoveMenuState.anchor === anchor) {
    closeCategoryMoveMenu();
    return;
  }
  closeSavedItemMenu();
  closeStatGroupMenu();
  const currentFolderId = categoryFolderId(category);
  const folderRows = state.folders
    .map((folder) => {
      const selected = currentFolderId === folder.id;
      return `<button class="saved-menu-item${selected ? ' is-selected' : ''}" type="button" role="menuitemradio" aria-checked="${selected}" data-category-folder="${esc(folder.id)}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
        <span>${esc(folder.name)}</span>
      </button>`;
    })
    .join('');
  categoryMoveMenu.innerHTML = `
    <div class="saved-item-menu-head">Move “${esc(category)}”</div>
    <button class="saved-menu-item${currentFolderId ? '' : ' is-selected'}" type="button" role="menuitemradio" aria-checked="${!currentFolderId}" data-category-folder="">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></svg>
      <span>Top level</span>
    </button>
    ${folderRows}`;
  categoryMoveMenu.hidden = false;
  const anchorRect = anchor.getBoundingClientRect();
  const menuRect = categoryMoveMenu.getBoundingClientRect();
  const left = Math.max(8, Math.min(anchorRect.right - menuRect.width, window.innerWidth - menuRect.width - 8));
  let top = anchorRect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - 8) {
    top = anchorRect.top - menuRect.height - 4;
  }
  categoryMoveMenu.style.left = `${Math.round(left)}px`;
  categoryMoveMenu.style.top = `${Math.round(Math.max(8, top))}px`;
  anchor.setAttribute('aria-expanded', 'true');
  categoryMoveMenuState = { category, anchor };
  categoryMoveMenu.querySelectorAll('[data-category-folder]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const folderId = button.dataset.categoryFolder || '';
      const folder = folderById(folderId);
      setCategoryFolder(category, folderId);
      closeCategoryMoveMenu();
      renderSaved();
      note(folder ? `Category moved to ${folder.name}.` : 'Category moved to the top level.');
    });
  });
}

async function updateSavedSearch(item) {
  if (!item) return;
  const result = await window.nyxih.tradeSearchUpdate({ id: item.id, state: payloadState() });
  if (!result?.ok) {
    note(result?.reason === 'missing' ? 'That saved search no longer exists.' : 'Could not update saved search.');
    return;
  }
  state.selectedSavedId = item.id;
  await refreshSaved();
  note('Saved search updated.');
}

async function deleteSavedSearch(item) {
  if (!item) return;
  await window.nyxih.tradeSearchDelete(item.id);
  if (state.selectedSavedId === item.id) state.selectedSavedId = null;
  await refreshSaved();
  note('Deleted saved search.');
}

function openSavedRenameDialog(id) {
  const item = state.saved.find((entry) => entry.id === id);
  if (!item || !savedEditDialog) return;
  savedEditState = { id };
  savedEditTitle.textContent = 'Rename saved search';
  savedEditName.value = item.name;
  savedEditDialog.hidden = false;
  savedEditName.focus();
  savedEditName.select();
}

function closeSavedEditDialog() {
  savedEditDialog.hidden = true;
  savedEditState = null;
}

async function saveSavedRename() {
  if (!savedEditState) return;
  const { id } = savedEditState;
  const name = savedEditName.value.trim();
  if (!name) {
    savedEditName.focus();
    return;
  }
  const result = await window.nyxih.tradeSearchUpdate({ id, name });
  if (!result?.ok) {
    note(result?.reason === 'duplicate' ? 'That name already exists.' : 'Could not rename saved search.');
    savedEditName.focus();
    return;
  }
  closeSavedEditDialog();
  await refreshSaved();
  note('Renamed saved search.');
}

function renderSaved() {
  closeSavedItemMenu();
  closeCategoryMoveMenu();
  const folder = currentFolder();
  if (!folder) state.currentFolderId = '';
  savedHeadRoot.hidden = Boolean(folder);
  savedHeadFolder.hidden = !folder;
  savedFolderTitleRow.hidden = !folder;
  if (folder) {
    savedFolderTitle.textContent = folder.name;
    savedFolderTitle.title = folder.name;
  }
  const folderNote = String(folder?.note || '').trim();
  savedFolderNote.title = folderNote ? `Open folder note: ${richNotePreview(folderNote)}` : '';
  savedFolderNote.hidden = !folderNote;
  const folderDeleteButton = document.getElementById('folder-delete');
  if (folderDeleteButton) {
    folderDeleteButton.dataset.armed = '';
    folderDeleteButton.classList.remove('is-danger');
    folderDeleteButton.title = 'Delete folder';
  }
  const groups = new Map();
  for (const category of state.categories) groups.set(category, []);
  const viewingFolderId = folder ? folder.id : '';
  for (const item of state.saved) {
    if (savedFolderId(item) !== viewingFolderId) continue;
    const category = String(item.category || '').trim() || 'Uncategorized';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
  }
  const ordered = folder ? [...categoriesInFolder(folder.id)] : [...rootCategories()];
  for (const category of groups.keys()) {
    if (category === 'Uncategorized' || ordered.includes(category)) continue;
    if (folder ? categoryFolderId(category) === folder.id : !categoryFolderId(category)) {
      ordered.push(category);
    }
  }
  if (!folder || groups.has('Uncategorized')) ordered.push('Uncategorized');
  const visibleOrdered = ordered.filter((category) => groups.has(category));
  const folderRows = folder
    ? ''
    : state.folders
        .map((entry) => {
          const count = categoriesInFolder(entry.id).length;
          return `<button class="saved-folder-row" type="button" data-open-folder="${esc(entry.id)}" title="Open ${esc(entry.name)}" aria-label="Open folder ${esc(entry.name)}, ${count} ${count === 1 ? 'category' : 'categories'}">
            <span class="saved-folder-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg></span>
            <span class="saved-folder-name">${esc(entry.name)}</span>
            <span class="saved-folder-count">${count}</span>
            <span class="saved-folder-chevron" aria-hidden="true">›</span>
          </button>`;
        })
        .join('');
  if (!folderRows && !visibleOrdered.length) {
    savedList.innerHTML = folder
      ? '<p class="muted small">This folder has no categories yet.</p>'
      : '<p class="muted small">No saved searches.</p>';
    return;
  }
  const html = visibleOrdered.map((category) => {
    const items = groups.get(category);
    const categoryNote = category === 'Uncategorized' ? '' : String(state.categoryNotes[category] || '').trim();
    const collapsed = state.collapsedCategories.has(category);
    const rows = items.map((item) => {
      const color = item.color || '#c9ccd1';
      const icon = item.icon
        ? `<span class="saved-item-icon"><img src="${esc(item.icon)}" alt="" /></span>`
        : `<span class="saved-item-icon"><span class="saved-item-dot" style="--saved-color:${esc(color)}"></span></span>`;
      const savedNote = String(item.note || '').trim();
      return `<div class="saved-item ${state.selectedSavedId === item.id ? 'is-selected' : ''}" data-saved-row="${esc(item.id)}" style="--saved-color:${esc(color)}">
        <div class="saved-item-main" data-saved-id="${esc(item.id)}" role="button" tabindex="0" draggable="true" title="${esc(item.name)}">${icon}<span class="saved-item-labels"><span class="saved-item-name" title="${esc(item.name)}">${esc(item.name)}</span>${savedNote ? `<button class="saved-note-chip saved-item-note-btn" type="button" data-saved-open-note="${esc(item.id)}" title="${esc(richNotePreview(savedNote))}">Open Note</button>` : ''}</span></div>
        <button class="saved-item-run" data-saved-run="${esc(item.id)}" type="button" title="Run this search" aria-label="Run ${esc(item.name)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></svg>
        </button>
        <button class="saved-item-menu-btn" data-saved-menu="${esc(item.id)}" type="button" title="More options" aria-label="More options for ${esc(item.name)}" aria-haspopup="menu" aria-expanded="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg>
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
          <button class="saved-group-action${categoryNote ? ' has-note' : ''}" data-category-note="${esc(category)}" type="button" title="${categoryNote ? 'Open category note' : 'Add category note'}" aria-label="${categoryNote ? 'Open' : 'Add'} note for ${esc(category)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10l3 3v13H5z" /><path d="M8 10h7M8 14h5" /></svg>
          </button>
          <button class="saved-group-action" data-category-rename="${esc(category)}" type="button" title="Rename category" aria-label="Rename ${esc(category)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="m13.5 7.5 3 3" /></svg>
          </button>
          <button class="saved-group-action" data-category-move="${esc(category)}" type="button" title="Move to folder" aria-label="Move ${esc(category)} to a folder" aria-haspopup="menu" aria-expanded="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M10 13h7M14 10l3 3-3 3" /></svg>
          </button>
          <button class="saved-group-action" data-category-delete="${esc(category)}" type="button" title="Delete category" aria-label="Delete ${esc(category)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" /><path d="M10 11v6M14 11v6" /></svg>
          </button>
        </span>`}
      </div>
      ${categoryNote ? `<button class="saved-note-chip saved-category-note-btn" type="button" data-category-open-note="${esc(category)}" title="${esc(richNotePreview(categoryNote))}">Open Note</button>` : ''}
      ${collapsed ? '' : `<div class="saved-group-items">${rows || '<div class="saved-empty">No saved searches in this category.</div>'}</div>`}
    </div>`;
  }).join('');
  savedList.innerHTML = `${folderRows}${html}`;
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
  savedList.querySelectorAll('[data-open-folder]').forEach((button) => {
    button.addEventListener('click', () => {
      const folderId = button.dataset.openFolder;
      if (!validFolderId(folderId)) return;
      closeSavedForms();
      state.currentFolderId = folderId;
      renderSaved();
      savedList.scrollTop = 0;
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
        const visible = folder ? categoriesInFolder(folder.id) : rootCategories();
        const visibleSet = new Set(visible);
        const nextVisible = visible.filter((name) => name !== category);
        const index = targetCategory ? nextVisible.indexOf(targetCategory) : nextVisible.length;
        nextVisible.splice(index < 0 ? nextVisible.length : index, 0, category);
        const ordered = categoryNames();
        const slots = [];
        ordered.forEach((name, position) => {
          if (visibleSet.has(name)) slots.push(position);
        });
        slots.forEach((slot, position) => {
          if (nextVisible[position] !== undefined) ordered[slot] = nextVisible[position];
        });
        state.categories = ordered.filter((name) => name !== 'Uncategorized');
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
  savedList.querySelectorAll('[data-category-note]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openSavedNoteDialog('category', button.dataset.categoryNote, button.dataset.categoryNote);
    });
  });
  savedList.querySelectorAll('[data-category-open-note]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openSavedNoteDialog('category', button.dataset.categoryOpenNote, button.dataset.categoryOpenNote);
    });
  });
  savedList.querySelectorAll('[data-category-move]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openCategoryMoveMenu(button, button.dataset.categoryMove);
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
      const saveName = document.getElementById('save-name');
      if (saveName) saveName.value = item.name;
      renderSaved();
      applyState(item.state);
      note('Loaded.');
    });
    button.addEventListener('keydown', (event) => {
      if (event.target !== button || !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      button.click();
    });
  });
  savedList.querySelectorAll('[data-saved-open-note]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      void window.nyxih.tradeSearchNoteOpen?.(button.dataset.savedOpenNote).then((result) => {
        if (result?.ok === false) note('Could not open note.');
      });
    });
  });
  savedList.querySelectorAll('[data-saved-run]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = state.saved.find((entry) => entry.id === button.dataset.savedRun);
      if (!item) return;
      state.selectedSavedId = item.id;
      const saveName = document.getElementById('save-name');
      if (saveName) saveName.value = item.name;
      renderSaved();
      applyState(item.state);
      runSearch();
    });
  });
  savedList.querySelectorAll('[data-saved-menu]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const item = state.saved.find((entry) => entry.id === button.dataset.savedMenu);
      if (item) openSavedItemMenu(button, item);
    });
  });
}

function savedDisplayCategory(item) {
  return String(item?.category || '').trim() || 'Uncategorized';
}

function clearSavedDropIndicators() {
  savedList?.querySelectorAll('.is-drop-before,.is-drop-after,.is-drop-target')
    .forEach((node) => node.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-target'));
}

function savedDropAfter(row, clientY) {
  const rect = row.getBoundingClientRect();
  return clientY > rect.top + rect.height / 2;
}

async function moveSavedItem(id, target = {}) {
  const items = state.saved.slice();
  const fromIndex = items.findIndex((entry) => entry.id === id);
  if (fromIndex < 0) return;
  const [item] = items.splice(fromIndex, 1);
  let targetDisplay = 'Uncategorized';
  let targetFolderId = '';
  let insertAt = items.length;

  if (target.targetId) {
    const targetItem = items.find((entry) => entry.id === target.targetId);
    if (!targetItem) return;
    targetDisplay = savedDisplayCategory(targetItem);
    targetFolderId = savedFolderId(targetItem);
    const targetIndex = items.indexOf(targetItem);
    insertAt = targetIndex + (target.after ? 1 : 0);
  } else {
    targetDisplay = target.category || 'Uncategorized';
    targetFolderId = targetDisplay === 'Uncategorized'
      ? (validFolderId(target.folderId) ? target.folderId : '')
      : categoryFolderId(targetDisplay);
    const lastIndex = items.findLastIndex((entry) =>
      savedDisplayCategory(entry) === targetDisplay &&
      (targetDisplay !== 'Uncategorized' || savedFolderId(entry) === targetFolderId)
    );
    insertAt = lastIndex >= 0 ? lastIndex + 1 : items.length;
  }

  item.category = targetDisplay === 'Uncategorized' ? '' : targetDisplay;
  item.folderId = targetDisplay === 'Uncategorized' ? targetFolderId : '';
  items.splice(Math.max(0, Math.min(insertAt, items.length)), 0, item);
  const result = await window.nyxih.tradeSearchArrange({
    items: items.map((entry) => ({
      id: entry.id,
      category: entry.category || '',
      folderId: entry.folderId || ''
    }))
  });
  if (!result?.ok) {
    note('Could not move saved search.');
    await refreshSaved();
    return;
  }
  state.saved = result.items || items;
  if (state.collapsedCategories.has(targetDisplay)) {
    state.collapsedCategories.delete(targetDisplay);
    saveCollapsedCategories();
  }
  renderSaved();
  note(target.targetId ? 'Saved searches reordered.' : 'Saved search moved.');
}

/* ---------------- saved-search folders, notes and share snapshots ---------------- */

function openSavedNoteDialog(kind, id, title) {
  if (!['folder', 'category'].includes(kind) || !id) return;
  const folder = kind === 'folder' ? folderById(id) : null;
  if (kind === 'folder' && !folder) return;
  const current = kind === 'folder' ? folder.note || '' : state.categoryNotes[id] || '';
  const targetName = kind === 'folder' ? folder.name : title || id;
  Promise.resolve(
    window.nyxih.tradeSearchContainerNoteOpen?.({
      kind,
      id,
      name: targetName,
      note: current
    })
  ).then((result) => {
    if (result?.ok === false) note('Could not open note.');
  }).catch(() => note('Could not open note.'));
}

// Called by main after the dedicated note window saves. The notes remain part
// of this renderer's folder state and therefore travel in folder snapshots.
window.nyxihApplyContainerNote = (kind, id, noteText) => {
  const value = String(noteText || '').trim().slice(0, 1000);
  if (kind === 'folder') {
    const folder = folderById(id);
    if (!folder) return { ok: false, reason: 'missing' };
    folder.note = value;
  } else if (kind === 'category') {
    if (!categoryNames().includes(id)) return { ok: false, reason: 'missing' };
    if (value) state.categoryNotes[id] = value;
    else delete state.categoryNotes[id];
  } else {
    return { ok: false, reason: 'kind' };
  }
  saveFolderState();
  renderSaved();
  return { ok: true, item: { id, note: value } };
};

function renderSavedMoveCategories(desired = '') {
  const folderId = validFolderId(savedMoveFolder.value) ? savedMoveFolder.value : '';
  const categories = saveCategoriesForFolder(folderId);
  savedMoveCategory.innerHTML = '<option value="">Uncategorized</option>' +
    categories.map((category) => `<option value="${esc(category)}">${esc(category)}</option>`).join('');
  savedMoveCategory.value = categories.includes(desired) ? desired : '';
}

function openSavedMoveDialog(id) {
  const item = state.saved.find((entry) => entry.id === id);
  if (!item) return;
  savedMoveState = { id };
  savedMoveFolder.innerHTML = '<option value="">No folder</option>' +
    state.folders.map((folder) => `<option value="${esc(folder.id)}">${esc(folder.name)}</option>`).join('');
  savedMoveFolder.value = savedFolderId(item);
  renderSavedMoveCategories(item.category || '');
  savedMoveDialog.hidden = false;
}

function closeSavedMoveDialog() {
  savedMoveDialog.hidden = true;
  savedMoveState = null;
}

async function confirmSavedMoveDialog() {
  if (!savedMoveState) return;
  const { id } = savedMoveState;
  const folderId = validFolderId(savedMoveFolder.value) ? savedMoveFolder.value : '';
  const category = savedMoveCategory.value.trim();
  const result = await window.nyxih.tradeSearchUpdate({ id, category, folderId });
  if (!result?.ok) {
    note('Could not move saved search.');
    return;
  }
  const folder = folderById(folderId);
  closeSavedMoveDialog();
  await refreshSaved();
  note(folder ? `Saved search moved to ${folder.name}.` : 'Saved search moved.');
}

function safeShareText(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function buildFolderSharePayload(folderId) {
  const folder = folderById(folderId);
  if (!folder) return null;
  const categories = categoriesInFolder(folderId).map((name) => ({
    name,
    note: safeShareText(state.categoryNotes[name], 1000)
  }));
  const searches = state.saved
    .filter((item) => savedFolderId(item) === folderId)
    .map((item) => ({
      name: item.name,
      category: item.category || '',
      note: safeShareText(item.note, 1000),
      icon: safeShareText(item.icon, 2048),
      color: item.color || '#c9ccd1',
      game: item.game === 'poe1' ? 'poe1' : 'poe2',
      league: safeShareText(item.league, 80),
      state: JSON.parse(JSON.stringify(item.state || {}))
    }));
  return {
    kind: 'nyxih.trade.folder',
    version: 1,
    folder: { name: safeShareText(folder.name, 60), note: safeShareText(folder.note, 1000) },
    categories,
    searches
  };
}

function normalizeSharedSnapshot(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (input.kind !== 'nyxih.trade.folder' || Number(input.version) !== 1) return null;
  const folderName = safeShareText(input.folder?.name, 60);
  if (!folderName || !Array.isArray(input.categories) || !Array.isArray(input.searches)) return null;
  if (input.categories.length > 100 || input.searches.length > 300) return null;
  const categories = [];
  const categoryNamesLower = new Set();
  for (const entry of input.categories) {
    if (!entry || typeof entry !== 'object') return null;
    const name = safeShareText(entry.name, 60);
    if (!name || name.toLowerCase() === 'uncategorized' || categoryNamesLower.has(name.toLowerCase())) return null;
    categoryNamesLower.add(name.toLowerCase());
    categories.push({ name, note: safeShareText(entry.note, 1000) });
  }
  const searches = [];
  const searchNames = new Set();
  for (const entry of input.searches) {
    if (!entry || typeof entry !== 'object' || !entry.state || typeof entry.state !== 'object' || Array.isArray(entry.state)) return null;
    const name = safeShareText(entry.name, 100);
    const category = safeShareText(entry.category, 60);
    if (!name || searchNames.has(name.toLowerCase())) return null;
    if (category && !categoryNamesLower.has(category.toLowerCase())) return null;
    searchNames.add(name.toLowerCase());
    searches.push({
      name,
      category,
      note: safeShareText(entry.note, 1000),
      icon: safeShareText(entry.icon, 2048),
      color: /^#[0-9a-f]{6}$/i.test(String(entry.color || '')) ? entry.color : '#c9ccd1',
      game: entry.game === 'poe1' ? 'poe1' : 'poe2',
      league: safeShareText(entry.league, 80),
      state: JSON.parse(JSON.stringify(entry.state))
    });
  }
  return {
    kind: 'nyxih.trade.folder',
    version: 1,
    folder: { name: folderName, note: safeShareText(input.folder?.note, 1000) },
    categories,
    searches
  };
}

function uniqueShareName(base, taken, max) {
  let candidate = String(base || '').slice(0, max);
  let number = 2;
  while (taken.has(candidate.toLowerCase())) {
    const suffix = ` (${number})`;
    candidate = `${String(base || '').slice(0, max - suffix.length)}${suffix}`;
    number += 1;
  }
  taken.add(candidate.toLowerCase());
  return candidate;
}

function mappedSharedSearches(snapshot, folderId, { takenFolders, takenCategories, takenSearches }) {
  const folderName = uniqueShareName(snapshot.folder.name, takenFolders, 60);
  const categoryMap = new Map();
  const categoryNotes = {};
  for (const category of snapshot.categories) {
    const name = uniqueShareName(category.name, takenCategories, 60);
    categoryMap.set(category.name.toLowerCase(), name);
    if (category.note) categoryNotes[name] = category.note;
  }
  const items = snapshot.searches.map((search) => ({
    name: uniqueShareName(search.name, takenSearches, 100),
    category: search.category ? categoryMap.get(search.category.toLowerCase()) || '' : '',
    folderId: search.category ? '' : folderId,
    note: search.note,
    icon: search.icon,
    color: search.color,
    game: search.game,
    league: search.league,
    state: search.state
  }));
  return { folderName, categoryMap, categoryNotes, items };
}

async function importSharedSnapshot(snapshotInput, shareInfo) {
  const snapshot = normalizeSharedSnapshot(snapshotInput);
  if (!snapshot) throw new Error('That link does not contain a valid Nyxih saved folder.');
  const folderId = newFolderId();
  const mapped = mappedSharedSearches(snapshot, folderId, {
    takenFolders: new Set(state.folders.map((folder) => folder.name.toLowerCase())),
    takenCategories: new Set(categoryNames().map((name) => name.toLowerCase())),
    takenSearches: new Set(state.saved.map((item) => String(item.name || '').toLowerCase()))
  });
  const result = await window.nyxih.tradeSearchImportShared({ items: mapped.items, removeIds: [] });
  if (!result?.ok) throw new Error('Could not add the shared folder to saved searches.');
  state.folders.push({ id: folderId, name: mapped.folderName, note: snapshot.folder.note });
  for (const [oldName, newName] of mapped.categoryMap) {
    state.categories.push(newName);
    state.categoryFolders[newName] = folderId;
  }
  Object.assign(state.categoryNotes, mapped.categoryNotes);
  state.folderShares[folderId] = {
    url: shareInfo.url,
    id: shareInfo.id,
    editToken: '',
    updatedAt: shareInfo.updatedAt || ''
  };
  state.currentFolderId = folderId;
  saveCategories();
  saveFolderState();
  await refreshSaved();
  return { folderId, name: mapped.folderName, count: mapped.items.length };
}

async function resyncSharedFolder(folderId) {
  const folder = folderById(folderId);
  const share = state.folderShares[folderId];
  if (!folder || !share) throw new Error('This folder has no shared link to update from.');
  const result = await window.nyxih.tradeSearchShareFetch(share.url);
  if (!result?.ok) throw new Error(result?.error?.message || 'Could not download the shared folder.');
  const snapshot = normalizeSharedSnapshot(result.payload);
  if (!snapshot) throw new Error('The creator shared an invalid saved folder.');
  const oldCategories = categoriesInFolder(folderId);
  const oldCategorySet = new Set(oldCategories);
  const oldItems = state.saved.filter((item) => savedFolderId(item) === folderId);
  const mapped = mappedSharedSearches(snapshot, folderId, {
    takenFolders: new Set(state.folders.filter((entry) => entry.id !== folderId).map((entry) => entry.name.toLowerCase())),
    takenCategories: new Set(categoryNames().filter((name) => !oldCategorySet.has(name)).map((name) => name.toLowerCase())),
    takenSearches: new Set(state.saved.filter((item) => savedFolderId(item) !== folderId).map((item) => item.name.toLowerCase()))
  });
  const imported = await window.nyxih.tradeSearchImportShared({
    items: mapped.items,
    removeIds: oldItems.map((item) => item.id)
  });
  if (!imported?.ok) throw new Error('Could not replace this local folder with the shared update.');
  state.categories = state.categories.filter((name) => !oldCategorySet.has(name));
  for (const name of oldCategories) {
    delete state.categoryFolders[name];
    delete state.categoryNotes[name];
  }
  for (const [oldName, newName] of mapped.categoryMap) {
    state.categories.push(newName);
    state.categoryFolders[newName] = folderId;
  }
  Object.assign(state.categoryNotes, mapped.categoryNotes);
  folder.name = mapped.folderName;
  folder.note = snapshot.folder.note;
  share.updatedAt = result.updatedAt || '';
  if (state.selectedSavedId && oldItems.some((item) => item.id === state.selectedSavedId)) {
    state.selectedSavedId = null;
  }
  saveCategories();
  saveFolderState();
  await refreshSaved();
  renderSaved();
  return { folderId, name: mapped.folderName, count: mapped.items.length };
}

function sharedFolderForItem(item) {
  const folderId = savedFolderId(item);
  return folderId && state.folderShares[folderId] ? { folderId, share: state.folderShares[folderId] } : null;
}

function refreshFolderShareDialog() {
  if (!folderShareState) return;
  const folder = folderById(folderShareState.folderId);
  if (!folder) {
    closeFolderShareDialog();
    return;
  }
  const share = state.folderShares[folder.id] || null;
  folderShareTitle.textContent = `Share “${folder.name}”`;
  folderShareUrl.value = share?.url || '';
  folderShareCopy.disabled = !share;
  folderShareDialog.dataset.folderId = folder.id;
  if (!share) {
    folderShareHelp.textContent = 'Create a public Cloudflare link to this folder. Anyone who pastes it into Add shared folder gets their own editable copy, including folder/category/search notes.';
    folderShareAction.textContent = 'Create share link';
  } else if (share.editToken) {
    folderShareHelp.textContent = 'This is your shared link. Update shared link pushes your latest folder structure, searches and notes. Recipients can then use Update from link.';
    folderShareAction.textContent = 'Update shared link';
  } else {
    folderShareHelp.textContent = 'This folder was added from a shared link. Update from link downloads the creator’s latest version and replaces local changes in this folder.';
    folderShareAction.textContent = 'Update from link';
  }
  folderShareAction.disabled = Boolean(folderShareState.busy);
}

function openFolderShareDialog(folderId) {
  if (!folderById(folderId)) return;
  folderShareState = { folderId, busy: false };
  folderShareStatus.textContent = '';
  folderShareStatus.classList.remove('is-error');
  refreshFolderShareDialog();
  folderShareDialog.hidden = false;
}

function closeFolderShareDialog() {
  folderShareDialog.hidden = true;
  folderShareState = null;
}

async function runFolderShareAction() {
  if (!folderShareState || folderShareState.busy) return;
  const folder = folderById(folderShareState.folderId);
  if (!folder) return;
  const share = state.folderShares[folder.id] || null;
  folderShareStatus.classList.remove('is-error');
  folderShareState.busy = true;
  folderShareAction.disabled = true;
  try {
    if (!share) {
      folderShareStatus.textContent = 'Uploading folder to Cloudflare…';
      const created = await window.nyxih.tradeSearchShareCreate(buildFolderSharePayload(folder.id));
      if (!created?.ok) throw new Error(created?.error?.message || 'Could not create the share link.');
      state.folderShares[folder.id] = {
        url: created.url,
        id: created.id,
        editToken: created.editToken,
        updatedAt: created.updatedAt || new Date().toISOString()
      };
      saveFolderState();
      folderShareStatus.textContent = 'Share link created. Copy it and send it to anyone.';
      note('Share link created.');
    } else if (share.editToken) {
      folderShareStatus.textContent = 'Updating shared link…';
      const updated = await window.nyxih.tradeSearchShareUpdate({
        link: share.url,
        editToken: share.editToken,
        payload: buildFolderSharePayload(folder.id)
      });
      if (!updated?.ok) throw new Error(updated?.error?.message || 'Could not update the share link.');
      share.updatedAt = updated.updatedAt || new Date().toISOString();
      saveFolderState();
      folderShareStatus.textContent = 'Shared link updated. Recipients can use Update from link to get your changes.';
      note('Shared link updated.');
    } else {
      const ok = await window.NyxihConfirm.showConfirmDialog({
        title: 'Update this folder from its shared link?',
        message: 'Local changes in this folder will be replaced by the creator’s latest version.',
        confirmLabel: 'Update folder'
      });
      if (!ok) {
        return;
      }
      folderShareStatus.textContent = 'Downloading latest shared folder…';
      const synced = await resyncSharedFolder(folder.id);
      folderShareStatus.textContent = `Folder updated from shared link — ${synced.count} search${synced.count === 1 ? '' : 'es'}.`;
      note('Shared folder updated.');
    }
  } catch (error) {
    folderShareStatus.textContent = String(error?.message || 'Saved-folder share failed.').replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/i, '');
    folderShareStatus.classList.add('is-error');
  } finally {
    folderShareState.busy = false;
    if (folderShareState) refreshFolderShareDialog();
  }
}

function openShareImportDialog() {
  shareImportUrl.value = '';
  shareImportStatus.textContent = '';
  shareImportStatus.classList.remove('is-error');
  shareImportConfirm.disabled = false;
  shareImportDialog.hidden = false;
  shareImportUrl.focus();
}

function closeShareImportDialog() {
  shareImportDialog.hidden = true;
}

async function confirmAddSharedFolder() {
  const url = shareImportUrl.value.trim();
  if (!url) {
    shareImportStatus.textContent = 'Paste a shared-folder link first.';
    shareImportStatus.classList.add('is-error');
    shareImportUrl.focus();
    return;
  }
  shareImportConfirm.disabled = true;
  shareImportStatus.classList.remove('is-error');
  shareImportStatus.textContent = 'Downloading shared folder from Cloudflare…';
  try {
    const fetched = await window.nyxih.tradeSearchShareFetch(url);
    if (!fetched?.ok) throw new Error(fetched?.error?.message || 'Could not download that shared folder.');
    const added = await importSharedSnapshot(fetched.payload, {
      url,
      id: fetched.id,
      updatedAt: fetched.updatedAt || ''
    });
    closeShareImportDialog();
    note(`Added shared folder “${added.name}” — ${added.count} search${added.count === 1 ? '' : 'es'}.`);
  } catch (error) {
    shareImportStatus.textContent = String(error?.message || 'Could not add the shared folder.').replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/i, '');
    shareImportStatus.classList.add('is-error');
    shareImportConfirm.disabled = false;
  }
}

async function loadLeagues(game = state.game) {
  const select = document.getElementById('query-league');
  let leagues = [];
  try {
    leagues = (await window.nyxih.tradeSearchLeagues({ game })) || [];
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

function saveCategoriesForFolder(folderId) {
  return categoryNames().filter((category) =>
    folderId ? categoryFolderId(category) === folderId : !categoryFolderId(category)
  );
}

function renderSaveCategoryOptions(desired = '') {
  const folderId = validFolderId(saveDialogFolder.value) ? saveDialogFolder.value : '';
  const categories = saveCategoriesForFolder(folderId);
  saveDialogCategory.innerHTML = '<option value="">Uncategorized</option>' +
    categories.map((category) => `<option value="${esc(category)}">${esc(category)}</option>`).join('');
  const value = categories.includes(desired) ? desired : '';
  saveDialogCategory.value = value;
  if (saveDialogCategory.dataset.nyxihSelect === '1') saveDialogCategory._nyxihSync?.();
  else enhanceSelect(saveDialogCategory);
}

async function openSaveDialog() {
  await loadIconChoices();
  state.saveDraft.color = state.saveDraft.color || '#c9ccd1';
  state.saveDraft.icon = state.lastListings.find((listing) => listing.icon)?.icon || '';
  saveDialogName.value = document.getElementById('save-name')?.value.trim() || '';
  saveDialogFolder.innerHTML = '<option value="">No folder</option>' +
    state.folders.map((folder) => `<option value="${esc(folder.id)}">${esc(folder.name)}</option>`).join('');
  const selected = state.saved.find((item) => item.id === state.selectedSavedId);
  const desiredFolder = selected ? savedFolderId(selected) : (validFolderId(state.currentFolderId) ? state.currentFolderId : '');
  saveDialogFolder.value = validFolderId(desiredFolder) ? desiredFolder : '';
  if (saveDialogFolder.dataset.nyxihSelect === '1') saveDialogFolder._nyxihSync?.();
  else enhanceSelect(saveDialogFolder);
  renderSaveCategoryOptions(selected?.category || state.lastCategory || '');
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
    folderId: validFolderId(saveDialogFolder.value) ? saveDialogFolder.value : '',
    state: payloadState()
  });
  if (!result?.ok) {
    note(result?.reason === 'duplicate' ? 'That name already exists.' : 'Could not save.');
    return;
  }
  state.selectedSavedId = result.item?.id || null;
  state.lastCategory = saveDialogCategory.value.trim();
  state.saveDraft.folderId = saveDialogFolder.value;
  saveDialogCategory._nyxihSync?.();
  const savedName = document.getElementById('save-name');
  if (savedName) savedName.value = name;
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

/* ---------------- live search ---------------- */

let liveAudio = null;
let liveFocusTimer = null;

function primeLiveAudio() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    liveAudio = liveAudio || new AudioCtor();
    if (liveAudio.state === 'suspended') void liveAudio.resume();
  } catch {
    /* sound is optional */
  }
}

function freshLiveState(overrides = {}) {
  return {
    active: false,
    visible: false,
    watchId: '',
    game: '',
    league: '',
    searchId: '',
    label: '',
    status: '',
    message: '',
    hits: 0,
    unread: 0,
    pendingStart: false,
    ...overrides
  };
}

function liveLabelText() {
  const name = queryNameEl.value.trim();
  return (state.lastSearchLabel || name || state.lastResult?.label || state.league || 'Trade Search').slice(0, 80);
}

function setLiveUi() {
  const live = state.live;
  const running = Boolean(live.active && ['connecting', 'searching', 'waiting'].includes(live.status));
  const failed = Boolean(live.status && ['error', 'rate-limited', 'login-required'].includes(live.status));
  const visible = Boolean(live.visible || live.active || live.watchId);
  toggleLiveBtn.disabled =
    Boolean(activeSearchKey()) || !(state.lastResult?.id || live.active || visible);
  toggleLiveBtn.classList.toggle('is-live', running);
  toggleLiveBtn.classList.toggle('is-error', Boolean(live.active && failed));
  toggleLiveBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
  toggleLiveBtn.title = running
    ? 'Live Search is on — click to stop'
    : live.status === 'login-required'
      ? 'Log in to use Live Search'
      : failed
        ? 'Live Search needs attention'
        : 'Watch this search for new listings';
  liveBar.hidden = !visible;
  liveBar.classList.toggle('is-error', failed);
  liveBar.classList.toggle('is-waiting', live.status === 'waiting');
  if (!visible) return;
  const fallback = live.status === 'connecting'
    ? 'Connecting to live search…'
    : live.status === 'searching'
      ? 'Live — watching for new listings'
      : live.status === 'waiting'
        ? 'Reconnecting…'
        : live.status === 'stopped'
          ? 'Live search stopped.'
          : 'Live search';
  liveStatusEl.textContent = live.message || fallback;
  liveLeagueEl.textContent = live.league || '';
  liveHitsEl.textContent = `${Number(live.hits) || 0} new`;
  liveHitsEl.classList.toggle('is-zero', !Number(live.hits));
  const soundOn = state.liveSettings?.sound !== false;
  const popupOn = state.liveSettings?.popup !== false;
  liveSoundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
  liveSoundBtn.title = soundOn ? 'Live chime is on' : 'Live chime is off';
  livePopupBtn.setAttribute('aria-pressed', popupOn ? 'true' : 'false');
  livePopupBtn.title = popupOn
    ? 'Small live pop-up is on — click to hide it'
    : 'Small live pop-up is off — click to show it';
  if (liveLoginBtn) liveLoginBtn.hidden = live.status !== 'login-required';
  liveRetryBtn.hidden = !(live.active && live.status === 'error');
  liveStopBtn.textContent = live.active ? 'Stop' : 'Dismiss';
}

function clearLive({ keepHits = false, render = true } = {}) {
  state.live = freshLiveState();
  if (!keepHits) state.liveHitIds.clear();
  if (render && state.lastResult) renderResults();
  setLiveUi();
}

async function stopLive({ silent = false } = {}) {
  const watchId = state.live.watchId;
  try {
    await window.nyxih.tradeSearchLiveStop(watchId ? { id: watchId } : {});
  } catch {
    /* stopping is best effort */
  }
  clearLive({ keepHits: false });
  if (!silent) note('Live search stopped.');
}

async function startLive(overrides = {}) {
  primeLiveAudio();
  const game = overrides.game || state.game;
  const league = overrides.league || state.lastResult?.league || state.league;
  const searchId = overrides.searchId || state.lastResult?.id;
  const label = overrides.label || liveLabelText();
  if (!searchId) {
    note('Run a search before starting Live Search.');
    return { ok: false, reason: 'no-search', message: 'Run a search before starting Live Search.' };
  }
  if (state.live.active || state.live.watchId) await stopLive({ silent: true });
  let result;
  try {
    result = await window.nyxih.tradeSearchLiveStart({ game, league, searchId, label });
  } catch (error) {
    result = { ok: false, reason: 'error', message: error?.message || 'Could not start Live Search.' };
  }
  if (!result || result.ok === false) {
    state.live = freshLiveState({
      visible: true,
      game,
      league,
      searchId,
      label,
      status: result?.reason || 'error',
      message: result?.message || 'Could not start Live Search.',
      pendingStart: result?.reason === 'login-required'
    });
    setLiveUi();
    note(result?.message || 'Could not start Live Search.');
    return result;
  }
  const watch = result.watch || {};
  state.live = freshLiveState({
    active: true,
    visible: true,
    watchId: watch.id || '',
    game: watch.game || game,
    league: watch.league || league,
    searchId: watch.searchId || searchId,
    label: watch.label || label,
    status: watch.status || 'connecting',
    message: watch.message || 'Connecting to live search…',
    hits: Number(watch.hits) || 0
  });
  state.liveHitIds.clear();
  setLiveUi();
  note('Live search started — waiting for new listings.');
  return result;
}

async function restartLive() {
  primeLiveAudio();
  const info = {
    game: state.live.game || state.game,
    league: state.live.league || state.lastResult?.league || state.league,
    searchId: state.live.searchId || state.lastResult?.id,
    label: state.live.label || liveLabelText()
  };
  await stopLive({ silent: true });
  await startLive(info);
}

async function liveLogin() {
  state.live.pendingStart = true;
  note('Log in from the Companion GGG account view; Live Search will start automatically.');
  await window.nyxih.openGggAccount?.();
}

function playLiveChime(count = 1) {
  if (state.liveSettings?.sound === false) return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    liveAudio = liveAudio || new AudioCtor();
    if (liveAudio.state === 'suspended') void liveAudio.resume();
    const now = liveAudio.currentTime;
    const notes = count > 1 ? [660, 880] : [880];
    notes.forEach((frequency, index) => {
      const oscillator = liveAudio.createOscillator();
      const gain = liveAudio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + index * 0.12);
      gain.gain.linearRampToValueAtTime(0.11, now + index * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.12 + 0.34);
      oscillator.connect(gain).connect(liveAudio.destination);
      oscillator.start(now + index * 0.12);
      oscillator.stop(now + index * 0.12 + 0.36);
    });
  } catch {
    /* sound is optional */
  }
}

function applyLiveWatch(watch) {
  state.live = {
    ...state.live,
    active: watch.status !== 'stopped',
    visible: true,
    watchId: watch.id,
    game: watch.game || state.live.game || state.game,
    league: watch.league || state.live.league,
    searchId: watch.searchId || state.live.searchId,
    label: watch.label || state.live.label,
    status: watch.status,
    message: watch.message || '',
    hits: Math.max(Number(watch.hits) || 0, Number(state.live.hits) || 0),
    pendingStart: false
  };
  setLiveUi();
}

function handleLiveEvent(event) {
  const watch = event?.watch;
  if (!watch || !state.live.watchId || state.live.watchId !== watch.id) return;
  if (event.type === 'listings') {
    if (!state.lastResult || state.lastResult.id !== watch.searchId) return;
    const existing = new Set((state.lastResult.listings || []).map((listing) => listing.id));
    const fresh = (Array.isArray(event.listings) ? event.listings : [])
      .filter((listing) => listing && listing.id && !existing.has(listing.id));
    if (!fresh.length) return;
    const room = Math.max(0, LIVE_UI_MAX_HITS - state.liveHitIds.size);
    const accepted = fresh.slice(0, room);
    state.lastResult.total = (Number(state.lastResult.total) || 0) + (Number(event.count) || fresh.length);
    state.live.active = true;
    state.live.visible = true;
    state.live.status = watch.status || 'searching';
    state.live.message = watch.message || 'Live — watching for new listings';
    state.live.hits = Math.max(Number(watch.hits) || 0, Number(state.live.hits) || 0);
    state.live.unread += fresh.length;
    if (!accepted.length) {
      setLiveUi();
      note('Live display is full (200 new hits) — stop and restart Live to refresh.');
      return;
    }
    state.lastResult.listings = [...accepted, ...(state.lastResult.listings || [])];
    for (const listing of accepted) state.liveHitIds.add(listing.id);
    renderResults();
    playLiveChime(accepted.length);
    setLiveUi();
    // Don't stomp the "Opened live listing" note while a popup-open listing is
    // being highlighted; the live bar still shows the new-hit count.
    if (!state.liveFocus || state.liveFocus.until <= Date.now()) {
      note(`${accepted.length} new listing${accepted.length === 1 ? '' : 's'} — Live Search.`);
    }
    return;
  }
  if (watch.status === 'stopped') {
    clearLive({ keepHits: true });
    return;
  }
  state.live.active = true;
  state.live.visible = true;
  state.live.status = watch.status;
  state.live.message = watch.message || '';
  state.live.hits = Math.max(Number(watch.hits) || 0, Number(state.live.hits) || 0);
  setLiveUi();
  if (['error', 'rate-limited', 'login-required'].includes(watch.status)) {
    note(watch.message || 'Live search needs attention.');
  }
}

async function syncLiveFromBackend() {
  try {
    const watches = await window.nyxih.tradeSearchLiveStatus();
    if (!Array.isArray(watches) || !watches.length) {
      if (state.live.active || state.live.watchId) clearLive({ keepHits: true });
      return;
    }
    const current = watches.find((watch) => watch.id === state.live.watchId) || watches[0];
    if (current.searchId === state.lastResult?.id) applyLiveWatch(current);
  } catch {
    /* status is optional */
  }
}

if (window.nyxih.onTradeSearchLive) {
  window.nyxih.onTradeSearchLive((event) => handleLiveEvent(event));
}

function applyLiveSettings(next = {}) {
  state.liveSettings = {
    sound: next?.sound !== false,
    popup: next?.popup !== false
  };
  setLiveUi();
}

async function loadLiveSettings() {
  try {
    applyLiveSettings(await window.nyxih.tradeSearchLiveSettings());
  } catch {
    /* defaults */
  }
}

if (window.nyxih.onTradeSearchLiveSettings) {
  window.nyxih.onTradeSearchLiveSettings((settings) => applyLiveSettings(settings));
}

async function runSearch() {
  if (state.live.active || state.live.visible) await stopLive({ silent: true });
  if (searchOperationActive()) return;
  // A new search will carry the active sort in its payload, so any queued sort
  // waiter for the previous result is obsolete.
  sortRequestSeq += 1;
  startSearchActivity('search', activityLabel('search').text);
  renderSearchLoading('search');
  note('');
  try {
    const requestPayload = {
      ...payloadState(),
      ...(serverSortPayload(state.sortKey, state.sortDir, state.sortModStatId) || {})
    };
    const result = await window.nyxih.tradeSearchRun(requestPayload);
    if (!result || result.ok === false) {
      const message = result?.message || 'Search failed.';
      stopSearchActivity('search');
      restoreResultsAfterFailure();
      showSearchError(message);
      note(message);
      return;
    }
    stopSearchActivity('search');
    state.importedQuery = null;
    state.lastSearchPayload = JSON.parse(JSON.stringify(requestPayload));
    state.lastPayloadKey = searchPayloadKey();
    state.lastSearchLabel = queryNameEl.value.trim() || state.league;
    renderResults(result);
    setLiveUi();
    note('');
  } catch (error) {
    const message = error?.message || 'Search failed.';
    stopSearchActivity('search');
    restoreResultsAfterFailure();
    showSearchError(message);
    note(message);
  } finally {
    stopSearchActivity('search');
    setLiveUi();
    updateDirtyIndicator();
  }
}

document.getElementById('run-search').addEventListener('click', () => runSearch());
filtersPane.addEventListener('input', updateDirtyIndicator);
filtersPane.addEventListener('change', updateDirtyIndicator);
selectedStatsEl.addEventListener('input', updateDirtyIndicator);
selectedStatsEl.addEventListener('change', updateDirtyIndicator);
document.getElementById('query-status').addEventListener('change', updateDirtyIndicator);
document.getElementById('query-league').addEventListener('change', (event) => {
  state.league = event.target.value;
  updateDirtyIndicator();
});
queryNameEl.addEventListener('input', () => {
  state.itemKind = null;
  updateDirtyIndicator();
  clearTimeout(queryNameEl._timer);
  const term = queryNameEl.value.trim();
  if (term.length < 2) {
    itemSuggestionsEl.hidden = true;
    return;
  }
  queryNameEl._timer = setTimeout(async () => {
    try {
      const items = (await window.nyxih.tradeSearchSuggest(term)) || [];
      if (document.activeElement !== queryNameEl) return;
      let suggestionHtml = items
        .map(
          (item) =>
            `<button class="item-suggestion kind-${esc(item.kind)}" type="button" data-item-name="${esc(item.name)}" data-item-kind="${esc(item.kind)}">${esc(item.name)}<span>${esc(item.group)}</span></button>`
        )
        .join('');
      if (!suggestionHtml) {
        // The same term can be valid for the other game. Say so instead of a
        // bare "No item match." (e.g. Rain of Blades is a PoE2 gem; in PoE1 the
        // item list has no such entry).
        const other = state.game === 'poe2' ? 'poe1' : 'poe2';
        let otherItems = [];
        try {
          otherItems = (await window.nyxih.tradeSearchSuggest(term, other)) || [];
        } catch {
          otherItems = [];
        }
        if (document.activeElement !== queryNameEl) return;
        if (otherItems.length) {
          suggestionHtml =
            `<p class="muted small item-suggest-other" style="padding:7px 7px 3px;margin:0">No match in ${esc(gameDisplayName(state.game))}. Found in ${esc(gameDisplayName(other))}:</p>` +
            otherItems
              .slice(0, 6)
              .map(
                (item) =>
                  `<div class="item-suggestion is-other-game">${esc(item.name)}<span>${esc(item.group)} · ${esc(gameDisplayName(other))}</span></div>`
              )
              .join('') +
            `<p class="muted small" style="padding:5px 7px 7px;margin:0">Switch the game profile in Settings to search ${esc(gameDisplayName(other))} items.</p>`;
        } else {
          suggestionHtml = `<p class="muted small" style="padding:7px;margin:0">No item match in ${esc(gameDisplayName(state.game))}.</p>`;
        }
      }
      itemSuggestionsEl.innerHTML = suggestionHtml;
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
statQueryEl.addEventListener('input', () => renderSuggestions({ starter: !statQueryEl.value.trim() }));
statQueryEl.addEventListener('focus', () => renderSuggestions({ starter: true }));
statQueryEl.addEventListener('click', () => {
  if (!statQueryEl.value.trim()) renderSuggestions({ starter: true });
});
queryNameEl.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  event.stopPropagation();
  const term = queryNameEl.value.trim();
  const first = term ? itemSuggestionsEl.querySelector('[data-item-name]') : null;
  if (first) first.click();
  else itemSuggestionsEl.hidden = true;
  if (!searchOperationActive()) void runSearch();
});
statQueryEl.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  event.stopPropagation();
  const term = statQueryEl.value.trim();
  const first = term ? suggestionsEl.querySelector('[data-stat-id]') : null;
  if (first) first.click();
  else suggestionsEl.hidden = true;
  if (!searchOperationActive()) void runSearch();
});
document.getElementById('add-stat-group')?.addEventListener('click', (event) => {
  openStatGroupMenu(event.currentTarget, { mode: 'add' });
});
selectedStatsEl.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-stat-edit]');
  if (!button) return;
  event.preventDefault();
  event.stopPropagation();
  beginStatEdit(button.dataset.statGroup, Number(button.dataset.statEdit));
});
selectedStatsEl.addEventListener('pointerdown', (event) => {
  const groupEl = event.target.closest?.('.stat-group');
  if (groupEl) setActiveStatGroup(groupEl.dataset.statGroup);
});
selectedStatsEl.addEventListener('focusin', (event) => {
  const groupEl = event.target.closest?.('.stat-group');
  if (groupEl) setActiveStatGroup(groupEl.dataset.statGroup);
});
rowSuggestionsEl.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !statEdit) return;
  event.preventDefault();
  event.stopPropagation();
  cancelStatEdit({ focusLabel: true });
});
window.addEventListener('resize', positionRowStatSuggestions);
selectedStatsEl.addEventListener('scroll', positionRowStatSuggestions, { passive: true });
document.addEventListener('mousedown', (event) => {
  if (statEdit) {
    const insideEditor = Boolean(statEdit.row?.contains(event.target));
    const insideSuggestions = Boolean(rowSuggestionsEl.contains(event.target));
    if (!insideEditor && !insideSuggestions) cancelStatEdit();
  }
  const menu = document.getElementById('stat-group-menu');
  if (menu && !menu.hidden && !menu.contains(event.target) && !event.target.closest?.('#add-stat-group, [data-group-type-menu]')) {
    closeStatGroupMenu();
  }
  if (savedItemMenuState && !event.target.closest?.('#saved-item-menu, [data-saved-menu]')) {
    closeSavedItemMenu();
  }
  if (categoryMoveMenuState && !event.target.closest?.('#category-move-menu, [data-category-move]')) {
    closeCategoryMoveMenu();
  }
  if (savedContextMenuState && !event.target.closest?.('#saved-context-menu')) {
    closeSavedContextMenu();
  }
}, true);
document.addEventListener('click', (event) => {
  if (!event.target.closest('.stat-search, [data-group-add-filter]')) suggestionsEl.hidden = true;
  if (!event.target.closest('.live-search')) itemSuggestionsEl.hidden = true;
  const groupMenu = document.getElementById('stat-group-menu');
  if (
    groupMenu &&
    !groupMenu.hidden &&
    !groupMenu.contains(event.target) &&
    !event.target.closest?.('#add-stat-group, [data-group-type-menu]')
  ) {
    closeStatGroupMenu();
  }
  if (savedItemMenuState && !event.target.closest?.('#saved-item-menu, [data-saved-menu]')) {
    closeSavedItemMenu();
  }
  if (categoryMoveMenuState && !event.target.closest?.('#category-move-menu, [data-category-move]')) {
    closeCategoryMoveMenu();
  }
  if (savedContextMenuState && !event.target.closest?.('#saved-context-menu')) {
    closeSavedContextMenu();
  }
});
document.querySelector('.saved-pane').addEventListener('contextmenu', openSavedContextMenu);

document.getElementById('save-search').addEventListener('click', () => {
  openSaveDialog();
});
function closeSavedForms() {
  savedNewCategory.hidden = true;
  savedNewFolder.hidden = true;
  savedFolderEdit.hidden = true;
}

function showNewCategory() {
  closeSavedForms();
  savedNewCategory.hidden = false;
  savedNewCategoryName.value = '';
  savedNewCategoryName.placeholder = currentFolder() ? 'New category in this folder' : 'New category';
  savedNewCategoryName.focus();
}

function showNewFolder() {
  if (currentFolder()) return;
  closeSavedForms();
  savedNewFolder.hidden = false;
  savedNewFolderName.value = '';
  savedNewFolderName.focus();
}

document.getElementById('manage-categories').addEventListener('click', showNewCategory);
document.getElementById('folder-new-category').addEventListener('click', showNewCategory);
document.getElementById('new-folder').addEventListener('click', showNewFolder);
document.getElementById('import-shared-folder').addEventListener('click', openShareImportDialog);
document.getElementById('folder-share').addEventListener('click', () => {
  const folder = currentFolder();
  if (folder) openFolderShareDialog(folder.id);
});
document.getElementById('folder-note').addEventListener('click', () => {
  const folder = currentFolder();
  if (folder) openSavedNoteDialog('folder', folder.id, folder.name);
});
savedFolderNote.addEventListener('click', () => {
  const folder = currentFolder();
  if (folder) openSavedNoteDialog('folder', folder.id, folder.name);
});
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
  if (exists) {
    note('A category with that name already exists.');
    savedNewCategoryName.focus();
    return;
  }
  const folder = currentFolder();
  state.categories.push(name);
  if (folder) state.categoryFolders[name] = folder.id;
  saveCategories();
  saveFolderState();
  savedNewCategory.hidden = true;
  renderSaved();
  note(folder ? `Category added to ${folder.name}.` : 'Category added.');
});
savedNewCategoryName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') document.getElementById('saved-new-category-add').click();
  if (event.key === 'Escape') savedNewCategory.hidden = true;
});

document.getElementById('saved-new-folder-cancel').addEventListener('click', () => {
  savedNewFolder.hidden = true;
});
document.getElementById('saved-new-folder-add').addEventListener('click', () => {
  const name = String(savedNewFolderName.value || '').trim().slice(0, 60);
  if (!name) {
    savedNewFolderName.focus();
    return;
  }
  const exists = state.folders.some((folder) => folder.name.toLowerCase() === name.toLowerCase());
  if (exists) {
    note('A folder with that name already exists.');
    savedNewFolderName.focus();
    return;
  }
  state.folders.push({ id: newFolderId(), name, note: '' });
  saveFolderState();
  savedNewFolder.hidden = true;
  renderSaved();
  note('Folder created.');
});
savedNewFolderName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') document.getElementById('saved-new-folder-add').click();
  if (event.key === 'Escape') savedNewFolder.hidden = true;
});

document.getElementById('saved-folder-back').addEventListener('click', () => {
  closeSavedForms();
  state.currentFolderId = '';
  renderSaved();
  savedList.scrollTop = 0;
});
document.getElementById('folder-rename').addEventListener('click', () => {
  const folder = currentFolder();
  if (!folder) return;
  closeSavedForms();
  savedFolderEdit.hidden = false;
  savedFolderEditName.value = folder.name;
  savedFolderEditName.focus();
  savedFolderEditName.select();
});
document.getElementById('saved-folder-edit-cancel').addEventListener('click', () => {
  savedFolderEdit.hidden = true;
});
document.getElementById('saved-folder-edit-save').addEventListener('click', () => {
  const folder = currentFolder();
  const name = String(savedFolderEditName.value || '').trim().slice(0, 60);
  if (!folder || !name) {
    savedFolderEditName.focus();
    return;
  }
  const exists = state.folders.some(
    (entry) => entry.id !== folder.id && entry.name.toLowerCase() === name.toLowerCase()
  );
  if (exists) {
    note('A folder with that name already exists.');
    savedFolderEditName.focus();
    return;
  }
  folder.name = name;
  saveFolderState();
  savedFolderEdit.hidden = true;
  renderSaved();
  note('Folder renamed.');
});
savedFolderEditName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') document.getElementById('saved-folder-edit-save').click();
  if (event.key === 'Escape') savedFolderEdit.hidden = true;
});
document.getElementById('folder-delete').addEventListener('click', () => {
  const button = document.getElementById('folder-delete');
  if (button.dataset.armed !== '1') {
    button.dataset.armed = '1';
    button.classList.add('is-danger');
    button.title = 'Click again to delete folder';
    setTimeout(() => {
      if (!button.isConnected) return;
      button.dataset.armed = '';
      button.classList.remove('is-danger');
      button.title = 'Delete folder';
    }, 2600);
    return;
  }
  const folder = currentFolder();
  if (!folder) return;
  for (const [category, folderId] of Object.entries(state.categoryFolders)) {
    if (folderId === folder.id) delete state.categoryFolders[category];
  }
  state.folders = state.folders.filter((entry) => entry.id !== folder.id);
  delete state.folderShares[folder.id];
  state.currentFolderId = '';
  saveFolderState();
  closeSavedForms();
  renderSaved();
  note('Folder deleted. Its categories are now at the top level.');
});

document.getElementById('saved-move-close').addEventListener('click', closeSavedMoveDialog);
document.getElementById('saved-move-cancel').addEventListener('click', closeSavedMoveDialog);
document.getElementById('saved-move-save').addEventListener('click', () => void confirmSavedMoveDialog());
savedMoveFolder.addEventListener('change', () => renderSavedMoveCategories(''));
savedMoveDialog.addEventListener('mousedown', (event) => {
  if (event.target === savedMoveDialog) closeSavedMoveDialog();
});

document.getElementById('share-import-close').addEventListener('click', closeShareImportDialog);
document.getElementById('share-import-cancel').addEventListener('click', closeShareImportDialog);
shareImportConfirm.addEventListener('click', () => void confirmAddSharedFolder());
shareImportUrl.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    void confirmAddSharedFolder();
  }
});
shareImportDialog.addEventListener('mousedown', (event) => {
  if (event.target === shareImportDialog) closeShareImportDialog();
});

document.getElementById('folder-share-close').addEventListener('click', closeFolderShareDialog);
document.getElementById('folder-share-cancel').addEventListener('click', closeFolderShareDialog);
folderShareAction.addEventListener('click', () => void runFolderShareAction());
folderShareCopy.addEventListener('click', async () => {
  if (!folderShareUrl.value) return;
  try {
    await window.nyxih.libraryCopy(folderShareUrl.value);
    folderShareStatus.classList.remove('is-error');
    folderShareStatus.textContent = 'Share link copied.';
  } catch {
    folderShareUrl.focus();
    folderShareUrl.select();
    folderShareStatus.textContent = 'Could not copy automatically — the link is selected, press Ctrl+C.';
  }
});
folderShareDialog.addEventListener('mousedown', (event) => {
  if (event.target === folderShareDialog) closeFolderShareDialog();
});
document.getElementById('saved-edit-close').addEventListener('click', closeSavedEditDialog);
document.getElementById('saved-edit-cancel').addEventListener('click', closeSavedEditDialog);
document.getElementById('saved-edit-save').addEventListener('click', () => {
  void saveSavedRename();
});
savedEditDialog.addEventListener('mousedown', (event) => {
  if (event.target === savedEditDialog) closeSavedEditDialog();
});
savedEditName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    void saveSavedRename();
  }
});
if (window.nyxih.onTradeSearchNoteSaved) {
  window.nyxih.onTradeSearchNoteSaved((payload) => {
    const item = state.saved.find((entry) => entry.id === payload?.id);
    if (!item) {
      void refreshSaved();
      return;
    }
    item.note = String(payload?.note || '');
    renderSaved();
  });
}
window.addEventListener('resize', () => {
  closeSavedItemMenu();
  closeCategoryMoveMenu();
  closeSavedContextMenu();
});
savedList.addEventListener('scroll', () => {
  closeSavedItemMenu();
  closeCategoryMoveMenu();
  closeSavedContextMenu();
}, { passive: true });
savedList.addEventListener('dragstart', (event) => {
  const main = event.target.closest?.('.saved-item-main[data-saved-id]');
  if (!main || !event.dataTransfer) return;
  const id = main.dataset.savedId;
  if (!state.saved.some((item) => item.id === id)) return;
  state.draggingSavedId = id;
  closeSavedItemMenu();
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', id);
  event.dataTransfer.setData('application/x-nyxih-saved-search', id);
  main.closest('.saved-item')?.classList.add('is-dragging');
});
savedList.addEventListener('dragover', (event) => {
  if (!state.draggingSavedId) return;
  const folderRow = event.target.closest?.('.saved-folder-row[data-open-folder]');
  if (folderRow) {
    clearSavedDropIndicators();
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    folderRow.classList.add('is-drop-target');
    return;
  }
  const group = event.target.closest?.('.saved-group');
  if (!group) return;
  const row = event.target.closest?.('.saved-item');
  clearSavedDropIndicators();
  if (row && row.dataset.savedRow === state.draggingSavedId) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  if (row) {
    row.classList.add(savedDropAfter(row, event.clientY) ? 'is-drop-after' : 'is-drop-before');
  } else {
    group.classList.add('is-drop-target');
  }
});
savedList.addEventListener('drop', (event) => {
  const draggedId = state.draggingSavedId;
  if (!draggedId) return;
  const folderRow = event.target.closest?.('.saved-folder-row[data-open-folder]');
  if (folderRow) {
    event.preventDefault();
    clearSavedDropIndicators();
    state.draggingSavedId = null;
    savedList.querySelectorAll('.is-dragging').forEach((node) => node.classList.remove('is-dragging'));
    void moveSavedItem(draggedId, { folderId: folderRow.dataset.openFolder, category: 'Uncategorized' });
    return;
  }
  const group = event.target.closest?.('.saved-group');
  if (!group) return;
  event.preventDefault();
  const row = event.target.closest?.('.saved-item');
  clearSavedDropIndicators();
  state.draggingSavedId = null;
  savedList.querySelectorAll('.is-dragging').forEach((node) => node.classList.remove('is-dragging'));
  if (row && row.dataset.savedRow !== draggedId) {
    void moveSavedItem(draggedId, {
      targetId: row.dataset.savedRow,
      after: savedDropAfter(row, event.clientY)
    });
  } else if (!row) {
    const targetCategory = group.dataset.groupCategory || 'Uncategorized';
    const viewingFolder = currentFolder();
    void moveSavedItem(draggedId, {
      category: targetCategory,
      folderId: targetCategory === 'Uncategorized' ? (viewingFolder?.id || '') : categoryFolderId(targetCategory)
    });
  }
});
savedList.addEventListener('dragend', () => {
  state.draggingSavedId = null;
  clearSavedDropIndicators();
  savedList.querySelectorAll('.is-dragging').forEach((node) => node.classList.remove('is-dragging'));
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
saveDialogFolder.addEventListener('change', () => {
  renderSaveCategoryOptions('');
  saveDialogFolder._nyxihSync?.();
});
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
  if (name === 'Uncategorized' || categoryNames().some((category) => category.toLowerCase() === name.toLowerCase())) {
    note('A category with that name already exists.');
    newCategoryName.focus();
    return;
  }
  const folderId = validFolderId(saveDialogFolder.value) ? saveDialogFolder.value : '';
  state.categories.push(name);
  if (folderId) state.categoryFolders[name] = folderId;
  saveCategories();
  saveFolderState();
  renderSaveCategoryOptions(name);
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


document.getElementById('open-rapid-buy')?.addEventListener('click', () => {
  void openRapidBuy();
});
searchActivityClose?.addEventListener('click', () => {
  clearSearchError();
  renderSearchActivity();
});
document.getElementById('clear-ignored').addEventListener('click', () => {
  state.ignoredAccounts.clear();
  saveIgnoredAccounts();
  renderResults();
  note('Ignored players cleared.');
});

document.getElementById('win-max').addEventListener('click', () => window.nyxih.windowControl('maximize'));
document.getElementById('win-close').addEventListener('click', () => window.nyxih.tradeSearchClose());

/* GGG account status: Trade Search only reflects the central account state.
   When logged in it shows the current character name; otherwise Login opens
   the Companion GGG account view. Nobody logs in from Trade Search itself. */
function updateTradeAuth(statusOrBoolean) {
  if (!tradeAuthBtn) return;
  const status = typeof statusOrBoolean === 'object' && statusOrBoolean
    ? statusOrBoolean
    : { loggedIn: Boolean(statusOrBoolean), account: '', character: '' };
  const label = String(status.character || status.account || '').trim();
  tradeAuthBtn.textContent = status.loggedIn ? (label || 'Logged in') : 'Login';
  tradeAuthBtn.title = status.loggedIn
    ? `GGG: ${label || 'logged in'} — open the GGG account view`
    : 'Log in to GGG in the Companion GGG account view';
  tradeAuthBtn.classList.toggle('is-logged-in', Boolean(status.loggedIn));
}
function setLoggedIn(statusOrBoolean) {
  updateTradeAuth(statusOrBoolean);
}

tradeAuthBtn?.addEventListener('click', () => {
  void window.nyxih.openGggAccount?.();
});

/* Auth-changed listener: update the header and resume a pending Live Search. */
if (window.nyxih.onAuthChanged) {
  window.nyxih.onAuthChanged((info) => {
    if (!info || !info.auth) return;
    if (info.game && info.game !== state.game) return;
    updateTradeAuth(info.auth);
    if (!info.auth.loggedIn) return;
    const resume = state.live.pendingStart || state.live.status === 'login-required';
    const liveInfo = {
      game: state.live.game || state.game,
      league: state.live.league || state.lastResult?.league || state.league,
      searchId: state.live.searchId || state.lastResult?.id,
      label: state.live.label || liveLabelText()
    };
    state.live.pendingStart = false;
    note('GGG login ready. Live Search is ready.');
    if (resume && liveInfo.searchId) void startLive(liveInfo);
  });
}
toggleLiveBtn.addEventListener('click', async () => {
  if (state.live.active || state.live.watchId) {
    await stopLive();
    return;
  }
  if (state.live.status === 'login-required') {
    state.live.pendingStart = true;
    note('Log in from the Companion GGG account view; Live Search will resume automatically.');
    void window.nyxih.openGggAccount?.();
    return;
  }
  await startLive();
});
liveStopBtn.addEventListener('click', () => { void stopLive(); });
liveRetryBtn.addEventListener('click', () => { void restartLive(); });
if (liveLoginBtn) liveLoginBtn.addEventListener('click', () => { void liveLogin(); });
liveSoundBtn.addEventListener('click', async () => {
  const next = !(state.liveSettings?.sound !== false);
  applyLiveSettings({ ...state.liveSettings, sound: next });
  try {
    applyLiveSettings(await window.nyxih.tradeSearchLiveSetSetting({ key: 'sound', value: next }));
  } catch {
    /* keep local state */
  }
});
livePopupBtn.addEventListener('click', async () => {
  const next = !(state.liveSettings?.popup !== false);
  applyLiveSettings({ ...state.liveSettings, popup: next });
  try {
    applyLiveSettings(await window.nyxih.tradeSearchLiveSetSetting({ key: 'popup', value: next }));
  } catch {
    /* keep local state */
  }
});
document.getElementById('clear-filters').addEventListener('click', async () => {
  if (activeSearchKey()) return;
  if (state.live.active || state.live.visible) await stopLive({ silent: true });
  state.liveHitIds.clear();
  state.filters = {};
  resetStatGroups();
  closeStatGroupMenu();
  suggestionsEl.hidden = true;
  if (statQueryEl) statQueryEl.value = '';
  state.itemKind = null;
  queryNameEl.value = '';
  document.getElementById('query-status').value = 'securable';
  renderFilters();
  renderStats();
  resultsEl.innerHTML = '<p class="muted small">Filters cleared.</p>';
  resultsCount.textContent = 'No search yet';
  state.lastResult = null;
  state.lastUrl = null;
  updateOpenTradeButton();
  state.lastPayloadKey = '';
  state.importedQuery = null;
  state.lastSearchPayload = null;
  state.lastSearchLabel = '';
  clearSearchError();
  updateDirtyIndicator();
  setLiveUi();
  renderSearchActivity();
  note('Filters cleared.');
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    if (event.defaultPrevented || !saveDialog.hidden || !categoryDialog.hidden || !savedEditDialog.hidden) return;
    if (statGroupMenuState || !document.getElementById('stat-group-menu')?.hidden) return;
    if (openSelect || !suggestionsEl.hidden || !itemSuggestionsEl.hidden) return;
    const target = event.target;
    if (target?.isContentEditable || target?.closest?.('.modal-backdrop:not([hidden])')) return;
    const tag = String(target?.tagName || '').toLowerCase();
    if (!['input', 'textarea', 'select'].includes(tag) && target !== document.body && target !== document.documentElement) return;
    if (searchOperationActive()) return;
    event.preventDefault();
    void runSearch();
    return;
  }
  if (event.key !== 'Escape') return;
  if (statGroupMenuState || !document.getElementById('stat-group-menu')?.hidden) {
    closeStatGroupMenu();
    return;
  }
  if (savedItemMenuState || !savedItemMenu?.hidden) {
    closeSavedItemMenu();
    return;
  }
  if (categoryMoveMenuState || !categoryMoveMenu?.hidden) {
    closeCategoryMoveMenu();
    return;
  }
  if (!suggestionsEl.hidden) {
    suggestionsEl.hidden = true;
    return;
  }
  if (!itemSuggestionsEl.hidden) {
    itemSuggestionsEl.hidden = true;
    return;
  }
  if (!categoryDialog.hidden) {
    closeCategoryDialog();
    return;
  }
  if (!savedEditDialog.hidden) {
    closeSavedEditDialog();
    return;
  }
  if (!saveDialog.hidden) {
    closeSaveDialog();
    return;
  }
  window.nyxih.tradeSearchClose();
});

/**
 * Builds can send a query from either game while the Trade Search window is
 * already open on the other one. Trade Search normally follows Settings, so
 * switching only the league left the header/results on the old game and a
 * later Search pressed the old game's endpoint with the new game's league
 * ("Invalid query"). Rebuild this window for the imported game without
 * changing the user's global game profile.
 */
async function adoptImportedSearchGame(next, preferredLeague = '') {
  if ((next !== 'poe1' && next !== 'poe2') || next === state.game) return;
  if (state.live.active || state.live.visible) {
    try {
      await stopLive({ silent: true });
    } catch {
      /* switching still proceeds */
    }
  }
  state.meta = await window.nyxih.tradeSearchMeta({ game: next });
  state.game = next;
  state.league = '';
  state.filters = {};
  resetStatGroups();
  closeStatGroupMenu();
  suggestionsEl.hidden = true;
  state.itemKind = null;
  state.lastResult = null;
  state.lastUrl = null;
  state.lastListings = [];
  state.lastPayloadKey = '';
  state.lastSearchLabel = '';
  state.importedQuery = null;
  state.lastSearchPayload = null;
  state.sortKey = '';
  state.sortDir = -1;
  state.sortModKey = '';
  state.live = freshLiveState();
  state.liveHitIds.clear();
  if (queryNameEl) queryNameEl.value = '';
  if (itemSuggestionsEl) itemSuggestionsEl.hidden = true;
  clearSearchError();
  syncGameBranding();
  renderEmptyResults();
  const saved = await window.nyxih.getState();
  const settings = saved?.settings || {};
  state.league =
    preferredLeague ||
    settings.trade?.leagues?.[next] ||
    (settings.trade?.game === next ? settings.trade?.league : '') ||
    '';
  await loadLeagues(next);
  renderStats();
  enhanceSelects(document.querySelector('.search-fields'));
  syncSelects();
}

async function runImportedQuery(payload) {
  const queryBody =
    payload.queryBody && payload.queryBody.query
      ? payload.queryBody
      : payload.query
        ? { query: payload.query, sort: payload.sort || { price: 'asc' } }
        : null;
  if (!queryBody) {
    note('Nothing to open in Trade.');
    return;
  }
  if (
    (payload.game === 'poe1' || payload.game === 'poe2') &&
    payload.game !== state.game
  ) {
    await adoptImportedSearchGame(payload.game, payload.league || '');
  }
  if (searchOperationActive()) {
    // A second "Open in Trade" can arrive while the first import/search is
    // still running. Let the active operation settle instead of silently
    // dropping the new payload; only give up after a few seconds.
    const deadline = Date.now() + 6000;
    while (searchOperationActive() && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (searchOperationActive()) {
      note('Wait for the current search to finish.');
      return;
    }
  }
  startSearchActivity('import', activityLabel('import').text);
  renderSearchLoading('import');
  note('');
  try {
    if (state.live.active || state.live.visible) await stopLive({ silent: true });
    const leagueSelect = document.getElementById('query-league');
    if (payload.league) {
      if (![...leagueSelect.options].some((option) => option.value === payload.league)) {
        leagueSelect.append(new Option(payload.league, payload.league));
      }
      leagueSelect.value = payload.league;
      state.league = payload.league;
    }
    const statusOption = queryBody.query?.status?.option;
    const statusSelect = document.getElementById('query-status');
    if (statusOption && [...statusSelect.options].some((option) => option.value === statusOption)) {
      statusSelect.value = statusOption;
    }
    const result = await window.nyxih.tradeSearchRunImported({
      queryBody,
      league: payload.league || state.league,
      game: payload.game || state.game
    });
    if (!result?.ok) {
      const message = result?.message || 'Could not open that search.';
      stopSearchActivity('import');
      restoreResultsAfterFailure();
      showSearchError(message);
      note(message);
      return;
    }
    stopSearchActivity('import');
    // Show the imported query in the Trade Search UI (filters + selected stat
    // rows), not just execute it invisibly behind an empty sidebar. Price Check
    // passes its own labels so the rows read like the popup's stat list.
    const imported = window.NyxihSearchImport?.buildImportedState?.(queryBody, {
      meta: state.meta,
      statLabels: payload.statLabels || {},
      label: payload.label || ''
    });
    if (imported) {
      state.filters = imported.filters || {};
      normalizeLoadedStatGroups(imported);
      closeStatGroupMenu();
      suggestionsEl.hidden = true;
      state.openFilterGroups = new Set(['type_filters', ...(imported.openGroups || [])]);
      state.itemKind = imported.itemKind || null;
      queryNameEl.value = imported.queryName || '';
      const importedStatus = imported.status;
      const importedStatusSelect = document.getElementById('query-status');
      if (
        importedStatus &&
        importedStatusSelect &&
        [...importedStatusSelect.options].some((option) => option.value === importedStatus)
      ) {
        importedStatusSelect.value = importedStatus;
      }
      renderFilters();
      renderStats();
      syncSelects();
    }
    state.importedQuery = {
      queryBody,
      league: payload.league || result.league || state.league,
      game: payload.game || result.game || state.game,
      label: payload.label || ''
    };
    state.lastSearchLabel = payload.label || imported?.queryName || queryNameEl.value.trim() || state.league;
    state.lastPayloadKey = '';
    state.sortKey = '';
    state.sortDir = -1;
    state.sortModKey = '';
    renderResults(result);
    setLiveUi();
    note(payload.label ? `Opened in Trade: ${payload.label}` : 'Search opened from Price Check.');
  } catch (error) {
    const message = error?.message || 'Could not open that search.';
    stopSearchActivity('import');
    restoreResultsAfterFailure();
    showSearchError(message);
    note(message);
  } finally {
    stopSearchActivity('import');
    updateDirtyIndicator();
  }
}

function revealLiveListing(listing, watch = null) {
  if (!listing || !listing.id) return;
  const needsResult = !state.lastResult
    || (watch?.searchId && String(state.lastResult.id) !== String(watch.searchId));
  if (needsResult) {
    if (!watch?.game || !watch?.league || !watch?.searchId) {
      note('Run the search again to open live listings.');
      return;
    }
    state.lastResult = {
      id: watch.searchId,
      total: 1,
      idsTotal: 1,
      nextOffset: 1,
      url: null,
      league: watch.league,
      game: watch.game,
      listings: [listing],
      travelReady: listing.hideoutToken ? 1 : 0
    };
    state.lastSearchLabel = watch.label || '';
    state.liveHitIds.clear();
    state.sortKey = '';
    state.sortDir = -1;
    state.sortModKey = '';
    state.live = {
      ...state.live,
      active: true,
      visible: true,
      watchId: watch.id || state.live.watchId,
      game: watch.game,
      league: watch.league,
      searchId: watch.searchId,
      label: watch.label || '',
      status: 'searching',
      message: 'Live — watching for new listings'
    };
  } else if (!(state.lastResult.listings || []).some((entry) => String(entry.id) === String(listing.id))) {
    state.lastResult.listings = [listing, ...(state.lastResult.listings || [])];
    state.lastResult.total = (Number(state.lastResult.total) || 0) + 1;
  }
  state.liveHitIds.add(listing.id);
  // Pin the opened live listing at the top even if a sort had been active.
  state.sortKey = '';
  state.sortDir = -1;
  state.sortModKey = '';
  state.liveFocus = { id: listing.id, until: Date.now() + 3600 };
  if (liveFocusTimer) clearTimeout(liveFocusTimer);
  liveFocusTimer = setTimeout(() => {
    liveFocusTimer = null;
    if (state.liveFocus?.id !== listing.id) return;
    state.liveFocus = null;
    const card = resultsEl.querySelector(`[data-listing-id="${CSS.escape(String(listing.id))}"]`);
    card?.classList.remove('is-live-focus');
  }, 3700);
  renderResults();
  updateDirtyIndicator();
  setLiveUi();
  note('Opened live listing in Trade Search.');
}

async function handleTradeOpen(payload) {
  if (payload?.liveListing) {
    revealLiveListing(payload.liveListing, payload.liveWatch || null);
    return;
  }
  if (!payload) {
    await syncLiveFromBackend();
    return;
  }
  if (payload.queryBody || payload.query) {
    await runImportedQuery(payload);
    await syncLiveFromBackend();
    return;
  }
  // Fallback for callers that only know the item: open a base/unique search.
  if (payload.name || payload.type || payload.baseType) {
    state.itemKind = payload.rarity === 'unique' ? 'unique' : 'base';
    queryNameEl.value = payload.name || payload.type || payload.baseType;
    if (payload.league) {
      const select = document.getElementById('query-league');
      if ([...select.options].some((option) => option.value === payload.league)) {
        select.value = payload.league;
        state.league = payload.league;
      }
    }
    if (payload.status) document.getElementById('query-status').value = payload.status;
    await runSearch();
  }
  await syncLiveFromBackend();
}

const profileTracker = window.NyxihSearchGameProfile.createProfileTracker();
let pendingGameSwitch = null;
function gameDisplayName(game) {
  return game === 'poe2' ? 'Path of Exile 2' : 'Path of Exile 1';
}
function syncGameBranding() {
  const label = document.getElementById('search-game-label');
  if (label) label.textContent = gameDisplayName(state.game);
  document.title = `Nyxih — Trade Search (${gameDisplayName(state.game)})`;
}
async function switchSearchGame(next) {
  if (next !== 'poe1' && next !== 'poe2') return;
  if (next === state.game && searchInitialized) return;
  if (state.searchInitializing) {
    pendingGameSwitch = next;
    return;
  }
  searchInitialized = false;
  if (state.live.active || state.live.visible) {
    try {
      await stopLive({ silent: true });
    } catch {
      /* switching still proceeds */
    }
  }
  state.meta = null;
  state.game = next;
  state.league = '';
  state.filters = {};
  resetStatGroups();
  closeStatGroupMenu();
  suggestionsEl.hidden = true;
  state.itemKind = null;
  state.lastResult = null;
  state.lastUrl = null;
  state.lastListings = [];
  state.lastPayloadKey = '';
  state.lastSearchLabel = '';
  state.importedQuery = null;
  state.lastSearchPayload = null;
  state.sortKey = '';
  state.sortDir = -1;
  state.sortModKey = '';
  state.live = freshLiveState();
  state.liveHitIds.clear();
  if (queryNameEl) queryNameEl.value = '';
  if (itemSuggestionsEl) itemSuggestionsEl.hidden = true;
  clearSearchError();
  syncGameBranding();
  renderEmptyResults();
  await initializeSearch();
  note(`Switched to ${gameDisplayName(next)} trade.`);
}

let searchInitialized = false;
let pendingTradeOpen = null;
async function initializeSearch(payload = null) {
  if (searchInitialized) return;
  searchInitialized = true;
  state.searchInitializing = true;
  startSearchActivity('init', activityLabel('init').text);
  renderSearchLoading('init');
  note('');
  try {
    const requestedGame =
      payload?.game === 'poe1' || payload?.game === 'poe2' ? payload.game : null;
    const meta = await window.nyxih.tradeSearchMeta(requestedGame ? { game: requestedGame } : {});
    state.meta = meta;
    state.game = requestedGame || meta.game || 'poe2';
    syncGameBranding();
    const saved = await window.nyxih.getState();
    const settings = saved?.settings || {};
    profileTracker.observe(settings.gameProfile);
    // No saved choice yet -> loadLeagues picks the first (current challenge)
    // league instead of silently searching Standard.
    state.league =
      (requestedGame ? payload.league : '') ||
      settings.trade?.leagues?.[state.game] ||
      (settings.trade?.game === state.game ? settings.trade?.league : '') ||
      '';
    await loadLeagues(state.game);
    renderStats();
    enhanceSelects(document.querySelector('.search-fields'));
    syncSelects();
    try {
      setLoggedIn(await window.nyxih.tradeSearchLoginStatus({ game: state.game }));
    } catch {
      setLoggedIn(false);
    }
    await loadLiveSettings();
    setLiveUi();
    await syncLiveFromBackend();
    document.getElementById('add-stat-group').disabled = false;
    await refreshSaved();
    if (payload) await handleTradeOpen(payload);
  } catch (error) {
    searchInitialized = false;
    filtersGroupHost.innerHTML = `<p class="pane-empty">Could not load official filters: ${esc(error.message)}</p>`;
    stopSearchActivity('init');
    restoreResultsAfterFailure();
    showSearchError(`Could not load official filters: ${error.message}`);
  } finally {
    state.searchInitializing = false;
    stopSearchActivity('init');
    if (!state.lastResult && !activeSearchKey() && resultsEl.querySelector('.search-loading')) {
      renderEmptyResults();
    }
    updateDirtyIndicator();
    setLiveUi();
    if (searchInitialized && pendingGameSwitch && pendingGameSwitch !== state.game) {
      const queued = pendingGameSwitch;
      pendingGameSwitch = null;
      setTimeout(() => {
        void switchSearchGame(queued);
      }, 0);
    } else {
      pendingGameSwitch = null;
    }
    if (pendingTradeOpen) {
      const queuedOpen = pendingTradeOpen;
      pendingTradeOpen = null;
      setTimeout(() => {
        void handleTradeOpen(queuedOpen);
      }, 0);
    }
  }
}

if (window.nyxih.onTradeSearchOpen) {
  window.nyxih.onTradeSearchOpen((payload) => {
    if (!searchInitialized) {
      if (state.searchInitializing) pendingTradeOpen = payload;
      else initializeSearch(payload);
    } else if (state.searchInitializing) {
      // Initialization (or the first import) is still running; apply the
      // latest payload as soon as it settles instead of dropping it.
      pendingTradeOpen = payload;
    } else {
      handleTradeOpen(payload);
    }
  });
}
// A profile change (automatic game detection, or a manual switch in Settings)
// must move Trade Search to that game's site/league/items too — otherwise it
// keeps searching the old game's database and a PoE2 gem looks "not found".
if (window.nyxih.onState) {
  window.nyxih.onState((snapshot) => {
    const next = snapshot?.settings?.gameProfile;
    if (next !== 'poe1' && next !== 'poe2') return;
    // Broadcasts also fire for unrelated state (hotkeys, presence, timers).
    // Only a real change of the Settings profile may override an imported search.
    if (!profileTracker.observe(next)) return;
    if (next === state.game) return;
    if (!searchInitialized || state.searchInitializing) {
      pendingGameSwitch = next;
      return;
    }
    void switchSearchGame(next);
  });
}
