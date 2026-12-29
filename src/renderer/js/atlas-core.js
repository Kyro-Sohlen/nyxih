// Shared, DOM-free Atlas allocation model used by the editor, viewer and tests.
export const SUBTREES = ['General', 'Breach', 'Ritual', 'Delirium', 'Abyss', 'Incursion', 'Expedition'];

export function buildGraph(tree) {
  const nodes = new Map(Object.values(tree.nodes).map((node) => [Number(node.hash), node]));
  const adjacency = new Map([...nodes.keys()].map((hash) => [hash, []]));
  for (const edge of tree.edges) {
    const a = Number(edge.from), b = Number(edge.to);
    if (!nodes.has(a) || !nodes.has(b)) throw new Error(`Atlas edge endpoint missing: ${a} → ${b}`);
    adjacency.get(a).push(b); adjacency.get(b).push(a);
  }
  const roots = new Set(tree.roots.map(Number));
  return { tree, nodes, adjacency, roots };
}

export const emptyPlan = (patch = '') => ({ schema: 1, patch, nodes: [], choices: {} });

// Roots are always available for zero points. Everything left must remain
// connected to a root, otherwise the game would not allow the allocation.
export function cleanPlan(graph, plan) {
  const choices = {};
  for (const [key, value] of Object.entries(plan?.choices || {})) {
    const hash = Number(key), node = graph.nodes.get(hash);
    if (node?.choices?.length && Number.isInteger(value) && value >= 0 && value < node.choices.length) choices[hash] = value;
  }
  const candidates = new Set();
  for (const value of plan?.nodes || []) {
    const hash = Number(value);
    if (graph.nodes.has(hash) && !graph.roots.has(hash) && graph.nodes.get(hash).allocatable !== false) candidates.add(hash);
  }
  const reachable = new Set(graph.roots);
  const queue = [...graph.roots];
  while (queue.length) {
    for (const next of graph.adjacency.get(queue.shift()) || []) {
      if (next !== undefined && candidates.has(next) && !reachable.has(next)) { reachable.add(next); queue.push(next); }
    }
  }
  const nodes = [...candidates].filter((hash) => reachable.has(hash)).sort((a, b) => a - b);
  for (const hash of Object.keys(choices)) if (!reachable.has(Number(hash))) delete choices[hash];
  return { schema: 1, patch: String(plan?.patch || graph.tree.patch || ''), nodes, choices, ...(plan?.setup && typeof plan.setup === 'object' ? { setup: plan.setup } : {}) };
}

export function allocatedSet(graph, plan) {
  const cleaned = cleanPlan(graph, plan);
  return new Set([...graph.roots, ...cleaned.nodes]);
}
export const nodeCost = (graph, hash) => graph.roots.has(hash) || graph.nodes.get(hash)?.free ? 0 : 1;
export const spent = (graph, plan) => cleanPlan(graph, plan).nodes.reduce((sum, hash) => sum + (graph.nodes.get(hash)?.free ? 0 : 1), 0);

/** The PoE 2 export has named wheels; the official PoE 1 3.30 export is one tree. */
export function subtreeNames(tree) {
  if (tree?.game === 'poe2') return [...SUBTREES];
  const names = [...new Set(Object.values(tree?.nodes || {}).map((node) => String(node.subTree || '').trim()).filter(Boolean))].sort();
  return names.length ? names : ['Atlas'];
}

export function spentByTree(graph, plan) {
  const counts = Object.fromEntries(subtreeNames(graph.tree).map((name) => [name, 0]));
  for (const hash of cleanPlan(graph, plan).nodes) {
    const n = graph.nodes.get(hash);
    if (!n || n.free) continue;
    const name = String(n.subTree || '').trim() || (graph.tree?.game === 'poe1' ? 'Atlas' : 'General');
    if (!(name in counts)) counts[name] = 0;
    counts[name] += 1;
  }
  return counts;
}

// Multi-source Dijkstra by POINT COST (not edge count): existing allocated
// paths cost zero, so new routes attach to the closest owned branch.
export function pathTo(graph, plan, targetHash) {
  const target = Number(targetHash);
  if (!graph.nodes.has(target)) return null;
  const allocated = allocatedSet(graph, plan);
  if (allocated.has(target)) return [target];
  const dist = new Map(), prev = new Map(), done = new Set();
  for (const hash of allocated) { dist.set(hash, 0); prev.set(hash, null); }
  const all = [...allocated];
  while (all.length) {
    all.sort((a, b) => (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity));
    const at = all.shift();
    if (done.has(at)) continue;
    done.add(at);
    if (at === target) break;
    for (const next of graph.adjacency.get(at) || []) {
      if (done.has(next)) continue;
      const cost = (dist.get(at) || 0) + nodeCost(graph, next);
      if (cost < (dist.get(next) ?? Infinity)) { dist.set(next, cost); prev.set(next, at); all.push(next); }
    }
  }
  if (!prev.has(target)) return null;
  const path = [];
  for (let at = target; at !== null; at = prev.get(at)) path.push(at);
  return path.reverse();
}

