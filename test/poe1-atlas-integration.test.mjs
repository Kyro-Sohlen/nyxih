import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { convertPoe1Atlas } from '../scripts/convert-poe1-atlas.mjs';
import {
  buildGraph, cleanPlan, emptyPlan, spent, spentByTree, toggleNode, pathTo,
  shareEncode, shareDecode
} from '../src/renderer/js/atlas-core.js';

const require = createRequire(import.meta.url);
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const exists = (file) => fs.existsSync(new URL(`../${file}`, import.meta.url));
const source = JSON.parse(read('data/poe1/atlas/tree.json'));
const tree = JSON.parse(read('data/poe1/atlas/normalized.json'));
const poe2 = JSON.parse(read('data/poe2/atlas/tree.json'));
const graph = buildGraph(tree);
const store = require('../src/main/atlas-store.js');

test('committed official PoE1 normalized tree is in sync with the converter and all sprite references resolve', () => {
  assert.deepEqual(tree, convertPoe1Atlas(source));
  assert.equal(tree.game, 'poe1');
  assert.equal(tree.patch, '3.30.0c');
  assert.equal(tree.pointBudget, 150);
  assert.deepEqual(tree.roots, [29045]);
  assert.equal(Object.keys(tree.nodes).length, 1118);
  assert.equal(tree.edges.length, 1052);

  const nodes = Object.values(tree.nodes);
  for (const node of nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y), `coordinates for ${node.id}`);
    assert.equal(typeof node.name, 'string');
    assert.ok(Array.isArray(node.stats));
    if (node.mastery) {
      assert.equal(node.allocatable, false);
      assert.equal(node.kind, 'mastery');
      assert.equal(graph.adjacency.get(node.hash).length, 0, `${node.id} mastery marker has no edges`);
    }
  }
  assert.equal(nodes.filter((node) => node.atlasRoot).length, 1);
  assert.equal(tree.nodes['29045'].atlasRoot, true);
  assert.equal(tree.nodes['29045'].name, 'Atlas Start');
  assert.equal(tree.nodes['29045'].iconKey, '');
  assert.equal(nodes.filter((node) => node.mastery).length, 149);
  for (const key of ['minX', 'minY', 'maxX', 'maxY']) assert.equal(tree.bounds[key], key.startsWith('min') ? Math.min(...nodes.map((node) => node[key === 'minX' ? 'x' : 'y'])) : Math.max(...nodes.map((node) => node[key === 'maxX' ? 'x' : 'y'])));
  assert.deepEqual(tree.sprites.normalActive.zoom, 0.5);
  assert.equal(tree.sprites.masteryOverlay.zoom, 1);
  for (const [name, sheet] of Object.entries(tree.sprites)) {
    assert.ok(sheet.file.startsWith('atlas-art-poe1/'), name);
    assert.ok(exists(`src/renderer/assets/${sheet.file}`), `${name}: ${sheet.file}`);
    assert.ok(sheet.coords && typeof sheet.coords === 'object');
  }
  for (const node of nodes) {
    if (node.atlasRoot) continue;
    if (node.mastery) {
      assert.ok(tree.sprites.mastery.coords[node.iconKey], `${node.id}: ${node.iconKey}`);
      continue;
    }
    const type = node.wormhole ? 'wormhole' : node.keystone ? 'keystone' : node.notable ? 'notable' : 'normal';
    const key = node.wormhole ? 'Wormhole' : node.iconKey;
    assert.ok(tree.sprites[`${type}Active`].coords[key], `${node.id}: active ${key}`);
    assert.ok(tree.sprites[`${type}Inactive`].coords[key], `${node.id}: inactive ${key}`);
  }
  for (const group of Object.values(tree.groups)) {
    if (!group.background?.image) continue;
    assert.ok(tree.sprites.groupBackground.coords[group.background.image], group.background.image);
  }
  for (const key of ['AtlasPassiveSkillScreenStart']) assert.ok(tree.sprites.startNode.coords[key]);
  assert.ok(tree.sprites.atlasBackground.coords.AtlasPassiveBackground);
  for (const key of ['PSSkillFrame', 'PSSkillFrameActive', 'PSSkillFrameHighlighted', 'NotableFrameAllocated', 'KeystoneFrameCanAllocate', 'WormholeFrameUnallocated']) {
    assert.ok(tree.sprites.frame.coords[key], key);
  }
});

