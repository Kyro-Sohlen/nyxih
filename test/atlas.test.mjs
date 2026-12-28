import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildGraph, cleanPlan, emptyPlan, allocatedSet, spent, spentByTree, pathTo, toggleNode, setChoice, shareEncode, shareDecode, searchNodes, SUBTREES } from '../src/renderer/js/atlas-core.js';

const require = createRequire(import.meta.url);
const tree = JSON.parse(fs.readFileSync(new URL('../data/poe2/atlas/tree.json', import.meta.url), 'utf8'));
const store = require('../src/main/atlas-store.js');
const graph = buildGraph(tree);

test('current Atlas snapshot is complete, positioned and connected to all seven roots', () => {
  assert.equal(tree.patch, '1.0.1.2.2');
  assert.equal(graph.nodes.size, 281);
  assert.equal(tree.edges.length, 300);
  assert.equal(graph.roots.size, 7);
  assert.deepEqual([...new Set([...graph.nodes.values()].map((n) => n.subTree))].sort(), [...SUBTREES].sort());
  for (const n of graph.nodes.values()) { assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), n.id); assert.equal(graph.adjacency.get(n.hash).length > 0, true, n.id); }
  for (const hash of graph.nodes.keys()) assert.ok(pathTo(graph, emptyPlan(tree.patch), hash), `unreachable ${hash}`);
  assert.equal(Object.values(tree.nodes).filter((n) => n.atlasRoot).length, 7);
  assert.ok(Object.values(tree.nodes).filter((n) => n.choices).length >= 40);
});

test('ExileDB 1.0.1.2.2 wording, ordering and all 159 choose-one options are preserved', () => {
  const nodes = Object.values(tree.nodes);
  const choices = nodes.filter((n) => n.choices);
  assert.equal(choices.length, 49);
  assert.equal(choices.reduce((sum, n) => sum + n.choices.length, 0), 159);
  for (const node of choices) {
    assert.ok(node.choices.length >= 2, node.name);
    for (const option of node.choices) assert.ok(option.name && Array.isArray(option.stats), `${node.name}: ${option.name}`);
  }
  // The former prototype collapsed newlines and mixed stale July numbers.
  assert.deepEqual(nodes.find((n) => n.name === 'Mutating Monsters').stats, [
    '10% increased Quantity of Waystones dropped by Map Bosses',
    '+1 to maximum Monster Modifiers on Rare Monsters',
    'Each Monster Modifier grants at least 100% increased Rarity of Items Dropped',
    'Rare Monsters have 65% increased chance of Monster Modifiers',
    '10% increased Quantity of Tablets found'
  ]);
  assert.deepEqual(nodes.find((n) => n.name === 'Gift of the Cleansed').choices.map((c) => c.name), ['Shrines', 'Summoning Stones', 'Azmeri Spirits']);
  assert.deepEqual(nodes.find((n) => n.name === 'Recurring Nightmares').choices.map((c) => c.name), ['Always Different', 'Always the Same']);
  assert.deepEqual(nodes.find((n) => n.name === 'Nemesis Rising').choices.map((c) => c.name), ['Effectiveness', 'Monster Modifiers', 'Additional Rare Monster', 'Rarity']);
  assert.match(nodes.find((n) => n.name === 'Gift of the Cleansed').choices[2].stats[0], /100% increased chance to contain Azmeri Spirits/);
  assert.equal(nodes.find((n) => n.name === 'Mutating Monsters').choices, undefined, 'fixed-effect notables are not falsely turned into choice pickers');
});

