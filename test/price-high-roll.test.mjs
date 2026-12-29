import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  priceCheck,
  groupMin,
  groupMax,
  highRollExactRoll,
  selectPoe2PseudoDefaultIds
} = require('../src/main/trade/client.js');
const { render: renderPrice } = await import('../src/renderer/js/views/price.js');

function group(overrides = {}) {
  return {
    id: 'explicit.test',
    text: '#% increased Physical Damage',
    label: 'explicit',
    type: 'explicit',
    roll: 92,
    tier: 1,
    bounds: { min: 80, max: 100 },
    ...overrides
  };
}

test('Tier 1 rolls use the exact printed roll for every rarity and every position in the band', () => {
  for (const rarity of ['normal', 'magic', 'rare']) {
    const roll = group();
    assert.equal(highRollExactRoll(roll, { rarity }), 92, rarity);
    assert.equal(groupMin(roll, { rarity }, {}, 0.95, false), 92, rarity);
    // The exact value survives later widen passes too.
    assert.equal(groupMin(roll, { rarity }, {}, 0.7, true), 92, `${rarity} widen`);
    assert.equal(groupMax(roll, {}), null);
  }
  const unique = group({ tier: 4 });
  assert.equal(highRollExactRoll(unique, { rarity: 'unique' }), 92);
  assert.equal(groupMin(unique, { rarity: 'unique' }, {}, 0.95, false), 92);

  // A high roll inside a lower non-unique tier keeps the normal headroom.
  const lowTier = group({ tier: 4 });
  assert.equal(highRollExactRoll(lowTier, { rarity: 'rare' }), null);
  assert.equal(groupMin(lowTier, { rarity: 'rare' }, {}, 0.95, false), 87, '92 × 0.95 = 87.4, rounded down');

  // The old high-roll display marker still starts at 10% below the maximum,
  // but the default search threshold is exact for every Tier 1 roll.
  assert.equal(highRollExactRoll(group({ roll: 90 }), { rarity: 'rare' }), 90);
  assert.equal(groupMin(group({ roll: 90 }), { rarity: 'rare' }, {}, 0.95, false), 90);
  assert.equal(highRollExactRoll(group({ roll: 89 }), { rarity: 'rare' }), null);
  assert.equal(groupMin(group({ roll: 89 }), { rarity: 'rare' }, {}, 0.95, false), 89);

  // A low-end Tier 1 roll is a separate price point too: no range floor.
  const lowEnd = group({ roll: 81 });
  for (const item of [
    { rarity: 'rare', game: 'poe2' },
    { rarity: 'rare', game: 'poe1' }
  ]) {
    assert.equal(groupMin(lowEnd, item, {}, 0.95, false), 81, `${item.game} default`);
    assert.equal(groupMin(lowEnd, item, {}, 0.7, true), 81, `${item.game} widen keeps T1 exact`);
  }
});

test('Rare POE1 lower-tier defaults use 5% of the roll; unique range-width behavior stays unchanged', () => {
  const rare = { rarity: 'rare', game: 'poe1' };
  const band = group({ tier: 4, roll: 78, bounds: { min: 70, max: 79 } });
  assert.equal(highRollExactRoll(band, rare), null);
  assert.equal(groupMin(band, rare, {}, 0.95, false), 74);
  assert.equal(
    groupMin(group({ tier: 4, roll: 75, bounds: { min: 70, max: 79 } }), rare, {}, 0.95, false),
    71
  );
  assert.equal(
    groupMin(group({ tier: 4, roll: 60, bounds: { min: 50, max: 80 } }), rare, {}, 0.95, false),
    57
  );

  const unique = { rarity: 'unique', game: 'poe1' };
  assert.equal(
    groupMin(group({ roll: 74, bounds: { min: 50, max: 75 }, tier: null }), unique, {}, 0.95, false),
    71
  );
  assert.equal(
    groupMin(group({ roll: 60, bounds: { min: 50, max: 75 }, tier: null }), unique, {}, 0.95, false),
    57
  );
  assert.equal(
    groupMin(group({ roll: 75, bounds: { min: 50, max: 75 }, tier: null }), unique, {}, 0.95, false),
    75
  );
  const pseudo = group({
    pseudo: true,
    text: '+#% total Elemental Resistance',
    roll: 90,
    bounds: null
  });
  assert.equal(groupMin(pseudo, rare, {}, 0.95, false), 85);
});

