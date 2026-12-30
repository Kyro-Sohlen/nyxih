// Build the renderer's compact PoE2 passive-tree rows from GGG's canonical
// public export (grindinggear/poe2-skilltree-export data.json). Only visual
// metadata that the export does not carry (PoB2 overlay frame names,
// ascendancy display names, connectionArt, class/attribute/variant choices)
// is decorated from the installed PoB2 1_0 tree. Node coordinates, kinds,
// base stats, groups and connections come from the official GGG export.
//
// Fetch: scripts/fetch-poe2-ggg-export.mjs
// Run: node scripts/build-poe2-official-tree-data.mjs
// PoB2 input: %APPDATA%\Path of Building Community (PoE2)\TreeData\1_0\tree.json
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const officialPath = process.argv[2] || path.join(root, '.tools', 'official-poe2-export', 'data.json');
const official = JSON.parse(fs.readFileSync(officialPath, 'utf8'));
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const pobTreePath =
  process.argv[3] ||
  process.env.POB2_TREE_JSON ||
  path.join(appData, 'Path of Building Community (PoE2)', 'TreeData', '1_0', 'tree.json');
if (!fs.existsSync(pobTreePath)) {
  console.error(`Missing installed PoB2 tree.json at ${pobTreePath}`);
  process.exit(1);
}
const pobTree = JSON.parse(fs.readFileSync(pobTreePath, 'utf8'));
const pobNodes = pobTree.nodes || {};
const reference = JSON.parse(fs.readFileSync(path.join(root, 'data', 'poe2', 'pob2-art-reference.json'), 'utf8'));
const refNodes = reference.nodes || {};
const officialNodes = Object.values(official.nodes || {});

const kindOf = (node) =>
  node.classStartIndex !== undefined ? 7
    : node.isAscendancyStart ? 5
      : node.isMastery ? 3
        : node.isJewelSocket ? 4
          : node.isKeystone ? 2
            : node.isNotable ? 1
              : node.isGenericAttribute ? 6
                : 0;

// GGG's export contains 172 unnamed placeholder records for not-yet-released
// classes/ascendancies (empty name + empty icon + no stats). They are not
// visible in game/PoB, so only named nodes are part of the rendered tree.
const nodes = officialNodes.filter((node) => String(node.name || '').trim() && Number.isInteger(Number(node.skill)));
const byId = new Map(nodes.map((node) => [Number(node.skill), node]));
const kinds = ['small', 'notable', 'keystone', 'mastery', 'jewel', 'ascendancy-start', 'attribute', 'class-start'];
const kindValue = new Map(nodes.map((node) => [Number(node.skill), kindOf(node)]));

// GGG stats use [keyword] and [Display|Replacement] markup. PoB/tree.lua and
// our tooltip expect clean display text; the official export itself is the
// source for every stat line.
const cleanMarkup = (value) =>
  String(value ?? '')
    .replace(/<[^>]+>\{([^}]+)\}/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1');
const cleanStats = (stats) => cleanMarkup((stats || []).join('\n'));

const iconFor = (node) => {
  const icon = String(node.icon || '');
  if (!icon) return '';
  return icon.replace(/\.png$/i, '.dds');
};
const activeEffectFor = (node) =>
  String(node.activeEffectImage || '').replace(/\.png$/i, '');
const ascendancyName = (node) => {
  const pob = pobNodes[String(node.skill)];
  if (pob?.ascendancyName) return pob.ascendancyName;
  const ref = refNodes[String(node.skill)];
  if (ref?.ascendancy) return ref.ascendancy;
  // Fallback for a node that did not exist in the PoB2 snapshot: derive a
  // readable name from the official ascendancy start node with the same id.
  if (!node.ascendancyId) return '';
  const start = nodes.find((other) => other.isAscendancyStart && other.ascendancyId === node.ascendancyId && other.name);
  return start?.name || node.ascendancyId;
};

