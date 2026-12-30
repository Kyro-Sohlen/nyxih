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
import { orbitAngleRadians } from './passive-tree-orbit.js';
import { applyPoe1ClusterJewels } from './poe1-cluster-jewels.js';
import './search-card.js';
import { gggListingDetailHtml } from './views/price.js';
import { pobItemPreviewListing } from './build-item-preview.js';
import { richTextToHtml } from './rich-text.js';
import { resolvePassiveTree } from './passive-tree-options.js';

const STORAGE_KEY = 'nyxih.pobBuilds.v1';
const SELECTED_KEY = 'nyxih.pobBuilds.selected';
const LAST_POB_KEY = 'nyxih.pobLibrary.lastSelected';
const BUILD_GAME_KEY = 'nyxih.pobBuilds.game';
const BUILD_GAME_LAST_KEY = 'nyxih.pobBuilds.lastByGame';
const HIDDEN_POB_KEY = 'nyxih.pobLibrary.hidden.v1';
// Mirrors BUILD_SOURCE_ACCESS in src/main/pob.js. Keep these sources'
// automatic fetches off until we have explicit permission to use the site.
const AUTOMATIC_SITE_IMPORT_DISABLED = new Set(['mobalytics', 'maxroll', 'poe.ninja']);
const MAX_BUILDS = 30;
const statsAutoRefreshTried = new Set();

function readHiddenPobBuildIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HIDDEN_POB_KEY) || '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string' && id) : []);
  } catch {
    return new Set();
  }
}

function persistHiddenPobBuildIds() {
  try {
    localStorage.setItem(HIDDEN_POB_KEY, JSON.stringify([...hiddenPobBuildIds]));
    return true;
  } catch {
    return false;
  }
}

const hiddenPobBuildIds = readHiddenPobBuildIds();

const STAT_FIELDS = [
  { key: 'Life', label: 'Life', tone: 'life' },
  { key: 'EnergyShield', label: 'Energy shield', tone: 'es' },
  { key: 'EffectiveHP', label: 'Effective HP', tone: 'life' },
  { key: 'Armour', label: 'Armour', zeroIsMissing: true },
  { key: 'Evasion', label: 'Evasion', zeroIsMissing: true },
  { key: 'Ward', label: 'Ward', zeroIsMissing: true },
  { key: 'Mana', label: 'Mana' },
  { key: 'Spirit', label: 'Spirit' },
  { key: 'Strength', label: 'Strength', zeroIsMissing: true },
  { key: 'Dexterity', label: 'Dexterity', zeroIsMissing: true },
  { key: 'Intelligence', label: 'Intelligence', zeroIsMissing: true },
  { key: 'PhysicalDamageReduction', label: 'Physical damage reduction', unit: '%', zeroIsMissing: true },
  { key: 'BlockChance', label: 'Block chance', unit: '%', zeroIsMissing: true },
  { key: 'SpellBlockChance', label: 'Spell block chance', unit: '%', zeroIsMissing: true },
  { key: 'SpellSuppressionChance', label: 'Spell suppression', unit: '%', zeroIsMissing: true },
  { key: 'DeflectChance', label: 'Deflect chance', unit: '%', zeroIsMissing: true },
  { key: 'EvadeChance', label: 'Evade chance', unit: '%', zeroIsMissing: true },
  { key: 'LifeRegen', label: 'Life regeneration', zeroIsMissing: true },
  { key: 'EnergyShieldRegen', label: 'Energy shield regeneration', zeroIsMissing: true },
  { key: 'ManaRegen', label: 'Mana regeneration', zeroIsMissing: true },
  { key: 'MaxHitPhysical', label: 'Max physical hit', zeroIsMissing: true },
  { key: 'MaxHitFire', label: 'Max fire hit', zeroIsMissing: true },
  { key: 'MaxHitCold', label: 'Max cold hit', zeroIsMissing: true },
  { key: 'MaxHitLightning', label: 'Max lightning hit', zeroIsMissing: true },
  { key: 'MaxHitChaos', label: 'Max chaos hit', zeroIsMissing: true },
  { key: 'TotalDPS', label: 'Total DPS', tone: 'dps' },
  { key: 'FullDPS', label: 'Full DPS', tone: 'dps' },
  { key: 'CombinedDPS', label: 'Combined DPS', tone: 'dps' },
  { key: 'CriticalStrikeChance', label: 'Critical strike chance', unit: '%', digits: 1, zeroIsMissing: true },
  { key: 'CriticalStrikeMultiplier', label: 'Critical strike multiplier', unit: '%', digits: 0, zeroIsMissing: true },
  { key: 'HitChance', label: 'Hit chance', unit: '%', zeroIsMissing: true },
  { key: 'AttackSpeed', label: 'Attack speed', digits: 2, zeroIsMissing: true },
  { key: 'MoveSpeed', label: 'Movement speed', unit: '%', digits: 1, zeroIsMissing: true },
  { key: 'FireResist', label: 'Fire res', unit: '%', tone: 'res' },
  { key: 'ColdResist', label: 'Cold res', unit: '%', tone: 'res' },
  { key: 'LightningResist', label: 'Lightning res', unit: '%', tone: 'res' },
  { key: 'ChaosResist', label: 'Chaos res', unit: '%', tone: 'res' },
  { key: 'EnduranceCharges', label: 'Endurance charges', zeroIsMissing: true },
  { key: 'EnduranceChargesMax', label: 'Max endurance charges', zeroIsMissing: true },
  { key: 'FrenzyCharges', label: 'Frenzy charges', zeroIsMissing: true },
  { key: 'FrenzyChargesMax', label: 'Max frenzy charges', zeroIsMissing: true },
  { key: 'PowerCharges', label: 'Power charges', zeroIsMissing: true },
  { key: 'PowerChargesMax', label: 'Max power charges', zeroIsMissing: true }
];
const STAT_BY_KEY = new Map(STAT_FIELDS.map((field) => [field.key, field]));
const STAT_ALIASES = {
  Strength: ['Str'],
  Dexterity: ['Dex'],
  Intelligence: ['Int'],
  MaxHitPhysical: ['MaxHitPhys'],
  AttackSpeed: ['Speed'],
  CriticalStrikeChance: ['CritChance'],
  CriticalStrikeMultiplier: ['CritMultiplier'],
  SpellSuppressionChance: ['SuppressionChance']
};
const STAT_SECTIONS = [
  {
    title: 'Defences',
    keys: ['Life', 'EnergyShield', 'EffectiveHP', 'Armour', 'Evasion', 'Ward', 'Mana', 'Spirit', 'PhysicalDamageReduction', 'BlockChance', 'SpellBlockChance', 'SpellSuppressionChance', 'DeflectChance', 'EvadeChance', 'LifeRegen', 'EnergyShieldRegen', 'ManaRegen']
  },
  { title: 'Maximum hit', keys: ['MaxHitPhysical', 'MaxHitFire', 'MaxHitCold', 'MaxHitLightning', 'MaxHitChaos'] },
  { title: 'Attributes', keys: ['Strength', 'Dexterity', 'Intelligence'] },
  { title: 'Damage', keys: ['TotalDPS', 'FullDPS', 'CombinedDPS', 'CriticalStrikeChance', 'CriticalStrikeMultiplier', 'HitChance', 'AttackSpeed'] },
  { title: 'Resistances', keys: ['FireResist', 'ColdResist', 'LightningResist', 'ChaosResist'] },
  { title: 'Charges & movement', keys: ['EnduranceCharges', 'EnduranceChargesMax', 'FrenzyCharges', 'FrenzyChargesMax', 'PowerCharges', 'PowerChargesMax', 'MoveSpeed'] }
];

const state = {
  builds: [],
  selectedId: null,
  buildGame: (() => {
    try {
      const stored = localStorage.getItem(BUILD_GAME_KEY);
      return stored === 'poe1' || stored === 'poe2' ? stored : '';
    } catch {
      return '';
    }
  })(),
  tab: 'items',
  renamingId: null,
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
  pobLoadingId: null,
  treeSearch: '',
  treeHoverSimilar: (() => {
    try {
      return window.localStorage?.getItem('nyxih.builds.treeHoverSimilar') !== '0';
    } catch {
      return true;
    }
  })()
};

const artIconCache = new Map();
const artIconPending = new Set();
const itemMetadataRefreshPending = new Set();
const itemMetadataRefreshTried = new Set();
const ITEM_METADATA_VERSION = 3;
const gemInfoCache = new Map();
const gemInfoPending = new Map();
const treeDataCache = new Map();
const treeDataPending = new Map();
const treeArtManifests = new Map();
const treeArtManifestPending = new Map();
const treeArtFailedGames = new Set();
const treeWorldCaches = new Map();
const treeTintedSpriteCache = new WeakMap();
// A full-tree bitmap at 32M pixels costs ~128 MB and makes normal panning a
// single GPU-backed drawImage instead of redrawing thousands of nodes.
const TREE_WORLD_PIXEL_BUDGET = 32_000_000;
let treeArtReadyKey = '';
const treeArtLoading = new Set();
const treeImageCache = new Map();
const treeImagePromises = new Map();
let treeRuntime = null;
let treeDrag = null;
let treeArtRefreshTimer = null;
const treeView = { k: 1, tx: 0, ty: 0, buildId: null };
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
  if (!state.buildGame && !readLastPobSelection()) {
    const selected = state.builds.find((build) => build.id === state.selectedId);
    if (selected) state.buildGame = buildGameOf(selected);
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
  const build = state.pobCurrent || state.builds.find((entry) => entry.id === state.selectedId) || null;
  if (build && state.buildGame && buildGameOf(build) !== state.buildGame) return null;
  return build;
}

function buildGameOf(build) {
  return (build?.data?.game || build?.game) === 'poe1' ? 'poe1' : 'poe2';
}

function rememberBuildGame(game) {
  if (game !== 'poe1' && game !== 'poe2') return;
  state.buildGame = game;
  try {
    localStorage.setItem(BUILD_GAME_KEY, game);
  } catch {
    /* preference is optional */
  }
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
  // We only import already-calculated builds; this is not an export/share
  // action. Keep the label generic so future web snapshot sources (for
  // example poe.ninja) use the same affordance.
  return url ? 'Import from web' : '';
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

function mobalyticsItemForSlot(data, slotName) {
  const set = currentItemSet(data);
  const index = set ? data.itemSets.indexOf(set) : -1;
  return index >= 0 ? data.mobalyticsEquipment?.[index]?.[slotName] || null : null;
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

function formatStat(value, unit, digits = 0) {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  let formatted;
  try {
    formatted = new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(numeric);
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
      Number.isFinite(Number(stats[field.key])) &&
      !(field.zeroIsMissing && Number(stats[field.key]) === 0)
  );
  if (!present.length) {
    return '<div class="pb-stat-note">This PoB export does not include cached sidebar stats.</div>';
  }
  return `<div class="pb-stats" aria-label="Cached Path of Building sidebar stats">
    ${present
      .map(
        (field) => `<div class="pb-stat${field.tone ? ` is-${field.tone}` : ''}">
          <span class="pb-stat-label">${esc(field.label)}</span>
          <span class="pb-stat-value">${esc(formatStat(stats[field.key], field.unit, field.digits || 0))}</span>
        </div>`
      )
      .join('')}
  </div>`;
}

function selectFieldHtml({ label, fieldClass = '', extraClass = '', attribute = '', options = '', selectedText = '', disabled = false, selectId = '' }) {
  return `<div class="pb-select-field ${fieldClass}">
    <span>${esc(label)}</span>
    <div class="pb-select-control${extraClass ? ` ${extraClass}` : ''}">
      <select class="pb-select pb-select-native"${selectId ? ` id="${esc(selectId)}"` : ''}${attribute ? ` ${attribute}` : ''}${disabled ? ' disabled' : ''} aria-label="${esc(label)}">${options}</select>
      <button class="pb-select-trigger" type="button" data-open-native-select aria-haspopup="listbox" aria-label="Open ${esc(label)} options"${disabled ? ' disabled' : ''}>
        <span class="pb-select-value">${esc(selectedText)}</span>
        <span class="pb-select-chevron" aria-hidden="true">▾</span>
      </button>
    </div>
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
  const selected = items.find((item) => item.id === selectedId);
  return selectFieldHtml({
    label,
    fieldClass: attribute === 'data-common-preset' ? 'is-preset' : 'is-small',
    attribute,
    options: options.join(''),
    selectedText: selected ? selected.title : placeholder || items[0]?.title || '',
    disabled
  });
}

function commonSelectHtml(titles, selectedTitle) {
  const options = [`<option value=""${selectedTitle ? '' : ' selected'}>${selectedTitle ? 'Custom combination' : 'Choose a preset'}</option>`];
  for (const title of titles) {
    options.push(`<option value="${esc(title)}"${title === selectedTitle ? ' selected' : ''}>${esc(title)}</option>`);
  }
  return selectFieldHtml({
    label: 'Preset',
    fieldClass: 'is-preset',
    attribute: 'data-common-preset',
    options: options.join(''),
    selectedText: selectedTitle || 'Choose a preset'
  });
}

function renderPresets(data, build = selectedBuild()) {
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
  const isTree = state.tab === 'tree';
  const canUpdate = Boolean(
    build &&
      ((build.rawInput && /^https?:\/\//i.test(build.rawInput)) ||
        (build.source === 'pob-file' && build.pobBuildId))
  );
  const treeTools = isTree
    ? `<button class="pb-btn pb-tree-update" type="button" data-update-build title="${canUpdate ? 'Fetch the latest version from the original source' : 'This build has no website source to update from'}"${canUpdate ? '' : ' disabled'}>Update build from Source</button>
      <div class="pb-select-field is-small pb-tree-search-field">
        <span>Search</span>
        <label class="pb-tree-search-wrap" for="pb-tree-search">
          <span class="pb-tree-search-icon" aria-hidden="true">⌕</span>
          <input id="pb-tree-search" type="search" autocomplete="off" spellcheck="false"
            value="${esc(state.treeSearch)}" placeholder="Search node names or effects" aria-label="Search passive nodes" />
        </label>
      </div>`
    : '';
  return `<section class="pb-presets${isTree ? ' is-tree' : ''}" aria-label="Build presets">
    ${common.length ? commonSelectHtml(common, selectedCommon) : ''}
    ${selectHtml('Items', 'data-item-set', items, state.itemSetId, items.length <= 1)}
    ${selectHtml('Tree', 'data-tree-spec', trees, state.treeSpecId, trees.length <= 1)}
    ${selectHtml('Skills', 'data-skill-set', skills, state.skillSetId, skills.length <= 1)}
    ${treeTools}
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
  const localBuild = state.builds.some((entry) => entry.id === build.id);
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
  if (localBuild && state.renamingId === build.id) {
    return `<header class="pb-build-head pb-build-meta">
      <div class="pb-build-head-main">
        <div class="pb-build-sub">
          <span class="pb-pill${data.game === 'poe2' ? ' is-poe2' : ''}">${esc(gameLabel(data.game))}</span>
          <span>${esc(cls)}${esc(ascend)}</span>
          ${level ? `<span>${esc(level)}</span>` : ''}
        </div>
      </div>
      <div class="pb-head-actions pb-build-rename-row">
        <input class="pb-build-name-input" id="pb-build-name-input" type="text" maxlength="80" value="${esc(build.name)}" aria-label="Build name" autocomplete="off" spellcheck="false" />
        <button class="pb-btn pb-btn-accent" type="button" data-save-build-name="${esc(build.id)}">Save</button>
        <button class="pb-btn" type="button" data-cancel-build-rename>Cancel</button>
      </div>
    </header>`;
  }
  if (localBuild) {
    sourceButtons.push(
      `<button class="pb-btn" type="button" data-rename-build="${esc(build.id)}" title="Rename this build">Rename</button>`,
      `<button class="pb-btn pb-btn-danger" type="button" data-remove-build="${esc(build.id)}" title="Remove this build">Remove</button>`
    );
  } else if (build.source === 'pob-file' && build.pobBuildId) {
    sourceButtons.push(
      `<button class="pb-btn pb-btn-danger" type="button" data-remove-build="${esc(build.pobBuildId)}" title="Remove this saved build from Nyxih">Remove</button>`
    );
  }
  return `<header class="pb-build-head pb-build-meta">
    <div class="pb-build-head-main">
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
  const currentGame = state.buildGame || 'poe2';
  const builds = (Array.isArray(state.pobBuilds) ? state.pobBuilds : [])
    .filter((build) => buildGameOf(build) === currentGame);
  const groups = [];
  let selectedLabel = '';
  for (const source of sources) {
    const entries = builds.filter((build) => build.sourceId === source.id);
    if (!entries.length) continue;
    groups.push(
      `<optgroup label="${esc(source.label)}">${entries
        .map((build) => {
          const value = `pob:${build.id}`;
          const selected = state.pobCurrent?.pobBuildId === build.id;
          if (selected) selectedLabel = build.label;
          return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(build.label)}</option>`;
        })
        .join('')}</optgroup>`
    );
  }
  const localBuilds = state.builds.filter((build) => buildGameOf(build) === currentGame);
  if (localBuilds.length) {
    groups.push(
      `<optgroup label="Imported into Nyxih">${localBuilds
        .map((build) => {
          const value = `local:${build.id}`;
          const selected = !state.pobCurrent && state.selectedId === build.id;
          if (selected) selectedLabel = build.name;
          return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(build.name)}</option>`;
        })
        .join('')}</optgroup>`
    );
  }
  const options = groups.length
    ? groups.join('')
    : '<option value="">No saved Path of Building builds found</option>';
  if (!selectedLabel) selectedLabel = groups.length ? 'Choose a build' : 'No saved Path of Building builds found';
  return `<section class="pb-pobbar" aria-label="${esc(gameLabel(currentGame))} build chooser">
    <div class="pb-game-switch" role="tablist" aria-label="Build library game">
      <button type="button" role="tab" data-build-game="poe1" aria-selected="${currentGame === 'poe1'}" class="${currentGame === 'poe1' ? 'is-active' : ''}">PoE 1</button>
      <button type="button" role="tab" data-build-game="poe2" aria-selected="${currentGame === 'poe2'}" class="${currentGame === 'poe2' ? 'is-active' : ''}">PoE 2</button>
    </div>
    <div class="pb-pob-picker pb-select-control">
      <select class="pb-select pb-pob-select pb-select-native" id="pb-pob-select" aria-label="Build picker"${
        groups.length ? '' : ' disabled'
      }>${options}</select>
      <button class="pb-select-trigger" type="button" data-open-native-select aria-haspopup="listbox" aria-label="Open build picker options"${
        groups.length ? '' : ' disabled'
      }>
        <span class="pb-select-value">${esc(selectedLabel)}</span>
        <span class="pb-select-chevron" aria-hidden="true">▾</span>
      </button>
    </div>
    <button class="pb-btn" type="button" data-pob-refresh title="Refresh the selected build from its source, or rescan Path of Building folders">Refresh</button>
    <button class="pb-btn" type="button" data-pob-locate title="Choose the Path of Building Builds folder">Locate PoB ${currentGame === 'poe1' ? '1' : '2'} Folder</button>
    <button class="pb-btn" type="button" data-pob-auto title="Find the default Path of Building build folders again">Auto-detect</button>
    <span class="pb-pob-hint" title="Build folders for this game">${currentGame === 'poe1' ? 'Path of Building · PoE 1 builds only' : 'Path of Building (PoE2) · PoE 2 builds only'}</span>
    <button class="pb-btn pb-btn-accent" id="pb-import-open" type="button" data-open-import title="Import a Path of Building code or supported share link">Import build</button>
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
  const note = active
    ? ''
    : '<div class="pb-side-note">Cached stats belong to the exporter\'s active preset. Switching a set here does not recalculate them.</div>';
  const stats = data.build?.stats || {};
  const sections = [];
  for (const section of STAT_SECTIONS) {
    const rows = [];
    for (const key of section.keys) {
      const field = STAT_BY_KEY.get(key);
      if (!field) continue;
      let value = key === 'EffectiveHP' ? stats.EffectiveHP ?? stats.TotalEHP : stats[key];
      if (value === undefined || value === null) {
        for (const alias of STAT_ALIASES[key] || []) {
          if (stats[alias] !== undefined && stats[alias] !== null) { value = stats[alias]; break; }
        }
      }
      if (value === undefined || value === null || !Number.isFinite(Number(value))) continue;
      if (field.zeroIsMissing && Number(value) === 0) continue;
      rows.push(`<div class="pb-side-stat${field.tone ? ` is-${field.tone}` : ''}">
        <span class="pb-side-stat-label">${esc(field.label)}</span>
        <span class="pb-side-stat-value">${esc(formatStat(value, field.unit, field.digits || 0))}</span>
      </div>`);
    }
    if (!rows.length) continue;
    sections.push(
      `<section class="pb-stat-section"><h3>${esc(section.title)}</h3>${rows.join('')}</section>`
    );
  }
  host.innerHTML = sections.length
    ? `${note}${sections.join('')}`
    : `${note}<div class="pb-side-note">This export does not include cached stats.</div>`;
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
  // SolvedExile stores charms before flasks in its slot list. The game UI
  // always shows the flask belt first (Flask 1/2) and then charms (Charm
  // 1..N); sort by slot kind/number so potions and charms never swap places.
  flasksAndCharms.sort((a, b) => {
    const rank = (entry) => {
      const key = String(entry.slotName || '').toLowerCase();
      const kind = /flask|potion/i.test(key) ? 0 : /charm/i.test(key) ? 1 : 2;
      const number = Number((key.match(/\d+/) || [0])[0]) || 0;
      return kind * 100 + number;
    };
    return rank(a) - rank(b);
  });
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
    if (state.tab !== 'items' && !artIconPending.size) artIconCache.clear();
    // Icon keys are global (game + rarity + name/base). A previous build's
    // in-flight response can still be the one that fills the current build's
    // cache after a quick selection/import, so redraw the current window rather
    // than tying the redraw to this particular data object.
    if (changed && state.tab === 'items' && selectedBuild()) renderMain();
  }
}

