'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const familyIndex = require('./bulk-family-index.json');

/**
 * poe.ninja economy overviews (documented public surface), for both games.
 *
 * Their docs ask for: a descriptive User-Agent, local caching (PoE1 overviews
 * refresh roughly every 15 minutes, PoE2 roughly hourly), and no polling storm.
 * Each family (Astrolabe, SoulCores, Forgemarks, ...) is one overview request;
 * the sibling list is the rest of that same response, so it costs no extra call.
 */

const BASES = {
  poe1: 'https://poe.ninja/poe1/api/economy/exchange/current/overview',
  poe2: 'https://poe.ninja/poe2/api/economy/exchange/current/overview'
};
// poe.ninja publishes PoE1 data about every 15 minutes and PoE2 data roughly
// hourly; do not poll faster than the source actually changes.
const TTL_MS = {
  poe1: 15 * 60 * 1000,
  poe2: 60 * 60 * 1000
};
const USER_AGENT = 'Nyxih price checker (+https://github.com/Kyro-Sohlen/nyxih)';

const memory = new Map();

const FAMILY_BY_ID = (() => {
  const out = { poe1: new Map(), poe2: new Map() };
  for (const game of ['poe1', 'poe2']) {
    for (const [type, ids] of Object.entries(familyIndex[game] || {})) {
      for (const id of ids || []) {
        if (!out[game].has(id)) out[game].set(id, type);
      }
    }
  }
  return out;
})();

function normalizeGame(game) {
  return game === 'poe2' ? 'poe2' : 'poe1';
}

function slug(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function familyForId(game, id) {
  const map = FAMILY_BY_ID[normalizeGame(game)];
  return (id && map.get(String(id))) || '';
}

function familyTypes(family, game) {
  if (family === 'DivinationCard') return ['DivinationCard'];
  const fallbacks = game === 'poe2' ? ['Currency', 'Fragments'] : ['Currency', 'Fragment'];
  return [family, ...fallbacks.filter((type) => type !== family)];
}

/** PoE1 categories worth trying for a printed item, most specific first. */
function poe1TypesFor(name, itemClass = '') {
  const text = String(name || '');
  const klass = String(itemClass || '');
  if (/divination card/i.test(klass)) return ['DivinationCard'];
  if (/map fragment/i.test(klass)) return ['Fragment', 'Currency'];
  if (/astrolabe/i.test(text)) return ['Astrolabe', 'Currency', 'Fragment'];
  if (/runegraft/i.test(text)) return ['Runegraft', 'Currency', 'Fragment'];
  if (/allflame ember/i.test(text)) return ['AllflameEmber', 'Currency', 'Fragment'];
  if (/enshrouding crystal/i.test(text)) return ['EnshroudingCrystal', 'Currency', 'Fragment'];
  if (/delirium orb/i.test(text)) return ['DeliriumOrb', 'Currency', 'Fragment'];
  if (/^omen\b/i.test(text)) return ['Omen', 'Currency', 'Fragment'];
  if (/tattoo/i.test(text)) return ['Tattoo', 'Currency', 'Fragment'];
  if (/essence/i.test(text)) return ['Essence', 'Currency', 'Fragment'];
  if (/thread/i.test(text)) return ['Thread', 'Fragment', 'Currency'];
  if (/ducat/i.test(text)) return ['Ducat', 'Currency', 'Fragment'];
  if (/djinn coin/i.test(text)) return ['DjinnCoin', 'Currency', 'Fragment'];
  if (/burial medallion|astragali|exotic coinage|scrap metal|artifact/i.test(text)) {
    return ['Artifact', 'Currency', 'Fragment'];
  }
  if (/oil$/i.test(text)) return ['Oil', 'Currency', 'Fragment'];
  if (/fossil$/i.test(text)) return ['Fossil', 'Currency', 'Fragment'];
  if (/resonator$/i.test(text)) return ['Resonator', 'Currency', 'Fragment'];
  if (/scarab$/i.test(text)) return ['Scarab', 'Currency', 'Fragment'];
  if (/catalyst$/i.test(text)) return ['Currency', 'Fragment'];
  if (/splinter|vessel|fragment|offering|invitation/i.test(text)) {
    return ['Fragment', 'Currency'];
  }
  return ['Currency', 'Fragment'];
}

/**
 * PoE2 fallback patterns for items newer than the family snapshot. The index
 * file handles every current poe.ninja id exactly; these patterns keep new or
 * renamed items in the right family without a network probe.
 */
function poe2TypesFor(name, itemClass = '') {
  const text = String(name || '');
  const klass = String(itemClass || '');
  if (/map fragment/i.test(klass)) return ['Fragments', 'Currency'];
  if (/uncut (?:skill|support|spirit) gem|uncut gem/i.test(text) || /uncut/i.test(klass)) {
    return ['UncutGems', 'Currency'];
  }
  if (/lineage/i.test(text) || /lineage/i.test(klass)) return ['LineageSupportGems', 'Currency'];
  if (/soul\s*core/i.test(text) || /soul\s*cores?/i.test(klass)) return ['SoulCores', 'Currency'];
  if (/\brunes?\b/i.test(text) || /runes?/i.test(klass)) return ['Runes', 'Currency'];
  if (/^essence\b|essence of/i.test(text) || /essences?/i.test(klass)) return ['Essences', 'Currency'];
  if (/^omen\b/i.test(text) || /omens?/i.test(klass)) return ['Ritual', 'Currency'];
  if (/\bidol\b/i.test(text) || /idols?/i.test(klass)) return ['Idols', 'Currency'];
  if (/jawbone|collarbone|cranium|\brib\b|gaze/i.test(text)) return ['Abyss', 'Currency'];
  if (
    /forgemark|bloodmark|bloodvial|crimson (?:iron|copper|leather|silver)|sanguar (?:resin|thread|oil)|auric gold|eternal gold|vermilion gold|sanguine iron|sovereign iron|bloodstone|hide$/i.test(
      text
    )
  ) {
    return ['Forgemarks', 'Currency'];
  }
  if (/verisium|\balloy\b|starlit ore|crest of|runefather/i.test(text)) {
    return ['Verisium', 'Currency'];
  }
  if (/expedition logbook|flux/i.test(text)) return ['Expedition', 'Currency'];
  if (/liquid /i.test(text)) return ['Delirium', 'Currency'];
  if (/saga$/i.test(text)) return ['Ritual', 'Currency'];
  if (
    /breachlord sac|breach splinter|breachstone|reliquary key|crisis fragment|audience with the king|simulacrum|origin (?:cradle|core|spark)|call of the shadows|against the darkness|head of the king|fate$/i.test(
      text
    )
  ) {
    return ['Fragments', 'Currency'];
  }
  if (/catalyst|breach/i.test(text)) return ['Breach', 'Currency'];
  return ['Currency', 'Fragments'];
}

/**
 * Categories worth trying for a printed item, most specific first. An exact
 * family-index hit (by trade id) wins; otherwise name/class patterns apply.
 */
function typesFor(name, itemClass = '', game = 'poe1', id = '') {
  const normalized = normalizeGame(game);
  const family = familyForId(normalized, id);
  if (family) return familyTypes(family, normalized);
  return normalized === 'poe2' ? poe2TypesFor(name, itemClass) : poe1TypesFor(name, itemClass);
}

function convertPrice(value, primary, rates = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) return { chaos: null, divine: null, exalted: null };
  const convert = (unit) => {
    if (primary === unit) return num;
    const rate = Number(rates[unit]);
    return Number.isFinite(rate) && rate > 0 ? num * rate : null;
  };
  return { chaos: convert('chaos'), divine: convert('divine'), exalted: convert('exalted') };
}

