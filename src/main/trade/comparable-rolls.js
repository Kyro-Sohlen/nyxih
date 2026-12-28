'use strict';

const { normalizeText } = require('./stats');

const MOD_TYPES = new Set(['explicit', 'desecrated', 'crafted', 'fractured']);

/**
 * Compare numeric rolls on a fetched listing with the priced item's matched
 * unique-pool rolls. "higher"/"lower" describes the printed numbers only — it
 * does not assume which direction is more desirable for every modifier.
 */
function compareListingRolls(listing, targetRolls = []) {
  if (!Array.isArray(targetRolls) || !targetRolls.length) return null;
  const rows = (listing?.mods || []).filter(
    (row) =>
      MOD_TYPES.has(row.type) &&
      row.value !== null &&
      row.value !== undefined &&
      row.value !== '' &&
      Number.isFinite(Number(row.value))
  );
  const byText = new Map();
  for (const row of rows) {
    const key = normalizeText(row.text || '');
    if (key && !byText.has(key)) byText.set(key, Number(row.value));
  }
  let higher = 0;
  let lower = 0;
  let equal = 0;
  let unmatched = 0;
  for (const roll of targetRolls) {
    if (!Number.isFinite(Number(roll.actual))) continue;
    const value = byText.get(normalizeText(roll.text || ''));
    if (!Number.isFinite(value)) {
      unmatched += 1;
      continue;
    }
    const delta = value - Number(roll.actual);
    if (delta > 0) higher += 1;
    else if (delta < 0) lower += 1;
    else equal += 1;
  }
  const compared = higher + lower + equal;
  if (!compared) return { status: 'unmatched', higher, lower, equal, unmatched, compared };
  if (unmatched > 0) return { status: 'partial', higher, lower, equal, unmatched, compared };
  if (higher > 0 && lower === 0) return { status: 'higher', higher, lower, equal, unmatched, compared };
  if (lower > 0 && higher === 0) return { status: 'lower', higher, lower, equal, unmatched, compared };
  if (equal === compared) return { status: 'same', higher, lower, equal, unmatched, compared };
  return { status: 'mixed', higher, lower, equal, unmatched, compared };
}

function summarizeComparableRolls(listings = [], targetRolls = []) {
  const counts = { higher: 0, lower: 0, same: 0, mixed: 0, partial: 0, unmatched: 0 };
  let compared = 0;
  for (const listing of listings) {
    const result = compareListingRolls(listing, targetRolls);
    listing.rollComparison = result;
    if (result) {
      counts[result.status] += 1;
      if (result.compared > 0) compared += 1;
    }
  }
  return { targetRollCount: targetRolls.length, compared, ...counts };
}

module.exports = { compareListingRolls, summarizeComparableRolls };
