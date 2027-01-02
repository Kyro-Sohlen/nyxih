import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  priceCheck,
  normalSearchMod,
  augmentUniqueBounds
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const cacheDir = process.env.APPDATA ? path.join(process.env.APPDATA, 'Nyxih', 'cache') : undefined;

const horrorLocket = `Item Class: Amulets
Rarity: Rare
Horror Locket
Bloodstone Amulet
--------
Requires: Level 37
--------
Item Level: 60
--------
{ Implicit Modifier — Life }
+33(30-40) to maximum Life
--------
{ Prefix Modifier "Reinforced" (Tier: 7) — Armour }
13(10-14)% increased Armour
{ Prefix Modifier "Hoarder's" (Tier: 1) }
18(16-19)% increased Rarity of Items found
{ Prefix Modifier "Resolute" (Tier: 5) — Energy Shield }
23(21-26)% increased maximum Energy Shield
{ Fractured Suffix Modifier "of Calamity" (Tier: 3) — Critical }
28(25-29)% increased Critical Hit Chance
{ Suffix Modifier "of Bandaging" (Tier: 4) — Life }
14(13-15)% of Damage taken Recouped as Life
{ Suffix Modifier "of Plunder" (Tier: 3) }
8(6-10)% increased Rarity of Items found
--------
Fractured Item`;

const doedresTenure = `Item Class: Gloves
Rarity: Unique
Doedre's Tenure
Stitched Gloves
--------
Energy Shield: 48 (augmented)
--------
Requires: Level 16, 22 Int
--------
Item Level: 59
--------
{ Unique Modifier — Energy Shield }
+30(20-30) to maximum Energy Shield
{ Unique Modifier — Damage, Caster }
100% increased Spell Damage
{ Unique Modifier — Attribute }
+12(10-15) to Intelligence
{ Unique Modifier }
Spells have +0.1 seconds to Total Cast Time
--------
While Doedre lacked Maligaro's sense of style,
she surpassed her master in pure malevolence.`;

test('PoE2 fractured, crafted and desecrated mods use the explicit stat family in Stat mode, but keep their source family in Base mode', () => {
  const stat = normalSearchMod(
    { type: 'fractured', label: 'fractured', text: '#% increased Critical Hit Chance' },
    { exactBase: false, game: 'poe2' }
  );
  assert.equal(stat.type, 'explicit');
  assert.equal(stat.sourceType, 'fractured');
  assert.equal(stat.label, 'fractured');

  const exactOnly = normalSearchMod(
    { type: 'fractured', label: 'fractured', text: '#% increased Critical Hit Chance' },
    { exactBase: true, game: 'poe2' }
  );
  assert.equal(exactOnly.type, 'explicit', 'Exact base-only checkbox alone does not change stat family');
  assert.equal(exactOnly.sourceType, 'fractured');

  const base = normalSearchMod(
    { type: 'fractured', label: 'fractured', text: '#% increased Critical Hit Chance' },
    { baseMode: true, game: 'poe2' }
  );
  assert.equal(base.type, 'fractured');
  assert.equal(base.sourceType, undefined);

  // Crafted and desecrated roll calculations follow the same EE2 pseudo-preset
  // remap to the explicit family; only the Base-mode query keeps the source
  // family. Families without that remap (essence) stay as they are.
  for (const family of ['crafted', 'desecrated']) {
    const statMode = normalSearchMod(
      { type: family, label: family, text: '#% increased Critical Hit Chance' },
      { exactBase: false, game: 'poe2' }
    );
    assert.equal(statMode.type, 'explicit', family);
    assert.equal(statMode.sourceType, family);
    assert.equal(statMode.label, family);
    const baseMode = normalSearchMod(
      { type: family, label: family, text: '#% increased Critical Hit Chance' },
      { baseMode: true, game: 'poe2' }
    );
    assert.equal(baseMode.type, family);
    assert.equal(baseMode.sourceType, undefined);
  }
  const essence = normalSearchMod(
    { type: 'essence', label: 'essence', text: '#% increased Critical Hit Chance' },
    { exactBase: false, game: 'poe2' }
  );
  assert.equal(essence.type, 'essence');
});

