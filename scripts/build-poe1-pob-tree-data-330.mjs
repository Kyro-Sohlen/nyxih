import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseLuaValue } from './pob-lua-table.mjs';
const root = path.join(import.meta.dirname, '..');
const version = process.argv[2] || '3_30';
const source = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Path of Building Community', 'TreeData', version, 'tree.lua');
const raw = parseLuaValue(fs.readFileSync(source, 'utf8'));
const constants = raw.constants;
const radii = constants.orbitRadii;
const perOrbit = constants.skillsPerOrbit;
function angleDegrees(count, pos) {
  if (count === 16) return [0,30,45,60,90,120,135,150,180,210,225,240,270,300,315,330][pos];
  if (count === 40) return [0,10,20,30,40,45,50,60,70,80,90,100,110,120,130,135,140,150,160,170,180,190,200,210,220,225,230,240,250,260,270,280,290,300,310,315,320,330,340,350][pos];
  return (360 * pos) / count;
}
const rows = new Map();
let skipped = 0;
for (const [key, n] of Object.entries(raw.nodes)) {
  const hash = Number(key);
  const groupIndex = Number(n.group) - 1;
  if (!Number.isFinite(hash) || n.isProxy || !raw.groups[groupIndex] || n.expansionJewel?.parent !== undefined) { skipped++; continue; }
  const group = raw.groups[groupIndex];
  const count = perOrbit[n.orbit] || 1;
  const angle = angleDegrees(count, n.orbitIndex) * Math.PI / 180;
  const kind = n.isAscendancyStart ? 5 : n.isMastery ? 3 : n.isJewelSocket ? 4 : n.isKeystone ? 2 : n.isNotable ? 1 : Number.isInteger(n.classStartIndex) ? 7 : 0;
  const x = Number((group.x + Math.sin(angle) * (radii[n.orbit] || 0)).toFixed(3));
  const y = Number((group.y - Math.cos(angle) * (radii[n.orbit] || 0)).toFixed(3));
  rows.set(hash, { hash, x, y, kind, name: n.name || `Passive ${hash}`, stats: (n.stats || []).join('\n'), ascendancy: n.ascendancyName || '', reminder: (n.reminderText || []).join('\n'), group: groupIndex, orbit: n.orbit || 0, pos: n.orbitIndex || 0, icon: n.icon || '', activeEffect: n.activeEffectImage || '', inactiveIcon: n.inactiveIcon || '', activeIcon: n.activeIcon || '', classStartIndex: Number.isInteger(n.classStartIndex) ? n.classStartIndex : null, out: (n.out || []).map(Number).filter(Number.isFinite) });
}
let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
for (const n of rows.values()) { minX=Math.min(minX,n.x); minY=Math.min(minY,n.y); maxX=Math.max(maxX,n.x); maxY=Math.max(maxY,n.y); }
const edges = new Map();
for (const a of rows.values()) for (const other of a.out) { const b = rows.get(other); if (!b || a.hash===b.hash) continue; if (a.kind===3||b.kind===3||a.kind===7||b.kind===7) continue; if ((a.ascendancy||'') !== (b.ascendancy||'')) continue; const from=Math.min(a.hash,b.hash), to=Math.max(a.hash,b.hash); edges.set(`${from}:${to}`,[from,to]); }
const kinds = ['small','notable','keystone','mastery','jewel','ascendancy-start','attribute','class-start'];
const packed = [...rows.values()].map(n => [n.hash,n.x,n.y,n.kind,n.name,n.stats,n.ascendancy,n.reminder,n.group,n.orbit,n.pos,n.icon,n.activeEffect,n.classStartIndex,n.inactiveIcon,n.activeIcon]);
const output = { game:'poe1', treeVersion:version, source:`Path of Building Community TreeData ${version} tree.lua (exact groups, orbits and connectors)`, bounds:{minX,minY,maxX,maxY}, kinds, groups:raw.groups.map(g=>[g.x,g.y]), orbitRadii:radii, skillsPerOrbit:perOrbit, nodes:packed, edges:[...edges.values()] };
const outFile = path.join(root,'data','poe1','passive-tree-dots-3_30.json');
fs.writeFileSync(outFile, `${JSON.stringify(output)}\n`, 'utf8');
console.log(`wrote ${outFile}: ${packed.length} nodes, ${edges.size} edges, ${raw.groups.length} groups, skipped ${skipped}; bounds ${JSON.stringify(output.bounds)}`);
