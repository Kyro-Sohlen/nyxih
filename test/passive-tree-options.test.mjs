import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { DOMParser } from '@xmldom/xmldom';
import { parsePobBuild } from '../src/renderer/js/pob-parser.js';
import { resolvePassiveNode, resolvePassiveTree } from '../src/renderer/js/passive-tree-options.js';

globalThis.DOMParser = DOMParser;
const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const tree = JSON.parse(read('data/poe2/passive-tree-dots.json'));
const options = JSON.parse(read('data/poe2/passive-tree-node-options.json'));
const node = (id) => tree.nodes.find((entry) => entry[0] === id);
const { passiveTree } = createRequire(import.meta.url)('../src/main/pob-data.js');

test('PoE2 class and ascendancy switchable nodes use the build-specific name, stats and icon', () => {
  assert.equal(Object.keys(options.switchable).length, 175);
  assert.equal(Object.keys(options.variants).length, 21);
  assert.equal(Object.keys(options.attributes).length, 305);
  const base = node(36479);
  assert.equal(base[4], 'Essence of the Storm');
  const shadow = resolvePassiveNode(base, options, { className: 'Shadow', ascendancyName: 'Infiltrator' });
  assert.equal(shadow[0], base[0], 'allocation stays on the base tree node id');
  assert.equal(shadow[4], 'Weak Points');
  assert.equal(shadow[5], "16% increased Damage if your Hits have Extracted Impale in the past 8 seconds\n16% increased Damage if you've inflicted a Damaging Ailment in the past 8 seconds\n10% increased Duration of Damaging Ailments on Enemies");
  assert.equal(shadow[11], 'Art/2DArt/SkillIcons/passives/DexterityImpaleNotable.dds');
  assert.equal(base[4], 'Essence of the Storm', 'resolution never mutates cached base rows');
  assert.equal(resolvePassiveNode(base, options, { className: 'Witch' })[4], 'Essence of the Storm');
  const abyssal = resolvePassiveNode(node(59), options, { className: 'Witch', ascendancyName: 'Abyssal Lich' });
  assert.equal(abyssal[6], 'Abyssal Lich');
  assert.equal(abyssal[13].alloc, 'Abyssal LichFrameSmallAllocated');
});

test('every class and ascendancy selector in the option table resolves its replacement', () => {
  const selectors = new Set();
  let replacements = 0;
  for (const [id, bySelector] of Object.entries(options.switchable)) {
    const base = node(Number(id));
    for (const [selector, expected] of Object.entries(bySelector)) {
      selectors.add(selector);
      const context = selector === 'Abyssal Lich'
        ? { className: 'Witch', ascendancyName: selector }
        : { className: selector };
      const resolved = resolvePassiveNode(base, options, context);
      assert.equal(resolved[0], base[0], `${selector} keeps base allocation id ${id}`);
      if (expected.name) assert.equal(resolved[4], expected.name, `${selector} name ${id}`);
      if (expected.stats !== undefined) assert.equal(resolved[5], expected.stats, `${selector} stats ${id}`);
      if (expected.icon) assert.equal(resolved[11], expected.icon, `${selector} icon ${id}`);
      if (expected.ascendancyName) assert.equal(resolved[6], expected.ascendancyName, `${selector} ascendancy ${id}`);
      if (expected.overlay) assert.deepEqual(resolved[13], expected.overlay, `${selector} overlay ${id}`);
      replacements += 1;
    }
  }
  assert.deepEqual([...selectors].sort(), ['Abyssal Lich', 'Druid', 'Duelist', 'Huntress', 'Shadow', 'Warrior', 'Witch']);
  assert.equal(replacements, 175, 'all 175 switchable nodes are covered by a class or ascendancy selector');
});

test('the passiveTree IPC payload carries the option manifest and the refreshed base tree', () => {
  const loaded = passiveTree('poe2', '1_0');
  assert.equal(loaded.ok, true);
  assert.equal(loaded.nodes.length, 5458);
  assert.equal(loaded.nodeOptions.switchable['36479'].Shadow.name, 'Weak Points');
  assert.equal(loaded.nodeOptions.variants['11312'].length, 2);
  assert.equal(loaded.nodeOptions.attributes['21746'].find((entry) => entry.name === 'Dexterity').stats, '+5 to Dexterity');
});

test('PoB2 XML VariantOverride and AttributeOverride reach display metadata', () => {
  const xml = `<PathOfBuilding2><Build level="95" className="Shadow" ascendClassName="Assassin" targetVersion="1_0" />
    <Tree activeSpec="1"><Spec id="1" title="Endgame" treeVersion="1_0" classId="4" nodes="36479,11312,21746">
      <Overrides><AttributeOverride strNodes="" dexNodes="21746" intNodes="" />
        <VariantOverride nodeId="11312" effectId="7897" /></Overrides>
    </Spec></Tree></PathOfBuilding2>`;
  const data = parsePobBuild(xml);
  const spec = data.treeSpecs[0];
  assert.deepEqual(spec.variantOverrides, { 11312: 7897 });
  assert.deepEqual(spec.attributeOverrides, { 21746: 'Dexterity' });
  const variant = resolvePassiveNode(node(11312), options, spec);
  assert.equal(variant[4], 'Elusive Shade');
  assert.match(variant[5], /Deflect all Hits while in Stealth/);
  const attribute = resolvePassiveNode(node(21746), options, {
    className: 'Shadow',
    ascendancyName: 'Assassin',
    attributeOverrides: spec.attributeOverrides
  });
  assert.equal(attribute[4], 'Dexterity');
  assert.equal(attribute[5], '+5 to Dexterity');
  const resolvedTree = resolvePassiveTree({ ...tree, nodeOptions: options }, {
    data: { build: { className: 'Shadow', ascendClassName: 'Infiltrator' } }
  }, { variantOverrides: {}, attributeOverrides: {} });
  assert.equal(resolvedTree.nodes.find((entry) => entry[0] === 36479)[4], 'Weak Points');
  assert.equal(tree.nodes.find((entry) => entry[0] === 36479)[4], 'Essence of the Storm');
});

test('Refreshed PoE2 tree rows clean GGG markup and retain all class art', () => {
  assert.equal(tree.nodes.length, 5458);
  assert.equal(tree.officialPlaceholderNodes, 172);
  assert.equal(tree.campaignRewardNodes, 19);
  assert.equal(tree.nodes.filter((entry) => entry[15] === true).length, 19);
  assert.equal(tree.nodes.some((entry) => /[<>\[\]{}]/.test(entry[4])), false, 'names have no visible GGG markup');
  assert.equal(tree.nodes.some((entry) => /<[^>]+>|\[[^\]]+\]/.test(entry[5])), false, 'stats have no visible GGG markup');
  assert.equal(node(344)[4], 'Jewel Socket');
  assert.equal(node(9994)[4], 'Invoker');
  const art = JSON.parse(read('data/poe2/tree-art.json'));
  assert.ok(art.sheets.skills.sprites['Art/2DArt/SkillIcons/passives/DexterityImpaleNotable.dds']);
  assert.ok(art.sheets.frame.sprites['Abyssal LichFrameSmallAllocated']);
});
