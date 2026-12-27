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
