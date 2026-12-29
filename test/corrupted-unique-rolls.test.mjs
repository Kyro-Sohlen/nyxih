import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  priceCheck,
  applyAppliedFilterValues,
  augmentUniqueBounds,
  corruptedUniqueDefaultMax,
  groupMax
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
  assert.equal(
    result.corruptedOnly,
    false,
    'EE2 parity does not force a corrupted-only market for PoE2 items'
  );
  const byId = Object.fromEntries((result.filters || []).map((filter) => [filter.id, filter]));
  // EE2's pseudo-preset default range is 10% of the printed band width, but
  // unique high rolls use their exact printed value: 110, 119 and 19 (the last
  // is within 10% of the band maximum 20).
  assert.equal(byId['explicit.stat_3321629045'].min, 110);
  assert.equal(byId['explicit.stat_3981240776'].min, 119);
  assert.equal(byId['explicit.stat_2901986750'].min, 19);
  // EE2's better=1 rows are minimum-only; the old Nyxih smart corrupted caps
  // (122/122/20) are not sent in the PoE2 pseudo preset.
  assert.equal(byId['explicit.stat_3321629045'].max, null);
  assert.equal(byId['explicit.stat_3981240776'].max, null);
  assert.equal(byId['explicit.stat_2901986750'].max, null);
  for (const id of ['explicit.stat_3321629045', 'explicit.stat_3981240776', 'explicit.stat_2901986750']) {
    assert.equal(byId[id].corrupted, true, `${id} is marked corrupted`);
  }
  // Identified uniques get base-stat rows too, but start at the exact printed
  // values rather than the normal rare/magic headroom.
  assert.equal(result.item.defences.armour, 52);
  assert.equal(result.item.defences.energyShield, 34);
  assert.equal(byId['armour.ar'].roll, 52);
  assert.equal(byId['armour.ar'].min, 52);
  assert.equal(byId['armour.ar'].max, null);
  assert.equal(byId['armour.ar'].enabled, true);
  assert.equal(byId['armour.ar'].uniqueExact, true);
  assert.equal(byId['armour.es'].roll, 34);
  assert.equal(byId['armour.es'].min, 34);
  assert.equal(byId['armour.es'].max, null);
  assert.equal(byId['armour.es'].enabled, true);
  assert.equal(byId['socket.count'].min, 2);
  assert.equal(byId['socket.count'].enabled, true);
  // The +119(100) Spirit row must be a real numeric row, not a hidden presence.
  assert.equal(byId['explicit.stat_3981240776'].roll, 119);
  assert.equal(byId['explicit.stat_3981240776'].presence, false);
  // Fixed-value unique modifiers are real printed lines: keep them visible and
  // searchable, but do not tick them or include them in the default query.
  assert.equal(byId['explicit.stat_4187571952'].enabled, false);
  assert.equal(byId['explicit.stat_4187571952'].presence, true);
  assert.ok(result.item.mods.some((mod) => mod.text === 'Gain no inherent bonus from Intelligence'));
  const spiritKey = byId['explicit.stat_3981240776'].key;
  const armourKey = byId['explicit.stat_3321629045'].key;

  const specs = result.filters
    .filter((filter) => filter.id !== 'explicit.stat_4187571952' && (filter.enabled || filter.id.startsWith('explicit.')))
    .map((filter) => ({ id: filter.id, min: filter.min, max: filter.max }));
  const body = buildQuery(result.item, specs, {
    game: 'poe2',
    category: result.category,
    exactBase: result.exactBase
  });
  const stats = Object.fromEntries(
    body.query.stats[0].filters.map((filter) => [filter.id, filter.value])
  );
  assert.deepEqual(stats['explicit.stat_3321629045'], { min: 110 });
  assert.deepEqual(stats['explicit.stat_3981240776'], { min: 119 });
  assert.deepEqual(stats['explicit.stat_2901986750'], { min: 19 });
  assert.equal(
    body.query.stats[0].filters.find((filter) => filter.id === 'explicit.stat_4187571952'),
    undefined,
    'the fixed numberless unique row is visible but unticked and not sent by default'
  );
  assert.deepEqual(body.query.filters.equipment_filters, {
    filters: {
      ar: { min: 52 },
      es: { min: 34 },
      rune_sockets: { min: 2 }
    }
  });
  assert.deepEqual(body.query.filters.misc_filters.filters.twice_corrupted, { option: 'false' });

  // A user-typed maximum overrides the smart cap; lowering the minimum keeps it.
  const customMax = await priceCheck({
    itemText: ENFOLDING_DAWN,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    maxs: { [spiritKey]: 130 }
  });
  const customMaxSpirit = customMax.filters.find(
    (filter) => filter.id === 'explicit.stat_3981240776'
  );
  assert.equal(customMaxSpirit.min, 119);
  assert.equal(customMaxSpirit.max, 130);

  const customMin = await priceCheck({
    itemText: ENFOLDING_DAWN,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir,
    mins: { [spiritKey]: 100, [armourKey]: 95 }
  });
  const customMinSpirit = customMin.filters.find(
    (filter) => filter.id === 'explicit.stat_3981240776'
  );
  const customMinArmour = customMin.filters.find(
    (filter) => filter.id === 'explicit.stat_3321629045'
  );
  assert.equal(customMinSpirit.min, 100);
  assert.equal(customMinSpirit.max, null, 'a lowered minimum stays open-ended like EE2');
  assert.equal(customMinArmour.min, 95);
  assert.equal(customMinArmour.max, null);
});