async function hydrateMobalyticsEquipment(build) {
  const data = build?.data;
  const nativePlannerBuild = /^Imported from Mobalytics Build Planner\b/m.test(String(data?.notes || ''));
  const metadataCurrent = data?.itemMetadataVersion === ITEM_METADATA_VERSION && data.mobalyticsEquipment;
  if (!data || metadataCurrent || build.source !== 'mobalytics' || !nativePlannerBuild || AUTOMATIC_SITE_IMPORT_DISABLED.has(build.source)) return;
  if (itemMetadataRefreshPending.has(build.id) || itemMetadataRefreshTried.has(build.id)) return;
  const url = String(build.rawInput || build.url || '');
  if (!/^https?:\/\//i.test(url)) return;
  itemMetadataRefreshPending.add(build.id);
  itemMetadataRefreshTried.add(build.id);
  try {
    // A metadata-only patch can miss new source fields. Use the same complete
    // decode+parse path as manual refresh/import so the build is replaced as a whole.
    await updateBuildFromSource(null, { silent: true });
  } finally {
    itemMetadataRefreshPending.delete(build.id);
  }
}

async function hydrateMaxrollItems(build) {
  const data = build?.data;
  const plannerBuild = /^Imported from the Maxroll PoE2 Planner\b/m.test(String(data?.notes || ''));
  const metadataCurrent = data?.itemMetadataVersion === ITEM_METADATA_VERSION && data.mobalyticsEquipment;
  if (!data || metadataCurrent || build.source !== 'maxroll' || !plannerBuild || AUTOMATIC_SITE_IMPORT_DISABLED.has(build.source)) return;
  if (itemMetadataRefreshPending.has(build.id) || itemMetadataRefreshTried.has(build.id)) return;
  const url = String(build.rawInput || build.url || '');
  if (!/^https?:\/\//i.test(url)) return;
  itemMetadataRefreshPending.add(build.id);
  itemMetadataRefreshTried.add(build.id);
  try {
    // Full source re-import: refresh the tree, skills, items and their metadata
    // together, just like clicking Update / Refresh.
    await updateBuildFromSource(null, { silent: true });
  } finally {
    itemMetadataRefreshPending.delete(build.id);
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

function gemDetailsFor(gem, game) {
  const cache = gemInfoCache.get(game);
  if (!cache) return null;
  const key = String(gem?.name || '').toLowerCase();
  return (
    cache.byId.get(String(gem?.gemId || '')) ||
    cache.byName.get(`${key}|${gem?.support ? 'support' : 'active'}`) ||
    cache.byName.get(key) ||
    null
  );
}

function hydrateGemInfo(build) {
  const game = build?.data?.game === 'poe1' ? 'poe1' : 'poe2';
  if (gemInfoCache.has(game) || gemInfoPending.has(game)) return;
  const task = (async () => {
    try {
      const result = await window.nyxih?.pobGemInfo?.({ game });
      const entries = result?.ok && result.gems ? Object.entries(result.gems) : [];
      const byId = new Map(entries);
      const byName = new Map();
      for (const entry of byId.values()) {
        const key = String(entry?.name || '').toLowerCase();
        if (!key) continue;
        byName.set(key, entry);
        byName.set(`${key}|${entry.type === 'support' ? 'support' : 'active'}`, entry);
      }
      gemInfoCache.set(game, { byId, byName });
    } catch {
      gemInfoCache.set(game, { byId: new Map(), byName: new Map() });
    } finally {
      gemInfoPending.delete(game);
      if (selectedBuild()?.data?.game === game && state.tab === 'items') renderMain();
      else if (state.tab !== 'items' && !gemInfoPending.size) gemInfoCache.clear();
    }
  })();
  gemInfoPending.set(game, task);
}

function gemIconHtml(gem, info) {
  if (info?.icon) {
    return `<img class="pb-skill-gem-icon" src="${esc(info.icon)}" alt="" draggable="false" loading="lazy" decoding="async" />`;
  }
  return `<span class="pb-skill-gem-icon pb-skill-gem-fallback" aria-hidden="true">${esc(
    String(gem.name || '?').trim().charAt(0) || '?'
  )}</span>`;
}

function shortUncutText(text) {
  const level = /Level\s+(\d+)/i.exec(String(text || ''));
  return level ? `Uncut Support Gem · Lv ${level[1]}+` : '';
}

function renderGems(data) {
  const set = currentSkillSet(data);
  const groups = set?.groups || [];
  if (!groups.length) return '<div class="pb-empty-note">This skill preset has no gems.</div>';
  const game = data.game === 'poe1' ? 'poe1' : 'poe2';
  const totalDps = Number(data.build?.stats?.TotalDPS) || 0;
  return `<div class="pb-skill-grid">${groups
    .map((group, groupIndex) => {
      const main =
        set.id === data.activeSkillSetId &&
        Number(data.build?.mainSocketGroup) === groupIndex + 1;
      const hasHead = (main && totalDps > 0) || !group.enabled;
      return `<section class="pb-gem-group pb-skill-card${group.enabled ? '' : ' is-disabled'}${main ? ' is-main' : ''}" data-gem-group="${groupIndex}" aria-label="${esc(group.label || `Skill group ${groupIndex + 1}`)}">
        ${hasHead ? `<div class="pb-gem-group-head pb-skill-card-head">
          ${main && totalDps > 0 ? `<span class="pb-skill-dps"><span class="pb-skill-star" aria-hidden="true">★</span> ${esc(totalDps.toLocaleString('en-US'))} DPS</span>` : ''}
          ${group.enabled ? '' : '<span class="pb-badge is-warn">Disabled</span>'}
        </div>` : ''}
        <div class="pb-gem-list pb-skill-gem-list">
          ${group.gems
            .map((gem, gemIndex) => {
              const key = `${groupIndex}:${gemIndex}`;
              const info = gemDetailsFor(gem, game);
              const color = ['str', 'dex', 'int', 'white'].includes(info?.color) ? info.color : 'white';
              const off = !(gem.enabled && group.enabled);
              return `<div class="pb-gem-row pb-skill-gem${gem.support ? ' is-support' : ' is-active'}${off ? ' is-off' : ''} gem-color-${color}"
                data-gem-key="${key}" data-gem-group="${groupIndex}" data-gem-index="${gemIndex}" tabindex="0">
                ${gemIconHtml(gem, info)}
                <span class="pb-skill-gem-copy">
                  <span class="pb-gem-name">${esc(gem.name)}</span>
                  ${gem.support && info?.uncutText ? `<span class="pb-skill-uncut">${esc(shortUncutText(info.uncutText))}</span>` : ''}
                </span>
                ${gem.count > 1 ? `<span class="pb-skill-count">${gem.count}×</span>` : ''}
                ${gem.corrupted ? '<span class="pb-badge is-warn">Corrupted</span>' : ''}
              </div>`;
            })
            .join('')}
        </div>
      </section>`;
    })
    .join('')}</div>`;
}

const TREE_KIND_LABELS = [
  'Passive',
  'Notable',
  'Keystone',
  'Mastery',
  'Jewel Socket',
  'Ascendancy Start',
  'Attribute'
];
// Radii are in SVG viewBox units (the map is 1000 units wide). They are kept
// small enough that dense orbits do not overlap at the fitted zoom; the whole
// viewport group scales together when zooming, so dots grow/shrink with it.
const TREE_NODE_RADIUS = [0.58, 1.1, 2.15, 1.2, 1.1, 1.8, 0.62, 2.2];
const TREE_KIND_NAMES = [
  'small',
  'notable',
  'keystone',
  'mastery',
  'jewel',
  'ascendancy-start',
  'attribute',
  'class-start'
];

// Path of Building 2's colorCodes.WEAPONSET1/2/3. Normal allocated passives
// keep the gold treatment; weapon-set-only allocations use these set colours.
const TREE_WEAPON_SET_COLORS = { 1: '#DD0022', 2: '#33FF77', 3: '#40A0FF' };
const TREE_WEAPON_SET_LABELS = { 1: 'Weapon Set I', 2: 'Weapon Set II', 3: 'Weapon Set III' };

function treeWeaponSetModes(spec) {
  const modes = new Map();
  for (const [key, ids] of Object.entries(spec?.weaponSetNodeIds || {})) {
    const mode = Number(key);
    if (!TREE_WEAPON_SET_COLORS[mode] || !Array.isArray(ids)) continue;
    for (const id of ids) modes.set(Number(id), mode);
  }
  return modes;
}

function treeWeaponSetLegendHtml(modes) {
  const used = [...new Set(modes.values())]
    .filter((mode) => TREE_WEAPON_SET_COLORS[mode])
    .sort((left, right) => left - right);
  return used
    .map(
      (mode) =>
        `<span><i class="pb-tree-legend-dot kind-weapon-set-${mode}"></i>${TREE_WEAPON_SET_LABELS[mode]}</span>`
    )
    .join('');
}

function hydrateTreeData(build, treeVersion = String(currentTreeSpec(build?.data || {})?.treeVersion || '')) {
  const game = build?.data?.game === 'poe1' ? 'poe1' : 'poe2';
  const version = String(treeVersion || '');
  const cacheKey = treeDataCacheKey(game, version);
  if (treeDataCache.has(cacheKey) || treeDataPending.has(cacheKey)) return;
  const task = (async () => {
    try {
      const result = await window.nyxih?.pobPassiveTree?.({ game, version });
      treeDataCache.set(cacheKey, result?.ok && Array.isArray(result.nodes) ? result : null);
    } catch {
      treeDataCache.set(cacheKey, null);
    } finally {
      treeDataPending.delete(cacheKey);
      const active = selectedBuild();
      const spec = currentTreeSpec(active?.data || {});
      if (active && treeDataKeyFor(active) === cacheKey && state.tab === 'tree') {
        if (spec && byId('pb-tree-art') && treeRuntime?.mode === 'art' && treeRuntime.canvas?.isConnected) {
          if (!applyTreeSpecInPlace(active, spec)) renderMain();
        } else {
          renderMain();
        }
      } else if (state.tab !== 'tree') releaseTreeArtMemory();
    }
  })();
  treeDataPending.set(cacheKey, task);
}

function treeDataCacheKey(game, version) {
  const safeVersion = String(version || '').replace(/[^a-zA-Z0-9_]/g, '');
  return safeVersion ? `${game}:${safeVersion}` : game;
}

function treeDataKeyFor(build) {
  const game = build?.data?.game === 'poe1' ? 'poe1' : 'poe2';
  return treeDataCacheKey(game, currentTreeSpec(build?.data || {})?.treeVersion || '');
}

function treeSummaryHtml(build, spec) {
  const data = build.data;
  const cls = data.build?.className || 'Unknown class';
  const ascend =
    data.build?.ascendClassName && data.build.ascendClassName !== 'None'
      ? ` · ${data.build.ascendClassName}`
      : '';
  return `<article class="pb-tree-card pb-tree-summary">
      <h3>${esc(spec.title)}</h3>
      <p>${esc(cls)}${esc(ascend)} · ${esc(gameLabel(data.game))}</p>
      <div class="pb-tree-count"><strong>${spec.nodeCount}</strong><span>allocated nodes</span></div>
      <div class="pb-tree-facts">
        ${spec.masteryCount ? `<span>${spec.masteryCount} mastery${spec.masteryCount === 1 ? '' : ' selections'}</span>` : ''}
        ${spec.treeVersion ? `<span>Tree ${esc(spec.treeVersion)}</span>` : ''}
      </div>
    </article>`;
}

function renderTreeDotsView(build) {
  const data = build.data;
  const spec = currentTreeSpec(data);
  if (!spec) return '<div class="pb-empty-note">This build has no passive tree spec.</div>';
  const game = data.game === 'poe1' ? 'poe1' : 'poe2';
  const cacheKey = treeDataCacheKey(game, spec.treeVersion);
  if (!treeDataCache.has(cacheKey)) {
    void hydrateTreeData(build);
    return '<div class="pb-tree-loading">Loading passive node map…</div>';
  }
  const cachedTree = treeDataCache.get(cacheKey);
  if (!cachedTree) return '<div class="pb-empty-note">The passive node map for this game is unavailable.</div>';
  const tree = resolvePassiveTree(cachedTree, build, spec);

  const bounds = tree.bounds || { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanY = Math.max(1, bounds.maxY - bounds.minY);
  const width = 1000;
  // One uniform scale for both axes preserves the official geometry exactly.
  const scale = (width - 40) / spanX;
  const height = Math.ceil(spanY * scale + 40);
  const mapX = (x) => Number((20 + (x - bounds.minX) * scale).toFixed(2));
  const mapY = (y) => Number((20 + (y - bounds.minY) * scale).toFixed(2));
  const nodeByHash = new Map();
  const nodePoints = tree.nodes.map((node, index) => {
    nodeByHash.set(Number(node[0]), index);
    return [mapX(node[1]), mapY(node[2])];
  });
  const allocated = new Set((spec.nodeIds || []).map(Number));
  const weaponSetModes = treeWeaponSetModes(spec);
  let allEdges = '';
  let allocatedEdges = '';
  const weaponSetEdges = new Map();
  const edgeSegment = (fromIndex, toIndex) => {
    const fromNode = tree.nodes[fromIndex];
    const toNode = tree.nodes[toIndex];
    const fromPoint = nodePoints[fromIndex];
    const toPoint = nodePoints[toIndex];
    // Same group + same orbit: GGG draws an arc along that orbit, not a chord.
    // Orbit indexes 0-based; positions use the official non-uniform 16/40 lists.
    if (
      fromNode[8] === toNode[8] &&
      fromNode[9] === toNode[9] &&
      Number.isFinite(Number(fromNode[8])) &&
      Number.isFinite(Number(fromNode[9]))
    ) {
      const perOrbit = Number(tree.skillsPerOrbit?.[fromNode[9]]);
      const orbitRadius = Number(tree.orbitRadii?.[fromNode[9]]);
      const group = tree.groups?.[fromNode[8]];
      if (perOrbit > 0 && orbitRadius > 0 && group) {
        let delta = orbitAngleRadians(perOrbit, toNode[10]) - orbitAngleRadians(perOrbit, fromNode[10]);
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        if (Math.abs(delta) > 0.00001) {
          const radius = (orbitRadius * scale).toFixed(3);
          const sweep = delta > 0 ? 1 : 0;
          return `M${fromPoint[0]} ${fromPoint[1]}A${radius} ${radius} 0 0 ${sweep} ${toPoint[0]} ${toPoint[1]}`;
        }
      }
    }
    return `M${fromPoint[0]} ${fromPoint[1]}L${toPoint[0]} ${toPoint[1]}`;
  };
  for (const [from, to] of tree.edges || []) {
    const fromIndex = nodeByHash.get(Number(from));
    const toIndex = nodeByHash.get(Number(to));
    if (fromIndex === undefined || toIndex === undefined) continue;
    const segment = edgeSegment(fromIndex, toIndex);
    allEdges += segment;
    if (allocated.has(Number(from)) && allocated.has(Number(to))) {
      // A connected weapon-set branch takes that set's connector colour.
      // Only a fully normal path keeps the gold connector treatment.
      const mode = weaponSetModes.get(Number(from)) || weaponSetModes.get(Number(to)) || 0;
      if (mode) weaponSetEdges.set(mode, (weaponSetEdges.get(mode) || '') + segment);
      else allocatedEdges += segment;
    }
  }
  const circles = tree.nodes
    .map((node, index) => {
      const kind = Math.max(0, Math.min(TREE_KIND_NAMES.length - 1, Number(node[3]) || 0));
      const point = nodePoints[index];
      const weaponSetMode = allocated.has(Number(node[0])) ? weaponSetModes.get(Number(node[0])) || 0 : 0;
      const allocatedClass = allocated.has(Number(node[0])) ? ' is-allocated' : '';
      const weaponSetClass = weaponSetMode ? ` is-weapon-set-${weaponSetMode}` : '';
      const ascendClass = node[6] ? ' is-ascendancy' : '';
      return `<circle class="pb-tree-node kind-${TREE_KIND_NAMES[kind]}${allocatedClass}${weaponSetClass}${ascendClass}" cx="${point[0]}" cy="${point[1]}" r="${TREE_NODE_RADIUS[kind]}" data-tree-index="${index}" />`;
    })
    .join('');
  const zoomLabel = Math.round((treeView.buildId === build.id ? treeView.k : 1) * 100);
  return `<div class="pb-tree-view">
    <div class="pb-tree-top">
      <div class="pb-tree-controls">
        <div class="pb-tree-control-row">
          <span class="pb-tree-match-count" id="pb-tree-match-count" aria-live="polite"></span>
          <div class="pb-tree-zoom-controls" role="group" aria-label="Tree zoom">
            <button type="button" id="pb-tree-zoom-out" title="Zoom out" aria-label="Zoom out">−</button>
            <span class="pb-tree-zoom-label" id="pb-tree-zoom-label">${zoomLabel}%</span>
            <button type="button" id="pb-tree-zoom-in" title="Zoom in" aria-label="Zoom in">+</button>
            <button type="button" id="pb-tree-zoom-reset" title="Reset zoom">Reset</button>
          </div>
          <label class="pb-tree-similar-toggle">
            <input id="pb-tree-hover-similar" type="checkbox"${state.treeHoverSimilar ? ' checked' : ''} />
            <span>Highlight similar on hover</span>
          </label>
        </div>
      </div>
    </div>
    <div class="pb-tree-frame" id="pb-tree-frame" style="aspect-ratio: ${width} / ${height}">
      <svg class="pb-tree-svg" id="pb-tree-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Passive skill tree node map">
        <g id="pb-tree-viewport">
          <path class="pb-tree-edges" d="${allEdges}" />
          ${allocatedEdges ? `<path class="pb-tree-edges is-allocated" d="${allocatedEdges}" />` : ''}
          ${[...weaponSetEdges.entries()]
            .sort(([left], [right]) => left - right)
            .map(
              ([mode, path]) =>
                `<path class="pb-tree-edges is-allocated is-weapon-set-${mode}" data-weapon-set="${mode}" d="${path}" />`
            )
            .join('')}
          <g class="pb-tree-nodes">${circles}</g>
        </g>
      </svg>
    </div>
    <div class="pb-tree-legend">
      <span><i class="pb-tree-legend-dot kind-small"></i>Small</span>
      <span><i class="pb-tree-legend-dot kind-notable"></i>Notable</span>
      <span><i class="pb-tree-legend-dot kind-keystone"></i>Keystone</span>
      <span><i class="pb-tree-legend-dot kind-mastery"></i>Mastery</span>
      <span><i class="pb-tree-legend-dot kind-jewel"></i>Jewel</span>
      <span><i class="pb-tree-legend-dot kind-ascendancy-start"></i>Ascendancy</span>
      ${treeWeaponSetLegendHtml(weaponSetModes)}
      <span class="pb-tree-legend-tip">Hover for name and effect · ${allocated.size} allocated</span>
    </div>
  </div>`;
}

function treeArtKey(build) {
  const cls = String(build?.data?.build?.className || '').toLowerCase();
  return `${build?.id || ''}|${build?.data?.game || 'poe2'}|${cls}`;
}

function treeArtFilesFor(build, manifest) {
  const game = build?.data?.game === 'poe1' ? 'poe1' : 'poe2';
  const cls = String(build?.data?.build?.className || '').toLowerCase();
  // Load every sheet listed by the manifest. PoE1 now also includes its
  // official line/orbit atlas and mastery/jewel/tattoo sheets; PoE2 has the
  // DDS-derived icon/frame/mastery/BGTree sheets.
  const files = [];
  const poe1UsedSheets = new Set([
    'background', 'normalActive', 'normalInactive', 'notableActive', 'notableInactive',
    'keystoneActive', 'keystoneInactive', 'mastery', 'masteryInactive', 'masteryActiveSelected', 'line',
    'ascendancy', 'startNode', 'groupBackground', 'frame', 'jewel'
  ]);
  for (const [sheetName, sheet] of Object.entries(manifest?.sheets || {})) {
    if (game === 'poe1' && !poe1UsedSheets.has(sheetName) && !/bloodline/i.test(sheetName)) continue;
    if (sheet?.file && !files.includes(sheet.file)) files.push(sheet.file);
  }
  const backgrounds = game === 'poe1'
    ? [manifest?.classBackgrounds?.[cls]].filter(Boolean)
    : Object.values(manifest?.classBackgrounds || {});
  for (const definition of backgrounds) {
    if (definition?.file && !files.includes(definition.file)) files.push(definition.file);
  }
  for (const connector of Object.values(manifest?.connectorAssets || {})) {
    if (connector?.file && !files.includes(connector.file)) files.push(connector.file);
  }
  if (game === 'poe1') {
    for (const connector of Object.values(manifest?.legacyConnectors || {})) {
      if (connector?.file && !files.includes(connector.file)) files.push(connector.file);
    }
    for (const file of Object.values(manifest?.jewelRings || {})) {
      if (file && !files.includes(file)) files.push(file);
    }
  }
  return files;
}

function loadTreeImage(game, file) {
  const key = `${game}/${file}`;
  if (treeImagePromises.has(key)) return treeImagePromises.get(key);
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `./assets/tree-${game}/${file}`;
    treeImageCache.set(key, img);
  });
  treeImagePromises.set(key, promise);
  return promise;
}

function hydrateTreeArt(build) {
  const game = build?.data?.game === 'poe1' ? 'poe1' : 'poe2';
  if (!build || treeArtFailedGames.has(game)) return;
  const key = treeArtKey(build);
  if (treeArtReadyKey === key && treeArtManifests.get(game)) return;
  if (treeArtLoading.has(key)) return;
  treeArtLoading.add(key);
  (async () => {
    try {
      let manifest = treeArtManifests.get(game);
      if (manifest === undefined) {
        if (!treeArtManifestPending.has(game)) {
          const pending = Promise.resolve(window.nyxih?.pobTreeArt?.({ game }))
            .then((result) => (result?.ok && result.sheets ? result : null))
            .catch(() => null);
          treeArtManifestPending.set(game, pending);
        }
        manifest = await treeArtManifestPending.get(game);
        treeArtManifests.set(game, manifest);
      }
      if (!manifest) {
        treeArtFailedGames.add(game);
        return;
      }
      const files = treeArtFilesFor(build, manifest);
      const loaded = await Promise.all(files.map((file) => loadTreeImage(game, file)));
      if (loaded.some((img) => !img || !img.naturalWidth)) {
        treeArtFailedGames.add(game);
        return;
      }
      treeArtReadyKey = key;
    } catch {
      treeArtFailedGames.add(game);
    } finally {
      treeArtLoading.delete(key);
      if (selectedBuild() && treeArtKey(selectedBuild()) === key && state.tab === 'tree') renderMain();
      else if (state.tab !== 'tree') releaseTreeArtMemory();
    }
  })();
}

function renderTreeLoadingView(build, spec, message = 'Loading passive node map…') {
  return `<div class="pb-tree-loading">${esc(message)}</div>`;
}

function renderTree(build) {
  const data = build?.data || {};
  const spec = currentTreeSpec(data);
  if (!spec) return '<div class="pb-empty-note">This build has no passive tree spec.</div>';
  const game = data.game === 'poe1' ? 'poe1' : 'poe2';
  const cacheKey = treeDataCacheKey(game, spec.treeVersion);
  if (treeArtFailedGames.has(game)) return renderTreeDotsView(build);
  // One tree version is visible now; fetch the other version-matched layouts
  // in the background so later progress-tree switches can stay in place.
  for (const treeSpec of Array.isArray(data.treeSpecs) ? data.treeSpecs : []) {
    const version = String(treeSpec?.treeVersion || '');
    if (version) void hydrateTreeData(build, version);
  }
  const tree = treeDataCache.get(cacheKey);
  if (!tree) {
    if (!treeDataCache.has(cacheKey)) void hydrateTreeData(build);
    return renderTreeLoadingView(build, spec, 'Loading passive tree art…');
  }
  const art = treeArtManifests.get(game);
  if (!art || treeArtReadyKey !== treeArtKey(build)) {
    void hydrateTreeArt(build);
    return renderTreeLoadingView(build, spec, 'Loading official passive tree art…');
  }
  return renderTreeArtView(build, spec, tree, art);
}

/**
 * Switch a tree spec without replacing the Builds view. The DOM canvas is
 * cloned only to drop its old listeners; then the existing tree runtime and
 * the cached, version-matched scene are reused for the allocation update.
 */
function applyTreeSpecInPlace(build, nextSpec) {
  if (!build || state.tab !== 'tree' || treeRuntime?.mode !== 'art') return false;
  const canvas = byId('pb-tree-art');
  if (!canvas || !canvas.isConnected) return false;
  const game = build.data?.game === 'poe1' ? 'poe1' : 'poe2';
  const targetKey = treeDataCacheKey(game, nextSpec.treeVersion);
  state.treeSpecId = nextSpec.id;
  // These pieces never depend on the heavy canvas render; update them now so
  // the selector, tab count and stats note agree immediately.
  renderStatsSidebar(build);
  const select = document.querySelector('[data-tree-spec]');
  const label = select?.closest('.pb-select-field')?.querySelector('.pb-select-value');
  if (label) label.textContent = select.selectedOptions[0]?.textContent.trim() || nextSpec.title;
  const count = document.querySelector('[data-build-tab="tree"] .pb-tabs-count');
  if (count) count.textContent = String(nextSpec.nodeCount || nextSpec.nodeIds?.length || 0);
  const targetTree = treeDataCache.get(targetKey);
  if (!targetTree) {
    if (!treeDataCache.has(targetKey)) {
      // Keep the current canvas visible while the target version hydrates; it
      // will be swapped in place from hydrateTreeData's finally block.
      void hydrateTreeData(build, nextSpec.treeVersion);
      return true;
    }
    return false;
  }
  const oldWidth = treeRuntime.width;
  const oldHeight = treeRuntime.height;
  const bounds = targetTree.bounds || { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  const targetScale = 960 / Math.max(1, bounds.maxX - bounds.minX);
  const targetHeight = Math.ceil(Math.max(1, bounds.maxY - bounds.minY) * targetScale + 40);
  // Version changes can change the tree's height. Update the frame before
  // wiring so canvas pixel sizing matches, and keep the same relative screen
  // centre instead of dropping the user's pan/zoom.
  const frame = byId('pb-tree-frame');
  if (frame) frame.style.aspectRatio = `${oldWidth} / ${targetHeight}`;
  if (oldWidth && oldHeight && targetHeight !== oldHeight) treeView.ty += (targetHeight - oldHeight) / 2;
  const fresh = canvas.cloneNode(false);
  canvas.replaceWith(fresh);
  wireTreeArt(build);
  if (!treeRuntime || treeRuntime.mode !== 'art') return false;
  const legend = document.querySelector('.pb-tree-legend-tip');
  if (legend) {
    legend.textContent = `Scroll to zoom · drag to pan · hover for name and effect · ${treeRuntime.allocated.size} allocated`;
  }
  const aria = byId('pb-tree-art');
  if (aria) aria.setAttribute('aria-label', `${gameLabel(game)} passive skill tree artwork, ${treeRuntime.allocated.size} allocated nodes`);
  return true;
}

function renderTreeArtView(build, spec, tree, art) {
  const bounds = tree.bounds || { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  const width = 1000;
  const scale = (width - 40) / Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.ceil(Math.max(1, bounds.maxY - bounds.minY) * scale + 40);
  const zoomLabel = Math.round((treeView.buildId === build.id ? treeView.k : 1) * 100);
  const allocated = new Set((spec.nodeIds || []).map(Number));
  const weaponSetLegend = treeWeaponSetLegendHtml(treeWeaponSetModes(spec));
  const cls = String(build?.data?.build?.className || '').toLowerCase();
  const hasBackground = Boolean(art.classBackgrounds?.[cls]);
  return `<div class="pb-tree-view pb-tree-view-art">
    <div class="pb-tree-top">
      <div class="pb-tree-controls">
        <div class="pb-tree-control-row">
          <span class="pb-tree-match-count" id="pb-tree-match-count" aria-live="polite"></span>
          <div class="pb-tree-zoom-controls" role="group" aria-label="Tree zoom">
            <button type="button" id="pb-tree-zoom-out" title="Zoom out" aria-label="Zoom out">−</button>
            <span class="pb-tree-zoom-label" id="pb-tree-zoom-label">${zoomLabel}%</span>
            <button type="button" id="pb-tree-zoom-in" title="Zoom in" aria-label="Zoom in">+</button>
            <button type="button" id="pb-tree-zoom-reset" title="Reset zoom">Reset</button>
          </div>
          <label class="pb-tree-similar-toggle">
            <input id="pb-tree-hover-similar" type="checkbox"${state.treeHoverSimilar ? ' checked' : ''} />
            <span>Highlight similar on hover</span>
          </label>
        </div>
      </div>
    </div>
    <div class="pb-tree-frame pb-tree-art-frame" id="pb-tree-frame" style="aspect-ratio: ${width} / ${height}">
      <canvas class="pb-tree-art" id="pb-tree-art" role="img" aria-label="Path of Exile 2 passive skill tree artwork, ${allocated.size} allocated nodes">
        Official Path of Exile 2 passive tree artwork.
      </canvas>
    </div>
    <div class="pb-tree-legend pb-tree-art-legend">
      <span class="pb-tree-legend-art-note"><i class="pb-tree-legend-live${hasBackground ? ' has-class-art' : ''}"></i>GGG/PoB tree art · official node frames &amp; mastery art</span>
      ${weaponSetLegend ? `<span class="pb-tree-legend-weapon-sets">${weaponSetLegend}</span>` : ''}
      <span class="pb-tree-legend-tip">Scroll to zoom · drag to pan · hover for name and effect · ${allocated.size} allocated</span>
    </div>
  </div>`;
}

function applyTreeView(fastPreview = false) {
  const label = byId('pb-tree-zoom-label');
  if (label) label.textContent = `${Math.round(treeView.k * 100)}%`;
  if (treeRuntime?.mode === 'art') {
    treeRuntime.canvas.dataset.view = `${treeView.k.toFixed(4)},${treeView.tx.toFixed(2)},${treeView.ty.toFixed(2)}`;
  if (fastPreview && (treeRuntime.sceneCache || treeRuntime.worldCache)) {
    drawTreeArtPreview();
    // At the fitted whole-tree view (100% max zoom-out) the cache already
    // contains every node; dragging only shifts that bitmap. Re-rendering
    // periodically while panning there is unnecessary and causes lag.
    if (treeView.k > 1.001) scheduleTreeArtRefresh();
    return;
  }
    drawTreeArt();
    return;
  }
  if (!treeRuntime?.viewport) return;
  treeRuntime.viewport.setAttribute(
    'transform',
    `translate(${treeView.tx.toFixed(2)} ${treeView.ty.toFixed(2)}) scale(${treeView.k.toFixed(4)})`
  );
}

function zoomTreeAt(nextK, clientX, clientY, fastPreview = false) {
  const svg = treeRuntime?.svg;
  const surface = svg || treeRuntime?.canvas;
  if (!surface) return;
  // 100% is the fitted whole-tree view = the maximum zoom-out limit. Every
  // node stays inside the cached full-tree scene at the widest view.
  const k = Math.max(1, Math.min(8, Number(nextK) || 1));
  const old = treeView.k;
  if (Math.abs(k - old) < 0.0001) return;
  let px = NaN;
  let py = NaN;
  if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
    if (treeRuntime?.mode === 'art') {
      const rect = surface.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        px = ((clientX - rect.left) / rect.width) * treeRuntime.width;
        py = ((clientY - rect.top) / rect.height) * treeRuntime.height;
      }
    } else {
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const point = svg.createSVGPoint();
        point.x = clientX;
        point.y = clientY;
        const mapped = point.matrixTransform(ctm.inverse());
        px = mapped.x;
        py = mapped.y;
      }
    }
  }
  if (!Number.isFinite(px) || !Number.isFinite(py)) {
    if (treeRuntime?.mode === 'art') {
      px = treeRuntime.width / 2;
      py = treeRuntime.height / 2;
    } else {
      const vb = svg.viewBox.baseVal;
      px = vb.x + vb.width / 2;
      py = vb.y + vb.height / 2;
    }
  }
  treeView.tx = px - ((px - treeView.tx) * k) / old;
  treeView.ty = py - ((py - treeView.ty) * k) / old;
  treeView.k = k;
  applyTreeView(fastPreview && treeView.k > 1.001);
}

function zoomTreeBy(factor) {
  const surface = treeRuntime?.svg || treeRuntime?.canvas;
  if (!surface) return;
  const rect = surface.getBoundingClientRect();
  zoomTreeAt(treeView.k * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function resetTreeView() {
  treeView.k = 1;
  treeView.tx = 0;
  treeView.ty = 0;
  applyTreeView();
}

function wireTree(build) {
  if (byId('pb-tree-art')) {
    wireTreeArt(build);
    return;
  }
  const svg = byId('pb-tree-svg');
  if (!svg) {
    treeRuntime = null;
    return;
  }
  const game = build?.data?.game === 'poe1' ? 'poe1' : 'poe2';
  let tree = treeDataCache.get(treeDataKeyFor(build));
  if (!tree) {
    treeRuntime = null;
    return;
  }
  const spec = currentTreeSpec(build.data);
  tree = resolvePassiveTree(tree, build, spec);
  const circles = [...svg.querySelectorAll('.pb-tree-node')];
  const entryWeaponSetModes = treeWeaponSetModes(spec);
  const entries = tree.nodes.map((node, index) => {
    let similarKey = String(node[5] || '')
      .toLowerCase()
      .replace(/\d+(?:\.\d+)?/g, '#')
      .replace(/\s+/g, ' ')
      .trim();
    if (!similarKey) similarKey = `name:${String(node[4] || '').toLowerCase()}`;
    return {
      node,
      circle: circles[index],
      weaponSet: entryWeaponSetModes.get(Number(node[0])) || 0,
      haystack: `${node[4] || ''} ${node[5] || ''} ${node[6] || ''}`.toLowerCase(),
      similarKey
    };
  }).filter((entry) => entry.circle);
  const groupMap = new Map();
  for (const entry of entries) {
    if (!groupMap.has(entry.similarKey)) groupMap.set(entry.similarKey, []);
    groupMap.get(entry.similarKey).push(entry);
  }
  const weaponSetModes = treeWeaponSetModes(spec);
  treeRuntime = {
    game,
    tree,
    entries,
    groupMap,
    allocated: new Set((spec?.nodeIds || []).map(Number)),
    weaponSetByNode: weaponSetModes,
    hoverIndex: null,
    svg,
    viewport: byId('pb-tree-viewport')
  };
  if (treeView.buildId !== build.id) {
    treeView.buildId = build.id;
    treeView.k = 1;
    treeView.tx = 0;
    treeView.ty = 0;
  }
  updateTreeHighlights();
  applyTreeView();
  svg.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
      zoomTreeAt(treeView.k * Math.exp(-delta * 0.0012), event.clientX, event.clientY, true);
    },
    { passive: false }
  );
  svg.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    clearTreeHover();
    treeDrag = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY, moved: false };
    svg.classList.add('is-panning');
    try {
      svg.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is optional */
    }
    event.preventDefault();
  });
  svg.addEventListener('pointermove', (event) => {
    if (!treeDrag || treeDrag.pointerId !== event.pointerId) return;
    const ctm = svg.getScreenCTM();
    const scaleX = ctm?.a || 1;
    const scaleY = ctm?.d || 1;
    treeView.tx += (event.clientX - treeDrag.lastX) / scaleX;
    treeView.ty += (event.clientY - treeDrag.lastY) / scaleY;
    treeDrag.lastX = event.clientX;
    treeDrag.lastY = event.clientY;
    applyTreeView();
  });
  const endDrag = (event) => {
    if (!treeDrag || treeDrag.pointerId !== event.pointerId) return;
    treeDrag = null;
    svg.classList.remove('is-panning');
    try {
      svg.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer capture is optional */
    }
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
}

