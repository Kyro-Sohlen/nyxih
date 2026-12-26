import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/renderer/js/builds.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../src/renderer/styles/builds.css', import.meta.url), 'utf8');

test('weapon-set tree palette follows PoB2: normal gold, set I red, set II green, set III blue', () => {
  assert.match(source, /const TREE_WEAPON_SET_COLORS = \{ 1: '#DD0022', 2: '#33FF77', 3: '#40A0FF' \};/);
  assert.match(source, /const TREE_WEAPON_SET_LABELS = \{ 1: 'Weapon Set I', 2: 'Weapon Set II', 3: 'Weapon Set III' \};/);
  const helperStart = source.indexOf("// Path of Building 2's colorCodes.WEAPONSET1/2/3.");
  const helperEnd = source.indexOf('function hydrateTreeData', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const helpers = new Function(
    `${source.slice(helperStart, helperEnd)}\nreturn { TREE_WEAPON_SET_COLORS, treeWeaponSetModes, treeWeaponSetLegendHtml };`
  )();
  const modes = helpers.treeWeaponSetModes({
    weaponSetNodeIds: { 1: [10, 20], 2: [30], 3: [40] }
  });
  assert.deepEqual([...modes], [[10, 1], [20, 1], [30, 2], [40, 3]]);
  const legend = helpers.treeWeaponSetLegendHtml(modes);
  assert.match(legend, /kind-weapon-set-1[^>]*><\/i>Weapon Set I/);
  assert.match(legend, /kind-weapon-set-2[^>]*><\/i>Weapon Set II/);
  assert.match(legend, /kind-weapon-set-3[^>]*><\/i>Weapon Set III/);
  assert.doesNotMatch(helpers.treeWeaponSetLegendHtml(new Map()), /Weapon Set/);
});

test('both passive-tree renderers color weapon-set nodes and connectors independently of normal gold passives', () => {
  // SVG dot renderer (used before the official artwork loads or when unavailable).
  assert.match(source, /const weaponSetClass = weaponSetMode \? ` is-weapon-set-\$\{weaponSetMode\}` : '';/);
  assert.match(source, /weaponSetEdges\.set\(mode/);
  assert.match(source, /class="pb-tree-edges is-allocated is-weapon-set-\$\{mode\}" data-weapon-set="\$\{mode\}"/);
  assert.match(source, /treeWeaponSetLegendHtml\(weaponSetModes\)/);

  // Canvas artwork renderer: active node frame sprites are recoloured to the
  // set palette (not surrounded with huge glowing circles); connector paths
  // get the same palette at a subtle line weight.
  assert.match(source, /weaponSet: weaponSetModes\.get\(hash\) \|\| 0/);
  assert.match(source, /function tintTreeArtSprite\(image, rect, color\)/);
  assert.match(source, /const tinted = tintTreeArtSprite\(images\.frame, poe2Frame, weaponSetColor\)/);
  assert.match(source, /poe2FrameImage = tinted;\s*\n\s*poe2FrameRect = \[0, 0, tinted\.width, tinted\.height\]/);
  assert.doesNotMatch(source, /drawTreeWeaponSetRings/);
  assert.match(source, /const weaponSetColor = !isPoe1 && TREE_WEAPON_SET_COLORS\[connector\.weaponSet\];/);
  assert.match(source, /for \(const \[mode, path\] of Object\.entries\(runtime\.weaponSetPaths \|\| \{\}\)\)/);
  assert.match(source, /ctx\.lineWidth = 0\.46;/);
  assert.match(source, /ctx\.shadowBlur = 1\.15;/);
  assert.match(source, /canvas\.dataset\.weaponSet1Nodes/);
  assert.match(source, /canvas\.dataset\.weaponSet2Nodes/);
  assert.match(source, /canvas\.dataset\.weaponSet3Nodes/);
  assert.match(source, /weaponSetLabel ===|TREE_WEAPON_SET_LABELS\[weaponSet\]/);
  assert.match(source, /`\$\{weaponSetLabel\} only`/);
  assert.match(source, /JSON\.stringify\(spec\?\.weaponSetNodeIds \|\| \{\}\)/);

  // Static selectors use PoB2's exact WEAPONSET1/2/3 colours for nodes, links,
  // legends and the tooltip's "Weapon Set I only" status.
  for (const [set, color] of [[1, '#dd0022'], [2, '#33ff77'], [3, '#40a0ff']]) {
    assert.ok(css.includes(`.pb-tree-node.is-allocated.is-weapon-set-${set} { fill: ${color};`));
    assert.ok(css.includes(`.pb-tree-edges.is-allocated.is-weapon-set-${set} { stroke: ${color};`));
    assert.ok(css.includes(`.pb-tree-legend-dot.kind-weapon-set-${set}`));
  }
});
