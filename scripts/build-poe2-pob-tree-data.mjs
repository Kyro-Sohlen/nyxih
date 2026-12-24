'use strict';

/**
 * Build the PoE2 passive-tree layout from PoB2's TreeData 1_0 tree.lua.
 * The RePoE passive export used previously has different Ascendant / class
 * group placements than PoB2's shipped 1_0 tree, which placed many nodes in
 * the wrong clusters and produced long crossing connectors. This mirrors
 * PassiveSpec.lua + PassiveTree.lua (visible-node filter, orbit geometry and
 * connector eligibility) so the canvas matches PoB's own layout.
 *
 * Source: installed Path of Building Community (PoE2) TreeData/1_0/tree.lua
 * (the current 10-class update: Ranger, Huntress, Warrior, Duelist, Mercenary,
 * Druid, Witch, Sorceress, Shadow, Monk; 5,443 nodes incl. 12 groupless).
 * Run: node scripts/build-poe2-pob-tree-data.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.join(import.meta.dirname, '..');
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const treeVersion = String(process.argv[2] || '1_0');
const source = path.join(appData, 'Path of Building Community (PoE2)', 'TreeData', treeVersion, 'tree.lua');
if (!fs.existsSync(source)) {
  console.error(`Missing PoB2 tree.lua: ${source}`);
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
const stringTokens = (text) => [...String(text || '').matchAll(/"((?:\\.|[^"\\])*)"/g)].map((match) => decodeLuaString(match[1]));

function tableText(block, key, indentTabs = 3) {
  const marker = `\n${'\t'.repeat(indentTabs)}${key}={`;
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

function scalar(block, key) {
  // Only a direct node field (exactly three tabs), never a same-named key
  // inside connections={} / nodeOverlay={} (e.g. connection orbit=7 must not
  // overwrite the node's own orbit=0).
  const match = block.match(new RegExp(`\\n\\t\\t\\t${key}=([^\\n]+)`));
  if (!match) return undefined;
  const raw = match[1].trim().replace(/,$/, '');
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw.startsWith('"')) return decodeLuaString(raw.slice(1, raw.lastIndexOf('"')));
  const number = Number(raw);
  return Number.isFinite(number) ? number : raw;
}

const groupsStart = lua.indexOf('\n\tgroups={');
const groupsEnd = lua.indexOf('\n\tnodes={', groupsStart);
const groupsText = groupsStart >= 0 && groupsEnd > groupsStart ? lua.slice(groupsStart, groupsEnd) : '';
const groups = [];
let groupCount = 0;
let proxyGroups = 0;
for (const match of groupsText.matchAll(/\n\t\t\[(\d+)\]=\{([\s\S]*?)\n\t\t\},/g)) {
  const index = Number(match[1]);
  const body = match[2];
  const x = Number((body.match(/\n\t\t\tx=(-?[\d.]+)/) || [])[1]);
  const y = Number((body.match(/\n\t\t\ty=(-?[\d.]+)/) || [])[1]);
  const isProxy = /\n\t\t\tisProxy=true/.test(body);
  if (isProxy) proxyGroups += 1;
  if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
  groups[index] = { x, y, isProxy };
  groupCount += 1;
}
if (!groupCount) throw new Error('No PoB2 groups with coordinates parsed');

const nodesStart = lua.indexOf('\n\tnodes={');
const nodesTail = lua.slice(nodesStart + 9).match(/\n\t[A-Za-z_][A-Za-z0-9_]*=/);
const nodesEnd = nodesTail ? nodesStart + 9 + nodesTail.index : -1;
const nodesText = nodesStart >= 0 && nodesEnd > nodesStart ? lua.slice(nodesStart, nodesEnd) : '';
const nodes = new Map();
let skippedNoGroup = 0;
let skippedProxy = 0;
let skippedExpansion = 0;
for (const match of nodesText.matchAll(/\n\t\t\[(\d+)\]=\{([\s\S]*?)\n\t\t\},/g)) {
  const hash = Number(match[1]);
  const body = match[2];
  const group = scalar(body, 'group');
  const orbit = scalar(body, 'orbit');
  const position = scalar(body, 'orbitIndex');
  if (!Number.isInteger(group) || !groups[group] || !Number.isInteger(orbit) || !Number.isInteger(position)) {
    skippedNoGroup += 1;
    continue;
  }
  const isAscendStart = /\n\t\t\tisAscendancyStart=true/.test(body);
  const isOnlyImage = /\n\t\t\tisOnlyImage=true/.test(body);
  const isJewel = /\n\t\t\tisJewelSocket=true/.test(body);
  const isKeystone = /\n\t\t\tisKeystone=true/.test(body);
  const isNotable = /\n\t\t\tisNotable=true/.test(body);
  const isAttribute = /\n\t\t\tisAttribute=true/.test(body);
  const classesStart = /\n\t\t\tclassesStart=\{\n\t\t\t\t\[1\]="/.test(body);
  const isProxy = /\n\t\t\tisProxy=true/.test(body);
  const expansionHasParent = /expansionJewel=\{[\s\S]*?parent=/.test(body);
  // PassiveSpec.lua Init(): group required, no proxy, no child expansion
  // sockets — exactly the nodes PoB2 includes in spec.nodes.
  if (isProxy || groups[group].isProxy) {
    skippedProxy += 1;
    continue;
  }
  if (expansionHasParent) {
    skippedExpansion += 1;
    continue;
  }
  const kind = classesStart ? 7 : isAscendStart ? 5 : isOnlyImage ? 3 : isJewel ? 4 : isKeystone ? 2 : isNotable ? 1 : isAttribute ? 6 : 0;
  // PoB2's real frame per node (AscendancyFrameNormal/Notable, OracleFrame,
  // BlightedNotableFrame, JewelSocketAlt...) or the tree-level default by
  // type. A generic kind frame clipped large ascendancy icons.
  let overlay = null;
  const overlayText = tableText(body, 'nodeOverlay');
  if (overlayText) {
    const alloc = (overlayText.match(/\balloc="([^"]+)"/) || [])[1];
    const pathName = (overlayText.match(/\bpath="([^"]+)"/) || [])[1];
    const unalloc = (overlayText.match(/\bunalloc="([^"]+)"/) || [])[1];
    if (alloc || unalloc) overlay = { alloc: alloc || unalloc, path: pathName || unalloc || alloc, unalloc: unalloc || alloc };
  }
  // Nodes without an explicit override use the small default mapping in the
  // renderer (PSSkillFrame / NotableFrame / KeystoneFrame / JewelFrame ...).
  const socketArt = isJewel || /\n\t\t\tcontainJewelSocket=true/.test(body);
  const isQuestReward = /\n\t\t\tisQuestReward=true/.test(body);
  const connectionArt = scalar(body, 'connectionArt') || '';
  const stats = stringTokens(tableText(body, 'stats')).join('\n');
  const reminder = stringTokens(tableText(body, 'flavourText')).join('\n');
  const connectionsText = tableText(body, 'connections') || '';
  const connections = [];
  for (const connection of connectionsText.matchAll(/\[\d+\]=\{([\s\S]*?)\}/g)) {
    const id = Number((connection[1].match(/\bid=(\d+)/) || [])[1]);
    const connectionOrbit = Number((connection[1].match(/\borbit=(-?\d+)/) || [])[1]);
    if (Number.isFinite(id) && Number.isFinite(connectionOrbit)) connections.push({ id, orbit: connectionOrbit });
  }
  nodes.set(hash, {
    hash,
    group,
    orbit,
    position,
    kind,
    name: scalar(body, 'name') || `Passive ${hash}`,
    icon: scalar(body, 'icon') || '',
  activeEffect: scalar(body, 'activeEffectImage') || '',
  ascendancy: scalar(body, 'ascendancyName') || '',
  stats,
  reminder,
    overlay,
    socketArt,
    isQuestReward,
    connectionArt,
    connections
  });
}
if (!nodes.size) throw new Error('No PoB2 nodes parsed');

const constantsStart = lua.indexOf('\n\t\torbitAnglesByOrbit={');
const pairValues = (text) => [...String(text || '').matchAll(/\[\d+\]=(-?[\d.]+)/g)].map((match) => Number(match[1]));
const radiiStart = lua.indexOf('\n\t\torbitRadii={', constantsStart);
const radiiEnd = lua.indexOf('\n\t\tskillsPerOrbit={', radiiStart);
const radiiParsed = pairValues(lua.slice(radiiStart, radiiEnd));
const orbitRadii = radiiParsed.length ? radiiParsed : [0, 82, 162, 335, 493, 662, 846, 251, 1080, 1322];
// skillsPerOrbit is stored before orbitRadii in the constants block.
const perOrbitStart = lua.indexOf('\n\t\tskillsPerOrbit={', constantsStart);
const perOrbitEnd = lua.indexOf('\n\t\t}', perOrbitStart);
const perOrbitParsed = pairValues(lua.slice(perOrbitStart, perOrbitEnd));
const skillsPerOrbit = perOrbitParsed.length ? perOrbitParsed : [1, 12, 24, 24, 72, 72, 72, 24, 72, 144];

let minX = Infinity;
let minY = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;
const list = [...nodes.values()];
for (const node of list) {
  const center = groups[node.group];
  const count = skillsPerOrbit[node.orbit] || 1;
  const angle = (2 * Math.PI * node.position) / count;
  node.x = Number((center.x + Math.sin(angle) * (orbitRadii[node.orbit] || 0)).toFixed(3));
  node.y = Number((center.y - Math.cos(angle) * (orbitRadii[node.orbit] || 0)).toFixed(3));
  if (node.x < minX) minX = node.x;
  if (node.x > maxX) maxX = node.x;
  if (node.y < minY) minY = node.y;
  if (node.y > maxY) maxY = node.y;
}

// PassiveTree.lua connector eligibility:
// skip OnlyImage endpoints, self-links, differing ascendancyName, ClassStart
// endpoints. Store the official connection.orbit for arc direction/radius.
const edges = new Map();
const connectionRows = [];
for (const a of list) {
  for (const connection of a.connections) {
    const b = nodes.get(connection.id);
    if (!b || a.hash === b.hash) continue;
    if (a.kind === 3 || b.kind === 3) continue;
    if ((a.ascendancy || '') !== (b.ascendancy || '')) continue;
    if (a.kind === 7 || b.kind === 7) continue;
    const from = Math.min(a.hash, b.hash);
    const to = Math.max(a.hash, b.hash);
    const key = `${from}:${to}`;
    connectionRows.push([a.hash, b.hash, connection.orbit]);
    if (!edges.has(key)) edges.set(key, [from, to, connection.orbit]);
  }
}

const kinds = ['small', 'notable', 'keystone', 'mastery', 'jewel', 'ascendancy-start', 'attribute', 'class-start'];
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
  node.overlay,
  node.socketArt,
  node.isQuestReward,
  node.connectionArt
]);
const output = {
  game: 'poe2',
  treeVersion,
  source: `Path of Building TreeData/${treeVersion}/tree.lua (exact groups, orbits and connections)`,
  bounds: { minX, minY, maxX, maxY },
  kinds,
  groups: groups.map((group) => (group ? [Number(group.x.toFixed(3)), Number(group.y.toFixed(3))] : null)),
  orbitRadii,
  skillsPerOrbit,
  nodes: packed,
  edges: [...edges.values()],
  connectionRows
};
const outFile = path.join(
  root, 'data', 'poe2',
  treeVersion === '1_0' ? 'passive-tree-dots.json' : `passive-tree-dots-${treeVersion}.json`
);
fs.writeFileSync(outFile, `${JSON.stringify(output)}\n`, 'utf8');
const kindCounts = {};
for (const node of list) kindCounts[kinds[node.kind]] = (kindCounts[kinds[node.kind]] || 0) + 1;
console.log(
  `wrote ${path.relative(root, outFile)}: ${list.length} nodes, ${edges.size} edges, ${groupCount} groups, center coords ${JSON.stringify(groups.slice(1, 4))}; skipped ${skippedNoGroup} no-group / ${skippedProxy} proxy / ${skippedExpansion} expansion; kinds=${JSON.stringify(kindCounts)}; radii=${JSON.stringify(orbitRadii)}; perOrbit=${JSON.stringify(skillsPerOrbit)}; ${(fs.statSync(outFile).size / 1024).toFixed(0)} KiB`
);
