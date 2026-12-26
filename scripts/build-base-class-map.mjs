'use strict';

/**
 * Build the small, shipped base-name -> local item-class maps used by Builds
 * right-click Trade Search. The full RePoE game exports (data/poe1/game and
 * data/poe2/game) are development-only snapshots and are excluded from the
 * packaged app, so the installed app cannot read them at runtime.
 *
 * Run locally after refreshing the game snapshots:
 *   node scripts/build-base-class-map.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const sources = {
  poe1: path.join(root, 'data', 'poe1', 'game', 'base_items.json'),
  poe2: path.join(root, 'data', 'poe2', 'game', 'base_items.min.json')
};

for (const [game, file] of Object.entries(sources)) {
  if (!fs.existsSync(file)) {
    console.error(`Missing source ${path.relative(root, file)}; cannot rebuild ${game} base classes.`);
    process.exitCode = 1;
    continue;
  }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const classes = new Map();
  const details = new Map();
  for (const value of Object.values(data)) {
    if (!value || typeof value !== 'object') continue;
    const name = typeof value.name === 'string' ? value.name.toLowerCase() : '';
    const itemClass = typeof value.item_class === 'string' ? value.item_class : '';
    if (name && itemClass && !classes.has(name)) classes.set(name, itemClass);
    if (!name || !itemClass || details.has(name)) continue;
    const source = value.properties || {};
    const properties = {};
    for (const key of [
      'armour', 'evasion', 'energy_shield', 'ward', 'block', 'spirit', 'reload_time',
      'attack_time', 'critical_strike_chance', 'physical_damage_min', 'physical_damage_max',
      'range', 'socket_limit'
    ]) {
      if (source[key] !== null && source[key] !== undefined) properties[key] = source[key];
    }
    const requirements = {};
    for (const key of ['level', 'strength', 'dexterity', 'intelligence']) {
      if (value.requirements?.[key]) requirements[key] = value.requirements[key];
    }
    if (Object.keys(properties).length || Object.keys(requirements).length) {
      const implicitText = Array.isArray(value.implicit_text) ? value.implicit_text.filter(Boolean) : [];
      details.set(name, { c: itemClass, p: properties, r: requirements, ...(implicitText.length ? { i: implicitText } : {}) });
    }
  }
  const sorted = Object.fromEntries([...classes.entries()].sort(([a], [b]) => a.localeCompare(b)));
  const out = path.join(root, 'data', game, 'base-classes.json');
  fs.writeFileSync(out, `${JSON.stringify(sorted)}\n`, 'utf8');
  console.log(`wrote ${path.relative(root, out)} (${Object.keys(sorted).length} base names)`);
  const detailSorted = Object.fromEntries([...details.entries()].sort(([a], [b]) => a.localeCompare(b)));
  const detailOut = path.join(root, 'data', game, 'base-details.json');
  fs.writeFileSync(detailOut, `${JSON.stringify(detailSorted)}\n`, 'utf8');
  console.log(`wrote ${path.relative(root, detailOut)} (${Object.keys(detailSorted).length} base names)`);
}
