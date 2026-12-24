'use strict';

/**
 * Build the PoE1 passive-tree data directly from Path of Building Community's
 * installed TreeData tree.lua (the same file PoB renders that build
 * version from). RePoE's 3.27 snapshot places several Ascendant / alternate
 * ascendancy nodes in different groups, which produced a cluster of out-of-
 * place portraits and long crossing "random" connectors in our canvas.
 *
 * Node IDs, groups, orbits, orbit indexes and connections now come from the
 * exact PoB version so coordinates and graph topology match PoB's own tree.
 *
 * Run after PoB Community is installed: node scripts/build-poe1-pob-tree-data.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.join(import.meta.dirname, '..');
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const treeVersion = process.argv[2] || '3_29';
const source = path.join(appData, 'Path of Building Community', 'TreeData', treeVersion, 'tree.lua');
if (!fs.existsSync(source)) {
  console.error(`Missing PoB Community TreeData ${treeVersion}: ${source}`);
  process.exit(1);
}
const lua = fs.readFileSync(source, 'utf8').replace(/\r/g, '');

function decodeLuaString(raw) {
  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return raw.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
  }
}

function tableText(block, key, indent = 12) {
  const marker = `\n${' '.repeat(indent)}["${key}"]= {`;
  const start = block.indexOf(marker);
  if (start < 0) return null;
  const open = start + marker.length - 1;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = open; i < block.length; i += 1) {
    const ch = block[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return block.slice(open + 1, i);
    }
  }
  return null;
}

const stringTokens = (text) => [...String(text || '').matchAll(/"((?:\\.|[^"\\])*)"/g)].map((match) => decodeLuaString(match[1]));

function scalar(block, key) {
  const match = block.match(new RegExp(`\\n\\s{12}\\["${key}"\\]= ([^\\n]+)`));
  if (!match) return undefined;
  const raw = match[1].trim().replace(/,$/, '');
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw.startsWith('"')) {
    const inner = raw.slice(1, raw.lastIndexOf('"'));
    return decodeLuaString(inner);
  }
  const number = Number(raw);
  return Number.isFinite(number) ? number : raw;
}

const groupsStart = lua.indexOf('\n    ["groups"]= {');
const groupsEnd = lua.indexOf('\n    ["nodes"]= {', groupsStart);
const groupsText = groupsStart >= 0 && groupsEnd > groupsStart ? lua.slice(groupsStart, groupsEnd) : '';
const groups = [];
let groupCount = 0;
let proxyGroups = 0;
for (const match of groupsText.matchAll(/\n        \[(\d+)\]= \{([\s\S]*?)\n        \},/g)) {
  const index = Number(match[1]);
  const body = match[2];
  const x = Number((body.match(/\["x"\]= (-?[\d.]+)/) || [])[1]);
  const y = Number((body.match(/\["y"\]= (-?[\d.]+)/) || [])[1]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
  const isProxy = /\n            \["isProxy"\]= true,/.test(body);
  if (isProxy) proxyGroups += 1;
  groups[index] = { x, y, isProxy };
  groupCount += 1;
}
if (!groupCount) throw new Error('No PoB groups parsed');

const nodesStart = lua.indexOf('\n    ["nodes"]= {');
const nodesEnd = lua.indexOf('\n    ["jewelSlots"]= {', nodesStart);
const nodesText = nodesStart >= 0 && nodesEnd > nodesStart ? lua.slice(nodesStart, nodesEnd) : '';
const nodes = new Map();
let skippedNoGroup = 0;
let skippedProxy = 0;
for (const match of nodesText.matchAll(/\n        \[(\d+)\]= \{([\s\S]*?)\n        \},/g)) {
  const hash = Number(match[1]);
  const body = match[2];
  const group = scalar(body, 'group');
  const orbit = scalar(body, 'orbit');
  const position = scalar(body, 'orbitIndex');
  if (!Number.isInteger(group) || !groups[group] || !Number.isInteger(orbit) || !Number.isInteger(position)) {
    skippedNoGroup += 1;
    continue;
  }
  const isAscendStart = body.includes('\n            ["isAscendancyStart"]= true,');
  const isMastery = body.includes('\n            ["isMastery"]= true,');
  const isJewel = body.includes('\n            ["isJewelSocket"]= true,');
  const isKeystone = body.includes('\n            ["isKeystone"]= true,');
  const isNotable = body.includes('\n            ["isNotable"]= true,');
  const isProxy = body.includes('\n            ["isProxy"]= true,');
  const expansionHasParent = /\["expansionJewel"\]= \{[\s\S]*?\["parent"\]=\s*\d/.test(body);
  const classStartIndex = scalar(body, 'classStartIndex');
  // PassiveSpec.lua Init(): only nodes with a group that are not proxies and
  // not child expansion sockets become part of the tree PoB displays.
  if (isProxy || groups[group].isProxy || expansionHasParent) {
    skippedProxy += 1;
    continue;
  }
  const kind = isAscendStart ? 5 : isMastery ? 3 : isJewel ? 4 : isKeystone ? 2 : isNotable ? 1 : Number.isInteger(classStartIndex) ? 7 : 0;
  const stats = stringTokens(tableText(body, 'stats')).join('\n');
  const reminder = stringTokens(tableText(body, 'reminderText')).join('\n');
  const activeEffect = scalar(body, 'activeEffectImage') || '';
  const inactiveIcon = scalar(body, 'inactiveIcon') || '';
  const activeIcon = scalar(body, 'activeIcon') || '';
  const out = stringTokens(tableText(body, 'out')).map(Number).filter(Number.isFinite);
  nodes.set(hash, {
    hash,
    group,
    orbit,
    position,
    kind,
    name: scalar(body, 'name') || `Passive ${hash}`,
    icon: scalar(body, 'icon') || '',
    ascendancy: scalar(body, 'ascendancyName') || '',
    stats,
    reminder,
    activeEffect,
    inactiveIcon,
    activeIcon,
    classStartIndex: Number.isInteger(classStartIndex) ? classStartIndex : null,
    isProxy,
    isBlighted: body.includes('\n            ["isBlighted"]= true,'),
    out
  });
}
if (!nodes.size) throw new Error('No PoB nodes parsed');

// PoB's own constants block; fall back to the documented values if the layout
// of a future tree.lua changes.
const radiiText = tableText(lua.slice(lua.lastIndexOf('["constants"]')), 'orbitRadii', 8);
const perOrbitText = tableText(lua.slice(lua.lastIndexOf('["constants"]')), 'skillsPerOrbit', 8);
const numbers = (text, fallback) => {
  const list = String(text || '').split(',').map((part) => Number(part.trim())).filter(Number.isFinite);
  return list.length ? list : fallback;
};
const orbitRadii = numbers(radiiText, [0, 82, 162, 335, 493, 662, 846]);
const skillsPerOrbit = numbers(perOrbitText, [1, 6, 16, 16, 40, 72, 72]);

function angleFor(count, position) {
  if (count === 16) return [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330][position];
  if (count === 40) return [0, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 135, 140, 150, 160, 170, 180, 190, 200, 210, 220, 225, 230, 240, 250, 260, 270, 280, 290, 300, 310, 315, 320, 330, 340, 350][position];
  return (360 * position) / count;
}

const list = [...nodes.values()];
let minX = Infinity;
let minY = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;
for (const node of list) {
  const center = groups[node.group];
  const count = skillsPerOrbit[node.orbit] || 1;
  const angle = (angleFor(count, node.position) * Math.PI) / 180;
  node.x = Number((center.x + Math.sin(angle) * (orbitRadii[node.orbit] || 0)).toFixed(3));
  node.y = Number((center.y - Math.cos(angle) * (orbitRadii[node.orbit] || 0)).toFixed(3));
  if (node.x < minX) minX = node.x;
  if (node.x > maxX) maxX = node.x;
  if (node.y < minY) minY = node.y;
  if (node.y > maxY) maxY = node.y;
}

// Reproduce PassiveTree.lua's connector filter, then store the same-node
// endpoints. The canvas computes straight/arc geometry from group + orbit.
const edges = new Map();
for (const a of list) {
  for (const otherId of a.out) {
    const b = nodes.get(otherId);
    if (!b || a.hash === b.hash) continue;
    if (a.kind === 3 || b.kind === 3 || a.kind === 7 || b.kind === 7) continue;
    if (a.isProxy || b.isProxy || groups[a.group].isProxy || groups[b.group].isProxy) continue;
    if ((a.ascendancy || '') !== (b.ascendancy || '')) continue;
    const from = Math.min(a.hash, b.hash);
    const to = Math.max(a.hash, b.hash);
    edges.set(`${from}:${to}`, [from, to]);
  }
}

// Compact rows match the existing renderer schema:
// [hash, x, y, kind, name, stats, ascendancy, reminder, groupIndex, orbit,
//  position, icon, activeEffect, classStartIndex|null]
const packed = list.map((node) => [
  node.hash,
  node.x,
  node.y,
  node.kind,
  node.name,
  node.stats,
  node.ascendancy,
  node.reminder,
  node.group,
  node.orbit,
  node.position,
  node.icon,
  node.activeEffect,
  node.classStartIndex,
  node.inactiveIcon,
  node.activeIcon
]);

const kinds = ['small', 'notable', 'keystone', 'mastery', 'jewel', 'ascendancy-start', 'attribute', 'class-start'];
const output = {
  game: 'poe1',
  treeVersion,
  source: `Path of Building Community TreeData ${treeVersion} tree.lua (exact groups, orbits and connectors)`,
  bounds: { minX, minY, maxX, maxY },
  kinds,
  groups: groups.map((group) => (group ? [Number(group.x.toFixed(3)), Number(group.y.toFixed(3))] : null)),
  orbitRadii,
  skillsPerOrbit,
  nodes: packed,
  edges: [...edges.values()]
};
const outFile = path.join(
  root, 'data', 'poe1',
  treeVersion === '3_29' ? 'passive-tree-dots.json' : `passive-tree-dots-${treeVersion}.json`
);
fs.writeFileSync(outFile, `${JSON.stringify(output)}\n`, 'utf8');
const kindCounts = {};
for (const node of list) kindCounts[kinds[node.kind]] = (kindCounts[kinds[node.kind]] || 0) + 1;
console.log(
  `wrote ${path.relative(root, outFile)}: ${list.length} nodes, ${edges.size} connectors, ${groupCount} groups (${proxyGroups} proxy groups), skipped ${skippedNoGroup} no-group / ${skippedProxy} proxy nodes; kinds=${JSON.stringify(kindCounts)}; ${(fs.statSync(outFile).size / 1024).toFixed(0)} KiB`
);
