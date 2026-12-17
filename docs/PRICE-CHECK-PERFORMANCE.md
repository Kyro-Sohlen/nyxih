# Price Check speed and first-click fix

**Date:** 2026-12-15  
**Scope:** Price Check popup — Search click handling and latency (0.103.5)

## What was reported

1. After changing anything in Price Check, the first click on **Search** did not
   work; a second click was needed.
2. Receiving a price and loading the stats took noticeably longer than Awakened
   PoE Trade.

## Evidence from the real app

`price-debug.log`, `copy-debug.log` and `rate-limit.json` in `%APPDATA%\Nyxih`
record real checks, stage timestamps and GGG rate-limit budgets. The local
parse/stats/items work is fast; the wait was in network requests and one old
blocking ordering step.

| Check (local time, 2026-12-15) | Total | Breakdown |
| --- | --- | --- |
| 20:13:08 | 167 ms | search cached (10 ms), one fetch (~50 ms), post-fetch ~50 ms |
| 20:13:10 | 168 ms | search cached (10 ms), one fetch (~50 ms), post-fetch ~50 ms |
| 20:32:09 | 2,303 ms | search 439 ms, two parallel fetch chunks 312 ms / 765 ms, **~996 ms after the last chunk** |
| 20:32:20 | 1,287 ms | search 444 ms, two fetch chunks 316 ms / 707 ms, post-fetch ~50 ms |
| 20:32:22 | 143 ms | cached search/fetch result |
| Every check | — | copy from game 90–200 ms; parse + stats + items 45–70 ms |

The ~996 ms gap on the 20:32:09 check was the old `orderListingsByChaos` wait:
when a check mixed currencies (for example chaos + divine), it waited up to
**900 ms** for GGG's bulk-exchange rates before showing the listings. The
20-listings default also forced **two** fetch requests, so every first check
waited for the slower chunk.

## Root causes

### 1. First Search click lost after editing (confirmed)

The old flow:

1. A min/max (or roll) input has focus.
2. The player presses the mouse on **Search**. On mousedown, the input blurs and
   fires `change`.
3. `change` called `setMin`/`setMax` → `markDirty()` → `draw()` → `root.innerHTML
   = render(ctx)`, replacing the whole form, including the Search button that
   the mouse was still down on.
4. mouseup lands on the new button; the browser does not deliver a click to the
   old one. Result: the first click only committed the value; a second click was
   needed to actually search.

Filter toggles had a related inconsistency: the stat checkboxes only marked the
search dirty, but sockets/ilvl/exact-base/links/granted-skill/corrupted/
non-corrupted/mode toggles silently started a request immediately. That made the
Search button appear unresponsive while the hidden request ran and spent GGG
rate-limit budget on every toggle.

### 2. Two fetch requests before the first price

The default was 20 listings. GGG's fetch endpoint accepts at most 10 ids per
request, so every first check issued two requests and waited for the slower one.
The popup only fits ten collapsed listings anyway; the rest were already below
the scroll and only reachable via “Load 10 more”.

### 3. Blocking chaos-rate wait

Mixed-currency listings waited up to 900 ms for bulk-exchange rates before the
price was returned. With a cold/partial rate file (the existing cache had
exalted/chance but not divine) this happened on normal checks.

### 4. Fetch cache keyed to the old query id

Changing a min/max or toggling a stat changes the search query id. The fetch
cache was keyed by `queryId + chunk`, so even when the search returned the same
top listing ids, every listing payload was fetched again.

### 5. Serial post-fetch work

Currency icons, rich GGG card extras and chaos-value ordering ran one after
another after the fetch.

### 6. GGG search latency itself

The first POST to `/api/trade/search` took 345–1,650 ms in the logged checks;
a cached search took ~10 ms. That network round-trip cannot be removed locally.
Awakened also has to ask GGG; the wins here are eliminating the extra requests
and waits around it. The diagnosis used the recorded real checks above and
offline tests; the single controlled post-fix live check is recorded below.

## Changes in 0.103.5

### First Search click + consistent explicit search

- `markDirtyLight()` updates the Search button in place (`Search •`, enabled)
  and **never replaces the form DOM**. Min/max inputs, sliders and roll fields
  use it (`setMin`, `setMinLive`, `setMax`, `setMaxLive`), so blur/change no
  longer tears down the button under the mouse. The button survives and the
  click runs the search.
- `[data-min]` / `[data-max]` inputs also update the pending state live on
  `input`, so Search and Enter always use the value currently typed.
