import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { render as renderPrice, itemDisplayTitle } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const {
  priceCheck,
  priceCheckWithRarities,
  queryablePropertyRows,
  mergeRarityResults,
  normalizeRarityOption,
  normalizeRaritySelection
} = require('../src/main/trade/client.js');

const magicHybridHelmet = `Item Class: Helmets
Rarity: Magic
Maestro's Faridun Mask of Tzteosh
--------
Evasion Rating: 239 (augmented)
Energy Shield: 73 (augmented)
--------
Requires: Level 70 (unmet), 54 Dex, 54 (unmet) Int
--------
Item Level: 83
--------
{ Prefix Modifier "Maestro's" (Tier: 1) — Life, Evasion, Energy Shield }
40(39-42)% increased Evasion and Energy Shield
--------
{ Suffix Modifier "of Tzteosh" (Tier: 1) — Elemental, Fire, Resistance }
+42(41-45)% to Fire Resistance
--------
{ Prefix Modifier "Maestro's" (Tier: 1) — Life, Evasion, Energy Shield }
+45(42-49) to maximum Life`;

test('Magic hybrid helmet keeps Magic rarity and enables the hybrid Evasion/Energy Shield stat', async () => {
  const preview = await priceCheck({ itemText: magicHybridHelmet, game: 'poe2', league: 'Standard', previewOnly: true, rarityOverride: 'magic' });
  assert.equal(preview.ok, true);
  assert.equal(preview.item.rarity, 'magic');
  assert.equal(preview.raritySelection, 'magic');
  const hybrid = preview.filters.find((filter) => filter.id === 'explicit.stat_1999113824');
  assert.ok(hybrid, 'hybrid explicit stat is present in the price filters');
  assert.equal(hybrid.enabled, true, 'hybrid explicit is ticked by default instead of life alone');
  assert.equal(hybrid.min, 40, 'minimum uses the printed roll');
  assert.equal(preview.filters.find((filter) => filter.id === 'pseudo.pseudo_total_life').enabled, true);
  assert.equal(preview.filters.find((filter) => filter.id === 'pseudo.pseudo_total_elemental_resistance').enabled, true);
  assert.deepEqual(preview.item.affixes, {
    prefixes: 1, suffixes: 1, maxPrefixes: 1, maxSuffixes: 1, emptyPrefixes: 0, emptySuffixes: 0
  });
  const openPrefix = preview.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_empty_prefix_mods');
  const openSuffix = preview.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_empty_suffix_mods');
  assert.equal(openPrefix.footer, true);
  assert.equal(openPrefix.roll, 0);
  assert.equal(openPrefix.enabled, true, 'Magic auto-ticks both open-slot boxes even when the count is zero');
  assert.equal(openPrefix.rollText, '0');
  assert.equal(openSuffix.footer, true);
  assert.equal(openSuffix.roll, 0);
  assert.equal(openSuffix.enabled, true, 'Magic auto-ticks both open-slot boxes even when the count is zero');
  assert.equal(openSuffix.rollText, '0');
  assert.equal(queryablePropertyRows([openPrefix]).length, 0, 'checked zero-count slots stay informational and are not sent as min 0');
  assert.equal(queryablePropertyRows([{ ...openPrefix, enabled: true, min: 1 }]).length, 1, 'a positive open-slot requirement is sent');
  assert.equal(queryablePropertyRows([{ ...openPrefix, enabled: true, min: 1 }]).length, 1, 'a positive open-slot requirement is sent');
  const initial = await priceCheckWithRarities({ itemText: magicHybridHelmet, game: 'poe2', league: 'Standard', previewOnly: true });
  assert.equal(initial.raritySelection, 'magic', 'first UI search without an explicit rarities array uses the ticked own rarity');
  const explicitlyAny = await priceCheckWithRarities({ itemText: magicHybridHelmet, game: 'poe2', league: 'Standard', previewOnly: true, rarities: [] });
  assert.equal(explicitlyAny.raritySelection, 'any', 'unticked rarity boxes mean any rarity');
  const query = buildQuery(preview.item, [], { category: preview.category, rarityOverride: 'magic' });
  assert.equal(query.query.filters.type_filters.filters.rarity.option, 'magic');
  const html = renderPrice(renderCtx(preview, { rarities: ['magic'], mode: 'stats', mins: {} }));
  assert.match(html, /Open Prefixes/);
  assert.match(html, /Open Suffixes/);
  assert.match(html, /Open Prefixes \(0\)/);
  assert.match(html, /Open Suffixes \(0\)/);
  assert.match(html, /data-filter="pseudo\.pseudo_number_of_empty_prefix_mods" aria-pressed="true"/);
  assert.match(html, /data-filter="pseudo\.pseudo_number_of_empty_suffix_mods" aria-pressed="true"/);

  // A Magic item with one actual free suffix auto-ticks that counter at 1.
  const sparseMagic = magicHybridHelmet.replace(/\n--------\n\{ Suffix Modifier[^\n]*\}\n\+42[^\n]*/, '');
  const sparse = await priceCheckWithRarities({ itemText: sparseMagic, game: 'poe2', league: 'Standard', previewOnly: true });
  const freePrefix = sparse.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_empty_prefix_mods');
  const freeSuffix = sparse.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_empty_suffix_mods');
  assert.equal(freePrefix.enabled, true, 'both Magic counters are ticked even when one is zero');
  assert.equal(freeSuffix.enabled, true);
  assert.equal(freeSuffix.min, 1);
  assert.equal(freeSuffix.rollText, '1');
  assert.equal(queryablePropertyRows([freeSuffix]).length, 1, 'the auto-ticked positive count is sent');
  assert.equal(queryablePropertyRows([freePrefix]).length, 0, 'the ticked zero counter is informational and omitted from the query');

  // The same stat is part of a hybrid modifier on rares; do not reduce it to
  // total Life there either. Two of three prefix/suffix slots remain open.
  const rare = await priceCheck({ itemText: magicHybridHelmet.replace('Rarity: Magic', 'Rarity: Rare'), game: 'poe2', league: 'Standard', previewOnly: true, rarityOverride: 'rare' });
  const rareHybrid = rare.filters.find((filter) => filter.id === 'explicit.stat_1999113824');
  assert.equal(rareHybrid?.enabled, true);
  assert.equal(rare.raritySelection, 'rare');
  assert.equal(rare.item.affixes.emptyPrefixes, 2);
  assert.equal(rare.item.affixes.emptySuffixes, 2);
  assert.equal(rare.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_empty_prefix_mods').roll, 2);
  assert.equal(rare.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_empty_prefix_mods').enabled, false);
  assert.equal(rare.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_empty_suffix_mods').enabled, false);
  const rareHtml = renderPrice(renderCtx(rare, { mode: 'stats', mins: {}, rarities: ['rare'] }));
  assert.match(rareHtml, /Open Prefixes \(2\)/);
  assert.match(rareHtml, /Open Suffixes \(2\)/);
  assert.match(rareHtml, /value="2"\s+data-min="pseudo\.pseudo_number_of_empty_prefix_mods"/);
  assert.match(rareHtml, /value="2"\s+data-min="pseudo\.pseudo_number_of_empty_suffix_mods"/);
  assert.equal((await priceCheckWithRarities({ itemText: magicHybridHelmet.replace('Rarity: Magic', 'Rarity: Rare'), game: 'poe2', league: 'Standard', previewOnly: true })).raritySelection, 'rare');

  // The actual game clipboard groups both hybrid stat lines under ONE header.
  const groupedHeader = await priceCheckWithRarities({
    itemText: `Item Class: Helmets
Rarity: Magic
Maestro's Faridun Mask of Tzteosh
--------
Evasion Rating: 239 (augmented)
Energy Shield: 73 (augmented)
--------
Requires: Level 70 (unmet), 54 Dex, 54 (unmet) Int
--------
Item Level: 83
--------
{ Prefix Modifier "Maestro's" (Tier: 1) — Life, Evasion, Energy Shield }
40(39-42)% increased Evasion and Energy Shield
+45(42-49) to maximum Life
{ Suffix Modifier "of Tzteosh" (Tier: 1) — Elemental, Fire, Resistance }
+42(41-45)% to Fire Resistance`,
    game: 'poe2', league: 'Standard', previewOnly: true
  });
  assert.equal(groupedHeader.item.affixes.prefixes, 1);
  assert.equal(groupedHeader.item.affixes.suffixes, 1);
  assert.equal(groupedHeader.item.affixes.emptyPrefixes, 0);
  assert.equal(groupedHeader.item.affixes.emptySuffixes, 0);
  assert.equal(groupedHeader.raritySelection, 'magic');
  for (const id of ['pseudo.pseudo_number_of_empty_prefix_mods', 'pseudo.pseudo_number_of_empty_suffix_mods']) {
    const row = groupedHeader.filters.find((filter) => filter.id === id);
    assert.equal(row.enabled, true, 'Magic auto-ticks both boxes');
    assert.equal(row.min, 0);
    assert.equal(row.rollText, '0');
  }
  assert.equal(queryablePropertyRows(groupedHeader.filters.filter((filter) => /empty_(?:prefix|suffix)_mods$/.test(filter.id))).length, 0, 'checked zero counters do not become restrictive min-0 trade stats');
});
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
