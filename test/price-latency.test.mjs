import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const client = require('../src/main/trade/client.js');
const { TtlCache } = require('../src/main/trade/cache.js');

test('Price Check first page defaults to one 10-listing fetch batch', () => {
  assert.equal(client.LISTING_DEFAULT, 10);
  assert.equal(client.LISTING_MAX, 30);
  assert.equal(client.clampListingLimit(undefined), 10);
  assert.equal(client.clampListingLimit(5), 10);
  assert.equal(client.clampListingLimit(20), 20);
  assert.equal(client.clampListingLimit(30), 30);
});

test('changed filters reuse already-fetched listing payloads and only fetch new ids', async () => {
  const entryCache = new TtlCache({ ttlMs: 60_000, max: 100 });
  const calls = [];
  const fakeRequest = async (url) => {
    calls.push(url);
    const ids = url.split('/fetch/')[1].split('?')[0].split(',').filter(Boolean);
    return {
      json: {
        result: ids.map((id) => ({
          id,
          listing: { account: { name: `seller-${id}` } },
          price: { amount: 1, currency: 'chaos', type: 'chaos' }
        }))
      }
    };
  };
  const progress = [];
  const options = {
    league: 'LatencyTestLeague',
    request: fakeRequest,
    entryCache
  };

  const first = await client.fetchListingResults(
    ['a', 'b', 'c'],
    'latency-q1',
    'poe2',
    (stage, extra) => progress.push({ stage, ...extra }),
    options
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(first.entries.map((entry) => entry.id), ['a', 'b', 'c']);
  assert.equal(first.cached, false);
  assert.ok(progress.some((entry) => entry.stage === 'fetch-chunk'));

  // Same listing ids, new query id (e.g. a min/max or stat toggle changed):
  // every payload is already known, so no fetch request is made at all.
  const second = await client.fetchListingResults(
    ['a', 'b', 'c'],
    'latency-q2',
    'poe2',
    (stage, extra) => progress.push({ stage, ...extra }),
    options
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(second.entries.map((entry) => entry.id), ['a', 'b', 'c']);
  assert.equal(second.cached, true);
  assert.ok(progress.some((entry) => entry.stage === 'fetch-cache-hit'));

  // One new id: only that id hits GGG; the known two come from the entry cache.
  const third = await client.fetchListingResults(
    ['b', 'c', 'd'],
    'latency-q3',
    'poe2',
    () => {},
    options
  );
  assert.equal(calls.length, 2);
  assert.match(calls[1], /\/fetch\/d\?query=latency-q3$/);
  assert.deepEqual(third.entries.map((entry) => entry.id), ['b', 'c', 'd']);
  assert.equal(third.cached, false);

  // Exact query+chunk hit still works from the full fetch cache.
  const fourth = await client.fetchListingResults(['a', 'b', 'c'], 'latency-q1', 'poe2', () => {}, options);
  assert.equal(calls.length, 2);
  assert.equal(fourth.entries.length, 3);
  assert.equal(fourth.cached, true);
});

test('mixed-currency ordering never waits for missing bulk-exchange rates', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-chaos-rates-'));
  try {
    const listings = [
      { id: 'divine', price: { amount: 1, currency: 'divine' } },
      { id: 'chaos', price: { amount: 50, currency: 'chaos' } },
      { id: 'exalted', price: { amount: 1000, currency: 'exalted' } }
    ];

    // No rate cache: official order immediately; no blocking bulk-exchange wait.
    const startedCold = Date.now();
    const cold = await client.orderListingsByChaos(listings, {
      game: 'poe2',
      league: 'ColdRateTest',
      cacheDir: dir,
      warm: false
    });
    const coldMs = Date.now() - startedCold;
    assert.equal(cold.ordering, 'official');
    assert.deepEqual(cold.listings.map((entry) => entry.id), ['divine', 'chaos', 'exalted']);
    assert.ok(coldMs < 250, `cold ordering blocked for ${coldMs}ms`);
    assert.equal(
      client.readChaosRateCache({ game: 'poe2', league: 'ColdRateTest', cacheDir: dir }),
      null
    );

    // A valid disk cache is used immediately, so known rates sort by chaos value
    // with no wait and no exchange request.
    fs.writeFileSync(
      path.join(dir, 'chaos-rates-poe2-WarmRateTest.json'),
      JSON.stringify({ at: Date.now(), rates: { chaos: 1, divine: 200, exalted: 0.01 } }),
      'utf8'
    );
    const startedWarm = Date.now();
    const warm = await client.orderListingsByChaos(listings, {
      game: 'poe2',
      league: 'WarmRateTest',
      cacheDir: dir,
      warm: false
    });
    const warmMs = Date.now() - startedWarm;
    assert.equal(warm.ordering, 'chaos-value');
    assert.deepEqual(warm.listings.map((entry) => entry.id), ['exalted', 'chaos', 'divine']);
    assert.ok(warmMs < 250, `warm ordering took ${warmMs}ms`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('price popup shows the painted preview/result without a fixed readiness delay', () => {
  const source = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  // The old fixed 150 ms timer before priceReady() was the main display delay.
  assert.doesNotMatch(source, /function signalPriceReady\(\)[\s\S]{0,500}?setTimeout\([\s\S]{0,120}?150\)/);
  assert.match(source, /function finishInitialPaint\(\)/);
  assert.match(source, /const fit = requestFit\(\{ immediate: true \}\)/);
  assert.match(source, /setTimeout\(send, 40\)/, 'hidden-window rAF wait is capped');
  // No short fallback: it used to reveal the full-height loading card before
  // the item/stats preview finished fitting.
  assert.doesNotMatch(source, /scheduleReadyFallback|readyFallbackTimer/);
  const begin = source.slice(source.indexOf('window.nyxih.onPriceBegin'), source.indexOf('function editingField'));
  // Only the pending and failed-copy branches prepaint; a normal item lets
  // runCheck's loading draw paint once instead of rebuilding the DOM twice.
  assert.equal((begin.match(/draw\(\);/g) || []).length, 2);
  assert.equal((begin.match(/priceCheck\(\{/g) || []).length, 1);
  const parsed = source.slice(
    source.indexOf('window.nyxih.onPriceParsed'),
    source.indexOf('window.nyxih.onPriceBegin')
  );
  assert.match(parsed, /void finishInitialPaint\(\)/);
  const finallyBlock = source.slice(source.indexOf('} finally {', source.indexOf('async function runCheck')));
  assert.match(finallyBlock, /if \(!readySignaled\) \{[\s\S]*finishInitialPaint\(\)/);
  assert.match(finallyBlock, /requestFit\(\{ immediate: true \}\)/);
});

test('price window warm-up hides creation cost and ownership overlaps the copy step', () => {
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.match(main, /function schedulePriceWindowWarmup\(delay = 4000\)/);
  assert.match(main, /schedulePriceWindowWarmup\(4000\)/);
  const open = main.slice(main.indexOf('async function openPriceCheck'), main.indexOf('async function openSnipCheck'));
  const ownershipAt = open.indexOf('const ownershipReady');
  const copyAt = open.indexOf('copyHoveredItem(');
  assert.ok(ownershipAt > 0 && copyAt > ownershipAt, 'ownership starts before the copy work');
  assert.match(open, /event: 'price-timing'/);
  assert.match(open, /readyAfterBeginMs/);
  assert.match(open, /pending: true/, 'the hidden price renderer is woken while copying');
  assert.match(open, /readyByTimer = true;[\s\S]{0,80}?\}, 1500\)/, 'loading fallback is generous, not a 600 ms flash');
});

test('price window opens on the item and stats first; prices fill in later', () => {
  const client = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  const itemPreviewAt = client.indexOf('itemOnly: true');
  assert.ok(itemPreviewAt > 0, 'client publishes an item-only preview');
  assert.ok(itemPreviewAt < client.indexOf("onProgress('stats')"), 'item preview is emitted before trade stats load');
  assert.ok(itemPreviewAt < client.indexOf('// Recognition is local and instant'), 'item preview is emitted before the full preview');
  assert.match(client, /fetching: true/);
  const renderer = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  assert.match(renderer, /ctx\.fetchingPrices = preview\.fetching === true/);
  assert.match(renderer, /onPriceParsed[\s\S]{0,600}?void finishInitialPaint\(\)/);
  assert.doesNotMatch(renderer, /await waitForBudget\(\)/, 'local item/stats preview never waits on the rate-limit budget');
  const price = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.match(price, /function rawStatsHtml/);
  assert.match(price, /result\.itemOnly/);
  assert.match(price, /Fetching live listings/);
  assert.match(price, /Reading stats and fetching prices/);
});

test('background exchange warm-up cannot queue in front of search/fetch', () => {
  const http = fs.readFileSync(new URL('../src/main/trade/http.js', import.meta.url), 'utf8');
  assert.match(http, /const chains = new Map\(\)/);
  assert.match(http, /serialize\(task, policy\)/);
  assert.doesNotMatch(http, /let chain = Promise\.resolve\(\)/);
  const client = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  assert.match(client, /setTimeout\(\(\) => \{\s*chaosRates\(options\)/);
});

test('price preview IPC uses the invoke event sender (previews must not fail silently)', () => {
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  const start = ipc.indexOf("ipcMain.handle('nyxih:trade:price-check'");
  const end = ipc.indexOf("ipcMain.handle('nyxih:manual:search'", start);
  assert.ok(start > 0 && end > start, 'price-check handler block exists');
  const block = ipc.slice(start, end);
  // Regression: the handler was declared with `_event` while onParsed used
  // `event.sender`, throwing ReferenceError inside the client's try/catch. The
  // item/stats preview was never delivered and the window waited for prices or
  // the loading timeout.
  assert.match(block, /ipcMain\.handle\('nyxih:trade:price-check', async \(event, payload = \{\}\) =>/);
  assert.match(block, /onParsed:[\s\S]{0,1200}?event\.sender\.send\('nyxih:price:parsed'/);
});

test('normal listings keep a fixed 10-row + Load more lower area', () => {
  const views = fs.readFileSync(new URL('../src/renderer/styles/views.css', import.meta.url), 'utf8');
  const listRule = views.match(/\.listings-card \.listing-list \{[\s\S]*?\n\}/);
  assert.ok(listRule, 'listings card list rule exists');
  assert.match(listRule[0], /min-height: calc\(10 \* 36px \+ 9 \* 4px\);/);
  assert.match(listRule[0], /max-height: calc\(10 \* 36px \+ 9 \* 4px\);/);
  assert.match(listRule[0], /overflow-y: auto;/);
  assert.match(views, /\.listings-card \.listing \{[\s\S]*?min-height: 36px;/);
  assert.match(views, /\.listings-card \.listing-head \{[\s\S]*?height: 34px;/);
  assert.match(views, /\.listing-more-row \{[\s\S]*?min-height: 38px;/);
  assert.match(views, /\.commerce-row-reserve \{[\s\S]*?min-height: 18\.2px;/);
  assert.match(views, /\.item-thumb-pending \{[\s\S]*?display: block;/);
  const priceWindow = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  assert.doesNotMatch(priceWindow, /rows\.length === 10/, 'fit no longer shrinks/re-caps the reserved list');
  assert.doesNotMatch(priceWindow, /The window should be tall enough for ten collapsed listings/);
});

test('Load more appends in place without redrawing, refitting or changing busy state', () => {
  const priceWindow = fs.readFileSync(
    new URL('../src/renderer/js/price-window.js', import.meta.url),
    'utf8'
  );
  const priceView = fs.readFileSync(
    new URL('../src/renderer/js/views/price.js', import.meta.url),
    'utf8'
  );
  const viewsCss = fs.readFileSync(
    new URL('../src/renderer/styles/views.css', import.meta.url),
    'utf8'
  );

  // The button says just "Load more" and centers its label inside the reserved
  // min-width (a plain .btn is an inline-flex that left-aligns short labels).
  assert.match(priceView, /data-action="load-more">Load more<\/button>/);
  assert.doesNotMatch(priceView, /Load \$\{[^}]*\} more|Load \d+ more/);
  const moreRule = viewsCss.match(/\.listing-more \{[\s\S]*?\n\}/);
  assert.ok(moreRule, '.listing-more rule exists');
  assert.match(moreRule[0], /min-width: 120px;/);
  assert.match(moreRule[0], /justify-content: center;/);
  assert.match(moreRule[0], /text-align: center;/);
  const rowRule = viewsCss.match(/\.listing-more-row \{[\s\S]*?\n\}/);
  assert.ok(rowRule, '.listing-more-row rule exists');
  assert.match(rowRule[0], /min-height: 38px;/);
  // Collapsed rows stay 36px, but an expanded row must not be flex-shrunk and
  // clipped inside the fixed list: it keeps its natural height and the list
  // scrolls to it (so load-more's inner-list scroll position is meaningful).
  const listingRule = viewsCss.match(/\.listings-card \.listing \{[\s\S]*?\n\}/);
  assert.ok(listingRule, '.listings-card .listing rule exists');
  assert.match(listingRule[0], /flex: none;/);
  assert.match(listingRule[0], /min-height: 36px;/);

  const loadMoreStart = priceWindow.indexOf('async function loadMore()');
  const loadMoreEnd = priceWindow.indexOf('\nfunction toggleFilter(', loadMoreStart);
  assert.ok(loadMoreStart > 0 && loadMoreEnd > loadMoreStart, 'loadMore function body found');
  const loadMore = priceWindow.slice(loadMoreStart, loadMoreEnd);

  // It fetches the next page through the same priceCheck IPC and merges/appends
  // it in the view instead of calling runCheck/draw.
  assert.match(loadMore, /window\.nyxih\.priceCheck\(/);
  assert.match(loadMore, /listingLimit: targetLimit,/);
  assert.match(loadMore, /Math\.min\(30, currentLimit \+ step\)/);
  assert.match(loadMore, /appendLoadedListings\(trade, result\)/);
  assert.match(loadMore, /appendListingRows\(root, added, ctx\)/);
  assert.match(loadMore, /updateListingsChrome\(root, \{/);
  assert.match(loadMore, /exactSelection: lastExactSelection === true/);

  // Nothing else may redraw, refit, spin, toggle the Search state, clear the
  // expanded rows, or fire a success toast.
  assert.doesNotMatch(loadMore, /runCheck\(/);
  assert.doesNotMatch(loadMore, /\bdraw\(/);
  assert.doesNotMatch(loadMore, /requestFit|fitPriceNow|fitPrice\(/);
  assert.doesNotMatch(
    loadMore,
    /ctx\.(?:busy|tradeStatus|fetchingPrices)\s*=(?!=)/,
    'load more never assigns load/search state'
  );
  assert.doesNotMatch(loadMore, /ctx\.requestId\s*=/, 'load-more previews must not match ctx.requestId');
  assert.doesNotMatch(loadMore, /openListings\.clear/);
  assert.doesNotMatch(loadMore, /buyable now/);
  assert.doesNotMatch(loadMore, /['"]good['"]/);
  assert.doesNotMatch(loadMore, /refreshRateBudget/);

  // While fetching only the button is marked busy; its label is untouched.
  const busyStart = priceWindow.indexOf('function setLoadMoreBusy(button, busy)');
  const busyEnd = priceWindow.indexOf('\nfunction loadMoreIsCurrent(', busyStart);
  assert.ok(busyStart > 0 && busyEnd > busyStart, 'setLoadMoreBusy body found');
  const busy = priceWindow.slice(busyStart, busyEnd);
  assert.match(busy, /button\.disabled = Boolean\(busy\)/);
  assert.match(busy, /setAttribute\('aria-busy', 'true'\)/);
  assert.match(busy, /removeAttribute\('aria-busy'\)/);
  assert.doesNotMatch(busy, /textContent|innerText|innerHTML/);

  // Rapid double clicks and stale responses are guarded by an identity token.
  assert.match(loadMore, /if \(activeLoadMore && activeLoadMore\.trade === trade && activeLoadMore\.generation === generation\)/);
  assert.match(loadMore, /if \(!loadMoreIsCurrent\(token\)\)/);
  assert.match(loadMore, /result\.reason === 'superseded'/);
  const guardStart = priceWindow.indexOf('function loadMoreIsCurrent(token)');
  const guardEnd = priceWindow.indexOf('\nasync function loadMore(', guardStart);
  assert.ok(guardStart > 0 && guardEnd > guardStart, 'loadMoreIsCurrent body found');
  const guard = priceWindow.slice(guardStart, guardEnd);
  assert.match(guard, /token\.generation === checkGeneration/);
  assert.match(guard, /ctx\.trade === token\.trade/);
  assert.match(guard, /!ctx\.dirty/);
  assert.match(guard, /!ctx\.manualOpen/);
  assert.match(guard, /ctx\.tradeStatus !== 'loading'/);
  assert.match(guard, /!ctx\.busy/);

  // A redraw caused by something else while the fetch is running (e.g. a row
  // expand) keeps only the Load more button busy.
  assert.match(priceWindow, /activeLoadMore\.trade === ctx\.trade/);
  assert.match(priceWindow, /activeLoadMore\.generation === checkGeneration/);
  assert.match(priceWindow, /setLoadMoreBusy\(root\.querySelector\('\.listings-card \[data-action="load-more"\]'\), true\)/);

  // Errors re-enable the button and toast; they never rebuild the card.
  assert.match(loadMore, /setLoadMoreBusy\(root\.querySelector\('\.listings-card \[data-action="load-more"\]'\), false\)/);
  assert.match(loadMore, /toast\(error\?\.message \|\| 'Could not load more listings\.', 'error'\)/);
});

test('listing append helpers keep rows in place, reveal the new page and reserve the button row', () => {
  const priceView = fs.readFileSync(
    new URL('../src/renderer/js/views/price.js', import.meta.url),
    'utf8'
  );

  const appendStart = priceView.indexOf('export function appendListingRows(panel, listings, ctx)');
  const appendEnd = priceView.indexOf('\nexport function updateListingsChrome(', appendStart);
  assert.ok(appendStart > 0 && appendEnd > appendStart, 'appendListingRows body found');
  const append = priceView.slice(appendStart, appendEnd);
  // Insertion only: no innerHTML replacement of the list, and the new rows get
  // their handlers bound (existing rows are not rebound, so a second click on
  // them cannot double-toggle). The fixed list viewport sits above the Load
  // more button, so the inner list scrolls to the first appended row; the
  // window/outer scroll are never touched.
  assert.match(append, /list\.insertAdjacentHTML\('beforeend', html\)/);
  assert.match(append, /const firstExisting = list\.querySelector\('\.listing'\)/);
  assert.match(append, /const before = list\.querySelectorAll\('\.listing'\)\.length/);
  assert.match(append, /const rows = \[\.\.\.list\.querySelectorAll\('\.listing'\)\]\.slice\(before\)/);
  assert.match(append, /bindListingRows\(rows, ctx\)/);
  assert.match(append, /const anchorTop = firstExisting \? firstExisting\.offsetTop : 0/);
  assert.match(append, /list\.scrollTop = Math\.max\(0, rows\[0\]\.offsetTop - anchorTop\)/);
  assert.doesNotMatch(append, /innerHTML\s*=|replaceChildren|scrollTop = 0|requestFit|draw\(/);
  assert.doesNotMatch(append, /price-scroll|window\.scroll|scrollIntoView/);

  const chromeStart = priceView.indexOf('export function updateListingsChrome(');
  const chromeEnd = priceView.indexOf('\nexport function bindListingRows(', chromeStart);
  assert.ok(chromeStart > 0 && chromeEnd > chromeStart, 'updateListingsChrome body found');
  const chrome = priceView.slice(chromeStart, chromeEnd);
  // The chip says "N shown"; when there is no next page the button is removed
  // from the DOM but the 38px reserved row stays (never row.remove()).
  assert.match(chrome, /chip\.textContent = listingsChipText\(shown, listingOrder\)/);
  assert.match(chrome, /row\.replaceChildren\(\)/);
  assert.match(chrome, /row\.classList\.add\('listing-more-reserve'\)/);
  assert.match(chrome, /row\.setAttribute\('aria-hidden', 'true'\)/);
  assert.doesNotMatch(chrome, /row\.remove\(|\.listing-more-row'\)\.remove|hidden = true/);
  assert.doesNotMatch(chrome, /requestFit|fitPrice/);
});
