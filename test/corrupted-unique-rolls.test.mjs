import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  priceCheck,
  applyAppliedFilterValues,
  augmentUniqueBounds
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { render: renderPrice } = await import('../src/renderer/js/views/price.js');

const READ = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const cacheDir = process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined;

// The user's Vaal-corrupted Enfolding Dawn: normal ranges 50-100 / 100 / 10-20,
// corrupted rolls 110 / 119 / 19. The fixed +100 Spirit became +119.
const ENFOLDING_DAWN = `Item Class: Body Armours
Rarity: Unique
Enfolding Dawn
Pilgrim Vestments
--------
Armour: 52 (augmented)
Energy Shield: 34 (augmented)
--------
Sockets: S S 
--------
Item Level: 8
--------
{ Unique Modifier — Armour, Energy Shield }
110(50-100)% increased Armour and Energy Shield
{ Unique Modifier }
+119(100) to Spirit
{ Unique Modifier — Elemental, Fire, Cold, Lightning, Resistance }
+19(10-20)% to all Elemental Resistances
{ Unique Modifier — Mana }
Gain no inherent bonus from Intelligence — Unscalable Value
--------
The gleam of the night and howling teeth alike could not abate the rising of the sun.
--------
Corrupted`;

test('corrupted unique preview keeps Vaal rolls outside normal ranges as editable minimums', async () => {
  const result = await priceCheck({
    itemText: ENFOLDING_DAWN,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  assert.equal(result.ok, true);
  assert.equal(result.item.corrupted, true);
  assert.equal(result.corruptedOnly, true);
  const byId = Object.fromEntries((result.filters || []).map((filter) => [filter.id, filter]));
  // 110 > normal max 100; 119 > fixed 100; 19 is inside 10-20.
  assert.equal(byId['explicit.stat_3321629045'].min, 110);
  assert.equal(byId['explicit.stat_3981240776'].min, 119);
  assert.equal(byId['explicit.stat_2901986750'].min, 19);
  for (const id of ['explicit.stat_3321629045', 'explicit.stat_3981240776', 'explicit.stat_2901986750']) {
    assert.equal(byId[id].max, null, `${id} starts open-ended`);
    assert.equal(byId[id].corrupted, true, `${id} is marked corrupted`);
  }
  // The +119(100) Spirit row must be a real numeric row, not a hidden presence.
  assert.equal(byId['explicit.stat_3981240776'].roll, 119);
  assert.equal(byId['explicit.stat_3981240776'].presence, false);

  const specs = result.filters
    .filter((filter) => filter.enabled)
    .map((filter) => ({ id: filter.id, min: filter.min, max: filter.max }));
  const body = buildQuery(result.item, specs, {
    game: 'poe2',
    category: result.category,
    exactBase: result.exactBase
  });
  const stats = Object.fromEntries(
    body.query.stats[0].filters.map((filter) => [filter.id, filter.value])
  );
  assert.equal(stats['explicit.stat_3321629045'].min, 110);
  assert.equal(stats['explicit.stat_3981240776'].min, 119);
  assert.equal(stats['explicit.stat_2901986750'].min, 19);
});

test('presence-only unique fallback keeps the item values in the boxes instead of blanking them', () => {
  const filters = [
    {
      id: 'explicit.stat_3321629045',
      roll: 110,
      min: 110,
      max: null,
      bounds: { roll: 110, min: 50, max: 100 },
      corrupted: true,
      enabled: true
    },
    {
      id: 'explicit.stat_3981240776',
      roll: 119,
      min: 119,
      max: null,
      bounds: { roll: 119, min: 100, max: 100 },
      corrupted: true,
      enabled: true
    },
    {
      id: 'explicit.stat_2901986750',
      roll: 19,
      min: 19,
      max: null,
      bounds: { roll: 19, min: 10, max: 20 },
      corrupted: true,
      enabled: true
    }
  ];
  // A presence-only fallback sends { min: null } for all three rows.
  applyAppliedFilterValues(filters, [
    { id: 'explicit.stat_3321629045', min: null, max: null },
    { id: 'explicit.stat_3981240776', min: null, max: null },
    { id: 'explicit.stat_2901986750', min: null, max: null }
  ]);
  assert.deepEqual(filters.map((filter) => filter.min), [110, 119, 19]);
  assert.deepEqual(filters.map((filter) => filter.max), [null, null, null]);
  assert.equal(filters[1].bounds.min, 100);
  assert.equal(filters[1].bounds.max, 100);
  assert.deepEqual(filters.map((filter) => filter.applied), [true, true, true]);

  // User edits Spirit to 100: the applied value wins, the other rows stay intact.
  applyAppliedFilterValues(filters, [
    { id: 'explicit.stat_3321629045', min: null, max: null },
    { id: 'explicit.stat_3981240776', min: 100, max: null },
    { id: 'explicit.stat_2901986750', min: null, max: null }
  ]);
  assert.deepEqual(filters.map((filter) => filter.min), [110, 100, 19]);
});

test('post-fetch unique bounds never clamp corrupted rows to uncorrupted listing ranges', () => {
  const filters = [
    {
      id: 'explicit.stat_3321629045',
      roll: 74,
      min: 74,
      max: null,
      bounds: null,
      corrupted: false,
      enabled: true
    },
    {
      id: 'explicit.stat_3981240776',
      roll: 119,
      min: 119,
      max: null,
      bounds: { roll: 119, min: 100, max: 100 },
      corrupted: true,
      enabled: true
    }
  ];
  const entries = [
    {
      item: {
        explicitMods: [
          { hash: 'stat.explicit.stat_3321629045', mods: [{ magnitudes: [{ min: 50, max: 100 }] }] },
          { hash: 'stat.explicit.stat_3981240776', mods: [{ magnitudes: [{ min: 100, max: 100 }] }] }
        ]
      }
    }
  ];
  augmentUniqueBounds(filters, entries, {}, {});
  // Normal unique row gets its slider band.
  assert.equal(filters[0].bounds.min, 50);
  assert.equal(filters[0].bounds.max, 100);
  assert.equal(filters[0].max, 100);
  // Corrupted row is untouched: 119 stays 119, no max, normal band only for the "!".
  assert.equal(filters[1].min, 119);
  assert.equal(filters[1].max, null);
  assert.deepEqual(filters[1].bounds, { roll: 119, min: 100, max: 100 });
});

test('renderer shows editable 110/119/19 minimums and the corrupted-roll hint after a widened check', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { NyxihSearchCard: require('../src/renderer/js/search-card.js') };
  try {
    const filters = [
      { id: 'armour.ar', display: 'Armour', min: 52, max: null, roll: 52, bounds: null, corrupted: false, applied: true, enabled: true, property: true },
      { id: 'armour.es', display: 'Energy Shield', min: 34, max: null, roll: 34, bounds: null, corrupted: false, applied: true, enabled: true, property: true },
      { id: 'explicit.stat_3321629045', display: '110(50-100)% increased Armour and Energy Shield', min: 110, max: null, roll: 110, bounds: { roll: 110, min: 50, max: 100 }, corrupted: true, applied: true, enabled: true, label: 'unique' },
      { id: 'explicit.stat_3981240776', display: '+119(100) to Spirit', min: 119, max: null, roll: 119, bounds: { roll: 119, min: 100, max: 100 }, corrupted: true, applied: true, enabled: true, label: 'unique' },
      { id: 'explicit.stat_2901986750', display: '+19(10-20)% to all Elemental Resistances', min: 19, max: null, roll: 19, bounds: { roll: 19, min: 10, max: 20 }, corrupted: true, applied: true, enabled: true, label: 'unique' },
      { id: 'explicit.stat_4187571952', display: 'Gain no inherent bonus from Intelligence', min: null, max: null, roll: 0, bounds: null, corrupted: true, applied: true, enabled: true, label: 'unique' }
    ];
    const html = renderPrice({
      state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
      compact: false,
      openListings: new Set(),
      tradeStatus: 'idle',
      trade: {
        ok: true,
        game: 'poe2',
        league: 'Conquerors of Wraeclast',
        total: 167,
        uniqueStatsRelaxed: true,
        corruptedOnly: true,
        listings: [],
        filters,
        item: {
          game: 'poe2',
          itemClass: 'Body Armours',
          rarity: 'unique',
          name: 'Enfolding Dawn',
          baseType: 'Pilgrim Vestments',
          typeLine: 'Pilgrim Vestments',
          itemLevel: 8,
          corrupted: true
        }
      }
    });
    for (const [id, value] of [
      ['explicit.stat_3321629045', '110'],
      ['explicit.stat_3981240776', '119'],
      ['explicit.stat_2901986750', '19']
    ]) {
      assert.match(html, new RegExp(`value="${value}"\\s+data-min="${id.replace(/\./g, '\\.')}"`), `${id} keeps ${value}`);
    }
    assert.match(html, /data-min="explicit\.stat_3981240776"[^>]*title="Corrupted roll outside the normal range/);
    assert.match(html, /corrupted-roll-hint/);
    assert.match(html, /These boxes keep the item’s rolled values/);
    assert.match(html, /stats relaxed/);
    assert.doesNotMatch(html, /value="100"\s+data-min="explicit\.stat_3321629045"/);
    assert.doesNotMatch(html, /value="18"\s+data-min="explicit\.stat_2901986750"/);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('expanded listing renders CORRUPTED in red like the in-game tooltip', () => {
  const css = READ('src/renderer/styles/search-ggg.css');
  assert.match(css, /--ggg-corrupt:\s*#d20000;/);
  assert.match(css, /\.ggg-corrupt\s*\{[^}]*color:\s*var\(--ggg-corrupt\)/);
  assert.doesNotMatch(css, /\.ggg-corrupt\s*\{[^}]*var\(--ggg-rune\)/);
  assert.match(READ('src/renderer/js/views/price.js'), /<div class="ggg-corrupt">Corrupted<\/div>/);
  assert.match(READ('src/renderer/js/search.js'), /class="ggg-corrupt"/);
});
