import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { priceCheck } = require('../src/main/trade/client.js');
const { parseItem } = require('../src/main/trade/item-parser.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { buildItemIntelligence } = require('../src/main/trade/intelligence.js');
const { summarizeMarket } = require('../src/main/trade/market-summary.js');
const { compareListingRolls, summarizeComparableRolls } = require('../src/main/trade/comparable-rolls.js');

const raw = fs.readFileSync(
  new URL('./fixtures/items/heart-of-the-well-desecrated.txt', import.meta.url),
  'utf8'
);
const fiveModRaw = fs.readFileSync(
  new URL('./fixtures/items/heart-of-the-well-five-desecrated.txt', import.meta.url),
  'utf8'
);
const cacheDir = process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined;

test('regression lab: Heart of the Well keeps all four desecrated identities through explicit variant rows', async () => {
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.rarity, 'unique');
  assert.equal(parsed.item.baseType, 'Diamond');
  assert.equal(parsed.item.mods.length, 4);
  assert.ok(parsed.item.mods.every((mod) => mod.type === 'desecrated'));
  assert.deepEqual(
    parsed.item.mods.map((mod) => mod.text),
    [
      '7% increased Attack Speed while a Rare or Unique Enemy is in your Presence',
      'Gain 7% of Damage as Extra Chaos Damage',
      'Add 10% of maximum Energy Shield to your Stun Threshold',
      'Gain 1 Rage on Melee Hit'
    ]
  );
  assert.deepEqual(
    parsed.item.mods.map((mod) => mod.bounds),
    [{ min: 5, max: 8 }, { min: 7, max: 13 }, { min: 4, max: 10 }, null]
  );

  const preview = await priceCheck({
    itemText: raw,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  assert.equal(preview.ok, true);
  assert.deepEqual(preview.unmatched, []);
  assert.deepEqual(
    preview.filters.map((filter) => filter.id),
    [
      'explicit.stat_314741699',
      'explicit.stat_3398787959',
      'explicit.stat_3102607795',
      'explicit.stat_2709367754'
    ]
  );
  assert.ok(preview.filters.every((filter) => filter.label === 'desecrated'));
  const enabled = preview.filters.filter((filter) => filter.enabled);
  assert.deepEqual(
    enabled.map((filter) => filter.id),
    preview.filters.map((filter) => filter.id),
    'all four numeric unique rolls start enabled'
  );
  assert.deepEqual(
    enabled.map((filter) => filter.min),
    [7, 7, 10, 1],
    'the unique defaults use the exact printed rolls, including low-band rolls'
  );

  const body = buildQuery(preview.item, preview.filters.filter((filter) => filter.enabled), {
    game: 'poe2',
    category: preview.category,
    exactBase: preview.exactBase
  });
  const sent = body.query.stats.flatMap((group) => group.filters || []);
  assert.deepEqual(
    sent.map((entry) => ({ id: entry.id, value: entry.value })),
    [
      { id: 'explicit.stat_314741699', value: { min: 7 } },
      { id: 'explicit.stat_3398787959', value: { min: 7 } },
      { id: 'explicit.stat_3102607795', value: { min: 10 } },
      { id: 'explicit.stat_2709367754', value: { min: 1 } }
    ],
    'every desecrated numeric variant is sent at its exact roll'
  );
});

test('regression lab: a five-mod Heart of the Well maps every annotated desecrated ID to an explicit variant', async () => {
  const parsed = parseItem(fiveModRaw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.mods.length, 5);
  assert.ok(parsed.item.mods.every((mod) => mod.type === 'desecrated' && mod.annotated));

  const preview = await priceCheck({
    itemText: fiveModRaw,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: '.smoke/cache'
  });
  assert.equal(preview.ok, true);
  assert.deepEqual(
    preview.filters.map((filter) => filter.id),
    [
      'explicit.stat_2505884597',
      'explicit.stat_3398787959',
      'explicit.stat_3556824919',
      'explicit.stat_1604736568',
      'explicit.stat_2709367754'
    ]
  );
  assert.ok(preview.filters.every((filter) => filter.enabled && filter.label === 'desecrated'));
  assert.deepEqual(
    preview.filters.map((filter) => filter.min),
    [10, 9, 9, 2, 1],
    'all five numeric desecrated rolls start enabled at their exact values'
  );
  assert.deepEqual(preview.unmatched, []);

  const body = buildQuery(preview.item, preview.filters, {
    game: 'poe2',
    category: preview.category,
    exactBase: preview.exactBase
  });
  const sent = body.query.stats.flatMap((group) => group.filters || []);
  assert.deepEqual(
    sent.map((entry) => entry.id),
    preview.filters.map((filter) => filter.id),
    'when selected, every desecrated source maps to its explicit trade id including Mana on Kill'
  );
});

test('knowledge DB: PoE2DB Heart of the Well pool has 73 possible modifiers and exact stat mappings where available', () => {
  const pool = JSON.parse(
    fs.readFileSync(new URL('../data/poe2/unique-mod-pools/Heart_of_the_Well.json', import.meta.url), 'utf8')
  );
  assert.equal(pool.unique, 'Heart of the Well');
  assert.equal(pool.modifierCount, 73);
  assert.equal(pool.modifiers.length, 73);
  assert.equal(pool.modifiers.filter((modifier) => modifier.tradeStats?.length).length, 73);
  assert.equal(pool.modifiers.filter((modifier) => !modifier.tradeStats?.length).length, 0);
  assert.equal(pool.modifiers.filter((modifier) => modifier.mappingVariant).length, 10);
  assert.equal(pool.poolFamily, 'desecrated');
  assert.ok(pool.modifiers.every((modifier) => modifier.tradeStats.every((entry) => entry.type === 'desecrated')));
  const attackSpeed = pool.modifiers.find((modifier) => modifier.normalized === '#% increased attack speed while a rare or unique enemy is in your presence');
  assert.deepEqual(attackSpeed.ranges, [{ min: 5, max: 8 }]);
  assert.deepEqual(
    attackSpeed.tradeStats.map((entry) => entry.id),
    ['desecrated.stat_314741699']
  );
  const chaos = pool.modifiers.find((modifier) => modifier.normalized === 'gain #% of damage as extra chaos damage');
  assert.deepEqual(chaos.ranges, [{ min: 7, max: 13 }]);
  const maxCold = pool.modifiers.find((modifier) => modifier.normalized === '+1% to maximum cold resistance');
  assert.ok(maxCold.tradeStats.some((entry) => entry.id === 'desecrated.stat_3676141501'));
  assert.equal(maxCold.mappingVariant, '#% to maximum cold resistance');
  const rage = pool.modifiers.find((modifier) => modifier.normalized === 'gain 1 rage on melee hit');
  assert.ok(rage.tradeStats.some((entry) => entry.id === 'desecrated.stat_2709367754'));
  const regen = pool.modifiers.find((modifier) => modifier.normalized.startsWith('regenerate #% of maximum life per second'));
  assert.ok(regen.tradeStats.some((entry) => entry.id === 'desecrated.stat_3161573445'));
  assert.match(regen.mappingVariant, /past # seconds$/);
  const slowing = pool.modifiers.find((modifier) => modifier.normalized === '#% reduced slowing potency of debuffs on you');
  assert.ok(slowing.tradeStats.some((entry) => entry.id === 'desecrated.stat_3839676903'));
  assert.match(slowing.mappingVariant, /charm recently$/);
});

test('unique knowledge validation attaches pool facts and surfaces an unknown printed modifier without dropping it', () => {
  const parsed = parseItem(raw, { game: 'poe2' });
  const facts = buildItemIntelligence(parsed.item, { game: 'poe2' });
  assert.equal(facts.uniquePool.possibleModifierCount, 73);
  assert.equal(facts.uniquePool.matchedCount, 4);
  assert.equal(facts.uniquePool.unknownCount, 0);
  assert.equal(facts.uniquePool.complete, true);
  assert.equal(facts.uniquePool.mappedCount, 73);
  assert.equal(facts.uniquePool.unmappedCount, 0);
  assert.deepEqual(facts.uniquePool.rollSummary, {
    rated: 3,
    maxed: 1,
    fixed: 1,
    complex: 0,
    averageQuality: 0.556
  });
  assert.deepEqual(
    facts.uniquePool.rolls.map((roll) => ({ actual: roll.actual, min: roll.min, max: roll.max, isMax: roll.isMax })),
    [
      { actual: 7, min: 5, max: 8, isMax: false },
      { actual: 7, min: 7, max: 13, isMax: false },
      { actual: 10, min: 4, max: 10, isMax: true },
      { actual: 1, min: null, max: null, isMax: false }
    ]
  );

  const changed = structuredClone(parsed.item);
  changed.mods[0].text = '999% made up modifier text';
  const changedFacts = buildItemIntelligence(changed, { game: 'poe2' });
  assert.equal(changedFacts.uniquePool.matchedCount, 3);
  assert.equal(changedFacts.uniquePool.unknownCount, 1);
  assert.deepEqual(changedFacts.uniquePool.unknown, ['999% made up modifier text']);
});

test('Price Check renders the compact unique roll comparison from pool facts', () => {
  const view = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.ok(view.includes('Unique roll comparison'));
  assert.ok(view.includes('result.intelligence?.uniquePool?.rolls'));
  assert.ok(view.includes('actual / possible'));
});

test('market summary reports asking-price distribution, dominant currency and IQR outliers without inventing sales', () => {
  const summary = summarizeMarket([
    { price: { amount: 8, currency: 'divine' } },
    { price: { amount: 35, currency: 'divine' } },
    { price: { amount: 38, currency: 'divine' } },
    { price: { amount: 40, currency: 'divine' } },
    { price: { amount: 250, currency: 'divine' } },
    { price: { amount: 2, currency: 'chaos' } }
  ]);
  assert.equal(summary.sampleSize, 5);
  assert.equal(summary.currency, 'divine');
  assert.equal(summary.cheapest, 8);
  assert.equal(summary.median, 38);
  assert.equal(summary.outlierCount, 2);
  assert.equal(summary.confidence, 'limited');
  assert.equal(summary.evidence, 'asking-prices-not-completed-sales');
  assert.equal(summary.mixedCurrencies, true);
  assert.deepEqual(summary.otherCurrencies, [{ currency: 'chaos', count: 1 }]);
  assert.equal(summarizeMarket([]), null);
});

test('Price Check no longer renders the noisy asking-price summary block or redundant corrupted heading', () => {
  const view = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.ok(!view.includes('${marketHtml}'));
  assert.ok(!view.includes('Market asking prices —'));
  assert.ok(!view.includes('corrupted-section-label">Corrupted implicit'));
  assert.ok(view.includes("filter.minOnly || filter.property"));
});

test('generic name/base reference is explicit opt-in with no filters and is labelled not this item price', () => {
  const client = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  const win = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  const view = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.ok(client.includes('ignoreStats = false'));
  assert.ok(client.includes('!ignoreStats &&'));
  assert.ok(win.includes('async function loadGenericReference()'));
  assert.ok(win.includes('ignoreStats: true'));
  assert.ok(win.includes('enabledIds: []'));
  assert.ok(view.includes("Generic reference only — not this item's price."));
  assert.ok(view.includes('data-action="generic-reference"'));
  assert.ok(view.includes('unique pool incomplete'));
  assert.ok(view.includes('unmappedCount'));
});

test('market summary uses explicit cached chaos-equivalent conversion only when supplied', () => {
  const listings = [
    { id: 'a', price: { amount: 1, currency: 'divine' } },
    { id: 'b', price: { amount: 100, currency: 'chaos' } },
    { id: 'c', price: { amount: 2, currency: 'divine' } }
  ];
  const converted = summarizeMarket(listings, {
    convertedValues: new Map([['a', 100], ['b', 100], ['c', 200]])
  });
  assert.equal(converted.currency, 'chaos-equivalent');
  assert.equal(converted.normalized, true);
  assert.equal(converted.conversionBasis, 'cached-chaos-rates');
  assert.equal(converted.sampleSize, 3);
  assert.equal(converted.median, 100);
  assert.equal(converted.mostExpensive, 200);
  assert.equal(converted.mixedCurrencies, true);
  const raw = summarizeMarket(listings);
  assert.equal(raw.currency, 'divine');
  assert.equal(raw.normalized, false);
});

test('comparable listing rolls classify printed numbers without claiming desirability', () => {
  const target = [
    { text: '7% increased Attack Speed while a Rare or Unique Enemy is in your Presence', actual: 7 },
    { text: 'Gain 7% of Damage as Extra Chaos Damage', actual: 7 }
  ];
  const listing = (id, first, second) => ({
    id,
    mods: [
      { type: 'desecrated', text: target[0].text, value: first },
      ...(second === undefined ? [] : [{ type: 'desecrated', text: target[1].text, value: second }])
    ]
  });
  assert.equal(compareListingRolls(listing('same', 7, 7), target).status, 'same');
  assert.equal(compareListingRolls(listing('higher', 8, 9), target).status, 'higher');
  assert.equal(compareListingRolls(listing('lower', 6, 7), target).status, 'lower');
  assert.equal(compareListingRolls(listing('mixed', 8, 6), target).status, 'mixed');
  assert.equal(compareListingRolls(listing('partial', 7), target).status, 'partial');
  const missingRoll = compareListingRolls(listing('missing-value', null, 7), target);
  assert.equal(missingRoll.status, 'partial', 'a missing/worded value is unmatched, not zero');
  assert.equal(missingRoll.unmatched, 1);
  assert.equal(missingRoll.lower, 0);
  const summary = summarizeComparableRolls([
    listing('same', 7, 7), listing('higher', 8, 9), listing('lower', 6, 7), listing('mixed', 8, 6)
  ], target);
  assert.deepEqual(
    { compared: summary.compared, same: summary.same, higher: summary.higher, lower: summary.lower, mixed: summary.mixed },
    { compared: 4, same: 1, higher: 1, lower: 1, mixed: 1 }
  );
  const view = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.ok(view.includes('listing.rollComparison?.compared'));
  assert.ok(view.includes('printed rolls higher'));
  assert.ok(view.includes('not a desirability or value ranking'));
});

test('multi-range unique lines are never given a misleading single first-roll rating', () => {
  const facts = fs.readFileSync(new URL('../src/main/trade/intelligence.js', import.meta.url), 'utf8');
  const view = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.ok(facts.includes('rangeList.length === 1 ? rangeList[0] : null'));
  assert.ok(facts.includes('complex: rangeList.length > 1'));
  assert.ok(view.includes('complex line'));
  assert.ok(view.includes('not roll-rated'));
});
