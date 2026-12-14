'use strict';

/**
 * Per-game campaign progress.
 *
 * Early builds kept every character in one `campaign-progress.json`, so a PoE2
 * character could be the active character while the PoE1 guide was running (and
 * switching games could move the wrong character through zones). Stores are now
 * keyed by game; an existing shared store is migrated once, without modifying
 * the legacy file.
 */

const fs = require('node:fs');
const path = require('node:path');

const LEGACY_FILE = 'campaign-progress.json';

function normalizeZone(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\((?:town|return)\)/gi, ' ')
    .replace(/^return to\s+/, '')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function storePath(userDataDir, game) {
  return path.join(userDataDir, `campaign-progress-${game === 'poe2' ? 'poe2' : 'poe1'}.json`);
}

function campaignZones(campaign) {
  const set = new Set();
  for (const act of campaign?.acts || []) {
    for (const name of [act.town, ...(act.zones || []).map((zone) => zone.name)]) {
      const key = normalizeZone(name);
      if (key) set.add(key);
    }
  }
  return set;
}

function characterZones(character) {
  const names = [character?.currentZone, ...(character?.visits || []).map((visit) => visit?.zone)];
  return names.map(normalizeZone).filter(Boolean);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Migrate the shared legacy store into a per-game file when that game has no
 * store yet. Returns { migrated, path }.
 */
function migrateLegacyStore({ userDataDir, game, campaign, campaignOther = null }) {
  const target = storePath(userDataDir, game);
  if (fs.existsSync(target)) return { migrated: false, path: target };
  const legacy = readJson(path.join(userDataDir, LEGACY_FILE));
  if (!legacy || !legacy.characters || typeof legacy.characters !== 'object') {
    return { migrated: false, path: target };
  }

  const mine = campaignZones(campaign);
  const theirs = campaignOther ? campaignZones(campaignOther) : new Set();
  const picked = {};
  const classified = new Map(); // id -> 'mine' | 'theirs' | 'unknown'
  for (const [id, character] of Object.entries(legacy.characters)) {
    if (!character || typeof character !== 'object') continue;
    const zones = characterZones(character);
    const inMine = zones.some((zone) => mine.has(zone));
    const inTheirs = theirs.size > 0 && zones.some((zone) => theirs.has(zone));
    let kind = 'unknown';
    if (inMine && !inTheirs) kind = 'mine';
    else if (inTheirs && !inMine) kind = 'theirs';
    else if (inMine && inTheirs) kind = 'unknown'; // shared zone name only
    classified.set(id, kind);
    // Unknown characters (fresh, no visits) are kept in both games rather than
    // dropped; a wrong-game extra character is harmless until selected.
    if (kind === 'mine' || kind === 'unknown') picked[id] = character;
  }

  if (!Object.keys(picked).length) return { migrated: false, path: target };

  let activeId = legacy.activeId && picked[legacy.activeId] ? legacy.activeId : null;
  if (!activeId) {
    const candidates = Object.entries(picked)
      .map(([id, character]) => ({
        id,
        kind: classified.get(id) || 'unknown',
        updatedAt: Number(character.updatedAt) || 0
      }))
      .sort((a, b) => {
        const rank = (entry) => (entry.kind === 'mine' ? 0 : 1);
        return rank(a) - rank(b) || b.updatedAt - a.updatedAt;
      });
    activeId = candidates[0]?.id || null;
  }

  const pendingZone = legacy.pendingZone && mine.has(normalizeZone(legacy.pendingZone)) ? legacy.pendingZone : null;
  const store = {
    version: 1,
    activeId,
    pendingZone,
    characters: picked
  };
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(target, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    return { migrated: false, path: target };
  }
  return { migrated: true, path: target };
}

module.exports = { storePath, migrateLegacyStore, normalizeZone };
