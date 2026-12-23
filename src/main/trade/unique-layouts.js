'use strict';

/**
 * Cached unique layouts.
 *
 * A unique's stats are fixed, but a tooltip does not say which are implicit,
 * explicit or gem-support lines. An identified trade listing does. Build one
 * canonical layout per name + base from the live listing data, cache it, and let
 * OCR supply only the rolled values.
 */

const fs = require('node:fs');
const path = require('node:path');
const { request } = require('./http');
const { gameConfig, normalizeGame } = require('./game');

const TTL_MS = 7 * 24 * 60 * 60 * 1000;
// A unique with no identified listing should not spend a search+fetch on every
// price check. Remember the miss for a while, especially while GGG's trade
// budgets are shared with normal searches.
const MISS_TTL_MS = 6 * 60 * 60 * 1000;
const stores = new Map();
const bundledSeeds = new Map();

const GROUPS = [
  ['implicitMods', 'implicit'],
  ['explicitMods', 'explicit'],
  ['craftedMods', 'crafted'],
  ['fracturedMods', 'fractured'],
  ['enchantMods', 'enchant'],
  ['scourgeMods', 'scourge']
];

function templateOf(text) {
  return String(text || '')
    .replace(/[+-]?\d+(?:\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function numbersOf(text) {
  return [...String(text || '').matchAll(/[+-]?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
}

function cacheFile(game) {
  return game === 'poe2' ? 'unique-layouts-poe2.json' : 'unique-layouts.json';
}

function seedFile(game) {
  return game === 'poe2'
    ? path.join(__dirname, '..', '..', '..', 'data', 'poe2', 'unique-layouts-seed.json')
    : null;
}

function manualSeedFile(game) {
  return game === 'poe2'
    ? path.join(__dirname, '..', '..', '..', 'data', 'poe2', 'unique-layouts-manual.json')
    : null;
}

function seedKey(value) {
  return String(value || '').trim().toLowerCase();
}

function loadBundledSeed(game) {
  game = normalizeGame(game);
  if (bundledSeeds.has(game)) return bundledSeeds.get(game);
  const data = { byName: new Map(), byBase: new Map() };
  for (const file of [seedFile(game), manualSeedFile(game)]) {
    try {
      if (file && fs.existsSync(file)) {
        const seed = JSON.parse(fs.readFileSync(file, 'utf8'));
        for (const layout of Object.values(seed.layouts || seed)) {
          if (!layout || !Array.isArray(layout.mods) || !layout.mods.length) continue;
          const name = seedKey(layout.name);
          if (!name) continue;
          if (layout.base) data.byBase.set(`${name}|${seedKey(layout.base)}`, layout);
          data.byName.set(name, layout);
        }
      }
    } catch {
      /* a seed file is optional */
    }
  }
  bundledSeeds.set(game, data);
  return data;
}

/**
 * A bundled seed is generated once from identified GGG listings for uniques
 * whose local database rows have no mods; a small manual file adds public
 * game/wiki data for uniques with no identified listings. Both are lookup-only
 * at runtime and do not add GGG requests. Name-level lookup covers newer base
 * variants of the same unique.
 */
function getBundledUniqueLayout(item, game = 'poe2') {
  const data = loadBundledSeed(game);
  const name = seedKey(item?.tradeName || item?.name);
  if (!name) return null;
  const base = seedKey(item?.tradeBase || item?.baseType);
  return (base && data.byBase.get(`${name}|${base}`)) || data.byName.get(name) || null;
}

function store(cacheDir, game = 'poe1') {
  game = normalizeGame(game);
  const key = `${game}|${cacheDir ? path.resolve(cacheDir) : ''}`;
  let value = stores.get(key);
  if (value) return value;
  value = {
    file: cacheDir ? path.join(cacheDir, cacheFile(game)) : null,
    layouts: {},
    misses: {}
  };
  if (value.file) {
    try {
      const disk = JSON.parse(fs.readFileSync(value.file, 'utf8'));
      if (disk && disk.layouts) value.layouts = disk.layouts;
      if (disk && disk.misses) value.misses = disk.misses;
    } catch {
      /* first run */
    }
  }
  stores.set(key, value);
  return value;
}

function save(cacheDir, data) {
  if (!data.file) return;
  try {
    fs.mkdirSync(path.dirname(data.file), { recursive: true });
    fs.writeFileSync(
      data.file,
      JSON.stringify({ layouts: data.layouts, misses: data.misses || {} }, null, 2),
      'utf8'
    );
  } catch {
    /* cache write is best effort */
  }
}

function layoutKey(item, league, game = 'poe1') {
  return [normalizeGame(game), league || '', item.tradeName || item.name || '', item.tradeBase || item.baseType || '', item.variant || '']
    .join('|')
    .toLowerCase();
}

function layoutFromListing(raw, item) {
  const mods = [];
  for (const [group, domain] of GROUPS) {
    for (const mod of raw[group] || []) {
      const description = String(mod.description || '')
        .replace(/\[([^\]|]*)\|([^\]]+)\]/g, '$2')
        .replace(/\[([^\]]+)\]/g, '$1')
        .trim();
      if (!description) continue;
      const statId = String(mod.hash || '').replace(/^stat\./, '') || null;
      const support = /^socketed gems are supported by/i.test(description);
      let min = 0;
      let max = 0;
      let count = 0;
      const parts = [];
      for (const part of mod.mods || []) {
        for (const magnitude of part.magnitudes || []) {
          const lo = Number(magnitude.min);
          const hi = Number(magnitude.max);
          if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;
          min += lo;
          max += hi;
          count += 1;
          parts.push({ min: lo, max: hi });
        }
      }
      const descriptionValues = numbersOf(description);
      parts.forEach((part, index) => {
        if (Number.isFinite(descriptionValues[index])) part.value = descriptionValues[index];
      });
      mods.push({
        statId,
        domain,
        support,
        description,
        template: templateOf(description),
        values: descriptionValues,
        parts,
        bounds:
          count && max > min
            ? { min: min / count, max: max / count }
            : count
              ? { min: min / count, max: max / count }
              : null
      });
    }
  }
  if (!mods.length) return null;
  return {
    schema: 2,
    name: item.tradeName || item.name || '',
    base: item.tradeBase || item.baseType || '',
    variant: item.variant || null,
    at: Date.now(),
    mods
  };
}

/**
 * Build an immediate local layout from the bundled unique database. The
 * database already records each unique modifier's implicit/explicit domain and
 * roll bounds; it lacks an exact GGG listing stat id, which the normal stat
 * resolver fills in. This lets plain/OCR copies avoid a live GGG search+fetch
 * before their first price check; mods missing from the local snapshot are
 * preserved by applyLayout instead of being dropped.
 */
function layoutFromMatrix(unique) {
  if (!unique || !Array.isArray(unique.rows) || !unique.rows.length) return null;
  const mods = unique.rows.map((row) => {
    let parts = [];
    try {
      const parsed = JSON.parse(row.parts_json || '[]');
      if (Array.isArray(parsed)) parts = parsed;
    } catch {
      /* leave parts empty and fall back to the parsed range */
    }
    const min = row.min_value === null || row.min_value === undefined ? NaN : Number(row.min_value);
    const max = row.max_value === null || row.max_value === undefined ? NaN : Number(row.max_value);
    return {
      statId: null,
      domain: row.implicit ? 'implicit' : 'explicit',
      support: false,
      description: String(row.text || ''),
      template: row.normalized || templateOf(row.text),
      values: [],
      parts,
      bounds:
        Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null
    };
  });
  if (!mods.length) return null;
  return {
    schema: 2,
    name: unique.name || '',
    base: unique.base || '',
    variant: null,
    at: Date.now(),
    source: 'local-matrix',
    mods
  };
}

function pickIdentified(result, item) {
  const entries = (result.result || []).map((entry) => entry.item || {});
  const wantedName = String(item.tradeName || item.name || '').toLowerCase();
  const wantedBase = String(item.tradeBase || item.baseType || '').toLowerCase();
  // Never fall back to an arbitrary listing: a layout from another unique would
  // attach the wrong stat ids and silently poison the search.
  return (
    entries.find(
      (entry) =>
        entry.identified !== false &&
        String(entry.name || '').toLowerCase() === wantedName &&
        String(entry.baseType || '').toLowerCase() === wantedBase &&
        (entry.explicitMods || entry.implicitMods || []).length
    ) || null
  );
}

async function fetchLayout(item, { league, cacheDir, force = false, game = 'poe1' } = {}) {
  if (!league || !(item.tradeName || item.name)) return null;
  game = normalizeGame(game);
  const data = store(cacheDir, game);
  const key = layoutKey(item, league, game);
  const cached = data.layouts[key];
  if (!force && cached && cached.schema === 2 && Date.now() - Number(cached.at || 0) < TTL_MS) return cached;
  const missedAt = Number(data.misses?.[key] || 0);
  if (!force && missedAt && Date.now() - missedAt < MISS_TTL_MS) return null;

  const body = {
    query: {
      status: { option: 'available' },
      name: item.tradeName || item.name,
      type: item.tradeBase || item.baseType || undefined,
      stats: [{ type: 'and', filters: [] }]
    },
    sort: { price: 'asc' }
  };
  const endpoints = gameConfig(game);
  const { json: search } = await request(
    `${endpoints.search}/${encodeURIComponent(league)}`,
    { method: 'POST', body, policy: 'search' }
  );
  const ids = (search.result || []).slice(0, 10);
  if (!ids.length) {
    data.misses = data.misses || {};
    data.misses[key] = Date.now();
    save(cacheDir, data);
    return null;
  }
  const { json: fetched } = await request(
    `${endpoints.fetch}/${ids.join(',')}?query=${encodeURIComponent(search.id)}`,
    { policy: 'fetch' }
  );
  const raw = pickIdentified(fetched, item);
  if (!raw) {
    data.misses = data.misses || {};
    data.misses[key] = Date.now();
    save(cacheDir, data);
    return null;
  }
  const layout = layoutFromListing(raw, item);
  if (!layout) {
    data.misses = data.misses || {};
    data.misses[key] = Date.now();
    save(cacheDir, data);
    return null;
  }
  if (data.misses) delete data.misses[key];
  data.layouts[key] = layout;
  save(cacheDir, data);
  return layout;
}

function applyLayout(item, layout, ocrMods) {
  if (!layout || !Array.isArray(layout.mods)) return false;
  const parsed = Array.isArray(ocrMods) ? [...ocrMods] : [];
  const remaining = [...layout.mods];

  // Enrich parsed stats; never replace the item's own mod list. A wrong or
  // legacy cached layout must not hide a real modifier.
  const merged = parsed.map((mod) => {
    const index = remaining.findIndex((entry) => templateOf(mod.text) === entry.template);
    if (index < 0) return { ...mod, layoutSupported: false };
    const entry = remaining.splice(index, 1)[0];
    const values = Array.isArray(mod.values) && mod.values.length ? mod.values : entry.values;
    return {
      ...mod,
      layoutSupported: true,
      type: entry.support ? 'support' : entry.domain,
      // The listing supplies the stat domain/id; the clipboard advanced header
      // supplies the semantic label (unique, prefix, suffix, corrupted…).
      label: entry.support ? mod.label || null : mod.label || entry.domain,
      values,
      parts:
        Array.isArray(entry.parts) && entry.parts.length
          ? entry.parts.map((part, partIndex) => ({
              min: part.min,
              max: part.max,
              value: Number.isFinite(values[partIndex]) ? values[partIndex] : part.value
            }))
          : mod.parts,
      bounds: entry.bounds || mod.bounds,
      // A band learned from a unique layout applies to this printed line. The
      // multi-line stat matcher must not treat it as a range printed for a
      // larger joined stat, so record where the band came from.
      boundsFromLayout: Boolean(entry.bounds),
      statId: entry.statId || mod.statId
    };
  });

  // Only a completely unreadable OCR tooltip falls back to the listing's mods.
  item.mods = merged.length ? merged : layout.mods.map((entry) => ({
    text: entry.description,
    display: entry.description,
    type: entry.support ? 'support' : entry.domain,
    label: entry.support ? null : entry.domain,
    values: entry.values,
    parts: entry.parts,
    bounds: entry.bounds,
    statId: entry.statId,
    tier: null,
    unscalable: false
  }));
  item.uniqueLayoutApplied = true;
  return true;
}

function getCachedUniqueLayout(item, { league = '', cacheDir, game = 'poe1' } = {}) {
  if (!item || item.rarity !== 'unique' || !item.name) return null;
  const data = store(cacheDir, game);
  return data.layouts[layoutKey(item, league, game)] || null;
}

async function getUniqueLayout(item, options = {}) {
  if (!item || item.rarity !== 'unique' || !item.name || item.unidentified) return null;
  try {
    return await fetchLayout(item, options);
  } catch {
    return null;
  }
}

module.exports = {
  getUniqueLayout,
  getCachedUniqueLayout,
  getBundledUniqueLayout,
  applyLayout,
  layoutFromMatrix,
  templateOf,
  fetchLayout,
  cacheFile
};
