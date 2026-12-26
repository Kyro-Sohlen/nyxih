import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { categoryFor, isEndgameClass } = require('../src/main/trade/categories.js');
const { shouldPriceAsCurrency } = require('../src/main/trade/item-parser.js');
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const cacheDir = process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined;
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const dbPath = (game) => fileURLToPath(new URL(`../data/${game}/db/nyxih-${game}.sqlite`, import.meta.url));

const LEAGUE = 'Conquerors of Wraeclast';

const DELIRIUM_TABLET = `Item Class: Tablet
Rarity: Normal
Delirium Tablet
--------
Item Level: 1
--------
{ Implicit Modifier }
Adds a Mirror of Delirium to a Map
10 uses remaining
--------
Can be used in a personal Map Device to add modifiers to a Map.`;

const RITUAL_TABLET = `Item Class: Tablet
Rarity: Rare
Eerie Design
Ritual Tablet
--------
Item Level: 75
--------
{ Implicit Modifier }
Adds Ritual Altars to a Map
10 uses remaining
--------
{ Prefix Modifier "Bountiful" (Tier: 1) }
26(25-35)% increased Gold found in Map
{ Prefix Modifier "Elevated" (Tier: 1) }
18(12-18)% increased Experience gain in Map
{ Suffix Modifier "of Prayers" (Tier: 1) }
Ritual Altars in Map allow rerolling Favours 3(1-3) additional times
--------
Can be used in a personal Map Device to add modifiers to a Map.`;

const WAYSTONE = `Item Class: Waystones
Rarity: Rare
Waystone (Tier 16)
--------
Waystone Tier: 16
Item Quantity: +20%
Item Rarity: +15%
Monster Pack Size: +25%
Waystone Drop Chance: +40%
Revives: 2
--------
Item Level: 79
--------
{ Prefix Modifier "Test" — Monsters }
Monsters have 20% increased Attack, Cast and Movement Speed`;

const LOG_BOOK = `Item Class: Expedition Logbook
Rarity: Magic
Expedition Logbook
--------
Item Level: 80
--------
{ Implicit Modifier }
Reveals an Ocean Biome on the Atlas
--------
{ Prefix Modifier "Test" — Monsters }
Monsters have 15% increased Critical Hit Chance`;

const preview = (itemText, game = 'poe2') =>
  priceCheck({ itemText, league: game === 'poe2' ? LEAGUE : 'Covens', game, previewOnly: true, cacheDir });

// Local matrix classes that are deliberately not mapped to a trade market:
// legacy PoE1 data copied into the PoE2 matrix, internal/quest items, or
// systems with no trade category. Everything else must have a category, a
// gem/map route, an endgame base pin, or a currency route.
const POE2_UNSUPPORTED = new Set([
  'Accessories',
  'Archnemesis Mods',
  'Armour',
  'Atlas Upgrade Items',
  'Blueprints',
  'Contracts',
  'ConventionTreasure',
  'Delve Stackable Socketable Currency',
  'GiftBox',
  'Heist Brooches',
  'Heist Cloaks',
  'Heist Gear',
  'Heist Targets',
  'Heist Tools',
  'Hidden Items',
  'Incubators',
  'Incursion Items',
  'Instance Local Items',
  'Memories',
  'Microtransactions',
  'Pantheon Souls',
  'Pieces',
  'Quest Items',
  'Sentinels',
  'Transcendent Arm',
  'Transcendent Leg',
  'UncutReservationGem_OLD',
  'UncutSkillGem_OLD',
  'UncutSupportGem_OLD',
  'Weapons'
]);

const POE1_UNSUPPORTED = new Set([
  'Archnemesis Mods',
  'Atlas Upgrade Items',
  'GiftBox',
  'Gold',
  'Hidden Items',
  'Incursion Items',
  'Instance Local Items',
  'Labyrinth Items',
  'Labyrinth Trinkets',
  'Metamorph Samples',
  'Microtransactions',
  'Pantheon Souls',
  'Quest Items',
  'RemovedItem',
  'Sentinels',
  'Vault Keys'
]);

const POE1_CURRENCY = new Set([
  'Stackable Currency',
  'Currency',
  'Divination Cards',
  'Map Fragments',
  'Misc Map Items',
  'Delve Socketable Currency',
  'Incubators',
  'Cursed Ducat',
  'Embers of the Allflame'
]);

