import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DOMParser } from '@xmldom/xmldom';

globalThis.DOMParser = DOMParser;
const require = createRequire(import.meta.url);
const { parsePobBuild } = await import('../src/renderer/js/pob-parser.js');
const { convertMaxrollPlanner, decodeHistory, decodeHistoryState, maxrollDefenceStats, maxrollItemMetadata } = require('../src/main/maxroll-native.js');
const { parseMaxrollPlannerUrl, extractMobalyticsGuideNotes } = require('../src/main/pob.js');

const text = (value) => ({ type: 'text', text: value });
const paragraph = (...children) => ({ type: 'paragraph', children });
const slate = (...children) => ({ root: { type: 'root', children } });

const raw = {
  activeProfile: '1',
  globalNotes: { intro: slate(paragraph(text('Planner introduction.'))) },
  items: {
    11: {
      base: 'Metadata/Items/Weapons/OneHandWeapons/Daggers/FourDagger10',
      rarity: 'rare', ilvl: 50, quality: 0, sockets: [], properties: {}, stats: {},
      mods: {
        implicit: { DaggerImplicitMaximumDarkness1: { maximum_darkness: 7 } },
        explicit: { LocalIncreasedPhysicalDamagePercent8: { 'local_physical_damage_+%': 179 } }
      }
    },
    12: {
      base: 'Metadata/Items/Belts/FourBelt10', rarity: 'unique', ilvl: 60, quality: 0,
      sockets: [], properties: {}, stats: {}, unique: 'FourUniqueMagesLegacy', name: 'Mageblood', mods: {}
    }
  },
  profiles: [
    {
      name: 'Leveling', class: 'DexIntFour', ascendancy: 'Shadow1', level: 30,
      equipment: { active: 0, variants: [{ items: { Weapon: 11 } }] },
      skills: { step: 0, steps: [{ skills: [{ gems: [
        { id: 'Metadata/Items/Gem/SkillGemShroud', level: 5 },
        { id: 'Metadata/Items/Gem/SupportGemConceal', level: 1 }
      ] }] }] },
      passives: { active: 0, variants: [{ history: [10364, 10381, { add: [1053] }, { remove: [1053] }] }] },
      widgetNotes: { passives: slate(paragraph(text('Take the defenses first.'))) }
    },
    {
      name: 'Maps', class: 'DexIntFour', ascendancy: 'Shadow1', level: 90,
      equipment: { active: 0, variants: [{ items: { Weapon: 11, Belt: 12 } }] },
      skills: { step: 0, steps: [{ skills: [] }] },
      passives: { active: 0, variants: [{ history: [10414, { id: 1053, set: 1 }] }] },
      widgetNotes: {}
    }
  ]
};

test('Maxroll planner profiles convert to build presets with passives, items, gems and notes', () => {
  const converted = convertMaxrollPlanner({ id: 'test', name: 'Test Planner', data: JSON.stringify(raw) });
  const data = parsePobBuild(converted.xml);
  assert.equal(data.build.className, 'Shadow');
  assert.equal(data.build.ascendClassName, 'Assassin');
  assert.equal(data.build.level, 90);
  assert.deepEqual(data.treeSpecs.map((spec) => spec.title), ['Leveling', 'Maps']);
  assert.equal(data.treeSpecs[0].nodeCount, 2);
  assert.equal(data.treeSpecs[1].nodeCount, 2);
  assert.deepEqual(data.treeSpecs[1].weaponSetNodeIds, { 1: [1053] }, 'set:1 is Weapon Set I, not a normal allocation');
  assert.deepEqual(data.itemSets[0].slots.map((slot) => slot.name), ['Weapon 1']);
  assert.equal(data.itemSets[1].slots.length, 2);
  assert.match(data.itemSets[0].slots[0].raw, /^Rarity: RARE\nPhantom Kris\nPhantom Kris\nItem Level: 50\nImplicits: 1\n\+7 to Maximum Darkness\n179% increased Physical Damage/m);
  assert.equal(data.itemSets[1].slots[1].raw.startsWith('Rarity: UNIQUE\nMageblood\n'), true);
  assert.deepEqual(data.skillSets[0].groups[0].gems.map((gem) => [gem.name, gem.support]), [['Shroud', false], ['Conceal', true]]);
  assert.equal(data.activeTreeSpecId, '2');
  assert.match(data.notes, /Planner introduction\./);
  assert.match(data.notes, /Leveling — Passives notes\nTake the defenses first\./);
});