test('PoE1 allocation reaches all real nodes, protects mastery markers and enforces the supplied 150 point budget', () => {
  const roots = [...graph.roots];
  const reachable = new Set(roots);
  const queue = [...roots];
  while (queue.length) {
    for (const next of graph.adjacency.get(queue.shift()) || []) {
      if (!tree.nodes[next].allocatable && tree.nodes[next].allocatable !== undefined) continue;
      if (!reachable.has(next)) { reachable.add(next); queue.push(next); }
    }
  }
  assert.equal(reachable.size, 969);
  assert.equal(Object.keys(tree.nodes).length - reachable.size, 149);

  const firstNode = [...graph.nodes.values()].find((node) => node.allocatable !== false && !node.atlasRoot);
  assert.ok(firstNode);
  const allocated = toggleNode(graph, emptyPlan(tree.patch), firstNode.hash);
  assert.equal(allocated.ok, true);
  assert.deepEqual(spentByTree(graph, allocated.plan), { Atlas: spent(graph, allocated.plan) });
  assert.equal(Object.prototype.hasOwnProperty.call(spentByTree(graph, allocated.plan), 'Breach'), false, 'no PoE2 wheel names leak into PoE1 counts');

  const mastery = [...graph.nodes.values()].find((node) => node.mastery);
  assert.equal(pathTo(graph, allocated.plan, mastery.hash), null);
  assert.deepEqual(toggleNode(graph, allocated.plan, mastery.hash), { ok: false, reason: 'unallocatable', plan: cleanPlan(graph, allocated.plan) });

  // Build exactly 150 connected, allocatable nodes by breadth-first expansion.
  const selected = [];
  const seen = new Set(roots);
  const expansion = [...roots];
  while (selected.length < 150) {
    const next = expansion.shift();
    assert.notEqual(next, undefined, 'enough connected PoE1 nodes must exist');
    for (const neighbor of graph.adjacency.get(next) || []) {
      if (seen.has(neighbor) || tree.nodes[neighbor].allocatable === false) continue;
      seen.add(neighbor);
      expansion.push(neighbor);
      selected.push(neighbor);
      if (selected.length === 150) break;
    }
  }
  const fullPlan = cleanPlan(graph, { nodes: selected, choices: {} });
  assert.equal(spent(graph, fullPlan), 150);
  const fullAllocated = new Set([...graph.roots, ...fullPlan.nodes]);
  const target = [...fullAllocated].flatMap((hash) => graph.adjacency.get(hash) || [])
    .map((hash) => graph.nodes.get(hash))
    .find((node) => node && node.allocatable !== false && !fullAllocated.has(node.hash));
  assert.ok(target, 'an unallocated adjacent node must remain at the budget edge');
  const over = toggleNode(graph, fullPlan, target.hash);
  assert.equal(over.ok, false);
  assert.equal(over.reason, 'budget');
  assert.equal(over.budget, 150);
  assert.equal(over.remaining, 0);
  assert.equal(over.needed, 1);
  assert.equal(spent(graph, over.plan), 150);
  assert.equal(over.plan.nodes.includes(target.hash), false);

  // A non-budget tree (the PoE2 official payload) remains uncapped.
  const p2Graph = buildGraph(poe2);
  assert.equal(poe2.pointBudget, null);
  const p2All = cleanPlan(p2Graph, { nodes: [...p2Graph.nodes.keys()].filter((hash) => !p2Graph.roots.has(hash)), choices: {} });
  assert.ok(spent(p2Graph, p2All) > 150);
});

test('PoE1 plan codes carry their game/patch and cannot be decoded against the PoE2 graph', () => {
  const firstNode = [...graph.nodes.values()].find((node) => node.allocatable !== false && !node.atlasRoot);
  const plan = toggleNode(graph, emptyPlan(tree.patch), firstNode.hash).plan;
  const code = shareEncode(graph, plan);
  const raw = JSON.parse(Buffer.from(code.slice('NYXATLAS1.'.length), 'base64url').toString('utf8'));
  assert.equal(raw.g, 'poe1');
  assert.equal(raw.p, '3.30.0c');
  const decoded = shareDecode(graph, code);
  assert.equal(decoded.ok, true);
  assert.deepEqual(decoded.plan.nodes, plan.nodes);
  assert.equal(shareDecode(buildGraph(poe2), code).ok, false);
});