const POE2_CURRENCY = new Set([
  'Stackable Currency',
  'Currency',
  'Divination Cards',
  'Map Fragments',
  'Misc Map Items',
  'Augment',
  'Rune',
  'Omen',
  'Vault Keys'
]);

function matrixClasses(game) {
  const db = new DatabaseSync(dbPath(game), { readOnly: true });
  const rows = db
    .prepare(
      `SELECT c.name AS class_name FROM item_bases b
       JOIN item_classes c ON c.id = b.class_id
       GROUP BY c.name ORDER BY c.name`
    )
    .all()
    .map((row) => row.class_name);
  db.close();
  return rows;
}

function isSupportedClass(game, itemClass) {
  if (categoryFor(itemClass, null, game)) return true;
  if (isEndgameClass(itemClass, game)) return true;
  if (/gem/i.test(itemClass)) return !/_OLD$/.test(itemClass);
  if (/^maps$/i.test(itemClass)) return true;
  if (game === 'poe2' && POE2_CURRENCY.has(itemClass)) return true;
  if (game === 'poe1' && POE1_CURRENCY.has(itemClass)) return true;
  return shouldPriceAsCurrency({ itemClass, rarity: 'normal' }, game);
}

test('every matrix item class is accounted for: tradeable classes supported, legacy/untradeable explicitly listed', () => {
  const poe2 = matrixClasses('poe2');
  const poe1 = matrixClasses('poe1');
  const unsupportedPoe2 = poe2.filter((itemClass) => !isSupportedClass('poe2', itemClass));
  const unsupportedPoe1 = poe1.filter((itemClass) => !isSupportedClass('poe1', itemClass));
  assert.deepEqual(unsupportedPoe2.sort(), [...POE2_UNSUPPORTED].sort());
  assert.deepEqual(unsupportedPoe1.sort(), [...POE1_UNSUPPORTED].sort());
  assert.equal(poe2.length - unsupportedPoe2.length, 70, 'PoE2 supported classes');
  assert.equal(poe1.length - unsupportedPoe1.length, 64, 'PoE1 supported classes');
});

test('endgame classes map to the verified trade categories (including plural/singular clipboard forms)', () => {
  const expected = [
    ['poe2', 'Tablet', 'map.tablet'],
    ['poe2', 'Tablets', 'map.tablet'],
    ['poe2', 'Waystones', 'map.waystone'],
    ['poe2', 'Waystone', 'map.waystone'],
    ['poe2', 'Expedition Logbook', 'map.logbook'],
    ['poe2', 'Logbooks', 'map.logbook'],
    ['poe2', 'Trial Coins', 'map.barya'],
    ['poe2', 'Baryas', 'map.barya'],
    ['poe2', 'Inscribed Ultimatum', 'map.ultimatum'],
    ['poe2', 'Ultimatum Keys', 'map.ultimatum'],
    ['poe2', 'Pinnacle Keys', 'map.bosskey'],
    ['poe2', 'Pinnacle Key', 'map.bosskey'],
    ['poe2', 'Breachstones', 'map.breachstone'],
    ['poe2', 'Relics', 'sanctum.relic'],
    ['poe2', 'Sanctified Relics', 'sanctum.relic'],
    ['poe2', 'Uncut Skill Gems', 'gem'],
    ['poe2', 'Uncut Spirit Gems', 'gem'],
    ['poe2', 'Uncut Support Gems', 'gem'],
    ['poe2', 'Meta Skill Gem', 'gem.metagem'],
    ['poe2', 'Skill Gems', 'gem.activegem'],
    ['poe2', 'Support Gems', 'gem.supportgem'],
    ['poe2', 'Divination Cards', 'card'],
    ['poe1', 'Expedition Logbooks', 'logbook'],
    ['poe1', 'Breachstones', 'map.breachstone'],
    ['poe1', 'Relics', 'sanctum.relic'],
    ['poe1', 'Sanctum Research', 'sanctum.research'],
    ['poe1', 'Pieces', 'currency.piece'],
    ['poe1', 'Charts', 'chart'],
    ['poe1', 'Enshrouded Items', 'enshrouded'],
    ['poe1', 'Blueprints', 'heistmission.blueprint'],
    ['poe1', 'Contracts', 'heistmission.contract'],
    ['poe1', 'Heist Gear', 'heistequipment.heistweapon'],
    ['poe1', 'Heist Tools', 'heistequipment.heisttool'],
    ['poe1', 'Heist Cloaks', 'heistequipment.heistutility'],
    ['poe1', 'Heist Brooches', 'heistequipment.heistreward'],
    ['poe1', 'Heist Targets', 'currency.heistobjective'],
    ['poe1', 'Graft', 'graft'],
    ['poe1', 'Idols', 'idol'],
    ['poe1', 'Corpses', 'corpse'],
    ['poe1', 'Leaguestones', 'leaguestone'],
    ['poe1', 'Fishing Rod', 'weapon.rod']
  ];
  for (const [game, itemClass, category] of expected) {
    assert.equal(categoryFor(itemClass, null, game), category, `${game} ${itemClass}`);
  }
  // No trade category in either game: these are searched by base type only.
  assert.equal(categoryFor('Wombgifts', null, 'poe2'), null);
  assert.equal(categoryFor('Coin', null, 'poe2'), null);
  assert.equal(isEndgameClass('Wombgifts', 'poe2'), true);
  assert.equal(isEndgameClass('Coin', 'poe2'), true);
});