test('Maxroll replay keeps set-tagged allocations separate through add/remove operations', () => {
  const history = [
    10,
    { id: 20, set: 1 },
    { add: [{ id: 30, set: 2 }, 40] },
    { remove: [10, { id: 30, set: 2 }] },
    { id: 40, set: 3 }
  ];
  assert.deepEqual([...decodeHistoryState(history)], [[20, 1], [40, 3]]);
  assert.deepEqual(decodeHistory(history), [20, 40]);

  const profile = JSON.parse(JSON.stringify(raw));
  profile.profiles[1].passives.variants[0].history = history;
  const data = parsePobBuild(convertMaxrollPlanner({ id: 'sets', name: 'Sets', data: JSON.stringify(profile) }).xml);
  assert.deepEqual(data.treeSpecs[1].nodeIds, [20, 40]);
  assert.deepEqual(data.treeSpecs[1].weaponSetNodeIds, { 1: [20], 3: [40] });
});

test('Maxroll planner links are validated and Mobalytics rich-text guide notes are flattened', () => {
  assert.equal(parseMaxrollPlannerUrl('https://maxroll.gg/poe2/planner/s66a8402')?.id, 's66a8402');
  assert.equal(parseMaxrollPlannerUrl('https://maxroll.gg/poe2/planner/community-builds'), null);
  assert.equal(parseMaxrollPlannerUrl('https://example.com/poe2/planner/s66a8402'), null);
  const notes = extractMobalyticsGuideNotes({
    content: [{ data: { title: 'Build Overview', simplifiedContent: { value: slate(
      paragraph(text('A clear guide.')),
      { type: 'list', listType: 'bullet', children: [{ type: 'listitem', children: [text('First point')] }] }
    ) } } }]
  });
  assert.match(notes, /Build Overview/);
  assert.match(notes, /A clear guide\./);
  assert.match(notes, /• First point/);
});

test('Maxroll structured item stats reconstruct exact final Evasion and Energy Shield from the item payload', () => {
  const doomSkin = {
    base: 'Metadata/Items/Armours/BodyArmours/FourBodyDexInt11',
    rarity: 'rare', ilvl: 81, quality: 20, name: 'Doom Skin',
    properties: { evasion: 234, energy_shield: 72 },
    stats: {
      implicit: { gain_X_tailwind_stacks_when_entering_stealth: 1 },
      explicit: { 'base_chaos_damage_resistance_%': 26, 'local_evasion_and_energy_shield_+%': 105, base_spirit_from_equipment: 56 },
      enchant: {},
      crafted: { 'base_lightning_damage_resistance_%': 34 },
      fractured: { 'base_fire_damage_resistance_%': 30, local_base_evasion_rating: 158, local_energy_shield: 48 },
      rune: { 'local_armour_and_evasion_and_energy_shield_+%': 20, 'curse_effect_on_self_+%': -50 }
    }
  };
  assert.deepEqual(maxrollDefenceStats(doomSkin), [
    { name: 'Evasion Rating', value: '1058' },
    { name: 'Energy Shield', value: '324' }
  ]);
  assert.deepEqual(maxrollDefenceStats({ ...doomSkin, quality: 0 }), [
    { name: 'Evasion Rating', value: '882' },
    { name: 'Energy Shield', value: '270' }
  ]);
  // Cross-check the same formula against a Mobalytics equipment payload whose
  // planner-reported final totals were 1433 Evasion / 435 Energy Shield.
  assert.deepEqual(maxrollDefenceStats({
    properties: { evasion: 234, energy_shield: 72 }, quality: 20,
    stats: {
      explicit: { 'local_evasion_and_energy_shield_+%': 139 },
      fractured: { local_base_evasion_rating: 194, local_energy_shield: 58 },
      rune: { 'local_armour_and_evasion_and_energy_shield_+%': 40 }
    }
  }), [{ name: 'Evasion Rating', value: '1433' }, { name: 'Energy Shield', value: '435' }]);
  assert.deepEqual(maxrollDefenceStats({ properties: { armour: 500 }, quality: 20, stats: { explicit: { 'local_physical_damage_reduction_rating_+%': 100 } } }), [
    { name: 'Armour', value: '1200' }
  ]);
  assert.deepEqual(maxrollDefenceStats({ properties: { evasion: 100, energy_shield: 50 }, quality: 0, stats: {
    explicit: { 'local_armour_and_evasion_and_energy_shield_+%': 20 },
    rune: { 'local_armour_and_evasion_and_energy_shield_+%': 20 }
  } }), [{ name: 'Evasion Rating', value: '140' }, { name: 'Energy Shield', value: '70' }]);
});

