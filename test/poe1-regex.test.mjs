import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { POE1_CATEGORIES, buildRegex } from '../src/renderer/js/regex-core.js';
import { POE1_AFFIXES } from '../src/renderer/js/regex-affixes-poe1.js';

const mapCategory = POE1_CATEGORIES.find((entry) => entry.id === 'map');
const mapTokens = POE1_AFFIXES.find((entry) => entry.name === 'map').tokens;
const logbookCategory = POE1_CATEGORIES.find((entry) => entry.id === 'logbook');
const logbookTokens = POE1_AFFIXES.find((entry) => entry.name === 'logbook').tokens;
const allLogbookTokens = [...logbookTokens, ...mapTokens];
const logbookFixture = fs.readFileSync(new URL('./fixtures/poe1-logbook.txt', import.meta.url), 'utf8');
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
    avoid: new Map(),
    affixSearch: '',
    mode: 'any',
    name: '',
    custom: ''
  };
}

function build(coreOverrides = {}, extra = {}) {
  const { affixTokens = [], ...stateExtra } = extra;
  return buildRegex({
    active: mapCategory,
    state: { ...baseState(coreOverrides), ...stateExtra },
    affixTokens,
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
  quality = null,
  unid = false,
  blighted = false,
  extraLines = []
} = {}) {
  const lines = [
    'Item Class: Maps',
    `Rarity: ${rarity}`,
    `${blighted ? 'Blighted ' : ''}Mythic Remnant`,
    `Map (Tier ${tier})`,
    ...(quality === null ? [] : [`Quality: +${quality}% (augmented)`]),
    ...(atlas === null ? [] : [`Atlas Drops: +${atlas}% (augmented)`]),
    ...(quantity === null ? [] : [`Item Quantity: +${quantity}% (augmented)`]),
    `Item Rarity: +${iir}% (augmented)`,
    `Monster Pack Size: +${pack}% (augmented)`,
    'Item Level: 85',
    'Monster Level: 83',
    ...extraLines,
    ...(unid ? ['Unidentified'] : []),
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

test('PoE1 map builder has quality, unidentified and Blighted state filters', () => {
  const regex = build({
    rare: true,
    qualityMin: '20',
    unidentified: true,
    blighted: true
  });
  assert.match(regex, /"Quality: \\\+/);
  assert.match(regex, /"unid"/);
  assert.match(regex, /"blight"/);
  assert.equal(matches(regex, mapText({ quality: 20, unid: true, blighted: true })), true);
  assert.equal(matches(regex, mapText({ quality: 19, unid: true, blighted: true })), false);
  assert.equal(matches(regex, mapText({ quality: 20, unid: false, blighted: true })), false);

  const ravaged = build({ ravaged: true });
  assert.match(ravaged, /"ravaged"/);
});

test('PoE1 specific map modifiers match their actual tooltip lines', () => {
  const wanted = [/Physical Thorns reflecting/i, /cannot Regenerate/i, /Delirium Reward Type: Currency/i];
  const picked = wanted.map((pattern) => {
    const token = mapTokens.find((entry) => pattern.test(entry.text));
    assert.ok(token, `map modifier ${pattern}`);
    return token;
  });
  assert.equal(picked.length, 3);
  const regex = build(
    { rare: true },
    {
      affixTokens: mapTokens,
      affixes: new Map(picked.map((token) => [token.id, true])),
      mode: 'all'
    }
  );
  const text = mapText({
    extraLines: [
      'Rare Monsters have Physical Thorns reflecting 400 Physical Damage',
      'Players cannot Regenerate Life, Mana or Energy Shield',
      'Delirium Reward Type: Currency'
    ]
  });
  assert.equal(matches(regex, text), true);
  const missing = mapText({
    extraLines: ['Players cannot Regenerate Life, Mana or Energy Shield']
  });
  assert.equal(matches(regex, missing), false, 'all selected modifiers are required in Any/All semantics here');
});

test('PoE1 avoid modifiers generate quoted !hide terms and skip dangerous maps', () => {
  const picked = [/Elemental Thorns reflecting/i, /Physical Thorns reflecting/i, /cannot Regenerate/i].map((pattern) => {
    const token = mapTokens.find((entry) => pattern.test(entry.text));
    assert.ok(token, `map modifier ${pattern}`);
    return token;
  });
  const regex = build(
    { rare: true, rarityMin: '50', packMin: '20' },
    {
      affixTokens: mapTokens,
      avoid: new Map(picked.map((token) => [token.id, true]))
    }
  );
  const hide = terms(regex).find((term) => term.startsWith('!'));
  assert.ok(hide, 'hide term exists');
  for (const token of picked) assert.ok(hide.includes(token.regex), `hide includes ${token.regex}`);
  assert.equal(matches(regex, mapText({ pack: 20, iir: 50 })), true);
  assert.equal(
    matches(regex, mapText({ pack: 20, iir: 50, extraLines: ['Players cannot Regenerate Life, Mana or Energy Shield'] })),
    false
  );
  assert.equal(
    matches(regex, mapText({ pack: 20, iir: 50, extraLines: ['Rare Monsters have Physical Thorns reflecting 400 Physical Damage'] })),
    false
  );
  assert.equal(
    matches(regex, mapText({ pack: 20, iir: 50, extraLines: ['Delirium Reward Type: Currency'] })),
    true
  );
});

test('PoE1 builder has richer presets and additional categories', () => {
  const safe = preset('safe');
  assert.ok(safe, 'safe juicy maps preset exists');
  assert.ok(Array.isArray(safe.avoid) && safe.avoid.length >= 4);
  const delirium = preset('delirium');
  assert.ok(Array.isArray(delirium.want) && delirium.want.length === 1);

  const logbook = POE1_CATEGORIES.find((entry) => entry.id === 'logbook');
  assert.ok(logbook, 'Expedition Logbooks category exists');
  const invitation = POE1_CATEGORIES.find((entry) => entry.id === 'invitation');
  assert.ok(invitation, 'Invitations category exists');
  const regex = buildRegex({
    active: logbook,
    state: {
      category: 'logbook',
      core: { rare: true, areaMin: '80', base: logbook.base, baseToggle: true },
      types: new Set(),
      affixes: new Map(),
      avoid: new Map(),
      affixSearch: '',
      mode: 'any',
      name: '',
      custom: ''
    },
    affixTokens: [],
    gameProfile: 'poe1'
  });
  assert.match(regex, /"Expedition Logbook"/);
  assert.match(regex, /"Area Level:\?/);
  assert.match(regex, /\|80\|/);
});

function buildLogbook(core = {}, extra = {}) {
  const { affixTokens = allLogbookTokens, ...rest } = extra;
  return buildRegex({
    active: logbookCategory,
    state: {
      category: 'logbook',
      core: { base: logbookCategory.base, baseToggle: true, ...core },
      types: new Set(),
      affixes: new Map(),
      avoid: new Map(),
      affixSearch: '',
      mode: 'any',
      name: '',
      custom: '',
      ...rest
    },
    affixTokens,
    gameProfile: 'poe1'
  });
}

test('PoE1 logbook builder filters area level, properties and faction', () => {
  const regex = buildLogbook(
    { areaMin: '65', quantityMin: '15', rarityMin: '9', packMin: '6' },
    { types: new Set(['druids']) }
  );
  assert.match(regex, /"Expedition Logbook"/);
  assert.match(regex, /"Area Level:\?/);
  assert.match(regex, /"Item Quantity: \\\+/);
  assert.match(regex, /"Item Rarity: \\\+/);
  assert.match(regex, /"Monster Pack Size: \\\+/);
  assert.match(regex, /"druid"/);
  assert.equal(matches(regex, logbookFixture), true);
  assert.equal(matches(regex, logbookFixture.replace('Item Quantity: +16%', 'Item Quantity: +10%')), false);
  assert.equal(matches(regex, logbookFixture.replace('Area Level: 69', 'Area Level: 60')), false);
  assert.equal(
    matches(regex, logbookFixture.replaceAll('Druids of the Broken Circle', 'Knights of the Sun')),
    false
  );
});

test('PoE1 logbook builder filters implicit rolls and roll minimums', () => {
  const regex = buildLogbook({
    explosiveRadiusMin: '30',
    artifactsMin: '30',
    remnantsMin: '30',
    monsterMarkersMin: '25',
    chestMarkersMin: '8',
    placementRangeMin: '30'
  });
  assert.match(regex, /increased Explosive Radius/);
  assert.equal(matches(regex, logbookFixture), true);
  const lowRadius = logbookFixture.replace('35% increased Explosive Radius', '20% increased Explosive Radius');
  assert.equal(matches(regex, lowRadius), false, '20% Explosive Radius is below 30');
  const lowArtifacts = logbookFixture.replace('32% increased quantity of Artifacts', '20% increased quantity of Artifacts');
  assert.equal(matches(regex, lowArtifacts), false, '20% Artifact quantity is below 30');
  const lowChests = logbookFixture.replace('Area contains 8 additional Chest Markers', 'Area contains 5 additional Chest Markers');
  assert.equal(matches(regex, lowChests), false, '5 Chest Markers is below 8');
  assert.ok(regex.length > 0);
});

test('PoE1 logbook builder matches boss guarantees and shared map explicit mods', () => {
  const medved = logbookTokens.find((token) => /Medved/.test(token.text));
  const noRegen = mapTokens.find((token) => /cannot Regenerate/i.test(token.text));
  assert.ok(medved && noRegen);
  const regex = buildLogbook(
    {},
    {
      affixTokens: allLogbookTokens,
      affixes: new Map([
        [medved.id, true],
        [noRegen.id, true]
      ]),
      mode: 'all'
    }
  );
  const withBoss = `${logbookFixture}\nArea contains Medved, Feller of Heroes`;
  assert.equal(matches(regex, logbookFixture), false, 'fixture has no guaranteed boss');
  assert.equal(matches(regex, withBoss), false, 'no-regen explicit map mod is still required');
  assert.equal(
    matches(
      regex,
      `${withBoss}\nPlayers cannot Regenerate Life, Mana or Energy Shield`
    ),
    true
  );

  const avoidRegex = buildLogbook(
    {},
    {
      affixTokens: allLogbookTokens,
      avoid: new Map([[noRegen.id, true]])
    }
  );
  const avoidHide = terms(avoidRegex).find((term) => term.startsWith('!'));
  assert.ok(avoidHide && avoidHide.includes(noRegen.regex));
  assert.equal(matches(avoidRegex, logbookFixture), true);
  assert.equal(
    matches(avoidRegex, `${logbookFixture}\nPlayers cannot Regenerate Life, Mana or Energy Shield`),
    false
  );
});

test('PoE1 logbook presets cover level, rolls, factions and boss guarantees', () => {
  const ids = logbookCategory.presets.map((preset) => preset.id);
  for (const id of ['highlevel', 'maxlevel', 'juicy', 'explosive', 'artifacts', 'boss', 'druids', 'knights']) {
    assert.ok(ids.includes(id), `preset ${id}`);
  }
  const boss = logbookCategory.presets.find((preset) => preset.id === 'boss');
  assert.equal(boss.mode, 'any');
  assert.equal(boss.want.length, 4);
  const knights = logbookCategory.presets.find((preset) => preset.id === 'knights');
  assert.deepEqual(knights.types, ['knights']);
  assert.deepEqual(logbookCategory.affixKinds, ['logbook']);
});
