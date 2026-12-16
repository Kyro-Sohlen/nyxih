import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { render as renderPrice } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { RateLimiter, SEARCH_SAFETY_RULES } = require('../src/main/trade/limiter.js');
const { REFUSAL_BLOCK_MS, refusalError } = require('../src/main/trade/http.js');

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