const TREE_ART_FRAMES = [
  { allocated: 'PSSkillFrameActive', normal: 'PSSkillFrame' },
  { allocated: 'NotableFrameAllocated', normal: 'NotableFrameUnallocated' },
  { allocated: 'KeystoneFrameAllocated', normal: 'KeystoneFrameUnallocated' },
  { allocated: 'NotableFrameAllocated', normal: 'NotableFrameUnallocated' },
  { allocated: 'JewelFrameAllocated', normal: 'JewelFrameUnallocated' },
  { allocated: 'AscendancyFrameNotableAllocated', normal: 'AscendancyFrameNotableUnallocated' },
  { allocated: 'PSSkillFrameActive', normal: 'PSSkillFrame' }
];

// PoB's Modules/Data.lua jewelRadii["3_16"] (used for 3_29/3_30).
// Index 0..4 are the fixed labelled radii; 5..9 are the five Variable-ring
// suffixes (Small Ring, Medium Ring, ... Massive Ring) in Tooltip order.
const POE1_JEWEL_RADIUS_LABELS = ['Small', 'Medium', 'Large', 'Very Large', 'Massive'];
const POE1_JEWEL_RADII = [
  { inner: 0, outer: 960 }, { inner: 0, outer: 1440 }, { inner: 0, outer: 1800 },
  { inner: 0, outer: 2400 }, { inner: 0, outer: 2880 },
  { inner: 960, outer: 1320 }, { inner: 1320, outer: 1680 }, { inner: 1680, outer: 2040 },
  { inner: 2040, outer: 2400 }, { inner: 2400, outer: 2880 }
];

function poe1JewelInfo(raw) {
  const text = String(raw || '').replace(/\r/g, '');
  if (!text) return null;
  const summary = summarizePobItem(text);
  const baseType = String(summary.baseType || '');
  let socketOverlay = null;
  if (baseType === 'Crimson Jewel') socketOverlay = 'JewelSocketActiveRed';
  else if (baseType === 'Viridian Jewel') socketOverlay = 'JewelSocketActiveGreen';
  else if (baseType === 'Cobalt Jewel') socketOverlay = 'JewelSocketActiveBlue';
  else if (baseType === 'Prismatic Jewel') socketOverlay = 'JewelSocketActivePrismatic';
  else if (baseType === 'Timeless Jewel') socketOverlay = 'JewelSocketActiveLegion';
  else if (baseType === 'Large Cluster Jewel') socketOverlay = 'JewelSocketActiveAltPurple';
  else if (baseType === 'Medium Cluster Jewel') socketOverlay = 'JewelSocketActiveAltBlue';
  else if (baseType === 'Small Cluster Jewel') socketOverlay = 'JewelSocketActiveAltRed';
  const radiusLabel = (/^Radius:\s*(.+?)\s*$/mi.exec(text) || [])[1] || '';
  let radiusIndex = POE1_JEWEL_RADIUS_LABELS.indexOf(radiusLabel);
  if (radiusIndex < 0 && radiusLabel === 'Variable') {
    const ringName = (/Only affects Passives in (Small|Medium|Large|Very Large|Massive) Ring/i.exec(text) || [])[1] || '';
    const suffixIndex = POE1_JEWEL_RADIUS_LABELS.indexOf(ringName);
    if (suffixIndex >= 0) radiusIndex = 5 + suffixIndex;
  }
  const impossibleEscapeKeystones = summary.name === 'Impossible Escape'
    ? [...text.matchAll(/Passive Skills in Radius of ([^\n]+?) can be Allocated/g)].map((m) => m[1].trim())
    : [];
  return {
    title: summary.name,
    baseType,
    socketOverlay,
    radiusIndex,
    impossibleEscapeKeystones
  };
}

function treeArtNodeScreenRect(entry) {
  if (!treeRuntime?.canvas) return null;
  const rect = treeRuntime.canvas.getBoundingClientRect();
  const px = rect.left + ((treeView.tx + entry.x * treeView.k) / treeRuntime.width) * rect.width;
  const py = rect.top + ((treeView.ty + entry.y * treeView.k) / treeRuntime.height) * rect.height;
  const r = Math.max(7, (entry.ringRadius * treeView.k * rect.width) / treeRuntime.width);
  return { left: px - r, right: px + r, top: py - r, bottom: py + r, width: r * 2, height: r * 2 };
}

