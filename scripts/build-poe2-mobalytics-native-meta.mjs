'use strict';

/**
 * Build the compact lookup tables needed to import Mobalytics' native PoE2
 * Build Planner exports (the ones used when a guide has no Path of Building
 * code). Source: installed Path of Building Community (PoE2) TreeData 1_0.
 *
 *   node scripts/build-poe2-mobalytics-native-meta.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseLuaValue } from './pob-lua-table.mjs';

const root = path.join(import.meta.dirname, '..');
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const source = path.join(appData, 'Path of Building Community (PoE2)', 'TreeData', '1_0', 'tree.lua');
let lua = fs.readFileSync(source, 'utf8');
lua = lua.slice(lua.indexOf('{')).replace(/^([\t ]*)([A-Za-z_][A-Za-z0-9_]*)\s*=/gm, '$1["$2"]=');
const tree = parseLuaValue(lua);

const passiveIds = {};
for (const [id, node] of Object.entries(tree.nodes || {})) {
  if (node?.stringId) passiveIds[node.stringId] = Number(id);
}

const classes = {};
for (const [classId, cls] of Object.entries(tree.classes || {})) {
  for (const asc of Object.values(cls?.ascendancies || {})) {
    if (!asc?.internalId) continue;
    classes[asc.internalId] = {
      classId: String(classId),
      className: String(cls.name || ''),
      ascendClassName: String(asc.name || '')
    };
  }
}

const out = { treeVersion: '1_0', passiveIds, classes };
const target = path.join(root, 'data', 'poe2', 'mobalytics-native-meta.json');
fs.writeFileSync(target, `${JSON.stringify(out)}\n`, 'utf8');
console.log(
  `wrote ${path.relative(root, target)}: ${Object.keys(passiveIds).length} passive string ids, ` +
  `${Object.keys(classes).length} ascendancy ids, ${Math.round(fs.statSync(target).size / 1024)} KiB`
);
