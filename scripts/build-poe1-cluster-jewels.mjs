'use strict';

/**
 * Build the compact PoE1 cluster-jewel graph data from the user's installed
 * Path of Building Community data. The runtime only ships the parsed JSON.
 *
 *   node scripts/build-poe1-cluster-jewels.mjs [3_29]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseLuaValue } from './pob-lua-table.mjs';

const root = path.join(import.meta.dirname, '..');
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const pobRoot = path.join(appData, 'Path of Building Community');
const version = process.argv[2] || '3_29';

// ClusterJewels.lua is an auto-generated Lua table with bare identifier keys.
// Quote only line-leading keys, then use the same Lua parser as TreeData.
let clusterText = fs.readFileSync(path.join(pobRoot, 'Data', 'ClusterJewels.lua'), 'utf8');
clusterText = clusterText.replace(/^([\t ]*)([A-Za-z_][A-Za-z0-9_]*)\s*=/gm, '$1["$2"]=');
const cluster = parseLuaValue(clusterText);
const tree = parseLuaValue(fs.readFileSync(path.join(pobRoot, 'TreeData', version, 'tree.lua'), 'utf8'));

const notables = {};
for (const [name, order] of Object.entries(cluster.notableSortOrder || {})) {
  const template = Object.values(tree.nodes).find((node) => node.isNotable && node.name === name);
  if (!template) continue;
  notables[name] = { name, icon: template.icon, stats: template.stats || [] };
}

const expansionSockets = {};
for (const [id, node] of Object.entries(tree.nodes)) {
  const expansion = node.expansionJewel;
  if (!expansion) continue;
  const proxy = tree.nodes[String(expansion.proxy)];
  const proxyGroup = proxy ? tree.groups[proxy.group] : null;
  expansionSockets[id] = {
    id: Number(id),
    name: node.name || 'Jewel Socket',
    icon: node.icon || '',
    size: Number(expansion.size) || 0,
    index: Number(expansion.index) || 0,
    proxy: String(expansion.proxy || ''),
    parent: expansion.parent ? String(expansion.parent) : null,
    group: Number.isInteger(node.group) ? Number(node.group) : null,
    proxyGroupId: proxy ? proxy.group : null,
    proxyX: proxyGroup?.x ?? 0,
    proxyY: proxyGroup?.y ?? 0
  };
}

const out = {
  source: `Path of Building Community ClusterJewels.lua + TreeData ${version}`,
  jewels: cluster.jewels,
  notableSortOrder: cluster.notableSortOrder || {},
  orbitOffsets: cluster.orbitOffsets || {},
  clusterNotables: notables,
  expansionSockets
};
const target = path.join(root, 'data', 'poe1', 'cluster-jewels.json');
fs.writeFileSync(target, `${JSON.stringify(out)}\n`, 'utf8');
console.log(
  `wrote ${path.relative(root, target)}: ${Object.keys(out.jewels).length} sizes, ` +
  `${Object.keys(notables).length} notables, ${Object.keys(expansionSockets).length} expansion sockets, ` +
  `${Math.round(fs.statSync(target).size / 1024)} KiB`
);
