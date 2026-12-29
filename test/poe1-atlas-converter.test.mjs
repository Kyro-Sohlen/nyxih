import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { convertPoe1Atlas } from '../scripts/convert-poe1-atlas.mjs';
import { buildGraph, cleanPlan, toggleNode, spent } from '../src/renderer/js/atlas-core.js';

const source = JSON.parse(fs.readFileSync(new URL('../data/poe1/atlas/tree.json', import.meta.url), 'utf8'));

test('official GGG 3.30 Atlas converts geometry, origins and allocatable graph invariants', () => {
  const tree = convertPoe1Atlas(source);
  assert.equal(tree.game, 'poe1');
  assert.equal(tree.patch, '3.30.0c');
  assert.equal(Object.keys(tree.nodes).length, 1118);
  assert.deepEqual(tree.roots, [29045]);
  assert.equal(tree.nodes['29045'].atlasRoot, true);
  assert.equal(tree.nodes['31'].x, -2758.59);
  assert.equal(tree.nodes['31'].y, -4383.38);
  assert.equal(tree.edges.length, 1052);
  const graph = buildGraph(tree);
  const empty = cleanPlan(graph, { nodes: [], choices: {} });
  assert.equal(spent(graph, empty), 0);
  const picked = toggleNode(graph, empty, 31);
  assert.equal(picked.ok, true);
  assert.equal(picked.added.length, 9);
  assert.equal(spent(graph, picked.plan), 9);
  assert.equal(tree.nodes['509'].mastery, true);
  assert.equal(tree.nodes['509'].allocatable, false);
  assert.equal(tree.nodes['712'].choices.length, 5);
});
