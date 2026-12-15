import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { LIVE_POLICY } = require('../src/main/trade/live-protocol.js');
const {
  MAX_ROWS,
  WIDTH,
  DEFAULT_X_FRACTION,
  pickLatestHits,
  popupRow,
  defaultPopupPosition,
  popupHeight
} = require('../src/main/live-popup-data.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const main = read('src/main/main.js');
const live = read('src/main/trade/live-search.js');
const search = read('src/renderer/js/search.js');
const searchHtml = read('src/renderer/search.html');
const popupHtml = read('src/renderer/live-popup.html');
const popupJs = read('src/renderer/js/live-popup.js');
const popupCss = read('src/renderer/styles/live-popup.css');
const windowSrc = read('src/main/window.js');
const settingsSrc = read('src/main/settings.js');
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

test('live sockets stay alive while Trade Search is hidden but close with the app or a stop', () => {
  const stopCalls = (main.match(/liveSearch\.stopAll\(\)/g) || []).length;
  assert.ok(stopCalls >= 3, `expected quit/stop teardown, found ${stopCalls} stopAll calls`);
  const closeFn = main.slice(main.indexOf('function closeSearchWindow'), main.indexOf('function shutdownCleanly'));
  // Hiding Trade Search must NOT kill the live popup/socket.
  assert.doesNotMatch(closeFn, /liveSearch\.stopAll\(\)/);
  assert.match(main, /function shutdownCleanly[\s\S]*?liveSearch\.stopAll\(\)/);
  assert.match(main, /searchWindow\.on\('closed'[\s\S]*?liveSearch\.stopAll\(\)/);
  assert.match(main, /livePopupStop: \(\) => \{\s*liveSearch\.stopAll\(\)/);
});

test('Trade Search exposes live controls and runs only for the displayed sealed search', () => {
  assert.match(searchHtml, /id="toggle-live"/);
  assert.match(searchHtml, /id="live-bar"/);
  assert.match(searchHtml, /id="live-status"/);
  assert.match(searchHtml, /id="live-login"/);
  assert.match(searchHtml, /id="live-retry"/);
  assert.match(searchHtml, /id="live-stop"/);
  assert.match(searchHtml, /id="live-sound"/);
  assert.match(searchHtml, /id="live-popup"/);
  assert.match(search, /window\.nyxih\.onTradeSearchLive/);
  assert.match(search, /window\.nyxih\.tradeSearchLiveStart/);
  assert.match(search, /window\.nyxih\.tradeSearchLiveStop/);
  assert.match(search, /window\.nyxih\.tradeSearchLiveSetSetting/);
  assert.match(search, /window\.nyxih\.tradeSearchLogin\(\{ game/);
  assert.match(search, /playLiveChime/);
  assert.match(search, /state\.liveSettings\?\.sound === false\) return/);
  assert.match(search, /state\.liveHitIds/);
  assert.match(search, /startLive\(info\)/);
  // Starting another search stops the old watcher first.
  assert.match(search, /async function runSearch\(\) \{\s*\n\s*if \(state\.live\.active \|\| state\.live\.visible\) await stopLive/);
  // Backend/IPC wiring.
  assert.match(preload, /tradeSearchLiveStart/);
  assert.match(preload, /onTradeSearchLive/);
  assert.match(preload, /tradeSearchLiveSettings/);
  assert.match(preload, /onTradeSearchLiveSettings/);
  assert.match(ipc, /nyxih:trade-search:live-start/);
  assert.match(ipc, /nyxih:trade-search:live-stop/);
  assert.match(ipc, /nyxih:trade-search:live-status/);
  assert.match(ipc, /nyxih:trade-search:live-setting/);
});

test('the compact Live Search popup shows the latest 3 hits with Open in trade and sound/popup controls', () => {
  assert.match(settingsSrc, /liveSearch: \{ sound: true, popup: true \}/);
  assert.match(settingsSrc, /livePopup: \{ x: null, y: null \}/);
  assert.match(settingsSrc, /livePopup: \['x', 'y'\]/);
  assert.match(settingsSrc, /patch\.liveSearch\.sound/);
  assert.match(windowSrc, /function createLivePopupWindow/);
  assert.match(windowSrc, /focusable: false/);
  assert.match(windowSrc, /defaultPopupPosition/);
  assert.match(main, /function sendLiveEvent/);
  assert.match(main, /pickLatestHits\(livePopupRecent/);
  assert.match(main, /LIVE_POPUP_MAX_ROWS/);
  assert.match(main, /function setLiveSetting/);
  assert.match(main, /function handleLivePopupDrag/);
  assert.match(main, /function revealLiveListingInTrade/);
  assert.match(main, /livePopupOpenListing/);
  // Popup shell: tiny header + sound/trade/stop/hide + max 3 row feed.
  assert.match(popupHtml, /id="lp-drag"/);
  assert.match(popupHtml, /id="lp-sound"/);
  assert.match(popupHtml, /id="lp-trade"/);
  assert.match(popupHtml, /id="lp-stop"/);
  assert.match(popupHtml, /id="lp-hide"/);
  assert.match(popupHtml, /id="lp-rows"/);
  assert.match(popupJs, /Open in trade/);
  assert.match(popupJs, /livePopupOpenListing/);
  assert.match(popupJs, /livePopupOpenTrade/);
  assert.match(popupJs, /livePopupDrag/);
  assert.match(popupCss, /\.lp-row/);
  assert.match(popupCss, /\.lp-open/);
  // Row clicks open Trade Search and focus that listing.
  assert.match(search, /data-listing-id/);
  assert.match(search, /function revealLiveListing/);
  assert.match(search, /is-live-focus/);
  assert.match(search, /payload\?\.liveListing/);
  assert.match(preload, /livePopupOpenListing/);
  assert.match(ipc, /nyxih:live-popup:open-listing/);
  // Trade Search live bar has Sound and Pop-up toggles.
  assert.match(search, /liveSoundBtn\.addEventListener/);
  assert.match(search, /livePopupBtn\.addEventListener/);
});

test('popup helpers pick the latest 3 unique hits and keep the top-of-screen default', () => {
  assert.equal(MAX_ROWS, 3);
  assert.equal(WIDTH, 360);
  const a = { id: '1' };
  const b = { id: '2' };
  const c = { id: '3' };
  const d = { id: '4' };
  // Incoming wins, duplicates collapse, newest first, capped at 3.
  assert.deepEqual(pickLatestHits([a, b, c], [d, a]).map((entry) => entry.id), ['4', '1', '2']);
  assert.deepEqual(pickLatestHits([a, b, c], [d], 2).map((entry) => entry.id), ['4', '1']);
  const row = popupRow({
    id: 'x',
    name: 'Tabula Rasa',
    typeLine: 'Simple Robe',
    price: { amount: 5, currency: 'divine', icon: 'nyxih-icon://x' }
  });
  assert.equal(row.title, 'Tabula Rasa');
  assert.equal(row.priceShort, 'div');
  assert.equal(row.priceTitle, '5 divine');
  const pos = defaultPopupPosition({ x: 0, y: 0, width: 2560, height: 1440 });
  assert.equal(pos.y, 8);
  assert.ok(Math.abs(pos.x + WIDTH / 2 - 2560 * DEFAULT_X_FRACTION) <= 1);
  assert.equal(popupHeight(0), 64);
  assert.equal(popupHeight(1), 64);
  assert.equal(popupHeight(3), 120);
  assert.equal(popupHeight(9), 120);
});
