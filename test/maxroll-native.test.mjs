import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DOMParser } from '@xmldom/xmldom';

globalThis.DOMParser = DOMParser;
const require = createRequire(import.meta.url);
const { parsePobBuild } = await import('../src/renderer/js/pob-parser.js');
const { convertMaxrollPlanner } = require('../src/main/maxroll-native.js');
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
  assert.deepEqual(data.itemSets[0].slots.map((slot) => slot.name), ['Weapon 1']);
  assert.equal(data.itemSets[1].slots.length, 2);
  assert.match(data.itemSets[0].slots[0].raw, /^Rarity: RARE\nPhantom Kris\nPhantom Kris\nItem Level: 50\nImplicits: 1\n\+7 to Maximum Darkness\n179% increased Physical Damage/m);
  assert.equal(data.itemSets[1].slots[1].raw.startsWith('Rarity: UNIQUE\nMageblood\n'), true);
  assert.deepEqual(data.skillSets[0].groups[0].gems.map((gem) => [gem.name, gem.support]), [['Shroud', false], ['Conceal', true]]);
  assert.equal(data.activeTreeSpecId, '2');
  assert.match(data.notes, /Planner introduction\./);
  assert.match(data.notes, /Leveling — Passives notes\nTake the defenses first\./);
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
