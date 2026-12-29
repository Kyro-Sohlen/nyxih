import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  priceCheck,
  isExactLevelRollText,
  exactLevelRoll,
  groupMin,
  groupMax,
  widenSteps,
  shrinkSpecsForComplexity,
  uniqueRelaxationGroups,
  mapListing,
  listingQueryFilters
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { buildIndex } = require('../src/main/trade/stats.js');
const { render: renderPrice } = await import('../src/renderer/js/views/price.js');
const { relaxFilterValues } = await import('../src/renderer/js/relax-stats.js');

const cacheDir = process.env.APPDATA ? path.join(process.env.APPDATA, 'Nyxih', 'cache') : undefined;

const poe2LevelAmulet = `Item Class: Amulets
Rarity: Rare
Tempest Braid
Crimson Amulet
--------
Item Level: 79
--------
{ Implicit Modifier — Life }
3.8(2-4) Life Regeneration per second
--------
{ Prefix Modifier "Hoarder's" (Tier: 1) }
17(16-19)% increased Rarity of Items found
{ Suffix Modifier "of Battle" (Tier: 1) — Attack }
+3 to Level of all Melee Skills`;

test('only actual +level-to-gem/skill rolls are treated as exact', () => {
  const exact = [
    '# to Level of all Melee Skills',
    '+# to Level of Socketed Gems',
    '+# to Level of all Fire Spell Skill Gems',
    'Gems Socketed in Red Sockets have +# to Level',
    'Grants Level # Precision',
    'Grants Skill: Level # Raise Shield',
    'Supported by Level # Blind Support',
    'Trigger Level # Void Shot',
    'Uses level # Overcharged Sinews',
    '+# to Level of Skills used by this Graft'
  ];
  for (const text of exact) assert.equal(isExactLevelRollText(text), true, text);

  const notExact = [
    '#% chance to Trigger Level 20 Summon Volatile Anomaly on Kill',
    '+# to Monster Level of Area',
    '+# to Level of all Jobs for Heists',
    'Cannot be used with Trials below level #',
    'Forbidden Tomes below level #',
    '+# to Character Level',
    '#% increased Effect per Level',
    '#% increased Rarity of Items found',
    '# to Accuracy Rating'
  ];
  for (const text of notExact) assert.equal(isExactLevelRollText(text), false, text);
});

test('T1 and unique level rolls stay exact; non-T1 rare level rolls use the 5% floor and honor user edits', () => {
  const level = { id: 'explicit.levels', text: '# to Level of all Melee Skills', roll: 3, bounds: null, exactRoll: true };
  assert.equal(exactLevelRoll(level), 3);
  // A rare +level roll below T1 follows the ordinary 5% floor default.
  // Unique level rows keep the exact printed level.
  assert.equal(groupMin(level, { rarity: 'rare' }, {}, 0.95, false), 2);
  assert.equal(groupMin(level, { rarity: 'rare' }, {}, 0.9, false), 2);
  assert.equal(groupMin(level, { rarity: 'rare' }, {}, 0.7, true), null, 'later widening relaxes the non-T1 floor rather than tightening it');
  assert.equal(groupMin(level, { rarity: 'unique' }, {}, 0.7, true), 3);
  const boundedLevel = { ...level, bounds: { min: 1, max: 3 } };
  assert.equal(
    groupMin(boundedLevel, { game: 'poe2', rarity: 'rare' }, {}, 0.95, false),
    2,
    'a non-T1 rare bounded +level roll uses floor(3 × 0.95) = 2'
  );
  // No maximum is written automatically; a user-typed maximum is preserved.
  assert.equal(groupMax(level, {}), null);
  assert.equal(groupMax(level, { 'explicit.levels': 99 }), 99);
  // Both fields are editable; a user minimum wins even when it lowers the roll.
  assert.equal(groupMin(level, { rarity: 'rare' }, { 'explicit.levels': 2 }, 0.7, true), 2);
  assert.equal(groupMin(level, { rarity: 'unique' }, { 'explicit.levels': 5 }, 0.7, false), 5);
  assert.equal(groupMax(level, { 'explicit.levels': 4 }), 4);
  // +level rows stay min-only even on a corrupted unique: the smart corrupted
  // cap never writes a maximum onto a skill-level row.
  const corruptedLevel = { ...level, corrupted: true, normalBounds: { min: 1, max: 3 } };
  assert.equal(groupMax(corruptedLevel, {}), null);
  assert.equal(groupMax(corruptedLevel, { 'explicit.levels': 4 }), 4);

  const other = { id: 'explicit.other', text: '#% increased Rarity', roll: 17, bounds: { min: 16, max: 19 } };
  const steps = widenSteps({ rarity: 'rare' }, [level, other]);
  assert.ok(steps.length > 1);
  for (const step of steps) {
    const kept = step.mods.find((group) => group.id === 'explicit.levels');
    assert.ok(kept, 'level roll stays in every widen step');
    const widened = groupMin(kept, { rarity: 'rare' }, {}, step.margin, step.rangeMin);
    assert.ok(widened === null || widened <= 2, 'a non-T1 rare level minimum never widens to a stricter value');
    assert.equal(
      groupMin(kept, { rarity: 'rare' }, { 'explicit.levels': 2 }, step.margin, step.rangeMin),
      2,
      'a user-edited minimum survives widening'
    );
    assert.equal(step.baseOnly, undefined, 'widen never falls back to base-only while a level roll is selected');
  }

  const uniqueGroups = uniqueRelaxationGroups([
    level,
    other,
    { id: 'presence', text: 'Cannot be Frozen', roll: 0, bounds: null, presence: true }
  ]);
  assert.ok(uniqueGroups.length > 0);
  for (const groups of uniqueGroups) {
    const kept = groups.find((group) => group.id === 'explicit.levels');
    assert.ok(kept, 'unique fallback never drops the level roll');
    assert.equal(
      groupMin(kept, { rarity: 'unique' }, { 'explicit.levels': 2 }, 0.9, true),
      2,
      'a user-edited minimum survives unique relaxation'
    );
  }

  const specs = [
    { id: 'explicit.other', min: 16 },
    { id: 'explicit.levels', min: 2, max: 99, exact: true },
    { id: 'explicit.other2', min: 5 }
  ];
  const shrunk = shrinkSpecsForComplexity(specs);
  assert.ok(
    shrunk.some(
      (spec) => spec.id === 'explicit.levels' && spec.exact && spec.min === 2 && spec.max === 99
    ),
    'complexity reduction keeps the level row and its edited min/max'
  );
  assert.ok(shrunk.length < specs.length);
  assert.equal(
    shrinkSpecsForComplexity([{ id: 'explicit.levels', min: 3, max: null, exact: true }]),
    null
  );
});

