import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { render as renderPrice, itemDisplayTitle } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const {
  priceCheckWithRarities,
  mergeRarityResults,
  normalizeRarityOption,
  normalizeRaritySelection
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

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

const renderCtx = (trade, overrides = {}) => ({
  state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
  compact: true,
  openListings: new Set(),
  tradeStatus: 'idle',
  fetchingPrices: false,
  mins: { 'misc.ilvl': 75, 'misc.quality': 22 },
  mode: 'base',
  exactBase: true,
  socketEnabled: false,
  trade,
  ...overrides
});

test('rarity overrides win over legacy defaults and explicit any removes the rarity filter', () => {
  const exceptional = {
    rarity: 'normal',
    itemClass: 'Body Armours',
    baseType: 'Exceptional Knight Armour',
    tradeBase: 'Knight Armour',
    mods: [],
    unidentified: false,
    game: 'poe2'
  };
  const fallback = buildQuery(exceptional, [], {
    category: 'armour.chest',
    exactBase: true,
    game: 'poe2'
  });
  assert.equal(fallback.query.filters.type_filters.filters.rarity.option, 'normal');

  const overridden = buildQuery(exceptional, [], {
    category: 'armour.chest',
    exactBase: true,
    game: 'poe2',
    rarityOverride: 'rare'
  });
  assert.equal(overridden.query.filters.type_filters.filters.rarity.option, 'rare');

  const exceptionalAny = buildQuery(exceptional, [], {
    exactBase: true,
    game: 'poe2',
    rarityOverride: 'any'
  });
  assert.equal(exceptionalAny.query.filters?.type_filters?.filters?.rarity, undefined);

  const unidentified = { ...exceptional, unidentified: true };
  const unidentifiedOverride = buildQuery(unidentified, [], {
    category: 'armour.chest',
    game: 'poe2',
    rarityOverride: 'magic'
  });
  assert.equal(unidentifiedOverride.query.filters.type_filters.filters.rarity.option, 'magic');
  assert.equal(
    unidentifiedOverride.query.filters.misc_filters?.filters?.identified,
    undefined,
    'PoE2 does not add identified=false for an unidentified non-unique item'
  );

  const unidentifiedAny = buildQuery({ ...unidentified, rarity: 'rare' }, [], {
    category: 'armour.chest',
    game: 'poe2',
    rarityOverride: 'any'
  });
  assert.equal(unidentifiedAny.query.filters?.type_filters?.filters?.rarity, undefined);
  assert.equal(unidentifiedAny.query.filters?.misc_filters?.filters?.identified, undefined);

  const unidentifiedUnique = buildQuery(
    { ...exceptional, rarity: 'unique', unidentified: true },
    [],
    { category: 'armour.chest', game: 'poe2', rarityOverride: 'any' }
  );
  assert.equal(
    unidentifiedUnique.query.filters.misc_filters.filters.identified.option,
    'false',
    'unidentified uniques keep the identified=false gate on PoE2'
  );

  const nonunique = buildQuery({ ...exceptional, rarity: 'rare' }, [], {
    category: 'armour.chest',
    game: 'poe2',
    rarityOverride: 'nonunique'
  });
  assert.equal(nonunique.query.filters.type_filters.filters.rarity.option, 'nonunique');

  const maxOnly = buildQuery(
    { ...exceptional, rarity: 'rare' },
    [{ id: 'misc.ilvl', min: null, max: 70 }],
    { category: 'armour.chest', game: 'poe2' }
  );
  assert.deepEqual(maxOnly.query.filters.type_filters.filters.ilvl, { max: 70 });
});

test('rarity selections normalize and display titles use the current item label', () => {
  assert.deepEqual(
    normalizeRaritySelection(['rare', 'normal', 'rare', 'bogus', 'magic']),
    ['normal', 'magic', 'rare']
  );
  assert.equal(normalizeRaritySelection([]), null);
  assert.equal(normalizeRaritySelection(null), null);
  assert.equal(normalizeRarityOption('any'), 'any');
  assert.equal(itemDisplayTitle({ rarity: 'rare', name: 'Doom Pace', baseType: 'Two-Toned Boots' }), 'Two-Toned Boots');
  assert.equal(itemDisplayTitle({ rarity: 'unique', name: 'Enfolding Dawn', baseType: 'Pilgrim Vestments' }), 'Enfolding Dawn');
  assert.equal(itemDisplayTitle(null), '');
});

test('two selected rarities still merge at the API layer', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-rarity-filter-'));
  try {
    fs.writeFileSync(
      path.join(cacheDir, 'trade-stats-poe2.json'),
      JSON.stringify({ fetchedAt: Date.now(), groups: [] }),
      'utf8'
    );
    const preview = await priceCheckWithRarities({
      itemText: exceptionalArmour,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir,
      previewOnly: true,
      exactBase: true,
      rarities: ['normal', 'magic']
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.rarityFilterable, true);
    assert.equal(preview.maxIlvlFilterable, true);
    assert.equal(preview.rarityUnion, true);
    assert.deepEqual(preview.raritySelection, ['normal', 'magic']);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('the item rarity has a custom checkbox, max ilvl starts unchecked, and any is the unchecked state', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-rarity-default-'));
  try {
    fs.writeFileSync(
      path.join(cacheDir, 'trade-stats-poe2.json'),
      JSON.stringify({ fetchedAt: Date.now(), groups: [] }),
      'utf8'
    );
    const preview = await priceCheckWithRarities({
      itemText: exceptionalArmour,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir,
      previewOnly: true,
      exactBase: true
    });
    assert.equal(preview.rarityFilterable, true);
    assert.equal(preview.maxIlvlFilterable, true);
    assert.equal(preview.rarityUnion, undefined);

    const defaultHtml = renderPrice(renderCtx(preview));
    assert.match(defaultHtml, /class="inline-ilvl inline-rarity /);
    assert.match(defaultHtml, /class="socket-check" data-action="rarity-filter" aria-pressed="true"/);
    assert.match(defaultHtml, /data-action="rarity-filter"[^>]*>[\s\S]*?<span>Normal<\/span>/);
    assert.match(defaultHtml, /class="socket-check" data-action="max-ilvl-filter" aria-pressed="false"/);
    assert.match(defaultHtml, /value="75" data-max="misc\.ilvl"[^>]*disabled/);
    assert.doesNotMatch(defaultHtml, /data-rarity=/);
    assert.doesNotMatch(defaultHtml, /rarity-filter-row|rarity-option/);
    assert.doesNotMatch(defaultHtml, /class="item-title /);

    const anyHtml = renderPrice(renderCtx(preview, { rarities: [] }));
    assert.match(anyHtml, /class="socket-check" data-action="rarity-filter" aria-pressed="false"/);
    assert.match(anyHtml, /data-action="rarity-filter"[^>]*>[\s\S]*?<span>Normal<\/span>/);

    const maxHtml = renderPrice(renderCtx(preview, { maxs: { 'misc.ilvl': 70 } }));
    assert.match(maxHtml, /class="socket-check" data-action="max-ilvl-filter" aria-pressed="true"/);
    assert.match(maxHtml, /value="70" data-max="misc\.ilvl"(?![^>]*disabled)/);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('unique, gem and currency rarities are plain labels without a rarity checkbox', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-rarity-plain-'));
  try {
    fs.writeFileSync(
      path.join(cacheDir, 'trade-stats-poe2.json'),
      JSON.stringify({ fetchedAt: Date.now(), groups: [] }),
      'utf8'
    );
    const preview = await priceCheckWithRarities({
      itemText: exceptionalArmour,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir,
      previewOnly: true,
      exactBase: true
    });

    const uniquePreview = {
      ...preview,
      rarityFilterable: false,
      item: {
        ...preview.item,
        rarity: 'unique',
        name: 'Enfolding Dawn',
        baseType: 'Pilgrim Vestments',
        typeLine: 'Pilgrim Vestments',
        exceptional: false
      }
    };
    const uniqueHtml = renderPrice(renderCtx(uniquePreview, { mode: 'stats', exactBase: false }));
    assert.match(uniqueHtml, /class="inline-ilvl inline-rarity-plain"><span>Unique<\/span>/);
    assert.doesNotMatch(uniqueHtml, /data-action="rarity-filter"/);
    assert.match(uniqueHtml, /data-action="max-ilvl-filter"/);

    const gemPreview = {
      ...preview,
      rarityFilterable: false,
      maxIlvlFilterable: false,
      item: { ...preview.item, rarity: 'gem', name: '', baseType: 'Fireball', exceptional: false }
    };
    const gemHtml = renderPrice(renderCtx(gemPreview, { mode: 'stats', exactBase: false }));
    assert.match(gemHtml, /class="inline-ilvl inline-rarity-plain"><span>Gem<\/span>/);
    assert.doesNotMatch(gemHtml, /data-action="rarity-filter"/);
    assert.doesNotMatch(gemHtml, /data-action="max-ilvl-filter"/);

    const astrolabe = JSON.parse(
      fs.readFileSync(new URL('./fixtures/price-result-runic-astrolabe.json', import.meta.url), 'utf8')
    );
    const currencyHtml = renderPrice(renderCtx(astrolabe, { mins: {}, mode: 'stats', exactBase: false }));
    assert.match(currencyHtml, /class="currency-rarity"><span class="inline-ilvl inline-rarity-plain"><span>Currency<\/span>/);
    assert.doesNotMatch(currencyHtml, /currency-name/);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('the price window header uses the item name and the rarity control replaces the card title', () => {
  const html = fs.readFileSync(new URL('../src/renderer/price.html', import.meta.url), 'utf8');
  assert.match(html, /id="price-item-name"/);
  assert.doesNotMatch(html, /<span class="eyebrow">Price check<\/span>/);
  const windowSource = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  assert.match(windowSource, /itemDisplayTitle/);
  assert.match(windowSource, /getElementById\('price-item-name'\)/);
  assert.match(windowSource, /function updateTopItemName\(\)/);
  assert.match(windowSource, /function toggleRarityFilter\(\)[\s\S]*?searchNow\(\)/);
  const viewSource = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.doesNotMatch(viewSource, /rarityFilterHtml|data-rarity=|rarityFilterRow/);
  const clientSource = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  assert.match(
    clientSource,
    /Number\.isFinite\(mins\['misc\.ilvl'\]\) \|\| Number\.isFinite\(maxs\['misc\.ilvl'\]\)/
  );
});

test('merged rarity results sum totals, keep the limit and clear unsupported shortcuts', async () => {
  const item = {
    rarity: 'rare',
    baseType: 'Knight Armour',
    name: 'Test',
    itemClass: 'Body Armours',
    game: 'poe2'
  };
  const listing = (id, rarity, account) => ({
    id,
    rarity,
    baseType: 'Knight Armour',
    name: '',
    account,
    price: { amount: 1, currency: 'chaos' }
  });
  const first = {
    ok: true,
    item,
    league: 'Conquerors of Wraeclast',
    listingLimit: 20,
    total: 2,
    rarityFilterable: true,
    listings: [listing('n1', 'normal', 'one'), listing('n2', 'normal', 'two')],
    icon: 'normal-icon',
    url: 'https://example.test/normal',
    queryBody: { normal: true }
  };
  const second = {
    ok: true,
    item,
    league: 'Conquerors of Wraeclast',
    listingLimit: 20,
    total: 1,
    rarityFilterable: true,
    listings: [listing('m1', 'magic', 'three')],
    icon: 'magic-icon',
    url: 'https://example.test/magic',
    queryBody: { magic: true }
  };
  const merged = await mergeRarityResults([first, second], { game: 'poe2' }, ['normal', 'magic']);
  assert.equal(merged.total, 3);
  assert.equal(merged.listings.length, 3);
  assert.equal(merged.rarityUnion, true);
  assert.deepEqual(merged.raritySelection, ['normal', 'magic']);
  assert.equal(merged.url, '');
  assert.equal(merged.queryBody, null);
  assert.equal(merged.listingLimit, 20);
  assert.ok(merged.priceSummary);
});

test('explicit any preview stays an ordinary preview', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-rarity-any-'));
  try {
    fs.writeFileSync(
      path.join(cacheDir, 'trade-stats-poe2.json'),
      JSON.stringify({ fetchedAt: Date.now(), groups: [] }),
      'utf8'
    );
    const preview = await priceCheckWithRarities({
      itemText: exceptionalArmour,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir,
      previewOnly: true,
      exactBase: true,
      rarities: []
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.rarityFilterable, true);
    assert.equal(preview.rarityUnion, undefined);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('rarity controls keep fixed columns and the subtitle has no dot separators', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-rarity-layout-'));
  try {
    fs.writeFileSync(
      path.join(cacheDir, 'trade-stats-poe2.json'),
      JSON.stringify({ fetchedAt: Date.now(), groups: [] }),
      'utf8'
    );
    const preview = await priceCheckWithRarities({
      itemText: exceptionalArmour,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir,
      previewOnly: true,
      exactBase: true
    });
    const html = renderPrice(renderCtx(preview));
    const views = fs.readFileSync(new URL('../src/renderer/styles/views.css', import.meta.url), 'utf8');

    // The fixed grid slot keeps max ilvl in one place for checklist and plain
    // rarity labels; the pseudo-element replaces a missing checkbox.
    assert.match(
      views,
      /\.item-title-line\.item-rarity-line\s*\{[\s\S]*?display:\s*grid;[\s\S]*?grid-template-columns:\s*70px max-content;/
    );
    assert.match(
      views,
      /\.item-title-line\.item-rarity-line > \.inline-rarity-plain::before\s*\{[\s\S]*?width:\s*14px;/
    );
    assert.match(
      views,
      /\.item-subtitle\s*\{[\s\S]*?display:\s*flex;[\s\S]*?gap:\s*10px;/
    );
    assert.match(
      views,
      /\.item-subtitle-part\.item-subtitle-ilvl\s*\{[\s\S]*?flex:\s*0 0 70px;/
    );

    // Every control is a flex slot; the ilvl slot mirrors the rarity column so
    // max ilvl and sockets start at the same second column. No dot separators.
    const subtitle = html.match(/<div class="muted small item-subtitle">([\s\S]*?)<\/div>/)?.[1] || '';
    assert.doesNotMatch(subtitle, /·/);
    assert.match(subtitle, /class="item-subtitle-part item-subtitle-ilvl"/);
    assert.match(subtitle, /class="item-subtitle-part item-subtitle-socket"/);
    assert.match(subtitle, /class="item-subtitle-part item-subtitle-quality"/);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
