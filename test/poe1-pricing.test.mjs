import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const {
  priceCheck,
  uniqueRelaxationGroups,
  defaultCorruptedOnly,
  twiceCorruptedQueryFlag,
  twiceCorruptedForSpecs,
  buildGemQuery
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { buildClusterPlan } = require('../src/main/trade/cluster.js');

const ZANAS_TEXT = [
  'Item Class: Rings',
  'Rarity: Unique',
  "Zana's Ingenuity",
  'Prismatic Ring',
  '--------',
  'Requirements:',
  'Level: 64',
  '--------',
  'Item Level: 84',
  '--------',
  '+10% to all Elemental Resistances',
  '10% increased Attack Speed',
  '20% increased maximum Energy Shield',
  '+11% to all Elemental Resistances',
  'Elemental Resistances cannot be Penetrated',
  'Unaffected by Burning Ground'
].join('\n');

test('numberless unique modifiers survive unheaded PoE1 clipboard parsing', () => {
  const parsed = parseItem(ZANAS_TEXT);
  assert.equal(parsed.ok, true);
  const texts = parsed.item.mods.map((mod) => mod.text);
  assert.equal(texts.length, 6);
  assert.ok(texts.includes('Elemental Resistances cannot be Penetrated'));
  assert.ok(texts.includes('Unaffected by Burning Ground'));
  assert.equal(parsed.item.mods[0].type, 'implicit');
  assert.ok(parsed.item.mods.slice(1).every((mod) => mod.type === 'explicit'));
});

test('a twice-corrupted item keeps both corruption implicits implicit', () => {
  const text = fs.readFileSync(new URL('./fixtures/storm-prison.txt', import.meta.url), 'utf8');
  const parsed = parseItem(text);
  assert.equal(parsed.item.twiceCorrupted, true);
  assert.deepEqual(
    parsed.item.mods.filter((mod) => mod.type === 'implicit').map((mod) => mod.text),
    ['Adds 4 to 73 Lightning Damage', 'Damage Penetrates 10% Elemental Resistances']
  );
});

test('Twice Corrupted is only required when all corruption implicits are selected', () => {
  const item = {
    rarity: 'unique',
    name: 'Twyzel',
    baseType: 'Blasting Wand',
    tradeBase: 'Blasting Wand',
    corrupted: true,
    twiceCorrupted: true,
    game: 'poe1'
  };
  const one = [{ id: 'implicit.stat_3336890334', min: 38, max: null }];
  const oneBody = buildQuery(item, one, {
    game: 'poe1',
    corruptedOnly: true,
    twiceCorruptedOnly: false
  });
  assert.equal(oneBody.query.filters.misc_filters.filters.corrupted.option, 'true');
  assert.equal(oneBody.query.filters.misc_filters.filters.twice_corrupted, undefined);

  const both = [{ id: 'implicit.stat_3336890334', min: 38 }, { id: 'implicit.stat_2101383955', min: 10 }];
  const bothBody = buildQuery(item, both, {
    game: 'poe1',
    corruptedOnly: true,
    twiceCorruptedOnly: true
  });
  assert.equal(bothBody.query.filters.misc_filters.filters.twice_corrupted.option, 'true');
});

test('single-corrupted queries exclude twice-corrupted copies', () => {
  const item = {
    rarity: 'unique',
    name: 'Storm Prison',
    baseType: 'Spiraled Wand',
    tradeBase: 'Spiraled Wand',
    corrupted: true,
    twiceCorrupted: false,
    game: 'poe1'
  };
  const body = buildQuery(item, [{ id: 'implicit.stat_2101383955', min: null }], {
    game: 'poe1',
    corruptedOnly: true
  });
  assert.equal(body.query.filters.misc_filters.filters.corrupted.option, 'true');
  assert.equal(body.query.filters.misc_filters.filters.twice_corrupted.option, 'false');
});

test('corrupted market defaults follow item kind', () => {
  assert.equal(defaultCorruptedOnly({ rarity: 'unique', corrupted: true }), true);
  assert.equal(
    defaultCorruptedOnly({ rarity: 'unique', name: "Pale Sovereign's Demand", corrupted: true }),
    false,
    'Pale Sovereign Demand includes corrupted and uncorrupted copies with matching affinities'
  );
  assert.equal(defaultCorruptedOnly({ rarity: 'unique', twiceCorrupted: true }), true);
  assert.equal(defaultCorruptedOnly({ rarity: 'gem', corrupted: true }), true);
  assert.equal(defaultCorruptedOnly({ rarity: 'rare', corrupted: true }), false);
  assert.equal(defaultCorruptedOnly({ rarity: 'rare', twiceCorrupted: true }), false);
  assert.equal(defaultCorruptedOnly({ rarity: 'magic', corrupted: true }), false);
  assert.equal(defaultCorruptedOnly({ rarity: 'normal', corrupted: true }), false);
  assert.equal(defaultCorruptedOnly({ rarity: 'unique', corrupted: false }), false);
});

test('Twice Corrupted is only forced when every corruption implicit is ticked', () => {
  const item = { rarity: 'unique', twiceCorrupted: true };
  const groups = [{ id: 'corrupt-a' }, { id: 'corrupt-b' }];
  assert.equal(twiceCorruptedQueryFlag(item, groups, ['corrupt-a']), false);
  assert.equal(twiceCorruptedQueryFlag(item, groups, ['corrupt-a', 'corrupt-b']), true);
  assert.equal(twiceCorruptedQueryFlag(item, groups, []), false);
  assert.equal(twiceCorruptedQueryFlag({ rarity: 'unique', twiceCorrupted: false }, groups, ['corrupt-a', 'corrupt-b']), false);
});

test('Aegis Aurora corruption rows stay corrupt and a fallback without one does not force Twice Corrupted', () => {
  const raw = fs
    .readFileSync(new URL('./fixtures/poe1-aegis-aurora.txt', import.meta.url), 'utf8')
    .replace(/ \(implicit\)/g, '');
  const parsed = parseItem(raw);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.corrupted, true);
  assert.equal(parsed.item.twiceCorrupted, true);
  const implicits = parsed.item.mods.filter((mod) => mod.type === 'implicit');
  assert.deepEqual(
    implicits.map((mod) => mod.text),
    ['4% increased maximum Life', 'Glancing Blows']
  );
  assert.equal(implicits.length, 2, 'both corruption outcomes survive as implicits, not explicit mods');

  const corruptionGroups = [
    { id: 'implicit.stat_983749596' },
    { id: 'implicit.stat_4266776872' }
  ];
  // The fallback ladder can drop the numeric corruption roll (4% life).
  // When it does, Twice Corrupted must not stay forced while the UI still
  // shows both corruption implicits ticked.
  assert.equal(
    twiceCorruptedForSpecs(parsed.item, corruptionGroups, [{ id: 'implicit.stat_4266776872' }]),
    false
  );
  assert.equal(
    twiceCorruptedForSpecs(parsed.item, corruptionGroups, [
      { id: 'implicit.stat_983749596' },
      { id: 'implicit.stat_4266776872' }
    ]),
    true
  );
});

