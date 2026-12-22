'use strict';

/**
 * Build the tiny graph used by Builds' dot-style passive tree. The full RePoE
 * tree snapshots (and their artwork) are not shipped. This extracts only what
 * the lightweight SVG view needs: node positions, a kind for dot size, names,
 * effect text and edges.
 *
 * Run locally after refreshing the ignored snapshots:
 *   node scripts/build-passive-tree-map.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { orbitAngleDegrees } from '../src/renderer/js/passive-tree-orbit.js';

const root = path.join(import.meta.dirname, '..');
const sources = {
  poe1: path.join(root, '.tools', 'poe1-data-current', 'passive_skill_trees', 'Default.min.json'),
  poe2: path.join(root, '.tools', 'poe2-data-current', 'passive_skill_trees', 'Default.min.json')
};

function clean(value) {
  return String(value || '')
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\r/g, '')
    .replace(/\u00a0/g, ' ')
    .trim();
}

function kindOf(node) {
  if (!node) return 0;
  if (node.is_jewel_socket) return 4;
  if (node.is_ascendancy_starting_node) return 5;
  if (node.is_keystone) return 2;
  if (node.is_multiple_choice || node.is_notable) return 1;
  if (node.is_icon_only) return 3;
  if (node.is_attribute) return 6;
  return 0;
}

for (const [game, source] of Object.entries(sources)) {
  if (!fs.existsSync(source)) {
    console.error(`Missing source ${path.relative(root, source)}`);
    process.exitCode = 1;
    continue;
  }
  const tree = JSON.parse(fs.readFileSync(source, 'utf8'));
  const passives = tree.passives || {};
  const radii = tree.orbit_radii || [0];
  const perOrbit = tree.skills_per_orbit || [1];
  const nodes = new Map();
  const groupCenters = [];
  for (let groupIndex = 0; groupIndex < (tree.groups || []).length; groupIndex += 1) {
    const group = tree.groups[groupIndex];
    const gx = Number(group.x) || 0;
    const gy = Number(group.y) || 0;
    groupCenters.push([Number(gx.toFixed(3)), Number(gy.toFixed(3))]);
    for (const entry of group.passives || []) {
      const passive = passives[String(entry.hash)];
      if (!passive || passive.is_atlas_root) continue;
      const orbit = Math.max(0, Math.min(radii.length - 1, Number(entry.radius) || 0));
      const angleDegrees = orbitAngleDegrees(Math.max(1, Number(perOrbit[orbit]) || 1));
      const position = Math.max(0, Number(entry.position_clockwise) || 0);
      const angle = ((angleDegrees[position] ?? (360 * position) / angleDegrees.length) * Math.PI) / 180;
      const distance = Number(radii[orbit]) || 0;
      const x = Number((gx + Math.sin(angle) * distance).toFixed(3));
      const y = Number((gy - Math.cos(angle) * distance).toFixed(3));
      const stats = (Array.isArray(passive.stat_text) ? passive.stat_text : [])
        .map((line) => clean(line))
        .filter(Boolean)
        .join('\n');
      const reminder = (Array.isArray(passive.reminder_text) ? passive.reminder_text : [])
        .map((line) => clean(line))
        .filter(Boolean)
        .join('\n');
      const name = clean(passive.name || passive.id || 'Passive');
      nodes.set(Number(entry.hash), {
        hash: Number(entry.hash),
        x,
        y,
        kind: kindOf(passive),
        name,
        stats,
        ascendancy: String(passive.ascendancy || ''),
        reminder,
        groupIndex,
        orbit,
        position
      });
    }
  }
  const edges = new Map();
  for (const group of tree.groups || []) {
    for (const entry of group.passives || []) {
      const from = Number(entry.hash);
      if (!nodes.has(from)) continue;
      for (const connection of entry.connections || []) {
        const to = Number(connection);
        if (!nodes.has(to) || from === to) continue;
        const a = Math.min(from, to);
        const b = Math.max(from, to);
        edges.set(`${a}:${b}`, [a, b]);
      }
    }
  }
  const list = [...nodes.values()];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of list) {
    if (node.x < minX) minX = node.x;
    if (node.x > maxX) maxX = node.x;
    if (node.y < minY) minY = node.y;
    if (node.y > maxY) maxY = node.y;
  }
  // Compact rows: [hash, x, y, kind, name, stats, ascendancy, reminder, groupIndex, orbit, position]
  const packed = list.map((node) => [
    node.hash,
    node.x,
    node.y,
    node.kind,
    node.name,
    node.stats,
    node.ascendancy,
    node.reminder,
    node.groupIndex,
    node.orbit,
    node.position
  ]);
  const output = {
    game,
    source: 'RePoE passive_skill_trees/Default (dot positions + text only)',
    bounds: { minX, minY, maxX, maxY },
    kinds: ['small', 'notable', 'keystone', 'mastery', 'jewel', 'ascendancy-start', 'attribute'],
    groups: groupCenters,
    orbitRadii: radii,
    skillsPerOrbit: perOrbit,
    nodes: packed,
    edges: [...edges.values()]
  };
  const out = path.join(root, 'data', game, 'passive-tree-dots.json');
  fs.writeFileSync(out, `${JSON.stringify(output)}\n`, 'utf8');
  console.log(
    `wrote ${path.relative(root, out)} (${list.length} nodes, ${edges.size} edges, ${(fs.statSync(out).size / 1024).toFixed(0)} KiB)`
  );
}
