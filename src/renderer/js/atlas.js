import { buildGraph, cleanPlan, emptyPlan, allocatedSet, spent, spentByTree, toggleNode, setChoice, shareEncode, shareDecode, searchNodes, searchNodeHits, pathTo } from './atlas-core.js';
import { enhanceSelects } from './select-menu.js';
import { TABLET_TYPES } from './regex-core.js';
import POE2_AFFIXES from './regex-affixes-poe2.js';
import {
  buildTabletFarmingRegex,
  tabletAffixCanBeAdded,
  tabletAffixLabel,
  tabletAffixOf,
  tabletAffixSlots,
  tabletAvailableAffixes,
  tabletEligibleOptional
} from './atlas-farming-core.js';
import { sortPublicPlans } from './atlas-public-core.js';
import { normalizeSetup, normalizeTablets, emptyTablet, tabletIsConfigured, MAX_TABLETS, WAYSTONE_ENDGAME_FILTERS, waystoneFilterIsActive, ANNOTATION_DEFAULT_SIZE, ANNOTATION_MIN_SIZE, ANNOTATION_MAX_SIZE } from './atlas-setup.js';
import { atlasBuildMods as buildAtlasMods, buildAtlasGroupQuery } from './atlas-trade-core.js';
import { initRichEditors, readRichEditorValue, richTextToHtml, setRichEditorValue } from './rich-text.js';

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
let tree, graph, serverState = { plans: [], activePlanId: '', activePlanIds: {} }, current = null;
let mastersCatalog = null, pickerKind = '';
const atlasTrees = {}, atlasGraphs = {}, atlasMasterCatalogs = {};
let atlasLeagueLists = { poe1: [], poe2: [] };
let atlasSelectedLeagues = { poe1: '', poe2: '' };
let atlasGame = 'poe2';
let view = { x: 0, y: 0, zoom: 1 }, selected = null, hover = null, undo = [], redo = [], dirtyTimer = null, toastTimer = null;
let drag = null;
let searchMatchSet = new Set();
let activeTabletIndex = 0;
let annotationMode = false, selectedAnnotationId = '', annotationDraft = null;
const publicState = { sort: 'new', range: 'all', league: '', leagues: [], query: '', items: [], total: 0, selectedId: '', linked: false, gggLinked: false, loading: false, error: '', sequence: 0, likingId: '', ownUpdatingId: '', searchTimer: null };
let shareEligibility = { known: false, linked: false, gggLinked: false, checking: false, character: '', gggAccount: '', displayName: '' };
let sharePayloadTimer = null;
let reportTargetId = '', reportSubmitting = false;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (v) => JSON.parse(JSON.stringify(v));
const kindOf = (n) => n.mastery ? 'Mastery' : n.wormhole ? 'Wormhole' : n.keystone ? 'Keystone' : n.notable ? 'Notable' : n.atlasRoot ? 'Tree start' : n.free ? 'Free passive' : 'Passive';
const subtreeLabel = (s) => s === 'General' ? 'Core Atlas' : s || 'Atlas';
const gameLabel = (game) => game === 'poe1' ? 'Path of Exile 1' : 'Path of Exile 2';
const planGameOf = (plan) => plan?.game === 'poe1' || plan?.game === 'poe2'
  ? plan.game
  : (plan?.patch && atlasTrees.poe1 && plan.patch === atlasTrees.poe1.patch ? 'poe1' : 'poe2');
