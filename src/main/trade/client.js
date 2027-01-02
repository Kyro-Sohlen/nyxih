'use strict';

/**
 * The price check pipeline:
 *   clipboard text → parsed item → resolved stat ids → grouped filters → search
 *   → fetch → listings
 *
 * Rare and magic items are searched by trade *category* with pseudo aggregate
 * stats where possible (total life, total resistances, total attack speed).
 * Uniques are searched by name with their own rolls. One search + one fetch per
 * check, all through the rate limiter.
 */

const { request, cooldownFor, HttpError } = require('./http');
const fs = require('node:fs');
const path = require('node:path');
const {
  parseItem,
  isMercenaryWarrant,
  shouldPriceAsCurrency,
  hasReliableAdvancedMods
} = require('./item-parser');
const { uniqueDust } = require('./dust');
const { isClusterJewel, buildClusterPlan } = require('./cluster');
const poeDb = require('../data/poe-db');
const {
  loadStats,
  resolveMod,
  normalizeText,
  normalizeLiteralText,
  literalKeyVariants,
  contextualStatHash
} = require('./stats');
const { resolveModSequence } = require('./stat-sequence');
const { buildQuery, tradeUrl } = require('./query');
const { TtlCache } = require('./cache');
const { summarizeMarket } = require('./market-summary');
const { getItemIntelligence } = require('./intelligence');
const { categoryFor, isEquipment, isEndgameClass, normalizeClass } = require('./categories');
const { weaponKind } = require('./weapon-types');
const { pseudoFor, secondaryPseudoContributions, withValue } = require('./pseudo');
const { loadItems, baseFromName, loadCurrencyIcons, loadStaticData, currencyIdFor, currencyMetaFor } = require('./items-data');
const { ninjaPrice, ninjaChaosRates, readCachedNinjaChaosRates } = require('./ninja');
const {
  getCachedUniqueLayout,
  getUniqueLayout,
  getBundledUniqueLayout,
  applyLayout,
  layoutFromMatrix,
  templateOf
} = require('./unique-layouts');
const { getEngine: getMatrixEngine, normalizeStat } = require('../data/matrix/engine');
const { gameConfig, normalizeGame } = require('./game');
const EE2_POE2_STAT_METADATA = require('./ee2-poe2-stat-metadata.json');

// These PoE2 uniques are intentionally runtime-only in the local matrix (their
// tooltip is a random affinity/keystone/notable roll, not fixed item text).
// Fetching a "unique layout" from one live listing would spend an extra search
// + fetch and can pin one random roll across every copy; parse the tooltip's
// concrete stats (which map to the official option stats) and let the name/base
// market price the item instead.
const RUNTIME_ONLY_POE2_UNIQUE_LAYOUTS = new Set([
  'against the darkness',
  'flesh crucible',
  'from nothing',
  'heart of the well',
  'megalomaniac',
  "pale sovereign's demand",
  'prism of belief'
]);

const bundledIconManifests = new Map();

const LOCAL_DEFENCE_RE = /Armour|Evasion|Energy Shield|Block chance|Ward/i;
const NON_LOCAL_ARMOUR_RE = /Attack Speed|Cast Speed|Accuracy Rating|Damage|Leech|Poison/i;
// Summary property defaults: weapon DPS/speed/crit start 7% below the printed
// roll, defences 5% below (the same margin rares have always used).
const PROPERTY_WEAPON_HEADROOM = 0.93;
const PROPERTY_DEFENCE_HEADROOM = 0.95;

// EE2's PoE2 range math (create-stat-filters.ts + util.ts). This is used by
// the PoE2 pseudo preset; exact presets (maps, unidentified uniques, etc.) have
// their own rules and stay on the older non-default paths.
function ee2DecimalPlaces(value, dp) {
  if (typeof dp === 'number') return dp;
  if (!dp || Math.abs(value) >= 10) return 0;
  return Math.abs(value) < 2.3 ? 2 : 1;
}

function ee2RoundRoll(value, dp) {
  const rounding = 10 ** ee2DecimalPlaces(value, dp);
  return Math.trunc(value * rounding) / rounding;
}

function ee2PercentRoll(value, percent, method, dp = false) {
  const result = value + (Math.abs(value) * percent) / 100;
  const rounding = 10 ** ee2DecimalPlaces(value, dp);
  return method((result + Number.EPSILON) * rounding) / rounding;
}

function ee2PercentRollDelta(value, delta, percent, method, dp = false) {
  const result = value + (delta * percent) / 100;
  const rounding = 10 ** ee2DecimalPlaces(value, dp);
  return method((result + Number.EPSILON) * rounding) / rounding;
}

function ee2Poe2GroupMetadata(group) {
  const baseId = String(group?.id || '').replace(/\|.*$/, '');
  const exception = EE2_POE2_STAT_METADATA.exceptions[baseId] || {};
  return {
    better: exception.better ?? EE2_POE2_STAT_METADATA.defaults.better,
    dp: exception.dp ?? EE2_POE2_STAT_METADATA.defaults.dp,
    inverted: exception.inverted ?? EE2_POE2_STAT_METADATA.defaults.inverted,
    negatedWordings: EE2_POE2_STAT_METADATA.negatedWordings[baseId] || []
  };
}

function ee2Poe2IsTradeOptionId(id) {
  const baseId = String(id || '').replace(/\|.*$/, '');
  return (
    Array.isArray(EE2_POE2_STAT_METADATA.tradeOptionStatIds) &&
    EE2_POE2_STAT_METADATA.tradeOptionStatIds.includes(baseId)
  );
}

function ee2Poe2IsNonPseudoStat(stat) {
  if (!stat) return false;
  const id = String(stat.id || "").replace(/\|.*$/, "");
  return (
    Array.isArray(EE2_POE2_STAT_METADATA.nonPseudoStatIds) &&
    EE2_POE2_STAT_METADATA.nonPseudoStatIds.includes(id)
  );
}

function ee2Poe2Preset(item) {
  if (!item || item.game !== 'poe2') return 'non-poe2';
  const rarity = String(item.rarity || '').toLowerCase();
  if (item.unidentified) return 'exact';
  if (rarity === 'unique') {
    return /^mageblood$/i.test(String(item.tradeName || item.name || '').trim())
      ? 'mageblood'
      : 'pseudo';
  }
  if (rarity === 'normal') return 'exact';
  const category = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
  if (category === 'flask' || /^flask\.(?!charm$)/.test(category)) return 'exact';
  if (
    ['tincture', 'map.tablet', 'map.logbook', 'map.waystone', 'map.breachstone',
      'map.barya', 'map.bosskey', 'map.ultimatum', 'sanctum.relic', 'wombgift'].includes(category) ||
    /tincture/i.test(String(item.itemClass || '')) ||
    isEndgameClass(item.itemClass, 'poe2')
  ) {
    return 'exact';
  }
  return 'pseudo';
}

function ee2Poe2SearchPercent(item) {
  const preset = ee2Poe2Preset(item);
  if (preset !== 'exact' && preset !== 'mageblood') return 10;
  const category = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
  if (preset === 'mageblood') return 2;
  if (category === 'map.tablet' || category === 'sanctum.relic') return 0;
  if (category === 'map.waystone') return 10;
  return 2;
}

function poe2AdjustedTradeCategory(item, game) {
  let category = categoryFor(item.itemClass, item.visceraSlot, game);
  if (game === 'poe2' && category === 'armour.shield') {
    const base = String(item.tradeBase || item.baseType || '');
    if (/tower shield/i.test(base)) category = 'armour.towershield';
    else if (/crest shield/i.test(base)) category = 'armour.crestshield';
    else if (/\btarge\b/i.test(base)) category = 'armour.targe';
    else if (/buckler/i.test(base)) category = 'armour.buckler';
  }
  return category;
}

function ee2Poe2GetMaxSockets(item) {
  const name = String(item?.name || item?.tradeName || '').trim();
  const special = {
    "Atziri's Splendour": 6,
    "Runeseeker's Call": 5,
    Greymake: 4,
    'Morior Invictus': 4,
    'The Bringer of Rain': 4,
    "Serle's Grit": 3,
    'Darkness Enthroned': 2,
    "Mahuxotl's Machination": 2,
    'Grasping Ring': 1,
    'Corona Amulet': 1,
    'Stalking Belt': 1
  };
  if (special[name] !== undefined) return special[name];
  const category = categoryFor(item?.itemClass, item?.visceraSlot, 'poe2') || '';
  if (
    ['armour.chest', 'weapon.twoaxe', 'weapon.twomace', 'weapon.twosword',
      'weapon.crossbow', 'weapon.bow', 'weapon.warstaff', 'weapon.staff',
      'weapon.talisman', 'weapon.trap'].includes(category)
  ) {
    return 2;
  }
  if (
    ['armour.helmet', 'armour.gloves', 'armour.boots', 'weapon.oneaxe',
      'weapon.onemace', 'weapon.onesword', 'weapon.claw', 'weapon.dagger',
      'armour.focus', 'weapon.spear', 'weapon.flail', 'weapon.wand',
      'armour.buckler', 'weapon.sceptre', 'armour.towershield', 'armour.targe',
      'armour.crestshield'].includes(category)
  ) {
    return 1;
  }
  return 0;
}

function ee2Poe2SignedGroupRoll(group) {
  if (Number.isFinite(group?.ee2SignedRoll)) {
    return {
      value: group.ee2SignedRoll,
      bounds: group.ee2SignedBounds
        ? { min: Number(group.ee2SignedBounds.min), max: Number(group.ee2SignedBounds.max) }
        : Number.isFinite(group.ee2SignedRoll) && !group.zeroRange
          ? { min: group.ee2SignedRoll, max: group.ee2SignedRoll }
          : null
    };
  }
  let value = Number(group.roll);
  let bounds = group.bounds
    ? { min: Number(group.bounds.min), max: Number(group.bounds.max) }
    : Number.isFinite(value)
      ? { min: value, max: value }
      : null;
  const alreadySigned = (group.mods || []).some((mod) => mod.signApplied === true);
  const meta = ee2Poe2GroupMetadata(group);
  const wordingNegated = meta.negatedWordings.some((pattern) =>
    (group.mods || []).some((mod) => normalizeText(mod.text) === pattern)
  );
  if (!alreadySigned && (group.negated || wordingNegated)) {
    value = -value;
    if (bounds) {
      const oldMin = bounds.min;
      const oldMax = bounds.max;
      bounds = { min: -oldMax, max: -oldMin };
    }
  }
  return { value, bounds };
}

function ee2Poe2ModWordingSign(mod, stat) {
  if (mod.signApplied === true) return 1;
  const meta = ee2Poe2GroupMetadata({ id: stat.id });
  const normalized = normalizeText(mod.text);
  if (meta.negatedWordings.includes(normalized)) return -1;
  if (
    Array.isArray(EE2_POE2_STAT_METADATA.nonNegatedPolarityWordings) &&
    EE2_POE2_STAT_METADATA.nonNegatedPolarityWordings.includes(normalized)
  ) {
    return 1;
  }
  if (statPolarityOpposed(mod.text, stat.text)) return -1;
  return 1;
}

/**
 * Effective trade-API min/max for a PoE2 pseudo-preset stat row at the
 * untouched default settings (searchStatRange=10). Mirrors EE2's
 * calculatedStatToFilter -> filterFillMinMax -> getMinMax path, starting from
 * the signed (printed-wording-resolved) roll and its roll bounds.
 */
function ee2Poe2DefaultApiRange(group, item = {}, { percentOverride = null, clampBounds = true, relative = false } = {}) {
  const meta = ee2Poe2GroupMetadata(group);
  const signed = ee2Poe2SignedGroupRoll(group);
  if (group.zeroRange && signed && !signed.bounds) {
    signed.bounds = { min: signed.value, max: signed.value };
  }
  if (!signed.bounds || !Number.isFinite(signed.value)) return { min: null, max: null };
  if (group.optionOnly) return { min: null, max: null };
  if (!/#/.test(String(group.text || '')) && !group.roll && !group.bounds) {
    return { min: null, max: null };
  }
  if (group.presence && !group.roll && !group.bounds) return { min: null, max: null };

  const value = signed.value;
  const bounds = signed.bounds;
  const rawValue = Number.isFinite(group.ee2RawSignedRoll)
    ? group.ee2RawSignedRoll
    : value;
  const dp = meta.dp || group.dp || false;
  const rarity = String(item.rarity || '').toLowerCase();
  let percent = ee2Poe2SearchPercent(item);
  if (Number.isFinite(percentOverride)) percent = percentOverride;
  if (group.zeroRange && !relative) percent = 0;
  const modifiable =
    !item.corrupted && !item.mirrored && !item.sanctified && !item.isUnmodifiable;
  if (rarity === 'magic' && !modifiable) percent = 0;
  if (/^Has # Charm Slots?$/i.test(String(group.text || '').trim())) percent = 0;
  const category = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
  const isPerfectWindowItem =
    rarity === 'unique' ||
    (rarity === 'magic' && (category === 'jewel' || category === 'map.tablet')) ||
    (group.mods || []).some(
      (mod) => Number(mod.tier) === 1 && (mod.type === 'fractured' || mod.label === 'fractured')
    );
  if (isPerfectWindowItem && !relative) {
    const perfect =
      meta.better === -1 ? value <= bounds.min : value >= bounds.max;
    if (perfect) percent = 0;
  }

  const filterBoundMin = ee2PercentRoll(bounds.min, -0, Math.floor, dp);
  const filterBoundMax = ee2PercentRoll(bounds.max, +0, Math.ceil, dp);
  let defaultMin;
  let defaultMax;
  if (meta.better === 0) {
    defaultMin = ee2RoundRoll(value, dp);
    defaultMax = defaultMin;
  } else if (!relative && (rarity === 'unique' || dp === 2)) {
    defaultMin = ee2PercentRollDelta(value, bounds.max - bounds.min, -percent, Math.floor, dp);
    defaultMax = ee2PercentRollDelta(value, bounds.max - bounds.min, +percent, Math.ceil, dp);
  } else {
    defaultMin = ee2PercentRoll(rawValue, -percent, Math.floor, dp);
    defaultMax = ee2PercentRoll(rawValue, +percent, Math.ceil, dp);
  }
  if (clampBounds) {
    defaultMin = Math.max(defaultMin, filterBoundMin);
    defaultMax = Math.min(defaultMax, filterBoundMax);
  }

  let thresholdMin = null;
  let thresholdMax = null;
  if (meta.better === 1) thresholdMin = defaultMin;
  else if (meta.better === -1) thresholdMax = defaultMax;
  else {
    thresholdMin = defaultMin;
    thresholdMax = defaultMax;
  }
  if (meta.inverted) {
    return {
      min: thresholdMax == null ? null : -thresholdMax,
      max: thresholdMin == null ? null : -thresholdMin
    };
  }
  return {
    min: thresholdMin == null ? null : thresholdMin,
    max: thresholdMax == null ? null : thresholdMax
  };
}

/**
 * Extract the printed numbers that correspond to the trade stat's "#" slots.
 *
 * Trade texts can contain literal constants next to placeholders ("Adds # to #
 * Lightning Damage to Attacks per 20 Intelligence", "Alternating every 5
 * seconds: Take #%…"). Averaging every digit would include the 20/5 and send a
 * value the trade site does not use. Match the printed line against the resolved
 * template and take only the captured placeholder values; callers fall back to
 * their existing values when the wording differs (aliases/fuzzy OCR).
 */
function tradeStatRolls(printedText, statText) {
  let template = String(statText || '').trim();
  if (!template.includes('#')) return [];
  template = template.replace(/\s*\(Local\)\s*$/i, '');
  // Advanced clipboard lines can contain embedded newlines from wrapped game
  // tooltips; whitespace is not part of a stat template.
  template = template.replace(/\s+/g, ' ').trim();
  template = template.replace(/\+/g, '');
  template = template.replace(/\btimes\b/gi, 'time');
  const printed = String(printedText || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\+/g, '')
    .replace(/\btimes\b/gi, 'time');
  const escaped = template.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let pattern = escaped.replace(/#/g, '(-?\\d+(?:\\.\\d+)?)');
  pattern = pattern
    .replace(/\b(increased|reduced)\b/gi, '(?:increased|reduced)')
    .replace(/\b(more|less)\b/gi, '(?:more|less)')
    .replace(/\b(faster|slower)\b/gi, '(?:faster|slower)')
    .replace(/\b(gain|lose)\b/gi, '(?:gain|lose)');
  let match = new RegExp(`^\\s*${pattern}\\s*$`, 'i').exec(printed);
  if (!match) {
    // Some resolved wordings append a clause after the trade template
    // ("... Charges per use. -1% to this value when used"). The template's
    // placeholders still identify the correct rolls; do not average the
    // trailing literal numbers into the trade value.
    match = new RegExp(`^\\s*${pattern}`, 'i').exec(printed);
  }
  if (!match) return [];
  return match.slice(1).map(Number).filter((value) => Number.isFinite(value));
}

/**
 * Which trade stat twin an item's printed mod belongs to.
 *
 * Weapons use the "(Local)" trade stat for their own damage, attack/cast speed,
 * accuracy, leech and poison rolls. Armour, shields, foci and quivers only use
 * local twins for their own defences/block; attack speed and accuracy printed on
 * those items are global. Jewellery, flasks and jewels are never local.
 */
function preferLocalStat(itemClass, text, modType = 'explicit', game = 'poe1') {
  if (!isEquipment(itemClass, game)) return false;
  const category = String(categoryFor(itemClass, null, game) || '');
  if (category.startsWith('weapon.')) return true;
  const value = String(text || '');
  return LOCAL_DEFENCE_RE.test(value) && !NON_LOCAL_ARMOUR_RE.test(value);
}

/**
 * A matrix trade-stat id may only override the text resolver when it belongs
 * to the source the normal search should use. Normal affixes are searched as
 * explicit (crafted/fractured/desecrated are player-equivalent for pricing);
 * only real implicits/rune/enchant sources keep those groups. Without this,
 * a matrix fallback such as corrupted_implicit can turn a normal +Life or
 * desecrated +Life roll into an IMPLICIT trade filter.
 */
function matrixEntryAllowed(mod, entry) {
  const type = String(mod?.type || 'explicit');
  const entryType = String(entry?.type || 'explicit');
  if (type === 'implicit') return entryType === 'implicit';
  if (type === 'enchant') return entryType === 'enchant' || entryType === 'implicit';
  // Runes/soul cores have their own trade family. If the matrix row has no
  // rune stat id, fall through to the text resolver with type=rune, which
  // prefers rune.* and only falls back to explicit when no rune stat exists.
  if (type === 'rune') return entryType === 'rune';
  if (type === 'crafted') return entryType === 'crafted' || entryType === 'explicit';
  if (type === 'fractured') return entryType === 'fractured' || entryType === 'explicit';
  if (type === 'desecrated') return entryType === 'explicit';
  if (type === 'sanctified') return entryType === 'sanctum';
  if (type === 'veiled') return entryType === 'veiled' || entryType === 'explicit';
  if (type === 'scourge') return entryType === 'scourge' || entryType === 'explicit';
  // effective.type is already normalised to explicit for crafted/fractured/
  // desecrated/sanctified/essence before this check, so only explicit (normal)
  // entries are valid here.
  return entryType === 'explicit';
}
function bundledIcons(game = 'poe1') {
  const normalized = normalizeGame(game);
  if (normalized !== 'poe2') return { base: {}, unique: {} };
  if (bundledIconManifests.has(normalized)) return bundledIconManifests.get(normalized);
  let manifest = { base: {}, unique: {} };
  try {
    const file = path.join(__dirname, '..', '..', '..', 'data', 'poe2', 'base-icons.json');
    manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    /* no bundled art */
  }
  bundledIconManifests.set(normalized, manifest);
  return manifest;
}
function bundledIcon(kind, name, game = 'poe1') {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  const file = bundledIcons(game)[kind]?.[key];
  return file ? `nyxih-icon://base/${encodeURIComponent(file)}` : null;
}

/**
 * Presentation for the "which unidentified unique is this?" chooser. Keep the
 * established uniqueCandidates name list for search/API compatibility and add
 * local artwork/base labels so the player can recognise the dropped jewel
 * visually instead of reading a wall of button labels.
 */
function unidentifiedUniqueCandidateCards(candidates, game = 'poe1') {
  return (Array.isArray(candidates) ? candidates : [])
    .map((candidate) => {
      const name = String(candidate?.name || '').trim();
      return {
        name,
        base: String(candidate?.base || '').trim(),
        icon: bundledIcon('unique', name, game)
      };
    })
    .filter((candidate) => candidate.name);
}

function bundledBaseSuffixIcon(name, game = 'poe1') {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  const baseIcons = bundledIcons(game).base || {};
  let best = '';
  for (const candidate of Object.keys(baseIcons)) {
    if (candidate.length > best.length && (key === candidate || key.endsWith(` ${candidate}`))) {
      best = candidate;
    }
  }
  return best ? `nyxih-icon://base/${encodeURIComponent(baseIcons[best])}` : null;
}

const LEAGUES_URL = 'https://www.pathofexile.com/api/trade/data/leagues';const FETCH_BATCH = 10;
// The price popup shows 20 listings up front, like the familiar Awakened-style
// price list: two ten-listing fetch batches run in parallel. There is no Load
// more; the fixed ten-row viewport scrolls through all 20.
const LISTING_DEFAULT = 20;
const LISTING_MAX = 20;
const RARITY_FILTERS = ['normal', 'magic', 'rare'];

function normalizeRarityOption(value) {
  const rarity = String(value || '').trim().toLowerCase();
  return rarity === 'normal' ||
    rarity === 'magic' ||
    rarity === 'rare' ||
    rarity === 'nonunique' ||
    rarity === 'any'
    ? rarity
    : null;
}

function normalizeRaritySelection(value) {
  if (!Array.isArray(value)) return null;
  const selected = [];
  for (const entry of value) {
    const rarity = normalizeRarityOption(entry);
    if (!rarity || !RARITY_FILTERS.includes(rarity) || selected.includes(rarity)) continue;
    selected.push(rarity);
  }
  return selected.length ? selected.sort((a, b) => RARITY_FILTERS.indexOf(a) - RARITY_FILTERS.indexOf(b)) : null;
}

function clampListingLimit(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return LISTING_DEFAULT;
  return Math.max(FETCH_BATCH, Math.min(LISTING_MAX, Math.round(number / FETCH_BATCH) * FETCH_BATCH));
}

const SEARCH_POLICY = 'search';
const FETCH_POLICY = 'fetch';

let leaguesCache = { poe1: null, poe2: null };

const SEARCH_TTL_MS = 300_000;
const searchCache = new TtlCache({ ttlMs: SEARCH_TTL_MS });
const fetchCache = new TtlCache({ ttlMs: SEARCH_TTL_MS });
// Fetched listing payloads keyed by listing id, independent of the search id.
// Changing a min/max or toggling a stat produces a new query id, but most of the
// top listing ids stay the same; reusing their already-fetched payloads avoids a
// second (or third) fetch wait and the matching GGG rate-limit spend.
const listingEntryCache = new TtlCache({ ttlMs: SEARCH_TTL_MS, max: 800 });

/** Last query sent, for diagnosing unexpected result counts. No clipboard data. */
let debugDir = null;
let lastBody = null;

/* ---------------- leagues ---------------- */

/** @returns {string|null} 'currency' | 'divination card' | 'fragment' | null */
function unsupportedKind(item) {
  if (/^(map fragments|misc map items)$/i.test(item.itemClass || '')) return 'fragment';
  if (item.rarity === 'currency') return 'currency';
  if (item.rarity === 'divination card') return 'divination card';
  return null;
}

/**
 * A profile/game mismatch is the usual reason a perfectly tradeable item is
 * "unsupported": e.g. the PoE2 Uncut Spirit Gem being checked while the profile
 * is still Path of Exile 1 (league Covens). Detect the other game's classes so
 * the popup can say what is wrong instead of "no trade market".
 */
function gameMismatchFor(item, game) {
  const other = game === 'poe2' ? 'poe1' : 'poe2';
  const itemClass = String(item?.itemClass || '');
  if (!itemClass) return null;
  const knownInOther =
    Boolean(categoryFor(itemClass, item.rarity, other)) ||
    isEndgameClass(itemClass, other) ||
    (other === 'poe2' && /^uncut\s+(?:skill|spirit|support)\s+gems?$/i.test(itemClass));
  if (!knownInOther) return null;
  const activeName = game === 'poe2' ? 'Path of Exile 2' : 'Path of Exile 1';
  const itemName = other === 'poe2' ? 'Path of Exile 2' : 'Path of Exile 1';
  return {
    activeGame: game,
    itemGame: other,
    message: `This looks like a ${itemName} item, but Nyxih is using the ${activeName} profile. Switch to ${itemName} in Settings → Game profile (or use Automatic detection) to price it.`
  };
}

/**
 * The official trade site shows property filters at 20% quality for modifiable
 * PoE 2 items (the same convention used by Exiled Exchange 2 / Awakened PoE
 * Trade: `propAt20Quality`). The clipboard's Physical Damage line is the
 * current-quality weapon range, so scale it to the trade-site quality. For
 * rare/magic weapons the bundled base damage plus the local physical mods give
 * the same rounded range GGG reports (`extended.pdps`); uniques keep the
 * current-quality value.
 */
function applyPoe2TradeQualityDps(item, base) {
  if (!item?.weapon || item.rarity === 'unique') return;
  if (item.corrupted || item.twiceCorrupted || item.mirrored) return;
  if (/^Sanctified$/im.test(String(item.raw || ''))) return;
  if (
    (item.mods || []).some((mod) =>
      /Quality does not increase Physical Damage/i.test(String(mod.text || ''))
    )
  ) {
    return;
  }
  const quality = Number.isFinite(item.quality) ? item.quality : 0;
  const targetQuality = Math.max(20, quality);
  if (targetQuality === quality) return;

  let pdps = null;
  const baseMin = Number(base?.damage_min);
  const baseMax = Number(base?.damage_max);
  if (Number.isFinite(baseMin) && Number.isFinite(baseMax)) {
    let flatMin = 0;
    let flatMax = 0;
    let incr = 0;
    for (const mod of item.mods || []) {
      const text = String(mod.text || '').trim();
      const added = /^Adds ([\d.]+) to ([\d.]+) Physical Damage$/i.exec(text);
      if (added) {
        flatMin += Number(added[1]);
        flatMax += Number(added[2]);
        continue;
      }
      const increased = /^([\d.]+)% increased Physical Damage$/i.exec(text);
      if (increased) incr += Number(increased[1]);
    }
    const min = (baseMin + flatMin) * (1 + incr / 100) * (1 + targetQuality / 100);
    const max = (baseMax + flatMax) * (1 + incr / 100) * (1 + targetQuality / 100);
    pdps = ((Math.round(min) + Math.round(max)) / 2) * item.weapon.aps;
  } else if (Number.isFinite(item.weapon.pdps)) {
    pdps = item.weapon.pdps * ((1 + targetQuality / 100) / (1 + quality / 100));
  }
  if (!Number.isFinite(pdps)) return;
  const round = (value) => Math.round(value * 100) / 100;
  item.weapon.pdps = round(pdps);
  item.weapon.dps = round(pdps + (item.weapon.edps || 0));
}

// The only extra affixes that default on for ordinary attack weapons are the
// ones that change the weapon's skill setup rather than its printed DPS.
const WEAPON_LEVEL_GROUP = /\bto Level of\b/i;
const WEAPON_EXTRA_PROJECTILE_GROUP = /\badditional (?:Arrows?|Projectiles?)\b/i;

/**
 * Choose the default mod groups for the active game's weapon families.
 * PoE 1 and PoE 2 share this rule but get their family from their own base
 * data / class list (see weapon-types.js).
 */
function selectWeaponDefaultIds(grouped, item, game) {
  const family = weaponKind(item, game);
  if (!family) return [];
  const isCaster = family === 'casterWeapon' || family === 'casterOffhand';
  const isQuiver = family === 'quiver';
  const selected = [];
  for (const group of grouped) {
    const text = String(group?.text || '');
    let use = false;
    if (WEAPON_LEVEL_GROUP.test(text) || WEAPON_EXTRA_PROJECTILE_GROUP.test(text)) {
      use = true;
    } else if (isCaster) {
      // The user's magic-weapon baseline plus the two affixes that most often
      // move caster prices: cast speed and spell critical chance/damage.
      use =
        /Spell Damage|Damage to Spells|Damage with Spells/i.test(text) ||
        /Cast Speed/i.test(text) ||
        /Critical.*(?:Spell|Spells)/i.test(text) ||
        /Spell.*Critical/i.test(text);
    } else if (isQuiver) {
      // Quivers have no DPS property rows, so their equivalent basic attack
      // stats are selected directly: added damage, attack speed, crit/crit
      // damage, and increased attack damage.
      const spellText =
        /Spell Damage|Damage to Spells|Damage with Spells|Cast Speed/i.test(text) ||
        /Critical.*(?:Spell|Spells)|Spell.*Critical/i.test(text);
      use =
        !spellText &&
        ((/^Adds # to # /i.test(text) && /Damage/i.test(text)) ||
          /Attack Speed/i.test(text) ||
          /Critical/i.test(text) ||
          /increased .*Damage/i.test(text));
    }
    if (use) selected.push(groupKey(group));
  }
  return selected;
}

const EE2_ARMOUR_PROPERTY_REFS = {
  ar: {
    flat: ['# to Armour'],
    incr: ['#% increased Armour', '#% increased Armour and Energy Shield',
      '#% increased Armour and Evasion', '#% increased Armour, Evasion and Energy Shield']
  },
  ev: {
    flat: ['# to Evasion Rating'],
    incr: ['#% increased Evasion Rating', '#% increased Armour and Evasion',
      '#% increased Evasion and Energy Shield', '#% increased Armour, Evasion and Energy Shield']
  },
  es: {
    flat: ['# to maximum Energy Shield'],
    incr: ['#% increased Energy Shield', '#% increased Armour and Energy Shield',
      '#% increased Evasion and Energy Shield', '#% increased Armour, Evasion and Energy Shield']
  },
  ward: {
    flat: ['# to maximum Runic Ward'],
    incr: ['#% increased Runic Ward']
  },
  block: { flat: [], incr: ['#% increased Block chance'] }
};
const EE2_WEAPON_PROPERTY_REFS = {
  physFlat: ['Adds # to # Physical Damage'],
  physIncr: ['#% increased Physical Damage'],
  attackSpeed: ['#% increased Attack Speed'],
  critFlat: ['#% to Critical Hit Chance'],
  critIncr: ['#% increased Critical Hit Chance'],
  fireFlat: ['Adds # to # Fire Damage'],
  coldFlat: ['Adds # to # Cold Damage'],
  lightningFlat: ['Adds # to # Lightning Damage'],
  spiritFlat: ['# to Spirit'],
  spiritIncr: ['#% increased Spirit']
};

function ee2Poe2PropertyRef(text) {
  return normalizeText(String(text || '').replace(/\s*\(Local\)\s*$/i, ''));
}

function ee2Poe2ResolutionRoll(entry) {
  const { mod, stat } = entry;
  if (!stat) return null;
  const captured = tradeStatRolls(mod.text, stat.text);
  const values = captured.length
    ? captured
    : Array.isArray(mod.values)
      ? mod.values
      : [];
  if (!values.length) return null;
  let value = values.reduce((sum, entryValue) => sum + entryValue, 0) / values.length;
  let min = mod.bounds ? Number(mod.bounds.min) : value;
  let max = mod.bounds ? Number(mod.bounds.max) : value;
  const sign = ee2Poe2ModWordingSign(mod, stat);
  if (sign < 0) {
    value = -value;
    const oldMin = min;
    const oldMax = max;
    min = -oldMax;
    max = -oldMin;
  }
  return { value, min, max };
}

function ee2Poe2PropertySums(resolutions, references, item) {
  const wanted = new Set(references.map(ee2Poe2PropertyRef));
  const sums = { value: 0, min: 0, max: 0 };
  for (const entry of resolutions || []) {
    if (!entry?.stat) continue;
    if (!wanted.has(ee2Poe2PropertyRef(entry.stat.text))) continue;
    const roll = ee2Poe2ResolutionRoll(entry, item);
    if (!roll) continue;
    sums.value += roll.value;
    sums.min += roll.min;
    sums.max += roll.max;
  }
  return sums;
}

function ee2Poe2PropAt20Quality(total, refs, item, resolutions) {
  const flat = ee2Poe2PropertySums(resolutions, refs.flat, item);
  const incr = ee2Poe2PropertySums(resolutions, refs.incr, item);
  const quality = Number(item.quality) || 0;
  const modifiable =
    !item.corrupted && !item.twiceCorrupted && !item.mirrored && !item.sanctified;
  const qualityForTrade = modifiable ? Math.max(20, quality) : quality;
  const base = total / (1 + incr.value / 100) / (1 + quality / 100) - flat.value;
  return {
    value: (base + flat.value) * (1 + incr.value / 100) * (1 + qualityForTrade / 100),
    min: (base + flat.min) * (1 + incr.min / 100) * (1 + qualityForTrade / 100),
    max: (base + flat.max) * (1 + incr.max / 100) * (1 + qualityForTrade / 100)
  };
}

function ee2Poe2CalcPropBounds(total, refs, item, resolutions, inverted = false) {
  const flat = ee2Poe2PropertySums(resolutions, refs.flat, item);
  const incr = ee2Poe2PropertySums(resolutions, refs.incr, item);
  if (inverted) {
    const base = total * (1 + incr.value / 100) - flat.value;
    return {
      value: total,
      min: (base + flat.min) / (1 + incr.min / 100),
      max: (base + flat.max) / (1 + incr.max / 100)
    };
  }
  const base = total / (1 + incr.value / 100) - flat.value;
  return {
    value: total,
    min: (base + flat.min) * (1 + incr.min / 100),
    max: (base + flat.max) * (1 + incr.max / 100)
  };
}

function ee2Poe2PropertyRange(roll, { better = 1, dp = false, percent = 10, relative = false, clampBounds = true } = {}) {
  if (!roll || !Number.isFinite(roll.value)) return { min: null, max: null };
  const bounds = {
    min: Number.isFinite(roll.min) ? roll.min : roll.value,
    max: Number.isFinite(roll.max) ? roll.max : roll.value
  };
  const bMin = ee2PercentRoll(bounds.min, -0, Math.floor, dp);
  const bMax = ee2PercentRoll(bounds.max, +0, Math.ceil, dp);
  let dMin;
  let dMax;
  if (better === 0) {
    dMin = ee2RoundRoll(roll.value, dp);
    dMax = dMin;
  } else if (!relative && dp === 2) {
    dMin = ee2PercentRollDelta(roll.value, bounds.max - bounds.min, -percent, Math.floor, dp);
    dMax = ee2PercentRollDelta(roll.value, bounds.max - bounds.min, +percent, Math.ceil, dp);
  } else {
    dMin = ee2PercentRoll(roll.value, -percent, Math.floor, dp);
    dMax = ee2PercentRoll(roll.value, +percent, Math.ceil, dp);
  }
  if (clampBounds) {
    dMin = Math.max(dMin, bMin);
    dMax = Math.min(dMax, bMax);
  }
  return {
    min: better >= 0 ? dMin : null,
    max: better <= 0 ? dMax : null
  };
}

function ee2Poe2PropertyMultiplier(roll, multiplier) {
  return {
    value: roll.value * multiplier.value,
    min: roll.min * multiplier.min,
    max: roll.max * multiplier.max
  };
}

function ee2Poe2PropertySumRolls(...rolls) {
  return {
    value: rolls.reduce((sum, roll) => sum + roll.value, 0),
    min: rolls.reduce((sum, roll) => sum + roll.min, 0),
    max: rolls.reduce((sum, roll) => sum + roll.max, 0)
  };
}

/** Keep computed roll labels to one decimal without changing the precise search value. */
function concisePropertyRoll(value) {
  const number = Number(value);
  return Number.isFinite(number) ? String(Math.round((number + Math.sign(number) * Number.EPSILON) * 10) / 10) : String(value);
}

/**
 * Rebuild a printed property total after removing unchecked socketed-rune
 * contributions. The copied damage/defence header includes every socketed
 * modifier, so subtracting a rune from the query must also subtract its baked-in
 * effect from the total passed to the normal EE2 range helpers.
 */
function ee2Poe2ActivePropertyTotal(
  total,
  refs,
  item,
  allResolutions,
  activeResolutions,
  { at20 = false, inverted = false } = {}
) {
  if (activeResolutions === allResolutions) return total;
  const flatRefs = refs?.flat || [];
  const incrRefs = refs?.incr || [];
  const allFlat = ee2Poe2PropertySums(allResolutions, flatRefs, item);
  const allIncr = ee2Poe2PropertySums(allResolutions, incrRefs, item);
  const activeFlat = ee2Poe2PropertySums(activeResolutions, flatRefs, item);
  const activeIncr = ee2Poe2PropertySums(activeResolutions, incrRefs, item);
  if (at20) {
    const quality = Number(item.quality) || 0;
    const base = total / (1 + allIncr.value / 100) / (1 + quality / 100) - allFlat.value;
    // Reconstruct the same pre-quality-trade total the normal helper expects;
    // that helper applies its own Q20 floor/corruption quality rule.
    return (base + activeFlat.value) * (1 + activeIncr.value / 100) * (1 + quality / 100);
  }
  if (inverted) {
    const base = total * (1 + allIncr.value / 100) - allFlat.value;
    return (base + activeFlat.value) / (1 + activeIncr.value / 100);
  }
  const base = total / (1 + allIncr.value / 100) - allFlat.value;
  return (base + activeFlat.value) * (1 + activeIncr.value / 100);
}

/**
 * PoE2 properties: EE2 computes quality-adjusted armour/weapon ranges from the
 * contributing local affix bounds, then converts them to trade-api bounds.
 * Identified uniques receive summary rows too; every non-zero rolled property
 * starts enabled at its exact item value (other presets keep their old rules).
 */
function poe2PropertyFilterRows(
  item,
  resolutions = [],
  { enabledIds, mins = {}, maxs = {}, game = 'poe2', excludedMods = null, socketEnabled = false } = {}
) {
  const preset = ee2Poe2Preset(item);
  const category = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
  const weapon = item.weapon || null;
  const attackWeapon = weaponKind(item, game) === 'attackWeapon';
  const defences = item.defences || {};
  const activeResolutions =
    excludedMods && excludedMods.size
      ? resolutions.filter((entry) => !excludedMods.has(entry.mod))
      : resolutions;
  const rows = [];
  const affixes = item.affixes || {};
  const showOpenAffixes =
    (item.rarity === 'rare' || item.rarity === 'magic') &&
    Boolean(category) &&
    !category.startsWith('map.');
  if (affixes.maxPrefixes && showOpenAffixes) {
    for (const [id, text, value] of [
      ['pseudo.pseudo_number_of_empty_prefix_mods', 'Open Prefixes', affixes.emptyPrefixes],
      ['pseudo.pseudo_number_of_empty_suffix_mods', 'Open Suffixes', affixes.emptySuffixes]
    ]) {
      if (!Number.isFinite(value) || value < 0) continue;
      rows.push({
        id, text, display: text, roll: value,
        rollText: String(value),
        // Every Magic item starts with both open-slot boxes ticked, including
        // zero counts. Rare items start unticked. The counts and prefilled
        // fields are always automatic; zero Magic constraints are omitted
        // from the sent query so they do not filter the result to nothing.
        enabled: enabledIds === undefined ? item.rarity === 'magic' : enabledIds.includes(id),
        min: Number.isFinite(mins[id]) ? mins[id] : value,
        max: Number.isFinite(maxs[id]) ? maxs[id] : null,
        bounds: null, tier: null, pseudo: false, implicit: false, fractured: false,
        mercenary: null, linkGroup: null, property: true, footer: true, minOnly: true, step: 1
      });
    }
  }

  const add = (
    id,
    text,
    roll,
    enabledByDefault,
    { better = 1, dp = false, step = 1, format = (value) => String(value) } = {}
  ) => {
    if (!roll || !Number.isFinite(roll.value)) return;
    const rarePropertyFive =
      rareGearUsesFivePercent({ ...item, game: 'poe2' }) &&
      id !== 'socket.count' &&
      id !== 'pseudo.pseudo_number_of_uses_remaining';
    const range = ee2Poe2PropertyRange(roll, {
      better,
      dp,
      percent: rarePropertyFive ? 5 : 10,
      relative: rarePropertyFive,
      clampBounds: !rarePropertyFive
    });
    const uniqueExactProperty =
      game === 'poe2' &&
      String(item?.rarity || '').toLowerCase() === 'unique' &&
      Number(roll.value) !== 0;
    if (uniqueExactProperty) {
      // Every rolled property on a unique matters to its price: start at the
      // item's actual value instead of the normal 10% range / 7% headroom.
      const exact = Number(Number(roll.value).toFixed(6));
      if (better < 0) {
        range.min = null;
        range.max = exact;
      } else if (better === 0) {
        range.min = exact;
        range.max = exact;
      } else {
        range.min = exact;
        range.max = null;
      }
    }
    const enabled =
      enabledIds === undefined
        ? uniqueExactProperty || enabledByDefault
        : enabledIds.includes(id);
    rows.push({
      id,
      key: id,
      text,
      display: text,
      roll: roll.value,
      rollText: format(concisePropertyRoll(roll.value)),
      enabled,
      min: Number.isFinite(mins[id]) ? mins[id] : range.min,
      max: Number.isFinite(maxs[id]) ? maxs[id] : range.max,
      bounds: null,
      tier: null,
      pseudo: false,
      implicit: false,
      fractured: false,
      mercenary: null,
      linkGroup: null,
      property: true,
      footer: false,
      minOnly: better > 0,
      step,
      uniqueExact: uniqueExactProperty
    });
  };

  if (game === 'poe2') {
    const socketCount = Array.isArray(item.sockets) ? item.sockets.length : 0;
    const manualSocketMinimum = socketEnabled
      ? (Number.isFinite(mins['socket.count']) ? Math.max(0, Math.round(mins['socket.count'])) : socketCount)
      : null;
    if (socketCount > 0 || (manualSocketMinimum !== null && manualSocketMinimum > 0)) {
      let socketLimit = 2;
      try {
        const base = getMatrixEngine('poe2').base(
          item.tradeBase || cleanBaseForLookup(item.baseType || item.typeLine)
        );
        if (Number.isFinite(Number(base?.socket_limit)) && Number(base.socket_limit) > 0) {
          socketLimit = Number(base.socket_limit);
        }
      } catch {
        /* default capacity */
      }
      const socketValue = manualSocketMinimum !== null ? manualSocketMinimum : socketCount;
      add(
        'socket.count',
        'Rune Sockets',
        { value: socketValue, min: socketValue, max: socketValue },
        socketEnabled || socketCount > socketLimit || Boolean(item.corrupted),
        { step: 1 }
      );
    }
    if (
      Number.isFinite(item.tabletUses) &&
      item.tabletUses >= 0 &&
      !/^Temple Tablet$/i.test(String(item.baseType || item.tradeBase || ''))
    ) {
      const uses = {
        value: item.tabletUses,
        min: item.tabletUses,
        max: item.tabletUses
      };
      add('pseudo.pseudo_number_of_uses_remaining', 'Uses remaining', uses, true, {
        step: 1
      });
      const usesBounds = (item.mods || []).find((mod) =>
        /^\d+\s+uses? remaining$/i.test(String(mod.text || '').trim())
      )?.bounds;
      if (usesBounds) {
        rows[rows.length - 1].signedBounds = {
          min: usesBounds.min,
          max: usesBounds.max
        };
      }
    }
    // Exiled Exchange clears identified-unique weapon fields in its parser, so
    // it never builds their armour/weapon summaries. Nyxih keeps those parsed
    // fields and must show the same normal base-stat rows for uniques too.
    if (preset !== 'pseudo' && item.rarity !== 'unique') return rows;

    if (category.startsWith('armour.')) {
      const fields = [
        ['ar', 'Armour', defences.armour, true, true],
        ['ev', 'Evasion Rating', defences.evasion, true, true],
        ['es', 'Energy Shield', defences.energyShield, true, true],
        ['ward', 'Runic Ward', defences.ward, false, false],
        ['block', 'Block', defences.block, false, false]
      ];
      const hasArmourProperty = fields.some(([, , total]) => total);
      if (hasArmourProperty) {
        for (const [key, label, total, enabledByDefault, qualityAdjusted] of fields) {
          if (!Number.isFinite(Number(total)) || Number(total) === 0) continue;
          const refs = EE2_ARMOUR_PROPERTY_REFS[key];
          const activeTotal = ee2Poe2ActivePropertyTotal(
            Number(total),
            refs,
            item,
            resolutions,
            activeResolutions,
            { at20: qualityAdjusted }
          );
          const roll = qualityAdjusted
            ? ee2Poe2PropAt20Quality(
                activeTotal,
                refs,
                item,
                activeResolutions
              )
            : ee2Poe2CalcPropBounds(
                activeTotal,
                refs,
                item,
                activeResolutions
              );
          add(`armour.${key}`, label, roll, enabledByDefault, { step: 1 });
        }
      }
    }

    if (category.startsWith('weapon.') && weapon) {
      const attackSpeedRefs = { flat: [], incr: EE2_WEAPON_PROPERTY_REFS.attackSpeed };
      const activeApsTotal = ee2Poe2ActivePropertyTotal(
        Number(weapon.aps) || 0,
        attackSpeedRefs,
        item,
        resolutions,
        activeResolutions
      );
      const aps = ee2Poe2CalcPropBounds(
        activeApsTotal,
        attackSpeedRefs,
        item,
        activeResolutions
      );
      const physicalAverage = (weapon.physical || []).reduce(
        (sum, [low, high]) => sum + (Number(low) + Number(high)) / 2,
        0
      );
      const elementalAverage = (weapon.elemental || []).reduce(
        (sum, [low, high]) => sum + (Number(low) + Number(high)) / 2,
        0
      );
      const physicalRefs = {
        flat: EE2_WEAPON_PROPERTY_REFS.physFlat,
        incr: EE2_WEAPON_PROPERTY_REFS.physIncr
      };
      const activePhysicalAt20Total = ee2Poe2ActivePropertyTotal(
        physicalAverage,
        physicalRefs,
        item,
        resolutions,
        activeResolutions,
        { at20: true }
      );
      const physAt20 = ee2Poe2PropAt20Quality(
        activePhysicalAt20Total,
        physicalRefs,
        item,
        activeResolutions
      );
      const pdps = ee2Poe2PropertyMultiplier(physAt20, aps);
      const elementalRefs = {
        flat: [
          ...EE2_WEAPON_PROPERTY_REFS.fireFlat,
          ...EE2_WEAPON_PROPERTY_REFS.coldFlat,
          ...EE2_WEAPON_PROPERTY_REFS.lightningFlat
        ],
        incr: []
      };
      const activeElementalAverage = ee2Poe2ActivePropertyTotal(
        elementalAverage,
        elementalRefs,
        item,
        resolutions,
        activeResolutions
      );
      const elementalHit = ee2Poe2CalcPropBounds(
        activeElementalAverage,
        elementalRefs,
        item,
        activeResolutions
      );
      const edps = ee2Poe2PropertyMultiplier(elementalHit, aps);
      const total = ee2Poe2PropertySumRolls(pdps, edps);

      if (elementalAverage > 0 && total.value > 0) {
        add('weapon.dps', 'Total DPS', total, true, { step: 0.01 });
        add(
          'weapon.edps',
          'Ele. DPS',
          edps,
          attackWeapon || edps.value / total.value >= 0.15,
          { step: 0.01 }
        );
      }
      if (physicalAverage > 0) {
        add(
          'weapon.pdps',
          'Phys. DPS',
          pdps,
          attackWeapon && total.value > 0,
          { step: 0.01 }
        );
      }
      if (Number.isFinite(Number(weapon.aps)) && Number(weapon.aps) > 0) {
        add('weapon.aps', 'Atk. Speed', aps, attackWeapon, { step: 0.01 });
      }
      if (Number.isFinite(Number(weapon.crit)) && Number(weapon.crit) > 0) {
        const critRefs = {
          flat: EE2_WEAPON_PROPERTY_REFS.critFlat,
          incr: EE2_WEAPON_PROPERTY_REFS.critIncr
        };
        const activeCrit = ee2Poe2ActivePropertyTotal(
          Number(weapon.crit),
          critRefs,
          item,
          resolutions,
          activeResolutions
        );
        const crit = ee2Poe2CalcPropBounds(
          activeCrit,
          critRefs,
          item,
          activeResolutions
        );
        add('weapon.crit', 'Crit. Chance', crit, attackWeapon, {
          step: 0.1,
          dp: 2,
          format: (value) => `${value}%`
        });
        const critRow = rows[rows.length - 1];
        if (critRow && !critRow.uniqueExact) {
          // A minimum below the printed roll should not show hundredths the UI
          // cannot step: 19.81 becomes the cleaner one-decimal default 19.8.
          critRow.min = Math.floor(Number(critRow.min) * 10) / 10;
        }
      }
      if (Number.isFinite(Number(weapon.reload)) && Number(weapon.reload) > 0) {
        const activeReload = ee2Poe2ActivePropertyTotal(
          Number(weapon.reload),
          attackSpeedRefs,
          item,
          resolutions,
          activeResolutions,
          { inverted: true }
        );
        const reload = ee2Poe2CalcPropBounds(
          activeReload,
          attackSpeedRefs,
          item,
          activeResolutions,
          true
        );
        add('weapon.reload_time', 'Reload Time', reload, false, {
          better: -1,
          step: 0.01
        });
      }
      if (Number.isFinite(Number(defences.spirit)) && Number(defences.spirit) > 0) {
        const spiritRefs = {
          flat: EE2_WEAPON_PROPERTY_REFS.spiritFlat,
          incr: EE2_WEAPON_PROPERTY_REFS.spiritIncr
        };
        const activeSpirit = ee2Poe2ActivePropertyTotal(
          Number(defences.spirit),
          spiritRefs,
          item,
          resolutions,
          activeResolutions
        );
        const spirit = ee2Poe2CalcPropBounds(
          activeSpirit,
          spiritRefs,
          item,
          activeResolutions
        );
        add('armour.spirit', 'Spirit', spirit, true, { step: 1 });
      }
    }
    if (
      category.startsWith('weapon.') &&
      !rows.some((row) => row.id === 'armour.spirit') &&
      Number.isFinite(Number(defences.spirit)) &&
      Number(defences.spirit) > 0
    ) {
      const spiritRefs = {
        flat: EE2_WEAPON_PROPERTY_REFS.spiritFlat,
        incr: EE2_WEAPON_PROPERTY_REFS.spiritIncr
      };
      const activeSpirit = ee2Poe2ActivePropertyTotal(
        Number(defences.spirit),
        spiritRefs,
        item,
        resolutions,
        activeResolutions
      );
      const spirit = ee2Poe2CalcPropBounds(
        activeSpirit,
        spiritRefs,
        item,
        activeResolutions
      );
      add('armour.spirit', 'Spirit', spirit, true, { step: 1 });
    }
    return rows;
  }
  return null;
}

/** Defence/weapon properties are trade filters, not stat ids. */
function propertyFilterRows(
  item,
  { enabledIds, mins = {}, maxs = {}, ocr = false, game = 'poe1', resolutions = [], excludedMods = null, socketEnabled = false } = {}
) {
  if (game === 'poe2') {
    return poe2PropertyFilterRows(item, resolutions, { enabledIds, mins, maxs, game, excludedMods, socketEnabled });
  }
  const rows = [];
  // PoE2 Vaal corruption rerolls unique values (including defence totals), so a
  // corrupted unique's property rows stay at the printed value. Normal uniques
  // get the same headroom as rares.
  const corruptedUnique = Boolean(
    item && item.rarity === 'unique' && (item.corrupted || item.twiceCorrupted)
  );
  const rarePropertyFive = rareGearUsesFivePercent({ ...item, game: 'poe1' });
  const add = (
    id,
    text,
    value,
    enabledByDefault,
    {
      factor = corruptedUnique ? 1 : PROPERTY_DEFENCE_HEADROOM,
      step = 1,
      format = (number) => String(number),
      minValue = null,
      footer = false,
      allowZero = false,
      minOnly = false,
      defaultMin = null
    } = {}
  ) => {
    if (!Number.isFinite(value) || value < 0) return;
    if (value === 0 && !allowZero) return;
    const enabled =
      enabledIds === undefined ? enabledByDefault : enabledIds.includes(id);
    const rawMin = Number.isFinite(mins[id])
      ? mins[id]
      : Number.isFinite(minValue)
        ? minValue
        : typeof defaultMin === 'function'
          ? defaultMin(value)
          : rarePropertyFive
            ? Math.floor(value * factor * 100) / 100
            : Math.round(value * factor * 100) / 100;
    const min = step === 1 ? Math.round(rawMin) : rawMin;
    rows.push({
      id,
      text,
      display: text,
      roll: value,
      rollText: format(concisePropertyRoll(value)),
      enabled,
      min,
      max: Number.isFinite(maxs[id]) ? maxs[id] : null,
      bounds: null,
      tier: null,
      pseudo: false,
      implicit: false,
      fractured: false,
      mercenary: null,
      linkGroup: null,
      property: true,
      footer,
      minOnly,
      step
    });
  };

  const defences = item.defences || {};
  add('armour.ar', 'Armour', defences.armour, !ocr, {
    format: (v) => Number(v).toLocaleString('en-US')
  });
  add('armour.ev', 'Evasion Rating', defences.evasion, !ocr, {
    format: (v) => Number(v).toLocaleString('en-US')
  });
  add('armour.es', 'Energy Shield', defences.energyShield, !ocr, {
    format: (v) => Number(v).toLocaleString('en-US')
  });
  add('armour.ward', 'Ward', defences.ward, false, {
    format: (v) => Number(v).toLocaleString('en-US')
  });
  add('armour.block', 'Block', defences.block, false, {
    format: (v) => `${v}%`
  });
  if (game === 'poe2') {
    add('armour.spirit', 'Spirit', defences.spirit, !ocr);
  }

  // Links only matter where a five- or six-link is possible. A one-hand weapon,
  // gloves, helmet or boots cannot produce that market; the row is just noise.
  const baseInfo = game === 'poe1' ? poeDb.baseInfo(item.baseType) : null;
  const socketLimit = Number.isFinite(baseInfo?.socketLimit) ? baseInfo.socketLimit : null;
  const linkEligible = game === 'poe1' && (socketLimit !== null ? socketLimit >= 5 : item.links >= 5);
  if (item.links > 0 && linkEligible) {
    add('socket.links', 'Links', item.links, item.links >= 5, {
      factor: 1,
      minValue: item.links,
      step: 1,
      format: (v) => String(v)
    });
    const linkRow = rows[rows.length - 1];
    if (linkRow) linkRow.max = item.links;
  }
  // PoE2 sockets are edited inline beside the item level; no separate row.


  const weapon = item.weapon || {};
  const weaponDefault = !ocr;
  const weaponFamily = weaponKind(item, game);
  // Attack weapons are priced by every basic offensive property shown for
  // them: Total/Ele/Phys DPS (whichever exist), attack speed and crit chance.
  // Do not leave core weapon stats unticked for daggers/claws or other bases
  // omitted from the old physical-DPS category allow-list.
  const attackWeaponDefaults = weaponFamily === 'attackWeapon' && !ocr;
  // Attack weapons default to every basic DPS/speed/crit row. Caster weapons
  // (and quivers, which have no weapon property rows) must not default to the
  // physical/attack rows; their offensive affixes are selected below instead.
  const weaponDps = Number(weapon.dps) > 0 ? Number(weapon.dps) : 0;
  // EE2 still offers Total DPS on an elemental caster weapon (wand/sceptre/
  // staff), while physical DPS, attack speed and crit stay disabled there.
  const casterElementalSummary =
    game === 'poe2' &&
    weaponFamily === 'casterWeapon' &&
    !ocr &&
    Number(weapon.edps || 0) > 0;
  const weaponSummaryDefault = weaponFamily
    ? (weaponFamily === 'attackWeapon' && !ocr) || casterElementalSummary
    : weaponDefault;
  const weaponSplitDefault =
    attackWeaponDefaults ||
    (weaponSummaryDefault && weaponDps > 0 && Number(weapon.edps || 0) / weaponDps >= 0.15);
  const physicalDpsCategory = String(
    categoryFor(item.itemClass, item.visceraSlot, game) || ''
  );
  const physicalDpsImportant =
    new Set([
    'weapon.oneaxe',
    'weapon.twoaxe',
    'weapon.onesword',
    'weapon.twosword',
    'weapon.onemace',
    'weapon.twomace',
    'weapon.bow',
    'weapon.warstaff',
    'weapon.crossbow',
    'weapon.spear',
    'weapon.flail',
      'weapon.trap'
    ]).has(physicalDpsCategory) ||
    // PoE1 attack staves share the printed class "Staves" with caster staves;
    // the base's warstaff tag is what lifts them into EE2's allow-list.
    (game === 'poe1' && weaponFamily === 'attackWeapon' && physicalDpsCategory === 'weapon.staff');
  const weaponPhysicalDefault =
    attackWeaponDefaults ||
    (weaponFamily !== 'casterWeapon' &&
      physicalDpsImportant &&
      weaponSummaryDefault &&
      weaponDps > 0 &&
      Number(weapon.pdps || 0) / weaponDps >= 0.67);
  // Weapon summary values start 7% below the printed roll: whole-number DPS,
  // one-decimal speed/crit. A corrupted unique keeps the printed value.
  const weaponDpsDefaultMin = (value) =>
    corruptedUnique
      ? Math.round(value * 100) / 100
      : rarePropertyFive
        ? Math.floor(value * 0.95)
        : Math.round(value * PROPERTY_WEAPON_HEADROOM);
  const weaponRateDefaultMin = (value) =>
    corruptedUnique
      ? Math.round(value * 100) / 100
      : rarePropertyFive
        ? Math.floor(value * 0.95 * 10) / 10
        : Math.round(value * PROPERTY_WEAPON_HEADROOM * 10) / 10;
  add('weapon.dps', 'Total DPS', weapon.dps, weaponSummaryDefault, {
    factor: 1,
    step: 0.01,
    defaultMin: weaponDpsDefaultMin
  });
  add('weapon.pdps', 'Phys. DPS', weapon.pdps, weaponPhysicalDefault, {
    factor: 1,
    step: 0.01,
    defaultMin: weaponDpsDefaultMin
  });
  add('weapon.edps', 'Ele. DPS', weapon.edps, weaponSplitDefault, {
    factor: 1,
    step: 0.01,
    defaultMin: weaponDpsDefaultMin
  });
  add('weapon.aps', 'Atk. Speed', weapon.aps, attackWeaponDefaults, {
    factor: 1,
    step: 0.01,
    format: (v) => String(v),
    defaultMin: weaponRateDefaultMin
  });
  add('weapon.crit', 'Crit. Chance', weapon.crit, attackWeaponDefaults, {
    factor: 1,
    step: 0.01,
    format: (v) => `${v}%`,
    defaultMin: weaponRateDefaultMin
  });
  add('weapon.reload_time', 'Reload Time', weapon.reload, false, {
    factor: 1,
    step: 0.01,
    format: (v) => String(v)
  });
  const reloadRow = rows[rows.length - 1];
  if (reloadRow && Number.isFinite(weapon.reload)) {
    reloadRow.min = null;
    reloadRow.max = Number.isFinite(maxs['weapon.reload_time'])
      ? maxs['weapon.reload_time']
      : Math.round(weapon.reload * 1.02 * 100) / 100;
  }

  // Reference map properties default to disabled: they are shown for a
  // deliberate user tick, but a preview starts with only the tier constraint.
  if (/^maps$/i.test(String(item.itemClass || ''))) {
    const mapBonusLabels = {
      map_iiq: 'Item Quantity',
      map_iir: 'Item Rarity',
      map_packsize: 'Monster Pack Size',
      map_bonus: 'Map Bonus',
      map_magic_monsters: 'Magic Monsters',
      map_rare_monsters: 'Rare Monsters'
    };
    for (const [key, label] of Object.entries(mapBonusLabels)) {
      const value = Number(item.mapBonus?.[key]);
      if (!Number.isFinite(value) || value < 0) continue;
      add(`map.${key}`, label, value, false, {
        factor: 1,
        step: 1,
        minValue: value,
        format: (v) => `${v}%`
      });
    }
  }

  const affixes = item.affixes || {};
  if (affixes.maxPrefixes) {
    add(
      'pseudo.pseudo_number_of_empty_prefix_mods',
      'Open Prefixes',
      affixes.emptyPrefixes,
      false,
      {
        factor: 1,
        minValue: affixes.emptyPrefixes,
        format: (v) => String(v),
        footer: true,
        allowZero: true,
        minOnly: true
      }
    );
    add(
      'pseudo.pseudo_number_of_empty_suffix_mods',
      'Open Suffixes',
      affixes.emptySuffixes,
      false,
      {
        factor: 1,
        minValue: affixes.emptySuffixes,
        format: (v) => String(v),
        footer: true,
        allowZero: true,
        minOnly: true
      }
    );
  }
  // PoE2 Precursor Tablets: the base implicit fixes the mechanic and the only
  // variable is how many uses are left. Search it through GGG's dedicated
  // pseudo stat ("# uses remaining (Tablets)"), default to the printed count.
  if (Number.isFinite(item.tabletUses) && item.tabletUses >= 0) {
    add('pseudo.pseudo_number_of_uses_remaining', 'Uses remaining', item.tabletUses, true, {
      factor: 1,
      minValue: item.tabletUses,
      step: 1,
      format: (v) => String(v),
      allowZero: true
    });
  }
  return rows;
}
function blueprintGroups(item) {
  const blueprint = item.blueprint;
  if (!blueprint) return [];
  const defs = [
    ['heist_wings', 'Wings Revealed', blueprint.wings, true],
    ['heist_escape_routes', 'Escape Routes Revealed', blueprint.escapeRoutes, true],
    ['heist_reward_rooms', 'Reward Rooms Revealed', blueprint.rewardRooms, true]
  ];
  const groups = [];
  for (const [id, text, value, enabledByDefault] of defs) {
    if (!value || !Number.isFinite(value.revealed) || !Number.isFinite(value.max)) continue;
    groups.push({
      id,
      key: id,
      text,
      display: `${text} (${value.revealed}/${value.max})`,
      tier: null,
      pseudo: false,
      mercenary: null,
      linkGroup: null,
      mods: [],
      roll: value.revealed,
      min: value.revealed,
      max: null,
      bounds: { roll: value.revealed, min: 0, max: value.max },
      heist: true,
      enabledByDefault
    });
  }

  const jobs = [
    ['lockpicking', 'heist_lockpicking', 'Lockpicking'],
    ['brute_force', 'heist_brute_force', 'Brute Force'],
    ['perception', 'heist_perception', 'Perception'],
    ['demolition', 'heist_demolition', 'Demolition'],
    ['counter_thaumaturgy', 'heist_counter_thaumaturgy', 'Counter-Thaumaturgy'],
    ['trap_disarmament', 'heist_trap_disarmament', 'Trap Disarmament'],
    ['agility', 'heist_agility', 'Agility'],
    ['deception', 'heist_deception', 'Deception'],
    ['engineering', 'heist_engineering', 'Engineering']
  ];
  for (const [key, id, text] of jobs) {
    const level = Number(blueprint.jobs && blueprint.jobs[key]);
    if (!Number.isFinite(level) || level <= 0) continue;
    groups.push({
      id,
      key: id,
      text,
      display: `${text} (Level ${level})`,
      tier: null,
      pseudo: false,
      mercenary: null,
      linkGroup: null,
      mods: [],
      roll: level,
      min: level,
      max: null,
      bounds: { roll: level, min: 0, max: 5 },
      heist: true,
      // Job requirements are part of what the contract/blueprint offers; tick
      // them by default. Individual rows can still be unticked.
      enabledByDefault: true
    });
  }
  return groups;
}

/**
 * PoE1 Expedition Logbooks print several areas, each with an area name,
 * faction and implicit rolls. The trade site models area/faction identity as
 * pseudo filters ("Has Logbook Area: …", "Has Logbook Faction: …") and the
 * extra Underground Area as a presence implicit. Extract those so the search
 * scopes the right logbook instead of mixing every area with the same rolls.
 */
function poe1LogbookGroups(item, stats) {
  if (
    !/logbook/i.test(String(item.itemClass || '')) &&
    !/expedition logbook/i.test(String(item.baseType || ''))
  ) {
    return [];
  }
  const raw = String(item.rawText || '');
  const lines = new Set(
    raw
      .split(/\r?\n/)
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean)
  );
  const groups = [];
  const seen = new Set();
  for (const statGroup of stats?.groups || []) {
    for (const entry of statGroup.entries || []) {
      const id = String(entry.id || '');
      const text = String(entry.text || '');
      const isArea = /^pseudo\.pseudo_logbook_area_/i.test(id);
      const isFaction = /^pseudo\.pseudo_logbook_faction_/i.test(id);
      if (!isArea && !isFaction) continue;
      const label = text
        .replace(/^Has Logbook (?:Area|Faction):\s*/i, '')
        .trim()
        .toLowerCase();
      if (!label || !lines.has(label)) continue;
      if (seen.has(id)) continue;
      seen.add(id);
      groups.push({
        id,
        key: id,
        text,
        display: text,
        tier: null,
        pseudo: true,
        mercenary: null,
        linkGroup: null,
        mods: [{ type: 'implicit', text }],
        roll: 0,
        bounds: null,
        presence: true,
        heist: false,
        label: 'pseudo'
      });
    }
  }
  return groups;
}

/**
 * Maps are identified by category and tier, not by their printed affix name:
 * "Ceremonial Map of Giants (Tier 1)" is a tier-1 map, and its mods decide value.
 * Unique maps and fixed-base maps (Shaper Guardian) carry a usable name/type.
 */
function buildMapQuery(item) {
  const tier = Number.isFinite(item.mapTier) ? item.mapTier : null;
  const cleanBase = (item.baseType || '').replace(/\s*\(Tier \d+\)/i, '').trim();
  const fixedBase = /guardian|invitation|breachstone|scarab|valdo/i.test(cleanBase);
  const blighted = /blight/i.test(item.baseType || '');
  const ravaged = /ravaged/i.test(item.baseType || '');

  const mapFilters = {};
  if (tier) mapFilters.map_tier = { min: tier, max: tier };
  if (blighted) mapFilters.map_blighted = { option: 'true' };
  if (ravaged) mapFilters.map_uberblighted = { option: 'true' };

  const query = {
    status: { option: 'available' },
    stats: [{ type: 'and', filters: [] }],
    filters: { type_filters: { filters: { category: { option: 'map' } } } }
  };
  if (Object.keys(mapFilters).length) query.filters.map_filters = { filters: mapFilters };
  if (item.unidentified) {
    query.filters.misc_filters = { filters: { identified: { option: 'false' } } };
  }
  if (item.rarity === 'unique' && item.name && !item.unidentified) query.name = item.name;
  else if (fixedBase && cleanBase) query.type = cleanBase;

  return query;
}

/**
 * Gems are not affix items: the trade site identifies them by name (the `type`
 * field) and filters level, quality and corruption. A level-20 gem is not
 * comparable to a level-1 one, so the level is searched exactly (min = max) unless
 * the gem is already at its maximum.
 */
function buildGemQuery(
  item,
  {
    gemBaseType = item.baseType,
    discriminator = null,
    supportIds = [],
    level = Number.isFinite(item.gemLevel) ? item.gemLevel : null,
    levelMax = null,
    quality = Number.isFinite(item.quality) ? item.quality : null,
    corruptedOnly = false
  } = {}
) {
  const misc = { corrupted: { option: corruptedOnly || item.corrupted ? 'true' : 'false' } };
  if (item.unidentified) misc.identified = { option: 'false' };
  // Match Awakened: a gem at level N is compared against level N or higher.
  // Low-level gems are not sealed to exactly their current level.
  if (Number.isFinite(level)) {
    misc.gem_level = Number.isFinite(levelMax) ? { min: level, max: levelMax } : { min: level };
  }
  if (Number.isFinite(item.gemExperience) && item.gemExperience > 0) {
    misc.gem_level_progress = { min: item.gemExperience };
  }
  if (Number.isFinite(quality) && quality > 0) misc.quality = { min: quality };
  if (item.gemImbued) misc.gem_imbued = { option: 'true' };
  if (item.gemVaal) misc.gem_vaal = { option: 'true' };
  if (item.twiceCorrupted) misc.twice_corrupted = { option: 'true' };

  const stats = [{ type: 'and', filters: [] }];
  for (const supportId of [].concat(supportIds || []).filter(Boolean)) {
    stats[0].filters.push({ id: supportId, disabled: false, hide: false });
  }

  return {
    status: { option: 'available' },
    // Alternate gems use the base skill plus GGG's discriminator ("alt_x").
    type: discriminator
      ? { discriminator, option: gemBaseType }
      : gemBaseType,
    stats,
    filters: { misc_filters: { filters: misc } }
  };
}

function gemFilterRows(item, { enabledIds, mins = {}, maxs = {} } = {}) {
  const rows = [];
  const add = (id, display, value, enabledByDefault = true, step = 1) => {
    if (!Number.isFinite(value) || value <= 0) return;
    const enabled =
      enabledIds === undefined ? enabledByDefault : enabledIds.includes(id);
    rows.push({
      id,
      display,
      property: true,
      enabled,
      min: Number.isFinite(mins[id]) ? mins[id] : value,
      max: Number.isFinite(maxs[id]) ? maxs[id] : null,
      bounds: null,
      tier: null,
      pseudo: false,
      implicit: false,
      fractured: false,
      step
    });
  };
  add('gem.level', 'Gem Level', item.gemLevel, true);
  add('gem.quality', 'Quality', item.quality, Number(item.quality) > 0);
  return rows;
}

function medianOf(sorted) {
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function quantile(sorted, fraction) {
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * fraction;
  const base = Math.floor(position);
  const rest = position - base;
  return sorted[base] + rest * ((sorted[base + 1] ?? sorted[base]) - sorted[base]);
}

function isBaitLow(sorted) {
  if (sorted.length < 4) return false;
  const median = medianOf(sorted);
  const first = sorted[0];
  const second = sorted[1];
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const iqrLow = iqr > 0 && first < q1 - 1.5 * iqr;
  // Also catch tiny samples where the IQR fence is too wide: the cheapest must be
  // both far below the median and far below the next listing.
  const gapLow = first < median * 0.25 && first < second * 0.4;
  return iqrLow || gapLow;
}

function listingPriceSummary(listings) {
  const groups = new Map();
  for (const listing of listings) {
    const amount = Number(listing.price?.amount);
    const currency = listing.price?.currency;
    if (!Number.isFinite(amount) || amount <= 0 || !currency) continue;
    if (!groups.has(currency)) groups.set(currency, []);
    groups.get(currency).push({ amount, account: listing.account || '' });
  }
  const ranked = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  const [currency, entries] = ranked[0] || [];
  if (!currency || entries.length < 3) return null;

  const rawAmounts = entries.map((entry) => entry.amount);
  const rawLow = Math.min(...rawAmounts);
  const rawHigh = Math.max(...rawAmounts);

  // One seller's stack should count once, otherwise a single fixer listing five
  // cheap copies looks like five independent market samples.
  const bySeller = new Map();
  entries.forEach((entry, index) => {
    const key = entry.account.trim() || `anon:${index}`;
    if (!bySeller.has(key) || entry.amount < bySeller.get(key)) {
      bySeller.set(key, entry.amount);
    }
  });
  let amounts = [...bySeller.values()].sort((a, b) => a - b);
  let ignored = entries.length - amounts.length;
  if (amounts.length < 3) {
    amounts = [...rawAmounts].sort((a, b) => a - b);
    ignored = 0;
  }

  // The result set only enforces minimum rolls, so every more expensive listing
  // can simply be a better roll. The honest headline is the cheapest credible
  // comparable, not the median of the better ones. Only remove a genuinely
  // implausible low outlier; a normal cheap listing is market data.
  let suspicious = 0;
  while (amounts.length >= 4 && suspicious < 2 && isBaitLow(amounts)) {
    amounts = amounts.slice(1);
    ignored += 1;
    suspicious += 1;
  }

  const median = medianOf(amounts);
  const low = amounts[0];
  const unit = currency === 'divine' ? 'div' : currency;
  const format = (value) => (value >= 10 ? Math.round(value) : Math.round(value * 10) / 10);
  return {
    currency,
    amount: low,
    median,
    count: amounts.length,
    rawCount: entries.length,
    sellers: bySeller.size,
    low: rawLow,
    high: rawHigh,
    ignored,
    label: `from ${format(low)} ${unit}`
  };
}

function iconVariantKeys(icon) {
  const match = String(icon || '').match(/\/gen\/image\/([^/]+)\//);
  if (!match) return [];
  try {
    const data = JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
    const params = data && data[2] ? data[2] : {};
    return Object.keys(params).filter((key) => !['f', 'w', 'h', 'scale'].includes(key));
  } catch {
    return [];
  }
}

function listingPresentation(listings, item) {
  if (!listings.length) return { icon: null, priceSummary: null };
  const base = String(item.baseType || '').trim().toLowerCase();
  const name = String(item.name || '').trim().toLowerCase();
  const rarity = String(item.rarity || '').trim().toLowerCase();

  // Unique and non-unique items can share a base type but use completely different
  // artwork (e.g. Ahuana's Bite vs a rare Sharktooth Arrow Quiver). Never let a
  // unique listing's icon stand in for a rare/magic base, or vice versa.
  let candidates = listings.filter((listing) => {
    const listingRarity = String(listing.rarity || '').trim().toLowerCase();
    if (!base || String(listing.baseType || '').trim().toLowerCase() !== base) return false;
    if (rarity === 'unique') {
      return listingRarity === 'unique' && String(listing.name || '').trim().toLowerCase() === name;
    }
    return listingRarity !== 'unique';
  });
  // Magic items print their affixed name on one line, so item.baseType can
  // still include the magic prefix ("Runeforged Steelpoint Shoes"). Prefer a
  // non-unique listing whose base is a suffix of that printed name. If the
  // data has no bundled base icon and the base row differs (new league bases),
  // fall back to another non-unique listing of the same item — an icon is
  // decoration and must never disappear while prices are shown.
  if (!candidates.length && rarity !== 'unique') {
    const normalized = (value) => String(value || '').trim().toLowerCase();
    candidates = listings.filter((listing) => {
      if (normalized(listing.rarity) === 'unique') return false;
      const listingBase = normalized(listing.baseType);
      return Boolean(listingBase) && (base.endsWith(` ${listingBase}`) || base.endsWith(listingBase));
    });
    if (!candidates.length) {
      candidates = listings.filter((listing) => normalized(listing.rarity) !== 'unique');
    }
  }

  // The CDN art URL encodes influence/flags (elder, fractured, …). Prefer a plain
  // identified copy so a random elder/fractured listing does not define the item's
  // icon. A unique's own art is usually flagged too, so this scoring only picks
  // between copies of the same base.
  const expected = new Set();
  if (item.fractured) expected.add('fractured');
  for (const influence of item.influences || []) expected.add(String(influence).toLowerCase());

  const score = (listing) => {
    let value = listing.unidentified ? 100 : 0;
    const keys = iconVariantKeys(listing.icon);
    for (const key of keys) value += expected.has(key) ? 0 : 10;
    return value + keys.length;
  };
  const match = [...candidates].sort((a, b) => score(a) - score(b))[0] || null;

  return {
    icon: match?.icon || null,
    priceSummary: listingPriceSummary(listings)
  };
}

const baseIconCaches = new Map();

function baseIconStore(cacheDir) {
  const key = cacheDir ? path.resolve(cacheDir) : '';
  let store = baseIconCaches.get(key);
  if (store) return store;
  store = { file: key ? path.join(key, 'base-icons.json') : null, icons: {} };
  if (store.file) {
    try {
      const disk = JSON.parse(fs.readFileSync(store.file, 'utf8'));
      if (disk && disk.icons) store.icons = disk.icons;
    } catch {
      /* first run */
    }
  }
  baseIconCaches.set(key, store);
  return store;
}

function saveBaseIconStore(store) {
  if (!store.file) return;
  try {
    fs.mkdirSync(path.dirname(store.file), { recursive: true });
    fs.writeFileSync(store.file, JSON.stringify({ icons: store.icons }, null, 2));
  } catch {
    /* cache write is best effort */
  }
}

async function resolveUniqueIcon(item, { league, cacheDir, game = 'poe1' } = {}) {
  game = normalizeGame(game);
  const name = String(item.tradeName || item.name || '').trim();
  const base = String(item.tradeBase || item.baseType || '').trim();
  if (!name || String(item.rarity || '').toLowerCase() !== 'unique') return null;

  // Bundled local icon first; no API/cache dependency.
  const local = bundledIcon('unique', name, game);
  if (local) return local;

  const key = `${game}|${league}|unique|${name.toLowerCase()}|${base.toLowerCase()}`;
  const store = baseIconStore(cacheDir);
  if (store.icons[key]) return store.icons[key];
  return null;

  try {
    const body = {
      query: {
        status: { option: 'available' },
        name,
        ...(base ? { type: base } : {}),
        stats: [{ type: 'and', filters: [] }]
      },
      sort: { price: 'asc' }
    };
    const { json: search } = await request(
      `${gameConfig(game).search}/${encodeURIComponent(league)}`,
      { method: 'POST', body, policy: SEARCH_POLICY }
    );
    const ids = (search.result || []).slice(0, 6);
    if (!ids.length) return null;
    const { json: fetched } = await request(
      `${gameConfig(game).fetch}/${ids.join(',')}?query=${encodeURIComponent(search.id)}`,
      { policy: FETCH_POLICY }
    );
    const candidates = (fetched.result || [])
      .map((entry) => entry.item || {})
      .filter((entry) => String(entry.name || '').toLowerCase() === name.toLowerCase());
    const plain = candidates.filter((entry) => iconVariantKeys(entry.icon).length === 0);
    const icon = (plain.find((entry) => !entry.unidentified) || plain[0] || candidates[0])?.icon || null;
    if (icon) {
      store.icons[key] = icon;
      saveBaseIconStore(store);
    }
    return icon;
  } catch {
    return null;
  }
}

async function resolveResultIcon(item, presentation, options = {}) {
  // Bundled local art always wins; no per-user cache is required.
  const iconGame = normalizeGame(options.game || item.game);
  const local =
    bundledIcon('base', item.tradeBase || item.baseType, iconGame) ||
    bundledIcon('unique', item.tradeName || item.name, iconGame) ||
    (String(item.rarity || '').toLowerCase() !== 'unique'
      ? bundledBaseSuffixIcon(item.tradeBase || item.baseType, iconGame)
      : null);
  if (local) return local;

  if (presentation?.icon) {
    // Cache the base art that arrived with the normal price result. No extra
    // trade search is ever used to discover icons.
    try {
      const game = normalizeGame(options.game || item.game);
      const base = String(item.tradeBase || cleanBaseForLookup(item.baseType) || '').trim();
      if (base && options.league && options.cacheDir) {
        const key = `${game}|${options.league}|${base.toLowerCase()}`;
        const store = baseIconStore(options.cacheDir);
        if (!store.icons[key]) {
          store.icons[key] = presentation.icon;
          saveBaseIconStore(store);
        }
      }
    } catch {
      /* icon cache is decoration */
    }
    return presentation.icon;
  }
  const baseIcon = await resolveBaseIcon(item, options);
  if (baseIcon) return baseIcon;
  return resolveUniqueIcon(item, options);
}

/**
 * Non-unique item art is the base art. The current result page often contains
 * only other bases, so look up the exact base once and cache the icon forever.
 * Unique items are deliberately excluded: their art comes from the unique name.
 */
async function resolveBaseIcon(item, { league, cacheDir, game = 'poe1' } = {}) {
  game = normalizeGame(game);
  const rarity = String(item.rarity || '').toLowerCase();
  const base = String(item.tradeBase || cleanBaseForLookup(item.baseType) || '').trim();
  if (!base || rarity === 'unique') return null;

  // Bundled local icon first; no API search and no dependency on user cache.
  const local = bundledIcon('base', base, game);
  if (local) return local;
  const suffixLocal = rarity === 'unique' ? null : bundledBaseSuffixIcon(base, game);
  if (suffixLocal) return suffixLocal;

  const key = `${game}|${league}|${base.toLowerCase()}`;
  const store = baseIconStore(cacheDir);
  if (store.icons[key]) return store.icons[key];
  return null;

  try {
    const body = {
      query: {
        status: { option: 'available' },
        type: base,
        stats: [{ type: 'and', filters: [] }]
      },
      sort: { price: 'asc' }
    };
    const { json: search } = await request(
      `${gameConfig(game).search}/${encodeURIComponent(league)}`,
      { method: 'POST', body, policy: SEARCH_POLICY }
    );
    const ids = (search.result || []).slice(0, 10);
    if (!ids.length) return null;

    const { json: fetched } = await request(
      `${gameConfig(game).fetch}/${ids.join(',')}?query=${encodeURIComponent(search.id)}`,
      { policy: FETCH_POLICY }
    );
    const candidates = (fetched.result || [])
      .map((entry) => entry.item || {})
      .filter(
        (entry) =>
          String(entry.baseType || '').trim().toLowerCase() === base.toLowerCase() &&
          String(entry.rarity || '').toLowerCase() !== 'unique'
      );
    const plain = candidates.filter((entry) => iconVariantKeys(entry.icon).length === 0);
    const pick = plain.find((entry) => !entry.unidentified) || plain[0] || candidates[0];
    const icon = pick?.icon || null;
    if (icon) {
      store.icons[key] = icon;
      saveBaseIconStore(store);
    }
    return icon;
  } catch {
    return null;
  }
}

/**
 * Unique rolls have a fixed range but the clipboard does not include it. The
 * fetched listings carry each mod's exact magnitude range, so use those to turn
 * unique stat rows into real sliders.
 */
function augmentUniqueBounds(filters, entries, mins = {}, maxs = {}) {
  if (!entries?.length) return;
  const ranges = new Map();

  for (const entry of entries) {
    const item = entry.item || {};
    const perListing = new Map();
    for (const groupName of ['explicitMods', 'implicitMods', 'craftedMods', 'fracturedMods', 'enchantMods']) {
      for (const mod of item[groupName] || []) {
        const id = String(mod.hash || '').replace(/^stat\./, '');
        if (!id) continue;
        let min = 0;
        let max = 0;
        let count = 0;
        for (const part of mod.mods || []) {
          const magnitudes = part.magnitudes || [];
          for (const magnitude of magnitudes) {
            const lo = Number(magnitude.min);
            const hi = Number(magnitude.max);
            if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;
            min += lo;
            max += hi;
            count += 1;
          }
        }
        if (!count) continue;
        const range = { min: min / count, max: max / count };
        const previous = perListing.get(id);
        if (previous) {
          previous.min += range.min;
          previous.max += range.max;
        } else {
          perListing.set(id, range);
        }
      }
    }
    for (const [id, range] of perListing) {
      const existing = ranges.get(id);
      if (!existing) ranges.set(id, { ...range });
      else {
        existing.min = Math.min(existing.min, range.min);
        existing.max = Math.max(existing.max, range.max);
      }
    }
  }

  for (const filter of filters) {
    // Corrupted unique rolls can sit outside the normal listing ranges (and
    // fixed-value mods like +119(100) Spirit have no range at all). Never
    // overwrite their editable values with the uncorrupted market band.
    if (filter.corrupted) continue;
    const range = ranges.get(filter.id);
    if (!range || !(range.max > range.min)) continue;
    // The listing's stat version can differ from the item (legacy/modified
    // variants). Don't offer a slider whose band excludes the item's own roll.
    if (Number.isFinite(filter.min) && (filter.min < range.min - 0.01 || filter.min > range.max + 0.01)) {
      continue;
    }
    filter.bounds = {
      roll: Number.isFinite(filter.roll) ? filter.roll : range.min,
      min: range.min,
      max: range.max
    };
    // Exact level rolls and high rolls already have a deliberate minimum from
    // the item (the printed roll), and no automatic maximum. Keep those
    // defaults intact after the full search returns listing bands; otherwise
    // the visible min drops (e.g. +4 to +3) and the next explicit search sends
    // the lowered value even though the first query used the exact roll.
    // Exact unique rolls are intentionally pinned after the full search too.
    // A previously returned uniqueExact filter is the current price query, not
    // a legacy market-band default; augmenting bounds must not replace its
    // minimum or invent a maximum.
    const keepRollDefault =
      filter.exact === true || filter.highRoll === true || filter.uniqueExact === true;
    if (!Number.isFinite(mins[filter.id])) {
      if (!keepRollDefault) filter.min = uniqueDefaultMin(filter.roll, range);
    }
    if (!Number.isFinite(maxs[filter.id]) && !keepRollDefault) filter.max = range.max;
  }
}

const PROPERTY_FILTER_NAMES = {
  'armour.ar': /^Armour$/i,
  'armour.ev': /^Evasion Rating$/i,
  'armour.es': /^Energy Shield$/i,
  'armour.ward': /^Ward$/i,
  'armour.block': /^(Chance to Block|Block)$/i
};

function itemPropertyNumber(item, pattern) {
  const property = (item.properties || []).find((entry) => pattern.test(String(entry.name || '').trim()));
  const raw = property && property.values && property.values[0] ? property.values[0][0] : null;
  const match = /([\d,]+(?:\.\d+)?)/.exec(String(raw || ''));
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

function itemQuality(item) {
  const property = (item.properties || []).find((entry) => /^Quality$/i.test(String(entry.name || '').trim()));
  const raw = property && property.values && property.values[0] ? property.values[0][0] : null;
  const match = /(\d+)\s*%/.exec(String(raw || ''));
  return match ? Number(match[1]) : 0;
}

const PROPERTY_MOD_PATTERNS = {
  'armour.ar': /to Armour$/i,
  'armour.ev': /to Evasion Rating$/i,
  'armour.es': /to maximum Energy Shield$/i,
  'armour.ward': /to Ward$/i,
  'armour.block': /Chance to Block$/i
};

function propertyRangesFromMods(item) {
  const ranges = new Map();
  for (const mod of item.mods || []) {
    if (!mod.bounds || !Number.isFinite(mod.bounds.min) || !Number.isFinite(mod.bounds.max)) continue;
    const text = String(mod.text || '');
    for (const [id, pattern] of Object.entries(PROPERTY_MOD_PATTERNS)) {
      if (!pattern.test(text) || !/\+/.test(text)) continue;
      const actual = Array.isArray(mod.values) && mod.values.length
        ? mod.values.reduce((sum, value) => sum + Number(value || 0), 0) / mod.values.length
        : (mod.bounds.min + mod.bounds.max) / 2;
      const entry = ranges.get(id) || { min: 0, max: 0, actual: 0 };
      entry.min += mod.bounds.min;
      entry.max += mod.bounds.max;
      entry.actual += actual;
      ranges.set(id, entry);
    }
  }
  return ranges;
}

/**
 * Headroom default minimum for a non-corrupted unique defence property once
 * its band is known from the fetched listings. The 5% margin never drops
 * below the inferred band floor and never goes above the item's own roll.
 */
function uniquePropertyHeadroomMin(roll, min) {
  if (!Number.isFinite(roll)) return null;
  const headroom = Math.round(roll * PROPERTY_DEFENCE_HEADROOM);
  if (!Number.isFinite(min)) return Math.min(roll, headroom);
  return Math.min(roll, Math.max(min, headroom));
}

function augmentUniquePropertyBounds(filters, entries, mins = {}, maxs = {}, wantedQuality = 0, item = null) {
  const modRanges = propertyRangesFromMods(item || {});
  // A corrupted unique's printed defence is the corrupted value; keep it exact
  // even if this function is reached (PoE2 normally skips it entirely).
  const corruptedUnique = Boolean(
    item && item.rarity === 'unique' && (item.corrupted || item.twiceCorrupted)
  );
  const collected = new Map();
  for (const entry of entries) {
    const listing = entry.item || {};
    // Quality scales the displayed defence total. Comparing quality-20 listings
    // against a quality-0 item produced sliders like 38–72 for a 30–60 roll.
    if (itemQuality(listing) !== wantedQuality) continue;
    for (const [id, pattern] of Object.entries(PROPERTY_FILTER_NAMES)) {
      const value = itemPropertyNumber(listing, pattern);
      if (!Number.isFinite(value)) continue;
      if (!collected.has(id)) collected.set(id, []);
      collected.get(id).push(value);
    }
  }

  for (const filter of filters) {
    if (!filter.property) continue;

    const modRange = modRanges.get(filter.id);
    if (modRange && Number.isFinite(filter.roll)) {
      // Some tooltips show the base defence and print the unique's flat defence
      // as a separate mod (e.g. base ES 20 + "55 to maximum Energy Shield").
      // When subtracting the mod gives a negative base, the printed number is
      // the base, so the total is base + mod.
      let offset = filter.roll - modRange.actual;
      if (offset < 0) {
        const base = filter.roll;
        filter.roll = Math.round(base + modRange.actual);
        filter.display = `${filter.text} ${filter.roll}`;
        offset = base;
      }
      const min = Math.round(modRange.min + offset);
      const max = Math.round(modRange.max + offset);
      if (max > min) {
        filter.bounds = { roll: filter.roll, min, max };
        if (!Number.isFinite(mins[filter.id])) {
          filter.min =
            item && item.rarity === 'unique'
              ? corruptedUnique
                ? Math.round(filter.roll)
                : uniquePropertyHeadroomMin(filter.roll, min)
              : min;
        }
        if (!Number.isFinite(maxs[filter.id])) {
          filter.max = item && item.rarity === 'unique' ? null : max;
        }
        continue;
      }
    }

    const values = collected.get(filter.id);
    if (!values || values.length < 2) continue;
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (!(max > min) || !Number.isFinite(filter.roll)) continue;
    if (filter.roll < min || filter.roll > max) continue;
    filter.bounds = { roll: filter.roll, min, max };
    if (!Number.isFinite(mins[filter.id])) {
      filter.min =
        item && item.rarity === 'unique'
          ? corruptedUnique
            ? Math.round(filter.roll)
            : uniquePropertyHeadroomMin(filter.roll, min)
          : min;
    }
    if (!Number.isFinite(maxs[filter.id])) {
      filter.max = item && item.rarity === 'unique' ? null : max;
    }
  }
}

async function getLeagues(game = 'poe1') {
  game = normalizeGame(game);
  const cached = leaguesCache[game];
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.list;
  const { json } = await request(`${gameConfig(game).data}/leagues`, { policy: 'leagues' });

  const seen = new Set();
  const list = [];
  for (const league of json.result || []) {
    // PoE2 leagues report their own realm; PoE1 reports pc/xbox/sony.
    if (game === 'poe1' && league.realm && league.realm !== 'pc') continue;
    if (game === 'poe2' && league.realm && league.realm !== 'poe2') continue;
    if (!league.id || seen.has(league.id)) continue;
    seen.add(league.id);
    list.push({ id: league.id, text: league.text || league.id, realm: league.realm || (game === 'poe2' ? 'poe2' : 'pc') });
  }

  leaguesCache[game] = { at: Date.now(), list };
  return list;
}

function pickDefaultLeague(list) {
  const softcore = list.filter(
    (league) => !/hardcore|ruthless|ssf/i.test(league.id) && !/^standard$/i.test(league.id)
  );
  return (softcore[0] || list[0] || { id: 'Standard' }).id;
}

async function resolveLeague(preferred, game = 'poe1') {
  game = normalizeGame(game);
  try {
    const list = await getLeagues(game);
    if (preferred && list.some((league) => league.id === preferred)) return preferred;
    return pickDefaultLeague(list);
  } catch (error) {
    if (preferred) return preferred;
    throw error;
  }
}

/**
 * Build a trade search for one fetched listing's exact base and rolls. The trade
 * site has no stable per-listing URL, so this is the closest one-click view:
 * a query that should contain that listing (and only matching rolls).
 */
async function listingSearchQuery(listing, { league, cacheDir, game = 'poe1' } = {}) {
  game = normalizeGame(game);
  const stats = await loadStats({ cacheDir, game });
  const baseInfo = game === 'poe1' ? poeDb.baseInfo(listing.baseType || listing.typeLine) : null;
  let baseGroup = null;
  try {
    const items = await loadItems({ cacheDir, game });
    baseGroup = items.meta?.get(String(listing.baseType || listing.typeLine || '').toLowerCase())?.group || null;
  } catch {
    /* item index is optional; class may already be present */
  }
  const item = {
    itemClass: normalizeClass(listing.itemClass || baseInfo?.type || ''),
    rarity: listing.rarity || 'rare',
    baseType: listing.baseType || listing.typeLine,
    name: listing.name || '',
    unidentified: Boolean(listing.unidentified),
    uniqueNameKnown: Boolean(listing.uniqueNameKnown),
    tradeBase: listing.baseType || listing.typeLine,
    game
  };
  const preferLocal = (text, type) => {
    if (item.itemClass) return preferLocalStat(item.itemClass, text, type, game);
    if (baseGroup === 'weapon') return true;
    if (baseGroup === 'armour') {
      return LOCAL_DEFENCE_RE.test(String(text || '')) && !NON_LOCAL_ARMOUR_RE.test(String(text || ''));
    }
    return false;
  };
  const filters = listingQueryFilters(listing, stats, { game, preferLocal });
  const hasUnrevealed = (listing.displayMods || []).some((mod) =>
    ['veiled', 'unrevealed'].includes(String(mod?.type || mod?.label || '').toLowerCase())
  ) || filters.some((filter) =>
    /^pseudo\.pseudo_number_of_unrevealed_(?:prefix|suffix)_mods$/.test(String(filter.id || ''))
  );

  const query = {
    status: { option: 'available' },
    type: item.tradeBase,
    stats: [{ type: 'and', filters }]
  };
  if (item.rarity === 'unique' && item.name) query.name = item.name;
  const miscFilters = {};
  if (item.unidentified) miscFilters.identified = { option: 'false' };
  if (hasUnrevealed) miscFilters.veiled = { option: 'true' };
  if (typeof listing.corrupted === 'boolean') miscFilters.corrupted = { option: listing.corrupted ? 'true' : 'false' };
  if (Object.keys(miscFilters).length) query.filters = { misc_filters: { filters: miscFilters } };
  if (!query.type) throw new Error('This listing has no base type to search.');
  return { query, sort: { price: 'asc' }, item, league, game };
}

async function listingSearchUrl(listing, { league, cacheDir, game = 'poe1' } = {}) {
  const prepared = await listingSearchQuery(listing, { league, cacheDir, game });
  const search = await runSearch(prepared.item, [], prepared.league, null, {
    body: { query: prepared.query, sort: prepared.sort },
    game: prepared.game
  });
  return tradeUrl(prepared.league, search.id, prepared.game);
}

const SOURCE_SPECIFIC_SEARCH_TYPES = new Set([
  'crafted',
  'fractured',
  'desecrated',
  'essence'
]);

/**
 * PoE 2's trade stat families are distinct: crafted and desecrated mods have
 * their own stat ids (confirmed by trade2 listing hashes). Keep those sources
 * when building a PoE 2 search. Fractured is the exception in Stat mode: a
 * fractured affix is still a normal explicit roll for comparing a rare item's
 * stat values, so it must search the explicit family. Base mode keeps the
 * fractured family, because there the fractured mod is part of the base's
 * identity. The Exact base-only checkbox alone does not change stat families.
 * PoE 1's normal search uses the explicit
 * family, as before.
 */
function normalSearchMod(mod, { baseMode = false, game = 'poe1', mapFractured = true } = {}) {
  if (baseMode === true || !SOURCE_SPECIFIC_SEARCH_TYPES.has(mod.type)) {
    return mod;
  }
  if (game === 'poe2') {
    if (
      !mapFractured ||
      !['fractured', 'desecrated', 'crafted'].includes(mod.type)
    ) {
      return mod;
    }
  }
  return {
    ...mod,
    type: 'explicit',
    label: mod.label || mod.type,
    sourceType: mod.type
  };
}

/**
 * Build the exact trade query for a fetched GGG listing from the same enriched
 * display rows the preview card shows. Using the source statId keeps local
 * twins, granted skills and source families exact without re-guessing them
 * from prose. Unrevealed rows carry no statId: they become exact prefix/suffix
 * count filters instead of being dropped as unresolved text.
 */
function listingDisplayQueryFilters(listing, stats, { game = 'poe1', preferLocal = false } = {}) {
  const filters = [];
  const seen = new Set();
  let unrevealedPrefixes = 0;
  let unrevealedSuffixes = 0;
  for (const mod of (listing.displayMods || []).slice(0, 64)) {
    if (!mod || typeof mod !== 'object') continue;
    const kind = String(mod.type || mod.label || '').toLowerCase();
    if (kind === 'veiled' || kind === 'unrevealed') {
      const side =
        String(mod.veiledSide || mod.side || '').toLowerCase() ||
        (/unrevealed\s+prefix/i.test(String(mod.text || '')) ? 'prefix' : '') ||
        (/unrevealed\s+suffix/i.test(String(mod.text || '')) ? 'suffix' : '');
      if (side === 'prefix') unrevealedPrefixes += 1;
      else if (side === 'suffix') unrevealedSuffixes += 1;
      continue;
    }
    const text = String(mod.text || '').trim();
    if (!text) continue;
    const sourceId = String(mod.statId || '').trim();
    const direct = sourceId ? stats.byId?.get(sourceId) : null;
    let resolved = direct ? { id: direct.id, text: direct.text, type: direct.type } : null;
    if (!resolved) {
      const runeFamily = ['rune', 'bonded', 'soulcore', 'augment'].includes(kind);
      const type =
        kind === 'grant' || kind === 'skill'
          ? 'skill'
          : runeFamily
            ? 'rune'
            : ['enchant', 'implicit', 'fractured', 'crafted', 'sanctified', 'forgemarked'].includes(kind) ||
                (game === 'poe2' && SOURCE_SPECIFIC_SEARCH_TYPES.has(kind))
              ? kind
              : 'explicit';
      const probe = { text, type, values: [] };
      resolved = resolveMod(
        probe,
        stats.index,
        type,
        { preferLocal: typeof preferLocal === 'function' ? preferLocal(text, type) : Boolean(preferLocal), game }
      );
      if (!resolved) continue;
    }
    const rawValue =
      mod.value === null || mod.value === undefined || mod.value === ''
        ? NaN
        : Number(mod.value);
    const textRolls = tradeStatRolls(text, resolved.text)
      .map(Number)
      .filter(Number.isFinite);
    const numbers = [...text.matchAll(/-?\d+(?:\.\d+)?/g)]
      .map((match) => Number(match[0]))
      .filter(Number.isFinite);
    const value = textRolls.length
      ? averageValue(textRolls)
      : Number.isFinite(rawValue)
        ? rawValue
        : numbers.length
          ? averageValue(numbers)
          : null;
    const id = resolved.id;
    const filterValue =
      String(id).includes('|') || !Number.isFinite(value) || !/#/.test(String(resolved.text || ''))
        ? {}
        : { min: value, max: value };
    const key = `${id}|${JSON.stringify(filterValue)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    filters.push({
      id,
      disabled: false,
      hide: false,
      ...(Object.keys(filterValue).length ? { value: filterValue } : {})
    });
  }
  if (unrevealedPrefixes > 0 && stats.byId?.has('pseudo.pseudo_number_of_unrevealed_prefix_mods')) {
    filters.push({
      id: 'pseudo.pseudo_number_of_unrevealed_prefix_mods',
      disabled: false,
      hide: false,
      value: { min: unrevealedPrefixes, max: unrevealedPrefixes }
    });
  }
  if (unrevealedSuffixes > 0 && stats.byId?.has('pseudo.pseudo_number_of_unrevealed_suffix_mods')) {
    filters.push({
      id: 'pseudo.pseudo_number_of_unrevealed_suffix_mods',
      disabled: false,
      hide: false,
      value: { min: unrevealedSuffixes, max: unrevealedSuffixes }
    });
  }
  return filters;
}

/**
 * Build the stat filters for one listing's "Open in trade" query.
 *
 * Equipment rolls must resolve to the "(Local)" trade stat twins (weapon attack
 * speed, accuracy, physical damage, defences). Numberless stats — most
 * implicits — must stay without min/max; sending 0/0 makes the trade site
 * require a numeric roll that does not exist, so nothing matches.
 */
function listingQueryFilters(listing, stats, { game = 'poe1', preferLocal = false } = {}) {
  if (Array.isArray(listing?.displayMods) && listing.displayMods.length) {
    return listingDisplayQueryFilters(listing, stats, { game, preferLocal });
  }
  const filters = [];
  const seen = new Set();
  for (const mod of (listing.mods || []).slice(0, 24)) {
    if (!mod || !mod.text) continue;
    const runeFamily = ['rune', 'bonded', 'soulcore', 'augment'].includes(String(mod.type || ''));
    const type = runeFamily
      ? 'rune'
      : mod.type === 'enchant' ||
          mod.type === 'implicit' ||
          mod.type === 'fractured' ||
          mod.type === 'crafted' ||
          (game === 'poe2' && SOURCE_SPECIFIC_SEARCH_TYPES.has(mod.type))
        ? mod.type
        : 'explicit';
    const numbers = [...String(mod.text).matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
    // compareMods stores null for numberless/worded descriptions such as
    // "Bow Attacks fire an additional Arrow". Number(null) would become a
    // misleading 0; leave it missing so resolveMod can infer the worded
    // value (1) and expose it through probeMod.values.
    const rawValue = mod.value === null || mod.value === undefined || mod.value === ''
      ? NaN
      : Number(mod.value);
    const local = typeof preferLocal === 'function' ? preferLocal(mod.text, type) : Boolean(preferLocal);
    const probeMod = {
      text: mod.text,
      type,
      values: Number.isFinite(rawValue) ? [rawValue] : []
    };
    const resolved = resolveMod(
      probeMod,
      stats.index,
      type,
      { preferLocal: local, game }
    );
    if (!resolved) continue;
    const rolls = tradeStatRolls(mod.text, resolved.text);
    const resolvedValues = (Array.isArray(probeMod.values) ? probeMod.values : [])
      .map(Number)
      .filter(Number.isFinite);
    const value = rolls.length
      ? averageValue(rolls)
      : Number.isFinite(rawValue)
        ? rawValue
        : resolvedValues.length
          ? averageValue(resolvedValues)
          : averageValue(numbers);
    let id = resolved.id;
    let filterValue = {};
    if (String(id).includes('|')) {
      // Option stats use their full option-qualified id (e.g. Prism of Belief
      // skill choices); splitting out value.option returns no listings for
      // those stats on GGG.
    } else if (Number.isFinite(value) && /#/.test(String(resolved.text || ''))) {
      // Only stats with a numeric template can carry a value. "Impales inflicted
      // with this Weapon are Electrified" has no #, so min/max must stay absent.
      filterValue = { min: value, max: value };
    }
    const key = `${id}|${JSON.stringify(filterValue)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    filters.push({ id, disabled: false, hide: false, ...(Object.keys(filterValue).length ? { value: filterValue } : {}) });
  }
  return filters;
}

/* ---------------- listings ---------------- */

function averageValue(values) {
  if (!Array.isArray(values) || !values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function modsByText(mods) {
  const map = new Map();
  for (const mod of mods || []) {
    const text = typeof mod === 'string' ? mod : mod.text;
    const numbers = [...String(text).matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
    map.set(normalizeText(text), averageValue(numbers));
  }
  return map;
}

function cleanTradeModText(value) {
  return String(value || '')
    .replace(/\[[^\]|]+\|([^\]]+)\]/g, '$1')
    .replace(/\[([^\]]+)\]/g, '$1')
    .trim();
}

function compareMods(listingItem, userModsByText = new Map(), parsedItem, influenceLabels = null) {
  const groups = [
    ['enchant', listingItem.enchantMods],
    ['rune', listingItem.runeMods],
    ['bonded', listingItem.bondedMods],
    ['implicit', listingItem.implicitMods],
    ['fractured', listingItem.fracturedMods],
    ['crafted', listingItem.craftedMods],
    ['desecrated', listingItem.desecratedMods],
    ['sanctified', listingItem.sanctifiedMods],
    ['explicit', listingItem.explicitMods]
  ];

  const labels = new Map();
  for (const mod of parsedItem?.mods || []) {
    if (mod.label && mod.label !== 'explicit') labels.set(normalizeText(mod.text), mod.label);
  }

  const rows = [];
  for (const [type, lines] of groups) {
    if (!Array.isArray(lines)) continue;
    for (const line of lines) {
      // Modern fetch responses describe mods as objects ({description, hash, …}).
      const rawText =
        typeof line === 'string' ? line : String(line?.description ?? line?.text ?? '');
      const hash = typeof line === 'object' ? String(line?.hash || '') : '';
      const statId = hash.replace(/^stat\./, '');
      const rawFlags = typeof line === 'object' && line?.flags ? line.flags : {};
      const lineDomain = typeof line === 'object' ? String(line?.domain || '').toLowerCase() : '';
      // GGG mixes crafted/fractured/desecrated/rune rows into explicitMods in
      // newer fetch responses and marks them with flags/domain. Reclassify so
      // listing display and "Open in Trade" keep the real source.
      let effectiveType = type;
      if (rawFlags.fractured || lineDomain === 'fractured') effectiveType = 'fractured';
      else if (rawFlags.crafted || lineDomain === 'crafted') effectiveType = 'crafted';
      else if (rawFlags.desecrated || lineDomain === 'desecrated') effectiveType = 'desecrated';
      else if (rawFlags.sanctified || lineDomain === 'sanctified') effectiveType = 'sanctified';
      else if (rawFlags.bonded || lineDomain === 'bonded') effectiveType = 'bonded';
      else if (rawFlags.rune || lineDomain === 'rune' || lineDomain === 'augment') effectiveType = 'rune';
      const influenceLabel =
        effectiveType === 'implicit' && influenceLabels && statId
          ? influenceLabels.get(statId) || influenceLabels.get(hash) || null
          : null;
      const variantLabel = rawFlags.mutated
        ? 'foulborn'
        : rawFlags.vestigial
          ? 'vestigial'
          : null;
      const text = cleanTradeModText(rawText);
      if (!text) continue;
      const numbers = [...text.matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
      const value = averageValue(numbers);
      const mine = userModsByText.get(normalizeText(text));
      const delta =
        typeof mine === 'number' && typeof value === 'number'
          ? Number((value - mine).toFixed(2))
          : null;
      rows.push({
        type: effectiveType,
        // GGG returns corruption enhancements in enchantMods. On a corrupted
        // listing they are corruption lines, not ordinary enchants.
        label:
          effectiveType === 'enchant' && (parsedItem?.corrupted || listingItem.corrupted)
            ? 'corrupted'
            : variantLabel ||
              influenceLabel ||
              labels.get(normalizeText(text)) ||
              (effectiveType === 'rune' &&
              (rawFlags.bonded || lineDomain === 'bonded' || /^Bonded\s*:/i.test(text))
                ? 'bonded'
                : effectiveType),
        text,
        value,
        mine: mine === undefined ? null : mine,
        delta
      });
    }
  }
  return rows;
}

function decodeListingItem(item, game = 'poe1') {
  const encoded = item?.extended?.text;
  if (typeof encoded !== 'string' || !encoded) return null;
  try {
    const text = Buffer.from(encoded, 'base64').toString('utf8');
    if (!/^Item Class:/i.test(text.trim())) return null;
    const parsed = parseItem(text, { game });
    return parsed.ok ? parsed.item : null;
  } catch {
    return null;
  }
}

/**
 * Fetched listings label each affix with tier "P1"/"P2"/… or "S1"/"S2"/… on
 * explicit/crafted/fractured mods. Distinct name+tier pairs are the affix slots,
 * which gives us open prefix/suffix counts without the advanced clipboard text.
 */
function affixesFromTradeItem(item) {
  const rarity = String(item.rarity || '').toLowerCase();
  if (rarity !== 'rare' && rarity !== 'magic') return null;
  const max = rarity === 'rare' ? 3 : 1;
  const seen = new Set();
  let unknown = false;
  // Desecrated affixes occupy normal prefix/suffix slots just like explicit,
  // crafted and fractured mods, so they count toward open-slot comparisons.
  for (const group of ['explicitMods', 'craftedMods', 'fracturedMods', 'desecratedMods']) {
    for (const mod of item[group] || []) {
      let found = false;
      for (const part of mod.mods || []) {
        const tier = String(part.tier || '');
        if (!/^[PS]\d+/i.test(tier)) continue;
        found = true;
        const type = /^P/i.test(tier) ? 'prefix' : 'suffix';
        seen.add(`${type}:${tier}:${part.name || ''}`);
      }
      // Crafted/fractured/veiled mods without P/S metadata still occupy a slot;
      // don't pretend an open slot exists when we cannot place it.
      if (!found && (mod.mods || []).length) unknown = true;
    }
  }
  if (unknown) return null;
  const prefixes = [...seen].filter((key) => key.startsWith('prefix:')).length;
  const suffixes = [...seen].filter((key) => key.startsWith('suffix:')).length;
  if (!prefixes && !suffixes) return null;
  return {
    prefixes,
    suffixes,
    maxPrefixes: max,
    maxSuffixes: max,
    emptyPrefixes: Math.max(0, max - prefixes),
    emptySuffixes: Math.max(0, max - suffixes)
  };
}

function mapListing(entry, userModsByText, influenceLabels = null, game = 'poe1') {
  const listing = entry.listing || {};
  const item = entry.item || {};
  if (!listing.price) return null;
  const parsedItem = decodeListingItem(item, game);
  const baseInfo = game === 'poe1' ? poeDb.baseInfo(item.baseType || item.typeLine) : null;

  const qualityProperty = (item.properties || []).find((property) => /^Quality$/i.test(property.name || ''));
  const qualityMatch = qualityProperty
    ? String(qualityProperty.values?.[0]?.[0] || '').match(/([+-]?\d+)%/)
    : null;
  const levelProperty = (item.properties || []).find((property) =>
    /^(?:Gem\s+)?Level$/i.test(property.name || '')
  );
  const levelText = levelProperty ? String(levelProperty.values?.[0]?.[0] || '') : '';
  const levelMatch = /(\d+)/.exec(levelText);
  const frameId = String(item.frameTypeId || '').toLowerCase();
  const isGem = frameId === 'gem' || item.frameType === 4;
  const frameRarity = { 0: 'normal', 1: 'magic', 2: 'rare', 3: 'unique', 4: 'gem' }[Number(item.frameType)];
  const itemRarity = String(item.rarity || '').toLowerCase();
  const rarity = isGem
    ? 'gem'
    : ['normal', 'magic', 'rare', 'unique'].includes(itemRarity)
      ? itemRarity
      : frameRarity || 'rare';

  return {
    id: entry.id,
    price: {
      amount: listing.price.amount,
      currency: listing.price.currency,
      type: listing.price.type || ''
    },
    account: listing.account?.name || '',
    indexed: listing.indexed || null,
    rarity,
    itemClass: parsedItem?.itemClass || item.itemClass || baseInfo?.type || '',
    gem: isGem,
    name: item.name || '',
    typeLine: item.typeLine || '',
    baseType: item.baseType || '',
    icon: item.icon || null,
    unidentified: Boolean(item.unidentified),
    ilvl: item.ilvl ?? null,
    corrupted: Boolean(item.corrupted),
    quality: qualityMatch ? Number(qualityMatch[1]) : null,
    gemLevel: isGem && levelMatch ? Number(levelMatch[1]) : null,
    gemLevelMax: isGem && /\(max\)/i.test(levelText),
    sockets: Array.isArray(item.sockets) ? item.sockets.length : null,
    affixes: parsedItem?.affixes || affixesFromTradeItem(item),
    mods: compareMods(item, userModsByText, parsedItem, influenceLabels)
  };
}

/* ---------------- default filter selection ---------------- */

/**
 * Which stat rows to tick on a fresh check. The item's implicit stays off (it is a
 * property of the base), and the two most valuable affixes are enabled so the first
 * result is a comparable market rather than the whole category.
 */
/*
 * What a price check should tick first depends on the base, not on a generic list: a
 * wand is worth its local spell damage and gem levels, boots their movement speed and
 * life/res, jewels their crit multi and life. These families are matched against the
 * resolved stat text and scored by the roll quality.
 */
function archetypeFor(item) {
  const klass = String(item.itemClass || '').toLowerCase();
  const base = String(item.baseType || '').toLowerCase();

  if (/viscera/.test(klass)) return 'viscera';
  if (/^maps$/i.test(item.itemClass || '')) return 'map';
  if (/jewel/.test(klass)) return /cluster/.test(base) ? 'cluster' : 'jewel';
  if (/flask/.test(klass)) return 'flask';
  if (/quiver/.test(klass) || /quiver/.test(base)) return 'quiver';
  if (/ring|amulet|belt/.test(klass)) return 'jewellery';
  if (/trap/.test(klass)) return 'weapon';
  if (/shield/.test(klass) || /shield/.test(base)) return 'shield';
  if (
    /boots|gloves|helmet|armour|body|robe|garb|vest|coat|plate|scale|mail|leather|silk|hunter|assassin|sadist/.test(
      klass
    )
  ) {
    return 'armour';
  }
  if (/wand|sceptre|staff|dagger|claw|sword|axe|mace|bow/i.test(base + ' ' + klass)) {
    return /wand|sceptre|staff/i.test(base + ' ' + klass) ? 'casterWeapon' : 'weapon';
  }
  return 'generic';
}

const STAT_WEIGHTS = {
  // Map pricing is the mod set: every monster/player mod contributes to how the map
  // plays and what it is worth. Ticked by default, capped at four below.
  map: [
    { match: /Monsters|Players|Area has|Area is|Projectiles|Chain/i, weight: 0.8 }
  ],
  viscera: [
    { match: /Evasion Rating from Equipped|Armour and Evasion|Armour, Evasion and Energy Shield/i, weight: 1 },
    { match: /maximum Life|Resistance|Ward|Damage/i, weight: 0.8 }
  ],
  weapon: [
        { match: /Damage over Time Multiplier/i, weight: 0.9 },
    { match: /increased Damage over Time/i, weight: 0.7 },
    { match: /increased Physical Damage|Adds # to # Physical Damage/i, weight: 1 },
    { match: /increased Attack Speed/i, weight: 0.9 },
    // Elemental attack builds value this prefix as much as flat physical/attack
    // speed; tick it by default on weapons that can carry it.
    { match: /increased Elemental Damage with Attacks/i, weight: 0.85 },
    { match: /increased Critical Strike Chance/i, weight: 0.85 },
    { match: /Adds # to # .*Damage/i, weight: 0.75 },
    { match: /increased Accuracy Rating/i, weight: 0.5 },
    { match: /Leech/i, weight: 0.4 }
  ],
  casterWeapon: [
        { match: /Damage over Time Multiplier/i, weight: 0.9 },
    { match: /increased Damage over Time/i, weight: 0.7 },
    { match: /to Level of Socketed/i, weight: 1 },
    { match: /Spell Damage/i, weight: 1 },
    { match: /increased Cast Speed/i, weight: 0.9 },
    { match: /increased Critical Strike Chance for Spells/i, weight: 0.85 },
    { match: /increased Physical Damage|Adds # to # Physical Damage/i, weight: 0.95 },
    { match: /increased Attack Speed/i, weight: 0.85 },
    { match: /increased Elemental Damage with Attacks/i, weight: 0.75 },
    { match: /increased Critical Strike Chance/i, weight: 0.8 },
    { match: /Adds # to # .*Damage/i, weight: 0.7 }
  ],
  armour: [
    { match: /Supported by Level|Socketed Gems are Supported/i, weight: 1 },
    { match: /maximum Life/i, weight: 1 },
    { match: /total Elemental Resistance/i, weight: 1 },
    { match: /to Level of all .*Gems/i, weight: 1 },
    { match: /Reservation Efficiency/i, weight: 0.9 },
    { match: /Mana Cost Efficiency/i, weight: 0.85 },
    { match: /Shrine/i, weight: 0.8 },
    { match: /Item Rarity/i, weight: 0.75 },
    { match: /Attribute Requirements|Strength Requirement/i, weight: 0.7 },
    { match: /to .*Resistance/i, weight: 0.75 },
    { match: /Spell Suppression/i, weight: 0.9 },
    { match: /increased Armour|increased Evasion|maximum Energy Shield|increased Energy Shield/i, weight: 0.85 },
    { match: /Movement Speed/i, weight: 0.85 },
    { match: /Adds # to # .*Damage/i, weight: 0.6 },
    { match: /Chaos Resistance/i, weight: 0.7 },
    { match: /to (Strength|Dexterity|Intelligence)/i, weight: 0.5 },
    { match: /Regeneration|Block/i, weight: 0.4 }
  ],
  shield: [
    { match: /maximum Life/i, weight: 1 },
    { match: /total Elemental Resistance/i, weight: 1 },
    { match: /maximum Energy Shield|increased Armour|increased Evasion/i, weight: 0.9 },
    { match: /increased Block|Chance to Block|Spell Suppression/i, weight: 0.85 },
    { match: /Chaos Resistance/i, weight: 0.7 },
    { match: /Regeneration/i, weight: 0.4 }
  ],
  quiver: [
        { match: /Damage over Time Multiplier/i, weight: 0.9 },
    { match: /increased Damage over Time/i, weight: 0.7 },
    { match: /maximum Life/i, weight: 1 },
    { match: /increased Attack Speed/i, weight: 0.95 },
    { match: /Adds # to # Physical Damage/i, weight: 0.9 },
    { match: /increased Elemental Damage with Attacks/i, weight: 0.8 },
    { match: /total Elemental Resistance/i, weight: 0.9 },
    { match: /increased Critical Strike Chance/i, weight: 0.85 },
    { match: /increased Damage with Bow Skills/i, weight: 0.7 },
    { match: /Accuracy Rating/i, weight: 0.5 }
  ],
  jewellery: [
    { match: /Damage over Time Multiplier/i, weight: 0.9 },
    { match: /Supported by Level|Socketed Gems are Supported/i, weight: 1 },
    { match: /to Level of all .*Gems/i, weight: 1 },
    { match: /Reservation Efficiency/i, weight: 0.95 },
    { match: /Attribute Requirements/i, weight: 0.9 },
    { match: /to all Elemental Resistances/i, weight: 0.9 },
    { match: /Mana Cost Efficiency/i, weight: 0.9 },
    { match: /Minion/i, weight: 0.8 },
    { match: /Physical Damage taken/i, weight: 0.75 },
    { match: /increased Area of Effect/i, weight: 0.7 },
    { match: /increased Damage over Time/i, weight: 0.7 },
    { match: /maximum Life/i, weight: 1 },
    { match: /total Elemental Resistance/i, weight: 1 },
    { match: /Critical Strike Multiplier|Critical Strike Chance/i, weight: 0.9 },
    { match: /increased Attack Speed|increased Cast Speed/i, weight: 0.8 },
    { match: /Adds # to # .*Damage/i, weight: 0.8 },
    { match: /to (Strength|Dexterity|Intelligence)/i, weight: 0.7 },
    { match: /Chaos Resistance/i, weight: 0.7 },
    { match: /increased .*Damage/i, weight: 0.65 },
    { match: /maximum Energy Shield|increased Energy Shield/i, weight: 0.7 },
    { match: /Life Regeneration|Regenerate .* Life/i, weight: 0.5 },
    { match: /maximum Mana/i, weight: 0.5 }
  ],
  jewel: [
        { match: /Damage over Time Multiplier/i, weight: 0.9 },
    { match: /increased Damage over Time/i, weight: 0.7 },
    { match: /increased maximum Life|to maximum Life/i, weight: 1 },
    { match: /Critical Strike Multiplier/i, weight: 1 },
    { match: /increased Attack Speed/i, weight: 0.85 },
    { match: /increased Cast Speed/i, weight: 0.85 },
    { match: /Adds # to # .*Damage/i, weight: 0.7 },
    { match: /Elemental Resistance/i, weight: 0.65 },
    { match: /increased .*Damage/i, weight: 0.6 }
  ],
  cluster: [
        { match: /Damage over Time Multiplier/i, weight: 0.9 },
    { match: /increased Damage over Time/i, weight: 0.7 },
    { match: /increased maximum Life/i, weight: 1 },
    { match: /Critical Strike Multiplier/i, weight: 0.95 },
    { match: /increased Attack Speed|increased Cast Speed/i, weight: 0.8 },
    { match: /to (Strength|Dexterity|Intelligence)/i, weight: 0.6 },
    { match: /Elemental Resistance/i, weight: 0.6 }
  ],
  flask: [
    { match: /Charge Recovery/i, weight: 1 },
    { match: /increased Effect/i, weight: 0.95 },
    { match: /increased Duration/i, weight: 0.8 },
    { match: /Charges per Use|Charges when/i, weight: 0.7 },
    { match: /Resistance/i, weight: 0.55 }
  ],
  generic: [
        { match: /Damage over Time Multiplier/i, weight: 0.9 },
    { match: /increased Damage over Time/i, weight: 0.7 },
    { match: /maximum Life|Elemental Resistance|Chaos Resistance|Attack Speed/i, weight: 1 },
    { match: /Adds # to # .*Damage|increased .*Damage|Spell Damage|Critical/i, weight: 0.8 },
    { match: /to (Strength|Dexterity|Intelligence)|maximum Mana|Energy Shield|Armour|Evasion/i, weight: 0.5 },
    { match: /Stun|Leech|Regeneration|Block/i, weight: 0.3 }
  ]
};

function statWeight(text, archetype) {
  const rules = STAT_WEIGHTS[archetype] || STAT_WEIGHTS.generic;
  for (const rule of rules) {
    if (rule.match.test(text || '')) return rule.weight;
  }
  return 0.35;
}

// Basic (Lesser/plain) rune stats are cheap filler and vary by rune; only
// high-tier runes, soul cores and special named runes belong in the default
// price query. Unknown runes are left unticked rather than guessed.
const DEFAULT_RUNE_TIERS = new Set(['greater', 'perfect', 'soulcore', 'special']);

function runeInfoForGroup(group) {
  return (
    group?.runeInfo ||
    (Array.isArray(group?.mods) ? group.mods.map((mod) => mod.matrix?.rune).find(Boolean) : null) ||
    null
  );
}

function defaultRuneAllowed(group) {
  const isRune =
    Boolean(group?.rune) ||
    (Array.isArray(group?.mods) &&
      group.mods.some((mod) => mod.type === 'rune' || mod.label === 'rune'));
  if (!isRune) return true;
  const info = runeInfoForGroup(group);
  return Boolean(info && DEFAULT_RUNE_TIERS.has(info.tier));
}

// A rare item's default filters should cover every genuinely useful affix, not
// just the top-scored handful. Mana, attributes and stun are not price-defining;
// flat accuracy is only worth constraining once the roll is substantial.
const DEFAULT_EXCLUDED_STAT = /\b(mana|attributes?|strength|dexterity|intelligence|stun)\b/i;
const DEFAULT_ACCURACY_MIN = 150;
const DEFENCE_PROPERTY_KEYS = ['armour', 'evasion', 'energyShield', 'ward', 'block'];

function isAttributeStatGroup(group) {
  return /\b(attributes?|strength|dexterity|intelligence)\b/i.test(String(group?.text || ''));
}

function isLifeManaLeechGroup(group) {
  const text = String(group?.text || '');
  return /leech/i.test(text) && /\b(life|mana)\b/i.test(text);
}

function attributeTierIsUseful(group) {
  const tier = Number(group?.tier);
  return Number.isFinite(tier) && tier >= 1 && tier <= 6;
}

function isFlatAccuracyGroup(group) {
  return /\bto Accuracy Rating(?:\s*\(Local\))?$/i.test(String(group?.text || '').trim());
}

function isUsefulAccuracyGroup(group) {
  return (
    isFlatAccuracyGroup(group) &&
    Number.isFinite(group?.roll) &&
    group.roll >= DEFAULT_ACCURACY_MIN
  );
}

function isLocalDefenceGroup(group, item) {
  if (!group || !item) return false;
  const defences = item.defences || {};
  if (!DEFENCE_PROPERTY_KEYS.some((key) => Number(defences[key]) > 0)) return false;
  const text = String(group.text || '');
  return LOCAL_DEFENCE_RE.test(text) && !NON_LOCAL_ARMOUR_RE.test(text);
}

function defaultStatExcluded(group, item = null) {
  if (!group) return false;
  // Mana/life leech is exceptionally valuable in PoE2 and useful in PoE1;
  // always include it regardless of its tier. Attribute rolls are worth
  // pricing when they are better than T7 (T1–T6); lower attribute rolls stay
  // unchecked. Generic mana / stun remain excluded below.
  if (isLifeManaLeechGroup(group)) return false;
  if (isAttributeStatGroup(group)) return !attributeTierIsUseful(group);
  if (/\bmana\b/i.test(String(group.text || '')) && /\b(?:regeneration|regenerat\w*|recovery rate|recouped|per enemy killed)\b/i.test(String(group.text || ''))) {
    return false;
  }
  if (DEFAULT_EXCLUDED_STAT.test(String(group.text || ''))) return true;
  if (isFlatAccuracyGroup(group) && !isUsefulAccuracyGroup(group)) return true;
  // Armour/evasion/ES/ward/block percentages already feed the printed defence
  // property row. They are still listed (and can be ticked) but should not
  // narrow a fresh price check, just like local weapon damage rolls.
  if (isLocalDefenceGroup(group, item)) return true;
  return false;
}

// Price-check defaults highlight important rolls at Tier 5 or better. The
// user-facing rule: T5–T0 valuable stats auto-tick; lower tiers stay visible
// and selectable but start unticked.
const DEFAULT_VALUE_ROLL_WORDS = [
  /\b(?:increased|more)\b.*\bdamage\b/i,
  /\bdamage over time\b/i,
  /\badds\b.*\bdamage\b/i,
  /\+\s*(?:\d+|#)%?\s*to (?:all )?level of .*\b(?:skills?|gems?)\b/i,
  /\bCrit(?:ical)?\b.*\b(?:Chance|Multiplier|Damage Bonus)\b/i,
  /\bmaximum life\b/i,
  /\bresistance\b/i,
  /\battack speed\b/i,
  /\bcast speed\b/i,
  /\brarity\b/i,
  /\b(?:mana|life)\s+(?:regeneration|recovery rate)\b|\bregenerat\w*\b.*\b(?:mana|life)\b|\b(?:mana|life)\b.*\bper enemy killed\b/i,
  /\brecouped as (?:mana|life)\b/i,
  /\bmaximum energy shield\b/i,
  /\bincreased (?:armour|evasion rating)\b/i,
  /\bdeflection rating\b/i,
  /\bspirit\b/i
];

function isValuableDefaultRoll(group, item = {}) {
  const mods = Array.isArray(group?.mods) ? group.mods : [];
  if (!mods.some((mod) => mod.type === 'explicit' || mod.type === 'fractured')) return false;
  if (mods.some((mod) => ['implicit', 'crafted', 'enchant', 'rune'].includes(mod.type))) return false;
  const text = String(group?.text || '');
  if (DEFAULT_VALUE_ROLL_WORDS.some((pattern) => pattern.test(text))) return true;
  return isUsefulAccuracyGroup(group);
}

const DEFAULT_VALUE_MAX_TIER = 5;
const DEFAULT_ALWAYS_VALUE_ROLL_WORDS = [/\breserv(?:ation|e|es)\b/i];

function isAlwaysValuableDefaultRoll(group, item = {}) {
  if (!group) return false;
  const mods = Array.isArray(group.mods) ? group.mods : [];
  if (!mods.some((mod) => mod.type === 'explicit' || mod.type === 'fractured')) return false;
  if (mods.some((mod) => ['implicit', 'crafted', 'enchant', 'rune'].includes(mod.type))) return false;
  if (defaultStatExcluded(group, item)) return false;
  return DEFAULT_ALWAYS_VALUE_ROLL_WORDS.some((pattern) => pattern.test(String(group.text || '')));
}

function defaultValueTierAllowed(group) {
  const tiers = [];
  const groupTier = group?.tier;
  if (groupTier !== null && groupTier !== undefined && groupTier !== '' && Number.isFinite(Number(groupTier))) {
    tiers.push(Number(groupTier));
  }
  for (const mod of group?.mods || []) {
    if (mod?.tier !== null && mod?.tier !== undefined && mod?.tier !== '' && Number.isFinite(Number(mod.tier))) {
      tiers.push(Number(mod.tier));
    }
  }
  return !tiers.length || Math.min(...tiers) <= DEFAULT_VALUE_MAX_TIER;
}

/**
 * Valuable explicit rows to auto-tick at Tier 5 or better (which includes
 * lower-numbered T4–T0). +Skill/+Spell levels are always included at their
 * exact printed value, regardless of tier.
 */
function isHybridExplicitGroup(group) {
  if (!group || group.pseudo) return false;
  const mods = (group.mods || []).filter((mod) => mod?.type === 'explicit');
  return mods.length > 0 && /\bincreased\b.*\band\b/i.test(String(group.text || mods[0].text || ''));
}

function queryablePropertyRows(rows) {
  // Open Prefixes/Open Suffixes at zero are informational defaults. Sending
  // min:0 as a trade stat filters everything out on
  // GGG, so omit that zero-value constraint; positive counts or a user-entered
  // minimum still apply normally.
  return rows.filter((row) => row.enabled && !(
    /^pseudo\.pseudo_number_of_empty_(?:prefix|suffix)_mods$/.test(row.id) &&
    Number(row.min) <= 0
  ));
}

function isDefaultValuableExplicit(group, item = {}) {
  const mods = Array.isArray(group?.mods) ? group.mods : [];
  if (!mods.length) return false;
  if (exactLevelRoll(group) !== null) return true;
  if (defaultStatExcluded(group, item)) return false;
  if (isAlwaysValuableDefaultRoll(group, item)) return true;
  if (!isValuableDefaultRoll(group, item)) return false;
  return defaultValueTierAllowed(group);
}

function defaultEnabledIds(grouped, item = {}, limit = 4) {
  const archetype = archetypeFor(item);
  const scored = grouped
    // Basic rune stats (e.g. a Lesser Storm Rune's Adds 1 to 10 Lightning
    // Damage) are socket fillers, not comparable affixes. High-tier runes,
    // soul cores and special runes stay eligible.
    .filter((group) => defaultRuneAllowed(group))
    // Viscera are nothing but an implicit roll, so the implicit is the stat to price.
    .filter((group) => archetype === 'viscera' || item.rarity === 'unique' || !group.mods.every((mod) => mod.type === 'implicit'))
    // Map mods can be numberless (chilled ground, charge stealing) and still change
    // what the map is; keep them as presence filters.
    .filter((group) => archetype === 'map' || group.roll > 0 || group.bounds || group.presence)
    .filter((group) => !defaultStatExcluded(group, item))
    .map((group) => {
      const quality =
        group.bounds && group.bounds.max > 0 ? Math.min(1, group.roll / group.bounds.max) : 0.6;
      return { id: groupKey(group), archetype, score: statWeight(group.text, archetype) * (0.5 + 0.5 * quality) };
    })
    .sort((a, b) => b.score - a.score);

  const chosen = scored.slice(0, limit).filter((entry) => entry.score >= 0.45).map((entry) => entry.id);
  if (chosen.length) return withCharmSlotDefaults(chosen, grouped);
  // A valid item must never open with every stat unchecked merely because its
  // unusual/Time-Lost wording is absent from the archetype weight table.
  // Fall back to the top-ranked parsed stats, never to an empty selection.
  return withCharmSlotDefaults(
    scored.slice(0, Math.min(limit, scored.length)).map((entry) => entry.id),
    grouped
  );
}

/**
 * Default ticks for a rare/magic grown item. Kept separate from priceCheck so
 * the exact selection can be unit-tested without network metadata.
 */
function selectRareDefaultIds(
  grouped,
  item = {},
  { isMap = false, limit = 4, isBaseImplicit = () => false, includeImplicit = false } = {}
) {
  // EE2's active rare/magic default is the pseudo preset (initUiModFilters).
  // Nyxih's requested override also ticks valuable explicit rolls at T5–T0;
  // ordinary implicits, crafted/desecrated and basic rune rows stay unticked.
  const selected = new Set();
  const alwaysOnPseudo = new Set([
    'pseudo.pseudo_total_elemental_resistance',
    'pseudo.pseudo_total_life',
    'pseudo.pseudo_number_of_uses_remaining'
  ]);
  for (const group of grouped) {
    const id = groupKey(group);
    if (group.pseudo) {
      if (alwaysOnPseudo.has(group.id)) selected.add(id);
      else if (group.id === 'pseudo.pseudo_total_chaos_resistance') {
        // Both references tick total Chaos Resistance unless it comes solely
        // from a crafted modifier (APT, PoE1) or an augment (EE2, PoE2).
        const sources = group.mods || [];
        const soleSource = sources.length === 1 ? sources[0] : null;
        const soleCraftedPoE1 =
          item.game === 'poe1' &&
          sources.length === 1 &&
          (soleSource.type === 'crafted' || soleSource.sourceType === 'crafted');
        const soleAugmentPoE2 =
          item.game !== 'poe1' &&
          sources.length === 1 &&
          (soleSource.type === 'augment' ||
            soleSource.sourceType === 'augment' ||
            String(soleSource.label || '').toLowerCase() === 'augment');
        if (!soleCraftedPoE1 && !soleAugmentPoE2) selected.add(id);
      }
      else if (group.id === 'pseudo.pseudo_increased_movement_speed') {
        const sources = group.mods || [];
        const soleImplicit = sources.length === 1 && sources[0].type === 'implicit';
        if (!soleImplicit) selected.add(id);
      }
      continue;
    }
    const mods = group.mods || [];
    // EE2's pseudo preset starts ordinary explicit/implicit rows disabled.
    // Nyxih ticks T5–T0 valuable rolls, exact +levels always, and max-level
    // granted skills (>=19) as in EE2 finalFilterTweaks.
    if (mods.length > 0 && mods.every((mod) => mod.type === 'skill')) {
      if (Number(group.roll) >= 19) selected.add(id);
      continue;
    }
    if (item.rarity !== 'unique') {
      // EE2 optionized stats (tradeId|N) stay enabled in the pseudo preset.
      if (String(group.id || '').includes('|')) selected.add(id);
      else if (isHybridExplicitGroup(group)) selected.add(id);
      else if (isDefaultValuableExplicit(group, item)) selected.add(id);
      continue;
    }
    const allImplicit = mods.length > 0 && mods.every((mod) => mod.type === 'implicit');
    // Implicits are handled after selection: base-guaranteed ones stay off,
    // while rolled/endgame/corrupted implicits are added by the existing
    // randomImplicitIds/rolledBaseImplicitIds/corruptedIds passes below.
    if (allImplicit) {
      if (includeImplicit) selected.add(id);
      continue;
    }
    const explicitOnly =
      mods.length > 0 &&
      mods.every(
        (mod) =>
          mod.type === 'explicit' &&
          mod.sourceType !== 'fractured' &&
          !/^corrupted/i.test(String(mod.label || ''))
      );
    if (!explicitOnly) {
      if (
        mods.length > 0 &&
        mods.every((mod) => mod.type === 'crafted' || mod.type === 'desecrated')
      ) {
        continue;
      }
      if (!defaultStatExcluded(group, item) && (!group.rune || defaultRuneAllowed(group))) {
        selected.add(id);
      }
      continue;
    }
    const tiers = mods.map((mod) => Number(mod.tier)).filter(Number.isFinite);
    if (!tiers.length && Number.isFinite(Number(group.tier))) tiers.push(Number(group.tier));
    if (
      tiers.length &&
      Math.min(...tiers) <= 2 &&
      !defaultStatExcluded(group, item)
    ) {
      selected.add(id);
    }
  }
  // These categories are defined by their resolved modifiers, not by a tier
  // cutoff: keep all of them selected.
  if (/jewel|flask|charm|relic/i.test(String(item.itemClass || ''))) {
    for (const id of grouped.map(groupKey)) selected.add(id);
  }
  return withCharmSlotDefaults([...selected], grouped);
}

/**
 * Unique items always start with every resolved row ticked. This includes
 * fixed implicits, numberless/unscalable effects and all other visible
 * modifiers; a rare/magic default heuristic must never curate uniques.
 */
function selectUniqueDefaultIds(grouped, item = {}, options = {}) {
  return withCharmSlotDefaults(grouped.map(groupKey), grouped);
}

/**
 * PoE2 pseudo-preset defaults.
 * Identified uniques always start with every resolved row ticked: unusual or
 * numberless unique effects are often the price-defining part, so Nyxih must
 * not curate them away. Rare/magic items keep the valuable-roll heuristics.
 */
function selectPoe2PseudoDefaultIds(grouped, item = {}) {
  if (item.rarity === 'unique') return withCharmSlotDefaults(grouped.map(groupKey), grouped);
  const selected = new Set();
  for (const group of grouped) {
    const id = groupKey(group);
    if (
      group.rune ||
      (group.mods || []).some((mod) => mod.type === 'rune' || mod.label === 'rune')
    ) {
      // Socketed rune/soul-core rows contribute to the item's displayed
      // properties, so the default selection must constrain them too.
      selected.add(id);
      continue;
    }
    if (
      Array.isArray(EE2_POE2_STAT_METADATA.enabledJewelKeystoneOptionIds) &&
      EE2_POE2_STAT_METADATA.enabledJewelKeystoneOptionIds.includes(String(group.id))
    ) {
      selected.add(id);
      continue;
    }
    if (group.pseudo && !group.aggregatedExplicit) {
      if (
        group.id === 'pseudo.pseudo_total_elemental_resistance' ||
        group.id === 'pseudo.pseudo_total_life' ||
        group.id === 'pseudo.pseudo_number_of_uses_remaining'
      ) {
        selected.add(id);
      } else if (group.id === 'pseudo.pseudo_total_chaos_resistance') {
        const sources = group.mods || [];
        const soleSource = sources.length === 1 ? sources[0] : null;
        const soleAugment =
          soleSource &&
          (soleSource.type === 'augment' ||
            soleSource.sourceType === 'augment' ||
            soleSource.type === 'rune' ||
            soleSource.sourceType === 'rune' ||
            String(soleSource.label || '').toLowerCase() === 'augment');
        if (!soleAugment) selected.add(id);
      } else if (group.id === 'pseudo.pseudo_increased_movement_speed') {
        const sources = group.mods || [];
        if (!(sources.length === 1 && sources[0].type === 'implicit')) selected.add(id);
      }
      continue;
    }
    const mods = group.mods || [];
    if (mods.length > 0 && mods.every((mod) => mod.type === 'skill')) {
      if (Number(group.roll) >= 19) selected.add(id);
      continue;
    }
    if (
      String(group.id || '').includes('|') &&
      ee2Poe2IsTradeOptionId(group.id) &&
      !String(group.id).startsWith('explicit.stat_3831171903')
    ) {
      selected.add(id);
      continue;
    }
    if (item.rarity !== 'relic') {
      if (isHybridExplicitGroup(group) || isDefaultValuableExplicit(group, item)) selected.add(id);
    } else if (
      exactLevelRoll(group) !== null ||
      isAlwaysValuableDefaultRoll(group, item) ||
      uniqueHighRollExactValue(group, item) !== null
    ) {
      selected.add(id);
    }
  }
  if (item.rarity === 'relic' && grouped.length <= 3) return withCharmSlotDefaults(grouped.map(groupKey), grouped);
  return withCharmSlotDefaults([...selected], grouped);
}

/**
 * PoE2 exact-preset defaults: normal items, flasks,
 * waystones, tablets, relics and other endgame bases. Follows EE2
 * createExactStatFilters's tier/source enablement plus Nyxih's requested
 * exact-level and all-flask modifier checks. Any unique starts with every
 * resolved row ticked regardless of which preset otherwise applies.
 */
function selectPoe2ExactDefaultIds(grouped, item = {}, { category = '' } = {}) {
  if (item.rarity === 'unique') return withCharmSlotDefaults(grouped.map(groupKey), grouped);
  const flaskItem =
    /^flask\.(?!charm$)/.test(category) ||
    (/flask/i.test(String(item.itemClass || '')) && !/charm/i.test(String(item.itemClass || '')));
  if (flaskItem) return withCharmSlotDefaults(grouped.map(groupKey), grouped);
  if (category === 'map.waystone') {
    return withCharmSlotDefaults(
      grouped
        .filter((group) => group.id === 'pseudo.pseudo_number_of_affix_mods')
        .map(groupKey),
      grouped
    );
  }
  if (category === 'sanctum.relic') {
    return withCharmSlotDefaults(grouped.map(groupKey), grouped);
  }
  const selected = new Set();
  for (const group of grouped) {
    const mods = group.mods || [];
    if (!mods.length) {
      if (group.id.startsWith('item.has_empty_modifier|')) selected.add(groupKey(group));
      continue;
    }
    const types = new Set(mods.map((mod) => mod.type));
    const allImplicit = mods.every((mod) => mod.type === 'implicit');
    if (category === 'map.tablet' && allImplicit) continue;
    if (category === 'map.tablet') {
      selected.add(groupKey(group));
      continue;
    }
    if (exactLevelRoll(group) !== null) {
      selected.add(groupKey(group));
      continue;
    }
    if (item.fractured && mods.every((mod) => mod.type === 'explicit')) continue;
    if (mods.every((mod) => mod.type === 'explicit')) {
      if (
        mods.some(
          (mod) =>
            mod.tier !== null &&
            mod.tier !== undefined &&
            Number.isFinite(Number(mod.tier)) &&
            Number(mod.tier) <= 2
        )
      ) {
        selected.add(groupKey(group));
      }
      continue;
    }
    if (
      mods.every(
        (mod) => mod.type === 'desecrated' || mod.type === 'crafted'
      )
    ) {
      continue;
    }
    selected.add(groupKey(group));
  }
  return withCharmSlotDefaults([...selected], grouped);
}

function ee2Poe2HiddenUniqueGroup(group, item = {}) {
  if (item.rarity !== 'unique') return false;
  if (isCharmSlotGroup(group)) return false;
  const mods = group.mods || [];
  const tag = group.pseudo
    ? 'pseudo'
    : mods.length && mods.every((mod) => mod.type === 'implicit')
      ? 'implicit'
      : mods.length && mods.every((mod) => mod.type === 'explicit')
        ? 'explicit'
        : null;
  // Price Check lists the modifiers this item actually prints. A fixed
  // implicit or a fixed/choice unique explicit stays visible, searchable and
  // ticked with every other unique modifier.
  // EE2 hides these fixed reference rows, but hiding a real modifier makes a
  // fully recognised item look incomplete.
  if (tag === 'implicit' || tag === 'explicit') return false;
  if (tag === 'implicit' && /jewel/i.test(String(item.itemClass || ''))) return false;
  if (!tag) return false;
  const uniqueName = String(item.name || item.tradeName || '').trim();
  const fixedStats = EE2_POE2_STAT_METADATA.uniqueFixedStats?.[uniqueName];
  if (Array.isArray(fixedStats)) {
    const fixed = new Set(fixedStats.map((text) => normalizeText(text)));
    const statRef = normalizeText(group.text || '');
    if (tag === 'explicit' && !fixed.has(statRef)) return false;
    if (
      tag === 'implicit' &&
      /^Runemastered/i.test(String(item.baseType || item.tradeName || '')) &&
      !fixed.has(statRef)
    ) {
      return false;
    }
  }
  if (tag === 'pseudo' && mods.some((mod) => mod.type === 'enchant')) return false;
  if (/^# uses remaining$/i.test(String(group.text || ''))) return false;
  if (group.optionOnly) return true;
  if (!group.roll && !group.bounds) return true;
  if (!group.bounds || Number(group.bounds.max) === Number(group.bounds.min)) return true;
  return false;
}

let poe2UniqueFixedDefinitionIndex = null;

function poe2UniqueFixedDefinitionModifiers(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  if (!poe2UniqueFixedDefinitionIndex) {
    poe2UniqueFixedDefinitionIndex = new Map();
    const dir = path.join(__dirname, '..', '..', '..', 'data', 'poe2', 'unique-fixed-definitions');
    try {
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith('.json')) continue;
        try {
          const doc = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
          const names = [doc.unique, file.replace(/\.json$/i, '').replace(/_/g, ' ')];
          for (const uniqueName of names) {
            const lookup = String(uniqueName || '').trim().toLowerCase();
            if (lookup) poe2UniqueFixedDefinitionIndex.set(lookup, doc.modifiers || []);
          }
        } catch {
          /* one unreadable unique definition must not break price checking */
        }
      }
    } catch {
      /* optional helper data unavailable */
    }
  }
  return poe2UniqueFixedDefinitionIndex.get(key) || null;
}

/**
 * Vaal corruption multiplies unique explicit modifier magnitudes by 0.78–1.22
 * while preserving the stat's decimal precision. A normally fixed numeric
 * unique line therefore has no "variable" range, but a corrupted copy can
 * still show a different value.
 * Recover the base literal from the unique's fixed definition and expose the
 * attainable Vaal range so corrupted rows are not hidden as constant stats.
 */
function poe2VaalFixedRollBounds(item, group) {
  if (!item || item.rarity !== 'unique' || !item.corrupted) return null;
  if (group.bounds || group.pseudo) return null;
  if (!Number.isFinite(Number(group.roll)) || !/#/.test(String(group.text || ''))) return null;
  const mods = group.mods || [];
  if (mods.length !== 1) return null;
  const mod = mods[0];
  if (mod.type !== 'explicit') return null;
  const definitions = poe2UniqueFixedDefinitionModifiers(item.name || item.tradeName);
  if (!definitions?.length) return null;
  const definition = definitions.find(
    (entry) => normalizeText(entry.text) === normalizeText(mod.text)
  );
  if (!definition || (Array.isArray(definition.ranges) && definition.ranges.length)) return null;
  const numbers = [...String(definition.text || '').matchAll(/[+-]?\d+(?:\.\d+)?/g)]
    .map((match) => Number(match[0]))
    .filter((value) => Number.isFinite(value));
  if (numbers.length !== 1 || numbers[0] === 0) return null;
  const base = numbers[0];
  // Stats keep their own decimal precision (Vaal rolls such as Leech 5.75%
  // and Onslaught 3.4 seconds are valid), so do not round the attainable range
  // to integers: a base value of 1 can become 0.78–1.22 as well.
  const a = Number((base * 0.78).toFixed(4));
  const b = Number((base * 1.22).toFixed(4));
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  if (!(max > min)) return null;
  return { min, max };
}

function ee2Poe2EmptyModifierGroup(item, grouped, stats) {
  const rarity = String(item.rarity || '').toLowerCase();
  if (rarity !== 'magic' && rarity !== 'rare') return null;
  if (item.corrupted || item.twiceCorrupted || item.mirrored || item.sanctified) return null;
  const category = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
  if (category === 'map.waystone' || category === 'map.logbook') return null;
  const modifiable = !item.isUnmodifiable;
  if (!modifiable) return null;
  const explicitTypes = new Set([
    'explicit', 'fractured', 'veiled', 'desecrated', 'crafted', 'sanctum', 'sanctified'
  ]);
  const explicitMods = (item.mods || []).filter((mod) => explicitTypes.has(mod.type));
  const total = explicitMods.length;
  const base =
    rarity === 'magic'
      ? 1
      : ['jewel', 'map.tablet', 'sanctum.relic'].includes(category) ||
          /relic/i.test(String(item.itemClass || ''))
        ? 2
        : 3;
  let maxAny = base * 2;
  let maxPrefix = base;
  let maxSuffix = base;
  for (const group of grouped) {
    if (group.id === 'explicit.stat_1950806024' || /^# Prefix Modifier allowed$/i.test(group.text || '')) {
      maxPrefix += Number(group.roll) || 0;
    } else if (
      group.id === 'explicit.stat_3610266019' ||
      /^# Suffix Modifier allowed$/i.test(group.text || '')
    ) {
      maxSuffix += Number(group.roll) || 0;
    }
  }
  maxPrefix = Math.max(0, maxPrefix);
  maxSuffix = Math.max(0, maxSuffix);
  maxAny = maxPrefix + maxSuffix;
  if (total === 0 || total === maxAny) return null;
  const prefixes = explicitMods.filter((mod) => mod.affixType === 'prefix').length;
  const suffixes = explicitMods.filter((mod) => mod.affixType === 'suffix').length;
  const option =
    suffixes === maxSuffix ? 1 : prefixes === maxPrefix ? 2 : 0;
  const counts = [maxAny - total, maxPrefix - prefixes, maxSuffix - suffixes];
  const value = counts[option];
  const id = `item.has_empty_modifier|${option}`;
  return {
    id,
    key: id,
    pseudo: true,
    aggregatedExplicit: false,
    text: '# Empty Modifier',
    display: '# Empty Modifier',
    tier: null,
    mercenary: null,
    linkGroup: null,
    rolls: [value],
    bands: [],
    parts: [],
    mods: [],
    roll: value,
    ee2SignedRoll: value,
    ee2SignedBounds: null,
    bounds: null,
    zeroRange: true
  };
}

/* ---------------- mercenaries ---------------- */

/**
 * A Mercenary Warrant prints its skills and support gems as plain lines. They are
 * not affixes, but the trade site indexes each one (mercenary.skill_* /
 * mercenary.support_*), so they become normal filter rows — tick the ones that
 * matter and the search narrows.
 */
function mercenaryMods(item, stats) {
  const mercenary = stats.mercenary;
  if (!mercenary || !mercenary.byName.size) return [];

  const seen = new Set();
  const mods = [];
  let linkGroup = 0;
  let currentGroup = null;

  for (const line of String(item.rawText || '').split(/\r?\n/)) {
    // A warrant prints one skill group per section: the skill, then its supports.
    if (/^\s*-{3,}\s*$/.test(line)) {
      currentGroup = null;
      continue;
    }

    const raw = line
      .trim()
      .replace(/^[\s•·\-–—*]+/u, '')
      .replace(/\s+x\d+$/i, '')
      .trim();
    if (!raw || raw.length > 80) continue;

    // The game prints "(Tier: 3)"; the trade site prints "(Tier 3)". Strip the
    // tier first — otherwise the colon makes the line look like metadata.
    const tierMatch = raw.match(/\(\s*tier\s*:?\s*(\d+)\s*\)/i);
    const tier = tierMatch ? Number(tierMatch[1]) : null;
    const base = raw.replace(/\(\s*tier\s*:?\s*\d+\s*\)/i, '').trim();
    if (!base || base.includes(':') || base.startsWith('{')) continue;

    const key = base.toLowerCase().replace(/\s+/g, ' ');
    let hit = tier ? mercenary.byName.get(`${key} (tier ${tier})`) : null;
    if (!hit) hit = mercenary.byName.get(key) || null;
    if (!hit) {
      const candidates = mercenary.byBase.get(key);
      if (candidates && candidates.length === 1) hit = candidates[0];
    }
    if (!hit || seen.has(hit.id)) continue;

    seen.add(hit.id);
    // Skills open a link group; the supports printed under it belong there (the
    // trade site's "Mercenary Skill Group").
    if (hit.kind === 'skill') {
      linkGroup += 1;
      currentGroup = linkGroup;
    }

    mods.push({
      text: hit.text,
      display: hit.text,
      type: 'explicit',
      values: [],
      bounds: null,
      unscalable: false,
      mercenary: hit.kind,
      mercenaryId: hit.id,
      linkGroup: currentGroup
    });
  }

  return mods;
}

/* ---------------- filters ---------------- */

/** Stable row identity: stat ids repeat for hybrid/pure mod pairs, keys do not. */
function groupKey(group) {
  return (group && (group.key || group.id)) || '';
}

/**
 * PoE2's trade site treats an explicit stat filter as the sum of every mod
 * contributing that stat (e.g. 67% increased Physical Damage + the 18% part of
 * a hybrid inc-phys/accuracy prefix = 85%). Hybrid and pure mods therefore
 * collapse into one filter row whose minimum is the combined roll.
 *
 * Only single-number explicit stats are combined here: multi-value stats such
 * as "Adds # to # Physical Damage" keep their own rows, and PoE1 uses its
 * pseudo stat ids instead.
 */
function canAggregateExplicitStat(mod, stat, { game = 'poe1', isRune = false, usePseudo = false, pseudoGrouping = true } = {}) {
  if (game !== 'poe2' || isRune || usePseudo || !pseudoGrouping || !mod || !stat) return false;
  if (String(mod.type || '') !== 'explicit') return false;
  const id = String(stat.id || '');
  if (!id.startsWith('explicit.') || id.includes('|')) return false;
  const text = String(stat.text || '');
  return (text.match(/#/g) || []).length === 1;
}

function aggregateExplicitDisplay(group) {
  const text = String(group.text || '');
  const hashes = (text.match(/#/g) || []).length;
  if (hashes === 1 && group.bounds && Number.isFinite(group.bounds.min) && Number.isFinite(group.bounds.max)) {
    const low = Number.isInteger(group.bounds.min) ? group.bounds.min : Math.round(group.bounds.min * 10) / 10;
    const high = Number.isInteger(group.bounds.max) ? group.bounds.max : Math.round(group.bounds.max * 10) / 10;
    return withValue(text, `${group.roll}(${low}-${high})`);
  }
  return withValue(text, group.roll);
}

/**
 * Collapse resolved mods into filter rows. Aggregatable stats become one pseudo
 * filter (sum of every matching roll); everything else stays explicit.
 */
const STAT_POLARITY_PAIRS = [
  ['increased', 'reduced'],
  ['more', 'less'],
  ['faster', 'slower'],
  ['gain', 'lose']
];

function statPolarityOpposed(printedText, officialText) {
  const printed = String(printedText || '');
  const official = String(officialText || '');
  return STAT_POLARITY_PAIRS.some(([left, right]) => {
    const l = new RegExp(`\\b${left}\\b`, 'i');
    const r = new RegExp(`\\b${right}\\b`, 'i');
    return (l.test(printed) && r.test(official)) || (r.test(printed) && l.test(official));
  });
}

// EE2 creates these pseudo filters even when only one source matches and
// removes the raw stat it replaces. Its attack-speed and physical-damage rules
// remain commented out, so those two Nyxih rules stay multi-source only.
const EE2_SINGLE_SOURCE_PSEUDO = new Set([
  'pseudo.pseudo_total_life',
  'pseudo.pseudo_total_mana',
  'pseudo.pseudo_total_energy_shield',
  'pseudo.pseudo_total_strength',
  'pseudo.pseudo_total_dexterity',
  'pseudo.pseudo_total_intelligence',
  'pseudo.pseudo_total_all_attributes',
  'pseudo.pseudo_increased_energy_shield',
  'pseudo.pseudo_increased_movement_speed',
  'pseudo.pseudo_total_elemental_resistance',
  'pseudo.pseudo_total_chaos_resistance'
]);

function isUnrevealedCountGroup(group) {
  return /^pseudo\.pseudo_number_of_unrevealed_(?:(?:prefix|suffix)_)?mods$/.test(
    String(group?.id || '')
  );
}

/**
 * PoE2 Abyss/veiled placeholders ("Desecrated Prefix/Suffix") are real,
 * unrevealed modifier slots, not unmatched stat text. Expose their count as
 * editable rows so the trade search's unrevealed-prefix/suffix constraints
 * are visible and can be changed with every other filter.
 */
function poe2UnrevealedModifierGroups(item, stats) {
  if (item?.game !== 'poe2' || !item.isVeiled) return [];
  const sides = Array.isArray(item.veiledMods) && item.veiledMods.length
    ? item.veiledMods
    : (item.mods || [])
        .filter((mod) => mod?.type === 'veiled')
        .map((mod) => String(mod.affixType || '').toLowerCase())
        .filter((side) => side === 'prefix' || side === 'suffix');
  if (!sides.length) return [];
  const counts = [
    ['pseudo.pseudo_number_of_unrevealed_prefix_mods', sides.filter((side) => side === 'prefix').length],
    ['pseudo.pseudo_number_of_unrevealed_suffix_mods', sides.filter((side) => side === 'suffix').length]
  ];
  const groups = [];
  for (const [id, count] of counts) {
    if (!count) continue;
    const target = stats.byId.get(id);
    if (!target) continue;
    groups.push({
      id,
      key: id,
      pseudo: true,
      aggregatedExplicit: false,
      text: target.text,
      display: withValue(target.text, count),
      tier: null,
      mercenary: null,
      linkGroup: null,
      label: 'veiled',
      rolls: [count],
      bands: [],
      ee2SignedRolls: [],
      ee2SignedBands: [],
      parts: [],
      mods: [],
      roll: count,
      ee2SignedRoll: count,
      ee2SignedBounds: null,
      bounds: null,
      presence: false,
      unrevealed: true
    });
  }
  return groups;
}

function groupFilters(resolutions, stats, { pseudo: usePseudoGrouping = true, fixedTexts = null, game = 'poe1' } = {}) {
  const groups = new Map();
  let explicitIndex = 0;

  // Every resolved modifier is searchable on GGG, including the fixed lines on
  // a unique. They stay visible as filters; selecting one simply does not
  // narrow a single-variant market.
  const fixed = () => false;

  // EE2 creates its listed pseudo totals even from one matching source (a
  // single +32 maximum Life becomes total Life). Attack Speed and Physical
  // Damage remain multi-source because EE2 keeps those rules commented out.
  // Pseudo counts are still used for every unknown/extra rule.
  const pseudoCounts = new Map();
  if (usePseudoGrouping) {
    for (const { mod, stat } of resolutions) {
      if (!stat) continue;
      // Rune/soul-core rolls are socketed additions, not explicit affixes. They
      // stay as their own top filter and must not inflate total resistance/life.
      if (
        game !== 'poe2' &&
        (mod.type === 'rune' || mod.label === 'rune' || String(stat.id).startsWith('rune.'))
      ) {
        continue;
      }
      const rule = ee2Poe2IsNonPseudoStat(stat) ? null : pseudoFor(stat.text, game);
      if (rule && stats.byId.has(rule.id)) {
        pseudoCounts.set(rule.id, (pseudoCounts.get(rule.id) || 0) + 1);
      }
      for (const contribution of ee2Poe2IsNonPseudoStat(stat)
        ? []
        : secondaryPseudoContributions(stat.text, game)) {
        if (!stats.byId.has(contribution.id)) continue;
        pseudoCounts.set(contribution.id, (pseudoCounts.get(contribution.id) || 0) + 1);
      }
    }
  }

  for (const { mod, stat, presence } of resolutions) {
    if (fixed(mod)) continue;
    if (!stat) continue;

    const isRune = mod.type === 'rune' || mod.label === 'rune' || String(stat.id).startsWith('rune.');
    const pseudoRule =
      usePseudoGrouping &&
      (game === 'poe2' || !isRune) &&
      !ee2Poe2IsNonPseudoStat(stat)
        ? pseudoFor(stat.text, game)
        : null;
    // GGG's plain life family only matches ordinary explicit life. A single
    // desecrated/crafted/fractured/implicit life roll therefore has to search
    // pseudo total Life to be compared with normal life items; multiple life
    // sources already aggregate below.
    const sourceSpecificLife =
      game === 'poe2' &&
      pseudoRule?.id === 'pseudo.pseudo_total_life' &&
      mod.type !== 'explicit';
    const alwaysAggregate =
      pseudoRule?.id === 'pseudo.pseudo_total_elemental_resistance' ||
      (pseudoRule?.id === 'pseudo.pseudo_total_chaos_resistance' &&
        /to (?:Fire|Cold|Lightning) and Chaos Resistances?$/i.test(stat.text)) ||
      (game === 'poe1' && pseudoRule?.id === 'pseudo.pseudo_total_chaos_resistance') ||
      sourceSpecificLife ||
      EE2_SINGLE_SOURCE_PSEUDO.has(pseudoRule?.id);
    const pseudoId =
      pseudoRule &&
      stats.byId.has(pseudoRule.id) &&
      (alwaysAggregate || (pseudoCounts.get(pseudoRule.id) || 0) > 1)
        ? pseudoRule.id
        : null;
    const usePseudo = Boolean(pseudoId);
    const factor = usePseudo ? pseudoRule.factor : 1;
    // PoE2 sums same-stat explicit mods on the trade site (pure + hybrid
    // increased Physical Damage, etc.); keep them in one group keyed by the
    // real stat id so one filter minimum describes the combined roll.
    const aggregateExplicit = canAggregateExplicitStat(mod, stat, {
      game,
      isRune,
      usePseudo,
      pseudoGrouping: usePseudoGrouping
    });
    const id = usePseudo ? pseudoId : aggregateExplicit ? stat.id : `${stat.id}#${explicitIndex++}`;

    let group = groups.get(id);
    if (!group) {
      group = {
        id: usePseudo ? pseudoId : stat.id,
        key: id,
        ...(Array.isArray(stat.alternatives) ? { orIds: [...stat.alternatives] } : {}),
        pseudo: usePseudo,
        aggregatedExplicit: aggregateExplicit,
        text: usePseudo ? stats.byId.get(pseudoId).text : stat.text,
        display: usePseudo || aggregateExplicit ? null : mod.display || mod.text,
        tier: usePseudo || aggregateExplicit ? null : mod.tier || null,
        mercenary: mod.mercenary || null,
        linkGroup: mod.linkGroup === undefined ? null : mod.linkGroup,
        rolls: [],
        bands: [],
        ee2SignedRolls: [],
        ee2SignedBands: [],
        parts: [],
        mods: []
      };
      groups.set(id, group);
    }

    // "Adds 4 to 73 Lightning Damage" is one stat whose trade value is the
    // average roll (this is how the site compares it), not the high number.
    const matchedRolls = tradeStatRolls(mod.text, stat.text);
    let values = matchedRolls.length
      ? matchedRolls
      : Array.isArray(mod.values)
        ? mod.values
        : [];
    if (!matchedRolls.length && game === 'poe2' && mod.bounds) {
      const inBand = values.filter(
        (value) => value >= mod.bounds.min && value <= mod.bounds.max
      );
      if (inBand.length) values = inBand;
    }
    const averageRoll = values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : 0;
    let roll = values.length
      ? game === 'poe2'
        ? averageRoll
        : Math.floor(averageRoll)
      : 0;
    const fixedMatcherValue =
      game === 'poe2'
        ? EE2_POE2_STAT_METADATA.fixedMatcherValuesByStat?.[
            String(stat.id || '').replace(/\|.*$/, '')
          ]?.[normalizeText(mod.text)]
        : undefined;
    if (fixedMatcherValue !== undefined) {
      roll = Number(fixedMatcherValue);
      if (roll === 0) group.presence = true;
      group.fixedMatcherValueApplied = true;
      const optionSuffix = /\|(\d+)$/.exec(String(stat.id || ''));
      if (
        optionSuffix &&
        Number(optionSuffix[1]) === roll &&
        ee2Poe2IsTradeOptionId(stat.id)
      ) {
        group.optionOnly = true;
      }
    }
    if (
      game === 'poe2' &&
      fixedMatcherValue === undefined &&
      Array.isArray(EE2_POE2_STAT_METADATA.staticWordings) &&
      EE2_POE2_STAT_METADATA.staticWordings.includes(normalizeLiteralText(mod.text))
    ) {
      group.staticPresenceOnly = true;
    }
    // A multi-element resistance counts once per element in the total.
    group.rolls.push(roll * factor);
    if (mod.bounds) group.bands.push({ min: mod.bounds.min * factor, max: mod.bounds.max * factor });
    if (game === 'poe2') {
      const sign = ee2Poe2ModWordingSign(mod, stat);
      group.ee2SignedRolls.push(roll * factor * sign);
      if (mod.bounds) {
        const statBaseId = String(stat.id || '').replace(/\|.*$/, '');
        let low;
        let high;
        if (sign < 0) {
          low = -mod.bounds.max;
          high = -mod.bounds.min;
        } else if (
          mod.signApplied === true &&
          roll < 0 &&
          mod.bounds.min >= 0
        ) {
          low = -mod.bounds.max;
          high = -mod.bounds.min;
        } else if (
          roll < 0 &&
          Array.isArray(EE2_POE2_STAT_METADATA.ambiguousNegationStatIds) &&
          EE2_POE2_STAT_METADATA.ambiguousNegationStatIds.includes(statBaseId)
        ) {
          // EE2 falls back to the positive matcher for these negative prints:
          // the printed negative value becomes the lower edge, not -max.
          low = Math.min(mod.bounds.min, roll);
          high = mod.bounds.max;
        } else {
          low = mod.bounds.min;
          high = mod.bounds.max;
        }
        group.ee2SignedBands.push({ min: low * factor, max: high * factor });
      } else {
        group.ee2SignedBands.push({ min: roll * factor * sign, max: roll * factor * sign });
      }
    }
    if (Array.isArray(mod.parts) && mod.parts.length) group.parts.push(...mod.parts);
    group.mods.push(mod);
    if (group.orIds) {
      const sameAlternatives = Array.isArray(stat.alternatives) &&
        stat.alternatives.length === group.orIds.length &&
        stat.alternatives.every((entry) => group.orIds.includes(entry));
      if (!sameAlternatives) group.orIds = null;
    }
    if (stat.id.startsWith('rune.')) group.rune = true;
    if (presence) group.presence = true;
    // A trade stat with no roll placeholder is a presence check even when the
    // clipboard prints a value (e.g. Ritual "of Prayers" prints 3 additional
    // times, while the trade stat says "an additional time").
    if (!/#/.test(String(stat.text || ''))) group.presence = true;
    if (stat.confidence === 'ocr-fuzzy') group.fuzzy = true;
  }

  if (usePseudoGrouping) {
    for (const { mod, stat } of resolutions) {
      if (!stat) continue;
      if (mod.type === 'rune' || mod.label === 'rune' || String(stat.id).startsWith('rune.')) continue;
      for (const contribution of ee2Poe2IsNonPseudoStat(stat)
        ? []
        : secondaryPseudoContributions(stat.text, game)) {
        let group = groups.get(contribution.id);
        if (!group) {
          if (!contribution.create) continue;
          const targetStat = stats.byId.get(contribution.id);
          if (!targetStat) continue;
          group = {
            id: contribution.id,
            key: contribution.id,
            pseudo: true,
            aggregatedExplicit: false,
            text: targetStat.text,
            display: null,
            tier: null,
            mercenary: null,
            linkGroup: null,
            rolls: [],
            bands: [],
            ee2SignedRolls: [],
            ee2SignedBands: [],
            parts: [],
            mods: []
          };
          groups.set(contribution.id, group);
        }
        const matchedRolls = tradeStatRolls(mod.text, stat.text);
        let values = matchedRolls.length
          ? matchedRolls
          : Array.isArray(mod.values)
            ? mod.values
            : [];
        if (!matchedRolls.length && game === 'poe2' && mod.bounds) {
          const inBand = values.filter(
            (value) => value >= mod.bounds.min && value <= mod.bounds.max
          );
          if (inBand.length) values = inBand;
        }
        const averageRoll = values.length
          ? values.reduce((sum, value) => sum + value, 0) / values.length
          : 0;
        const roll = values.length
          ? game === 'poe2'
            ? averageRoll
            : Math.floor(averageRoll)
          : 0;
        group.rolls.push(roll * contribution.factor);
        if (game === 'poe2') {
          const sign = ee2Poe2ModWordingSign(mod, stat);
          group.ee2SignedRolls.push(roll * contribution.factor * sign);
          if (mod.bounds) {
            const low = sign < 0 ? -mod.bounds.max : mod.bounds.min;
            const high = sign < 0 ? -mod.bounds.min : mod.bounds.max;
            group.ee2SignedBands.push({
              min: low * contribution.factor,
              max: high * contribution.factor
            });
          } else {
            group.ee2SignedBands.push({
              min: roll * contribution.factor * sign,
              max: roll * contribution.factor * sign
            });
          }
        }
        if (mod.bounds) {
          group.bands.push({
            min: mod.bounds.min * contribution.factor,
            max: mod.bounds.max * contribution.factor
          });
        }
        if (Array.isArray(mod.parts) && mod.parts.length) group.parts.push(...mod.parts);
        group.mods.push(mod);
      }
    }
  }

  const list = [...groups.values()];
  for (const group of list) {
    if (!group.rune) {
      group.rune = group.mods.some((mod) => mod.type === 'rune' || mod.label === 'rune');
    }
    // A printed explicit prefix/suffix can share its wording with a socketed
    // rune (for example "Allies in your Presence have ... Resistances" is an
    // Ox Idol rune line too). It is not socketed unless the group itself is a
    // rune, so never leak the matrix's rune name onto an ordinary explicit row.
    group.runeInfo = group.rune
      ? group.mods.map((mod) => mod.matrix?.rune).find(Boolean) || null
      : null;
    group.fractured = group.mods.length > 0 && group.mods.every((mod) => mod.type === 'fractured');
    group.implicitOnly = group.mods.length > 0 && group.mods.every((mod) => mod.type === 'implicit');
    group.choice = group.mods.some((mod) => Boolean(mod.unique?.choice));
    group.alwaysFixed = group.mods.length > 0 && group.mods.every((mod) => Boolean(mod.unique?.alwaysFixed));
    group.variable = group.mods.some((mod) => Boolean(mod.unique?.variable));
    const labels = [...new Set(group.mods.map((mod) => mod.label).filter(Boolean))];
    const types = new Set(group.mods.map((mod) => mod.type));
    const hasCrafted = group.mods.some(
      (mod) => mod.type === 'crafted' || mod.sourceType === 'crafted' || mod.label === 'crafted'
    );
    group.label = group.rune
      ? 'rune'
      : hasCrafted
        ? 'crafted'
        : labels.length === 1
          ? labels[0]
          : types.size === 1
            ? [...types][0]
            : null;
    // Trade stats use the "increased" form even for "reduced" modifiers. The
    // query needs a negative value range; the UI keeps the printed text.
    group.negated =
      group.mods.length > 0 &&
      group.mods.every((mod) => statPolarityOpposed(mod.text, group.text));
    const summedRoll = group.rolls.reduce((sum, value) => sum + value, 0);
    if (game === 'poe2') {
      const meta = ee2Poe2GroupMetadata(group);
      const hasDecimal = group.mods.some((mod) =>
        (mod.values || []).some(
          (value) => Number.isFinite(value) && Math.abs(value - Math.round(value)) > 1e-9
        )
      );
      group.dp = meta.dp || hasDecimal;
      group.roll = ee2RoundRoll(summedRoll, group.dp);
      const optionMatch = /\|(\d+)$/.exec(String(group.id || ''));
      if (
        optionMatch &&
        Number(group.roll) === Number(optionMatch[1]) &&
        ee2Poe2IsTradeOptionId(group.id)
      ) {
        group.optionOnly = true;
      }
    } else {
      group.roll = Math.round(summedRoll);
    }
    group.bounds =
      group.bands.length && group.bands.length === group.mods.length
        ? {
            min: group.bands.reduce((sum, band) => sum + band.min, 0),
            max: group.bands.reduce((sum, band) => sum + band.max, 0)
          }
        : null;
    if (game === 'poe2') {
      group.ee2RawSignedRoll = group.ee2SignedRolls.reduce(
        (sum, value) => sum + value,
        0
      );
      group.ee2SignedRoll = ee2RoundRoll(
        group.ee2RawSignedRoll,
        group.dp
      );
      group.ee2SignedBounds = group.ee2SignedBands.length
        ? {
            min: group.ee2SignedBands.reduce((sum, band) => sum + band.min, 0),
            max: group.ee2SignedBands.reduce((sum, band) => sum + band.max, 0)
          }
        : null;
      if (group.staticPresenceOnly && !group.optionOnly) {
        group.roll = 0;
        group.ee2SignedRoll = 0;
        group.ee2SignedBounds = null;
        group.bounds = null;
      }
      if (group.bounds && Number.isFinite(group.roll)) {
        group.bounds = {
          min: Math.min(group.bounds.min, group.roll),
          max: Math.max(group.bounds.max, group.roll)
        };
      }
      if (group.ee2SignedBounds && Number.isFinite(group.ee2SignedRoll)) {
        group.ee2SignedBounds = {
          min: Math.min(group.ee2SignedBounds.min, group.ee2SignedRoll),
          max: Math.max(group.ee2SignedBounds.max, group.ee2SignedRoll)
        };
      }
    }
    group.exactRoll = isExactLevelRollText(group.text);
    if (group.aggregatedExplicit) {
      if (group.mods.length > 1) {
        // A hybrid/pure pair is presented like a pseudo total but queries the
        // real explicit stat: PoE2's trade sums the contributing mods itself.
        group.pseudo = true;
        group.tier = null;
        group.display = aggregateExplicitDisplay(group);
      } else {
        const only = group.mods[0];
        group.display = only.display || only.text;
        group.tier = only.tier ?? null;
      }
    } else if (group.pseudo) {
      group.display = withValue(group.text, group.roll);
    }
  }
  if (usePseudoGrouping && stats.byId.has('pseudo.pseudo_total_all_elemental_resistances')) {
    // EE2's all-element pseudo is the minimum total after all-element sources:
    // all-resistance rolls count for every element, then the lowest individual
    // element total is added. Sources covering all three elements are kept out
    // of the per-element buckets so they are not counted twice.
    let allRoll = 0;
    const elementRoll = { fire: 0, cold: 0, lightning: 0 };
    for (const { mod, stat } of resolutions) {
      if (!stat || mod.type === 'rune' || mod.label === 'rune') continue;
      const text = String(stat.text || '');
      const isAll = /to (?:all (?:Elemental )?Resistances?|All Resistances?)$/i.test(text);
      const named = /to ((?:Fire|Cold|Lightning)(?:(?:,? and |, )?(?:Fire|Cold|Lightning))*) Resistances?$/i.exec(text);
      if (!isAll && !named) continue;
      const matched = tradeStatRolls(mod.text, stat.text);
      const values = matched.length
        ? matched
        : Array.isArray(mod.values)
          ? mod.values
          : [];
      const averageRoll = values.length
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : 0;
      const roll = values.length
        ? game === 'poe2'
          ? averageRoll
          : Math.floor(averageRoll)
        : 0;
      if (isAll) allRoll += roll;
      else {
        for (const match of named[1].matchAll(/Fire|Cold|Lightning/gi)) {
          elementRoll[match[0].toLowerCase()] += roll;
        }
      }
    }
    const total = allRoll + Math.min(elementRoll.fire, elementRoll.cold, elementRoll.lightning);
    if (total > 0) {
      const target = stats.byId.get('pseudo.pseudo_total_all_elemental_resistances');
      list.push({
        id: 'pseudo.pseudo_total_all_elemental_resistances',
        key: 'pseudo.pseudo_total_all_elemental_resistances',
        pseudo: true,
        text: target.text,
        display: withValue(target.text, total),
        tier: null,
        mercenary: null,
        linkGroup: null,
        rolls: [total],
        bands: [],
        parts: [],
        mods: [],
        roll: total,
        ee2SignedRoll: total,
        ee2SignedBounds: null,
        bounds: null
      });
    }
  }
  return list;
}

/**
 * Minimum accepted value for a filter row.
 * Ranged mods and pseudo totals start at most 5% below the item's own roll and
 * never below the band floor; user-driven widening uses the larger margins.
 */
function uniqueDefaultMin(roll, bounds, { corrupted = false } = {}) {
  if (!Number.isFinite(roll)) return null;
  // PoE2 0.5 corruption multiplies the existing unique roll by 78–122%, so a
  // corrupted roll can sit outside the printed normal range. Never clamp it
  // back into that range.
  if (corrupted) return roll < 0 ? Math.ceil(roll) : Math.max(1, Math.floor(roll));
  // Negative resistance/attribute rolls are not "at least 1". The trade stat is
  // stored as a signed number, so keep the sign and start at the item's roll.
  if (roll < 0) {
    const negative = Math.ceil(roll);
    if (!bounds || !Number.isFinite(bounds.min) || !Number.isFinite(bounds.max)) return negative;
    return Math.min(bounds.max, Math.max(bounds.min, negative));
  }
  if (!bounds || !Number.isFinite(bounds.min) || !Number.isFinite(bounds.max) || bounds.max <= bounds.min) {
    return Math.max(1, Math.floor(roll));
  }
  // A unique roll is inside its fixed range; PoE 1 has no Vaal-style roll
  // outside that range. Start near the item value but never below the modifier
  // minimum or above its maximum.
  const candidate = Math.max(1, Math.floor(roll * 0.97));
  return Math.min(bounds.max, Math.max(bounds.min, candidate));
}

/**
 * Smart default maximum for a corrupted unique roll (PoE2 Vaal).
 *
 * Corruption rerolls a unique value within 78–122% of its printed roll, so a
 * corrupted copy can sit above the original band but never above 122% of the
 * band maximum (nor above its own printed value). A roll still inside the
 * printed band caps at the band maximum; a roll above the band allows up to
 * the largest corrupted roll a max-band copy could have reached. Without a
 * finite normal band there is no honest cap, so the max stays empty.
 *
 * Returns the cap, or null when the max should stay empty/invalid.
 */
function corruptedUniqueDefaultMax(roll, normalBounds) {
  const value = Number(roll);
  const rawBandMax = normalBounds ? normalBounds.max : null;
  const bandMax =
    rawBandMax === null || rawBandMax === undefined || rawBandMax === ''
      ? null
      : Number(rawBandMax);
  if (!Number.isFinite(value) || value === 0 || !Number.isFinite(bandMax)) return null;
  let max;
  if (value <= bandMax) {
    max = bandMax;
  } else {
    // 1.22 is the top of the corruption reroll band. The epsilon stops float
    // noise (e.g. 100 * 1.22) from turning a 122 cap into 123.
    max = Math.max(value, Math.ceil(bandMax * 1.22 - 1e-9));
  }
  // Signed rolls: the comparison above is numeric, so a negative roll either
  // caps at the band maximum or keeps itself, and min <= max holds. Anything
  // else is invalid and must not emit a bad range.
  if (!Number.isFinite(max) || max < value) return null;
  return max;
}

/**
 * +Level to gems/skills is binary in the market: +2 and +3 are different
 * products, so those rows default their minimum to the printed level and are
 * never softened by the usual 90% margin or by widening (the user can still
 * edit either bound). Only match stats where the level itself is the roll (#): fixed
 * "chance to Trigger Level 20 …" text or non-skill level stats do not qualify.
 */
function isExactLevelRollText(text) {
  const value = String(text || '');
  if (!value) return false;
  if (/\bbelow level\s+#/i.test(value) || /\bJobs for Heists\b/i.test(value)) return false;
  return (
    /(?:\+\s*)?#\s+to Level\b/i.test(value) ||
    /\bLevel\s+#/i.test(value) ||
    /\bto Level of\b/i.test(value)
  );
}

function exactLevelRoll(group) {
  if (!group) return null;
  const matches = group.exactRoll === true || isExactLevelRollText(group.text || '');
  if (!matches) return null;
  if (!Number.isFinite(group.roll) || group.roll === 0) return null;
  return Math.round(group.roll);
}

/**
 * True for every printed or official Charm Slot grant: "+2 Charm Slots",
 * "Has +2 Charm Slots", "2 Charm Slot", "Has # Charm Slot" and the
 * "(Global)" trade template. Other stats that merely mention charms do not
 * match. Ranges are tolerated so both parsed and raw clipboard text work.
 */
function isCharmSlotText(text) {
  // Remove printed roll ranges before normalizeText strips the minus sign
  // out of "(1-3)" (which would leave "(##)" and hide the wording).
  const raw = String(text || '')
    .replace(/\(\s*-?\d+(?:\.\d+)?\s*[-\u2013]\s*-?\d+(?:\.\d+)?\s*\)/g, '#')
    .replace(/\(\s*-?\d+(?:\.\d+)?\s*\)/g, '');
  const normalized = normalizeText(raw)
    .replace(/^(?:has|grants?)\s+/, '')
    .replace(/\s*\(global\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return /^#\s+charm\s+slots?$/.test(normalized);
}

function isCharmSlotGroup(group) {
  if (!group) return false;
  if (isCharmSlotText(group.text)) return true;
  return (Array.isArray(group.mods) ? group.mods : []).some((mod) =>
    isCharmSlotText(mod?.text)
  );
}

/**
 * Charm Slots are exact price buckets, not a variable roll: +2 and +3 are
 * different items even when the mod's roll band is 1-3. This is consumed by
 * filter values, widening, unique fallback and complexity reduction so the
 * row can never become optional or range-widened.
 */
function charmSlotExactRoll(group) {
  if (!isCharmSlotGroup(group)) return null;
  const roll = Number(group.roll);
  return Number.isFinite(roll) ? roll : null;
}

function isExactPinnedGroup(group) {
  return isUnrevealedCountGroup(group) || charmSlotExactRoll(group) !== null || exactLevelRoll(group) !== null;
}

function withCharmSlotDefaults(ids, grouped) {
  const charmIds = (Array.isArray(grouped) ? grouped : [])
    .filter(isCharmSlotGroup)
    .map(groupKey);
  if (!charmIds.length) return ids;
  return [...new Set([...ids, ...charmIds])];
}

/**
 * Canonical official stat id for a PoE2 Charm Slot modifier. Preserve the
 * source family when the trade table has one (implicit, rune, fractured
 * global); crafted/desecrated and other explicit-like sources use the
 * official explicit "Has # Charm Slot" or global template. Layout-provided
 * stat ids are handled before this fallback in resolveModEntry.
 */
function poe2CharmSlotTarget(mod, item = {}) {
  if (!isCharmSlotText(mod?.text)) return null;
  const type = String(mod.type || 'explicit');
  if (type === 'implicit') {
    return { id: 'implicit.stat_1416292992', text: 'Has # Charm Slot', type: 'implicit' };
  }
  if (type === 'rune') {
    return { id: 'rune.stat_554899692', text: '# Charm Slot (Global)', type: 'rune' };
  }
  if (type === 'enchant') return null;
  const hasWording = /^\s*(?:has|grants?)\b/i.test(String(mod.text || ''));
  if (type === 'fractured' && !hasWording) {
    return { id: 'fractured.stat_554899692', text: '# Charm Slot (Global)', type: 'fractured' };
  }
  if (hasWording) {
    const belt = /^belts?$/i.test(String(item.itemClass || '').trim());
    return belt
      ? { id: 'explicit.stat_2582079000', text: 'Has # Charm Slot', type: 'explicit' }
      : { id: 'explicit.stat_1416292992', text: 'Has # Charm Slot', type: 'explicit' };
  }
  return { id: 'explicit.stat_554899692', text: '# Charm Slot (Global)', type: 'explicit' };
}

/**
 * A Tier-1 (or better) explicit roll is a distinct price bucket even when the
 * printed value sits at the low end of its range. Use that exact printed value
 * as the default minimum, never the usual 2%/10%/5% headroom.
 */
function tierOneExactRoll(group, item = {}) {
  if (!group || group.pseudo || group.rune) return null;
  const kind = String(group.label || group.type || '').toLowerCase();
  if (/rune|bonded|soulcore|augment|perfect/.test(kind)) return null;
  const tiers = [];
  if (
    group.tier !== null &&
    group.tier !== undefined &&
    group.tier !== '' &&
    Number.isFinite(Number(group.tier))
  ) {
    tiers.push(Number(group.tier));
  }
  for (const mod of group.mods || []) {
    if (
      mod?.tier !== null &&
      mod?.tier !== undefined &&
      mod?.tier !== '' &&
      Number.isFinite(Number(mod.tier))
    ) {
      tiers.push(Number(mod.tier));
    }
  }
  if (!tiers.length || Math.min(...tiers) > 1) return null;
  const roll = Number(group.roll);
  if (!Number.isFinite(roll) || roll === 0) return null;
  return roll;
}

/**
 * A roll within 10% of its band maximum is a high roll. Price those from the
 * exact printed value instead of applying the normal headroom; this applies to
 * T1-or-better rolls on rare/magic/normal items, and unique rolls (which have no
 * affix tiers, so they count as T1). Pseudo totals, rune rows and stun rows keep
 * their existing behavior.
 */
function highRollExactRoll(group, item = {}) {
  if (!group || group.pseudo || group.rune) return null;
  // APT applies a 10% roll/range-width default to PoE1 and only pins an exact
  // value for a perfect unique roll. Its high-roll exact shortcut is not used.
  if (item?.game === 'poe1') return null;
  // EE2's exact preset computes non-unique PoE2 floors with its 2% search
  // range instead of pinning Tier-1 high rolls to the exact print.
  if (item?.game === 'poe2') return null;
  const kind = String(group.label || group.type || '').toLowerCase();
  if (/rune|bonded|soulcore|augment|perfect/.test(kind)) return null;
  if (/\bstun\b/i.test(String(group.text || group.display || ''))) return null;
  const unique = String(item?.rarity || '').toLowerCase() === 'unique';
  if (!unique) {
    const tier =
      group.tier === null || group.tier === undefined || group.tier === ''
        ? NaN
        : Number(group.tier);
    if (!Number.isFinite(tier) || tier > 1) return null;
  }
  const bounds = group.bounds;
  if (!bounds) return null;
  const roll = Number(group.roll);
  const min = Number(bounds.min);
  const max = Number(bounds.max);
  if (
    !Number.isFinite(roll) ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    max <= min ||
    roll < max - Math.max(0.5, Math.abs(max) * 0.1)
  ) {
    return null;
  }
  return Math.round(roll);
}

/**
 * Exact trade-API threshold for one canonical signed value, using EE2's
 * `better` direction and `trade.inverted` flag. Positive-improvement stats
 * constrain min; reverse/lower-is-better stats constrain max; inverted trade
 * stats flip the sign and side exactly as ee2Poe2DefaultApiRange does.
 * Direction is stat-wide: ordinary rolls, Tier-1 exact overrides and unique
 * high-roll overrides all use the same EE2 better/inverted metadata.
 */
function ee2Poe2ExactThresholdAt(group, value) {
  const meta = ee2Poe2GroupMetadata(group);
  let min = null;
  let max = null;
  if (meta.better === -1) max = value;
  else if (meta.better === 1) min = value;
  else { min = value; max = value; }
  if (meta.inverted) {
    const signedMin = max == null ? null : -max;
    const signedMax = min == null ? null : -min;
    min = signedMin;
    max = signedMax;
  }
  // A negated wording ("reduced" printed against GGG's "increased" stat) is
  // stored internally as a positive magnitude; buildQuery performs the final
  // negation to the API's signed value. Exact-threshold paths above work in
  // negative trade-stat space, so convert once here. Without this a roll such
  // as Breath of the Mountains' 11% reduced Charges per use became max:-11
  // internally and buildQuery flipped it again into min:+11 (no listings).
  if (group.negated) {
    return {
      min: max == null ? null : -max,
      max: min == null ? null : -min
    };
  }
  return { min, max };
}

/**
 * PoE2 unique high roll, checked in EE2's signed/better space. For normal
 * positive rolls the value must be within 10% of the upper bound. For
 * NegativeRoll stats the lower bound is the good end, so the mirror check is
 * used on the signed value. Inverted reverse rolls are then sign-flipped by
 * ee2Poe2ExactThresholdAt (max on the signed side becomes min on trade API).
 */
function uniqueHighRollExactValue(group, item = {}) {
  if (!group || group.pseudo || group.rune) return null;
  if (item?.game !== 'poe2' || String(item?.rarity || '').toLowerCase() !== 'unique') return null;
  const kind = String(group.label || group.type || '').toLowerCase();
  if (/rune|bonded|soulcore|augment|perfect/.test(kind)) return null;
  const meta = ee2Poe2GroupMetadata(group);
  if (meta.better === 0) return null;
  const signed = ee2Poe2SignedGroupRoll(group);
  const bounds = signed?.bounds;
  const value = Number(signed?.value);
  if (!bounds || !Number.isFinite(value)) return null;
  const min = Number(bounds.min);
  const max = Number(bounds.max);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return null;
  if (meta.better === 1) {
    const cutoff = max - Math.max(0.5, Math.abs(max) * 0.1);
    return value >= cutoff - 1e-9 ? value : null;
  }
  const cutoff = min + Math.max(0.5, Math.abs(min) * 0.1);
  return value <= cutoff + 1e-9 ? value : null;
}

/**
 * Every numeric unique modifier is a distinct roll worth matching. Return its
 * unrounded canonical signed value so the default search starts at the item's
 * actual value (the raw sum keeps the printed decimals that display rounding
 * would otherwise lose). Non-unique rows keep their previous defaults.
 */
function uniqueExactRollValue(group, item = {}) {
  if (!group || group.optionOnly || group.presence) return null;
  if (
    item?.game !== 'poe2' ||
    String(item?.rarity || '').toLowerCase() !== 'unique'
  ) {
    return null;
  }
  const roll = Number(group.roll);
  if (!Number.isFinite(roll) || roll === 0) return null;
  const raw = Number(group.ee2RawSignedRoll);
  const signed = Number.isFinite(raw) ? raw : Number(ee2Poe2SignedGroupRoll(group)?.value);
  if (!Number.isFinite(signed) || signed === 0) return null;
  return Math.round(signed * 1e6) / 1e6;
}

/** Ordinary rare gear in either game: every numeric stat uses a 5% roll default. */
function rareGearUsesFivePercent(item = {}) {
  if (String(item?.rarity || '').toLowerCase() !== 'rare') return false;
  const game = item?.game === 'poe1' ? 'poe1' : 'poe2';
  // Synthetic unit rows without a class still exercise the ordinary rare
  // arithmetic. Real clipboard items use the positive equipment allow-list.
  if (!item?.itemClass) return true;
  if (item?.itemClass && isEndgameClass(item.itemClass, game)) return false;
  const category = categoryFor(item.itemClass, item.visceraSlot, game) || '';
  return (
    /^(?:weapon\.|armour\.|accessory\.|jewel(?:\.|$)|flask(?:\.|$)|tincture(?:\.|$))/.test(category) ||
    /^(?:charms?|jewels?|flasks?|tinctures?)$/i.test(String(item.itemClass).trim())
  );
}

/**
 * Default minimum for a non-T1 numeric rare roll: floor(roll * 0.95) at the
 * stat's normal displayed precision. PoE2 uses the existing sign/better/
 * inverted metadata so reverse rolls constrain the correct API bound; rare
 * defaults are deliberately relative to the roll itself (not the band width)
 * and are not clamped up to the affix tier floor.
 */
function rareFivePercentDefault(group, item = {}) {
  if (item?.game === 'poe2') {
    const range = ee2Poe2DefaultApiRange(group, item, { percentOverride: 5, clampBounds: false, relative: true });
    const value = group.negated
      ? range.max == null ? null : -range.max
      : range.min == null ? null : range.min;
    if (value != null) return Math.round(value * 1e6) / 1e6;
  }
  const roll = Number(group.roll);
  if (!Number.isFinite(roll) || roll === 0) return null;
  const dp = group.dp ?? (item?.game === 'poe2' ? ee2Poe2GroupMetadata(group).dp : false);
  const scale = 10 ** ee2DecimalPlaces(roll, dp);
  return Math.floor((roll * 0.95 + Number.EPSILON) * scale) / scale;
}

function groupMin(group, item, mins, margin, rangeMin) {
  if (!group) return null;
  if (isUnrevealedCountGroup(group)) {
    const override = mins && mins[groupKey(group)];
    return Number.isFinite(override) ? Math.max(0, Math.round(override)) : Number(group.roll) || 0;
  }
  const charmSlot = charmSlotExactRoll(group);
  if (charmSlot !== null) return charmSlot;
  if (group.text && !/#/.test(String(group.text)) && !(item?.game === 'poe2' && (group.roll || group.bounds))) return null;
  if (group.optionOnly) return null;
  const override = mins && mins[groupKey(group)];
  if (Number.isFinite(override)) {
    // A negative unique roll cannot be "at least 0". An empty number input
    // serializes as 0; treat that as "use the item's negative roll" instead of
    // silently turning -14% cold resistance into a 0 minimum.
    if (group.roll < 0 && override === 0) {
      return uniqueDefaultMin(group.roll, group.bounds, { corrupted: group.corrupted });
    }
    return Math.round(override);
  }

  // Rare gear: every numeric row starts 5% below its actual roll (rounded
  // down), except Tier-1 rolls which still take the exact-value branch below.
  // This is the untouched default only; user Relax/widen steps keep their old
  // margins/direction handling. Fixed/presence rows have no numeric value.
  if (
    rareGearUsesFivePercent(item) &&
    margin >= 0.95 &&
    !rangeMin &&
    tierOneExactRoll(group, item) === null &&
    ((Number.isFinite(Number(group.roll)) && Number(group.roll) !== 0) || group.bounds)
  ) {
    const value = rareFivePercentDefault(group, item);
    if (value !== null) return value;
  }

  // T1 and unique +Level rolls default to the printed level and keep that
  // value through widening/fallbacks and Relax. A lower-tier rare level row
  // takes the shared 5% default above instead. Both inputs stay editable, so
  // a finite user minimum (including a lower one) always wins above.
  const exact = exactLevelRoll(group);
  if (
    exact !== null &&
    !(rareGearUsesFivePercent(item) && tierOneExactRoll(group, item) === null)
  ) return exact;

  // PoE2 uniques: every numeric stat is its own price bucket. Start at the
  // item's exact roll using EE2's better/inverted direction. This replaces the
  // old curated high-roll-only default; users can still edit or untick rows.
  const uniqueExact = uniqueExactRollValue(group, item);
  if (uniqueExact !== null) {
    return ee2Poe2ExactThresholdAt(group, uniqueExact).min;
  }

  // T1 (and better) rolls use the exact printed roll for the default search.
  // PoE2 first converts to its canonical signed roll and EE2 better direction,
  // so reverse/inverted rolls constrain max instead of getting a bogus min.
  const tierOneExact = tierOneExactRoll(group, item);
  if (tierOneExact !== null) {
    if (item?.game === 'poe2') {
      return ee2Poe2ExactThresholdAt(group, ee2Poe2SignedGroupRoll(group).value).min;
    }
    return tierOneExact;
  }

  // Unique rolls in the top 10% use their exact printed value too. Reverse
  // rolls land on max-only; user-entered values still won at the top above.
  if (item?.game === 'poe2') {
    const uniqueHigh = uniqueHighRollExactValue(group, item);
    if (uniqueHigh !== null) return ee2Poe2ExactThresholdAt(group, uniqueHigh).min;
  }

  // PoE2's active preset is EE2's pseudo preset (10%) or its exact preset
  // (2%; 0% on Tablets/Relics; 10% on Maps). The range uses the row's `better`
  // direction and original trade sign and is clamped to the parsed bounds.
  if (item?.game === 'poe2' && !rangeMin && margin >= 0.95) {
    const range = ee2Poe2DefaultApiRange(group, item);
    const value = group.negated
      ? range.max == null ? null : -range.max
      : range.min == null ? null : range.min;
    return value == null ? null : Math.round(value * 1e6) / 1e6;
  }

  // High rolls are priced from the exact printed roll, never the 5%/3%
  // headroom. This also survives widen steps; the user can still edit min.
  const highRoll = highRollExactRoll(group, item);
  if (highRoll !== null) return highRoll;
  // APT's default PoE1 range is 10% (searchStatRange). Its unique formula uses
  // 10% of the range width; non-unique rows use 10% of the roll value.
  const aptPoe1 = item?.game === 'poe1' && !rangeMin && margin >= 0.95;
  const ee2Poe2 =
    item?.game === 'poe2' &&
    item?.rarity !== 'unique' &&
    !/relic|tablet/i.test(String(item?.itemClass || ''));

  // Numberless mods (e.g. "Increases and Reductions to your Evasion Rating …")
  // are presence filters: no threshold at all.
  if (!group.roll && !group.bounds) return null;
  // EE2's active pseudo preset applies the configured 10% range to pseudo
  // rows before unique-specific range-width handling.
  if (group.pseudo && item?.game === 'poe2') {
    return Math.max(1, Math.floor(group.roll - Math.abs(group.roll) * 0.1));
  }

  // Unique rolls are fixed per item. Start at the item's own value, not the
  // tier's floor; the widen step can deliberately fall back to the band.
  if (item.rarity === 'unique') {
    if (rangeMin && group.bounds) return Math.floor(group.bounds.min);
    if (
      aptPoe1 &&
      group.bounds &&
      Number.isFinite(Number(group.bounds.min)) &&
      Number.isFinite(Number(group.bounds.max))
    ) {
      const low = Number(group.bounds.min);
      const high = Number(group.bounds.max);
      if (group.roll >= high) return Math.round(group.roll);
      return Math.min(high, Math.max(Math.floor(low), Math.floor(group.roll - (high - low) * 0.1)));
    }
    if (
      item.game === 'poe2' &&
      !group.corrupted &&
      group.bounds &&
      Number.isFinite(Number(group.bounds.min)) &&
      Number.isFinite(Number(group.bounds.max))
    ) {
      const low = Number(group.bounds.min);
      const high = Number(group.bounds.max);
      if (group.roll >= high) return Math.round(group.roll);
      return Math.min(high, Math.max(Math.floor(low), Math.floor(group.roll - (high - low) * 0.1)));
    }
    return uniqueDefaultMin(group.roll, group.bounds, { corrupted: group.corrupted });
  }

  // Default: never start more than 5% below the item's own roll, and never
  // below the tier's floor. Searching far into the tier or lower tiers is an
  // explicit widen action, not the default.
  if (group.bounds) {
    if (rangeMin) return Math.floor(group.bounds.min);
    const floor = Math.floor(group.bounds.min);
    if (aptPoe1) {
      return Math.max(floor, Math.floor(group.roll - Math.abs(group.roll) * 0.1));
    }
    if (ee2Poe2) {
      return Math.max(floor, Math.floor(group.roll - Math.abs(group.roll) * 0.02));
    }
    if (group.roll < 0) return Math.max(floor, Math.floor(group.roll * 0.95));
    return Math.max(floor, Math.ceil(group.roll * 0.95));
  }
  if (rangeMin) return null;

  if (group.pseudo) {
    if (aptPoe1 || item?.game === 'poe2') {
      return Math.max(1, Math.floor(group.roll - Math.abs(group.roll) * 0.1));
    }
    if (group.roll < 0) return Math.floor(group.roll * 0.95);
    return Math.max(1, Math.ceil(group.roll * 0.95));
  }
  // Negative rolls (e.g. "-1 Prefix Modifier allowed", negative resistances)
  // must search at/below the printed value, not clamp up to a positive 1.
  if (group.roll < 0) return Math.floor(group.roll * margin);
  // The default margin is 5%; larger user-driven widen steps keep their old
  // rounding (floor) so widening still opens the market noticeably.
  if (aptPoe1) return Math.max(1, Math.floor(group.roll - Math.abs(group.roll) * 0.1));
  if (ee2Poe2) return Math.max(1, Math.floor(group.roll - Math.abs(group.roll) * 0.02));
  if (margin >= 0.95) return Math.max(1, Math.ceil(group.roll * margin));
  return Math.max(1, Math.floor(group.roll * margin));
}

/**
 * Accepted maximum for a filter row.
 * - A user-typed maximum always wins.
 * - +Level rolls are min-only: no automatic maximum is ever written.
 * - Corrupted unique rolls get a smart cap from their original printed band
 *   (see corruptedUniqueDefaultMax); every other row stays open-ended.
 */
function groupMax(group, maxs = {}, item = {}, { rangeMin = false } = {}) {
  if (!group) return null;
  if (isUnrevealedCountGroup(group)) {
    const override = maxs && maxs[groupKey(group)];
    return Number.isFinite(override) ? Math.max(0, Math.round(override)) : Number(group.roll) || null;
  }
  const charmSlot = charmSlotExactRoll(group);
  if (charmSlot !== null) return charmSlot;
  if (group.text && !/#/.test(String(group.text)) && !(item?.game === 'poe2' && (group.roll || group.bounds))) return null;
  if (group.optionOnly) return null;
  const key = groupKey(group);
  if (maxs && Object.prototype.hasOwnProperty.call(maxs, key)) {
    return Number.isFinite(maxs[key]) ? Math.round(maxs[key]) : null;
  }
  if (item?.game === 'poe2') {
    const exactLevel = exactLevelRoll(group);
    if (exactLevel !== null) return null;
    const uniqueExact = uniqueExactRollValue(group, item);
    if (uniqueExact !== null) {
      return ee2Poe2ExactThresholdAt(group, uniqueExact).max;
    }
    const tierOneExact = tierOneExactRoll(group, item);
    if (tierOneExact !== null) {
      return ee2Poe2ExactThresholdAt(group, ee2Poe2SignedGroupRoll(group).value).max;
    }
    const uniqueHigh = uniqueHighRollExactValue(group, item);
    if (uniqueHigh !== null) return ee2Poe2ExactThresholdAt(group, uniqueHigh).max;
  }
  if (item?.game === 'poe2' && !rangeMin) {
    const range = ee2Poe2DefaultApiRange(group, item);
    const value = group.negated
      ? range.min == null ? null : -range.min
      : range.max == null ? null : range.max;
    return value == null ? null : Math.round(value * 1e6) / 1e6;
  }
  if (exactLevelRoll(group) !== null) return null;
  if (!group.corrupted || group.presence) return null;
  if (group.roll < 0) return null;
  return corruptedUniqueDefaultMax(group.roll, group.normalBounds);
}

/**
 * Search widening, user-driven: full rolls → affix band minimums → drop the
 * least significant mods → base/category market.
 */
function widenSteps(item, active) {
  const exact = active.filter((group) => isExactPinnedGroup(group));
  const others = active.filter((group) => !isExactPinnedGroup(group));
  const keep = (count) => {
  const ids = new Set(others.slice(0, count).map(groupKey));
  return active.filter((group) => isExactPinnedGroup(group) || ids.has(groupKey(group)));
  };
  const ranged = active.some((group) => group.bounds);
  // First (default) pass: at most 5% below the item's rolls. Later steps are
  // user-driven widening and can use the wider margins.
  const steps = [{ margin: 0.95, mods: active, rangeMin: false }];
  if (!others.length) return steps;

  if (ranged) {
    steps.push({ margin: 0.9, mods: active, rangeMin: true });
    if (exact.length) {
      // +Level rolls stay in every step; only other mods may be dropped.
      if (others.length) {
        if (others.length > 2) steps.push({ margin: 0.9, mods: keep(others.length - 1), rangeMin: true });
        if (others.length > 3) steps.push({ margin: 0.9, mods: keep(others.length - 2), rangeMin: true });
        steps.push({ margin: 0.9, mods: keep(0), rangeMin: true });
      }
      return steps;
    }
    if (active.length > 2) steps.push({ margin: 0.9, mods: active.slice(0, -1), rangeMin: true });
    if (active.length > 3) steps.push({ margin: 0.9, mods: active.slice(0, -2), rangeMin: true });
    steps.push({ margin: 0.9, mods: [], rangeMin: true, baseOnly: true });
    return steps;
  }

  if (item.rarity !== 'unique' && active.length) {
    steps.push({ margin: 0.7, mods: active, rangeMin: false });
    if (exact.length) {
      if (others.length) {
        if (others.length > 1) steps.push({ margin: 0.7, mods: keep(others.length - 1), rangeMin: false });
        if (others.length > 2) steps.push({ margin: 0.7, mods: keep(others.length - 2), rangeMin: false });
        steps.push({ margin: 0.7, mods: keep(0), rangeMin: false });
      }
      return steps;
    }
    if (active.length > 2) steps.push({ margin: 0.7, mods: active.slice(0, -1), rangeMin: false });
  }
  // Two numberless Enhancement allocations (e.g. Twisted Amulet): once the
  // exact pair is exhausted, widen by keeping one allocation, then base-only.
  const allocationGroups = active.filter(
    (group) =>
      (group.mods || []).some((mod) => mod.type === 'enchant') &&
      /^Allocates\b/i.test(String(group.text || ''))
  );
  if (item.rarity !== 'unique' && allocationGroups.length > 1) {
    for (const group of allocationGroups) {
      steps.push({
        margin: 0.9,
        mods: active.filter((entry) => entry === group || !allocationGroups.includes(entry)),
        rangeMin: false,
        enchantRelaxed: true
      });
    }
    steps.push({
      margin: 0.9,
      mods: active.filter((entry) => !allocationGroups.includes(entry)),
      rangeMin: false,
      baseOnly: true,
      enchantRelaxed: true
    });
  }
  return steps;
}

/**
 * Drop search specs for GGG's "too complex" fallback while keeping exact
 * +level specs in the query. Returns null when nothing more can be dropped.
 */
function shrinkSpecsForComplexity(specs) {
  const list = Array.isArray(specs) ? specs : [];
  const exact = list.filter((spec) => spec.exact === true);
  const rest = list.filter((spec) => spec.exact !== true);
  if (!rest.length) return null;
  let keepCount = Math.max(1, Math.ceil(rest.length / 2));
  if (exact.length && rest.length === 1) keepCount = 0;
  if (exact.length && keepCount >= rest.length) keepCount = rest.length - 1;
  if (keepCount >= rest.length) return null;
  const kept = new Set([...exact, ...rest.slice(0, keepCount)]);
  return list.filter((spec) => kept.has(spec));
}

/**
 * Filter-drop ladder for a unique whose full stat query has no listings.
 * The first fallback keeps every presence/numberless line and every stable
 * numeric roll, only dropping random choice-pool rolls and relaxing rolls to
 * their affix bands. The second drops numeric rolls entirely (presence-only)
 * or, for uniques without presence lines, falls back to the name/base market.
 * At most two fallback searches are issued.
 */
function uniqueRelaxationGroups(groups) {
  const isPresence = (group) => Boolean(group.presence) || (!group.roll && !group.bounds);
  const exact = groups.filter((group) => isExactPinnedGroup(group));
  const presence = groups.filter(isPresence);
  const numeric = groups.filter((group) => !isPresence(group));
  if (!numeric.length) return [];
  const choiceNumeric = numeric.filter((group) => Boolean(group.choice));
  const stableNumeric = numeric.filter((group) => !group.choice);
  const candidates = [];
  const seen = new Set();
  const add = (list) => {
    // Exact +level rolls are never dropped or relaxed to presence-only.
  const ids = new Set([...list, ...exact].map(groupKey));
  // Preserve the item's original reading order in the query.
  const ordered = groups.filter((group) => ids.has(groupKey(group)));
  const key = ordered.map(groupKey).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(ordered);
  };
  if (presence.length) {
    // Keep all presence/choice-pool lines; keep always-present rolls; drop
    // choice-pool numeric lines (they can totally change between copies).
    add([...presence, ...stableNumeric]);
    add(presence);
  } else if (choiceNumeric.length) {
    // Numeric-choice unique: relax bands while keeping the choices; if that
    // fails, keep only the stable rolls.
    add(numeric);
    add(stableNumeric.length ? stableNumeric : []);
  } else {
    // No choice/pool metadata: relax rolls first, then try keeping as many
    // stats as possible by dropping ONE stat before ever falling back to a
    // zero-stat name/base market. Some unique mod combinations simply have no
    // current matching copy; dropping everything hides that they still share
    // most of the item's price-defining stats.
    add(numeric);
    for (const drop of numeric) {
      if (exact.includes(drop)) continue;
      add(numeric.filter((group) => group !== drop));
    }
    if (numeric.length > 3) {
      for (let first = 0; first < numeric.length; first += 1) {
        for (let second = first + 1; second < numeric.length; second += 1) {
          const pair = [numeric[first], numeric[second]];
          if (pair.some((group) => exact.includes(group))) continue;
          add(numeric.filter((group) => !pair.includes(group)));
        }
      }
    }
    add([]);
  }
  return candidates;
}

/**
 * Corrupted market defaults:
 *  - corrupted uniques and gems: corrupted copies only;
 *  - corrupted rares/magic/normal gear, jewels, maps: do not force corrupted
 *    (the user can still filter, and corrupt implicits are checked as stats);
 *  - uncorrupted items: no forced state.
 */
function defaultCorruptedOnly(item) {
  if (item?.game === 'poe2') return false;
  // Pale's corrupted variants do not add or change the affinity rolls that set
  // its value. Include both states by default so the search reflects the rolls
  // the buyer wants; the user can still tick "non-corrupted" explicitly.
  if (normalizeUniqueNameKey(item?.name) === 'pale sovereigns demand') return false;
  const rarity = String(item?.rarity || '').toLowerCase();
  return (rarity === 'unique' || rarity === 'gem') && Boolean(item?.corrupted || item?.twiceCorrupted);
}

/**
 * The clipboard's base line can carry prefixes ("Synthesised Amethyst Ring");
 * unique/base lookups and the trade type need the underlying base name.
 */
function cleanBaseForLookup(text) {
  return String(text || '')
    .replace(/^(?:Synthesised|Fractured|Superior|Exceptional|Split|Mirrored)\s+/i, '')
    .trim();
}

/**
 * Twice Corrupted is only required when every corruption implicit is ticked.
 * Ticking one corruption outcome must not force double-corrupted copies only.
 */
function twiceCorruptedQueryFlag(item, corruptionGroups, enabledIds) {
  if (!item?.twiceCorrupted || !Array.isArray(corruptionGroups) || !corruptionGroups.length) return false;
  const enabled = new Set(enabledIds || []);
  return corruptionGroups.every((group) => enabled.has(groupKey(group)));
}

/**
 * Same rule, evaluated against the specs a fallback search will actually send.
 * A fallback that drops one corruption implicit must stop forcing
 * twice_corrupted=true, or it recreates the "corrupted mod + double corrupt"
 * mismatch the 0.98.1 corruption fix removed.
 */
function twiceCorruptedForSpecs(item, corruptionGroups, specs) {
  return twiceCorruptedQueryFlag(
    item,
    corruptionGroups,
    (specs || []).map((spec) => spec.key || spec.id)
  );
}

/**
 * Describe which ticked rows were not applied in a widened search, without
 * changing the user's ticks. Used by the UI to explain "stats relaxed" instead
 * of silently unchecking the user's choices.
 */
function filterRelaxationInfo(
  filters,
  appliedIds,
  {
    uniqueStatsRelaxed = false,
    enchantRelaxed = false,
    reducedFrom = null,
    mapRelaxed = false,
    mapRollsRelaxed = false
  } = {}
) {
  const widened = Boolean(
    uniqueStatsRelaxed || enchantRelaxed || reducedFrom || mapRelaxed || mapRollsRelaxed
  );
  const applied = appliedIds instanceof Set ? appliedIds : new Set(appliedIds || []);
  const enabled = (filters || []).filter((filter) => filter.enabled);
  const filterKeyOf = (filter) => filter.key || filter.id;
  return {
    appliedCount: enabled.filter((filter) => applied.has(filterKeyOf(filter))).length,
    relaxedFilters: widened
      ? enabled
          .filter((filter) => !applied.has(filterKeyOf(filter)))
          .map((filter) => ({
            id: filterKeyOf(filter),
            text: filter.display || filter.text || filter.id
          }))
      : []
  };
}

/**
 * Reflect the specs that actually ran back onto the visible filter rows.
 *
 * A presence-only unique fallback has no minimum for a numbered row. In that
 * case keep the item's own (possibly corrupted) value in the editable box
 * instead of blanking it, so the user can edit, e.g., +119(100) Spirit and
 * press Search again. Corrupted unique rolls must never be clamped.
 */
function applyAppliedFilterValues(filters, appliedSpecs) {
  const list = Array.isArray(filters) ? filters : [];
  const specs = Array.isArray(appliedSpecs) ? appliedSpecs : [];
  const specKeyOf = (spec) => spec.key || spec.id;
  const appliedIds = new Set(specs.map(specKeyOf));
  const usedMins = new Map(
    specs.filter((spec) => Number.isFinite(spec.min)).map((spec) => [specKeyOf(spec), spec.min])
  );
  const usedMaxs = new Map(
    specs.filter((spec) => Number.isFinite(spec.max)).map((spec) => [specKeyOf(spec), spec.max])
  );
  for (const filter of list) {
    const key = filter.key || filter.id;
    filter.applied = appliedIds.has(key);
    if (usedMins.has(key)) filter.min = usedMins.get(key);
    if (usedMaxs.has(key)) filter.max = usedMaxs.get(key);
    // Trade filters for affixes and defences are whole numbers. Averaging a
    // two-placeholder stat produced values like 5.5, which the trade site does
    // not use. Weapon speed/DPS keep their legitimate decimals.
    if (!/^weapon\./.test(filter.id)) {
      if (Number.isFinite(filter.min)) filter.min = Math.floor(filter.min);
      if (Number.isFinite(filter.max)) filter.max = Math.floor(filter.max);
      if (filter.bounds) {
        filter.bounds = {
          roll: Number.isFinite(filter.bounds.roll) ? Math.floor(filter.bounds.roll) : filter.bounds.roll,
          min: Math.floor(filter.bounds.min),
          max: Math.floor(filter.bounds.max)
        };
      }
    }
  }
  return list;
}

/* ---------------- search ---------------- */

async function runSearch(item, specs, league, category, options = {}) {
  const game = normalizeGame(options.game || item.game);
  const body = options.body || buildQuery(item, specs, { category, ...options });
  lastBody = body;

  const key = TtlCache.key('search', game, league, body);
  const cached = searchCache.get(key);
  if (cached) return { ...cached, __cached: true, __body: body };

  let json;
  try {
    ({ json } = await request(
      `${gameConfig(game).search}/${encodeURIComponent(league)}`,
      { method: 'POST', body, policy: SEARCH_POLICY }
    ));
  } catch (error) {
    if (error instanceof HttpError && /unknown item name/i.test(error.message)) {
      throw new HttpError('GGG does not know this item name.', { code: 'unsupported-name' });
    }
    if (error instanceof HttpError && /unknown item base type|unknown category/i.test(error.message)) {
      throw new HttpError('GGG has no trade category for this item type.', { code: 'unsupported-base' });
    }
    throw error;
  }

  if (!json || !json.id) throw new Error('Trade search returned no id.');
  return searchCache.set(key, { ...json, __body: body });
}

/* ---------------- currency price check ---------------- */

// poe.ninja publishes an average from real trades, which is what a price check
// wants; a single cheapest listing is often a 1-stock bait. The live bulk exchange
// stays as the fallback for anything ninja does not cover.

const OFFER_CACHE_MS = 2 * 60 * 1000;
const offerCache = new Map();
const chaosRateCache = new Map();
const CHAOS_RATE_MS = 5 * 60 * 1000;
const CHAOS_RATE_CACHE_VERSION = 2;
const chaosWarmInFlight = new Set();

function chaosRateFile(cacheDir, game, league) {
  if (!cacheDir) return null;
  const safeLeague = String(league || 'league').replace(/[^a-z0-9]+/gi, '-').slice(0, 60);
  return path.join(cacheDir, `chaos-rates-${game}-${safeLeague}.json`);
}

function median(values) {
  const sorted = values.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Collapse raw GGG bulk-exchange offers into a resilient fallback value.
 * Bulk exchange books can be nearly empty and a single 1:1 stale offer is not a
 * market; use the median (not the cheapest) and mark one-offer books as sparse.
 * Individual offers are never shown for bulk items.
 */
function aggregateLiveOffers(offers = []) {
  const list = Array.isArray(offers) ? offers : [];
  const units = list
    .map((offer) => Number(offer?.unit))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (!units.length) return null;
  return {
    median: median(units),
    lowest: Math.min(...units),
    highest: Math.max(...units),
    count: list.length,
    stock: list.reduce((sum, offer) => sum + (Number.isFinite(offer?.stock) ? offer.stock : 0), 0),
    sparse: list.length < 2
  };
}

/**
 * Pick the family members to list under a bulk price. Small families show
 * everyone; larger ones show the 16 nearest values around the item being
 * checked, so a Soul Core or Rune check shows comparable options rather than
 * only the most expensive 16 in the overview. The overview itself supplies the
 * whole family, so this costs no extra request.
 */
function selectFamilySiblings(entries = [], currentValue, limit = 16) {
  const list = (Array.isArray(entries) ? entries : []).filter(
    (entry) => entry && Number.isFinite(entry.value)
  );
  let selected = list;
  if (list.length > limit) {
    const current = Number.isFinite(currentValue) ? currentValue : null;
    selected = [...list]
      .sort((a, b) => {
        if (current === null) return b.value - a.value;
        const distance = Math.abs(a.value - current) - Math.abs(b.value - current);
        return distance || b.value - a.value;
      })
      .slice(0, limit);
  }
  return [...selected].sort((a, b) => b.value - a.value);
}

/**
 * Read a still-valid chaos-rate cache entry without touching the network. Used
 * on the first-price fast path so mixed-currency listings never wait for the
 * bulk-exchange API: missing rates are warmed in the background for the next
 * check instead.
 */
function readChaosRateCache({ game, league, cacheDir } = {}) {
  const key = `${game}|${league}`;
  let cached = chaosRateCache.get(key);
  if (
    !cached ||
    cached.version !== CHAOS_RATE_CACHE_VERSION ||
    Date.now() - cached.at >= CHAOS_RATE_MS
  ) {
    cached = null;
    // Exchange rates survive an app restart. Read the file synchronously: this is
    // a tiny JSON read and it lets a warm cache skip the exchange wait entirely.
    const file = chaosRateFile(cacheDir, game, league);
    try {
      if (file && fs.existsSync(file)) {
        const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (
          disk &&
          disk.version === CHAOS_RATE_CACHE_VERSION &&
          Number.isFinite(disk.at) &&
          Date.now() - disk.at < CHAOS_RATE_MS
        ) {
          cached = { at: disk.at, version: disk.version, rates: disk.rates || { chaos: 1 } };
          chaosRateCache.set(key, cached);
        }
      }
    } catch {
      /* cache is best effort */
    }
  }
  // poe.ninja's Currency overview is the reliable market average. Use it first,
  // then fall back to the live bulk-exchange cache for currencies it lacks.
  const ninjaRates = readCachedNinjaChaosRates({ game, league, cacheDir });
  if (!cached && !ninjaRates) return null;
  return {
    ...(cached?.rates || { chaos: 1 }),
    ...(ninjaRates || {}),
    chaos: 1
  };
}

/**
 * Chaos value for every non-chaos currency present in the listings. poe.ninja's
 * Currency overview is the primary market average; the live bulk exchange fills
 * any currency it does not cover. Cached for five minutes; missing/failed rates
 * simply leave those listings in official order.
 */
async function chaosRates({ game, league, cacheDir, currencies }) {
  const wanted = [...new Set(currencies)].filter((currency) => currency && currency !== 'chaos');
  if (!wanted.length) return { chaos: 1 };
  const key = `${game}|${league}`;
  const cachedRates = readChaosRateCache({ game, league, cacheDir });
  let rates = cachedRates ? { ...cachedRates } : { chaos: 1 };
  let ninjaRates = null;
  try {
    ninjaRates = await ninjaChaosRates({ game, league, cacheDir });
  } catch {
    /* poe.ninja is optional; fall back to the live exchange */
  }
  const errors = {};
  let changed = false;
  for (const currency of wanted) {
    if (
      ninjaRates &&
      Number.isFinite(ninjaRates[currency]) &&
      ninjaRates[currency] > 0
    ) {
      if (rates[currency] !== ninjaRates[currency]) {
        rates[currency] = ninjaRates[currency];
        changed = true;
      }
      continue;
    }
    if (Number.isFinite(rates[currency])) continue;
    try {
      // The two sides of the book are not symmetric: one side often has 1:1
      // troll listings. Query both and use the cheaper implied value.
      const [direct, reverse] = await Promise.all([
        liveBuyOffers({ league, wantId: currency, payId: 'chaos', cacheDir, game }).catch(() => null),
        liveBuyOffers({ league, wantId: 'chaos', payId: currency, cacheDir, game }).catch(() => null)
      ]);
      const directRate = median((direct?.offers || []).map((offer) => offer.unit));
      const reverseUnit = median((reverse?.offers || []).map((offer) => offer.unit));
      const reverseRate = Number.isFinite(reverseUnit) && reverseUnit > 0 ? 1 / reverseUnit : null;
      const candidates = [directRate, reverseRate].filter((value) => Number.isFinite(value) && value > 0);
      const rate = candidates.length ? Math.min(...candidates) : null;
      if (Number.isFinite(rate) && rate > 0) {
        rates[currency] = rate;
        changed = true;
      } else {
        errors[currency] =
          `no usable rate (direct ${directRate ?? 'none'}, inverse ${reverseRate ?? 'none'})`;
      }
    } catch (error) {
      errors[currency] = error.message;
    }
  }
  if (changed || !cachedRates) {
    chaosRateCache.set(key, {
      at: Date.now(),
      version: CHAOS_RATE_CACHE_VERSION,
      rates: { ...rates }
    });
    try {
      const file = chaosRateFile(cacheDir, game, league);
      if (file) {
        fs.writeFileSync(
          file,
          JSON.stringify({ at: Date.now(), version: CHAOS_RATE_CACHE_VERSION, rates }),
          'utf8'
        );
      }
    } catch {
      /* cache is best effort */
    }
  }
  return { ...rates, __errors: errors };
}

/** Warm missing rates after the price is already on screen; one request set per league. */
function warmChaosRates(options) {
  const key = `${options?.game}|${options?.league}`;
  if (chaosWarmInFlight.has(key)) return;
  chaosWarmInFlight.add(key);
  // Let the current result paint and the next Search start before spending
  // several seconds on background exchange calls. The per-policy request queue
  // also keeps these out of the search/fetch lane.
  const timer = setTimeout(() => {
    chaosRates(options)
      .catch(() => {})
      .finally(() => chaosWarmInFlight.delete(key));
  }, 900);
  timer.unref?.();
}

async function orderListingsByChaos(listings, options = {}) {
  if (listings.length < 2) return { listings, ordering: 'official' };
  const currencies = listings.map((listing) => listing.price?.currency).filter(Boolean);
  if (new Set(currencies).size < 2) return { listings, ordering: 'official' };
  const wanted = [...new Set(currencies)].filter((currency) => currency !== 'chaos');
  const cached = readChaosRateCache(options);
  // Never hold the first price display for the bulk-exchange API. If no usable
  // rate is cached, show GGG's official order now and fill the cache for the
  // next check in the background. Warm cached entries are used immediately, so
  // follow-up checks can still sort by chaos value without any wait.
  if (!cached || wanted.some((currency) => !Number.isFinite(cached[currency]))) {
    if (options.warm !== false) warmChaosRates({ ...options, currencies });
  }
  if (!cached) return { listings, ordering: 'official' };
  const rates = cached;
  const indexed = listings.map((listing, index) => {
    const rate = rates[listing.price?.currency];
    return {
      listing,
      index,
      value: Number.isFinite(rate) ? Number(listing.price.amount) * rate : null
    };
  });
  if (!indexed.some((entry) => Number.isFinite(entry.value))) {
    return { listings, ordering: 'official' };
  }
  indexed.sort((a, b) => {
    const aKnown = Number.isFinite(a.value);
    const bKnown = Number.isFinite(b.value);
    if (aKnown && bKnown && a.value !== b.value) return a.value - b.value;
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    return a.index - b.index;
  });
  return {
    listings: indexed.map((entry) => entry.listing),
    ordering: 'chaos-value',
    convertedValues: new Map(
      indexed.filter((entry) => Number.isFinite(entry.value)).map((entry) => [entry.listing.id, entry.value])
    )
  };
}


/**
 * PoE's bulk-exchange page accepts the same exchange query as the API under
 * ?q=. Without it the browser lands on an empty exchange page, which is why a
 * currency price check looked like it had "not selected" the item.
 */
function exchangePageUrl(game, league, have, want) {
  const site = gameConfig(game).site;
  const exchangePath = game === 'poe2' ? 'exchange/poe2' : 'exchange';
  const query = {
    exchange: {
      status: { option: 'online' },
      have: [have],
      want: [want],
      minimum: 1
    }
  };
  return `${site}/${exchangePath}/${encodeURIComponent(league || '')}?q=${encodeURIComponent(JSON.stringify(query))}`;
}

const round2 = (value) => Math.round(value * 100) / 100;
const round4 = (value) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? null
    : Math.round(Number(value) * 10000) / 10000;

/**
 * Flag thin-market cards where the ninja line and the live exchange disagree.
 * Ninja is still the headline price; this is a warning, not a silent override.
 */
function marketPriceWarning({ ninjaChaos, offers = [], volume = 0 } = {}) {
  if (!Number.isFinite(ninjaChaos) || ninjaChaos <= 0) return null;
  const values = offers
    .map((offer) => offer.unitChaos)
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((a, b) => a - b);
  if (values.length < 3) return null;
  const middle = Math.floor(values.length / 2);
  const median = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  if (!Number.isFinite(median) || median <= 0) return null;
  const ratio = Math.max(ninjaChaos, median) / Math.min(ninjaChaos, median);
  const threshold = volume < 1 ? 2.2 : 3;
  if (ratio < threshold) return null;
  return {
    ninja: round2(ninjaChaos),
    trade: round2(median),
    best: round2(values[0]),
    count: values.length,
    ratio: round2(ratio),
    lowVolume: volume < 1
  };
}

/**
 * Live buy-side offers: "chaos (or divine) that I pay" for "the item I want". Each
 * offer is a seller's asking price per unit; the cheapest is the buy price.
 */
async function liveBuyOffers({ league, wantId, payId, cacheDir, game = 'poe1' }) {
  const key = `${game}|${league}|${wantId}|${payId}`;
  const cached = offerCache.get(key);
  if (cached && Date.now() - cached.at < OFFER_CACHE_MS) return cached.result;

  const { json } = await request(
    `${gameConfig(game).exchange}/${encodeURIComponent(league)}`,
    {
      method: 'POST',
      body: {
        exchange: {
          status: { option: 'online' },
          have: [payId],
          want: [wantId],
          minimum: 1
        }
      },
      policy: 'exchange'
    }
  );

  const offers = [];
  for (const entry of Object.values(json.result || {})) {
    for (const offer of entry.listing?.offers || []) {
      if (offer.exchange?.currency !== payId) continue;
      if (offer.item?.currency !== wantId) continue;
      if (!offer.item.amount) continue;
      offers.push({
        pay: offer.exchange.amount,
        currency: offer.exchange.currency,
        get: offer.item.amount,
        stock: offer.item.stock || 0,
        unit: offer.exchange.amount / offer.item.amount,
        account: entry.listing?.account?.name || null,
        indexed: entry.listing?.indexed || null
      });
    }
  }
  offers.sort((a, b) => a.unit - b.unit);

  const result = { offers, total: typeof json.total === 'number' ? json.total : offers.length };
  offerCache.set(key, { at: Date.now(), result });
  return result;
}

async function priceCurrency(item, { league, cacheDir, onProgress = () => {}, game = 'poe1' } = {}) {  const name = item.baseType || item.name;
  const [id, meta] = await Promise.all([
    currencyIdFor(name, { cacheDir, game }),
    currencyMetaFor(name, { cacheDir, game })
  ]);

  const base = {
    ok: true,
    item,
    league,
    category: 'currency',
    isWarrant: false,
    reducedFrom: null,
    statusOption: 'available',
    offlineFallback: false,
    exactBase: true,
    filters: [],
    unmatched: [],
    total: 0,
    stack: Number.isFinite(item.stackSize)
      ? { size: item.stackSize, max: item.stackMax ?? null }
      : null,
    url:
      game === 'poe2'
        ? `${gameConfig(game).site}/exchange/poe2/${encodeURIComponent(league || '')}`
        : `${gameConfig(game).site}/exchange/${encodeURIComponent(league || '')}`,
    margin: 1,
    relaxed: false,
    widenLevel: 0,
    canWiden: false,
    statsCount: 0,
    listings: []
  };

  // Unit icons for the price line (chaos/divine/exalted coins).
  let chaosIcon = null;
  let divineIcon = null;
  let exaltedIcon = null;
  try {
    const iconMap = await loadCurrencyIcons({ cacheDir, game });
    chaosIcon = iconMap.chaos || null;
    divineIcon = iconMap.divine || null;
    exaltedIcon = iconMap.exalted || null;
  } catch {
    /* icons are decoration */
  }

  // Chaos is the PoE1 reference currency. PoE2 uses exalted/divine for quotes
  // (poe.ninja's primary is divine), so a PoE2 Chaos Orb check reads its
  // exchange value like any other currency.
  if (game === 'poe1' && id === 'chaos') {
    return {
      ...base,
      currency: {
        id,
        name,
        base: 'chaos',
        primary: 'chaos',
        lowest: 1,
        highest: 1,
        volume: 0,
        chaos: 1,
        divine: null,
        exalted: null,
        chaosIcon,
        divineIcon,
        exaltedIcon,
        source: 'base'
      }
    };
  }

  onProgress('search');

  // 1. poe.ninja family average (PoE1 and PoE2). One overview per family per
  // league contains the whole sibling list, so this is also the family lookup.
  try {
    const ninja = await ninjaPrice(name, {
      league,
      cacheDir,
      itemClass: item.itemClass,
      game,
      id
    });
    if (ninja) {
      // Names and icons come from GGG's static data (the same images the trade site
      // uses); ninja only exposes slugs.
      let icons = {};
      let names = {};
      try {
        const [staticData, resolvedIcons] = await Promise.all([
          loadStaticData({ cacheDir, game }),
          loadCurrencyIcons({ cacheDir, game }).catch(() => ({}))
        ]);
        icons = resolvedIcons || {};
        names = staticData.names || {};
      } catch {
        /* names/icons are decoration */
      }

      const prettify = (slugValue) =>
        String(slugValue || '')
          .split('-')
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(' ');

      const family = (ninja.siblings || []).filter((entry) => entry.id !== id);
      const siblings = selectFamilySiblings(family, ninja.value, 16).map((entry) => ({
          id: entry.id,
          name: names[entry.id] || prettify(entry.id),
          value: round4(entry.value),
          chaos: round4(entry.chaos),
          divine: round4(entry.divine),
          exalted: round4(entry.exalted),
          volume: Math.round(entry.volume),
          change: entry.change,
          icon: icons[entry.id] || null
        }));

      return {
        ...base,
        currency: {
          id,
          name,
          base: ninja.primary,
          primary: ninja.primary,
          secondary: ninja.secondary,
          rates: ninja.rates,
          // lowest/highest are kept in primary units (PoE1: chaos, PoE2:
          // divine) and value/chaos/divine/exalted are the converted numbers.
          lowest: round4(ninja.value),
          highest: round4(ninja.value),
          value: round4(ninja.value),
          chaos: round4(ninja.chaos),
          divine: round4(ninja.divine),
          exalted: round4(ninja.exalted),
          volume: round2(ninja.volume),
          change: ninja.change,
          category: ninja.type,
          familyTotal: ninja.familyTotal,
          icon: icons[id] || null,
          chaosIcon,
          divineIcon,
          exaltedIcon,
          siblings,
          sparkline: ninja.sparkline || [],
          source: 'poe.ninja'
        }
      };
    }
  } catch {
    /* ninja is optional; fall through to live offers */
  }

  // Meta is only used for display/exchange metadata; the id is enough to query
  // the live exchange. New cards may not be in the static meta list yet.
  if (!id) {
    const mismatch = gameMismatchFor(item, game);
    return {
      ...base,
      ok: false,
      reason: 'unsupported-kind',
      kind: 'currency',
      ...(mismatch
        ? {
            message: mismatch.message,
            gameMismatch: { activeGame: mismatch.activeGame, itemGame: mismatch.itemGame }
          }
        : {})
    };
  }
  const exchangeWait = cooldownFor('exchange');
  if (exchangeWait > 5000) {
    const seconds = Math.ceil(exchangeWait / 1000);
    return {
      ...base,
      ok: false,
      reason: 'rate-limited',
      retryAfter: seconds,
      message: `Exchange rate limit — ${seconds}s to go.`
    };
  }

  // PoE2 books quote in exalted first, then divine/chaos; PoE1 uses chaos then
  // divine. Ninja covers almost every bulk family; this is only the fallback.
  const payIds = game === 'poe2' ? ['exalted', 'divine', 'chaos'] : ['chaos', 'divine'];
  for (const payId of payIds) {
    if (payId === id) continue;
    try {
      const live = await liveBuyOffers({ league, wantId: id, payId, cacheDir, game });
      const summary = aggregateLiveOffers(live.offers);
      if (!summary) continue;
      return {
        ...base,
        total: live.total,
        url: exchangePageUrl(game, league, payId, id),
        // Bulk values are aggregates; never ship raw exchange listings to the UI.
        listings: [],
        currency: {
          id,
          name,
          base: payId,
          primary: payId,
          lowest: round4(summary.median),
          highest: round4(summary.highest),
          value: round4(summary.median),
          volume: 0,
          stock: summary.stock,
          offerCount: summary.count,
          sparse: summary.sparse,
          siblings: [],
          chaosIcon,
          divineIcon,
          exaltedIcon,
          source: 'live',
          league
        }
      };
    } catch (error) {
      if (error.code === 'rate-limited') {
        const seconds = error.retryAfter || Math.ceil(cooldownFor('exchange') / 1000);
        return {
          ...base,
          ok: false,
          reason: 'rate-limited',
          retryAfter: seconds,
          message: error.message
        };
      }
      /* try the next currency */
    }
  }

  return {
    ...base,
    ok: false,
    reason: 'no-market-data',
    message: 'No poe.ninja price or live offers for this item.'
  };
}

/* ---------------- non-affix price checks ---------------- */

/**
 * Shared search/fetch path for items that are identified by a custom query rather
 * than by stat filters (gems, maps). Both use the same limiter, cache and listing
 * mapping as normal checks.
 */
function listingEntryKey(game, league, id) {
  return TtlCache.key('listing', game, league || '', id);
}

async function fetchListingResults(ids, queryId, game = 'poe1', onProgress = () => {}, options = {}) {
  game = normalizeGame(game);
  const league = options.league || '';
  const requestImpl = options.request || request;
  const entryCache = options.entryCache || listingEntryCache;
  const chunks = [];
  for (let offset = 0; offset < ids.length; offset += FETCH_BATCH) {
    const chunk = ids.slice(offset, offset + FETCH_BATCH);
    const key = TtlCache.key('fetch', game, queryId, chunk);
    chunks.push({ chunk, key, cached: fetchCache.get(key) || null });
  }
  // Listing fetches are independent. Each chunk first reuses the exact
  // query+chunk response, then individual listings already seen in a previous
  // search; only genuinely new ids hit GGG.
  const settled = await Promise.allSettled(
    chunks.map(async ({ chunk, key, cached }) => {
      if (cached) {
        for (const entry of cached.result || []) {
          if (entry && entry.id) entryCache.set(listingEntryKey(game, league, entry.id), entry);
        }
        return { entries: cached.result || [], cached: true };
      }
      const known = new Map();
      const missing = [];
      for (const id of chunk) {
        const entry = entryCache.get(listingEntryKey(game, league, id));
        if (entry) known.set(id, entry);
        else missing.push(id);
      }
      if (missing.length) {
        const startedAt = Date.now();
        const { json } = await requestImpl(
          `${gameConfig(game).fetch}/${missing.join(',')}?query=${encodeURIComponent(queryId)}`,
          { policy: FETCH_POLICY, parallel: true }
        );
        onProgress('fetch-chunk', { ms: Date.now() - startedAt, count: missing.length });
        for (const entry of json.result || []) {
          if (!entry || !entry.id) continue;
          known.set(entry.id, entry);
          entryCache.set(listingEntryKey(game, league, entry.id), entry);
        }
        // Only an all-miss chunk is a valid full entry for query+chunk caching;
        // a partial response must never be served as the whole chunk later.
        if (missing.length === chunk.length) fetchCache.set(key, json);
      } else {
        onProgress('fetch-cache-hit', { count: chunk.length });
      }
      const entries = [];
      for (const id of chunk) {
        const entry = known.get(id);
        if (entry) entries.push(entry);
      }
      return { entries, cached: missing.length === 0 };
    })
  );
  const results = settled.filter((entry) => entry.status === 'fulfilled').map((entry) => entry.value);
  if (!results.length) {
    const failure = settled.find((entry) => entry.status === 'rejected');
    throw failure ? failure.reason : new Error('Could not fetch trade listings.');
  }
  const entries = [];
  let allCached = true;
  for (const result of results) {
    entries.push(...(result.entries || []));
    if (!result.cached) allCached = false;
  }
  return { entries, cached: allCached };
}

/**
 * Add the same rich GGG card data Trade Search renders (preview, stats, runes,
 * search-style mods with tiers/ranges, whisper, hideout token) to price-checker
 * listings. Shared by the normal item path and the imported-query path.
 */
async function attachGggCardExtras(listings, entries, { game, league, cacheDir }) {
  if (!Array.isArray(listings) || !listings.length || !Array.isArray(entries) || !entries.length) return;
  try {
    const { mapFetchedListings } = require('./search-service');
    const rich = await mapFetchedListings({ result: entries }, { normalized: game, league, cacheDir });
    const byId = new Map(rich.map((entry) => [entry.id, entry]));
    for (const listing of listings) {
      const card = byId.get(listing.id);
      if (!card) continue;
      listing.preview = card.preview;
      listing.stats = card.stats;
      listing.runes = card.runes;
      listing.displayMods = card.mods;
      listing.whisper = card.whisper;
      listing.hideoutToken = card.hideoutToken;
      listing.goldFee = card.goldFee;
      if (!listing.icon && card.icon) listing.icon = card.icon;
    }
  } catch {
    /* card extras are optional; the compact rows still work */
  }
}

async function priceWithBody(item, { body, meta = {}, league, cacheDir, game = 'poe1', onProgress = () => {}, listingLimit = LISTING_DEFAULT, listingPredicate = null } = {}) {
  game = normalizeGame(game);
  const base = {
    ok: true,
    game,
    item,
    league,
    category: 'item',
    isWarrant: false,
    reducedFrom: null,
    statusOption: 'available',
    offlineFallback: false,
    exactBase: true,
    fractured: false,
    fracturedOnly: false,
    corruptedOnly: Boolean(item.corrupted),
    stack: Number.isFinite(item.stackSize)
      ? { size: item.stackSize, max: item.stackMax ?? null }
      : null,
    filters: [],
    unmatched: [],
    total: 0,
    url: '',
    queryBody: body,
    margin: 1,
    relaxed: false,
    widenLevel: 0,
    canWiden: false,
    statsCount: 0,
    ...meta
  };

  const waitBeforeStart = cooldownFor(SEARCH_POLICY);
  if (waitBeforeStart > 5000) {
    const seconds = Math.ceil(waitBeforeStart / 1000);
    return {
      ...base,
      ok: false,
      reason: 'rate-limited',
      retryAfter: seconds,
      message: `Rate limited by GGG — ${seconds}s to go.`,
      total: null
    };
  }

  onProgress('search');
  const searchStartedAt = Date.now();
  let search;
  try {
    search = await runSearch(item, [], league, null, { body, game });
  } catch (error) {
    if (error.code === 'rate-limited') {
      return {
        ...base,
        ok: false,
        reason: 'rate-limited',
        retryAfter: error.retryAfter || 0,
        message: error.message,
        total: null
      };
    }
    throw error;
  }
  onProgress('search-ready');
  onProgress('search-timing', { ms: Date.now() - searchStartedAt });

  const limit = clampListingLimit(listingLimit);
  const result = {
    ...base,
    total: typeof search.total === 'number' ? search.total : 0,
    url: tradeUrl(league, search.id, game),
    listingLimit: limit,
    canLoadMore: (search.result || []).length > limit && limit < LISTING_MAX,
    nextListingCount: Math.min(FETCH_BATCH, LISTING_MAX - limit)
  };

  const ids = (search.result || []).slice(0, limit);
  if (!ids.length) return { ...result, listings: [] };

  onProgress('fetch');
  let fetched;
  try {
    fetched = await fetchListingResults(ids, search.id, game, onProgress, { league });
  } catch (error) {
    if (error.code === 'rate-limited') {
      return {
        ...result,
        ok: false,
        reason: 'rate-limited',
        retryAfter: error.retryAfter || 0,
        message: error.message
      };
    }
    throw error;
  }
  onProgress('fetch-ready');

  // Icons, rich GGG card extras, and chaos-value ordering are independent of
  // each other; overlap them instead of waiting in series after the fetch.
  const iconsPromise = loadCurrencyIcons({ cacheDir, game }).catch(() => null);
  const influenceLabels =
    game === 'poe1'
      ? (() => {
          try {
            return getMatrixEngine('poe1').influenceStatLabels();
          } catch {
            return null;
          }
        })()
      : null;
  const visibleEntries = typeof listingPredicate === 'function' ? fetched.entries.filter(listingPredicate) : fetched.entries;
  const mappedListings = visibleEntries
    .map((entry) => mapListing(entry, new Map(), influenceLabels, game))
    .filter(Boolean);
  const extrasPromise = attachGggCardExtras(mappedListings, fetched.entries, { game, league, cacheDir });
  const ordered = await orderListingsByChaos(mappedListings, { game, league, cacheDir });
  const listings = ordered.listings;
  const [icons] = await Promise.all([iconsPromise, extrasPromise]);
  if (icons) {
    for (const listing of listings) {
      listing.price.icon = icons[listing.price.currency] || null;
    }
  }

  const presentation = listingPresentation(listings, item);
  const icon = await resolveResultIcon(item, presentation, { league, cacheDir, game });
  return {
    ...result,
    cached: Boolean(search.__cached),
    icon,
    priceSummary: presentation.priceSummary,
    listingOrder: ordered.ordering,
    listings
  };
}

async function priceGem(
  item,
  {
    league,
    cacheDir,
    game = 'poe1',
    onProgress = () => {},
    listingLimit = LISTING_DEFAULT,
    enabledIds,
    mins = {},
    maxs = {},
    corruptedOnly = false,
    nonCorruptedOnly = false,
    gemLevelOverride,
    gemQualityOverride,
    gemLevelEnabled = true,
    gemQualityEnabled = true,
    gemSocketsEnabled = true,
    socketEnabled = false
  } = {}
) {
  game = normalizeGame(game);
  if (game === 'poe2') {
    const itemClass = String(item.itemClass || '');
    const uncut = /uncut/i.test(itemClass);
    const support = !uncut && /support/i.test(itemClass);
    const metaCategory = !uncut && /meta/i.test(itemClass);
    const category = uncut
      ? 'gem'
      : support
        ? 'gem.supportgem'
        : metaCategory
          ? 'gem.metagem'
          : 'gem.activegem';
    const effectiveLevel = Number.isFinite(gemLevelOverride) ? gemLevelOverride : item.gemLevel;
    const effectiveQuality = Number.isFinite(gemQualityOverride) ? gemQualityOverride : item.quality;
    const corrupted = nonCorruptedOnly ? false : Boolean(corruptedOnly || item.corrupted);
    const gemCorruptionBonus = Number(item.gemCorruptionLevelBonus) || 0;
    const gemBaseLevel = Number.isFinite(effectiveLevel)
      ? Math.max(1, effectiveLevel - gemCorruptionBonus)
      : null;
    const gemMaxBaseLevel = Math.max(1, Number(item.gemMaxLevel) || 20);
    const gemPotentialLevel = gemMaxBaseLevel + gemCorruptionBonus;
    const query = {
      status: { option: 'available' },
      type: item.baseType || item.name,
      stats: [{ type: 'and', filters: [] }],
      filters: { type_filters: { filters: { category: { option: category } } } }
    };
    const miscFilters = {
      // Corrupted +1 gems are a different product from plain ones at the same
      // displayed level (the trade gem_level value already includes the +1).
      corrupted: { option: corrupted ? 'true' : 'false' }
    };
    if (!uncut && !support && !metaCategory && gemLevelEnabled && Number.isFinite(effectiveLevel)) {
      // Search the whole upgrade band: current effective level through the
      // maximum achievable level. A corrupted -1 gem (base17) therefore asks
      // for gem_level min16 max19 together with corrupted=true; a +1 gem asks
      // for current..potential (for example 17..21).
      miscFilters.gem_level = {
        min: effectiveLevel,
        max: Math.max(effectiveLevel, gemPotentialLevel)
      };
    }
    if (!uncut && !support && !metaCategory && gemQualityEnabled && Number.isFinite(effectiveQuality) && effectiveQuality > 0) {
      miscFilters.quality = { min: effectiveQuality };
    }
    if (!uncut && !support && !metaCategory && gemSocketsEnabled) {
      const socketMinimum = Number.isFinite(Number(mins?.['socket.count']))
        ? Math.max(0, Math.round(Number(mins['socket.count'])))
        : Array.isArray(item.sockets) ? item.sockets.length : 0;
      if (socketMinimum > 0) miscFilters.gem_sockets = { min: socketMinimum };
    }
    query.filters.misc_filters = { filters: miscFilters };
    const result = await priceWithBody(item, {
      league,
      cacheDir,
      game,
      onProgress,
      listingLimit,
      body: { query, sort: { price: 'asc' } },
      listingPredicate: !uncut && !support && !metaCategory && corrupted
        ? (entry) => {
            // GGG's total gem_level includes corruption, and its unnamed
            // property rows print the signed source, for example
            // "-1 Level from Corruption". Match that exact signed bonus so a
            // corrupt +1 query never returns corrupt -1 listings.
            let listingBonus = 0;
            for (const property of entry?.item?.properties || []) {
              for (const value of property?.values || []) {
                const text = Array.isArray(value) ? value[0] : value;
                const match = /^([+-]\d+)\s+Levels?\s+from\s+Corruption\b/i.exec(String(text || '').trim());
                if (match) listingBonus += Number(match[1]);
              }
            }
            return listingBonus === gemCorruptionBonus;
          }
        : null,
      meta: {
        category: 'gem',
        gem: {
          level: Number.isFinite(effectiveLevel) ? effectiveLevel : null,
          baseLevel: gemBaseLevel,
          maxBaseLevel: gemMaxBaseLevel,
          corruptionLevelBonus: gemCorruptionBonus,
          potentialLevel: gemPotentialLevel,
          maxLevel: Boolean(item.gemLevelMax),
          quality: Number.isFinite(effectiveQuality) ? effectiveQuality : null,
          corrupted: Boolean(item.corrupted),
          transfigured: false,
          imbued: false,
          supports: []
        }
      }
    });
    result.filters = [];
    result.corruptedOnly = Boolean(corruptedOnly);
    return result;
  }
  const gemRows = gemFilterRows(item, { enabledIds, mins, maxs });
  const levelRow = gemRows.find((row) => row.id === 'gem.level');
  const qualityRow = gemRows.find((row) => row.id === 'gem.quality');
  const level = levelRow && levelRow.enabled ? levelRow.min : null;
  const levelMax = levelRow && levelRow.enabled && Number.isFinite(levelRow.max) ? levelRow.max : null;
  const quality = qualityRow && qualityRow.enabled ? qualityRow.min : null;

  let gemBaseType = item.baseType;
  let discriminator = null;
  try {
    const catalog = await loadItems({ cacheDir });
    const variant = catalog.gemVariants?.get(String(item.baseType).toLowerCase());
    if (variant) {
      gemBaseType = variant.base;
      discriminator = variant.discriminator;
    } else {
      const mapped = catalog.gemBaseTypes?.get(String(item.baseType).toLowerCase());
      if (mapped) gemBaseType = mapped;
      else if (/\s+of\s+/i.test(String(item.baseType || ''))) {
        // Transfigured gems are not separate trade base types: GGG exposes the
        // parent skill. Search the parent; the printed transfigured name stays
        // on the item card.
        const parent = String(item.baseType).replace(/\s+of\s+.*$/i, '').trim();
        const parentMapped = catalog.gemBaseTypes?.get(parent.toLowerCase());
        if (parentMapped) gemBaseType = parentMapped;
      }
    }
  } catch {
    /* fall back to the printed name */
  }

  let supportIds = [];
  const supports = item.gemSupports?.length ? item.gemSupports : item.gemSupport ? [item.gemSupport] : [];
  if (supports.length) {
    try {
      const stats = await loadStats({ cacheDir });
      supportIds = supports
        .map((support) =>
          resolveMod(
            { text: `Supported by Level ${support.level} ${support.name}`, type: 'imbued' },
            stats.index,
            'imbued',
            {}
          )?.id
        )
        .filter(Boolean);
    } catch {
      supportIds = [];
    }
  }

  return priceWithBody(item, {
    league,
    cacheDir,
    onProgress,
    listingLimit,
    body: {
      query: buildGemQuery(item, {
        gemBaseType,
        discriminator,
        supportIds,
        level,
        levelMax,
        quality,
        corruptedOnly
      }),
      sort: { price: 'asc' }
    },
    meta: {
      category: 'gem',
      gem: {
        level: Number.isFinite(item.gemLevel) ? item.gemLevel : null,
        maxLevel: Boolean(item.gemLevelMax),
        quality: Number.isFinite(item.quality) ? item.quality : null,
        corrupted: Boolean(item.corrupted),
        transfigured: Boolean(item.gemTransfigured),
        imbued: Boolean(item.gemImbued),
        supports: supports,
        support: supports[0] || null
      }
    }
  }).then((result) => {
    result.filters = gemRows;
    result.corruptedOnly = Boolean(corruptedOnly);
    return result;
  });
}

async function priceWombgift(item, { league, cacheDir, onProgress = () => {}, listingLimit = LISTING_DEFAULT } = {}) {
  return priceWithBody(item, {
    league,
    cacheDir,
    onProgress,
    listingLimit,
    body: {
      query: {
        status: { option: 'available' },
        type: item.baseType,
        stats: [{ type: 'and', filters: [] }],
        filters: { type_filters: { filters: { category: { option: 'wombgift' } } } }
      },
      sort: { price: 'asc' }
    },
    meta: {
      category: 'wombgift',
      wombgift: {
        ilvl: item.itemLevel,
        hiveblood: item.hiveblood || null,
        growsInto: item.growsInto || null
      }
    }
  });
}

async function priceMap(item, { league, cacheDir, onProgress = () => {}, listingLimit = LISTING_DEFAULT } = {}) {
  return priceWithBody(item, {
    league,
    cacheDir,
    onProgress,
    listingLimit,
    body: { query: buildMapQuery(item), sort: { price: 'asc' } },
    meta: {
      category: 'map',
      map: {
        tier: Number.isFinite(item.mapTier) ? item.mapTier : null,
        blighted: /blight/i.test(item.baseType || ''),
        ravaged: /ravaged/i.test(item.baseType || ''),
        unique: item.rarity === 'unique'
      }
    }
  });
}

/* ---------------- price check ---------------- */

/**
 * OCR commonly drops apostrophes ("Pale Sovereigns Demand") or emits curly
 * quotes. Repair a unique's name against the bundled catalog before stats and
 * query building, but only when the entire normalized name + base match, so a
 * different unique can never be substituted.
 */
function normalizeUniqueNameKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/['\u2018\u2019\u02bc`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function repairUniqueName(item, game, baseName = '') {
  if (!item || item.rarity !== 'unique' || !item.name || item.unidentified) return;
  try {
    const engine = getMatrixEngine(game);
    const nameKey = normalizeUniqueNameKey(item.name);
    const baseKey = normalizeUniqueNameKey(baseName || item.baseType || '');
    const candidates = engine.searchUniques(
      String(item.name).replace(/['\u2018\u2019\u02bc`]/g, ''),
      30
    );
    const hit = candidates.find((candidate) => {
      if (normalizeUniqueNameKey(candidate.name) !== nameKey) return false;
      return !baseKey || normalizeUniqueNameKey(candidate.base) === baseKey;
    });
    if (hit && hit.name !== item.name) item.name = hit.name;
  } catch {
    /* recognition still proceeds without the repair */
  }
}

/**
 * Normalize a printed implicit line so ranges/variants compare across bases.
 * Shared with the base-grant heuristic below and the price-check matching.
 */
const baseImplicitKey = (text) => {
  const key = String(text || '')
    .toLowerCase()
    .replace(/\(?-?\d+(?:\.\d+)?\s*[-\u2013]\s*-?\d+(?:\.\d+)?\)?/g, '#')
    .replace(/-?\d+(?:\.\d+)?/g, '#')
    .replace(/[^a-z#]+/g, ' ')
    .trim();
  // Belts print "2 Charm Slot" while the base data says "Has (1-3) Charm
  // Slot". They name the same guaranteed implicit.
  return isCharmSlotText(text) ? '# charm slot' : key;
};

// A base implicit granted by at least three quarters of the class (every Trap
// grants Shrapnel Trap, most shields grant Raise Shield/Parry, every belt has
// a Charm Slot) is a class-wide property, not a reason to pin one exact base.
const SHARED_BASE_IMPLICIT_SHARE = 0.75;

/**
 * Classify a base's granted-skill / charm-slot implicits. `shared` means at
 * least one of those lines is granted by most bases in the same class; such a
 * base should search its trade category instead of pinning the exact base.
 */
function sharedBaseGrant(engine, baseName, implicitText) {
  const lines = String(implicitText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /grants skill|charm slot/i.test(line));
  const sharedKeys = new Set();
  for (const line of lines) {
    let share = null;
    try {
      share = engine?.baseImplicitShare?.(baseName, line) || null;
    } catch {
      share = null;
    }
    if (share && share.total > 0 && share.matching / share.total >= SHARED_BASE_IMPLICIT_SHARE) {
      sharedKeys.add(baseImplicitKey(line));
    }
  }
  return { has: lines.length > 0, shared: sharedKeys.size > 0, sharedKeys };
}

/**
 * Bases whose identity cannot be replaced by "any item of this class": flasks
 * and charms carry their own effect, jewels are entirely base-driven, endgame
 * bases define their mechanic, special bases carry build-defining implicits,
 * and high-tier normal/magic bases are the crafting item itself.
 *
 * Ordinary rare jewellery and "Expert" base variants are deliberately not
 * pinned by default: they search their trade category, and the user can still
 * tick "Exact base only" when they want that specific base. (Rare amulets/rings
 * previously defaulted to exact base; that made "Open in Trade" searches far
 * narrower than the equivalent GGG browser search.) Normal/magic jewellery is
 * still a base item market (white/blue crafting bases), so it stays pinned.
 */
function isImportantBase(item, game) {
  const itemClass = String(item.itemClass || '');
  if (/jewel/i.test(itemClass) || /flask|charm|tincture/i.test(itemClass)) return true;
  // Endgame item classes are identified by their base: a Tablet's mechanic, a
  // Waystone's tier, a Logbook's biome/level and a Relic's slot all differ by
  // base, so pin the exact base instead of searching the whole category.
  if (isEndgameClass(itemClass, game)) return true;
  if (game !== 'poe2') return false;
  try {
    const engine = getMatrixEngine('poe2');
    const base = engine.base(
      item.tradeBase || cleanBaseForLookup(item.baseType || item.typeLine)
    );
    if (!base) return false;
    const baseClass = String(base.class_name || itemClass);
    const tags = base.tags || {};
    const implicit = String(base.implicit || '');
    if (/jewel|flask|charm|tincture/i.test(baseClass)) return true;
    if (
      isEndgameClass(baseClass, 'poe2') ||
      tags.tower_augment ||
      tags.map_key_low ||
      tags.map_key_medium ||
      tags.map_key_high ||
      tags.map_key_highest ||
      tags.breachstone ||
      tags.expedition_logbook ||
      tags.small_sanctum_relic ||
      tags.medium_sanctum_relic ||
      tags.large_sanctum_relic ||
      tags.int_special_relic ||
      tags.fake_currency
    ) {
      return true;
    }
    // White/blue jewellery is a crafting-base market; rare jewellery is left on
    // the trade category unless the user ticks Exact base.
    if (/^(?:rings?|amulets?|belts?)$/i.test(baseClass) && /^(normal|magic)$/i.test(item.rarity)) return true;
    // A granted skill or charm slot only makes the base important when that
    // grant is specific to this base (e.g. Volatile Wand → Volatile Dead).
    // Traps all grant Shrapnel Trap, shields grant Raise Shield/Parry, etc.;
    // pinning one of those bases would only hide every other base with the
    // same skill. The user can still tick Exact base only explicitly.
    const grant = sharedBaseGrant(engine, base.name, implicit);
    if (grant.has && !grant.shared) return true;
    if (/^(normal|magic)$/i.test(item.rarity) && Number(base.req_level) >= 60) return true;
  } catch {
    /* no matrix database */
  }
  return false;
}

/**
 * Reference flask quality default: a >20% quality flask starts with the
 * minimum-quality filter enabled; exactly 20% stays shown but unticked, and an
 * explicit caller value always wins.
 */
function defaultFlaskQualityMins(item, mins = {}) {
  if (
    !mins ||
    typeof mins !== 'object' ||
    Object.prototype.hasOwnProperty.call(mins, 'misc.quality') ||
    !item
  ) {
    return mins;
  }
  const quality = Number(item.quality);
  if (!Number.isFinite(quality) || quality <= 0) return mins;
  const category = String(
    categoryFor(item.itemClass, item.visceraSlot, item.game || 'poe1') || ''
  );
  const isFlask = /flasks?$/i.test(String(item.itemClass || '')) || category === 'flask';
  const isCharm = category === 'flask.charm' || /^charms?$/i.test(String(item.itemClass || ''));
  const usefulQualityCategory =
    isFlask ||
    isCharm ||
    /^(?:weapon\.|armour\.|flask\.|tincture$)/.test(category);
  let enabled = false;
  if (isCharm) enabled = quality >= 10;
  else if (quality > 20 && usefulQualityCategory && isFlask) enabled = true;
  else if (quality > 20 && usefulQualityCategory && item.rarity !== 'rare') enabled = true;
  return enabled ? { ...mins, 'misc.quality': quality } : mins;
}

function defaultPoe2ExactItemLevelMins(item, mins = {}, maxs = {}) {
  if (item?.game !== 'poe2' || ee2Poe2Preset(item) !== 'exact') return mins;
  if (!mins || typeof mins !== 'object') return mins;
  if (
    Object.prototype.hasOwnProperty.call(mins, 'misc.ilvl') ||
    Object.prototype.hasOwnProperty.call(maxs || {}, 'misc.ilvl')
  ) {
    return mins;
  }
  const itemLevel = Number(item.itemLevel);
  if (!Number.isFinite(itemLevel) || itemLevel <= 0) return mins;
  const category = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
  if (
    category === 'map.waystone' ||
    category === 'map.tablet' ||
    category === 'jewel' ||
    category === 'map.logbook' ||
    category === 'flask' ||
    /^flask\./.test(category) ||
    category === 'flask.charm'
  ) {
    return mins;
  }
  const maxUseful = category === 'weapon.wand' || category === 'weapon.staff'
    ? 81
    : category === 'sanctum.relic'
      ? 80
      : 82;
  return { ...mins, 'misc.ilvl': Math.min(itemLevel, maxUseful) };
}

function defaultVeiledItemLevelMins(item, mins = {}, maxs = {}) {
  if (
    item?.game === 'poe2' &&
    item.isVeiled &&
    item.rarity !== 'unique' &&
    Number.isFinite(item.itemLevel) &&
    !('misc.ilvl' in mins) &&
    !('misc.ilvl' in maxs)
  ) {
    // EE2 leaves a rare/magic veiled item on the item-level market instead of
    // requiring the veiled flag (which is reserved for unique veiled items).
    return { ...mins, 'misc.ilvl': item.itemLevel };
  }
  return mins;
}

async function priceCheck({
  itemText,
  league,
  cacheDir,
  game = 'poe1',
  uniqueName,
  exactSelection = false,
  ignoreStats = false,
  onProgress = () => {},
  enabledIds,
  widenLevel = 0,
  mins = {},
  exactBase,
  baseMode = false,
  fracturedOnly = false,
  corruptedOnly,
  gemLevelOverride,
  gemQualityOverride,
  gemLevelEnabled = true,
  gemQualityEnabled = true,
  gemSocketsEnabled = true,
  nonCorruptedOnly = false,
  socketEnabled = false,
  fromOcr = false,
  previewOnly = false,
  maxs = {},
  listingLimit = LISTING_DEFAULT,
  rarityOverride = null,
  onParsed = () => {},
  allStats = false
}) {
  game = normalizeGame(game);
  if (baseMode === true) exactBase = true;
  const parsed = parseItem(itemText, { game });
  if (!parsed.ok) return { ok: false, reason: parsed.reason };

  const item = parsed.item;
  item.game = game;
  // Reference flask quality default: a >20% quality flask starts with the
  // minimum-quality filter enabled; exactly 20% stays shown but unticked.
  mins = defaultFlaskQualityMins(item, mins);
  mins = defaultVeiledItemLevelMins(item, mins, maxs);
  mins = defaultPoe2ExactItemLevelMins(item, mins, maxs);
  onProgress('parsed');
  // Foulborn/Vestigial are printed as a name prefix on PoE1 uniques, while the
  // trade item keeps the original unique name and exposes the variant through a
  // flag. Preserve the printed name for the card, but query the real name.
  const nameVariant = /^(Foulborn|Vestigial)\s+(.+)$/i.exec(String(item.name || '').trim());
  if (nameVariant) {
    item.displayName = item.name;
    item.tradeName = nameVariant[2];
    item.variant = nameVariant[1].toLowerCase();
  }

  // Magic items copied from the game often have only the affixed name line
  // ("Wicked Obsidian Dagger of Menace") and no separate base-type line. The
  // parser cannot know which words are the base, so resolve it from GGG's item
  // list now — before base implicits and identical stat twins are classified.
  // Otherwise the whole magic name is treated as the base, Obsidian Dagger's
  // bleeding implicit becomes "not filterable", and local/global crit twins are
  // resolved to the wrong GGG stat.
  if ((item.rarity === 'magic' || item.rarity === 'rare') && (!item.baseType || item.baseType === item.name)) {
    try {
      const items = await loadItems({ cacheDir, game });
      const resolved = baseFromName(item.name, items.bases) || baseFromName(item.baseType, items.bases);
      if (resolved) {
        item.baseType = resolved;
        item.typeLine = resolved;
      }
    } catch {
      /* item index is optional; the later base lookup still tries */
    }
  }

  // Publish the parsed item itself first: the price window can open with the
  // item and its raw stats while trade-stat resolution, item lookup, search and
  // fetch are still running. The full preview below replaces this with the
  // interactive stat filters; listings/prices arrive after the fetch.
  try {
    onParsed({
      ok: true,
      item,
      league,
      fromOcr,
      itemOnly: true,
      fetching: true,
      filters: [],
      listings: [],
      total: null,
      listingLimit,
      canLoadMore: false
    });
  } catch {
    /* a UI preview failure must not break the search */
  }

  // Corruption defaults: corrupted uniques/gems search the corrupted market;
  // rares and other gear are not forced into corrupted-only just because this
  // copy is corrupted. An explicit caller choice still wins.
  const effectiveCorruptedOnly =
    typeof corruptedOnly === 'boolean' ? corruptedOnly : defaultCorruptedOnly(item);
  // Currency uses a different API. PoE2 gems are searchable by type and gem
  // level through the normal item search; they are routed below.

  // GGG does not have a trade base called "Vestigial Astral Plate"; the type is
  // Astral Plate and the variant is a modifier flag. Keep the display name but
  // query the real base.
  const originalBase = String(item.baseType || '').trim();
  const variantBase = /^(?:Vestigial|Foulborn)\s+(.+)$/i.exec(originalBase);
  const lookupBase = cleanBaseForLookup(variantBase ? variantBase[1] : item.baseType);
  const baseInfo = game === 'poe1' ? poeDb.baseInfo(lookupBase) : null;
  let matrixBase = null;
  if (game === 'poe2' && lookupBase) {
    try {
      matrixBase = getMatrixEngine('poe2').base(lookupBase);
    } catch {
      matrixBase = null;
    }
  }
  if (baseInfo) {
    item.tradeBase = baseInfo.name;
    item.baseClass = baseInfo.type || null;
  } else if (game === 'poe2' && lookupBase && lookupBase !== originalBase) {
    // "Superior"/"Exceptional" are generated quality prefixes, not trade
    // base types. The same applies to other display-only prefixes cleaned
    // above; use the resolved base for exact-base searches and base-mode prices.
    item.tradeBase = matrixBase?.name || lookupBase;
  } else if (item.unidentified && lookupBase && !/^unidentified$/i.test(lookupBase)) {
    item.tradeBase = lookupBase;
  }
  item.baseTags = baseInfo?.tags || matrixBase?.tags || null;
  if (game === 'poe2') applyPoe2TradeQualityDps(item, matrixBase);
  // "Exceptional" is a generated state for Normal bases, not a separate trade
  // base. It grants quality above the base maximum or an extra augment socket.
  // Record which trait this item has so Price Check can search the same market
  // on the base's real trade type.
  if (game === 'poe2' && /^Exceptional\s+/i.test(originalBase)) {
    item.exceptional = true;
    if (isEquipment(item.itemClass || matrixBase?.class_name || '')) {
      const rawMaxQuality = Number(matrixBase?.properties?.max_quality);
      const maxQuality = Number.isFinite(rawMaxQuality) && rawMaxQuality > 0 ? rawMaxQuality : 20;
      const rawSocketLimit = Number(
        matrixBase?.socket_limit ?? matrixBase?.properties?.socket_limit
      );
      const socketLimit = Number.isFinite(rawSocketLimit) ? rawSocketLimit : null;
      const quality = Number(item.quality);
      const socketCount = Array.isArray(item.sockets) ? item.sockets.length : NaN;
      if (Number.isFinite(quality) && quality > maxQuality) {
        item.exceptionalQualityMin = quality;
      }
      if (
        Number.isFinite(socketCount) &&
        Number.isFinite(socketLimit) &&
        socketCount > socketLimit
      ) {
        item.exceptionalSocketMin = socketCount;
      }
      // The prefix always denotes one of the two bonuses. If a source did not
      // print the quality or sockets, keep the query on the exceptional market
      // rather than silently falling back to every base of this type.
      if (
        !Number.isFinite(item.exceptionalQualityMin) &&
        !Number.isFinite(item.exceptionalSocketMin)
      ) {
        item.exceptionalQualityMin = maxQuality + 1;
      }
    }
  }

  // Special bases (experimental bases such as Anarchic Spiritblade, and the
  // new Vaal bases such as Obsidian Dagger) carry build-defining implicits.
  // Searching the whole weapon category would throw those away, so they pin
  // their exact base in the query.
  const effectiveBaseImplicit = String(baseInfo?.implicit || matrixBase?.implicit || '');
  const specialBase = Boolean(
    baseInfo?.tags?.experimental_base ||
      matrixBase?.tags?.experimental_base ||
      matrixBase?.tags?.vaal_basetype
  );
  const baseGrantEngine =
    game === 'poe2'
      ? (() => {
          try {
            return getMatrixEngine('poe2');
          } catch {
            return null;
          }
        })()
      : null;
  const baseGrant =
    game === 'poe2' && baseGrantEngine
      ? sharedBaseGrant(
          baseGrantEngine,
          matrixBase?.name || item.tradeBase || lookupBase,
          effectiveBaseImplicit
        )
      : { has: false, shared: false, sharedKeys: new Set() };
  const baseImplicitText = effectiveBaseImplicit ? baseImplicitKey(effectiveBaseImplicit) : null;
  const baseImplicitLines = [];
  if (effectiveBaseImplicit) baseImplicitLines.push(...effectiveBaseImplicit.split(/\r?\n/));
  if (game === 'poe1' && lookupBase) {
    try {
      // Ambiguous base names (several Two-Toned Boots variants, etc.) can have
      // different implicits; collect every variant's implicit lines.
      baseImplicitLines.push(...getMatrixEngine('poe1').baseImplicitTexts(lookupBase));
    } catch {
      /* matrix is optional for parsing */
    }
  }
  const baseImplicitKeys = [...new Set(baseImplicitLines.map(baseImplicitKey).filter(Boolean))];
  if (game === 'poe2' && effectiveBaseImplicit) {
    // The matrix text can wrap a single implicit across lines ("... Corrupted
    // Blood on\nHit equal to ...") and some bases (Lament Amulet etc.) list
    // every variant on separate lines. Match both the joined text and each
    // stripped variant line so a parsed base implicit is never mistaken for an
    // unfilterable mod.
    const keys = new Set(baseImplicitKeys);
    const joined = baseImplicitKey(effectiveBaseImplicit);
    if (joined) keys.add(joined);
    for (const line of effectiveBaseImplicit.split(/\r?\n/)) {
      const stripped = line.replace(/^\{variant:\d+\}/, '').trim();
      const key = baseImplicitKey(stripped);
      if (key) keys.add(key);
    }
    baseImplicitKeys.splice(0, baseImplicitKeys.length, ...keys);
  }
  if (specialBase && effectiveBaseImplicit) {
    item.specialBase = true;
    item.baseImplicit = effectiveBaseImplicit;
  }
  // PoE2 Precursor Tablets print their mechanic and uses as two implicit lines.
  // The exact base already guarantees the mechanic; extract the uses count so it
  // becomes an editable "Uses remaining" filter instead of two unmatched lines.
  const isTabletItem =
    /^tablets?$/i.test(String(item.itemClass || '')) ||
    /^tablets?$/i.test(String(matrixBase?.class_name || '')) ||
    Boolean(matrixBase?.tags?.tower_augment);
  if (isTabletItem) {
    const usesMod = (item.mods || []).find((mod) =>
      /^\d+\s+uses? remaining$/i.test(String(mod.text || '').trim())
    );
    if (usesMod) {
      const uses = Number(String(usesMod.text).trim().match(/^(\d+)/)?.[1]);
      if (Number.isFinite(uses) && uses >= 0) item.tabletUses = uses;
    }
  }
  // Logbooks print "Area contains N additional Chest Markers" (plural) while
  // GGG's implicit stat is singular ("… additional Chest Marker").
  if (game === 'poe1' && /logbook/i.test(String(item.itemClass || ''))) {
    for (const mod of item.mods || []) {
      if (/additional Chest Markers\b/i.test(mod.text || '')) {
        mod.text = mod.text.replace(/additional Chest Markers\b/i, 'additional Chest Marker');
        if (mod.display) {
          mod.display = mod.display.replace(/additional Chest Markers\b/i, 'additional Chest Marker');
        }
      }
    }
  }

  // Unidentified uniques: the unique name is fixed, and the official trade site
  // accepts it as a name filter even for unidentified listings. The clipboard
  // may only show the base type, so resolve the candidates from the local unique
  // data: unique base -> auto-use its name; several candidates -> ask which one
  // (Awakened's "Which one?" flow); none -> fall back to base + Unidentified.
  let unidentifiedUniqueCandidates = [];
  if (item.rarity === 'unique' && item.unidentified) {
    const rawName = String(item.tradeName || item.name || '').trim();
    const baseName = String(item.baseType || '').trim();
    const placeholderName =
      !rawName ||
      /^unidentified$/i.test(rawName) ||
      rawName.toLowerCase() === baseName.toLowerCase() ||
      rawName.toLowerCase() === lookupBase.toLowerCase();
    try {
      unidentifiedUniqueCandidates = getMatrixEngine(game).unidentifiedUniqueCandidates(lookupBase);
    } catch {
      unidentifiedUniqueCandidates = [];
    }
    const wanted = typeof uniqueName === 'string' ? uniqueName.trim() : '';
    let chosen = '';
    if (wanted && !/^unidentified$/i.test(wanted)) {
      const match = unidentifiedUniqueCandidates.find(
        (candidate) => candidate.name.toLowerCase() === wanted.toLowerCase()
      );
      if (match) chosen = match.name;
      else if (!unidentifiedUniqueCandidates.length) chosen = wanted;
    }
    if (!chosen && !placeholderName) chosen = rawName;
    if (!chosen && unidentifiedUniqueCandidates.length === 1) chosen = unidentifiedUniqueCandidates[0].name;
    item.unidentifiedUniqueCandidates = unidentifiedUniqueCandidates.map((candidate) => candidate.name);
    if (chosen) {
      item.name = chosen;
      item.uniqueNameKnown = true;
    } else if (unidentifiedUniqueCandidates.length > 1) {
      return {
        ok: true,
        needsUnique: true,
        uniqueCandidates: item.unidentifiedUniqueCandidates,
        uniqueCandidateCards: unidentifiedUniqueCandidateCards(unidentifiedUniqueCandidates, game),
        uniqueName: null,
        previewOnly: Boolean(previewOnly),
        item,
        league,
        category: 'item',
        isWarrant: false,
        dust: null,
        dustUnknown: false,
        corruptedOnly: effectiveCorruptedOnly,
        exactBase: false,
        fractured: Boolean(item.fractured),
        fracturedOnly: false,
        filters: [],
        unmatched: [],
        fromOcr,
        listings: [],
        total: null,
        listingLimit,
        canLoadMore: false,
        nextListingCount: 0,
        reducedFrom: null,
        url: '',
        margin: 1,
        relaxed: false,
        widenLevel: 0,
        canWiden: false,
        statsCount: 0
      };
    }
  }

  // Local SQLite matrix: base, unique candidates and exact stat domains, before
  // any trade request. Recognition only attaches metadata; parsed mods stay.
  let matrixRecognition = null;
  if (game === 'poe1' || game === 'poe2') {
    if (item.rarity === 'unique' && item.name && !item.unidentified) {
      repairUniqueName(item, game, matrixBase?.name || item.baseType || lookupBase);
    }
    try {
      const recognitionItem =
        game === 'poe2' && item.tradeBase && item.tradeBase !== item.baseType
          ? { ...item, baseType: item.tradeBase }
          : item;
      matrixRecognition = getMatrixEngine(game).recognize(recognitionItem);
      if (game === 'poe1' && matrixRecognition.selectedUnique && !item.variant) {
        item.identifiedByStats = matrixRecognition.selectedUnique.name;
        item.name = matrixRecognition.selectedUnique.name;
      }
      item.matrixBase = matrixRecognition.base
        ? { name: matrixRecognition.base.name, class: matrixRecognition.base.class }
        : null;
    } catch {
      matrixRecognition = null;
    }
  }
  if (
    game === 'poe1' &&
    item.rarity === 'unique' &&
    !item.unidentified &&
    !item.variant &&
    !/^Replica\s/i.test(item.name || '') &&
    !matrixRecognition?.selectedUnique
  ) {
    const identified = poeDb.identifyUnique(item);
    if (identified && identified.score >= 0.5) {
      item.identifiedByStats = identified.name;
      item.name = identified.name;
    }
  }
  // Authoritative unique layout: names/bases are fixed, but OCR cannot tell an
  // implicit from a gem-support line. The cached layout supplies the real stat ids
  // and domains; OCR only supplies rolls.
  if (item.rarity === 'unique' && item.name && !item.unidentified) {
    // Some uniques share a name/base but swap one mod by variant (Replica
    // Dragonfang's Flight gem, Watcher's Eye aura). A cached single layout must
    // not overwrite the actual variant; those items use their parsed mods.
    const variantSensitive =
      /^Replica\s/i.test(item.name) ||
      /^Watcher'?s Eye$/i.test(item.name) ||
      // Prism of Belief's only explicit mod is a chosen skill option; a cached
      // single layout would pin one skill (e.g. Grim Feast) across all copies.
      /^Prism of Belief$/i.test(item.name) ||
      /foulborn|vestigial|relic/i.test(item.variant || '') ||
      /^(?:Vestigial|Foulborn)\s/i.test(item.baseType || '') ||
      item.mods.some((mod) => /Level of all .*Gems/i.test(mod.text));
    if (!variantSensitive) {
      let layout = getCachedUniqueLayout(item, { league, cacheDir, game });
      const reliableAdvanced = hasReliableAdvancedMods(item);
      if (
        !layout &&
        game === 'poe2' &&
        !reliableAdvanced &&
        item.mods.length &&
        !RUNTIME_ONLY_POE2_UNIQUE_LAYOUTS.has(String(item.name || '').toLowerCase())
      ) {
        const bundled = getBundledUniqueLayout(item, game);
        if (
          bundled &&
          item.mods.some((mod) =>
            bundled.mods.some((entry) => entry.template === templateOf(mod.text))
          )
        ) {
          layout = bundled;
        }
      }
      // The bundled unique database already knows each mod's implicit/explicit
      // domain and bounds. Use it immediately for copies without advanced
      // headers instead of waiting for a live GGG search+fetch. Newer base
      // variants (e.g. Runemastered) can share the mods stored on another row
      // with the same name, so fall back to the name-level row.
      if (
        !layout &&
        game === 'poe2' &&
        !reliableAdvanced &&
        item.mods.length &&
        !RUNTIME_ONLY_POE2_UNIQUE_LAYOUTS.has(String(item.name || '').toLowerCase())
      ) {
        let localUnique = matrixRecognition?.unique?.rows?.length
          ? matrixRecognition.unique
          : null;
        if (!localUnique) {
          try {
            localUnique = getMatrixEngine(game).uniqueDetailsByName(item.name);
          } catch {
            localUnique = null;
          }
        }
        const sameName =
          localUnique &&
          String(localUnique.name || '').toLowerCase() === String(item.name || '').toLowerCase();
        if (sameName) {
          const localLayout = layoutFromMatrix(localUnique);
          if (
            localLayout &&
            item.mods.some((mod) =>
              localLayout.mods.some((entry) => entry.template === templateOf(mod.text))
            )
          ) {
            layout = localLayout;
          }
        }
      }
      let knownUniqueName = false;
      if (game === 'poe2') {
        try {
          knownUniqueName = getMatrixEngine(game).hasUniqueName(item.name);
        } catch {
          knownUniqueName = false;
        }
      }
      // The bundled database may lag behind the live league. GGG's own identified
      // listings remain the fallback for copies that lack both a local match and
      // reliable advanced headers. A clipboard with advanced headers already
      // labels every mod (implicit/explicit/support) and supplies its roll
      // bounds, so the first check of an advanced unique must not wait for an
      // extra search+fetch.
      if (
        !layout &&
        game === 'poe2' &&
        item.mods.length &&
        !reliableAdvanced &&
        !knownUniqueName &&
        !previewOnly &&
        !RUNTIME_ONLY_POE2_UNIQUE_LAYOUTS.has(String(item.name || '').toLowerCase())
      ) {
        layout = await getUniqueLayout(item, { league, cacheDir, game });
      }
      if (layout) {
        // A layout that pins a "|option" stat must not be used to fabricate
        // mods for an unreadable copy, or every copy looks like that option.
        const optionLayout = (layout.mods || []).some((entry) => String(entry.statId || '').includes('|'));
        if (!(optionLayout && item.mods.length === 0)) {
          const originalMods = item.mods;
          applyLayout(item, layout, originalMods);
        }
      }
    }
  }
  // OCR tooltips have no advanced headers, so the parser guesses that the first
  // mod is an implicit. Only promote it when the unique's own matrix rows prove
  // it is a unique explicit modifier. Corruption implicits are not unique rows
  // and must stay implicit.
  if (
    fromOcr &&
    item.rarity === 'unique' &&
    !/^(?:Vestigial|Foulborn)\s/i.test(item.baseType || '')
  ) {
    const first = item.mods.find((mod) => mod.type === 'implicit');
    if (first) {
      const normalized = normalizeStat(first.text);
      const uniqueRow = matrixRecognition?.unique?.rows?.find(
        (row) => row.normalized === normalized && !row.implicit
      );
      if (uniqueRow) {
        first.type = 'explicit';
        first.label = null;
      }
    }
  }
  if (game === 'poe1' && item.rarity === 'unique' && !item.variant) {
    if (/^Vestigial\s/i.test(item.baseType || '')) item.variant = 'vestigial';
    else if (/^Foulborn\s/i.test(item.baseType || '')) item.variant = 'foulborn';
  }
  // Per-mod unique metadata: whether this row is a random choice/pool option,
  // an always-present fixed line, or a roll that varies on every copy. The
  // matrix knows all variants of a unique, so a 0-variable row like Zana's
  // "20% increased maximum Energy Shield" is still marked as a choice.
  const uniqueRowMeta = new Map();
  if (item.rarity === 'unique' && Array.isArray(matrixRecognition?.unique?.rows)) {
    for (const row of matrixRecognition.unique.rows) {
      const key = normalizeStat(row.text);
      if (!key) continue;
      const entry = uniqueRowMeta.get(key) || {
        choice: false,
        alwaysFixed: true,
        variable: false,
        appearsInAll: true,
        variantCount: row.variantCount || 1
      };
      entry.choice = entry.choice || Boolean(row.choice);
      entry.alwaysFixed = entry.alwaysFixed && Boolean(row.alwaysFixed);
      entry.variable = entry.variable || Boolean(row.variable);
      entry.appearsInAll = entry.appearsInAll && Boolean(row.appearsInAll);
      uniqueRowMeta.set(key, entry);
    }
  }
  for (const mod of item.mods || []) {
    const domains = game === 'poe1' ? poeDb.classifyText(mod.text) : [];
    if (domains.length) mod.domains = domains;
    const matrixStat = matrixRecognition
      ? matrixRecognition.stats.find(
          (stat) =>
            normalizeStat(stat.text) === normalizeStat(mod.text) &&
            String(stat.type || 'explicit') === String(mod.type || 'explicit')
        ) ||
        matrixRecognition.stats.find((stat) => normalizeStat(stat.text) === normalizeStat(mod.text))
      : null;
    if (matrixStat?.classification) {
      const classification = matrixStat.classification;
      mod.matrix = {
        domain: classification.domain,
        origin: classification.origin,
        confidence: classification.confidence,
        multiRoll: classification.multiRoll,
        tradeStatId: classification.tradeStat?.stat_id || null,
        rune: classification.rune || null
      };
      mod.domains = [...new Set([...(mod.domains || []), classification.domain, classification.origin].filter(Boolean))];
      // Trade stat IDs are resolved later by stats.resolveMod, which knows
      // whether the item needs the local variant (weapon attack speed) or the
      // global one. Do not inject the matrix's canonical ID here.
      if (classification.domain === 'socketed_gem_or_rune') mod.label = 'support';
      else if (
        (!mod.label || mod.label === 'explicit') &&
        classification.domain !== 'unknown_unclassified' &&
        classification.domain !== 'unique_explicit' &&
        !classification.domain.startsWith('explicit')
      ) {
        mod.label = classification.domain;
      }
    }
    if (item.variant && domains.includes(item.variant)) {
      mod.label = item.variant;
    } else if (
      (!mod.label || mod.label === 'explicit') &&
      domains.length === 1 &&
      domains[0] !== 'explicit' &&
      domains[0] !== 'unique_explicit'
    ) {
      mod.label = domains[0];
    }
    const meta = uniqueRowMeta.get(normalizeStat(mod.text));
    if (meta) mod.unique = meta;
  }
  // Corrupted items replace their base implicit with corruption outcomes. When
  // the clipboard has no advanced headers, the parser cannot tell those apart;
  // any PoE1 implicit that is not the base implicit is a corruption implicit.
  if (game === 'poe1' && item.corrupted) {
    for (const mod of item.mods || []) {
      if (mod.type !== 'implicit' || /^corrupted/i.test(String(mod.label || ''))) continue;
      // A base can print more than one implicit line (e.g. breach rings); match
      // against each known base implicit line, not the concatenated block.
      if (baseImplicitKeys.includes(baseImplicitKey(mod.text))) continue;
      mod.label = 'corrupted';
    }
  }
  const dust = game === 'poe1' && item.rarity === 'unique' ? uniqueDust(item) : null;
  const dustUnknown = game === 'poe1' && item.rarity === 'unique' && !Number.isFinite(item.itemLevel);
  // Mercenary Warrants print "Item Class: Map Fragments", but they are searched as
  // items (skill/support filters), not bulk currency. Check this before the fragment
  // routing below, which would otherwise swallow every warrant.
  const isWarrant = game === 'poe1' && isMercenaryWarrant(item);
  if (item.rarity === 'gem') {
    return priceGem(item, {
      league,
      cacheDir,
      game,
      onProgress,
      listingLimit,
      enabledIds,
      mins,
    maxs,
    corruptedOnly: effectiveCorruptedOnly,
    nonCorruptedOnly,
    gemLevelOverride,
    gemQualityOverride,
    socketEnabled,
    gemLevelEnabled,
    gemQualityEnabled,
    gemSocketsEnabled
  });
  }
  if (game === 'poe1' && /^wombgifts$/i.test(item.itemClass || '')) {
    return priceWombgift(item, { league, cacheDir, onProgress, listingLimit });
  }
  // Maps go through the stat pipeline like any other item: their mods are the price.
  // (priceMap remains for anything that still needs a body without stats.)
  if (shouldPriceAsCurrency(item, game)) {
    return priceCurrency(item, { league, cacheDir, onProgress, game });
  }

  // Kinds the trade item search cannot answer. Maps need their own tier/category
  // handling and currency uses the bulk exchange. Refusing here spends no request
  // at all — the earlier version searched maps with "Map (Tier 4)" as a base type
  // and burned requests to learn it was wrong.
  const unsupported = isWarrant ? null : unsupportedKind(item);
  if (unsupported) {
    const mismatch = gameMismatchFor(item, game);
    return {
      ok: false,
      reason: 'unsupported-kind',
      item,
      kind: unsupported,
      ...(mismatch
        ? {
            message: mismatch.message,
            gameMismatch: { activeGame: mismatch.activeGame, itemGame: mismatch.itemGame }
          }
        : {})
    };
  }

  const waitBeforeStart = cooldownFor(SEARCH_POLICY);
  const rateLimitedSeconds = waitBeforeStart > 5000 ? Math.ceil(waitBeforeStart / 1000) : 0;

  onProgress('stats');
  debugDir = cacheDir || null;
  const stats = await loadStats({ cacheDir, game });
  onProgress('stats-ready');

  if (game === 'poe1' && !item.unidentified && isClusterJewel(item)) {
    const plan = buildClusterPlan(item, stats, {
      enabledIds,
      mins,
      maxs,
      baseMode: Boolean(exactBase)
    });
    return priceWithBody(item, {
      league,
      cacheDir,
      onProgress,
      listingLimit,
      body: { query: plan.query, sort: { price: 'asc' } },
      meta: {
        ...plan.meta,
        filters: plan.filters,
        unmatched: plan.unmatched,
        dust
      }
    });
  }

  // Magic items print "<prefix> <base>" as their name and sometimes a class-ish
  // line that is not a base at all. Resolve the real base from GGG's item list.
  if (item.rarity === 'magic' || item.rarity === 'rare') {
    try {
      const items = await loadItems({ cacheDir, game });
      onProgress('items-ready');
      if (!items.bases.has(item.baseType)) {
        const resolved = baseFromName(item.name, items.bases) || baseFromName(item.baseType, items.bases);
        if (resolved) item.baseType = resolved;
      }
    } catch {
      /* item index is optional; base type stays as parsed */
    }
  }
  // New PoE1 charts print "Chart (Abyssal Plain)" while the trade base is
  // "AbyssalPlain" (disc: chart). Resolve the display name through GGG's item
  // list so the exact-base query uses the real type.
  if (game === 'poe1' && /^charts?$/i.test(item.itemClass || '')) {
    try {
      const items = await loadItems({ cacheDir, game });
      onProgress('items-ready');
      const wanted = String(item.baseType || item.typeLine || '').trim();
      const mapped =
        items.displayToType?.get(wanted.toLowerCase()) ||
        (items.bases.has(wanted) ? wanted : null);
      if (mapped) item.tradeBase = mapped;
    } catch {
      /* item index is optional; base type stays as parsed */
    }
  }

  // A Mercenary Warrant has no affixes at all: its skills and support gems are the
  // only meaningful lines, so skip the affix pipeline entirely for it.
  const fixedConditionalUnique =
    game === 'poe1' &&
    item.rarity === 'unique' &&
    item.mods.length > 0 &&
    item.mods.some((mod) => mod.condition) &&
    item.mods.every((mod) => !mod.bounds && !(Array.isArray(mod.parts) && mod.parts.length > 1));
  if (fixedConditionalUnique) item.fixedMods = true;

  // OCR-only fuzzy matching is restricted to templates that can actually spawn
  // on this base. Clipboard items never use the fuzzy fallback.
  let ocrFuzzyPool = null;
  if (
    fromOcr &&
    baseInfo &&
    (item.rarity === 'rare' || item.rarity === 'magic')
  ) {
    try {
      const pools = poeDb.eligibleMods(baseInfo.name, {
        rarity: item.rarity,
        ilvl: Number.isFinite(item.itemLevel) ? item.itemLevel : 100,
        influences: item.influences || []
      });
      const keys = new Set();
      for (const list of Object.values(pools)) {
        for (const mod of list) {
          for (const text of mod.texts || []) keys.add(normalizeText(text));
        }
      }
      if (keys.size) ocrFuzzyPool = keys;
    } catch {
      ocrFuzzyPool = null;
    }
  }

  // Ordered modifier lines eligible for stat resolution. A line may resolve on
  // its own, or consecutive lines may describe one official multi-line stat.
  // The generic sequence matcher decides that after the normal single-line
  // resolver has run; a matched span consumes its lines and takes the official
  // id/type from the index.
  const eligibleMods = isWarrant || fixedConditionalUnique
    ? []
    : item.mods.filter((mod) => {
        // Veiled placeholders are not stat text; the trade query represents
        // them with the veiled flag (and they remain recorded on item.mods).
        if (mod.type === 'veiled') return false;
        if (
          game === 'poe2' &&
          specialBase &&
          mod.type === 'implicit' &&
          baseImplicitKeys.length &&
          baseImplicitKeys.includes(baseImplicitKey(mod.text)) &&
          String(mod.text || '').includes('this Weapon')
        ) {
          // EE2's matcher is case-sensitive for this legacy base implicit;
          // the capitalized "this Weapon" line stays unmatched.
          return false;
        }
        // Tablet implicits are the base's fixed mechanic plus its remaining
        // uses. The base pin covers the mechanic and the property row below
        // covers uses; EE2 hides these from the exact tablet preset.
        if (
          isTabletItem &&
          mod.type === 'implicit' &&
          !/^Temple Tablet$/i.test(String(item.baseType || item.tradeBase || '')) &&
          !/^corrupted/i.test(String(mod.label || ''))
        ) {
          return false;
        }
        if (
          game !== 'poe2' &&
          specialBase &&
          mod.type === 'implicit' &&
          baseImplicitText &&
          baseImplicitKey(mod.text) === baseImplicitText
        ) {
          return false;
        }
        return true;
      });

  const resolveModEntry = (mod, { exactOnly = false } = {}) => {
    const mapFractured = game !== 'poe2' || ee2Poe2Preset(item) === 'pseudo';
    let effective = normalSearchMod(mod, { baseMode, game, mapFractured });
    // Pale Sovereign's Demand prints its random affinity grants as plain
    // lines without an advanced-tooltip header. The parser can only guess
    // "implicit"; without a bundled unique layout the PoE2 rune fallback
    // would then label these unique explicit modifiers as runes (and the
    // rune default-filter rules could drop them). They are always unique
    // explicit stats, not socketed runes.
    if (
      game === 'poe2' &&
      item.rarity === 'unique' &&
      /Pale Sovereign's Demand/i.test(item.name || '') &&
      /^Grants (?:Lesser|Moderate|Greater) .+ Affinity$/i.test(effective.text || '')
    ) {
      effective = { ...effective, type: 'explicit', label: 'unique', domain: 'unique_explicit' };
    }
    const preferLocal = preferLocalStat(item.itemClass, effective.text, effective.type, game);
    if (
      game === 'poe2' &&
      /jewel/i.test(String(item.itemClass || '')) &&
      effective.type === 'explicit'
    ) {
      const keystoneOption =
        EE2_POE2_STAT_METADATA.jewelKeystoneOptionWordings?.[
          normalizeText(effective.text)
        ];
      if (keystoneOption) {
        return {
          mod: effective,
          presence: false,
          stat: {
            id: keystoneOption.id,
            text: effective.text,
            type: 'explicit',
            confidence: 'exact'
          }
        };
      }
    }

    if (effective.condition) {
      return { mod: effective, stat: null };
    }
    if (game === 'poe2' && effective.type === 'corrupted') {
      // Legacy parsed corruption without a known enchant mapping.
      return { mod: effective, stat: null };
    }
    if (effective.type === 'unknown') {
      return { mod: effective, stat: null };
    }
    // On a PoE2 base with no implicit of its own, an implicit line is
    // normally a socketed rune/soul core. GGG indexes those in the rune
    // group, not the base-implicit group.
    if (
      game === 'poe2' &&
      effective.type === 'implicit' &&
      !effective.statId &&
      !effective.label &&
      !(baseImplicitText && baseImplicitKey(effective.text) === baseImplicitText) &&
      !baseImplicitKeys.includes(baseImplicitKey(effective.text))
    ) {
      const runeStat = resolveMod(effective, stats.index, 'rune', {
        preferLocal: preferLocalStat(item.itemClass, effective.text, 'rune', game),
        game,
        ocr: fromOcr,
        fuzzyPool: ocrFuzzyPool,
        exactOnly
      });
      if (runeStat) {
        let rune = effective.matrix?.rune || null;
        if (!rune) {
          try {
            rune = getMatrixEngine(game).runeInfo(effective.text, effective.values);
          } catch {
            rune = null;
          }
        }
        return {
          mod: {
            ...effective,
            type: 'rune',
            label: 'rune',
            matrix: { ...(effective.matrix || {}), rune }
          },
          stat: runeStat
        };
      }
    }
    if (effective.statId) {
      const stat = stats.byId.get(effective.statId);
      return {
        mod: effective,
        // A layout stat id comes from an actual GGG listing, so it is
        // valid even when the local stat table has not cached this
        // unique-only stat yet.
        stat: stat
          ? { id: stat.id, text: stat.text, type: effective.type, confidence: 'exact' }
          : {
              id: effective.statId,
              text: effective.text,
              type: effective.type,
              confidence: 'exact'
            }
      };
    }
    if (game === 'poe2') {
      const charmSlot = poe2CharmSlotTarget(effective, item);
      if (charmSlot) {
        const stat = stats.byId.get(charmSlot.id);
        return {
          mod: effective,
          stat: {
            id: charmSlot.id,
            text: stat?.text || charmSlot.text,
            type: stat?.type || charmSlot.type,
            confidence: 'exact'
          }
        };
      }
    }
    return {
      mod: effective,
      presence: Boolean(effective.unscalable && !effective.values?.length && !effective.bounds),
      // Pure Talent and similar uniques print one combined trade stat
      // ("While your Passive Skill Tree connects…") with no individual
      // effect filters. Keep every effect line visible as read-only.
      stat: effective.condition
        ? null
        : (() => {
            // The matrix uses the POB data's own trade hashes and, with
            // item base tags, disambiguates identical stat texts (wand /
            // staff / focus "#% more Spell Damage"). Prefer that ID when
            // it exists in the current game's trade stat table; the text
            // resolver remains the fallback for legacy/unknown rows.
            const matrixId = effective.matrix?.tradeStatId;
            const contextOnlyName = /^(?:Dusk Vigil|Ashcaller|The Searing Touch)$/i.test(
              String(item.name || item.tradeName || '').trim()
            );
            const matrixEntry = matrixId ? stats.byId.get(matrixId) : null;
            const contextHash = contextualStatHash(effective.text, {
              itemClass: item.itemClass || null,
              baseType: item.baseType || null,
              itemName: item.name || item.tradeName || null,
              itemTags: item.tags || null,
              requestedType: effective.type
            });
            const matrixContextMatch =
              !contextHash ||
              matrixEntry?.id === contextHash ||
              String(matrixEntry?.id || '').endsWith(`stat_${contextHash}`);
            const preserveSearchSource =
              game === 'poe2' && SOURCE_SPECIFIC_SEARCH_TYPES.has(effective.type);
            // Unique-layout/matrix trade ids are sometimes the global twin
            // (Twyzel's "Adds # to # Physical Damage" is the clearest case).
            // A weapon's own damage, speed, accuracy and leech must resolve
            // through the local twin first, so do not let a non-local matrix
            // hint bypass the local-aware text resolver.
            const matrixNeedsLocalTwin =
              preferLocal && !/\(Local\)/i.test(String(matrixEntry?.text || ''));
            if (
              !preserveSearchSource &&
              !contextOnlyName &&
              !matrixNeedsLocalTwin &&
              matrixEntry &&
              matrixContextMatch &&
              matrixEntryAllowed(effective, matrixEntry) &&
              normalizeStat(matrixEntry.text) === normalizeStat(effective.text) &&
              (game !== 'poe2' ||
                literalKeyVariants(effective.text).includes(normalizeLiteralText(matrixEntry.text)))
            ) {
              const entry = matrixEntry;
              const duplicateAlternatives =
                effective.sourceType
                  ? []
                  : EE2_POE2_STAT_METADATA.tradeIdAlternatives?.[
                      `${entry.type || effective.type}:${entry.id}`
                    ] || [];
              return {
                id: entry.id,
                text: entry.text,
                type: entry.type || effective.type,
                confidence: 'exact',
                ...(duplicateAlternatives.length > 1
                  ? { alternatives: duplicateAlternatives }
                  : {})
              };
            }
            return resolveMod(effective, stats.index, effective.type, {
              preferLocal,
              game,
              ocr: fromOcr,
              fuzzyPool: ocrFuzzyPool,
              itemClass: item.itemClass || null,
              baseType: item.baseType || null,
              itemName: item.name || item.tradeName || null,
              exactOnly
            });
          })()
    };
  };

  let resolutions = eligibleMods.length
    ? resolveModSequence(eligibleMods, {
        resolveLine: (mod) => resolveModEntry(mod),
        // A joined span is only accepted from the official index (or an exact
        // matrix mapping): offline aliases and fuzzy guesses must not assemble a
        // multi-line stat that GGG does not list.
        resolveSpan: (joined) => resolveModEntry(joined, { exactOnly: true })
      })
    : [];
  const propertyResolutions = resolutions.slice();
  // Every printed affix remains a visible, independently toggleable row beside
  // the derived property totals (Spirit, defence, DPS). The totals are useful
  // shortcuts, but hiding the actual local defence/Spirit rolls behind them
  // made it impossible to search or inspect those rolls directly.

  // A base implicit the trade stat table cannot express (e.g. Obsidian Dagger's
  // "Ambushing Hits with this weapon inflict Bleeding") is not "unfilterable":
  // it is guaranteed by the base type. Pin that base and report it separately
  // instead of listing it under unmatched mods.
  // Grants/charm slots shared by most of the class (every Trap grants Shrapnel
  // Trap, shields grant Raise Shield/Parry, belts have Charm Slots) are already
  // represented by the category search and the granted-skill line. They must not
  // force the exact base, and the unfilterable Shrapnel Trap grant must not show
  // up as "read but not filterable". Base-specific implicits (Obsidian Dagger,
  // Volatile Wand, …) keep the old exact-base treatment.
  const sharedGrantEntries =
    game === 'poe2' && baseGrant.shared
      ? resolutions.filter(
          (entry) =>
            !entry.stat &&
            baseImplicitKeys.length &&
            baseGrant.sharedKeys.has(baseImplicitKey(entry.mod.text))
        )
      : [];
  const unresolvedBaseImplicit =
    game === 'poe2' && !baseGrant.shared
      ? resolutions.filter(
          (entry) =>
            !entry.stat &&
            baseImplicitKeys.length &&
            baseImplicitKeys.includes(baseImplicitKey(entry.mod.text)) &&
            !sharedGrantEntries.includes(entry)
        )
      : [];
  if (unresolvedBaseImplicit.length) {
    item.specialBase = true;
    const variantImplicit = /\{variant:\d+\}/.test(effectiveBaseImplicit);
    item.baseImplicit =
      item.baseImplicit ||
      (variantImplicit
        ? unresolvedBaseImplicit.map((entry) => entry.mod.text).join('\n')
        : effectiveBaseImplicit || unresolvedBaseImplicit.map((entry) => entry.mod.text).join('\n'));
    resolutions = resolutions.filter(
      (entry) => !unresolvedBaseImplicit.includes(entry) && !sharedGrantEntries.includes(entry)
    );
  } else if (sharedGrantEntries.length) {
    resolutions = resolutions.filter((entry) => !sharedGrantEntries.includes(entry));
  }

  if (isWarrant) {
    for (const mod of mercenaryMods(item, stats)) {
      resolutions.push({
        mod,
        stat: { id: mod.mercenaryId, text: mod.text, type: 'mercenary', confidence: 'exact' }
      });
    }
  }

  const fixedTexts = new Set();
  const poe2PresetForGrouping = game === 'poe2' ? ee2Poe2Preset(item) : null;
  const poe2GroupingCategory =
    game === 'poe2' ? categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '' : '';
  const poe2TabletExact =
    poe2PresetForGrouping === 'exact' && poe2GroupingCategory === 'map.tablet';
  let grouped = groupFilters(resolutions, stats, {
    // PoE2's active preset decides whether pseudo aggregation exists at all:
    // the pseudo preset (rare/magic, identified uniques) gets it; exact-preset
    // categories (normal items, flasks, waystones, tablets, relics) do not.
    pseudo:
      game === 'poe2'
        ? (poe2PresetForGrouping === 'pseudo' &&
            !(item.rarity === 'unique' && ee2Poe2GetMaxSockets(item) > 0)) ||
          poe2TabletExact
        : item.rarity !== 'unique',
    fixedTexts,
    game
  });
  if (game === 'poe2' && ee2Poe2Preset(item) === 'pseudo' && baseMode !== true) {
    // initUiModFilters converts Fractured/Desecrated/Crafted calculations to
    // the Explicit family whenever that family exists for the same stat. GGG's
    // trade site then sums them with ordinary explicit rolls of that stat.
    const modifiableForEe2 =
      !item.corrupted && !item.twiceCorrupted && !item.mirrored && !item.sanctified;
    const remappedGroups = [];
    for (const group of grouped) {
      const match = /^(fractured|desecrated|crafted)\.(.*)$/.exec(String(group.id || ''));
      if (!match) {
        remappedGroups.push(group);
        continue;
      }
      const explicitId = `explicit.${match[2]}`;
      if (!stats.byId.has(explicitId)) {
        remappedGroups.push(group);
        continue;
      }
      const oldKey = group.key;
      const mappedOrIds = group.orIds?.map((entry) => {
          const alt = /^(fractured|desecrated|crafted)\.(.*)$/.exec(String(entry || ''));
          const mapped = alt ? `explicit.${alt[2]}` : entry;
          return stats.byId.has(mapped) ? mapped : entry;
        });
      const mappedKey =
        oldKey && oldKey.startsWith(`${match[1]}.`)
          ? `explicit.${oldKey.slice(match[1].length + 1)}`
          : oldKey === match[0]
            ? explicitId
            : explicitId;
      if (modifiableForEe2 && String(group.id || '').includes('|')) {
        // initUiModFilters keeps BOTH the mapped explicit calculation and the
        // original Fractured/Desecrated/Crafted source calculation for a
        // modifiable item.
        remappedGroups.push(group);
        remappedGroups.push({
          ...group,
          id: explicitId,
          key: mappedKey,
          ...(mappedOrIds ? { orIds: mappedOrIds } : {})
        });
      } else {
        group.id = explicitId;
        if (mappedOrIds) group.orIds = mappedOrIds;
        group.key = mappedKey;
        remappedGroups.push(group);
      }
    }
    grouped = remappedGroups;
    if (modifiableForEe2) {
      const sourceFamilyClones = [];
      for (const group of grouped) {
        if (
          !String(group.id || '').startsWith('explicit.') ||
          !String(group.id || '').includes('|')
        ) {
          continue;
        }
        const families = new Set(
          (group.mods || [])
            .map((mod) => mod.sourceType)
            .filter((family) => ['fractured', 'desecrated', 'crafted'].includes(family))
        );
        for (const family of families) {
          const originalId = `${family}.${String(group.id).slice('explicit.'.length)}`;
          if (!stats.byId.has(originalId)) continue;
          if (grouped.some((candidate) => candidate.id === originalId)) continue;
          const originalOrIds = group.orIds?.map((entry) => {
            if (!String(entry).startsWith('explicit.')) return entry;
            const candidate = `${family}.${String(entry).slice('explicit.'.length)}`;
            return stats.byId.has(candidate) ? candidate : entry;
          });
          sourceFamilyClones.push({
            ...group,
            id: originalId,
            key: `${family}${String(group.key || '').slice('explicit'.length)}`,
            ...(originalOrIds ? { orIds: originalOrIds } : {})
          });
        }
      }
      if (sourceFamilyClones.length) grouped.push(...sourceFamilyClones);
    }
  }
  if (game === 'poe2' && item.rarity === 'unique' && item.corrupted) {
    for (const group of grouped) {
      const vaalBounds = poe2VaalFixedRollBounds(item, group);
      if (!vaalBounds) continue;
      group.vaalVariant = true;
      group.bounds = { ...vaalBounds };
      group.ee2SignedBounds = { ...vaalBounds };
    }
  }
  if (game === 'poe2' && item.rarity === 'unique') {
    const keepUniqueRunes = /^(?:Morior Invictus|Darkness Enthroned)$/i.test(
      String(item.name || item.tradeName || '').trim()
    );
    grouped = grouped.filter((group) => {
      if (isCharmSlotGroup(group)) return true;
      if (
        /^mageblood$/i.test(String(item.name || item.tradeName || '').trim()) &&
        /^explicit\.stat_264262054(?:\||$)/.test(String(group.id || ''))
      ) {
        return true;
      }
      if (
        !keepUniqueRunes &&
        (group.rune ||
          (group.mods || []).some((mod) => mod.type === 'rune' || mod.label === 'rune')) &&
        !/^Destroys all Augment Sockets/i.test(String(group.text || '')) &&
        !(group.mods || []).some(
          (mod) =>
            mod.annotated === true ||
            /^(?:soulcore|augment|addedrune)$/i.test(String(mod.label || ''))
        )
      ) {
        // Keep actual socketed rune/soul-core rows (tagged by the clipboard or
        // an advanced header). Runeforged unique powers are inherent rune-like
        // stats, not socketed items, so they remain out of the unique price UI.
        return false;
      }
      return !ee2Poe2HiddenUniqueGroup(group, item);
    });
  }
  if (game === 'poe2') {
    const groupCategory = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
    if (groupCategory === 'map.waystone') {
      const explicitMods = (item.mods || [])
        .map((mod, index) => ({ mod, index }))
        .filter(({ mod }) => mod.type === 'explicit' || mod.type === 'fractured');
      const explicitCount = new Set(
        explicitMods.map(({ mod, index }) =>
          mod.affixId !== null && mod.affixId !== undefined
            ? `affix:${mod.affixId}:${mod.affix || ''}`
            : `line:${index}`
        )
      ).size;
      if (explicitCount >= 8) {
        const id = 'pseudo.pseudo_number_of_affix_mods';
        const target = stats.byId.get(id);
        grouped.push({
          id,
          key: id,
          pseudo: true,
          aggregatedExplicit: false,
          text: target?.text || '# Modifiers',
          display: target ? withValue(target.text, explicitCount) : `${explicitCount} Modifiers`,
          tier: null,
          mercenary: null,
          linkGroup: null,
          rolls: [explicitCount],
          bands: [],
          parts: [],
          mods: [],
          roll: explicitCount,
          ee2SignedRoll: explicitCount,
          ee2SignedBounds: null,
          bounds: null,
          zeroRange: true
        });
      }
      grouped = grouped.filter((group) => {
        if (isCharmSlotGroup(group)) return true;
        if (group.id === 'pseudo.pseudo_number_of_affix_mods') return true;
        return (group.mods || []).some((mod) => mod.type === 'desecrated');
      });
    } else {
      const secondaryResistancePseudos = new Set([
        'pseudo.pseudo_total_fire_resistance',
        'pseudo.pseudo_total_cold_resistance',
        'pseudo.pseudo_total_lightning_resistance',
        'pseudo.pseudo_total_all_elemental_resistances'
      ]);
      if (!poe2TabletExact) {
        grouped = grouped.filter((group) => !secondaryResistancePseudos.has(group.id));
      }
      // EE2 hides a lone rune/augment chaos-resistance pseudo row
      // ("filters.hide_crafted_chaos"); it is only the socketed addition.
      grouped = grouped.filter(
        (group) =>
          !(
            group.id === 'pseudo.pseudo_total_chaos_resistance' &&
            (group.mods || []).length === 1 &&
            (group.mods || []).every(
              (mod) =>
                mod.type === 'rune' ||
                mod.label === 'rune' ||
                mod.type === 'augment' ||
                mod.type === 'addedAugment'
            )
          )
      );
      if (ee2Poe2Preset(item) === 'pseudo') {
        grouped = grouped.filter((group) => {
          const mods = group.mods || [];
          const allSkill = mods.length > 0 && mods.every((mod) => mod.type === 'skill');
          if (allSkill && Number(group.roll) < 19 && item.rarity !== 'unique') return false;
          const allEnchant = mods.length > 0 && mods.every((mod) => mod.type === 'enchant');
          if (
            item.rarity !== 'unique' &&
            allEnchant &&
            /Allocates\b/i.test(String(group.text || '')) &&
            (groupCategory === 'accessory.amulet' || groupCategory === 'accessory.ring') &&
            !item.corrupted &&
            !item.mirrored &&
            !item.sanctified
          ) {
            const highValue = mods.some((mod) =>
              EE2_POE2_STAT_METADATA.highValueAnointmentWordings.includes(normalizeText(mod.text))
            );
            if (!highValue) return false;
          }
          return true;
        });
      }
    }
  }
  if (game === 'poe2' && ee2Poe2Preset(item) === 'exact') {
    const emptyModifier = ee2Poe2EmptyModifierGroup(item, grouped, stats);
    if (emptyModifier) grouped.push(emptyModifier);
  }
  grouped.push(...poe2UnrevealedModifierGroups(item, stats));
  const excludedPropertyMods = new Set();
  if (game === 'poe2' && baseMode !== true && Array.isArray(enabledIds)) {
    const enabled = new Set(enabledIds);
    for (const group of grouped) {
      const runeGroup =
        Boolean(group.rune) ||
        (group.mods || []).some(
          (mod) =>
            mod.type === 'rune' ||
            mod.label === 'rune' ||
            String(mod.matrix?.domain || '') === 'rune'
        );
      if (!runeGroup || enabled.has(groupKey(group))) continue;
      for (const mod of group.mods || []) excludedPropertyMods.add(mod);
    }
  }
  const propertyRows = propertyFilterRows(item, {
    // Base mode searches the fractured identity, never toggled property rows
    // inherited from the stats-mode selection.
    enabledIds: baseMode === true ? [] : enabledIds,
    mins,
    maxs,
    ocr: fromOcr,
    game,
    resolutions: propertyResolutions,
    excludedMods: excludedPropertyMods,
    socketEnabled: baseMode === true ? false : Boolean(socketEnabled)
  });
  // Every actual affix stays visible beside the property rows it feeds.
  // DPS/defence totals are aggregates and must never hide the real roll the
  // player needs to search (for example a T1 "Adds # to # Physical Damage"
  // prefix must remain an individually enable-able row beside Phys. DPS).
  const heistGroups = blueprintGroups(item);
  grouped.push(...heistGroups);
  const logbookGroups = game === 'poe1' ? poe1LogbookGroups(item, stats) : [];
  grouped.push(...logbookGroups);
  // Match the in-game reading order: implicit, prefixes, suffixes, crafted.
  // Unique modifiers have no affix side, so they stay in their original order.
  const groupRank = (group) => {
    const mods = group.mods || [];
    // Rune/soul-core rolls print above the base implicit in PoE2 and must stay
    // at the top of the price-check filter list as well.
    if (
      group.rune ||
      mods.some((mod) => mod.type === 'rune' || mod.label === 'rune')
    ) {
      return -1;
    }
    if (mods.some((mod) => /^crafted$/i.test(String(mod.label || '')) || mod.type === 'crafted' || mod.sourceType === 'crafted')) {
      return 3;
    }
    if (mods.some((mod) => mod.affixType === 'prefix' || mod.label === 'prefix')) return 1;
    if (mods.some((mod) => mod.affixType === 'suffix' || mod.label === 'suffix')) return 2;
    if (mods.length && mods.every((mod) => mod.type === 'implicit')) return 0;
    return 1.5;
  };
  grouped.sort((a, b) => groupRank(a) - groupRank(b));
  if (game === 'poe2' && item.rarity === 'unique' && item.corrupted) {
    for (const group of grouped) {
      // Keep the normal printed band for display only ("!" outside range); the
      // query must never clamp a corrupted roll (e.g. 110 on a 50-100 mod) back
      // into the normal band.
      group.normalBounds = group.bounds ? { ...group.bounds } : null;
      group.corrupted = true;
      group.bounds = null;
    }
  }

  // undefined = first look at this item, so tick the valuable rows; an explicit
  // array (even empty) is the user's own choice.
  const viscera = /^viscera$/i.test(item.itemClass || '');
  const isMap = /^maps$/i.test(item.itemClass || '');
  const isCharm = game === 'poe2' && /^charms?$/i.test(String(item.itemClass || ''));
  const endgameItem =
    isEndgameClass(item.itemClass, game) ||
    Boolean(matrixBase && isEndgameClass(matrixBase.class_name, game)) ||
    isTabletItem;
  // Implicits that are not guaranteed by the base (relic mods, logbook/biome
  // lines, Inscribed Ultimatum/Trial Coin level lines, corrupted implicits) are
  // part of the item being priced and must default-tick. Base-guaranteed
  // implicits stay optional because the exact base (or category) defines them.
  const isBaseImplicit = (text) => {
    const key = baseImplicitKey(text);
    if (!key) return false;
    return baseImplicitKeys.some(
      (baseKey) => baseKey === key || baseKey.includes(key) || key.includes(baseKey)
    );
  };
  // PoE2 endgame implicits (relic rolls, logbook level lines, ultimatum/trial
  // lines, breachstone level) and PoE1 rolled implicits (relic rolls, heist
  // equipment, grafts, tinctures) are part of the searchable item. PoE1
  // logbooks print several areas' implicits on one item, so those stay
  // available but optional; area/faction/Underground defaults are added above.
  const poe1ImplicitItem =
    game === 'poe1' &&
    !isMap &&
    !/logbook/i.test(String(item.itemClass || '')) &&
    (endgameItem || /tincture|charm/i.test(String(item.itemClass || '')));
  const randomImplicitIds =
    (game === 'poe2' && endgameItem) || poe1ImplicitItem
      ? grouped
          .filter((group) =>
            (group.mods || []).some(
              (mod) => mod.type === 'implicit' && !isBaseImplicit(mod.text)
            )
          )
          .map(groupKey)
      : [];
  // A ranged base implicit (e.g. "(70-100)% increased Elemental Damage with
  // Melee Weapons", Heist equipment, Grafts) is rolled per item even though
  // the base is pinned; tick it so the search constrains the roll.
  const baseImplicitSource = effectiveBaseImplicit || baseImplicitLines.join('\n');
  const baseImplicitRolled =
    /(?:\d+(?:\.\d+)?)\s*[-\u2013]\s*(?:\d+(?:\.\d+)?)/.test(baseImplicitSource) ||
    baseImplicitSource.includes('#');
  const rolledBaseImplicitIds =
    poe1ImplicitItem && baseImplicitRolled
      ? grouped
          .filter((group) =>
            (group.mods || []).some(
              (mod) => mod.type === 'implicit' && isBaseImplicit(mod.text)
            )
          )
          .map(groupKey)
      : [];
  // A fresh clipboard read can arrive as an empty selection from an older
  // renderer state. For uniques that means "use the defaults", not "price with
  // no filters"; a real manual search has values or a non-empty selection.
  if (
    !ignoreStats &&
    item.rarity === 'unique' &&
    Array.isArray(enabledIds) &&
    enabledIds.length === 0 &&
    Object.keys(mins).length === 0 &&
    Object.keys(maxs).length === 0
  ) {
    enabledIds = undefined;
  }
  // A normal item with explicit mods is a grown/crafted base (Simplex Amulet from a
  // Wombgift, for example); its explicit rolls are what the market prices.
  const grownBase = item.rarity === 'normal' && item.mods.some((mod) => mod.type === 'explicit');
  // A normal base whose only extra mods are enhancements (e.g. Twisted Amulet
  // with two instilled notables) is priced by those allocations, not by the
  // bare base. Treat it like a grown item so the enchant rows are ticked.
  const enchantedBase = item.rarity === 'normal' && item.mods.some((mod) => mod.type === 'enchant');
  const rolledMap = isMap && item.mods.some((mod) => mod.type === 'explicit');
  const weaponFamily = weaponKind(item, game);
  // Reference default policy: non-unique weapons use the same Tier 1–2
  // explicit + non-explicit-family rules as every other rare/magic item.
  // Their weapon summary properties are still enabled separately above.
  const weaponAffixDefaults = false;
  const poe2PresetMode = game === 'poe2' ? ee2Poe2Preset(item) : null;
  const poe2DefaultCategory =
    game === 'poe2' ? categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '' : '';
  const baseModeFracturedKeys =
    game === 'poe2' && baseMode === true
      ? grouped
          .filter(
            (group) =>
              !group.pseudo &&
              (group.fractured === true ||
                (group.mods || []).some(
                  (mod) => mod.type === 'fractured' || mod.sourceType === 'fractured'
                ))
          )
          .map(groupKey)
      : [];
  let defaultIds =
    enabledIds === undefined
      ? allStats && item.rarity !== 'unique'
        ? // Builds Trade: every printed, searchable stat is part of the
          // imported query. The old curated default ticked only "valuable"
          // rows, silently dropping Endurance Charges, Strength and other
          // modifiers from Builds searches. The user can still untick rows in
          // Trade Search; nothing is removed before they see it.
          grouped.map(groupKey)
        : game === 'poe2'
          ? poe2PresetMode === 'pseudo'
            ? selectPoe2PseudoDefaultIds(grouped, item)
            : poe2PresetMode === 'exact'
              ? selectPoe2ExactDefaultIds(grouped, item, { category: poe2DefaultCategory })
              : poe2PresetMode === 'mageblood'
                ? grouped.map(groupKey)
                : []
          : item.rarity === 'unique'
        ? // Reference unique defaults: exact-family rules for items with many
          // rows, all rows for small unique windows (<=3).
          selectUniqueDefaultIds(grouped, item, { isBaseImplicit })
        : weaponAffixDefaults
          ? selectWeaponDefaultIds(grouped, item, game)
          : item.rarity === 'rare' ||
              item.rarity === 'magic' ||
              viscera ||
              grownBase ||
              rolledMap ||
              enchantedBase
            ? selectRareDefaultIds(grouped, item, { isMap, isBaseImplicit })
            : []
      : enabledIds;
  // The renderer's Base switch asks for the base's permanently fractured
  // identity. Always tick every real fractured stat row there, independent of
  // the stats-mode selection/history. (Exact base-only in Stats mode is not
  // baseMode and keeps its ordinary explicit-family selection.)
  if (game === 'poe2' && baseMode === true) defaultIds = baseModeFracturedKeys;
  // Endgame items (waystones, logbooks, relics, tablets, ultimatums, …) are
  // priced by every explicit modifier, not just the top-scored affixes. Keep
  // them all ticked by default; users can still untick individual rows.
  if (game !== 'poe2' && enabledIds === undefined && !weaponAffixDefaults && endgameItem) {
    const secondaryResistancePseudos = new Set([
      'pseudo.pseudo_total_fire_resistance',
      'pseudo.pseudo_total_cold_resistance',
      'pseudo.pseudo_total_lightning_resistance',
      'pseudo.pseudo_total_all_elemental_resistances'
    ]);
    const endgameMods = grouped
      .filter(
        (group) =>
          (group.mods || []).some((mod) => mod.type !== 'implicit') &&
          !secondaryResistancePseudos.has(group.id)
      )
      .map(groupKey);
    defaultIds = [...new Set([...defaultIds, ...endgameMods])];
  }
  // Charms are a property-style category: their implicit effect defines the
  // product, so enable every resolved row even for a normal (white) charm.
  if (game !== 'poe2' && enabledIds === undefined && !weaponAffixDefaults && isCharm) {
    defaultIds = [...new Set([...defaultIds, ...grouped.map(groupKey)])];
  }
  // Corruption implicits are part of the item's identity even on magic/rare/map
  // items; keep them ticked regardless of the normal rarity defaults.
  if (game !== 'poe2' && enabledIds === undefined && !weaponAffixDefaults) {
    const corruptedIds = grouped
      .filter((group) => group.mods.some((mod) => /^corrupted/i.test(String(mod.label || ''))))
      .map(groupKey);
    defaultIds = [...new Set([...corruptedIds, ...defaultIds])];
  }
  if (game !== 'poe2' && enabledIds === undefined && !weaponAffixDefaults && randomImplicitIds.length) {
    defaultIds = [...new Set([...defaultIds, ...randomImplicitIds])];
  }
  if (game !== 'poe2' && enabledIds === undefined && !weaponAffixDefaults && rolledBaseImplicitIds.length) {
    defaultIds = [...new Set([...defaultIds, ...rolledBaseImplicitIds])];
  }
  // Logbook area/faction identity and the extra Underground Area are what the
  // buyer is shopping for; tick them by default. Rolled regional implicits stay
  // optional (a logbook prints several areas' rolls at once).
  if (game !== 'poe2' && enabledIds === undefined && !weaponAffixDefaults && logbookGroups.length) {
    const undergroundIds = grouped
      .filter((group) => group.id === 'implicit.stat_1160596338')
      .map(groupKey);
    defaultIds = [
      ...new Set([...defaultIds, ...logbookGroups.map(groupKey), ...undergroundIds])
    ];
  }
  // Elemental resistance is a default price dimension for every non-unique
  // item (magic rings included), even when the only roll is an implicit.
  if (game !== 'poe2' && enabledIds === undefined && !weaponAffixDefaults && !isMap) {
    const pseudoResistance = grouped
      .filter(
        (group) =>
          group.pseudo &&
          group.id === 'pseudo.pseudo_total_elemental_resistance' &&
          (group.roll > 0 || group.bounds)
      )
      .map(groupKey);
    defaultIds = [...new Set([...defaultIds, ...pseudoResistance])];
  }
  // Support gems follow their skill in the clipboard when it prints links, but the
  // order is not guaranteed; never drop a support from the query because its skill
  // is unticked — the user's ticks are the truth.
  // Map defaults mirror the reference map branch: no explicit/pseudo stat is
  // ticked on first view (Builds Trade's allStats mode keeps every row).
  if (game !== 'poe2' && enabledIds === undefined && isMap && !allStats) defaultIds = [];
  // Charm Slots are an identity stat: always ticked and exact at the item's
  // printed count, even if a caller's selection omitted the row or a preset
  // (base mode, Builds Trade, a small unique window) would not pick it.
  const charmSlotKeys = new Set(
    grouped.filter(isCharmSlotGroup).map(groupKey)
  );
  if (charmSlotKeys.size) {
    defaultIds = [...new Set([...defaultIds, ...charmSlotKeys])];
  }
  // Unrevealed slots are the item's identity for EVERY rarity, not a curated
  // rare/unusual roll. Tick their exact prefix/suffix count rows by default so
  // a normal, magic or rare item is never sent as fully revealed.
  if (enabledIds === undefined && baseMode !== true) {
    const unrevealedKeys = grouped
      .filter(isUnrevealedCountGroup)
      .map(groupKey);
    if (unrevealedKeys.length) {
      defaultIds = [...new Set([...defaultIds, ...unrevealedKeys])];
    }
  }
  // DPS totals are derived. When one is ticked by default, also tick every
  // printed affix that feeds it so the initial query combines the total with
  // its real rolls instead of constraining only the DPS sum.
  if (game === 'poe2' && enabledIds === undefined && baseMode !== true) {
    const enabledProperties = new Set(propertyRows.filter((row) => row.enabled).map((row) => row.id));
    const contributorRefs = new Set();
    if (['weapon.dps', 'weapon.pdps', 'weapon.edps'].some((id) => enabledProperties.has(id))) {
      for (const ref of [
        ...EE2_WEAPON_PROPERTY_REFS.physFlat,
        ...EE2_WEAPON_PROPERTY_REFS.physIncr,
        ...EE2_WEAPON_PROPERTY_REFS.attackSpeed,
        ...EE2_WEAPON_PROPERTY_REFS.fireFlat,
        ...EE2_WEAPON_PROPERTY_REFS.coldFlat,
        ...EE2_WEAPON_PROPERTY_REFS.lightningFlat
      ]) contributorRefs.add(ee2Poe2PropertyRef(ref));
    }
    if (enabledProperties.has('weapon.aps')) {
      for (const ref of EE2_WEAPON_PROPERTY_REFS.attackSpeed) contributorRefs.add(ee2Poe2PropertyRef(ref));
    }
    if (enabledProperties.has('weapon.crit')) {
      for (const ref of [
        ...EE2_WEAPON_PROPERTY_REFS.critFlat,
        ...EE2_WEAPON_PROPERTY_REFS.critIncr
      ]) contributorRefs.add(ee2Poe2PropertyRef(ref));
    }
    if (contributorRefs.size) {
      const contributors = grouped
        .filter((group) => !group.pseudo && (group.mods || []).length && contributorRefs.has(ee2Poe2PropertyRef(group.text)))
        .map(groupKey);
      defaultIds = [...new Set([...defaultIds, ...contributors])];
    }
  }
  // Uniques are priced by whichever unusual, fixed, numberless or scalable
  // effect matters to this buyer. Never pre-select a subset by rarity policy:
  // every searchable modifier on the item starts ticked. A caller-provided
  // selection (the user unticking rows) is still authoritative.
  if (enabledIds === undefined && baseMode !== true && item.rarity === 'unique') {
    defaultIds = grouped.map(groupKey);
  }
  const active = grouped.filter((group) => defaultIds.includes(groupKey(group)));
  // Endgame implicits that GGG does not index as stats (tablet mechanic/uses,
  // logbook biome, Inscribed Ultimatum/Trial Coin/Breachstone level lines) are
  // fixed by the pinned base, not unfilterable modifiers. Keep them out of
  // "Read but not filterable"; resolved implicit stats (relic rolls) still
  // appear as normal rows.
  const unmatched = resolutions.filter((entry) => {
    if (entry.stat) return false;
    if (
      endgameItem &&
      entry.mod.type === 'implicit' &&
      !/^corrupted/i.test(String(entry.mod.label || ''))
    ) {
      return false;
    }
    return true;
  });
  const unmatchedSeen = new Set(unmatched.map((entry) => normalizeText(entry.mod.text)));
  for (const text of fixedTexts) {
    const key = normalizeText(text);
    if (unmatchedSeen.has(key)) continue;
    unmatchedSeen.add(key);
    unmatched.push({ mod: { text } });
  }

  onProgress('search');
  const steps = widenSteps(item, active);
  const level = Math.max(0, Math.min(steps.length - 1, Number(widenLevel) || 0));
  const attempt = steps[level];
  const canWiden = level < steps.length - 1;

  const importantBase = isImportantBase(item, game);
  const category = item.rarity === 'unique' ? null : poe2AdjustedTradeCategory(item, game);
  let useExactBase;
  if (exactBase !== undefined) {
    useExactBase = Boolean(exactBase);
  } else if (game === 'poe2') {
    const itemCategory = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
    if (item.rarity === 'unique') {
      useExactBase = false;
    } else if (poe2PresetMode === 'exact') {
      useExactBase = itemCategory !== 'map.waystone' && itemCategory !== 'map';
    } else {
      useExactBase =
        /^trarthan\s+cannon$/i.test(String(item.tradeBase || item.baseType || '')) ||
        /^charms?$/i.test(String(item.itemClass || '')) ||
        itemCategory === 'jewel.cluster';
    }
  } else {
    useExactBase = isMap
      ? false
      : importantBase || specialBase || Boolean(item.specialBase);
  }
  const corruptImplicitGroups = grouped.filter((group) =>
    group.mods.some((mod) => /^corrupted/i.test(String(mod.label || '')))
  );
  // Only require Twice Corrupted when every corruption implicit is being
  // filtered; ticking one implicit should still find single-corrupted copies
  // (and double-corrupted copies that carry that same implicit).
  const twiceCorruptedOnly = twiceCorruptedQueryFlag(item, corruptImplicitGroups, defaultIds);
  const rarityFilterable =
    !isWarrant && RARITY_FILTERS.includes(String(item.rarity || '').trim().toLowerCase());
  const maxIlvlFilterable = true;
  let rarityDefault = String(item.rarity || '').trim().toLowerCase();
  if (game === 'poe2') {
    if (item.rarity === 'unique') rarityDefault = null;
    else if (poe2PresetMode === 'pseudo') rarityDefault = 'nonunique';
    else if (poe2PresetMode === 'exact') {
      if (item.rarity === 'normal') rarityDefault = 'normal';
      else if (item.rarity === 'magic') {
        const itemCategory = categoryFor(item.itemClass, item.visceraSlot, 'poe2') || '';
        rarityDefault =
          itemCategory === 'flask' || /^flask\./.test(itemCategory) || itemCategory === 'tincture'
            ? 'nonunique'
            : 'magic';
      } else rarityDefault = 'nonunique';
    }
  }
  const raritySelection = rarityFilterable
    ? normalizeRarityOption(rarityOverride) || rarityDefault
    : null;
  const searchOptions = {
    exactBase: useExactBase,
    mapBonuses: false,
    fracturedOnly,
    corruptedOnly: effectiveCorruptedOnly,
    nonCorruptedOnly,
    twiceCorruptedOnly,
    rarityOverride: raritySelection,
    ee2Exact: game === 'poe2' && (poe2PresetMode === 'exact' || poe2PresetMode === 'mageblood'),
    game
  };
  // Mageblood's "Legacy of ..." lines can repeat; the trade site encodes the
  // duplicate count indirectly through a count group. Show the same Duplicates
  // row as the reference, seeded from the selected legacy lines.
  if (item.rarity === 'unique' && /^mageblood$/i.test(String(item.name || '').trim())) {
    const duplicateKey = 'meta.mageblood_duplicates';
    const activeLegacy = active.filter((group) =>
      /^explicit\.stat_264262054\|\d+$/.test(group.id)
    );
    const duplicateDefault = Math.max(0, 4 - activeLegacy.length);
    const duplicateMin = Number.isFinite(mins[duplicateKey])
      ? Math.max(0, Math.min(3, Math.round(mins[duplicateKey])))
      : duplicateDefault;
    const duplicateMax = Number.isFinite(maxs[duplicateKey])
      ? Math.max(0, Math.min(3, Math.round(maxs[duplicateKey])))
      : duplicateDefault;
    propertyRows.push({
      id: duplicateKey,
      key: duplicateKey,
      text: 'Duplicates',
      display: `Duplicates: ${duplicateDefault}`,
      roll: duplicateDefault,
      rollText: String(duplicateDefault),
      enabled: enabledIds === undefined ? true : enabledIds.includes(duplicateKey),
      min: duplicateMin,
      max: duplicateMax,
      bounds: { roll: duplicateDefault, min: 0, max: 3 },
      tier: null,
      pseudo: false,
      implicit: false,
      fractured: false,
      mercenary: null,
      linkGroup: null,
      property: true,
      footer: false,
      minOnly: false,
      step: 1
    });
  }
  const groupSpecsFor = (groups, { margin = attempt.margin, rangeMin = attempt.rangeMin } = {}) =>
    groups.map((group) => {
      const key = groupKey(group);
      const exact = isExactPinnedGroup(group);
      const exactTabletRoll =
        isTabletItem &&
        !rangeMin &&
        !group.presence &&
        Number.isFinite(group.roll) &&
        /#/.test(String(group.text || ''))
          ? Math.round(group.roll)
          : null;
      const min =
        exactTabletRoll !== null &&
        !group.negated &&
        group.roll >= 0 &&
        !Number.isFinite(mins[key])
          ? exactTabletRoll
          : exactTabletRoll !== null && group.negated
            ? null
            : groupMin(group, item, mins, margin, rangeMin);
      const max =
        exactTabletRoll !== null && !Number.isFinite(maxs[key])
          ? group.negated
            ? Math.abs(exactTabletRoll)
            : group.roll < 0
              ? exactTabletRoll
              : groupMax(group, maxs, item, { rangeMin: attempt.rangeMin })
          : groupMax(group, maxs, item, { rangeMin: attempt.rangeMin });
      // Timeless jewels are identified by their seed; a range would mix outcomes.
      if (/^explicit\.pseudo_timeless_jewel_/.test(group.id)) {
        return { id: group.id, key, min: group.roll, max: group.roll, exact: true };
      }
      return {
        id: group.id,
        key,
        min,
        max,
        negated: Boolean(group.negated),
        orIds: group.orIds || null,
        ...(exact ? { exact: true } : {})
      };
    });
  const poe2SocketMinimum =
    game === 'poe2' && socketEnabled
      ? Number.isFinite(mins['socket.count'])
        ? Math.max(0, Math.round(mins['socket.count']))
        : (Array.isArray(item.sockets) ? item.sockets.length : 0)
      : 0;
  const specs = [
    ...(Number.isFinite(mins['misc.ilvl']) || Number.isFinite(maxs['misc.ilvl'])
      ? [{
          id: 'misc.ilvl',
          min: Number.isFinite(mins['misc.ilvl']) ? Math.round(mins['misc.ilvl']) : null,
          max: Number.isFinite(maxs['misc.ilvl']) ? Math.round(maxs['misc.ilvl']) : null
        }]
      : []),
    // Quality is a first-class league-start filter (flasks especially). PoE2's
    // trade API exposes it under type_filters, PoE1 under misc_filters; the
    // query builder maps misc.quality per game.
    ...(Number.isFinite(mins['misc.quality'])
      ? [{
          id: 'misc.quality',
          min: Math.max(0, Math.round(mins['misc.quality'])),
          max: Number.isFinite(maxs['misc.quality']) ? Math.round(maxs['misc.quality']) : null
        }]
      : []),
    ...(poe2SocketMinimum > 0
      ? [{
          id: 'socket.count',
          min: poe2SocketMinimum,
          max: null
        }]
      : []),
    ...heistGroups
      .filter((group) =>
        enabledIds === undefined
          ? group.enabledByDefault !== false
          : enabledIds.includes(groupKey(group))
      )
      .map((group) => ({
        id: group.id,
        key: groupKey(group),
        min: Number.isFinite(mins[groupKey(group)]) ? Math.round(mins[groupKey(group)]) : group.roll,
        max: null
      })),
    ...queryablePropertyRows(propertyRows)
      .map((row) => ({ id: row.id, min: row.min, max: row.max })),
    ...groupSpecsFor(attempt.mods)
  ];
  // Hard-pinned rows must survive every zero-result fallback, not just the
  // default widening ladder.
  const charmSlotSpecs = specs.filter((spec) =>
    charmSlotKeys.has(spec.key || spec.id)
  );
  // Property/ilvl/socket/heist filters are part of the item's identity even
  // when a unique's roll filters have to widen. Unique fallbacks below keep
  // these base specs instead of dropping to name/base only.
  const modSpecIds = new Set(groupSpecsFor(attempt.mods).map((spec) => spec.id));
  const baseSpecs = specs.filter((spec) => !modSpecIds.has(spec.id));
  const corruptGroupIds = new Set(corruptImplicitGroups.map(groupKey));
  // Twice Corrupted depends on which corruption implicits are actually in the
  // query. The 0.98.1 rule: only require twice-corrupted listings when every
  // corruption implicit is being searched. A fallback that drops one of them
  // must not keep forcing twice_corrupted=true.
  const searchOptionsForSpecs = (specs) => {
    return {
      ...searchOptions,
      twiceCorruptedOnly: twiceCorruptedForSpecs(item, corruptImplicitGroups, specs)
    };
  };
  const uniqueFallbackCandidates = () => {
    const all = attempt.mods || [];
    const exactGroups = all.filter((group) => isExactPinnedGroup(group));
    const keepExact = (groups) => {
      if (!exactGroups.length) return groups;
      const ids = new Set([...groups, ...exactGroups].map(groupKey));
      return all.filter((group) => ids.has(groupKey(group)));
    };
    const seen = new Set();
    const out = [];
    const add = (groups, withBase = true, { presence = false } = {}) => {
      groups = keepExact(groups);
      const modSpecs = presence
        ? groups.map((group) => {
            const key = groupKey(group);
            const exact = isExactPinnedGroup(group);
            // Presence-only relaxes numeric rows to no minimum, but +level rows
            // and Charm Slots keep their pinned value, and a corrupted unique
            // keeps its smart cap (or user max) so the cap survives the fallback.
            const keepMax = exact || group.corrupted;
            return {
              id: group.id,
              key,
              min: exact ? groupMin(group, item, mins, 0.9, true) : null,
              max: keepMax ? groupMax(group, maxs, item, { rangeMin: true }) : null,
              negated: Boolean(group.negated),
              orIds: group.orIds || null,
              ...(exact ? { exact: true } : {})
            };
          })
        : groupSpecsFor(groups, { margin: 0.9, rangeMin: true });
      const alt = [
        ...(withBase ? baseSpecs : []),
        ...modSpecs
      ];
      const key = alt.map((spec) => `${spec.key || spec.id}:${spec.min ?? ''}:${spec.max ?? ''}`).join('|');
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ groups, alt });
    };
    add(all);
    // Unique rolls are often the only reason a full query is empty (the item
    // roll is high and the data has no band minimums). Try every mod as a
    // presence filter first, keeping all corruption implicits and properties.
    add(all, true, { presence: true });
    // If the property floors are the blocker, keep every mod (and both
    // corruption implicits) and relax properties before dropping any mod.
    add(all, false, { presence: true });
    add(all, false);
    // Corruption implicits (especially a rare numeric one) are often what make
    // the full query empty on a twice-corrupted unique. Try keeping the
    // explicit unique mods (with presence-only corruption implicits, then
    // without any) before falling back to name/base.
    add(all.filter((group) => !corruptGroupIds.has(groupKey(group)) || group.presence || (!group.roll && !group.bounds)));
    add(all.filter((group) => !corruptGroupIds.has(groupKey(group))));
    // Armour/ES/Block properties can be what makes a corrupted unique's exact
    // roll query empty; keep the mod filters but drop the property floors.
    add(all.filter((group) => !corruptGroupIds.has(groupKey(group))), false);
    for (const groups of uniqueRelaxationGroups(all)) {
      add(groups);
      add(groups.filter((group) => !corruptGroupIds.has(groupKey(group))));
      add(groups, false);
      add(groups.filter((group) => !corruptGroupIds.has(groupKey(group))), false);
    }
    add([]);
    return out.slice(0, 10);
  };

  // Built before the search so a rate-limited check still shows the item and its
  // stats instead of a bare error card.
  const filters = [
    ...propertyRows,
    ...grouped.map((group) => {
      const roll = group.roll;
      const signedGroup = game === 'poe2' ? ee2Poe2SignedGroupRoll(group) : null;
      const exactPinned = isExactPinnedGroup(group);
      // pseudo.* is the trade-site search family. Visually a pseudo label is
      // only truthful when several real modifiers were combined into a total;
      // a single printed stat merely searched through the pseudo family must
      // keep its original text/source styling (e.g. +10 to Dexterity).
      const pseudoContributorCount = group.pseudo ? new Set(group.mods || []).size : 0;
      const printedPseudoMod = group.pseudo && pseudoContributorCount === 1 ? group.mods[0] : null;
      const tabletExactRoll =
        isTabletItem &&
        !attempt.rangeMin &&
        !group.presence &&
        Number.isFinite(roll) &&
        /#/.test(String(group.text || ''))
          ? Math.round(roll)
          : null;
      // OCR text has no affix ranges, so the UI would show a bare number box. Give
      // OCR-derived filters a visual band around the printed roll; the typed minimum
      // still controls the search.
      const bounds = group.bounds
        ? { roll, min: group.bounds.min, max: group.bounds.max }
        : group.corrupted && group.normalBounds && roll !== 0
          ? { roll, min: group.normalBounds.min, max: group.normalBounds.max }
        : fromOcr && Number.isFinite(roll) && roll !== 0
          ? {
              roll,
              min: Math.min(0, roll * 2),
              max: Math.max(1, roll * 2)
            }
          : null;
      return {
        id: group.id,
        key: groupKey(group),
        text: group.text,
        display: printedPseudoMod ? printedPseudoMod.display || printedPseudoMod.text : group.display,
        roll,
        ...(signedGroup
          ? {
              signedRoll: signedGroup.value,
              signedBounds: signedGroup.bounds
            }
          : {}),
        parts: group.parts,
        tier: printedPseudoMod ? printedPseudoMod.tier ?? group.tier : group.tier,
        label: printedPseudoMod ? printedPseudoMod.label || group.label || null : group.label || null,
        orIds: group.orIds || null,
        negated: Boolean(group.negated),
        fuzzy: Boolean(group.fuzzy),
        presence: Boolean(group.presence),
        choice: Boolean(group.choice),
        alwaysFixed: Boolean(group.alwaysFixed),
        variable: Boolean(group.variable),
        runeName: group.runeInfo?.name || null,
        pseudo: group.pseudo,
        corrupted: Boolean(group.corrupted),
        pseudoCount: pseudoContributorCount,
        pseudoAggregated: Boolean(group.pseudo && pseudoContributorCount !== 1),
        implicit: group.heist ? false : group.mods.every((mod) => mod.type === 'implicit'),
        fractured: group.heist
          ? false
          : group.mods.some((mod) => mod.type === 'fractured' || mod.sourceType === 'fractured'),
        mercenary: group.mercenary || null,
        linkGroup: group.linkGroup === null || group.linkGroup === undefined ? null : group.linkGroup,
        enabled: group.heist
          ? enabledIds === undefined
            ? group.enabledByDefault !== false
            : enabledIds.includes(groupKey(group))
          : defaultIds.includes(groupKey(group)),
        min: group.heist
          ? Number.isFinite(mins[groupKey(group)])
            ? Math.round(mins[groupKey(group)])
            : group.roll
          : tabletExactRoll !== null && group.negated
            ? null
            : tabletExactRoll !== null &&
                roll >= 0 &&
                !Number.isFinite(mins[groupKey(group)])
              ? tabletExactRoll
              : groupMin(group, item, mins, attempt.margin, attempt.rangeMin),
        max:
          tabletExactRoll !== null && !Number.isFinite(maxs[groupKey(group)])
            ? group.negated
              ? Math.abs(tabletExactRoll)
              : roll < 0
                ? tabletExactRoll
                : groupMax(group, maxs, item, { rangeMin: attempt.rangeMin })
            : groupMax(group, maxs, item, { rangeMin: attempt.rangeMin }),
        exact: exactPinned,
        highRoll: highRollExactRoll(group, item) !== null,
        uniqueExact: uniqueExactRollValue(group, item) !== null,
        bounds
      };
    })
  ];

  // Never fall back to a broad "any item" search when neither the class nor the
  // base identifies the market. Known tradeable classes map to a category (or
  // pin their base); a brand-new class should say so clearly instead of silently
  // returning unrelated listings.
  if (
    !category &&
    !useExactBase &&
    item.rarity !== 'unique' &&
    !heistGroups.length &&
    !(game === 'poe2' && /wombgift/i.test(item.itemClass || ''))
  ) {
    const mismatch = gameMismatchFor(item, game);
    return {
      ok: false,
      reason: 'unsupported-class',
      item,
      filters,
      unmatched: unmatched.map((entry) => entry.mod.text),
      message:
        mismatch?.message ||
        `No trade category is mapped for item class "${item.itemClass || 'unknown'}" yet.`,
      ...(mismatch
        ? { gameMismatch: { activeGame: mismatch.activeGame, itemGame: mismatch.itemGame } }
        : {})
    };
  }

  const preview = {
    ok: false,
    reason: 'rate-limited',
    retryAfter: rateLimitedSeconds,
    message: `Rate limited by GGG — ${rateLimitedSeconds}s to go.`,
    item,
    league,
    isWarrant,
    dust,
    dustUnknown,
    rarityFilterable,
    raritySelection: rarityFilterable ? raritySelection : null,
    maxIlvlFilterable,
    filters
  };

  if (previewOnly) {
    // Footer actions (Open in Trade / Open in browser) must use the same
    // current selection as the visible controls, not an earlier search result.
    // Returning the would-be request here lets the Price Check window rebuild
    // that selection locally before opening anything.
    const previewQueryBody = buildQuery(item, specs, {
      category,
      ...searchOptionsForSpecs(specs)
    });
    return {
      ok: true,
      previewOnly: true,
      queryBody: previewQueryBody,
      item,
      league,
      category,
      isWarrant,
      dust,
      dustUnknown,
      rarityFilterable,
      raritySelection,
      ee2Exact: game === 'poe2' && (poe2PresetMode === 'exact' || poe2PresetMode === 'mageblood'),
      maxIlvlFilterable,
      listingLimit,
      canLoadMore: false,
      nextListingCount: 0,
      reducedFrom: null,
      statusOption: 'available',
      offlineFallback: false,
      exactBase: useExactBase,
      fractured: Boolean(item.fractured),
      fracturedOnly: false,
      corruptedOnly: effectiveCorruptedOnly,
      filters,
      unmatched: unmatched.map((entry) => entry.mod.text),
      baseImplicit: item.specialBase ? item.baseImplicit || effectiveBaseImplicit || '' : '',
      baseImplicitBase: item.specialBase ? item.baseType || '' : '',
      fromOcr,
      listings: [],
      total: null,
      url: '',
      margin: attempt.margin,
      relaxed: false,
      mapRelaxed: false,
      mapRollsRelaxed: false,
      enchantRelaxed: false,
      widenLevel: level,
      canWiden: false,
      statsCount: stats.count
    };
  }

  // Recognition is local and instant: publish the parsed item/filters before
  // waiting on the trade request, so the popup can render the item immediately.
  try {
    onParsed({
      ok: true,
      item,
      league,
      isWarrant,
      dust,
      dustUnknown,
      rarityFilterable,
      maxIlvlFilterable,
      filters,
      listings: [],
      total: null,
      listingLimit,
      canLoadMore: false,
      fetching: true,
      fromOcr
    });
  } catch {
    /* a UI preview failure must not break the search */
  }

  if (rateLimitedSeconds) return preview;
  // Same shape for a 429 that arrives despite the local limiter: keep the parsed
  // item and its filters so the popup can still show them.
  const rateLimitPreview = (error) => ({
    ...preview,
    retryAfter: error.retryAfter || preview.retryAfter,
    message: error.message
  });

  // GGG caps how complex a query may be ("too complex" seen around 6–8 stat
  // filters). Try the full set first; if GGG refuses, halve until it accepts and
  // report how many filters actually applied.
  // Foulborn/Vestigial markets are defined by the variant flag, not by every
  // printed stat. Start with the name/base/variant query so an unfamiliar stat
  // id cannot turn the search into a 502 or a zero-result wall.
  let appliedSpecs =
    game === 'poe1' && (item.variant === 'foulborn' || item.variant === 'vestigial')
      ? []
      : specs;
  let uniqueStatsRelaxed = false;
  let enchantRelaxed = false;
  let complexityReducedFrom = null;
  let uniqueFallbackAlreadyRan = false;
  let search;
  try {
    search = await runSearch(item, appliedSpecs, league, category, searchOptions);
  } catch (error) {
    if (error.code === 'rate-limited') return rateLimitPreview(error);
    if (error.code === 'unsupported-name') {
      return {
        ok: false,
        reason: 'unknown-item',
        item,
        filters,
        message: 'GGG does not know this item name — it may be untradeable, renamed, or from another league.'
      };
    }
    if (/too complex|complexity/i.test(error.message || '')) {
      let reduced = appliedSpecs.slice();
      while (!search) {
        const next = shrinkSpecsForComplexity(reduced);
        if (!next) break;
        reduced = next;
        try {
          search = await runSearch(
            item,
            reduced,
            league,
            category,
            searchOptionsForSpecs(reduced)
          );
          appliedSpecs = reduced;
        } catch (retryError) {
          if (!/too complex|complexity/i.test(retryError.message || '')) throw retryError;
        }
      }
      if (!search) throw error;
      complexityReducedFrom = specs.length;
    } else if (item.rarity === 'unique' && !exactSelection && appliedSpecs.length === 0) {
      // A bad/unknown stat filter can make GGG return 502, and the same happens
      // transiently while GGG restarts a realm. Walk the same identity-preserving
      // ladder used for empty results (base/property specs included) before
      // giving up on the item's stats and asking for its name/base market.
      uniqueFallbackAlreadyRan = true;
      let bestZero = null;
      for (const candidate of uniqueFallbackCandidates()) {
        try {
          onProgress('unique-relax', {
            kept: candidate.groups.map(groupKey),
            dropped: attempt.mods.length - candidate.groups.length
          });
          const alt = await runSearch(
            item,
            candidate.alt,
            league,
            category,
            searchOptionsForSpecs(candidate.alt)
          );
          onProgress('unique-relax-result', {
            kept: candidate.groups.map(groupKey),
            total: alt.total ?? null
          });
          if ((alt.total || 0) > 0) {
            search = alt;
            appliedSpecs = candidate.alt;
            uniqueStatsRelaxed = true;
            complexityReducedFrom = null;
            break;
          }
          if (!bestZero) bestZero = { search: alt, specs: candidate.alt };
        } catch (retryError) {
          if (retryError.code === 'rate-limited') return rateLimitPreview(retryError);
          // A single bad stat id must not stop the ladder from reaching the
          // properties / base market; keep trying the next candidate.
        }
      }
      if (!search && bestZero) {
        search = bestZero.search;
        appliedSpecs = bestZero.specs;
        uniqueStatsRelaxed = true;
        complexityReducedFrom = null;
      }
      if (!search) {
        // Last resort: name/base plus the hard-pinned Charm Slot rows (retry
        // once for a transient 502).
        for (let attempt = 0; attempt < 2 && !search; attempt += 1) {
          try {
            search = await runSearch(
              item,
              charmSlotSpecs,
              league,
              category,
              searchOptionsForSpecs(charmSlotSpecs)
            );
            appliedSpecs = charmSlotSpecs;
            uniqueStatsRelaxed = true;
          } catch (retryError) {
            if (retryError.code === 'rate-limited') return rateLimitPreview(retryError);
            if (attempt === 1) throw error;
            await new Promise((resolve) => setTimeout(resolve, 900));
          }
        }
      }
    } else {
      // A rejected filter/base is an error to show, never permission to retry
      // with fewer recognized modifiers and quote a different market.
      throw error;
    }
  }

  // Uniques: name + base first, then name alone if that base combination has no
  // listings (some trade entries carry a base the clipboard does not print).
  // These maps carry huge IIR/packsize rolls; requiring at least this map's values can
  // leave nothing. Retry with the stat rolls but without the bonus floors.
  let mapRelaxed = false;
  let rareStatsRelaxed = false;
  const mapBonusSpecs = isMap
    ? appliedSpecs.filter((spec) => /^map\./.test(String(spec.id || '')))
    : [];
  if (!exactSelection && (search.total || 0) === 0 && mapBonusSpecs.length) {
    appliedSpecs = appliedSpecs.filter((spec) => !/^map\./.test(String(spec.id || '')));
    search = await runSearch(item, appliedSpecs, league, category, {
      ...searchOptions,
      mapBonuses: false
    });
    mapRelaxed = true;
  }

  // Still nothing: the roll combination itself is too rare. Fall back to the tier
  // market so the item can be priced at all.
  let mapRollsRelaxed = false;
  if (!exactSelection && (search.total || 0) === 0 && isMap && appliedSpecs.length) {
    search = await runSearch(item, charmSlotSpecs, league, category, {
      ...searchOptionsForSpecs(charmSlotSpecs),
      mapBonuses: false
    });
    mapRollsRelaxed = true;
    mapRelaxed = true;
    appliedSpecs = charmSlotSpecs;
  }

  // A normal/rare base with two Enhancement allocations (Twisted/Distorted
  // Amulet) can have no listing for the exact pair. Relax one allocation at a
  // time so the check still returns comparable listings; the ticks stay as the
  // user left them and the card shows an "allocation relaxed" chip.
  if (
    !exactSelection &&
    (search.total || 0) === 0 &&
    item.rarity !== 'unique' &&
    attempt.mods.length > 1
  ) {
    const allocationGroups = attempt.mods.filter(
      (group) =>
        (group.mods || []).some((mod) => mod.type === 'enchant') &&
        /^Allocates\b/i.test(String(group.text || ''))
    );
    if (allocationGroups.length > 1) {
      for (const group of allocationGroups) {
        const relaxedGroups = attempt.mods.filter(
          (entry) => entry === group || !allocationGroups.includes(entry)
        );
        const relaxedSpecs = groupSpecsFor(relaxedGroups, { margin: 0.9, rangeMin: false });
        try {
          onProgress('enchant-relax', { kept: group.text });
          const alt = await runSearch(
            item,
            relaxedSpecs,
            league,
            category,
            searchOptionsForSpecs(relaxedSpecs)
          );
          if ((alt.total || 0) > 0) {
            search = alt;
            appliedSpecs = relaxedSpecs;
            attempt.mods = relaxedGroups;
            enchantRelaxed = true;
            break;
          }
        } catch (error) {
          if (error.code === 'rate-limited') return rateLimitPreview(error);
          /* try the other allocation */
        }
      }
    }
  }

  // Builds Trade keeps every printed stat ticked. A rare roll combination can
  // therefore be exact enough to have no current listings; relax those numeric
  // minima to presence (all stat rows remain in the query) instead of silently
  // dropping Charge/attribute rows as the old curated defaults did.
  if (
    !exactSelection &&
    allStats &&
    item.rarity !== 'unique' &&
    (search.total || 0) === 0 &&
    appliedSpecs.length
  ) {
    const isPropertySpec = (spec) =>
      /^(?:weapon\.|armour\.|misc\.|socket\.|heist_|map\.)/.test(String(spec.id || ''));
    const presenceSpecs = appliedSpecs.map((spec) =>
      isPropertySpec(spec) ||
      charmSlotKeys.has(spec.key || spec.id) ||
      (!Number.isFinite(spec.min) && !Number.isFinite(spec.max))
        ? spec
        : { ...spec, min: null, max: null }
    );
    if (presenceSpecs.some((spec, index) => spec.min !== appliedSpecs[index].min || spec.max !== appliedSpecs[index].max)) {
      try {
        const alt = await runSearch(
          item,
          presenceSpecs,
          league,
          category,
          searchOptionsForSpecs(presenceSpecs)
        );
        if ((alt.total || 0) > 0) {
          search = alt;
          appliedSpecs = presenceSpecs;
          rareStatsRelaxed = true;
        }
      } catch (error) {
        if (error.code === 'rate-limited') return rateLimitPreview(error);
        /* keep the exact all-stats zero-result search */
      }
    }
  }

  // Correctness rule: recognized unique modifiers are never silently dropped
  // just because an exact AND query has zero listings. A zero-result search
  // shows zero results (and no price) instead of pretending the item is the
  // generic name/base market. The user can manually untick a row to broaden it.
  const exactUniqueZero = Boolean(
    !exactSelection && (search.total || 0) === 0 && item.rarity === 'unique' && appliedSpecs.length
  );

  // No fallback to "any": Nyxih only ever searches Instant Buyout and In Person.
  const offlineFallback = false;
  // Show the minima that were actually sent (fallbacks may have relaxed rolls
  // to the affix band or dropped a row).
  if (attempt.enchantRelaxed) enchantRelaxed = true;
  const chosen = { search, ...attempt };

  if (debugDir) {
    try {
      const fs = require('node:fs');
      const path = require('node:path');
      fs.mkdirSync(debugDir, { recursive: true });
      fs.writeFileSync(
        path.join(debugDir, 'last-query.json'),
        JSON.stringify({ at: new Date().toISOString(), total: search.total, body: lastBody }, null, 2),
        'utf8'
      );
    } catch {
      /* diagnostics only */
    }
  }

  const usedIds = new Set((chosen.mods || []).map(groupKey));
  const appliedIds = new Set(appliedSpecs.map((spec) => spec.key || spec.id));
  const url = tradeUrl(league, search.id, game);

  // Only the filters that actually ran stay ticked, and explicit values win.
  // A widened search may apply only some rows; mark those applied=false and
  // explain them instead of unchecking. Presence-only fallbacks keep the
  // editable item values (see applyAppliedFilterValues).
  applyAppliedFilterValues(filters, appliedSpecs);
  if (rareStatsRelaxed) {
    for (const filter of filters) {
      const key = filter.key || filter.id;
      const spec = appliedSpecs.find((entry) => (entry.key || entry.id) === key);
      if (spec && spec.min === null && spec.max === null) filter.min = null;
    }
  }

  const limit = clampListingLimit(listingLimit);
  const ids = (search.result || []).slice(0, limit);
  const { appliedCount, relaxedFilters } = filterRelaxationInfo(filters, appliedIds, {
    uniqueStatsRelaxed,
    enchantRelaxed,
    reducedFrom: complexityReducedFrom,
    mapRelaxed,
    mapRollsRelaxed
  });
  const base = {
    ok: true,
    item,
    league,
    dust,
    dustUnknown,
    category,
    isWarrant,
    rarityFilterable,
    raritySelection: rarityFilterable ? raritySelection : null,
    maxIlvlFilterable,
    listingLimit: limit,
    canLoadMore: (search.result || []).length > limit && limit < LISTING_MAX,
    nextListingCount: Math.min(FETCH_BATCH, LISTING_MAX - limit),
    reducedFrom: complexityReducedFrom,
    statusOption: 'available',
    offlineFallback,
    exactBase: useExactBase,
    importantBase,
    fractured: Boolean(item.fractured),
    fracturedOnly: Boolean(fracturedOnly),
    corruptedOnly: effectiveCorruptedOnly,
    filters,
    unmatched: unmatched.map((entry) => entry.mod.text),
    baseImplicit: item.specialBase ? item.baseImplicit || effectiveBaseImplicit || '' : '',
    baseImplicitBase: item.specialBase ? item.baseType || '' : '',
    fromOcr,
    total: typeof search.total === 'number' ? search.total : ids.length,
    url,
    queryBody: search.__body || lastBody || null,
    margin: chosen.margin,
    relaxed: chosen.margin < 0.9,
    mapRelaxed,
    mapRollsRelaxed,
    uniqueStatsRelaxed,
    noComparableListings: exactUniqueZero,
    enchantRelaxed,
    appliedCount,
    relaxedFilters,
    widenLevel: level,
    canWiden,
    statsCount: stats.count,
    marketSummary: null
  };

  if (!ids.length) return { ...base, listings: [] };

  onProgress('fetch');
  let fetched;
  try {
    fetched = await fetchListingResults(ids, search.id, game, onProgress, { league });
  } catch (error) {
    if (error.code === 'rate-limited') return rateLimitPreview(error);
    throw error;
  }

  const iconsPromise = loadCurrencyIcons({ cacheDir, game }).catch(() => null);
  const userModsByText = modsByText(item.mods.map((mod) => ({ text: mod.text })));
  let influenceLabels = null;
  if (game === 'poe1') {
    try {
      influenceLabels = getMatrixEngine('poe1').influenceStatLabels();
    } catch {
      influenceLabels = null;
    }
  }
  const mappedListings = fetched.entries
    .map((entry) => mapListing(entry, userModsByText, influenceLabels, game))
    .filter(Boolean);
  const extrasPromise = attachGggCardExtras(mappedListings, fetched.entries, { game, league, cacheDir });
  const ordered = await orderListingsByChaos(mappedListings, { game, league, cacheDir });
  const listings = ordered.listings;

  // Currency icons come from GGG's static data (the same images the trade site
  // uses); a failure here must not break the price list. Icons, card extras and
  // ordering run together so none of them adds a serial wait after the fetch.
  const [icons] = await Promise.all([iconsPromise, extrasPromise]);
  if (icons) {
    for (const listing of listings) {
      listing.price.icon = icons[listing.price.currency] || null;
    }
  }

  const presentation = listingPresentation(listings, item);
  if (String(item.rarity || '').toLowerCase() === 'unique') {
    // Corrupted unique rolls (PoE2 Vaal) can exceed the printed normal ranges,
    // including fixed values such as +100 Spirit becoming +119. Do not trade
    // the user's editable corrupted values for the uncorrupted market ranges.
    const corruptedUnique = filters.some((filter) => filter.corrupted);
    if (!corruptedUnique) {
      augmentUniqueBounds(filters, fetched.entries, mins, maxs);
      augmentUniquePropertyBounds(filters, fetched.entries, mins, maxs, Number(item.quality) || 0, item);
    }
  }
  const icon = await resolveResultIcon(item, presentation, { league, cacheDir, game });
  return {
    ...base,
    cached: Boolean(search.__cached) || Boolean(fetched.cached),
    icon,
    priceSummary: presentation.priceSummary,
    listingOrder: ordered.ordering,
    marketSummary: summarizeMarket(listings, { convertedValues: ordered.convertedValues }),
    listings
  };
}

/**
 * Price a non-unique item for one or more selected rarities. The trade API only
 * supports one rarity option (or "nonunique"), so two selected rarities need two
 * searches. Single selections and all three use one request.
 */
async function priceCheckWithRarities(options = {}) {
  const { rarities, ...priceOptions } = options;
  if (Array.isArray(rarities) && rarities.length === 0) {
    return priceCheck({ ...priceOptions, rarityOverride: 'any' });
  }
  // The renderer initially calls before its preview can seed the checkbox
  // state. Treat an omitted selection as the item's own rarity so the ticked
  // Magic/Rare box and the first query always agree. An explicit [] above
  // means "any"; an explicit [rarity] means that rarity.
  if (rarities == null) {
    const own = /\bRarity:\s*(Normal|Magic|Rare)\b/i.exec(String(priceOptions.itemText || ''));
    if (own) return priceCheck({ ...priceOptions, rarityOverride: own[1].toLowerCase() });
  }
  const selected = normalizeRaritySelection(rarities);
  if (!selected) return priceCheck(priceOptions);
  if (selected.length === 1) {
    return priceCheck({ ...priceOptions, rarityOverride: selected[0] });
  }
  if (selected.length === 3) {
    return priceCheck({ ...priceOptions, rarityOverride: 'nonunique' });
  }

  const first = await priceCheck({ ...priceOptions, rarityOverride: selected[0] });
  if (!first || !first.ok) return first;
  const second = await priceCheck({
    ...priceOptions,
    rarityOverride: selected[1],
    onParsed: () => {}
  });
  if (!second || !second.ok) return second;
  return mergeRarityResults([first, second], priceOptions, selected);
}

async function mergeRarityResults(results, options = {}, selected = []) {
  const first = results[0];
  if (first.previewOnly) {
    return { ...first, rarityUnion: true, raritySelection: selected, url: '', queryBody: null };
  }

  const listingsById = new Map();
  for (const result of results) {
    for (const listing of result.listings || []) {
      if (listing?.id && !listingsById.has(listing.id)) listingsById.set(listing.id, listing);
    }
  }
  const game = normalizeGame(options.game || first.item?.game);
  const ordered = await orderListingsByChaos([...listingsById.values()], {
    game,
    league: first.league,
    cacheDir: options.cacheDir
  });
  const limit = clampListingLimit(first.listingLimit || options.listingLimit || LISTING_DEFAULT);
  const listings = ordered.listings.slice(0, limit);
  const presentation = listingPresentation(listings, first.item || {});
  const total = results.reduce(
    (sum, result) => sum + (Number.isFinite(Number(result.total)) ? Number(result.total) : 0),
    0
  );
  return {
    ...first,
    total,
    listings,
    listingLimit: limit,
    canLoadMore: total > listings.length && limit < LISTING_MAX,
    nextListingCount: Math.min(FETCH_BATCH, Math.max(0, LISTING_MAX - limit)),
    icon: results.map((result) => result.icon).find(Boolean) || first.icon || null,
    priceSummary: presentation.priceSummary,
    listingOrder: ordered.ordering,
    cached: results.every((result) => Boolean(result.cached)),
    rarityFilterable: true,
    rarityUnion: true,
    raritySelection: selected,
    url: '',
    queryBody: null
  };
}

/* ---------------- diagnostics ---------------- */

/**
 * One real search to see which rate-limit scopes GGG applies to this client.
 * Data endpoints carry no rate-limit headers, so a search is the only honest probe.
 */
async function probeScopes(league = 'Standard') {
  const body = {
    query: { status: { option: 'online' }, name: 'Tabula Rasa' },
    sort: { price: 'asc' }
  };
  const { json, rate } = await request(
    `https://www.pathofexile.com/api/trade/search/${encodeURIComponent(league)}`,
    { method: 'POST', body, policy: SEARCH_POLICY }
  );
  return {
    ok: true,
    league,
    scopes: rate.rules || [],
    limits: rate.limits || {},
    states: rate.states || {},
    total: typeof json.total === 'number' ? json.total : null
  };
}

let priceWarmPromise = null;

/**
 * Preload the cold price-check inputs (matrix DB, trade stats and item index)
 * while the app is idle, so the first hotkey after launch is not the one paying
 * for the metadata download and disk/index setup.
 */
async function warmPriceData({ game = 'poe2', cacheDir } = {}) {
  if (priceWarmPromise) return priceWarmPromise;
  priceWarmPromise = (async () => {
    const started = Date.now();
    try {
      const engine = getMatrixEngine(game);
      engine.base('Clamping Trap');
      engine.classify('+10 to maximum Life');
    } catch {
      /* matrix is optional */
    }
    const [stats, items] = await Promise.allSettled([
      loadStats({ cacheDir, game }),
      loadItems({ cacheDir, game })
    ]);
    return {
      ms: Date.now() - started,
      stats: stats.status,
      items: items.status
    };
  })().finally(() => {
    priceWarmPromise = null;
  });
  return priceWarmPromise;
}

module.exports = {
  priceCheck,
  unidentifiedUniqueCandidateCards,
  priceCheckWithRarities,
  mergeRarityResults,
  normalizeRaritySelection,
  normalizeRarityOption,
  warmPriceData,
  liveBuyOffers,
  getLeagues,
  unsupportedKind,
  buildGemQuery,
  gemFilterRows,
  mapListing,
  cleanTradeModText,
  marketPriceWarning,
  aggregateLiveOffers,
  selectFamilySiblings,
  buildMapQuery,
  resolveLeague,
  pickDefaultLeague,
  listingSearchQuery,
  listingSearchUrl,
  listingQueryFilters,
  normalSearchMod,
  applyPoe2TradeQualityDps,
  selectWeaponDefaultIds,
  preferLocalStat,
  matrixEntryAllowed,
  tradeStatRolls,
  propertyFilterRows,
  queryablePropertyRows,
  mapListing,
  widenSteps,
  uniqueRelaxationGroups,
  defaultCorruptedOnly,
  defaultFlaskQualityMins,
  defaultPoe2ExactItemLevelMins,
  defaultVeiledItemLevelMins,
  twiceCorruptedQueryFlag,
  twiceCorruptedForSpecs,
  filterRelaxationInfo,
  applyAppliedFilterValues,
  augmentUniqueBounds,
  probeScopes,
  LISTING_DEFAULT,
  LISTING_MAX,
  clampListingLimit,
  fetchListingResults,
  orderListingsByChaos,
  readChaosRateCache,
  CHAOS_RATE_CACHE_VERSION,
  groupFilters,
  groupMin,
  groupMax,
  isExactLevelRollText,
  exactLevelRoll,
  isCharmSlotText,
  charmSlotExactRoll,
  highRollExactRoll,
  shrinkSpecsForComplexity,
  mercenaryMods,
  defaultEnabledIds,
  defaultRuneAllowed,
  selectRareDefaultIds,
  selectPoe2PseudoDefaultIds,
  selectPoe2ExactDefaultIds,
  isDefaultValuableExplicit,
  selectUniqueDefaultIds,
  archetypeFor,
  uniqueDefaultMin,
  corruptedUniqueDefaultMax,
  augmentUniquePropertyBounds,
  repairUniqueName,
  normalizeUniqueNameKey,
  cleanBaseForLookup
  };
