'use strict';

/**
 * Real item art for the Builds paper doll.
 *
 * The repo already ships PoE2 base/unique icons and the trade pipeline stores
 * more base art in the user cache. This module returns those first. Only a new
 * base/unique with no local art does a best-effort, rate-limited GGG trade
 * lookup (one search + one fetch, cached afterwards). Failures are harmless:
 * the UI keeps its placeholder.
 */

const fs = require('node:fs');
const path = require('node:path');
const { loadItems, baseFromName } = require('./trade/items-data');
const { gameConfig } = require('./trade/game');
const { request } = require('./trade/http');

const BUNDLED_ICON_FILES = {
  poe2: [
    path.join(__dirname, '..', '..', 'data', 'poe2', 'base-icons.json'),
    path.join(__dirname, '..', '..', 'data', 'poe2', 'highres-icons.json')
  ],
  poe1: [path.join(__dirname, '..', '..', 'data', 'poe1', 'base-icons.json')]
};
const MAX_TRADE_LOOKUPS = 12;
const bundledIcons = new Map();

function compact(value) {
  return String(value || '').trim().toLowerCase();
}

function foldName(value) {
  return compact(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value), 'utf8');
  } catch {
    /* icon art is decoration; never fail the Builds view for a cache write */
  }
}

function bundled(game) {
  if (bundledIcons.has(game)) return bundledIcons.get(game);
  const manifest = { base: {}, unique: {} };
  for (const file of BUNDLED_ICON_FILES[game] || []) {
    const value = readJson(file, null);
    if (!value || typeof value !== 'object') continue;
    Object.assign(manifest.base, value.base || {});
    Object.assign(manifest.unique, value.unique || {});
  }
  bundledIcons.set(game, manifest);
  return manifest;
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

function safeArtUrl(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (text.startsWith('nyxih-icon://base/')) return text;
  try {
    const url = new URL(text);
    if (
      url.protocol === 'https:' &&
      (url.hostname === 'web.poecdn.com' || url.hostname === 'cdn.poe2db.tw')
    ) {
      return url.href;
    }
  } catch {
    /* ignore malformed CDN art */
  }
  return null;
}

function userCacheIcon(cache, game, unique, name, base) {
  const icons = cache && typeof cache.icons === 'object' && cache.icons ? cache.icons : {};
  const nameKey = compact(name);
  const baseKey = compact(base);
  for (const [key, value] of Object.entries(icons)) {
    const parts = String(key).split('|');
    if (parts[0] !== game) continue;
    if (unique) {
      if (parts[2] === 'unique' && compact(parts[3]) === nameKey) return safeArtUrl(value);
    } else if (parts[2] !== 'unique' && compact(parts[parts.length - 1]) === baseKey) {
      return safeArtUrl(value);
    }
  }
  return null;
}

function artCacheKey(game, unique, name, base) {
  return unique
    ? `${game}|unique|${compact(name)}|${compact(base)}`
    : `${game}|base|${compact(base)}`;
}

function resolveStaticIcon(desc, game, manifest, baseCache, artCache) {
  const unique = desc.rarity === 'unique';
  const name = compact(desc.name);
  const base = compact(desc.baseType);
  const foldedName = foldName(desc.name);
  const foldedBase = foldName(desc.baseType);
  // The high-resolution manifest is keyed by folded (accent-free) names, while
  // the legacy fallback uses the printed name. Prefer the folded key first so
  // a unique such as Mjölner does not resolve to its tiny legacy PNG before
  // the sharper WebP is considered.
  const bundledUrl = unique
    ? manifest.unique?.[foldedName] || manifest.unique?.[name]
    : manifest.base?.[foldedBase] || manifest.base?.[base];
  if (bundledUrl) {
    if (/^https?:\/\//i.test(bundledUrl)) return safeArtUrl(bundledUrl);
    return `nyxih-icon://base/${encodeURIComponent(bundledUrl)}`;
  }
  const fromArtCache = safeArtUrl(artCache.icons?.[artCacheKey(game, unique, name, base)]);
  if (fromArtCache) return fromArtCache;
  return userCacheIcon(baseCache, game, unique, name, base);
}

async function tradeIcon(desc, { game, league }) {
  const config = gameConfig(game);
  if (!league) return { url: null, failed: true };
  const unique = desc.rarity === 'unique';
  const name = String(desc.name || '').trim();
  const base = String(desc.baseType || '').trim();
  if (unique ? !name : !base) return { url: null, failed: false };
  const query = {
    status: { option: 'available' },
    stats: [{ type: 'and', filters: [] }]
  };
  if (unique) {
    query.name = name;
    if (base) query.type = base;
  } else {
    query.type = base;
  }
  try {
    const { json: search } = await request(`${config.search}/${encodeURIComponent(league)}`, {
      method: 'POST',
      body: { query, sort: { price: 'asc' } },
      policy: 'search'
    });
    const ids = (Array.isArray(search?.result) ? search.result : []).slice(0, 6);
    if (!ids.length) return { url: null, failed: false };
    const { json: fetched } = await request(
      `${config.fetch}/${ids.join(',')}?query=${encodeURIComponent(search.id)}`,
      { policy: 'fetch' }
    );
    const nameKey = compact(name);
    const baseKey = compact(base);
    const candidates = (Array.isArray(fetched?.result) ? fetched.result : [])
      .map((entry) => entry?.item || {})
      .filter((item) => {
        if (!item.icon) return false;
        if (compact(item.baseType) !== baseKey) return false;
        if (unique) return compact(item.name) === nameKey && compact(item.rarity) === 'unique';
        return compact(item.rarity) !== 'unique';
      });
    const plain = candidates.filter((item) => iconVariantKeys(item.icon).length === 0);
    const chosen = plain.find((item) => !item.unidentified) || plain[0] || candidates[0];
    return { url: safeArtUrl(chosen?.icon), failed: false };
  } catch (error) {
    return { url: null, failed: error?.code === 'rate-limited' || !error?.code };
  }
}

async function knownBaseFor(desc, game, cacheDir) {
  const rarity = compact(desc.rarity);
  const base = String(desc.baseType || '').trim();
  const name = String(desc.name || '').trim();
  if (!name && !base) return '';
  if (rarity === 'unique') return base || name;
  if (rarity !== 'magic' && base && compact(base) !== compact(name)) return base;
  try {
    const catalog = await loadItems({ cacheDir, game });
    const resolved = baseFromName(base, catalog.bases) || baseFromName(name, catalog.bases);
    if (resolved) return catalog.baseDisplay?.get(compact(resolved)) || resolved;
  } catch {
    /* fall through to the printed base */
  }
  return base || name;
}

async function resolveBuildIcons(items, { game = 'poe2', league = '', cacheDir } = {}) {
  const normalizedGame = game === 'poe1' ? 'poe1' : 'poe2';
  const list = (Array.isArray(items) ? items : []).slice(0, 80);
  const manifest = bundled(normalizedGame);
  const baseCacheFile = cacheDir ? path.join(cacheDir, 'base-icons.json') : null;
  const baseCache = baseCacheFile ? readJson(baseCacheFile, { icons: {} }) : { icons: {} };
  const artCacheFile = cacheDir ? path.join(cacheDir, 'build-icon-cache.json') : null;
  const artCache = artCacheFile ? readJson(artCacheFile, { icons: {} }) : { icons: {} };
  if (!artCache.icons) artCache.icons = {};
  const descriptors = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') {
      descriptors.push(null);
      continue;
    }
    const rarity = ['normal', 'magic', 'rare', 'unique'].includes(compact(raw.rarity))
      ? compact(raw.rarity)
      : 'normal';
    const name = String(raw.name || '').trim().slice(0, 160);
    const baseType = await knownBaseFor(raw, normalizedGame, cacheDir);
    descriptors.push({ rarity, name, baseType });
  }

  const urls = new Array(descriptors.length).fill(null);
  const pending = [];
  for (let index = 0; index < descriptors.length; index += 1) {
    const desc = descriptors[index];
    if (!desc) continue;
    const direct = resolveStaticIcon(desc, normalizedGame, manifest, baseCache, artCache);
    if (direct) {
      urls[index] = direct;
      continue;
    }
    pending.push({ index, desc });
  }
  let lookups = 0;
  let dirty = false;
  for (const { index, desc } of pending) {
    if (lookups >= MAX_TRADE_LOOKUPS) break;
    lookups += 1;
    const found = await tradeIcon(desc, { game: normalizedGame, league });
    if (found.url) {
      urls[index] = found.url;
      artCache.icons[artCacheKey(normalizedGame, desc.rarity === 'unique', desc.name, desc.baseType)] = found.url;
      dirty = true;
    }
    if (found.failed) break;
  }
  if (dirty && artCacheFile) writeJson(artCacheFile, artCache);
  return { ok: true, icons: urls };
}

module.exports = { resolveBuildIcons };