- All filter toggles now match the stat checkboxes: they mark the search dirty
  and wait for **one** Search click. This covers sockets, ilvl, exact base,
  links, granted skill, corrupted, non-corrupted and stats/base mode. Only
  explicit actions still auto-run: new item, league change, unique chooser,
  Widen, Load more.
- While a search is in flight, the Search button reads **Searching…** and the
  rows show the existing spinner; old listings stay visible until the new
  result replaces them.

### First price: one search + one fetch

- `LISTING_DEFAULT` is now **10** (was 20) and the renderer/main defaults match.
  `Load 10 more` requests the next batch on demand.
- Result: first checks need one search POST and one fetch GET instead of two
  parallel fetches. The 20:32:09 example's 439 ms search + 312 ms first chunk
  + ~50 ms mapping would be ~0.8 s instead of 2.3 s; the 20:32:20 example drops
  from ~1.29 s to ~0.8 s, before cache hits.

### Listing payload reuse across changed filters

- New `listingEntryCache` (5-minute TTL, 800 listing payloads) keyed by
  `game | league | listing id`.
- `fetchListingResults` first reuses the exact query+chunk response, then
  already-known listing ids from any earlier search, and requests **only the
  missing ids** (never caching a partial response as a full chunk). A new
  query that returns the same top ids needs **zero** fetch requests; one new id
  needs one small fetch.
- `onProgress('fetch-cache-hit')` records cache-only chunks in diagnostics.

### No blocking chaos ordering

- `readChaosRateCache` reads memory/disk synchronously and is used by
  `orderListingsByChaos`. If the rates are valid, listings are sorted by chaos
  value immediately; if missing, GGG's official order is shown immediately and
  missing rates are warmed once per league in the background (`warmChaosRates`)
  for the next check. `CHAOS_RATE_WAIT_MS` is gone.

### Post-fetch work in parallel

- Icons, rich GGG card extras (`attachGggCardExtras`) and chaos ordering now
  overlap (`Promise.all([iconsPromise, extrasPromise])` after mapping) instead
  of running in series.

## What to expect

- Changing a min/max and clicking **Search** once now runs the search; no
  second click, no hidden auto-search from toggling filters.
- The first check still depends on GGG's search POST (hundreds of ms, sometimes
  ~1 s) plus one fetch; the 2-second worst case from two fetches + the 900 ms
  chaos wait is gone.
- Tweaking filters where most of the top listings are unchanged should now
  mostly cost only the search request (or be instant if the exact query was
  already cached); listings already seen are not fetched again.
- Control clicks (“Load 10 more”, Widen, league change) still issue a search as
  expected and obey the existing GGG rate limiter.

## Controlled live verification (post-fix)

One controlled check was run against the real PoE 2 trade API with a cached
fixture item (`Volatile Wand`, Conquerors of Wraeclast), two queries six seconds
apart, using a temporary rate-limit state file so the user's saved budget was
not touched. Only one real search POST and one fetch GET were issued:

| Query | Total | Breakdown |
| --- | --- | --- |
| first query (10-listing default) | **798 ms** | parsed 59 ms, search→fetch 396 ms, one fetch 291 ms, mapping ~50 ms; 10 listings returned |
| second query (`widenLevel=1`, new query) | **85 ms** | cached search + known listing payloads; no network fetch; chaos-value ordering from warmed rates |

The 2.3 s worst case in the pre-fix log was 20 listings (two fetch chunks) plus
the ~996 ms chaos wait; the first query above now returns the first ten listings
in under a second. The second query shows path reuse: when GGG returns the same
top listings for a changed query, the fetch is skipped entirely.

## Verification

- `test/price-latency.test.mjs` (3 tests): 10-listing default, listing payload
  reuse across query ids (including partial missing-id fetch and full cache
  hit), and chaos ordering timing with cold vs warm cache.
- `test/price-ggg-and-updates.test.mjs` updated for parallel extras/icons.
- Startup smoke:
  - edits a min field, dispatches change, asserts the Search button is the same
    DOM node and dirty, sends one **real** mouse click, and asserts exactly one
    price-check call started and the dirty flag cleared;
  - clicks a filter toggle, asserts no request starts and Search shows dirty,
    then one real Search click starts exactly one check.
- At 0.103.5: full matrix 294/294; audit 98 checks (now 296/296 and 100 checks
  with the 0.103.6 lens tests). No live GGG requests were made for the
  automated tests; the two controlled live queries above are the only live
  requests and are recorded separately from the user's rate-limit state.

