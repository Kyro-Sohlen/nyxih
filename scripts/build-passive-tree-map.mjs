'use strict';

/**
 * LEGACY (RePoE positions): superseded for the shipped data by
 * build-poe1-pob-tree-data.mjs and build-poe2-pob-tree-data.mjs, which read
 * the exact PoB tree.lua for each game. The RePoE snapshots put many Ascendant
 * / alternate-ascendancy nodes in wrong groups, producing misplaced clusters
 * and long crossed connectors. Running this without --legacy-repoe refuses to
 * overwrite data/*/passive-tree-dots.json.
 *
 * Run locally after refreshing the ignored snapshots:
 *   node scripts/build-passive-tree-map.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { orbitAngleDegrees } from '../src/renderer/js/passive-tree-orbit.js';

const root = path.join(import.meta.dirname, '..');
if (!process.argv.includes('--legacy-repoe')) {
  console.warn('Refusing to overwrite exact PoB tree data with legacy RePoE positions.');
  console.warn('Use scripts/build-poe1-pob-tree-data.mjs and scripts/build-poe2-pob-tree-data.mjs (pass --legacy-repoe only for old debugging).');
  process.exit(0);
}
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
  const pobArt = new Map();
  const pobConnections = new Map();
  if (game === 'poe2') {
    const treeLua = path.join(root, '.tools', 'poe2-pob-v0.26.0', 'src', 'TreeData', '1_0', 'tree.lua');
    if (fs.existsSync(treeLua)) {
      const lua = fs.readFileSync(treeLua, 'utf8');
      const start = lua.indexOf('\n\tnodes={');
      const end = lua.indexOf('\n\tspriteCoords={', start);
      const nodesText = start >= 0 && end > start ? lua.slice(start, end) : '';
      const blockRe = /\n\t\t\[(\d+)\]=\{([\s\S]*?)\n\t\t\},/g;
      let block;
      while ((block = blockRe.exec(nodesText))) {
        const body = block[2];
        const connectionBlock =
          (body.match(/\n\t\t\tconnections=\{([\s\S]*?)\n\t\t\t\},/) || [])[1] || '';
        const connections = new Map();
        for (const connection of connectionBlock.matchAll(/\n\t\t\t\t\[\d+\]=\{([^}]+)\}/g)) {
          const id = Number((connection[1].match(/\bid=(\d+)/) || [])[1]);
          if (!id) continue;
          connections.set(id, Number((connection[1].match(/\borbit=(-?\d+)/) || [])[1]) || 0);
        }
        pobConnections.set(Number(block[1]), connections);
        pobArt.set(Number(block[1]), {
          icon: (body.match(/\n\t\t\ticon="([^"]+)"/) || [])[1] || '',
          active: (body.match(/\n\t\t\tactiveEffectImage="([^"]+)"/) || [])[1] || ''
        });
      }
    }
  }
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
      const art = pobArt.get(Number(entry.hash));
      const icon = String(art?.icon || passive.icon || '').replace(/\.dds$/i, '.png');
      const activeEffect = String(art?.active || '').replace(/\.dds$/i, '.png');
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
        position,
        icon,
        activeEffect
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
        const key = `${a}:${b}`;
        const existing = edges.get(key);
        if (game === 'poe2') {
          const orbit =
            pobConnections.get(from)?.get(to) ?? pobConnections.get(to)?.get(from) ?? existing?.[2];
          if (orbit === undefined) edges.set(key, [a, b]);
          else if (existing) existing[2] = orbit;
          else edges.set(key, [a, b, orbit]);
        } else {
          edges.set(key, [a, b]);
        }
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
  // Compact rows: [hash, x, y, kind, name, stats, ascendancy, reminder, groupIndex, orbit, position, icon, activeEffect]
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
    node.position,
    node.icon,
    node.activeEffect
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
