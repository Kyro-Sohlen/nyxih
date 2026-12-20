import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { render as renderPrice } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const {
  priceCheckWithRarities,
  mergeRarityResults,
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

test('rarity overrides win over the legacy exceptional/unidentified defaults', () => {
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

  const unidentified = { ...exceptional, unidentified: true };
  const unidentifiedOverride = buildQuery(unidentified, [], {
    category: 'armour.chest',
    game: 'poe2',
    rarityOverride: 'magic'
  });
  assert.equal(unidentifiedOverride.query.filters.type_filters.filters.rarity.option, 'magic');
  assert.equal(unidentifiedOverride.query.filters.misc_filters.filters.identified.option, 'false');

  const nonunique = buildQuery({ ...exceptional, rarity: 'rare' }, [], {
    category: 'armour.chest',
    game: 'poe2',
    rarityOverride: 'nonunique'
  });
  assert.equal(nonunique.query.filters.type_filters.filters.rarity.option, 'nonunique');
});

test('rarity selections normalize to the three trade rarities', () => {
  assert.deepEqual(
    normalizeRaritySelection(['rare', 'normal', 'rare', 'bogus', 'magic']),
    ['normal', 'magic', 'rare']
  );
  assert.equal(normalizeRaritySelection([]), null);
  assert.equal(normalizeRaritySelection(null), null);
});

test('two selected rarities merge previews and render checked rarity boxes', async () => {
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
    assert.equal(preview.rarityUnion, true);
    assert.deepEqual(preview.raritySelection, ['normal', 'magic']);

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
      rarities: ['normal', 'magic'],
      trade: { ...preview, rarityUnion: true }
    });
    assert.match(html, /data-rarity="normal" checked/);
    assert.match(html, /data-rarity="magic" checked/);
    assert.doesNotMatch(html, /data-rarity="rare"[^>]*checked/);
    assert.match(html, /rarities merged/);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('rarity defaults to the item rarity when the window has no explicit selection', async () => {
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
    assert.equal(preview.rarityUnion, undefined);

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
    assert.match(html, /data-rarity="normal" checked/);
    assert.doesNotMatch(html, /data-rarity="magic"[^>]*checked/);
    assert.doesNotMatch(html, /data-rarity="rare"[^>]*checked/);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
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
