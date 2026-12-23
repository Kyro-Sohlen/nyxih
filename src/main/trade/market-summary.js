'use strict';

function describeValues(sampleSize, currency, values, extra = {}) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (fraction) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
  const q1 = at(0.25);
  const median = sorted.length % 2
    ? sorted[Math.floor(sorted.length / 2)]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const q3 = at(0.75);
  const iqr = q3 - q1;
  let outlierCount = 0;
  if (sorted.length >= 5 && iqr > 0) {
    const low = q1 - 1.5 * iqr;
    const high = q3 + 1.5 * iqr;
    outlierCount = sorted.filter((value) => value < low || value > high).length;
  }
  return {
    sampleSize,
    currency,
    cheapest: sorted[0],
    q1,
    median: Math.round(median * 100) / 100,
    q3,
    mostExpensive: sorted[sorted.length - 1],
    outlierCount,
    confidence: sorted.length < 4 ? 'thin' : sorted.length < 10 ? 'limited' : 'reasonable',
    evidence: 'asking-prices-not-completed-sales',
    ...extra
  };
}

/**
 * Descriptive market distribution from asking-price listings. When cached
 * chaos-equivalent values are supplied by the existing orderer, summarize all
 * converted listings explicitly; otherwise summarize only the dominant
 * currency group and flag that other currencies exist. Never invent rates.
 */
function summarizeMarket(listings = [], options = {}) {
  const groups = new Map();
  for (const listing of Array.isArray(listings) ? listings : []) {
    const price = listing?.price;
    const amount = Number(price?.amount);
    const currency = String(price?.currency || '').trim();
    if (!currency || !Number.isFinite(amount) || amount < 0) continue;
    if (!groups.has(currency)) groups.set(currency, []);
    groups.get(currency).push(amount);
  }
  if (!groups.size) return null;
  const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);

  const converted = options.convertedValues instanceof Map ? options.convertedValues : null;
  if (converted) {
    const values = [];
    for (const listing of listings) {
      const value = Number(converted.get(listing?.id));
      if (Number.isFinite(value) && value >= 0) values.push(value);
    }
    if (values.length >= 2) {
      return describeValues(values.length, 'chaos-equivalent', values, {
        normalized: true,
        conversionBasis: 'cached-chaos-rates',
        mixedCurrencies: ordered.length > 1,
        otherCurrencies: ordered.slice(1).map(([name, group]) => ({ currency: name, count: group.length }))
      });
    }
  }

  const [currency, values] = ordered[0];
  return describeValues(values.length, currency, values, {
    normalized: false,
    mixedCurrencies: ordered.length > 1,
    otherCurrencies: ordered.slice(1).map(([name, group]) => ({ currency: name, count: group.length }))
  });
}

module.exports = { summarizeMarket };