function wireTreeArt(build) {
  const canvas = byId('pb-tree-art');
  const game = build?.data?.game === 'poe1' ? 'poe1' : 'poe2';
  const art = treeArtManifests.get(game);
  let tree = treeDataCache.get(treeDataKeyFor(build));
  if (!canvas || !art || !tree) {
    treeRuntime = null;
    return;
  }
  try {
    treeRuntime?.resizeObserver?.disconnect?.();
  } catch {
    /* the previous canvas may already be detached */
  }
  const bounds = tree.bounds || { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  const width = 1000;
  const scale = (width - 40) / Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.ceil(Math.max(1, bounds.maxY - bounds.minY) * scale + 40);
  const mapX = (x) => 20 + (x - bounds.minX) * scale;
  const mapY = (y) => 20 + (y - bounds.minY) * scale;
  const spec = currentTreeSpec(build.data);
  tree = resolvePassiveTree(tree, build, spec);
  const allocated = new Set((spec?.nodeIds || []).map(Number));
  const isPoe1 = game === 'poe1';
  const weaponSetModes = treeWeaponSetModes(spec);
  if (isPoe1 && tree.clusterJewels) tree = applyPoe1ClusterJewels(tree, spec, tree.clusterJewels);
  const buildClassName = String(build?.data?.build?.className || '');
  const buildClassIndex = ['Scion', 'Marauder', 'Ranger', 'Witch', 'Duelist', 'Templar', 'Shadow'].indexOf(buildClassName);
  const buildAscName = String(build?.data?.build?.ascendClassName || '');
  const buildAscLower = buildAscName && buildAscName !== 'None' ? buildAscName.toLowerCase() : '';
  const imageFor = (file) => (file ? treeImageCache.get(`${game}/${file}`) : null);
  const imagesBySheet = {};
  for (const [sheetName, sheet] of Object.entries(art.sheets || {})) {
    imagesBySheet[sheetName] = imageFor(sheet.file);
  }
  const startSprites = art.sheets.startNode?.sprites || {};
  const nodePoints = [];
  let entries = tree.nodes.map((node, index) => {
    const kind = Math.max(0, Math.min(TREE_KIND_NAMES.length - 1, Number(node[3]) || 0));
    const x = mapX(node[1]);
    const y = mapY(node[2]);
    nodePoints.push({ x, y });
    const hash = Number(node[0]);
    const icon = String(node[11] || '');
    const active = String(node[12] || '');
    const isAllocated = allocated.has(hash);
    const ascendancyName = String(node[6] || '');
    const frameNames = TREE_ART_FRAMES[kind] || TREE_ART_FRAMES[0];
    let frameAlloc = null;
    let frameNormal = null;
    let iconSprite = null;
    let iconImage = null;
    let activeSprite = null;
    let masteryEffectSprite = null;
    let masteryEffectImage = null;
    let frameSprite = null;
    let frameImage = null;
    let startSprite = null;
    const socketArtFlag = !isPoe1 && Boolean(node[14]);
    if (isPoe1) {
      if (kind === 3) {
        const masterySheet = isAllocated ? 'masteryActiveSelected' : 'masteryInactive';
        const masteryIcon = String((isAllocated ? node[15] : node[14]) || '');
        const selected =
          (masteryIcon && art.sheets[masterySheet]?.sprites?.[masteryIcon]) ||
          art.sheets.mastery?.sprites?.[icon] ||
          null;
        iconSprite = selected;
        iconImage = selected === art.sheets.mastery?.sprites?.[icon]
          ? imagesBySheet.mastery
          : imagesBySheet[masterySheet];
        if (isAllocated && node[12]) {
          masteryEffectSprite = art.sheets.masteryActiveEffect?.sprites?.[node[12]] || null;
          masteryEffectImage = imagesBySheet.masteryActiveEffect;
        }
      } else if (kind === 7) {
        // PoB draws the selected class's large centre artwork on its class
        // start node; every other class start uses the inactive background.
        const classIndex = Number.isInteger(node[13]) ? node[13] : -1;
        const startKey =
          classIndex === buildClassIndex
            ? `center${buildClassName.toLowerCase()}`
            : 'PSStartNodeBackgroundInactive';
        startSprite = startSprites[startKey] || startSprites.PSStartNodeBackgroundInactive || null;
      } else if (kind === 5) {
        // Ascendancy starts draw the centre medallion only (no normal icon).
        frameSprite = art.sheets.ascendancy?.sprites?.AscendancyMiddle || null;
        frameImage = imagesBySheet.ascendancy;
      } else {
        const activeSheet = kind === 1 ? 'notableActive' : kind === 2 ? 'keystoneActive' : 'normalActive';
        const inactiveSheet = kind === 1 ? 'notableInactive' : kind === 2 ? 'keystoneInactive' : 'normalInactive';
        const candidates = isAllocated
          ? [activeSheet, inactiveSheet, 'normalActive', 'notableActive']
          : [inactiveSheet, activeSheet, 'normalInactive', 'notableInactive'];
        for (const sheetName of candidates) {
          const rect = art.sheets[sheetName]?.sprites?.[icon];
          if (rect) {
            iconSprite = rect;
            iconImage = imagesBySheet[sheetName];
            break;
          }
        }
        if (ascendancyName && ascendancyName !== 'None') {
          const large = kind === 1 || kind === 2;
          const key = large
            ? isAllocated ? 'AscendancyFrameLargeAllocated' : 'AscendancyFrameLargeNormal'
            : isAllocated ? 'AscendancyFrameSmallAllocated' : 'AscendancyFrameSmallNormal';
          frameSprite = art.sheets.ascendancy?.sprites?.[key] || null;
          frameImage = imagesBySheet.ascendancy;
        } else if (kind === 4) {
          frameSprite = art.sheets.frame?.sprites?.[isAllocated ? 'JewelFrameAllocated' : 'JewelFrameUnallocated'] || null;
          frameImage = imagesBySheet.frame;
        } else {
          const key = kind === 1
            ? isAllocated ? 'NotableFrameAllocated' : 'NotableFrameUnallocated'
            : kind === 2
              ? isAllocated ? 'KeystoneFrameAllocated' : 'KeystoneFrameUnallocated'
              : isAllocated ? 'PSSkillFrameActive' : 'PSSkillFrame';
          frameSprite = art.sheets.frame?.sprites?.[key] || null;
          frameImage = imagesBySheet.frame;
        }
      }
    } else {
      // PoB2 selects each node's overlay from node.nodeOverlay (stored as
      // row[13]) or the tree-level default by type. Class starts draw no
      // icon/frame; ascendancy starts draw only AscendancyMiddle; sockets
      // use their overlay sprite as the base art (not icon+frame).
      const overlay = node[13] || null;
      const socketArt = socketArtFlag;
      if (kind === 7) {
        // The class illustration behind the tree is the class-start art.
      } else if (kind === 5) {
        frameAlloc = art.sheets.frame?.sprites?.AscendancyMiddle || null;
        frameNormal = frameAlloc;
      } else if (kind === 3) {
        iconSprite = art.sheets.skills?.sprites?.[icon] || null;
        activeSprite = art.sheets.mastery?.sprites?.[active] || null;
      } else if (socketArtFlag) {
        const frameName = isAllocated
          ? (overlay?.alloc || 'JewelFrameAllocated')
          : (overlay?.unalloc || 'JewelFrameUnallocated');
        iconSprite = art.sheets.frame?.sprites?.[frameName] || null;
        iconImage = imagesBySheet.frame;
      } else {
        iconSprite = art.sheets.skills?.sprites?.[icon] || null;
        const allocName = overlay?.alloc || frameNames.allocated;
        const normalName = overlay?.unalloc || frameNames.normal;
        frameAlloc = art.sheets.frame?.sprites?.[allocName] || null;
        frameNormal = art.sheets.frame?.sprites?.[normalName] || null;
        // Per-node frame art can be larger than the icon (e.g. ascendancy
        // normal frames are 80×80, ascendancy notables 103×102).
        activeSprite = null;
      }
    }
    let similarKey = String(node[5] || '')
      .toLowerCase()
      .replace(/\d+(?:\.\d+)?/g, '#')
      .replace(/\s+/g, ' ')
      .trim();
    if (!similarKey) similarKey = `name:${String(node[4] || '').toLowerCase()}`;
    const assetScale = isPoe1 ? 1.33 : 1;
    let baseWidth = 0;
    let baseHeight = 0;
    let frameWidth = 0;
    let frameHeight = 0;
    if (!isPoe1) {
      // PoB2 PassiveTree:GetNodeTargetSize — DDS icons/frames are high-res
      // but are drawn at these official target sizes.
      if (kind === 5) {
        frameWidth = frameHeight = 50;
      } else if (kind === 0 && ascendancyName) {
        baseWidth = baseHeight = 37;
        frameWidth = frameHeight = 80;
      } else if (socketArtFlag) {
        const size = kind === 4 ? 76 : 80;
        baseWidth = baseHeight = size;
      } else if (ascendancyName) {
        baseWidth = baseHeight = 54;
        frameWidth = frameHeight = 100;
      } else if (node[15]) {
        baseWidth = baseHeight = 72;
        frameWidth = frameHeight = 80;
      } else if (kind === 1) {
        baseWidth = baseHeight = 54;
        frameWidth = frameHeight = 80;
      } else if (kind === 3) {
        baseWidth = baseHeight = 380;
      } else if (kind === 2) {
        baseWidth = baseHeight = 82;
        frameWidth = frameHeight = 120;
      } else if (kind === 0 || kind === 6) {
        baseWidth = baseHeight = 37;
        frameWidth = frameHeight = 54;
      }
    }
    const ringWidth = activeSprite
      ? activeSprite[2]
      : isPoe1
        ? (startSprite?.[2] || frameSprite?.[2] || iconSprite?.[2] || 39)
        : ((isAllocated ? frameAlloc : frameNormal)?.[2] || 51);
    const dimAsc = false;
    return {
      node,
      index,
      kind,
      hash,
      x,
      y,
      allocated: isAllocated,
      weaponSet: weaponSetModes.get(hash) || 0,
      icon,
      active,
      iconSprite,
      activeSprite,
      iconImage,
      masteryEffectSprite,
      masteryEffectImage,
      frameAlloc,
      frameNormal,
      frameSprite,
      frameImage,
      startSprite,
      suppressFallback: kind === 5 || (!isPoe1 && kind === 7),
      isQuestReward: !isPoe1 && Boolean(node[15]),
      baseWidth,
      baseHeight,
      frameWidth,
      frameHeight,
      assetScale,
      ascendancyName,
      dimAsc,
      ringRadius: ringWidth * scale * assetScale * 1.03,
      circle: null,
      haystack: `${node[4] || ''} ${node[5] || ''} ${node[6] || ''}`.toLowerCase(),
      similarKey
    };
  });
  // In game the passive tree shows the imported character's own ascendancy
  // (and the shared main tree), never every other class's ascendancy
  // subgraph. Prefer the build's ascendClassName; if it is missing/renamed,
  // infer the ascendancy from the nodes this build actually allocates.
  let activeAscLower = buildAscLower;
  const ascendNamesPresent = new Set(entries.filter((entry) => entry.ascendancyName).map((entry) => entry.ascendancyName.toLowerCase()));
  if (!activeAscLower || !ascendNamesPresent.has(activeAscLower)) {
    const allocatedAscCounts = new Map();
    for (const entry of entries) {
      if (!entry.allocated || !entry.ascendancyName) continue;
      const key = entry.ascendancyName.toLowerCase();
      allocatedAscCounts.set(key, (allocatedAscCounts.get(key) || 0) + 1);
    }
    const inferred = [...allocatedAscCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (inferred) activeAscLower = inferred;
  }
  if (!isPoe1) {
    entries = entries.filter((entry) => !entry.ascendancyName || entry.ascendancyName.toLowerCase() === activeAscLower);
  }
  // In game the chosen ascendancy tree is drawn around the central class
  // portrait, not at its raw far-away export wheel position. Re-centre its
  // start-anchored cluster on world origin (the class portrait centre).
  let activeAscShift = null;
  if (!isPoe1 && activeAscLower) {
    const anchorKey = Object.keys(tree.ascendancyAnchors || {}).find((key) => key.toLowerCase() === activeAscLower);
    const anchor = anchorKey ? tree.ascendancyAnchors[anchorKey] : null;
    const startEntry = entries.find((entry) => entry.kind === 5 && entry.ascendancyName.toLowerCase() === activeAscLower);
    if (anchor && startEntry) {
      const shiftX = -(Number(startEntry.node[1]) + anchor[0]) * scale;
      const shiftY = -(Number(startEntry.node[2]) + anchor[1]) * scale;
      activeAscShift = { x: shiftX, y: shiftY };
      for (const entry of entries) {
        if (entry.ascendancyName.toLowerCase() !== activeAscLower) continue;
        entry.x += shiftX;
        entry.y += shiftY;
      }
    }
  }
  // Filtering removes other-class ascendancy nodes, so re-number the visible
  // entries. Hover/search/tooltip all address entries by this array index;
  // leaving the original catalogue indices here made hover show the wrong
  // node's tooltip after the first removed ascendancy entry.
  entries.forEach((entry) => { entry.sourceIndex = entry.index; });
  entries.forEach((entry, index) => { entry.index = index; });
  const groupMap = new Map();
  for (const entry of entries) {
    if (!groupMap.has(entry.similarKey)) groupMap.set(entry.similarKey, []);
    groupMap.get(entry.similarKey).push(entry);
  }
  const nodeByHash = new Map();
  for (const entry of entries) nodeByHash.set(entry.hash, entry);
  const jewelRingImages = {};
  const jewelRadiusDraws = [];
  if (isPoe1) {
    for (const [name, file] of Object.entries(art.jewelRings || {})) {
      jewelRingImages[name] = imageFor(file);
    }
    for (const jewel of spec?.jewels || []) {
      const entry = nodeByHash.get(Number(jewel.nodeId));
      const info = poe1JewelInfo(jewel.raw);
      if (!entry || !info) continue;
      entry.jewelRaw = jewel.raw;
      if (entry.allocated && info.socketOverlay) {
        const sprite = art.sheets.jewel?.sprites?.[info.socketOverlay] || null;
        if (sprite && imagesBySheet.jewel) {
          entry.jewelOverlaySprite = sprite;
          entry.jewelOverlayImage = imagesBySheet.jewel;
        }
      }
      if (!entry.allocated || info.radiusIndex < 0) continue;
      const radius = POE1_JEWEL_RADII[info.radiusIndex];
      if (!radius) continue;
      if (info.impossibleEscapeKeystones.length) {
        const drawn = new Set();
        for (const keystoneName of info.impossibleEscapeKeystones) {
          for (const keystone of entries) {
            if (keystone.kind !== 2 || drawn.has(keystone.index)) continue;
            if (String(keystone.node[4] || '').toLowerCase() !== keystoneName.toLowerCase()) continue;
            drawn.add(keystone.index);
            jewelRadiusDraws.push({
              x: keystone.x, y: keystone.y,
              outer: radius.outer * scale,
              inner: 150 * scale
            });
          }
        }
      } else {
        jewelRadiusDraws.push({
          x: entry.x, y: entry.y,
          outer: radius.outer * scale,
          inner: radius.inner * scale * 1.06
        });
      }
    }
  }
  const edgePath = new Path2D();
  const allocatedPath = new Path2D();
  const weaponSetPaths = {};
  const addEdge = (path, fromIndex, toIndex, connectionOrbit) => {
    const fromNode = tree.nodes[fromIndex];
    const toNode = tree.nodes[toIndex];
    const fromPoint = nodePoints[fromIndex];
    const toPoint = nodePoints[toIndex];
    // PoB stores the real arc radius (and direction) on the connection. It is
    // not always the nodes' own orbit: connectors between orbits use a third
    // centre and a positive/negative orbit radius. Ignoring this turned GGG's
    // curved branches into straight spokes.
    if (Number.isFinite(Number(connectionOrbit)) && Number(connectionOrbit) !== 0) {
      const radius = Number(tree.orbitRadii?.[Math.abs(Number(connectionOrbit))]);
      if (radius > 0) {
        const r = radius * scale;
        const dx = toPoint.x - fromPoint.x;
        const dy = toPoint.y - fromPoint.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < r * 2) {
          const perp =
            Math.sqrt(r * r - (dist * dist) / 4) * (Number(connectionOrbit) > 0 ? 1 : -1);
          const cx = fromPoint.x + dx / 2 + (perp * dy) / dist;
          const cy = fromPoint.y + dy / 2 - (perp * dx) / dist;
          const a1 = Math.atan2(fromPoint.y - cy, fromPoint.x - cx);
          const a2 = Math.atan2(toPoint.y - cy, toPoint.x - cx);
          let delta = a2 - a1;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          if (Math.abs(delta) > 0.00001) {
            path.moveTo(fromPoint.x, fromPoint.y);
            path.arc(cx, cy, r, a1, a1 + delta, delta < 0);
            return;
          }
        }
      }
      // Official PoB treats a non-zero connection orbit without a valid arc as
      // a straight connector, not as the same-orbit special case below.
      path.moveTo(fromPoint.x, fromPoint.y);
      path.lineTo(toPoint.x, toPoint.y);
      return;
    }
    if (
      fromNode[8] === toNode[8] &&
      fromNode[9] === toNode[9] &&
      Number.isFinite(Number(fromNode[8])) &&
      Number.isFinite(Number(fromNode[9]))
    ) {
      const perOrbit = Number(tree.skillsPerOrbit?.[fromNode[9]]);
      const orbitRadius = Number(tree.orbitRadii?.[fromNode[9]]);
      const group = tree.groups?.[fromNode[8]];
      if (perOrbit > 0 && orbitRadius > 0 && group) {
        const a1 = orbitAngleRadians(perOrbit, fromNode[10]);
        const a2 = orbitAngleRadians(perOrbit, toNode[10]);
        let delta = a2 - a1;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        if (Math.abs(delta) > 0.00001) {
          path.moveTo(fromPoint.x, fromPoint.y);
          path.arc(
            mapX(group.x),
            mapY(group.y),
            orbitRadius * scale,
            a1 - Math.PI / 2,
            a1 - Math.PI / 2 + delta,
            delta < 0
          );
          return;
        }
      }
    }
    path.moveTo(fromPoint.x, fromPoint.y);
    path.lineTo(toPoint.x, toPoint.y);
  };
  let allocatedEdgeCount = 0;
  const weaponSetEdgeCounts = {};
  for (const [from, to, connectionOrbit] of tree.edges || []) {
    const fromEntry = nodeByHash.get(Number(from));
    const toEntry = nodeByHash.get(Number(to));
    if (!fromEntry || !toEntry) continue;
    addEdge(edgePath, fromEntry.sourceIndex, toEntry.sourceIndex, connectionOrbit);
    if (allocated.has(Number(from)) && allocated.has(Number(to))) {
      const mode = weaponSetModes.get(Number(from)) || weaponSetModes.get(Number(to)) || 0;
      if (mode) {
        if (!weaponSetPaths[mode]) weaponSetPaths[mode] = new Path2D();
        addEdge(weaponSetPaths[mode], fromEntry.sourceIndex, toEntry.sourceIndex, connectionOrbit);
        weaponSetEdgeCounts[mode] = (weaponSetEdgeCounts[mode] || 0) + 1;
      } else {
        addEdge(allocatedPath, fromEntry.sourceIndex, toEntry.sourceIndex, connectionOrbit);
      }
      allocatedEdgeCount += 1;
    }
  }
  const cls = String(build?.data?.build?.className || '').toLowerCase();
  const backgroundDef = art.classBackgrounds?.[cls] || null;
  const drawPriority = [1, 3, 4, 0, 2, 1, 1, 0];
  const drawOrder = entries
    .slice()
    .sort((a, b) => drawPriority[a.kind] - drawPriority[b.kind] || a.index - b.index);
  let centerSprite = null;
  let centerBackground = null;
  const ascendPortraits = [];
  const groupBackgrounds = [];
  if (!isPoe1) {
    const classGroup = art.classGroups?.[cls] || null;
    const selectedAsc = classGroup?.ascendancies?.find(
      (entry) => entry.name.toLowerCase() === activeAscLower
    );
    centerSprite =
      backgroundDef?.sprites?.[selectedAsc?.sprite || 'Class0'] ||
      backgroundDef?.sprites?.Class0 ||
      null;
    // The selected ascendancy art is the centre portrait above (in-game does
    // not also draw an extra copy at the old outer-wheel portrait position).
  } else {
    if (backgroundDef) {
      const bgImage = imageFor(backgroundDef.file);
      if (bgImage) {
        centerBackground = {
          image: bgImage,
          x: mapX(backgroundDef.x),
          y: mapY(backgroundDef.y),
          key: backgroundDef.key
        };
      }
    }
    const ascSheets = Object.keys(art.sheets).filter(
      (name) => name === 'ascendancy' || name.endsWith('Bloodline')
    );
    const findAscPortrait = (candidates) => {
      for (const raw of candidates) {
        for (const variant of [raw, art.ascendancyAliases?.[raw]].filter(Boolean)) {
          const key = `Classes${variant.replace(/\s+/g, '')}`;
          for (const sheetName of ascSheets) {
            const sprite = art.sheets[sheetName]?.sprites?.[key];
            if (sprite) return { sheetName, sprite, key };
          }
        }
      }
      return null;
    };
    const groupNames = new Map();
    const groupLabels = new Map();
    const ascendStartGroups = new Set();
    for (const node of tree.nodes) {
      const groupIndex = node[8];
      if (node[3] === 5) {
        ascendStartGroups.add(groupIndex);
        if (node[4]) groupLabels.set(groupIndex, String(node[4]));
      }
      if (node[6]) {
        if (!groupNames.has(groupIndex)) groupNames.set(groupIndex, new Set());
        groupNames.get(groupIndex).add(String(node[6]));
      }
    }
    for (const groupIndex of ascendStartGroups) {
      const group = tree.groups?.[groupIndex];
      if (!group) continue;
      const names = [...(groupNames.get(groupIndex) || [])];
      const label = groupLabels.get(groupIndex) || '';
      const candidates = [...names, ...(label ? [label] : [])];
      const found = findAscPortrait(candidates);
      if (!found) continue;
      ascendPortraits.push({
        name: label || names[0] || found.key,
        x: mapX(group[0]),
        y: mapY(group[1]),
        sprite: found.sprite,
        image: imagesBySheet[found.sheetName],
        selected: candidates.some((name) => name.toLowerCase() === activeAscLower),
        key: found.key
      });
    }
    const maxOrbit = new Map();
    for (const node of tree.nodes) {
      const groupIndex = node[8];
      maxOrbit.set(groupIndex, Math.max(maxOrbit.get(groupIndex) ?? -1, Number(node[9]) || 0));
    }
    for (const [groupIndex, max] of maxOrbit) {
      if (ascendStartGroups.has(groupIndex)) continue;
      const group = tree.groups?.[groupIndex];
      if (!group) continue;
      const symbol =
        max >= 3 ? 'PSGroupBackground3' : max === 2 ? 'PSGroupBackground2' : max === 1 ? 'PSGroupBackground1' : null;
      if (!symbol) continue;
      const sprite = art.sheets.groupBackground?.sprites?.[symbol];
      if (!sprite) continue;
      groupBackgrounds.push({
        x: mapX(group[0]),
        y: mapY(group[1]),
        sprite,
        half: symbol === 'PSGroupBackground3',
        key: symbol
      });
    }
  }
  const images = isPoe1
    ? {
        background: imageFor(backgroundDef?.file),
        groupBackground: imagesBySheet.groupBackground,
        frame: imagesBySheet.frame
      }
    : {
        skills: imagesBySheet.skills,
        frame: imagesBySheet.frame,
        mastery: imagesBySheet.mastery,
        groupBackground: imagesBySheet.groupBackground,
        background: imageFor(backgroundDef?.file)
      };
  const connectorImages = {};
  for (const definition of Object.values(art.connectorAssets || {})) {
    if (definition?.file) connectorImages[definition.file] = imageFor(definition.file);
  }
  if (isPoe1) {
    for (const [name, definition] of Object.entries(art.legacyConnectors || {})) {
      if (definition?.file) connectorImages[name] = imageFor(definition.file);
    }
  }
  let connectorRenders = isPoe1
    ? buildPoe1TexturedConnectors(tree, art, allocated, connectorImages, mapX, mapY)
    : buildPoe2TexturedConnectors(tree, art, allocated, connectorImages, mapX, mapY);
  {
    // Hide connector quads belonging to other-class ascendancy subgraphs too;
    // their nodes are filtered out above. This applies to both games.
    const visibleHashes = new Set(entries.map((entry) => entry.hash));
    const ascHashes = activeAscLower
      ? new Set(entries.filter((entry) => entry.ascendancyName.toLowerCase() === activeAscLower).map((entry) => entry.hash))
      : new Set();
    connectorRenders = connectorRenders
      .filter((connector) => visibleHashes.has(connector.from) && visibleHashes.has(connector.to))
      .map((connector) => {
        if (isPoe1) return connector;
        let next = connector;
        const mode = weaponSetModes.get(connector.from) || weaponSetModes.get(connector.to) || 0;
        if (mode) next = { ...next, weaponSet: mode };
        if (activeAscShift && (ascHashes.has(connector.from) || ascHashes.has(connector.to))) {
          next = {
            ...next,
            verts: next.verts.map(
              (value, index) => value + (index % 2 === 0 ? activeAscShift.x : activeAscShift.y)
            )
          };
        }
        return next;
      });
  }
  treeRuntime = {
    mode: 'art',
    cacheKey: `${build.id}|${build.importedAt || ''}|${spec?.id || ''}|${spec?.treeVersion || ''}|${game}|${JSON.stringify(spec?.weaponSetNodeIds || {})}`,
    game,
    tree,
    entries,
    groupMap,
    allocated,
    weaponSetByNode: weaponSetModes,
    weaponSetPaths,
    hoverIndex: null,
    searchMatches: new Set(),
    canvas,
    width,
    height,
    scale,
    centerX: mapX(0),
    centerY: mapY(0),
    edgePath,
    allocatedPath,
    drawOrder,
    art,
    classKey: cls,
    ascendancyName: activeAscLower,
    backgroundDef,
    images,
    imagesBySheet,
    connectorRenders,
    centerSprite,
    centerBackground,
    ascendPortraits,
    groupBackgrounds,
    jewelRingImages,
    jewelRadiusDraws,
    ringSprite: art.sheets.groupBackground?.sprites?.BGTreeActive || null
  };
  canvas.dataset.nodes = String(entries.length);
  canvas.dataset.allocated = String(allocated.size);
  canvas.dataset.weaponSet1Nodes = String(entries.filter((entry) => entry.weaponSet === 1).length);
  canvas.dataset.weaponSet2Nodes = String(entries.filter((entry) => entry.weaponSet === 2).length);
  canvas.dataset.weaponSet3Nodes = String(entries.filter((entry) => entry.weaponSet === 3).length);
  canvas.dataset.weaponSetEdges = String(Object.values(weaponSetEdgeCounts).reduce((sum, count) => sum + count, 0));
  canvas.dataset.weaponSet1Edges = String(weaponSetEdgeCounts[1] || 0);
  canvas.dataset.weaponSet2Edges = String(weaponSetEdgeCounts[2] || 0);
  canvas.dataset.weaponSet3Edges = String(weaponSetEdgeCounts[3] || 0);
  canvas.dataset.allocatedEdges = String(allocatedEdgeCount);
  canvas.dataset.iconSprites = String(entries.filter((entry) => entry.iconSprite).length);
  canvas.dataset.masteryArt = String(entries.filter((entry) => entry.activeSprite || (isPoe1 && entry.kind === 3 && entry.iconSprite)).length);
  canvas.dataset.jewelOverlays = String(entries.filter((entry) => entry.jewelOverlaySprite).length);
  canvas.dataset.jewelRings = String(jewelRadiusDraws.length);
  canvas.dataset.ascendancyPortraits = String(ascendPortraits.length);
  canvas.dataset.ascendancySelected = String(ascendPortraits.filter((portrait) => portrait.selected).length);
  canvas.dataset.background = backgroundDef ? '1' : '0';
  if (treeView.buildId !== build.id) {
    treeView.buildId = build.id;
    treeView.k = 1;
    treeView.tx = 0;
    treeView.ty = 0;
    // Open on the part of the tree this build actually uses. A full-tree
    // fit at 100% makes a 37-unit node icon sub-pixel (just a tiny ring), so
    // the default camera frames the allocated path at a readable zoom while
    // Reset still remains a full-tree fit.
    const usedEntries = entries.filter((entry) => entry.allocated);
    if (usedEntries.length) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const entry of usedEntries) {
        if (entry.x < minX) minX = entry.x;
        if (entry.y < minY) minY = entry.y;
        if (entry.x > maxX) maxX = entry.x;
        if (entry.y > maxY) maxY = entry.y;
      }
      const spanX = Math.max(maxX - minX, width * 0.08);
      const spanY = Math.max(maxY - minY, height * 0.08);
      treeView.k = Math.max(2.6, Math.min(6.5, Math.min(width / (spanX * 1.45), height / (spanY * 1.45))));
      treeView.tx = width / 2 - ((minX + maxX) / 2) * treeView.k;
      treeView.ty = height / 2 - ((minY + maxY) / 2) * treeView.k;
    }
    const focusZoomLabel = byId('pb-tree-zoom-label');
    if (focusZoomLabel) focusZoomLabel.textContent = `${Math.round(treeView.k * 100)}%`;
  }
  canvas.dataset.view = `${treeView.k.toFixed(4)},${treeView.tx.toFixed(2)},${treeView.ty.toFixed(2)}`;
  updateTreeHighlights();
  const resize = () => resizeTreeArtCanvas();
  if (typeof ResizeObserver === 'function') {
    treeRuntime.resizeObserver = new ResizeObserver(resize);
    treeRuntime.resizeObserver.observe(canvas);
  }
  resize();
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
      zoomTreeAt(treeView.k * Math.exp(-delta * 0.0012), event.clientX, event.clientY, true);
    },
    { passive: false }
  );
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    clearTreeHover();
    treeDrag = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY, moved: false };
    canvas.classList.add('is-panning');
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is optional */
    }
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (treeDrag && treeDrag.pointerId === event.pointerId && treeRuntime?.mode === 'art') {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        treeView.tx += ((event.clientX - treeDrag.lastX) / rect.width) * treeRuntime.width;
        treeView.ty += ((event.clientY - treeDrag.lastY) / rect.height) * treeRuntime.height;
        treeDrag.lastX = event.clientX;
        treeDrag.lastY = event.clientY;
        treeDrag.moved = true;
        applyTreeView(true);
      }
      return;
    }
    hoverTreeArtAt(event.clientX, event.clientY);
  });
  const endDrag = (event) => {
    if (!treeDrag || treeDrag.pointerId !== event.pointerId) return;
    const moved = treeDrag.moved;
    treeDrag = null;
    canvas.classList.remove('is-panning');
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer capture is optional */
    }
    if (moved) {
      clearTimeout(treeArtRefreshTimer);
      treeArtRefreshTimer = null;
      drawTreeArt();
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => {
    if (!treeDrag) clearTreeHover();
  });
}

