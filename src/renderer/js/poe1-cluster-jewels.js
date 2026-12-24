import { orbitAngleRadians } from './passive-tree-orbit.js';
import { summarizePobItem } from './pob-parser.js';

// PoB PassiveSpec:TranslateClusterOrbitIndex. Cluster-jewel template indices
// (0..11 for Medium/Large, 0..5 for Small) are translated into the main
// tree's orbit-index space before the node angle is calculated.
const CLUSTER_ORBIT_TRANSLATION = {
  '12:16': [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15],
  '16:12': [0, 1, 1, 2, 3, 4, 4, 5, 6, 7, 7, 8, 9, 10, 10, 11],
  '6:16': [0, 3, 5, 8, 11, 13],
  '16:6': [0, 0, 0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 5]
};

function translateClusterOrbitIndex(srcOidx, srcCount, destCount) {
  if (srcCount === destCount) return srcOidx;
  return CLUSTER_ORBIT_TRANSLATION[`${srcCount}:${destCount}`]?.[srcOidx] ?? Math.floor((srcOidx * destCount) / srcCount);
}

function stripItemMarkup(line) {
  return line.replace(/^\{[^}]+\}\s*/, '').trim();
}

/**
 * Parse the layout-relevant parts of one cluster-jewel item description.
 * Returns null for non-cluster jewels or malformed cluster items.
 */
export function parsePoe1ClusterJewel(raw, data) {
  const text = String(raw || '').replace(/\r/g, '');
  if (!text || !data?.jewels) return null;
  const summary = summarizePobItem(text);
  const definition = data.jewels[summary.baseType];
  if (!definition) return null;
  const lines = text.split('\n').map(stripItemMarkup).filter(Boolean);
  const field = (label) => {
    const prefix = `${label}:`;
    const line = lines.find((entry) => entry.startsWith(prefix));
    return line ? line.slice(prefix.length).trim() : '';
  };
  const skillId = field('Cluster Jewel Skill');
  const skill = definition.skills?.[skillId] || {
    name: 'Nothingness',
    icon: 'Art/2DArt/SkillIcons/passives/MasteryBlank.png',
    stats: []
  };
  let nodeCount = Number(field('Cluster Jewel Node Count'));
  if (!Number.isFinite(nodeCount)) nodeCount = definition.maxNodes;
  nodeCount = Math.min(definition.maxNodes, Math.max(definition.minNodes, nodeCount));
  const notables = [];
  let socketCount = 0;
  for (const line of lines) {
    const match = /^(\d+) Added Passive Skills? (?:is|are) (.+)$/.exec(line);
    if (!match) continue;
    const count = Number(match[1]);
    const value = match[2].trim();
    if (/Jewel Sockets?$/i.test(value)) socketCount += count;
    else notables.push(value.replace(/\.$/, ''));
  }
  notables.sort(
    (a, b) => (data.notableSortOrder?.[a] ?? 1e9) - (data.notableSortOrder?.[b] ?? 1e9)
  );
  return { definition, skill, skillId, nodeCount, socketCount, notables };
}

function clusterNotableIndices(definition, info) {
  const sockets = new Set();
  if (definition.size === 'Large' && info.socketCount === 1) {
    sockets.add(6);
  } else {
    for (let i = 0; i < info.socketCount; i += 1) {
      if (definition.socketIndicies[i] != null) sockets.add(definition.socketIndicies[i]);
    }
  }
  const indices = [];
  for (let nodeIndex of definition.notableIndicies) {
    if (indices.length === info.notables.length) break;
    if (definition.size === 'Medium') {
      if (info.socketCount === 0 && info.notables.length === 2) {
        if (nodeIndex === 6) nodeIndex = 4;
        else if (nodeIndex === 10) nodeIndex = 8;
      } else if (info.nodeCount === 4) {
        if (nodeIndex === 10) nodeIndex = 9;
        else if (nodeIndex === 2) nodeIndex = 3;
      }
    }
    if (!sockets.has(nodeIndex)) indices.push(nodeIndex);
  }
  indices.sort((a, b) => a - b);
  return indices;
}