test('corrupted gems default to corrupted-only and rares default to any corruption state', () => {
  const corruptedGem = buildGemQuery(
    { baseType: 'Fireball', gemLevel: 20, corrupted: true },
    { corruptedOnly: defaultCorruptedOnly({ rarity: 'gem', corrupted: true }) }
  );
  assert.equal(corruptedGem.filters.misc_filters.filters.corrupted.option, 'true');
  const rareBody = buildQuery(
    { rarity: 'rare', baseType: 'Champion Kite Shield', tradeBase: 'Champion Kite Shield', itemClass: 'Shields', corrupted: true },
    [{ id: 'implicit.stat_4266776872', min: null }],
    { game: 'poe1', corruptedOnly: defaultCorruptedOnly({ rarity: 'rare', corrupted: true }) }
  );
  assert.equal(rareBody.query.filters?.misc_filters?.filters?.corrupted, undefined);
  assert.deepEqual(rareBody.query.stats[0].filters.map((filter) => filter.id), ['implicit.stat_4266776872']);
});

test('unique fallback keeps presence and stable rolls, dropping random choice-pool rolls', () => {
  const groups = [
    { id: 'implicit', text: '+#% all res', roll: 10, bounds: { min: 8, max: 10 }, choice: false, variable: true },
    { id: 'allres', text: '+#% all res', roll: 11, bounds: { min: -15, max: 15 }, choice: false, variable: true },
    { id: 'speed', text: '#% attack speed', roll: 10, bounds: { min: 5, max: 15 }, choice: true, variable: true },
    { id: 'es', text: '#% ES', roll: 20, bounds: null, choice: true, variable: false },
    { id: 'penetrate', text: 'Elemental Resistances cannot be Penetrated', roll: 0, bounds: null, presence: true, choice: true },
    { id: 'burning', text: 'Unaffected by Burning Ground', roll: 0, bounds: null, presence: true, choice: true }
  ];
  assert.deepEqual(
    uniqueRelaxationGroups(groups).map((list) => list.map((group) => group.id)),
    [
      ['implicit', 'allres', 'penetrate', 'burning'],
      ['penetrate', 'burning']
    ]
  );
  assert.deepEqual(
    uniqueRelaxationGroups(groups.slice(0, 4)).map((list) => list.map((group) => group.id)),
    [
      ['implicit', 'allres', 'speed', 'es'],
      ['implicit', 'allres']
    ]
  );
});

