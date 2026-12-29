import test from 'node:test';
import assert from 'node:assert/strict';
import AFFIXES from '../src/renderer/js/regex-affixes.js';
import { POE1_AFFIXES } from '../src/renderer/js/regex-affixes-poe1.js';
import POE2_AFFIXES from '../src/renderer/js/regex-affixes-poe2.js';
import {
  CATEGORY_PROFILES,
  POE1_CATEGORIES,
  POE2_CATEGORIES,
  buildRegex,
  parseSavedRegex
} from '../src/renderer/js/regex-core.js';

const AFFIX_DATA = new Map(
  [...AFFIXES, ...POE1_AFFIXES, ...POE2_AFFIXES].map((entry) => [
    entry.name,
    entry.tokens.map((token) => ({ avoidable: true, ...token }))
  ])
);

function tokensFor(active) {
  const kinds = Array.isArray(active.affixKinds) && active.affixKinds.length ? active.affixKinds : [active.kind];
  const seen = new Set();
  const tokens = [];
  for (const kind of kinds) {
    for (const token of AFFIX_DATA.get(kind) || []) {
      if (seen.has(token.id)) continue;
      seen.add(token.id);
      tokens.push(token);
    }
  }
  return tokens;
}

function category(profile, id) {
  const group = profile === 'poe1' ? POE1_CATEGORIES : POE2_CATEGORIES;
  return group.find((entry) => entry.id === id);
}

function blankCore(active, overrides = {}) {
  return {
    normal: false,
    magic: false,
    rare: false,
    corrupted: false,
    uncorrupted: false,
    delirious: false,
    unidentified: false,
    blighted: false,
    ravaged: false,
    base: active.base,
    baseToggle: Boolean(active.base),
    ...overrides
  };
}

function presetTokenMap(entries, tokens) {
  const map = new Map();
  for (const entry of entries || []) {
    if (typeof entry === 'number' && Number.isFinite(entry)) {
      map.set(entry, true);
      continue;
    }
    const needle = String(entry || '').toLowerCase();
    if (!needle) continue;
    for (const token of tokens) {
      if ((token.text || '').toLowerCase().includes(needle) || (token.regex || '').toLowerCase() === needle) {
        map.set(token.id, true);
      }
    }
  }
  return map;
}

function presetTokenGroups(groups, tokens) {
  return (groups || [])
    .map((group) => ({ label: String(group.label || ''), ids: [...presetTokenMap(group.ids || [], tokens).keys()] }))
    .filter((group) => group.ids.length);
}

function stateFor(profile, id, overrides = {}) {
  const active = category(profile, id);
  const tokens = tokensFor(active);
  const state = {
    category: active.id,
    core: blankCore(active),
    types: new Set(),
    affixes: new Map(),
    avoid: new Map(),
    hideT17: false,
    sockets: { links: 0, r: 0, g: 0, b: 0 },
    affixSearch: '',
    mode: 'any',
    custom: '',
    extraRaw: [],
    ...overrides
  };
  if (Array.isArray(overrides.affixIds)) {
    state.affixes = new Map(overrides.affixIds.map((tokenId) => [tokenId, true]));
    delete state.affixIds;
  }
  if (Array.isArray(overrides.avoidIds)) {
    state.avoid = new Map(overrides.avoidIds.map((tokenId) => [tokenId, true]));
    delete state.avoidIds;
  }
  return state;
}

function roundTrip(profile, id, state) {
  const active = category(profile, id);
  const regex = buildRegex({ active, state, affixTokens: tokensFor(active), gameProfile: profile });
  const parsed = parseSavedRegex({
    regex,
    tokensFor,
    preferredProfile: profile,
    preferredCategoryId: id
  });
  const parsedActive = category(parsed.profile, parsed.categoryId);
  const rebuilt = buildRegex({
    active: parsedActive,
    state: parsed.state,
    affixTokens: tokensFor(parsedActive),
    gameProfile: parsed.profile
  });
  return { regex, parsed, rebuilt };
}