test('PoE2 uniques use the exact printed roll for every numeric stat, including below-max rolls', () => {
  const unique = { rarity: 'unique', game: 'poe2' };
  const band = group({ roll: 74, bounds: { min: 50, max: 75 }, tier: null });
  assert.equal(highRollExactRoll(band, unique), null);
  assert.equal(groupMin(band, unique, {}, 0.95, false), 74);
  assert.equal(
    groupMin(group({ roll: 60, bounds: { min: 50, max: 75 }, tier: null }), unique, {}, 0.95, false),
    60,
    'below the old high-roll cutoff still starts at the item roll, not 57'
  );
  assert.equal(
    groupMin(group({ roll: 75, bounds: { min: 50, max: 75 }, tier: null }), unique, {}, 0.95, false),
    75
  );
  const precise = group({
    roll: 7,
    bounds: { min: 5, max: 8 },
    tier: null,
    ee2RawSignedRoll: 7.23,
    ee2SignedRoll: 7.2
  });
  assert.equal(
    groupMin(precise, unique, {}, 0.95, false),
    7.23,
    'the exact search threshold keeps the raw printed decimals instead of display rounding'
  );
  const pseudo = group({
    pseudo: true,
    text: '+#% total Elemental Resistance',
    roll: 90,
    bounds: null
  });
  // An unbounded pseudo row has a zero-width band: EE2's 10% range width
  // contributes nothing, so the minimum stays on the printed 90 rather than
  // dropping 10% below it.
  assert.equal(groupMin(pseudo, unique, {}, 0.95, false), 90);
  assert.equal(
    groupMin(pseudo, { rarity: 'magic', game: 'poe2', itemClass: 'Relics' }, {}, 0.95, false),
    90
  );
});

test('a user minimum still wins over the high-roll default', () => {
  const roll = group();
  assert.equal(groupMin(roll, { rarity: 'rare' }, { 'explicit.test': 70 }, 0.95, false), 70);
  assert.equal(groupMin(roll, { rarity: 'rare' }, { 'explicit.test': 95 }, 0.95, false), 95);
  assert.equal(groupMin(group({ roll: -14, bounds: { min: -15, max: -10 } }), { rarity: 'rare' }, {}, 0.95, false), -14);
});

test('rare pseudo totals and rune rows use the same 5% floor; Tier 1 stun rolls stay exact', () => {
  const pseudo = group({ pseudo: true, text: '+#% total Elemental Resistance' });
  const rune = group({ rune: true, label: 'rune' });
  const stun = group({ text: '#% increased Stun Buildup' });
  for (const row of [pseudo, rune]) {
    assert.equal(highRollExactRoll(row, { rarity: 'rare' }), null);
    assert.equal(groupMin(row, { rarity: 'rare' }, {}, 0.95, false), 87);
  }
  assert.equal(groupMin(stun, { rarity: 'rare', game: 'poe2' }, {}, 0.95, false), 92);
});

