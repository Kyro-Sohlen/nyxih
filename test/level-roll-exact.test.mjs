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
  widenSteps,
  shrinkSpecsForComplexity,
  uniqueRelaxationGroups,
  mapListing,
  listingQueryFilters
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { buildIndex } = require('../src/main/trade/stats.js');
const { render: renderPrice } = await import('../src/renderer/js/views/price.js');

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

test('exact +level rolls ignore margins, widening, unique softening and user overrides', () => {
  const level = { id: 'explicit.levels', text: '# to Level of all Melee Skills', roll: 3, bounds: null, exactRoll: true };
  assert.equal(exactLevelRoll(level), 3);
  assert.equal(groupMin(level, { rarity: 'rare' }, {}, 0.9, false), 3);
  assert.equal(groupMin(level, { rarity: 'rare' }, {}, 0.7, true), 3);
  assert.equal(groupMin(level, { rarity: 'unique' }, { 'explicit.levels': 2 }, 0.7, false), 3);

  const other = { id: 'explicit.other', text: '#% increased Rarity', roll: 17, bounds: { min: 16, max: 19 } };
  const steps = widenSteps({ rarity: 'rare' }, [level, other]);
  assert.ok(steps.length > 1);
  for (const step of steps) {
    assert.ok(step.mods.some((group) => group.id === 'explicit.levels'), 'exact level stays in every widen step');
    assert.equal(step.baseOnly, undefined, 'widen never falls back to base-only while a level roll is exact');
  }

  const uniqueGroups = uniqueRelaxationGroups([
    level,
    other,
    { id: 'presence', text: 'Cannot be Frozen', roll: 0, bounds: null, presence: true }
  ]);
  assert.ok(uniqueGroups.length > 0);
  for (const groups of uniqueGroups) {
    assert.ok(groups.some((group) => group.id === 'explicit.levels'), 'unique fallback never drops the exact level roll');
  }

  const specs = [
    { id: 'explicit.other', min: 16 },
    { id: 'explicit.levels', min: 3, max: 3, exact: true },
    { id: 'explicit.other2', min: 5 }
  ];
  const shrunk = shrinkSpecsForComplexity(specs);
  assert.ok(shrunk.some((spec) => spec.id === 'explicit.levels' && spec.exact));
  assert.ok(shrunk.length < specs.length);
  const exactOnly = shrinkSpecsForComplexity([{ id: 'explicit.levels', min: 3, max: 3, exact: true }]);
  assert.equal(exactOnly, null);
});

test('Price Check keeps +level rolls exact in the query and ignores lowering overrides', async () => {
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
  assert.equal(level.max, 3);
  assert.equal(level.exact, true);

  const rarity = result.filters.find((filter) => /Rarity of Items found/.test(filter.text || ''));
  assert.equal(rarity.min, 16, 'other rolls keep their normal tier-floor behaviour');
  assert.equal(rarity.exact, false);

  const body = buildQuery(result.item, [{ id: level.id, min: level.min, max: level.max }], {
    category: 'accessory.amulet',
    game: 'poe2'
  });
  const queryFilter = body.query.stats[0].filters.find((filter) => filter.id === level.id);
  assert.deepEqual(queryFilter.value, { min: 3, max: 3 });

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
  assert.equal(overriddenLevel.min, 3);
  assert.equal(overriddenLevel.max, 3);
});

test('PoE1 +level gems modifiers are also exact', async () => {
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
  assert.equal(level.max, 1);
  assert.equal(level.exact, true);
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

test('Price Check renders exact +level fields as read-only and shows the exact value', () => {
  const html = renderPrice({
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
          max: 3,
          exact: true,
          enabled: true,
          tier: 1,
          bounds: null,
          implicit: false,
          fractured: false
        }
      ]
    }
  });
  const row = html.slice(html.indexOf('explicit.stat_9187492'), html.indexOf('stat-actions'));
  assert.match(row, /data-min="explicit\.stat_9187492"[^>]*readonly/);
  assert.match(row, /data-max="explicit\.stat_9187492"[^>]*readonly/);
  assert.match(row, /value="3"/);
  assert.match(row, /never lowered/);
});