test('Delirium Tablet: mechanic and uses are read, base pinned, and uses become a default filter', async () => {
  const result = await preview(DELIRIUM_TABLET);
  assert.equal(result.ok, true);
  assert.equal(result.category, 'map.tablet');
  assert.equal(result.exactBase, true);
  assert.deepEqual(result.unmatched, []);
  assert.equal(result.item.itemClass, 'Tablet');
  assert.equal(result.item.tabletUses, 10);
  assert.deepEqual(
    result.filters.map((filter) => filter.id),
    ['pseudo.pseudo_number_of_uses_remaining']
  );
  const uses = result.filters[0];
  assert.equal(uses.display, 'Uses remaining');
  assert.equal(uses.enabled, true);
  assert.equal(uses.property, true);
  assert.equal(uses.min, 10);
  assert.equal(uses.max, null);
  // The mechanic implicit is base identity, not an unfilterable mod.
  assert.equal(result.filters.some((filter) => filter.label === 'implicit'), false);
});

test('Ritual Tablet: "additional times" suffix sends its printed roll as a numeric exact-preset filter', async () => {
  const result = await preview(RITUAL_TABLET);
  assert.equal(result.ok, true);
  assert.equal(result.category, 'map.tablet');
  assert.equal(result.exactBase, true);
  assert.deepEqual(result.unmatched, []);
  const suffix = result.filters.find((filter) => filter.id === 'explicit.stat_120737942');
  assert.ok(suffix, 'the of Prayers suffix is filterable');
  assert.equal(suffix.enabled, true);
  assert.equal(suffix.presence, true);
  assert.equal(suffix.min, 3);
  assert.equal(suffix.max, null);
  assert.equal(suffix.roll, 3);
  const gold = result.filters.find((filter) => filter.id === 'explicit.stat_1276056105');
  assert.equal(gold.min, 26);
  assert.equal(gold.max, null, 'tablet roll filters clamp only the better side (no upper cap)');
  const experience = result.filters.find((filter) => filter.id === 'explicit.stat_57434274');
  assert.equal(experience.min, 18);
  assert.equal(experience.max, null);
  const query = buildQuery(result.item, result.filters, {
    game: 'poe2',
    category: result.category,
    exactBase: result.exactBase
  });
  const stat = query.query.stats.flatMap((group) => group.filters || []).find(
    (entry) => entry.id === 'explicit.stat_120737942'
  );
  assert.ok(stat, 'the stat is sent to GGG');
  assert.deepEqual(stat.value, { min: 3 }, 'EE2 exact tablet sends the printed roll');
});

test('Ritual Tablet: printed additional Rare Chests count resolves to GGG singular presence stat', async () => {
  const raw = `Item Class: Tablet
Rarity: Rare
Eerie Design
Ritual Tablet
--------
Item Level: 66
--------
{ Implicit Modifier }
Adds Ritual Altars to a Map
10 uses remaining
--------
{ Suffix Modifier "of Chests" (Tier: 1) }
Map contains 3(2-3) additional Rare Chests
--------
Can be used in a personal Map Device to add modifiers to a Map.`;
  const result = await preview(raw);
  assert.equal(result.ok, true);
  assert.equal(result.category, 'map.tablet');
  assert.equal(result.unmatched.some((text) => /additional Rare Chests/i.test(text)), false);
  const filter = result.filters.find((entry) => entry.id === 'explicit.stat_231864447');
  assert.ok(filter, 'GGG singular Rare Chest presence stat is resolved');
  assert.equal(filter.presence, true);
  assert.equal(filter.enabled, true);
});