test("Zana's Ingenuity matrix metadata flags random pool rows as choices", () => {
  const { getEngine } = require('../src/main/data/matrix/engine.js');
  const engine = getEngine('poe1');
  const details = engine.uniqueDetails(1087);
  const byText = new Map();
  for (const row of details.rows) {
    if (!byText.has(row.text)) byText.set(row.text, row);
  }
  const penetrate = byText.get('Elemental Resistances cannot be Penetrated');
  const burning = byText.get('Unaffected by Burning Ground');
  const es = byText.get('20% increased maximum Energy Shield');
  const implicit = byText.get('+(8-10)% to all Elemental Resistances');
  assert.equal(penetrate?.choice, true);
  assert.equal(penetrate?.alwaysFixed, false);
  assert.equal(burning?.choice, true);
  assert.equal(es?.choice, true);
  assert.equal(es?.alwaysFixed, false);
  assert.equal(implicit?.choice, false);
  assert.equal(implicit?.variable, true);
});

test('Twyzel patch-history variants do not mark current modifiers as random choices', () => {
  const { getEngine } = require('../src/main/data/matrix/engine.js');
  const engine = getEngine('poe1');
  const twyzel = engine.searchUniques('Twyzel', 1)[0];
  const details = engine.uniqueDetails(twyzel.id);
  const current = details.rows.filter((row) => row.text.startsWith('(80-140)%'));
  assert.ok(current.length > 0);
  assert.ok(current.every((row) => row.choice === false));
  for (const text of [
    '(80-140)% increased Physical Damage',
    'Attacks fire (1-2) additional Projectile when in Off Hand',
    'Attacks have (40-60)% increased Area of Effect when in Main Hand'
  ]) {
    const row = details.rows.find((entry) => entry.text === text);
    assert.equal(row?.choice, false, `${text} is not a random pool roll`);
  }
  // Genuine random option pools remain classified as choices.
  const zana = engine.uniqueDetails(1087);
  assert.equal(
    zana.rows.find((row) => row.text === 'Elemental Resistances cannot be Penetrated')?.choice,
    true
  );
});

test("Zana's Ingenuity presence-only query sends both price-defining mods unvalued", () => {
  const parsed = parseItem(ZANAS_TEXT);
  const item = { ...parsed.item, tradeBase: parsed.item.baseType || 'Prismatic Ring' };
  const body = buildQuery(
    item,
    [{ id: 'explicit.stat_1025863792', min: null }, { id: 'explicit.stat_1643688236', min: null }],
    { game: 'poe1', corruptedOnly: false, nonCorruptedOnly: false }
  );
  assert.equal(body.query.name, "Zana's Ingenuity");
  assert.equal(body.query.type, 'Prismatic Ring');
  assert.equal(body.query.stats[0].filters.length, 2);
  assert.deepEqual(
    body.query.stats[0].filters.map((filter) => filter.id),
    ['explicit.stat_1025863792', 'explicit.stat_1643688236']
  );
  assert.ok(body.query.stats[0].filters.every((filter) => filter.value === undefined));
  assert.equal(body.query.filters.misc_filters?.filters?.corrupted?.option, 'false');
  assert.equal(body.query.filters.misc_filters?.filters?.twice_corrupted, undefined);
  assert.equal(body.query.filters.misc_filters?.filters?.fractured_item?.option, 'false');
  assert.equal(body.query.filters.type_filters.filters.rarity.option, 'unique');
});