test('smart corrupted unique caps follow the printed band and handle signs safely', () => {
  assert.equal(corruptedUniqueDefaultMax(92, { min: 50, max: 100 }), 100, 'inside band caps at the band max');
  assert.equal(corruptedUniqueDefaultMax(119, { min: 100, max: 100 }), 122, 'fixed 100 corrupted to 119 caps at 122');
  assert.equal(corruptedUniqueDefaultMax(110, { min: 50, max: 100 }), 122, '110 on 50-100 caps at 122');
  assert.equal(corruptedUniqueDefaultMax(19, { min: 10, max: 20 }), 20, '19 on 10-20 caps at 20');
  assert.equal(corruptedUniqueDefaultMax(130, { min: 100, max: 100 }), 130, 'never below the item roll');
  assert.equal(corruptedUniqueDefaultMax(80, { min: 50, max: 75 }), 92, '122% of the band maximum, rounded up');
  assert.equal(corruptedUniqueDefaultMax(0, { min: 10, max: 20 }), null, 'numberless rows have no cap');
  assert.equal(corruptedUniqueDefaultMax(92, null), null);
  assert.equal(corruptedUniqueDefaultMax(92, { min: 0, max: null }), null);
  assert.equal(corruptedUniqueDefaultMax(92, { min: 0, max: Number.NaN }), null);
  assert.equal(corruptedUniqueDefaultMax(Number.NaN, { min: 10, max: 20 }), null);

  // Signed stats: max must never end up below min.
  assert.equal(corruptedUniqueDefaultMax(-15, { min: -20, max: -10 }), -10);
  assert.equal(corruptedUniqueDefaultMax(-8, { min: -20, max: -10 }), -8);
  assert.equal(corruptedUniqueDefaultMax(-119, { min: -100, max: -50 }), -50);
  for (const [roll, bounds] of [
    [-15, { min: -20, max: -10 }],
    [-25, { min: -20, max: -10 }],
    [-8, { min: -20, max: -10 }],
    [5, { min: -20, max: -10 }],
    [-5, { min: 10, max: 20 }]
  ]) {
    const max = corruptedUniqueDefaultMax(roll, bounds);
    assert.ok(max === null || max >= roll, `${roll} capped at ${max}`);
  }

  const corrupted = {
    id: 'explicit.stat_1',
    key: 'explicit.stat_1',
    roll: 92,
    normalBounds: { min: 50, max: 100 },
    corrupted: true
  };
  assert.equal(groupMax(corrupted, {}), 100);
  assert.equal(groupMax(corrupted, { 'explicit.stat_1': 130 }), 130, 'user max wins');
  assert.equal(groupMax({ ...corrupted, presence: true }, {}), null);
  assert.equal(
    groupMax({ ...corrupted, roll: 3, text: '# to Level of all Melee Skills', exactRoll: true }, {}),
    null,
    '+level rows stay min-only even on a corrupted unique'
  );
  assert.equal(groupMax({ ...corrupted, corrupted: false }, {}), null);
});

