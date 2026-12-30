import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DOMParser } from '@xmldom/xmldom';

globalThis.DOMParser = DOMParser;
const require = createRequire(import.meta.url);
const { parsePobBuild } = await import('../src/renderer/js/pob-parser.js');
const { buildNativeMobalyticsXml } = require('../src/main/mobalytics-native.js');
const { parseMobalyticsUrl, fetchMobalyticsPob } = require('../src/main/pob.js');

const variant = (name, extraPassives = []) => ({
  id: 'default-variant',
  export: {
    ascendancy: 'Shadow2',
    name,
    passives: [{ id: 'attack_speed25' }, { id: 'attack_speed25' }, ...extraPassives.map((id) => ({ id }))],
    inventory_slots: [
      { inventory_id: 'Weapon1', additional_text: 'Glass Shank\n1. 50% increased Physical Damage\n2. 5% increased Attack Speed' },
      { inventory_id: 'Helm1', unique_name: "Belmund's Bane" },
      { inventory_id: 'Flask1', slot_x: 0, additional_text: 'Lesser Life Flask' },
      { inventory_id: 'Charm1', slot_x: 0, additional_text: 'Sapphire Charm' }
    ],
    skills: [
      { id: 'Metadata/Items/Gems/SkillGemWhirlingBlades', support_skills: [{ id: 'Metadata/Items/Gems/SupportGemBrutalityTwo' }] }
    ]
  },
  skillGems: { gems: [{ activeSkill: { name: 'Whirling Blades', level: 5 }, subSkills: [{ gemSlug: 'brutality-ii' }] }] }
});