test('Tablet resistance pseudos aggregate both the generic and cold totals', async () => {
  const raw = `Item Class: Tablet
Rarity: Rare
Eerie Design
Ritual Tablet
--------
Item Level: 75
--------
{ Implicit Modifier }
Adds Ritual Altars to a Map
10 uses remaining
--------
{ Prefix Modifier "Bountiful" (Tier: 1) }
26(25-35)% increased Gold found in Map
{ Suffix Modifier "of the Warmth" (Tier: 1) }
+22% to Cold Resistance
--------
Can be used in a personal Map Device to add modifiers to a Map.`;
  const result = await preview(raw);
  assert.equal(result.ok, true);
  const generic = result.filters.find(
    (filter) => filter.id === 'pseudo.pseudo_total_elemental_resistance'
  );
  assert.equal(generic?.enabled, true);
  const cold = result.filters.find(
    (filter) => filter.id === 'pseudo.pseudo_total_cold_resistance'
  );
  assert.ok(cold, 'the secondary cold pseudo is offered');
  assert.equal(cold.enabled, true, 'EE2 exact tablet preset ticks its pseudo aggregation rows');
  assert.equal(cold.min, 22);
  assert.equal(generic.min, 22);
});

test('unique tablets use the unique name and show every modifier including fixed-roll unique stats', async () => {
  const raw = `Item Class: Tablet
Rarity: Unique
Clear Skies
Delirium Tablet
--------
Item Level: 80
--------
{ Implicit Modifier }
Adds a Mirror of Delirium to a Map
10 uses remaining
--------
{ Unique Modifier }
Delirium Encounters in Map are 30% more likely to spawn Unique Bosses`;
  const result = await preview(raw);
  assert.equal(result.ok, true);
  assert.equal(result.exactBase, false);
  assert.equal(result.category, null);
  assert.deepEqual(result.unmatched, []);
  assert.equal(result.item.tabletUses, 10);
  assert.equal(result.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_uses_remaining')?.enabled, true);
  assert.deepEqual(result.filters.map((filter) => filter.id), [
    'pseudo.pseudo_number_of_uses_remaining',
    'explicit.stat_3962960008'
  ]);
  assert.equal(result.filters.every((filter) => filter.enabled), true);
  const body = buildQuery(result.item, [], {
    game: 'poe2',
    category: result.category,
    exactBase: result.exactBase
  });
  assert.equal(body.query.name, 'Clear Skies');
  assert.equal(body.query.type, 'Delirium Tablet');
});

test('Waystones pin tier and the all-stats default includes their explicit modifier in the query', async () => {
  const result = await preview(WAYSTONE);
  assert.equal(result.ok, true);
  assert.equal(result.category, 'map.waystone');
  assert.equal(result.exactBase, false);
  assert.equal(result.ee2Exact, true);
  assert.deepEqual(result.unmatched, []);
  assert.equal(result.item.mapTier, 16);
  assert.equal(result.item.mapRevives, 2);
  assert.equal(result.item.mapBonus.map_packsize, 25);
  assert.equal(result.filters.length, 1);
  assert.equal(result.filters[0].id, 'explicit.stat_3909654181');
  assert.equal(result.filters[0].enabled, true);
  assert.match(result.filters[0].display, /Monsters have 20% increased Attack, Cast and Movement Speed/);
  const body = buildQuery(
    result.item,
    result.filters.filter((filter) => filter.enabled).map((filter) => ({
      id: filter.id,
      min: filter.min,
      max: filter.max
    })),
    {
      game: 'poe2',
      category: result.category,
      exactBase: result.exactBase,
      rarityOverride: result.raritySelection,
      ee2Exact: result.ee2Exact
    }
  );
  assert.equal(body.query.type, undefined);
  assert.deepEqual(body.query.filters.type_filters.filters, {
    category: { option: 'map' },
    rarity: { option: 'nonunique' }
  });
  assert.deepEqual(body.query.filters.map_filters.filters, { map_tier: { min: 16, max: 16 } });
  assert.ok(body.query.stats[0].filters.some((filter) => filter.id === 'explicit.stat_3909654181'));
});

test('Logbook biome implicit is base identity (not unfilterable) and explicit mods are shown and ticked', async () => {
  const result = await preview(LOG_BOOK);
  assert.equal(result.ok, true);
  assert.equal(result.category, 'map.logbook');
  assert.equal(result.exactBase, true);
  assert.deepEqual(result.unmatched, []);
  const explicit = result.filters.filter((filter) => filter.id.startsWith('explicit.'));
  assert.equal(explicit.length, 1);
  assert.equal(explicit[0].enabled, true);
  // Biome lines are not trade stats; they must not appear as unmatched or
  // as a broken filter row.
  assert.equal(result.filters.some((filter) => /Biome/i.test(filter.display || '')), false);
});

test('Relic random implicits default-tick and base is pinned', async () => {
  const raw = `Item Class: Relics
Rarity: Magic
Urn Relic
--------
Item Level: 70
--------
{ Implicit Modifier }
10% increased maximum Life`;
  const result = await preview(raw);
  assert.equal(result.ok, true);
  assert.equal(result.category, 'sanctum.relic');
  assert.equal(result.exactBase, true);
  assert.deepEqual(result.unmatched, []);
  const implicit = result.filters.find((filter) => filter.id === 'implicit.stat_983749596');
  assert.ok(implicit);
  assert.equal(implicit.enabled, true);
  // The default minimum starts 5% below the roll, never below the band floor.
  assert.equal(implicit.min, 10);
});

test('other endgame classes pin their base and resolve without unmatched lines', async () => {
  const cases = [
    ['Uncut Skill Gems', 'Normal', 'Uncut Skill Gem (Level 1)', 'gem'],
    ['Inscribed Ultimatum', 'Normal', 'Inscribed Ultimatum', 'map.ultimatum'],
    ['Trial Coins', 'Normal', 'Test of Strength Barya', 'map.barya'],
    ['Breachstones', 'Normal', "Xoph's Breachstone", 'map.breachstone'],
    ['Pinnacle Keys', 'Normal', "Sevira's First Signet", 'map.bosskey'],
    ['Wombgifts', 'Normal', 'Lavish Wombgift', null],
    ['Coin', 'Normal', "Prospero's Coin", null]
  ];
  for (const [itemClass, rarity, base, category] of cases) {
    const raw = `Item Class: ${itemClass}
Rarity: ${rarity}
${base}
--------
Item Level: 80`;
    const result = await preview(raw);
    assert.equal(result.ok, true, itemClass);
    assert.equal(result.category, category, itemClass);
    assert.equal(result.exactBase, true, itemClass);
    assert.deepEqual(result.unmatched, [], itemClass);
  }
});

test('PoE1 logbooks pin area/faction/Underground identity; blueprints pin level + jobs', async () => {
  const logbook = await priceCheck({
    itemText: read('test/fixtures/poe1-logbook.txt'),
    league: 'Covens',
    game: 'poe1',
    previewOnly: true,
    cacheDir
  });
  assert.equal(logbook.ok, true);
  assert.equal(logbook.category, 'logbook');
  assert.equal(logbook.exactBase, true);
  assert.deepEqual(logbook.unmatched, []);
  assert.ok(logbook.filters.some((filter) => filter.id.startsWith('explicit.') && filter.enabled));
  // All-stats policy: rolled regional implicits are visible and selected too.
  assert.ok(logbook.filters.some((filter) => filter.label === 'implicit' && filter.enabled === true));
  assert.ok(logbook.filters.some((filter) => filter.id === 'implicit.stat_1160596338' && filter.enabled));
  assert.ok(
    logbook.filters.some(
      (filter) => filter.id === 'pseudo.pseudo_logbook_area_rotting_temple' && filter.enabled
    )
  );
  assert.ok(
    logbook.filters.some(
      (filter) => filter.id === 'pseudo.pseudo_logbook_faction_druids' && filter.enabled
    )
  );
  assert.ok(
    logbook.filters.some(
      (filter) => filter.id === 'pseudo.pseudo_logbook_area_sarn_slums' && filter.enabled
    )
  );
  assert.ok(
    logbook.filters.some(
      (filter) => filter.id === 'pseudo.pseudo_logbook_faction_order' && filter.enabled
    )
  );
  // Plural "Chest Markers" now resolves to GGG's singular stat and is selected
  // like every other resolved stat.
  const chestMarker = logbook.filters.find((filter) => filter.id === 'implicit.stat_4160330571');
  assert.ok(chestMarker);
  assert.equal(chestMarker.display, 'Area contains 8 additional Chest Marker');
  assert.equal(chestMarker.enabled, true);
  assert.equal(logbook.item.areaLevel, 69);
  const logbookQuery = buildQuery(
    logbook.item,
    logbook.filters
      .filter((filter) => filter.enabled)
      .map((filter) => ({ id: filter.id, min: filter.min, max: filter.max })),
    { game: 'poe1', category: logbook.category, exactBase: logbook.exactBase }
  );
  assert.match(logbookQuery.query.type, /Expedition Logbook/);
  assert.equal(logbookQuery.query.filters.map_filters.filters.area_level.min, 69);
  assert.equal(logbookQuery.query.filters.map_filters.filters.area_level.max, 69);
  const logbookIds = logbookQuery.query.stats[0].filters.map((filter) => filter.id);
  assert.ok(logbookIds.includes('pseudo.pseudo_logbook_area_rotting_temple'));
  assert.ok(logbookIds.includes('pseudo.pseudo_logbook_area_sarn_slums'));
  assert.ok(logbookIds.includes('pseudo.pseudo_logbook_area_scrublands'));
  assert.ok(logbookIds.includes('pseudo.pseudo_logbook_faction_druids'));
  assert.ok(logbookIds.includes('pseudo.pseudo_logbook_faction_order'));
  assert.ok(logbookIds.includes('implicit.stat_1160596338'));
  assert.ok(logbookIds.includes('explicit.stat_3183973644'));

  const blueprint = await priceCheck({
    itemText: read('test/fixtures/blueprint-tunnels.txt'),
    league: 'Covens',
    game: 'poe1',
    previewOnly: true,
    cacheDir
  });
  assert.equal(blueprint.ok, true);
  assert.equal(blueprint.category, 'heistmission.blueprint');
  assert.equal(blueprint.exactBase, true);
  assert.deepEqual(blueprint.unmatched, []);
  assert.ok(blueprint.filters.some((filter) => /^heist_/.test(filter.id) && filter.enabled));
  assert.ok(blueprint.filters.some((filter) => filter.id === 'heist_demolition' && filter.enabled));
  assert.equal(blueprint.item.areaLevel, 83);
  const blueprintQuery = buildQuery(
    blueprint.item,
    blueprint.filters
      .filter((filter) => filter.enabled)
      .map((filter) => ({ id: filter.id, min: filter.min, max: filter.max })),
    { game: 'poe1', category: blueprint.category, exactBase: blueprint.exactBase }
  );
  assert.equal(blueprintQuery.query.type, 'Blueprint: Tunnels');
  assert.equal(blueprintQuery.query.filters.map_filters.filters.area_level.min, 83);
  assert.ok(blueprintQuery.query.filters.heist_filters.filters.heist_demolition);
  assert.ok(blueprintQuery.query.filters.heist_filters.filters.heist_wings);
});

test('PoE1 rolled implicits tick by default; fixed base implicits stay optional', async () => {
  const tincture = `Item Class: Tinctures
Rarity: Normal
Prismatic Tincture
--------
Item Level: 80
--------
85% increased Elemental Damage with Melee Weapons`;
  const tinctureResult = await preview(tincture, 'poe1');
  assert.equal(tinctureResult.ok, true);
  assert.equal(tinctureResult.category, 'tincture');
  assert.equal(tinctureResult.exactBase, true);
  const tinctureImplicit = tinctureResult.filters.find((filter) => filter.id === 'implicit.stat_503138266');
  assert.ok(tinctureImplicit);
  assert.equal(tinctureImplicit.enabled, true);
  assert.equal(tinctureImplicit.min, 76, 'PoE1 uses APT 10% roll headroom');

  const heistGear = `Item Class: Heist Gear
Rarity: Normal
Rough Sharpening Stone
--------
Item Level: 80
--------
13% increased Melee Damage`;
  const heist = await preview(heistGear, 'poe1');
  assert.equal(heist.ok, true);
  assert.equal(heist.category, 'heistequipment.heistweapon');
  const heistImplicit = heist.filters.find((filter) => filter.id === 'implicit.stat_1002362373');
  assert.ok(heistImplicit);
  assert.equal(heistImplicit.enabled, true);

  const graft = `Item Class: Graft
Rarity: Normal
Aegis Tulgraft
--------
Item Level: 80
--------
+5% to all Elemental Resistances`;
  const graftResult = await preview(graft, 'poe1');
  assert.equal(graftResult.ok, true);
  assert.equal(graftResult.category, 'graft');
  assert.ok(graftResult.filters.some((filter) => filter.enabled));

  // Fixed base implicits (Idols/Charts) are kept visible and selected too.
  const idol = `Item Class: Idols
Rarity: Normal
Minor Idol
--------
Item Level: 80
--------
{ Implicit Modifier }
2% increased Maps found in your Maps`;
  const idolResult = await preview(idol, 'poe1');
  assert.equal(idolResult.ok, true);
  assert.equal(idolResult.category, 'idol');
  assert.equal(idolResult.exactBase, true);
  const idolImplicit = idolResult.filters.find((filter) => filter.id === 'implicit.stat_2777224821');
  assert.ok(idolImplicit);
  assert.equal(idolImplicit.enabled, true);
});

test('PoE1 Relic random implicits default-tick and Sanctum Research pins the base', async () => {
  const relic = `Item Class: Relics
Rarity: Magic
Urn Relic
--------
Item Level: 80
--------
{ Implicit Modifier }
10% increased maximum Life`;
  const relicResult = await preview(relic, 'poe1');
  assert.equal(relicResult.ok, true);
  assert.equal(relicResult.category, 'sanctum.relic');
  assert.equal(relicResult.exactBase, true);
  const relicImplicit = relicResult.filters.find((filter) => filter.id === 'implicit.stat_983749596');
  assert.ok(relicImplicit);
  assert.equal(relicImplicit.enabled, true);

  const sanctum = `Item Class: Sanctum Research
Rarity: Normal
Forbidden Tome
--------
Area Level: 80
--------
Item Level: 80`;
  const sanctumResult = await preview(sanctum, 'poe1');
  assert.equal(sanctumResult.ok, true);
  assert.equal(sanctumResult.category, 'sanctum.research');
  assert.equal(sanctumResult.exactBase, true);
  const sanctumBody = buildQuery(
    sanctumResult.item,
    [],
    { game: 'poe1', category: sanctumResult.category, exactBase: sanctumResult.exactBase }
  );
  assert.equal(sanctumBody.query.type, 'Forbidden Tome');
  assert.equal(sanctumBody.query.filters.map_filters.filters.area_level.min, 80);
});

test('PoE1 Contracts send area level + default-ticked job requirements; new charts resolve their trade type', async () => {
  const contract = `Item Class: Contracts
Rarity: Rare
Onslaught Oath
Contract: Tunnels
--------
Area Level: 83
Requires Lockpicking (Level 4 (unmet))
--------
Item Level: 83
--------
{ Prefix Modifier "Test" (Tier: 1) }
Monsters' skills Chain 2 additional times`;
  const contractResult = await preview(contract, 'poe1');
  assert.equal(contractResult.ok, true);
  assert.equal(contractResult.category, 'heistmission.contract');
  assert.equal(contractResult.exactBase, true);
  assert.equal(contractResult.item.areaLevel, 83);
  const lockpicking = contractResult.filters.find((filter) => filter.id === 'heist_lockpicking');
  assert.ok(lockpicking);
  assert.equal(lockpicking.enabled, true);
  const contractBody = buildQuery(
    contractResult.item,
    contractResult.filters
      .filter((filter) => filter.enabled)
      .map((filter) => ({ id: filter.id, min: filter.min, max: filter.max })),
    { game: 'poe1', category: contractResult.category, exactBase: contractResult.exactBase }
  );
  assert.equal(contractBody.query.type, 'Contract: Tunnels');
  assert.equal(contractBody.query.filters.map_filters.filters.area_level.min, 83);
  assert.equal(contractBody.query.filters.heist_filters.filters.heist_lockpicking.min, 4);

  const chart = `Item Class: Charts
Rarity: Normal
Chart (Abyssal Plain)
--------
Area Level: 80
--------
Item Level: 80`;
  const chartResult = await preview(chart, 'poe1');
  assert.equal(chartResult.ok, true);
  assert.equal(chartResult.category, 'chart');
  assert.equal(chartResult.exactBase, true);
  assert.equal(chartResult.item.tradeBase, 'AbyssalPlain');
  const chartBody = buildQuery(
    chartResult.item,
    [],
    { game: 'poe1', category: chartResult.category, exactBase: chartResult.exactBase }
  );
  assert.equal(chartBody.query.type, 'AbyssalPlain');
  assert.equal(chartBody.query.filters.map_filters.filters.area_level.min, 80);
});

test('unknown item classes fail clearly instead of falling back to an unrelated search', async () => {
  const raw = `Item Class: Widgets
Rarity: Rare
Mystery Widget
--------
Item Level: 10
--------
{ Prefix Modifier "Test" — Life }
+50 to maximum Life`;
  const result = await preview(raw);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'unsupported-class');
  assert.match(result.message, /Widgets/);
  assert.ok(result.filters.length >= 1, 'parsed filters are preserved for the card');
});