test('presence-only unique fallback keeps the item values in the boxes instead of blanking them', () => {
  const filters = [
    {
      id: 'explicit.stat_3321629045',
      roll: 110,
      min: 110,
      max: 122,
      bounds: { roll: 110, min: 50, max: 100 },
      corrupted: true,
      enabled: true
    },
    {
      id: 'explicit.stat_3981240776',
      roll: 119,
      min: 119,
      max: 122,
      bounds: { roll: 119, min: 100, max: 100 },
      corrupted: true,
      enabled: true
    },
    {
      id: 'explicit.stat_2901986750',
      roll: 19,
      min: 19,
      max: 20,
      bounds: { roll: 19, min: 10, max: 20 },
      corrupted: true,
      enabled: true
    }
  ];
  // A presence-only fallback drops each minimum to null but keeps the smart
  // corrupted cap (the item's normal band still bounds the market).
  applyAppliedFilterValues(filters, [
    { id: 'explicit.stat_3321629045', min: null, max: 122 },
    { id: 'explicit.stat_3981240776', min: null, max: 122 },
    { id: 'explicit.stat_2901986750', min: null, max: 20 }
  ]);
  assert.deepEqual(filters.map((filter) => filter.min), [110, 119, 19]);
  assert.deepEqual(filters.map((filter) => filter.max), [122, 122, 20]);
  assert.equal(filters[1].bounds.min, 100);
  assert.equal(filters[1].bounds.max, 100);
  assert.deepEqual(filters.map((filter) => filter.applied), [true, true, true]);

  // User edits Spirit to 100 with no max: the applied minimum wins, the other
  // rows stay intact, and the smart cap stays unless the user overrides it.
  applyAppliedFilterValues(filters, [
    { id: 'explicit.stat_3321629045', min: null, max: 122 },
    { id: 'explicit.stat_3981240776', min: 100, max: null },
    { id: 'explicit.stat_2901986750', min: null, max: 20 }
  ]);
  assert.deepEqual(filters.map((filter) => filter.min), [110, 100, 19]);
  assert.deepEqual(filters.map((filter) => filter.max), [122, 122, 20]);

  // A user-typed maximum overrides the smart cap in the applied specs.
  applyAppliedFilterValues(filters, [
    { id: 'explicit.stat_3981240776', min: 100, max: 130 }
  ]);
  assert.equal(filters[1].min, 100);
  assert.equal(filters[1].max, 130);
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
      max: 122,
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
  // Corrupted row is untouched: 119 stays 119, its smart cap (122) is not
  // rewritten to the uncorrupted band max (100), normal band only for the "!".
  assert.equal(filters[1].min, 119);
  assert.equal(filters[1].max, 122);
  assert.deepEqual(filters[1].bounds, { roll: 119, min: 100, max: 100 });
});

