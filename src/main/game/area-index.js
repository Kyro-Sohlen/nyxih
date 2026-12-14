'use strict';

/**
 * ID-keyed area classification from data/area-index/<game>.json.
 *
 * Client.txt loads give the internal area ID (Generating level N area "<ID>")
 * before the entry line. The ID resolves collisions (The Molten Vault vs
 * Molten Vault, Twilight Watchtower, hideout-map IDs) that display names can't.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..', '..');
const cache = new Map();

function normalizeName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function load(game) {
  const key = game === 'poe2' ? 'poe2' : 'poe1';
  if (cache.has(key)) return cache.get(key);
  let raw = null;
  try {
    const packed = path.join(ROOT, 'data', 'area-index', `${key}.json`);
    const unpacked = packed.replace('app.asar', 'app.asar.unpacked');
    const file = fs.existsSync(unpacked) ? unpacked : packed;
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    raw = null;
  }
  const areas = new Map();
  const byName = new Map();
  for (const [id, value] of Object.entries(raw?.areas || {})) {
    if (!Array.isArray(value) || !value.length) continue;
    const entry = {
      id,
      name: String(value[0] || ''),
      act: Number(value[1]) || 0,
      class: String(value[2] || 'other')
    };
    areas.set(id, entry);
    const nameKey = normalizeName(entry.name);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, entry);
  }
  const data = { game: key, generatedAt: raw?.generatedAt || null, areas, byName };
  cache.set(key, data);
  return data;
}

/** Exact area ID lookup. Returns null for unknown IDs. */
function classifyAreaId(game, areaId) {
  const id = String(areaId || '').trim();
  if (!id) return null;
  return load(game).areas.get(id) || null;
}

/**
 * Name fallback (only for logs with no ID hint). Preserve the article; hidden
 * collisions remain ambiguous and are not used for auto-start decisions.
 */
function classifyAreaName(game, areaName) {
  const key = normalizeName(areaName);
  if (!key) return null;
  return load(game).byName.get(key) || null;
}

module.exports = { classifyAreaId, classifyAreaName };