function resizeTreeArtCanvas() {
  const runtime = treeRuntime;
  if (!runtime || runtime.mode !== 'art' || !runtime.canvas?.isConnected) return;
  const rect = runtime.canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = rect.width > 0 ? rect.width : runtime.width;
  const cssHeight = rect.height > 0 ? rect.height : runtime.height;
  const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
  if (runtime.canvas.width !== pixelWidth || runtime.canvas.height !== pixelHeight) {
    runtime.canvas.width = pixelWidth;
    runtime.canvas.height = pixelHeight;
  }
  drawTreeArt();
}

function drawTreeArtCrop(ctx, image, rect, x, y, scale, alpha = 1) {
  if (!image || !rect || !image.naturalWidth) return;
  const [sx, sy, sw, sh, logicalW, logicalH] = rect;
  const dw = (logicalW || sw) * scale * 2;
  const dh = (logicalH || sh) * scale * 2;
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, sx, sy, sw, sh, x - dw / 2, y - dh / 2, dw, dh);
  ctx.globalAlpha = 1;
}

function drawTreeArtSized(ctx, image, rect, x, y, scale, width, height, alpha = 1) {
  if (!image || !rect || !width || !height) return;
  const [sx, sy, sw, sh] = rect;
  const dw = width * scale * 2;
  const dh = height * scale * 2;
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, sx, sy, sw, sh, x - dw / 2, y - dh / 2, dw, dh);
  ctx.globalAlpha = 1;
}

function tintTreeArtSprite(image, rect, color) {
  if (!image?.naturalWidth || !rect) return null;
  let byColor = treeTintedSpriteCache.get(image);
  if (!byColor) {
    byColor = new Map();
    treeTintedSpriteCache.set(image, byColor);
  }
  const [sx, sy, sw, sh] = rect;
  const key = `${color}|${Math.round(sx)},${Math.round(sy)},${Math.round(sw)},${Math.round(sh)}`;
  const cached = byColor.get(key);
  if (cached) return cached;
  const width = Math.max(1, Math.round(sw));
  const height = Math.max(1, Math.round(sh));
  const tinted = document.createElement('canvas');
  tinted.width = width;
  tinted.height = height;
  const tintedCtx = tinted.getContext('2d');
  if (!tintedCtx) return null;
  tintedCtx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  // Keep the sprite's alpha silhouette (so the node frame shape is unchanged)
  // but replace its normal gold colour with the weapon-set colour. This is
  // the canvas equivalent of PoB drawing its active node overlay tinted.
  tintedCtx.globalCompositeOperation = 'source-in';
  tintedCtx.fillStyle = color;
  tintedCtx.fillRect(0, 0, width, height);
  tintedCtx.globalCompositeOperation = 'source-over';
  byColor.set(key, tinted);
  return tinted;
}

function treeArtNodeAngle(tree, node) {
  const group = tree.groups?.[node[8]];
  if (!group) return 0;
  let angle = Math.atan2(node[1] - group[0], -(node[2] - group[1]));
  if (angle < 0) angle += Math.PI * 2;
  return angle;
}

function buildPoe2TexturedConnectors(tree, art, allocated, images, mapX, mapY) {
  const assets = art.connectorAssets || {};
  const rows = tree.connectionRows || [];
  if (!rows.length) return [];
  const nodeByHash = new Map(tree.nodes.map((node) => [Number(node[0]), node]));
  const out = [];
  const arc = (arcAngle, orbit, xScale, yScale, startAngle, connector, mirrored) => {
    connector.type = `Orbit${orbit}`;
    const clipAngle = Math.PI / 4 - arcAngle / 2;
    const p = 1 - Math.max(Math.tan(clipAngle), 0);
    let angle = startAngle - clipAngle;
    if (mirrored) angle += arcAngle;
    connector.vert = {};
    for (const state of ['Normal', 'Active']) {
      const asset = assets[`${connector.connectionArt}${connector.type}${state}`];
      if (!asset) return false;
      const size = asset.width;
      const oX = size * Math.SQRT2 * Math.sin(angle + Math.PI / 4);
      const oY = size * Math.SQRT2 * -Math.cos(angle + Math.PI / 4);
      const cX = xScale + oX;
      const cY = yScale + oY;
      const vert = [
        xScale, yScale,
        cX + (size * Math.sin(angle) - oX) * p, cY + (size * -Math.cos(angle) - oY) * p,
        cX, cY,
        cX + (size * Math.cos(angle) - oX) * p, cY + (size * Math.sin(angle) - oY) * p
      ];
      if (mirrored) {
        const t0 = vert[2];
        const t1 = vert[3];
        vert[2] = vert[6];
        vert[3] = vert[7];
        vert[6] = t0;
        vert[7] = t1;
      }
      connector.vert[state] = vert;
    }
    connector.c = [1, 1, 0, p, 0, 0, p, 0];
    return true;
  };
  const buildOne = (node1, node2, connection) => {
    const connectionArt = node1[16] || node2[16] || (node1[6] ? 'CharacterAscendancy' : 'Character');
    const connector = { connectionArt, type: '', vert: {}, c: null };
    const orbitAbs = Math.abs(connection.orbit);
    const hasOfficialCentre = Number.isFinite(connection.orbitX) && Number.isFinite(connection.orbitY);
    if (connection.orbit !== 0 && (hasOfficialCentre || tree.orbitRadii?.[orbitAbs] !== undefined)) {
      const dx = node2[1] - node1[1];
      const dy = node2[2] - node1[2];
      const dist = Math.hypot(dx, dy);
      let cx = connection.orbitX;
      let cy = connection.orbitY;
      let usable = hasOfficialCentre;
      if (!hasOfficialCentre) {
        const r = tree.orbitRadii[orbitAbs];
        if (dist > 0 && dist < r * 2) {
          const perp = Math.sqrt(r * r - (dist * dist) / 4) * (connection.orbit > 0 ? 1 : -1);
          cx = node1[1] + dx / 2 + (perp * dy) / dist;
          cy = node1[2] + dy / 2 - (perp * dx) / dist;
          usable = true;
        }
      }
      if (usable && dist > 0) {
        let a1 = Math.atan2(node1[2] - cy, node1[1] - cx);
        let a2 = Math.atan2(node2[2] - cy, node2[1] - cx);
        if (a1 > a2) [a1, a2] = [a2, a1];
        let arcAngle = a2 - a1;
        if (arcAngle >= Math.PI) {
          [a1, a2] = [a2, a1];
          arcAngle = Math.PI * 2 - arcAngle;
        }
        a1 += Math.PI / 2;
        if (arcAngle <= Math.PI) {
          let second = null;
          if (arcAngle > Math.PI / 2) {
            arcAngle /= 2;
            second = { connectionArt, type: '', vert: {}, c: null };
            if (!arc(arcAngle, orbitAbs, cx, cy, a1, second, true)) return [];
          }
          if (!arc(arcAngle, orbitAbs, cx, cy, a1, connector, false)) return [];
          return second ? [connector, second] : [connector];
        }
      }
    } else if (node1[8] === node2[8] && node1[9] === node2[9] && connection.orbit === 0) {
      const group = tree.groups?.[node1[8]];
      if (group) {
        let a1 = treeArtNodeAngle(tree, node1);
        let a2 = treeArtNodeAngle(tree, node2);
        if (a1 > a2) [a1, a2] = [a2, a1];
        let arcAngle = a2 - a1;
        if (arcAngle >= Math.PI) {
          [a1, a2] = [a2, a1];
          arcAngle = Math.PI * 2 - arcAngle;
        }
        if (arcAngle <= Math.PI) {
          let second = null;
          if (arcAngle > Math.PI / 2) {
            arcAngle /= 2;
            second = { connectionArt, type: '', vert: {}, c: null };
            if (!arc(arcAngle, node1[9], group[0], group[1], a1, second, true)) return [];
          }
          if (!arc(arcAngle, node1[9], group[0], group[1], a1, connector, false)) return [];
          return second ? [connector, second] : [connector];
        }
      }
    }
    const lineArt = assets[`${connectionArt}LineConnectorNormal`];
    if (!lineArt) return [];
    connector.type = 'LineConnector';
    const vx = node2[1] - node1[1];
    const vy = node2[2] - node1[2];
    const dist = Math.hypot(vx, vy) || 1;
    const factor = (lineArt.height * 0.5) / dist;
    const nx = vx * factor;
    const ny = vy * factor;
    const endS = dist / lineArt.width;
    const vert = [
      node1[1] - ny, node1[2] + nx,
      node1[1] + ny, node1[2] - nx,
      node2[1] + ny, node2[2] - nx,
      node2[1] - ny, node2[2] + nx
    ];
    if (endS > 1.0001) {
      // The official straight-line texture is finite (13xx px). GGG/PoB2
      // repeat it when a node pair is farther apart; Canvas2D's affine quad
      // draw does not wrap UVs, which left a gap at the far end of long
      // connections. Tile the line quad into ceil(endS) seamless segments.
      const count = Math.ceil(endS);
      const parts = [];
      const along = (a, b, t) => [vert[a] + (vert[b] - vert[a]) * t, vert[a + 1] + (vert[b + 1] - vert[a + 1]) * t];
      for (let i = 0; i < count; i += 1) {
        const t0 = i / count;
        const t1 = (i + 1) / count;
        const a0 = along(0, 6, t0);
        const a1 = along(2, 4, t0);
        const b1 = along(2, 4, t1);
        const b0 = along(0, 6, t1);
        const seg = [a0[0], a0[1], a1[0], a1[1], b1[0], b1[1], b0[0], b0[1]];
        parts.push({ connectionArt, type: 'LineConnector', vert: { Normal: seg, Active: seg }, c: [0, 1, 0, 0, 1, 0, 1, 1] });
      }
      return parts;
    }
    connector.vert = { Normal: vert, Active: vert };
    connector.c = [0, 1, 0, 0, endS, 0, endS, 1];
    return [connector];
  };
  for (const [fromHash, toHash, connectionOrbit, orbitX, orbitY] of rows) {
    const node1 = nodeByHash.get(Number(fromHash));
    const node2 = nodeByHash.get(Number(toHash));
    if (!node1 || !node2) continue;
    const state = allocated.has(Number(fromHash)) && allocated.has(Number(toHash)) ? 'Active' : 'Normal';
    for (const connector of buildOne(node1, node2, {
      orbit: Number(connectionOrbit) || 0,
      orbitX: Number.isFinite(Number(orbitX)) ? Number(orbitX) : NaN,
      orbitY: Number.isFinite(Number(orbitY)) ? Number(orbitY) : NaN
    })) {
      const asset = assets[`${connector.connectionArt}${connector.type}${state}`];
      const image = asset ? images[asset.file] : null;
      const vert = connector.vert[state];
      if (!asset || !image || !vert) continue;
      out.push({
        image,
        state,
        from: Number(fromHash),
        to: Number(toHash),
        c: connector.c,
        verts: [
          mapX(vert[0]), mapY(vert[1]), mapX(vert[2]), mapY(vert[3]),
          mapX(vert[4]), mapY(vert[5]), mapX(vert[6]), mapY(vert[7])
        ]
      });
    }
  }
  return out;
}

function buildPoe1TexturedConnectors(tree, art, allocated, images, mapX, mapY) {
  // Follow PoB's BuildArc/BuildConnector exactly: these are its legacy
  // single-arc individual connector images, not the multi-arc 3_29 line
  // atlas. `width`/`height` are the actual PNG dimensions PoB's LoadImage
  // assigns. The 3_29 atlas Orbit3Normal contains three arcs at a different
  // scale and does not meet the nodes at PoB's quad positions.
  const legacy = art.legacyConnectors;
  if (!legacy) return [];
  const angleOf = (node) =>
    orbitAngleRadians(tree.skillsPerOrbit?.[node[9]] || 1, node[10]);
  const toMapped = (verts) => [
    mapX(verts[0]), mapY(verts[1]), mapX(verts[2]), mapY(verts[3]),
    mapX(verts[4]), mapY(verts[5]), mapX(verts[6]), mapY(verts[7])
  ];
  const out = [];
  const nodeByHash = new Map(tree.nodes.map((node) => [Number(node[0]), node]));
  for (const [fromHash, toHash] of tree.edges || []) {
    const node1 = nodeByHash.get(Number(fromHash));
    const node2 = nodeByHash.get(Number(toHash));
    if (!node1 || !node2) continue;
    const state = allocated.has(Number(fromHash)) && allocated.has(Number(toHash)) ? 'Active' : 'Normal';
    const c = [1, 1, 0, 0, 0, 0, 0, 0];
    if (node1[8] === node2[8] && node1[9] === node2[9]) {
      let first = node1;
      let second = node2;
      let a1 = angleOf(first);
      let a2 = angleOf(second);
      if (a1 > a2) {
        [first, second] = [second, first];
        [a1, a2] = [a2, a1];
      }
      let arcAngle = a2 - a1;
      if (arcAngle >= Math.PI) {
        [first, second] = [second, first];
        [a1, a2] = [a2, a1];
        arcAngle = Math.PI * 2 - arcAngle;
      }
      if (arcAngle <= Math.PI && arcAngle > 0) {
        const group = tree.groups?.[first[8]];
        if (!group) continue;
        const arcs = [];
        let primaryAngle = arcAngle;
        if (arcAngle > Math.PI / 2) {
          primaryAngle = arcAngle / 2;
          arcs.push({ angle: primaryAngle, mirrored: true });
        }
        arcs.push({ angle: primaryAngle, mirrored: false });
        for (const part of arcs) {
          const artName = `Orbit${first[9]}${state}`;
          const definition = legacy[artName] || legacy[`Orbit${first[9]}Normal`];
          const image = images[artName] || images[`Orbit${first[9]}Normal`];
          if (!definition || !image) continue;
          const clipAngle = Math.PI / 4 - part.angle / 2;
          const p = 1 - Math.max(Math.tan(clipAngle), 0);
          const size = definition.width * 2 * 1.33;
          let angle = a1 - clipAngle;
          if (part.mirrored) angle += part.angle;
          const ox = size * Math.SQRT2 * Math.sin(angle + Math.PI / 4);
          const oy = size * Math.SQRT2 * -Math.cos(angle + Math.PI / 4);
          const cx = group[0] + ox;
          const cy = group[1] + oy;
          const verts = [
            group[0], group[1],
            cx + (size * Math.sin(angle) - ox) * p, cy + (size * -Math.cos(angle) - oy) * p,
            cx, cy,
            cx + (size * Math.cos(angle) - ox) * p, cy + (size * Math.sin(angle) - oy) * p
          ];
          if (part.mirrored) {
            const tx = verts[2], ty = verts[3];
            verts[2] = verts[6]; verts[3] = verts[7];
            verts[6] = tx; verts[7] = ty;
          }
          out.push({
            image, state, from: Number(fromHash), to: Number(toHash), c: [1, 1, 0, p, 0, 0, p, 0],
            verts: toMapped(verts)
          });
        }
        continue;
      }
    }
    const normal = legacy.LineConnectorNormal;
    const artName = state === 'Active' && legacy.LineConnectorActive ? 'LineConnectorActive' : 'LineConnectorNormal';
    const image = images[artName] || images.LineConnectorNormal;
    if (!normal || !image) continue;
    const vx = node2[1] - node1[1];
    const vy = node2[2] - node1[2];
    const dist = Math.hypot(vx, vy);
    if (!dist) continue;
    const thickness = normal.height * 1.33;
    const k = thickness / dist;
    const nx = vx * k;
    const ny = vy * k;
    const endS = dist / (normal.width * 1.33);
    const vert = [
      node1[1] - ny, node1[2] + nx,
      node1[1] + ny, node1[2] - nx,
      node2[1] + ny, node2[2] - nx,
      node2[1] - ny, node2[2] + nx
    ];
    if (endS > 1.0001) {
      // PoB's straight-line texture is finite and repeats when the
      // connection is longer than the texture. Canvas2D does not wrap UVs,
      // so tile the line exactly like the PoE2 connector renderer does:
      // ceil(endS) seamless segments, each mapped to the full texture 0..1.
      const count = Math.ceil(endS);
      const along = (a, b, t) => [
        vert[a] + (vert[b] - vert[a]) * t,
        vert[a + 1] + (vert[b + 1] - vert[a + 1]) * t
      ];
      for (let i = 0; i < count; i += 1) {
        const t0 = i / count;
        const t1 = (i + 1) / count;
        const a0 = along(0, 6, t0);
        const a1 = along(2, 4, t0);
        const b1 = along(2, 4, t1);
        const b0 = along(0, 6, t1);
        out.push({
          image, state, from: Number(fromHash), to: Number(toHash),
          c: [0, 1, 0, 0, 1, 0, 1, 1],
          verts: toMapped([a0[0], a0[1], a1[0], a1[1], b1[0], b1[1], b0[0], b0[1]])
        });
      }
      continue;
    }
    out.push({
      image, state, from: Number(fromHash), to: Number(toHash),
      c: [0, 1, 0, 0, endS, 0, endS, 1],
      verts: toMapped(vert)
    });
  }
  return out;
}

function drawTreeArtTexturedQuad(ctx, image, verts, c, sourceRect = null) {
  if (!image?.naturalWidth) return;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const sx = sourceRect ? sourceRect[0] : 0;
  const sy = sourceRect ? sourceRect[1] : 0;
  const sw = sourceRect ? sourceRect[2] : w;
  const sh = sourceRect ? sourceRect[3] : h;
  const uv = [
    [sx + c[0] * sw, sy + c[1] * sh], [sx + c[2] * sw, sy + c[3] * sh],
    [sx + c[4] * sw, sy + c[5] * sh], [sx + c[6] * sw, sy + c[7] * sh]
  ];
  const pts = [[verts[0], verts[1]], [verts[2], verts[3]], [verts[4], verts[5]], [verts[6], verts[7]]];
  // Canvas2D has no native textured quad: draw the two triangles with an
  // affine texture transform (the same PoB connector quads are triangles in
  // spirit; expand by a hair to avoid an AA seam on the shared diagonal).
  for (const tri of [[0, 1, 2], [0, 2, 3]]) {
    const d = tri.map((i) => pts[i]);
    const s = tri.map((i) => uv[i]);
    const cx = (d[0][0] + d[1][0] + d[2][0]) / 3;
    const cy = (d[0][1] + d[1][1] + d[2][1]) / 3;
    const e = d.map(([x, y]) => [cx + (x - cx) * 1.006, cy + (y - cy) * 1.006]);
    const ux = e[1][0] - e[0][0];
    const uy = e[1][1] - e[0][1];
    const vx = e[2][0] - e[0][0];
    const vy = e[2][1] - e[0][1];
    let sx1 = s[1][0] - s[0][0];
    let sy1 = s[1][1] - s[0][1];
    let sx2 = s[2][0] - s[0][0];
    let sy2 = s[2][1] - s[0][1];
    const det = sx1 * sy2 - sx2 * sy1;
    if (Math.abs(det) < 1e-9) continue;
    // The 0.6% expansion is applied to both clip and texture affine so the
    // shared triangle edge overlaps instead of showing an anti-aliased seam.
    const a = (ux * sy2 - vx * sy1) / det;
    const cc = (vx * sx1 - ux * sx2) / det;
    const b = (uy * sy2 - vy * sy1) / det;
    const dd = (vy * sx1 - uy * sx2) / det;
    const ee = e[0][0] - (a * s[0][0] + cc * s[0][1]);
    const ff = e[0][1] - (b * s[0][0] + dd * s[0][1]);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(e[0][0], e[0][1]);
    ctx.lineTo(e[1][0], e[1][1]);
    ctx.lineTo(e[2][0], e[2][1]);
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, cc, dd, ee, ff);
    ctx.drawImage(image, 0, 0);
    ctx.restore();
  }
}