test('Atlas editor exposes structured farming setup, per-tree counters, hover-only names and current icon assets', () => {
  const html = fs.readFileSync(new URL('../src/renderer/atlas.html', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../src/renderer/js/atlas.js', import.meta.url), 'utf8');
  for (const id of ['atlas-master', 'atlas-master-passives', 'atlas-waystone-tier', 'atlas-waystone-mods', 'atlas-waystone-corrupted', 'atlas-waystone-rolls', 'atlas-tablet-type', 'atlas-tablet-count', 'atlas-tablet-must', 'atlas-tablet-optional']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(js, /function openMasterPassivesPicker\(\)/);
  assert.match(js, /function openTabletTypePicker\(\)/);
  assert.match(js, /function openModifierPicker\(field\)/);
  assert.match(js, /POE2_AFFIXES\.find\(\(entry\) => entry\.name === kind\)/);
  assert.match(js, /function renderSetupLists\(\)/);
  assert.match(js, /id="atlas-side-resizer"|atlas-side-resizer/);
  assert.match(html, /id="atlas-picker-backdrop"/);
  assert.match(js, /A Master allows at most 4 selected passives/);
  assert.match(js, /atlas-master-tile/);
  assert.match(html, /id="atlas-plan-select"[^>]*aria-label="Saved Atlas strategy"/);
  assert.match(html, /<select id="atlas-plan-select"/);
  assert.match(html, /<label class="atlas-strategy-name" for="atlas-name"><span>Strategy name<\/span><input id="atlas-name" type="text" maxlength="70"/);
  assert.match(html, /id="atlas-new"[^>]*>\+ New<\/button>[\s\S]*id="atlas-save"[^>]*>Save<\/button>/);
  assert.doesNotMatch(html, /id="atlas-load"|id="atlas-plan-list"|id="atlas-name" type="hidden"/);
  assert.match(js, /function renderPlanSelect\(\)/);
  assert.match(js, /select\.innerHTML = serverState\.plans/);
  assert.match(js, /const name = plan\.id === current\.id \? current\.name : plan\.name;/);
  assert.match(js, /select\.value = current\.id;/);
  assert.match(js, /select\._nyxihSync\?\.\(\);/);
  assert.match(js, /atlas-plan-select'\)\.addEventListener\('change', \(e\) => \{ if \(e\.target\.value !== current\.id\) void selectPlan\(e\.target\.value\); \}\)/);
  assert.match(js, /atlas-name'\)\.addEventListener\('input', \(e\) => \{ current\.name = e\.target\.value; syncTitleOnly\(\); void persist\(\); \}\)/);
  assert.match(js, /async function saveStrategy\(\)/);
  assert.match(js, /Give this strategy a name before saving/);
  assert.doesNotMatch(js, /openLoadPicker|renderPlanList/);
  assert.match(html, /<div class="atlas-section-break atlas-span"><span class="atlas-mod-heading">Tablet mods<\/span>/);
  const css = fs.readFileSync(new URL('../src/renderer/styles/atlas.css', import.meta.url), 'utf8');
  assert.match(css, /\.atlas-head-actions button \{[^}]*border: 1px solid var\(--stroke-strong\);[^}]*border-radius: 4px;[^}]*background: var\(--well-bg\);/s);
  assert.match(css, /\.atlas-head-actions button:hover:not\(:disabled\) \{/);
  assert.match(css, /\.atlas-mod-heading \{[^}]*white-space: nowrap;/);
  assert.doesNotMatch(css, /\.atlas-section-break > span\s*\{/);
  assert.match(css, /\.atlas-section-break \{ justify-content: space-between; \}/);
  assert.match(css, /\.atlas-strategy-actions \{ display: grid; grid-template-columns: repeat\(2, 1fr\);/);
  const masters=require('../data/poe2/atlas/masters.json'); for(const id of ['Doryani','Hilda','Jado']) { assert.equal(masters.masters[id].passives.length,12); for(const p of masters.masters[id].passives) for(const field of ['icon','activeIcon']) assert.ok(fs.statSync(new URL(`../src/renderer/assets/${p[field]}`,import.meta.url)).size>0,p[field]); }
  assert.match(js, /spentByTree\(graph, current\)/);
  assert.match(js, /Names live in the tooltip and selected-node panel/);
  assert.match(html, /id="atlas-choice-backdrop"/);
  assert.match(js, /function openChoiceDialog\(hash\)/);
  assert.match(js, /Selected option can be reallocated at any time/);
  assert.match(js, /c\.stats\.map\(\(s\) => `<small>/);
  assert.doesNotMatch(js, /<select id="atlas-choice"/);
  assert.match(js, /img\.onload = \(\) => scheduleDraw\(\)/);
  assert.match(js, /function saveSetup\(patch\)/);
  assert.match(js, /enhanceSelects\(document\)/);
  assert.equal(Object.values(tree.nodes).filter((n) => n.icon).length, 281);
  assert.ok(tree.art.background.file.startsWith('atlas-art/'));
  assert.equal(tree.art.subtrees.length, 6);
  assert.equal(tree.art.frames.length, 3); for (const pair of tree.art.frames) for (const file of pair) assert.ok(fs.statSync(new URL(`../src/renderer/assets/${file}`, import.meta.url)).size > 0, file);
  assert.match(html, /id="atlas-share"/); assert.match(js, /async function sharePlan\(\)/);
  assert.match(html, /id="atlas-picker-backdrop"/); assert.match(html, /id="atlas-side-resizer"/);
  for (const file of [tree.art.background.file, ...tree.art.subtrees.map((s) => s.file)]) assert.ok(fs.statSync(new URL(`../src/renderer/assets/${file}`, import.meta.url)).size > 0, file);
  for (const icon of new Set(Object.values(tree.nodes).map((n) => n.icon))) {
    assert.ok(fs.statSync(new URL(`../src/renderer/assets/${icon}`, import.meta.url)).size > 0, icon);
  }
});

test('click-to-allocate finds a path, charges points and reports counts per tree without inventing a cap', () => {
  const start = [...graph.roots].find((r) => graph.adjacency.get(r).some((n) => !graph.roots.has(n) && !graph.nodes.get(n).free));
  const first = graph.adjacency.get(start).find((n) => !graph.roots.has(n) && !graph.nodes.get(n).free);
  let result = toggleNode(graph, emptyPlan(tree.patch), first);
  assert.equal(result.ok, true); assert.ok(allocatedSet(graph, result.plan).has(first)); assert.ok(spent(graph, result.plan) >= 1);
  const counts = spentByTree(graph, result.plan); assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), spent(graph, result.plan));
  const far = [...graph.nodes.keys()].find((h) => !allocatedSet(graph, result.plan).has(h));
  const next = toggleNode(graph, result.plan, far); assert.equal(next.ok, true, 'game files provide no caps, so valid paths must not be blocked');
});

test('refund cascades disconnected nodes back to the root and undo-compatible plan stays clean', () => {
  const root = [...graph.roots][0];
  const candidates = [...graph.nodes.values()].filter((n) => !n.atlasRoot);
  const target = candidates.find((n) => (pathTo(graph, emptyPlan(tree.patch), n.hash) || []).filter((h) => !graph.roots.has(h) && !graph.nodes.get(h).free).length >= 2);
  const allocated = toggleNode(graph, emptyPlan(tree.patch), target.hash); assert.equal(allocated.ok, true);
  const removed = toggleNode(graph, allocated.plan, allocated.path[1]); assert.equal(removed.ok, true); assert.equal(removed.action, 'refunded');
  assert.equal(allocatedSet(graph, removed.plan).has(target.hash), false); assert.ok(removed.removed.length >= 1);
  const dirty = cleanPlan(graph, { ...allocated.plan, nodes: [...allocated.plan.nodes, 999999999, root] });
  assert.equal(dirty.nodes.includes(999999999), false); assert.equal(dirty.nodes.includes(root), false);
});

test('bonus choice, node search and versioned share codes round-trip', () => {
  const choiceNode = Object.values(tree.nodes).find((n) => n.choices?.length);
  const allocatedChoice = toggleNode(graph, emptyPlan(tree.patch), choiceNode.hash); assert.equal(allocatedChoice.ok, true);
  let plan = setChoice(allocatedChoice.plan, choiceNode.hash, 1); assert.equal(plan.choices[choiceNode.hash], 1);
  const encoded = shareEncode(graph, plan); assert.match(encoded, /^NYXATLAS1\./); assert.deepEqual(shareDecode(graph, encoded).plan.choices, plan.choices);
  assert.equal(shareDecode(graph, 'garbage').ok, false);
  assert.ok(searchNodes(graph, 'Breach', 'Breach').length > 0);
  assert.ok(searchNodes(graph, 'increased Rarity', 'All').length > 0);
});

test('Atlas strategies persist independently in userData with validation and active selection', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-atlas-'));
  try {
    let state = store.read(dir); assert.equal(state.plans.length, 1); assert.equal(state.plans[0].name, 'My Atlas Plan');
    const plan = { ...state.plans[0], id: 'breach-test', name: 'Breach farming', description: 'Scarab strategy', farming: 'Breach', nodes: [Object.values(tree.nodes).find((n) => !n.atlasRoot).hash, 999999999, tree.roots[0]], choices: { [Object.values(tree.nodes).find((n) => n.choices).hash]: 1 }, setup: { master: 'Jado', waystoneTier: 15, waystoneCorrupted: true, tabletCount: 3, tabletMust: ['Unique Bosses'] } };
    let saved = store.save(dir, plan); assert.equal(saved.ok, true); assert.equal(saved.plan.name, 'Breach farming'); assert.equal(saved.plan.nodes.length, 1); assert.equal(saved.plan.setup.master, 'Jado'); assert.equal(saved.plan.setup.tabletCount, 3);
    assert.equal(saved.state.activePlanId, 'breach-test');
    const dup = store.save(dir, { ...plan, id: 'breach-two', name: 'Breach experimental' }); assert.equal(dup.state.plans.length, 3);
    store.setActive(dir, 'atlas-default'); assert.equal(store.read(dir).activePlanId, 'atlas-default');
    const removed = store.remove(dir, 'breach-test'); assert.equal(removed.ok, true); assert.equal(removed.plans.some((p) => p.id === 'breach-test'), false);
    assert.ok(fs.existsSync(path.join(dir, 'atlas-plans.json')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the right-hand Atlas tree column is vertically aligned with the left-hand column', () => {
  const centres = Object.fromEntries(
    tree.art.subtrees.map((art) => [art.name, { x: art.x + art.w / 2, y: art.y + art.h / 2 }])
  );
  for (const [right, left] of [
    ['Abyss', 'Ritual'],
    ['Expedition', 'Delirium'],
    ['Incursion', 'Breach']
  ]) {
    assert.ok(Math.abs(centres[right].y - centres[left].y) < 1e-9, `${right} must line up with ${left}`);
    assert.ok(centres[right].x > 3000, `${right} must stay in the right-hand column`);
  }
  assert.deepEqual(
    tree.layout?.alignedSideTrees?.map(({ subtree, reference, dy }) => [subtree, reference, dy]),
    [
      ['Abyss', 'Ritual', -114],
      ['Expedition', 'Delirium', -258.5],
      ['Incursion', 'Breach', -131]
    ]
  );
  const bounds = {
    minX: Math.min(...graph.nodes.values().map((n) => n.x)),
    minY: Math.min(...graph.nodes.values().map((n) => n.y)),
    maxX: Math.max(...graph.nodes.values().map((n) => n.x)),
    maxY: Math.max(...graph.nodes.values().map((n) => n.y))
  };
  assert.deepEqual(tree.bounds, bounds, 'fit bounds must follow the aligned coordinates');
});

test('Atlas deletion adopts the returned strategy without saving the deleted plan back', () => {
  const js = fs.readFileSync(new URL('../src/renderer/js/atlas.js', import.meta.url), 'utf8');
  const start = js.indexOf('async function deletePlan()');
  const end = js.indexOf('function fitTree()', start);
  const block = js.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(block, /clearTimeout\(dirtyTimer\);\s*dirtyTimer = null;/);
  assert.match(block, /atlasDeletePlan\(current\.id\)/);
  assert.match(block, /adoptPlan\(next\)/);
  assert.match(block, /atlasSetActive\(current\.id\)/);
  assert.doesNotMatch(
    block,
    /await\s+selectPlan\(/,
    'selectPlan saves the old current plan first, which resurrected the deleted plan'
  );
});
