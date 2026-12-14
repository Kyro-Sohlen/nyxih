'use strict';

/**
 * Official hourly Currency Exchange data.
 *
 * GGG publishes one digest per hour at:
 *   https://web.poecdn.com/api/currency-exchange[/<realm>]/<hour>
 *
 * Each market is [fromMetadataId, toMetadataId] with ratios, stock and volume.
 * We fetch the last N completed hours and turn each pair into a small series so
 * the Market view can draw a trend graph without a third-party price site.
 */

const fs = require('node:fs');
const path = require('node:path');

const HOURS = 3600;
const CACHE_TTL = 10 * 60 * 1000;
const RANGES = {
  '1h': { span: 2, step: 1, label: '1h' },
  '6h': { span: 6, step: 1, label: '6h' },
  '12h': { span: 12, step: 1, label: '12h' },
  '24h': { span: 24, step: 1, label: '24h' },
  '3d': { span: 72, step: 4, label: '3d' },
  '1w': { span: 168, step: 6, label: '1w' }
};
const dataCache = new Map();
const hourCache = new Map();
let metadataCache = null;

function realmFor(game) {
  return game === 'poe2' ? 'poe2' : '';
}

function hourStart(offset = 1) {
  return Math.floor(Date.now() / 1000 / HOURS) * HOURS - offset * HOURS;
}

function rangeOffsets(span, step) {
  const offsets = [];
  for (let offset = span; offset > 1; offset -= step) offsets.push(offset);
  offsets.push(1);
  return offsets;
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': 'Nyxih/0.92 (local market viewer)' }
  });
  if (!response.ok) throw new Error(`Currency exchange returned ${response.status}`);
  return response.json();
}

async function loadHour(game, hour) {
  const key = `${game}|${hour}`;
  if (hourCache.has(key)) return hourCache.get(key);
  const realm = realmFor(game);
  const base = `https://web.poecdn.com/api/currency-exchange${realm ? `/${realm}` : ''}`;
  const data = await fetchJson(`${base}/${hour}`);
  if (hourCache.size > 40) hourCache.delete(hourCache.keys().next().value);
  hourCache.set(key, data);
  return data;
}

/**
 * Fetch sparse hourly points for a range. The endpoint only returns one hour
 * per request, so long ranges are sampled (e.g. every 4h/6h) instead of
 * downloading hundreds of megabytes of full-market digests.
 */
async function fetchRange(game, offsets) {
  const results = new Array(offsets.length).fill(null);
  let cursor = 0;
  const worker = async () => {
    while (cursor < offsets.length) {
      const index = cursor;
      cursor += 1;
      const hour = hourStart(offsets[index]);
      try {
        results[index] = { hour, data: await loadHour(game, hour) };
      } catch {
        /* a missing hour must not kill the whole view */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, offsets.length) }, worker));
  return results.filter(Boolean);
}

