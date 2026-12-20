import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { render as renderPrice } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { parseItem, shouldPriceAsCurrency } = require('../src/main/trade/item-parser.js');
const { priceCheck, cleanBaseForLookup } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { categoryFor } = require('../src/main/trade/categories.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');

const exceptionalArmour = `Item Class: Body Armours
Rarity: Normal
Exceptional Knight Armour
--------
Quality: +22% (augmented)
Armour: 238 (augmented)
Evasion Rating: 215 (augmented)
--------
Requires: Level 45 (unmet), 41 Str, 41 Dex
--------
Sockets: S S 
--------
Item Level: 75
`;

const exceptionalSocketArmour = `Item Class: Body Armours
Rarity: Normal
Exceptional Knight Armour
--------
Quality: +20%
Armour: 234
Evasion Rating: 211
--------
Requires: Level 45, 41 Str, 41 Dex
--------
Sockets: S S S
--------
Item Level: 80
`;

test('Exceptional quality prefixes resolve to the real trade base and quality filter', async () => {
  const parsed = parseItem(exceptionalArmour, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  const item = parsed.item;
  assert.equal(item.itemClass, 'Body Armours');
  assert.equal(item.rarity, 'normal');
  assert.equal(item.baseType, 'Exceptional Knight Armour');
  assert.equal(item.quality, 22);
  assert.equal(item.sockets.length, 2);
  assert.equal(item.itemLevel, 75);
  assert.equal(item.defences.armour, 238);
  assert.equal(item.defences.evasion, 215);

  // Exceptional is a generated quality prefix, not a base type on the trade site.
  assert.equal(cleanBaseForLookup(item.baseType), 'Knight Armour');
  assert.equal(cleanBaseForLookup('Superior Knight Armour'), 'Knight Armour');
  assert.equal(cleanBaseForLookup('Runemastered Knight Armour'), 'Runemastered Knight Armour');
  assert.equal(categoryFor(item.itemClass, null, 'poe2'), 'armour.chest');
  const base = getEngine('poe2').base('Knight Armour');
  assert.ok(base);
  assert.equal(base.name, 'Knight Armour');

  const queryItem = {
    ...item,
    tradeBase: 'Knight Armour',
    exceptional: true,
    exceptionalQualityMin: 22
  };
  const body = buildQuery(queryItem, [], {
    category: 'armour.chest',
    exactBase: true,
    game: 'poe2'
  });
  assert.equal(body.query.type, 'Knight Armour');
  assert.equal(JSON.stringify(body.query).includes('Exceptional'), false);
  assert.equal(body.query.filters.type_filters.filters.rarity.option, 'normal');
  const qualityBody = buildQuery(queryItem, [{ id: 'misc.quality', min: 22 }], {
    category: 'armour.chest',
    exactBase: true,
    game: 'poe2'
  });
  assert.deepEqual(qualityBody.query.filters.type_filters.filters.quality, { min: 22 });
  assert.equal(qualityBody.query.filters.type_filters.filters.rarity.option, 'normal');

  // The real price pipeline must set tradeBase before preview/base-mode logic.
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-exceptional-'));
  try {
    fs.writeFileSync(
      path.join(cacheDir, 'trade-stats-poe2.json'),
      JSON.stringify({ fetchedAt: Date.now(), groups: [] }),
      'utf8'
    );
    const preview = await priceCheck({
      itemText: exceptionalArmour,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir,
      previewOnly: true,
      exactBase: true
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.item.baseType, 'Exceptional Knight Armour');
    assert.equal(preview.item.tradeBase, 'Knight Armour');
    assert.equal(preview.exactBase, true);
    assert.equal(preview.item.exceptional, true);
    assert.equal(preview.item.exceptionalQualityMin, 22);
    assert.equal(preview.item.exceptionalSocketMin, undefined);

    const html = renderPrice({
      state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
      compact: true,
      openListings: new Set(),
      tradeStatus: 'idle',
      fetchingPrices: false,
      mins: { 'misc.ilvl': 75, 'misc.quality': 22 },
      mode: 'base',
      exactBase: true,
      socketEnabled: false,
      trade: preview
    });
    assert.match(html, /Exact base only: Exceptional Knight Armour/);
    assert.match(html, /The trade type is Knight Armour/);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('currency names that genuinely begin with Exceptional still price as currency', () => {
  const parsed = parseItem(
    'Item Class: Stackable Currency\nRarity: Currency\nExceptional Verisium\n--------\nStack Size: 20\n',
    { game: 'poe2' }
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.baseType, 'Exceptional Verisium');
  assert.equal(shouldPriceAsCurrency(parsed.item, 'poe2'), true);
});

test('Exceptional extra-socket bases use the socket filter and Normal rarity', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-exceptional-socket-'));
  try {
    fs.writeFileSync(
      path.join(cacheDir, 'trade-stats-poe2.json'),
      JSON.stringify({ fetchedAt: Date.now(), groups: [] }),
      'utf8'
    );
    const preview = await priceCheck({
      itemText: exceptionalSocketArmour,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir,
      previewOnly: true,
      exactBase: true
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.item.exceptional, true);
    assert.equal(preview.item.exceptionalSocketMin, 3);
    assert.equal(preview.item.exceptionalQualityMin, undefined);

    const body = buildQuery(
      preview.item,
      [
        { id: 'misc.ilvl', min: 80 },
        { id: 'socket.count', min: 3 }
      ],
      { category: 'armour.chest', exactBase: true, game: 'poe2' }
    );
    assert.equal(body.query.type, 'Knight Armour');
    assert.equal(body.query.filters.type_filters.filters.rarity.option, 'normal');
    assert.equal(body.query.filters.equipment_filters.filters.total_augment_sockets.min, 3);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('Price Check base mode applies the exceptional filters before searching', () => {
  const priceWindow = fs.readFileSync(
    new URL('../src/renderer/js/price-window.js', import.meta.url),
    'utf8'
  );
  assert.match(priceWindow, /item\.exceptional === true && item\.rarity === 'normal'/);
  assert.match(priceWindow, /'misc\.quality': item\.exceptionalQualityMin/);
  assert.match(priceWindow, /'socket\.count': item\.exceptionalSocketMin/);
  assert.match(priceWindow, /ctx\.savedSocketEnabled = Boolean\(ctx\.socketEnabled\)/);
  assert.match(priceWindow, /ctx\.socketEnabled = Boolean\(ctx\.savedSocketEnabled\)/);
});
