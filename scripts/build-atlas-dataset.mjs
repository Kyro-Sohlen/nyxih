// Build the bundled Path of Exile 2 1.0.1.2.2 Atlas snapshot.
// Authoritative source: ExileDB's public Atlas planner payload, read from the
// game files and checked against client build 1.0.1.2.2 (captured 2026-12-27).
// Option art comes from the installed client's PassiveSkills /
// PassiveSkillVariants / PassiveSkillVariantTypes tables, normalized into
// data/poe2/atlas/choice-variants.json by import-poe2-atlas-choices.mjs.
// Run: node scripts/build-atlas-dataset.mjs [saved-exiledb-atlas-tree.html]
// The first argument is optional; without it the live public page is fetched.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_PAGE = 'https://exiledb.com/atlas/tree';
const html = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : await (await fetch(URL_PAGE)).text();
const parts = [];
for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/g)) parts.push(JSON.parse(m[1]));
const flight = parts.join('');
const start = flight.indexOf('{"patch":"1.0.1.2.2","kinds"');
let depth = 0, inStr = false, escaped = false, end = -1;
for (let i = start; i >= 0 && i < flight.length; i += 1) {
  const c = flight[i];
  if (inStr) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inStr = false; }
  else if (c === '"') inStr = true; else if (c === '{') depth += 1; else if (c === '}') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
}
if (start < 0 || end < 0) throw new Error('ExileDB Atlas payload not found');
const raw = JSON.parse(flight.slice(start, end));
const variantManifest = JSON.parse(fs.readFileSync(path.join(root, 'data', 'poe2', 'atlas', 'choice-variants.json'), 'utf8'));
const variantChoicesFor = (id) => variantManifest.nodes?.[String(id)] || null;
const names = ['Atlas', 'Ritual', 'Breach', 'Delirium', 'Abyss', 'Incursion', 'Expedition'];
const subtreeName = (n) => n === 'Atlas' ? 'General' : n;
function choicesFrom(name, lines) {
  if (lines.length < 2) return null;
  const isLabel = (s) => /^[A-Z][^:\n]{0,70}:\s*\S/.test(s) && !s.startsWith('- ');
  const first = lines.findIndex((s, i) => i > 0 && isLabel(s));
  let from = first;
  if (first < 0) {
    const rest = lines.slice(1), plain = rest.filter((s) => s.length <= 32 && !/[.!?;]$/.test(s));
    if (rest.length >= 2 && plain.length >= 2) from = 1; else return null;
  } else if (from > 1) {
    while (from > 1 && lines[from - 1].length <= 32 && !/[.!?;]$/.test(lines[from - 1])) from -= 1;
  } else from = 1;
  const options = lines.slice(from).filter((s) => s && !s.startsWith('- ')).map((s) => {
    const m = s.match(/^([^:]{1,70}):\s*(.*)$/);
    if (m) return { name: m[1].replace(/\.$/, ''), stats: m[2] ? [m[2]] : [] };
    return { name: s.replace(/\.$/, ''), stats: [] };
  });
  if (options.length < 2) return null;
  return { options, base: lines.slice(0, from) };
}
const nodes = {};
let choiceNodes = 0, optionCount = 0, missingIcon = 0;
for (const t of raw.nodes) {
  const [x, y, kindIndex, nameIndex, descIndex, , gameId, iconIndex] = t;
  const name = raw.strings[nameIndex] || '';
  const description = raw.strings[descIndex] || '';
  const lines = description.split('\n').map((s) => s.trim()).filter(Boolean);
  const variantChoices = variantChoicesFor(gameId);
  let choice = variantChoices ? choicesFrom(name, lines) : null;
  if (variantChoices) {
    if (!choice || choice.options.length !== variantChoices.choices.length) throw new Error(`Choice parse mismatch for ${name} (${gameId})`);
    choice.options = choice.options.map((option, index) => {
      const variant = variantChoices.choices[index];
      const variantName = String(variant?.name || '').replace(/\.$/, '');
      if (!variant || (variantName !== option.name && !variantName.endsWith(`: ${option.name}`))) throw new Error(`Choice variant order mismatch for ${name} (${gameId})`);
      return { ...option, variantId: variant.variantId, icon: variant.icon };
    });
  } else if (choice) {
    // An ordinary long notable can look like a list of options to the
    // description heuristic. The client's variant tables are authoritative:
    // without a PassiveSkillVariants entry it is not a multi-choice node.
    choice = null;
  }
  // raw.sub is indexed exactly like raw.nodes (the tuple's last value is the icon index).
  const index = raw.nodes.indexOf(t);
  const subtree = raw.subtrees[raw.sub[index]]?.name || names[0];
  // ExileDB's node tuple stores the generic masteryblank icon for every
  // subtree start. The official subtree records carry the actual, distinct
  // starting-point artwork (the seven large circular root portraits).
  const startArt = kindIndex === 3 ? raw.subtrees[raw.sub[index]]?.icon || '' : '';
  const iconName = startArt ? startArt.split('/').pop() : raw.icons[iconIndex] || '';
  if (!iconName) missingIcon += 1;
  const node = {
    id: String(gameId), hash: gameId, name, kind: raw.kinds[kindIndex], subTree: subtreeName(subtree),
    x, y, group: 0, orbit: 0, orbitIndex: 0,
    stats: choice ? choice.base : lines,
    icon: iconName ? (startArt ? `atlas-art/${iconName}` : `atlas-icons/${iconName}.webp`) : ''
  };
  if (kindIndex === 1) node.notable = true;
  if (kindIndex === 2) node.keystone = true;
  if (kindIndex === 3) node.atlasRoot = true;
  if (choice) { node.choices = choice.options; choiceNodes += 1; optionCount += choice.options.length; }
  nodes[gameId] = node;
}
// raw.links is a flat list of [fromIndex,toIndex] pairs into raw.nodes.
const edges = [], seen = new Set();
for (let i = 0; i + 1 < raw.links.length; i += 2) {
  const a = raw.nodes[raw.links[i]]?.[6], b = raw.nodes[raw.links[i + 1]]?.[6];
  if (!a || !b || !nodes[a] || !nodes[b]) throw new Error(`bad link ${raw.links[i]} → ${raw.links[i + 1]}`);
  const key = a < b ? `${a}>${b}` : `${b}>${a}`; if (seen.has(key)) continue; seen.add(key); edges.push({ from: a, to: b });
}
const roots = raw.subtrees.map((s) => raw.nodes[s.root]?.[6]).filter(Boolean);
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
for (const n of Object.values(nodes)) { minX = Math.min(minX, n.x); minY = Math.min(minY, n.y); maxX = Math.max(maxX, n.x); maxY = Math.max(maxY, n.y); }
if (Object.keys(nodes).length !== 281 || edges.length !== 300 || roots.length !== 7 || raw.patch !== '1.0.1.2.2') throw new Error(`unexpected ExileDB snapshot ${Object.keys(nodes).length}/${edges.length}/${roots.length}/${raw.patch}`);
if (choiceNodes !== 48 || optionCount !== 155) throw new Error(`unexpected choice count ${choiceNodes}/${optionCount}`);
const out = {
  schema: 2, game: 'poe2', patch: raw.patch, generated: '2026-12-30', title: 'Path of Exile 2 Atlas Passive Tree',
  pointBudget: null, perTreeBudgets: false,
  source: { url: URL_PAGE, dataset: 'Atlas Tree Planner serialized payload', attribution: 'ExileDB (exiledb.com/atlas/tree), read from GGG client files 1.0.1.2.2; rebuilt 2026-12-30; choice option art from PassiveSkills/PassiveSkillVariants/PassiveSkillVariantTypes normalized in data/poe2/atlas/choice-variants.json', sha256: crypto.createHash('sha256').update(JSON.stringify(raw)).digest('hex') },
  attribution: 'Atlas names, descriptions, options, geometry and icons © Grinding Gear Games. Extracted by ExileDB; not affiliated with or endorsed by GGG. No per-tree point caps are invented: the game files do not state them.',
  bounds: { minX, minY, maxX, maxY }, roots: [...new Set(roots)], nodes, edges,
  subtrees: raw.subtrees.map((s) => ({ name: s.name === 'Atlas' ? 'Core Atlas' : s.name, sourceName: s.name, budget: null })),
  art: {
    background: { ...raw.background, file: `atlas-art/${raw.background.src.split('/').pop()}` },
    subtrees: raw.subtrees.map((s) => s.background ? { name: s.name, ...s.background, file: `atlas-art/${s.background.src.split('/').pop()}` } : null).filter(Boolean),
    startIcons: raw.subtrees.map((s) => s.icon ? { name: subtreeName(s.name), src: s.icon, file: `atlas-art/${s.icon.split('/').pop()}` } : null).filter(Boolean),
    frames: raw.frames.map((pair) => pair.map((src) => `atlas-art/${src.split('/').pop()}`))
  }
};
// Nyxih layout polish: align each right-hand league wheel's centre with its
// left-hand row partner. Every node and its background receive the same delta,
// so the original topology, internal layout and root-relative-to-wheel shape
// stay intact. ExileDB's raw positions put the right column 16-36 px lower at
// the default fit, making the paired vertical columns read as crooked.
const artCentre = (name) => {
  const art = out.art.subtrees.find((entry) => entry.name === name);
  return art ? { x: art.x + art.w / 2, y: art.y + art.h / 2 } : null;
};
out.layout = { alignedSideTrees: [] };
for (const [rightName, leftName] of [['Abyss', 'Ritual'], ['Expedition', 'Delirium'], ['Incursion', 'Breach']]) {
  const right = artCentre(rightName), left = artCentre(leftName);
  if (!right || !left) continue;
  const dy = left.y - right.y;
  if (!dy) continue;
  for (const node of Object.values(out.nodes)) {
    if (node.subTree !== rightName) continue;
    node.y += dy;
  }
  const art = out.art.subtrees.find((entry) => entry.name === rightName);
  art.y += dy;
  out.layout.alignedSideTrees.push({ subtree: rightName, reference: leftName, dy });
}
let alignedMinX = Infinity, alignedMinY = Infinity, alignedMaxX = -Infinity, alignedMaxY = -Infinity;
for (const n of Object.values(out.nodes)) {
  alignedMinX = Math.min(alignedMinX, n.x);
  alignedMinY = Math.min(alignedMinY, n.y);
  alignedMaxX = Math.max(alignedMaxX, n.x);
  alignedMaxY = Math.max(alignedMaxY, n.y);
}
out.bounds = { minX: alignedMinX, minY: alignedMinY, maxX: alignedMaxX, maxY: alignedMaxY };
const target = path.join(root, 'data', 'poe2', 'atlas', 'tree.json');
fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, JSON.stringify(out));
console.log(JSON.stringify({ target, patch: out.patch, nodes: Object.keys(nodes).length, edges: edges.length, roots: roots.length, choiceNodes, optionCount, missingIcon }));
