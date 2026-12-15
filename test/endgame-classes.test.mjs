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
  'Archnemesis Mods',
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
  'UncutSupportGem_OLD'
]);

const POE1_UNSUPPORTED = new Set([
  'Archnemesis Mods',
  'Atlas Upgrade Items',
  'GiftBox',
  'Hidden Items',
  'Incursion Items',
  'Instance Local Items',
  'Labyrinth Items',
  'Labyrinth Trinkets',
  'Microtransactions',
  'Pantheon Souls',
  'Pieces',
  'Quest Items',
  'RemovedItem',
  'Sentinels'
]);

const POE1_CURRENCY = new Set([
  'Stackable Currency',
  'Currency',
  'Divination Cards',
  'Map Fragments',
  'Misc Map Items',
  'Gold',
  'Delve Socketable Currency',
  'Incubators',
  'Cursed Ducat',
  'Embers of the Allflame',
  'Metamorph Samples',
  'Vault Keys'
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
  assert.equal(poe2.length - unsupportedPoe2.length, 69, 'PoE2 supported classes');
  assert.equal(poe1.length - unsupportedPoe1.length, 66, 'PoE1 supported classes');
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
    ['poe1', 'Sanctified Relics', 'sanctum.relic'],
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
    ['poe1', 'Memories', 'memoryline'],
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

test('unique tablets use the unique name, keep the base and uses, and expose unique modifiers', async () => {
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
  assert.equal(result.exactBase, true);
  assert.equal(result.category, null);
  assert.deepEqual(result.unmatched, []);
  assert.equal(result.item.tabletUses, 10);
  assert.equal(result.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_uses_remaining')?.enabled, true);
  const uniqueMod = result.filters.find((filter) => filter.id === 'explicit.stat_3962960008');
  assert.ok(uniqueMod);
  assert.equal(uniqueMod.enabled, true);
});

test('Waystones pin tier, tick every explicit mod, and send only tier + mods (no derived map_filters)', async () => {
  const result = await preview(WAYSTONE);
  assert.equal(result.ok, true);
  assert.equal(result.category, 'map.waystone');
  assert.equal(result.exactBase, true);
  assert.deepEqual(result.unmatched, []);
  assert.equal(result.item.mapTier, 16);
  assert.equal(result.item.mapRevives, 2);
  assert.equal(result.item.mapBonus.map_packsize, 25);
  const explicit = result.filters.filter((filter) => filter.id.startsWith('explicit.'));
  assert.equal(explicit.length, 1);
  assert.equal(explicit[0].enabled, true);
  const body = buildQuery(
    result.item,
    result.filters
      .filter((filter) => filter.enabled)
      .map((filter) => ({ id: filter.id, min: filter.min, max: filter.max })),
    { game: 'poe2', category: result.category, exactBase: result.exactBase }
  );
  assert.equal(body.query.type, 'Waystone (Tier 16)');
  assert.deepEqual(body.query.filters.map_filters.filters, {
    map_tier: { min: 16, max: 16 }
  });
  assert.deepEqual(
    body.query.stats[0].filters.map((filter) => filter.id),
    ['explicit.stat_3909654181']
  );
});

test('Logbook biome implicit is base identity (not unfilterable); explicit mods default-tick', async () => {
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
  assert.equal(implicit.min, 9);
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

test('PoE1 logbooks and blueprints are mapped, base-pinned, and default-tick their searchable mods', async () => {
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
  // PoE1 multi-area implicits stay available but unticked by default.
  assert.ok(logbook.filters.some((filter) => filter.label === 'implicit' && filter.enabled === false));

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

test('currency/bulk classes include PoE2 Vault Keys, Idols, Omens, Runes and Augments', () => {
  for (const itemClass of ['Vault Keys', 'Idols', 'Omen', 'Runes', 'Augment', 'Soul Cores', 'Map Fragments', 'Misc Map Items']) {
    assert.equal(
      shouldPriceAsCurrency({ itemClass, rarity: 'normal' }, 'poe2'),
      true,
      itemClass
    );
  }
  assert.equal(shouldPriceAsCurrency({ itemClass: 'Tablet', rarity: 'normal' }, 'poe2'), false);
  assert.equal(shouldPriceAsCurrency({ itemClass: 'Expedition Logbook', rarity: 'normal' }, 'poe2'), false);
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
