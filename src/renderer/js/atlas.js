import { buildGraph, cleanPlan, emptyPlan, allocatedSet, spent, spentByTree, toggleNode, setChoice, shareEncode, shareDecode, searchNodes, SUBTREES } from './atlas-core.js';

const $ = (id) => document.getElementById(id);
const isViewer = new URLSearchParams(location.search).get('viewer') === '1';
const canvas = $('atlas-canvas'), ctx = canvas.getContext('2d'), stage = $('atlas-stage'), tip = $('atlas-tip');
const iconCache = new Map();
const artCache = new Map();
function artImage(file) {
  if (!file) return null;
  if (!artCache.has(file)) {
    const img = new Image();
    img.onload = () => scheduleDraw();
    img.src = `./assets/${file}`;
    artCache.set(file, img);
  }
  const img = artCache.get(file);
  return img.complete && img.naturalWidth ? img : null;
}
function nodeIcon(node) {
  if (!node.icon) return null;
  if (!iconCache.has(node.icon)) {
    const img = new Image();
    img.onload = () => scheduleDraw();
    img.src = `./assets/${node.icon}`;
    iconCache.set(node.icon, img);
  }
  const img = iconCache.get(node.icon); return img.complete && img.naturalWidth ? img : null;
}
let tree, graph, serverState = { plans: [], activePlanId: '' }, current = null;
let view = { x: 0, y: 0, zoom: 1 }, selected = null, hover = null, undo = [], redo = [], dirtyTimer = null, toastTimer = null;
let drag = null;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (v) => JSON.parse(JSON.stringify(v));
const kindOf = (n) => n.keystone ? 'Keystone' : n.notable ? 'Notable' : n.atlasRoot ? 'Tree start' : n.free ? 'Free passive' : 'Passive';
const subtreeLabel = (s) => s === 'General' ? 'Core Atlas' : s;
const planCost = () => spent(graph, current);
const lines = (v) => String(v || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const setupOf = (p = current) => ({ master: '', masterPassives: [], waystoneTier: null, waystoneMinMods: null, waystoneCorrupted: false, waystoneRolls: [], tabletType: '', tabletCount: 0, tabletMust: [], tabletOptional: [], ...(p?.setup || {}) });
const newId = () => `atlas-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function toast(message) {
  const el = $( 'atlas-toast'); if (!el) return;
  el.textContent = message; el.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
function snapshot() { return { schema: 1, patch: tree.patch, nodes: [...current.nodes], choices: { ...current.choices }, setup: clone(setupOf()) }; }
function pushUndo(before = snapshot()) { undo.push(before); if (undo.length > 60) undo.shift(); redo = []; }
function refreshButtons() {
  if (isViewer) return;
  $('atlas-undo').disabled = !undo.length; $('atlas-redo').disabled = !redo.length;
  $('atlas-undo').textContent = `↶ Undo${undo.length ? ` (${undo.length})` : ''}`;
  $('atlas-redo').textContent = `↷ Redo${redo.length ? ` (${redo.length})` : ''}`;
}
function renderPoints() {
  const cost = planCost(), label = `${cost} point${cost === 1 ? '' : 's'} spent`;
  $('atlas-viewer-points').textContent = `${current?.name || 'Atlas'} · ${label}`;
  if (isViewer) return;
  $('atlas-points').textContent = label;
  const counts = spentByTree(graph, current), s = setupOf(), bits = [];
  if (s.master) bits.push(`Master: ${s.master}`);
  if (s.waystoneTier) bits.push(`T${s.waystoneTier}${s.waystoneCorrupted ? ' corrupted' : ''} waystone`);
  if (s.tabletType && s.tabletCount) bits.push(`${s.tabletCount}× ${s.tabletType}`);
  $('atlas-tree-counts').innerHTML = SUBTREES.map((name) => `<span><b>${name === 'General' ? 'Atlas' : name}</b> ${counts[name] || 0}</span>`).join('') + (bits.length ? `<span class="atlas-setup-summary">${bits.map(esc).join(' · ')}</span>` : '');
}
function renderPlanList() {
  if (isViewer) return;
  const list = $('atlas-plan-list'); list.innerHTML = '';
  for (const plan of serverState.plans) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.planId = plan.id;
    b.className = `atlas-plan${plan.id === current.id ? ' is-active' : ''}`;
    b.innerHTML = `<span><b>${esc(plan.name || 'Untitled strategy')}</b><small>${esc(plan.farming || 'General')}</small></span><em>${spent(graph, plan.id === current.id ? current : plan)} pts</em>`;
    b.addEventListener('click', () => { if (plan.id !== current.id) void selectPlan(plan.id); });
    list.appendChild(b);
  }
}
function syncMeta() {
  if (isViewer) return;
  $('atlas-name').value = current.name || ''; $('atlas-farming').value = current.farming || '';
  $('atlas-description').value = current.description || '';
  const s = setupOf();
  $('atlas-master').value = s.master || ''; $('atlas-master-passives').value = (s.masterPassives || []).join(', ');
  $('atlas-waystone-tier').value = s.waystoneTier ?? ''; $('atlas-waystone-mods').value = s.waystoneMinMods ?? ''; $('atlas-waystone-corrupted').checked = Boolean(s.waystoneCorrupted);
  $('atlas-waystone-rolls').value = (s.waystoneRolls || []).join('\n'); $('atlas-tablet-type').value = s.tabletType || ''; $('atlas-tablet-count').value = s.tabletCount || '';
  $('atlas-tablet-must').value = (s.tabletMust || []).join('\n'); $('atlas-tablet-optional').value = (s.tabletOptional || []).join('\n');
  renderPoints(); renderPlanList(); renderResults(); refreshButtons(); $('atlas-tree-title').textContent = (current.name || 'ATLAS TREE').toUpperCase();
}
function saveSetup(patch) {
  current.setup = { ...setupOf(), ...patch }; current.updatedAt = new Date().toISOString();
  serverState.plans = serverState.plans.map((p) => p.id === current.id ? current : p);
  renderPoints(); renderPlanList(); void persist();
}
async function persist(immediate = false) {
  if (isViewer || !current) return;
  clearTimeout(dirtyTimer);
  const run = async () => {
    const saved = { ...current, updatedAt: new Date().toISOString() };
    serverState.plans = serverState.plans.map((p) => p.id === saved.id ? saved : p);
    serverState.activePlanId = saved.id;
    const result = await window.nyxih.atlasSavePlan(saved);
    if (result?.ok === false) toast(result.reason || 'Could not save Atlas strategy.');
  };
  if (immediate) await run(); else dirtyTimer = setTimeout(() => void run(), 220);
}
function commit(next, { history = true, message = '' } = {}) {
  if (isViewer) return;
  const before = snapshot(); if (history) pushUndo(before);
  current = { ...current, ...next, updatedAt: new Date().toISOString() };
  serverState.plans = serverState.plans.map((p) => p.id === current.id ? current : p);
  syncMeta(); scheduleDraw(); void persist(); if (message) toast(message);
}

async function selectPlan(id) {
  await persist(true);
  const found = serverState.plans.find((p) => p.id === id); if (!found) return;
  current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), id: found.id, name: found.name, description: found.description || '', farming: found.farming || '', createdAt: found.createdAt, updatedAt: found.updatedAt };
  serverState.activePlanId = current.id; selected = null; undo = []; redo = []; $('atlas-detail').hidden = true;
  await window.nyxih.atlasSetActive(current.id);
  syncMeta(); scheduleDraw(); fitTree();
}
async function createPlan(copyFrom = null) {
  if (isViewer) return; await persist(true);
  const now = new Date().toISOString();
  const plan = copyFrom
    ? { ...clone(copyFrom), id: newId(), name: `${copyFrom.name || 'Strategy'} copy`, createdAt: now, updatedAt: now }
    : { ...emptyPlan(tree.patch), id: newId(), name: `Strategy ${serverState.plans.length + 1}`, description: '', farming: '', createdAt: now, updatedAt: now };
  serverState.plans.push(plan); await window.nyxih.atlasSavePlan(plan); await selectPlan(plan.id);
  toast(copyFrom ? 'Strategy duplicated — edit freely.' : 'New Atlas strategy created.');
}
async function deletePlan() {
  if (isViewer) return;
  if (serverState.plans.length <= 1) { toast('Keep at least one Atlas strategy.'); return; }
  if (!window.confirm(`Delete “${current.name || 'Untitled strategy'}”?`)) return;
  const result = await window.nyxih.atlasDeletePlan(current.id);
  if (result?.ok === false) { toast(result.reason || 'Could not delete strategy.'); return; }
  serverState = result; await selectPlan(serverState.plans[0].id); toast('Strategy deleted.');
}
function fitTree() {
  const r = canvas.getBoundingClientRect();
  let b = tree.bounds;
  // The compact viewer opens framed on the ACTIVE strategy, not on empty
  // corners of the whole Atlas. An empty plan still shows the whole tree.
  const picked = isViewer && current?.nodes?.length ? current.nodes.map((h) => graph.nodes.get(h)).filter(Boolean) : [];
  if (picked.length) {
    b = { minX: Math.min(...picked.map((n) => n.x)), maxX: Math.max(...picked.map((n) => n.x)), minY: Math.min(...picked.map((n) => n.y)), maxY: Math.max(...picked.map((n) => n.y)) };
    const padX = Math.max(380, (b.maxX - b.minX) * .22), padY = Math.max(300, (b.maxY - b.minY) * .22);
    b = { minX: b.minX - padX, maxX: b.maxX + padX, minY: b.minY - padY, maxY: b.maxY + padY };
  }
  const w = b.maxX - b.minX, h = b.maxY - b.minY;
  view.zoom = Math.max(.01, Math.min((r.width - 80) / w, (r.height - 130) / h));
  if (isViewer) view.zoom = Math.max(.018, Math.min((r.width - 34) / w, (r.height - 96) / h));
  view.x = (b.minX + b.maxX) / 2; view.y = (b.minY + b.maxY) / 2;
  scheduleDraw();
}
const toScreen = (x, y) => { const r = canvas.getBoundingClientRect(); return { x: (x - view.x) * view.zoom + r.width / 2, y: (y - view.y) * view.zoom + r.height / 2 }; };
const toWorld = (sx, sy) => { const r = canvas.getBoundingClientRect(); return { x: (sx - r.width / 2) / view.zoom + view.x, y: (sy - r.height / 2) / view.zoom + view.y }; };
// Radius is in world units so every node shrinks/grows with the map. The
// largest silhouettes stay below half the minimum node spacing (154 world
// units) at the fit zoom, eliminating the icon overlap of the first pass.
const radiusOf = (n) => Math.max(2.4, Math.min(42, (n.keystone ? 70 : n.notable ? 54 : n.atlasRoot ? 78 : n.free ? 74 : 40) * view.zoom));
let drawQueued = false;
function scheduleDraw() { if (drawQueued) return; drawQueued = true; requestAnimationFrame(() => { drawQueued = false; draw(); }); }

function draw() {
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) { canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  const bg = ctx.createRadialGradient(r.width * .5, r.height * .42, 0, r.width * .5, r.height * .42, Math.max(r.width, r.height) * .78);
  bg.addColorStop(0, '#181b20'); bg.addColorStop(.5, '#101216'); bg.addColorStop(1, '#090b0e'); ctx.fillStyle = bg; ctx.fillRect(0, 0, r.width, r.height);
  if (!current) return;
  const allocated = allocatedSet(graph, current), positions = new Map();
  for (const n of graph.nodes.values()) positions.set(n.hash, toScreen(n.x, n.y));
  // Current game artwork sits beneath the graph: one central Atlas painting
  // plus the six league-subtree paintings at their exported world bounds.
  if (tree.art?.background) {
    const b = tree.art.background, bg = artImage(b.file);
    if (bg) { const tl = toScreen(b.x, b.y); ctx.save(); ctx.globalAlpha = .82; ctx.drawImage(bg, tl.x, tl.y, b.w * view.zoom, b.h * view.zoom); ctx.restore(); }
  }
  for (const sub of tree.art?.subtrees || []) {
    const bg = artImage(sub.file); if (!bg) continue;
    const tl = toScreen(sub.x, sub.y); ctx.save(); ctx.globalAlpha = .88;
    ctx.drawImage(bg, tl.x, tl.y, sub.w * view.zoom, sub.h * view.zoom); ctx.restore();
  }
  // Delicate in-world grid rings add depth without obscuring the graph.
  ctx.save(); ctx.globalAlpha = .13; ctx.strokeStyle = '#a99c80'; ctx.lineWidth = 1;
  for (const radius of [850, 1700, 2550, 3400]) { const c = toScreen(2.1, -2950); ctx.beginPath(); ctx.ellipse(c.x, c.y, radius * view.zoom, radius * view.zoom, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  for (const edge of tree.edges) {
    const a = positions.get(Number(edge.from)), b = positions.get(Number(edge.to)); if (!a || !b) continue;
    const on = allocated.has(Number(edge.from)) && allocated.has(Number(edge.to));
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = on ? '#b7a98a' : '#313943'; ctx.lineWidth = on ? Math.max(1.25, view.zoom * 12) : Math.max(.65, view.zoom * 5); ctx.globalAlpha = on ? .82 : .66; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const n of graph.nodes.values()) {
    const p = positions.get(n.hash), rad = radiusOf(n), on = allocated.has(n.hash), isHover = hover === n.hash || selected === n.hash;
    const img = nodeIcon(n), major = n.keystone || n.notable || n.atlasRoot;
    if (img && view.zoom > .036) {
      const size = rad * 2.05; ctx.save(); ctx.globalAlpha = on ? 1 : .94;
      if (!on) ctx.filter = 'grayscale(18%) brightness(92%)';
      ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, p.x - size / 2, p.y - size / 2, size, size);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, rad * .74, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#a99c80' : '#252c34'; ctx.fill(); ctx.strokeStyle = on ? '#e0d4b8' : '#58636d'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(p.x, p.y, rad + Math.max(.8, view.zoom * 4.5), 0, Math.PI * 2);
    ctx.strokeStyle = isHover ? '#d5e2e4' : on ? '#bcb094' : major ? '#656f78' : '#4e5963';
    ctx.lineWidth = isHover ? Math.max(1.6, view.zoom * 15) : on ? Math.max(1.45, view.zoom * 11) : Math.max(.65, view.zoom * 4.5); ctx.stroke();
    if (on) { ctx.save(); ctx.shadowColor = '#c6b48b'; ctx.shadowBlur = Math.min(10, 3 + view.zoom * 8); ctx.strokeStyle = '#d1c4a6'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); }
    // Names live in the tooltip and selected-node panel; no always-on label soup.
  }
}

function findNodeAt(clientX, clientY) {
  if (!current) return null;
  const r = canvas.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
  let best = null, bestDist = Infinity;
  for (const n of graph.nodes.values()) { const p = toScreen(n.x, n.y), d = Math.hypot(x - p.x, y - p.y), limit = Math.max(radiusOf(n), 8); if (d <= limit && d < bestDist) { best = n; bestDist = d; } }
  return best;
}
function showTip(n, clientX, clientY) {
  if (!n) { tip.hidden = true; return; }
  const r = stage.getBoundingClientRect(), cost = graph.roots.has(n.hash) || n.free ? 0 : 1;
  tip.innerHTML = `<b>${esc(n.name || `${subtreeLabel(n.subTree)} start`)}</b><span>${esc(kindOf(n))} · ${esc(subtreeLabel(n.subTree))} · ${cost} point${cost === 1 ? '' : 's'}</span>${n.stats.slice(0, 10).map((s) => `<span>${esc(s)}</span>`).join('')}`;
  tip.hidden = false; const left = Math.min(clientX - r.left + 15, r.width - 272), top = Math.min(clientY - r.top + 15, r.height - 120);
  tip.style.left = `${Math.max(6, left)}px`; tip.style.top = `${Math.max(6, top)}px`;
}
function renderDetail() {
  if (isViewer) return;
  const box = $('atlas-detail'), n = selected ? graph.nodes.get(selected) : null;
  if (!n) { box.hidden = true; return; }
  const allocated = allocatedSet(graph, current).has(n.hash), root = graph.roots.has(n.hash);
  const picked = current.choices?.[n.hash], bonus = Number.isInteger(picked) ? n.choices?.[picked] : null;
  const choices = n.choices?.length && allocated ? `<div class="atlas-picked-bonus"><div class="atlas-picked-label">Selected bonus</div>${bonus ? `<strong>${esc(bonus.name)}</strong><p>${esc(bonus.stats.join(' ') || 'This option has no additional effect text.')}</p>` : '<p>No bonus selected yet.</p>'}<button class="atlas-btn atlas-btn-accent" id="atlas-choose-option" type="button">${bonus ? 'Change selected bonus…' : 'Choose bonus…'}</button></div>` : '';
  box.innerHTML = `<button class="atlas-detail-close" id="atlas-detail-close" type="button" aria-label="Close details">✕</button><span class="atlas-detail-type">${esc(kindOf(n))}${allocated ? ' · ALLOCATED' : ''}</span><h2>${esc(n.name || `${subtreeLabel(n.subTree)} start`)}</h2><div class="atlas-detail-sub">${esc(subtreeLabel(n.subTree))} · ${root || n.free ? 'No point cost' : '1 Atlas point'}</div>${n.stats.length ? `<ul>${n.stats.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="atlas-hint">Starting point for this Atlas passive tree.</p>'}${choices}${root ? '' : `<button class="atlas-btn ${allocated ? 'atlas-danger' : 'atlas-btn-accent'}" id="atlas-toggle-node" type="button">${allocated ? 'Refund node' : 'Allocate path'}</button>`}`;
  box.hidden = false;
  $('atlas-detail-close').addEventListener('click', () => { selected = null; renderDetail(); scheduleDraw(); });
  $('atlas-toggle-node')?.addEventListener('click', () => toggleSelected(n.hash));
  $('atlas-choose-option')?.addEventListener('click', () => openChoiceDialog(n.hash));
}
function closeChoiceDialog() { $('atlas-choice-backdrop').hidden = true; }
function openChoiceDialog(hash) {
  if (isViewer) return;
  const n = graph.nodes.get(Number(hash)), backdrop = $('atlas-choice-backdrop'), content = $('atlas-choice-content');
  if (!n?.choices?.length) return;
  const picked = current.choices?.[n.hash];
  content.innerHTML = `<h2 id="atlas-choice-title">${esc(n.name)}</h2><p class="atlas-choice-base">${n.stats.map(esc).join('<br>')}</p><p class="atlas-choice-hint">Selected option can be reallocated at any time</p><div class="atlas-choice-options">${n.choices.map((c, i) => `<button type="button" class="atlas-choice-option${picked === i ? ' is-picked' : ''}" data-choice-index="${i}"><span class="atlas-choice-num">${i + 1}</span><span class="atlas-choice-copy"><strong>${esc(c.name || `Option ${i + 1}`)}</strong>${c.stats.map((s) => `<small>${esc(s)}</small>`).join('')}</span></button>`).join('')}</div>`;
  backdrop.hidden = false;
  content.querySelectorAll('[data-choice-index]').forEach((button) => button.addEventListener('click', () => {
    const index = Number(button.dataset.choiceIndex), before = snapshot();
    pushUndo(before); current = { ...current, choices: setChoice(current, n.hash, index).choices, updatedAt: new Date().toISOString() };
    closeChoiceDialog(); syncMeta(); renderDetail(); scheduleDraw(); void persist();
    toast(`Selected bonus: ${n.choices[index].name}.`);
  }));
  content.querySelector('[data-choice-index]')?.focus();
}
function toggleSelected(hash) {
  if (isViewer) return;
  const before = snapshot(), result = toggleNode(graph, current, hash);
  if (!result.ok) { toast('That node cannot be reached from the allocated tree.'); return; }
  pushUndo(before); current = { ...current, ...result.plan, updatedAt: new Date().toISOString() };
  syncMeta(); renderDetail(); scheduleDraw(); void persist();
  if (result.action === 'allocated') toast(`Allocated ${result.added.length} node${result.added.length === 1 ? '' : 's'}${result.added.length > 1 ? ` (+${result.added.length - 1} path)` : ''}.`);
  if (result.action === 'allocated' && graph.nodes.get(hash)?.choices?.length) openChoiceDialog(hash);
}
function renderResults() {
  if (isViewer) return;
  const query = $('atlas-search').value, subtree = $('atlas-subtree').value, results = searchNodes(graph, query, subtree), box = $('atlas-results');
  $('atlas-search-count').textContent = query ? `${results.length} found` : '';
  if (!query) { box.innerHTML = '<p class="atlas-hint">Search by mechanic, node name or stat. Click a result to jump to it.</p>'; return; }
  if (!results.length) { box.innerHTML = '<p class="atlas-hint">No matching Atlas nodes.</p>'; return; }
  const allocated = allocatedSet(graph, current); box.innerHTML = '';
  for (const n of results.slice(0, 80)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = `atlas-result${allocated.has(n.hash) ? ' is-allocated' : ''}`;
    b.innerHTML = `${esc(n.name || 'Tree start')}<small>${esc(kindOf(n))} · ${esc(subtreeLabel(n.subTree))}${allocated.has(n.hash) ? ' · allocated' : ''}</small>`;
    b.addEventListener('click', () => { selected = n.hash; view.x = n.x; view.y = n.y; view.zoom = Math.max(view.zoom, .3); renderDetail(); scheduleDraw(); showTip(null); });
    box.appendChild(b);
  }
}

function bindCanvas() {
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault(); const r = canvas.getBoundingClientRect(), sx = event.clientX - r.left, sy = event.clientY - r.top;
    const before = toWorld(sx, sy), factor = Math.exp(-event.deltaY * .0013), next = Math.max(.012, Math.min(3.4, view.zoom * factor));
    const after = { x: (sx - r.width / 2) / next + view.x, y: (sy - r.height / 2) / next + view.y };
    view.x += before.x - after.x; view.y += before.y - after.y; view.zoom = next; scheduleDraw();
  }, { passive: false });
  canvas.addEventListener('pointerdown', (event) => { if (event.button !== 0) return; drag = { x: event.clientX, y: event.clientY, cx: view.x, cy: view.y, moved: false }; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', (event) => {
    if (drag) {
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; canvas.classList.add('is-dragging'); view.x = drag.cx - dx / view.zoom; view.y = drag.cy - dy / view.zoom; showTip(null); scheduleDraw(); }
      return;
    }
    const n = findNodeAt(event.clientX, event.clientY); const changed = (n?.hash || null) !== hover; hover = n?.hash || null;
    canvas.classList.toggle('is-pointing', Boolean(n)); showTip(n, event.clientX, event.clientY); if (changed) scheduleDraw();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!drag) return; const wasClick = !drag.moved; drag = null; canvas.classList.remove('is-dragging');
    try { canvas.releasePointerCapture(event.pointerId); } catch { /* already released */ }
    if (wasClick) { const n = findNodeAt(event.clientX, event.clientY); if (!n) { selected = null; renderDetail(); scheduleDraw(); } else if (isViewer) { showTip(n, event.clientX, event.clientY); } else { selected = n.hash; renderDetail(); scheduleDraw(); if (!graph.roots.has(n.hash) && !(event.shiftKey || event.ctrlKey)) { if (allocatedSet(graph, current).has(n.hash) && n.choices?.length) openChoiceDialog(n.hash); else toggleSelected(n.hash); } } }
  });
  canvas.addEventListener('pointerleave', () => { if (!drag) { hover = null; showTip(null); scheduleDraw(); } });
  canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('is-dragging'); });
  new ResizeObserver(() => { scheduleDraw(); }).observe(stage);
}