function clusterSmallIndices(definition, info, occupied) {
  const desired = info.nodeCount - info.socketCount - info.notables.length;
  const indices = [];
  for (let nodeIndex of definition.smallIndicies) {
    if (indices.length === desired) break;
    if (definition.size === 'Medium') {
      if (info.nodeCount === 5 && nodeIndex === 4) nodeIndex = 3;
      else if (info.nodeCount === 4) {
        if (nodeIndex === 8) nodeIndex = 9;
        else if (nodeIndex === 4) nodeIndex = 3;
      }
    }
    if (!occupied.has(nodeIndex)) indices.push(nodeIndex);
  }
  return indices;
}

function flatJsonGroup(group) {
  return [group.proxyX, group.proxyY];
}

/**
 * Port of PoB PassiveSpec:BuildSubgraph for cluster jewels. The base tree is
 * never mutated; synthetic cluster nodes are returned in a shallow copy with
 * appended groups/nodes/edges.
 */
export function applyPoe1ClusterJewels(baseTree, spec, data) {
  const jewelSpecs = Array.isArray(spec?.jewels) ? spec.jewels : [];
  if (!baseTree || !data?.jewels || !jewelSpecs.length || !Array.isArray(baseTree.nodes)) return baseTree;
  const allocated = new Set((spec?.nodeIds || []).map(Number));
  const templates = Object.values(data.expansionSockets || {});
  const rawBySocket = new Map(jewelSpecs.map((jewel) => [Number(jewel.nodeId), jewel.raw]));
  const parsedBySocket = new Map();
  for (const [socketId, raw] of rawBySocket) {
    const parsed = parsePoe1ClusterJewel(raw, data);
    if (parsed) parsedBySocket.set(socketId, parsed);
  }
  if (!parsedBySocket.size) return baseTree;
  const groups = baseTree.groups.slice();
  const nodes = baseTree.nodes.slice();
  const edges = baseTree.edges.slice();
  const nodeIds = new Set(nodes.map((node) => Number(node[0])));
  const edgeKeys = new Set(edges.map(([a, b]) => `${Math.min(a, b)}:${Math.max(a, b)}`));
  let changed = false;

  const link = (a, b) => {
    const from = Number(a);
    const to = Number(b);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
    const key = `${Math.min(from, to)}:${Math.max(from, to)}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push([Math.min(from, to), Math.max(from, to)]);
  };

  const buildSubgraph = (socketId, info, inheritedId) => {
    const expansion = data.expansionSockets?.[socketId] || templates.find((entry) => entry.id === socketId);
    const definition = info.definition;
    if (!expansion || !definition) return;
    let id = inheritedId ?? 0x10000;
    if (expansion.size === 2) id += expansion.index << 6;
    else if (expansion.size === 1) id += expansion.index << 9;
    const nodeBase = id + (definition.sizeIndex << 4);
    const groupIndex = groups.length;
    groups.push(flatJsonGroup(expansion));
    const groupOrbit = definition.sizeIndex + 1;
    const skillsPerOrbit = baseTree.skillsPerOrbit[definition.sizeIndex + 1];
    const startOidx = Number(data.orbitOffsets?.[String(expansion.proxy)]?.[String(definition.sizeIndex)] ?? 0);
    const assigned = new Map();
    const records = [];
    const makeRecord = (hash, kind, name, stats, icon, templateIndex) => {
      const record = {
        hash, kind, name, stats, icon, templateIndex,
        orbit: groupOrbit, position: templateIndex ?? 0
      };
      records.push(record);
      if (templateIndex != null) assigned.set(templateIndex, record);
      return record;
    };

    // Pass 1: sockets. PoB maps the cluster's socket slots to its expansion
    // socket templates in jewelIndex order 0,2,1.
    const socketIndices = [];
    if (definition.size === 'Large' && info.socketCount === 1) socketIndices.push([6, 1]);
    else {
      const getJewels = [0, 2, 1];
      for (let i = 0; i < info.socketCount; i += 1) {
        if (definition.socketIndicies[i] != null) socketIndices.push([definition.socketIndicies[i], getJewels[i]]);
      }
    }
    for (const [nodeIndex, jewelIndex] of socketIndices) {
      const socket = templates.find(
        (entry) => entry.group === expansion.proxyGroupId && entry.index === jewelIndex
      );
      if (!socket) continue;
      makeRecord(socket.id, 4, socket.name, '', socket.icon, nodeIndex);
    }

    // Pass 2: notables, sorted by PoB's global notable order.
    const notableIndices = clusterNotableIndices(definition, info);
    info.notables.forEach((name, index) => {
      const nodeIndex = notableIndices[index];
      const template = data.clusterNotables?.[name];
      if (nodeIndex == null || !template) return;
      makeRecord(nodeBase + nodeIndex, 1, template.name || name, (template.stats || []).join('\n'), template.icon, nodeIndex);
    });

    // Pass 3: small passives.
    const occupied = new Set(assigned.keys());
    const smallIndices = clusterSmallIndices(definition, info, occupied);
    smallIndices.forEach((nodeIndex) => {
      makeRecord(nodeBase + nodeIndex, 0, info.skill.name, (info.skill.stats || []).join('\n'), info.skill.icon, nodeIndex);
    });

    // Optional cluster mastery node at the group origin (PoB adds nodeBase+12).
    if (info.skill.masteryIcon) {
      records.push({
        hash: nodeBase + 12, kind: 3, name: 'Nothingness', stats: '', icon: info.skill.masteryIcon,
        templateIndex: null, orbit: 0, position: 0
      });
    }

    for (const record of records) {
      if (record.templateIndex != null) {
        const corrected = (record.templateIndex + startOidx) % definition.totalIndicies;
        record.position = translateClusterOrbitIndex(corrected, definition.totalIndicies, skillsPerOrbit);
      }
      const angle = orbitAngleRadians(baseTree.skillsPerOrbit[record.orbit] || 1, record.position);
      const radius = baseTree.orbitRadii[record.orbit] || 0;
      record.x = Number((expansion.proxyX + Math.sin(angle) * radius).toFixed(3));
      record.y = Number((expansion.proxyY - Math.cos(angle) * radius).toFixed(3));
      if (nodeIds.has(record.hash)) continue;
      nodeIds.add(record.hash);
      nodes.push([
        record.hash, record.x, record.y, record.kind, record.name, record.stats, '', '',
        groupIndex, record.orbit, record.position, record.icon, '', null, '', ''
      ]);
      changed = true;
    }

    // Link the ring in ascending template-index order, close the loop for
    // non-Small clusters, and attach the entrance node to the parent socket.
    let first = null;
    let previous = null;
    for (let i = 0; i < definition.totalIndicies; i += 1) {
      const record = assigned.get(i);
      if (!record) continue;
      if (!first) first = record;
      if (previous) link(previous.hash, record.hash);
      previous = record;
    }
    if (first && previous !== first && definition.size !== 'Small') link(first.hash, previous.hash);
    if (first) link(first.hash, socketId);

    for (const record of records) {
      if (record.kind !== 4 || !allocated.has(record.hash)) continue;
      const child = parsedBySocket.get(record.hash);
      if (child) buildSubgraph(record.hash, child, id);
    }
  };

  for (const expansion of templates) {
    if (expansion.size !== 2 || expansion.parent || !allocated.has(expansion.id)) continue;
    if (!data.expansionSockets?.[expansion.id] || !parsedBySocket.has(expansion.id)) continue;
    if (!baseTree.nodes.some((node) => Number(node[0]) === expansion.id)) continue;
    buildSubgraph(expansion.id, parsedBySocket.get(expansion.id), 0x10000);
  }
  if (!changed) return baseTree;
  return { ...baseTree, nodes, groups, edges };
}
