import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { orbitAngleDegrees, orbitAngleRadians } from '../src/renderer/js/passive-tree-orbit.js';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
const { inferPobItemClass, preparePobItemText } = require('../src/main/pob.js');

test('shipped base-class maps classify PoB items when the dev game exports are absent from the installer', () => {
  const pkg = readJson('package.json');
  assert.ok(pkg.build.files.includes('data/**/*'));
  assert.equal(pkg.build.files.includes('data/**/*'), true);
  assert.equal(pkg.build.files.includes('!data/poe2/game/**'), true, 'full game exports are intentionally excluded');
  for (const game of ['poe1', 'poe2']) {
    const map = readJson(`data/${game}/base-classes.json`);
    assert.ok(Object.keys(map).length > 4000, `${game} compact base-class map is present`);
  }
  const cases = [
    ['poe2', 'Rarity: MAGIC\nHumming Bloodletting Dagger\nBloodletting Dagger\nImplicits: 0\nAdds 1 to 5 Lightning Damage', 'Daggers'],
    ['poe2', 'Rarity: UNIQUE\nMjölner\nTorment Club\nImplicits: 0\n+1 to Level of all Lightning Skill Gems', 'One Hand Maces'],
    ['poe2', 'Rarity: MAGIC\nSmoke Amulet\nStellar Amulet\nImplicits: 0\n+10 to maximum Life', 'Amulets'],
    ['poe2', 'Rarity: RARE\nExample Mask\nFace Mask\nImplicits: 0\n+10 to maximum Life', 'Helmets'],
    ['poe1', 'Rarity: RARE\nSorrow Goad\nKinetic Wand\nImplicits: 0\n+1 to Level of all Skill Gems', 'Wands'],
    ['poe1', 'Rarity: RARE\nExample\nIron Ring\nImplicits: 0\n+10% to Fire Resistance', 'Rings']
  ];
  for (const [game, raw, expected] of cases) {
    assert.equal(inferPobItemClass(raw, game), expected);
    const prepared = preparePobItemText(raw, game);
    assert.equal(prepared.ok, true);
    assert.match(prepared.text, new RegExp(`^Item Class: ${expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n`));
  }
  assert.equal(preparePobItemText('Rarity: RARE\nMystery\nNot A Real Base', 'poe2').ok, false);
});