test('unidentified items always search unidentified listings only', () => {
  // Unidentified unique jewel (Timeless Jewel): no name, type = base, identified=false.
  const timeless = parseItem(
    fs.readFileSync(new URL('./fixtures/timeless-unidentified-85.txt', import.meta.url), 'utf8')
  );
  assert.equal(timeless.item.unidentified, true);
  const timelessQuery = buildQuery(timeless.item, [], { game: 'poe1' });
  assert.equal(timelessQuery.query.name, undefined);
  assert.equal(timelessQuery.query.type, 'Timeless Jewel');
  assert.equal(timelessQuery.query.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(timelessQuery.query.filters.type_filters.filters.rarity.option, 'unique');

  // Unidentified rare jewel: category + rarity + identified=false.
  const jewel = parseItem(
    [
      'Item Class: Jewels',
      'Rarity: Rare',
      'Unidentified',
      'Cobalt Jewel',
      '--------',
      'Item Level: 84',
      '--------',
      'Unidentified'
    ].join('\n')
  );
  assert.equal(jewel.item.unidentified, true);
  const jewelQuery = buildQuery(jewel.item, [], { game: 'poe1', category: 'jewel' });
  assert.equal(jewelQuery.query.name, undefined);
  assert.equal(jewelQuery.query.type, 'Cobalt Jewel');
  assert.equal(jewelQuery.query.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(jewelQuery.query.filters.type_filters.filters.rarity.option, 'rare');
  assert.equal(jewelQuery.query.filters.type_filters.filters.category, undefined);

  // Unidentified gem and cluster jewel must also force identified=false.
  const gem = buildGemQuery(
    { baseType: 'Fireball', gemLevel: 20, corrupted: false, unidentified: true },
    { corruptedOnly: false }
  );
  assert.equal(gem.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(gem.filters.misc_filters.filters.corrupted.option, 'false');

  const cluster = buildClusterPlan(
    {
      itemClass: 'Jewels',
      baseType: 'Large Cluster Jewel',
      rarity: 'Rare',
      unidentified: true,
      raw: 'Item Class: Jewels\nRarity: Rare\nUnidentified\nLarge Cluster Jewel\n--------\nUnidentified'
    },
    { index: new Map() }
  );
  assert.equal(cluster.query.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(cluster.query.name, undefined);
});

test('unidentified uniques resolve their fixed unique name (or ask which one)', async () => {
  // PoE1: base with one unique candidate -> auto-use the unique name.
  const cospriText = [
    'Item Class: Body Armours',
    'Rarity: Unique',
    "Assassin's Garb",
    '--------',
    'Item Level: 84',
    '--------',
    'Unidentified'
  ].join('\n');
  const cospri = await priceCheck({
    itemText: cospriText,
    league: 'Standard',
    game: 'poe1',
    cacheDir,
    previewOnly: true
  });
  assert.equal(cospri.ok, true);
  assert.equal(cospri.needsUnique, undefined);
  assert.equal(cospri.item.unidentified, true);
  assert.equal(cospri.item.name, "Cospri's Will");
  assert.equal(cospri.item.uniqueNameKnown, true);
  assert.deepEqual(cospri.item.unidentifiedUniqueCandidates, ["Cospri's Will"]);
  const cospriQuery = buildQuery(cospri.item, [], { game: 'poe1' });
  assert.equal(cospriQuery.query.name, "Cospri's Will");
  assert.equal(cospriQuery.query.type, "Assassin's Garb");
  assert.equal(cospriQuery.query.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(cospriQuery.query.filters.type_filters.filters.rarity.option, 'unique');

  // PoE1: Timeless Jewel has several unique variants -> ask which one, no search yet.
  const timelessText = fs.readFileSync(
    new URL('./fixtures/timeless-unidentified-85.txt', import.meta.url),
    'utf8'
  );
  const timeless = await priceCheck({
    itemText: timelessText,
    league: 'Standard',
    game: 'poe1',
    cacheDir,
    previewOnly: true
  });
  assert.equal(timeless.ok, true);
  assert.equal(timeless.needsUnique, true);
  assert.equal(timeless.total, null);
  assert.ok(timeless.uniqueCandidates.includes('Glorious Vanity'));
  assert.ok(timeless.uniqueCandidates.includes('Brutal Restraint'));

  const chosen = await priceCheck({
    itemText: timelessText,
    league: 'Standard',
    game: 'poe1',
    cacheDir,
    previewOnly: true,
    uniqueName: 'Glorious Vanity'
  });
  assert.equal(chosen.ok, true);
  assert.equal(chosen.needsUnique, undefined);
  assert.equal(chosen.item.name, 'Glorious Vanity');
  const chosenQuery = buildQuery(chosen.item, [], { game: 'poe1' });
  assert.equal(chosenQuery.query.name, 'Glorious Vanity');
  assert.equal(chosenQuery.query.type, 'Timeless Jewel');
  assert.equal(chosenQuery.query.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(chosenQuery.query.filters.type_filters.filters.rarity.option, 'unique');

  // PoE2: base with one unique -> auto; Stellar Amulet has several -> ask.
  const moriorText = [
    'Item Class: Body Armours',
    'Rarity: Unique',
    'Grand Regalia',
    '--------',
    'Item Level: 80',
    '--------',
    'Unidentified'
  ].join('\n');
  const morior = await priceCheck({
    itemText: moriorText,
    league: 'Standard',
    game: 'poe2',
    cacheDir,
    previewOnly: true
  });
  assert.equal(morior.ok, true);
  assert.equal(morior.item.name, 'Morior Invictus');
  assert.equal(morior.item.uniqueNameKnown, true);
  const moriorQuery = buildQuery(morior.item, [], { game: 'poe2' });
  assert.equal(moriorQuery.query.name, 'Morior Invictus');
  assert.equal(moriorQuery.query.type, 'Grand Regalia');
  assert.equal(moriorQuery.query.filters.misc_filters.filters.identified.option, 'false');
  // EE2's PoE2 unique search identifies the item by unique name + base and
  // does not add a rarity filter.
  assert.equal(moriorQuery.query.filters.type_filters?.filters?.rarity, undefined);

  const stellarText = [
    'Item Class: Amulets',
    'Rarity: Unique',
    'Stellar Amulet',
    '--------',
    'Item Level: 80',
    '--------',
    'Unidentified'
  ].join('\n');
  const stellar = await priceCheck({
    itemText: stellarText,
    league: 'Standard',
    game: 'poe2',
    cacheDir,
    previewOnly: true
  });
  assert.equal(stellar.needsUnique, true);
  assert.ok(stellar.uniqueCandidates.includes('Astramentis'));
  assert.ok(stellar.uniqueCandidates.includes('Strugglescream'));
  const astra = await priceCheck({
    itemText: stellarText,
    league: 'Standard',
    game: 'poe2',
    cacheDir,
    previewOnly: true,
    uniqueName: 'Astramentis'
  });
  assert.equal(astra.needsUnique, undefined);
  assert.equal(astra.item.name, 'Astramentis');
  const astraQuery = buildQuery(astra.item, [], { game: 'poe2' });
  assert.equal(astraQuery.query.name, 'Astramentis');
  assert.equal(astraQuery.query.type, 'Stellar Amulet');
  assert.equal(astraQuery.query.filters.misc_filters.filters.identified.option, 'false');

  // If the clipboard already includes the unique name line, use it directly.
  const namedUnid = await priceCheck({
    itemText: [
      'Item Class: Amulets',
      'Rarity: Unique',
      'Astramentis',
      'Stellar Amulet',
      '--------',
      'Item Level: 80',
      '--------',
      'Unidentified'
    ].join('\n'),
    league: 'Standard',
    game: 'poe2',
    cacheDir,
    previewOnly: true
  });
  assert.equal(namedUnid.needsUnique, undefined);
  assert.equal(namedUnid.item.name, 'Astramentis');
  assert.equal(namedUnid.item.uniqueNameKnown, true);
});

const cacheDir = path.join(process.env.APPDATA || '', 'Nyxih', 'cache');
const statsFile = path.join(cacheDir, 'trade-stats-poe1.json');
const dbFile = path.join(process.cwd(), 'data', 'poe1', 'db', 'nyxih-poe1.sqlite');
const canPreview = fs.existsSync(statsFile) && fs.existsSync(dbFile);

test(
  'unique price check shows every resolved row and ticks all of them by default',
  { skip: canPreview ? false : 'requires the local trade-stat cache and PoE1 matrix DB' },
  async () => {
    const result = await priceCheck({
      itemText: ZANAS_TEXT,
      league: 'Standard',
      game: 'poe1',
      cacheDir,
      previewOnly: true
    });
    assert.equal(result.ok, true);
    assert.equal(result.item.name, "Zana's Ingenuity");
    assert.equal(result.filters.length, 6);
    assert.equal(result.filters.filter((filter) => filter.enabled).length, result.filters.length);
    assert.equal(
      result.filters.find((filter) => filter.implicit)?.enabled,
      true,
      'all-stats default keeps the non-corrupted unique base implicit visible and selected'
    );
    const penetration = result.filters.find((filter) => filter.id === 'explicit.stat_1025863792');
    const burning = result.filters.find((filter) => filter.id === 'explicit.stat_1643688236');
    assert.ok(penetration, 'Elemental Resistances cannot be Penetrated is present');
    assert.ok(burning, 'Unaffected by Burning Ground is present');
    assert.equal(penetration.enabled, true, 'non-fixed explicit row is enabled by the unique preset');
    assert.equal(burning.enabled, true, 'non-fixed explicit row is enabled by the unique preset');
    assert.equal(
      result.filters.find((filter) => filter.id === 'explicit.stat_2482852589').enabled,
      true,
      'fixedStats-listed maximum Energy Shield is visible and selected too'
    );
    assert.equal(
      result.filters.find((filter) => filter.id === 'explicit.stat_2901986750').enabled,
      true,
      'fixedStats-listed all-resistances is visible and selected too'
    );
    assert.equal(penetration.min, null);
    assert.equal(burning.min, null);
  }
);

test(
  'twice-corrupted unique marks and selects its corruption implicits',
  { skip: canPreview ? false : 'requires the local trade-stat cache and PoE1 matrix DB' },
  async () => {
    const text = fs.readFileSync(new URL('./fixtures/storm-prison.txt', import.meta.url), 'utf8');
    const result = await priceCheck({
      itemText: text,
      league: 'Standard',
      game: 'poe1',
      cacheDir,
      previewOnly: true
    });
    assert.equal(result.ok, true);
    assert.equal(result.item.twiceCorrupted, true);
    assert.equal(result.corruptedOnly, true, 'corrupted uniques default to corrupted-only');
    const corrupted = result.filters.filter((filter) => /^corrupted/i.test(String(filter.label || '')));
    assert.equal(corrupted.length, 2);
    assert.ok(corrupted.every((filter) => filter.enabled));
  }
);

const RARE_CORRUPT_SHIELD = [
  'Item Class: Shields',
  'Rarity: Rare',
  'Doom Wall',
  'Champion Kite Shield',
  '--------',
  'Chance to Block: 32%',
  'Armour: 500',
  '--------',
  'Requirements:',
  'Level: 68',
  'Str: 120',
  '--------',
  'Item Level: 84',
  '--------',
  'Glancing Blows',
  '--------',
  '+80 to maximum Life',
  '+30% to Fire Resistance',
  '+30% to Cold Resistance',
  '--------',
  'Corrupted'
].join('\n');

test('numberless corruption implicit survives unheaded parsing as an implicit', () => {
  const parsed = parseItem(RARE_CORRUPT_SHIELD);
  assert.equal(parsed.ok, true);
  const first = parsed.item.mods[0];
  assert.equal(first.text, 'Glancing Blows');
  assert.equal(first.type, 'implicit');
  assert.equal(parsed.item.corrupted, true);
});

test(
  'rare corrupted gear marks its corruption outcome without forcing corrupted-only',
  { skip: canPreview ? false : 'requires the local trade-stat cache and PoE1 matrix DB' },
  async () => {
    const result = await priceCheck({
      itemText: RARE_CORRUPT_SHIELD,
      league: 'Standard',
      game: 'poe1',
      cacheDir,
      previewOnly: true
    });
    assert.equal(result.ok, true);
    assert.equal(result.item.corrupted, true);
    assert.equal(result.corruptedOnly, false, 'rares are not forced into the corrupted market');
    const glancing = result.filters.find((filter) => filter.id === 'implicit.stat_4266776872');
    assert.ok(glancing, 'corruption implicit is resolved as a corrupt outcome');
    assert.match(String(glancing.label || ''), /^corrupted/i);
    assert.equal(glancing.enabled, true, 'corruption outcomes start ticked');

    const unchecked = await priceCheck({
      itemText: RARE_CORRUPT_SHIELD,
      league: 'Standard',
      game: 'poe1',
      cacheDir,
      previewOnly: true,
      enabledIds: []
    });
    const off = unchecked.filters.find((filter) => filter.id === 'implicit.stat_4266776872');
    assert.equal(off.enabled, false, 'the user can untick a corruption outcome');

    // A real base implicit on a corrupted rare (ambiguous Two-Toned Boots
    // variant) must stay implicit, not be mislabelled as a corruption outcome.
    const bootsText = fs.readFileSync(new URL('./fixtures/rare-boots.txt', import.meta.url), 'utf8');
    const boots = await priceCheck({
      itemText: bootsText,
      league: 'Standard',
      game: 'poe1',
      cacheDir,
      previewOnly: true
    });
    assert.equal(boots.item.corrupted, true);
    assert.equal(boots.corruptedOnly, false);
    const baseImplicit = boots.filters.find((filter) => filter.id === 'pseudo.pseudo_total_elemental_resistance');
    assert.ok(baseImplicit);
    assert.doesNotMatch(String(baseImplicit.label || ''), /^corrupted/i);
  }
);

test(
  'Aegis Aurora preview keeps both corruption outcomes in the Corrupted implicit section',
  { skip: !canPreview },
  async () => {
    const raw = fs
      .readFileSync(new URL('./fixtures/poe1-aegis-aurora.txt', import.meta.url), 'utf8')
      .replace(/ \(implicit\)/g, '');
    const result = await priceCheck({
      itemText: raw,
      league: 'Standard',
      game: 'poe1',
      cacheDir,
      previewOnly: true
    });
    assert.equal(result.ok, true);
    assert.equal(result.item.twiceCorrupted, true);
    const corrupted = result.filters.filter((filter) => /^corrupted/i.test(String(filter.label || '')));
    assert.deepEqual(
      corrupted.map((filter) => filter.id).sort(),
      ['implicit.stat_4266776872', 'implicit.stat_983749596']
    );
    assert.ok(corrupted.every((filter) => filter.enabled), 'corruption outcomes start ticked');
  }
);

test('Twyzel added Physical Damage uses its local trade stat, not the global matrix twin', async () => {
  const raw = fs.readFileSync(
    new URL('./fixtures/twyzel-physical.txt', import.meta.url),
    'utf8'
  );
  const result = await priceCheck({
    itemText: raw,
    league: 'Standard',
    game: 'poe1',
    cacheDir,
    previewOnly: true
  });
  assert.equal(result.ok, true);
  const added = result.filters.find((filter) => filter.id === 'explicit.stat_1940865751');
  assert.ok(added, 'the local adds-physical stat is the filter');
  assert.equal(added.min, 11, '7-15 averages to 11');
  assert.equal(added.enabled, true);
  assert.equal(
    result.filters.some((filter) => filter.id === 'explicit.stat_960081730'),
    false,
    'the global adds-physical stat is not sent'
  );
  const body = buildQuery(
    result.item,
    [],
    { game: 'poe1', category: result.category, exactBase: result.exactBase }
  );
  assert.equal(body.query.name, 'Twyzel');
});