test('Base mode query locks the exact base and emits fractured-family stat ids for fractured modifiers', async () => {
  const baseResult = await priceCheck({
    itemText: horrorLocket,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    exactBase: true,
    baseMode: true
  });
  assert.equal(baseResult.ok, true);
  assert.equal(baseResult.exactBase, true);
  const baseFractured = baseResult.filters.find((filter) => filter.fractured === true);
  assert.ok(baseFractured);
  assert.equal(baseFractured.id, 'fractured.stat_587431675');
  assert.equal(baseFractured.enabled, true, 'every fractured row is always selected in Base mode');
  assert.deepEqual(
    baseResult.filters.filter((filter) => filter.enabled).map((filter) => filter.id),
    ['fractured.stat_587431675']
  );
  const baseQuery = buildQuery(
    baseResult.item,
    baseResult.filters.filter((filter) => filter.enabled),
    { game: 'poe2', category: baseResult.category, exactBase: baseResult.exactBase }
  ).query;
  assert.equal(baseQuery.type, 'Bloodstone Amulet', 'only the exact base type is searched');
  assert.equal(baseQuery.stats[0].filters.length, 1);
  assert.equal(baseQuery.stats[0].filters[0].id, 'fractured.stat_587431675');

  const statsResult = await priceCheck({
    itemText: horrorLocket,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  const statsFractured = statsResult.filters.find((filter) => filter.fractured === true);
  assert.equal(statsFractured.id, 'explicit.stat_587431675', 'Stats mode compares the roll with normal explicit rolls');
  const statsQuery = buildQuery(statsResult.item, [statsFractured], {
    game: 'poe2', category: statsResult.category, exactBase: statsResult.exactBase
  }).query;
  assert.equal(statsQuery.stats[0].filters[0].id, 'explicit.stat_587431675');

  // Base mode wins even if the renderer's previous Stats selection/history is
  // still supplied on the first search after flipping the switch.
  const firstBase = await priceCheck({
    itemText: horrorLocket,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    exactBase: true,
    baseMode: true,
    enabledIds: statsResult.filters.filter((filter) => filter.enabled).map((filter) => filter.key || filter.id)
  });
  assert.equal(firstBase.filters.find((filter) => filter.id === 'fractured.stat_587431675')?.enabled, true);
  assert.equal(firstBase.filters.some((filter) => !filter.fractured && filter.enabled), false);
});

test('post-fetch unique bands do not lower exact level, high-roll or uniqueExact defaults', () => {
  const filters = [
    {
      id: 'explicit.stat_1147690586',
      key: 'explicit.stat_1147690586#4',
      text: '# to Level of all Lightning Skills',
      roll: 4,
      min: 4,
      max: null,
      bounds: { roll: 4, min: 2, max: 4 },
      exact: true,
      highRoll: true,
      label: 'unique'
    },
    {
      id: 'explicit.stat_210067635',
      key: 'explicit.stat_210067635#3',
      text: '#% increased Attack Speed (Local)',
      roll: 18,
      min: 18,
      max: null,
      bounds: { roll: 18, min: 10, max: 20 },
      exact: false,
      highRoll: true,
      label: 'unique'
    },
    {
      id: 'explicit.stat_1509134228',
      key: 'explicit.stat_1509134228#2',
      text: '#% increased Physical Damage',
      roll: 314,
      min: 314,
      max: null,
      bounds: { roll: 314, min: 250, max: 350 },
      exact: false,
      highRoll: false,
      uniqueExact: true,
      label: 'unique'
    }
  ];
  const entries = [{
    item: {
      explicitMods: [
        { hash: 'stat.explicit.stat_1147690586', mods: [{ magnitudes: [{ min: 2, max: 4 }] }] },
        { hash: 'stat.explicit.stat_210067635', mods: [{ magnitudes: [{ min: 10, max: 20 }] }] },
        { hash: 'stat.explicit.stat_1509134228', mods: [{ magnitudes: [{ min: 250, max: 350 }] }] }
      ]
    }
  }];
  augmentUniqueBounds(filters, entries, {}, {});

  assert.equal(filters[0].min, 4, 'the +level minimum stays on the printed +4');
  assert.equal(filters[0].max, null, 'the level row still has no automatic maximum');
  assert.deepEqual(filters[0].bounds, { roll: 4, min: 2, max: 4 });

  assert.equal(filters[1].min, 18, 'the high-roll minimum stays on the printed 18');
  assert.equal(filters[1].max, null, 'the high-roll row still has no automatic maximum');
  assert.deepEqual(filters[1].bounds, { roll: 18, min: 10, max: 20 });

  // exact unique rolls keep the printed value and no automatic maximum even
  // after the listing bands arrive. Bounds remain for the range band display.
  assert.equal(filters[2].min, 314);
  assert.equal(filters[2].max, null);
  assert.deepEqual(filters[2].bounds, { roll: 314, min: 250, max: 350 });
});

test('a PoE2 fractured suffix resolves to the explicit trade stat and default-ticks when its valuable roll beats Tier 5', async () => {
  const result = await priceCheck({
    itemText: horrorLocket,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  assert.equal(result.ok, true);
  const crit = result.filters.find((filter) => /increased Critical Hit Chance/.test(filter.text || ''));
  assert.ok(crit, 'the fractured suffix has a trade filter');
  assert.equal(crit.id, 'explicit.stat_587431675');
  assert.equal(crit.fractured, true, 'the UI can still mark the row as fractured');
  assert.equal(crit.enabled, true);
  assert.equal(result.filters.some((filter) => String(filter.id).startsWith('fractured.')), false);
  const rarity = result.filters.find((filter) => /Rarity of Items found/.test(filter.text || ''));
  assert.equal(rarity.enabled, true, 'the aggregated Tier 1 + Tier 3 rarity roll is default-ticked');
  assert.equal(rarity.pseudo, true, 'aggregated same-stat rolls keep their pseudo-style sum display');
  assert.equal(rarity.tier, null);
  const recouped = result.filters.find((filter) => /Recouped as Life/.test(filter.text || ''));
  assert.equal(recouped.enabled, true, 'Tier 4 life recoup is a useful sustain stat');
  const armour = result.filters.find((filter) => /increased Armour/.test(filter.text || ''));
  assert.equal(armour.enabled, false, 'a Tier 7 valuable family stays unticked');
});

test('Doedre\'s Tenure shows every unique modifier as a ticked searchable row, including fixed values', async () => {
  const result = await priceCheck({
    itemText: doedresTenure,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  assert.equal(result.ok, true);
  const castTime = result.filters.find((filter) => /Total Cast Time/.test(filter.text || ''));
  assert.ok(castTime, 'a fixed unique roll is shown as a searchable stat filter');
  assert.equal(castTime.enabled, true, 'a fixed row is ticked by default');
  assert.equal(castTime.min, 0.1, 'the actual value stays editable');
  assert.equal(
    result.unmatched.includes('Spells have +0.1 seconds to Total Cast Time'),
    false
  );
  assert.ok(
    result.item.mods.some((mod) => mod.text === 'Spells have +0.1 seconds to Total Cast Time'),
    'the parsed unique line is still available on the item'
  );
  const ranged = result.filters.filter((filter) => filter.label === 'unique');
  assert.deepEqual(
    ranged.map((filter) => filter.id),
    [
      'explicit.stat_4052037485',
      'explicit.stat_2974417149',
      'explicit.stat_328541901',
      'explicit.stat_2624631072'
    ]
  );
  assert.deepEqual(
    ranged.filter((filter) => filter.enabled).map((filter) => filter.id),
    ['explicit.stat_4052037485', 'explicit.stat_2974417149', 'explicit.stat_328541901', 'explicit.stat_2624631072']
  );
  const spellDamage = ranged.find((filter) => filter.id === 'explicit.stat_2974417149');
  assert.equal(spellDamage.enabled, true, 'the other fixed unique line is visible and ticked');
});