test('currency/bulk routing covers PoE2 Vault Keys/Idols/Omens/Runes/Augments and PoE1 class-based currencies', () => {
  for (const itemClass of ['Vault Keys', 'Idols', 'Omen', 'Runes', 'Augment', 'Soul Cores', 'Map Fragments', 'Misc Map Items']) {
    assert.equal(
      shouldPriceAsCurrency({ itemClass, rarity: 'normal' }, 'poe2'),
      true,
      itemClass
    );
  }
  assert.equal(shouldPriceAsCurrency({ itemClass: 'Tablet', rarity: 'normal' }, 'poe2'), false);
  assert.equal(shouldPriceAsCurrency({ itemClass: 'Expedition Logbook', rarity: 'normal' }, 'poe2'), false);
  // PoE1 currency classes can print Rarity: Normal; route them by class.
  for (const itemClass of ['Cursed Ducat', 'Embers of the Allflame', 'Delve Socketable Currency', 'Incubators']) {
    assert.equal(
      shouldPriceAsCurrency({ itemClass, rarity: 'normal' }, 'poe1'),
      true,
      itemClass
    );
  }
  // Legacy/untradeable classes must NOT claim a currency route or category.
  for (const itemClass of ['Gold', 'Metamorph Samples', 'Vault Keys']) {
    assert.equal(shouldPriceAsCurrency({ itemClass, rarity: 'normal' }, 'poe1'), false, itemClass);
    assert.equal(categoryFor(itemClass, null, 'poe1'), null, itemClass);
    assert.equal(isEndgameClass(itemClass, 'poe1'), false, itemClass);
  }
});