test('Maxroll planner conversion attaches source-backed equipment metadata for previews', () => {
  const item = {
    base: 'Metadata/Items/Armours/BodyArmours/FourBodyDexInt11',
    rarity: 'rare', ilvl: 81, quality: 20, name: 'Doom Skin',
    properties: { evasion: 234, energy_shield: 72 },
    stats: { fractured: { local_base_evasion_rating: 158, local_energy_shield: 48 }, explicit: { 'local_evasion_and_energy_shield_+%': 105 } },
    mods: { implicit: {}, fractured: { LocalBaseEvasionRatingAndEnergyShield8___: { local_base_evasion_rating: 158, local_energy_shield: 48 } }, explicit: { LocalIncreasedEvasionAndEnergyShield8: { 'local_evasion_and_energy_shield_+%': 105 } }, crafted: {}, desecrated: {}, enchant: {} }
  };
  const converted = convertMaxrollPlanner({
    name: 'Defence test', data: {
      items: { 1: item }, profiles: [{
        name: 'Endgame', ascendancy: 'Shadow1', equipment: { variants: [{ items: { BodyArmour: 1 } }] },
        skills: { steps: [{ skills: [] }] }, passives: { variants: [{ history: [] }] }
      }]
    }
  });
  const metadata = converted.itemMetadata.variants[0].slots['Body Armour'];
  assert.deepEqual(metadata.stats, [
    { name: 'Quality', value: '+20%' },
    { name: 'Evasion Rating', value: '964' },
    { name: 'Energy Shield', value: '295' },
    { name: 'Item Level', value: '81' }
  ]);
});

test('Maxroll unresolved stat records are recovered as real implicit/explicit lines instead of dropped', () => {
  const ring = maxrollItemMetadata({
    base: 'Metadata/Items/Rings/FourRing6',
    rarity: 'rare', ilvl: 83, quality: 0, name: 'Rage Spiral',
    properties: {}, stats: { implicit: {}, explicit: { 'base_chaos_damage_resistance_%': 11 } },
    mods: {
      implicit: {},
      explicit: { __missing_explicit__1419__: { 'base_chaos_damage_resistance_%': 11 } }
    }
  });
  assert.deepEqual(ring.implicitDescriptions, [
    { description: '+11% to Chaos Resistance', modifiers: ['implicit'] }
  ]);
  assert.equal(ring.explicitDescriptions.some((entry) => entry.description.includes('11%')), false);

  const jewel = maxrollItemMetadata({
    base: 'Metadata/Items/Jewels/JewelRadiusDex',
    rarity: 'rare', ilvl: 80, quality: 0,
    properties: {}, stats: { implicit: { local_jewel_effect_base_radius: 1000 }, explicit: { 'ambushing_skill_damage_+%': 3 } },
    mods: {
      implicit: {},
      explicit: { __missing_explicit__4848__: { 'ambushing_skill_damage_+%': 3 } }
    }
  });
  assert.match(jewel.explicitDescriptions.map((entry) => entry.description).join('\n'), /3% increased Damage with Ambushing Skills/);
});

test('Maxroll stat text uses fixed-point scaling and value-aware placeholder matching', () => {
  const metadata = maxrollItemMetadata({
    base: 'Metadata/Items/Weapons/OneHandWeapons/Daggers/FourDaggerUnique1',
    rarity: 'unique', ilvl: 82, quality: 20, stats: {}, mods: {
      explicit: {
        UniqueLocalIncreasedPhysicalDamagePercent1: { 'local_physical_damage_+%': 299 },
        UniqueLocalCriticalStrikeChance18: { local_critical_strike_chance: 739 },
        AddedLightningDamage5: { attack_minimum_added_lightning_damage: 1, attack_maximum_added_lightning_damage: 30 }
      },
      fractured: { JewelRadiusSlowEffectOnSelf: { 'base_slow_potency_+%': -4 } }
    }
  });
  const descriptions = metadata.explicitDescriptions.map((entry) => entry.description);
  assert.ok(descriptions.includes('+7.39% to Critical Hit Chance'), 'Maxroll stores local crit in hundredths of a percent');
  assert.ok(descriptions.includes('Adds 1 to 30 Lightning damage to Attacks'), 'fixed minimum plus ranged maximum must map to both stats');
  assert.ok(descriptions.includes('4% reduced Slowing Potency of Debuffs on You'), 'negative reduced stat must render as a positive magnitude');
  assert.equal(descriptions.some((line) => /739|\(5-7\.5\)|Adds 1 to 1|-\d+% reduced/.test(line)), false);
});
