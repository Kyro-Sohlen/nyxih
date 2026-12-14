import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POE1_CATEGORIES,
  POE2_CATEGORIES,
  QUICK_AVOID,
  buildRegex,
  socketPattern
} from '../src/renderer/js/regex-core.js';
import { POE1_AFFIXES } from '../src/renderer/js/regex-affixes-poe1.js';
import POE2_AFFIXES from '../src/renderer/js/regex-affixes-poe2.js';

const poe1Map = POE1_CATEGORIES.find((entry) => entry.id === 'map');
const poe1Logbook = POE1_CATEGORIES.find((entry) => entry.id === 'logbook');
const poe1Heist = POE1_CATEGORIES.find((entry) => entry.id === 'heist');
const poe1Vendor = POE1_CATEGORIES.find((entry) => entry.id === 'vendor');
const poe2Waystone = POE2_CATEGORIES.find((entry) => entry.id === 'waystone');
const poe2Tablet = POE2_CATEGORIES.find((entry) => entry.id === 'tablet');
const poe2Vendor = POE2_CATEGORIES.find((entry) => entry.id === 'vendor');
const tokens = (name, set = POE1_AFFIXES) => set.find((entry) => entry.name === name).tokens;
const mapTokens = tokens('map');
const logbookTokens = tokens('logbook');
const heistTokens = tokens('heist');
const waystoneTokens = tokens('waystone', POE2_AFFIXES);
const tabletTokens = tokens('tablet', POE2_AFFIXES);

function terms(regex) {
  return [...regex.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]);
}

function matches(regex, text) {
  const lines = String(text).split('\n');
  return terms(regex).every((term) => {
    const hide = term.startsWith('!');
    const pattern = new RegExp(hide ? term.slice(1) : term, 'i');
    const hit = lines.some((line) => pattern.test(line));
    return hide ? !hit : hit;
  });
}

function stateFor(category, core = {}, extra = {}) {
  return {
    category: category.id,
    core: { base: category.base, baseToggle: Boolean(category.base), ...core },
    types: new Set(),
    affixes: new Map(),
    avoid: new Map(),
    sockets: { links: 0, r: 0, g: 0, b: 0 },
    affixSearch: '',
    mode: 'any',
    name: '',
    custom: '',
    ...extra
  };
}

test('online parity: full modifier lists are loaded', () => {
  assert.equal(mapTokens.length, 192);
  assert.equal(mapTokens.filter((token) => token.t17).length, 30);
  assert.equal(logbookTokens.length, 78);
  assert.equal(heistTokens.length, 97);
  assert.equal(waystoneTokens.length, 82);
  assert.equal(tabletTokens.length, 109);
  for (const list of [mapTokens, logbookTokens, heistTokens, waystoneTokens, tabletTokens]) {
    assert.ok(list.every((token) => Number.isFinite(token.id) && token.regex && token.text));
    assert.equal(new Set(list.map((token) => token.id)).size, list.length);
  }
  assert.ok(logbookTokens.some((token) => /Afarud/.test(token.text)));
  assert.ok(logbookTokens.some((token) => /Medved/.test(token.text)));
  assert.ok(logbookTokens.some((token) => /Vendor Refresh/.test(token.text)));
});

test('online parity: quick-avoid fragments exist in the map modifier list', () => {
  for (const group of QUICK_AVOID) {
    for (const fragment of group.frags) {
      assert.ok(
        mapTokens.some((token) => token.regex === fragment),
        `${group.label}: fragment ${fragment} exists`
      );
    }
  }
});

