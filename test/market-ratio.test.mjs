import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Market Info pairs are shown as a from:to integer ratio. The Currency
 * Exchange API's rate is "to per 1 from" (1 from = rate to), while the old
 * helper printed the inverse (250:1 for 1 Divine = 250 Exalted). The helper
 * block is evaluated in Node so the examples below lock the convention used
 * by pair rows, favourite rate labels and the expanded history labels.
 */
const source = fs.readFileSync(new URL('../src/renderer/js/market-window.js', import.meta.url), 'utf8');
const helperBlock = source.match(/\/\/ --- exchange ratio helpers ---[\s\S]*?\/\/ --- \/exchange ratio helpers ---/);
assert.ok(helperBlock, 'market-window.js must keep the pure exchange-ratio helper block');
const pairRatio = new Function(`${helperBlock[0]}\nreturn pairRatio;`)();

test('market exchange pairs render a from:to integer ratio', () => {
  // 1 Divine = 250.0 Exalted Orb -> rate 250 -> "1:250" (not "250:1").
  assert.equal(pairRatio(250), '1:250');
  // 1 Exalted = 0.0333 Divine Orb -> rate 0.0333 -> "30:1" (not "1:30").
  assert.equal(pairRatio(0.0333), '30:1');
  // 1 Chaos = 900 Verisium -> "1:900".
  assert.equal(pairRatio(900), '1:900');
  // 1 Verisium = 0.02 Exalted -> "50:1".
  assert.equal(pairRatio(0.02), '50:1');
  // 1 = 1 stays 1:1.
  assert.equal(pairRatio(1), '1:1');
  // Other clean fractions keep the from side on the left.
  assert.equal(pairRatio(0.5), '2:1');
  assert.equal(pairRatio(1.5), '2:3');
  assert.equal(pairRatio(1 / 60), '60:1');
  assert.equal(pairRatio(60), '1:60');
  assert.equal(pairRatio(1 / 250), '250:1');
  // Guard against regressing to the old to:from orientation.
  assert.notEqual(pairRatio(250), '250:1');
  assert.notEqual(pairRatio(0.0333), '1:30');
});

test('market ratios pick the cleanest fit and fall back when none is clean', () => {
  // Rounded exchange rates resolve to the clean ratio instead of the first
  // rational that merely happens to be nearby: 1 / 60 -> 60:1, not 59:1.
  assert.equal(pairRatio(0.03333), '30:1');
  assert.equal(pairRatio(0.0025), '400:1');
  assert.equal(pairRatio(0.002), '500:1');
  // Bad input never renders a zero side or a bogus ratio.
  for (const value of [0, -1, NaN, Infinity, '', null, undefined]) {
    assert.equal(pairRatio(value), '', `no ratio for ${String(value)}`);
  }
  // Rates whose clean ratio needs a from side over 500 (or has no clean
  // integer form) fall back to the numeric rate: no "0:1"/"1:0"/invented ratio.
  for (const value of [0.001, 0.0014, 0.0007, 1 / 900]) {
    assert.equal(pairRatio(value), '', `fallback for ${value}`);
  }
  for (const value of [250, 0.0333, 900, 0.02, 1, 0.5, 1.5, 1 / 60, 0.0025, 12.5]) {
    const ratio = pairRatio(value);
    assert.match(ratio, /^[1-9]\d*:[1-9]\d*$/, `well-formed ratio for ${value}`);
    const [from, to] = ratio.split(':').map(Number);
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    assert.equal(gcd(from, to), 1, `reduced ratio for ${value}`);
  }
});

test('pair rows, favourites and expanded history all use the from:to helper', () => {
  assert.doesNotMatch(source, /integerRatio/, 'the old to:from helper must be removed');
  // The visible favourite label and its tooltip.
  assert.ok(source.includes('class="market-fav-rate">${esc(pairRatio(row.rate) || rate(row.rate))}'), 'favourite rate label');
  assert.ok(source.includes('1 = ${esc(rate(row.rate))} ${esc(row.toName)}${pairRatio(row.rate) ? ` · ${esc(pairRatio(row.rate))}` : \'\'}'), 'favourite tooltip / history now');
  // Pair row shows the ratio only when the helper returns one.
  assert.ok(source.includes('class="market-ratio">${esc(pairRatio(row.rate))}'), 'pair row ratio');
  // Expanded history head and foot use the same from:to label.
  assert.ok(source.includes('class="market-history-now">1 = ${esc(rate(row.rate))} ${esc(row.toName)}${pairRatio(row.rate) ? ` · ${esc(pairRatio(row.rate))}` : \'\'}'), 'history head ratio');
  assert.ok(source.includes('${pairRatio(row.rate) ? `<span>${esc(pairRatio(row.rate))}</span>` : \'\'}'), 'history foot ratio');
});