test('saved Vastiri user regex reopens as Waystone rare, 50% rarity, 20% pack size', () => {
  const regex =
    '"Waystone" "y: r" "m rar.*([6-9][0-9]|5[1-9]|50|[1-9][0-9]{2,})%" "k s.*([3-9][0-9]|2[1-9]|20|[1-9][0-9]{2,})%"';
  const parsed = parseSavedRegex({
    regex,
    tokensFor,
    preferredProfile: 'poe2',
    preferredCategoryId: 'waystone'
  });
  assert.equal(parsed.profile, 'poe2');
  assert.equal(parsed.categoryId, 'waystone');
  assert.equal(parsed.exact, true);
  assert.deepEqual(parsed.extraRaw, []);
  assert.equal(parsed.state.core.base, 'Waystone');
  assert.equal(parsed.state.core.baseToggle, true);
  assert.equal(parsed.state.core.rare, true);
  assert.equal(parsed.state.core.rarityMin, '50');
  assert.equal(parsed.state.core.packMin, '20');
  const active = category('poe2', 'waystone');
  assert.equal(
    buildRegex({ active, state: parsed.state, affixTokens: tokensFor(active), gameProfile: 'poe2' }),
    regex
  );
});

test('every builder preset round-trips through recognition', () => {
  let checked = 0;
  for (const { profile, categories } of CATEGORY_PROFILES) {
    for (const active of categories) {
      const tokens = tokensFor(active);
      for (const preset of active.presets || []) {
        const state = {
          category: active.id,
          core: blankCore(active, preset.core || {}),
          types: new Set(preset.types || []),
          affixes: presetTokenMap([...(preset.affixes || []), ...(preset.want || [])], tokens),
          affixGroups: presetTokenGroups(preset.wantGroups, tokens),
          avoid: presetTokenMap([...(preset.avoid || []), ...(preset.avoidText || [])], tokens),
          hideT17: false,
          sockets: { links: 0, r: 0, g: 0, b: 0 },
          affixSearch: '',
          mode: preset.mode || 'any',
          custom: '',
          extraRaw: []
        };
        for (const group of state.affixGroups) for (const id of group.ids) state.affixes.set(id, true);
        const { regex, parsed, rebuilt } = roundTrip(profile, active.id, state);
        assert.equal(parsed.exact, true, `${profile}/${active.id}/${preset.id} recognition`);
        assert.equal(parsed.profile, profile, `${profile}/${active.id}/${preset.id} profile`);
        assert.equal(parsed.categoryId, active.id, `${profile}/${active.id}/${preset.id} category`);
        assert.equal(rebuilt, regex, `${profile}/${active.id}/${preset.id} rebuild`);
        checked += 1;
      }
    }
  }
  assert.ok(checked >= 37, `checked ${checked} presets`);
});

test('modifiers, avoids, custom text, sockets, types and flags round-trip', () => {
  const waystone = category('poe2', 'waystone');
  const wTokens = tokensFor(waystone);
  const cases = [
    ['poe2', 'waystone', stateFor('poe2', 'waystone', { affixIds: [wTokens[0].id, wTokens[1].id] })],
    ['poe2', 'waystone', stateFor('poe2', 'waystone', { affixIds: [wTokens[0].id, wTokens[1].id], mode: 'all' })],
    [
      'poe2',
      'waystone',
      stateFor('poe2', 'waystone', {
        affixIds: [wTokens[0].id],
        avoidIds: [wTokens[1].id],
        core: blankCore(waystone, { rare: true, corrupted: true, delirious: true, unidentified: true }),
        custom: 'delirium'
      })
    ],
    [
      'poe2',
      'tablet',
      stateFor('poe2', 'tablet', {
        core: blankCore(category('poe2', 'tablet'), { rare: true, usesMin: '8' }),
        types: new Set(['breach', 'ritual'])
      })
    ],
    [
      'poe2',
      'logbook',
      stateFor('poe2', 'logbook', {
        core: blankCore(category('poe2', 'logbook'), { rare: true, areaMin: '80' }),
        types: new Set(['druids', 'order'])
      })
    ],
    [
      'poe2',
      'vendor',
      stateFor('poe2', 'vendor', {
        core: blankCore(category('poe2', 'vendor'), { lifeMin: '70', fireMin: '30' }),
        sockets: { links: 3, r: 1, g: 1, b: 1 }
      })
    ],
    [
      'poe2',
      'vendor',
      stateFor('poe2', 'vendor', {
        core: blankCore(category('poe2', 'vendor'), { lifeMin: '70', fireMin: '30' }),
        mode: 'all',
        sockets: { links: 0, r: 2, g: 1, b: 0 }
      })
    ],
    [
      'poe1',
      'map',
      stateFor('poe1', 'map', {
        core: blankCore(category('poe1', 'map'), { rare: true, corrupted: true, tierMin: '15', tierMax: '16' }),
        affixIds: [tokensFor(category('poe1', 'map'))[0].id, tokensFor(category('poe1', 'map'))[1].id],
        avoidIds: [tokensFor(category('poe1', 'map'))[2].id],
        mode: 'all',
        custom: 'Vaal'
      })
    ],
    [
      'poe1',
      'vendor',
      stateFor('poe1', 'vendor', {
        core: blankCore(category('poe1', 'vendor'), { addsPhys: true, addsFire: true, lifeMin: '80' }),
        mode: 'any'
      })
    ],
    [
      'poe1',
      'vendor',
      stateFor('poe1', 'vendor', {
        core: blankCore(category('poe1', 'vendor'), { addsPhys: true, addsFire: true, lifeMin: '80' }),
        mode: 'all'
      })
    ],
    [
      'poe1',
      'heist',
      stateFor('poe1', 'heist', {
        core: blankCore(category('poe1', 'heist'), { targetPrecious: true, areaMin: '80', jobLockpicking: '6' })
      })
    ]
  ];
  for (const [profile, id, state] of cases) {
    const { parsed, rebuilt, regex } = roundTrip(profile, id, state);
    assert.equal(parsed.exact, true, `${profile}/${id} exact: ${regex}`);
    assert.equal(rebuilt, regex, `${profile}/${id} rebuild`);
    assert.equal(parsed.profile, profile, `${profile}/${id} profile`);
    assert.equal(parsed.categoryId, id, `${profile}/${id} category`);
  }
});