function prettyId(id) {
  const tail = String(id || '').split('/').pop() || 'Unknown';
  return tail
    .replace(/^Currency/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function loadMetadata(app) {
  if (metadataCache) return metadataCache;
  const names = new Map();
  const icons = new Map();
  try {
    const packed = path.join(app.getAppPath(), 'data', 'poe2', 'db', 'nyxih-poe2.sqlite');
    const unpacked = packed.replace('app.asar', 'app.asar.unpacked');
    const dbPath = fs.existsSync(unpacked) ? unpacked : packed;
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(dbPath, { readOnly: true });
    const rows = db.prepare("select game_key, name from poe2_game_ids where kind = 'base'").all();
    for (const row of rows) names.set(row.game_key, row.name);
    db.close();
  } catch {
    /* names fall back to readable IDs */
  }
  try {
    const iconPath = path.join(app.getAppPath(), 'data', 'poe2', 'base-icons.json');
    const raw = JSON.parse(fs.readFileSync(iconPath, 'utf8'));
    for (const [name, file] of Object.entries(raw.base || {})) {
      icons.set(name.toLowerCase(), file);
    }
  } catch {
    /* icons are optional */
  }
  metadataCache = { names, icons };
  return metadataCache;
}

function displayName(metadataIds, side, names) {
  const id = metadataIds?.[side] || '';
  return names.get(id) || prettyId(id);
}

function iconUrl(metadataIds, side, names, icons) {
  const name = displayName(metadataIds, side, names);
  const file = icons.get(name.toLowerCase());
  return file ? `nyxih-icon://base/${encodeURIComponent(file)}` : '';
}

function rateFor(market) {
  const pair = market.market_pair || [];
  const from = pair[0];
  const to = pair[1];
  const fromRatio = Number(market.lowest_ratio?.[from]) || 0;
  const toRatio = Number(market.lowest_ratio?.[to]) || 0;
  if (!fromRatio || !toRatio) return null;
  return toRatio / fromRatio;
}

function ratioRange(market) {
  const pair = market.market_pair || [];
  const from = pair[0];
  const to = pair[1];
  const lowFrom = Number(market.lowest_ratio?.[from]) || 0;
  const lowTo = Number(market.lowest_ratio?.[to]) || 0;
  const highFrom = Number(market.highest_ratio?.[from]) || 0;
  const highTo = Number(market.highest_ratio?.[to]) || 0;
  return {
    low: lowFrom && lowTo ? lowTo / lowFrom : null,
    high: highFrom && highTo ? highTo / highFrom : null
  };
}

async function getMarketData(app, { game = 'poe2', league = '', range = '12h', hours = 12 } = {}) {
  let rangeKey = RANGES[range] ? range : '12h';
  // Backwards-compatible callers (favourites widget) send { hours }.
  if (!RANGES[range] && Number.isFinite(Number(hours))) rangeKey = Number(hours) >= 24 ? '24h' : '12h';
  const config = RANGES[rangeKey];
  const cacheKey = `${game}|${rangeKey}|${league || ''}`;
  const cached = dataCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.data;
  const hourly = await fetchRange(game, rangeOffsets(config.span, config.step));
  if (!hourly.length) throw new Error('No currency exchange data returned.');
  const leagues = new Map();
  for (const entry of hourly) {
    for (const market of entry.data.markets || []) {
      leagues.set(market.league, (leagues.get(market.league) || 0) + 1);
    }
  }
  const resolvedLeague =
    league && leagues.has(league)
      ? league
      : [...leagues.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  if (!resolvedLeague) {
    return { game, league: '', range: rangeKey, rangeLabel: config.label, hours: [], rows: [], updatedAt: Date.now() };
  }
  const { names, icons } = loadMetadata(app);
  const pairs = new Map();
  const hourList = [];
  for (const { hour, data } of hourly) {
    const markets = (data.markets || []).filter((market) => market.league === resolvedLeague);
    const hourIndex = hourList.length;
    hourList.push(hour);
    for (const market of markets) {
      const id = market.market_id || (market.market_pair || []).join('|');
      if (!id) continue;
      let row = pairs.get(id);
      if (!row) {
        row = {
          id,
          pair: market.market_pair || [],
          fromName: displayName(market.market_pair, 0, names),
          toName: displayName(market.market_pair, 1, names),
          fromIcon: iconUrl(market.market_pair, 0, names, icons),
          toIcon: iconUrl(market.market_pair, 1, names, icons),
          lowRate: null,
          highRate: null,
          latestVolume: 0,
          history: Array.from({ length: hourly.length }, () => null),
          volume: 0
        };
        pairs.set(id, row);
      }
      const rate = rateFor(market);
      if (rate !== null) row.history[hourIndex] = rate;
      const range = ratioRange(market);
      if (range.low !== null) row.lowRate = range.low;
      if (range.high !== null) row.highRate = range.high;
      const traded = Object.values(market.volume_traded || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
      row.volume = Math.max(row.volume, traded);
      if (hourIndex === hourly.length - 1) row.latestVolume = traded;
    }
  }
  const rows = [...pairs.values()]
    .filter((row) => row.history.some((value) => value !== null))
    .map((row) => {
      const series = row.history.filter((value) => value !== null);
      const latest = series[series.length - 1] || 0;
      const first = series[0] || latest;
      const change = first > 0 ? ((latest - first) / first) * 100 : 0;
      return { ...row, rate: latest, change };
    })
    .sort((a, b) => b.volume - a.volume || b.rate - a.rate);
  const result = {
    game,
    league: resolvedLeague,
    range: rangeKey,
    rangeLabel: config.label,
    spanHours: config.span,
    stepHours: config.step,
    hours: hourList,
    rows,
    updatedAt: Date.now()
  };
  if (dataCache.size > 12) dataCache.delete(dataCache.keys().next().value);
  dataCache.set(cacheKey, { at: Date.now(), data: result });
  return result;
}

module.exports = { getMarketData };
