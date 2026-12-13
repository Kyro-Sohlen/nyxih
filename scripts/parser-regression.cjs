'use strict';

/**
 * Parser regression for exact weapon stats. These values must match the item
 * tooltip / PoE Overlay calculation; never apply a search-margin factor here.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseItem } = require('../src/main/trade/item-parser');

const fixture = path.join(__dirname, '..', 'test', 'fixtures', 'poe2-rift-fang.txt');
const parsed = parseItem(fs.readFileSync(fixture, 'utf8'), { game: 'poe2' });

assert.equal(parsed.ok, true, parsed.reason || 'parse failed');
const weapon = parsed.item.weapon;
assert.ok(weapon, 'weapon stats missing');
assert.equal(weapon.dps, 40.85);
assert.equal(weapon.pdps, 26.6);
assert.equal(weapon.edps, 14.25);
assert.equal(weapon.crit, 16.8);
assert.equal(weapon.aps, 1.9);
assert.deepEqual(weapon.physical, [[8, 20]]);
assert.deepEqual(weapon.elemental, [[6, 9]]);

console.log('parser regression passed:', {
  dps: weapon.dps,
  pdps: weapon.pdps,
  edps: weapon.edps,
  crit: weapon.crit,
  aps: weapon.aps
});
