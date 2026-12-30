import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildGraph, cleanPlan, emptyPlan, allocatedSet, spent, spentByTree, pathTo, toggleNode, setChoice, shareEncode, shareDecode, searchNodes, searchNodeHits, SUBTREES } from '../src/renderer/js/atlas-core.js';
import { sortPublicPlans, publicPlanFacts, publicPlanNodeGroups } from '../src/renderer/js/atlas-public-core.js';
import { normalizeSetup, normalizeTablets, normalizeWaystoneFilters, normalizeAnnotations, waystoneFilterIsActive, WAYSTONE_ENDGAME_FILTERS, MAX_TABLETS, ANNOTATION_COLORS, ANNOTATION_DEFAULT_SIZE, ANNOTATION_MIN_SIZE, ANNOTATION_MAX_SIZE } from '../src/renderer/js/atlas-setup.js';
import { atlasBuildMods, buildAtlasGroupQuery } from '../src/renderer/js/atlas-trade-core.js';
import { MODIFIER_TRADE_STATS } from '../src/renderer/js/atlas-modifier-trade.js';
import POE2_AFFIXES from '../src/renderer/js/regex-affixes-poe2.js';
import {
  buildTabletFarmingRegex,
  tabletAffixCanBeAdded,
  tabletAffixOf,
  tabletAffixSlots,
  tabletAvailableAffixes,
  tabletEligibleOptional
} from '../src/renderer/js/atlas-farming-core.js';

const require = createRequire(import.meta.url);
const tree = JSON.parse(fs.readFileSync(new URL('../data/poe2/atlas/tree.json', import.meta.url), 'utf8'));
const store = require('../src/main/atlas-store.js');
const graph = buildGraph(tree);
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('current Atlas snapshot is complete, positioned and connected to all seven roots', () => {
  assert.equal(tree.patch, '1.0.1.2.2');
  assert.equal(graph.nodes.size, 281);
  assert.equal(tree.edges.length, 300);
  assert.equal(graph.roots.size, 7);
  assert.deepEqual([...new Set([...graph.nodes.values()].map((n) => n.subTree))].sort(), [...SUBTREES].sort());
  for (const n of graph.nodes.values()) { assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), n.id); assert.equal(graph.adjacency.get(n.hash).length > 0, true, n.id); }
  for (const hash of graph.nodes.keys()) assert.ok(pathTo(graph, emptyPlan(tree.patch), hash), `unreachable ${hash}`);
  assert.equal(Object.values(tree.nodes).filter((n) => n.atlasRoot).length, 7);
  assert.ok(Object.values(tree.nodes).filter((n) => n.choices).length >= 40);
});

test('ExileDB 1.0.1.2.2 wording, ordering and all 155 real choose-one options are preserved', () => {
  const nodes = Object.values(tree.nodes);
  const choices = nodes.filter((n) => n.choices);
  assert.equal(choices.length, 48);
  assert.equal(choices.reduce((sum, n) => sum + n.choices.length, 0), 155);
  for (const node of choices) {
    assert.ok(node.choices.length >= 2, node.name);
    for (const option of node.choices) {
      assert.ok(option.name && Array.isArray(option.stats), `${node.name}: ${option.name}`);
      assert.ok(option.variantId, `${node.name}: ${option.name} variant id`);
      assert.ok(option.icon && fs.statSync(new URL(`../src/renderer/assets/${option.icon}`, import.meta.url)).size > 0, `${node.name}: ${option.name} icon`);
    }
  }
  // The former prototype collapsed newlines and mixed stale July numbers.
  assert.deepEqual(nodes.find((n) => n.name === 'Mutating Monsters').stats, [
    '10% increased Quantity of Waystones dropped by Map Bosses',
    '+1 to maximum Monster Modifiers on Rare Monsters',
    'Each Monster Modifier grants at least 100% increased Rarity of Items Dropped',
    'Rare Monsters have 65% increased chance of Monster Modifiers',
    '10% increased Quantity of Tablets found'
  ]);
  assert.deepEqual(nodes.find((n) => n.name === 'Gift of the Cleansed').choices.map((c) => c.name), ['Shrines', 'Summoning Stones', 'Azmeri Spirits']);
  assert.deepEqual(nodes.find((n) => n.name === 'Recurring Nightmares').choices.map((c) => c.name), ['Always Different', 'Always the Same']);
  assert.deepEqual(nodes.find((n) => n.name === 'Nemesis Rising').choices.map((c) => c.name), ['Effectiveness', 'Monster Modifiers', 'Additional Rare Monster', 'Rarity']);
  assert.match(nodes.find((n) => n.name === 'Gift of the Cleansed').choices[2].stats[0], /100% increased chance to contain Azmeri Spirits/);
  assert.equal(nodes.find((n) => n.name === 'Mutating Monsters').choices, undefined, 'fixed-effect notables are not falsely turned into choice pickers');
  assert.equal(nodes.find((n) => n.name === 'Eons of Escalation').choices, undefined, 'a multi-line notable is not a multi-choice node');
  assert.equal(nodes.find((n) => n.name === 'Eons of Escalation').stats.length, 5, 'all stat lines of the ordinary notable remain visible');
  assert.deepEqual(nodes.find((n) => n.name === 'History of the Faridun').choices.map((option) => option.icon), [
    'atlas-icons/atlastrees-desertbiome.webp',
    'atlas-icons/atlastrees-mountainbiome.webp'
  ]);
  assert.deepEqual(nodes.find((n) => n.name === 'History of the Vaal').choices.map((option) => option.icon), [
    'atlas-icons/atlastrees-forestbiome.webp',
    'atlas-icons/atlastrees-waterbiome.webp'
  ]);
});