function bindChrome() {
  if (isViewer) {
    document.body.classList.add('is-viewer'); $('atlas-editor-actions').hidden = true; $('atlas-side').hidden = true; $('atlas-viewer-actions').hidden = false;
    $('atlas-heading').textContent = 'Atlas Quick Viewer'; $('atlas-viewer-plan').addEventListener('change', async (e) => {
      await window.nyxih.atlasSetActive(e.target.value); const found = serverState.plans.find((p) => p.id === e.target.value); if (found) { current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), id: found.id, name: found.name }; renderPoints(); scheduleDraw(); }
    });
    $('atlas-viewer-close').addEventListener('click', () => window.nyxih.atlasViewerClose?.());
    window.nyxih.onAtlasChanged?.((next) => { if (!next?.plans) return; serverState = next; const found = serverState.plans.find((p) => p.id === serverState.activePlanId) || serverState.plans[0]; if (!found) return; const changed=found.id!==current.id||JSON.stringify(found.nodes)!==JSON.stringify(current.nodes)||JSON.stringify(found.choices)!==JSON.stringify(current.choices)||found.budget!==current.budget; current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), id: found.id, name: found.name }; $('atlas-viewer-plan').value = found.id; $('atlas-heading').textContent = current.name || 'Atlas Quick Viewer'; renderPoints(); if(changed) scheduleDraw(); });
    return;
  }
  $('atlas-close').addEventListener('click', () => window.nyxih.atlasClose?.()); $('atlas-open-viewer').addEventListener('click', () => window.nyxih.atlasViewerOpen?.());
  $('atlas-new').addEventListener('click', () => void createPlan()); $('atlas-duplicate').addEventListener('click', () => void createPlan(current)); $('atlas-delete').addEventListener('click', () => void deletePlan());
  $('atlas-name').addEventListener('input', (e) => { current.name = e.target.value; syncTitleOnly(); void persist(); }); $('atlas-farming').addEventListener('input', (e) => { current.farming = e.target.value; void persist(); renderPlanList(); });
  $('atlas-description').addEventListener('input', (e) => { current.description = e.target.value; void persist(); });
  $('atlas-master').addEventListener('change', (e) => saveSetup({ master: e.target.value }));
  $('atlas-master-passives').addEventListener('input', (e) => saveSetup({ masterPassives: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }));
  const num = (id, key) => $(id).addEventListener('input', (e) => saveSetup({ [key]: e.target.value === '' ? null : Math.max(0, Math.min(99, Number(e.target.value) || 0)) }));
  num('atlas-waystone-tier', 'waystoneTier'); num('atlas-waystone-mods', 'waystoneMinMods'); num('atlas-tablet-count', 'tabletCount');
  $('atlas-waystone-corrupted').addEventListener('change', (e) => saveSetup({ waystoneCorrupted: e.target.checked }));
  $('atlas-waystone-rolls').addEventListener('input', (e) => saveSetup({ waystoneRolls: lines(e.target.value) }));
  $('atlas-tablet-type').addEventListener('input', (e) => saveSetup({ tabletType: e.target.value.trim() }));
  $('atlas-tablet-must').addEventListener('input', (e) => saveSetup({ tabletMust: lines(e.target.value) }));
  $('atlas-tablet-optional').addEventListener('input', (e) => saveSetup({ tabletOptional: lines(e.target.value) }));
  $('atlas-undo').addEventListener('click', () => undoOne()); $('atlas-redo').addEventListener('click', () => redoOne());
  $('atlas-reset').addEventListener('click', () => { if (spent(graph,current)===0) return; pushUndo(); current={...current,nodes:[],choices:{}}; selected=null; syncMeta(); renderDetail(); scheduleDraw(); void persist(); toast('Allocation cleared. Undo is available.'); });
  $('atlas-search').addEventListener('input', renderResults); $('atlas-subtree').addEventListener('change', renderResults);
  $('atlas-search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('atlas-results').querySelector('button')?.click(); e.preventDefault(); } });
  $('atlas-export').addEventListener('click', () => openCode('export')); $('atlas-import').addEventListener('click', () => openCode('import'));
  $('atlas-code-cancel').addEventListener('click', () => $('atlas-code-dialog').close()); $('atlas-code-apply').addEventListener('click', () => applyCode());
  $('atlas-choice-close').addEventListener('click', closeChoiceDialog);
  $('atlas-choice-backdrop').addEventListener('mousedown', (event) => { if (event.target === $('atlas-choice-backdrop')) closeChoiceDialog(); });
  window.addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey)) { if (e.key === 'Escape') { if (!$('atlas-choice-backdrop').hidden) closeChoiceDialog(); else { selected = null; renderDetail(); scheduleDraw(); } } return; } if (e.key.toLowerCase() === 'z' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) { e.preventDefault(); if (e.shiftKey) redoOne(); else undoOne(); } else if (e.key.toLowerCase() === 'y' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) { e.preventDefault(); redoOne(); } });
}
function syncTitleOnly() { $('atlas-tree-title').textContent = (current.name || 'ATLAS TREE').toUpperCase(); renderPlanList(); }
function undoOne() { if (!undo.length || isViewer) return; redo.push(snapshot()); const p = undo.pop(); current = { ...current, ...p }; syncMeta(); renderDetail(); scheduleDraw(); void persist(); }
function redoOne() { if (!redo.length || isViewer) return; undo.push(snapshot()); const p = redo.pop(); current = { ...current, ...p }; syncMeta(); renderDetail(); scheduleDraw(); void persist(); }
let codeMode = 'export';
function openCode(mode) {
  codeMode = mode; const d = $('atlas-code-dialog'); $('atlas-code-title').textContent = mode === 'export' ? 'Export Atlas plan code' : 'Import Atlas plan code';
  $('atlas-code-copy').textContent = mode === 'export' ? 'Copy this code to share this tree with another Nyxih user. It includes allocated nodes, selected bonuses and the farming set-up.' : 'Paste a Nyxih Atlas plan code. It replaces allocations in the current strategy after checking this Atlas patch.';
  $('atlas-code-text').value = mode === 'export' ? shareEncode(graph, current) : ''; $('atlas-code-apply').textContent = mode === 'export' ? 'Copy code' : 'Import & replace'; d.showModal();
  if (mode === 'export') { $('atlas-code-text').select(); }
  else $('atlas-code-text').focus();
}
async function applyCode() {
  const d = $('atlas-code-dialog');
  if (codeMode === 'export') { const text = $('atlas-code-text').value; try { await navigator.clipboard.writeText(text); toast('Atlas plan code copied.'); } catch { $('atlas-code-text').select(); document.execCommand('copy'); toast('Atlas plan code copied.'); } d.close(); return; }
  const decoded = shareDecode(graph, $('atlas-code-text').value); if (!decoded.ok) { toast(decoded.reason); return; }
  pushUndo(); current = { ...current, ...decoded.plan, updatedAt: new Date().toISOString() }; selected = null; d.close(); syncMeta(); renderDetail(); scheduleDraw(); void persist(); toast('Atlas plan imported.');
}