test('renderer marks only high-tier high-roll rows; lower tiers, pseudo and rune rows stay unmarked', () => {
  const filters = [
    {
      id: 'explicit.high',
      label: 'explicit',
      type: 'explicit',
      property: false,
      display: '92(80-100)% increased Physical Damage',
      text: '#% increased Physical Damage',
      roll: 92,
      tier: 1,
      min: 92,
      max: null,
      bounds: { roll: 92, min: 80, max: 100 },
      highRoll: true,
      enabled: true
    },
    {
      id: 'explicit.tier4',
      label: 'explicit',
      type: 'explicit',
      property: false,
      display: '92(80-100)% increased Physical Damage',
      text: '#% increased Physical Damage',
      roll: 92,
      tier: 4,
      min: 88,
      max: null,
      bounds: { roll: 92, min: 80, max: 100 },
      highRoll: false,
      enabled: true
    },
    {
      id: 'pseudo.high',
      label: 'pseudo',
      type: 'pseudo',
      property: false,
      pseudo: true,
      display: '+92% total Elemental Resistance',
      text: '+#% total Elemental Resistance',
      roll: 92,
      tier: null,
      min: 88,
      max: null,
      bounds: { roll: 92, min: 80, max: 100 },
      highRoll: false,
      enabled: true
    },
    {
      id: 'rune.high',
      label: 'rune',
      type: 'rune',
      property: false,
      display: '92% increased Physical Damage',
      text: '#% increased Physical Damage',
      roll: 92,
      tier: 5,
      min: 88,
      max: null,
      bounds: { roll: 92, min: 80, max: 100 },
      highRoll: false,
      enabled: true
    }
  ];
  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: true,
    openListings: new Set(),
    tradeStatus: 'idle',
    fetchingPrices: false,
    trade: {
      ok: true,
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      item: {
        game: 'poe2',
        itemClass: 'Body Armours',
        rarity: 'rare',
        name: 'Test',
        baseType: 'Test Base',
        typeLine: 'Test Base',
        itemLevel: 80
      },
      filters,
      unmatched: [],
      listings: [],
      total: 0,
      previewOnly: false
    }
  });

  const row = (id) =>
    html.split('<div class="stat-row').find((part) => part.includes(`data-filter="${id}"`)) || '';
  assert.match(row('explicit.high'), /stat-perfect/);
  assert.match(row('explicit.high'), /value="92"/);
  assert.match(row('explicit.high'), /starts at the exact printed value/);
  assert.doesNotMatch(row('explicit.tier4'), /stat-perfect/);
  assert.doesNotMatch(row('pseudo.high'), /stat-perfect/);
  assert.doesNotMatch(row('rune.high'), /stat-perfect/);
});

test('PoE2 uniques auto-tick every numeric roll and use exact directional thresholds at every roll', () => {
  const unique = { game: 'poe2', rarity: 'unique' };
  const positive = group({
    id: 'explicit.unique.positive',
    text: 'Regenerate # Life per second',
    tier: null
  });
  const positiveLow = group({
    id: 'explicit.unique.positive',
    text: 'Regenerate # Life per second',
    tier: null,
    roll: 89
  });
  const reverse = group({
    id: 'explicit.stat_2267564181',
    text: 'Require # additional enemies to be Surrounded',
    tier: null,
    roll: -14,
    bounds: { min: -15, max: -10 }
  });
  const reverseLow = group({ ...reverse, roll: -12 });
  // Real EE2 exception: #% reduced Flask Charges used is better=-1 and
  // trade.inverted=true. Canonical signed -14 is on the good (lower) side.
  const invertedReverse = group({
    id: 'explicit.stat_644456512',
    text: '#% reduced Flask Charges used',
    tier: null,
    roll: -14,
    bounds: { min: -15, max: -10 },
    ee2SignedRoll: -14,
    ee2SignedBounds: { min: -15, max: -10 }
  });
  const selected = new Set(selectPoe2PseudoDefaultIds(
    [positive, positiveLow, reverse, reverseLow, invertedReverse],
    unique
  ));
  assert.equal(selected.has('explicit.unique.positive'), true, 'the normal roll and its low roll use the same stat id');
  assert.equal(selected.has('explicit.stat_2267564181'), true, 'the lower-is-better -14 row is ticked');
  assert.equal(selected.has('explicit.stat_644456512'), true, 'the inverted reverse -14 row is ticked');

  // Low rolls are distinct price points on uniques, so they stay ticked.
  const fillers = [1, 2, 3].map((index) => group({
    id: `explicit.unique.filler${index}`,
    text: 'Regenerate # Life per second',
    tier: null,
    roll: 1,
    bounds: { min: 1, max: 100 }
  }));
  const lowSelected = new Set(selectPoe2PseudoDefaultIds(
    [positiveLow, reverseLow, ...fillers],
    unique
  ));
  assert.equal(lowSelected.has('explicit.unique.positive'), true, '89 is below the old high band but still auto-ticked');
  assert.equal(lowSelected.has('explicit.stat_2267564181'), true, 'reverse -12 is outside the old band but still auto-ticked');
  assert.equal(lowSelected.has('explicit.unique.filler1'), true);
  assert.equal(lowSelected.has('explicit.unique.filler2'), true);
  assert.equal(lowSelected.has('explicit.unique.filler3'), true);

  // Every roll is exact and directional: higher-is-better is min-only, lower-is-
  // better is max-only, and inverted canonical values flip side.
  assert.equal(groupMin(positive, unique, {}, 0.95, false), 92);
  assert.equal(groupMax(positive, {}, unique), null);
  assert.equal(groupMin(reverse, unique, {}, 0.95, false), null);
  assert.equal(groupMax(reverse, {}, unique), -14);
  assert.equal(groupMin(invertedReverse, unique, {}, 0.95, false), 14);
  assert.equal(groupMax(invertedReverse, {}, unique), null);
  assert.equal(groupMin(positiveLow, unique, {}, 0.95, false), 89);
  assert.equal(groupMax(positiveLow, {}, unique), null);
  assert.equal(groupMin(reverseLow, unique, {}, 0.95, false), null);
  assert.equal(groupMax(reverseLow, {}, unique), -12);
});

