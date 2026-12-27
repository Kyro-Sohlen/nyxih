import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  priceCheck,
  isCharmSlotText,
  charmSlotExactRoll,
  groupMin,
  groupMax,
  widenSteps,
  shrinkSpecsForComplexity,
  uniqueRelaxationGroups,
  defaultEnabledIds,
  selectRareDefaultIds,
  selectPoe2PseudoDefaultIds,
  selectPoe2ExactDefaultIds
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

// Keep this regression offline: seed the stat table used by the trade-family
// lookups instead of depending on the user's downloaded cache or the network.
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-charm-slots-'));
const groups = [
  {
    id: 'explicit',
    entries: [
      { id: 'explicit.stat_554899692', text: '# Charm Slot (Global)' },
      { id: 'explicit.stat_2582079000', text: 'Has # Charm Slot' },
      { id: 'explicit.stat_1416292992', text: 'Has # Charm Slot' },
      { id: 'explicit.stat_2451402625', text: '#% increased Armour and Evasion' },
      { id: 'explicit.stat_2901986750', text: '#% to all Elemental Resistances' }
    ]
  },
  {
    id: 'implicit',
    entries: [
      { id: 'implicit.stat_1416292992', text: 'Has # Charm Slot' },
      { id: 'implicit.stat_680068163', text: '#% increased Stun Threshold' }
    ]
  },
  {
    id: 'rune',
    entries: [{ id: 'rune.stat_554899692', text: '# Charm Slot (Global)' }]
  },
  {
    id: 'fractured',
    entries: [{ id: 'fractured.stat_554899692', text: '# Charm Slot (Global)' }]
  }
];
fs.writeFileSync(
  path.join(cacheDir, 'trade-stats-poe2.json'),
  JSON.stringify({ fetchedAt: Date.now(), groups }),
  'utf8'
);
after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));

const pragmatism = `Item Class: Body Armours
Rarity: Unique
Pragmatism
Maji Platemail
--------
Armour: 1000
Evasion Rating: 500
--------
Item Level: 80
--------
{ Unique Modifier }
261(200-260)% increased Armour and Evasion
+20(10-20)% to all Elemental Resistances
+17% to Chaos Resistance
+2(1-3) Charm Slots
Charms cannot be Used
Grants Wildwood Empowerment Bonuses based on your Charms
--------
`;

const headhunter = `Item Class: Belts
Rarity: Unique
Headhunter
Heavy Belt
--------
Item Level: 80
--------
{ Implicit Modifier }
20(15-25)% increased Stun Threshold
2(1-3) Charm Slot
--------
{ Unique Modifier }
+50(40-60) to maximum Life
+30(20-30) to Strength
+30(20-30) to Dexterity
When you kill a Rare monster, you gain its Modifiers for 60(40-60) seconds
--------
`;

const runeWand = `Item Class: Wands
Rarity: Rare
Test Wand
Attuned Wand
--------
Item Level: 80
--------
{ Rune Modifier — Attribute }
+1 Charm Slot
--------
{ Prefix Modifier "Flame" (Tier: 1) }
Adds 10(9-11) to 20(18-22) Fire Damage
--------
`;

async function preview(itemText, options = {}) {
  const result = await priceCheck({
    itemText,
    league: 'Charm Slots Test',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    ...options
  });
  assert.equal(result.ok, true, result.message || `priceCheck failed: ${result.reason}`);
  return result;
}

function charmFilter(result) {
  return result.filters.find((filter) => isCharmSlotText(filter.text));
}

function queryStatFilters(result) {
  const specs = result.filters
    .filter((filter) => filter.enabled)
    .map((filter) => ({
      id: filter.id,
      key: filter.key,
      min: filter.min,
      max: filter.max,
      negated: filter.negated,
      orIds: filter.orIds
    }));
  const body = buildQuery(result.item, specs, { category: result.category, game: 'poe2' });
  return body.query.stats.flatMap((group) => group.filters || []);
}

