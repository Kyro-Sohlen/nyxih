'use strict';
// Local-only Atlas strategy storage. Atlas plans are deliberately separate from
// character builds (GGG's .build format carries no Atlas allocations).
const fs = require('node:fs');
const path = require('node:path');
const tree = require('../../data/poe2/atlas/tree.json');
const masters = require('../../data/poe2/atlas/masters.json');
const VALID = new Set(Object.keys(tree.nodes).map(Number));
const MAX_PLANS = 200;

function defaultPlan(now = new Date().toISOString()) {
  return { schema: 1, patch: tree.patch, id: 'atlas-default', name: 'My Atlas Plan', description: '', farming: 'General mapping', nodes: [], choices: {}, setup: {}, createdAt: now, updatedAt: now };
}
function normalizePlan(raw, existing = null) {
  if (!raw || typeof raw !== 'object') return null;
  const now = new Date().toISOString();
  const nodes = [...new Set((Array.isArray(raw.nodes) ? raw.nodes : []).map(Number).filter((n) => VALID.has(n) && !tree.roots.includes(n)))].slice(0, 1000);
  const choices = {};
  if (raw.choices && typeof raw.choices === 'object') for (const [key, value] of Object.entries(raw.choices).slice(0, 1000)) {
    const hash = Number(key);
    if (VALID.has(hash) && Number.isInteger(value) && value >= 0 && value < 30) choices[hash] = value;
  }
  const id = String(raw.id || '').slice(0, 90) || `atlas-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    schema: 1, patch: tree.patch, id,
    name: String(raw.name || 'Untitled strategy').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 70) || 'Untitled strategy',
    description: String(raw.description || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, 400),
    farming: String(raw.farming || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40),
    nodes, choices, setup: raw.setup && typeof raw.setup === 'object' ? raw.setup : {},
    ...(raw.share && typeof raw.share === 'object' && typeof raw.share.url === 'string' ? { share: { url: raw.share.url.slice(0, 500), editToken: /^[a-f0-9]{64}$/.test(String(raw.share.editToken || '')) ? raw.share.editToken : '', updatedAt: String(raw.share.updatedAt || '').slice(0, 40), ...(raw.share.publicAt ? { publicAt: String(raw.share.publicAt).slice(0, 40) } : {}), ...(raw.share.authorName ? { authorName: String(raw.share.authorName).slice(0, 80) } : {}), ...(raw.share.useGggAccountName === true ? { useGggAccountName: true } : {}) } } : {}),
    createdAt: existing?.createdAt || (typeof raw.createdAt === 'string' ? raw.createdAt : now), updatedAt: now
  };
}
function read(userData) {
  const file = path.join(userData, 'atlas-plans.json');
  let state;
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { state = null; }
  if (!state || !Array.isArray(state.plans) || !state.plans.length) state = { version: 1, activePlanId: 'atlas-default', plans: [defaultPlan()] };
  state.plans = state.plans.slice(0, MAX_PLANS).map((p) => normalizePlan(p)).filter(Boolean);
  if (!state.plans.length) state.plans = [defaultPlan()];
  if (!state.plans.some((p) => p.id === state.activePlanId)) state.activePlanId = state.plans[0].id;
  return state;
}
function write(userData, state) {
  fs.mkdirSync(userData, { recursive: true });
  const file = path.join(userData, 'atlas-plans.json'), tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
  return state;
}
function save(userData, raw) {
  const state = read(userData), index = state.plans.findIndex((p) => p.id === raw?.id);
  if (index < 0 && state.plans.length >= MAX_PLANS) return { ok: false, reason: 'Atlas strategy limit reached.' };
  if (String(raw?.name || '').trim().length > 70 || String(raw?.description || '').length > 400 || String(raw?.farming || '').length > 40) return { ok: false, reason: 'Atlas strategy text is too long.' };
  const plan = normalizePlan(raw, index >= 0 ? state.plans[index] : null); if (!plan) return { ok: false, reason: 'Invalid Atlas strategy.' };
  if (index >= 0) state.plans[index] = plan; else state.plans.push(plan);
  state.activePlanId = plan.id; write(userData, state);
  return { ok: true, plan, state };
}
function remove(userData, id) {
  const state = read(userData); if (state.plans.length <= 1) return { ok: false, reason: 'Keep at least one Atlas strategy.' };
  const next = state.plans.filter((p) => p.id !== id); if (next.length === state.plans.length) return { ok: false, reason: 'Atlas strategy not found.' };
  state.plans = next; if (!next.some((p) => p.id === state.activePlanId)) state.activePlanId = next[0].id;
  write(userData, state); return { ok: true, ...state };
}
function setActive(userData, id) { const state = read(userData); if (state.plans.some((p) => p.id === id)) { state.activePlanId = id; write(userData, state); } return { ok: true, ...state }; }
module.exports = { tree, masters, defaultPlan, normalizePlan, read, save, remove, setActive };