function unitSquareHomography(points) {
  const u = [0, 0, 1, 1];
  const v = [0, 1, 1, 0];
  const a = [];
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = points[i];
    a.push([u[i], v[i], 1, 0, 0, 0, -u[i] * x, -v[i] * x, x]);
    a.push([0, 0, 0, u[i], v[i], 1, -u[i] * y, -v[i] * y, y]);
  }
  for (let col = 0; col < 8; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 8; row += 1) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    if (Math.abs(a[pivot][col]) < 1e-10) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const div = a[col][col];
    for (let j = col; j < 9; j += 1) a[col][j] /= div;
    for (let row = 0; row < 8; row += 1) {
      if (row === col) continue;
      const k = a[row][col];
      for (let j = col; j < 9; j += 1) a[row][j] -= k * a[col][j];
    }
  }
  return a.map((row) => row[8]);
}

function mapUnitSquare(h, u, v) {
  const d = h[6] * u + h[7] * v + 1;
  return [
    (h[0] * u + h[1] * v + h[2]) / d,
    (h[3] * u + h[4] * v + h[5]) / d
  ];
}

function drawTreeArtProjectiveQuad(ctx, image, verts, c, sourceRect = null, steps = 4) {
  if (!image?.naturalWidth) return;
  const destH = unitSquareHomography([
    [verts[0], verts[1]], [verts[2], verts[3]], [verts[4], verts[5]], [verts[6], verts[7]]
  ]);
  const texH = unitSquareHomography([
    [c[0], c[1]], [c[2], c[3]], [c[4], c[5]], [c[6], c[7]]
  ]);
  if (!destH || !texH) {
    drawTreeArtTexturedQuad(ctx, image, verts, c, sourceRect);
    return;
  }
  // Canvas2D has affine transforms only. Tessellate the homography so each
  // PoB1 orbit quad's curved texture remains attached to its two nodes.
  for (let i = 0; i < steps; i += 1) {
    for (let j = 0; j < steps; j += 1) {
      const u0 = i / steps, u1 = (i + 1) / steps;
      const v0 = j / steps, v1 = (j + 1) / steps;
      const d = [
        mapUnitSquare(destH, u0, v0), mapUnitSquare(destH, u1, v0),
        mapUnitSquare(destH, u1, v1), mapUnitSquare(destH, u0, v1)
      ].flat();
      const t = [
        mapUnitSquare(texH, u0, v0), mapUnitSquare(texH, u1, v0),
        mapUnitSquare(texH, u1, v1), mapUnitSquare(texH, u0, v1)
      ].flat();
      drawTreeArtTexturedQuad(ctx, image, d, t, sourceRect);
    }
  }
}

function scheduleTreeArtRefresh(delay = 110) {
  // Debounce, not a throttle: never rebuild the crisp viewport while the
  // pointer/wheel is still moving. Only the cached full-tree bitmap is drawn
  // during interaction; the crisp viewport is rendered once the view settles.
  if (treeArtRefreshTimer) clearTimeout(treeArtRefreshTimer);
  treeArtRefreshTimer = setTimeout(() => {
    treeArtRefreshTimer = null;
    if (treeRuntime?.mode === 'art') drawTreeArt();
  }, delay);
}

function releaseTreeArtMemory() {
  if (treeArtRefreshTimer) {
    clearTimeout(treeArtRefreshTimer);
    treeArtRefreshTimer = null;
  }
  const released = new Set();
  const releaseCanvas = (canvas) => {
    if (!canvas || released.has(canvas)) return;
    released.add(canvas);
    // Setting either dimension resets the backing store. Explicitly shrink
    // large canvases so hiding Builds/leaving the tree does not retain their
    // CPU/GPU raster memory until a GC that may not run while idle.
    canvas.width = 1;
    canvas.height = 1;
  };
  for (const world of treeWorldCaches.values()) releaseCanvas(world?.canvas);
  treeWorldCaches.clear();
  const runtime = treeRuntime;
  if (runtime) {
    try {
      runtime.resizeObserver?.disconnect?.();
    } catch {
      /* window is being hidden; observer cleanup is best effort */
    }
    releaseCanvas(runtime.worldCache?.canvas);
    releaseCanvas(runtime.sceneCache?.canvas);
    const canvas = runtime.canvas;
    if (canvas) {
      releaseCanvas(canvas);
      canvas.dataset.memoryReleased = '1';
    }
    runtime.worldCache = null;
    runtime.sceneCache = null;
  }
  // Once the in-flight loaders are done too, drop the decoded image sheets and
  // parsed tree maps. They are only needed while the tree view itself is live;
  // reopening the tab loads them again on demand.
  if (!treeArtLoading.size && !treeDataPending.size && !treeArtManifestPending.size) {
    treeImageCache.clear();
    treeImagePromises.clear();
    treeArtManifests.clear();
    treeDataCache.clear();
    treeArtReadyKey = '';
  }
  treeRuntime = null;
  treeDrag = null;
  if (released.size) {
    document.documentElement.dataset.treeArtReleases = String(
      (Number(document.documentElement.dataset.treeArtReleases) || 0) + 1
    );
  }
}

function drawTreeArtPreview() {
  const runtime = treeRuntime;
  const cached = runtime?.sceneCache;
  if (!runtime || runtime.mode !== 'art' || !runtime.canvas) return;
  runtime.previewFrames = (runtime.previewFrames || 0) + 1;
  runtime.canvas.dataset.previewFrames = String(runtime.previewFrames);
  const world = runtime.worldCache;
  const useWorld = Boolean(world?.canvas);
  if (!useWorld && !cached?.canvas) return;
  const canvas = runtime.canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) return;
  const cw = canvas.width;
  const ch = canvas.height;
  if (useWorld) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = runtime.game === 'poe1' ? '#040404' : '#040507';
    ctx.fillRect(0, 0, cw, ch);
    const ratio = treeView.k / (world.k || 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(
      world.canvas,
      (cw / runtime.width) * treeView.tx,
      (ch / runtime.height) * treeView.ty,
      world.cw * ratio,
      world.ch * ratio
    );
    // The full-tree bitmap is intentionally cheap during movement. If a
    // crisply rendered viewport from the same/higher zoom exists, lay it over
    // the matching world area too: already-visited pixels stay sharp while
    // newly revealed areas are filled from the full-tree bitmap instead of
    // showing a radial background or waiting for another expensive redraw.
    if (cached?.canvas && (cached.k || 1) >= (world.k || 1)) {
      const crispRatio = treeView.k / (cached.k || 1);
      const sx0 = cached.cw / (cached.width || runtime.width || 1);
      const sy0 = cached.ch / (cached.height || runtime.height || 1);
      const sx = cw / (runtime.width || 1);
      const sy = ch / (runtime.height || 1);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        cached.canvas,
        sx * (treeView.tx - cached.tx * crispRatio),
        sy * (treeView.ty - cached.ty * crispRatio),
        cached.cw * (sx / sx0) * crispRatio,
        cached.ch * (sy / sy0) * crispRatio
      );
    }
    return;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  // Fast interactive preview: transform the previous crisp viewport bitmap
  // with a GPU-composited drawImage instead of re-rendering thousands of
  // nodes/connector quads during every pan/wheel event. A crisp frame is
  // scheduled once movement stops; hover rings come back with that frame.
  const isPoe1 = runtime.game === 'poe1';
  const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.49, 0, cw * 0.5, ch * 0.49, Math.max(cw, ch) * 0.7);
  bg.addColorStop(0, isPoe1 ? '#12100d' : '#13131a');
  bg.addColorStop(0.52, isPoe1 ? '#0b0907' : '#0a0c11');
  bg.addColorStop(1, isPoe1 ? '#040404' : '#040507');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);
  const ratio = treeView.k / (cached.k || 1);
  const sx0 = cached.cw / (cached.width || runtime.width || 1);
  const sy0 = cached.ch / (cached.height || runtime.height || 1);
  const sx = cw / (runtime.width || 1);
  const sy = ch / (runtime.height || 1);
  const offsetX = sx * (treeView.tx - cached.tx * ratio);
  const offsetY = sy * (treeView.ty - cached.ty * ratio);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(
    cached.canvas,
    offsetX,
    offsetY,
    cached.cw * (sx / sx0) * ratio,
    cached.ch * (sy / sy0) * ratio
  );
}

function drawTreeArtLegacy() {
  const runtime = treeRuntime;
  if (!runtime || runtime.mode !== 'art' || !runtime.canvas?.isConnected) return;
  const { canvas, width, height, entries, images, scale } = runtime;
  if (!canvas.width || !canvas.height) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.49, 0, cw * 0.5, ch * 0.49, Math.max(cw, ch) * 0.7);
  bg.addColorStop(0, '#13131a');
  bg.addColorStop(0.52, '#0a0c11');
  bg.addColorStop(1, '#040507');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(cw / width, 0, 0, ch / height, 0, 0);
  ctx.save();
  ctx.translate(treeView.tx, treeView.ty);
  ctx.scale(treeView.k, treeView.k);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const backgroundSprite = runtime.backgroundDef?.sprites?.Class0;
  if (images.background && backgroundSprite) {
    drawTreeArtCrop(ctx, images.background, backgroundSprite, runtime.centerX, runtime.centerY, scale, 0.96);
  }
  if (images.groupBackground && runtime.ringSprite) {
    drawTreeArtCrop(ctx, images.groupBackground, runtime.ringSprite, runtime.centerX, runtime.centerY, scale, 0.8);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(64, 50, 33, 0.76)';
  ctx.lineWidth = 0.55;
  ctx.stroke(runtime.edgePath);
  ctx.strokeStyle = 'rgba(164, 128, 76, 0.32)';
  ctx.lineWidth = 0.18;
  ctx.stroke(runtime.edgePath);
  ctx.save();
  ctx.shadowColor = 'rgba(255, 183, 64, 0.76)';
  ctx.shadowBlur = 3.5;
  ctx.strokeStyle = 'rgba(246, 185, 78, 0.92)';
  ctx.lineWidth = 0.64;
  ctx.stroke(runtime.allocatedPath);
  ctx.restore();
  const fallbackColors = ['#758093', '#d7ae64', '#f28b4f', '#b17dff', '#5ec2ca', '#e2ac48', '#bc92ff', '#bda16b'];
  for (const entry of runtime.drawOrder) {
    if (entry.kind === 3 && entry.activeSprite) {
      drawTreeArtCrop(
        ctx,
        images.mastery,
        entry.activeSprite,
        entry.x,
        entry.y,
        scale,
        1
      );
      continue;
    }
    if (entry.iconSprite) {
      drawTreeArtCrop(ctx, images.skills, entry.iconSprite, entry.x, entry.y, scale, entry.allocated ? 1 : 0.68);
    } else {
      ctx.beginPath();
      ctx.fillStyle = fallbackColors[entry.kind] || '#778091';
      ctx.globalAlpha = entry.allocated ? 0.95 : 0.5;
      ctx.arc(entry.x, entry.y, Math.min(0.9, entry.ringRadius * 0.54), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const frame = entry.allocated ? entry.frameAlloc : entry.frameNormal;
    if (frame) drawTreeArtCrop(ctx, images.frame, frame, entry.x, entry.y, scale, entry.allocated ? 1 : 0.84);
  }
  const hover = runtime.hoverIndex !== null ? entries[runtime.hoverIndex] : null;
  const similar = hover && state.treeHoverSimilar ? runtime.groupMap.get(hover.similarKey) || [] : [];
  const ring = (entry, color, lineWidth, blur, alpha, radiusMul) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(entry.x, entry.y, entry.ringRadius * radiusMul, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.stroke();
    ctx.restore();
  };
  for (const entry of similar) {
    if (entry.index !== runtime.hoverIndex) {
      ring(entry, 'rgba(16, 8, 2, 0.92)', 1.6, 0, 0.95, 1.4);
      ring(entry, '#ffc15c', 1.05, 6, 1, 1.34);
    }
  }
  for (const entry of entries) {
    if (runtime.searchMatches.has(entry.index)) ring(entry, '#5ed9ff', 0.74, 5, 0.96, 1.09);
  }
  if (hover) ring(hover, '#fff0c2', 1.02, 6, 1, 1.14);
  ctx.restore();
  canvas.dataset.hoverIndex = runtime.hoverIndex === null ? '' : String(runtime.hoverIndex);
  canvas.dataset.similar = String(similar.length);
  canvas.dataset.searchMatches = String(runtime.searchMatches.size);
}

function drawTreeArtNatural(ctx, image, x, y, scale, alpha = 1) {
  if (!image || !image.naturalWidth || !image.naturalHeight) return;
  const dw = image.naturalWidth * scale * 1.33 * 2;
  const dh = image.naturalHeight * scale * 1.33 * 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight, x - dw / 2, y - dh / 2, dw, dh);
  ctx.restore();
}

function drawTreeArtMirroredHalf(ctx, image, sprite, x, y, scale, alpha = 1) {
  if (!image || !sprite || !image.naturalWidth) return;
  const [sx, sy, sw, sh] = sprite;
  const unitW = sw * scale * 1.33;
  const unitH = sh * scale * 1.33;
  const dw = unitW * 2;
  const dh = unitH * 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, sx, sy, sw, sh, x - unitW, y - dh, dw, dh);
  ctx.translate(0, y + unitH);
  ctx.scale(1, -1);
  ctx.drawImage(image, sx, sy, sw, sh, -unitW, -dh / 2, dw, dh);
  ctx.restore();
}

function drawTreeArtHighlightOverlay(ctx, runtime, entries) {
  const hover = runtime.hoverIndex !== null ? entries[runtime.hoverIndex] : null;
  const similar = hover && state.treeHoverSimilar ? runtime.groupMap.get(hover.similarKey) || [] : [];
  const ring = (entry, color, lineWidth, blur, alpha, radiusMul) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(entry.x, entry.y, entry.ringRadius * radiusMul, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.stroke();
    ctx.restore();
  };
  for (const entry of similar) {
    if (entry.index !== runtime.hoverIndex) {
      ring(entry, 'rgba(16, 8, 2, 0.92)', 1.6, 0, 0.95, 1.4);
      ring(entry, '#ffc15c', 1.05, 6, 1, 1.34);
    }
  }
  for (const entry of entries) {
    if (runtime.searchMatches.has(entry.index)) ring(entry, '#5ed9ff', 0.74, 5, 0.96, 1.09);
  }
  if (hover) ring(hover, '#fff0c2', 1.02, 6, 1, 1.14);
  const canvas = runtime.canvas;
  canvas.dataset.hoverIndex = runtime.hoverIndex === null ? '' : String(runtime.hoverIndex);
  canvas.dataset.similar = String(similar.length);
  canvas.dataset.searchMatches = String(runtime.searchMatches.size);
}

function buildTreeWorldCache(cw, ch) {
  const runtime = treeRuntime;
  if (!runtime || runtime.mode !== 'art' || runtime._buildingWorld) return null;
  // Render the full tree once at a fixed high resolution (not once per wheel
  // step). Panning and zooming only transform this bitmap afterwards.
  // The old 8M-pixel cap only gave ~1.3× world resolution on a maximized
  // window, so the normal zoomed-out view was enlarged from that bitmap and
  // looked soft. Keep a 32M-pixel full-tree raster instead (~128 MB) and use
  // it for panning at every zoom; crisp viewport renders still handle deeper
  // zoom once movement stops.
  const buildStarted = performance.now();
  const desiredK = treeView.k >= 2.6 && treeView.k <= 4.001 ? treeView.k : 2.6;
  const areaK = Math.sqrt(TREE_WORLD_PIXEL_BUDGET / Math.max(1, cw * ch));
  const k = Math.max(1, Math.min(desiredK, areaK));
  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = Math.max(1, Math.round(cw * k));
  worldCanvas.height = Math.max(1, Math.round(ch * k));
  const saved = {
    canvas: runtime.canvas,
    width: runtime.width,
    height: runtime.height,
    k: treeView.k,
    tx: treeView.tx,
    ty: treeView.ty,
    hover: runtime.hoverIndex,
    search: runtime.searchMatches,
    scene: runtime.sceneCache
  };
  runtime.canvas = worldCanvas;
  treeView.k = 1;
  treeView.tx = 0;
  treeView.ty = 0;
  runtime.hoverIndex = null;
  runtime.searchMatches = new Set();
  runtime.sceneCache = null;
  runtime._buildingWorld = true;
  const key = `${cw}x${ch}`;
  try {
    drawTreeArt();
  } finally {
    runtime._buildingWorld = false;
    runtime.canvas = saved.canvas;
    runtime.width = saved.width;
    runtime.height = saved.height;
    treeView.k = saved.k;
    treeView.tx = saved.tx;
    treeView.ty = saved.ty;
    runtime.hoverIndex = saved.hover;
    runtime.searchMatches = saved.search;
    runtime.sceneCache = saved.scene;
  }
  runtime.worldCache = {
    key,
    k,
    cw: worldCanvas.width,
    ch: worldCanvas.height,
    pixels: worldCanvas.width * worldCanvas.height,
    buildMs: performance.now() - buildStarted,
    canvas: worldCanvas
  };
  return runtime.worldCache;
}

