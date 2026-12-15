import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { LIVE_POLICY } = require('../src/main/trade/live-protocol.js');
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const main = read('src/main/main.js');
const live = read('src/main/trade/live-search.js');
const search = read('src/renderer/js/search.js');
const searchHtml = read('src/renderer/search.html');
const preload = read('src/preload/preload.js');
const ipc = read('src/main/ipc.js');

test('live search stays inside GGG-safe limits', () => {
  assert.equal(LIVE_POLICY.maxWatches, 2);
  assert.ok(LIVE_POLICY.tokensPerFlush >= 1 && LIVE_POLICY.tokensPerFlush <= 5);
  // Live messages carry short-lived JWTs; the old fetch endpoint only accepts
  // one token per request. Fetch tokens individually and promptly.
  assert.match(live, /for \(const token of ids\) \{/);
  assert.match(live, /encodeURIComponent\(token\)/);
  assert.match(live, /tokensPerFlush/);
  // Never tight-loop: auth failures and rate limits stop, and reconnects are
  // bounded by the protocol's retry table (2 backed-off attempts).
  assert.match(live, /status === 401 \|\| status === 403/);
  assert.match(live, /status === 429/);
  assert.match(live, /code === 1013/);
  assert.match(live, /hardFail\(watch, 'rate-limited'/);
  assert.match(live, /retryDelay\(watch\.attempts\)/);
});

test('PoE2 live uses the new pathofexile2.com trade site session', () => {
  // Verified endpoint: wss://pathofexile2.com/api/trade/live/poe2/<league>/<id>
  assert.match(live, /buildLiveUrl/);
  assert.match(live, /newSiteProfile/);
  assert.match(live, /cookie\.name === 'POESESSID'/);
  assert.match(main, /pathofexile2\.com\/login/);
  assert.match(main, /host\.endsWith\('\.pathofexile2\.com'\)/);
  assert.match(main, /liveSearch\.liveLoginStatus/);
  // No stale /api/trade2/live route is ever opened.
  assert.doesNotMatch(live, /wss:\/\/[^\s"'`]*trade2\/live/);
});

test('live sockets are owned by the Trade Search window and always closed', () => {
  const stopCalls = (main.match(/liveSearch\.stopAll\(\)/g) || []).length;
  assert.ok(stopCalls >= 3, `expected close/quit teardown, found ${stopCalls} stopAll calls`);
  assert.match(main, /function closeSearchWindow[\s\S]*?liveSearch\.stopAll\(\)/);
  assert.match(main, /function shutdownCleanly[\s\S]*?liveSearch\.stopAll\(\)/);
  assert.match(main, /searchWindow\.on\('closed'[\s\S]*?liveSearch\.stopAll\(\)/);
});

test('Trade Search exposes live controls and runs only for the displayed sealed search', () => {
  assert.match(searchHtml, /id="toggle-live"/);
  assert.match(searchHtml, /id="live-bar"/);
  assert.match(searchHtml, /id="live-status"/);
  assert.match(searchHtml, /id="live-login"/);
  assert.match(searchHtml, /id="live-retry"/);
  assert.match(searchHtml, /id="live-stop"/);
  assert.match(search, /window\.nyxih\.onTradeSearchLive/);
  assert.match(search, /window\.nyxih\.tradeSearchLiveStart/);
  assert.match(search, /window\.nyxih\.tradeSearchLiveStop/);
  assert.match(search, /window\.nyxih\.tradeSearchLogin\(\{ game/);
  assert.match(search, /playLiveChime/);
  assert.match(search, /state\.liveHitIds/);
  assert.match(search, /startLive\(info\)/);
  // Starting another search stops the old watcher first.
  assert.match(search, /async function runSearch\(\) \{\s*\n\s*if \(state\.live\.active \|\| state\.live\.visible\) await stopLive/);
  // Backend/IPC wiring.
  assert.match(preload, /tradeSearchLiveStart/);
  assert.match(preload, /onTradeSearchLive/);
  assert.match(ipc, /nyxih:trade-search:live-start/);
  assert.match(ipc, /nyxih:trade-search:live-stop/);
  assert.match(ipc, /nyxih:trade-search:live-status/);
});

test('live hits notify the player with a desktop notification when Trade Search is not focused', () => {
  assert.match(main, /function notifyLiveHits/);
  assert.match(main, /new Notification\(/);
  assert.match(main, /searchWindow\.isFocused\(\)/);
  assert.match(search, /AudioContext/);
});