test('Atlas store migrates PoE2 plans, isolates games, keeps per-game active plans and validates nodes per game', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-atlas-poe1-store-'));
  try {
    let state = store.read(dir);
    assert.equal(state.version, 2);
    assert.equal(state.plans.length, 1);
    assert.equal(state.plans[0].game, 'poe2');
    assert.deepEqual(state.activePlanIds, { poe2: 'atlas-default' });
    assert.equal(state.plans[0].patch, '1.0.1.2.2');

    const ensured = store.ensure(dir, 'poe1');
    assert.equal(ensured.plans.filter((plan) => plan.game === 'poe1').length, 1);
    assert.equal(ensured.plans.filter((plan) => plan.game === 'poe2').length, 1);
    const p1Default = ensured.plans.find((plan) => plan.game === 'poe1');
    assert.equal(p1Default.id, 'atlas-default-poe1');
    assert.equal(p1Default.patch, '3.30.0c');
    assert.equal(p1Default.name, 'My Atlas Plan');
    assert.equal(ensured.activePlanIds.poe1, p1Default.id);
    assert.equal(ensured.activePlanIds.poe2, 'atlas-default');

    const p1Only = [...graph.nodes.keys()].find((hash) => !store.tree.nodes[hash]);
    assert.ok(p1Only, 'a node unique to the PoE1 tree is needed for validation');
    const savedP1 = store.save(dir, { ...p1Default, id: 'poe1-test', name: 'Covens Atlas', nodes: [p1Only, 31, 25703], choices: {}, setup: { annotations: [{ id: 'a', x: 1, y: 2, text: 'PoE1 note', color: 'gold', size: 16 }] } });
    assert.equal(savedP1.ok, true);
    assert.equal(savedP1.plan.game, 'poe1');
    assert.equal(savedP1.plan.patch, '3.30.0c');
    assert.equal(savedP1.plan.nodes.includes(p1Only), true);
    assert.equal(savedP1.plan.nodes.includes(25703), false, 'PoE2-only node was rejected from the PoE1 plan');
    assert.equal(savedP1.state.activePlanIds.poe1, 'poe1-test');

    const p2Saved = store.save(dir, { ...state.plans[0], id: 'poe2-test', name: 'Waystones' });
    assert.equal(p2Saved.ok, true);
    assert.equal(p2Saved.state.activePlanIds.poe2, 'poe2-test');
    assert.equal(p2Saved.state.activePlanIds.poe1, 'poe1-test');
    assert.equal(store.setActive(dir, 'atlas-default').activePlanIds.poe1, 'poe1-test');
    assert.equal(store.setActive(dir, 'poe1-test').activePlanIds.poe2, 'atlas-default');
    assert.equal(store.setActive(dir, 'poe1-test').activePlanIds.poe1, 'poe1-test');

    const before = store.read(dir);
    const onlyP1Left = store.remove(dir, 'atlas-default-poe1');
    assert.equal(onlyP1Left.ok, true);
    assert.equal(store.remove(dir, 'poe1-test').ok, false, 'the last plan of a game must be kept even when another game has plans');
    const after = store.read(dir);
    assert.equal(after.plans.filter((plan) => plan.game === 'poe1').length, 1);
    assert.equal(after.plans.filter((plan) => plan.game === 'poe2').length, before.plans.filter((plan) => plan.game === 'poe2').length);

    fs.writeFileSync(path.join(dir, 'atlas-plans.json'), JSON.stringify({
      version: 1, activePlanId: 'legacy', plans: [{ id: 'legacy', name: 'Old plan', nodes: [], choices: {}, setup: {} }]
    }));
    state = store.read(dir);
    assert.equal(state.version, 2);
    assert.equal(state.plans[0].game, 'poe2');
    assert.equal(state.plans[0].patch, '1.0.1.2.2');
    assert.equal(state.activePlanIds.poe2, 'legacy');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('PoE2 subtree start art uses each official subtree icon instead of the repeated mastery blank or a generic frame', () => {
  const roots = Object.values(poe2.nodes).filter((node) => node.atlasRoot);
  assert.equal(roots.length, 7);
  assert.equal(new Set(roots.map((node) => node.icon)).size, 7, 'each root has distinct official start artwork');
  assert.equal(roots.some((node) => /masteryblank/.test(node.icon)), false);
  assert.equal(poe2.art.startIcons.length, 7);
  for (const start of poe2.art.startIcons) {
    assert.ok(exists(`src/renderer/assets/${start.file}`), start.file);
    assert.ok(start.src.startsWith('/art/atlas/ui/atlasscreen-'), start.src);
    const root = roots.find((node) => node.subTree === start.name);
    assert.ok(root, start.name);
    assert.equal(root.icon, start.file);
    assert.ok(fs.statSync(new URL(`../src/renderer/assets/${start.file}`, import.meta.url)).size > 0);
  }
  const rootBySubtree = Object.fromEntries(roots.map((node) => [node.subTree, node.icon]));
  assert.equal(rootBySubtree.General, 'atlas-art/atlasscreen-atlaspassiveskillscreenstart.webp');
  assert.equal(rootBySubtree.Ritual, 'atlas-art/atlasscreen-startingpointritualactive.webp');
  assert.equal(rootBySubtree.Breach, 'atlas-art/atlasscreen-startingpointbreachactive.webp');
  assert.equal(rootBySubtree.Delirium, 'atlas-art/atlasscreen-startingpointdeliriumactive.webp');
  assert.equal(rootBySubtree.Abyss, 'atlas-art/atlasscreen-startingpointabyssactive.webp');
  assert.equal(rootBySubtree.Incursion, 'atlas-art/atlasscreen-startingpointincursionactive.webp');
  assert.equal(rootBySubtree.Expedition, 'atlas-art/atlasscreen-startingpointexpeditionactive.webp');
  const js = read('src/renderer/js/atlas.js');
  assert.match(js, /const frameFile = n\.atlasRoot \? '' : tree\.art\?\.frames/);
  assert.match(read('scripts/build-atlas-dataset.mjs'), /kindIndex === 3 \? raw\.subtrees\[raw\.sub\[index\]\]\?\.icon/);
});

test('Farming Plans exposes a game selector and dedicated official-sprite renderer wiring', () => {
  const html = read('src/renderer/atlas.html');
  const js = read('src/renderer/js/atlas.js');
  const css = read('src/renderer/styles/atlas.css');
  for (const game of ['poe1', 'poe2']) assert.match(html, new RegExp(`data-atlas-game="${game}"`));
  assert.match(html, /id="atlas-game-tabs"[^>]*role="tablist"/);
  assert.match(html, /id="atlas-game-label"/);
  assert.match(css, /\.atlas-game-tabs \{ display: flex;/);
  assert.match(css, /\.atlas-setup\[hidden\] \{ display: none; \}/);
  assert.match(js, /function setAtlasContext\(game\)/);
  assert.match(js, /setup\.hidden = atlasGame === 'poe1'/);
  assert.match(js, /async function switchAtlasGame\(next/);
  assert.match(js, /localStorage\.getItem\('nyxih\.atlas\.game'\)/);
  assert.match(js, /function drawPoe1Sprite\(sheetName, key, point, alpha = 1, clipCircle = false\)/);
  assert.match(js, /drawPoe1Sprite\('atlasBackground', 'AtlasPassiveBackground', positions\.get\(root\.hash\), colors\.artAlpha, true\)/);
  assert.match(js, /drawPoe1Sprite\('atlasBackground', 'AtlasPassiveBackground'/);
  assert.match(js, /drawPoe1Sprite\('groupBackground', image/);
  assert.match(js, /drawPoe1Sprite\('startNode', 'AtlasPassiveSkillScreenStart'/);
  assert.match(js, /drawPoe1Sprite\('mastery', n\.iconKey/);
  assert.match(js, /window\.nyxih\.atlasEnsurePlan\?\.\(next\)/);
  assert.match(js, /game: atlasGame, queryBody: \{ query, sort: \{ price: 'asc' \} \}/);
  const preload = read('src/preload/preload.js'), ipc = read('src/main/ipc.js');
  assert.match(preload, /atlasTree: \(game\) => ipcRenderer\.invoke\('nyxih:atlas:tree', game \|\| ''\)/);
  assert.match(preload, /atlasEnsurePlan: \(game\) => ipcRenderer\.invoke\('nyxih:atlas:ensure-plan', game \|\| ''\)/);
  assert.match(ipc, /ipcMain\.handle\('nyxih:atlas:ensure-plan'/);
  assert.match(ipc, /ipcMain\.handle\('nyxih:atlas:tree', \(_event, game\)/);
});
