import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { priceCheck, groupMin, groupMax, highRollExactRoll } = require('../src/main/trade/client.js');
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

test('T1 high rolls use the exact printed roll for every rarity; uniques count as T1', () => {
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
  assert.equal(groupMin(lowTier, { rarity: 'rare' }, {}, 0.95, false), 88);

  // Exactly 10% below the maximum still counts; just below it keeps the normal
  // 5% headroom.
  assert.equal(highRollExactRoll(group({ roll: 90 }), { rarity: 'rare' }), 90);
  assert.equal(groupMin(group({ roll: 90 }), { rarity: 'rare' }, {}, 0.95, false), 90);
  assert.equal(highRollExactRoll(group({ roll: 89 }), { rarity: 'rare' }), null);
  assert.equal(groupMin(group({ roll: 89 }), { rarity: 'rare' }, {}, 0.95, false), 85);
});

test('APT PoE1 defaults use 10% of the roll and 10% of unique range width', () => {
  const rare = { rarity: 'rare', game: 'poe1' };
  const band = group({ roll: 78, bounds: { min: 70, max: 79 } });
  assert.equal(highRollExactRoll(band, rare), null);
  assert.equal(groupMin(band, rare, {}, 0.95, false), 70);
  assert.equal(
    groupMin(group({ roll: 75, bounds: { min: 70, max: 79 } }), rare, {}, 0.95, false),
    70
  );
  assert.equal(
    groupMin(group({ roll: 60, bounds: { min: 50, max: 80 } }), rare, {}, 0.95, false),
    54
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
  assert.equal(groupMin(pseudo, rare, {}, 0.95, false), 81);
});

test('PoE2 non-corrupted uniques use EE2 10% range-width defaults; fixed-value pseudo rows keep the printed roll', () => {
  const unique = { rarity: 'unique', game: 'poe2' };
  const band = group({ roll: 74, bounds: { min: 50, max: 75 }, tier: null });
  assert.equal(highRollExactRoll(band, unique), null);
  assert.equal(groupMin(band, unique, {}, 0.95, false), 71);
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

test('pseudo totals, rune rows and stun rows keep their previous margins', () => {
  const pseudo = group({ pseudo: true, text: '+#% total Elemental Resistance' });
  const rune = group({ rune: true, label: 'rune' });
  const stun = group({ text: '#% increased Stun Buildup' });
  for (const row of [pseudo, rune, stun]) {
    assert.equal(highRollExactRoll(row, { rarity: 'rare' }), null);
    assert.equal(groupMin(row, { rarity: 'rare' }, {}, 0.95, false), 88);
  }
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
  // The added Physical Damage roll is folded into the EE2 physical-DPS
  // property row instead of remaining a raw explicit stat row.
  assert.equal(physical, undefined);
  const pdps = result.filters.find((filter) => filter.id === 'weapon.pdps');
  assert.ok(pdps, 'the physical-DPS property row is present');
  assert.equal(pdps.enabled, true);
  assert.equal(pdps.min, 12);
  assert.equal(Number(pdps.roll.toFixed(2)), 14.04);
  // This fixture has no resolved affix tier; no row may be treated as T1.
  assert.equal(result.filters.some((filter) => filter.highRoll), false);
  const accuracy = result.filters.find((filter) => filter.id === 'explicit.stat_691932474');
  assert.ok(accuracy, 'the local accuracy suffix resolves');
  assert.equal(accuracy.highRoll, false);
  assert.equal(accuracy.min, 16);
});
