import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  normalizeStatText,
  canonicalStatKey,
  serverSortPayload,
  statSortKey,
  modSortValue,
  sortListings,
  findStatIdForModKey,
  statFiltersForMods
} = require('../src/renderer/js/search-sort.js');

const META = {
  stats: [
    {
      entries: [
        { id: 'explicit.stat_387439868', text: '#% increased Elemental Damage with Attacks' },
        { id: 'explicit.stat_1940865751', text: 'Adds # to # Physical Damage' },
        { id: 'explicit.stat_210067635', text: '#% increased Attack Speed (Local)' }
      ]
    }
  ]
};

function listing(id, { ilvl = 70, dps, aps, crit, physical, mods = [] } = {}) {
  return {
    id,
    ilvl,
    price: { amount: 1 },
    stats: Object.fromEntries(
      Object.entries({ dps, aps, crit }).filter(([, value]) => value !== undefined)
    ),
    mods,
    preview: {
      properties: physical === undefined ? [] : [{ key: 'physical-damage', value: physical }]
    }
  };
}

test('stat text normalisation matches listing keys to trade metadata', () => {
  assert.equal(
    normalizeStatText('#% increased Elemental Damage with Attacks'),
    '#% increased elemental damage with attacks'
  );
  assert.equal(
    normalizeStatText('50% increased Elemental Damage with Attacks'),
    '#% increased elemental damage with attacks'
  );
  assert.equal(normalizeStatText('Adds 6 to 10 Physical Damage'), 'adds # to # physical damage');
  assert.equal(normalizeStatText('Adds # to # Physical Damage'), 'adds # to # physical damage');
  assert.equal(normalizeStatText('+10 to Accuracy Rating'), '# to accuracy rating');
  assert.equal(
    findStatIdForModKey(META, '#% increased Elemental Damage with Attacks'),
    'explicit.stat_387439868'
  );
  assert.equal(findStatIdForModKey(META, 'Adds 6 to 10 Physical Damage'), 'explicit.stat_1940865751');
  // Fallback when the modifier text omits the "#%" placeholders.
  assert.equal(findStatIdForModKey(META, 'increased Elemental Damage with Attacks'), 'explicit.stat_387439868');
  assert.equal(findStatIdForModKey(META, 'unknown stat'), null);
});

test('server sort keys use the trade2 stat.<domain-qualified id> column and support price', () => {
  assert.equal(statSortKey('explicit.stat_387439868'), 'stat.explicit.stat_387439868');
  assert.equal(statSortKey('stat.explicit.stat_387439868'), 'stat.explicit.stat_387439868');
  assert.equal(statSortKey('rune.stat_123'), 'stat.rune.stat_123');
  assert.equal(statSortKey(''), '');
  assert.equal(canonicalStatKey('attacks-per-second'), 'aps');
  assert.equal(canonicalStatKey('critical-hit-chance'), 'crit');
  assert.equal(canonicalStatKey('energy-shield'), 'energyShield');
  assert.equal(canonicalStatKey('evasion-rating'), 'evasion');
  assert.equal(canonicalStatKey('dps'), 'dps');
  assert.deepEqual(serverSortPayload('pdps', -1), {
    sortKey: 'pdps',
    sortDirection: 'desc'
  });
  assert.deepEqual(serverSortPayload('prop:physical-dps', 1), {
    sortKey: 'pdps',
    sortDirection: 'asc'
  });
  assert.deepEqual(serverSortPayload('price', 1), {
    sortKey: 'price',
    sortDirection: 'asc'
  });
  assert.deepEqual(serverSortPayload('price', -1), {
    sortKey: 'price',
    sortDirection: 'desc'
  });
  assert.equal(serverSortPayload('mod', -1), null);
  assert.deepEqual(serverSortPayload('mod', -1, 'explicit.stat_387439868'), {
    sortKey: 'stat.explicit.stat_387439868',
    sortDirection: 'desc'
  });
});

test('Filter by Item Stats maps every unique item modifier to a presence filter', () => {
  const filters = statFiltersForMods(
    [
      { key: '#% increased Elemental Damage with Attacks', text: '23% increased Elemental Damage with Attacks' },
      { key: 'Adds # to # Physical Damage', text: 'Adds 6 to 10 Physical Damage' },
      { key: 'unmapped local text', text: 'Unmapped local text' },
      { key: 'Adds 6 to 10 Physical Damage', text: 'Adds 6 to 10 Physical Damage' }
    ],
    META
  );
  assert.deepEqual(
    filters.map((entry) => entry.id),
    ['explicit.stat_387439868', 'explicit.stat_1940865751']
  );
  assert.equal(filters[0].type, 'explicit');
  assert.equal(filters.every((entry) => entry.min === '' && entry.max === ''), true);
});