test('Charm Slot wording is detected across variants while other charm stats stay untouched', () => {
  for (const text of [
    '+2 Charm Slots',
    'Has +2 Charm Slots',
    '2 Charm Slot',
    'Has (1-3) Charm Slot',
    '+(0-2) Charm Slots',
    '+# Charm Slots',
    '# Charm Slot (Global)',
    'Has # Charm Slot',
    'Grants +1 Charm Slot'
  ]) {
    assert.equal(isCharmSlotText(text), true, text);
  }
  for (const text of [
    '# to Spirit for each of your empty Charm slots',
    '#% increased Charm Charges gained',
    'Grants Wildwood Empowerment Bonuses based on your Charms',
    'Charms cannot be Used'
  ]) {
    assert.equal(isCharmSlotText(text), false, text);
  }

  const charm = {
    id: 'explicit.stat_554899692',
    key: 'explicit.stat_554899692',
    text: '# Charm Slot (Global)',
    roll: 2,
    bounds: { min: 1, max: 3 },
    mods: [{ type: 'explicit', text: '+2 Charm Slots' }]
  };
  const other = {
    id: 'explicit.other',
    key: 'explicit.other',
    text: '#% increased Rarity',
    roll: 17,
    bounds: { min: 16, max: 19 },
    mods: [{ type: 'explicit', text: '17% increased Rarity' }]
  };
  const item = { game: 'poe2', rarity: 'unique' };

  assert.equal(charmSlotExactRoll(charm), 2);
  assert.equal(groupMin(charm, item, {}, 0.95, false), 2);
  assert.equal(groupMax(charm, {}, item, { rangeMin: false }), 2);
  assert.equal(groupMin(charm, item, { [charm.key]: 1 }, 0.7, true), 2, 'a user min cannot widen/downgrade the bucket');
  assert.equal(groupMax(charm, { [charm.key]: 3 }, item, { rangeMin: true }), 2, 'a user max cannot widen/downgrade the bucket');

  const steps = widenSteps(item, [charm, other]);
  assert.ok(steps.length > 1);
  for (const step of steps) {
    const kept = step.mods.find((group) => group === charm);
    assert.ok(kept, 'Charm Slots stay in every widening step');
    assert.equal(groupMin(kept, item, {}, step.margin, step.rangeMin), 2);
    assert.equal(groupMax(kept, {}, item, { rangeMin: step.rangeMin }), 2);
  }
  assert.equal(widenSteps(item, [charm]).length, 1, 'a lone pinned charm row offers no variable-roll widening');

  const specs = [
    { id: 'explicit.other', min: 17 },
    { id: charm.id, key: charm.key, min: 2, max: 2, exact: true },
    { id: 'explicit.other2', min: 5 }
  ];
  const shrunk = shrinkSpecsForComplexity(specs);
  assert.ok(shrunk.some((spec) => spec.key === charm.key && spec.exact === true && spec.min === 2 && spec.max === 2));
  const families = uniqueRelaxationGroups([
    charm,
    other,
    { id: 'presence', text: 'Cannot be Frozen', roll: 0, bounds: null, presence: true, mods: [{ type: 'explicit', text: 'Cannot be Frozen' }] }
  ]);
  assert.ok(families.length > 0);
  for (const family of families) assert.ok(family.includes(charm), 'unique fallback keeps Charm Slots');
});

test('Pragmatism +2(1-3) Charm Slots is always enabled and exact at 2/2, including without a printed range', async () => {
  const result = await preview(pragmatism);
  const mod = result.item.mods.find((entry) => entry.text === '+2 Charm Slots');
  assert.ok(mod, 'parsed the rolled charm slot modifier');
  assert.deepEqual(mod.values, [2]);
  assert.deepEqual(mod.bounds, { min: 1, max: 3 });

  const charm = charmFilter(result);
  assert.ok(charm, 'charm slot filter exists');
  assert.equal(charm.id, 'explicit.stat_554899692');
  assert.equal(charm.label, 'unique');
  assert.equal(charm.roll, 2);
  assert.deepEqual(charm.bounds, { roll: 2, min: 1, max: 3 }, 'the printed roll band stays visible for context');
  assert.equal(charm.enabled, true);
  assert.equal(charm.min, 2);
  assert.equal(charm.max, 2);
  assert.equal(charm.exact, true);
  const sent = queryStatFilters(result).find((filter) => filter.id === charm.id);
  assert.ok(sent, 'charm slot stat is in the built trade query');
  assert.deepEqual(sent.value, { min: 2, max: 2 });

  const other = result.filters.find((filter) => filter.id === 'explicit.stat_2451402625');
  assert.ok(other);
  const forced = await preview(pragmatism, {
    enabledIds: [other.key || other.id],
    mins: { [charm.key || charm.id]: 1 },
    maxs: { [charm.key || charm.id]: 3 }
  });
  const forcedCharm = charmFilter(forced);
  assert.equal(forcedCharm.enabled, true, 'a selection that omits Charm Slots still includes it');
  assert.equal(forcedCharm.min, 2);
  assert.equal(forcedCharm.max, 2);
  assert.equal(forcedCharm.exact, true);
  assert.equal(forced.filters.find((filter) => filter.id === other.id).enabled, true, 'other selections are preserved');

  const noRange = await preview(pragmatism.replace('+2(1-3) Charm Slots', '+2 Charm Slots'));
  const plainMod = noRange.item.mods.find((entry) => entry.text === '+2 Charm Slots');
  assert.ok(plainMod, 'parsed the range-less +2 Charm Slots line');
  assert.equal(plainMod.bounds, null);
  assert.deepEqual(plainMod.values, [2]);
  const plainCharm = charmFilter(noRange);
  assert.ok(plainCharm, 'a range-less charm slot modifier is not hidden as a fixed unique stat');
  assert.equal(plainCharm.roll, 2);
  assert.equal(plainCharm.enabled, true);
  assert.equal(plainCharm.min, 2);
  assert.equal(plainCharm.max, 2);
  assert.equal(plainCharm.exact, true);
  assert.equal(plainCharm.bounds, null);
  assert.deepEqual(
    queryStatFilters(noRange).find((filter) => filter.id === plainCharm.id).value,
    { min: 2, max: 2 }
  );
});