/**
 * Turn one poe.ninja exchange overview into the compact price shape. Pure so
 * tests can lock the Runic Astrolabe (Astrolabe, PoE1 primary chaos) and the
 * PoE2 Forgemark/Soul Core families (primary divine, ex/chaos cross-rates)
 * without hitting the network.
 */
function parseNinjaOverview(json, wanted, type) {
  const lines = Array.isArray(json?.lines) ? json.lines : [];
  const line = lines.find((entry) => entry.id === wanted);
  if (!line || !Number.isFinite(line.primaryValue)) return null;

  const core = json?.core || {};
  const primary = core.primary || 'chaos';
  const secondary = core.secondary || 'divine';
  const rates = core.rates && typeof core.rates === 'object' ? core.rates : {};
  const forLine = (entry) => ({
    id: entry.id,
    value: entry.primaryValue,
    ...convertPrice(entry.primaryValue, primary, rates),
    volume: Number.isFinite(entry.volumePrimaryValue) ? entry.volumePrimaryValue : 0,
    change:
      entry.sparkline && Number.isFinite(entry.sparkline.totalChange)
        ? entry.sparkline.totalChange
        : null
  });

  const siblings = lines
    .filter((entry) => entry.id && Number.isFinite(entry.primaryValue))
    .map(forLine)
    .sort((a, b) => b.value - a.value);

  return {
    id: wanted,
    type,
    ...forLine(line),
    primary,
    secondary,
    rates,
    familyTotal: siblings.length,
    sparkline: Array.isArray(line.sparkline?.data)
      ? line.sparkline.data.filter((value) => Number.isFinite(value))
      : [],
    // Backward-compatible alias: rate for converting primary units to divine.
    // PoE1: chaos→divine; PoE2: primary is already divine.
    divineRate:
      primary === 'divine'
        ? 1
        : Number.isFinite(Number(rates.divine))
          ? Number(rates.divine)
          : null,
    siblings
  };
}

/**
 * poe.ninja's Currency overview already publishes a consistent market average.
 * Convert its primary-currency lines into chaos-per-unit rates so mixed-currency
 * price listings can be sorted by real value (1 Divine ≈ 20 Chaos), not by the
 * raw number in the listing.
 */
