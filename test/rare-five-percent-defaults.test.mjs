import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { groupMin, groupMax } = require('../src/main/trade/client.js');

function roll(overrides = {}) {
  return {
    id: 'explicit.test',
    text: '#% increased Physical Damage',
    label: 'explicit',
    type: 'explicit',
    roll: 92,
    tier: 4,
    bounds: { min: 80, max: 100 },
    ...overrides
  };
}

test('ordinary rare gear in both games uses relative 5% rounded down for every numeric roll, with T1 exact', () => {
  for (const item of [
    { game: 'poe1', rarity: 'rare', itemClass: 'Rings' },
    { game: 'poe2', rarity: 'rare', itemClass: 'Rings' },
    { game: 'poe2', rarity: 'rare', itemClass: 'Charms' },
    { game: 'poe2', rarity: 'rare', itemClass: 'Jewels' }
  ]) {
    assert.equal(groupMin(roll(), item, {}, 0.95, false), 87, `${item.game} ${item.itemClass}: 92 × 0.95 = 87.4 → 87`);
    assert.equal(
      groupMin(roll({ roll: 17, bounds: { min: 10, max: 20 } }), item, {}, 0.95, false),
      16,
      `${item.game} ${item.itemClass}: 17 × 0.95 = 16.15 → 16`
    );
    assert.equal(groupMin(roll({ tier: 1 }), item, {}, 0.95, false), 92, 'T1 remains exact in both games');
  }
  assert.equal(groupMin(roll(), { rarity: 'unique', game: 'poe2' }, {}, 0.95, false), 92);
  assert.equal(groupMin(roll(), { rarity: 'magic', game: 'poe2' }, {}, 0.95, false), 82, 'Magic keeps its existing range');
});

test('5% relative rare defaults apply to pseudo totals and rune/enchantment rows too', () => {
  const rare = { game: 'poe2', rarity: 'rare', itemClass: 'Rings' };
  const pseudo = roll({
    id: 'pseudo.pseudo_total_fire_resistance',
    text: '+#% total Fire Resistance',
    pseudo: true,
    tier: null,
    roll: 90,
    bounds: null
  });
  assert.equal(groupMin(pseudo, rare, {}, 0.95, false), 85, 'the pseudo sum 90 × 0.95 = 85.5 → 85');
  assert.equal(groupMin(roll({ rune: true, label: 'rune' }), rare, {}, 0.95, false), 87);
  assert.equal(
    groupMin(roll({ id: 'explicit.stat_1509134228', roll: 21, bounds: { min: 15, max: 25 } }), rare, {}, 0.95, false),
    19,
    '21 × 0.95 = 19.95 → 19, even below the tier band floor 15 is allowed'
  );
});

test('rare five-percent scoping leaves maps, waystones, tablets, relics and gems on their existing rules', () => {
  for (const itemClass of ['Maps', 'Waystones', 'Tablets', 'Relics', 'Skill Gems', 'Map Fragments']) {
    const value = groupMin(roll(), { rarity: 'rare', game: itemClass === 'Maps' ? 'poe1' : 'poe2', itemClass }, {}, 0.95, false);
    assert.notEqual(value, 87, `${itemClass} must not receive the ordinary rare gear default`);
  }
});

test('rare reverse and inverted stats keep their EE2 direction while using the 5% relative value', () => {
  const rare = { game: 'poe2', rarity: 'rare', itemClass: 'Rings' };
  const reverse = roll({
    id: 'explicit.stat_2267564181',
    text: 'Require # additional enemies to be Surrounded',
    roll: -14,
    bounds: { min: -15, max: -10 }
  });
  assert.equal(groupMin(reverse, rare, {}, 0.95, false), -14);
  assert.equal(groupMax(reverse, {}, rare), -12, 'the reverse threshold is 5% looser on the correct API side');
  const inverted = roll({
    id: 'explicit.stat_644456512',
    text: '#% reduced Flask Charges used',
    roll: -14,
    bounds: { min: -15, max: -10 },
    ee2SignedRoll: -14,
    ee2SignedBounds: { min: -15, max: -10 }
  });
  assert.equal(groupMin(inverted, rare, {}, 0.95, false), 13);
  assert.equal(groupMax(inverted, {}, rare), null);
});