test('implicit and rune Charm Slots on non-armour items stay family-correct and exact', async () => {
  const head = await preview(headhunter);
  assert.equal(head.item.itemClass, 'Belts');
  const implicitCharm = charmFilter(head);
  assert.ok(implicitCharm);
  assert.equal(implicitCharm.id, 'implicit.stat_1416292992', 'the belt implicit uses its implicit stat, not the explicit global twin');
  assert.equal(implicitCharm.label, 'implicit');
  assert.equal(implicitCharm.implicit, true);
  assert.equal(implicitCharm.roll, 2);
  assert.equal(implicitCharm.enabled, true);
  assert.equal(implicitCharm.min, 2);
  assert.equal(implicitCharm.max, 2);
  assert.equal(implicitCharm.exact, true);
  assert.deepEqual(implicitCharm.bounds, { roll: 2, min: 1, max: 3 });
  assert.deepEqual(
    queryStatFilters(head).find((filter) => filter.id === implicitCharm.id).value,
    { min: 2, max: 2 }
  );

  const wand = await preview(runeWand);
  assert.equal(wand.item.itemClass, 'Wands');
  const runeCharm = charmFilter(wand);
  assert.ok(runeCharm);
  assert.equal(runeCharm.id, 'rune.stat_554899692');
  assert.equal(runeCharm.label, 'rune');
  assert.equal(runeCharm.roll, 1);
  assert.equal(runeCharm.enabled, true);
  assert.equal(runeCharm.min, 1);
  assert.equal(runeCharm.max, 1);
  assert.equal(runeCharm.exact, true);
  assert.equal(runeCharm.bounds, null);
  assert.deepEqual(
    queryStatFilters(wand).find((filter) => filter.id === runeCharm.id).value,
    { min: 1, max: 1 }
  );
});

test('explicit Has Charm Slots keeps the belt and non-belt official stat ids', async () => {
  const belt = `Item Class: Belts
Rarity: Rare
Test Girdle
Heavy Belt
--------
Item Level: 80
--------
{ Suffix Modifier "of Inscription" (Tier: 1) }
Has +2(1-2) Charm Slots
--------
`;
  const ring = `Item Class: Rings
Rarity: Rare
Test Loop
Sapphire Ring
--------
Item Level: 80
--------
{ Suffix Modifier "of Inscription" (Tier: 1) }
Has +2(1-2) Charm Slots
--------
`;
  for (const [itemText, expectedId] of [
    [belt, 'explicit.stat_2582079000'],
    [ring, 'explicit.stat_1416292992']
  ]) {
    const result = await preview(itemText);
    const charm = charmFilter(result);
    assert.ok(charm);
    assert.equal(charm.id, expectedId);
    assert.equal(charm.enabled, true);
    assert.equal(charm.min, 2);
    assert.equal(charm.max, 2);
    assert.equal(charm.exact, true);
    assert.deepEqual(charm.bounds, { roll: 2, min: 1, max: 2 });
    assert.deepEqual(
      queryStatFilters(result).find((filter) => filter.id === expectedId).value,
      { min: 2, max: 2 }
    );
  }
});

test('default selectors add Charm Slots for every preset and rarity', () => {
  const makeGroup = (id, text, modText, tier = 5) => ({
    id,
    key: id,
    text,
    roll: 5,
    bounds: { min: 1, max: 10 },
    tier,
    pseudo: false,
    fractured: false,
    mods: [{ type: 'explicit', label: 'prefix', text: modText }]
  });
  const selectedGroups = [
    {
      id: 'explicit.stat_554899692',
      key: 'explicit.stat_554899692',
      text: '# Charm Slot (Global)',
      roll: 2,
      bounds: { min: 1, max: 3 },
      tier: null,
      pseudo: false,
      fractured: false,
      mods: [{ type: 'explicit', label: 'unique', text: '+2 Charm Slots' }]
    },
    makeGroup('explicit.a', '#% increased Rarity', '5% increased Rarity'),
    makeGroup('explicit.b', '# to maximum Life', '+5 to maximum Life'),
    makeGroup('explicit.c', '# to Strength', '+5 to Strength'),
    makeGroup('explicit.d', '#% increased Armour', '5% increased Armour')
  ];
  const item = { game: 'poe2', rarity: 'unique', itemClass: 'Body Armours' };
  const expected = 'explicit.stat_554899692';

  assert.ok(selectPoe2PseudoDefaultIds(selectedGroups, item).includes(expected));
  assert.ok(selectPoe2PseudoDefaultIds(selectedGroups, { ...item, rarity: 'rare' }).includes(expected));
  assert.ok(selectPoe2ExactDefaultIds(selectedGroups, { ...item, rarity: 'rare', itemClass: 'Rings' }, { category: 'accessory.ring' }).includes(expected));
  assert.ok(selectRareDefaultIds(selectedGroups, { ...item, rarity: 'rare' }).includes(expected));
  assert.ok(defaultEnabledIds(selectedGroups, item, 1).includes(expected));
});
