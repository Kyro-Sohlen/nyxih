import test from 'node:test';
import assert from 'node:assert/strict';
import { POE1_CATEGORIES, buildRegex } from '../src/renderer/js/regex-core.js';

const mapCategory = POE1_CATEGORIES.find((entry) => entry.id === 'map');
const preset = (id) => mapCategory.presets.find((entry) => entry.id === id);

function baseState(overrides = {}) {
  return {
    category: 'map',
    core: {
      normal: false,
      magic: false,
      rare: false,
      corrupted: false,
      uncorrupted: false,
      delirious: false,
      base: mapCategory.base,
      baseToggle: true,
      ...overrides
    },
    types: new Set(),
    affixes: new Map(),
    affixSearch: '',
    mode: 'any',
    name: '',
    custom: ''
  };
}

function build(coreOverrides = {}, extra = {}) {
  return buildRegex({
    active: mapCategory,
    state: { ...baseState(coreOverrides), ...extra },
    affixTokens: [],
    gameProfile: 'poe1'
  });
}

function terms(regex) {
  return [...regex.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]);
}

/** Mirror the in-game search: each quoted term must match one tooltip line. */
function matches(regex, text) {
  const lines = String(text).split('\n');
  return terms(regex).every((term) => {
    const hide = term.startsWith('!');
    const pattern = new RegExp(hide ? term.slice(1) : term, 'i');
    const hit = lines.some((line) => pattern.test(line));
    return hide ? !hit : hit;
  });
}

function mapText({
  rarity = 'Rare',
  tier = 16,
  pack = 20,
  iir = 50,
  atlas = null,
  quantity = null,
  extraLines = []
} = {}) {
  const lines = [
    'Item Class: Maps',
    `Rarity: ${rarity}`,
    'Mythic Remnant',
    `Map (Tier ${tier})`,
    ...(atlas === null ? [] : [`Atlas Drops: +${atlas}% (augmented)`]),
    ...(quantity === null ? [] : [`Item Quantity: +${quantity}% (augmented)`]),
    `Item Rarity: +${iir}% (augmented)`,
    `Monster Pack Size: +${pack}% (augmented)`,
    'Item Level: 85',
    'Monster Level: 83',
    ...extraLines,
    'Maps can only be used once.'
  ];
  return lines.join('\n');
}

test('PoE1 juicy rare map preset generates current-format map terms', () => {
  const regex = build({ rare: true, rarityMin: '50', packMin: '20' });
  assert.match(regex, /"Map \\\(Tier"/);
  assert.match(regex, /"rarity: rare"/);
  assert.match(regex, /"Item Rarity: \\\+/);
  assert.match(regex, /"Monster Pack Size: \\\+/);
  assert.ok(regex.length < 250, `regex is ${regex.length} chars`);
  assert.equal(matches(regex, mapText({ pack: 20, iir: 50 })), true);
  assert.equal(matches(regex, mapText({ pack: 19, iir: 50 })), false, '19% pack is below 20');
  assert.equal(matches(regex, mapText({ pack: 20, iir: 49 })), false, '49% rarity is below 50');
});

test('PoE1 map thresholds handle 100%+ rolls (the old two-digit patterns missed them)', () => {
  const regex = build({ rare: true, rarityMin: '50', packMin: '20' });
  assert.equal(matches(regex, mapText({ pack: 105, iir: 136 })), true);
  assert.equal(matches(regex, mapText({ pack: 250, iir: 250 })), true);
  assert.equal(matches(regex, mapText({ pack: 20, iir: 100 })), true);
});

test('PoE1 map base requires Map (Tier and does not match a fragment/footer only', () => {
  const regex = build({ rare: true, rarityMin: '50', packMin: '20' });
  const fragment = [
    'Item Class: Map Fragments',
    'Rarity: Rare',
    'Mythic Remnant Fragment',
    'Item Rarity: +50% (augmented)',
    'Monster Pack Size: +20% (augmented)',
    'Maps can only be used once.'
  ].join('\n');
  assert.equal(matches(regex, fragment), false);
});

test('PoE1 tier filter uses Map (Tier N) with a numeric range', () => {
  const regex = build({ rare: true, tierMin: '15', tierMax: '16' });
  assert.ok(regex.includes('"Map \\(Tier (15|16)\\)"'), regex);
  assert.equal(matches(regex, mapText({ tier: 16 })), true);
  assert.equal(matches(regex, mapText({ tier: 15 })), true);
  assert.equal(matches(regex, mapText({ tier: 14 })), false);
});

test('PoE1 Atlas Drops preset matches 3.30 maps and legacy Item Quantity maps', () => {
  const regex = build({ rare: true, quantityMin: '20' });
  assert.match(regex, /"\(Atlas Drops\|Item Quantity\): \\\+/);
  assert.equal(matches(regex, mapText({ atlas: 20 })), true);
  assert.equal(matches(regex, mapText({ atlas: 105 })), true);
  assert.equal(matches(regex, mapText({ atlas: 19 })), false);
  assert.equal(matches(regex, mapText({ quantity: 25 })), true, 'legacy Item Quantity still matches');
});

test('PoE1 preset-derived regexes match all shipped map fixture properties', async () => {
  const fs = await import('node:fs');
  const files = [
    'test/fixtures/corpus/map-abandoned-solace.txt',
    'test/fixtures/corpus/ceremonial-map-giants.txt'
  ];
  const regex = build({ rare: true, rarityMin: '50', packMin: '20' });
  for (const file of files) {
    assert.equal(matches(regex, fs.readFileSync(file, 'utf8')), false, `${file} is below the thresholds`);
  }
});

test('PoE1 custom text supports hiding map mods', () => {
  const regex = build({ rare: true }, { custom: '!thorns|cannot regen' });
  assert.equal(matches(regex, mapText({ extraLines: ['Monsters have Thorns'] })), false);
  assert.equal(matches(regex, mapText({ extraLines: ['Players cannot Regenerate Life'] })), false);
  assert.equal(matches(regex, mapText({ extraLines: ['Area has patches of Chilled Ground'] })), true);
});
