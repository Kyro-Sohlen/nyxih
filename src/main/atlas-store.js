'use strict';
// Local-only Atlas strategy storage. Atlas plans are deliberately separate from
// character builds (GGG's .build format carries no Atlas allocations).
const fs = require('node:fs');
const path = require('node:path');
const poe2Tree = require('../../data/poe2/atlas/tree.json');
const poe1Tree = require('../../data/poe1/atlas/normalized.json');
const masters = require('../../data/poe2/atlas/masters.json');
const trees = { poe1: poe1Tree, poe2: poe2Tree };
const mastersByGame = { poe1: null, poe2: masters };
const tree = poe2Tree;
const MAX_PLANS = 200;
const GAMES = ['poe1', 'poe2'];
const VALID_BY_GAME = Object.fromEntries(GAMES.map((game) => [game, new Set(Object.keys(trees[game].nodes).map(Number))]));
const ROOTS_BY_GAME = Object.fromEntries(GAMES.map((game) => [game, new Set(trees[game].roots.map(Number))]));

function normalizeGame(value, fallback = 'poe2') {
  return value === 'poe1' || value === 'poe2' ? value : fallback;
}
function normalizeLeague(value) {
  return String(value || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
}
function normalizePublicSource(value) {
  if (!value || typeof value !== 'object') return null;
  const id = String(value.id || '');
  if (!/^ts_[a-f0-9]{24}$/.test(id)) return null;
  return {
    id,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt.slice(0, 40) : '',
    copiedAt: typeof value.copiedAt === 'string' ? value.copiedAt.slice(0, 40) : ''
  };
}
function gameForPatch(patch, fallback = 'poe2') {
  const value = String(patch || '');
  return GAMES.find((game) => String(trees[game].patch || '') === value) || fallback;
}
function planGame(raw, existing = null) {
  if (raw?.game === 'poe1' || raw?.game === 'poe2') return raw.game;
  if (existing?.game === 'poe1' || existing?.game === 'poe2') return existing.game;
  return gameForPatch(raw?.patch, 'poe2');
}
function treeFor(game) {
  return trees[normalizeGame(game)];
}
function mastersFor(game) {
  return mastersByGame[normalizeGame(game)] || null;
}

function defaultPlan(game = 'poe2', now = new Date().toISOString()) {
  game = normalizeGame(game);
  return {
    schema: 1, game, patch: trees[game].patch,
    id: game === 'poe1' ? 'atlas-default-poe1' : 'atlas-default', name: 'My Atlas Plan', description: '', league: '', farming: 'General mapping', nodes: [], choices: {}, setup: {}, createdAt: now, updatedAt: now
  };
}
function normalizePlan(raw, existing = null) {
  if (!raw || typeof raw !== 'object') return null;
  const now = new Date().toISOString();
  const game = existing?.game === 'poe1' || existing?.game === 'poe2' ? existing.game : planGame(raw, existing);
  const currentTree = trees[game], valid = VALID_BY_GAME[game], roots = ROOTS_BY_GAME[game];
  const nodes = [...new Set((Array.isArray(raw.nodes) ? raw.nodes : []).map(Number).filter((n) => valid.has(n) && !roots.has(n)))].slice(0, 1000);
  const choices = {};
  if (raw.choices && typeof raw.choices === 'object') for (const [key, value] of Object.entries(raw.choices).slice(0, 1000)) {
    const hash = Number(key);
    if (valid.has(hash) && Number.isInteger(value) && value >= 0 && value < 30) choices[hash] = value;
  }
  const id = String(raw.id || '').slice(0, 90) || `atlas-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    schema: 1, game, patch: currentTree.patch, id,
    name: String(raw.name || 'Untitled strategy').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 70) || 'Untitled strategy',
    description: String(raw.description || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, 1200),
    league: normalizeLeague(raw.league),
    farming: String(raw.farming || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40),
    nodes, choices, setup: raw.setup && typeof raw.setup === 'object' ? raw.setup : {},
    ...(normalizePublicSource(raw.publicSource) ? { publicSource: normalizePublicSource(raw.publicSource) } : {}),
    ...(raw.share && typeof raw.share === 'object' && typeof raw.share.url === 'string' ? { share: { url: raw.share.url.slice(0, 500), editToken: /^[a-f0-9]{64}$/.test(String(raw.share.editToken || '')) ? raw.share.editToken : '', updatedAt: String(raw.share.updatedAt || '').slice(0, 40), ...(raw.share.publicAt ? { publicAt: String(raw.share.publicAt).slice(0, 40) } : {}), ...(raw.share.authorName ? { authorName: String(raw.share.authorName).slice(0, 80) } : {}), ...(raw.share.useGggAccountName === true ? { useGggAccountName: true } : {}) } } : {}),
    createdAt: existing?.createdAt || (typeof raw.createdAt === 'string' ? raw.createdAt : now), updatedAt: now
  };
}
function ensureActiveIds(state) {
  const activePlanIds = state.activePlanIds && typeof state.activePlanIds === 'object' && !Array.isArray(state.activePlanIds) ? { ...state.activePlanIds } : {};
  const active = state.plans.find((plan) => plan.id === state.activePlanId);
  if (active) activePlanIds[active.game] = active.id;
  for (const game of GAMES) {
    const plans = state.plans.filter((plan) => plan.game === game);
    if (!plans.length) continue;
    if (!plans.some((plan) => plan.id === activePlanIds[game])) activePlanIds[game] = plans[0].id;
  }
  if (!state.plans.some((plan) => plan.id === state.activePlanId)) {
    state.activePlanId = activePlanIds.poe2 || state.plans[0].id;
    const selected = state.plans.find((plan) => plan.id === state.activePlanId);
    if (selected) activePlanIds[selected.game] = selected.id;
  }
  state.activePlanIds = activePlanIds;
  state.version = 2;
  return state;
}
function read(userData) {
  const file = path.join(userData, 'atlas-plans.json');
  let state;
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { state = null; }
  if (!state || !Array.isArray(state.plans) || !state.plans.length) state = { version: 2, activePlanId: 'atlas-default', activePlanIds: { poe2: 'atlas-default' }, plans: [defaultPlan()] };
  state.plans = state.plans.slice(0, MAX_PLANS).map((plan) => normalizePlan(plan)).filter(Boolean);
  if (!state.plans.length) state.plans = [defaultPlan()];
  return ensureActiveIds(state);
}
function write(userData, state) {
  fs.mkdirSync(userData, { recursive: true });
  const file = path.join(userData, 'atlas-plans.json'), tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
  return state;
}
function save(userData, raw) {
  const state = read(userData), index = state.plans.findIndex((plan) => plan.id === raw?.id);
  if (index < 0 && state.plans.length >= MAX_PLANS) return { ok: false, reason: 'Atlas strategy limit reached.' };
  if (String(raw?.name || '').trim().length > 70 || String(raw?.description || '').length > 1200 || String(raw?.farming || '').length > 40 || String(raw?.league || '').length > 80) return { ok: false, reason: 'Atlas strategy text is too long.' };
  const plan = normalizePlan(raw, index >= 0 ? state.plans[index] : null); if (!plan) return { ok: false, reason: 'Invalid Atlas strategy.' };
  if (index >= 0) state.plans[index] = plan; else state.plans.push(plan);
  state.activePlanId = plan.id;
  state.activePlanIds = { ...(state.activePlanIds || {}), [plan.game]: plan.id };
  state.version = 2;
  write(userData, state);
  return { ok: true, plan, state };
}
function remove(userData, id) {
  const state = read(userData), target = state.plans.find((plan) => plan.id === id);
  if (!target) return { ok: false, reason: 'Atlas strategy not found.' };
  const sameGame = state.plans.filter((plan) => plan.game === target.game);
  if (sameGame.length <= 1) return { ok: false, reason: 'Keep at least one Atlas strategy.' };
  const next = state.plans.filter((plan) => plan.id !== id);
  const replacement = next.find((plan) => plan.game === target.game);
  state.plans = next;
  if (state.activePlanIds[target.game] === id) state.activePlanIds[target.game] = replacement?.id || '';
  if (state.activePlanId === id) state.activePlanId = replacement?.id || state.plans[0].id;
  write(userData, state);
  return { ok: true, ...state };
}
function setActive(userData, id) {
  const state = read(userData);
  const target = state.plans.find((plan) => plan.id === id);
  if (target) {
    state.activePlanId = id;
    state.activePlanIds[target.game] = id;
    write(userData, state);
  }
  return { ok: true, ...state };
}
/** Create the first plan for a game on demand, preserving every other game's plans. */
function ensure(userData, game) {
  const normalized = normalizeGame(game);
  const state = read(userData);
  if (!state.plans.some((plan) => plan.game === normalized)) {
    const plan = defaultPlan(normalized);
    state.plans.push(plan);
    state.activePlanId = plan.id;
    state.activePlanIds = { ...(state.activePlanIds || {}), [normalized]: plan.id };
    state.version = 2;
    write(userData, state);
  }
  return ensureActiveIds(state);
}

module.exports = {
  tree, masters, trees, mastersByGame, treeFor, mastersFor, gameForPatch,
  defaultPlan, normalizePlan, read, save, remove, setActive, ensure
};
