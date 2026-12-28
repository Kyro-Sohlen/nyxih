import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { render as renderPrice, listingActionPayload } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { buildQuery } = require('../src/main/trade/query.js');
const {
  priceCheck,
  listingSearchQuery,
  repairUniqueName,
  defaultFlaskQualityMins,
  unidentifiedUniqueCandidateCards
} = require('../src/main/trade/client.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');
const { parseItem } = require('../src/main/trade/item-parser.js');
const { norm } = require('../src/main/ocr/item-text.js');
const { buildItemText } = require('../src/main/ocr/item-text.js');
const { normalizeText } = require('../src/main/trade/stats.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

const flaskItem = {
  itemClass: 'Life Flasks',
  rarity: 'magic',
  name: '',
  baseType: 'Ultimate Life Flask',
  typeLine: 'Ultimate Life Flask',
  itemLevel: 79,
  quality: 14,
  sockets: [],
  mods: []
};

const tradeResult = {
  ok: true,
  game: 'poe2',
  league: 'Conquerors of Wraeclast',
  item: flaskItem,
  filters: [],
  unmatched: [],
  listings: [],
  total: null,
  canLoadMore: false,
  previewOnly: true
};

const priceCtx = {
  state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
  compact: true,
  openListings: new Set(),
  tradeStatus: 'idle',
  fetchingPrices: false,
  mins: {}
};

test('quality is sent under the correct trade filter group for each game', () => {
  const poe2 = buildQuery(flaskItem, [{ id: 'misc.quality', min: 14 }], { game: 'poe2' }).query;
  assert.deepEqual(poe2.filters.type_filters.filters.quality, { min: 14 });
  assert.equal(poe2.filters.misc_filters?.filters?.quality, undefined);

  const poe1Item = { ...flaskItem, baseType: 'Divine Life Flask', typeLine: 'Divine Life Flask' };
  const poe1 = buildQuery(poe1Item, [{ id: 'misc.quality', min: 20 }], { game: 'poe1' }).query;
  assert.deepEqual(poe1.filters.misc_filters.filters.quality, { min: 20 });
  assert.equal(poe1.filters.type_filters?.filters?.quality, undefined);
});

test('Price Check exposes a checkable quality filter for a 14% quality flask', () => {
  const off = renderPrice({ ...priceCtx, trade: tradeResult });
  assert.match(off, /data-action="quality-filter"/);
  assert.match(off, /data-min="misc\.quality"/);
  const offInput = off.match(/<input[^>]*data-min="misc\.quality"[^>]*>/)?.[0] || '';
  assert.match(offInput, /value="14"/);
  assert.match(offInput, /\bdisabled\b/);

  const on = renderPrice({
    ...priceCtx,
    mins: { 'misc.quality': 14 },
    trade: tradeResult
  });
  assert.match(on, /data-action="quality-filter" aria-pressed="true"/);
  const onInput = on.match(/<input[^>]*data-min="misc\.quality"[^>]*>/)?.[0] || '';
  assert.match(onInput, /value="14"/);
  assert.doesNotMatch(onInput, /\bdisabled\b/);

  // Gems already have their dedicated quality row; do not add a second one.
  const gem = renderPrice({
    ...priceCtx,
    trade: {
      ...tradeResult,
      item: { ...flaskItem, rarity: 'gem', baseType: 'Fireball', typeLine: 'Fireball', quality: 20 },
      gem: { quality: 20 }
    }
  });
  assert.doesNotMatch(gem, /data-action="quality-filter"/);
});

test('flask quality defaults enable only above 20 and respect explicit caller values', () => {
  assert.deepEqual(defaultFlaskQualityMins(flaskItem, {}), {});
  assert.deepEqual(defaultFlaskQualityMins({ ...flaskItem, quality: 20 }, {}), {});
  assert.deepEqual(defaultFlaskQualityMins({ ...flaskItem, quality: 21 }, {}), {
    'misc.quality': 21
  });
  assert.deepEqual(
    defaultFlaskQualityMins({ ...flaskItem, quality: 21 }, { 'misc.quality': 0 }),
    { 'misc.quality': 0 },
    'a caller decision (including disabled zero) wins'
  );
  assert.deepEqual(defaultFlaskQualityMins({ ...flaskItem, itemClass: 'Rings', quality: 21 }, {}), {});
  const windowSource = read('src/renderer/js/price-window.js');
  assert.ok(windowSource.includes("'misc.quality': qualityValue"));
  assert.ok(windowSource.includes('qualityValue > 20'));
});

test('non-flask quality defaults follow the reference rarity/category thresholds', () => {
  const armour = { itemClass: 'Body Armours', rarity: 'magic', quality: 22, game: 'poe2' };
  assert.deepEqual(defaultFlaskQualityMins(armour, {}), { 'misc.quality': 22 });
  assert.deepEqual(defaultFlaskQualityMins({ ...armour, rarity: 'rare' }, {}), {});
  assert.deepEqual(defaultFlaskQualityMins({ ...armour, itemClass: 'Rings' }, {}), {});
  assert.deepEqual(defaultFlaskQualityMins({ ...armour, quality: 20 }, {}), {});
  assert.deepEqual(
    defaultFlaskQualityMins({ itemClass: 'Charms', rarity: 'magic', quality: 10, game: 'poe2' }, {}),
    { 'misc.quality': 10 }
  );
  assert.deepEqual(
    defaultFlaskQualityMins({ itemClass: 'Charms', rarity: 'magic', quality: 9, game: 'poe2' }, {}),
    {}
  );
  assert.deepEqual(
    defaultFlaskQualityMins(armour, { 'misc.quality': 0 }),
    { 'misc.quality': 0 },
    'an explicit caller decision wins'
  );
});

test('apostrophe-dropped Pale Sovereign names are normalised and repaired', () => {
  assert.equal(norm('Pale Sovereigns Demand'), norm("Pale Sovereign's Demand"));
  assert.equal(norm('Pale Sovereign\u2019s Demand'), norm("Pale Sovereign's Demand"));

  const parsed = parseItem(
    'Item Class: Jewels\nRarity: Unique\nPale Sovereign\u2019s Demand\nDiamond\n--------\nItem Level: 85\n',
    { game: 'poe2' }
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.name, "Pale Sovereign's Demand");

  const repaired = { rarity: 'unique', name: 'Pale Sovereigns Demand', baseType: 'Diamond' };
  repairUniqueName(repaired, 'poe2', 'Diamond');
  assert.equal(repaired.name, "Pale Sovereign's Demand");
});

test('the PoE2 unique jewel list is mapped to Jewel bases and searchable', () => {
  const engine = getEngine('poe2');
  const names = [
    'Against the Darkness',
    'Controlled Metamorphosis',
    'Flesh Crucible',
    'From Nothing',
    'Grand Spectrum',
    'Heart of the Well',
    'Heroic Tragedy',
    'Megalomaniac',
    "Pale Sovereign's Demand",
    'Prism of Belief',
    'Split Personality',
    'The Adorned',
    'Undying Hate',
    'Voices'
  ];
  for (const name of names) {
    const hits = engine.searchUniques(name, 30);
    assert.ok(
      hits.some((hit) => hit.name === name && /jewel/i.test(hit.class)),
      `${name} should resolve to a Jewel base`
    );
  }
  assert.ok(
    engine.searchUniques('Pale Sovereigns Demand', 30).some((hit) => hit.name === "Pale Sovereign's Demand"),
    'manual search should ignore a missing apostrophe'
  );
});

test('unidentified Diamond choices carry distinct bundled artwork and their base name', () => {
  const candidates = getEngine('poe2').unidentifiedUniqueCandidates('Diamond');
  assert.deepEqual(
    candidates.map((candidate) => candidate.name),
    [
      'Controlled Metamorphosis',
      'Flesh Crucible',
      'From Nothing',
      'Heart of the Well',
      'Megalomaniac',
      "Pale Sovereign's Demand",
      'Prism of Belief',
      'The Adorned'
    ]
  );
  const cards = unidentifiedUniqueCandidateCards(candidates, 'poe2');
  assert.equal(cards.length, 8);
  for (const card of cards) {
    assert.equal(card.base, 'Diamond');
    assert.match(card.icon, /^nyxih-icon:\/\/base\/[a-z0-9-]+\.png$/);
    const file = decodeURIComponent(card.icon.slice('nyxih-icon://base/'.length));
    assert.equal(
      fs.existsSync(new URL(`../data/poe2/base-icons/${file}`, import.meta.url)),
      true,
      `${card.name} should have a bundled local image`
    );
  }
  assert.equal(new Set(cards.map((card) => card.icon)).size, 8, 'each possible unique needs its own art');
  assert.equal(
    cards.find((card) => card.name === "Pale Sovereign's Demand").icon,
    'nyxih-icon://base/pale-sovereigns-demand.png'
  );
});

test('pricing an unidentified Diamond returns the eight illustrated chooser cards', async () => {
  const result = await priceCheck({
    itemText: [
      'Item Class: Jewels',
      'Rarity: Unique',
      'Diamond',
      '--------',
      'Item Level: 81',
      '--------',
      'Unidentified',
      '--------',
      'Corrupted'
    ].join('\n'),
    league: 'Standard',
    game: 'poe2'
  });
  assert.equal(result.ok, true);
  assert.equal(result.needsUnique, true);
  assert.equal(result.uniqueCandidates.length, 8);
  assert.equal(result.uniqueCandidateCards.length, 8);
  assert.equal(result.uniqueCandidateCards[0].name, 'Controlled Metamorphosis');
  assert.equal(result.uniqueCandidateCards[0].base, 'Diamond');
  assert.match(result.uniqueCandidateCards[0].icon, /^nyxih-icon:\/\/base\/controlled-metamorphosis\.png$/);
  assert.equal(
    result.uniqueCandidateCards.find((card) => card.name === "Pale Sovereign's Demand").icon,
    'nyxih-icon://base/pale-sovereigns-demand.png'
  );
});

test('runtime-only PoE2 jewel uniques do not spend an extra live layout lookup', () => {
  const client = read('src/main/trade/client.js');
  assert.match(client, /RUNTIME_ONLY_POE2_UNIQUE_LAYOUTS/);
  assert.match(client, /"pale sovereign's demand"/);
  assert.match(client, /!RUNTIME_ONLY_POE2_UNIQUE_LAYOUTS\.has\(String\(item\.name/);
  assert.match(client, /mins\['misc\.quality'\]/);
});

test('OCR tooltip rebuild preserves Corrupted so corrupted uniques are priced as corrupted', () => {
  const uniquesByBase = new Map([['diamond', ["Pale Sovereign's Demand"]]]);
  const text = buildItemText(
    [
      'PALE SOVEREIGNS DEMAND',
      'DIAMOND',
      'ITEM LEVEL: 82',
      'GRANTS LESSER WASTING AFFINITY',
      'GRANTS MODERATE ROOT AFFINITY',
      'CORRUPTED'
    ],
    {
      bases: new Set(['Diamond']),
      uniques: new Set(["Pale Sovereign's Demand"]),
      uniquesByBase,
      forcedName: "Pale Sovereign's Demand"
    }
  );
  assert.match(text, /^Corrupted$/mi);
  const parsed = parseItem(text, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.name, "Pale Sovereign's Demand");
  assert.equal(parsed.item.corrupted, true);
});

test('PoE2 corrupted gem includes +1 level from corruption in its total gemLevel', () => {
  const raw = [
    'Item Class: Skill Gems',
    'Rarity: Gem',
    'Tame Beast',
    '--------',
    'Minion, Companion, Persistent, Duration',
    'Level: 21 (augmented)',
    '20 Levels from Gem (Max)',
    '+1 Level from Corruption (augmented)',
    'Quality: +20% (augmented)',
    'Cost: 104 Mana',
    '--------',
    'Requires: Level 90 (unmet), 157 (unmet) Dex',
    '--------',
    'Corrupted',
    '--------',
    'Note: ~b/o 8 divine'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.gemLevel, 21);
  assert.equal(parsed.item.gemLevelMax, true);
  assert.equal(parsed.item.gemLevelFromGem, 20);
  assert.equal(parsed.item.gemCorruptionLevelBonus, 1);
  assert.equal(parsed.item.corrupted, true);
  const clientSource = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  assert.match(clientSource, /corrupted: \{ option: corruptedOnly \|\| item\.corrupted \? 'true' : 'false' \}/);
  assert.match(clientSource, /max: Math\.max\(effectiveLevel, gemPotentialLevel\)/);
  assert.match(clientSource, /miscFilters\.quality = \{ min: effectiveQuality \}/);
  assert.match(clientSource, /miscFilters\.gem_sockets = \{ min: socketMinimum \}/);
  assert.match(clientSource, /gemLevelEnabled && Number\.isFinite\(effectiveLevel\)/);
  assert.match(clientSource, /gemQualityEnabled && Number\.isFinite\(effectiveQuality\)/);
  assert.match(clientSource, /gemSocketsEnabled\) \{/);
  assert.match(clientSource, /potentialLevel: gemPotentialLevel/);
});

test('From Nothing matches the official rolled passive-name stat with or without empty game parentheses', async () => {
  assert.equal(
    normalizeText('Passives in Radius of Necromantic Talisman() can be Allocated without being connected to your tree'),
    normalizeText('Passives in Radius of Necromantic Talisman can be Allocated without being connected to your tree')
  );
  assert.equal(normalizeText('Some stat ( ) here'), normalizeText('Some stat here'));

  const cacheDir = path.join(process.cwd(), '.smoke', 'cache');
  const cacheFile = path.join(cacheDir, 'trade-stats-poe2.json');
  if (!fs.existsSync(cacheFile)) return;
  const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  const variants = [];
  for (const group of cached.groups) {
    if (group.id !== 'explicit') continue;
    for (const entry of group.entries || []) {
      if (
        /^explicit\.stat_2422708892\|/.test(entry.id) &&
        /^Passives in Radius of .+\nwithout being connected to your tree$/.test(entry.text)
      ) {
        variants.push({
          name: entry.text.split('\n')[0].slice('Passives in Radius of '.length, -' can be Allocated'.length),
          id: entry.id
        });
      }
    }
  }
  assert.equal(variants.length, 38, 'the official PoE2 table should expose every rolled passive-name option');
  const itemText = (name, parentheses, corrupted) => [
    'Item Class: Jewels',
    'Rarity: Unique',
    'From Nothing',
    'Diamond',
    '--------',
    'Limited to: 1',
    'Radius: Small',
    '--------',
    'Item Level: 81',
    '--------',
    '{ Unique Modifier }',
    `Passives in Radius of ${name}${parentheses ? '()' : ''} can be Allocated`,
    'without being connected to your tree — Unscalable Value',
    '--------',
    'They clawed their way up from the agonising depths of nonexistence,',
    'breathing deep with joy the exquisite light of meaning.',
    '--------',
    'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.',
    '--------',
    ...(corrupted ? ['Corrupted'] : [])
  ].join('\n');
  for (const variant of variants) {
    for (const parentheses of [true, false]) {
      for (const corrupted of [false, true]) {
        const result = await priceCheck({
          itemText: itemText(variant.name, parentheses, corrupted),
          league: 'Conquerors of Wraeclast',
          game: 'poe2',
          previewOnly: true,
          cacheDir
        });
        assert.equal(result.ok, true, `${variant.name}: parse should succeed`);
        assert.equal(result.item.name, 'From Nothing');
        assert.equal(result.item.baseType, 'Diamond');
        assert.equal(result.item.itemLevel, 81);
        assert.equal(result.item.corrupted, corrupted);
        assert.equal(result.unmatched.length, 0, `${variant.name}: modifier should match`);
        assert.equal(result.filters.length, 1, `${variant.name}: should produce one trade filter`);
        assert.equal(result.filters[0].id, variant.id, `${variant.name}: should select its own official option`);
        assert.equal(result.filters[0].text, `Passives in Radius of ${variant.name} can be Allocated\nwithout being connected to your tree`);
        assert.equal(result.filters[0].enabled, true, `${variant.name}: identity stat should be ticked by default`);
        assert.equal(result.filters[0].presence, true, `${variant.name}: unscalable modifier is a presence filter`);
        assert.equal(result.filters[0].display, `Passives in Radius of ${variant.name} can be Allocated without being connected to your tree`);
      }
    }
  }
});

test('Open in Trade / Open in browser for an unidentified unique listing keeps the chosen unique and base', async () => {
  const trade = {
    item: { rarity: 'unique', unidentified: true, uniqueNameKnown: true, name: "Pale Sovereign's Demand", baseType: 'Diamond' }
  };
  const listing = { id: 'listing-1', rarity: 'unique', unidentified: true, name: '', typeLine: 'Diamond', baseType: 'Diamond', itemClass: 'Jewels', mods: [] };
  const payload = listingActionPayload(listing, trade);
  assert.equal(payload.name, "Pale Sovereign's Demand");
  assert.equal(payload.baseType, 'Diamond');
  assert.equal(payload.rarity, 'unique');
  assert.equal(payload.unidentified, true);
  assert.equal(payload.uniqueNameKnown, true);

  const cacheDir = path.join(process.cwd(), '.smoke', 'cache');
  if (fs.existsSync(path.join(cacheDir, 'trade-stats-poe2.json'))) {
    const prepared = await listingSearchQuery(payload, { league: 'Conquerors of Wraeclast', cacheDir, game: 'poe2' });
    assert.equal(prepared.query.name, "Pale Sovereign's Demand");
    assert.equal(prepared.query.type, 'Diamond');
    assert.equal(prepared.query.filters.misc_filters.filters.identified.option, 'false');
  }

  // An identified listing uses its own name; ordinary base-only listings are
  // never given the active search's chosen unique name by accident.
  const identified = listingActionPayload({ ...listing, unidentified: false, name: 'Another Unique' }, trade);
  assert.equal(identified.name, 'Another Unique');
  assert.equal('unidentified' in identified, false);
  const plain = listingActionPayload({ ...listing, rarity: 'rare', unidentified: false, name: '' }, trade);
  assert.equal(plain.name, '');
  assert.equal('unidentified' in plain, false);
});
