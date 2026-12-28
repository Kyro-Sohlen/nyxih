import { buildGraph, cleanPlan, emptyPlan, allocatedSet, spent, spentByTree, toggleNode, setChoice, shareEncode, shareDecode, searchNodes, pathTo, SUBTREES } from './atlas-core.js';
import { enhanceSelects } from './select-menu.js';
import { TABLET_TYPES } from './regex-core.js';
import POE2_AFFIXES from './regex-affixes-poe2.js';
import { MODIFIER_TRADE_STATS } from './atlas-modifier-trade.js';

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
let mastersCatalog = null, pickerKind = '';
let view = { x: 0, y: 0, zoom: 1 }, selected = null, hover = null, undo = [], redo = [], dirtyTimer = null, toastTimer = null;
let drag = null;
let searchMatchSet = new Set();
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (v) => JSON.parse(JSON.stringify(v));
const kindOf = (n) => n.keystone ? 'Keystone' : n.notable ? 'Notable' : n.atlasRoot ? 'Tree start' : n.free ? 'Free passive' : 'Passive';
const subtreeLabel = (s) => s === 'General' ? 'Core Atlas' : s;
const planCost = () => spent(graph, current);
const lines = (v) => String(v || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const setupOf = (p = current) => ({ master: '', masterPassives: [], waystoneTier: null, waystoneMinMods: null, waystoneCorrupted: false, waystoneRolls: [], tabletType: '', tabletCount: 0, tabletMust: [], tabletOptional: [], ...(p?.setup || {}) });
function renderMasterSelection() {
  if (isViewer || !current) return;
  const s = setupOf(), names = s.masterPassives || [];
  $('atlas-master-passives').textContent = names.length ? `${names.length} / 4 selected` : 'Choose passives…';
  $('atlas-master-selected').innerHTML = names.length ? names.map((name) => `<span><b class="atlas-mod">${esc(name)}</b></span>`).join('') : (s.master ? '<small>No passives selected</small>' : '');
}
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
function renderPlanSelect() {
  if (isViewer) return;
  const select = $('atlas-plan-select');
  if (!select) return;
  select.innerHTML = serverState.plans
    .map((plan) => {
      const name = plan.id === current.id ? current.name : plan.name;
      return `<option value="${esc(plan.id)}">${esc(name || 'Untitled strategy')}</option>`;
    })
    .join('');
  select.value = current.id;
  select._nyxihSync?.();
}
function syncMeta() {
  if (isViewer) return;
  $('atlas-name').value = current.name || ''; $('atlas-farming').value = current.farming || '';
  $('atlas-description').value = current.description || '';
  const s = setupOf();
  $('atlas-master').value = s.master || ''; $('atlas-master')._nyxihSync?.();
  renderMasterSelection();
  $('atlas-waystone-tier').value = s.waystoneTier ?? ''; $('atlas-waystone-mods').value = s.waystoneMinMods ?? ''; $('atlas-waystone-corrupted').checked = Boolean(s.waystoneCorrupted);
  $('atlas-tablet-type').textContent = s.tabletType || 'Choose tablet…'; $('atlas-tablet-count').value = s.tabletCount || '';
  renderSetupLists();
  renderPoints(); renderPlanSelect(); renderResults(); refreshButtons(); $('atlas-tree-title').textContent = (current.name || 'ATLAS TREE').toUpperCase();
}
function saveSetup(patch) {
  current.setup = { ...setupOf(), ...patch }; current.updatedAt = new Date().toISOString();
  serverState.plans = serverState.plans.map((p) => p.id === current.id ? current : p);
  const s = setupOf();
  renderMasterSelection();
  $('atlas-tablet-type').textContent = s.tabletType || 'Choose tablet…';
  renderSetupLists(); renderPoints(); renderPlanSelect(); void persist();
}
function renderSetupLists() {
  const s = setupOf();
  for (const field of ['waystoneRolls', 'tabletMust', 'tabletOptional']) {
    const box = $({ waystoneRolls: 'atlas-waystone-rolls', tabletMust: 'atlas-tablet-must', tabletOptional: 'atlas-tablet-optional' }[field]); box.innerHTML = '';
    if (!s[field]?.length) { box.innerHTML = '<span class="atlas-empty-mods">None added yet</span>'; continue; }
    s[field].forEach((text, index) => {
      const chip = document.createElement('span'); chip.className = 'atlas-mod-chip';
      chip.innerHTML = `<span class="atlas-mod">${esc(text)}</span><button type="button" title="Remove modifier" aria-label="Remove modifier">×</button>`;
      chip.querySelector('button').addEventListener('click', () => { const next = setupOf()[field].filter((_, i) => i !== index); saveSetup({ [field]: next }); });
      box.appendChild(chip);
    });
  }
  for (const kind of ['waystone', 'tablet']) {
    const mods = kind === 'waystone' ? (s.waystoneRolls || []) : [...(s.tabletMust || []), ...(s.tabletOptional || [])];
    for (const button of document.querySelectorAll(`[data-atlas-group-trade="${kind}"], [data-atlas-group-regex="${kind}"]`)) button.disabled = !mods.length;
  }
}
function atlasBuildMods(kind) {
  const s = setupOf(), texts = kind === 'waystone' ? (s.waystoneRolls || []) : [...(s.tabletMust || []), ...(s.tabletOptional || [])];
  const tokens = POE2_AFFIXES.find((entry) => entry.name === kind)?.tokens || [];
  return texts.map((text) => ({ text, token: tokens.find((entry) => entry.name === text || entry.text === text), statId: MODIFIER_TRADE_STATS[kind]?.[text] }));
}
async function openAtlasGroupTrade(kind) {
  const mods = atlasBuildMods(kind), mapped = mods.filter((m) => m.statId), skipped = mods.length - mapped.length;
  if (!mapped.length) { toast('No selected modifier has a matching GGG trade stat.'); return; }
  const query = { status: { option: 'available' }, stats: [{ type: 'and', filters: mapped.map((m) => ({ id: m.statId, disabled: false, hide: false, value: { min: 1 } })) }] };
  if (kind === 'waystone') {
    // GGG has no item type called "Waystone". Use the same map category and
    // non-unique rarity that Nyxih's validated waystone price query uses.
    const tier = Number(setupOf().waystoneTier);
    query.filters = { type_filters: { filters: { category: { option: 'map' }, rarity: { option: 'nonunique' } } } };
    if (Number.isFinite(tier) && tier > 0) query.filters.map_filters = { filters: { map_tier: { min: tier, max: tier } } };
  } else {
    // Precursor Tablet is a category with many named types; never set query.type.
    query.filters = { type_filters: { filters: { category: { option: 'map.tablet' } } } };
  }
  const statLabels = Object.fromEntries(mapped.map((m) => [m.statId, m.text]));
  const result = await window.nyxih.openInTrade?.({ kind: 'item', queryBody: { query, sort: { price: 'asc' } }, label: `${kind === 'waystone' ? 'Waystone' : 'Tablet'} · ${current.name || 'Atlas strategy'}`, statLabels });
  toast(result?.ok ? `Trade Search opened with all ${mapped.length} ${kind} modifier${mapped.length === 1 ? '' : 's'}${skipped ? ` (${skipped} without a GGG stat skipped)` : ''}.` : (result?.message || 'Could not open Trade Search.'));
}
async function saveAtlasGroupRegex(kind) {
  const mods = atlasBuildMods(kind), fragments = [...new Set(mods.map((m) => m.token?.regex).filter(Boolean))];
  if (!fragments.length) { toast('Pick catalog modifiers first to generate a regex.'); return; }
  const body = fragments.join('|');
  const name = `Atlas ${kind} — ${current.name || 'Strategy'}`.slice(0, 150);
  try {
    await window.nyxih.librarySave({ kind: 'regex', name, body, category: 'Atlas' });
    toast(`${kind === 'waystone' ? 'Waystone' : 'Tablet'} regex saved to Atlas: ${body}`);
  } catch (error) { toast(error?.message || 'Could not save the regex.'); }
}
let pickerRows = () => [], pickerCustom = null, pickerMode = '';
function paintPicker(query = '') {
  const q = query.trim().toLowerCase(), box = $('atlas-picker-options'); box.innerHTML = '';
  box.classList.toggle('is-master-grid', pickerMode === 'master');
  const rows = pickerRows().filter((row) => !q || `${row.label} ${row.sub || ''}`.toLowerCase().includes(q));
  if (!rows.length) {
    if (q && pickerCustom) { const b = document.createElement('button'); b.type = 'button'; b.className = 'atlas-picker-option'; b.innerHTML = `<span class="atlas-picker-check">+</span><span><strong class="atlas-mod">Use typed modifier: ${esc(query.trim())}</strong><small>Add your own roll text</small></span>`; b.addEventListener('click', () => pickerCustom(query.trim())); box.appendChild(b); return; }
    box.innerHTML = '<p class="atlas-hint">No matching choices.</p>'; return;
  }
  const limited = $('atlas-picker-options').closest('.atlas-picker-dialog').classList.contains('is-modifier') ? rows.slice(0, q ? 24 : 12) : rows;
  for (const row of limited) {
    const b = document.createElement('button'); b.type = 'button'; b.className = `atlas-picker-option${row.selected ? ' is-picked' : ''}`;
    if (pickerMode === 'master' && row.icon) {
      b.className = `atlas-master-tile${row.selected ? ' is-picked' : ''}`;
      b.innerHTML = `<span class="atlas-master-icon"><img src="./assets/${esc(row.selected ? row.activeIcon : row.icon)}" alt="" draggable="false" /><i>${row.selected ? '✓' : ''}</i></span><span class="atlas-master-name">${esc(row.label)}</span><span class="atlas-master-tile-tip"><strong>${esc(row.label)}</strong>${(row.effects || []).map((line) => `<b class="atlas-master-effect">${esc(line)}</b>`).join('')}${row.flavour ? `<em>${esc(row.flavour)}</em>` : ''}<small>${row.selected ? 'Selected · click to remove' : 'Click to select'}</small></span>`;
    } else b.innerHTML = `<span class="atlas-picker-check">${row.selected ? '✓' : '+'}</span><span><strong class="atlas-mod">${esc(row.label)}</strong>${row.sub ? `<small>${esc(row.sub)}</small>` : ''}</span>`;
    b.addEventListener('click', () => { row.onPick(); paintPicker($('atlas-picker-search').value); });
    box.appendChild(b);
  }
}
function openPicker(title, help, rows, compact = false, mode = '') {
  pickerRows = rows; pickerCustom = null; pickerMode = mode; $('atlas-picker-title').textContent = title; $('atlas-picker-help').textContent = help;
  $('atlas-picker-backdrop').querySelector('.atlas-picker-dialog').classList.toggle('is-modifier', compact);
  $('atlas-picker-backdrop').querySelector('.atlas-picker-dialog').classList.toggle('is-master-graphic', mode === 'master');
  $('atlas-picker-search').value = ''; paintPicker(''); $('atlas-picker-backdrop').hidden = false; $('atlas-picker-search').focus();
}
function closePicker() { $('atlas-picker-backdrop').hidden = true; }
function openMasterPassivesPicker() {
  const s = setupOf(), master = mastersCatalog?.masters?.[s.master];
  if (!master) { toast('Choose an Atlas Master first.'); return; }
  const rows = () => master.passives.map((p) => ({ label: p.name, sub: `${p.name} ${(p.effects || []).join(' ')} ${p.flavour || ''}`, icon: p.icon, activeIcon: p.activeIcon, flavour: p.flavour, effects: p.effects || [], selected: (setupOf().masterPassives || []).includes(p.name), onPick: () => {
    const list = setupOf().masterPassives || [];
    if (!list.includes(p.name) && list.length >= 4) { toast('A Master allows at most 4 selected passives. Remove one first.'); return; }
    saveSetup({ masterPassives: list.includes(p.name) ? list.filter((n) => n !== p.name) : [...list, p.name] });
    $('atlas-picker-help').textContent = `${master.name} · ${setupOf().masterPassives.length} / 4 selected. Select the passives that matter for this strategy.`;
  } }));
  openPicker(`${master.name} passives`, `${master.name} · ${(s.masterPassives || []).length} / 4 selected. Click an icon to select up to four passives; hover for its name and description.`, rows, false, 'master');
}
function openTabletTypePicker() {
  openPicker('Tablet type', 'Choose the Precursor Tablet used by this farming strategy.', () => TABLET_TYPES.map(([, label]) => {
    const value = `${label} Tablet`;
    return { label: value, selected: setupOf().tabletType === value, onPick: () => { saveSetup({ tabletType: value }); closePicker(); } };
  }));
}
function openModifierPicker(field) {
  const kind = field === 'waystoneRolls' ? 'waystone' : 'tablet';
  const tokens = POE2_AFFIXES.find((entry) => entry.name === kind)?.tokens || [];
  const titles = { waystoneRolls: ['Waystone modifiers', 'Search and add the waystone rolls required for this strategy.'], tabletMust: ['Mandatory tablet modifiers', 'Add the modifiers every listed tablet should have.'], tabletOptional: ['Optional tablet modifiers', 'Add luxury or recommended modifiers.' ] };
  openPicker(titles[field][0], titles[field][1], () => tokens.map((t) => ({ label: t.text, sub: 'Modifier', selected: (setupOf()[field] || []).includes(t.text), onPick: () => {
    const list = setupOf()[field] || []; if (!list.includes(t.text)) saveSetup({ [field]: [...list, t.text] }); closePicker();
  } })), true);
  pickerCustom = (text) => { const list = setupOf()[field] || []; if (!list.includes(text)) saveSetup({ [field]: [...list, text] }); closePicker(); };
  $('atlas-picker-backdrop').querySelector('.atlas-picker-dialog').classList.add('is-modifier');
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

function adoptPlan(found) {
  current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), share: found.share ? clone(found.share) : null, id: found.id, name: found.name, description: found.description || '', farming: found.farming || '', createdAt: found.createdAt, updatedAt: found.updatedAt };
  serverState.activePlanId = current.id; selected = null; undo = []; redo = []; $('atlas-detail').hidden = true;
  syncMeta(); scheduleDraw(); fitTree();
}
async function selectPlan(id) {
  await persist(true);
  const found = serverState.plans.find((p) => p.id === id); if (!found) return;
  adoptPlan(found);
  await window.nyxih.atlasSetActive(current.id);
}
async function createPlan(copyFrom = null) {
  if (isViewer) return; await persist(true);
  const now = new Date().toISOString();
  const plan = copyFrom
    ? { ...clone(copyFrom), id: newId(), name: `${copyFrom.name || 'Strategy'} copy`, share: undefined, createdAt: now, updatedAt: now }
    : { ...emptyPlan(tree.patch), id: newId(), name: `Strategy ${serverState.plans.length + 1}`, description: '', farming: '', createdAt: now, updatedAt: now };
  serverState.plans.push(plan); await window.nyxih.atlasSavePlan(plan); await selectPlan(plan.id);
  toast(copyFrom ? 'Strategy duplicated — edit freely.' : 'New Atlas strategy created.');
}
async function saveStrategy() {
  const name = String(current.name || '').trim();
  if (!name) { toast('Give this strategy a name before saving.'); $('atlas-name').focus(); return; }
  current.name = name;
  syncMeta();
  await persist(true);
  toast('Strategy saved with allocation, bonuses and farming set-up.');
}
let deletingPlan = false;
async function deletePlan() {
  if (isViewer || deletingPlan) return;
  if (serverState.plans.length <= 1) { toast('Keep at least one Atlas strategy.'); return; }
  if (!window.confirm(`Delete “${current.name || 'Untitled strategy'}”?`)) return;
  deletingPlan = true;
  try {
    // Drop any pending debounce before deleting. selectPlan() saves the
    // current plan first, so it must never be used to adopt a just-deleted
    // plan: that save put the deleted strategy straight back into the store.
    clearTimeout(dirtyTimer); dirtyTimer = null;
    const result = await window.nyxih.atlasDeletePlan(current.id);
    if (result?.ok === false) { toast(result.reason || 'Could not delete strategy.'); return; }
    serverState = result;
    const next = serverState.plans.find((p) => p.id === result.activePlanId) || serverState.plans[0];
    if (!next) { toast('Could not find the next Atlas strategy.'); return; }
    adoptPlan(next);
    await window.nyxih.atlasSetActive(current.id);
    toast('Strategy deleted.');
  } finally {
    deletingPlan = false;
  }
}
function fitTree() {
  const r = canvas.getBoundingClientRect();
  let b = tree.bounds;
  // Quick Viewer frames the complete Atlas symmetrically. Framing only the
  // allocated nodes made minimax strategies bunch toward the right and look
  // lower on that side because the unused left subtrees were outside the fit.
  const picked = [];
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
const radiusOf = (n) => Math.max(2.6, Math.min(44, (n.keystone ? 96 : n.notable ? 76 : n.atlasRoot ? 72 : n.free ? 76 : 50) * view.zoom));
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
    const img = nodeIcon(n), chosen = current.choices?.[n.hash], hasChosen = on && n.choices?.length && Number.isInteger(chosen);
    if (img && view.zoom > .036) {
      const size = rad * 1.72; ctx.save(); ctx.globalAlpha = on ? 1 : .94;
      if (!on) ctx.filter = 'grayscale(18%) brightness(92%)';
      ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, p.x - size / 2, p.y - size / 2, size, size);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, rad * .74, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#a99c80' : '#252c34'; ctx.fill(); ctx.strokeStyle = on ? '#e0d4b8' : '#58636d'; ctx.lineWidth = 1; ctx.stroke();
    }
    const frameFile = tree.art?.frames?.[n.keystone ? 2 : n.notable ? 1 : 0]?.[on ? 1 : 0];
    const frame = artImage(frameFile);
    if (frame) {
      const size = rad * 2.2; ctx.save(); ctx.globalAlpha = on ? 1 : .9;
      ctx.drawImage(frame, 0, 0, frame.naturalWidth, frame.naturalHeight, p.x - size / 2, p.y - size / 2, size, size);
      ctx.restore();
    }
    if (searchMatchSet.has(n.hash)) {
      ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, rad * 1.28, 0, Math.PI * 2);
      ctx.strokeStyle = '#7fdff5'; ctx.lineWidth = Math.max(1.8, view.zoom * 14); ctx.shadowColor = '#60d7f5'; ctx.shadowBlur = 10; ctx.stroke(); ctx.restore();
    }
    if (hasChosen) {
      // Thin chosen-option numeral directly over the original artwork. Optical
      // centring uses the glyph's actual ink bounds instead of the font em box.
      ctx.save();
      const label = String(chosen + 1);
      ctx.font = `500 ${Math.max(16, Math.round(rad * 1.48))}px "Segoe UI Variable Display", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const ink = ctx.measureText(label), midY = p.y + (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.6, rad * .125); ctx.strokeStyle = 'rgba(12,8,4,.92)';
      ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = Math.max(3, rad * .3);
      ctx.strokeText(label, p.x, midY);
      ctx.shadowColor = 'rgba(255,211,123,.55)'; ctx.shadowBlur = Math.max(2, rad * .16); ctx.fillStyle = '#fff1c4'; ctx.fillText(label, p.x, midY); ctx.restore();
    }
    if (isHover) {
      ctx.beginPath(); ctx.arc(p.x, p.y, rad * 1.1, 0, Math.PI * 2);
      ctx.strokeStyle = '#d5e2e4'; ctx.lineWidth = Math.max(1.4, view.zoom * 10); ctx.stroke();
    }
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
  const r = stage.getBoundingClientRect(), allocated = allocatedSet(graph, current), on = allocated.has(n.hash);
  const path = pathTo(graph, current, n.hash) || [], cost = path.filter((h) => !allocated.has(h) && !graph.roots.has(h) && !graph.nodes.get(h).free).length;
  const picked = current.choices?.[n.hash];
  const options = n.choices?.length ? `<div class="atlas-tip-options">${n.choices.map((c, i) => `<div class="atlas-tip-option${picked === i ? ' is-picked' : ''}"><span>${i + 1}</span><div><strong>${esc(c.name)}${picked === i ? ' · Selected' : ''}</strong>${c.stats.map((s) => `<small class="atlas-mod">${esc(s)}</small>`).join('')}</div></div>`).join('')}</div>` : '';
  const action = graph.roots.has(n.hash) ? 'Tree starting point' : on ? (n.choices?.length ? 'Click to change selected bonus' : 'Click to refund this branch') : `Click to allocate · ${cost} point${cost === 1 ? '' : 's'}`;
  const optionsOnly = Boolean(n.choices?.length);
  tip.className = `atlas-tip${optionsOnly ? ' has-options options-only' : ''}`;
  tip.innerHTML = optionsOnly ? options : `<header><b>${esc(n.name || `${subtreeLabel(n.subTree)} start`)}</b><small>${esc(kindOf(n))} · ${esc(subtreeLabel(n.subTree))}${on ? ' · Allocated' : ''}</small></header><div class="atlas-tip-body">${n.stats.map((s) => `<p class="atlas-mod">${esc(s)}</p>`).join('')}</div><footer>${action}</footer>`;
  tip.hidden = false; const tw = tip.offsetWidth || 330, th = tip.offsetHeight || 160;
  let left = clientX - r.left + 16; if (left + tw > r.width - 8) left = clientX - r.left - tw - 16;
  let top = clientY - r.top + 16; if (top + th > r.height - 8) top = r.height - th - 8;
  tip.style.left = `${Math.max(6, left)}px`; tip.style.top = `${Math.max(6, top)}px`;
}
function renderDetail() {
  if (isViewer) return;
  const box = $('atlas-detail'), n = selected ? graph.nodes.get(selected) : null;
  if (!n) { box.hidden = true; return; }
  const allocated = allocatedSet(graph, current).has(n.hash), root = graph.roots.has(n.hash);
  const picked = current.choices?.[n.hash], bonus = Number.isInteger(picked) ? n.choices?.[picked] : null;
  const choices = n.choices?.length && allocated ? `<div class="atlas-picked-bonus"><div class="atlas-picked-label">Selected bonus</div>${bonus ? `<strong>${esc(bonus.name)}</strong><p>${esc(bonus.stats.join(' ') || 'This option has no additional effect text.')}</p>` : '<p>No bonus selected yet. Click the node to choose one.</p>'}</div>` : '';
  box.innerHTML = `<button class="atlas-detail-close" id="atlas-detail-close" type="button" aria-label="Close details">✕</button><span class="atlas-detail-type">${esc(kindOf(n))}${allocated ? ' · ALLOCATED' : ''}</span><h2>${esc(n.name || `${subtreeLabel(n.subTree)} start`)}</h2><div class="atlas-detail-sub">${esc(subtreeLabel(n.subTree))} · ${root || n.free ? 'No point cost' : '1 Atlas point'}</div>${n.stats.length ? `<ul>${n.stats.map((s) => `<li class="atlas-mod">${esc(s)}</li>`).join('')}</ul>` : '<p class="atlas-hint">Starting point for this Atlas passive tree.</p>'}${choices}${root ? '' : `<button class="atlas-btn ${allocated ? 'atlas-danger' : 'atlas-btn-accent'}" id="atlas-toggle-node" type="button">${allocated ? 'Refund node' : 'Allocate path'}</button>`}`;
  box.hidden = false;
  $('atlas-detail-close').addEventListener('click', () => { selected = null; renderDetail(); scheduleDraw(); });
  $('atlas-toggle-node')?.addEventListener('click', () => toggleSelected(n.hash));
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
  const query = $('atlas-search').value.trim(), results = searchNodes(graph, query, 'All'), box = $('atlas-results');
  searchMatchSet = new Set(results.map((n) => n.hash)); scheduleDraw();
  $('atlas-search-count').textContent = query ? `${results.length} found` : '';
  box.hidden = !query;
  if (!query) { box.innerHTML = ''; return; }
  if (!results.length) { box.innerHTML = '<p class="atlas-hint">No matching Atlas nodes.</p>'; return; }
  const allocated = allocatedSet(graph, current); box.innerHTML = '';
  for (const n of results.slice(0, 8)) {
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
      await window.nyxih.atlasSetActive(e.target.value); const found = serverState.plans.find((p) => p.id === e.target.value); if (found) { current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), share: found.share ? clone(found.share) : null, id: found.id, name: found.name }; renderPoints(); scheduleDraw(); }
    });
    $('atlas-viewer-close').addEventListener('click', () => window.nyxih.atlasViewerClose?.());
    window.nyxih.onAtlasChanged?.((next) => { if (!next?.plans) return; serverState = next; const found = serverState.plans.find((p) => p.id === serverState.activePlanId) || serverState.plans[0]; if (!found) return; const changed=found.id!==current.id||JSON.stringify(found.nodes)!==JSON.stringify(current.nodes)||JSON.stringify(found.choices)!==JSON.stringify(current.choices)||found.budget!==current.budget; current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), share: found.share ? clone(found.share) : null, id: found.id, name: found.name }; $('atlas-viewer-plan').value = found.id; $('atlas-viewer-plan')._nyxihSync?.(); $('atlas-heading').textContent = current.name || 'Atlas Quick Viewer'; renderPoints(); if(changed) scheduleDraw(); });
    return;
  }
  $('atlas-close').addEventListener('click', () => window.nyxih.atlasClose?.()); $('atlas-open-viewer').addEventListener('click', () => window.nyxih.atlasViewerOpen?.());
  $('atlas-new').addEventListener('click', () => void createPlan()); $('atlas-duplicate').addEventListener('click', () => void createPlan(current)); $('atlas-delete').addEventListener('click', () => void deletePlan());
  $('atlas-save').addEventListener('click', () => void saveStrategy());
  $('atlas-plan-select').addEventListener('change', (e) => { if (e.target.value !== current.id) void selectPlan(e.target.value); });
  $('atlas-name').addEventListener('input', (e) => { current.name = e.target.value; syncTitleOnly(); void persist(); }); $('atlas-farming').addEventListener('input', (e) => { current.farming = e.target.value; void persist(); renderPlanSelect(); });
  $('atlas-description').addEventListener('input', (e) => { current.description = e.target.value; void persist(); });
  $('atlas-master').addEventListener('change', (e) => { saveSetup({ master: e.target.value, masterPassives: [] }); syncMeta(); });
  $('atlas-master-passives').addEventListener('click', openMasterPassivesPicker);
  $('atlas-tablet-type').addEventListener('click', openTabletTypePicker);
document.querySelectorAll('[data-atlas-add-mod]').forEach((b) => b.addEventListener('click', () => openModifierPicker(b.dataset.atlasAddMod)));
document.querySelectorAll('[data-atlas-group-trade]').forEach((b) => b.addEventListener('click', () => void openAtlasGroupTrade(b.dataset.atlasGroupTrade)));
document.querySelectorAll('[data-atlas-group-regex]').forEach((b) => b.addEventListener('click', () => void saveAtlasGroupRegex(b.dataset.atlasGroupRegex)));
  $('atlas-picker-search').addEventListener('input', (e) => paintPicker(e.target.value));
  $('atlas-picker-close').addEventListener('click', closePicker); $('atlas-picker-done').addEventListener('click', closePicker);
  $('atlas-picker-backdrop').addEventListener('mousedown', (e) => { if (e.target === $('atlas-picker-backdrop')) closePicker(); });
  const num = (id, key) => $(id).addEventListener('input', (e) => saveSetup({ [key]: e.target.value === '' ? null : Math.max(0, Math.min(99, Number(e.target.value) || 0)) }));
  num('atlas-waystone-tier', 'waystoneTier'); num('atlas-waystone-mods', 'waystoneMinMods'); num('atlas-tablet-count', 'tabletCount');
  $('atlas-waystone-corrupted').addEventListener('change', (e) => saveSetup({ waystoneCorrupted: e.target.checked }));
  $('atlas-undo').addEventListener('click', () => undoOne()); $('atlas-redo').addEventListener('click', () => redoOne());
  $('atlas-reset').addEventListener('click', () => { if (spent(graph,current)===0) return; pushUndo(); current={...current,nodes:[],choices:{}}; selected=null; syncMeta(); renderDetail(); scheduleDraw(); void persist(); toast('Allocation cleared. Undo is available.'); });
  $('atlas-search').addEventListener('input', renderResults);
  $('atlas-search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('atlas-results').querySelector('button')?.click(); e.preventDefault(); } });
  $('atlas-export').addEventListener('click', () => openCode('export')); $('atlas-import').addEventListener('click', () => openCode('import'));
  $('atlas-share').addEventListener('click', () => void sharePlan());
  const savedWidth = Number(localStorage.getItem('nyxih.atlas.sideWidth'));
  if (Number.isFinite(savedWidth) && savedWidth >= 250 && savedWidth <= 600) document.documentElement.style.setProperty('--atlas-side-w', `${savedWidth}px`);
  const resizer = $('atlas-side-resizer');
  let resizeDrag = null;
  resizer.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    resizeDrag = { x: event.clientX, width: $('atlas-side').getBoundingClientRect().width };
    resizer.setPointerCapture(event.pointerId); resizer.classList.add('is-dragging'); event.preventDefault();
  });
  resizer.addEventListener('pointermove', (event) => {
    if (!resizeDrag) return;
    const next = Math.max(250, Math.min(600, Math.min(window.innerWidth - 430, resizeDrag.width + event.clientX - resizeDrag.x)));
    document.documentElement.style.setProperty('--atlas-side-w', `${Math.round(next)}px`); scheduleDraw();
  });
  const endResize = (event) => {
    if (!resizeDrag) return; resizeDrag = null; resizer.classList.remove('is-dragging');
    try { resizer.releasePointerCapture(event.pointerId); } catch { /* released */ }
    localStorage.setItem('nyxih.atlas.sideWidth', String(Math.round($('atlas-side').getBoundingClientRect().width)));
  };
  resizer.addEventListener('pointerup', endResize); resizer.addEventListener('pointercancel', endResize);
  resizer.addEventListener('dblclick', () => { localStorage.removeItem('nyxih.atlas.sideWidth'); document.documentElement.style.setProperty('--atlas-side-w', '310px'); scheduleDraw(); });
  $('atlas-code-cancel').addEventListener('click', () => $('atlas-code-dialog').close()); $('atlas-code-apply').addEventListener('click', () => applyCode());
  $('atlas-choice-close').addEventListener('click', closeChoiceDialog);
  $('atlas-choice-backdrop').addEventListener('mousedown', (event) => { if (event.target === $('atlas-choice-backdrop')) closeChoiceDialog(); });
  window.addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey)) { if (e.key === 'Escape') { if (!$('atlas-picker-backdrop').hidden) closePicker(); else if (!$('atlas-choice-backdrop').hidden) closeChoiceDialog(); else { selected = null; renderDetail(); scheduleDraw(); } } return; } if (e.key.toLowerCase() === 'z' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) { e.preventDefault(); if (e.shiftKey) redoOne(); else undoOne(); } else if (e.key.toLowerCase() === 'y' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) { e.preventDefault(); redoOne(); } });
}
function syncTitleOnly() { $('atlas-tree-title').textContent = (current.name || 'ATLAS TREE').toUpperCase(); renderPlanSelect(); }
function undoOne() { if (!undo.length || isViewer) return; redo.push(snapshot()); const p = undo.pop(); current = { ...current, ...p }; syncMeta(); renderDetail(); scheduleDraw(); void persist(); }
function redoOne() { if (!redo.length || isViewer) return; undo.push(snapshot()); const p = redo.pop(); current = { ...current, ...p }; syncMeta(); renderDetail(); scheduleDraw(); void persist(); }
let codeMode = 'export';
function openCode(mode) {
  codeMode = mode; const d = $('atlas-code-dialog'); $('atlas-code-title').textContent = mode === 'export' ? 'Export Atlas plan code' : 'Import Atlas plan code';
  $('atlas-code-copy').textContent = mode === 'export' ? 'Copy this code to share this tree with another Nyxih user. It includes allocated nodes, selected bonuses and the farming set-up.' : 'Paste a Nyxih Atlas plan code or a Cloudflare share link. A shared link is imported as a new editable strategy after checking the Atlas patch.';
  $('atlas-code-text').value = mode === 'export' ? shareEncode(graph, current) : ''; $('atlas-code-apply').textContent = mode === 'export' ? 'Copy code' : 'Import strategy'; d.showModal();
  if (mode === 'export') { $('atlas-code-text').select(); }
  else $('atlas-code-text').focus();
}
async function applyCode() {
  const d = $('atlas-code-dialog');
  if (codeMode === 'share') { const text = $('atlas-code-text').value; try { await navigator.clipboard.writeText(text); toast('Atlas share link copied.'); } catch { $('atlas-code-text').select(); document.execCommand('copy'); toast('Atlas share link copied.'); } d.close(); return; }
  if (codeMode === 'export') { const text = $('atlas-code-text').value; try { await navigator.clipboard.writeText(text); toast('Atlas plan code copied.'); } catch { $('atlas-code-text').select(); document.execCommand('copy'); toast('Atlas plan code copied.'); } d.close(); return; }
  const input = $('atlas-code-text').value.trim();
  let decoded, isSharedLink = false, sharedSource = null;
  if (/^https?:\/\//i.test(input)) {
    isSharedLink = true;
    const result = await window.nyxih.atlasShareFetch(input);
    if (!result?.ok) { toast(result?.error?.message || 'Could not download that Atlas strategy.'); return; }
    if (result.payload?.kind !== 'nyxih.atlas.plan' || Number(result.payload?.version) !== 1 || !result.payload.plan) { toast('That link is not a shared Nyxih Atlas strategy.'); return; }
    const shared = sharedSource = result.payload.plan;
    if (shared.patch !== graph.tree.patch) { toast(`That strategy is for Atlas ${shared.patch || 'unknown'}; this editor has ${graph.tree.patch}.`); return; }
    decoded = { ok: true, plan: cleanPlan(graph, { nodes: shared.nodes, choices: shared.choices || {}, setup: shared.setup || {}, patch: shared.patch }) };
  } else decoded = shareDecode(graph, input);
  if (!decoded.ok) { toast(decoded.reason); return; }
  if (isSharedLink) {
    await persist(true);
    const source = sharedSource;
    const now = new Date().toISOString(), plan = { ...decoded.plan, id: newId(), name: `${source.name || 'Shared strategy'} (shared)`.slice(0, 70), description: source.description || '', farming: source.farming || '', createdAt: now, updatedAt: now };
    serverState.plans.push(plan); await window.nyxih.atlasSavePlan(plan); d.close(); await selectPlan(plan.id); toast('Shared strategy imported as an editable copy.'); return;
  }
  pushUndo(); current = { ...current, ...decoded.plan, updatedAt: new Date().toISOString() }; selected = null; d.close(); syncMeta(); renderDetail(); scheduleDraw(); void persist(); toast('Atlas plan imported.');
}
async function sharePlan() {
  const payload = { kind: 'nyxih.atlas.plan', version: 1, plan: { patch: current.patch || tree.patch, name: current.name || 'Untitled strategy', description: current.description || '', farming: current.farming || '', nodes: [...current.nodes], choices: { ...current.choices }, setup: clone(setupOf()) } };
  const previous = current.share;
  toast(previous?.url ? 'Updating shared Atlas strategy…' : 'Creating share link…');
  const result = previous?.url && previous?.editToken
    ? await window.nyxih.atlasShareUpdate({ link: previous.url, editToken: previous.editToken, payload })
    : await window.nyxih.atlasShareCreate(payload);
  if (!result?.ok) { toast(result?.error?.message || 'Could not share this Atlas strategy.'); return; }
  current.share = { url: result.url, editToken: result.editToken || previous?.editToken || '', updatedAt: result.updatedAt || '' };
  await persist(true);
  codeMode = 'share'; $('atlas-code-title').textContent = 'Shared Atlas strategy'; $('atlas-code-copy').textContent = previous?.url ? 'The existing share link was updated with this allocation and farming set-up.' : 'Anyone with this link can import this Atlas strategy.'; $('atlas-code-text').value = result.url; $('atlas-code-apply').textContent = 'Copy link'; $('atlas-code-dialog').showModal(); $('atlas-code-text').select();
}

async function boot() {
  try {
    [tree, serverState, mastersCatalog] = await Promise.all([window.nyxih.atlasTree(), window.nyxih.atlasState(), window.nyxih.atlasMasters?.() || null]); graph = buildGraph(tree); tree = graph.tree;
    if (!serverState?.plans?.length) { toast('No saved Atlas strategies found.'); return; }
    const renamedMasterPassives = { 'Eastern Knowledge': 'Secrets of the Azmeri', 'Careful Procurement': "Doryani's Procurement" };
    for (const plan of serverState.plans) {
      const names = plan.setup?.masterPassives;
      if (!Array.isArray(names)) continue;
      const valid = new Set((mastersCatalog?.masters?.[plan.setup.master]?.passives || []).map((p) => p.name));
      const migrated = names.map((name) => renamedMasterPassives[name] || name).filter((name, index, all) => (!valid.size || valid.has(name)) && all.indexOf(name) === index);
      if (migrated.length !== names.length || migrated.some((name, index) => name !== names[index])) {
        plan.setup = { ...plan.setup, masterPassives: migrated };
        await window.nyxih.atlasSavePlan?.(plan);
      }
    }
    $('atlas-patch-label').textContent = `PATCH ${tree.patch} · ${graph.nodes.size} NODES · ${tree.edges.length} CONNECTIONS`;
    document.title = isViewer ? 'Nyxih — Atlas Quick Viewer' : 'Nyxih — Atlas Tree';
    if (isViewer) { $('atlas-viewer-plan').innerHTML = serverState.plans.map((p) => `<option value="${esc(p.id)}">${esc(p.name || 'Untitled')}</option>`).join(''); $('atlas-viewer-plan').value = serverState.activePlanId || serverState.plans[0].id; }
    enhanceSelects(document);
    bindCanvas(); bindChrome();
    const found = serverState.plans.find((p) => p.id === serverState.activePlanId) || serverState.plans[0];
    current = { ...cleanPlan(graph, found), setup: clone(found.setup || {}), share: found.share ? clone(found.share) : null, id: found.id, name: found.name, description: found.description || '', farming: found.farming || '', createdAt: found.createdAt, updatedAt: found.updatedAt };
    if (isViewer) { $('atlas-heading').textContent = current.name || 'Atlas Quick Viewer'; renderPoints(); } else { syncMeta(); }
    requestAnimationFrame(() => { fitTree(); scheduleDraw(); });
  } catch (error) { console.error(error); document.body.innerHTML = `<div style="padding:30px;color:#ffb8aa;font:15px Segoe UI"><h2>Atlas editor could not load</h2><p>${esc(error?.message || error)}</p></div>`; }
}
void boot();