test('category and profile are inferred from the regex content', () => {
  const tablet = category('poe2', 'tablet');
  const tabletRegex = buildRegex({
    active: tablet,
    state: stateFor('poe2', 'tablet', { types: new Set(['breach']) }),
    affixTokens: tokensFor(tablet),
    gameProfile: 'poe2'
  });
  const tabletParsed = parseSavedRegex({
    regex: tabletRegex,
    tokensFor,
    preferredProfile: 'poe1',
    preferredCategoryId: 'map'
  });
  assert.equal(tabletParsed.profile, 'poe2');
  assert.equal(tabletParsed.categoryId, 'tablet');

  const map = category('poe1', 'map');
  const mapRegex = buildRegex({
    active: map,
    state: stateFor('poe1', 'map', { core: blankCore(map, { rare: true, tierMin: '16', tierMax: '16' }) }),
    affixTokens: tokensFor(map),
    gameProfile: 'poe1'
  });
  const mapParsed = parseSavedRegex({
    regex: mapRegex,
    tokensFor,
    preferredProfile: 'poe2',
    preferredCategoryId: 'waystone'
  });
  assert.equal(mapParsed.profile, 'poe1');
  assert.equal(mapParsed.categoryId, 'map');
  assert.equal(mapParsed.state.core.tierMin, '16');
  assert.equal(mapParsed.state.core.tierMax, '16');
});

test('unrecognised terms are preserved untouched instead of being dropped', () => {
  const regex = '"Waystone" "y: r" "my custom term" "another custom"';
  const parsed = parseSavedRegex({
    regex,
    tokensFor,
    preferredProfile: 'poe2',
    preferredCategoryId: 'waystone'
  });
  assert.equal(parsed.exact, true);
  assert.deepEqual(parsed.state.extraRaw, ['"my custom term"', '"another custom"']);
  assert.equal(parsed.state.core.rare, true);
  const active = category('poe2', 'waystone');
  const rebuilt = buildRegex({ active, state: parsed.state, affixTokens: tokensFor(active), gameProfile: 'poe2' });
  assert.equal(rebuilt, regex);

  const manual = '~b/o 2 divine';
  const manualParsed = parseSavedRegex({ regex: manual, tokensFor, preferredProfile: 'poe2' });
  assert.equal(manualParsed.exact, true);
  assert.deepEqual(manualParsed.state.extraRaw, ['~b/o', '2', 'divine']);
  const manualActive = category(manualParsed.profile, manualParsed.categoryId);
  assert.equal(
    buildRegex({ active: manualActive, state: manualParsed.state, affixTokens: tokensFor(manualActive), gameProfile: manualParsed.profile }),
    manual
  );
});
