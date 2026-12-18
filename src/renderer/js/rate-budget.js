/**
 * GGG trade-budget warning for Price Check.
 *
 * Deliberately quiet: nothing is shown while searches can still run. Only when
 * the **search** budget is full or searches are paused (429/405) does a small
 * centered warning line appear. Background fetch/exchange activity never
 * triggers it, and there is no near-limit state. No numeric values or bar.
 */

export const RATE_BUDGET_TOOLTIP =
  'GGG search budget — shown only when searches are paused or the search budget is full. When full, wait a moment before new requests.';
export const RATE_BUDGET_FULL_NOTE = 'Budget full — wait a moment before new requests.';

export function budgetDisplay(budget) {
  const raw = Number(budget && budget.used);
  const used = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
  const cooldownMs = Number(budget && budget.cooldownMs);
  // Account limits such as 3 searches / 5 seconds are normal short GGG
  // cooldowns; the request path waits them out automatically. Only warn when
  // GGG actually paused us or the wait is long enough that it affects a search
  // the user is about to start.
  const longWait = !Number.isFinite(cooldownMs) || cooldownMs > 10_000;
  const full = Boolean(budget && budget.blocked) || Boolean(budget && budget.exhausted && longWait) || (used >= 0.995 && longWait);
  return {
    state: full ? 'full' : 'ok',
    hidden: !full,
    width: full ? 100 : Math.round(used * 100),
    note: full ? RATE_BUDGET_FULL_NOTE : ''
  };
}