test('Filter by Item Stats prefers local weapon accuracy and attack speed', () => {
  const localMeta = {
    stats: [
      {
        id: 'explicit',
        entries: [
          { id: 'explicit.stat_accuracy_global', text: '# to Accuracy Rating', type: 'explicit' },
          { id: 'explicit.stat_accuracy_local', text: '# to Accuracy Rating (Local)', type: 'explicit' },
          { id: 'explicit.stat_speed_global', text: '#% increased Attack Speed', type: 'explicit' },
          { id: 'explicit.stat_speed_local', text: '#% increased Attack Speed (Local)', type: 'explicit' }
        ]
      }
    ]
  };
  const mods = [
    { key: '+# to Accuracy Rating', text: '+21 to Accuracy Rating', type: 'explicit' },
    { key: '#% increased Attack Speed', text: '5% increased Attack Speed', type: 'explicit' }
  ];
  const weapon = statFiltersForMods(mods, localMeta, { itemClass: 'Daggers', game: 'poe2' });
  assert.deepEqual(
    weapon.map((entry) => entry.id),
    ['explicit.stat_accuracy_local', 'explicit.stat_speed_local']
  );
  const ring = statFiltersForMods(mods, localMeta, { itemClass: 'Rings', game: 'poe2' });
  assert.deepEqual(
    ring.map((entry) => entry.id),
    ['explicit.stat_accuracy_global', 'explicit.stat_speed_global']
  );
  const taggedWeapon = statFiltersForMods(mods, localMeta, {
    itemClass: '',
    itemTags: ['Dagger'],
    game: 'poe2'
  });
  assert.deepEqual(
    taggedWeapon.map((entry) => entry.id),
    ['explicit.stat_accuracy_local', 'explicit.stat_speed_local']
  );
});

test('Filter by Item Stats uses the listing stat hash when display text is duplicated', () => {
  const meta = {
    stats: [
      {
        id: 'explicit',
        entries: [
          { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance', type: 'explicit' },
          { id: 'explicit.stat_2375316951', text: '#% increased Critical Hit Chance', type: 'explicit' }
        ]
      }
    ]
  };
  const filters = statFiltersForMods(
    [
      {
        key: '#% increased Critical Hit Chance',
        text: '10% increased Critical Hit Chance',
        type: 'explicit',
        statId: 'explicit.stat_2375316951'
      }
    ],
    meta,
    { itemClass: '', itemTags: ['Dagger'], game: 'poe2' }
  );
  assert.deepEqual(filters.map((entry) => entry.id), ['explicit.stat_2375316951']);
  assert.equal(filters[0].text, '#% increased Critical Hit Chance');
});

test('sortListings reorders by stats, modifiers, properties and item level', () => {
  const items = [
    listing('a', {
      ilvl: 80,
      dps: 100,
      aps: 1.5,
      crit: 10,
      physical: 50,
      mods: [{ key: '#% increased Physical Damage', text: '20% increased Physical Damage' }]
    }),
    listing('b', {
      ilvl: 60,
      dps: 150,
      aps: 1.2,
      crit: 12,
      physical: 80,
      mods: [{ key: '#% increased Physical Damage', text: '30% increased Physical Damage' }]
    }),
    listing('c', { ilvl: 70, dps: undefined, aps: 1.0, crit: 14 })
  ];

  assert.deepEqual(
    sortListings(items, { sortKey: 'dps', sortDir: -1 }).map((item) => item.id),
    ['b', 'a', 'c']
  );
  assert.deepEqual(
    sortListings(items, { sortKey: 'dps', sortDir: 1 }).map((item) => item.id),
    ['a', 'b', 'c']
  );
  assert.deepEqual(
    sortListings(items, { sortKey: 'aps', sortDir: -1 }).map((item) => item.id),
    ['a', 'b', 'c']
  );
  assert.deepEqual(
    sortListings(items, { sortKey: 'ilvl', sortDir: -1 }).map((item) => item.id),
    ['a', 'c', 'b']
  );
  assert.deepEqual(
    sortListings(items, { sortKey: 'prop:physical-damage', sortDir: -1 }).map((item) => item.id),
    ['b', 'a', 'c']
  );
  assert.deepEqual(
    sortListings(items, {
      sortKey: 'mod',
      sortModKey: '#% increased Physical Damage',
      sortDir: -1
    }).map((item) => item.id),
    ['b', 'a', 'c']
  );
  assert.equal(modSortValue(items[0], '#% increased Physical Damage'), 20);
  assert.ok(Number.isNaN(modSortValue(items[0], 'unrelated modifier')));
});

test('the search window loads the helpers and no longer calls undefined sort functions', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const helper = fs.readFileSync(new URL('../src/renderer/js/search-sort.js', import.meta.url), 'utf8');
  assert.ok(html.indexOf('./js/search-sort.js') >= 0);
  assert.ok(html.indexOf('./js/search-sort.js') < html.indexOf('./js/search.js'));
  assert.match(source, /window\.NyxihSearchSort/);
  assert.doesNotMatch(source, /function normalizeStatText\s*\(/);
  assert.doesNotMatch(source, /function canonicalStatKey\s*\(/);
  assert.match(source, /data-mod-stat-id/);
  assert.match(source, /serverSortByKey\(statSortKey\(statId\)\)/);
  assert.match(source, /renderResults\(\);\s*[\s\S]{0,220}serverSortByKey/);
  assert.match(source, /serverSortPayload\(state\.sortKey, state\.sortDir, state\.sortModStatId\)/);
  assert.doesNotMatch(html, /id="sort-price"|>\s*Price\s*</);
  assert.doesNotMatch(source, /getElementById\('sort-price'\)|serverSortByKey\('price'\)/);
  assert.match(source, /data-sort-key="price"/);
  assert.match(source, /serverSortByKey\(deepKey\)/);
  assert.match(source, /sortRequestSeq/);
  assert.match(
    source,
    /for \(let waited = 0; waited < 300 && searchOperationActive\(\); waited \+= 1\)/,
    'server sort waits for an in-flight search instead of silently dropping the click'
  );
  assert.match(helper, /function normalizeStatText\s*\(/);
  assert.match(helper, /function canonicalStatKey\s*\(/);
  assert.match(helper, /function statSortKey\s*\(/);
});
