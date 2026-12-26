import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const client = require('../src/main/trade/client.js');
const { TtlCache } = require('../src/main/trade/cache.js');

test('Price Check fetches 20 listings up front in two parallel ten-listing batches', async () => {
  assert.equal(client.LISTING_DEFAULT, 20);
  assert.equal(client.LISTING_MAX, 20);
  assert.equal(client.clampListingLimit(undefined), 20);
  assert.equal(client.clampListingLimit(5), 10);
  assert.equal(client.clampListingLimit(10), 10);
  assert.equal(client.clampListingLimit(20), 20);
  assert.equal(client.clampListingLimit(30), 20);

  // Twenty ids become two ten-listing fetch chunks; both are in flight at the
  // same time (Awakened-style first page), and the combined order is stable.
  const entryCache = new TtlCache({ ttlMs: 60_000, max: 100 });
  const calls = [];
  let inFlight = 0;
  let peak = 0;
  const request = async (url) => {
    calls.push(url);
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await new Promise((resolve) => setTimeout(resolve, 15));
    inFlight -= 1;
    const ids = url.split('/fetch/')[1].split('?')[0].split(',').filter(Boolean);
    return { json: { result: ids.map((id) => ({ id })) } };
  };
  const ids = Array.from({ length: 20 }, (_, index) => `id-${index}`);
  const fetched = await client.fetchListingResults(
    ids,
    'thirty-listing-q1',
    'poe2',
    () => {},
    { league: 'LatencyTestLeague', request, entryCache }
  );
  assert.equal(calls.length, 2);
  assert.equal(peak, 2, 'both ten-listing fetch batches run in parallel');
  assert.deepEqual(fetched.entries.map((entry) => entry.id), ids);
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
      JSON.stringify({
        at: Date.now(),
        version: client.CHAOS_RATE_CACHE_VERSION,
        rates: { chaos: 1, divine: 200, exalted: 0.01 }
      }),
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

test('cached poe.ninja Currency rates sort 3-5 chaos before a 1 divine listing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-ninja-rates-'));
  try {
    const league = 'NinjaRateTest';
    const overview = {
      core: { primary: 'divine', secondary: 'chaos', rates: { chaos: 19.33, exalted: 275.6 } },
      lines: [
        { id: 'divine', primaryValue: 1 },
        { id: 'chaos', primaryValue: 1 / 19.33 },
        { id: 'exalted', primaryValue: 1 / 275.6 }
      ]
    };
    fs.writeFileSync(
      path.join(dir, 'ninja-poe2-ninjaratetest-currency.json'),
      JSON.stringify({ at: Date.now(), json: overview }),
      'utf8'
    );
    const listings = [
      { id: 'divine', price: { amount: 1, currency: 'divine' } },
      { id: 'chaos-3', price: { amount: 3, currency: 'chaos' } },
      { id: 'chaos-5', price: { amount: 5, currency: 'chaos' } }
    ];
    const ordered = await client.orderListingsByChaos(listings, {
      game: 'poe2',
      league,
      cacheDir: dir,
      warm: false
    });
    assert.equal(ordered.ordering, 'chaos-value');
    assert.deepEqual(
      ordered.listings.map((entry) => entry.id),
      ['chaos-3', 'chaos-5', 'divine']
    );
    const rates = client.readChaosRateCache({ game: 'poe2', league, cacheDir: dir });
    assert.equal(rates.chaos, 1);
    assert.equal(rates.divine, 19.33);
    assert.ok(Math.abs(rates.exalted - 19.33 / 275.6) < 1e-9);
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
  assert.match(
    parsed,
    /if \(preview\.itemOnly && ctx\.trade\?\.ok && !ctx\.trade\.itemOnly\) return;/,
    'explicit re-search keeps the full view instead of flashing the item-only preview'
  );
  const finallyBlock = source.slice(source.indexOf('} finally {', source.indexOf('async function runCheck')));
  assert.match(finallyBlock, /if \(!readySignaled\) \{[\s\S]*finishInitialPaint\(\)/);
  assert.match(finallyBlock, /requestFit\(\{ immediate: true \}\)/);
});

test('price window is created on demand, with ownership overlapping the copy step', () => {
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /schedulePriceWindowWarmup\(/);
  assert.match(main, /async function openPriceCheck/);
  assert.match(main.slice(main.indexOf('async function openPriceCheck')), /ensurePriceWindow\(\)/);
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
  assert.match(price, /price-initial-pending/);
  assert.doesNotMatch(price, /result\.itemOnly\s*\?\s*rawStatsHtml/);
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

test('normal listings keep a fixed 10-row lower area with no Load more control', () => {
  const views = fs.readFileSync(new URL('../src/renderer/styles/views.css', import.meta.url), 'utf8');
  const listRule = views.match(/\.listings-card \.listing-list \{[\s\S]*?\n\}/);
  assert.ok(listRule, 'listings card list rule exists');
  assert.match(listRule[0], /min-height: calc\(10 \* 36px \+ 9 \* 4px\);/);
  assert.match(listRule[0], /max-height: calc\(10 \* 36px \+ 9 \* 4px\);/);
  assert.match(listRule[0], /overflow-y: auto;/);
  assert.match(views, /\.listings-card \.listing \{[\s\S]*?flex: none;[\s\S]*?min-height: 36px;/);
  assert.match(views, /\.listings-card \.listing-head \{[\s\S]*?height: 34px;/);
  assert.match(views, /\.commerce-row-reserve \{[\s\S]*?min-height: 18\.2px;/);
  assert.match(views, /\.item-thumb-pending \{[\s\S]*?display: block;/);
  assert.doesNotMatch(views, /\.listing-more-row|\.listing-more \{/, 'no Load more row/button styles remain');

  const priceView = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  assert.doesNotMatch(priceView, /data-action="load-more"|listing-more|Load more|appendLoadedListings|appendListingRows|updateListingsChrome/);
  const priceWindow = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  assert.match(priceWindow, /listingLimit: 20,/);
  assert.doesNotMatch(priceWindow, /loadMore|appendLoadedListings|appendListingRows|updateListingsChrome|activeLoadMore|lastExactSelection/);
  assert.doesNotMatch(priceWindow, /rows\.length === 10/, 'fit no longer shrinks/re-caps the reserved list');
  assert.doesNotMatch(priceWindow, /The window should be tall enough for ten collapsed listings/);
});

test('Price Check requests 20 listings on first load and has no Load more path', () => {
  const priceWindow = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  const priceView = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  const clientSrc = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');

  // The state default, new-item path, runCheck, manual-use preview and option
  // parser all request the 20-listing first page; no entry path still asks for 10.
  assert.match(clientSrc, /const LISTING_DEFAULT = 20;/);
  assert.match(clientSrc, /const LISTING_MAX = 20;/);
  assert.match(priceWindow, /^  listingLimit: 20,$/m);
  const limit20 = priceWindow.match(/listingLimit: (?:ctx\.listingLimit \|\| )?20/g) || [];
  assert.ok(limit20.length >= 4, `all price-check entry paths request 20 (got ${limit20.length})`);
  assert.match(priceWindow, /priceCheck\(\{ itemText: text, enabledIds: undefined, mins: \{\}, maxs: \{\}, widenLevel: 0, listingLimit: 20, immediate: true \}\)/);
  assert.doesNotMatch(priceWindow, /listingLimit: (?:ctx\.listingLimit \|\| )?10\b/, 'no path still requests the old 10-listing page');
  assert.doesNotMatch(priceWindow, /Math\.min\(30, currentLimit \+ step\)/, 'no Load more target-limit step remains');

  // No Load more button, handler, append helper or busy-state machinery remains.
  for (const [name, src] of [['price-window', priceWindow], ['price view', priceView]]) {
    assert.doesNotMatch(src, /loadMore|appendLoadedListings|appendListingRows|updateListingsChrome/, name);
    assert.doesNotMatch(src, /data-action="load-more"|listing-more|Load more/, name);
  }
  assert.doesNotMatch(priceWindow, /activeLoadMore|lastExactSelection|setLoadMoreBusy/);
  assert.match(priceView, /listingsChipText\(result\.listings\.length, result\.listingOrder\)/);
  assert.match(priceView, /class="listing-list"\>/);
});