## Not done / possible next steps

- Search POST latency is GGG-side; a persistent warm HTTP connection or
  cross-restart search/fetch cache could shave more, but both add complexity and
  restart-stale prices. The current changes remove everything app-side that was
  avoidable without changing the search service.
- If a filter tweak returns a mostly-new set of listing ids (for example a very
  different roll range), the entry cache cannot help; the check is still one
  search + one fetch.

## Display latency follow-up (0.110.4)

**Reported:** checking itself feels fast, but the popup display still feels
slower than Awakened PoE Trade.

Real logs from earlier runs showed the local work was fast: copy 90–200 ms,
parse/stats/items 45–70 ms; the avoidable delay was in the popup's display
pipeline:

- `signalPriceReady()` held the hidden window for a fixed **150 ms** after a
  `requestAnimationFrame` before telling main to show it.
- A normal check drew the loading card twice before first paint.
- Preview and result height fits were debounced by 80 ms.
- The first hotkey created and booted the price window on the critical path.
- Native ownership was requested only after paint, not in parallel with copy.
- Every state broadcast redrew the compact card even when game/league were
  unchanged.

0.110.4 changes:

- First paint is event-driven: main is signalled after the parsed preview (or
  first result/manual card) is painted and fitted, with immediate fit. A 140 ms
  fallback shows the loading card if parsing is slow.
- One loading draw per check; result fit is immediate after a shown preview.
- The hidden price window is pre-warmed 4 s after the startup data warm-up
  (first paint of the Companion is untouched) and pre-owned.
- Ownership runs before the copy step and is awaited together with first paint.
- State broadcasts only redraw when game profile or league changed.
- `hotkey-debug.log` records `price-timing` (`ensureMs`, `copyMs`,
  `readyAfterBeginMs`, `ownershipMs`, `showMs`); source smoke prints
  `SMOKE_PRICE_OPEN`.

Controlled smoke measurement (mocked result, no copy or network; pre-warm is
skipped in smoke so first open includes window creation):

| Open | Before | After |
| --- | --- | --- |
| First open (includes window load) | 301 ms | 209–239 ms |
| Reopen (window already loaded) | 164 ms | 56–57 ms |

The real first check also saves the window boot through pre-warm. The copy step
and GGG search/fetch remain unchanged; those are not display latency. Source
smoke also verifies 85 captures, the full theme/Appearance flow, Search,
Services, Price and the prior lens checks. Unit coverage adds two contracts in
`test/price-latency.test.mjs` pinning event-driven readiness, one loading draw,
immediate result fit, pre-warm and ownership-before-copy.

## Immediate item + stats follow-up (0.110.5)

**Correction to 0.110.4 measurement:** the `164 → 56 ms` number measured the
popup appearing with a **mocked result** in smoke, not the real loaded
stats/prices. The user was right that the real check still took 3–4 s to show
prices.

Real 0.110.4 logs showed why:

| Press (local, 2026-12-17) | Copy | GGG search | GGG fetch | Prices visible |
| --- | --- | --- | --- | --- |
| 18:18:28 | 175 ms | 1.85 s | 1.83 s | ~4.1 s |
| 18:18:42 | 696 ms | 2.00 s | 1.92 s | ~4.8 s |
| 18:17:33 (Search click) | — | 1.45 s queue + 1.6 s | cached | ~3.2 s |

Direct probes from this machine (simple query, fresh connection): search
1.2–1.4 s, fetch 0.9–1.2 s. The two GGG round trips are inherent to the trade
API; APT uses the same search + fetch. Measured app-side problems:

- Renderer `waitForBudget` waited for search/fetch cooldown **before starting
  local parsing**, so preview could be held behind the budget.
- Background chaos-rate exchange calls (each ~1.7 s) shared one global request
  chain with search/fetch; a Search click queued 1.45 s behind them.