test('renderer shows editable 110/119/19 minimums and the corrupted-roll hint after a widened check', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { NyxihSearchCard: require('../src/renderer/js/search-card.js') };
  try {
    const filters = [
      { id: 'armour.ar', display: 'Armour', min: 52, max: null, roll: 52, bounds: null, corrupted: false, applied: true, enabled: true, property: true },
      { id: 'armour.es', display: 'Energy Shield', min: 34, max: null, roll: 34, bounds: null, corrupted: false, applied: true, enabled: true, property: true },
      { id: 'explicit.stat_3321629045', display: '110(50-100)% increased Armour and Energy Shield', min: 110, max: 122, roll: 110, bounds: { roll: 110, min: 50, max: 100 }, corrupted: true, applied: true, enabled: true, label: 'unique' },
      { id: 'explicit.stat_3981240776', display: '+119(100) to Spirit', min: 119, max: 122, roll: 119, bounds: { roll: 119, min: 100, max: 100 }, corrupted: true, applied: true, enabled: true, label: 'unique' },
      { id: 'explicit.stat_2901986750', display: '+19(10-20)% to all Elemental Resistances', min: 19, max: 20, roll: 19, bounds: { roll: 19, min: 10, max: 20 }, corrupted: true, applied: true, enabled: true, label: 'unique' },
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
    for (const [id, value] of [
      ['explicit.stat_3321629045', '122'],
      ['explicit.stat_3981240776', '122'],
      ['explicit.stat_2901986750', '20']
    ]) {
      assert.match(
        html,
        new RegExp(`value="${value}"\\s+data-max="${id.replace(/\./g, '\\.')}"`),
        `${id} shows the smart capped max ${value}`
      );
    }
    // Top property rows (Armour/ES/DPS/etc.) show only the editable minimum.
    assert.match(html, /value="52"\s+data-min="armour\.ar"/);
    assert.match(html, /value="34"\s+data-min="armour\.es"/);
    assert.doesNotMatch(html, /data-max="armour\.ar"/);
    assert.doesNotMatch(html, /data-max="armour\.es"/);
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
  assert.match(css, /--ggg-corrupt:\s*var\(--poe-mod-corrupt\);/);
  assert.match(css, /\.ggg-corrupt\s*\{[^}]*color:\s*var\(--ggg-corrupt\)/);
  assert.doesNotMatch(css, /\.ggg-corrupt\s*\{[^}]*var\(--ggg-rune\)/);
  assert.match(READ('src/renderer/js/views/price.js'), /<div class="ggg-corrupt">Corrupted<\/div>/);
  assert.match(READ('src/renderer/js/search.js'), /class="ggg-corrupt"/);
});

test('Surrounded fewer-enemies wording pins its exact negative roll as an EE2 lower-is-better max and clearing max sticks', async () => {
  const raw = `Item Class: Helmets
Rarity: Unique
You cannot use this item. Its stats will be ignored
--------
Constricting Command
Viper Cap
--------
Evasion Rating: 179
--------
Item Level: 80
--------
{ Unique Modifier }
Require 3(4-2) fewer enemies to be Surrounded
--------
Corrupted`;
  const result = await priceCheck({
    itemText: raw,
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    previewOnly: true,
    cacheDir: '.smoke/cache'
  });
  assert.equal(result.ok, true);
  const filter = result.filters.find((row) => /Surrounded/i.test(row.text || ''));
  assert.equal(filter.id, 'explicit.stat_2267564181');
  assert.equal(filter.roll, -3);
  assert.equal(filter.min, null);
  assert.equal(filter.max, -3);
  assert.equal(filter.uniqueExact, true);
  assert.deepEqual(filter.bounds, { roll: -3, min: -4, max: -2 });
  assert.equal(filter.negated, false);
  const query = buildQuery(result.item, [filter], {
    game: 'poe2',
    category: result.category
  }).query;
  const serialized = query.stats.flatMap((group) => group.filters || []).find(
    (entry) => entry.id === filter.id
  );
  assert.deepEqual(serialized.value, { max: -3 });

  const capped = {
    id: 'explicit.stat_1',
    key: 'explicit.stat_1',
    text: '#% to maximum Life',
    roll: 92,
    normalBounds: { min: 50, max: 100 },
    corrupted: true
  };
  assert.equal(groupMax(capped, {}), 100);
  assert.equal(groupMax(capped, { 'explicit.stat_1': null }), null, 'a cleared max must stay unlimited');
  assert.equal(groupMax(capped, { 'explicit.stat_1': 130 }), 130, 'a typed max still wins');

  const priceWindow = READ('src/renderer/js/relax-stats.js');
  assert.match(priceWindow, /Number\(filter\.min\) !== 0/);
  assert.match(priceWindow, /base - Math\.max\(Math\.abs\(base\) \* 0\.1, step\)/);
  assert.match(
    priceWindow,
    /Math\.floor\(lowered \/ step/,
    'integer thresholds must floor to the next lower tier when relaxing'
  );
  assert.match(
    priceWindow,
    /base \+ Math\.max\(Math\.abs\(base\) \* 0\.1, step\)/,
    'EE2 lower-is-better max-only rows are raised instead of skipped'
  );
  assert.match(priceWindow, /Math\.ceil\(raised \/ step/);
});
