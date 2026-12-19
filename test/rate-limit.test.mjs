import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { render as renderPrice } from '../src/renderer/js/views/price.js';
import {
  budgetDisplay,
  RATE_BUDGET_TOOLTIP,
  RATE_BUDGET_FULL_NOTE
} from '../src/renderer/js/rate-budget.js';

const require = createRequire(import.meta.url);
const { RateLimiter, SEARCH_SAFETY_RULES } = require('../src/main/trade/limiter.js');
const { REFUSAL_BLOCK_MS, refusalError, searchBudgetState, isEdgeChallenge } = require('../src/main/trade/http.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('edge 405/403 refusals become a clear temporary block, not a retryable error', () => {
  for (const status of [403, 405]) {
    const error = refusalError(status);
    assert.ok(error, `${status} maps to a refusal`);
    assert.equal(error.code, 'rate-limited');
    assert.equal(error.status, status);
    assert.equal(error.retryAfter, Math.ceil(REFUSAL_BLOCK_MS / 1000));
    assert.match(error.message, /temporarily refusing trade requests/i);
    assert.match(error.message, /Wait a few minutes/i);
  }
  assert.equal(refusalError(400), null);
  assert.equal(refusalError(429), null, '429 keeps its dedicated JSON/Retry-After path');
  assert.equal(refusalError(500), null);
  assert.ok(REFUSAL_BLOCK_MS >= 120_000, 'a refusal pauses for long enough not to loop');

  const http = read('src/main/trade/http.js');
  assert.match(http, /const refusal = refusalError\(response\.status\);/);
  assert.match(http, /limiter\.blockAll\(REFUSAL_BLOCK_MS\);\s*\n\s*persist\(\);\s*\n\s*throw refusal;/);
  assert.doesNotMatch(http, /\[502, 503, 504, 405\]/);
  assert.match(http, /if \(!\[502, 503, 504\]\.includes\(error\.status\)\) throw error;/);
});

test('Cloudflare challenge pages during a trade outage are not treated as rate refusals', () => {
  assert.equal(isEdgeChallenge({ status: 403, headers: { 'cf-mitigated': 'challenge' }, text: '' }), true);
  assert.equal(
    isEdgeChallenge({ status: 403, headers: { server: 'cloudflare' }, text: '<title>Just a moment...</title>' }),
    true
  );
  assert.equal(
    isEdgeChallenge({ status: 405, headers: { server: 'openresty' }, text: '<h1>405 Not Allowed</h1>' }),
    false,
    'a genuine GGG 405 refusal still uses the 180 s refusal path'
  );
  const http = read('src/main/trade/http.js');
  assert.match(http, /if \(isEdgeChallenge\(response\)\)[\s\S]*?code: 'http'/);
});

test('a refusal blocks every trade policy locally so an old ladder cannot keep retrying', () => {
  let now = 2_000_000;
  const limiter = new RateLimiter({ clock: () => now, floorMs: 0, safetyMs: 0 });
  limiter.record('search');
  limiter.record('fetch');
  limiter.blockAll(REFUSAL_BLOCK_MS);
  for (const policy of ['search', 'fetch', 'exchange', 'data', 'leagues']) {
    assert.ok(
      limiter.waitFor(policy) >= REFUSAL_BLOCK_MS - 1,
      `${policy} must be paused by a trade refusal`
    );
  }
  const restored = new RateLimiter({ clock: () => now, floorMs: 0, safetyMs: 0 });
  restored.restore(limiter.snapshotState());
  assert.ok(restored.waitFor('search') >= REFUSAL_BLOCK_MS - 1, 'block survives a restart');
  assert.ok(restored.waitFor('fetch') >= REFUSAL_BLOCK_MS - 1);
  assert.equal(limiter.budgetFor('search').blocked, true);
  assert.equal(limiter.budgetFor('search').used, 1, 'a refusal reads as a full budget');
  assert.equal(limiter.budgetFor('search').remaining, 0);
});