test('Price Check keeps +level rows min-only, ticks raw explicit levels, and Relax leaves them exact', async () => {
  const result = await priceCheck({
    itemText: poe2LevelAmulet,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  assert.equal(result.ok, true);
  const level = result.filters.find((filter) => /Level of all Melee Skills/.test(filter.text || ''));
  assert.ok(level, 'melee skill level row exists');
  assert.equal(level.id, 'explicit.stat_9187492');
  assert.equal(level.roll, 3);
  assert.equal(level.min, 3);
  assert.equal(level.max, null, 'the level row starts with an empty maximum');
  assert.equal(level.exact, true);
  assert.equal(level.enabled, true, '+level rows are always default-ticked in the PoE2 pseudo preset');

  const rarity = result.filters.find((filter) => /Rarity of Items found/.test(filter.text || ''));
  assert.equal(rarity.roll, 17);
  assert.equal(rarity.min, 17, 'a Tier 1 valuable roll starts at its exact printed value, not the 2% EE2 range floor');
  assert.equal(rarity.exact, false);
  assert.equal(rarity.enabled, true, 'Tier 1 increased Rarity is an important explicit roll');

  const relaxed = relaxFilterValues(
    result.filters,
    new Set(result.filters.filter((filter) => filter.enabled).map((filter) => filter.key || filter.id)),
    {},
    {}
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(relaxed.mins, level.key || level.id),
    false,
    'Relax changes other enabled numeric rows but never a skill/spell level row'
  );
  assert.equal(relaxed.changed, true, 'other enabled value rows remain relaxable');

  const body = buildQuery(result.item, [{ id: level.id, min: level.min, max: level.max }], {
    category: 'accessory.amulet',
    game: 'poe2'
  });
  const queryFilter = body.query.stats[0].filters.find((filter) => filter.id === level.id);
  assert.deepEqual(queryFilter.value, { min: 3 }, 'only the minimum is sent unless a max was typed');

  const overridden = await priceCheck({
    itemText: poe2LevelAmulet,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    mins: { 'explicit.stat_9187492': 2 },
    maxs: { 'explicit.stat_9187492': 99 }
  });
  const overriddenLevel = overridden.filters.find((filter) => filter.id === 'explicit.stat_9187492');
  assert.equal(overriddenLevel.min, 2, 'a user minimum may lower the printed level');
  assert.equal(overriddenLevel.max, 99, 'a user maximum is kept');
  assert.equal(overriddenLevel.exact, true);
  const overriddenBody = buildQuery(
    overridden.item,
    [{ id: overriddenLevel.id, min: overriddenLevel.min, max: overriddenLevel.max }],
    { category: 'accessory.amulet', game: 'poe2' }
  );
  assert.deepEqual(
    overriddenBody.query.stats[0].filters.find((filter) => filter.id === level.id).value,
    { min: 2, max: 99 }
  );

  const lowered = await priceCheck({
    itemText: poe2LevelAmulet,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    mins: { 'explicit.stat_9187492': 2 }
  });
  const loweredLevel = lowered.filters.find((filter) => filter.id === 'explicit.stat_9187492');
  assert.equal(loweredLevel.min, 2);
  assert.equal(loweredLevel.max, null, 'lowering the minimum does not write a maximum');

  const maxed = await priceCheck({
    itemText: poe2LevelAmulet,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    maxs: { 'explicit.stat_9187492': 99 }
  });
  const maxedLevel = maxed.filters.find((filter) => filter.id === 'explicit.stat_9187492');
  assert.equal(maxedLevel.min, 3);
  assert.equal(maxedLevel.max, 99, 'typing only a maximum keeps the printed-level minimum');
});

test('PoE1 +level gem modifiers stay min-only editable rows and start ticked as a valuable roll', async () => {
  const result = await priceCheck({
    itemText: `Item Class: Body Armours
Rarity: Rare
Test Plate
Astral Plate
--------
Item Level: 80
--------
{ Prefix Modifier "Subterranean" (Tier: 1) — Gem }
+1 to Level of Socketed Gems`,
    league: 'Standard',
    game: 'poe1',
    previewOnly: true,
    cacheDir
  });
  assert.equal(result.ok, true);
  const level = result.filters.find((filter) => /Level of Socketed Gems/.test(filter.text || ''));
  assert.ok(level, 'socketed gem level row exists');
  assert.equal(level.id, 'explicit.stat_2843100721');
  assert.equal(level.min, 1);
  assert.equal(level.max, null);
  assert.equal(level.exact, true);
  assert.equal(level.enabled, true);
});

test('Open in Trade from a listing already keeps the printed level value exact', () => {
  const listing = mapListing(
    {
      id: 'listing-level-exact',
      listing: { price: { amount: 1, currency: 'chaos' }, account: { name: 'Seller' }, indexed: null },
      item: {
        name: 'Test Amulet',
        typeLine: 'Test Amulet',
        baseType: 'Test Amulet',
        frameType: 2,
        rarity: 'rare',
        explicitMods: [{ description: '+3 to Level of all Melee Skills' }]
      }
    },
    new Map(),
    null,
    'poe2'
  );
  const stats = {
    index: buildIndex([
      {
        id: 'explicit',
        entries: [{ id: 'explicit.stat_9187492', text: '# to Level of all Melee Skills' }]
      }
    ]).byText
  };
  const filters = listingQueryFilters({ mods: listing.mods }, stats, { game: 'poe2' });
  assert.equal(filters.length, 1);
  assert.equal(filters[0].id, 'explicit.stat_9187492');
  assert.deepEqual(filters[0].value, { min: 3, max: 3 });
});

const renderLevelPrice = (ctx = {}) =>
  renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: {
      ok: true,
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      total: 1,
      listings: [],
      unmatched: [],
      item: {
        game: 'poe2',
        itemClass: 'Amulets',
        rarity: 'rare',
        name: 'Tempest Braid',
        baseType: 'Crimson Amulet',
        typeLine: 'Crimson Amulet',
        itemLevel: 79,
        rawText: ''
      },
      filters: [
        {
          id: 'explicit.stat_9187492',
          label: 'suffix',
          type: 'explicit',
          property: false,
          display: '+3 to Level of all Melee Skills',
          text: '# to Level of all Melee Skills',
          roll: 3,
          min: 3,
          max: null,
          exact: true,
          enabled: true,
          tier: 1,
          bounds: null,
          implicit: false,
          fractured: false
        }
      ]
    },
    ...ctx
  });