test('native Mobalytics exports convert into viewer presets with mapped passives, items and gems', () => {
  const xml = buildNativeMobalyticsXml([
    variant('⭐Mapping'),
    variant('🔰Levels 1-21', ['attack_damage1', 'lightning42'])
  ]);
  const data = parsePobBuild(xml);
  assert.equal(data.game, 'poe2');
  assert.equal(data.build.className, 'Shadow');
  assert.equal(data.build.ascendClassName, 'Infiltrator');
  assert.deepEqual(Object.keys(data.build.stats), []);
  assert.equal(data.itemSets.length, 2);
  assert.equal(data.skillSets.length, 2);
  assert.equal(data.treeSpecs.length, 2);
  assert.equal(data.itemSets[0].title, '⭐Mapping');
  assert.deepEqual(data.itemSets[0].slots.map((slot) => slot.name), ['Weapon 1', 'Helmet', 'Flask 1', 'Charm 1']);
  assert.match(data.itemSets[0].slots[0].raw, /^Rarity: RARE\nGlass Shank\nGlass Shank\nImplicits: 0\n50% increased Physical Damage/m);
  assert.match(data.itemSets[0].slots[1].raw, /^Rarity: UNIQUE\nBelmund's Bane/m);
  assert.equal(data.treeSpecs[0].treeVersion, '1_0');
  assert.equal(data.treeSpecs[0].nodeCount, 1, 'duplicate native passive entries are de-duplicated');
  assert.equal(data.treeSpecs[0].nodeIds[0], 10364, 'attack_speed25 maps to its PoE2 node hash');
  assert.equal(data.treeSpecs[1].nodeCount, 3);
  const gems = data.skillSets[0].groups[0].gems;
  assert.deepEqual(gems.map((gem) => gem.name), ['Whirling Blades', 'Brutality II']);
  assert.deepEqual(gems.map((gem) => gem.support), [false, true]);
  assert.equal(gems[0].level, 5);
});

test('Mobalytics weapon_set passives keep their set; a normal duplicate overrides the set tag', () => {
  const withSets = variant('Sets');
  withSets.export.passives.push(
    { id: 'attack_damage1', weapon_set: 1 },
    { id: 'lightning42', weapon_set: 2 },
    { id: 'attack_speed25', weapon_set: 1 }
  );
  const data = parsePobBuild(buildNativeMobalyticsXml([withSets]));
  const spec = data.treeSpecs[0];
  assert.deepEqual(spec.weaponSetNodeIds, { 1: [7576], 2: [36778] });
  assert.ok(!spec.weaponSetNodeIds[1].includes(10364), 'attack_speed25 is already a normal passive');
  assert.deepEqual(spec.nodeIds, [10364, 7576, 36778]);
});

test('structured Mobalytics passiveTree wins over polluted exportToGame passives', () => {
  const startHere = variant('🔰Start Here');
  startHere.export.passives = [
    { id: 'attack_speed25' },
    { id: 'attack_damage1' },
    { id: 'lightning42' } // disconnected-looking attribute-pick noise from the old export
  ];
  startHere.passiveTree = {
    mainTree: { selectedSlugs: ['node-10364', 'node-7576'] },
    ascendancyTree: { selectedSlugs: ['node-4991'] },
    set1Tree: { selectedSlugs: ['node-42857'] },
    set2Tree: { selectedSlugs: ['node-33866', 'node-10364'] }
  };
  const data = parsePobBuild(buildNativeMobalyticsXml([startHere]));
  const spec = data.treeSpecs[0];
  assert.deepEqual(spec.nodeIds, [10364, 7576, 4991, 42857, 33866]);
  assert.deepEqual(spec.weaponSetNodeIds, { 1: [42857], 2: [33866] });
  assert.ok(!spec.nodeIds.includes(36778), 'obsolete exportToGame passives must not leak into the structured tree');
  assert.equal(spec.nodeCount, 5);
});

test('a guide without top-level PoB code falls back to native exportToGame variants', async () => {
  const calls = [];
  const fetchImpl = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body.operationName);
    if (body.operationName === 'NyxihMobalyticsBuild') {
      return { ok: true, status: 200, json: async () => ({ data: { poe2: { documents: { userGeneratedDocumentBySlug: {
        error: null,
        data: { id: 'doc-1', data: { name: 'Native guide', pobCode: null } }
      } } } } }) };
    }
    if (body.operationName === 'NyxihMobalyticsNative') {
      return { ok: true, status: 200, json: async () => ({ data: { poe2: { documents: { userGeneratedDocumentById: {
        error: null,
        data: { data: { buildVariants: { values: [
          { id: '3', skillGems: { gems: [{ activeSkill: { name: 'Whirling Blades', level: 5 }, subSkills: [{ gemSlug: 'brutality-ii' }] }] } }
        ] } } }
      } } } } }) };
    }
    if (body.operationName === 'ExportBuild') {
      const exportJson = variant('⭐Mapping').export;
      return { ok: true, status: 200, json: async () => ({ data: { poe2: { documents: { userGeneratedDocumentById: {
        error: null, data: { exportToGame: JSON.stringify(exportJson) }
      } } } } }) };
    }
    if (body.operationName === 'NyxihMobalyticsEquipment') {
      const data = { poe2: { documents: { userGeneratedDocumentBySlug: {
        error: null,
        data: { data: { buildVariants: { values: [{
          id: '3',
          equipment: { body: { commonItem: {
            name: 'Reckoner Jacket', itemClassSlug: 'body-armour',
            stats: [{ name: 'Evasion Rating', value: '1433' }, { name: 'Energy Shield', value: '435' }],
            requirements: [{ name: 'Level', value: '62' }],
            explicitDescriptions: [{ description: '+194 to Evasion Rating', modifiers: [] }],
            implicitDescriptions: []
          }, runes: [] } }
        }] } } }
      } } } };
      return { ok: true, status: 200, json: async () => ({ data }) };
    }
    throw new Error(`unexpected operation ${body.operationName}`);
  };
  const result = await fetchMobalyticsPob(parseMobalyticsUrl('https://mobalytics.gg/poe-2/builds/native-guide-without-code'), { fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.format, 'mobalytics-native');
  assert.equal(result.source, 'mobalytics');
  assert.equal(result.game, 'poe2');
  assert.equal(calls[0], 'NyxihMobalyticsBuild');
  assert.equal(calls[1], 'Poe2UgNormalDocumentByIdQuery', 'the guide notes query is attempted after the document lookup');
  assert.ok(calls.includes('NyxihMobalyticsNative'));
  assert.ok(calls.includes('ExportBuild'));
  assert.ok(calls.includes('NyxihMobalyticsEquipment'));
  assert.equal(result.itemMetadata.variants.length, 1);
  assert.equal(result.itemMetadata.variants[0].id, '3');
  assert.deepEqual(result.itemMetadata.variants[0].slots['Body Armour'].stats, [
    { name: 'Evasion Rating', value: '1433' },
    { name: 'Energy Shield', value: '435' }
  ]);
  const data = parsePobBuild(result.xml);
  assert.equal(data.treeSpecs[0].nodeIds[0], 10364);
});