test('conservative search safety caps stay below GGG IP quotas even when headers are looser', () => {
  assert.deepEqual(
    SEARCH_SAFETY_RULES.map((rule) => `${rule.hits}:${rule.period}`),
    ['5:10', '15:60', '30:300', '600:21600']
  );
  let now = 1_000_000;
  const limiter = new RateLimiter({ clock: () => now, floorMs: 0, safetyMs: 0 });
  // An older authenticated response advertised 8/10 and 60/300; the public
  // endpoint now advertises 5/10 and 30/300. The safety bucket must still win.
  limiter.adopt('search', {
    rules: ['Ip'],
    limits: { Ip: '8:10:60,15:60:300,60:300:1800,600:10800:3600' },
    states: { Ip: '0:10:0,0:60:0,0:300:0,0:21600:0' }
  });
  for (let i = 0; i < 5; i += 1) {
    assert.equal(limiter.waitFor('search'), 0, `search ${i + 1} is in budget`);
    limiter.record('search');
    now += 100;
  }
  now = 1_000_500;
  const wait = limiter.waitFor('search');
  assert.ok(wait >= 9_500, `the 6th search in 10s must wait for the safety cap (got ${wait}ms)`);

  const snapshot = limiter.snapshotState();
  assert.equal(snapshot.limits.search.IpSafety.length, 4, 'safety caps are persisted');
  const restored = new RateLimiter({ clock: () => now, floorMs: 0, safetyMs: 0 });
  restored.restore(snapshot);
  assert.equal(restored.waitFor('search'), wait, 'restart keeps the safety window');
});

test('the account search rule still applies on top of the IP safety caps', () => {
  let now = 3_000_000;
  const limiter = new RateLimiter({ clock: () => now, floorMs: 0, safetyMs: 0 });
  limiter.adopt('search', {
    rules: ['Ip', 'Account'],
    limits: { Ip: '8:10:60,15:60:300,60:300:1800,600:10800:3600', Account: '3:5:0' },
    states: { Ip: '0:10:0,0:60:0,0:300:0,0:10800:0', Account: '0:5:0' }
  });
  const start = now;
  for (let i = 0; i < 3; i += 1) {
    assert.equal(limiter.waitFor('search'), 0);
    limiter.record('search');
    now += 400;
  }
  now = start + 800;
  assert.equal(limiter.waitFor('search'), 4_200, '4th search waits for the 3-per-5s account rule');
});

test('budget usage fills to the tightest GGG-reported window and drains back down', () => {
  let now = 4_000_000;
  const limiter = new RateLimiter({ clock: () => now, floorMs: 0, safetyMs: 0 });
  limiter.adopt('search', {
    rules: ['Ip', 'Account'],
    limits: { Ip: '8:10:60,15:60:300,60:300:1800,600:10800:3600', Account: '3:5:0' },
    states: { Ip: '0:10:0,0:60:0,0:300:0,0:10800:0', Account: '0:5:0' }
  });
  assert.equal(limiter.budgetFor('search').used, 0);
  assert.equal(limiter.budgetFor('search').remaining, 3);

  limiter.record('search');
  now += 400;
  const one = limiter.budgetFor('search');
  assert.ok(Math.abs(one.used - 1 / 3) < 0.01, 'account 1/3 is the tightest window');
  assert.equal(one.remaining, 2, 'two requests left');
  assert.equal(one.exhausted, false);

  limiter.record('search');
  now += 400;
  const two = limiter.budgetFor('search');
  assert.equal(two.remaining, 1, 'one request left = near the limit');
  assert.equal(two.exhausted, false);

  limiter.record('search');
  now += 400;
  const full = limiter.budgetFor('search');
  assert.equal(full.used, 1);
  assert.equal(full.exhausted, true);
  assert.equal(full.remaining, 0);
  assert.ok(full.cooldownMs > 0);

  // The 3-per-5s account window ages out; only two of the three remain in it.
  now = 4_000_000 + 5_100;
  const drained = limiter.budgetFor('search');
  assert.ok(drained.used < 1);
  assert.equal(drained.exhausted, false);
  assert.ok(drained.remaining >= 1);
});

