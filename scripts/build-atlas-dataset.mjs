// Builds the bundled Nyxih Atlas snapshot from a version-pinned ExileData export.
// Run: node scripts/build-atlas-dataset.mjs [Atlas.json] [old-atlasGraph.json]
// The Atlas graph is decoded from GGG's PassiveSkills export (via ExileData).
// Choice labels come from the MIT-licensed poe2-build-converter reference
// (PraedythXIV, 27f5dad); its matching is by stable node id/name.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PATCH = '1.0.1.2.2';
const rawUrl = `https://data.exiledata.dev/poe2/${PATCH}/passive_skill_trees/Atlas.json`;
const oldUrl = 'https://raw.githubusercontent.com/PraedythXIV/poe2-build-converter/27f5dad/src/data/atlasGraph.json';

async function readJson(arg, url) {
  const buf = arg ? fs.readFileSync(arg) : Buffer.from(await (await fetch(url)).arrayBuffer());
  return { json: JSON.parse(buf.toString('utf8')), sha256: crypto.createHash('sha256').update(buf).digest('hex') };
}

const raw = await readJson(process.argv[2], rawUrl);
const old = await readJson(process.argv[3], oldUrl);
const src = raw.json;
const oldByName = new Map(Object.values(old.json.nodes).map((n) => [n.name, n]));
const oldById = new Map(Object.values(old.json.nodes).map((n) => [n.id, n]));
const iconPath = path.join(root, 'src', 'renderer', 'assets', 'atlas-icons.json');
const icons = fs.existsSync(iconPath) ? JSON.parse(fs.readFileSync(iconPath, 'utf8')) : {};
const placements = new Map();
for (let gi = 0; gi < src.groups.length; gi += 1) {
  for (const p of src.groups[gi].passives) placements.set(String(p.hash), { ...p, gi, gx: src.groups[gi].x, gy: src.groups[gi].y });
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clean = (s) => String(s || '').replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
const nodes = {};
let missingPlacement = 0;
for (const [hash, p] of Object.entries(src.passives)) {
  const q = placements.get(String(hash));
  if (!q) { missingPlacement += 1; continue; }
  const r = src.orbit_radii[q.radius] || 0;
  const n = q.radius > 0 ? src.skills_per_orbit[q.radius] : 0;
  const theta = n ? (2 * Math.PI * q.position_clockwise) / n : 0;
  const x = q.gx + r * Math.sin(theta);
  const y = q.gy - r * Math.cos(theta);
  const prev = oldByName.get(p.name) || oldById.get(p.id);
  const node = {
    id: p.id, hash: Number(hash), name: p.name || '', icon: p.icon || '',
    iconRect: icons[p.icon] || null,
    stats: (p.stat_text || []).map(clean).filter(Boolean), rawStats: p.stats || {},
    x: +x.toFixed(1), y: +y.toFixed(1), group: q.gi, orbit: q.radius, orbitIndex: q.position_clockwise,
    subTree: p.atlas_subtree?.id || 'General'
  };
  if (p.is_notable) node.notable = true;
  if (p.is_keystone) node.keystone = true;
  if (p.is_atlas_root) node.atlasRoot = true;
  if (p.is_free) node.free = true;
  if (p.is_multiple_choice) node.multipleChoice = true;
  if (p.is_multiple_choice_option) node.choiceOption = true;
  if (prev?.choices?.length) node.choices = prev.choices.map((c) => ({ name: c.name, stats: (c.stats || []).map(clean) }));
  nodes[hash] = node;
}
const edges = [];
const seenEdges = new Set();
for (const [hash, q] of placements) {
  for (const target of q.connections || []) {
    const a = Number(hash), b = Number(target);
    const key = a < b ? `${a}>${b}` : `${b}>${a}`;
    if (seenEdges.has(key)) continue;
    if (!nodes[a] || !nodes[b]) throw new Error(`edge endpoint missing: ${a} -> ${b}`);
    seenEdges.add(key);
    edges.push({ from: a, to: b });
  }
}
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
for (const n of Object.values(nodes)) { minX = Math.min(minX, n.x); minY = Math.min(minY, n.y); maxX = Math.max(maxX, n.x); maxY = Math.max(maxY, n.y); }
const roots = src.roots.map(Number);
if (Object.keys(nodes).length !== 281 || edges.length !== 300 || roots.length !== 7 || missingPlacement) {
  throw new Error(`unexpected Atlas snapshot: nodes=${Object.keys(nodes).length}, edges=${edges.length}, roots=${roots.length}, missing=${missingPlacement}`);
}
const out = {
  schema: 1, game: 'poe2', patch: PATCH, generated: '2026-12-27',
  title: 'Path of Exile 2 Atlas Passive Tree',
  pointBudget: 123,
  source: { url: rawUrl, sha256: raw.sha256, choices: { url: oldUrl, sha256: old.sha256, license: 'MIT (poe2-build-converter, PraedythXIV)' } },
  attribution: 'Atlas node and choice data are Path of Exile 2 game data © Grinding Gear Games. Not affiliated with or endorsed by GGG. Choice labels normalized from the MIT poe2-build-converter reference.',
  constants: { orbitRadii: src.orbit_radii, skillsPerOrbit: src.skills_per_orbit },
  bounds: { minX: Math.floor(minX), minY: Math.floor(minY), maxX: Math.ceil(maxX), maxY: Math.ceil(maxY) },
  roots, nodes, edges
};
const target = path.join(root, 'data', 'poe2', 'atlas', 'tree.json');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(out));
console.log(JSON.stringify({ target, patch: PATCH, nodes: Object.keys(nodes).length, edges: edges.length, roots, bounds: out.bounds, withChoices: Object.values(nodes).filter((n) => n.choices).length }));
