'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

/**
 * poe.ninja economy overview (documented public surface).
 *
 * Their docs ask for three things and this module does all of them: a descriptive
 * User-Agent, local caching (their data refreshes every ~15 minutes), and no polling
 * storm — one request per category per league per 15 minutes.
 */

const BASE = 'https://poe.ninja/poe1/api/economy/exchange/current/overview';
const TTL_MS = 15 * 60 * 1000;
const USER_AGENT = 'Nyxih price checker (+https://github.com/Kyro-Sohlen/nyxih)';

const memory = new Map();

function slug(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Categories worth trying for a printed item, most specific first. */
function typesFor(name, itemClass = '') {
  const text = String(name || '');
  const klass = String(itemClass || '');
  if (/divination card/i.test(klass)) return ['DivinationCard'];
  if (/map fragment/i.test(klass)) return ['Fragment', 'Currency'];
  // poe.ninja keeps several modern bulk categories separate from Currency.
  // Runic Astrolabe, for example, lives under Astrolabe (not Currency/Fragment);
  // missing that category made the checker fall through to a single stale GGG
  // exchange offer. Order newest/most-specific categories before the generic
  // Currency/Fragment fallbacks.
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
 * Turn one poe.ninja exchange overview into the compact price shape. Pure so
 * tests can lock the Runic Astrolabe (Astrolabe category) parsing without
 * hitting the network.
 */
function parseNinjaOverview(json, wanted, type) {
  const lines = Array.isArray(json?.lines) ? json.lines : [];
  const line = lines.find((entry) => entry.id === wanted);
  if (!line || !Number.isFinite(line.primaryValue)) return null;

  // The rest of the category, so the popup can show what the neighbours cost.
  const siblings = lines
    .filter((entry) => entry.id && Number.isFinite(entry.primaryValue))
    .map((entry) => ({
      id: entry.id,
      chaos: entry.primaryValue,
      volume: Number.isFinite(entry.volumePrimaryValue) ? entry.volumePrimaryValue : 0,
      change:
        entry.sparkline && Number.isFinite(entry.sparkline.totalChange)
          ? entry.sparkline.totalChange
          : null
    }))
    .sort((a, b) => b.chaos - a.chaos);

  return {
    id: wanted,
    chaos: line.primaryValue,
    volume: Number.isFinite(line.volumePrimaryValue) ? line.volumePrimaryValue : 0,
    change:
      line.sparkline && Number.isFinite(line.sparkline.totalChange)
        ? line.sparkline.totalChange
        : null,
    // Recent trend samples for the highest-volume pair (percentage points).
    // The popup draws them as the 7-day sparkline next to the average value.
    sparkline: Array.isArray(line.sparkline?.data)
      ? line.sparkline.data.filter((value) => Number.isFinite(value))
      : [],
    primary: (json.core && json.core.primary) || 'chaos',
    divineRate:
      json.core && json.core.rates && Number.isFinite(json.core.rates.divine)
        ? json.core.rates.divine
        : null,
    type,
    siblings
  };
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

async function loadOverview(type, league, { cacheDir, force = false } = {}) {
  const key = `${league}|${type}`;
  const cached = memory.get(key);
  if (!force && cached && Date.now() - cached.at < TTL_MS) return cached.json;

  if (!force && cacheDir) {
    try {
      const file = path.join(cacheDir, `ninja-${slug(league)}-${slug(type)}.json`);
      const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (disk && disk.json && Date.now() - disk.at < TTL_MS) {
        memory.set(key, disk);
        return disk.json;
      }
    } catch {
      /* no cache */
    }
  }

  const json = await getJson(`${BASE}?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`);
  memory.set(key, { at: Date.now(), json });
  if (cacheDir) {
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(
        path.join(cacheDir, `ninja-${slug(league)}-${slug(type)}.json`),
        JSON.stringify({ at: Date.now(), json }),
        'utf8'
      );
    } catch {
      /* cache is best effort */
    }
  }
  return json;
}

/**
 * Find the ninja line for a printed name.
 * @returns {{ chaos: number, volume: number, change: number|null, primary: string, type: string }|null}
 */
async function ninjaPrice(name, { league, cacheDir, itemClass = '' } = {}) {
  const wanted = slug(name);
  if (!wanted || !league) return null;

  for (const type of typesFor(name, itemClass)) {
    let json;
    try {
      json = await loadOverview(type, league, { cacheDir });
    } catch {
      continue;
    }
    const parsed = parseNinjaOverview(json, wanted, type);
    if (parsed) return parsed;
  }
  return null;
}

module.exports = { ninjaPrice, parseNinjaOverview, slug, typesFor };