let packed = nodes.map((node) => {
  const pob = pobNodes[String(node.skill)] || {};
  const ref = refNodes[String(node.skill)] || {};
  const kind = kindValue.get(Number(node.skill));
  const id = Number(node.skill);
  return [
    id,
    Number(node.x),
    Number(node.y),
    kind,
    cleanMarkup(pob.name || node.name || ''),
    cleanStats(node.stats),
    ascendancyName(node),
    String(pob.flavourText || node.flavourText || ''),
    Number(node.group),
    Number(node.orbit),
    Number(node.orbitIndex),
    String(pob.icon || iconFor(node)),
    activeEffectFor(node),
    pob.nodeOverlay || ref.overlay || null,
    kind === 4,
    false,
    ref.connectionArt || ''
  ];
});
// Campaign stat/quest-reward nodes used to be missing from GGG's export and
// were restored from PoB2. The refreshed 1.0.1 export now contains them; keep
// their 19 reward-disc flags from the PoB2 campaign reference. The three
// removed legacy ascendancy nodes are NOT restored.
const campaign = JSON.parse(fs.readFileSync(path.join(root, 'data', 'poe2', 'campaign-nodes.json'), 'utf8'));
const officialIds = new Set(packed.map((row) => row[0]));
const campaignRows = (campaign.nodes || []).filter((row) => row[15] === true && !officialIds.has(row[0]));
packed = packed.concat(campaignRows);
const campaignFlagIds = new Set((campaign.nodes || []).filter((row) => row[15] === true).map((row) => row[0]));
for (const row of packed) {
  if (campaignFlagIds.has(row[0])) row[15] = true;
}

// Official `out` edges are the canonical undirected graph. Apply PoB2's
// PassiveTree connector-eligibility rules (no OnlyImage/ClassStart endpoints,
// no self-links, no edges between different ascendancies), then retain the
// official precomputed orbit centre (orbitX/orbitY) for every curved edge.
const edges = new Map();
const connectionRows = [];
let filteredEdges = 0;
for (const node of nodes) {
  const a = Number(node.skill);
  const aKind = kindValue.get(a);
  for (const rawTarget of node.out || []) {
    const b = Number(rawTarget);
    const target = byId.get(b);
    if (!target || a === b) continue;
    const bKind = kindValue.get(b);
    if (aKind === 3 || bKind === 3) continue;
    if ((node.ascendancyId || '') !== (target.ascendancyId || '')) continue;
    if (aKind === 7 || bKind === 7) continue;
    filteredEdges += 1;
    const conn = (node.connections || []).find((entry) => Number(entry.to) === b);
    // GGG's export stores curved connector orbit indices zero-based
    // (0..8); PoB's connector textures/radius table are one-based
    // (Orbit1..Orbit9). Official orbit=0 rows have no orbitX/orbitY and are
    // straight LineConnector quads (same as PoB's 2147483647 sentinel).
    // Rows without a `connections` entry keep orbit 0, meaning same-orbit
    // arc / straight fallback in BuildConnector.
    const rawOrbit = Number(conn?.orbit || 0);
    const hasOfficialCentre =
      conn && Number.isFinite(Number(conn.orbitX)) && Number.isFinite(Number(conn.orbitY));
    const orbit = conn ? (hasOfficialCentre ? rawOrbit + 1 : 2147483647) : 0;
    const from = Math.min(a, b);
    const to = Math.max(a, b);
    const key = `${from}:${to}`;
    const row = [a, b, orbit];
    if (hasOfficialCentre) {
      row.push(Number(conn.orbitX), Number(conn.orbitY));
    }
    connectionRows.push(row);
    if (!edges.has(key)) {
      const edge = [from, to, orbit];
      if (row.length > 3) edge.push(row[3], row[4]);
      edges.set(key, edge);
    }
  }
}

const groupSource = official.groups || {};
const maxGroup = Math.max(0, ...Object.keys(groupSource).map(Number));
const groups = Array.from({ length: maxGroup + 1 }, () => null);
for (const [key, group] of Object.entries(groupSource)) {
  if (group && Number.isFinite(Number(group.x)) && Number.isFinite(Number(group.y))) {
    groups[Number(key)] = [Number(group.x), Number(group.y)];
  }
}

let minX = Infinity;
let minY = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;
for (const node of nodes) {
  const x = Number(node.x);
  const y = Number(node.y);
  if (x < minX) minX = x;
  if (y < minY) minY = y;
  if (x > maxX) maxX = x;
  if (y > maxY) maxY = y;
}