function chaosRatesFromOverview(json) {
  if (!json || !Array.isArray(json.lines)) return null;
  const core = json.core && typeof json.core === 'object' ? json.core : {};
  const primary = core.primary || 'chaos';
  const coreRates = core.rates && typeof core.rates === 'object' ? core.rates : {};
  const lines = json.lines;
  const primaryLine = lines.find((line) => line && line.id === primary);
  const chaosLine = lines.find((line) => line && line.id === 'chaos');
  let primaryChaos = primary === 'chaos' ? 1 : Number(coreRates.chaos);
  if (!Number.isFinite(primaryChaos) || primaryChaos <= 0) {
    const primaryValue = Number(primaryLine?.primaryValue);
    const chaosValue = Number(chaosLine?.primaryValue);
    primaryChaos =
      Number.isFinite(primaryValue) && Number.isFinite(chaosValue) && chaosValue > 0
        ? primaryValue / chaosValue
        : null;
  }
  if (!Number.isFinite(primaryChaos) || primaryChaos <= 0) return null;
  const rates = { chaos: 1 };
  for (const line of lines) {
    if (!line || typeof line.id !== 'string' || !line.id || line.id === 'chaos') continue;
    const value = Number(line.primaryValue);
    if (!Number.isFinite(value) || value <= 0) continue;
    rates[line.id] = value * primaryChaos;
  }
  if (primary !== 'chaos' && !Number.isFinite(rates[primary])) rates[primary] = primaryChaos;
  return rates;
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`poe.ninja returned ${res.statusCode}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(8000, () => req.destroy(new Error('poe.ninja timed out')));
  });
}

function cacheFile(game, league, type) {
  return `ninja-${normalizeGame(game)}-${slug(league)}-${slug(type)}.json`;
}

async function loadOverview(game, type, league, { cacheDir, force = false } = {}) {
  const normalized = normalizeGame(game);
  const ttl = TTL_MS[normalized] || TTL_MS.poe1;
  const key = `${normalized}|${league}|${type}`;
  const cached = memory.get(key);
  if (!force && cached && Date.now() - cached.at < ttl) return cached.json;

  if (!force && cacheDir) {
    try {
      const file = path.join(cacheDir, cacheFile(normalized, league, type));
      const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (disk && disk.json && Date.now() - disk.at < ttl) {
        memory.set(key, disk);
        return disk.json;
      }
    } catch {
      /* no cache */
    }
  }

  const json = await getJson(
    `${BASES[normalized]}?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`
  );
  memory.set(key, { at: Date.now(), json });
  if (cacheDir) {
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(
        path.join(cacheDir, cacheFile(normalized, league, type)),
        JSON.stringify({ at: Date.now(), json }),
        'utf8'
      );
    } catch {
      /* cache is best effort */
    }
  }
  return json;
}

/** Cache-only peek at a poe.ninja overview; never waits on the network. */
function readCachedOverview(game, type, league, { cacheDir } = {}) {
  if (!league) return null;
  const normalized = normalizeGame(game);
  const ttl = TTL_MS[normalized] || TTL_MS.poe1;
  const key = `${normalized}|${league}|${type}`;
  const cached = memory.get(key);
  if (cached && Date.now() - cached.at < ttl) return cached.json;
  if (cacheDir) {
    try {
      const disk = JSON.parse(
        fs.readFileSync(path.join(cacheDir, cacheFile(normalized, league, type)), 'utf8')
      );
      if (disk && disk.json && Date.now() - disk.at < ttl) {
        memory.set(key, disk);
        return disk.json;
      }
    } catch {
      /* cache is best effort */
    }
  }
  return null;
}

/** Read cached Currency rates for listing sorting; no network. */
function readCachedNinjaChaosRates({ league, cacheDir, game = 'poe1' } = {}) {
  const json = readCachedOverview(game, 'Currency', league, { cacheDir });
  return json ? chaosRatesFromOverview(json) : null;
}

/** Load the Currency overview (network only when its cache is missing/stale). */
async function ninjaChaosRates({ league, cacheDir, game = 'poe1' } = {}) {
  if (!league) return null;
  try {
    const json = await loadOverview(normalizeGame(game), 'Currency', league, { cacheDir });
    return chaosRatesFromOverview(json);
  } catch {
    return null;
  }
}

/**
 * Find the poe.ninja line for a printed item. `id` is the GGG trade id; when it
 * matches the family snapshot, exactly one overview is requested. The other
 * entries in that same overview become the family siblings.
 */
async function ninjaPrice(name, { league, cacheDir, itemClass = '', game = 'poe1', id = '' } = {}) {
  const normalized = normalizeGame(game);
  const wanted = id || slug(name);
  if (!wanted || !league) return null;

  for (const type of typesFor(name, itemClass, normalized, wanted)) {
    let json;
    try {
      json = await loadOverview(normalized, type, league, { cacheDir });
    } catch {
      continue;
    }
    const parsed = parseNinjaOverview(json, wanted, type);
    if (parsed) return parsed;
  }
  return null;
}

module.exports = {
  ninjaPrice,
  ninjaChaosRates,
  readCachedNinjaChaosRates,
  chaosRatesFromOverview,
  parseNinjaOverview,
  slug,
  typesFor,
  familyForId
};