test('budget warning stays hidden for short account cooldowns and shows a numeric-free note only for long or blocked waits', () => {
  const ok = budgetDisplay({ used: 0.33, exhausted: false, blocked: false });
  assert.equal(ok.hidden, true);
  assert.equal(ok.state, 'ok');
  assert.equal(ok.note, '');
  assert.equal(ok.width, 33);

  // One request left is still usable; the old "almost full" state is gone, and
  // background fetch/exchange buckets never trigger the warning.
  const oneLeft = budgetDisplay({ used: 0.667, near: true, exhausted: false, blocked: false });
  assert.equal(oneLeft.hidden, true);
  assert.equal(oneLeft.state, 'ok');
  assert.equal(oneLeft.note, '');
  const backgroundOnly = searchBudgetState({
    search: { used: 0.33, remaining: 2, exhausted: false, blocked: false, cooldownMs: 0 },
    fetch: { used: 1, remaining: 0, exhausted: true, blocked: false, cooldownMs: 5000 },
    exchange: { used: 1, remaining: 0, exhausted: true, blocked: true, cooldownMs: 5000 }
  });
  assert.equal(backgroundOnly.exhausted, false);
  assert.equal(backgroundOnly.blocked, false);
  assert.equal(budgetDisplay(backgroundOnly).hidden, true);
  const searchNear = searchBudgetState({
    search: { used: 0.667, remaining: 1, exhausted: false, blocked: false, cooldownMs: 1000 }
  });
  assert.equal(budgetDisplay(searchNear).hidden, true);

  const full = budgetDisplay({ used: 1, exhausted: true, blocked: false });
  assert.equal(full.hidden, false);
  assert.equal(full.state, 'full');
  assert.equal(full.note, RATE_BUDGET_FULL_NOTE);
  assert.equal(full.width, 100);

  const blocked = budgetDisplay({ used: 0, blocked: true });
  assert.equal(blocked.hidden, false);
  assert.equal(blocked.state, 'full');
  assert.equal(blocked.width, 100);
  const searchFull = searchBudgetState({
    search: { used: 1, remaining: 0, exhausted: true, blocked: false, cooldownMs: 4000 },
    fetch: { used: 0, remaining: 6, exhausted: false, blocked: false, cooldownMs: 0 },
    exchange: { used: 0, remaining: 3, exhausted: false, blocked: false, cooldownMs: 0 }
  });
  assert.equal(
    budgetDisplay(searchFull).hidden,
    true,
    'a short account cooldown (3 searches / 5 seconds) is waited out without a Budget full warning'
  );
  assert.equal(budgetDisplay(searchFull).note, '');
  const searchLong = searchBudgetState({
    search: { used: 1, remaining: 0, exhausted: true, blocked: false, cooldownMs: 60000 }
  });
  assert.equal(budgetDisplay(searchLong).hidden, false);
  assert.equal(budgetDisplay(searchLong).note, RATE_BUDGET_FULL_NOTE);

  assert.doesNotMatch(RATE_BUDGET_TOOLTIP, /\d/);
  assert.doesNotMatch(RATE_BUDGET_FULL_NOTE, /\d/);
  assert.equal(RATE_BUDGET_FULL_NOTE.includes('%'), false);
  assert.doesNotMatch(RATE_BUDGET_TOOLTIP, /almost full/i);
});