test('Price Check renders +level rows as editable min-only inputs', () => {
  const html = renderLevelPrice();
  const start = html.indexOf('explicit.stat_9187492');
  const row = html.slice(start, html.indexOf('stat-actions', start));
  assert.match(row, /data-min="explicit\.stat_9187492"/);
  assert.match(row, /data-max="explicit\.stat_9187492"/);
  assert.doesNotMatch(row, /readonly/, 'the level inputs are no longer read-only');
  assert.doesNotMatch(row, /never lowered/);
  assert.match(row, /value="3"\s+data-min="explicit\.stat_9187492"/);
  assert.match(row, /value=""\s+data-max="explicit\.stat_9187492"/, 'the max input starts empty');
  assert.match(row, /Level minimum — editable; T1 and unique rows start at the printed value/);
  assert.match(row, /lower rare tiers use the 5% floor/);
  assert.match(row, /lowering it widens the search/);

  const overridden = renderLevelPrice({
    mins: { 'explicit.stat_9187492': 2 },
    maxs: { 'explicit.stat_9187492': 99 }
  });
  const overriddenStart = overridden.indexOf('explicit.stat_9187492');
  const overriddenRow = overridden.slice(
    overriddenStart,
    overridden.indexOf('stat-actions', overriddenStart)
  );
  assert.match(overriddenRow, /value="2"\s+data-min="explicit\.stat_9187492"/);
  assert.match(overriddenRow, /value="99"\s+data-max="explicit\.stat_9187492"/);
  assert.doesNotMatch(overriddenRow, /readonly/);
});