test('Delirium Tablet fixture: pinned base + uses filter produced 5,056 listings', () => {
  const fixture = JSON.parse(read('test/fixtures/price-result-delirium-tablet.json'));
  assert.equal(fixture.ok, true);
  assert.equal(fixture.category, 'map.tablet');
  assert.equal(fixture.exactBase, true);
  assert.deepEqual(fixture.unmatched, []);
  assert.equal(fixture.total, 5056);
  assert.equal(fixture.listings.length, 10);
  assert.equal(fixture.item.tabletUses, 10);
  const uses = fixture.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_uses_remaining');
  assert.ok(uses);
  assert.equal(uses.enabled, true);
  assert.equal(uses.min, 10);
  assert.equal(fixture.queryBody.query.type, 'Delirium Tablet');
  assert.deepEqual(fixture.queryBody.query.stats[0].filters, [
    {
      id: 'pseudo.pseudo_number_of_uses_remaining',
      disabled: false,
      hide: false,
      value: { min: 10 }
    }
  ]);

  // Smoke + docs hooks.
  assert.match(read('src/main/main.js'), /priceTabletOk/);
  assert.match(read('src/main/trade/client.js'), /Uses remaining/);
  assert.match(read('src/main/ipc.js'), /price-result-delirium-tablet\.json/);
  assert.match(read('test/fixtures/price-result-delirium-tablet.json'), /Delirium Tablet/);
});
