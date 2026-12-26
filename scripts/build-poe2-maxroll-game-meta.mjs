'use strict';

/**
 * Build the compact PoE2 item/mod/gem lookup used by the Maxroll planner
 * importer. The full data/poe2/game snapshots are development-only and are
 * not shipped in the installer.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const game = path.join(root, 'data', 'poe2', 'game');
const read = (file) => JSON.parse(fs.readFileSync(path.join(game, file), 'utf8'));

const baseItems = read('base_items.min.json');
const bases = {};
for (const [id, entry] of Object.entries(baseItems)) {
  if (!entry?.name) continue;
  const implicitIds = Array.isArray(entry.implicits) ? entry.implicits.map(String) : [];
  bases[id] = { name: String(entry.name), ...(implicitIds.length ? { implicits: implicitIds } : {}) };
}

const gameMods = read('mods.min.json');
const mods = {};
for (const [id, entry] of Object.entries(gameMods)) {
  if (!entry?.text) continue;
  mods[id] = {
    text: String(entry.text),
    stats: (Array.isArray(entry.stats) ? entry.stats : []).map((stat) => String(stat.id || ''))
  };
}

const uniques = {};
for (const entry of Object.values(read('uniques.min.json'))) {
  const id = entry?.visual_identity?.id;
  if (id && entry?.name) uniques[id] = String(entry.name);
}

const gameGems = read('skill_gems.min.json');
const gems = {};
for (const [id, entry] of Object.entries(gameGems)) {
  gems[id] = {
    name: String(entry?.base_item?.display_name || String(id).split('/').pop()),
    type: String(entry?.gem_type || '')
  };
}

const out = { source: 'PoE2 game data min snapshots', bases, mods, uniques, gems };
const target = path.join(root, 'data', 'poe2', 'maxroll-game-meta.json');
fs.writeFileSync(target, `${JSON.stringify(out)}\n`, 'utf8');
console.log(
  `wrote ${path.relative(root, target)}: ${Object.keys(bases).length} bases, ${Object.keys(mods).length} mods, ` +
  `${Object.keys(uniques).length} uniques, ${Object.keys(gems).length} gems, ` +
  `${(fs.statSync(target).size / 1024).toFixed(0)} KiB`
);