function drawPoe1JewelRings(ctx, runtime) {
  const rings = runtime.jewelRadiusDraws;
  if (!rings?.length) return;
  const images = runtime.jewelRingImages || {};
  const tint = 0.7;
  const t = performance.now() * 0.00003;
  ctx.save();
  for (const ring of rings) {
    const layers = [
      [images.ShadedOuterRing, ring.outer, -0.7],
      [images.ShadedOuterRingFlipped, ring.outer, 0.7]
    ];
    if (ring.inner > 0) {
      layers.push([images.ShadedInnerRing, ring.inner, -0.7]);
      layers.push([images.ShadedInnerRingFlipped, ring.inner, 0.7]);
    }
    for (const [image, size, angle] of layers) {
      if (!image?.naturalWidth || !(size > 0)) continue;
      ctx.save();
      ctx.globalAlpha = tint;
      ctx.translate(ring.x, ring.y);
      ctx.rotate(angle * t);
      ctx.drawImage(image, -size, -size, size * 2, size * 2);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawTreeArt() {
  const runtime = treeRuntime;
  if (!runtime || runtime.mode !== 'art' || (!runtime._buildingWorld && !runtime.canvas?.isConnected)) return;
  const { canvas, width, height, entries, images, scale } = runtime;
  if (!canvas.width || !canvas.height) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cw = canvas.width;
  const ch = canvas.height;
  const isPoe1 = runtime.game === 'poe1';
  if (!runtime._buildingWorld) {
    const worldKey = `${cw}x${ch}`;
    let world = runtime.worldCache;
    if (!world || world.key !== worldKey) {
      const cacheKey = `${runtime.cacheKey}|${worldKey}`;
      world = treeWorldCaches.get(cacheKey) || null;
      if (world) {
        treeWorldCaches.delete(cacheKey);
        treeWorldCaches.set(cacheKey, world);
      } else {
        world = buildTreeWorldCache(cw, ch);
        if (world) {
          treeWorldCaches.set(cacheKey, world);
          // Each full-tree raster is now ~128 MB; keep only the active build
          // so switching builds cannot accumulate huge retained canvases.
          while (treeWorldCaches.size > 1) {
            treeWorldCaches.delete(treeWorldCaches.keys().next().value);
          }
        }
      }
      runtime.worldCache = world;
    }
    if (world && world.key === worldKey) {
      canvas.dataset.worldWidth = String(world.cw);
      canvas.dataset.worldHeight = String(world.ch);
      canvas.dataset.worldK = Number(world.k || 1).toFixed(3);
      canvas.dataset.worldPixels = String(world.pixels || world.cw * world.ch);
      canvas.dataset.worldBuildMs = Number(world.buildMs || 0).toFixed(1);
      // The full-tree bitmap is crisp up to its own pixel scale. Above that,
      // render the visible viewport from the vector/sprite world instead of
      // enlarging this raster. During drags the same full-tree bitmap remains
      // the fast preview at every zoom, then a crisp frame replaces it when
      // the view settles.
      if (treeView.k <= (world.k || 1) + 0.001) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = isPoe1 ? '#040404' : '#040507';
        ctx.fillRect(0, 0, cw, ch);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const worldRatio = treeView.k / (world.k || 1);
        ctx.drawImage(
          world.canvas,
          (cw / width) * treeView.tx,
          (ch / height) * treeView.ty,
          world.cw * worldRatio,
          world.ch * worldRatio
        );
        ctx.setTransform(cw / width, 0, 0, ch / height, 0, 0);
        ctx.save();
        ctx.translate(treeView.tx, treeView.ty);
        ctx.scale(treeView.k, treeView.k);
        drawTreeArtHighlightOverlay(ctx, runtime, entries);
        ctx.restore();
        return;
      }
    }
  }
  const sceneKey = `${cw}x${ch}|${treeView.k.toFixed(5)}|${treeView.tx.toFixed(2)}|${treeView.ty.toFixed(2)}`;
  let cachedScene = runtime.sceneCache?.key === sceneKey ? runtime.sceneCache.canvas : null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (cachedScene) {
    // Hover/search only changes highlight rings: reuse the expensive static
    // tree render (5k DDS icons/frames/connectors) instead of redrawing it on
    // every pointer move. The key above invalidates on resize/zoom/pan/build.
    ctx.drawImage(cachedScene, 0, 0);
  } else {
  const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.49, 0, cw * 0.5, ch * 0.49, Math.max(cw, ch) * 0.7);
  bg.addColorStop(0, isPoe1 ? '#12100d' : '#13131a');
  bg.addColorStop(0.52, isPoe1 ? '#0b0907' : '#0a0c11');
  bg.addColorStop(1, isPoe1 ? '#040404' : '#040507');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(cw / width, 0, 0, ch / height, 0, 0);
  ctx.save();
  ctx.translate(treeView.tx, treeView.ty);
  ctx.scale(treeView.k, treeView.k);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (isPoe1) {
    if (runtime.centerBackground) {
      drawTreeArtNatural(
        ctx,
        runtime.centerBackground.image,
        runtime.centerBackground.x,
        runtime.centerBackground.y,
        scale,
        1
      );
    }
    // PoB's full PoE1 tree shows every ascendancy medallion around the main
    // wheel; the selected ascendancy is bright, all others are half-faded.
    for (const portrait of runtime.ascendPortraits) {
      drawTreeArtCrop(
        ctx,
        portrait.image,
        portrait.sprite,
        portrait.x,
        portrait.y,
        scale * 1.33,
        portrait.selected ? 1 : 0.5
      );
    }
    for (const group of runtime.groupBackgrounds) {
      if (group.half) {
        drawTreeArtMirroredHalf(
          ctx,
          runtime.images.groupBackground,
          group.sprite,
          group.x,
          group.y,
          scale,
          1
        );
      } else {
        drawTreeArtCrop(
          ctx,
          runtime.images.groupBackground,
          group.sprite,
          group.x,
          group.y,
          scale,
          1
        );
      }
    }
  } else {
    if (images.background && runtime.centerSprite) {
      drawTreeArtCrop(ctx, images.background, runtime.centerSprite, runtime.centerX, runtime.centerY, scale, 0.96);
    }
    if (images.groupBackground && runtime.ringSprite) {
      drawTreeArtCrop(ctx, images.groupBackground, runtime.ringSprite, runtime.centerX, runtime.centerY, scale, 0.8);
    }
    for (const portrait of runtime.ascendPortraits) {
      drawTreeArtCrop(
        ctx,
        portrait.image,
        portrait.sprite,
        portrait.x,
        portrait.y,
        scale,
        portrait.selected ? 1 : (isPoe1 ? 0.35 : 0.28)
      );
    }
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (runtime.connectorRenders?.length) {
    // Exact PoB connector polygons mapped to official line/orbit textures.
    // PoB1 uses the `line` sprite atlas (same math as PoB2's connector art),
    // which keeps its tapered/ornate arcs attached to every node.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    for (const connector of runtime.connectorRenders) {
      const weaponSetColor = !isPoe1 && TREE_WEAPON_SET_COLORS[connector.weaponSet];
      // Keep a faint gold connector texture underneath and draw the bright
      // set-coloured path below so weapon links read as red/green/blue.
      ctx.globalAlpha = isPoe1 ? 1 : connector.state === 'Active'
        ? (weaponSetColor ? 0.24 : 1)
        : 0.32;
      if (connector.projective) {
        drawTreeArtProjectiveQuad(ctx, connector.image, connector.verts, connector.c, connector.sprite || null);
      } else {
        drawTreeArtTexturedQuad(ctx, connector.image, connector.verts, connector.c, connector.sprite || null);
      }
    }
    ctx.globalAlpha = 1;
    ctx.imageSmoothingQuality = 'low';
  } else {
  ctx.strokeStyle = isPoe1 ? 'rgba(84, 70, 45, 0.72)' : 'rgba(64, 50, 33, 0.76)';
  ctx.lineWidth = 0.55;
  ctx.stroke(runtime.edgePath);
  ctx.strokeStyle = isPoe1 ? 'rgba(188, 148, 85, 0.36)' : 'rgba(164, 128, 76, 0.32)';
  ctx.lineWidth = 0.18;
  ctx.stroke(runtime.edgePath);
  ctx.save();
  ctx.shadowColor = 'rgba(255, 183, 64, 0.76)';
  ctx.shadowBlur = 3.5;
  ctx.strokeStyle = 'rgba(246, 185, 78, 0.92)';
  ctx.lineWidth = 0.64;
  ctx.stroke(runtime.allocatedPath);
  ctx.restore();
  }
  if (!isPoe1) {
    for (const [mode, path] of Object.entries(runtime.weaponSetPaths || {})) {
      const color = TREE_WEAPON_SET_COLORS[mode];
      if (!color) continue;
      ctx.save();
      ctx.strokeStyle = color;
      // Subtle set-colour connection like PoB's tinted connector art, not a
      // thick neon highlight (canvas coordinates are in world units, so this
      // scales with zoom).
      ctx.lineWidth = 0.46;
      ctx.globalAlpha = 0.94;
      ctx.shadowColor = color;
      ctx.shadowBlur = 1.15;
      ctx.stroke(path);
      ctx.restore();
    }
  }
  const fallbackColors = ['#758093', '#d7ae64', '#f28b4f', '#b17dff', '#5ec2ca', '#e2ac48', '#bc92ff', '#bda16b'];
  for (const entry of runtime.drawOrder) {
    if (!isPoe1 && entry.kind === 3 && entry.activeSprite) {
      if (entry.allocated) {
        // Only a mastery the build actually selects is lit in colour;
        // unselected mastery effects are inactive greyscale art just like
        // the rest of the unused tree.
        drawTreeArtCrop(ctx, images.mastery, entry.activeSprite, entry.x, entry.y, scale, 1);
      } else {
        ctx.save();
        ctx.filter = 'grayscale(0.95) brightness(0.58)';
        drawTreeArtCrop(ctx, images.mastery, entry.activeSprite, entry.x, entry.y, scale, 0.28);
        ctx.restore();
      }
      continue;
    }
    if (isPoe1 && entry.kind === 7) {
      if (entry.startSprite && runtime.imagesBySheet.startNode) {
        drawTreeArtCrop(
          ctx,
          runtime.imagesBySheet.startNode,
          entry.startSprite,
          entry.x,
          entry.y,
          scale * entry.assetScale,
          1
        );
      }
      continue;
    }
    // PoB/game style: only allocated passives are at full brightness; every
    // other node stays visible but faded. Frames stay slightly stronger than
    // icons so the round node silhouettes are still readable while panning.
    const dim = entry.allocated ? 1 : (isPoe1 ? 0.5 : 0.3);
    const frameDim = entry.allocated ? 1 : (isPoe1 ? 0.6 : 0.45);
    const poe2Frame = entry.allocated ? entry.frameAlloc : entry.frameNormal;
    let poe2FrameImage = images.frame;
    let poe2FrameRect = poe2Frame;
    const weaponSetColor = !isPoe1 && entry.allocated
      ? TREE_WEAPON_SET_COLORS[entry.weaponSet]
      : '';
    if (weaponSetColor && poe2Frame) {
      // Two adjacent weapon-set notables used to get huge glowing circles
      // that overlapped each other. Tint the actual active frame sprite
      // instead; the shape, radius and z-order stay exactly like normal nodes.
      const tinted = tintTreeArtSprite(images.frame, poe2Frame, weaponSetColor);
      if (tinted) {
        poe2FrameImage = tinted;
        poe2FrameRect = [0, 0, tinted.width, tinted.height];
      }
    }
    // PoB2 draws solid quest-reward discs *below* the icon. Drawing the
    // overlay on top would hide the reward icon and leave an empty medallion.
    if (!isPoe1 && entry.isQuestReward && poe2Frame) {
      drawTreeArtSized(ctx, poe2FrameImage, poe2FrameRect, entry.x, entry.y, scale, entry.frameWidth, entry.frameHeight, frameDim);
    }
    if (entry.iconSprite) {
      if (isPoe1 && entry.iconImage) {
        drawTreeArtCrop(
          ctx,
          entry.iconImage,
          entry.iconSprite,
          entry.x,
          entry.y,
          scale * entry.assetScale,
          dim
        );
      } else if (!isPoe1) {
        drawTreeArtSized(
          ctx,
          entry.iconImage || images.skills,
          entry.iconSprite,
          entry.x,
          entry.y,
          scale,
          entry.baseWidth,
          entry.baseHeight,
          dim
        );
      }
    } else if (!entry.suppressFallback) {
      ctx.beginPath();
      ctx.fillStyle = fallbackColors[entry.kind] || '#778091';
      ctx.globalAlpha = entry.allocated ? 0.95 : 0.32;
      ctx.arc(entry.x, entry.y, Math.min(0.9, entry.ringRadius * 0.54), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (isPoe1) {
      if (entry.frameSprite && entry.frameImage) {
        drawTreeArtCrop(
          ctx,
          entry.frameImage,
          entry.frameSprite,
          entry.x,
          entry.y,
          scale * entry.assetScale,
          frameDim
        );
      }
      if (entry.jewelOverlaySprite && entry.jewelOverlayImage) {
        drawTreeArtCrop(
          ctx,
          entry.jewelOverlayImage,
          entry.jewelOverlaySprite,
          entry.x,
          entry.y,
          scale * entry.assetScale,
          1
        );
      }
    } else {
      const frame = entry.isQuestReward ? null : poe2Frame;
      if (frame) {
        drawTreeArtSized(
          ctx,
          poe2FrameImage,
          poe2FrameRect,
          entry.x,
          entry.y,
          scale,
          entry.frameWidth,
          entry.frameHeight,
          frameDim
        );
      }
    }
  }
  drawPoe1JewelRings(ctx, runtime);
  }
  if (!cachedScene) {
    if (!runtime._buildingWorld) {
      runtime.staticFrames = (runtime.staticFrames || 0) + 1;
      canvas.dataset.staticFrames = String(runtime.staticFrames);
    }
    const snapshot = document.createElement('canvas');
    snapshot.width = cw;
    snapshot.height = ch;
    const snapshotCtx = snapshot.getContext('2d');
    if (snapshotCtx) {
      snapshotCtx.drawImage(canvas, 0, 0);
      runtime.sceneCache = {
        key: sceneKey,
        canvas: snapshot,
        width,
        height,
        cw,
        ch,
        k: treeView.k,
        tx: treeView.tx,
        ty: treeView.ty
      };
    }
  } else {
    ctx.setTransform(cw / width, 0, 0, ch / height, 0, 0);
    ctx.save();
    ctx.translate(treeView.tx, treeView.ty);
    ctx.scale(treeView.k, treeView.k);
  }
  const hover = runtime.hoverIndex !== null ? entries[runtime.hoverIndex] : null;
  const similar = hover && state.treeHoverSimilar ? runtime.groupMap.get(hover.similarKey) || [] : [];
  const ring = (entry, color, lineWidth, blur, alpha, radiusMul) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(entry.x, entry.y, entry.ringRadius * radiusMul, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.stroke();
    ctx.restore();
  };
  for (const entry of similar) {
    if (entry.index !== runtime.hoverIndex) {
      ring(entry, 'rgba(16, 8, 2, 0.92)', 1.6, 0, 0.95, 1.4);
      ring(entry, '#ffc15c', 1.05, 6, 1, 1.34);
    }
  }
  for (const entry of entries) {
    if (runtime.searchMatches.has(entry.index)) ring(entry, '#5ed9ff', 0.74, 5, 0.96, 1.09);
  }
  if (hover) ring(hover, '#fff0c2', 1.02, 6, 1, 1.14);
  ctx.restore();
  canvas.dataset.hoverIndex = runtime.hoverIndex === null ? '' : String(runtime.hoverIndex);
  canvas.dataset.similar = String(similar.length);
  canvas.dataset.searchMatches = String(runtime.searchMatches.size);
}

function hoverTreeArtAt(clientX, clientY) {
  const runtime = treeRuntime;
  if (!runtime || runtime.mode !== 'art' || treeDrag) return;
  const rect = runtime.canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const vx = ((clientX - rect.left) / rect.width) * runtime.width;
  const vy = ((clientY - rect.top) / rect.height) * runtime.height;
  const tx = (vx - treeView.tx) / treeView.k;
  const ty = (vy - treeView.ty) / treeView.k;
  let hit = null;
  let best = Infinity;
  for (const entry of runtime.entries) {
    const dx = tx - entry.x;
    const dy = ty - entry.y;
    const d2 = dx * dx + dy * dy;
    const radius = Math.max(entry.ringRadius * 1.08, 0.85);
    if (d2 <= radius * radius && d2 < best) {
      best = d2;
      hit = entry;
    }
  }
  if (hit) {
    if (runtime.hoverIndex !== hit.index) hoverTreeNode(hit.index);
  } else if (runtime.hoverIndex !== null) {
    clearTreeHover();
  }
}

function updateTreeHighlights() {
  if (!treeRuntime) return;
  const terms = String(state.treeSearch || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  let matches = 0;
  if (treeRuntime.mode === 'art') {
    const matchedIndexes = new Set();
    for (const entry of treeRuntime.entries) {
      const matched = terms.length > 0 && terms.every((term) => entry.haystack.includes(term));
      if (matched) {
        matchedIndexes.add(entry.index);
        matches += 1;
      }
    }
    treeRuntime.searchMatches = matchedIndexes;
    const count = byId('pb-tree-match-count');
    if (count) {
      count.textContent = terms.length
        ? `${matches.toLocaleString('en-US')} node${matches === 1 ? '' : 's'} match`
        : '';
    }
    drawTreeArt();
    return;
  }
  for (const entry of treeRuntime.entries) {
    const matched = terms.length > 0 && terms.every((term) => entry.haystack.includes(term));
    entry.circle.classList.toggle('is-search-match', matched);
    if (matched) matches += 1;
  }
  const count = byId('pb-tree-match-count');
  if (count) {
    count.textContent = terms.length
      ? `${matches.toLocaleString('en-US')} node${matches === 1 ? '' : 's'} match`
      : '';
  }
}

function treeJewelTooltipHtml(raw) {
  const text = String(raw || '').replace(/\r/g, '');
  if (!text.trim()) return '';
  const summary = summarizePobItem(text);
  const name = String(summary.name || '').trim();
  const baseType = String(summary.baseType || '').trim();
  const skipped = /^(Rarity:|Unique ID:|Item Level:|LevelReq:|Requires Level|Implicits:|Version:|Variant:|Source:|League:|Selected Variant:|Note:)/i;
  const mods = text
    .split('\n')
    .map((line) => line.trim().replace(/^\{[^}]+\}\s*/, ''))
    .filter((line) => line && line !== name && line !== baseType && !skipped.test(line));
  return `<div class="pb-tree-jewel-tip is-${esc(summary.rarity)}">
    <div class="pb-tree-jewel-rarity">${esc(summary.rarity)} jewel</div>
    <div class="pb-tree-jewel-name">${esc(name)}</div>
    <div class="pb-tree-jewel-base">${esc(baseType)}</div>
    ${mods.length ? `<div class="pb-tree-jewel-mods">${mods.map((line) => `<div class="pb-tip-line">${esc(line)}</div>`).join('')}</div>` : ''}
  </div>`;
}

function showTreeTip(entry, anchorRect = null) {
  const tip = byId('pb-tip');
  if (!tip || !entry) return;
  const node = entry.node;
  const kind = Math.max(0, Math.min(TREE_KIND_LABELS.length - 1, Number(node[3]) || 0));
  const allocated = treeRuntime?.allocated.has(Number(node[0]));
  const weaponSet = allocated ? Number(entry.weaponSet) || 0 : 0;
  const weaponSetLabel = TREE_WEAPON_SET_LABELS[weaponSet] || '';
  const lines = String(node[5] || '')
    .split('\n')
    .filter(Boolean)
    .map((line) => `<div class="pb-tip-line">${esc(line)}</div>`)
    .join('');
  const reminder = String(node[7] || '')
    .split('\n')
    .filter(Boolean)
    .map((line) => `<div class="pb-tip-line is-prop">${esc(line)}</div>`)
    .join('');
  const jewel = entry.jewelRaw ? treeJewelTooltipHtml(entry.jewelRaw) : '';
  tip.innerHTML = `<div class="pb-tip-rarity pb-tree-tip-head">
      <div class="pb-tip-kind">${esc(TREE_KIND_LABELS[kind])}${node[6] ? ` · ${esc(node[6])}` : ''}</div>
      <div class="pb-tip-name">${esc(node[4])}</div>
      <div class="pb-tree-tip-state${allocated ? ' is-allocated' : ''}${weaponSet ? ` is-weapon-set-${weaponSet}` : ''}">${allocated ? (weaponSet ? `${weaponSetLabel} only` : 'Allocated') : 'Not allocated'}</div>
    </div>
    ${jewel}
    ${lines ? `<div class="pb-tip-body pb-tree-tip-body">${lines}</div>` : ''}
    ${reminder}`;
  tip.className = 'pb-item-tip pb-tree-tip';
  tip.hidden = false;
  positionTipAt(tip, anchorRect || entry.circle.getBoundingClientRect());
}

function positionTipAt(tip, rect) {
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

function clearTreeHover() {
  if (!treeRuntime) {
    hideArtTip();
    return;
  }
  if (treeRuntime.mode === 'art') {
    if (treeRuntime.hoverIndex === null) return;
    treeRuntime.hoverIndex = null;
    hideArtTip();
    drawTreeArt();
    return;
  }
  if (treeRuntime.hoverIndex !== null) {
    const old = treeRuntime.entries[treeRuntime.hoverIndex];
    if (old) {
      old.circle.classList.remove('is-hovered');
      for (const entry of treeRuntime.groupMap.get(old.similarKey) || []) {
        entry.circle.classList.remove('is-similar');
      }
    }
  }
  treeRuntime.hoverIndex = null;
  hideArtTip();
}

function hoverTreeNode(index) {
  if (!treeRuntime || !Number.isInteger(index)) return;
  const entry = treeRuntime.entries[index];
  if (!entry) return;
  if (treeRuntime.mode === 'art') {
    if (treeRuntime.hoverIndex === index) return;
    treeRuntime.hoverIndex = index;
    showTreeTip(entry, treeArtNodeScreenRect(entry));
    drawTreeArt();
    return;
  }
  if (treeRuntime.hoverIndex !== null) {
    const old = treeRuntime.entries[treeRuntime.hoverIndex];
    if (old) {
      old.circle.classList.remove('is-hovered');
      for (const other of treeRuntime.groupMap.get(old.similarKey) || []) {
        other.circle.classList.remove('is-similar');
      }
    }
  }
  treeRuntime.hoverIndex = index;
  entry.circle.classList.add('is-hovered');
  if (state.treeHoverSimilar) {
    for (const other of treeRuntime.groupMap.get(entry.similarKey) || []) {
      other.circle.classList.add('is-similar');
    }
  }
  showTreeTip(entry);
}

function renderNotes(data) {
  const notes = data.notes || '';
  return `<pre class="pb-notes${notes ? '' : ' pb-notes-empty'}">${notes ? richTextToHtml(notes) : 'No notes in this build.'}</pre>`;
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
    ['items', 'Items & Gems', counts.items + counts.gems],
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
  // The tree worlds are huge pre-rendered canvases. Leave them allocated only
  // while the tree is actually on screen; tab switches and window hide free
  // them explicitly (reopening the tree rebuilds from the kept art sources).
  if (state.tab !== 'tree') releaseTreeArtMemory();
  if (state.tab !== 'items') {
    if (!artIconPending.size) artIconCache.clear();
    if (!gemInfoPending.size) gemInfoCache.clear();
  }
  const host = byId('pb-main');
  hideArtTip();
  const build = selectedBuild();
  if (state.renamingId && (!build || build.id !== state.renamingId || !state.builds.some((entry) => entry.id === state.renamingId))) {
    state.renamingId = null;
  }
  if (!build) {
    renderStatsSidebar(null);
    host.innerHTML = `${renderSourceBar()}<div class="pb-main-scroll"><div class="pb-empty">
      <div class="pb-empty-mark" aria-hidden="true">▤</div>
      <h2>Load a build</h2>
    <p>Pick a saved build from your Path of Building folder above. You can also import a Path of Building code or link, a pobb.in link, or a SolvedExile link. For other build guides, open the guide in your browser and paste its Path of Building export code here.</p>
      <button class="pb-btn pb-btn-accent" type="button" data-open-import>Import build</button>
    </div></div>`;
    return;
  }
  const data = build.data;
  ensureSelections(data);
  if (state.tab === 'gems') state.tab = 'items';
  let content;
  if (state.tab === 'tree') content = renderTree(build);
  else if (state.tab === 'notes') content = renderNotes(data);
  else {
    const gems = currentSkillSet(data)?.groups?.reduce((sum, group) => sum + group.gems.length, 0) || 0;
    content = `${renderItems(data)}
      <section class="pb-gems-inline" aria-label="Skill Gems">
        <div class="pb-inline-head"><h3>Skill Gems</h3><span>${gems} gem${gems === 1 ? '' : 's'}</span></div>
        ${renderGems(data)}
      </section>`;
  }
  renderStatsSidebar(build);
  host.innerHTML = `<div class="pb-main-top">${renderSourceBar()}
    ${buildHeader(build)}
    ${renderPresets(data, build)}
    ${renderTabs(data)}</div>
    <div class="pb-main-scroll" id="pb-main-scroll"><section class="pb-content" role="tabpanel">${content}</section></div>`;
  if (state.tab === 'items') {
    void hydrateArtIcons(build);
    void hydrateMobalyticsEquipment(build);
    void hydrateMaxrollItems(build);
    void hydrateGemInfo(build);
  }
  if (state.tab === 'tree') wireTree(build);
  maybeAutoRefreshOldStats(build);
}

function maybeAutoRefreshOldStats(build) {
  if (!build || build.source !== 'solvedexile' || !/^https?:\/\//i.test(build.rawInput || '')) return;
  if (statsAutoRefreshTried.has(build.id)) return;
  const stats = build.data?.build?.stats || {};
  if (stats.Strength !== undefined || stats.Dexterity !== undefined || stats.Intelligence !== undefined) return;
  statsAutoRefreshTried.add(build.id);
  // Builds imported before round 3m only cached the old handful of summary
  // fields. Re-fetch once from their original SolvedExile link so the detailed
  // sidebar appears without requiring a manual re-import.
  void updateBuildFromSource(null, { silent: true });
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

function readGameSelectionMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BUILD_GAME_LAST_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeGameSelection(game, value) {
  if (game !== 'poe1' && game !== 'poe2') return;
  try {
    const map = readGameSelectionMap();
    if (value) map[game] = value;
    else delete map[game];
    localStorage.setItem(BUILD_GAME_LAST_KEY, JSON.stringify(map));
  } catch {
    /* selection memory is optional */
  }
}

function switchBuildGame(game) {
  if (game !== 'poe1' && game !== 'poe2') return;
  hideMenu();
  rememberBuildGame(game);
  const remembered = readGameSelectionMap()[game] || '';
  if (remembered.startsWith('local:')) {
    const id = remembered.slice(6);
    if (state.builds.some((build) => build.id === id && buildGameOf(build) === game)) {
      state.pobCurrent = null;
      state.selectedId = id;
      persistSelected();
      resetPresetState(selectedBuild().data);
      renderAll();
      return;
    }
  }
  if (remembered.startsWith('pob:')) {
    const id = remembered.slice(4);
    if (state.pobBuilds.some((build) => build.id === id && buildGameOf(build) === game)) {
      void loadPobBuild(id, { silent: true });
      return;
    }
  }
  const pob = state.pobBuilds.find((build) => buildGameOf(build) === game);
  if (pob) {
    void loadPobBuild(pob.id, { silent: true });
    return;
  }
  const local = state.builds.find((build) => buildGameOf(build) === game);
  if (local) {
    state.pobCurrent = null;
    state.selectedId = local.id;
    persistSelected();
    resetPresetState(local.data);
    renderAll();
    return;
  }
  state.pobCurrent = null;
  renderAll();
  showToast(`No ${gameLabel(game)} builds found. Import one or locate that game's build folder.`, { tone: 'error', duration: 4200 });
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
    rememberBuildGame(buildGameOf(entry));
    writeGameSelection(buildGameOf(entry), `pob:${id}`);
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

async function refreshPobSources({ initial = false, reloadCurrent = false, preferFirst = false, autoOnly = false } = {}) {
  const api = window.nyxih;
  if (!api?.pobSources) {
    renderAll();
    return false;
  }
  const seq = ++state.pobScanSeq;
  state.pobScanning = true;
  try {
    const result = await (autoOnly && api.pobAutoDetect ? api.pobAutoDetect() : api.pobSources());
    if (seq !== state.pobScanSeq) return false;
    if (!result?.ok) throw new Error(result?.message || 'Path of Building folders could not be scanned.');
    applyPobScanResult(result);
    if (!state.buildGame) {
      const last = readLastPobSelection();
      const inferred =
        state.pobBuilds.find((build) => build.id === last) ||
        state.pobBuilds[0] ||
        state.builds[0];
      rememberBuildGame(inferred ? buildGameOf(inferred) : 'poe1');
    }
    if (
      (initial || preferFirst) &&
      state.pobBuilds.length &&
      !state.pobBuilds.some((build) => buildGameOf(build) === state.buildGame)
    ) {
      // A fresh/reset library (or a folder that now only has the other
      // game's files) should land on a populated library rather than the
      // empty tab remembered from an earlier session.
      rememberBuildGame(buildGameOf(state.pobBuilds[0]));
    }
    const currentGame = state.buildGame;
    const currentId = state.pobCurrent?.pobBuildId;
    if (reloadCurrent && currentId && state.pobBuilds.some((build) => build.id === currentId)) {
      return await loadPobBuild(currentId, { silent: true });
    }
    if (initial || preferFirst || !selectedBuild()) {
      const last = readLastPobSelection();
      const preferred = state.pobBuilds.find(
        (build) => build.id === last && buildGameOf(build) === currentGame
      );
      if (preferred) return await loadPobBuild(preferred.id, { silent: true });
      const firstForGame = state.pobBuilds.find((build) => buildGameOf(build) === currentGame);
      if ((preferFirst || !selectedBuild()) && firstForGame) {
        return await loadPobBuild(firstForGame.id, { silent: true });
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
    applyPobScanResult(result);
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
  menu.className = `pb-menu${state.menu?.kind === 'native-select' ? ' is-native-select' : ''}`;
  menu.innerHTML = `<div class="pb-menu-label">${esc(label)}</div>
    ${actions
      .map(
        (action) =>
          `<button type="button" role="menuitem" data-menu-action="${esc(action.id)}"${action.selected ? ' data-selected="true"' : ''}><span class="pb-menu-item-label">${esc(action.label)}</span>${action.hint ? `<small>${esc(action.hint)}</small>` : ''}</button>`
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

function openNativeSelect(trigger) {
  const control = trigger?.closest?.('.pb-select-control');
  const select = control?.querySelector?.('select');
  if (!select || select.disabled) return;
  const actions = [];
  for (let index = 0; index < select.options.length; index += 1) {
    const option = select.options[index];
    if (option.disabled) continue;
    const group = option.parentElement?.tagName === 'OPTGROUP' ? option.parentElement.label : '';
    actions.push({
      id: String(index),
      label: option.textContent.trim(),
      selected: option.selected,
      hint: option.selected ? 'Current' : group
    });
  }
  if (!actions.length) return;
  state.menu = { kind: 'native-select', select };
  hideArtTip();
  const rect = trigger.getBoundingClientRect();
  const title =
    trigger.closest?.('.pb-select-field')?.querySelector?.(':scope > span')?.textContent?.trim() ||
    (select.id === 'pb-pob-select' ? 'Choose a build' : 'Choose');
  showMenu(rect.left, rect.bottom + 4, title, actions);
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
  if (target.kind === 'native-select') {
    const option = target.select?.options?.[Number(action)];
    if (target.select && option && !option.disabled) {
      target.select.value = option.value;
      target.select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return;
  }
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

function artTooltipHtml(entry, authoritative = null) {
  return gggListingDetailHtml(pobItemPreviewListing(entry, { authoritative }));
}

const GEM_COLOR_LABELS = {
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence',
  white: 'White'
};

function gemTooltipHtml(gem, info) {
  const color = ['str', 'dex', 'int', 'white'].includes(info?.color) ? info.color : 'white';
  const typeLabel = gem.support
    ? `Support Gem${info?.tier ? ` · Tier ${info.tier}` : ''}`
    : info?.type === 'meta'
      ? 'Meta Gem'
      : 'Skill Gem';
  const tags = Array.isArray(info?.tags) ? info.tags : [];
  const meta = [
    `Lv ${gem.level}`,
    gem.quality > 0 ? `Quality ${gem.quality}%` : '',
    gem.corrupted ? 'Corrupted' : '',
    info?.color ? GEM_COLOR_LABELS[info.color] || '' : ''
  ]
    .filter(Boolean)
    .join(' · ');
  return `<div class="pb-gem-tip-head gem-color-${color}">
      ${gemIconHtml(gem, info)}
      <div class="pb-gem-tip-title">
        <div class="pb-tip-kind">${esc(typeLabel)}</div>
        <div class="pb-tip-name">${esc(gem.name)}</div>
        ${tags.length ? `<div class="pb-gem-tip-tags">${tags.map((tag) => `<span>${esc(tag)}</span>`).join('')}</div>` : ''}
      </div>
    </div>
    ${info?.description ? `<div class="pb-gem-tip-desc">${esc(info.description).replace(/\n/g, '<br />')}</div>` : '<div class="pb-gem-tip-desc is-muted">No gem description is available for this entry.</div>'}
    ${info?.uncutText ? `<div class="pb-gem-tip-uncut"><span>Cut from</span><strong>${esc(info.uncutText)}</strong></div>` : ''}
    <div class="pb-gem-tip-meta">${esc(meta)}${info?.maxLevel && !gem.support ? ` · Max level ${info.maxLevel}` : ''}</div>
    <div class="pb-tip-hint">Right-click for Trade / Copy</div>`;
}

function showGemTip(row) {
  const build = selectedBuild();
  const tip = byId('pb-tip');
  if (!build || !tip || !row) return;
  const [groupIndex, gemIndex] = String(row.dataset.gemKey || '').split(':').map(Number);
  const gem = currentSkillSet(build.data)?.groups?.[groupIndex]?.gems?.[gemIndex];
  if (!gem) {
    hideArtTip();
    return;
  }
  const game = build.data.game === 'poe1' ? 'poe1' : 'poe2';
  const info = gemDetailsFor(gem, game);
  const color = ['str', 'dex', 'int', 'white'].includes(info?.color) ? info.color : 'white';
  tip.innerHTML = gemTooltipHtml(gem, info);
  tip.className = `pb-item-tip pb-gem-tip gem-color-${color}`;
  tip.hidden = false;
  positionTipAt(tip, row.getBoundingClientRect());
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
  tip.innerHTML = artTooltipHtml(entry, mobalyticsItemForSlot(build.data, entry.slotName));
  tip.className = `pb-item-tip pb-ggg-tip rarity-${esc(entry.summary.rarity)}`;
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

function mergeImportedGuideNotes(data, decoded) {
  const guide = String(decoded?.guideNotes || '').trim();
  if (!guide) return data;
  const existing = String(data.notes || '').trim();
  data.notes = existing ? `${existing}\n\n──────────\n\n${guide}` : guide;
  return data;
}

function mergeImportedItemMetadata(data, decoded) {
  const variants = decoded?.itemMetadata?.variants;
  if (!Array.isArray(variants) || !variants.length) return data;
  data.mobalyticsEquipment = variants.map((variant) =>
    variant?.slots && typeof variant.slots === 'object' ? variant.slots : {}
  );
  data.itemMetadataVersion = ITEM_METADATA_VERSION;
  return data;
}

async function submitImport() {
  const input = byId('pb-import-input');
  const nameInput = byId('pb-import-name');
  const submit = byId('pb-import-submit');
  const rawInput = input?.value.trim() || '';
  if (!rawInput) {
    setImportStatus('Paste a Path of Building code or link, a pobb.in link, or a SolvedExile link first.', 'error');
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
    mergeImportedGuideNotes(data, decoded);
    mergeImportedItemMetadata(data, decoded);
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
    rememberBuildGame(buildGameOf(entry));
    writeGameSelection(buildGameOf(entry), `local:${entry.id}`);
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
  const build = state.builds.find((entry) => entry.id === id);
  state.pobCurrent = null;
  state.selectedId = id;
  persistSelected();
  writeLastPobSelection('');
  rememberBuildGame(buildGameOf(build));
  writeGameSelection(buildGameOf(build), `local:${id}`);
  hideMenu();
  resetPresetState(selectedBuild().data);
  renderAll();
}

async function updateBuildFromSource(button, { silent = false } = {}) {
  const build = selectedBuild();
  if (!build) return;
  if (build.source === 'pob-file' && build.pobBuildId) {
    const ok = await refreshPobSources({ reloadCurrent: true });
    if (ok && !silent) showToast(`Updated “${build.name}” from its saved PoB file.`);
    return;
  }
  if (!build.rawInput || !/^https?:\/\//i.test(build.rawInput)) {
    showToast('This build has no remote source link to update from.', { tone: 'error' });
    return;
  }
  const originalLabel = button?.textContent || 'Update';
  if (button) {
    button.disabled = true;
    button.textContent = 'Updating…';
  }
  try {
    const decoded = await window.nyxih?.pobDecode?.({ input: build.rawInput });
    if (!decoded?.ok) throw new Error(decoded?.message || 'The source could not be read.');
    const data =
      decoded.format === 'solved' || decoded.solved
        ? parseSolvedExileBuild(decoded.solved, decoded.meta || null)
        : parsePobBuild(decoded.xml);
    mergeImportedGuideNotes(data, decoded);
    mergeImportedItemMetadata(data, decoded);
    if (!data.itemSets.length && !data.skillSets.length && !data.treeSpecs.length) {
      throw new Error('The source returned no item, skill or passive-tree data.');
    }
    const index = state.builds.findIndex((entry) => entry.id === build.id);
    if (index < 0) throw new Error('This build is no longer in the saved list.');
    const previous = state.builds[index];
    const updated = { ...previous, importedAt: new Date().toISOString(), data };
    state.builds[index] = updated;
    if (!persistBuilds()) {
      state.builds[index] = previous;
      throw new Error('The updated build could not be saved.');
    }
    state.pobCurrent = null;
    state.selectedId = updated.id;
    persistSelected();
    rememberBuildGame(buildGameOf(updated));
    writeGameSelection(buildGameOf(updated), `local:${updated.id}`);
    resetPresetState(data);
    renderAll();
    if (!silent) showToast(`Updated “${updated.name}” from source.`);
  } catch (error) {
    showToast(error?.message || 'The build could not be updated.', { tone: 'error', duration: 4200 });
    if (button?.isConnected) {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }
}

function renameBuild(id, value) {
  const build = state.builds.find((entry) => entry.id === id);
  if (!build) return;
  const name = String(value || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name) {
    showToast('Enter a build name.', { tone: 'error' });
    return;
  }
  const previous = build.name;
  build.name = name;
  if (!persistBuilds()) {
    build.name = previous;
    showToast('The name could not be saved to local storage.', { tone: 'error' });
    return;
  }
  state.renamingId = null;
  hideMenu();
  renderAll();
  showToast(`Renamed build to “${name}”.`);
}

async function removeBuild(id) {
  const build = state.builds.find((entry) => entry.id === id);
  if (!build) {
    await removePobFileBuild(id);
    return;
  }
  const ok = await window.NyxihConfirm.showConfirmDialog({
    title: `Remove “${build.name}”?`,
    message: 'This saved build will be removed from this PC. This cannot be undone.',
    confirmLabel: 'Remove build',
    danger: true
  });
  if (!ok) return;
  state.builds = state.builds.filter((entry) => entry.id !== id);
  if (state.renamingId === id) state.renamingId = null;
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

function applyPobScanResult(result) {
  const allBuilds = Array.isArray(result.builds) ? result.builds : [];
  const builds = allBuilds.filter((build) => !hiddenPobBuildIds.has(String(build.id)));
  const counts = new Map();
  for (const build of builds) counts.set(build.sourceId, (counts.get(build.sourceId) || 0) + 1);
  state.pobSources = (Array.isArray(result.sources) ? result.sources : [])
    .map((source) => ({ ...source, buildCount: counts.get(source.id) || 0 }))
    .filter((source) => source.buildCount > 0);
  state.pobBuilds = builds;
  state.pobExePaths = Array.isArray(result.exePaths) ? result.exePaths : [];
}

async function removePobFileBuild(id) {
  const entry = state.pobBuilds.find((build) => build.id === id);
  if (!entry) return false;
  const name = String(entry.fileName || state.pobCurrent?.name || entry.label || 'this saved build').replace(/\.xml$/i, '');
  const ok = await window.NyxihConfirm.showConfirmDialog({
    title: `Remove “${name}” from Nyxih?`,
    message: 'This hides the saved build from Nyxih on this PC. The original file in your Path of Building folder will not be deleted.',
    confirmLabel: 'Remove build',
    danger: true
  });
  if (!ok) return false;
  hiddenPobBuildIds.add(id);
  const persisted = persistHiddenPobBuildIds();
  state.pobBuilds = state.pobBuilds.filter((build) => build.id !== id);
  const counts = new Map();
  for (const build of state.pobBuilds) counts.set(build.sourceId, (counts.get(build.sourceId) || 0) + 1);
  state.pobSources = state.pobSources
    .map((source) => ({ ...source, buildCount: counts.get(source.id) || 0 }))
    .filter((source) => source.buildCount > 0);
  if (state.pobCurrent?.pobBuildId === id) state.pobCurrent = null;
  hideMenu();
  if (!selectedBuild()) {
    const next = state.pobBuilds.find((build) => buildGameOf(build) === state.buildGame) || state.pobBuilds[0];
    if (next) await loadPobBuild(next.id, { silent: true });
    else {
      writeLastPobSelection('');
      renderAll();
    }
  } else {
    renderAll();
  }
  if (!persisted) {
    showToast('Removed from the list for this session, but the removal could not be saved.', { tone: 'error', duration: 4200 });
  } else {
    showToast(`Removed “${name}” from Nyxih. Your Path of Building file is unchanged.`);
  }
  return true;
}

function bindEvents() {
  byId('pb-import-open')?.addEventListener('click', openImportModal);
  byId('pb-close')?.addEventListener('click', () => window.nyxih?.closeBuilds?.());
  byId('pb-open-atlas')?.addEventListener('click', () => window.nyxih?.openAtlas?.());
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
    if (event.target.closest?.('#pb-tree-zoom-in')) {
      zoomTreeBy(1.25);
      return;
    }
    if (event.target.closest?.('#pb-tree-zoom-out')) {
      zoomTreeBy(0.8);
      return;
    }
    if (event.target.closest?.('#pb-tree-zoom-reset')) {
      resetTreeView();
      return;
    }
    const nativeSelectTrigger = event.target.closest?.('[data-open-native-select]');
    if (nativeSelectTrigger) {
      openNativeSelect(nativeSelectTrigger);
      return;
    }
    const gameTab = event.target.closest?.('[data-build-game]');
    if (gameTab) {
      switchBuildGame(gameTab.dataset.buildGame);
      return;
    }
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
      const build = selectedBuild();
      const canReimport =
        build &&
        ((build.rawInput && /^https?:\/\//i.test(build.rawInput)) ||
          (build.source === 'pob-file' && build.pobBuildId));
      if (canReimport) void updateBuildFromSource(event.target.closest('[data-pob-refresh]'));
      else void refreshPobSources({ reloadCurrent: true });
      return;
    }
    if (event.target.closest?.('[data-pob-locate]')) {
      hideMenu();
      void locatePobFolder();
      return;
    }
    if (event.target.closest?.('[data-pob-auto]')) {
      hideMenu();
      void refreshPobSources({ autoOnly: true });
      return;
    }
    const rename = event.target.closest?.('[data-rename-build]');
    if (rename) {
      state.renamingId = rename.dataset.renameBuild;
      hideMenu();
      renderMain();
      const input = byId('pb-build-name-input');
      input?.focus();
      input?.select();
      return;
    }
    const saveRename = event.target.closest?.('[data-save-build-name]');
    if (saveRename) {
      renameBuild(saveRename.dataset.saveBuildName, byId('pb-build-name-input')?.value);
      return;
    }
    if (event.target.closest?.('[data-cancel-build-rename]')) {
      state.renamingId = null;
      renderMain();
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
  if (event.target.closest?.('[data-update-build]')) {
    void updateBuildFromSource(event.target.closest('[data-update-build]'));
    return;
  }
    if (!event.target.closest?.('#pb-menu')) hideMenu();
  });

  document.addEventListener('change', (event) => {
    if (event.target.closest?.('#pb-tree-hover-similar')) {
      state.treeHoverSimilar = Boolean(event.target.checked);
      try {
        window.localStorage?.setItem('nyxih.builds.treeHoverSimilar', state.treeHoverSimilar ? '1' : '0');
      } catch {
        /* preference is optional */
      }
      if (treeRuntime?.mode === 'art') {
        if (treeRuntime.hoverIndex !== null) drawTreeArt();
        return;
      }
      if (treeRuntime?.hoverIndex !== null && treeRuntime) {
        const entry = treeRuntime.entries[treeRuntime.hoverIndex];
        if (entry) {
          for (const other of treeRuntime.groupMap.get(entry.similarKey) || []) {
            other.circle.classList.toggle('is-similar', state.treeHoverSimilar);
          }
        }
      }
      return;
    }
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
      const build = selectedBuild();
      const nextSpec = build?.data?.treeSpecs?.find((spec) => spec.id === treeSpec.value);
      if (nextSpec && applyTreeSpecInPlace(build, nextSpec)) return;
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

  document.addEventListener('input', (event) => {
    if (event.target?.id !== 'pb-tree-search') return;
    state.treeSearch = String(event.target.value || '');
    updateTreeHighlights();
  });
  document.addEventListener('mouseover', (event) => {
    if (treeDrag) return;
    const treeNode = event.target.closest?.('#pb-tree-svg [data-tree-index]');
    if (treeNode) {
      const index = Number(treeNode.dataset.treeIndex);
      if (treeRuntime?.hoverIndex !== index) hoverTreeNode(index);
      return;
    }
    const gem = event.target.closest?.('#pb-main [data-gem-key]');
    if (gem && !gem.contains(event.relatedTarget)) {
      showGemTip(gem);
      return;
    }
    const art = event.target.closest?.('#pb-main [data-art-item]');
    if (!art || art.contains(event.relatedTarget)) return;
    showArtTip(art);
  });
  document.addEventListener('mouseout', (event) => {
    const treeNode = event.target.closest?.('#pb-tree-svg [data-tree-index]');
    if (treeNode) {
      if (event.relatedTarget?.closest?.('#pb-tree-svg [data-tree-index]')) return;
      clearTreeHover();
      return;
    }
    const gem = event.target.closest?.('#pb-main [data-gem-key]');
    if (gem && !gem.contains(event.relatedTarget)) {
      hideArtTip();
      return;
    }
    const art = event.target.closest?.('#pb-main [data-art-item]');
    if (!art || art.contains(event.relatedTarget)) return;
    hideArtTip();
  });
  document.addEventListener('focusin', (event) => {
    const gem = event.target.closest?.('#pb-main [data-gem-key]');
    if (gem) {
      showGemTip(gem);
      return;
    }
    const art = event.target.closest?.('#pb-main [data-art-item]');
    if (art) showArtTip(art);
  });
  document.addEventListener('focusout', (event) => {
    if (event.target.closest?.('#pb-main [data-art-item], #pb-main [data-gem-key]')) hideArtTip();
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
    (event) => {
      // The build/select menu is itself scrollable. A document-level capture
      // listener sees its scroll events too; closing the menu here made long
      // pickers vanish mid-scroll so the next click landed on the page.
      if (event.target?.closest?.('#pb-menu')) return;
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
    if (event.target?.id === 'pb-build-name-input') {
      if (event.key === 'Enter') {
        event.preventDefault();
        renameBuild(state.renamingId, event.target.value);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        state.renamingId = null;
        renderMain();
      }
      return;
    }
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

async function boot() {
  try {
    const appState = await window.nyxih?.getState?.();
    const profileGame = appState?.settings?.gameProfile;
    if (profileGame === 'poe1' || profileGame === 'poe2') state.buildGame = profileGame;
  } catch {
    /* keep the stored game when the settings snapshot is unavailable */
  }
  loadBuilds();
  const build = selectedBuild();
  if (build) resetPresetState(build.data);
  else renderAll();
  bindEvents();
  renderAll();
  void refreshPobSources({ initial: true });
}

void boot();