const gamePlans = (game = atlasGame) => (serverState.plans || []).filter((plan) => planGameOf(plan) === game);
const planCost = () => spent(graph, current);
const lines = (v) => String(v || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const setupOf = (p = current) => normalizeSetup({
  master: '', masterPassives: [], waystoneTier: null, waystoneMinMods: null,
  waystoneCorrupted: false, waystoneRolls: [], waystoneAvoid: [], waystoneFilters: [], ...(p?.setup || {})
});
const clampTabletIndex = (tablets) => {
  activeTabletIndex = Math.max(0, Math.min(Math.max(0, tablets.length - 1), Number(activeTabletIndex) || 0));
  return activeTabletIndex;
};
const activeTablet = (s = setupOf()) => s.tablets.length ? s.tablets[clampTabletIndex(s.tablets)] : null;
const tabletModList = (field, s = setupOf()) => {
  const tablet = activeTablet(s);
  if (!tablet) return [];
  return tablet[field === 'tabletMust' ? 'must' : 'optional'] || [];
};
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
  const cost = planCost(), budget = Number(tree?.pointBudget) || 0;
  const label = budget > 0 ? `${cost} / ${budget} points spent` : `${cost} point${cost === 1 ? '' : 's'} spent`;
  $('atlas-viewer-points').textContent = `${current?.name || 'Atlas'} · ${label}`;
  if (isViewer) return;
  $('atlas-points').textContent = label;
  $('atlas-points').classList.toggle('is-over-budget', budget > 0 && cost > budget);
  const counts = spentByTree(graph, current), s = setupOf(), bits = [];
  if (s.master) bits.push(`Master: ${s.master}`);
  if (s.waystoneTier) bits.push(`T${s.waystoneTier}${s.waystoneCorrupted ? ' corrupted' : ''} waystone`);
  const tablets = s.tablets.filter(tabletIsConfigured);
  if (tablets.length) bits.push(`Tablets: ${tablets.map((tablet) => tablet.type ? tablet.type.replace(/ Tablet$/i, '') : 'custom').join(', ')}`);
  $('atlas-tree-counts').innerHTML = Object.entries(counts).map(([name, count]) => `<span><b>${esc(name === 'General' ? 'Atlas' : name)}</b> ${count}</span>`).join('') + (bits.length ? `<span class="atlas-setup-summary">${bits.map(esc).join(' · ')}</span>` : '');
}
function renderGuideButton() {
  const button = $('atlas-guide-open');
  if (!button) return;
  const guide = String(setupOf().guide || '');
  const hasNote = Boolean(guide.trim());
  button.textContent = hasNote ? 'Open guide note' : 'Add guide note';
  button.classList.toggle('has-note', hasNote);
  button.title = hasNote ? `Open strategy guide note (${guide.length} characters)` : 'Open strategy guide note';
  button.setAttribute('aria-label', hasNote ? 'Open strategy guide note' : 'Add strategy guide note');
}
async function openGuideNote() {
  if (!current || isViewer) return;
  await persist(true);
  window.nyxih.openNote?.({
    mode: 'atlas-guide',
    id: current.id,
    name: current.name || 'Untitled strategy',
    body: String(setupOf().guide || ''),
    focus: true
  });
}
function leagueChoicesForGame(game = atlasGame) {
  const entries = Array.isArray(atlasLeagueLists?.[game]) ? atlasLeagueLists[game] : [];
  const choices = [];
  const seen = new Set();
  for (const entry of entries) {
    const id = String(entry?.id || '').trim().slice(0, 80);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    choices.push({ id, text: String(entry?.text || id) });
  }
  const saved = String(atlasSelectedLeagues?.[game] || '').trim().slice(0, 80);
  if (saved && !seen.has(saved)) { seen.add(saved); choices.unshift({ id: saved, text: saved }); }
  const chosen = String(current?.league || '').trim().slice(0, 80);
  if (chosen && !seen.has(chosen)) { seen.add(chosen); choices.unshift({ id: chosen, text: chosen }); }
  return choices;
}
function syncLeagueSelect(select, value) {
  if (!select) return;
  const choices = leagueChoicesForGame(atlasGame);
  select.innerHTML = choices.map((entry) => `<option value="${esc(entry.id)}">${esc(entry.text)}</option>`).join('');
  select.value = choices.some((entry) => entry.id === value) ? value : (choices[0]?.id || '');
  select.disabled = !choices.length;
  select._nyxihSync?.();
}
function renderLeagueSelectors() {
  if (!current || isViewer) return;
  syncLeagueSelect($('atlas-league-select'), current.league || '');
  syncLeagueSelect($('atlas-share-league'), current.league || '');
}
async function loadAtlasLeagues() {
  try {
    const result = await window.nyxih.atlasLeagues?.();
    if (result?.ok) {
      if (result.lists && typeof result.lists === 'object') atlasLeagueLists = result.lists;
      if (result.selected && typeof result.selected === 'object') atlasSelectedLeagues = result.selected;
    }
  } catch { /* static/saved fallback is enough to keep the selectors usable offline */ }
}
function defaultLeagueForGame(game = atlasGame) {
  return String(atlasSelectedLeagues?.[game] || '').trim().slice(0, 80);
}
function setCurrentLeague(value) {
  if (!current || isViewer) return;
  const next = String(value || '').trim().slice(0, 80);
  if (!next || next === current.league) return;
  current.league = next;
  serverState.plans = serverState.plans.map((plan) => plan.id === current.id ? current : plan);
  renderLeagueSelectors();
  void persist();
  if (current.share?.url) scheduleSharePayloadSync();
  toast(`Plan league set to ${next}.`);
}
function renderDescriptionButton() {
  const button = $('atlas-description-open');
  if (!button) return;
  const description = String(current?.description || '');
  const hasDescription = Boolean(description.trim());
  button.textContent = hasDescription ? 'Edit description' : 'Add description';
  button.classList.toggle('has-note', hasDescription);
  button.title = hasDescription ? `Edit the public description (${description.length} characters)` : 'Add the description shown on your Public Plan post';
  button.setAttribute('aria-label', hasDescription ? 'Edit public plan description' : 'Add public plan description');
}
function updateDescriptionCount() {
  const value = readRichEditorValue($('atlas-description-editor'));
  $('atlas-description-count').textContent = `${value.length} / 1200`;
}
function openDescriptionEditor() {
  if (!current || isViewer) return;
  setRichEditorValue($('atlas-description-editor'), current.description || '');
  updateDescriptionCount();
  $('atlas-description-dialog').showModal();
  $('atlas-description-editor').focus();
}
async function saveDescriptionEditor() {
  if (!current) return;
  const text = readRichEditorValue($('atlas-description-editor'))
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
    .slice(0, 1200);
  current.description = text;
  $('atlas-description').value = text;
  setRichEditorValue($('atlas-share-description'), text);
  renderDescriptionButton();
  $('atlas-description-dialog').close();
  await persist(true);
  if (current.share?.url) scheduleSharePayloadSync();
  toast('Description saved for your Public Plan post.');
}
function annotationViews() {
  const stored = setupOf().annotations || [];
  if (!annotationDraft) return stored;
  return stored.some((entry) => entry.id === annotationDraft.id)
    ? stored.map((entry) => entry.id === annotationDraft.id ? annotationDraft : entry)
    : [...stored, annotationDraft];
}
function activeAnnotation() {
  return annotationViews().find((entry) => entry.id === selectedAnnotationId) || null;
}
function newAnnotationId() {
  return `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
function positionAnnotationToolbar() {
  const bar = $('atlas-annotation-toolbar');
  if (!bar || bar.hidden || !current) return;
  const active = activeAnnotation();
  if (!active) { bar.hidden = true; return; }
  const anchor = document.querySelector('#atlas-annotations .atlas-annotation.is-selected');
  const p = toScreen(active.x, active.y);
  const toolbarWidth = bar.offsetWidth || 218;
  const toolbarHeight = bar.offsetHeight || 32;
  const anchorLeft = anchor ? anchor.offsetLeft : p.x;
  const anchorWidth = anchor ? anchor.offsetWidth : 0;
  const left = Math.max(8, Math.min(stage.clientWidth - toolbarWidth - 8, anchorLeft + anchorWidth / 2 - toolbarWidth / 2));
  let top = p.y - (anchor ? anchor.offsetHeight : 26) / 2 - toolbarHeight - 8;
  if (top < 6) top = p.y + (anchor ? anchor.offsetHeight : 26) / 2 + 8;
  top = Math.max(6, Math.min(stage.clientHeight - toolbarHeight - 6, top));
  bar.style.left = `${Math.round(left)}px`;
  bar.style.top = `${Math.round(top)}px`;
}
function renderAnnotationToolbar() {
  const bar = $('atlas-annotation-toolbar');
  if (!bar) return;
  const active = isViewer ? null : activeAnnotation();
  if (!active) { bar.hidden = true; return; }
  bar.hidden = false;
  for (const button of bar.querySelectorAll('[data-atlas-annotation-color]')) {
    button.setAttribute('aria-pressed', String(button.dataset.atlasAnnotationColor === active.color));
  }
  for (const button of bar.querySelectorAll('[data-atlas-annotation-size]')) {
    const step = Number(button.dataset.atlasAnnotationSize);
    button.disabled = step < 0 ? active.size <= ANNOTATION_MIN_SIZE : active.size >= ANNOTATION_MAX_SIZE;
  }
}
function positionAnnotations() {
  if (!current) return;
  const box = $('atlas-annotations');
  if (!box) return;
  const byId = new Map(annotationViews().map((entry) => [entry.id, entry]));
  for (const element of box.querySelectorAll('[data-atlas-annotation]')) {
    const annotation = byId.get(element.dataset.atlasAnnotation);
    if (!annotation) continue;
    const p = toScreen(annotation.x, annotation.y);
    element.style.left = `${Math.round(p.x)}px`;
    element.style.top = `${Math.round(p.y)}px`;
  }
  positionAnnotationToolbar();
}
function renderAnnotations() {
  const box = $('atlas-annotations');
  if (!box) return;
  if (isViewer) { annotationDraft = null; selectedAnnotationId = ''; }
  const items = annotationViews();
  box.innerHTML = items.map((annotation) => {
    const editing = annotationDraft?.id === annotation.id;
    const size = Math.max(ANNOTATION_MIN_SIZE, Math.min(ANNOTATION_MAX_SIZE, Number(annotation.size) || ANNOTATION_DEFAULT_SIZE));
    const inputWidth = editing ? `${Math.round(Math.max(120, Math.min(320, 50 + String(annotationDraft.text || '').length * size * .62)))}px` : '';
    const content = editing
      ? `<input class="atlas-annotation-input" type="text" maxlength="160" placeholder="Write text…" aria-label="Annotation text" value="${esc(annotationDraft.text)}" style="width:${inputWidth}" />`
      : `<span class="atlas-annotation-text">${esc(annotation.text)}</span>`;
    return `<div class="atlas-annotation atlas-annotation-${esc(annotation.color)}${annotation.id === selectedAnnotationId ? ' is-selected' : ''}${editing ? ' is-editing' : ''}" data-atlas-annotation="${esc(annotation.id)}" role="button" tabindex="0" aria-label="${esc(editing ? 'Edit annotation' : `Text annotation: ${annotation.text}`)}" style="font-size:${size}px">${content}</div>`;
  }).join('');
  renderAnnotationToolbar();
  positionAnnotations();
  if (annotationDraft) {
    const input = box.querySelector('.atlas-annotation-input');
    if (input) { input.focus({ preventScroll: true }); if (input.value) input.select(); }
  }
}
function updateSelectedAnnotation(patch) {
  if (isViewer || !activeAnnotation()) return;
  if (annotationDraft?.id === selectedAnnotationId) {
    annotationDraft = { ...annotationDraft, ...patch };
    renderAnnotations();
    return;
  }
  saveSetup({
    annotations: (setupOf().annotations || []).map((entry) =>
      entry.id === selectedAnnotationId ? { ...entry, ...patch } : entry
    )
  });
}
function deleteAnnotation(id = selectedAnnotationId) {
  if (isViewer || !id) return;
  if (annotationDraft?.id === id) annotationDraft = null;
  if (selectedAnnotationId === id) selectedAnnotationId = '';
  saveSetup({ annotations: (setupOf().annotations || []).filter((entry) => entry.id !== id) });
}
function cancelAnnotationEdit() {
  if (!annotationDraft) return;
  const id = annotationDraft.id;
  annotationDraft = null;
  if (selectedAnnotationId === id && !(setupOf().annotations || []).some((entry) => entry.id === id)) selectedAnnotationId = '';
  renderAnnotations();
}
function commitAnnotationEdit() {
  if (!annotationDraft) return;
  const draft = annotationDraft;
  annotationDraft = null;
  const text = String(draft.text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  let found = false;
  const stored = setupOf().annotations || [];
  const next = stored.map((entry) => {
    if (entry.id !== draft.id) return entry;
    found = true;
    return text ? { ...entry, ...draft, text } : null;
  }).filter(Boolean);
  if (!found && text) next.push({ ...draft, text });
  if (!text && selectedAnnotationId === draft.id) selectedAnnotationId = '';
  saveSetup({ annotations: next });
}
function beginAnnotationEdit(id) {
  if (isViewer) return;
  const annotation = (setupOf().annotations || []).find((entry) => entry.id === id);
  if (!annotation) return;
  if (annotationDraft) commitAnnotationEdit();
  annotationDraft = { ...annotation };
  selectedAnnotationId = id;
  renderAnnotations();
}
function addAnnotationAt(clientX, clientY) {
  if (!current || isViewer) return;
  if (annotationDraft) commitAnnotationEdit();
  const r = canvas.getBoundingClientRect();
  const world = toWorld(clientX - r.left, clientY - r.top);
  annotationDraft = {
    id: newAnnotationId(),
    x: Math.round(world.x * 10) / 10,
    y: Math.round(world.y * 10) / 10,
    text: '',
    color: 'gold',
    size: ANNOTATION_DEFAULT_SIZE
  };
  selectedAnnotationId = annotationDraft.id;
  renderAnnotations();
}
function setAnnotationMode(enabled) {
  if (isViewer) return;
  const next = Boolean(enabled);
  if (annotationMode === next) return;
  if (annotationDraft) commitAnnotationEdit();
  annotationMode = next;
  $('atlas-stage').classList.toggle('is-annotating', annotationMode);
  const button = $('atlas-annotate');
  if (button) { button.setAttribute('aria-pressed', String(annotationMode)); button.classList.toggle('is-active', annotationMode); }
  if (annotationMode) {
    selectedAnnotationId = '';
    renderAnnotations();
    toast('Click anywhere on the tree to add text. Press Esc to finish.');
  } else renderAnnotations();
}
function resetAnnotationState() {
  annotationMode = false;
  selectedAnnotationId = '';
  annotationDraft = null;
  $('atlas-stage')?.classList.remove('is-annotating');
  const button = $('atlas-annotate');
  if (button) { button.setAttribute('aria-pressed', 'false'); button.classList.remove('is-active'); }
}
function renderPlanSelect() {
  if (isViewer) return;
  const select = $('atlas-plan-select');
  if (!select) return;
  select.innerHTML = gamePlans()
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
  renderGuideButton();
  renderDescriptionButton();
  renderLeagueSelectors();
  renderAnnotations();
  renderTabletEditor();
  renderSetupLists();
  renderPoints(); renderPlanSelect(); renderResults(); refreshButtons(); $('atlas-tree-title').textContent = (current.name || 'FARMING PLAN').toUpperCase();
}
function renderTabletEditor() {
  const s = setupOf(), tablets = s.tablets;
  clampTabletIndex(tablets);
  const active = tablets[activeTabletIndex] || null;
  document.querySelector('.atlas-setup-tablets')?.classList.toggle('is-tablet-empty', !active);
  $('atlas-tablet-tabs').innerHTML = tablets.map((tablet, index) => {
    const typeLabel = String(tablet.type || '').replace(/\s+Tablet$/i, '').trim();
    const label = typeLabel || (tabletIsConfigured(tablet) ? 'Modifiers only' : 'New tablet');
    const title = `Tablet ${index + 1}${tablet.type ? ` · ${tablet.type}` : ' · no type selected'}`;
    return `<button type="button" role="tab" aria-selected="${index === activeTabletIndex}" aria-label="${esc(title)}" title="${esc(title)}" class="atlas-tablet-tab${index === activeTabletIndex ? ' is-active' : ''}${tabletIsConfigured(tablet) ? '' : ' is-empty'}" data-atlas-tablet-index="${index}"><span class="atlas-tablet-tab-label">${esc(label)}</span></button>`;
  }).join('');
  $('atlas-tablet-total').textContent = `${tablets.length} / ${MAX_TABLETS} placed`;
  $('atlas-tablet-type').textContent = active?.type || 'Choose tablet…';
  $('atlas-tablet-type').disabled = !active;
  $('atlas-tablet-add').disabled = tablets.length >= MAX_TABLETS;
  $('atlas-tablet-remove').disabled = !active;
  const available = active ? tabletAvailableAffixes(active) : [];
  const slots = tabletAffixSlots(active || {});
  $('atlas-tablet-affix-counts').innerHTML = active ? `
    <span class="atlas-affix-count is-prefix" title="${slots.prefix.used} / ${slots.prefix.max} prefix slots used"><b class="atlas-affix-badge is-prefix">P</b> ${slots.prefix.used}/${slots.prefix.max}</span>
    <span class="atlas-affix-count is-suffix" title="${slots.suffix.used} / ${slots.suffix.max} suffix slots used"><b class="atlas-affix-badge is-suffix">S</b> ${slots.suffix.used}/${slots.suffix.max}</span>` : '';
  document.querySelectorAll('[data-atlas-add-mod="tabletMust"], [data-atlas-add-mod="tabletOptional"]').forEach((button) => {
    button.disabled = !active || available.length === 0;
    button.title = active && available.length === 0 ? 'All rare tablet prefix and suffix slots are full.' : '';
  });
}
function saveSetup(patch) {
  current.setup = normalizeSetup({ ...setupOf(), ...patch }); current.updatedAt = new Date().toISOString();
  serverState.plans = serverState.plans.map((p) => p.id === current.id ? current : p);
  renderMasterSelection();
  renderAnnotations();
  renderTabletEditor();
  renderSetupLists(); renderPoints(); renderPlanSelect(); void persist();
}
function saveActiveTablet(patch) {
  const s = setupOf();
  const tablets = s.tablets.map((tablet) => ({ ...tablet, must: [...tablet.must], optional: [...tablet.optional] }));
  clampTabletIndex(tablets);
  if (!tablets[activeTabletIndex]) return;
  tablets[activeTabletIndex] = { ...tablets[activeTabletIndex], ...patch };
  saveSetup({ tablets });
}
function renderWaystoneFilters() {
  const box = $('atlas-waystone-filters'), filters = setupOf().waystoneFilters;
  $('atlas-waystone-filter-add').disabled = filters.length >= WAYSTONE_ENDGAME_FILTERS.length;
  if (!filters.length) { box.innerHTML = '<span class="atlas-empty-mods">No endgame filters added</span>'; return; }
  box.innerHTML = filters.map((filter, index) => {
    const def = WAYSTONE_ENDGAME_FILTERS.find((entry) => entry.key === filter.key);
    if (!def) return '';
    return `<div class="atlas-endgame-row" data-atlas-waystone-filter="${index}"><span class="atlas-endgame-name">${esc(def.label)}</span><input type="number" placeholder="Min" aria-label="${esc(def.label)} minimum" data-atlas-waystone-filter-field="min" value="${filter.min ?? ''}" /><input type="number" placeholder="Max" aria-label="${esc(def.label)} maximum" data-atlas-waystone-filter-field="max" value="${filter.max ?? ''}" /><button type="button" class="atlas-endgame-remove" data-atlas-waystone-filter-remove title="Remove endgame filter" aria-label="Remove endgame filter">×</button></div>`;
  }).join('');
}
function renderSetupLists() {
  const s = setupOf();
  renderWaystoneFilters();
  for (const field of ['waystoneRolls', 'waystoneAvoid', 'tabletMust', 'tabletOptional']) {
    const box = $({ waystoneRolls: 'atlas-waystone-rolls', waystoneAvoid: 'atlas-waystone-avoid', tabletMust: 'atlas-tablet-must', tabletOptional: 'atlas-tablet-optional' }[field]); box.innerHTML = '';
    const list = field === 'waystoneRolls' || field === 'waystoneAvoid' ? (s[field] || []) : tabletModList(field, s);
    if (!list.length) { box.innerHTML = '<span class="atlas-empty-mods">None added yet</span>'; continue; }
    list.forEach((text, index) => {
      const affix = field.startsWith('tablet') ? tabletAffixOf(text) : '';
      const inactiveOptional = field === 'tabletOptional' && !tabletEligibleOptional(activeTablet(s)).includes(text);
      const chip = document.createElement('span');
      chip.className = `atlas-mod-chip${inactiveOptional ? ' is-no-slot' : ''}`;
      const trade = field.startsWith('waystone') ? buildAtlasMods('waystone', [text])[0] : buildAtlasMods('tablet', [text])[0];
      const badge = affix
        ? `<b class="atlas-affix-badge is-${affix}" title="${affix === 'prefix' ? 'Prefix' : 'Suffix'}" aria-label="${affix === 'prefix' ? 'Prefix' : 'Suffix'}">${tabletAffixLabel(text)}</b>`
        : '';
      chip.innerHTML = `${badge}<span class="atlas-mod">${esc(text)}${trade?.statId ? '' : ' <small class="atlas-mod-unmatched">not on GGG trade</small>'}${inactiveOptional ? ' <small class="atlas-mod-no-slot">no free slot — not searched</small>' : ''}</span><button type="button" title="Remove modifier" aria-label="Remove modifier">×</button>`;
      chip.querySelector('button').addEventListener('click', () => {
        const next = list.filter((_, i) => i !== index);
        if (field === 'waystoneRolls' || field === 'waystoneAvoid') saveSetup({ [field]: next });
        else saveActiveTablet(field === 'tabletMust' ? { must: next } : { optional: next });
      });
      box.appendChild(chip);
    });
  }
  for (const kind of ['waystone', 'tablet']) {
    const mods = atlasBuildMods(kind), mapped = mods.filter((mod) => mod.statId);
    const endgame = kind === 'waystone' && s.waystoneFilters.some(waystoneFilterIsActive);
    for (const button of document.querySelectorAll(`[data-atlas-group-trade="${kind}"]`)) button.disabled = !mapped.length && !endgame;
    for (const button of document.querySelectorAll(`[data-atlas-group-regex="${kind}"]`)) button.disabled = !mods.some((mod) => mod.token?.regex);
  }
}
function atlasBuildMods(kind) {
  const s = setupOf();
  const texts = kind === 'waystone'
    ? [...(s.waystoneRolls || []), ...(s.waystoneAvoid || [])]
    : (() => {
        const tablet = activeTablet(s);
        return [...(tablet?.must || []), ...tabletEligibleOptional(tablet || {})];
      })();
  return buildAtlasMods(kind, texts);
}
function atlasTabletTradeGroups(s = setupOf()) {
  const tablet = activeTablet(s) || {};
  return {
    required: buildAtlasMods('tablet', tablet.must || []),
    optional: buildAtlasMods('tablet', tabletEligibleOptional(tablet))
  };
}
async function openAtlasGroupTrade(kind) {
  const s = setupOf();
  const tabletGroups = kind === 'tablet' ? atlasTabletTradeGroups(s) : null;
  const positive = kind === 'waystone' ? buildAtlasMods('waystone', s.waystoneRolls || []) : tabletGroups.required;
  const optional = tabletGroups ? tabletGroups.optional : [];
  const avoid = kind === 'waystone' ? buildAtlasMods('waystone', s.waystoneAvoid || []) : [];
  const mods = [...positive, ...optional, ...avoid], mapped = mods.filter((m) => m.statId), skipped = mods.length - mapped.length;
  const activeFilters = kind === 'waystone' ? s.waystoneFilters.filter(waystoneFilterIsActive).length : 0;
  if (!mapped.length && !activeFilters) { toast('No selected modifier has a matching GGG trade stat.'); return; }
  const query = buildAtlasGroupQuery(kind, positive, {
    waystoneTier: s.waystoneTier,
    waystoneFilters: s.waystoneFilters,
    avoidMods: avoid,
    waystoneCorrupted: Boolean(s.waystoneCorrupted),
    optionalMods: optional
  });
  if (!query) { toast('No selected modifier has a matching GGG trade stat.'); return; }
  const active = kind === 'tablet' ? activeTablet() : null;
  const statLabels = Object.fromEntries(mapped.filter((m) => m.statId).map((m) => [m.statId, m.text]));
  const label = kind === 'waystone' ? 'Waystone' : `Tablet ${activeTabletIndex + 1}${active?.type ? ` · ${active.type}` : ''}`;
  const result = await window.nyxih.openInTrade?.({ kind: 'item', game: atlasGame, queryBody: { query, sort: { price: 'asc' } }, label: `${label} · ${current.name || 'Atlas strategy'}`, statLabels });
  const included = [
    kind === 'tablet' ? `${positive.filter((m) => m.statId).length} mandatory` : '',
    optional.length ? `${optional.filter((m) => m.statId).length} optional alternative${optional.length === 1 ? '' : 's'}` : '',
    kind === 'waystone' && mapped.length ? `${mapped.length} ${kind} modifier${mapped.length === 1 ? '' : 's'}` : '',
    activeFilters ? `${activeFilters} endgame filter${activeFilters === 1 ? '' : 's'}` : ''
  ].filter(Boolean).join(' + ');
  toast(result?.ok ? `Trade Search opened with ${included}${skipped ? ` (${skipped} without a GGG stat skipped)` : ''}.` : (result?.message || 'Could not open Trade Search.'));
}
async function saveAtlasGroupRegex(kind) {
  const mods = atlasBuildMods(kind), fragments = [...new Set(mods.map((m) => m.token?.regex).filter(Boolean))];
  const body = kind === 'tablet' ? buildTabletFarmingRegex(activeTablet() || {}) : fragments.join('|');
  if (!body) { toast('Pick catalog modifiers first to generate a regex.'); return; }
  const name = `Atlas ${kind}${kind === 'tablet' ? ` ${activeTabletIndex + 1}` : ''} — ${current.name || 'Strategy'}`.slice(0, 150);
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
    } else {
      const badge = row.affix
        ? `<b class="atlas-affix-badge is-${row.affix}" aria-label="${row.affix === 'prefix' ? 'Prefix' : 'Suffix'}">${row.affix === 'prefix' ? 'P' : 'S'}</b> `
        : '';
      b.innerHTML = `<span class="atlas-picker-check">${row.selected ? '✓' : '+'}</span><span><strong class="atlas-mod">${badge}${esc(row.label)}</strong>${row.sub ? `<small>${esc(row.sub)}</small>` : ''}</span>`;
    }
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
  if (!activeTablet()) return;
  openPicker(`Tablet ${activeTabletIndex + 1} type`, 'Choose the Precursor Tablet placed in this slot.', () => TABLET_TYPES.map(([, label]) => {
    const value = `${label} Tablet`;
    return { label: value, selected: activeTablet().type === value, onPick: () => { saveActiveTablet({ type: value }); closePicker(); } };
  }));
}
function openWaystoneFilterPicker() {
  const existing = new Set(setupOf().waystoneFilters.map((filter) => filter.key));
  openPicker('Waystone endgame filters', 'Choose a current GGG Endgame Filter, then set its minimum and/or maximum roll. Pack Size, IIR, Effectiveness, Rarity, Revives and Drop Chance are live endgame properties — not retired explicit stats.', () => WAYSTONE_ENDGAME_FILTERS.map((def) => ({
    label: def.label,
    sub: existing.has(def.key) ? 'Already added' : 'Endgame filter',
    selected: existing.has(def.key),
    onPick: () => {
      if (existing.has(def.key)) return;
      saveSetup({ waystoneFilters: [...setupOf().waystoneFilters, { key: def.key, min: null, max: null }] });
      closePicker();
    }
  })), true);
}
function openModifierPicker(field) {
  const isWaystone = field === 'waystoneRolls' || field === 'waystoneAvoid';
  const kind = isWaystone ? 'waystone' : 'tablet';
  const tokens = POE2_AFFIXES.find((entry) => entry.name === kind)?.tokens || [];
  const tablet = activeTablet() || {};
  const slots = tabletAffixSlots(tablet);
  const available = tabletAvailableAffixes(tablet);
  const affixNames = available.map((affix) => affix === 'prefix' ? 'Prefix' : 'Suffix').join(' and ');
  const titles = {
    waystoneRolls: ['Waystone modifiers — must match', 'Current Waystone explicit modifiers. These are added to the AND group.'],
    waystoneAvoid: ['Waystone modifiers — NOT / avoid', 'Current Waystone explicit modifiers to exclude in a NOT group.'],
    tabletMust: ['Mandatory tablet modifiers', `Rare Tablet ${activeTabletIndex + 1}: prefixes ${slots.prefix.used}/${slots.prefix.max}, suffixes ${slots.suffix.used}/${slots.suffix.max}. Showing ${affixNames || 'no available affix type'}.`],
    tabletOptional: ['Optional / extra tablet modifiers', `Any one matches for an open affix slot on Tablet ${activeTabletIndex + 1}. Prefixes ${slots.prefix.used}/${slots.prefix.max}, suffixes ${slots.suffix.used}/${slots.suffix.max}; showing ${affixNames || 'no available affix type'}.`]
  };
  const listOf = () => isWaystone ? (setupOf()[field] || []) : tabletModList(field);
  const store = (next) => { if (isWaystone) saveSetup({ [field]: next }); else saveActiveTablet(field === 'tabletMust' ? { must: next } : { optional: next }); };
  openPicker(titles[field][0], titles[field][1], () => tokens
    .filter((token) => isWaystone || listOf().includes(token.text) && field === 'tabletMust' ||
      tabletAffixCanBeAdded(tablet, field, token.text))
    .filter((token) => isWaystone || field !== 'tabletOptional' || !(tablet.must || []).includes(token.text))
    .map((token) => ({
      label: token.text,
      affix: isWaystone ? '' : token.affix,
      sub: field === 'waystoneAvoid' ? 'NOT · must not appear' : token.affix === 'prefix' ? 'Prefix' : token.affix === 'suffix' ? 'Suffix' : 'Modifier',
      selected: listOf().includes(token.text),
      onPick: () => {
        if (!isWaystone && !tabletAffixCanBeAdded(tablet, field, token.text)) {
          toast(`No free ${tabletAffixOf(token.text) || 'affix'} slot on this rare tablet.`);
          return;
        }
        const list = listOf(); if (!list.includes(token.text)) store([...list, token.text]); closePicker();
      }
    })), true);
  pickerCustom = (text) => {
    if (!isWaystone && !tabletAffixCanBeAdded(tablet, field, text)) {
      toast(`No free ${tabletAffixOf(text) || 'affix'} slot on this rare tablet.`);
      return;
    }
    const list = listOf(); if (!list.includes(text)) store([...list, text]); closePicker();
  };
  $('atlas-picker-backdrop').querySelector('.atlas-picker-dialog').classList.add('is-modifier');
}
async function persist(immediate = false) {
  if (isViewer || !current) return;
  clearTimeout(dirtyTimer);
  const run = async () => {
    const saved = { ...current, updatedAt: new Date().toISOString() };
    serverState.plans = serverState.plans.map((p) => p.id === saved.id ? saved : p);
    serverState.activePlanId = saved.id;
    serverState.activePlanIds = { ...(serverState.activePlanIds || {}), [saved.game || atlasGame]: saved.id };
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
  activeTabletIndex = 0;
  resetAnnotationState();
  const foundGame = planGameOf(found);
  if (foundGame !== atlasGame) setAtlasContext(foundGame);
  const fallbackLeague = String(found.league || '').trim() || defaultLeagueForGame(foundGame);
  current = { ...cleanPlan(graph, found), game: atlasGame, patch: tree.patch, setup: clone(found.setup || {}), share: found.share ? clone(found.share) : null, id: found.id, name: found.name, description: found.description || '', league: fallbackLeague, ...(found.publicSource ? { publicSource: clone(found.publicSource) } : {}), farming: found.farming || '', createdAt: found.createdAt, updatedAt: found.updatedAt };
  serverState.activePlanId = current.id;
  serverState.activePlanIds = { ...(serverState.activePlanIds || {}), [atlasGame]: current.id };
  selected = null; hover = null; undo = []; redo = []; $('atlas-detail').hidden = true;
  searchMatchSet = new Set();
  if ($('atlas-search').value) { $('atlas-search').value = ''; renderResults(); }
  if (isViewer) { renderPoints(); renderAnnotations(); } else { syncMeta(); }
  scheduleDraw(); fitTree();
}
async function selectPlan(id) {
  await persist(true);
  const found = serverState.plans.find((p) => p.id === id); if (!found || planGameOf(found) !== atlasGame) return;
  adoptPlan(found);
  await window.nyxih.atlasSetActive(current.id);
}
async function createPlan(copyFrom = null) {
  if (isViewer) return; await persist(true);
  const now = new Date().toISOString();
  let plan;
  if (copyFrom) {
    const duplicated = clone(copyFrom);
    delete duplicated.publicSource;
    plan = { ...duplicated, game: atlasGame, patch: tree.patch, id: newId(), name: `${copyFrom.name || 'Strategy'} copy`, share: undefined, league: duplicated.league || defaultLeagueForGame(atlasGame), createdAt: now, updatedAt: now };
  } else {
    plan = { ...emptyPlan(tree.patch), game: atlasGame, id: newId(), name: `Strategy ${gamePlans().length + 1}`, description: '', league: defaultLeagueForGame(atlasGame), farming: '', createdAt: now, updatedAt: now };
  }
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
  if (gamePlans().length <= 1) { toast('Keep at least one Atlas strategy.'); return; }
  const publicShare = current.share?.publicAt && current.share?.url && current.share?.editToken ? current.share : null;
  const confirmed = await window.NyxihConfirm.showConfirmDialog({
    title: `Delete “${current.name || 'Untitled strategy'}”?`,
    message: publicShare
      ? 'This strategy and its Public Plan listing will be removed. The private share link will keep working.'
      : 'This strategy will be removed from your saved Atlas strategies. This cannot be undone.',
    confirmLabel: 'Delete strategy',
    danger: true
  });
  if (!confirmed) return;
  deletingPlan = true;
  try {
    if (publicShare) {
      const removed = await window.nyxih.atlasPublicPlanUnpublish({ link: publicShare.url, editToken: publicShare.editToken });
      if (!removed?.ok && removed?.error?.code !== 'not_public') { toast(removed?.error?.message || 'Could not remove this plan from Public Plans. The local plan was not deleted.'); return; }
    }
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
function setAtlasContext(game) {
  atlasGame = game === 'poe1' ? 'poe1' : 'poe2';
  tree = atlasTrees[atlasGame] || tree;
  graph = atlasGraphs[atlasGame] || graph;
  mastersCatalog = atlasMasterCatalogs[atlasGame] || null;
  document.body.classList.toggle('is-poe1', atlasGame === 'poe1');
  const gameText = $('atlas-game-label');
  if (gameText) gameText.textContent = gameLabel(atlasGame).toUpperCase();
  for (const button of document.querySelectorAll('[data-atlas-game]')) {
    const active = button.dataset.atlasGame === atlasGame;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  }
  const setup = document.querySelector('.atlas-setup');
  if (setup) setup.hidden = atlasGame === 'poe1';
}
async function switchAtlasGame(next, { persistCurrent = true } = {}) {
  if ((next !== 'poe1' && next !== 'poe2') || !atlasTrees[next]) return;
  if (next === atlasGame && current) return;
  if (persistCurrent && current && !isViewer) await persist(true);
  try { localStorage.setItem('nyxih.atlas.game', next); } catch { /* storage unavailable */ }
  setAtlasContext(next);
  let plans = gamePlans(next);
  if (!plans.length) {
    const result = await window.nyxih.atlasEnsurePlan?.(next);
    if (result?.ok) serverState = result;
    plans = gamePlans(next);
  }
  if (!plans.length) return;
  const found = plans.find((plan) => plan.id === serverState.activePlanIds?.[next]) || plans[0];
  adoptPlan(found);
  if (current) await window.nyxih.atlasSetActive(current.id);
}
const toScreen = (x, y) => { const r = canvas.getBoundingClientRect(); return { x: (x - view.x) * view.zoom + r.width / 2, y: (y - view.y) * view.zoom + r.height / 2 }; };
const toWorld = (sx, sy) => { const r = canvas.getBoundingClientRect(); return { x: (sx - r.width / 2) / view.zoom + view.x, y: (sy - r.height / 2) / view.zoom + view.y }; };
// Radius is in world units so every node shrinks/grows with the map. The
// largest silhouettes stay below half the minimum node spacing (154 world
// units) at the fit zoom, eliminating the icon overlap of the first pass.
const radiusOf = (n) => {
  if (tree?.game === 'poe1') {
    const world = n.atlasRoot ? 220 : n.mastery ? 113 : n.wormhole ? 145 : n.keystone ? 55 : n.notable ? 76 : 51;
    return Math.max(2.6, Math.min(160, world * view.zoom));
  }
  return Math.max(2.6, Math.min(44, (n.keystone ? 96 : n.notable ? 76 : n.atlasRoot ? 72 : n.free ? 76 : 50) * view.zoom));
};
let drawQueued = false;
function scheduleDraw() { if (drawQueued) return; drawQueued = true; requestAnimationFrame(() => { drawQueued = false; draw(); }); }
function drawPoe1Sprite(sheetName, key, point, alpha = 1, clipCircle = false) {
  const sheet = tree.sprites?.[sheetName];
  const rect = sheet?.coords?.[key];
  const img = rect ? artImage(sheet.file) : null;
  if (!rect || !img) return false;
  const width = rect.w * view.zoom / sheet.zoom, height = rect.h * view.zoom / sheet.zoom;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (clipCircle) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.min(width, height) / 2, 0, Math.PI * 2);
    ctx.clip();
  }
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, point.x - width / 2, point.y - height / 2, width, height);
  ctx.restore();
  return true;
}

function atlasCanvasTheme() {
  const style = getComputedStyle(document.body);
  const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
  return {
    top: read('--surface-panel-2', '#181b20'),
    middle: read('--surface-panel', '#101216'),
    bottom: read('--surface-bottom', '#090b0e'),
    brass: read('--brass', '#a99c80'),
    brassBright: read('--brass-bright', '#b7a98a'),
    muted: read('--muted', '#9aa1ab'),
    title: read('--title', '#d5e2e4'),
    info: read('--info', '#7fdff5'),
    artAlpha: Number.parseFloat(read('--atlas-art-alpha', '.82')) || .82,
    subtreeAlpha: Number.parseFloat(read('--atlas-subtree-alpha', '.88')) || .88
  };
}

function draw() {
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) { canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  const colors = atlasCanvasTheme();
  const bg = ctx.createRadialGradient(r.width * .5, r.height * .42, 0, r.width * .5, r.height * .42, Math.max(r.width, r.height) * .78);
  bg.addColorStop(0, colors.top); bg.addColorStop(.5, colors.middle); bg.addColorStop(1, colors.bottom); ctx.fillStyle = bg; ctx.fillRect(0, 0, r.width, r.height);
  if (!current) return;
  const allocated = allocatedSet(graph, current), positions = new Map();
  for (const n of graph.nodes.values()) positions.set(n.hash, toScreen(n.x, n.y));
  const isPoe1 = tree.game === 'poe1';
  if (isPoe1) {
    // PoE 1 3.30 centres its 5,184px atlas artwork on the start node at 1:1
    // (world size = sprite pixels / export zoom). Each mastery group carries
    // its own background plaque in GGG's official export.
    const root = graph.nodes.get([...graph.roots][0]);
    if (root) drawPoe1Sprite('atlasBackground', 'AtlasPassiveBackground', positions.get(root.hash), colors.artAlpha, true);
    for (const group of Object.values(tree.groups || {})) {
      const image = group?.background?.image;
      if (!image) continue;
      drawPoe1Sprite('groupBackground', image, toScreen(group.x, group.y), colors.subtreeAlpha);
    }
  } else {
    // PoE 2 artwork sits beneath the graph: one central Atlas painting plus
    // the six league-subtree paintings at their exported world bounds.
    if (tree.art?.background) {
      const b = tree.art.background, bg = artImage(b.file);
      if (bg) { const tl = toScreen(b.x, b.y); ctx.save(); ctx.globalAlpha = colors.artAlpha; ctx.drawImage(bg, tl.x, tl.y, b.w * view.zoom, b.h * view.zoom); ctx.restore(); }
    }
    for (const sub of tree.art?.subtrees || []) {
      const bg = artImage(sub.file); if (!bg) continue;
      const tl = toScreen(sub.x, sub.y); ctx.save(); ctx.globalAlpha = colors.subtreeAlpha;
      ctx.drawImage(bg, tl.x, tl.y, sub.w * view.zoom, sub.h * view.zoom); ctx.restore();
    }
    // Delicate in-world grid rings add depth without obscuring the graph.
    ctx.save(); ctx.globalAlpha = .13; ctx.strokeStyle = colors.brass; ctx.lineWidth = 1;
    for (const radius of [850, 1700, 2550, 3400]) { const c = toScreen(2.1, -2950); ctx.beginPath(); ctx.ellipse(c.x, c.y, radius * view.zoom, radius * view.zoom, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  for (const edge of tree.edges) {
    const a = positions.get(Number(edge.from)), b = positions.get(Number(edge.to)); if (!a || !b) continue;
    const on = allocated.has(Number(edge.from)) && allocated.has(Number(edge.to));
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = on ? colors.brassBright : colors.muted; ctx.lineWidth = on ? Math.max(1.25, view.zoom * 12) : Math.max(.65, view.zoom * 5); ctx.globalAlpha = on ? .82 : .44; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const n of graph.nodes.values()) {
    const p = positions.get(n.hash), rad = radiusOf(n), on = allocated.has(n.hash), isHover = hover === n.hash || selected === n.hash;
    const canAllocate = !on && (graph.adjacency.get(n.hash) || []).some((hash) => allocated.has(hash));
    let drewArt = false;
    if (isPoe1) {
      if (n.atlasRoot) {
        drewArt = drawPoe1Sprite('startNode', 'AtlasPassiveSkillScreenStart', p, on ? 1 : .94);
      } else if (n.mastery) {
        drewArt = drawPoe1Sprite('mastery', n.iconKey, p, on ? 1 : .86);
      } else {
        const type = n.wormhole ? 'wormhole' : n.keystone ? 'keystone' : n.notable ? 'notable' : 'normal';
        const key = n.wormhole ? 'Wormhole' : n.iconKey;
        drewArt = drawPoe1Sprite(`${type}${on ? 'Active' : 'Inactive'}`, key, p, on ? 1 : .94);
        if (!drewArt) drewArt = drawPoe1Sprite(`${type}${on ? 'Inactive' : 'Active'}`, key, p, .9);
        if (drewArt) {
          const prefix = type === 'wormhole' ? 'WormholeFrame' : type === 'keystone' ? 'KeystoneFrame' : type === 'notable' ? 'NotableFrame' : '';
          let frameKey;
          if (on) frameKey = prefix ? `${prefix}Allocated` : 'PSSkillFrameActive';
          else if (isHover) frameKey = prefix ? `${prefix}Unallocated` : 'PSSkillFrameHighlighted';
          else if (canAllocate) frameKey = prefix ? `${prefix}CanAllocate` : 'PSSkillFrame';
          else frameKey = prefix ? `${prefix}Unallocated` : 'PSSkillFrame';
          drawPoe1Sprite('frame', frameKey, p, on ? 1 : .92);
        }
      }
    }
    const chosen = current.choices?.[n.hash];
    const chosenOption = on && Number.isInteger(chosen) ? n.choices?.[chosen] : null;
    // PoE 2 multi-choice keystones swap to the chosen option's icon in game.
    // The base node art is only the unallocated/default representation.
    const img = drewArt ? null : chosenOption?.icon ? nodeIcon({ icon: chosenOption.icon }) : nodeIcon(n);
    if (img && view.zoom > .036) {
      const size = rad * 1.72; ctx.save(); ctx.globalAlpha = on ? 1 : .94;
      if (!on) ctx.filter = 'grayscale(18%) brightness(92%)';
      const aspect = img.naturalWidth / img.naturalHeight;
      const width = aspect >= 1 ? size : size * aspect, height = aspect >= 1 ? size / aspect : size;
      ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, p.x - width / 2, p.y - height / 2, width, height);
      ctx.restore();
    } else if (!drewArt) {
      ctx.beginPath(); ctx.arc(p.x, p.y, rad * .74, 0, Math.PI * 2);
      ctx.save(); ctx.globalAlpha = on ? 1 : .26; ctx.fillStyle = on ? colors.brass : colors.muted; ctx.fill(); ctx.restore(); ctx.strokeStyle = on ? colors.brassBright : colors.muted; ctx.globalAlpha = on ? 1 : .34; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (!isPoe1) {
      // The PoE 2 start icons now contain their own ornate frame; only the
      // ordinary, notable and keystone nodes get the separate frame overlay.
      const frameFile = n.atlasRoot ? '' : tree.art?.frames?.[n.keystone ? 2 : n.notable ? 1 : 0]?.[on ? 1 : 0];
      const frame = artImage(frameFile);
      if (frame) {
        const size = rad * 2.2; ctx.save(); ctx.globalAlpha = on ? 1 : .9;
        ctx.drawImage(frame, 0, 0, frame.naturalWidth, frame.naturalHeight, p.x - size / 2, p.y - size / 2, size, size);
        ctx.restore();
      }
    }
    const hasChosen = on && n.choices?.length && Number.isInteger(chosen);
    if (searchMatchSet.has(n.hash)) {
      ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, rad * 1.28, 0, Math.PI * 2);
      ctx.strokeStyle = colors.info; ctx.lineWidth = Math.max(1.8, view.zoom * 14); ctx.shadowColor = colors.info; ctx.shadowBlur = 10; ctx.stroke(); ctx.restore();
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
      ctx.strokeStyle = colors.title; ctx.lineWidth = Math.max(1.4, view.zoom * 10); ctx.stroke();
    }
    // Names live in the tooltip and selected-node panel; no always-on label soup.
  }
  positionAnnotations();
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
  const action = graph.roots.has(n.hash) ? 'Tree starting point'
    : n.allocatable === false ? 'Mastery region marker · not allocatable in this planner'
      : on ? (n.choices?.length ? 'Click to change selected bonus' : 'Click to refund this branch')
        : `Click to allocate · ${cost} point${cost === 1 ? '' : 's'}`;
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
  const allocatable = n.allocatable !== false;
  const picked = current.choices?.[n.hash], bonus = Number.isInteger(picked) ? n.choices?.[picked] : null;
  const choices = n.choices?.length && allocated ? `<div class="atlas-picked-bonus"><div class="atlas-picked-label">Selected bonus</div>${bonus ? `<strong>${esc(bonus.name)}</strong><p>${esc(bonus.stats.join(' ') || 'This option has no additional effect text.')}</p>` : '<p>No bonus selected yet. Click the node to choose one.</p>'}</div>` : '';
  const emptyHint = n.mastery ? 'Mastery region marker. It is not an allocatable node in this planner.' : 'Starting point for this Atlas passive tree.';
  box.innerHTML = `<button class="atlas-detail-close" id="atlas-detail-close" type="button" aria-label="Close details">✕</button><span class="atlas-detail-type">${esc(kindOf(n))}${allocated ? ' · ALLOCATED' : ''}</span><h2>${esc(n.name || `${subtreeLabel(n.subTree)} start`)}</h2><div class="atlas-detail-sub">${esc(subtreeLabel(n.subTree))} · ${root || n.free || !allocatable ? 'No point cost' : '1 Atlas point'}</div>${n.stats.length ? `<ul>${n.stats.map((s) => `<li class="atlas-mod">${esc(s)}</li>`).join('')}</ul>` : `<p class="atlas-hint">${esc(emptyHint)}</p>`}${choices}${root || !allocatable ? '' : `<button class="atlas-btn ${allocated ? 'atlas-danger' : 'atlas-btn-accent'}" id="atlas-toggle-node" type="button">${allocated ? 'Refund node' : 'Allocate path'}</button>`}`;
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
  if (!result.ok) {
    if (result.reason === 'budget') toast(`Not enough Atlas points: that path needs ${result.needed}, and only ${result.remaining} of ${result.budget} remain.`);
    else if (result.reason === 'unallocatable') toast('Mastery region markers cannot be allocated in this planner.');
    else toast('That node cannot be reached from the allocated tree.');
    return;
  }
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
    const hit = searchNodeHits(n, query).find((entry) => entry.kind !== 'name');
    const hitText = hit ? (hit.kind === 'optionStat' ? `${hit.option} · ${hit.text}` : hit.kind === 'unlock' ? `Unlock: ${hit.text}` : hit.kind === 'option' ? `Option: ${hit.text}` : hit.text) : '';
    const unlock = n.hidden || n.locked ? (n.unlockRequirement || n.unlockText || n.unlock || n.requirement || 'Hidden node') : '';
    b.innerHTML = `${esc(n.name || 'Tree start')}<small>${esc(kindOf(n))} · ${esc(subtreeLabel(n.subTree))}${allocated.has(n.hash) ? ' · allocated' : ''}</small>${hitText ? `<span class="atlas-result-hit">${esc(hitText)}</span>` : ''}${unlock ? `<span class="atlas-result-unlock">Unlock: ${esc(unlock)}</span>` : ''}`;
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
  canvas.addEventListener('pointerdown', (event) => { if (event.button !== 0 || annotationMode) return; drag = { x: event.clientX, y: event.clientY, cx: view.x, cy: view.y, moved: false }; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', (event) => {
    if (annotationMode) { if (hover !== null) { hover = null; showTip(null); scheduleDraw(); } return; }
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
    if (wasClick) { if (!annotationMode && selectedAnnotationId) { selectedAnnotationId = ''; renderAnnotations(); } const n = findNodeAt(event.clientX, event.clientY); if (!n) { selected = null; renderDetail(); scheduleDraw(); } else if (isViewer) { showTip(n, event.clientX, event.clientY); } else { selected = n.hash; renderDetail(); scheduleDraw(); if (!graph.roots.has(n.hash) && !(event.shiftKey || event.ctrlKey)) { if (allocatedSet(graph, current).has(n.hash) && n.choices?.length) openChoiceDialog(n.hash); else toggleSelected(n.hash); } } }
  });
  canvas.addEventListener('click', (event) => { if (!annotationMode || event.button !== 0 || isViewer) return; addAnnotationAt(event.clientX, event.clientY); });
  canvas.addEventListener('pointerleave', () => { if (!drag) { hover = null; showTip(null); scheduleDraw(); } });
  canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('is-dragging'); });
  new ResizeObserver(() => { scheduleDraw(); }).observe(stage);
}

function bindAnnotationControls() {
  $('atlas-annotate').addEventListener('click', () => setAnnotationMode(!annotationMode));
  const bar = $('atlas-annotation-toolbar');
  bar.addEventListener('click', (event) => {
    const color = event.target.closest('[data-atlas-annotation-color]');
    if (color) { updateSelectedAnnotation({ color: color.dataset.atlasAnnotationColor }); return; }
    const sizeButton = event.target.closest('[data-atlas-annotation-size]');
    if (sizeButton) {
      const active = activeAnnotation();
      if (!active) return;
      const size = Math.max(ANNOTATION_MIN_SIZE, Math.min(ANNOTATION_MAX_SIZE, active.size + Number(sizeButton.dataset.atlasAnnotationSize)));
      updateSelectedAnnotation({ size });
      return;
    }
    if (event.target.closest('[data-atlas-annotation-delete]')) deleteAnnotation();
  });
  const layer = $('atlas-annotations');
  layer.addEventListener('click', (event) => {
    if (event.target.closest('.atlas-annotation-input')) return;
    const element = event.target.closest('[data-atlas-annotation]');
    if (!element) return;
    const id = element.dataset.atlasAnnotation;
    if (selectedAnnotationId === id && !annotationDraft) beginAnnotationEdit(id);
    else { selectedAnnotationId = id; renderAnnotations(); }
  });
  layer.addEventListener('dblclick', (event) => {
    if (event.target.closest('.atlas-annotation-input')) return;
    const element = event.target.closest('[data-atlas-annotation]');
    if (element) beginAnnotationEdit(element.dataset.atlasAnnotation);
  });
  layer.addEventListener('input', (event) => {
    if (!event.target.matches('.atlas-annotation-input') || !annotationDraft) return;
    annotationDraft = { ...annotationDraft, text: event.target.value };
    event.target.style.width = `${Math.max(120, Math.min(320, Math.round(50 + event.target.value.length * annotationDraft.size * .62)))}px`;
  });
  layer.addEventListener('keydown', (event) => {
    const input = event.target.closest('.atlas-annotation-input');
    if (input) {
      if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
      else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelAnnotationEdit(); }
      return;
    }
    const element = event.target.closest('[data-atlas-annotation]');
    if (!element) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); beginAnnotationEdit(element.dataset.atlasAnnotation); }
    else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); deleteAnnotation(element.dataset.atlasAnnotation); }
  });
  layer.addEventListener('focusout', (event) => {
    if (event.target.matches('.atlas-annotation-input')) commitAnnotationEdit();
  });
  layer.addEventListener('change', (event) => {
    if (event.target.matches('.atlas-annotation-input')) commitAnnotationEdit();
  });
  document.addEventListener('keydown', (event) => {
    if (isViewer || event.key !== 'Escape' || event.defaultPrevented) return;
    if (annotationDraft) { event.preventDefault(); cancelAnnotationEdit(); return; }
    if (annotationMode) { event.preventDefault(); setAnnotationMode(false); return; }
    if (selectedAnnotationId) { event.preventDefault(); selectedAnnotationId = ''; renderAnnotations(); }
  });
}

function bindChrome() {
  if (isViewer) {
    document.body.classList.add('is-viewer'); $('atlas-editor-actions').hidden = true; $('atlas-side').hidden = true; $('atlas-viewer-actions').hidden = false;
    $('atlas-heading').textContent = 'Farming Plans Quick Viewer'; $('atlas-viewer-plan').addEventListener('change', async (e) => {
      await window.nyxih.atlasSetActive(e.target.value);
      const found = serverState.plans.find((p) => p.id === e.target.value);
      if (found) { adoptPlan(found); $('atlas-heading').textContent = current.name || 'Farming Plans Quick Viewer'; }
    });
    $('atlas-viewer-close').addEventListener('click', () => window.nyxih.atlasViewerClose?.());
    window.nyxih.onAtlasChanged?.((next) => {
      if (!next?.plans || !current) return;
      serverState = next;
      const found = serverState.plans.find((p) => p.id === current.id) || serverState.plans.find((p) => p.id === serverState.activePlanId) || serverState.plans[0];
      if (!found) return;
      const changed = found.id !== current.id || planGameOf(found) !== atlasGame || JSON.stringify(found.nodes) !== JSON.stringify(current.nodes) || JSON.stringify(found.choices) !== JSON.stringify(current.choices);
      if (changed) adoptPlan(found);
      else { current = { ...current, setup: clone(found.setup || {}), share: found.share ? clone(found.share) : null, name: found.name, description: found.description || '', farming: found.farming || '' }; renderAnnotations(); renderPoints(); }
      $('atlas-viewer-plan').value = current.id;
      $('atlas-viewer-plan')._nyxihSync?.();
      $('atlas-heading').textContent = current.name || 'Farming Plans Quick Viewer';
      if (changed) scheduleDraw();
    });
    return;
  }
  window.nyxih.onAtlasChanged?.((next) => {
    if (!next?.plans || !current) return;
    serverState = next;
    const found = serverState.plans.find((plan) => plan.id === current.id);
    if (!found) return;
    const guide = String(found.setup?.guide || '');
    if (guide !== String(setupOf().guide || '')) {
      current.setup = { ...(current.setup || {}), guide };
      renderGuideButton();
    }
  });
  $('atlas-close').addEventListener('click', () => window.nyxih.atlasClose?.()); $('atlas-open-viewer').addEventListener('click', () => window.nyxih.atlasViewerOpen?.());
  for (const button of document.querySelectorAll('[data-atlas-game]')) {
    button.addEventListener('click', () => {
      const next = button.dataset.atlasGame;
      if (next !== atlasGame) void switchAtlasGame(next);
    });
  }
  $('atlas-new').addEventListener('click', () => void createPlan()); $('atlas-duplicate').addEventListener('click', () => void createPlan(current)); $('atlas-delete').addEventListener('click', () => void deletePlan());
  $('atlas-save').addEventListener('click', () => void saveStrategy());
  $('atlas-plan-select').addEventListener('change', (e) => { if (e.target.value !== current.id) void selectPlan(e.target.value); });
  $('atlas-name').addEventListener('input', (e) => { current.name = e.target.value; syncTitleOnly(); void persist(); }); $('atlas-farming').addEventListener('input', (e) => { current.farming = e.target.value; void persist(); renderPlanSelect(); });
  $('atlas-description').addEventListener('input', (e) => { current.description = e.target.value; void persist(); });
  $('atlas-guide-open').addEventListener('click', () => void openGuideNote());
  $('atlas-description-open').addEventListener('click', openDescriptionEditor);
  $('atlas-description-editor').addEventListener('input', updateDescriptionCount);
  $('atlas-description-cancel').addEventListener('click', () => $('atlas-description-dialog').close());
  $('atlas-description-save').addEventListener('click', () => void saveDescriptionEditor());
  $('atlas-league-select').addEventListener('change', (event) => setCurrentLeague(event.target.value));
  $('atlas-share-league').addEventListener('change', (event) => setCurrentLeague(event.target.value));
  bindAnnotationControls();
  $('atlas-master').addEventListener('change', (e) => { saveSetup({ master: e.target.value, masterPassives: [] }); syncMeta(); });
  $('atlas-master-passives').addEventListener('click', openMasterPassivesPicker);
  $('atlas-tablet-type').addEventListener('click', openTabletTypePicker);
  $('atlas-tablet-add').addEventListener('click', () => {
    const tablets = setupOf().tablets;
    if (tablets.length >= MAX_TABLETS) { toast(`A map can only hold ${MAX_TABLETS} tablets.`); return; }
    activeTabletIndex = tablets.length;
    saveSetup({ tablets: [...tablets, emptyTablet()] });
  });
  $('atlas-tablet-remove').addEventListener('click', () => {
    const tablets = setupOf().tablets;
    if (!tablets.length) return;
    const index = activeTabletIndex;
    activeTabletIndex = Math.max(0, index - 1);
    saveSetup({ tablets: tablets.filter((_, i) => i !== index) });
  });
  $('atlas-tablet-tabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-atlas-tablet-index]');
    if (!button) return;
    activeTabletIndex = Number(button.dataset.atlasTabletIndex) || 0;
    renderTabletEditor(); renderSetupLists();
  });
  $('atlas-waystone-filter-add').addEventListener('click', openWaystoneFilterPicker);
  $('atlas-waystone-filters').addEventListener('change', (event) => {
    const input = event.target.closest('[data-atlas-waystone-filter-field]');
    const row = input?.closest('[data-atlas-waystone-filter]');
    if (!input || !row) return;
    const index = Number(row.dataset.atlasWaystoneFilter);
    const filters = setupOf().waystoneFilters.map((filter) => ({ ...filter }));
    if (!filters[index]) return;
    filters[index][input.dataset.atlasWaystoneFilterField] = input.value === '' ? null : Number(input.value);
    saveSetup({ waystoneFilters: filters });
  });
  $('atlas-waystone-filters').addEventListener('click', (event) => {
    const button = event.target.closest('[data-atlas-waystone-filter-remove]');
    const row = button?.closest('[data-atlas-waystone-filter]');
    if (!button || !row) return;
    const index = Number(row.dataset.atlasWaystoneFilter);
    saveSetup({ waystoneFilters: setupOf().waystoneFilters.filter((_, i) => i !== index) });
  });
document.querySelectorAll('[data-atlas-add-mod]').forEach((b) => b.addEventListener('click', () => openModifierPicker(b.dataset.atlasAddMod)));
document.querySelectorAll('[data-atlas-group-trade]').forEach((b) => b.addEventListener('click', () => void openAtlasGroupTrade(b.dataset.atlasGroupTrade)));
document.querySelectorAll('[data-atlas-group-regex]').forEach((b) => b.addEventListener('click', () => void saveAtlasGroupRegex(b.dataset.atlasGroupRegex)));
  $('atlas-picker-search').addEventListener('input', (e) => paintPicker(e.target.value));
  $('atlas-picker-close').addEventListener('click', closePicker); $('atlas-picker-done').addEventListener('click', closePicker);
  $('atlas-picker-backdrop').addEventListener('mousedown', (e) => { if (e.target === $('atlas-picker-backdrop')) closePicker(); });
  const num = (id, key) => $(id).addEventListener('input', (e) => saveSetup({ [key]: e.target.value === '' ? null : Math.max(0, Math.min(99, Number(e.target.value) || 0)) }));
  num('atlas-waystone-tier', 'waystoneTier'); num('atlas-waystone-mods', 'waystoneMinMods');
  $('atlas-waystone-corrupted').addEventListener('change', (e) => saveSetup({ waystoneCorrupted: e.target.checked }));
  $('atlas-undo').addEventListener('click', () => undoOne()); $('atlas-redo').addEventListener('click', () => redoOne());
  $('atlas-reset').addEventListener('click', () => { if (spent(graph,current)===0) return; pushUndo(); current={...current,nodes:[],choices:{}}; selected=null; syncMeta(); renderDetail(); scheduleDraw(); void persist(); toast('Allocation cleared. Undo is available.'); });
  $('atlas-search').addEventListener('input', renderResults);
  $('atlas-search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('atlas-results').querySelector('button')?.click(); e.preventDefault(); } });
  $('atlas-export').addEventListener('click', () => openCode('export')); $('atlas-import').addEventListener('click', () => openCode('import'));
  $('atlas-share').addEventListener('click', () => void sharePlan());
  $('atlas-public-open').addEventListener('click', openPublicPlans);
  $('atlas-public-close').addEventListener('click', closePublicPlans);
  $('atlas-public-backdrop').addEventListener('mousedown', (event) => { if (event.target === $('atlas-public-backdrop')) closePublicPlans(); });
  $('atlas-public-sort').addEventListener('click', (event) => choosePublicSort(event.target.closest('[data-atlas-public-sort]')?.dataset.atlasPublicSort));
  $('atlas-public-range').addEventListener('change', (event) => {
    publicState.range = ['7', '14', '28'].includes(event.target.value) ? event.target.value : 'all';
    publicState.selectedId = '';
    void loadPublicPlans();
  });
  $('atlas-public-league').addEventListener('change', (event) => {
    publicState.league = event.target.value || '';
    publicState.selectedId = '';
    void loadPublicPlans();
  });
  $('atlas-public-search').addEventListener('input', (event) => {
    clearTimeout(publicState.searchTimer);
    const value = event.target.value;
    publicState.searchTimer = setTimeout(() => {
      const nextQuery = value.trim();
      if (nextQuery === publicState.query) return;
      publicState.query = nextQuery;
      publicState.selectedId = '';
      void loadPublicPlans();
    }, 260);
  });
  $('atlas-public-refresh').addEventListener('click', () => void loadPublicPlans());
  $('atlas-public-more').addEventListener('click', () => void loadPublicPlans({ append: true }));
  $('atlas-public-list').addEventListener('click', handlePublicListClick);
  $('atlas-public-detail').addEventListener('click', handlePublicDetailClick);
  $('atlas-report-cancel').addEventListener('click', closePublicReport);
  $('atlas-report-submit').addEventListener('click', () => void submitPublicReport());
  $('atlas-report-login').addEventListener('click', () => window.nyxih.openServices?.({}));
  $('atlas-report-reason').addEventListener('change', () => { $('atlas-report-error').hidden = true; });
  $('atlas-report-note').addEventListener('input', () => { $('atlas-report-error').hidden = true; });
  $('atlas-report-dialog').addEventListener('close', () => {
    reportSubmitting = false; reportTargetId = '';
    $('atlas-report-submit').disabled = false; $('atlas-report-submit').textContent = 'Submit report';
  });
  $('atlas-code-login').addEventListener('click', () => window.nyxih.openServices?.({}));
  $('atlas-share-copy').addEventListener('click', () => void copyShareLink());
  $('atlas-share-link').addEventListener('click', (event) => event.target.select());
  $('atlas-share-description').addEventListener('input', (event) => {
    current.description = readRichEditorValue(event.target);
    $('atlas-description').value = current.description;
    renderDescriptionButton();
    void persist();
    scheduleSharePayloadSync();
  });
  $('atlas-share-description').addEventListener('change', () => void syncSharePayloadNow());
  $('atlas-share-ggg-name').addEventListener('change', async (event) => {
    const share = current?.share;
    if (!share) return;
    share.useGggAccountName = Boolean(event.target.checked);
    await persist(true);
    updateShareDialogPublic();
    if (share.publicAt) await publishCurrentPlan({ quiet: true });
  });
  $('atlas-code-public').addEventListener('click', () => void publishCurrentPlan());
  $('atlas-code-public-off').addEventListener('click', () => void unpublishCurrentPlan());
  $('atlas-code-update-public').addEventListener('click', () => void pushCurrentPublicListingUpdate());
  window.addEventListener('focus', () => {
    if (isViewer) return;
    if (codeMode === 'share' && $('atlas-code-dialog').open) void refreshShareEligibility();
    if (!$('atlas-public-backdrop').hidden) void loadPublicPlans();
  });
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
  window.addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey)) { if (e.key === 'Escape') { if (!$('atlas-public-backdrop').hidden) closePublicPlans(); else if (!$('atlas-picker-backdrop').hidden) closePicker(); else if (!$('atlas-choice-backdrop').hidden) closeChoiceDialog(); else { selected = null; renderDetail(); scheduleDraw(); } } return; } if (e.key.toLowerCase() === 'z' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) { e.preventDefault(); if (e.shiftKey) redoOne(); else undoOne(); } else if (e.key.toLowerCase() === 'y' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) { e.preventDefault(); redoOne(); } });
}
function syncTitleOnly() { $('atlas-tree-title').textContent = (current.name || 'FARMING PLAN').toUpperCase(); renderPlanSelect(); }
function undoOne() { if (!undo.length || isViewer) return; redo.push(snapshot()); const p = undo.pop(); current = { ...current, ...p }; syncMeta(); renderDetail(); scheduleDraw(); void persist(); }
function redoOne() { if (!redo.length || isViewer) return; undo.push(snapshot()); const p = redo.pop(); current = { ...current, ...p }; syncMeta(); renderDetail(); scheduleDraw(); void persist(); }
let codeMode = 'export';
function updateShareDialogPublic() {
  const share = current.share && current.share.url ? current.share : null;
  const isShare = codeMode === 'share' && Boolean(share);
  const isPublic = Boolean(share?.publicAt);
  const status = $('atlas-code-public-status');
  $('atlas-share-link-row').hidden = !isShare;
  $('atlas-code-text').hidden = isShare;
  $('atlas-share-options').hidden = !isShare;
  $('atlas-code-apply').hidden = isShare;
  $('atlas-code-public').hidden = !isShare || isPublic;
  $('atlas-code-public-off').hidden = !isShare || !isPublic;
  $('atlas-code-update-public').hidden = !isShare || !isPublic;
  $('atlas-code-login').hidden = true;
  $('atlas-code-public').disabled = false;
  status.hidden = !isShare;
  if (!isShare) return;
  $('atlas-share-link').value = share.url || '';
  setRichEditorValue($('atlas-share-description'), current.description || '');
  syncLeagueSelect($('atlas-share-league'), current.league || '');
  const eligible = shareEligibility.known && shareEligibility.gggLinked;
  const gggAccount = String(shareEligibility.gggAccount || '');
  const character = String(shareEligibility.character || '');
  const useGgg = Boolean(share.useGggAccountName) && eligible && Boolean(gggAccount);
  $('atlas-share-ggg-name').checked = useGgg;
  $('atlas-share-ggg-name').disabled = !eligible || !gggAccount;
  $('atlas-share-ggg-label').textContent = gggAccount ? `Use my GGG account name (${gggAccount})` : 'Use my GGG account name';
  $('atlas-share-name-choice').title = !eligible
    ? 'Log in with your GGG account through Services to choose a public creator name.'
    : !gggAccount ? 'Your GGG account name is not available yet.' : '';
  const identity = $('atlas-share-identity');
  if (!eligible) {
    identity.textContent = 'Log in with your GGG account through Services to share this plan publicly.';
  } else if (useGgg) {
    identity.textContent = `This plan will be shared using your GGG account name: ${gggAccount}.`;
  } else {
    identity.textContent = character
      ? `This plan will be shared using your current character name: ${character}.`
      : 'This plan will be shared using your current character name.';
  }
  if (isPublic) {
    status.className = 'atlas-share-status is-public';
    status.textContent = `Public · listed in Public Plans by ${share.authorName || 'you'}. Use Update public listing to push your latest saved version to the same listing; its likes, publication date and creator stay the same.`;
  } else {
    status.className = 'atlas-share-status';
    if (eligible) {
      status.textContent = 'Private link only — not listed in Public Plans. Choose the public listing description and creator name below.';
    } else if (shareEligibility.checking) {
      status.textContent = 'Private link only. Checking your GGG login for public sharing…';
    } else if (shareEligibility.known && shareEligibility.linked) {
      status.textContent = 'Private link only. Your Services identity is not linked to a GGG account, so public sharing is unavailable. Open Services login to sign in and link your GGG identity.';
    } else {
      status.textContent = 'Private link only. Public sharing requires logging in with your GGG account through Services and linking your identity there. Use Open Services login, then reopen this dialog.';
    }
    $('atlas-code-public').hidden = !eligible;
    $('atlas-code-login').hidden = eligible;
    $('atlas-code-public').disabled = !eligible;
  }
  $('atlas-code-public').textContent = 'Share publicly';
}
async function refreshShareEligibility() {
  if (shareEligibility.checking) return;
  shareEligibility.checking = true;
  updateShareDialogPublic();
  let result;
  try { result = await window.nyxih.atlasPublicPlans({ sort: 'new', limit: 1, offset: 0 }); }
  catch (error) { result = { ok: false, error: { message: error?.message || 'Could not check GGG login.' } }; }
  shareEligibility.checking = false;
  if (result?.ok) {
    shareEligibility.known = true;
    shareEligibility.linked = Boolean(result.viewer?.linked);
    shareEligibility.gggLinked = Boolean(result.viewer?.gggLinked);
    shareEligibility.character = String(result.viewer?.character || '');
    shareEligibility.gggAccount = String(result.viewer?.gggAccount || '');
    shareEligibility.displayName = String(result.viewer?.displayName || '');
    publicState.linked = shareEligibility.linked;
    publicState.gggLinked = shareEligibility.gggLinked;
  }
  if (codeMode === 'share' && $('atlas-code-dialog').open) updateShareDialogPublic();
  syncReportEligibility();
}
function openCode(mode) {
  codeMode = mode; const d = $('atlas-code-dialog'); $('atlas-code-title').textContent = mode === 'export' ? 'Export Atlas plan code' : 'Import Atlas plan code';
  $('atlas-code-copy').textContent = mode === 'export' ? 'Copy this code to share this tree with another Nyxih user. It includes allocated nodes, selected bonuses and the farming set-up.' : 'Paste a Nyxih Atlas plan code or a Cloudflare share link. A shared link is imported as a new editable strategy after checking the Atlas patch.';
  $('atlas-code-text').value = mode === 'export' ? shareEncode(graph, current) : ''; $('atlas-code-apply').textContent = mode === 'export' ? 'Copy code' : 'Import strategy'; updateShareDialogPublic(); d.showModal();
  if (mode === 'export') { $('atlas-code-text').select(); }
  else $('atlas-code-text').focus();
}
async function copyShareLink() {
  const field = $('atlas-share-link');
  const text = field.value;
  try { await navigator.clipboard.writeText(text); }
  catch { field.select(); document.execCommand('copy'); }
  toast('Atlas share link copied.');
  $('atlas-code-dialog').close();
}
async function applyCode() {
  const d = $('atlas-code-dialog');
  if (codeMode === 'share') { await copyShareLink(); return; }
  if (codeMode === 'export') { const text = $('atlas-code-text').value; try { await navigator.clipboard.writeText(text); toast('Atlas plan code copied.'); } catch { $('atlas-code-text').select(); document.execCommand('copy'); toast('Atlas plan code copied.'); } d.close(); return; }
  const input = $('atlas-code-text').value.trim();
  let decoded = null, isSharedLink = false, sharedSource = null, targetGame = atlasGame;
  if (/^https?:\/\//i.test(input)) {
    isSharedLink = true;
    const result = await window.nyxih.atlasShareFetch(input);
    if (!result?.ok) { toast(result?.error?.message || 'Could not download that Atlas strategy.'); return; }
    if (result.payload?.kind !== 'nyxih.atlas.plan' || Number(result.payload?.version) !== 1 || !result.payload.plan) { toast('That link is not a shared Nyxih Atlas strategy.'); return; }
    const shared = sharedSource = result.payload.plan;
    targetGame = planGameOf(shared);
    const sourceTree = atlasTrees[targetGame];
    if (!sourceTree || shared.patch !== sourceTree.patch) { toast(`That strategy is for Atlas ${shared.patch || 'unknown'}; this editor has no matching Atlas tree.`); return; }
    decoded = { ok: true, plan: cleanPlan(atlasGraphs[targetGame], { nodes: shared.nodes, choices: shared.choices || {}, setup: shared.setup || {}, patch: shared.patch }) };
  } else {
    let lastReason = 'That Atlas plan code is invalid.';
    for (const game of [atlasGame, atlasGame === 'poe1' ? 'poe2' : 'poe1']) {
      const attempt = shareDecode(atlasGraphs[game], input);
      if (attempt.ok) { decoded = attempt; targetGame = game; break; }
      lastReason = attempt.reason || lastReason;
    }
    if (!decoded) { toast(lastReason); return; }
  }
  if (!decoded.ok) { toast(decoded.reason); return; }
  if (targetGame !== atlasGame) await switchAtlasGame(targetGame);
  if (isSharedLink) {
    const source = sharedSource;
    const now = new Date().toISOString(), plan = { ...decoded.plan, game: targetGame, patch: tree.patch, id: newId(), name: `${source.name || 'Shared strategy'} (shared)`.slice(0, 70), description: source.description || '', league: source.league || defaultLeagueForGame(targetGame), farming: source.farming || '', createdAt: now, updatedAt: now };
    serverState.plans.push(plan); await window.nyxih.atlasSavePlan(plan); d.close(); await selectPlan(plan.id); toast('Shared strategy imported as an editable copy.'); return;
  }
  pushUndo(); current = { ...current, ...decoded.plan, game: targetGame, patch: tree.patch, updatedAt: new Date().toISOString() }; selected = null; d.close(); syncMeta(); renderDetail(); scheduleDraw(); void persist(); toast('Atlas plan imported.');
}
function currentSharePayload() {
  return {
    kind: 'nyxih.atlas.plan',
    version: 1,
    plan: {
      game: current.game || atlasGame,
      patch: current.patch || tree.patch,
      name: current.name || 'Untitled strategy',
      description: String(current.description || '').slice(0, 1200),
      league: String(current.league || '').slice(0, 80),
      farming: current.farming || '',
      nodes: [...current.nodes],
      choices: { ...current.choices },
      setup: clone(setupOf())
    }
  };
}
async function syncSharePayloadNow() {
  clearTimeout(sharePayloadTimer);
  sharePayloadTimer = null;
  const share = current?.share;
  if (!share?.url || !share.editToken) return true;
  const result = await window.nyxih.atlasShareUpdate({ link: share.url, editToken: share.editToken, payload: currentSharePayload() });
  if (!result?.ok) {
    toast(result?.error?.message || 'Could not update the shared plan.');
    return false;
  }
  if (current?.share?.url === share.url) {
    share.updatedAt = result.updatedAt || share.updatedAt || '';
    await persist(true);
  }
  return true;
}
function scheduleSharePayloadSync() {
  clearTimeout(sharePayloadTimer);
  const share = current?.share;
  if (!share?.url || !share.editToken) return;
  const link = share.url, editToken = share.editToken, payload = currentSharePayload(), planId = current.id;
  sharePayloadTimer = setTimeout(async () => {
    sharePayloadTimer = null;
    const result = await window.nyxih.atlasShareUpdate({ link, editToken, payload });
    if (!result?.ok) { toast(result?.error?.message || 'Could not update the shared plan.'); return; }
    if (current?.id === planId && current.share?.url === link) {
      current.share.updatedAt = result.updatedAt || current.share.updatedAt || '';
      await persist(true);
    }
  }, 450);
}
async function sharePlan() {
  const payload = currentSharePayload();
  const previous = current.share;
  clearTimeout(sharePayloadTimer);
  sharePayloadTimer = null;
  toast(previous?.url ? 'Updating shared Atlas strategy…' : 'Creating share link…');
  const result = previous?.url && previous?.editToken
    ? await window.nyxih.atlasShareUpdate({ link: previous.url, editToken: previous.editToken, payload })
    : await window.nyxih.atlasShareCreate(payload);
  if (!result?.ok) { toast(result?.error?.message || 'Could not share this Atlas strategy.'); return; }
  current.share = {
    url: result.url,
    editToken: result.editToken || previous?.editToken || '',
    updatedAt: result.updatedAt || '',
    ...(previous?.publicAt ? { publicAt: previous.publicAt } : {}),
    ...(previous?.authorName ? { authorName: previous.authorName } : {}),
    ...(previous?.useGggAccountName ? { useGggAccountName: true } : {})
  };
  await persist(true);
  codeMode = 'share'; $('atlas-code-title').textContent = 'Share Farming Plan'; $('atlas-code-copy').textContent = previous?.url ? 'The existing share link was updated with this allocation and farming set-up.' : 'Anyone with this link can import this Atlas strategy.';
  shareEligibility = { known: false, linked: false, gggLinked: false, checking: false, character: '', gggAccount: '', displayName: '' };
  updateShareDialogPublic();
  $('atlas-code-dialog').showModal();
  $('atlas-share-link').focus();
  $('atlas-share-link').select();
  void refreshShareEligibility();
}
async function publishCurrentPlan({ quiet = false } = {}) {
  const share = current.share;
  if (!share?.url || !share.editToken) { toast('Create a private share link first.'); return; }
  const button = $('atlas-code-public');
  if (!quiet) { button.disabled = true; button.textContent = 'Sharing publicly…'; }
  if (!(await syncSharePayloadNow())) {
    if (!quiet) { button.disabled = false; button.textContent = 'Share publicly'; }
    return;
  }
  const result = await window.nyxih.atlasPublicPlanPublish({
    link: share.url,
    editToken: share.editToken,
    useGggAccountName: share.useGggAccountName === true
  });
  if (!quiet) button.disabled = false;
  if (!result?.ok) {
    if (result?.error?.code === 'ggg_login_required') {
      shareEligibility.known = true; shareEligibility.gggLinked = false; updateShareDialogPublic();
    }
    if (!quiet) button.textContent = 'Share publicly';
    toast(result?.error?.message || 'Could not share this plan publicly.');
    return;
  }
  share.publicAt = result.publishedAt || share.publicAt || new Date().toISOString();
  share.authorName = result.authorName || '';
  await persist(true);
  updateShareDialogPublic();
  if (!quiet) {
    $('atlas-code-copy').textContent = 'This plan is now listed in Public Plans. Its public post shows your description, league and creator name; the tree and guide stay hidden until someone copies it.';
    toast('Plan shared publicly.');
  } else {
    toast(`Public creator name updated to ${share.authorName}.`);
  }
  if (publicState.items.length) void loadPublicPlans();
}
async function unpublishCurrentPlan() {
  const share = current.share;
  if (!share?.url || !share.editToken) return;
  const button = $('atlas-code-public-off');
  button.disabled = true; button.textContent = 'Removing from Public Plans…';
  const result = await window.nyxih.atlasPublicPlanUnpublish({ link: share.url, editToken: share.editToken });
  button.disabled = false; button.textContent = 'Remove from Public Plans';
  if (!result?.ok) { toast(result?.error?.message || 'Could not remove this plan from Public Plans.'); return; }
  delete share.publicAt; delete share.authorName;
  await persist(true);
  updateShareDialogPublic();
  $('atlas-code-copy').textContent = 'This plan is no longer listed in Public Plans. The private share link still works.';
  toast('Removed from Public Plans.');
}

function publicDate(value) {
  const date = new Date(value || '');
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : '';
}

function publicPlanPoints(plan) {
  try {
    const planGraph = atlasGraphs[planGameOf(plan)];
    return planGraph ? spent(planGraph, { nodes: Array.isArray(plan?.nodes) ? plan.nodes : [], choices: plan?.choices && typeof plan.choices === 'object' ? plan.choices : {} }) : 0;
  }
  catch { return 0; }
}

function publicLikesOf(item) {
  return Math.max(0, Number(item.likes ?? item.votes?.up) || 0);
}
function publicViewerLiked(item) {
  return Boolean(item.viewerLiked ?? Number(item.viewerVote) === 1);
}
function publicPlanLeague(item) {
  return String(item.league || item.plan?.league || '').trim();
}
function publicCopyFor(publicId) {
  return (serverState.plans || []).find((plan) => plan?.publicSource?.id === publicId) || null;
}
function ownPublicOriginalFor(publicId) {
  const id = String(publicId || '').trim();
  if (!id) return null;
  return (serverState.plans || []).find((plan) => {
    const link = String(plan?.share?.url || '').split(/[?#]/)[0].replace(/\/+$/, '');
    return link.slice(link.lastIndexOf('/') + 1) === id;
  }) || null;
}
function publicCopyIsCurrent(copy, item) {
  return Boolean(copy) && String(copy.publicSource?.updatedAt || '') === String(item.updatedAt || '');
}
function publicLeagueChoices() {
  const choices = [], seen = new Set();
  for (const game of [atlasGame, atlasGame === 'poe1' ? 'poe2' : 'poe1']) {
    for (const entry of atlasLeagueLists?.[game] || []) {
      const id = String(entry?.id || '').trim().slice(0, 80);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      choices.push({ id, text: String(entry?.text || id) });
    }
  }
  for (const value of [publicState.league, ...publicState.items.map((item) => publicPlanLeague(item))]) {
    const id = String(value || '').trim().slice(0, 80);
    if (id && !seen.has(id)) { seen.add(id); choices.push({ id, text: id }); }
  }
  return choices;
}
function renderPublicLeagueFilter() {
  const select = $('atlas-public-league');
  if (!select) return;
  const choices = publicLeagueChoices();
  select.innerHTML = `<option value="">All leagues</option>${choices.map((entry) => `<option value="${esc(entry.id)}">${esc(entry.text)}</option>`).join('')}`;
  select.value = choices.some((entry) => entry.id === publicState.league) ? publicState.league : '';
  select._nyxihSync?.();
}

function renderPublicList() {
  const list = $('atlas-public-list');
  if (!publicState.items.length) {
    const title = publicState.loading ? 'Loading Public Plans…' : publicState.error ? 'Public Plans could not be loaded' : publicState.query ? 'No matching plans' : publicState.league ? 'No public plans in this league' : 'No public plans yet';
    const body = publicState.loading ? 'Fetching plans shared by the community.' : publicState.error ? 'Check your connection and press Refresh.' : publicState.query ? 'Try a different plan name or creator.' : publicState.league ? 'Choose All leagues or another league from the league filter.' : 'Share a Farming Plan publicly and it will appear here.';
    list.innerHTML = `<div class="atlas-public-empty"><strong>${esc(title)}</strong>${esc(body)}</div>`;
    return;
  }
  list.innerHTML = publicState.items.map((item) => {
    const plan = item.plan || {}, selected = item.id === publicState.selectedId;
    const likes = publicLikesOf(item);
    return `<article class="atlas-public-item${selected ? ' is-selected' : ''}" data-atlas-public-id="${esc(item.id)}">
      <button class="atlas-public-pick" type="button" data-atlas-public-pick="${esc(item.id)}">
        <span class="atlas-public-item-top"><strong class="atlas-public-name">${esc(plan.name || 'Untitled strategy')}</strong><span class="atlas-public-likes" aria-label="${likes} like${likes === 1 ? '' : 's'}">Liked <b>${likes}</b></span></span>
        <span class="atlas-public-meta">by <b>${esc(item.authorName || 'Unknown')}</b></span>
      </button>
    </article>`;
  }).join('');
}

function publicDetailMarkup(item) {
  const plan = item.plan || {};
  const likes = publicLikesOf(item);
  const liked = publicViewerLiked(item);
  const localCopy = publicCopyFor(item.id);
  const ownOriginal = item.isOwn ? ownPublicOriginalFor(item.id) : null;
  const copyCurrent = publicCopyIsCurrent(localCopy, item);
  const league = publicPlanLeague(item);
  const description = String(plan.description || '').trim();
  const published = publicDate(item.publishedAt);
  const updated = item.updatedAt && item.updatedAt !== item.publishedAt ? publicDate(item.updatedAt) : '';
  let likeArea;
  if (item.isOwn) {
    likeArea = '<span class="atlas-public-like-note">This is your public plan.</span>';
  } else if (localCopy) {
    likeArea = `<button class="atlas-public-like-button${liked ? ' is-liked' : ''}" type="button" data-atlas-public-like="${esc(item.id)}" aria-pressed="${liked}">♥ ${liked ? 'Liked — remove like' : 'Like this plan'}</button><span class="atlas-public-like-note">${liked ? 'Thanks for liking it.' : 'Tried it? Give the creator a like.'}</span>`;
  } else {
    likeArea = '<span class="atlas-public-like-note">Copy this plan to your Atlas first. After you try it, you can like it here.</span>';
  }
  let copyAction;
  let copyStatus = '';
  if (item.isOwn && ownOriginal) {
    copyAction = `<button class="atlas-btn atlas-btn-accent" type="button" data-atlas-public-update-own="${esc(item.id)}">Update public listing</button>`;
    copyStatus = '<span class="atlas-public-hint">Pushes your latest saved plan to this same listing and keeps its likes.</span>';
  } else if (localCopy) {
    copyAction = `<button class="atlas-btn atlas-btn-accent" type="button" data-atlas-public-update="${esc(item.id)}">Update my copy</button>`;
    copyStatus = `<span class="atlas-public-hint">${copyCurrent ? 'Your copy is up to date.' : 'The creator has posted a newer version.'}</span>`;
  } else {
    copyAction = `<button class="atlas-btn atlas-btn-accent" type="button" data-atlas-public-copy="${esc(item.id)}">Copy to my plans</button>`;
  }
  const report = item.isOwn ? '' : `<button class="atlas-btn atlas-public-report" type="button" data-atlas-public-report="${esc(item.id)}"${item.reported ? ' disabled' : ''}>${item.reported ? 'Reported' : 'Report'}</button>`;
  return `<div class="atlas-public-detail-top">
      <div>
        <h3>${esc(plan.name || 'Untitled strategy')}</h3>
        <div class="atlas-public-byline">by <b>${esc(item.authorName || 'Unknown')}</b>${published ? ` · published ${esc(published)}` : ''}${updated ? ` · updated ${esc(updated)}` : ''}</div>
        <div class="atlas-public-detail-meta">${esc(gameLabel(planGameOf(plan)))} · ${esc(league || 'League not set')}</div>
      </div>
      <div class="atlas-public-liked-total" aria-label="${likes} like${likes === 1 ? '' : 's'}">Liked <b>${likes}</b></div>
    </div>
    <div class="atlas-public-like-area">${likeArea}</div>
    <div class="atlas-public-description-card">
      <span class="atlas-public-description-label">About this plan</span>
      <p class="atlas-public-description${description ? '' : ' is-empty'}">${description ? richTextToHtml(description) : 'The creator has not added a description yet.'}</p>
    </div>
    <div class="atlas-public-detail-actions">
      ${copyAction}
      ${report}
      ${copyStatus}
    </div>`;
}

function renderPublicDetail() {
  const detail = $('atlas-public-detail');
  const item = publicState.items.find((entry) => entry.id === publicState.selectedId);
  if (!item) {
    detail.innerHTML = '<div class="atlas-public-detail-empty"><div><strong>Select a Public Plan</strong>Pick a plan from the list to read its description and see how to copy it.</div></div>';
    return;
  }
  detail.innerHTML = publicDetailMarkup(item);
}

function renderPublicPlans() {
  for (const button of document.querySelectorAll('[data-atlas-public-sort]')) {
    const active = button.dataset.atlasPublicSort === publicState.sort;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  }
  const rangeSelect = $('atlas-public-range');
  rangeSelect.hidden = publicState.sort !== 'liked';
  rangeSelect.disabled = publicState.sort !== 'liked';
  const rangeWrap = rangeSelect.closest('.nyxih-select');
  if (rangeWrap) rangeWrap.hidden = publicState.sort !== 'liked';
  rangeSelect.value = publicState.range;
  const allOption = rangeSelect.querySelector('option[value="all"]');
  if (allOption) allOption.textContent = publicState.league ? 'All time in this league' : 'All time';
  rangeSelect._nyxihSync?.();
  renderPublicLeagueFilter();
  const status = $('atlas-public-status');
  status.className = `atlas-public-status${publicState.error ? ' is-error' : ''}`;
  status.textContent = publicState.error
    ? publicState.error
    : publicState.loading
      ? (publicState.items.length ? 'Loading more public plans…' : 'Loading public plans…')
      : publicState.items.length
        ? `Showing ${publicState.items.length} of ${publicState.total} public plan${publicState.total === 1 ? '' : 's'}`
        : '';
  $('atlas-public-more').hidden = publicState.loading || !publicState.items.length || publicState.items.length >= publicState.total;
  renderPublicList();
  renderPublicDetail();
}

async function loadPublicPlans({ append = false } = {}) {
  const sequence = ++publicState.sequence;
  const offset = append ? publicState.items.length : 0;
  publicState.loading = true;
  publicState.error = '';
  if (!append) publicState.items = [];
  renderPublicPlans();
  let result;
  try {
    result = await window.nyxih.atlasPublicPlans({
      sort: publicState.sort,
      range: publicState.sort === 'liked' ? publicState.range : 'all',
      league: publicState.league,
      q: publicState.query,
      limit: 20,
      offset
    });
  } catch (error) {
    result = { ok: false, error: { message: error?.message || 'Could not load public plans.' } };
  }
  if (sequence !== publicState.sequence) return;
  publicState.loading = false;
  if (!result?.ok) {
    publicState.error = result?.error?.message || 'Could not load public plans.';
    renderPublicPlans();
    return;
  }
  const incoming = Array.isArray(result.plans) ? result.plans : [];
  publicState.items = append ? [...publicState.items, ...incoming] : incoming;
  publicState.total = Math.max(0, Number(result.total) || publicState.items.length);
  publicState.linked = Boolean(result.viewer?.linked);
  publicState.gggLinked = Boolean(result.viewer?.gggLinked);
  shareEligibility = {
    known: true,
    linked: publicState.linked,
    gggLinked: publicState.gggLinked,
    checking: false,
    character: String(result.viewer?.character || ''),
    gggAccount: String(result.viewer?.gggAccount || ''),
    displayName: String(result.viewer?.displayName || '')
  };
  publicState.items = sortPublicPlans(publicState.items, publicState.sort);
  if (!publicState.items.some((entry) => entry.id === publicState.selectedId)) publicState.selectedId = publicState.items[0]?.id || '';
  renderPublicPlans();
  syncReportEligibility();
}

function openPublicPlans() {
  if (isViewer) return;
  clearTimeout(publicState.searchTimer);
  publicState.sort = 'new'; publicState.range = 'all'; publicState.league = String(current?.league || '').trim(); publicState.query = ''; publicState.selectedId = ''; publicState.items = []; publicState.total = 0; publicState.error = '';
  publicState.linked = false; publicState.gggLinked = false;
  $('atlas-public-search').value = '';
  $('atlas-public-range').value = 'all';
  $('atlas-public-backdrop').hidden = false;
  void loadPublicPlans();
}

function closePublicPlans() {
  clearTimeout(publicState.searchTimer);
  publicState.sequence += 1; publicState.loading = false;
  $('atlas-public-backdrop').hidden = true;
}

function choosePublicSort(sort) {
  if (!['new', 'liked'].includes(sort) || sort === publicState.sort) return;
  publicState.sort = sort;
  publicState.selectedId = '';
  void loadPublicPlans();
}

function handlePublicListClick(event) {
  const pick = event.target.closest('[data-atlas-public-pick]');
  if (pick) { publicState.selectedId = pick.dataset.atlasPublicPick; renderPublicPlans(); }
}

function handlePublicDetailClick(event) {
  const like = event.target.closest('[data-atlas-public-like]');
  if (like) { void likePublicPlan(like.dataset.atlasPublicLike); return; }
  const report = event.target.closest('[data-atlas-public-report]');
  if (report) { openPublicReport(report.dataset.atlasPublicReport); return; }
  const ownUpdate = event.target.closest('[data-atlas-public-update-own]');
  if (ownUpdate) { void updateOwnPublicListing(ownUpdate.dataset.atlasPublicUpdateOwn); return; }
  const update = event.target.closest('[data-atlas-public-update]');
  if (update) { void updatePublicCopy(update.dataset.atlasPublicUpdate); return; }
  const copy = event.target.closest('[data-atlas-public-copy]');
  if (copy) void copyPublicPlan(copy.dataset.atlasPublicCopy);
}

function setReportFieldsHidden(hidden) {
  $('atlas-report-fields').hidden = hidden;
  $('atlas-report-submit').hidden = hidden;
  $('atlas-report-gate').hidden = !hidden;
  $('atlas-report-login').hidden = !hidden;
}

function syncReportEligibility() {
  const dialog = $('atlas-report-dialog');
  if (!dialog.open) return;
  const eligible = Boolean(publicState.gggLinked);
  setReportFieldsHidden(!eligible);
  if (eligible) $('atlas-report-error').hidden = true;
}

function openPublicReport(id) {
  const item = publicState.items.find((entry) => entry.id === id);
  if (!item || item.isOwn) return;
  reportTargetId = id;
  $('atlas-report-copy').textContent = `Report “${item.plan?.name || 'this public plan'}” to Nyxih moderators. A snapshot of the plan text, annotations and creator identity is included with your report.`;
  $('atlas-report-reason').value = '';
  $('atlas-report-note').value = '';
  $('atlas-report-error').hidden = true;
  setReportFieldsHidden(!publicState.gggLinked);
  $('atlas-report-dialog').showModal();
  (publicState.gggLinked ? $('atlas-report-reason') : $('atlas-report-login')).focus();
}

function closePublicReport() {
  if ($('atlas-report-dialog').open) $('atlas-report-dialog').close();
  reportTargetId = '';
  reportSubmitting = false;
  $('atlas-report-submit').disabled = false;
  $('atlas-report-submit').textContent = 'Submit report';
}

async function submitPublicReport() {
  if (!reportTargetId || reportSubmitting) return;
  const reason = $('atlas-report-reason').value;
  const errorBox = $('atlas-report-error');
  if (!reason) {
    errorBox.textContent = 'Choose a report reason first.';
    errorBox.hidden = false;
    $('atlas-report-reason').focus();
    return;
  }
  reportSubmitting = true;
  const button = $('atlas-report-submit');
  button.disabled = true; button.textContent = 'Submitting…';
  let result;
  try {
    result = await window.nyxih.atlasPublicPlanReport({ targetId: reportTargetId, reason, note: $('atlas-report-note').value });
  } catch (error) {
    result = { ok: false, error: { message: error?.message || 'Could not submit the report.' } };
  }
  if (!result?.ok) {
    errorBox.textContent = result?.error?.message || 'Could not submit the report.';
    errorBox.hidden = false;
    if (['not_linked', 'unauthorized', 'ggg_login_required'].includes(result?.error?.code)) {
      publicState.linked = false; publicState.gggLinked = false;
      syncReportEligibility();
    }
    reportSubmitting = false; button.disabled = false; button.textContent = 'Submit report';
    return;
  }
  const item = publicState.items.find((entry) => entry.id === reportTargetId);
  if (item) item.reported = true;
  closePublicReport();
  renderPublicDetail();
  toast('Report submitted for moderator review.');
}

async function likePublicPlan(id) {
  const item = publicState.items.find((entry) => entry.id === id);
  if (!item || item.isOwn || publicState.likingId) return;
  if (!publicCopyFor(id)) {
    toast('Copy this plan to your Atlas first — you can like it after you try it.');
    return;
  }
  const wasLiked = publicViewerLiked(item);
  const next = wasLiked ? 0 : 1;
  publicState.likingId = id;
  let result;
  try { result = await window.nyxih.atlasPublicPlanVote(id, next); }
  catch (error) { result = { ok: false, error: { message: error?.message || 'Like failed.' } }; }
  publicState.likingId = '';
  if (!result?.ok) { toast(result?.error?.message || 'Could not save your like.'); return; }
  const nowLiked = result.viewerLiked !== undefined ? Boolean(result.viewerLiked) : next === 1;
  item.likes = Math.max(0, Number(result.likes) || 0);
  item.viewerLiked = nowLiked;
  item.viewerVote = nowLiked ? 1 : 0;
  item.votes = result.votes || { up: item.likes, down: 0, score: item.likes, total: item.likes };
  if (typeof item.rangeLikes === 'number') item.rangeLikes = Math.max(0, item.rangeLikes + ((nowLiked ? 1 : 0) - (wasLiked ? 1 : 0)));
  publicState.items = sortPublicPlans(publicState.items, publicState.sort);
  renderPublicPlans();
  toast(nowLiked ? 'Plan liked — thank you!' : 'Like removed.');
}

function preparePublicPlanCopy(item) {
  const source = item?.plan;
  if (!source) return { ok: false, message: 'This public plan has no snapshot.' };
  const sourceGame = planGameOf(source), sourceTree = atlasTrees[sourceGame], sourceGraph = atlasGraphs[sourceGame];
  if (!sourceTree || !sourceGraph || source.patch !== sourceTree.patch) {
    return { ok: false, message: `That plan is for Atlas ${source.patch || 'unknown'}; this editor has no matching Atlas tree.` };
  }
  const plan = cleanPlan(sourceGraph, {
    nodes: Array.isArray(source.nodes) ? source.nodes : [],
    choices: source.choices && typeof source.choices === 'object' ? source.choices : {},
    setup: source.setup && typeof source.setup === 'object' ? source.setup : {},
    patch: source.patch
  });
  return { ok: true, source, sourceGame, sourceTree, plan };
}

async function copyPublicPlan(id) {
  const item = publicState.items.find((entry) => entry.id === id);
  if (!item?.plan) return;
  if (publicCopyFor(id)) {
    toast('You already have this plan — use Update my copy to get the latest version.');
    renderPublicPlans();
    return;
  }
  const prepared = preparePublicPlanCopy(item);
  if (!prepared.ok) { toast(prepared.message); return; }
  if (prepared.sourceGame !== atlasGame) await switchAtlasGame(prepared.sourceGame);
  else await persist(true);
  const now = new Date().toISOString(), source = prepared.source;
  const copy = {
    ...prepared.plan,
    setup: clone(prepared.plan.setup || {}),
    game: prepared.sourceGame,
    patch: prepared.sourceTree.patch,
    id: newId(),
    name: String(source.name || 'Shared strategy').slice(0, 70),
    description: String(source.description || '').slice(0, 1200),
    league: String(source.league || defaultLeagueForGame(prepared.sourceGame) || '').slice(0, 80),
    farming: String(source.farming || '').slice(0, 40),
    createdAt: now,
    updatedAt: now,
    publicSource: { id: item.id, updatedAt: String(item.updatedAt || ''), copiedAt: now }
  };
  serverState.plans.push(copy);
  await window.nyxih.atlasSavePlan(copy);
  await selectPlan(copy.id);
  renderPublicPlans();
  toast('Copied to your plans. If you like it, give it a like.');
}

async function updatePublicCopy(id) {
  const item = publicState.items.find((entry) => entry.id === id);
  const copy = publicCopyFor(id);
  if (!copy) { await copyPublicPlan(id); return; }
  if (!item?.plan) return;
  const prepared = preparePublicPlanCopy(item);
  if (!prepared.ok) { toast(prepared.message); return; }
  const confirmed = await window.NyxihConfirm.showConfirmDialog({
    title: 'Update your copy?',
    message: `Use the creator’s latest version for “${copy.name || 'this shared plan'}”?`,
    detail: 'This replaces the copy’s allocation, description, guide note, annotations, farming set-up and name. Any local changes in it will be lost. Your like on the original stays attached.',
    confirmLabel: 'Update my copy'
  });
  if (!confirmed) return;
  const now = new Date().toISOString(), source = prepared.source;
  const next = {
    ...copy,
    ...prepared.plan,
    setup: clone(prepared.plan.setup || {}),
    game: prepared.sourceGame,
    patch: prepared.sourceTree.patch,
    name: String(source.name || copy.name || 'Shared strategy').slice(0, 70),
    description: String(source.description || '').slice(0, 1200),
    league: String(source.league || copy.league || defaultLeagueForGame(prepared.sourceGame) || '').slice(0, 80),
    farming: String(source.farming || '').slice(0, 40),
    createdAt: copy.createdAt || now,
    updatedAt: now,
    publicSource: { id: item.id, updatedAt: String(item.updatedAt || ''), copiedAt: copy.publicSource?.copiedAt || now }
  };
  await persist(true);
  serverState.plans = serverState.plans.map((plan) => plan.id === next.id ? next : plan);
  await window.nyxih.atlasSavePlan(next);
  if (prepared.sourceGame !== atlasGame) await switchAtlasGame(prepared.sourceGame, { persistCurrent: false });
  adoptPlan(clone(next));
  await window.nyxih.atlasSetActive(next.id);
  if (next.share?.url) scheduleSharePayloadSync();
  renderPublicPlans();
  toast('Your copy was updated to the latest version.');
}

async function pushCurrentPublicListingUpdate() {
  if (isViewer || !current?.share?.publicAt || !current.share.editToken) return;
  const button = $('atlas-code-update-public');
  if (!button || button.disabled) return;
  button.disabled = true;
  button.textContent = 'Updating…';
  try {
    await persist(true);
    const synced = await syncSharePayloadNow();
    if (!synced) return;
    if (!$('atlas-public-backdrop').hidden) await loadPublicPlans();
    updateShareDialogPublic();
    $('atlas-code-copy').textContent = 'Your Public Plan was updated with this latest saved version. The listing, likes and creator stay the same.';
    toast('Public listing updated.');
  } finally {
    button.disabled = false;
    button.textContent = 'Update public listing';
  }
}

async function updateOwnPublicListing(publicId) {
  if (publicState.ownUpdatingId) return;
  const item = publicState.items.find((entry) => entry.id === publicId);
  const original = ownPublicOriginalFor(publicId);
  if (!item || !original?.share?.url || !original.share.editToken) {
    toast('The original saved plan for this listing is not available to update.');
    return;
  }
  publicState.ownUpdatingId = publicId;
  try {
    if (current?.id !== original.id) {
      await persist(true);
      const originalGame = planGameOf(original);
      if (originalGame !== atlasGame) await switchAtlasGame(originalGame);
      await selectPlan(original.id);
    } else {
      await persist(true);
    }
    if (!current?.share?.editToken) {
      toast('The edit key for this public listing is missing from the saved plan.');
      return;
    }
    if (!(await syncSharePayloadNow())) return;
    if (!$('atlas-public-backdrop').hidden) await loadPublicPlans();
    renderPublicPlans();
    toast('Public listing updated with your latest saved plan.');
  } finally {
    publicState.ownUpdatingId = '';
  }
}

async function boot() {
  try {
    let appState = null;
    try { appState = await window.nyxih.getState?.(); } catch { /* the editor does not require the companion state */ }
    const savedLeagues = appState?.settings?.trade?.leagues || {};
    atlasSelectedLeagues = { poe1: String(savedLeagues.poe1 || ''), poe2: String(savedLeagues.poe2 || '') };
    const [poe1Tree, poe2Tree, poe2Masters, state] = await Promise.all([
      window.nyxih.atlasTree('poe1'),
      window.nyxih.atlasTree('poe2'),
      window.nyxih.atlasMasters?.('poe2') || null,
      window.nyxih.atlasState()
    ]);
    if (!poe1Tree || !poe2Tree) throw new Error('Atlas tree data is missing.');
    atlasTrees.poe1 = poe1Tree; atlasTrees.poe2 = poe2Tree;
    atlasGraphs.poe1 = buildGraph(poe1Tree); atlasGraphs.poe2 = buildGraph(poe2Tree);
    atlasMasterCatalogs.poe2 = poe2Masters;
    serverState = state;
    if (!serverState?.plans?.length) { toast('No saved Atlas strategies found.'); return; }
    const renamedMasterPassives = { 'Eastern Knowledge': 'Secrets of the Azmeri', 'Careful Procurement': "Doryani's Procurement" };
    for (const plan of serverState.plans) {
      if (planGameOf(plan) !== 'poe2') continue;
      const names = plan.setup?.masterPassives;
      if (!Array.isArray(names)) continue;
      const valid = new Set((atlasMasterCatalogs.poe2?.masters?.[plan.setup.master]?.passives || []).map((p) => p.name));
      const migrated = names.map((name) => renamedMasterPassives[name] || name).filter((name, index, all) => (!valid.size || valid.has(name)) && all.indexOf(name) === index);
      if (migrated.length !== names.length || migrated.some((name, index) => name !== names[index])) {
        plan.setup = { ...plan.setup, masterPassives: migrated };
        await window.nyxih.atlasSavePlan?.(plan);
      }
    }
    document.title = isViewer ? 'Nyxih — Farming Plans Quick Viewer' : 'Nyxih — Farming Plans';
    let found;
    if (isViewer) {
      found = serverState.plans.find((plan) => plan.id === serverState.activePlanId) || serverState.plans[0];
      atlasGame = planGameOf(found);
      $('atlas-viewer-plan').innerHTML = serverState.plans.map((plan) => `<option value="${esc(plan.id)}">${esc(`${gameLabel(planGameOf(plan))} · ${plan.name || 'Untitled'}`)}</option>`).join('');
      $('atlas-viewer-plan').value = found.id;
    } else {
      let savedGame = '';
      try { savedGame = localStorage.getItem('nyxih.atlas.game') || ''; } catch { /* storage unavailable */ }
      atlasGame = savedGame === 'poe1' || savedGame === 'poe2'
        ? savedGame
        : serverState.plans.some((plan) => planGameOf(plan) === 'poe2') ? 'poe2'
          : appState?.settings?.gameProfile === 'poe1' ? 'poe1' : 'poe2';
    }
    setAtlasContext(atlasGame);
    if (!isViewer) {
      let plans = gamePlans();
      if (!plans.length) {
        const ensured = await window.nyxih.atlasEnsurePlan?.(atlasGame);
        if (ensured?.ok) { serverState = ensured; plans = gamePlans(); }
      }
      found = plans.find((plan) => plan.id === serverState.activePlanIds?.[atlasGame]) || plans[0];
      if (!found) throw new Error(`No saved ${gameLabel(atlasGame)} Atlas strategy found.`);
    }
    enhanceSelects(document);
    bindCanvas(); bindChrome();
    adoptPlan(found);
    if (isViewer) $('atlas-heading').textContent = current.name || 'Farming Plans Quick Viewer';
    void loadAtlasLeagues().then(() => {
      if (!current || isViewer) return;
      renderLeagueSelectors();
      if (!$('atlas-public-backdrop').hidden) renderPublicPlans();
    });
    requestAnimationFrame(() => { fitTree(); scheduleDraw(); });
  } catch (error) { console.error(error); document.body.innerHTML = `<div style="padding:30px;color:#ffb8aa;font:15px Segoe UI"><h2>Atlas editor could not load</h2><p>${esc(error?.message || error)}</p></div>`; }
}
window.nyxih.onState?.(() => scheduleDraw());
initRichEditors(document);
void boot();