test('online parity: Nightmare/T17 maps use Nightmare Map base and T17 modifiers', () => {
  const nightmare = poe1Map.presets.find((preset) => preset.id === 'nightmare');
  assert.ok(nightmare);
  const regex = buildRegex({
    active: poe1Map,
    state: stateFor(poe1Map, nightmare.core),
    affixTokens: mapTokens,
    gameProfile: 'poe1'
  });
  assert.match(regex, /"Nightmare Map"/);
  assert.doesNotMatch(regex, /Map \\\(Tier/);
  assert.equal(terms(regex).some((term) => term === 'rarity: rare'), true);
});

test('online parity: map thresholds include More Maps/Currency/Scarabs and conversions', () => {
  const fields = {
    moreMapsMin: '25',
    moreCurrencyMin: '20',
    moreScarabsMin: '30',
    convertsScarabMin: '5',
    convertsUniqueMapMin: '5',
    convertsConquerorMin: '5',
    convertsShaperMin: '5',
    convertsElderMin: '5'
  };
  for (const [key, value] of Object.entries(fields)) {
    assert.ok(poe1Map.coreFields.some((field) => field.key === key), `${key} field exists`);
    const regex = buildRegex({
      active: poe1Map,
      state: stateFor(poe1Map, { rare: true, [key]: value }),
      affixTokens: mapTokens,
      gameProfile: 'poe1'
    });
    assert.ok(regex.includes(value), `${key} uses the minimum ${value}`);
  }
  const regex = buildRegex({
    active: poe1Map,
    state: stateFor(poe1Map, { moreMapsMin: '25', moreCurrencyMin: '20', moreScarabsMin: '30', baseToggle: false }),
    affixTokens: mapTokens,
    gameProfile: 'poe1'
  });
  assert.equal(
    matches(
      regex,
      ['More Maps: +35%', 'More Currency: +47%', 'More Scarabs: +36%'].join('\n')
    ),
    true
  );
});

test('online parity: Heist contracts cover thresholds, jobs, targets and mods', () => {
  const picked = heistTokens.find((token) => /Rogue Exiles|Guards|Alert Level/i.test(token.text) && token.regex);
  assert.ok(picked);
  const regex = buildRegex({
    active: poe1Heist,
    state: stateFor(
      poe1Heist,
      {
        areaMin: '83',
        quantityMin: '20',
        rarityMin: '10',
        alertMin: '10',
        lockdownMin: '10',
        jobLockpicking: '4',
        targetPrecious: true
      },
      { affixes: new Map([[picked.id, true]]) }
    ),
    affixTokens: heistTokens,
    gameProfile: 'poe1'
  });
  const text = [
    'Item Class: Heist Contracts',
    'Rarity: Rare',
    'Contract: Tunnels',
    'Area Level: 83',
    'Item Quantity: +25% (augmented)',
    'Item Rarity: +12% (augmented)',
    'Alert Level Reduction: +18%',
    'Time Before Lockdown: +20%',
    'Requires Lockpicking (Level 5)',
    'Target: Precious',
    picked.text.replace('#%', '20%').replace('#', '2')
  ].join('\n');
  assert.equal(matches(regex, text), true);
  assert.match(regex, /Lockpicking \\\(Level /);
});

test('online parity: vendor search uses Any/All stats and linked socket colours', () => {
  assert.equal(socketPattern({ links: 0, r: 0, g: 0, b: 0 }), null);
  assert.equal(socketPattern({ links: 0, r: 1, g: 0, b: 0 }), 'sockets:.*r');
  assert.equal(socketPattern({ links: 2, r: 1, g: 1, b: 0 }), 'r-g|g-r');
  const three = socketPattern({ links: 3, r: 1, g: 1, b: 1 });
  for (const order of ['r-g-b', 'r-b-g', 'g-r-b', 'g-b-r', 'b-r-g', 'b-g-r']) {
    assert.ok(three.includes(order), order);
  }

  const regex = buildRegex({
    active: poe1Vendor,
    state: stateFor(
      poe1Vendor,
      { msMin: '25', lifeMin: '70', fireMin: '30' },
      { sockets: { links: 3, r: 1, g: 1, b: 1 } }
    ),
    affixTokens: [],
    gameProfile: 'poe1'
  });
  const text = [
    'Sockets: R-G-B',
    '25% increased Movement Speed',
    '+80 to maximum Life',
    '+35% to Fire Resistance'
  ].join('\n');
  assert.equal(matches(regex, text), true);
  assert.equal(matches(regex, text.replace('Sockets: R-G-B', 'Sockets: R-R-R')), false);

  const allMode = buildRegex({
    active: poe2Vendor,
    state: stateFor(poe2Vendor, { msMin: '25', lifeMin: '70' }, { mode: 'all' }),
    affixTokens: [],
    gameProfile: 'poe2'
  });
  assert.equal(terms(allMode).length, 2, 'All mode uses one term per stat');
});

test('online parity: PoE2 waystones/tablets support Want/Avoid and full lists', () => {
  const picked = waystoneTokens.find((token) => /Rare Monsters|Monster/i.test(token.text));
  assert.ok(picked);
  const regex = buildRegex({
    active: poe2Waystone,
    state: stateFor(
      poe2Waystone,
      { rare: true, tierMin: '15', tierMax: '16' },
      { avoid: new Map([[picked.id, true]]) }
    ),
    affixTokens: waystoneTokens,
    gameProfile: 'poe2'
  });
  assert.match(regex, /"er \(15\|16\)\\\)"/);
  const hide = terms(regex).find((term) => term.startsWith('!'));
  assert.ok(hide && hide.includes(picked.regex));
  assert.ok(poe2Tablet.coreFields.length === 0 || Array.isArray(poe2Tablet.coreFields));
  assert.equal(waystoneTokens.every((token) => typeof token.t17 === 'undefined'), true);
  assert.ok(tabletTokens.some((token) => /Breach/.test(token.text)));
});