test('the budget warning is wired through GGG limits, IPC and a hidden-by-default text line under Search', () => {
  const limiter = read('src/main/trade/limiter.js');
  const http = read('src/main/trade/http.js');
  const ipc = read('src/main/ipc.js');
  const preload = read('src/preload/preload.js');
  const html = read('src/renderer/price.html');
  const js = read('src/renderer/js/price-window.js');
  const css = read('src/renderer/styles/windows.css');
  const main = read('src/main/main.js');
  assert.match(limiter, /budgetFor\(policy, now = this\.clock\(\)\)/);
  assert.match(limiter, /remaining: Number\.isFinite\(remaining\) \? remaining : null/);
  assert.match(http, /function budgetFor\(policy\)/);
  assert.match(http, /function tradeBudget\(\)/);
  assert.match(http, /function searchBudgetState\(policies = \{\}\)/);
  assert.match(http, /return \{ \.\.\.searchBudgetState\(detail\), policies: detail \};/);
  assert.doesNotMatch(http, /near: !exhausted/);
  assert.match(http, /const policies = \['search', 'fetch', 'exchange'\];/);
  assert.match(ipc, /ipcMain\.handle\('nyxih:trade:budget', \(\) => tradeBudget\(\)\);/);
  assert.match(preload, /tradeBudget: \(\) => ipcRenderer\.invoke\('nyxih:trade:budget'\)/);
  assert.match(html, /id="rate-budget-row"[^>]*hidden/);
  assert.match(html, /id="rate-budget-note"[^>]*aria-live="polite"/);
  assert.doesNotMatch(html, /role="progressbar"|id="rate-budget"|rate-budget-fill/);
  assert.ok(
    html.indexOf('id="price-root"') < html.indexOf('id="rate-budget-row"') &&
      html.indexOf('id="rate-budget-row"') < html.indexOf('</footer>'),
    'budget warning sits under the price card/Search button and above the footer'
  );
  // No numeric values inside the warning markup.
  const row = html.slice(html.indexOf('id="rate-budget-row"'), html.indexOf('</footer>'));
  assert.doesNotMatch(row, /\d/);
  assert.match(js, /import \{ budgetDisplay, RATE_BUDGET_TOOLTIP \} from '\.\/rate-budget\.js';/);
  assert.match(js, /budgetRow\.hidden = view\.hidden;/);
  assert.match(js, /budgetRow\.dataset\.state = view\.state;/);
  assert.doesNotMatch(js, /budgetFill|budgetBar|aria-valuenow/);
  assert.match(js, /window\.nyxih\.tradeBudget\?\.\(\)/);
  assert.match(js, /setInterval\(\(\) => \{\s*\n\s*if \(!document\.hidden\) void refreshRateBudget\(\);\s*\n\s*\}, 1000\);/);
  assert.match(css, /\.rate-budget-row\[hidden\] \{\s*\n\s*display: none;/);
  assert.match(css, /\.rate-budget-row \{[\s\S]*?justify-content: center;/);
  assert.match(css, /\.rate-budget-note \{[\s\S]*?font-size: 13px;/);
  assert.doesNotMatch(css, /\.rate-budget \{|rate-budget-fill|height: 2px;/);
  assert.match(css, /\.rate-budget-row\[data-state="full"\] \.rate-budget-note/);
  assert.match(main, /let rateBudgetOk = false;/);
  assert.match(main, /window\.nyxih\.tradeBudget\(\)/);
  assert.match(main, /if \(!rateBudgetOk\) throw new Error/);
});

test('a superseded price check stops at the next progress point', () => {
  const ipc = read('src/main/ipc.js');
  assert.match(ipc, /let priceCheckGeneration = 0;/);
  assert.match(ipc, /const generation = \+\+priceCheckGeneration;/);
  assert.match(ipc, /const superseded = \(\) => generation !== priceCheckGeneration;/);
  assert.match(ipc, /if \(superseded\(\)\) \{\s*\n\s*return \{ ok: false, reason: 'superseded'/);
  assert.match(ipc, /stop\.code = 'rate-limited';/);
  assert.match(ipc, /onParsed: \(preview\) => \{\s*\n\s*if \(superseded\(\)\) return;/);
  assert.match(ipc, /ipcMain\.handle\('nyxih:price:close', \(\) => \{\s*\n\s*priceCheckGeneration \+= 1;/);
  const client = read('src/main/trade/client.js');
  // Every fallback loop in priceWithBody stops on the rate-limited marker used
  // for both real refusals and supersession.
  assert.ok((client.match(/if \((?:retryE|e)rror\.code === 'rate-limited'\) return rateLimitPreview\(/g) || []).length >= 3);
  assert.ok((client.match(/if \(error\.code === 'rate-limited'\) return rateLimitPreview\(/g) || []).length >= 3);
});

test('a rate-limited result renders the parsed item and refusal message instead of a spinner', () => {
  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: {
      ok: false,
      reason: 'rate-limited',
      retryAfter: 180,
      message: 'GGG is temporarily refusing trade requests. Wait a few minutes and try again.',
      league: 'Conquerors of Wraeclast',
      item: {
        game: 'poe2',
        rarity: 'unique',
        name: 'The Troubled One',
        baseType: 'Test Base',
        itemLevel: 80
      },
      filters: []
    }
  });
  assert.match(html, /The Troubled One/);
  assert.match(html, /Not priced/);
  assert.match(html, /rate-limited/);
  assert.match(html, /temporarily refusing trade requests/);
  assert.doesNotMatch(html, /loading-row|reading clipboard|checking/i);
});