export function toggleNode(graph, inputPlan, targetHash) {
  const hash = Number(targetHash), plan = cleanPlan(graph, inputPlan);
  if (!graph.nodes.has(hash)) return { ok: false, reason: 'missing', plan };
  if (graph.roots.has(hash)) return { ok: false, reason: 'root', plan };
  const allocated = allocatedSet(graph, plan);
  if (allocated.has(hash)) {
    const keep = new Set(plan.nodes); keep.delete(hash);
    // Cascade refund: anything whose only routes went through this node is removed.
    const next = cleanPlan(graph, { ...plan, nodes: [...keep] });
    return { ok: true, action: 'refunded', plan: next, removed: plan.nodes.filter((h) => !next.nodes.includes(h)) };
  }
  if (graph.nodes.get(hash).allocatable === false) return { ok: false, reason: 'unallocatable', plan };
  const path = pathTo(graph, plan, hash);
  if (!path) return { ok: false, reason: 'unreachable', plan };
  const added = path.filter((h) => !allocated.has(h) && !graph.roots.has(h));
  // PoE 2's export has no point caps, so its plans must stay uncapped. The
  // official PoE 1 export supplies points.totalPoints (150 for 3.30); enforce
  // only a cap the tree itself supplies.
  const budget = Number(graph.tree?.pointBudget);
  const before = spent(graph, plan);
  const cost = added.reduce((sum, node) => sum + nodeCost(graph, node), 0);
  if (budget > 0 && before + cost > budget) {
    return { ok: false, reason: 'budget', needed: cost, remaining: Math.max(0, budget - before), budget, plan };
  }
  const next = cleanPlan(graph, { ...plan, nodes: [...plan.nodes, ...added] });
  return { ok: true, action: 'allocated', plan: next, added, path };
}

export function setChoice(plan, hash, index) {
  const choices = { ...(plan.choices || {}) };
  if (index === null || index === undefined || index < 0) delete choices[hash];
  else choices[hash] = index;
  return { ...plan, choices };
}

export function shareEncode(graph, plan) {
  const cleaned = cleanPlan(graph, plan);
  const payload = JSON.stringify({ v: 1, g: graph.tree.game || '', p: graph.tree.patch, n: cleaned.nodes, c: cleaned.choices, s: cleaned.setup || {} });
  const b64 = typeof Buffer !== 'undefined' ? Buffer.from(payload).toString('base64url') : btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `NYXATLAS1.${b64}`;
}
export function shareDecode(graph, text) {
  const match = String(text || '').trim().match(/^NYXATLAS1\.([A-Za-z0-9_-]+)$/);
  if (!match) return { ok: false, reason: 'That is not a Nyxih Atlas plan code.' };
  try {
    const json = typeof Buffer !== 'undefined' ? Buffer.from(match[1], 'base64url').toString('utf8') : atob(match[1].replace(/-/g, '+').replace(/_/g, '/'));
    const obj = JSON.parse(json);
    if (obj.v !== 1 || !Array.isArray(obj.n)) return { ok: false, reason: 'Unsupported Atlas code version.' };
    const plan = cleanPlan(graph, { nodes: obj.n, choices: obj.c || {}, patch: obj.p, setup: obj.s || {} });
    if (obj.g && graph.tree.game && obj.g !== graph.tree.game) return { ok: false, reason: `Code is for ${obj.g === 'poe1' ? 'Path of Exile 1' : 'Path of Exile 2'}, not this Atlas.` };
    if (obj.p && obj.p !== graph.tree.patch) return { ok: false, reason: `Code is for patch ${obj.p}; this editor has ${graph.tree.patch}.` };
    return { ok: true, plan };
  } catch { return { ok: false, reason: 'That Atlas code is damaged.' }; }
}
/**
 * Every printed passage that can match a node search, including each
 * multi-choice option's name and effect text. A hidden node can opt into
 * extra searchable unlock text without inventing conditions in the bundled
 * snapshot (which currently has no hidden entries).
 */
export function searchNodeHits(node, term) {
  const q = String(term || '').trim().toLowerCase();
  if (!q) return [];
  const hits = [];
  const add = (kind, text, option = '') => {
    const value = String(text || '');
    if (value && value.toLowerCase().includes(q)) hits.push({ kind, text: value, option });
  };
  add('name', node?.name);
  for (const stat of node?.stats || []) add('stat', stat);
  for (const choice of node?.choices || []) {
    add('option', choice?.name);
    for (const stat of choice?.stats || []) add('optionStat', stat, choice?.name || '');
  }
  if (node?.hidden || node?.locked) {
    for (const field of ['unlock', 'unlockText', 'unlockRequirement', 'requirement']) add('unlock', node[field]);
  }
  return hits;
}

export function searchNodes(graph, term, subtree = 'All') {
  const q = String(term || '').trim();
  if (!q) return [];
  return [...graph.nodes.values()].filter((node) => node.name && (subtree === 'All' || node.subTree === subtree) &&
    searchNodeHits(node, q).length > 0);
}