- The parsed preview rendered an empty listings card ("No priced listings came
  back") while the fetch was still running.

0.110.5 changes:

1. `client.js` emits an **item-only preview** right after parse (`itemOnly`,
   `fetching`), before trade-stat mapping; live probe: 8 ms. The full filter
   preview arrived at 61 ms.
2. `price-window.js` signals first paint on that item-only preview. `price.js`
   renders the item card + raw copied stats (quality/defences/mods) and
   "Reading stats and fetching prices…". The full preview replaces it with
   stat rows, **Searching…** and **Fetching live listings…** until the result.
3. Removed the renderer pre-parse `waitForBudget()`; budget enforcement stays in
   the request layer, and the >5 s block rule still returns the rate-limited
   preview. Local item/stats preview is never held for the network budget.
4. `http.js` queues are per policy; search, fetch and exchange no longer wait
   on each other. Exchange warm-up is delayed 900 ms after a result.

Verified with a real-`price.html` renderer harness: raw stats and loading row
appear in the item-only state and readiness fires once; full preview shows 7
stat rows + Searching… + loading…; result shows listings and clears loading.
Live probe: itemOnly 8 ms, full preview 61 ms, total check 1.89 s. Source smoke:
85 captures, `SMOKE_OK`, `SMOKE_PRICE_OPEN` first 197 ms / reopen 55 ms.

Real 0.110.5 usage in the installed app (18:38 CET):

| Press | Copy | Window shown | Search | Fetch | Prices visible |
| --- | --- | --- | --- | --- | --- |
| 18:38:10 | 150 ms | **0.33 s** | 0.66 s | 0.31 s | 1.33 s |
| 18:38:18 | 151 ms | **0.33 s** | 0.53 s | 0.33 s | 1.20 s |

In both runs the window with the item/stats preview was visible before the fetch
request started. GGG happened to be fast for those two checks; when its search
or fetch takes 1.8–2.0 s each, prices still take that long, but the window, item
and stats no longer wait for them.

Remaining limit: prices still need GGG search + fetch, typically ~2–4 s on this
connection. The window, item and stats no longer wait for them; any further
reduction would need a faster price source for specific item classes (for
example poe.ninja estimates) rather than the official listing flow.

## Remove the loading-flash fallback (0.110.6)

The 0.110.5 preview still sometimes opened as a full-height **"reading
clipboard…"** card with no item. Real logs showed the copy was 95–191 ms and
`readyAfterBeginMs` was 146–203 ms, right around the **140 ms
`scheduleReadyFallback`** timer. That fallback fired while the item-only
preview was still being fitted (DOM measure → fit IPC → animation frame), so
main revealed the pre-sized 840 px window before the item/stats paint was
ready. The label was also wrong: `price-begin` is sent only after the copy
finished.

0.110.6 removes the short fallback completely. First paint now comes only from
the painted and fitted item/stats preview, full filter preview, first result/
error, or copy-failed manual card; main's 600 ms timeout is the last-resort
safety net. Loading text says "reading the item" for the hotkey path and
"reading clipboard" only for the manual clipboard button.

Harness with a delayed preview: 300 ms after `price-begin` the ready count is
**0** and no loading window is revealed; once the item preview arrives, ready
fires once, 10 raw stats render, fit 444; full preview shows filters +
Searching… + Fetching live listings…; final result shows listings. Source logs
after the fix should show `shown` with an item-sized window height and no
preview-less reveal.

## Magic base resolution + first-press stall (0.110.7)

Two separate problems surfaced with a magic dagger:

1. **Base implicit + local/global crit twin.** Real magic copy has only the
   affixed name line (`Wicked Obsidian Dagger of Menace`) and no separate base
   line. The parser stored the whole name as `baseType`, so the base was not
   resolved before base implicits and stat twins were classified: Obsidian
   Dagger's bleeding implicit was unmatched and the 15% increased Critical Hit
   Chance suffix picked the global crit stat (`explicit.stat_587431675`) and
   returned no listings. Resolving the base from GGG's item list immediately
   after parsing (before implicit/stat classification) fixes both:
   `baseType = Obsidian Dagger`, `baseImplicit = Ambushing Hits with this
   weapon inflict Bleeding`, `unmatched = []`, crit id
   `explicit.stat_2375316951`. A live probe of the dagger returned 10 listings /
   360 total with the enabled query `weapon.dps=55`, `weapon.aps=1.7`,
   `weapon.crit=17.1`, `explicit.stat_1509134228=66`,
   `explicit.stat_2375316951=15`.
2. **First press still showed the loading card.** At 18:00:22 the first
   check after idle had `readyAfterBeginMs = 614 ms`, just over the 600 ms
   loading fallback; the hidden price renderer had deferred its readiness
   animation frame and the fit round-trip. 0.110.7 wakes the renderer while the
   copy runs (`price-begin { pending: true }`), starts the fit IPC immediately
   but caps the wait at 40 ms, caps the readiness frame wait at 40 ms, and moves
   the last-resort reveal to 1500 ms. The window now shows the painted item/
   stats without a full-height loading flash.

Regression coverage: `test/price-ggg-and-updates.test.mjs` now rebuilds the
user's magic dagger copy (no base line) and asserts base, implicit, unmatched,
local crit id and enabled filters. `test/price-latency.test.mjs` pins the capped
readiness, pending wake-up and 1500 ms fallback. Full suite: 506 pass.

## The preview never reached the window (0.110.8)

0.110.7's timing changes could not help because the preview events themselves
were never delivered. The price-check IPC handler was declared as
`async (_event, payload = {})` while `onParsed` used
`event.sender.send('nyxih:price:parsed', ...)`. That threw
`ReferenceError: event is not defined`; the client wraps `onParsed` in a
try/catch, so the error disappeared silently and the window never received an
item-only or filter preview. It could only open with the final result or the
loading timeout — matching the 1509–1510 ms `readyAfterBeginMs` /
`readyByTimer: true` logs at 18:24.

0.110.8 renames the handler parameter to `event`. Real normal-path check with
the user's dagger text: item-only `preview-sent` at 18:32:44.215, renderer
received it (`match: true`), `ready-sent` at 44.377, **`readyAfterBeginMs: 286`,
`readyByTimer: false`**, window shown at 44.434. That is the item/stats preview
opening before the trade fetch finishes; prices then fill in.

## Fixed listings area and in-place Load more (0.110.9–0.110.10)

0.110.9 stops the listings area from scaling with the result count:
`.listings-card .listing-list` is a fixed 396 px viewport (10 rows × 36 px +
9 × 4 px gaps), the item-icon slot and buyable-count row are reserved during
preview, and the Load more row always keeps 38 px. Preview and final fit heights
matched in the renderer harness (2 listings 952/952, 0 listings 952/952, 10
listings 998/998, 20 listings 998/998 with the list scrolling inside).

0.110.10 removes the full redraw from Load more. The old path called
`runCheck()`: it set `ctx.busy`, rebuilt the whole popup (`draw()`) before and
after the request, reset the inner list scroll and ran the fit/ready path — the
visible “whole window reloads once” flicker. Now `loadMore()` fetches the next
page directly (`priceCheck` with `listingLimit + 10`), keeps the existing DOM
nodes and `ctx.trade` until the response, appends only unseen listing ids with
`insertAdjacentHTML`, binds handlers only on the new rows, scrolls the inner
list to the new rows (rows 11–20, then 21–30), and updates only the “N shown”
chip and Load more row. `.listings-card .listing` also gets `flex: none` so an
expanded row keeps its full GGG description inside the fixed list instead of
being flex-shrunk to 36 px.
No `draw`, no `busy`, no spinner, no `fitPrice`, no success toast. Rapid double
clicks and stale responses are ignored via an in-flight token tied to
`ctx.trade` and `checkGeneration`.

Regression coverage: `test/price-latency.test.mjs` pins the append-only path
(no `runCheck`/`draw`/fit/busy/toast, centered **Load more**, reserved row,
stale-response guards); `test/price-ggg-and-updates.test.mjs` covers the
append/chrome helpers and markup.

## 20 up front, no Load more (1.0.1)

1.0.1 replaces the 10-plus-Load-more flow with the Awakened-style first page:
`LISTING_DEFAULT` and `LISTING_MAX` are both **20**, IPC clamps to 10–20 with a
default of 20, and every renderer entry path requests 20. `fetchListingResults`
already splits ids into `FETCH_BATCH = 10` chunks and runs them through
`Promise.allSettled`, so the first check issues two ten-listing fetch batches in
parallel. The Load more button, reserved row, append helpers and busy/stale
guards were removed; the fixed ten-row viewport scrolls through the 20 rows.
Preview and final fit heights remain identical and drop by 38 px (the removed
Load more row).

APT comparison: APT displays 20 rows and fetches the first two ten-listing
batches in parallel. It only fetches more than 20 internally when
seller/price grouping leaves fewer than 7 ungrouped or 10 grouped prices, to
pad the 20 visible rows (up to 100 fetched). Nyxih lists every listing, so
hidden padding would only spend GGG's fetch budget on duplicates; 20 upfront
with no grouping is the simpler equivalent.

Renderer harness (1.0.1): initial request `listingLimit: 20`; no load-more row
or button; preview/final fit 914/914 (2 listings), 914/914 (0), 960/960 (20);
card 450.19 px; list 396 px; 20 rows client 396 / scroll 796; 0 errors.
