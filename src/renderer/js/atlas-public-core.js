// Pure helpers for the public Farming Plans browser. Everything here works on
// untrusted snapshot JSON and returns plain text for the renderer to escape.
import { normalizeTablets, tabletIsConfigured, normalizeWaystoneFilters, waystoneFilterIsActive, WAYSTONE_ENDGAME_FILTERS } from './atlas-setup.js';

const hasValue = (value) => value !== undefined && value !== null && String(value).trim() !== '';
const textList = (value) =>
  Array.isArray(value)
    ? value.filter((entry) => typeof entry === 'string').map((entry) => entry.trim()).filter(Boolean)
    : [];

function scoreOf(plan) {
  const votes = plan && typeof plan.votes === 'object' && plan.votes ? plan.votes : {};
  return Number(votes.score) || 0;
}

function voteTotalOf(plan) {
  const votes = plan && typeof plan.votes === 'object' && plan.votes ? plan.votes : {};
  return Number(votes.total) || 0;
}

function publishedTime(plan) {
  const parsed = Date.parse(plan?.publishedAt || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortPublicPlans(items, sort) {
  const list = Array.isArray(items) ? items.slice() : [];
  const newest = (a, b) => publishedTime(b) - publishedTime(a) || String(b.id).localeCompare(String(a.id));
  if (sort === 'top') {
    return list.sort((a, b) => scoreOf(b) - scoreOf(a) || voteTotalOf(b) - voteTotalOf(a) || newest(a, b));
  }
  if (sort === 'voted') {
    return list.sort((a, b) => voteTotalOf(b) - voteTotalOf(a) || scoreOf(b) - scoreOf(a) || newest(a, b));
  }
  return list.sort(newest);
}

export function publicPlanFacts(plan) {
  const setup = plan?.setup && typeof plan.setup === 'object' && !Array.isArray(plan.setup) ? plan.setup : {};
  const facts = [];
  const add = (label, value, wide = false) => {
    if (hasValue(value)) facts.push({ label, value: String(value), ...(wide ? { wide: true } : {}) });
  };
  add('Atlas Master', setup.master);
  const masterPassives = textList(setup.masterPassives);
  if (masterPassives.length) add('Master passives', masterPassives.join('\n'), true);
  if (hasValue(setup.waystoneTier)) {
    add('Waystone tier', `Tier ${Math.trunc(Number(setup.waystoneTier))}${setup.waystoneCorrupted ? ' · Corrupted' : ''}`);
  } else if (setup.waystoneCorrupted) add('Waystone', 'Corrupted');
  if (hasValue(setup.waystoneMinMods)) add('Minimum modifiers', String(setup.waystoneMinMods));
  const waystoneRolls = textList(setup.waystoneRolls);
  if (waystoneRolls.length) add('Waystone modifiers', waystoneRolls.join('\n'), true);
  const waystoneAvoid = textList(setup.waystoneAvoid);
  if (waystoneAvoid.length) add('Waystone modifiers to avoid (NOT)', waystoneAvoid.join('\n'), true);
  const endgameFilters = normalizeWaystoneFilters(setup.waystoneFilters).filter(waystoneFilterIsActive);
  if (endgameFilters.length) {
    add('Endgame filters', endgameFilters.map((filter) => {
      const label = WAYSTONE_ENDGAME_FILTERS.find((entry) => entry.key === filter.key)?.label || filter.key;
      const min = Number.isFinite(filter.min) ? filter.min : 'Any';
      const max = Number.isFinite(filter.max) ? filter.max : 'Any';
      return `${label}: ${min}–${max}`;
    }).join('\n'), true);
  }
  const tablets = normalizeTablets(setup).filter(tabletIsConfigured);
  tablets.forEach((tablet, index) => {
    const multi = tablets.length > 1;
    add(multi ? `Tablet ${index + 1} type` : 'Tablet type', tablet.type);
    if (tablet.must.length) add(multi ? `Tablet ${index + 1} mandatory modifiers` : 'Mandatory tablet modifiers', tablet.must.join('\n'), true);
    if (tablet.optional.length) add(multi ? `Tablet ${index + 1} optional / extra modifiers` : 'Optional / extra tablet modifiers', tablet.optional.join('\n'), true);
  });
  return facts;
}

function groupLabel(subtree, game = 'poe2') {
  if (subtree === 'General') return 'Core Atlas';
  if (subtree) return String(subtree);
  return game === 'poe1' ? 'Atlas' : 'Core Atlas';
}

export function publicPlanNodeGroups(plan, graph) {
  const groups = new Map();
  const game = graph?.tree?.game === 'poe1' ? 'poe1' : 'poe2';
  for (const raw of Array.isArray(plan?.nodes) ? plan.nodes : []) {
    const node = graph?.nodes?.get(Number(raw));
    if (!node) continue;
    const label = node.name || `${groupLabel(node.subTree, game)} start`;
    const index = Number(plan?.choices?.[raw]);
    const choice = Number.isInteger(index) && node.choices?.[index] ? node.choices[index] : null;
    const entry = { name: label, choice: choice ? choice.name : '' };
    const group = groupLabel(node.subTree, game);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(entry);
  }
  return [...groups.entries()].map(([group, nodes]) => ({ group, nodes }));
}