const kindCounts = Object.fromEntries(kinds.map((name) => [name, packed.filter((row) => row[3] === kinds.indexOf(name)).length]));
const output = {
  game: 'poe2',
  treeVersion: '1_0',
  source: 'GGG official grindinggear/poe2-skilltree-export data.json 1.0.1 (nodes/groups/x/y/connections/base stats); PoB2 0.23.1 TreeData/1_0 for names, icons, overlays, ascendancy display names and class/attribute/variant options',
  sourceTree: official.tree || 'Default',
  officialNamedNodes: nodes.length,
  officialPlaceholderNodes: officialNodes.length - nodes.length,
  campaignNodes: campaignRows.length,
  campaignRewardNodes: campaignFlagIds.size,
  ascendancyAnchors: reference.ascendancyAnchors || {},
  bounds: { minX, minY, maxX, maxY },
  kinds,
  groups,
  // Official connections carry exact orbit centres; these old fallback radii
  // are only used if an edge lacks precomputed orbitX/orbitY.
  orbitRadii: [0, 82, 162, 335, 493, 662, 846, 251, 1080, 1322],
  skillsPerOrbit: [1, 12, 24, 24, 72, 72, 72, 24, 72, 144],
  nodes: packed,
  edges: [...edges.values()],
  connectionRows
};
fs.writeFileSync(path.join(root, 'data', 'poe2', 'passive-tree-dots.json'), JSON.stringify(output));

// GGG's public export has current positions/stats but no class-switchable
// options, attribute choices or player-choice variant data. PoB2's local
// tree.json carries those. Keep them in a companion manifest so the packed
// node rows stay the same shape and the base data can stay under its size cap.
const optionFields = (option) => {
  const result = {};
  if (option.name) result.name = cleanMarkup(option.name);
  if (Array.isArray(option.stats)) result.stats = cleanStats(option.stats);
  if (option.icon) result.icon = String(option.icon);
  if (option.effectId !== undefined && Number.isFinite(Number(option.effectId))) result.effectId = Number(option.effectId);
  if (option.ascendancyName) result.ascendancyName = String(option.ascendancyName);
  if (option.nodeOverlay) result.overlay = option.nodeOverlay;
  return result;
};
const nodeOptions = { source: 'PoB2 0.23.1 TreeData/1_0 tree.json — class, attribute and variant option display metadata', switchable: {}, variants: {}, attributes: {} };
for (const [id, pob] of Object.entries(pobNodes)) {
  if (!pob?.options) continue;
  if (pob.isSwitchable) {
    nodeOptions.switchable[id] = Object.fromEntries(
      Object.entries(pob.options).map(([key, option]) => [key, optionFields(option || {})])
    );
  } else if (pob.isMultipleChoiceVariant && Array.isArray(pob.options)) {
    nodeOptions.variants[id] = pob.options.map((option) => optionFields(option || {}));
  } else if (pob.isAttribute && Array.isArray(pob.options)) {
    nodeOptions.attributes[id] = pob.options.map((option) => optionFields(option || {}));
  }
}
const optionsPath = path.join(root, 'data', 'poe2', 'passive-tree-node-options.json');
fs.writeFileSync(optionsPath, JSON.stringify(nodeOptions));
console.log(
  `wrote data/poe2/passive-tree-dots.json from OFFICIAL GGG data.json: ${nodes.length} named nodes (skipped ${officialNodes.length - nodes.length} unnamed placeholders) + ${campaignRows.length} restored campaign nodes = ${packed.length}, ` +
    `${edges.size} edges, ${connectionRows.length} directed connectors (${filteredEdges} out rows), ${groups.filter(Boolean).length} groups; ` +
    `${JSON.stringify(kindCounts)}; ${(fs.statSync(path.join(root, 'data', 'poe2', 'passive-tree-dots.json')).size / 1024).toFixed(0)} KiB`
);
console.log(
  `wrote passive-tree-node-options.json: switchable ${Object.keys(nodeOptions.switchable).length}, variants ${Object.keys(nodeOptions.variants).length}, attributes ${Object.keys(nodeOptions.attributes).length}; ${(fs.statSync(optionsPath).size / 1024).toFixed(0)} KiB`
);