test('Tier 1 exact defaults respect EE2 reverse and inverted threshold direction', () => {
  const rare = { game: 'poe2', rarity: 'rare' };
  const reverse = group({
    id: 'explicit.stat_2267564181',
    text: 'Require # additional enemies to be Surrounded',
    roll: -14,
    bounds: { min: -15, max: -10 }
  });
  const invertedReverse = group({
    id: 'explicit.stat_644456512',
    text: '#% reduced Flask Charges used',
    roll: -14,
    bounds: { min: -15, max: -10 },
    ee2SignedRoll: -14,
    ee2SignedBounds: { min: -15, max: -10 }
  });
  assert.equal(groupMin(reverse, rare, {}, 0.95, false), null);
  assert.equal(groupMax(reverse, {}, rare), -14);
  assert.equal(groupMin(invertedReverse, rare, {}, 0.95, false), 14);
  assert.equal(groupMax(invertedReverse, {}, rare), null);
});

test('a real rare preview does not flag a high roll from a lower/unknown tier', async () => {
  const fixture = JSON.parse(
    fs.readFileSync(new URL('./fixtures/price-result-basket-trap.json', import.meta.url), 'utf8')
  );
  const result = await priceCheck({
    itemText: fixture.item.rawText,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  const physical = result.filters.find((filter) => filter.id === 'explicit.stat_1940865751');
  // The actual added Physical Damage roll now stays visible beside Phys. DPS.
  assert.ok(physical, 'the real physical-damage affix remains a raw explicit stat row');
  assert.equal(physical.enabled, true, 'it is ticked with the DPS total that depends on it');
  assert.equal(physical.highRoll, false, 'an unknown/lower tier must not be flagged as a high roll');
  const pdps = result.filters.find((filter) => filter.id === 'weapon.pdps');
  assert.ok(pdps, 'the physical-DPS property row is present');
  assert.equal(pdps.enabled, true);
  assert.equal(pdps.min, 13);
  assert.equal(Number(pdps.roll.toFixed(2)), 14.04);
  // This fixture has no resolved affix tier; no row may be treated as T1.
  assert.equal(result.filters.some((filter) => filter.highRoll), false);
  const accuracy = result.filters.find((filter) => filter.id === 'explicit.stat_691932474');
  assert.ok(accuracy, 'the local accuracy suffix resolves');
  assert.equal(accuracy.highRoll, false);
  assert.equal(accuracy.min, 16);
});
