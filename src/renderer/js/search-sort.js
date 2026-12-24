/**
 * Pure sorting helpers for the Trade Search window (also unit-tested in Node).
 *
 * The previous inline helpers called `normalizeStatText` and `canonicalStatKey`,
 * but those functions were no longer defined anywhere — every stat/mod click
 * threw a ReferenceError before it could reorder results. Keep these pure and
 * load this file before search.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NyxihSearchSort = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Trade API sort keys used by the official site / PoE Overlay.
  const SERVER_SORT_KEYS = {
    price: 'price',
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

  function cleanTradeTokens(text) {
    return String(text || '').replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_match, base, alias) => alias || base);
  }

  /**
   * Normalise a stat line for matching listing mods against the trade stat
   * metadata. Numbers/ranges become '#'; case, whitespace and trailing periods
   * are ignored.
   */
  function normalizeStatText(value) {
    return cleanTradeTokens(value)
      .toLowerCase()
      .replace(/[-\u2013\u2014]\s*\d+(?:\.\d+)?/g, '#')
      .replace(/\d+(?:\.\d+)?/g, '#')
      // The site's stat templates often omit the leading "+" that a
      // printed modifier carries ("+# to Accuracy Rating" vs
      // "# to Accuracy Rating"); a plus before a placeholder does not
      // change which stat it is.
      .replace(/\+\s*(?=#)/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([(),])\s*/g, '$1')
      .trim()
      .replace(/\.$/, '');
  }

  /**
   * Map result-column keys (property slugs and stat aliases) to the canonical
   * keys used by SERVER_SORT_KEYS. Unknown keys are returned normalised so the
   * local sort still works.
   */
  function canonicalStatKey(key) {
    const raw = String(key || '')
      .toLowerCase()
      .trim();
    const aliases = {
      evasion: 'evasion',
      'evasion-rating': 'evasion',
      armour: 'armour',
      armor: 'armour',
      'armour-rating': 'armour',
      'energy-shield': 'energyShield',
      energyshield: 'energyShield',
      es: 'energyShield',
      ward: 'ward',
      'runic-ward': 'ward',
      block: 'block',
      'block-chance': 'block',
      spirit: 'spirit',
      dps: 'dps',
      pdps: 'pdps',
      edps: 'edps',
      'physical-dps': 'pdps',
      'elemental-dps': 'edps',
      'attacks-per-second': 'aps',
      aps: 'aps',
      'critical-hit-chance': 'crit',
      crit: 'crit',
      ilvl: 'ilvl',
      'item-level': 'ilvl',
      quality: 'quality'
    };
    if (aliases[raw]) return aliases[raw];
    return raw.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  /**
   * Translate a result-column sort into the trade API's sorted re-query payload.
   * A modifier row carries the item's domain-qualified trade stat id, which
   * the trade API accepts as `stat.<id>` for a real server-side sort. Without
   * an id (old listings / text without stat metadata) the modifier sort stays
   * local and this returns null. Physical DPS must be sent as `pdps` even when
   * the clicked column was the weapon's `Physical DPS` property row.
   */
  function serverSortPayload(sortKey, sortDir, statId = '') {
    const key = String(sortKey || '');
    if (!key) return null;
    if (key === 'mod' && statId) {
      return {
        sortKey: statSortKey(statId),
        sortDirection: Number(sortDir) < 0 ? 'desc' : 'asc'
      };
    }
    const deepKey = canonicalStatKey(key.startsWith('prop:') ? key.slice(5) : key);
    const serverKey = SERVER_SORT_KEYS[deepKey];
    if (!serverKey) return null;
    return {
      sortKey: serverKey,
      sortDirection: Number(sortDir) < 0 ? 'desc' : 'asc'
    };
  }

  /**
   * The trade API's stat sort column is `stat.<domain-qualified stat id>`
   * (for example `stat.explicit.stat_1062208444`). Verified against trade2:
   * `stat.nonsense` is rejected as an invalid stat; the prefixed id sorts the
   * whole result set, not just the fetched page.
   */
  function statSortKey(statId) {
    const id = String(statId || '').trim().replace(/^stat\./, '');
    return id ? `stat.${id}` : '';
  }

  function modSortValue(listing, key) {
    const mods = Array.isArray(listing?.mods) ? listing.mods : [];
    const wanted = normalizeStatText(key);
    const mod =
      mods.find((entry) => entry.key === key) ||
      (wanted
        ? mods.find((entry) => normalizeStatText(entry.key || entry.text) === wanted)
        : null);
    if (!mod) return NaN;
    const numbers = [...String(mod.text).matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
    return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : NaN;
  }

  function sortValue(listing, key, sortModKey = '') {
    if (key === 'ilvl') return Number(listing.ilvl);
    if (key === 'price') return Number(listing.price?.amount);
    if (key === 'mod') return modSortValue(listing, sortModKey);
    if (String(key).startsWith('prop:')) {
      const propertyKey = String(key).slice(5);
      const property = (listing.preview?.properties || []).find((entry) => entry.key === propertyKey);
      return property ? Number(property.value) : NaN;
    }
    return Number(listing.stats?.[key]);
  }

  /**
   * Local fallback order. Missing values sort last in both directions; a stable
   * order keeps equal rolls in their server order.
   */
  function sortListings(listings, { sortKey = '', sortDir = -1, sortModKey = '' } = {}) {
    const source = Array.isArray(listings) ? listings.slice() : [];
    if (!sortKey) return source;
    const direction = Number(sortDir) < 0 ? -1 : 1;
    return source
      .map((listing, index) => ({ listing, index }))
      .sort((a, b) => {
        const av = sortValue(a.listing, sortKey, sortModKey);
        const bv = sortValue(b.listing, sortKey, sortModKey);
        const aValid = Number.isFinite(av);
        const bValid = Number.isFinite(bv);
        if (!aValid && !bValid) return a.index - b.index;
        if (!aValid) return 1;
        if (!bValid) return -1;
        if (av === bv) return a.index - b.index;
        return (av - bv) * direction;
      })
      .map((entry) => entry.listing);
  }

  const WEAPON_CLASSES = new Set([
    'bows', 'bow', 'wands', 'wand', 'staves', 'staff', 'warstaves', 'warstaff',
    'one hand swords', 'one hand sword', 'thrusting one hand swords', 'two hand swords',
    'two hand sword', 'one hand axes', 'one hand axe', 'two hand axes', 'two hand axe',
    'one hand maces', 'one hand mace', 'two hand maces', 'two hand mace', 'claws',
    'claw', 'daggers', 'dagger', 'rune daggers', 'rune dagger', 'sceptres', 'sceptre',
    'fishing rods', 'fishing rod', 'spears', 'spear', 'flails', 'flail', 'quarterstaves',
    'quarterstaff', 'talismans', 'talisman', 'traps', 'trap', 'crossbows', 'crossbow',
    'sword', 'swords', 'axe', 'axes', 'mace', 'maces', 'thrusting one hand sword'
  ]);
  const ARMOUR_CLASSES = new Set([
    'body armours', 'body armour', 'helmets', 'helmet', 'gloves', 'boots', 'shields',
    'shield', 'quivers', 'quiver', 'foci', 'focus', 'bucklers', 'buckler',
    'tower shields', 'tower shield', 'crest shields', 'crest shield', 'targes', 'targe',
    'glove', 'boot'
  ]);
  const LOCAL_DEFENCE_RE = /Armour|Evasion|Energy Shield|Block chance|Ward/i;
  const NON_LOCAL_ARMOUR_RE = /Attack Speed|Cast Speed|Accuracy Rating|Damage|Leech|Poison/i;

  function localClassKind(itemClass, itemTags = []) {
    const direct = String(itemClass || '').trim().toLowerCase();
    if (direct) {
      if (WEAPON_CLASSES.has(direct)) return 'weapon';
      if (ARMOUR_CLASSES.has(direct)) return 'armour';
      return '';
    }
    for (const tag of Array.isArray(itemTags) ? itemTags : []) {
      const klass = String(tag || '').trim().toLowerCase();
      if (WEAPON_CLASSES.has(klass)) return 'weapon';
      if (ARMOUR_CLASSES.has(klass)) return 'armour';
    }
    return '';
  }

  function preferLocalTradeStat(itemClass, text, itemTags = []) {
    const kind = localClassKind(itemClass, itemTags);
    if (kind === 'weapon') return true;
    if (kind !== 'armour') return false;
    const value = String(text || '');
    return LOCAL_DEFENCE_RE.test(value) && !NON_LOCAL_ARMOUR_RE.test(value);
  }

  function findStatIdForModKey(meta, key, { local = false, exact = false, preferType = '' } = {}) {
    const sourceKey = local && !/\(local\)\s*$/i.test(key) ? `${key} (Local)` : key;
    const wanted = normalizeStatText(sourceKey);
    if (!wanted || !meta?.stats) return null;
    const preferredType = String(preferType || '').toLowerCase();
    let fallback = null;
    for (const group of meta.stats) {
      for (const entry of group.entries || []) {
        if (normalizeStatText(entry.text) !== wanted) continue;
        if (preferredType && String(entry.type || '').toLowerCase() === preferredType) return entry.id;
        if (!fallback) fallback = entry;
        else if (String(entry.type || '').toLowerCase() === 'explicit' && String(fallback.type || '').toLowerCase() !== 'explicit') fallback = entry;
      }
    }
    if (fallback) return fallback.id;
    if (local || exact) return null;
    // Fallback only when the exact stat text is absent (local/global variants,
    // legacy metadata). Prefer the shortest containing text to avoid matching a
    // broadly-worded stat.
    let best = null;
    for (const group of meta.stats) {
      for (const entry of group.entries || []) {
        const text = normalizeStatText(entry.text);
        if (!text) continue;
        if (!text.includes(wanted) && !wanted.includes(text)) continue;
        if (!best || text.length < best.text.length) best = { text, id: entry.id };
      }
    }
    return best ? best.id : null;
  }

  /**
   * Turn a found item's modifier rows into the presence-only stat filters used
   * by the "Filter by Item Stats" action. Dedupe by GGG stat id, with the same
   * normalized text matching as findStatIdForModKey.
   */
  function statFiltersForMods(mods, meta, { itemClass = '', itemTags = [], game = 'poe2' } = {}) {
    const info = new Map();
    for (const group of Array.isArray(meta?.stats) ? meta.stats : []) {
      for (const entry of Array.isArray(group?.entries) ? group.entries : []) {
        if (!entry || typeof entry.id !== 'string') continue;
        const prefix = String(entry.id).split('.')[0];
        info.set(entry.id, {
          text: entry.text || entry.id,
          type: prefix && prefix !== group.id ? prefix : group.id || prefix || 'stat',
          group: group.label || group.id || ''
        });
      }
    }
    const filters = [];
    const seen = new Set();
    for (const mod of Array.isArray(mods) ? mods : []) {
      const key = mod?.key || mod?.text || '';
      let id = String(mod?.statId || '');
      if (!id) {
        if (!key) continue;
        const preferType = String(mod?.type || '').toLowerCase();
        id = findStatIdForModKey(meta, key, { preferType });
        if (preferLocalTradeStat(itemClass, mod?.text || key, itemTags)) {
          const localId = findStatIdForModKey(meta, key, { local: true, exact: true, preferType });
          if (localId) id = localId;
        }
      }
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const row = info.get(id);
      filters.push({
        id,
        text: row?.text || mod.text || key,
        type: row?.type || String(id).split('.')[0] || 'stat',
        group: row?.group || '',
        min: '',
        max: ''
      });
    }
    return filters;
  }

  return {
    SERVER_SORT_KEYS,
    normalizeStatText,
    canonicalStatKey,
    serverSortPayload,
    statSortKey,
    modSortValue,
    sortValue,
    sortListings,
    findStatIdForModKey,
    statFiltersForMods
  };
});