test('Atlas editor exposes structured farming setup, per-tree counters, hover-only names and current icon assets', () => {
  const html = fs.readFileSync(new URL('../src/renderer/atlas.html', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../src/renderer/js/atlas.js', import.meta.url), 'utf8');
  for (const id of ['atlas-master', 'atlas-master-passives', 'atlas-waystone-tier', 'atlas-waystone-mods', 'atlas-waystone-corrupted', 'atlas-waystone-rolls', 'atlas-tablet-type', 'atlas-tablet-tabs', 'atlas-tablet-add', 'atlas-tablet-remove', 'atlas-tablet-must', 'atlas-tablet-optional']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(js, /function openMasterPassivesPicker\(\)/);
  assert.match(js, /function openTabletTypePicker\(\)/);
  assert.match(js, /function openModifierPicker\(field\)/);
  const tradeCore = fs.readFileSync(new URL('../src/renderer/js/atlas-trade-core.js', import.meta.url), 'utf8');
  assert.match(tradeCore, /POE2_AFFIXES\.find\(\(entry\) => entry\.name === kind\)/);
  assert.match(js, /function renderSetupLists\(\)/);
  assert.match(js, /id="atlas-side-resizer"|atlas-side-resizer/);
  assert.match(html, /id="atlas-picker-backdrop"/);
  assert.match(js, /A Master allows at most 4 selected passives/);
  assert.match(js, /atlas-master-tile/);
  assert.match(html, /id="atlas-plan-select"[^>]*aria-label="Saved Atlas strategy"/);
  assert.match(html, /<select id="atlas-plan-select"/);
  assert.match(html, /<label class="atlas-strategy-name" for="atlas-name"><span>Strategy name<\/span><input id="atlas-name" type="text" maxlength="70"/);
  assert.match(html, /id="atlas-new"[^>]*>\+ New<\/button>[\s\S]*id="atlas-save"[^>]*>Save<\/button>/);
  assert.doesNotMatch(html, /id="atlas-load"|id="atlas-plan-list"|id="atlas-name" type="hidden"/);
  assert.match(js, /function renderPlanSelect\(\)/);
  assert.match(js, /select\.innerHTML = gamePlans\(\)/);
  assert.match(js, /const name = plan\.id === current\.id \? current\.name : plan\.name;/);
  assert.match(js, /select\.value = current\.id;/);
  assert.match(js, /select\._nyxihSync\?\.\(\);/);
  assert.match(js, /atlas-plan-select'\)\.addEventListener\('change', \(e\) => \{ if \(e\.target\.value !== current\.id\) void selectPlan\(e\.target\.value\); \}\)/);
  assert.match(js, /atlas-name'\)\.addEventListener\('input', \(e\) => \{ current\.name = e\.target\.value; syncTitleOnly\(\); void persist\(\); \}\)/);
  assert.match(js, /async function saveStrategy\(\)/);
  assert.match(js, /Give this strategy a name before saving/);
  assert.doesNotMatch(js, /openLoadPicker|renderPlanList/);
  assert.match(html, /<div class="atlas-setup-group atlas-setup-master">[\s\S]*?<div class="atlas-setup-group-title">Master<\/div>/);
  assert.match(html, /<div class="atlas-setup-group atlas-setup-waystone">\s*<div class="atlas-setup-group-head"><span class="atlas-setup-group-title">Waystones<\/span><span class="atlas-head-actions"[^>]*><button[^>]*data-atlas-group-trade="waystone"[^>]*>Trade<\/button><button[^>]*data-atlas-group-regex="waystone"[^>]*>Regex<\/button><\/span><\/div>/);
  assert.equal((html.match(/data-atlas-add-mod="waystoneAvoid"/g) || []).length, 1);
  assert.match(html, /data-atlas-add-mod="waystoneRolls"[^>]*>\+ Add<\/button><button[^>]*data-atlas-add-mod="waystoneAvoid"[^>]*>Avoid<\/button>/);
  assert.doesNotMatch(html, />\+ Add NOT</);
  assert.equal((html.match(/data-atlas-group-trade="waystone"/g) || []).length, 1);
  assert.equal((html.match(/data-atlas-group-regex="waystone"/g) || []).length, 1);
  assert.match(html, /<div class="atlas-setup-group atlas-setup-tablets">[\s\S]*?<span class="atlas-setup-group-title">Tablets<\/span>/);
  assert.match(html, /id="atlas-guide-open"[^>]*type="button"/);
  assert.equal((html.match(/id="atlas-annotate"/g) || []).length, 1, 'Tt exists once, under the guide button');
  assert.ok(html.indexOf('id="atlas-guide-open"') < html.indexOf('id="atlas-annotate"'));
  assert.match(html, /<div class="atlas-stage-brand">[\s\S]*?id="atlas-guide-open"[^>]*>Add guide note<\/button><button id="atlas-description-open"[^>]*>Add description<\/button><button id="atlas-annotate"[\s\S]*?<\/div>/);
  assert.doesNotMatch(html, /class="atlas-btn atlas-annotate-btn"/);
  assert.doesNotMatch(html, /atlas-patch-label/);
  assert.match(js, /mode: 'atlas-guide'/);
  assert.match(js, /setupOf\(\)\.guide/);
  assert.match(js, /window\.nyxih\.openNote\?\.\(\{/);
  const noteWindowSource = fs.readFileSync(new URL('../src/renderer/js/note-window.js', import.meta.url), 'utf8');
  assert.match(noteWindowSource, /'atlas-guide': 'Farming Plan guide'/);
  assert.match(noteWindowSource, /window\.nyxih\.atlasGuideNoteSave/);
  assert.match(html, /<small id="atlas-tablet-total"/);
  const css = fs.readFileSync(new URL('../src/renderer/styles/atlas.css', import.meta.url), 'utf8');
  assert.match(css, /\.atlas-stage-brand \.atlas-annotate-btn \{ display: flex; width: max-content; \}/);
  assert.match(css, /\.atlas-setup-tablets\.is-tablet-empty \.atlas-tablet-empty \{ display: block; \}/);
  assert.match(js, /classList\.toggle\('is-tablet-empty', !active\)/);
  assert.doesNotMatch(js, /At least one tablet slot is kept/);
  assert.match(css, /\.atlas-head-actions button \{[^}]*border: 1px solid var\(--atlas-line-soft\);[^}]*border-radius: 999px;[^}]*background: var\(--atlas-card-deep\);/s);
  assert.match(css, /\.atlas-head-actions button:hover:not\(:disabled\) \{/);
  assert.match(css, /\.atlas-mod-heading \{[^}]*white-space: nowrap;/);
  assert.doesNotMatch(css, /\.atlas-section-break > span\s*\{/);
  assert.match(css, /\.atlas-section-break \{ justify-content: space-between; \}/);
  assert.match(css, /\.atlas-strategy-actions \{ display: grid; grid-template-columns: repeat\(2, 1fr\);/);
  assert.match(css, /body\.atlas-body \{[\s\S]*?--atlas-field: color-mix\(in srgb, var\(--surface-input\)/);
  const themeLiterals = css.replace(/var\(--poe-mod-explicit, #8888ff\)/g, 'var(--poe-mod-explicit)');
  assert.doesNotMatch(themeLiterals, /#[0-9a-f]{3,8}|rgba?\(/i, 'Farming Plans chrome uses theme tokens, not fixed dark colours');
  assert.match(js, /function atlasCanvasTheme\(\) \{/);
  assert.match(js, /getComputedStyle\(document\.body\)/);
  assert.match(js, /window\.nyxih\.onState\?\.\(\(\) => scheduleDraw\(\)\)/);
  const masters=require('../data/poe2/atlas/masters.json'); for(const id of ['Doryani','Hilda','Jado']) { assert.equal(masters.masters[id].passives.length,12); for(const p of masters.masters[id].passives) for(const field of ['icon','activeIcon']) assert.ok(fs.statSync(new URL(`../src/renderer/assets/${p[field]}`,import.meta.url)).size>0,p[field]); }
  assert.match(js, /spentByTree\(graph, current\)/);
  assert.match(js, /Names live in the tooltip and selected-node panel/);
  assert.match(html, /id="atlas-choice-backdrop"/);
  assert.match(js, /function openChoiceDialog\(hash\)/);
  assert.match(js, /Selected option can be reallocated at any time/);
  assert.match(js, /c\.stats\.map\(\(s\) => `<small>/);
  assert.doesNotMatch(js, /<select id="atlas-choice"/);
  assert.match(js, /img\.onload = \(\) => scheduleDraw\(\)/);
  assert.match(js, /function saveSetup\(patch\)/);
  assert.match(js, /enhanceSelects\(document\)/);
  assert.equal(Object.values(tree.nodes).filter((n) => n.icon).length, 281);
  assert.ok(tree.art.background.file.startsWith('atlas-art/'));
  assert.equal(tree.art.subtrees.length, 6);
  assert.equal(tree.art.frames.length, 3); for (const pair of tree.art.frames) for (const file of pair) assert.ok(fs.statSync(new URL(`../src/renderer/assets/${file}`, import.meta.url)).size > 0, file);
  assert.match(html, /id="atlas-share"/); assert.match(js, /async function sharePlan\(\)/);
  assert.match(html, /id="atlas-picker-backdrop"/); assert.match(html, /id="atlas-side-resizer"/);
  for (const file of [tree.art.background.file, ...tree.art.subtrees.map((s) => s.file)]) assert.ok(fs.statSync(new URL(`../src/renderer/assets/${file}`, import.meta.url)).size > 0, file);
  for (const icon of new Set(Object.values(tree.nodes).map((n) => n.icon))) {
    assert.ok(fs.statSync(new URL(`../src/renderer/assets/${icon}`, import.meta.url)).size > 0, icon);
  }
});

test('click-to-allocate finds a path, charges points and reports counts per tree without inventing a cap', () => {
  const start = [...graph.roots].find((r) => graph.adjacency.get(r).some((n) => !graph.roots.has(n) && !graph.nodes.get(n).free));
  const first = graph.adjacency.get(start).find((n) => !graph.roots.has(n) && !graph.nodes.get(n).free);
  let result = toggleNode(graph, emptyPlan(tree.patch), first);
  assert.equal(result.ok, true); assert.ok(allocatedSet(graph, result.plan).has(first)); assert.ok(spent(graph, result.plan) >= 1);
  const counts = spentByTree(graph, result.plan); assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), spent(graph, result.plan));
  const far = [...graph.nodes.keys()].find((h) => !allocatedSet(graph, result.plan).has(h));
  const next = toggleNode(graph, result.plan, far); assert.equal(next.ok, true, 'game files provide no caps, so valid paths must not be blocked');
});

test('refund cascades disconnected nodes back to the root and undo-compatible plan stays clean', () => {
  const root = [...graph.roots][0];
  const candidates = [...graph.nodes.values()].filter((n) => !n.atlasRoot);
  const target = candidates.find((n) => (pathTo(graph, emptyPlan(tree.patch), n.hash) || []).filter((h) => !graph.roots.has(h) && !graph.nodes.get(h).free).length >= 2);
  const allocated = toggleNode(graph, emptyPlan(tree.patch), target.hash); assert.equal(allocated.ok, true);
  const removed = toggleNode(graph, allocated.plan, allocated.path[1]); assert.equal(removed.ok, true); assert.equal(removed.action, 'refunded');
  assert.equal(allocatedSet(graph, removed.plan).has(target.hash), false); assert.ok(removed.removed.length >= 1);
  const dirty = cleanPlan(graph, { ...allocated.plan, nodes: [...allocated.plan.nodes, 999999999, root] });
  assert.equal(dirty.nodes.includes(999999999), false); assert.equal(dirty.nodes.includes(root), false);
});

test('bonus choice, node search and versioned share codes round-trip', () => {
  const choiceNode = Object.values(tree.nodes).find((n) => n.choices?.length);
  const allocatedChoice = toggleNode(graph, emptyPlan(tree.patch), choiceNode.hash); assert.equal(allocatedChoice.ok, true);
  let plan = setChoice(allocatedChoice.plan, choiceNode.hash, 1); assert.equal(plan.choices[choiceNode.hash], 1);
  const encoded = shareEncode(graph, plan); assert.match(encoded, /^NYXATLAS1\./); assert.deepEqual(shareDecode(graph, encoded).plan.choices, plan.choices);
  assert.equal(shareDecode(graph, 'garbage').ok, false);
  assert.ok(searchNodes(graph, 'Breach', 'Breach').length > 0);
  assert.ok(searchNodes(graph, 'increased Rarity', 'All').length > 0);
});

test('Atlas strategies persist independently in userData with validation and active selection', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-atlas-'));
  try {
    let state = store.read(dir); assert.equal(state.plans.length, 1); assert.equal(state.plans[0].name, 'My Atlas Plan');
    const plan = { ...state.plans[0], id: 'breach-test', name: 'Breach farming', description: 'Scarab strategy', farming: 'Breach', nodes: [Object.values(tree.nodes).find((n) => !n.atlasRoot).hash, 999999999, tree.roots[0]], choices: { [Object.values(tree.nodes).find((n) => n.choices).hash]: 1 }, setup: { master: 'Jado', waystoneTier: 15, waystoneCorrupted: true, tabletCount: 3, tabletMust: ['Unique Bosses'] }, share: { url: 'https://services.nyxih.com/s/ts_0123456789abcdef01234567', editToken: 'a'.repeat(64), updatedAt: '2026-12-29T00:00:00.000Z', useGggAccountName: true } };
    let saved = store.save(dir, plan); assert.equal(saved.ok, true); assert.equal(saved.plan.name, 'Breach farming'); assert.equal(saved.plan.nodes.length, 1); assert.equal(saved.plan.setup.master, 'Jado'); assert.equal(saved.plan.setup.tabletCount, 3);
    assert.equal(saved.plan.share.useGggAccountName, true, 'the chosen public creator name mode persists with the share');
    assert.equal(store.read(dir).plans.find((entry) => entry.id === 'breach-test').share.useGggAccountName, true);
    assert.equal(saved.state.activePlanId, 'breach-test');
    const dup = store.save(dir, { ...plan, id: 'breach-two', name: 'Breach experimental' }); assert.equal(dup.state.plans.length, 3);
    store.setActive(dir, 'atlas-default'); assert.equal(store.read(dir).activePlanId, 'atlas-default');
    const removed = store.remove(dir, 'breach-test'); assert.equal(removed.ok, true); assert.equal(removed.plans.some((p) => p.id === 'breach-test'), false);
    assert.ok(fs.existsSync(path.join(dir, 'atlas-plans.json')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the right-hand Atlas tree column is vertically aligned with the left-hand column', () => {
  const centres = Object.fromEntries(
    tree.art.subtrees.map((art) => [art.name, { x: art.x + art.w / 2, y: art.y + art.h / 2 }])
  );
  for (const [right, left] of [
    ['Abyss', 'Ritual'],
    ['Expedition', 'Delirium'],
    ['Incursion', 'Breach']
  ]) {
    assert.ok(Math.abs(centres[right].y - centres[left].y) < 1e-9, `${right} must line up with ${left}`);
    assert.ok(centres[right].x > 3000, `${right} must stay in the right-hand column`);
  }
  assert.deepEqual(
    tree.layout?.alignedSideTrees?.map(({ subtree, reference, dy }) => [subtree, reference, dy]),
    [
      ['Abyss', 'Ritual', -114],
      ['Expedition', 'Delirium', -258.5],
      ['Incursion', 'Breach', -131]
    ]
  );
  const bounds = {
    minX: Math.min(...graph.nodes.values().map((n) => n.x)),
    minY: Math.min(...graph.nodes.values().map((n) => n.y)),
    maxX: Math.max(...graph.nodes.values().map((n) => n.x)),
    maxY: Math.max(...graph.nodes.values().map((n) => n.y))
  };
  assert.deepEqual(tree.bounds, bounds, 'fit bounds must follow the aligned coordinates');
});

test('Atlas deletion adopts the returned strategy without saving the deleted plan back', () => {
  const js = fs.readFileSync(new URL('../src/renderer/js/atlas.js', import.meta.url), 'utf8');
  const start = js.indexOf('async function deletePlan()');
  const end = js.indexOf('function fitTree()', start);
  const block = js.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(block, /clearTimeout\(dirtyTimer\);\s*dirtyTimer = null;/);
  assert.match(block, /atlasDeletePlan\(current\.id\)/);
  assert.match(block, /adoptPlan\(next\)/);
  assert.match(block, /atlasSetActive\(current\.id\)/);
  assert.match(block, /atlasPublicPlanUnpublish/);
  assert.doesNotMatch(
    block,
    /await\s+selectPlan\(/,
    'selectPlan saves the old current plan first, which resurrected the deleted plan'
  );
});

test('Farming Plans is the window name and exposes the public browser and public share controls', () => {
  const html = fs.readFileSync(new URL('../src/renderer/atlas.html', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../src/renderer/js/atlas.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/atlas.css', import.meta.url), 'utf8');
  const windowSource = fs.readFileSync(new URL('../src/main/window.js', import.meta.url), 'utf8');
  assert.match(html, /<title>Nyxih — Farming Plans<\/title>/);
  assert.match(html, /<h1 id="atlas-heading">Farming Plans<\/h1>/);
  assert.match(html, /<strong id="atlas-tree-title">FARMING PLAN<\/strong>/);
  assert.match(html, /id="atlas-public-open"[^>]*>Public Plans<\/button>/);
  assert.match(html, /id="atlas-code-public"[^>]*>Share publicly<\/button>/);
  assert.match(html, /id="atlas-code-public-off"[^>]*>Remove from Public Plans<\/button>/);
  assert.match(html, /id="atlas-code-update-public"[^>]*>Update public listing<\/button>/);
  assert.match(html, /data-atlas-public-sort="new"[^>]*>New Plans<\/button>/);
  assert.match(html, /data-atlas-public-sort="liked"[^>]*>Most Liked<\/button>/);
  assert.doesNotMatch(html, /data-atlas-public-sort="(?:top|voted)"/);
  assert.match(html, /id="atlas-public-range"[^>]*aria-label="Liked time range"/);
  for (const [value, label] of [['all', 'All time in this league'], ['7', 'Last 7 days'], ['14', 'Last 14 days'], ['28', 'Last 28 days']]) {
    assert.match(html, new RegExp(`<option value="${value}">${label}<\\/option>`));
  }
  assert.match(html, /id="atlas-public-league"[^>]*aria-label="Filter public plans by league"/);
  assert.match(html, /id="atlas-league-select"[^>]*aria-label="League this Atlas plan is for"/);
  assert.match(html, /id="atlas-description-open"[^>]*>Add description<\/button>/);
  assert.match(html, /id="atlas-description-dialog"[\s\S]*?id="atlas-description-editor"[\s\S]*?maxlength="1200"/);
  assert.match(html, /id="atlas-share-league"/);
  assert.match(html, /id="atlas-public-search"[^>]*placeholder="Search plans or creators…"/);
  assert.match(html, /id="atlas-public-more"[^>]*>Load more plans<\/button>/);
  assert.match(js, /window\.nyxih\.atlasPublicPlans\(/);
  assert.match(js, /window\.nyxih\.atlasPublicPlanVote\(/);
  assert.match(js, /window\.nyxih\.atlasPublicPlanPublish\(/);
  assert.match(js, /window\.nyxih\.atlasPublicPlanUnpublish\(/);
  assert.match(js, /window\.nyxih\.atlasPublicPlanReport\(/);
  assert.match(html, /id="atlas-report-dialog"/);
  assert.match(html, /id="atlas-report-reason"[\s\S]*?<option value="rmt">RMT \/ real-money trading or advertising<\/option>/);
  assert.match(html, /id="atlas-report-note"[^>]*maxlength="500"/);
  assert.match(html, /id="atlas-report-login"[^>]*>Open Services login<\/button>/);
  assert.match(html, /id="atlas-code-login"[^>]*>Open Services login<\/button>/);
  for (const id of ['atlas-share-link-row', 'atlas-share-link', 'atlas-share-copy', 'atlas-share-description', 'atlas-share-identity', 'atlas-share-ggg-name', 'atlas-share-ggg-label']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /<input id="atlas-share-link" type="text" readonly spellcheck="false" aria-label="Private share link" \/>\s*<button[^>]*id="atlas-share-copy"[^>]*>Copy link<\/button>/);
  assert.match(html, /id="atlas-share-description"[^>]*maxlength="1200"/);
  assert.match(html, /Use my GGG account name/);
  assert.match(js, /window\.nyxih\.atlasPublicPlanReport\(\{ targetId: reportTargetId, reason, note:/);
  assert.match(js, /async function refreshShareEligibility\(\)/);
  assert.match(js, /shareEligibility\.gggLinked/);
  assert.match(js, /publicState\.gggLinked/);
  assert.match(js, /data-atlas-public-report=/);
  const preload = fs.readFileSync(new URL('../src/preload/preload.js', import.meta.url), 'utf8');
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  assert.match(preload, /atlasPublicPlanReport: \(payload\) => ipcRenderer\.invoke\('nyxih:atlas:public-report'/);
  assert.match(ipc, /ipcMain\.handle\('nyxih:atlas:public-report'/);
  assert.match(js, /Public sharing requires logging in with your GGG account through Services/);
  assert.match(js, /function currentSharePayload\(\)/);
  assert.match(js, /description: String\(current\.description \|\| ''\)\.slice\(0, 1200\)/);
  assert.match(js, /league: String\(current\.league \|\| ''\)\.slice\(0, 80\)/);
  assert.match(js, /async function syncSharePayloadNow\(\)/);
  assert.match(js, /function scheduleSharePayloadSync\(\)/);
  assert.match(js, /current character name:/);
  assert.match(js, /GGG account name:/);
  assert.match(js, /useGggAccountName: share\.useGggAccountName === true/);
  assert.match(js, /\$\('atlas-share-ggg-name'\)\.addEventListener\('change'/);
  assert.match(js, /\$\('atlas-share-description'\)\.addEventListener\('input'/);
  assert.match(js, /await publishCurrentPlan\(\{ quiet: true \}\)/);
  assert.match(css, /\.atlas-share-link-row \{ display: flex;/);
  const detailStart = js.indexOf('function publicDetailMarkup(');
  const detailBlock = js.slice(detailStart, js.indexOf('function renderPublicDetail(', detailStart));
  assert.match(detailBlock, /publicCopyFor\(item\.id\)/);
  assert.match(detailBlock, /data-atlas-public-update/);
  assert.match(detailBlock, /ownPublicOriginalFor\(item\.id\)/);
  assert.match(detailBlock, /data-atlas-public-update-own/);
  assert.match(detailBlock, /Update public listing/);
  assert.match(detailBlock, /data-atlas-public-like/);
  assert.doesNotMatch(detailBlock, /publicPlanNodeGroups|publicPlanFacts|atlas-public-guide|atlas-public-annotations|Farming set-up/i);
  assert.match(js, /function publicLeagueChoices\(\)/);
  assert.match(js, /window\.nyxih\.atlasLeagues\?\.\(\)/);
  assert.match(js, /data-atlas-public-update/);
  assert.match(js, /async function updatePublicCopy\(/);
  assert.match(js, /async function updateOwnPublicListing\(/);
  assert.match(js, /async function pushCurrentPublicListingUpdate\(/);
  assert.match(js, /const synced = await syncSharePayloadNow\(\);/);
  assert.match(js, /function publicCopyFor\(/);
  assert.match(js, /function ownPublicOriginalFor\(/);
  assert.match(css, /\.atlas-league-pick \{[^}]*\}/);
  assert.doesNotMatch(css, /\.atlas-league-pick \{[^}]*backdrop-filter/, 'the bottom picker must not create a fixed-menu containing block');
  assert.match(js, /publicSource: \{ id: item\.id, updatedAt/);
  assert.match(js, /private link only/i);
  assert.match(windowSource, /title: viewer \? 'Nyxih — Farming Plans Quick Viewer' : 'Nyxih — Farming Plans'/);
  assert.doesNotMatch(html, /Atlas Tree/);
  assert.doesNotMatch(js, /Nyxih — Atlas|Atlas Quick Viewer|'ATLAS TREE'/);
});

test('public Farming Plan helpers sort by likes and keep pure detail helpers', () => {
  const items = [
    { id: 'a', publishedAt: '2026-12-27T18:30:00.000Z', likes: 5, rangeLikes: 5 },
    { id: 'b', publishedAt: '2026-12-27T18:31:00.000Z', likes: 4, rangeLikes: 6 },
    { id: 'c', publishedAt: '2026-12-27T18:32:00.000Z', likes: 1, rangeLikes: 1 }
  ];
  assert.deepEqual(sortPublicPlans(items, 'new').map((x) => x.id), ['c', 'b', 'a']);
  assert.deepEqual(sortPublicPlans(items, 'liked').map((x) => x.id), ['b', 'a', 'c']);
  assert.deepEqual(sortPublicPlans(items, 'top').map((x) => x.id), ['b', 'a', 'c'], 'legacy UI sort names map to likes');
  assert.deepEqual(sortPublicPlans(items, 'voted').map((x) => x.id), ['b', 'a', 'c'], 'legacy UI sort names map to likes');
  assert.notEqual(sortPublicPlans(items, 'new'), items, 'sorting never mutates the loaded list');

  const facts = publicPlanFacts({ setup: { master: 'Jado', masterPassives: ['A', 'B'], waystoneTier: 15, waystoneCorrupted: true, waystoneMinMods: 3, waystoneRolls: ['Roll one', 'Roll two'], tablets: [{ type: 'Breach Tablet', must: ['Must one'], optional: ['Luxury one'] }, { type: 'Abyss Tablet', must: ['Must two'], optional: [] }] } });
  assert.deepEqual(facts.map((x) => x.label), ['Atlas Master', 'Master passives', 'Waystone tier', 'Minimum modifiers', 'Waystone modifiers', 'Tablet 1 type', 'Tablet 1 mandatory modifiers', 'Tablet 1 optional / extra modifiers', 'Tablet 2 type', 'Tablet 2 mandatory modifiers']);
  assert.equal(facts.find((x) => x.label === 'Waystone tier').value, 'Tier 15 · Corrupted');
  assert.equal(facts.find((x) => x.label === 'Waystone modifiers').value, 'Roll one\nRoll two');
  assert.equal(facts.find((x) => x.label === 'Tablet 1 mandatory modifiers').wide, true);
  const filterFacts = publicPlanFacts({ setup: { waystoneAvoid: ['Monsters are Armoured'], waystoneFilters: [{ key: 'map_packsize', min: 30, max: null }, { key: 'map_bonus', min: 100, max: 200 }] } });
  assert.deepEqual(filterFacts.map((x) => x.label), ['Waystone modifiers to avoid (NOT)', 'Endgame filters']);
  assert.equal(filterFacts[1].value, 'Waystone Packsize: 30–Any\nWaystone Drop Chance: 100–200');
  assert.deepEqual(publicPlanFacts({ setup: {} }), []);

  const normal = [...graph.nodes.values()].find((node) => !node.atlasRoot && !node.choices?.length);
  const choiceNode = [...graph.nodes.values()].find((node) => !node.atlasRoot && node.choices?.length);
  const groups = publicPlanNodeGroups({ nodes: [normal.hash, choiceNode.hash], choices: { [choiceNode.hash]: 1 } }, graph);
  const flat = groups.flatMap((group) => group.nodes);
  assert.equal(flat.length, 2);
  assert.equal(flat.find((node) => node.name === normal.name).choice, '');
  assert.equal(flat.find((node) => node.name === choiceNode.name).choice, choiceNode.choices[1].name);
});

test('tablet setup supports up to four separate tablets and migrates the old count-based plan shape', () => {
  const legacy = normalizeSetup({ master: 'Jado', tabletType: 'Breach Tablet', tabletCount: 3, tabletMust: ['Old must'], tabletOptional: ['Old option'] });
  assert.equal(legacy.master, 'Jado');
  assert.equal(legacy.tabletCount, undefined);
  assert.equal(legacy.tablets.length, 3);
  assert.equal(legacy.tablets[1].type, 'Breach Tablet');
  assert.deepEqual(legacy.tablets[2].must, ['Old must']);
  assert.deepEqual(legacy.tablets[2].optional, ['Old option']);
  assert.equal(legacy.tablets[2].must === legacy.tablets[1].must, false, 'legacy migration gives each tablet separate arrays');
  const multi = normalizeTablets({ tablets: Array.from({ length: 9 }, (_, i) => ({ type: `Tablet ${i + 1}`, must: [`M${i}`], optional: [] })) });
  assert.equal(multi.length, MAX_TABLETS);
  assert.equal(multi[3].type, 'Tablet 4');
  assert.equal(new Set(multi.map((entry) => entry.must)).size, 4);
  assert.deepEqual(normalizeTablets({}), []);
  assert.deepEqual(normalizeTablets({ tablets: [] }), []);
  assert.deepEqual(normalizeTablets({ tabletCount: 0 }), []);
  assert.equal(normalizeSetup({ guide: 'Line one\nLine two', tablets: [] }).guide, 'Line one\nLine two');
});

test('tree text annotations are sanitized and round-trip through setup persistence, duplication, plan codes and public details', () => {
  const normalized = normalizeAnnotations([
    { id: 'start', x: 123.46, y: -456.78, text: '  Start   here  ', color: 'blue', size: 23 },
    { id: 'start', x: 10, y: 20, text: 'Second', color: 'not-a-colour', size: 999 },
    { id: 'bad-coordinate', x: 'nope', y: 5, text: 'Dropped', color: 'red', size: 16 },
    { id: 'empty', x: 4, y: 8, text: '   ', color: 'green', size: 16 }
  ]);
  assert.equal(normalized.length, 2);
  assert.deepEqual(normalized[0], { id: 'start', x: 123.5, y: -456.8, text: 'Start here', color: 'blue', size: 23 });
  assert.equal(normalized[1].id, 'annotation-2', 'duplicate ids are replaced with deterministic unique ids');
  assert.equal(normalized[1].text, 'Second');
  assert.equal(normalized[1].color, 'gold');
  assert.equal(normalized[1].size, ANNOTATION_MAX_SIZE);
  assert.equal(normalizeAnnotations([{ text: 'Tiny', x: 1, y: 2, size: -100 }])[0].size, ANNOTATION_MIN_SIZE);
  assert.equal(normalizeAnnotations([{ text: 'Default', x: 1, y: 2 }])[0].size, ANNOTATION_DEFAULT_SIZE);
  assert.deepEqual(ANNOTATION_COLORS, ['gold', 'red', 'blue', 'green']);
  assert.deepEqual(normalizeSetup({ annotations: normalized }).annotations, normalized);
  const sharedPlan = { ...emptyPlan(tree.patch), setup: normalizeSetup({ annotations: normalized, guide: 'Why this order' }) };
  const encoded = shareEncode(graph, sharedPlan);
  assert.deepEqual(shareDecode(graph, encoded).plan.setup.annotations, normalized, 'plan codes carry annotations');
  assert.equal(shareDecode(graph, encoded).plan.setup.guide, 'Why this order');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-atlas-notes-'));
  try {
    const saved = store.save(dir, { ...sharedPlan, id: 'notes-plan', name: 'Annotated plan' });
    assert.equal(saved.ok, true);
    assert.deepEqual(store.read(dir).plans.find((plan) => plan.id === 'notes-plan').setup.annotations, normalized);
    store.save(dir, { ...saved.plan, id: 'notes-copy', name: 'Annotated copy' });
    assert.deepEqual(store.read(dir).plans.find((plan) => plan.id === 'notes-copy').setup.annotations, normalized, 'Duplicate keeps annotations');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const html = read('src/renderer/atlas.html');
  const js = read('src/renderer/js/atlas.js');
  for (const id of ['atlas-annotate', 'atlas-annotations', 'atlas-annotation-toolbar']) assert.match(html, new RegExp(`id="${id}"`));
  for (const color of ANNOTATION_COLORS) assert.match(html, new RegExp(`data-atlas-annotation-color="${color}"`));
  for (const step of ['-2', '2']) assert.match(html, new RegExp(`data-atlas-annotation-size="${step}"`));
  assert.match(html, /data-atlas-annotation-delete/);
  assert.match(js, /function addAnnotationAt\(clientX, clientY\)/);
  assert.match(js, /function updateSelectedAnnotation\(patch\)/);
  assert.match(js, /setupOf\(\)\.annotations/);
  assert.doesNotMatch(js, /normalizeSetup\(\{ annotations: plan\.setup\?\.annotations \}\)\.annotations/, 'public previews no longer render annotation text');
  assert.match(js, /function renderAnnotations\(\)/);
  const css = read('src/renderer/styles/atlas.css');
  assert.match(css, /\.atlas-stage\.is-annotating #atlas-canvas \{ cursor: text; \}/);
  assert.match(css, /\.atlas-annotation-toolbar\[hidden\] \{ display: none; \}/);
});

test('Waystone picker contains only current live modifiers with value/signed semantics; Endgame Filters and NOT are query-aware', () => {
  const aff = read('src/renderer/js/regex-affixes-poe2.js');
  const mapping = read('src/renderer/js/atlas-modifier-trade.js');
  assert.match(aff, /34 current Waystone explicit modifiers and 97 current Tablet modifiers/);
  assert.equal(Object.keys(MODIFIER_TRADE_STATS.waystone).length, 34);
  assert.equal(Object.keys(MODIFIER_TRADE_STATS.tablet).length, 97);
  assert.equal(MODIFIER_TRADE_STATS.waystone['#% increased Pack Size'], undefined);
  assert.equal(MODIFIER_TRADE_STATS.waystone['Abysses lead to an Abyssal Boss'], undefined);
  assert.match(mapping, /"Monsters are Armoured": \{\s*"id": "explicit\.stat_2539290279",\s*"value": false/);
  const presence = atlasBuildMods('waystone', ['Monsters are Armoured'])[0];
  assert.equal(presence.tradeValue, false);
  assert.equal(atlasBuildMods('waystone', ['-#% maximum Player Resistances'])[0].tradeNegative, true);
  assert.equal(atlasBuildMods('waystone', ['Players have #% less Recovery Rate of Life and Energy Shield'])[0].statId, 'explicit.stat_4181072906');
  const explicitNumeric = atlasBuildMods('waystone', ['#% increased Monster Damage'])[0];
  assert.equal(explicitNumeric.statId, 'explicit.stat_1890519597');
  assert.equal(explicitNumeric.tradeValue, true);
  assert.equal(atlasBuildMods('tablet', ['Areas with Map Powerful Map Bosses contain an additional Shrine'])[0].statId, 'explicit.stat_3042527515');
  const filters = [{ key: 'map_packsize', min: 30, max: 100 }, { key: 'map_iir', min: 50, max: null }];
  const query = buildAtlasGroupQuery('waystone', [explicitNumeric, presence], { waystoneTier: 16, waystoneFilters: filters, waystoneCorrupted: true });
  assert.equal(query.filters.type_filters.filters.category.option, 'map.waystone');
  assert.deepEqual(query.stats[0].filters, [
    { id: 'explicit.stat_1890519597', disabled: false, hide: false, value: { min: 1 } },
    { id: 'explicit.stat_2539290279', disabled: false, hide: false }
  ]);
  assert.deepEqual(query.filters.map_filters.filters, { map_tier: { min: 16, max: 16 }, map_packsize: { min: 30, max: 100 }, map_iir: { min: 50 } });
  assert.deepEqual(query.filters.misc_filters.filters.corrupted, { option: 'true' });
  const negativeQuery = buildAtlasGroupQuery('waystone', [atlasBuildMods('waystone', ['-#% maximum Player Resistances'])[0]], { waystoneTier: 16 });
  assert.deepEqual(negativeQuery.stats[0].filters, [{ id: 'explicit.stat_3376488707', disabled: false, hide: false, value: { max: -1 } }]);
  const avoid = atlasBuildMods('waystone', ['Monsters are Armoured', 'Area has patches of Shocked Ground']);
  const notQuery = buildAtlasGroupQuery('waystone', [explicitNumeric], { waystoneTier: 15, avoidMods: avoid });
  assert.deepEqual(notQuery.stats[1], { type: 'not', disabled: false, filters: [
    { id: 'explicit.stat_2539290279', disabled: false, hide: false },
    { id: 'explicit.stat_3477720557', disabled: false, hide: false }
  ] });
  const endgameOnly = buildAtlasGroupQuery('waystone', [], { waystoneTier: 15, waystoneFilters: [{ key: 'map_bonus', min: 100, max: null }] });
  assert.deepEqual(endgameOnly.stats, [{ type: 'and', filters: [] }]);
  assert.deepEqual(endgameOnly.filters.map_filters.filters, { map_tier: { min: 15, max: 15 }, map_bonus: { min: 100 } });
  assert.equal(buildAtlasGroupQuery('waystone', [explicitNumeric], { waystoneFilters: [{ key: 'map_bonus', min: null, max: null }] }).filters.map_filters, undefined);
  assert.equal(buildAtlasGroupQuery('waystone', [{ text: 'custom', statId: '', tradeValue: false }]), null);
  assert.equal(WAYSTONE_ENDGAME_FILTERS.length, 6);
  assert.equal(WAYSTONE_ENDGAME_FILTERS.map((entry) => entry.key).join(','), 'map_packsize,map_magic_monsters,map_iir,map_rare_monsters,map_revives,map_bonus');
  assert.equal(waystoneFilterIsActive({ key: 'map_iir', min: null, max: null }), false);
  assert.deepEqual(normalizeWaystoneFilters([{ key: 'map_packsize', min: '30', max: '' }, { key: 'invalid', min: 1 }, { key: 'map_packsize', min: 5 }]), [{ key: 'map_packsize', min: 30, max: null }]);
  assert.deepEqual(normalizeSetup({ waystoneFilters: [{ key: 'map_bonus', min: 50, max: 200 }], waystoneAvoid: ['Monsters are Armoured'] }).waystoneFilters, [{ key: 'map_bonus', min: 50, max: 200 }]);
  assert.equal(buildAtlasGroupQuery('tablet', [explicitNumeric]).filters.type_filters.filters.category.option, 'map.tablet');

  const officialCache = path.join(process.cwd(), '.smoke', 'cache', 'trade-stats-poe2.json');
  if (fs.existsSync(officialCache)) {
    const cached = JSON.parse(fs.readFileSync(officialCache, 'utf8'));
    const official = new Map();
    for (const group of cached.groups) for (const entry of group.entries || []) if (!official.has(entry.id)) official.set(entry.id, entry.text);
    for (const kind of ['waystone', 'tablet']) {
      for (const entry of Object.values(MODIFIER_TRADE_STATS[kind])) {
        if (entry.unsupported) continue;
        assert.equal(typeof entry.id, 'string');
        assert.equal(official.has(entry.id), true, `${kind}: ${entry.id} must exist in the current official table`);
        assert.equal(typeof entry.value, 'boolean');
        if (kind === 'waystone') {
          assert.equal(String(official.get(entry.id)).includes('#'), entry.value, `${kind}: ${entry.id} value/presence flag must match its official text`);
        }
      }
    }
  }
});

test('publication state persists beside the creator edit key without changing private sharing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-atlas-public-'));
  try {
    const state = store.read(dir);
    const saved = store.save(dir, {
      ...state.plans[0],
      share: { url: 'https://services.nyxih.com/s/ts_000000000000000000000001', editToken: 'a'.repeat(64), updatedAt: '2026-12-28T12:00:00.000Z', publicAt: '2026-12-28T12:05:00.000Z', authorName: 'Alice' }
    });
    assert.equal(saved.ok, true);
    assert.equal(saved.plan.share.publicAt, '2026-12-28T12:05:00.000Z');
    assert.equal(saved.plan.share.authorName, 'Alice');
    assert.equal(store.read(dir).plans.find((plan) => plan.id === saved.plan.id).share.editToken, 'a'.repeat(64));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Atlas search includes every multi-choice option name and stat and can surface hidden-node unlock text', () => {
  assert.ok(searchNodes(graph, 'Renowned Weapons').some((node) => node.name === 'Legendary Duels'));
  assert.ok(searchNodes(graph, 'Unique Jewellery').some((node) => node.name === 'Legendary Duels'));
  assert.ok(searchNodes(graph, 'equipped Unique Armour').some((node) => node.name === 'Legendary Duels'));
  const hits = searchNodeHits(graph.nodes.get(64253), 'Renowned Weapons');
  assert.ok(hits.some((hit) => hit.kind === 'option' && hit.text === 'Renowned Weapons'));
  assert.ok(searchNodeHits(graph.nodes.get(64253), 'Unique Weapons').some((hit) => hit.kind === 'optionStat' && hit.option === 'Renowned Weapons'));
  const hidden = { name: 'Hidden Trial', stats: [], choices: [], hidden: true, unlockRequirement: 'Complete the Western Gateway' };
  const hiddenGraph = { nodes: new Map([[1, hidden]]) };
  assert.equal(searchNodes(hiddenGraph, 'Western Gateway')[0], hidden);
  assert.ok(searchNodeHits(hidden, 'Western Gateway').some((hit) => hit.kind === 'unlock' && hit.text === 'Complete the Western Gateway'));
});

test('all tablet catalog modifiers have a prefix or suffix type from live trade tiers', () => {
  const tokens = POE2_AFFIXES.find((entry) => entry.name === 'tablet').tokens;
  assert.equal(tokens.length, 97);
  assert.ok(tokens.every((token) => token.affix === 'prefix' || token.affix === 'suffix'));
  assert.equal(tokens.filter((token) => token.affix === 'prefix').length, 13);
  assert.equal(tokens.filter((token) => token.affix === 'suffix').length, 84);
  assert.equal(tabletAffixOf('#% increased Quantity of Waystones found in Map'), 'suffix');
  assert.equal(tabletAffixOf('Monsters have #% increased Effectiveness'), 'prefix');
  assert.equal(tabletAffixOf('#% increased Rarity of Items found in Map'), 'prefix');
  assert.equal(tabletAffixOf('Map has # additional random Modifier'), 'suffix');
  assert.equal(tabletAffixOf('Map has #% increased number of Rare Monsters'), 'prefix');
  assert.equal(tabletAffixOf('Map has #% increased Monster Rarity'), 'prefix');
});

test('rare tablet prefix/suffix budgets gate mandatory picks and optional eligibility', () => {
  const screenshotTablet = {
    type: 'Irradiated Tablet',
    must: [
      '#% increased Quantity of Waystones found in Map',
      'Monsters have #% increased Effectiveness',
      '#% increased Rarity of Items found in Map'
    ],
    optional: [
      'Map has # additional random Modifier',
      'Map has #% increased number of Rare Monsters',
      'Map has #% increased Monster Rarity'
    ]
  };
  assert.deepEqual(tabletAffixSlots(screenshotTablet).prefix, { used: 2, max: 2, free: 0 });
  assert.deepEqual(tabletAffixSlots(screenshotTablet).suffix, { used: 1, max: 2, free: 1 });
  assert.deepEqual(tabletAvailableAffixes(screenshotTablet), ['suffix'], 'only suffix choices remain when both prefixes are filled');
  assert.deepEqual(tabletEligibleOptional(screenshotTablet), ['Map has # additional random Modifier'], 'optional prefix entries are not searched when prefixes are full');
  assert.equal(tabletAffixCanBeAdded(screenshotTablet, 'tabletMust', 'Map has #% increased Monster Rarity'), false);
  assert.equal(tabletAffixCanBeAdded(screenshotTablet, 'tabletMust', 'Map has # additional random Modifier'), true);
  assert.equal(tabletAffixCanBeAdded(screenshotTablet, 'tabletOptional', 'Map has #% increased Monster Rarity'), false);
  assert.equal(tabletAffixCanBeAdded(screenshotTablet, 'tabletOptional', 'Custom unclassified text'), true, 'custom text checks only the total free-slot count');
  const filled = { ...screenshotTablet, must: [...screenshotTablet.must, 'Map has # additional random Modifier'] };
  assert.deepEqual(tabletAvailableAffixes(filled), []);
  assert.deepEqual(tabletEligibleOptional(filled), []);
  assert.equal(tabletAffixCanBeAdded(filled, 'tabletMust', '#% increased Experience gain in Map'), false);
  assert.deepEqual(tabletAvailableAffixes({}), ['prefix', 'suffix']);
});

test('tablet regex requires every mandatory modifier and makes eligible optional modifiers any-one-matches', () => {
  const mandatory = [
    'Monsters have #% increased Effectiveness',
    '#% increased Quantity of Waystones found in Map'
  ];
  const optional = [
    'Map has # additional random Modifier',
    'Map has #% increased Monster Rarity'
  ];
  const regex = buildTabletFarmingRegex({ must: mandatory, optional });
  assert.equal(regex, '"effectiven" "nes f" "(rando|d monster r)"');
  const terms = [...regex.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]);
  const hit = (line) => terms.every((term) => new RegExp(term, 'i').test(line));
  assert.equal(hit('Monsters have 25% increased Effectiveness'), false, 'mandatory modifiers cannot be omitted');
  assert.equal(hit('25% increased Quantity of Waystones found in Map'), false);
  assert.equal(hit('Monsters have 25% increased Effectiveness\n25% increased Quantity of Waystones found in Map'), false, 'one eligible optional alternative is still required');
  assert.equal(hit('Monsters have 25% increased Effectiveness\n25% increased Quantity of Waystones found in Map\nMap has 1 additional random Modifier'), true);
  assert.equal(hit('Monsters have 25% increased Effectiveness\n25% increased Quantity of Waystones found in Map\nMap has 35% increased Monster Rarity'), true);
  const invalidOptional = 'Map has #% increased number of Rare Monsters';
  assert.equal(buildTabletFarmingRegex({ must: screenshotMandatory(), optional: [invalidOptional] }), '"nes f" "effectiven" "rity of items f"');
});

function screenshotMandatory() {
  return [
    '#% increased Quantity of Waystones found in Map',
    'Monsters have #% increased Effectiveness',
    '#% increased Rarity of Items found in Map'
  ];
}

test('tablet Trade query ANDs mandatory modifiers and ORs eligible optional modifiers in one count group', () => {
  const mandatory = atlasBuildMods('tablet', [
    'Monsters have #% increased Effectiveness',
    '#% increased Rarity of Items found in Map'
  ]);
  const optional = atlasBuildMods('tablet', [
    'Map has # additional random Modifier',
    'Map has #% increased Monster Rarity'
  ]);
  const query = buildAtlasGroupQuery('tablet', mandatory, { optionalMods: optional });
  assert.equal(query.stats.length, 2);
  assert.equal(query.stats[0].type, 'and');
  assert.deepEqual(query.stats[0].filters.map((entry) => entry.id), ['explicit.stat_2065500219', 'explicit.stat_2306002879']);
  assert.equal(query.stats[1].type, 'count');
  assert.deepEqual(query.stats[1].value, { min: 1 });
  assert.deepEqual(query.stats[1].filters.map((entry) => entry.id), ['explicit.stat_588512487', 'explicit.stat_4142653832']);
  const requiredOnly = buildAtlasGroupQuery('tablet', mandatory);
  assert.equal(requiredOnly.stats.length, 1);
  assert.equal(buildAtlasGroupQuery('tablet', [], { optionalMods: optional }).stats[1].type, 'count');
  assert.equal(buildAtlasGroupQuery('tablet', mandatory, { optionalMods: mandatory }).stats.length, 1, 'optional duplicates of mandatory rows are ignored');
});

test('Farming Plans UI names Optional / extra and renders typed badges, mandatory slot counts and budget-aware pickers', () => {
  const html = read('src/renderer/atlas.html');
  const js = read('src/renderer/js/atlas.js');
  assert.match(html, /Optional \/ extra/);
  assert.doesNotMatch(html, /luxury/i);
  assert.match(html, /id="atlas-tablet-affix-counts"/);
  assert.match(js, /atlas-affix-count is-prefix/);
  assert.match(js, /atlas-affix-badge is-\$\{affix\}/);
  assert.match(js, /row\.affix/);
  const atlasCss = read('src/renderer/styles/atlas.css');
  const badgeRule = atlasCss.match(/\.atlas-affix-badge\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(badgeRule, /border:\s*0/, 'Atlas affix markers are simple letters, not bordered badges');
  assert.match(badgeRule, /background:\s*none/);
  assert.match(atlasCss, /\.atlas-affix-badge\.is-prefix\s*\{[^}]*var\(--poe-mod-prefix-matte\)/);
  assert.match(atlasCss, /\.atlas-affix-badge\.is-suffix\s*\{[^}]*var\(--poe-mod-suffix-matte\)/);
  assert.match(read('src/renderer/styles/tokens.css'), /--poe-mod-prefix-matte:\s*color-mix\(in srgb, var\(--poe-mod-prefix\) 62%, var\(--muted\)\)/);
  assert.match(read('src/renderer/styles/tokens.css'), /--poe-mod-suffix-matte:\s*color-mix\(in srgb, var\(--poe-mod-suffix\) 62%, var\(--muted\)\)/);
  assert.match(js, /tabletAvailableAffixes\(active\)/);
  assert.match(js, /tabletAffixCanBeAdded\(tablet, field, token\.text\)/);
  assert.match(js, /buildTabletFarmingRegex\(activeTablet\(\)/);
  assert.match(js, /optionalMods: optional/);
  assert.doesNotMatch(read('src/renderer/js/atlas-public-core.js'), /luxury/i);
});

test('Trade is raised above Farming Plans through the full initial render window', () => {
  const main = read('src/main/main.js');
  assert.match(main, /function raiseTradeAboveNyxihPanels\(\)/);
  assert.match(main, /const blockers = \[buildsWindow, atlasWindow\]\.filter/);
  assert.match(main, /raiseTradeAboveNyxihPanels\.timers = \[180, 550, 1100\]\.map/);
  assert.match(main, /win\.setAlwaysOnTop\(true, 'screen-saver'\)/);
  assert.match(main, /win\.moveTop\(\)/);
  assert.match(main, /\}, 2200\)\);/);
});

test('PoE 2 choice-option icons come from the client variant tables and allocated nodes draw the chosen option', () => {
  const manifest = JSON.parse(read('data/poe2/atlas/choice-variants.json'));
  const nodesWithChoices = Object.values(tree.nodes).filter((node) => node.choices?.length);
  assert.equal(Object.keys(manifest.nodes).length, 48);
  assert.equal(nodesWithChoices.length, 48);
  for (const node of nodesWithChoices) {
    const entry = manifest.nodes[node.id];
    assert.ok(entry, `${node.name} choice manifest`);
    assert.ok(entry.variantType.id && typeof entry.variantType.id === 'string', `${node.name} variant type`);
    assert.equal(entry.variantType.row >= 0, true);
    assert.equal(entry.choices.length, node.choices.length);
    assert.deepEqual(node.choices.map((choice) => choice.variantId), entry.choices.map((choice) => choice.variantId));
    assert.deepEqual(node.choices.map((choice) => choice.icon), entry.choices.map((choice) => choice.icon));
    for (const option of node.choices) assert.ok(fs.statSync(new URL(`../src/renderer/assets/${option.icon}`, import.meta.url)).size > 0, option.icon);
  }
  assert.equal(manifest.nodes['46509'], undefined, 'Eons of Escalation is not a choice node');
  assert.equal(new Set(nodesWithChoices.flatMap((node) => node.choices.map((choice) => choice.icon))).size, 38);
  const js = read('src/renderer/js/atlas.js');
  assert.match(js, /const chosenOption = on && Number\.isInteger\(chosen\) \? n\.choices\?\.\[chosen\] : null;/);
  assert.match(js, /chosenOption\?\.icon \? nodeIcon\(\{ icon: chosenOption\.icon \}\) : nodeIcon\(n\)/);
  assert.match(read('scripts/build-atlas-dataset.mjs'), /const variantChoices = variantChoicesFor\(gameId\)/);
  assert.match(read('scripts/build-atlas-dataset.mjs'), /choiceNodes !== 48 \|\| optionCount !== 155/);
  assert.match(read('scripts/import-poe2-atlas-choices.mjs'), /PassiveSkillVariants/);
});
