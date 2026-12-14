import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { priceCheck, uniqueRelaxationGroups } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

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
  assert.equal(body.query.filters.misc_filters?.filters?.corrupted, undefined);
  assert.equal(body.query.filters.misc_filters?.filters?.twice_corrupted, undefined);
  assert.equal(body.query.filters.type_filters.filters.rarity.option, 'unique');
});

const cacheDir = path.join(process.env.APPDATA || '', 'Nyxih', 'cache');
const statsFile = path.join(cacheDir, 'trade-stats-poe1.json');
const dbFile = path.join(process.cwd(), 'data', 'poe1', 'db', 'nyxih-poe1.sqlite');
const canPreview = fs.existsSync(statsFile) && fs.existsSync(dbFile);

test(
  'unique price check marks every resolved mod, including numberless choice-pool lines',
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
    assert.ok(result.filters.every((filter) => filter.enabled), 'all six unique mods start enabled');
    const penetration = result.filters.find((filter) => filter.id === 'explicit.stat_1025863792');
    const burning = result.filters.find((filter) => filter.id === 'explicit.stat_1643688236');
    assert.ok(penetration, 'Elemental Resistances cannot be Penetrated is present');
    assert.ok(burning, 'Unaffected by Burning Ground is present');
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
    const corrupted = result.filters.filter((filter) => /^corrupted/i.test(String(filter.label || '')));
    assert.equal(corrupted.length, 2);
    assert.ok(corrupted.every((filter) => filter.enabled));
  }
);
