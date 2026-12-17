/**
 * GGG trade-budget warning for Price Check.
 *
 * Deliberately quiet: nothing is shown while the budget is comfortable. Only
 * when one request or fewer is left (near) or the budget is full/blocked does a
 * small centered warning line appear. No numeric values, no progress bar.
 */

export const RATE_BUDGET_TOOLTIP =
  'GGG trade request budget — shown only when it is almost full or paused. When full, wait a moment before new requests.';
export const RATE_BUDGET_NEAR_NOTE = 'GGG request budget almost full — pause before new requests.';
export const RATE_BUDGET_FULL_NOTE = 'Budget full — wait a moment before new requests.';

export function budgetDisplay(budget) {
  const raw = Number(budget && budget.used);
  const used = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
  const full = Boolean(budget && (budget.blocked || budget.exhausted)) || used >= 0.995;
  const near = !full && (Boolean(budget && budget.near) || used >= 0.8);
  return {
    state: full ? 'full' : near ? 'near' : 'ok',
    hidden: !full && !near,
    width: full ? 100 : Math.round(used * 100),
    note: full ? RATE_BUDGET_FULL_NOTE : near ? RATE_BUDGET_NEAR_NOTE : ''
  };
}
