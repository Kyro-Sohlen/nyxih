import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  LIVE_POLICY,
  buildLiveUrl,
  liveHost,
  liveLoginUrl,
  parseLiveMessage,
  retryDelay,
  loginRequiredMessage
} = require('../src/main/trade/live-protocol.js');

test('live URLs use the verified PoE1 endpoint and the new pathofexile2.com endpoint', () => {
  assert.equal(
    buildLiveUrl({ game: 'poe1', league: 'Covens', searchId: 'abc123' }),
    'wss://www.pathofexile.com/api/trade/live/Covens/abc123'
  );
  assert.equal(
    buildLiveUrl({ game: 'poe2', league: 'Conquerors of Wraeclast', searchId: 'abc123' }),
    'wss://pathofexile2.com/api/trade/live/poe2/Conquerors%20of%20Wraeclast/abc123'
  );
  // PoE2's old /api/trade2/live route is not used — it 401s even with a valid
  // pathofexile.com session.
  assert.doesNotMatch(buildLiveUrl({ game: 'poe2', league: 'X', searchId: 'Y' }), /trade2/);
  assert.equal(liveHost('poe1'), 'https://www.pathofexile.com');
  assert.equal(liveHost('poe2'), 'https://pathofexile2.com');
  assert.equal(liveLoginUrl('poe2'), 'https://pathofexile2.com/login');
  assert.match(loginRequiredMessage('poe2'), /pathofexile2\.com/);
});

test('live protocol parser handles PoE1 id batches and the new PoE2 result batches', () => {
  assert.deepEqual(parseLiveMessage('{"auth":true}').kind, 'auth');
  assert.deepEqual(parseLiveMessage('{"debug":true}').kind, 'debug');
  const old = parseLiveMessage('{"new":["a","b",{"id":"c"}]}');
  assert.equal(old.kind, 'new');
  assert.deepEqual(old.ids, ['a', 'b', 'c']);

  // New site: { count, result: [fetch entries] } — entries are mapped directly,
  // no follow-up fetch is needed.
  const entry = { id: 'abc', listing: { price: { amount: 1, currency: 'divine' } }, item: { name: 'Test' } };
  const fresh = parseLiveMessage({ count: 1, result: [entry] });
  assert.equal(fresh.kind, 'results');
  assert.equal(fresh.count, 1);
  assert.equal(fresh.entries.length, 1);
  assert.equal(fresh.entries[0].id, 'abc');

  const wrapped = parseLiveMessage({ count: 2, result: { result: [entry] } });
  assert.equal(wrapped.kind, 'results');
  assert.equal(wrapped.entries.length, 1);

  assert.equal(parseLiveMessage('not json').kind, 'unknown');
  assert.equal(parseLiveMessage('{"error":{"message":"nope"}}').kind, 'error');

  // PoE1's current live feed uses the same { count, result } envelope with a
  // listing id string. Those ids still need a batched fetch.
  const idString = parseLiveMessage('{"count":2,"result":"abc123,def456"}');
  assert.equal(idString.kind, 'new');
  assert.deepEqual(idString.ids, ['abc123', 'def456']);
  assert.equal(idString.count, 2);
});

test('live retry policy is conservative and bounded', () => {
  assert.equal(LIVE_POLICY.maxWatches, 2);
  assert.equal(LIVE_POLICY.fetchBatchSize, 10);
  // Live result tokens expire within seconds, so they are fetched promptly;
  // the shared fetch limiter (not a long batch window) bounds the rate.
  assert.ok(LIVE_POLICY.batchDelayMs > 0 && LIVE_POLICY.batchDelayMs <= 1000);
  assert.ok(LIVE_POLICY.tokensPerFlush >= 1 && LIVE_POLICY.tokensPerFlush <= 5);
  assert.equal(retryDelay(0), 15000);
  assert.equal(retryDelay(1), 30000);
  assert.equal(retryDelay(2), null);
  assert.equal(retryDelay(99), null);
});