async function boot() {
  try {
    tree = await window.nyxih.atlasTree(); graph = buildGraph(tree); serverState = await window.nyxih.atlasState(); tree=graph.tree;
    if (!serverState?.plans?.length) { toast('No saved Atlas strategies found.'); return; }
    $('atlas-patch-label').textContent = `PATCH ${tree.patch} · ${graph.nodes.size} NODES · ${tree.edges.length} CONNECTIONS`;
    $('atlas-subtree').innerHTML = `<option value="All">All trees</option>${SUBTREES.map((s) => `<option value="${s}">${esc(subtreeLabel(s))}</option>`).join('')}`;
    document.title = isViewer ? 'Nyxih — Atlas Quick Viewer' : 'Nyxih — Atlas Tree';
    if (isViewer) { $('atlas-viewer-plan').innerHTML = serverState.plans.map((p) => `<option value="${esc(p.id)}">${esc(p.name || 'Untitled')}</option>`).join(''); $('atlas-viewer-plan').value = serverState.activePlanId || serverState.plans[0].id; }
    bindCanvas(); bindChrome();
    const found = serverState.plans.find((p) => p.id === serverState.activePlanId) || serverState.plans[0];
    current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), id: found.id, name: found.name, description: found.description || '', farming: found.farming || '', createdAt: found.createdAt, updatedAt: found.updatedAt };
    if (isViewer) { $('atlas-heading').textContent = current.name || 'Atlas Quick Viewer'; renderPoints(); } else { syncMeta(); }
    requestAnimationFrame(() => { fitTree(); scheduleDraw(); });
  } catch (error) { console.error(error); document.body.innerHTML = `<div style="padding:30px;color:#ffb8aa;font:15px Segoe UI"><h2>Atlas editor could not load</h2><p>${esc(error?.message || error)}</p></div>`; }
}
void boot();