test('gem metadata carries descriptions, tags, icons and the Uncut Support Gem tier', () => {
  const poe2 = readJson('data/poe2/gem-info.json');
  const cluster = poe2['Metadata/Items/Gems/SkillGemClusterTrap'];
  assert.equal(cluster.type, 'active');
  assert.match(cluster.description, /Throw a Trap/);
  assert.equal(cluster.tags.includes('Trap'), true);
  assert.match(cluster.icon, /^https:\/\/cdn\.poe2db\.tw\//);
  const brutality = poe2['Metadata/Items/Gems/SkillGemBrutalitySupportTwo'];
  assert.equal(brutality.type, 'support');
  assert.equal(brutality.tier, 2);
  assert.equal(brutality.uncutText, 'Uncut Support Gem · Level 2 or higher');
  assert.match(brutality.description, /Supports any Skill/);
  assert.match(brutality.icon, /BrutalitySupportGem\.webp$/);
  const rearm = poe2['Metadata/Items/Gems/SkillGemRearmSupportTwo'];
  assert.equal(rearm.tier, 5, 'Rearm II is tier 5, not tier 2');
  assert.match(rearm.uncutText, /Level 5 or higher/);
  assert.equal(brutality.maxLevel, 1);
  assert.equal(cluster.maxLevel, 20);

  const poe1 = readJson('data/poe1/gem-info.json');
  const fireball = poe1['Metadata/Items/Gems/SkillGemFireball'];
  assert.equal(fireball.type, 'active');
  assert.match(fireball.description, /fire/i);
  assert.match(fireball.icon, /^https:\/\/web\.poecdn\.com\//);
  assert.equal(fireball.uncutText, undefined, 'Uncut Support Gems are a PoE2 mechanic');
  const support = Object.values(poe1).find((entry) => entry.type === 'support' && /Brutality/.test(entry.name));
  assert.ok(support && support.description, 'PoE1 support descriptions are present');
  assert.equal(support.uncutText, undefined, 'PoE1 supports are ordinary tradeable Support Gems, not uncut gems');
  assert.equal(Object.values(poe1).some((entry) => entry.uncutText), false, 'no PoE1 gem carries a PoE2 uncut-gem callout');
});

test('passive maps contain positions, kinds, names, effects, edges and compact art references without embedded image data', () => {
  for (const [game, minNodes, minEdges] of [
    ['poe1', 2800, 2700],
    ['poe2', 5000, 5500]
  ]) {
    const file = readJson(`data/${game}/passive-tree-dots.json`);
    assert.equal(file.nodes.length >= minNodes, true, `${game} has nodes`);
    assert.equal(file.edges.length >= minEdges, true, `${game} has edges`);
    assert.equal(file.kinds.includes('keystone'), true);
    assert.equal(typeof file.bounds.minX, 'number');
    assert.equal(file.bounds.maxX > file.bounds.minX, true);
    assert.equal(file.groups.length > 0, true);
    assert.equal(file.orbitRadii.length, file.skillsPerOrbit.length);
    const byHash = new Set(file.nodes.map((node) => node[0]));
    assert.equal(file.nodes.every((node) => node.length >= 13 && Number.isFinite(node[1]) && Number.isFinite(node[2])), true);
    assert.equal(file.nodes.every((node) => file.groups[node[8]] && Number.isInteger(node[9]) && Number.isInteger(node[10])), true);
    assert.equal(file.nodes.every((node) => typeof node[4] === 'string' && node[4].length > 0), true);
    assert.equal(file.nodes.every((node) => file.kinds[node[3]]), true);
    assert.equal(file.edges.every(([a, b]) => byHash.has(a) && byHash.has(b)), true);
    const keystone = file.nodes.find((node) => file.kinds[node[3]] === 'keystone' && /Fire|Shield|Blood|Oath/i.test(node[4]));
    assert.ok(keystone, `${game} has a named keystone with effect text`);
    assert.ok(keystone[5].length > 10);
    assert.equal(/<svg|<img|data:image|https?:\/\//.test(JSON.stringify(file)), false, 'tree dots ship no artwork');
    assert.equal(typeof keystone[11], 'string');
    assert.equal(fs.statSync(path.join(root, `data/${game}/passive-tree-dots.json`)).size < (game === 'poe2' ? 1500 : 1150) * 1024, true);
  }
});

test('PoE2 ships official GGG/PoB tree art sheets and exact connection-orbit metadata for the canvas', () => {
  const manifest = readJson('data/poe2/tree-art.json');
  for (const [key, minimum] of [['skills', 602], ['frame', 124], ['groupBackground', 2], ['mastery', 63]]) {
    assert.ok(manifest.sheets[key], `${key} sprite sheet is mapped`);
    assert.ok(manifest.sheets[key].width > 0 && manifest.sheets[key].height > 0);
    assert.ok(Object.keys(manifest.sheets[key].sprites).length >= minimum, `${key} has real sprite coordinates`);
  }
  const baseFiles = Object.values(manifest.sheets).map((sheet) => sheet.file);
  for (const cls of ['druid', 'duelist', 'huntress', 'mercenary', 'monk', 'ranger', 'shadow', 'sorceress', 'warrior', 'witch']) {
    assert.ok(manifest.classBackgrounds[cls], `${cls} class portrait sheet is available`);
  }
  assert.equal(Object.keys(manifest.classGroups).length, 10, 'current installed PoB2 has ten classes incl. Druid');
  assert.ok(manifest.classGroups.druid.ascendancies.length >= 2, 'Druid ascendancy portraits exist');
  assert.equal(manifest.classGroups.monk.ascendancies.find((asc) => asc.name === 'Acolyte of Chayula').sprite, 'Class3', 'Acolyte of Chayula points at its own atlas cell (not Invoker)');
  assert.ok(manifest.classBackgrounds.monk.sprites.Class3, 'Acolyte of Chayula portrait cell is present');
  assert.ok(manifest.classBackgrounds.monk.sprites.Class0, 'Monk base portrait stays at Class0');
  for (const file of [...baseFiles, ...Object.values(manifest.classBackgrounds).map((entry) => entry.file)]) {
    const stat = fs.statSync(path.join(root, 'src', 'renderer', 'assets', 'tree-poe2', file));
    assert.ok(stat.size > 50_000, `${file} art sheet is present`);
  }
  const tree = readJson('data/poe2/passive-tree-dots.json');
  const iconPaths = tree.nodes.filter((node) => node[11]).length;
  const masteryNodes = tree.nodes.filter((node) => tree.kinds[node[3]] === 'mastery');
  assert.ok(iconPaths > 5350, 'current nodes reference the icon sprite sheet');
  assert.equal(tree.officialNamedNodes, 5458, 'nodes come from the named rows of the official GGG export');
  assert.equal(tree.officialPlaceholderNodes, 172, 'unnamed unreleased placeholder records are excluded');
  assert.equal(tree.campaignNodes, 0, 'the refreshed official export now includes the campaign stat records');
  assert.equal(tree.campaignRewardNodes, 19, 'the campaign reward-disc flag still covers the 19 centre nodes');
  assert.match(tree.source, /GGG official grindinggear\/poe2-skilltree-export data\.json/);
  assert.ok(masteryNodes.filter((node) => manifest.sheets.mastery.sprites[node[12]]).length > 300, 'mastery patterns resolve in the official sheet');
  assert.ok(tree.nodes.find((node) => node[4] === 'Avatar of Fire')[11].endsWith('KeystoneAvatarOfFire.dds'));
  assert.equal(manifest.sheets.frame.sprites.PathfinderFrameSmallNormal[2], 159, 'official thick ascendancy small frame is used');
  assert.equal(manifest.sheets.frame.sprites.LichFrameLargeNormal[3], 204, 'official ascendancy notable frame is used');
  assert.equal(manifest.sheets.frame.sprites.AscendancyMiddle[2], 90, 'ascendancy start medallion overlay is mapped');
  assert.ok(tree.nodes.every((node) => node[13] === null || typeof node[13].alloc === 'string'));
  assert.equal(tree.nodes.find((node) => node[0] === 7753)[15], true, 'campaign stat node is restored with its quest-reward disc flag');
  assert.equal(tree.nodes.filter((node) => node[15] === true).length, 19, 'only the 19 in-game campaign stat nodes carry the reward-disc flag');
  assert.ok(tree.edges.some((edge) => edge.length >= 3 && edge[2] !== 0), 'official connection.orbit values are preserved for curved connectors');
  assert.ok(tree.edges.some((edge) => edge.length === 5 && Number.isFinite(edge[3]) && Number.isFinite(edge[4])), 'official precomputed orbitX/orbitY centres are carried for curved edges');
});

test('passive tree orbit angles use the official non-uniform 16 and 40 node orbits', () => {
  assert.deepEqual(orbitAngleDegrees(16), [
    0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330
  ]);
  assert.deepEqual(orbitAngleDegrees(40), [
    0, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 135, 140, 150, 160, 170, 180,
    190, 200, 210, 220, 225, 230, 240, 250, 260, 270, 280, 290, 300, 310, 315, 320, 330, 340, 350
  ]);
  assert.equal(orbitAngleDegrees(24)[1], 15);
  assert.ok(Math.abs(orbitAngleRadians(16, 1) - Math.PI / 6) < 1e-12);
  const poe1 = readJson('data/poe1/passive-tree-dots.json');
  for (const [count, position, official, uniform] of [
    [16, 1, 30, 22.5],
    [40, 6, 50, 54]
  ]) {
    const node = poe1.nodes.find(
      (entry) => poe1.skillsPerOrbit[entry[9]] === count && entry[10] === position
    );
    assert.ok(node, `PoE1 has a ${count}-node orbit node at position ${position}`);
    const center = poe1.groups[node[8]];
    const angle = (Math.atan2(node[1] - center[0], -(node[2] - center[1])) * 180) / Math.PI;
    const normalized = (angle + 360) % 360;
    assert.ok(Math.abs(normalized - official) < 0.02, `node angle ${normalized} matches official ${official}`);
    assert.ok(Math.abs(normalized - uniform) > 0.5, 'old uniform formula would be visibly wrong');
  }
});
