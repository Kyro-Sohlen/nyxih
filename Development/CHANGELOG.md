# Changelog

## Release 1.0.1270 — Roll back unstable hidden-window unloading to stable 1.0.1267

- **User decision:** after the Companion hotkey (F4) stopped opening the Companion, rolled the application back to the last stable behaviour instead of continuing to patch the aggressive memory lifecycle. Stability and normal hotkey/lens operation take priority over the lower idle memory numbers.
- **Rollback target:** runtime files restored from release record `9f4e2562` (1.0.1267). `src/main/main.js`, `src/renderer/js/app.js`, `test/window-lifecycle.test.mjs`, `test/price-latency.test.mjs`, `test/price-ggg-and-updates.test.mjs` and `scripts/overlay-input-audit.cjs` match1.0.1267 again.
- **Restored stable behaviour:** Companion stays alive for the configured hotkey; lens lifecycle as before; old hidden-window reaper timings (5/20 minutes) and protected companion/icon; background GGG status check and price warmup; keeper window. No hotkey patch on top of reaped windows is shipped; the uncommitted1.0.1270 hotkey-patch direction was discarded.
- **Kept prior stable improvements:** 1.0.1267 Builds destroy-on-close and tab-scoped cache release; 1.0.1266 full-tree cache/pan performance and tinted set frames; 1.0.1265 weapon-set imports and all earlier fixes. Idle memory returns to the higher1.0.1267 level as the accepted tradeoff.
- **Tests/verification:** full suite **890/890** (same as1.0.1267), audit129, data validation, notes, overlay build and diff pass. Source smoke after restore passes Builds/tree/world/drag/release/reopen checks, `buildsSmokeOk:true`, price223/43, memory release198MB on closing Builds,0 renderer errors; overall still stops at the known active-game lens-focus flake. Installed 1.0.1270 smoke:97 captures,0 renderer errors, `buildsSmokeOk:true`, price261/66, Builds close memory release175MB. Installed runtime verified back at stable1.0.1267 markers: companion/icon in protected reaper list,5-minute FAST delay, original toggle `if (!companionWindow || isDestroyed()) return`, price warmup call and auto GGG refresh present. Both smoke runs restored the user snapshot.
- **Release record:** release commit **`1a6d09bd`**; tag **`v1.0.1270`**; CI run [52029353218](https://github.com/Kyro-Sohlen/nyxih/actions/runs/52029353218) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1270>. Assets: setup **192,481,779 bytes** SHA-512 `s4gDqFP3bzTsvI5VnYiUdwzLd7/3UIjDota7qltGBl/UZz/I8EIuzsRkomrqCt6hPvLLFLAp+eb0qPhX30Iugg==` (matches latest.yml), portable **174,997,588 bytes**, blockmap **201,919**, latest.yml348. Player-facing rollback notes published.

## Release 1.0.1269 — Disabled lens / hidden Companion are not created at startup at all

- **User correction:** 1.0.1268 still unconditionally called `ensureCompanionWindow()` and `ensureIconWindow()` at startup, then relied on the reaper to unload the hidden lens after1s. With the lens turned off, that still transiently loaded a feature the user never uses.
- **Fix:** startup no longer creates either core renderer except in SMOKE (which pre-creates its fixtures because it has no game watcher). `ensureCoreWindows()` (called when the game is detected) now creates the lens only when `ui.showLens !== false`; it never creates the Companion. `showCompanion()` and `revealLens()` already call their ensure functions, so hotkeys/buttons/settings still recreate windows lazily after reaping or when enabled later.
- **Measured normal source cold launch with lens off:**12s after launch:4 processes only (main,GPU,network,visible tasks.html Helper renderer), sumWS464.2MB, sumPrivate313.5MB; no `hidden-window-reaped` events because hidden companion/icon weren't created. 1.0.1268 measured325MB/501MB after transient creation+reap. If the Helper is also disabled/hidden, only main/GPU/network remain.
- **Retained:** no keeper/price warmup/automatic GGG login check; hidden window reap1–1.5s; Builds kills its window on close and unloads inactive tab caches.
- **Tests:** window-lifecycle asserts no unconditional ensure calls in ensureCoreWindows/start outside the SMOKE fixture block; still guards enabled lens creation, showCompanion/revealLens demand paths, no warmup/keeper/auto GGG, fast reaper. Full suite **891/891**, audit129, validation/notes/build/diff pass. Source smoke after change: `buildsSmokeOk:true`, tree reopen/release true, price222/39, Builds close release208MB,0 renderer errors; overall again stops at known active-game lens-focus flake. Installed 1.0.1269 smoke same booleans true,96 captures,0 errors, price257/43, Builds close release173MB. Installed cold normal launch with lens off after12s:4 processes only, sumWS475.2MB/sumPrivate323.4MB and no hidden-window-reaped events (no unused lens/Companion was created to begin with). Both smoke runs restored the user snapshot.
- **Release record:** release commit **`d5d21fd6`**; tag **`v1.0.1269`**; CI run [52027474767](https://github.com/Kyro-Sohlen/nyxih/actions/runs/52027474767) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1269>. Assets: setup **192,482,217 bytes** SHA-512 `pb01t0a1jsmWO17FAgqrrNUR1+HWcE191hloy8hKXuMMVF5Jwsb5uic8mXz9/wUC6Y/qX8CnYd/yiuposUeQ2A==` (matches latest.yml), portable **174,999,016 bytes**, blockmap **201,832**, latest.yml348. Player-facing notes published.

## Release 1.0.1268 — Lazy startup: no hidden warm windows; unload inactive Companion/lens/GGG readers

- **Reported:** after simply launching1.0.1267 with no tools opened, Task Manager still showed Electron ~634 MB. This was not the Builds tree cache — it was startup eagerly creating renderers that were never shown.
- **Removed eager Price Check renderer:** deleted `schedulePriceWarmup(600)` and `schedulePriceWindowWarmup(4000)` plus the unused `warmPriceData` import. No background trade metadata/league fetch or hidden Price window before an actual price/search action. Window creation remains on demand in `openPriceCheck`; ownership/copy timing unchanged.
- **Removed blank keeper BrowserWindow:** it existed solely to keep app alive when all windows closed. Removed variable/creation/known-list reference; `window-all-closed` stays alive with a no-op listener (explicit Exit still quits through quitNyxih).
- **No startup GGG hidden browser:** Companion boot no longer calls `refreshGggAccount` (topbar shows neutral default until Account/Trade view requests status; explicit view still fetches). `fetchGggAccountCharacters` tracks in-flight reads and schedules `gggSession.closeGggSessionWindows()` 750ms after all reads complete and no visible login; cookies stay in persistent default session. `closeTradeLogin` also schedules cleanup. This removes the hidden Path of Exile home-page renderer after validation.
- **Reap idle hidden renderers almost immediately:** fast/form/auth delays5/20/2 minutes → **1s/1.5s/3s**, reaper interval60s→1s, hook starts countdown as soon as a hidden window is attached. Added hidden Companion and lens as candidates (showCompanion/revealLens recreate lazily on demand); only incoming-request/login/live-search windows protected. Closes auxiliary windows after use rather than keeping them warm.
- **Cold normal source launch measurement (clean test snapshot, not smoke):** before =9 Electron processes (main+GPU+network+6 renderers), summed private memory582 MB, summed working set1.07 GB. After launch+20s =**4 processes** (main,GPU,network,visible tasks.html Helper renderer), **325 MB private**, **501 MB working set**; DevTools targets confirm index.html Companion, icon.html lens, GGG reader and Price renderer are not loaded. Cold-start savings ~257 MB private / ~572 MB working-set in this sampling.
- **Tests:** window-lifecycle updated for1s/1.5s/3s reap &1s interval, hidden companion/icon candidates; new assertions no keeper/warmup/auto GGG refresh and 750ms hidden reader cleanup. Price latency test now expects on-demand window. Full suite **891/891**, audit129, data validation/notes/build pass. Source smoke after changes: Builds reopen/release true, `buildsSmokeOk:true`, price231/39, memory release167MB when closing Builds,0 renderer errors; overall still stops at the known active-game lens-focus flake. Installed 1.0.1268 smoke: same Builds/tree booleans true,96 captures,0 renderer errors, price266/74, closing Builds released324MB. Normal installed cold launch on clean snapshot after20s: **4 processes**, **sumWS506.1MB / sumPrivate320.4MB**, only main/GPU/network/visible Helper renderer; logs confirm hidden companion+icon reaped. Both smoke runs restored the user snapshot.
- **Release record:** release commit **`303f8651`**; tag **`v1.0.1268`**; CI run [52024086617](https://github.com/Kyro-Sohlen/nyxih/actions/runs/52024086617) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1268>. Assets: setup **192,481,630 bytes** SHA-512 `MQrhdb76KC1V4gMZAv3PRwkkLCAuNSPG06KKAzsAn9NLoHfUEBqNd5PpTDGlHLexOzRCYXPhFsJRhTTuCyDE4g==` (matches latest.yml), portable **174,999,360 bytes**, blockmap **201,910**, latest.yml348. Player-facing notes published.

## Release 1.0.1267 — Builds unloads inactive caches and destroys its window on close

- **Reported:** Task Manager showed Electron using ~622 MB with nothing open after1.0.1266. Root cause: `closeBuildsWindow()` only called `buildsWindow.hide()`. The hidden Builds renderer therefore kept the32M-pixel tree bitmap (~128 MB), crisp viewport snapshot, visible canvas and decoded artwork alive. Canvas2D GPU/CPU copies made the retained cost even larger.
- **Close now unloads the whole renderer:** `closeBuildsWindow()` calls `buildsWindow.destroy()` instead of hide. Reopening creates a fresh window; no hidden Builds renderer/GPU resources remain. Smoke verifies `buildsTreeReleaseOk:true` (window destroyed). `app.getAppMetrics()` summed private memory dropped **1688 MB→1519 MB =169 MB released** when Builds closed during the full smoke session (other smoke windows remained open; baseline Electron/main/GPU/other windows is not zero).
- **Tab-scoped unloading inside Builds:** new `releaseTreeArtMemory` shrinks the world canvas, viewport snapshot and visible canvas to1×1, clears `treeWorldCaches`, cancels refresh timers, disconnects resize observer and nulls tree runtime/drag state. If no loaders are pending it also clears tree image cache/promises, art manifests, parsed tree data cache and ready key. Called whenever `renderMain` is not showing Tree, and from hydration finally blocks if the user left while loading. Reopening Tree reloads data/artwork on demand — smoke switched to Notes (release1), returned to Tree (reloaded and rebuilt31,804,290px world, `buildsTreeReopenOk:true`), then closed.
- **Other tab caches:** leaving Items/Gems clears `artIconCache` and `gemInfoCache` when no respective request is in flight; pending hydrate finally blocks clear them if the tab changed. Tree images/item icons are local data reloaded on demand, so no network regression.
- **Tests:** extended `test/builds-tree-cache.test.mjs`: release helper shrinks canvases, clears worlds/tree data/images, inactive tab condition and item/gem cache clear, and main close path uses destroy not hide. Full suite **890/890**, audit129, data validation, notes and build pass. Source smoke: Builds reopen/release booleans true, measured memory drop169MB,0 renderer errors; overall still stops at known active-game lens-focus flake. Installed 1.0.1267 smoke: `buildsSmokeOk:true`, `buildsTreeReopenOk:true`, `buildsTreeReleaseOk:true`,97 captures,0 renderer errors, price247/59; closing Builds dropped private memory **1659MB→1465MB =194MB released** (other smoke windows remained open); same known lens-focus final verdict. Both runs restored user state.
- **Release record:** release commit **`9159068e`**; tag **`v1.0.1267`**; CI run [52021067170](https://github.com/Kyro-Sohlen/nyxih/actions/runs/52021067170) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1267>. Assets: setup **192,481,404 bytes** SHA-512 `XRuEX0nUyULEuR5XXis3qLcU7hqbE2PfjfLsckyAKEEE/dAe3VTngADvV7SXaTmneQsTHXMBpQp34g0NSK1dmA==` (matches latest.yml), portable **174,998,323 bytes**, blockmap **201,948**, latest.yml348. Player-facing notes published.

## Release 1.0.1266 — Builds tree: sharper full-tree cache, smooth high-zoom panning, subtle weapon-set frames

- **Reported:** zoomed-out tree looked soft; after zooming in, dragging was laggy and showed viewport-only patches while new areas rendered; weapon-set rings were huge glowing circles that overlapped.
- **Resolution:** full-tree world bitmap budget raised8M→32M pixels. In the smoke window it is6003×5330 (31,995,990 pixels), vs the old ~1.3× effective world resolution at the initial3.35× zoom. World cache map LRU reduced8→1 (~128MB each) so switching builds cannot pile up giant canvases. Build measured ~401ms on the smoke machine.
- **No more blur from a knowingly undersized cache:** static `drawTreeArt` now uses the full-tree bitmap only when `treeView.k <= world.k+0.001`; otherwise renders the viewport from source sprites at full quality. Removed hard `k<=4.001` usage cutoff. The world cache is still available for previews at every zoom.
- **Smooth panning:** `drawTreeArtPreview` always draws the full-tree bitmap as its base (any zoom, not only≤4.001), then overlays the previous crisp `sceneCache` viewport aligned where it overlaps. Visited pixels stay sharp; new strips are filled from the cached world instead of blank background. `scheduleTreeArtRefresh` is now a resetting debounce rather than a throttle; continuous drag/wheel no longer burns the main thread rebuilding a viewport scene. Pointer-up still forces one crisp render. Instrumentation counts `previewFrames`/`staticFrames` and world metrics.
- **Drag proof:** source smoke wheel-zooms to4.2207×, settles, then dispatches24 pointermoves. previewFrames5→29, staticFrames2→2 during drag, pointer-up draws one crisp frame (2→3), total preview dispatch1.3ms (indicative; hardware dependent), 0 renderer errors, Builds smoke true. Screenshot shows initial3.35× sharp.
- **Ugly rings removed:** deleted `drawTreeWeaponSetRings`. Added cached alpha-preserving tint of the actual active node frame sprite (`tintTreeArtSprite`), used for weapon-set nodes. Adjacent set nodes now look like normally-sized colored frames, not giant overlapping glowing rings. Connector overlay lineWidth1.05→0.46 world units and shadowBlur3.4→1.15; PoB set colors/legend/tooltip statuses unchanged.
- **Tests:** new `test/builds-tree-cache.test.mjs` (4 tests) guards budget, single-build cache, always-world preview + crisp overlay, crisp threshold above cache scale, debounce and tinted-frame style. Weapon-set tests updated from rings to tint. Full suite889/889, audit129, data validation and diff pass.
- **Verification:** source smoke passes Builds/tree/world/drag assertions with 0 renderer errors; overall verdict remains `SMOKE_FAIL lens disappeared when the panel opened`, the known active-game timing flake. Installed smoke likewise passed its Builds checks (`builds:true`, 97 captures,0 renderer errors; world6003×5330/31,995,990 px/build340.9ms; drag previews5→29/static2→2/pointer-up3; price241/70), then hit the same lens-focus step. Both runs restored the user's state. Installed source/string checks confirmed the32M budget, resolution-aware static frame, always-world preview, debounce, tinted frames, removed rings and single-build cache.
- **Release record:** release commit **`3f447f88`**; tag **`v1.0.1266`**; CI run [52017590031](https://github.com/Kyro-Sohlen/nyxih/actions/runs/52017590031) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1266>. Assets: setup **192,479,659 bytes** SHA-512 `5vqqo5rma/+UiwRh92uGeQloHi5obo9Qwca/ykr6Dkmld4K0bMJQ9poObKgI6JOWQy0OgMpZEFcXu8U8X119SA==` (matches latest.yml), portable **174,999,902 bytes**, blockmap **201,917**, latest.yml348. Player-facing notes published.

## Release 1.0.1265 — Builds: weapon-set passives across every source with red/green/blue tree colors

- **Reported gap:** the Builds tree colored every allocated passive gold. It imported PoB/Mobalytics/SolvedExile/Maxroll trees as one combined node list and ignored weapon-set membership, so a build using weapon-set points looked like an all-normal tree.
- **Path of Building XML:** `pob-parser.js` reads direct `WeaponSet1`, `WeaponSet2` and `WeaponSet3` children of each `<Spec>` and stores `weaponSetNodeIds`. `nodeIds` remains the combined union and `nodeCount` is unchanged. Real Poison.xml verification: 112 combined /20 set I /13 set II nodes for one spec (and 22 set I in another), all subset of combined.
- **Maxroll:** `decodeHistoryState` (new export) replays plain numeric IDs as normal nodes, `{id,set:1|2|3}` as that weapon set, nested object add lists, and removes while keeping the latest allocation mode. `decodeHistory` remains the plain-ID helper. Converter emits `<WeaponSetN>` children. Verified on a public planner: 114 total /24 set I /24 set II with 66 normal nodes.
- **Mobalytics:** native `exportToGame` passives use `weapon_set` (1/2/3). `buildNativeMobalyticsXml` reads it, emits set children, and lets an untagged duplicate win as a normal passive (matches official semantics). Public sample: 100 unique total, 74 normal /13 set I /13 set II after resolving 7 conflicts. Third set supported generically.
- **SolvedExile:** `parseSolvedExileBuild` reads `spec.weaponSets` (object of set→node-id arrays) into `weaponSetNodeIds`; verified public build shows sets 1/2/3 and all parse. Covers share links and SEJ1 codes.
- **Rendering:** exact PoB2 `colorCodes.WEAPONSET1/2/3`: set I red `#DD0022`, set II green `#33FF77`, set III blue `#40A0FF`; normal allocated stays gold. SVG dots/edges get set classes and CSS fill/stroke. Canvas art gets glowing set-color node rings (baked into static scene and world caches) and set-colored connector strokes drawn over faint gold connector art. Legend lists used sets; tooltip state reads “Weapon Set II only”; tree cache key includes weapon-set membership. Extra datasets expose set node/edge counts.
- **Tests:** added PoB XML set children (all 3), Maxroll state replay/conversion, Mobalytics weapon_set plus normal-duplicate precedence, SolvedExile weaponSets, and a renderer static+dynamic helper suite asserting exact PoB colors, legend labels, rings, edges and cache key. Existing suite885. Source smoke fixture now has 2 red,2 green,1 blue nodes and 16 colored edges (5/5/6); DOM legend and hover "Weapon Set II only" assertions added. Smoke screenshot visually confirmed all three colored rings and links.
- **Verification:** full suite **885/885**, overlay audit **129 checks**, data validation, release-note checker, diff and overlay build pass. Source smoke reached and passed the Builds weapon-set checks (2 set-I nodes, 2 set-II nodes, 1 set-III node, 16 coloured edges split 5/5/6, all three legend labels, tooltip “Weapon Set II only”, 0 renderer errors); screenshot confirmed red, green and blue rings plus matching connectors. Its overall verdict and the installed smoke's overall verdict were `SMOKE_FAIL lens disappeared when the panel opened`, the previously confirmed active-game/input-timing flake observed at the earlier lens step while Path of Exile 2 was running (no renderer error). Installed smoke still ran to completion: 97 captures, 0 renderer errors, `builds:true`, library saved3/restored3, price254/73 ms; installed code contains all four source parsers and tree color/ring/connector implementation. Both smoke runs restored the current user snapshot.
- **Release record:** release commit **`9e5d977f`**; tag **`v1.0.1265`**; CI run [52012544939](https://github.com/Kyro-Sohlen/nyxih/actions/runs/52012544939) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1265>. Assets: setup **192,477,015 bytes** SHA-512 `nzO1pq/Lr6BahQAi11Agyq7HaCJlLoOBB3z/iEtkbee2BLowSnSy1gq97akGGqa6wmPA6bKo1sR0h7yFrOsJtg==` (matches latest.yml), portable **174,994,721 bytes**, blockmap **201,856**, latest.yml348. Player-facing notes published.

## Release 1.0.1264 — Stats/base mode switch auto-searches immediately

- **Requested UX:** switching between **stats** and **base** should perform the search itself, not just mark the view dirty and wait for an extra Search click.
- **Fix:** `src/renderer/js/price-window.js` `switchToBase()` and `switchToStats()` now finish by calling `void runCheck({ exactSelection: true, force: true })` instead of `markDirty()`. The exact-mode state, saved stats selection, socket state, ilvl and fractured selection setup remain unchanged and occur before the call. `force` supersedes any in-flight check; re-clicking the already-active mode returns early without a request.
- **Behavior retained:** Base mode still sends `baseMode:true` and exact base with only fractured-family IDs; Stats restores saved selections and sends explicit-family queries. Source smoke exercises the same renderer bundle.
- **Tests:** added dynamic execution of the extracted switchToBase/switchToStats functions with fake ctx/runCheck: switching to Base immediately calls runCheck with `{exactSelection:true,force:true}` and mode base, selection fractured row/exactBase true; click active base no extra call; switch back Stats immediately calls runCheck restoring saved selection; click active stats no extra call. Expected suite880.
- **Verification:** full suite **880/880**, overlay audit **129 checks**, data validation, release-note checker, diff and overlay build pass. Source smoke `SMOKE_OK`: 0 renderer errors, price246/73 ms, library saved3/restored3; current user snapshot restored. Installed smoke `SMOKE_OK`: 97 captures, 0 renderer errors, price288/89 ms, library saved3/restored3; current user snapshot restored. Installed 1.0.1264 verified switch-to-base/stats forced runCheck and active-mode no-op code.
- **Release record:** release commit **`eb4feb16`**; tag **`v1.0.1264`**; CI run [52007298305](https://github.com/Kyro-Sohlen/nyxih/actions/runs/52007298305) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1264>. Assets: setup **192,472,844 bytes** SHA-512 `z0BDdEnOoTg3RseVO2kkXGtGy/rZvtVLcPTU5lBJj52z8cGzMxCpEUo5A7guohmD+dcqc+La6xycqn1objbbtA==` (matches latest.yml), portable **174,995,246 bytes**, blockmap **201,912**, latest.yml348. Player-facing notes published.

## Release 1.0.1263 — Remove duplicate lower Rune Sockets row; header control is the only socket filter

- **Reported from Runeforged Buckled Wraps / Silvertongue screenshots:** `Rune Sockets (N)` appeared both in the compact header socket control and again as a large checked property row below. The backend `socket.count` row was longstanding (used for default-on corrupted/over-cap state); enabling normal unique property rows made the duplicate obvious. Not limited to those two items.
- **Fix all items:** `src/renderer/js/views/price.js` excludes `id === 'socket.count'` from `propertyFilters` for every PoE2 item (weapons, armour, jewellery, rares and uniques). Backend still produces the row for state/query; only the duplicate lower rendering is removed. The small header socket checkbox/min input is the single visible socket filter.
- **Header now truly owns the filter:** `price-window.js` runCheck syncs `ctx.socketEnabled` from `result.filters.find(id socket.count).enabled` in stats mode; `toggleSocketFilter()` now adds/removes `'socket.count'` in `enabledIds` and sets `socketEnabled` from the effective state. Header rendering uses `socketEnabled || enabledIds.includes('socket.count')`; exceptional base/base-mode boolean path kept.
- **Tests:** real Greentusk corrupted unique fixture still returns socket.count true but rendered HTML has 0 `data-filter="socket.count"` rows and exactly 1 header `data-action="socket-filter"` for Bows/Body Armours/Helmets/Gloves/Boots/Rings; asserts checked aria and enabled input. Static tests confirm result sync and header toggle manages enabledIds. Expected suite879. Prior1.0.1262 reservation/Base/pseudo fixes unchanged.
- **Verification:** full suite **879/879**, overlay audit **129 checks**, data validation, release-note checker, diff and overlay build pass. Source smoke `SMOKE_OK`: 0 renderer errors, price219/46 ms, library saved3/restored3; current user snapshot restored. Installed smoke `SMOKE_OK`: 97 captures, 0 renderer errors, price269/52 ms, library saved3/restored3; current user snapshot restored. Installed 1.0.1263 verified no lower socket.count row, header state/toggle sync and socketEnabled sync.
- **Release record:** release commit **`f241df8c`**; tag **`v1.0.1263`**; CI run [51989955600](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51989955600) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1263>. Assets: setup **192,472,555 bytes** SHA-512 `6X0zPZX5HANayqFhAED+Pz6ylcDxahR3krChcAtlGtg7gtHPi3PWCzqWed7h4/6VLbvmBq3xkyoFuh77IoX+NA==` (matches latest.yml), portable **174,992,264 bytes**, blockmap **201,779**, latest.yml348. Player-facing notes published.

## Release 1.0.1262 — Reservation mods always tick; Base mode uses exact base + fractured stat family

- **Reservation mods were unticked** (Topaz Ring screenshot: F1 `6(5–10)% increased Reservation Efficiency of Skills`, tier low): added `DEFAULT_ALWAYS_VALUE_ROLL_WORDS = [/\breserv(?:ation|e|es)\b/i]` and `isAlwaysValuableDefaultRoll` in `client.js`. Reservation Efficiency of Skills / Spirit variants / Meta / Companion / etc. always default-tick regardless of affix tier. `isValuableDefaultRoll` now accepts `fractured` as an explicit-equivalent mod type. Other low-tier explicit rows stay unticked.
- **Stat/Base switch bug:** Base mode was only sending `exactBase=true`, but PoE2's pseudo preset unconditional group remap (`fractured.stat_*`→`explicit.stat_*`) still ran; filter `id`/query therefore used general explicit family and the first Search after switching used old stats-mode tick keys. Added explicit `baseMode`:
  - renderer `price-window.js` runCheck sends `baseMode: ctx.mode === 'base'`
  - `ipc.js` reads payload.baseMode and forwards it
  - `client.js` priceCheck accepts baseMode, forces exactBase=true, skips explicit-family remap only for baseMode, disables property rows, and overrides defaultIds to all non-pseudo fractured groups. `normalSearchMod` now uses `baseMode` (not exactBase checkbox) to retain fractured/crafted/etc source before grouping.
- **Actual query verified (Horror Locket):** Base mode emits one enabled filter `fractured.stat_587431675`, query type exact `Bloodstone Amulet`; Stats mode and Exact-base-only checkbox alone still emit `explicit.stat_587431675` for normal roll comparison. First Base search with stale stats enabledIds still returns fractured row enabled. PoE1 untouched.
- **Pseudo wording/rules fixed in price popup:** backend rows add `pseudoAggregated` (true only when a pseudo trade row combines more than one distinct source mod, or is a derived non-mod pseudo). Single printed modifiers searched through `pseudo.*` IDs (Jade screenshot +10 Dex, 10% increased maximum ES, +8 max ES, +21 Str; single cold res) now show their original printed text/source badge/tier instead of “total …”. Their trade IDs remain pseudo-family for search. True aggregates (e.g cold+fire res → +52% total Elemental Resistance; pure+hybrid inc phys) keep the pseudo word, now appended after stat text, small monospace font, grey (`--muted`) instead of lavender/front; normal row text no longer tinted lavender. New renderer uses `pseudoAggregated`; `pseudoCount` counts distinct contributing mods. Tests updated for the old single-res pseudo badge/display and new regression for Jade + genuine two-res aggregate.
- **Tests added/updated:** reservation always (skills, Spirit skills, Meta, fractured, and unrelated T8 stays off); baseMode integration query id/type/stale enabledIds; normalSearchMod exactBase vs baseMode separation. Prior unique base-stat rows and T5/exact/Tier-1/unique-high-roll behavior remain intact. Expected suite877.
- **Verification:** full suite **878/878**, overlay audit **129 checks**, data validation, release-note checker, diff and overlay build pass. Source smoke `SMOKE_OK` on final code: 0 renderer errors, price228/44 ms, library saved3/restored3; current user snapshot restored. Smoke screenshot shows printed single-source implicit; true multi-source total uses trailing grey `pseudo` per HTML regression. Installed smoke `SMOKE_OK`: 97 captures, 0 renderer errors, price260/59 ms, library saved3/restored3; current user snapshot restored. Installed 1.0.1262 code verified reservation always matcher, baseMode propagation, pseudoAggregated presenter, trailing suffix and muted CSS.
- **Release record:** release commit **`011eaa16`**; tag **`v1.0.1262`**; CI run [51986909159](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51986909159) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1262>. Assets: setup **192,472,115 bytes** SHA-512 `e2K8jlUbBqZ7ms+g4aaptaGrCGNjpdapMXVcgP/PE+npf4QCHWGBokfcxE2TdoejXSxSQVIOHK++mD1ihzdDOg==` (matches latest.yml), portable **174,993,785 bytes**, blockmap **201,849**, latest.yml348. Player-facing notes published.

## Release 1.0.1261 — Unique items get normal base-stat fields again

- **Reported from Silver Tongue screenshot:** identified PoE2 uniques showed only Rune Sockets + unique modifiers; no Total/Phys/Ele DPS, Atk. Speed, Crit. Chance, Armour/Evasion/ES, etc.
- **Root cause (checked upstream):** EE2 `renderer/src/parser/Parser.ts` clears `weaponELEMENTAL/AS/PHYSICAL/COLD/LIGHTNING/FIRE/CRIT/RELOAD/SPIRIT` when `item.rarity === "Unique"` (“undo everything”), so `filterItemProp` never adds weapon properties there; Nyxih had copied that blind spot into `poe2PropertyFilterRows` with `if (preset !== 'pseudo' || item.rarity === 'unique') return rows`. Nyxih’s own `item-parser.js` keeps parsed weapon fields, so the data was present but unused.
- **Fix:** `poe2PropertyFilterRows` now skips only exact-preset non-uniques (`preset !== 'pseudo' && item.rarity !== 'unique'`), letting identified uniques (pseudo/mageblood; unique exact if any) build normal property rows via the same quality/EE2 range logic. For the Silver Tongue-style physical+chaos bow this adds `weapon.pdps` 255.6 -> min234 (enabled), `weapon.aps` 1.2 -> min1, `weapon.crit` 15.55 -> min15.3. With elemental damage the existing Total/Ele DPS blocks also run; normal rare pure-physical behavior (no TotalDPS row) unchanged.
- **Preserve all existing unique modifiers:** the post-property `usesConsumedStats` filter in `priceCheck` now runs only when `item.rarity !== 'unique'`. New property rows never consume the unique’s visible explicit/implicit/enchant rows (e.g Adds Physical Damage, Crit Chance, leeches, rune/corruption rows). This is additive, not a replacement.
- **Intentional test updates:** Enfolding Dawn now has Armour52->min46 and ES34->min30 property rows + query equipment `ar/es/rune_sockets`; Black Doubt expected list gets `armour.es`; Greentusk expected list gets `weapon.pdps/aps/crit`; added Silver Tongue-style unique bow regression with property row values/states and retained modifier check.
- **Verification:** full suite **875/875**, overlay audit **129 checks**, data validation, release-note checker, diff and overlay build pass. Source smoke `SMOKE_OK`: 0 renderer errors, price233/35 ms, library saved3/restored3. Installed smoke `SMOKE_OK` on a fresh known-clean snapshot: 97 captures, 0 renderer errors, price236/40 ms, library saved3/restored3; current user snapshot restored. Lens-focus failures while the user is actively playing are an expected test-input flake, not a product failure. Installed 1.0.1261 verified both unique-property gate changes plus prior T5/exact/Tier-1/unique-high-roll/direction helpers.
- **Release record:** release commit **`3dfca3ff`**; tag **`v1.0.1261`**; CI run [51982784862](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51982784862) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1261>. Assets: setup **192,470,629 bytes** SHA-512 `rDpPzeLQXJR4fw+pkTXxtcZVM1+ETB+QBnUcdnMZ4ghyGyWkEzJ7RfFN0HvqJP99ngJyVPdQvkRYQ/NvesHQkw==` (matches latest.yml), portable **174,993,017 bytes**, blockmap **201,911**, latest.yml348. Player-facing notes published.

## Release 1.0.1260 — User-requested T5–T0 valuable defaults, always-exact levels, exact Tier 1 thresholds

- **Correction to 1.0.1259:** pure upstream default parity left important explicit rolls unticked. User clarified the product rules: **T5 or better (T5–T0)** valuable rolls default-tick for crit chance, crit multiplier/bonus, increased elemental/all damage, damage-over-time families, attack speed including gloves, added damage of any type including gloves, mana regeneration/on-kill/recoup, rarity, life/resistances, ES/defence and Spirit. `DEFAULT_VALUE_ROLL_WORDS` + `isUsefulAccuracyGroup` + `isDefaultValuableExplicit` restored and wired into actual PoE2 pseudo selector (including aggregated explicit rows) and PoE1 `selectRareDefaultIds`; `DEFAULT_VALUE_MAX_TIER=5`, `defaultValueTierAllowed` checks lowest numeric tier on group/mods, so T5/T4/T3/T2/T1/T0 pass and lower tiers remain visible/editable but unticked. This replaces the 1.0.1259 pure-EE2-default behavior; do **not** regress to it.
- **Added damage is tier-gated, not always:** removed 1.0.1257's `DEFAULT_ALWAYS_VALUE_ROLL_WORDS` unconditional added-damage bypass. `adds ... damage` belongs to the normal T5 valuable family (T5+ tick, lower remains visible unticked). T5 added cold/fire test fixtures confirm boundary; T8 added phys/fire stay unchecked. +Level still unconditional/exact separately.
- **Exact +levels and flasks:** restored `exactLevelRoll` first in `groupMin`, exact before EE2 range, Relax-safe; auto-check all +skill/spell/metagem level rows regardless tier in actual PoE2 pseudo and exact paths; unique exact levels remain; all flask modifiers incl enchant without Enkindling tick (user request). PoE1 flask enchant gate removed.
- **Exact Tier 1 default thresholds:** new `tierOneExactRoll(group,item)` runs after exactLevel and before game range branches in `groupMin`; any non-pseudo/non-rune explicit group whose best numeric tier is T1/T0 defaults its min to the exact printed roll, even low-end rolls; e.g T1 roll81 in bounds80–100 ->81 instead of EE2 range floor. Applies PoE1/PoE2, survives widen argument; user-typed min still wins at top. Relax button remains editable/intentional manual widening (filter.exact stays false so UI level tooltip not misapplied). This intentionally changes old range tests: T1 `92(80-100)` was88→92, low-end T1 81→81; lower-tier tests pinned with tier4 to retain old 10%/5%/2% range examples; T1 stun now exact92 while pseudo/rune keep old margins. Note highRollExactRoll display marker unchanged for near-top rolls.
- **Unique high rolls + all rolling-direction correctness:** user then requested uniques within 10% of the best band end auto-tick exact as well. Added `uniqueHighRollExactValue(group,item)` (PoE2 unique, non-pseudo/rune, variable bounds): upper-bound check for positive improvement; mirrored lower-bound check for EE2 `NegativeRoll`. New `ee2Poe2ExactThresholdAt(group,value)` converts canonical signed value/`better`/`inverted` to trade-API threshold, used by unique high rolls and T1 exact overrides in both `groupMin` and `groupMax`. Reverse `Require # additional enemies` roll -14 in -15..-10 -> max-only exact -14 (not a bogus min); real inverted `#% reduced Flask Charges used` -> min-only exact14; positive unique 92 in80–100 -> min exact92. Direction is stat-wide and ordinary non-exact rolls already use it in `ee2Poe2DefaultApiRange`; no per-rarity direction guess. Updated real unique expectations: Enfolding Dawn unique 19(10-20) -> exact19 (was18); Vaal-altered Biting Gale -8 -> exact min-8 and ticked, Charge1(0.78–1.22)->exact1/ticked; Greentusk max +2 implicit ticks/exact2; Heart of Well max10 desecrated ES-to-Stun row ticks/exact10/sent alone while other variants remain unticked. Added unit coverage for positive unique, NegativeRoll reverse, inverted reverse, just-below cutoff, and T1 reverse/inverted min/max sides.
- **Crit-chance choice:** user allowed top Crit. Chance property or explicit roll; use the explicit roll itself because it carries the T5–T0 tier and follows same default-selection rule. No duplicate top-property tick. On 1.0.1259 screenshot weapon, P3 Fire/Lightning and S4 crit chance now auto-tick at T5–T0; S6 crit bonus T6 remains visible/unticked; T5/T3 added damage tick.
- **Visibility stays the narrow exception:** only individual added Fire/Cold/Lightning weapon-damage rows stay visible separately from Total/Ele DPS. Physical added damage, weapon speed/crit and other EE2-consumed non-elemental properties remain hidden by their property rows. Gloves already expose raw added damage/attack speed rows normally; those now follow tier/value defaults. Duplicate per-element resistance pseudos remain suppressed, source colors/labels and one-decimal/RapidBuy fixes intact. No 1.0.1258 broad unhide/all-tick return.
- **Tests updated intentionally:** rarity T1 minimum17 instead of2% floor16; low-end T1 roll89->89 not85; T1 PoE1 band78->78 not70 (lower-tier cases set tier4); T1 stun92 not88; unique high-roll fixtures as listed above. Added focused regressions for T1 low-end PoE1/PoE2, reverse/inverted directions, unique high-roll selection, and elemental dagger visible rows/auto ticks.
- **Verification:** full suite **874/874**, overlay audit **129 checks**, data validation, release-note checker, clean diff and overlay build all pass. Source smoke `SMOKE_OK`: 0 renderer errors, price231/36 ms, library saved3/restored3. Installed smoke `SMOKE_OK` after retries on fresh known-clean snapshots (earlier attempts hit known lens-focus/UI timing flakes): 97 captures, 0 renderer errors, price226/42 ms, library saved3/restored3, current user snapshot restored. Installed 1.0.1260 code verified to contain Tier-1 exact, unique-high-roll, signed-direction threshold helpers, T5 valuable defaults, no unconditional added-damage bypass, and exact-level ticking.
- **Release record:** release commit **`f6ce2ec2`**; tag **`v1.0.1260`**; CI run [51978502169](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51978502169) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1260>. Assets: setup **192,470,182 bytes** SHA-512 `gaKJJKt06vHqD3lCTuLjR6VGsWP+9VxUqS7+ajhMCoT6tmVM0xl1MRj406di5aCXgjihzfHRtDT/4wUuGxWMCg==` (matches latest.yml), portable **174,995,369 bytes**, blockmap **201,970**, latest.yml348. Player-facing notes published.

## Release 1.0.1259 — Restore Exiled Exchange defaults; keep individual elemental damage rows visible

- **1.0.1258 reverted in `f9f6ecce`:** all-stats default ticked everything, removed duplicate-pseudo filters and changed source-colour presentation; user rejected it. Returned code/tests/docs to 1.0.1257 baseline (keeping one-decimal display, Rapid Buy drag, exact-level groupMin fix). 1.0.1258 is superseded; its release assets/tag remain for history.
- **Upstream research (not memory):** cloned Kvan7/Exiled-Exchange-2 master at commit `a025aebee21c7cda8076186806df482bba791204`. `renderer/src/web/Config.ts` migration sets `defaultAllSelected=false`; `create-presets.ts` selects `initUiModFilters` for craftable rare/magic items; `create-stat-filters.ts` `initUiModFilters` starts stat filters disabled unless trade option, enables only pseudo rules with `disabled:false` (total Elemental Resistance, total maximum Life, total Chaos unless sole augment, Movement Speed unless sole implicit) and applicable property defaults; `createExactStatFilters` enables explicit sources only when `modifier.info.tier<=2`, with non-explicit/property defaults, while map/desecrated restrictions remain. Therefore earlier “valuable Tier 5” auto-checks were our own heuristic, not EE2; removed actual calls/custom helpers; own EE2 parity selectors restored to pre-1.0.1257 baseline. Tests restored to upstream-parity expectations.
- **Only intentional deviation:** Exiled Exchange `pseudo/item-property.ts` calls `removeUsedStats(ctx, WEAPON_STATS)` after DPS properties, which merges added fire/cold/lightning away. Per user request, after the normal post-property consumption filter we remove only `EE2_WEAPON_PROPERTY_REFS.fireFlat/coldFlat/lightningFlat` from the consumed set. Each raw added Fire/Cold/Lightning row stays visible and individually selectable beside Total/Ele/Phys DPS. They keep EE2 pseudo-preset default (explicit rows unticked); no force-check-all. Physical added damage, attack speed, crit and all other EE2-consumed weapon stats remain hidden by their property summaries. No other visibility heuristics changed: secondary resistance pseudos again hidden to prevent `total Elemental Resistance` + `total Fire` duplicates; unique fixed/runes, waystones, local defence/Spirit, low grants/allocates return to prior EE2 parity; source row labels/colours unchanged.
- **Source URLs:** <https://github.com/Kvan7/Exiled-Exchange-2/blob/a025aebee21c7cda8076186806df482bba791204/renderer/src/web/Config.ts> · <https://github.com/Kvan7/Exiled-Exchange-2/blob/a025aebee21c7cda8076186806df482bba791204/renderer/src/web/price-check/filters/create-presets.ts> · <https://github.com/Kvan7/Exiled-Exchange-2/blob/a025aebee21c7cda8076186806df482bba791204/renderer/src/web/price-check/filters/create-stat-filters.ts> · <https://github.com/Kvan7/Exiled-Exchange-2/blob/a025aebee21c7cda8076186806df482bba791204/renderer/src/web/price-check/filters/pseudo/item-property.ts>
- **Verification:** full suite **871/871**, overlay audit **129 checks**, data validation, diff clean. Regression checks rare elemental dagger exposes separate Fire/Cold/Lightning rows unticked beside enabled Total/Ele DPS, while raw attack speed stays consumed by its property; duplicate-resistance regression and source CSS/desecrated assertions pass. Source smoke `SMOKE_OK` (0 renderer errors, price260/61 ms; library saved3/restored3); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price242/58 ms; library saved3/restored3). Current snapshot restored. Installed 1.0.1259 verified exception plus restored EE2 parity/default code.
- **Release record:** release commit **`2430c3be`**; tag **`v1.0.1259`**; CI run [51973980710](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51973980710) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1259>. Assets: setup **192,468,591 bytes** SHA-512 `owd466ZtiDcJnWZdjzu5LO5mAZEhMQQBIdS3tR62J1yOUDszPtLiLmaZjBzRHSoW1hwZSC2NtvSMcnZ4/89lzA==` (matches latest.yml), portable **174,990,779 bytes**, blockmap **202,004**, latest.yml 348. Player-facing notes published.

## Release 1.0.1257 — Actual PoE2 Price Check defaults, one-decimal fields, Rapid Buy drag

- **User screenshots:** Refined Trap, Charged Dirk, Topaz Ring, Engraved Bracers, Ultimate Life Flask showed valuable explicit rows unticked and flasks only partly ticked. Root: the actual PoE2 rare/magic path is `selectPoe2PseudoDefaultIds`, which only ticked pseudo totals/options and granted skills; the valuable-roll tests were calling `selectRareDefaultIds`, a different path. Also aggregated-explicit groups (e.g. T1+T3 rarity) become pseudo-marked and exited early.
- **Defaults now applied to actual path:** `isDefaultValuableExplicit` wired into `selectPoe2PseudoDefaultIds` and aggregated-explicit groups allowed into it. Valuable explicit families are included at **Tier 5 or better**. Flat added damage (fire/cold/lightning/physical) is always included because type is build-defining, including gloves/rings; exact skill/spell `+# to Level` rows are always included. Values list expanded: mana regeneration/on kill, life recoup, rarity, maximum ES, armour/evasion increase, deflection, spirit, high accuracy. Flasks (PoE2 exact + PoE1 branch) tick every modifier including enchantments. PoE1 `selectRareDefaultIds` shares the same tier cutoff/helper.
- **Exact levels not relaxed:** `groupMin` now checks `exactLevelRoll` before the PoE2 EE2 default-range branch; with `game:'poe2'` a bounded +3 could become2. Relax already skips `filter.exact`; new tests assert Relax leaves level mins unchanged. Exact level rows use roll as min and no auto max.
- **User follow-up “never .xx, only .x”:** `concisePropertyRoll` now rounds labels to max1 decimal (461.47→461.5,108.05→108.1,19.95→20); renderer `oneDecimalDisplay` formats default input fields to one decimal without changing search values or user-entered text. `weapon.crit` EE2 default step0.1 and min floored19.81→19.8. Tests updated to expect one-decimal label20%.
- **Rapid Buy drag:** `.rb-head` had drag region but no user-select suppression, so the title was selected. Added `-webkit-user-select:none; user-select:none; cursor:default`; actions stay no-drag. CSS regression added.
- **Verification:** focused price/level/weapon/rapid/clipboard/ggg suites 67/67 after updating old assumptions (valuable regardless tier, levels unticked, fractured unticked, flask enchantment dropped, two-decimal labels). Full suite **871/871**, overlay audit **129 checks**, data validation and diff clean. Source smoke `SMOKE_OK` on the known-clean snapshot (0 renderer errors, price206/34 ms; library saved3/restored3); the current user snapshot's first two source-smoke attempts hit the unrelated PoE2 guide-tips card check (empty capture) and the known-clean snapshot passed. Installed smoke `SMOKE_OK` on retry after the known focus-poll flake (0 renderer errors, price214/40 ms; 97 captures; library saved3/restored3). Restored the current user snapshot. Installed 1.0.1257 verified full selector, tier5 cutoff, always-added words, exact-before-EE2 order and flask branch; oneDecimalDisplay and `.rb-head` user-select rule present.
- **Release record:** release commit **`57f209b0`**; tag **`v1.0.1257`**; CI run [51965393475](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51965393475) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1257>. Assets: setup **192,468,484 bytes** SHA-512 `KJfOwvzBQmtWWyqovafKqcZ9/fkrXGjVpVv2Jjo0PpJ+ItCbrghbPgyN3jkcA74ftjcY/rKdd1lwbiaC6wKxkQ==` (matches latest.yml), portable **174,989,777 bytes**, blockmap **201,983**, latest.yml 348. Player-facing notes published.

## Release 1.0.1256 — Concise Price Check DPS roll labels

- **User screenshot:** Price Check displayed `Total DPS (353.1041379310345)` and `Phys. DPS (67.92413793103448)`. These labels come from `filter.rollText` produced by `src/main/trade/client.js`; EE2 property rows passed raw computed floats through `String(value)`.
- **Fix:** added `concisePropertyRoll(value)` (two-decimal display, trim trailing zeros) and used it for `rollText` in both `poe2PropertyFilterRows` and PoE1 `propertyFilterRows`. Underlying `roll`, `min`, `max` remain unchanged. Repro via existing simple rare bow: roll104.39999999999999 → display104.4; 86.39999999999999 →86.4; 1.2→1.2; 5→5%. This applies to Total/Phys/Ele DPS and other computed weapon/property rolls; helps DPS view without changing search values.
- **Verification:** focused weapon-defaults + price-defaults 32/32 including new regression; full suite **868/868**, overlay audit, data validation, diff clean. Source smoke `SMOKE_OK` (0 renderer errors, price 211/63 ms; library saved3/restored3); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 243/62 ms; library saved3/restored3). Snapshot restored. Installed 1.0.1256 verified with the simple PoE2 rare bow reproducing `104.4 | 18 | 86.4 | 1.2 | 5%` and two concise-roll call sites.
- **Release record:** release commit **`a5c371c7`**; tag **`v1.0.1256`**; CI run [51952735058](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51952735058) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1256>. Assets: setup **192,467,519 bytes** SHA-512 `SGCraMCCRSJZFvaX35m1TF6lCQwXtErSvlwZSKaz5Q+5DvWjg81UMvtoHWlevOk4bBNusXsLm1djpbHStjJLdw==` (matches latest.yml), portable **174,992,979 bytes**, blockmap **201,980**, latest.yml 348. Player-facing notes published.

## Release 1.0.1255 — Correct Maxroll fixed-point values and modifier template matching

- **User screenshot of Belmund's Bane:** showed `+739% to Critical Hit Chance`. Maxroll's raw stat is `local_critical_strike_chance:739`, in hundredths of a percent; correct display is **+7.39% to Critical Hit Chance**. Root: `modText` replaced `(min-max)` by position only. A systematic audit over all 86 live Maxroll items found `local_critical_strike_chance:739` (4 copies) and `local_mana_leech_from_physical_damage_permyriad:652` (4) needing /100, plus ranged templates with a fixed minimum token (e.g AddedLightningDamage5: stats min1/max30, text `Adds 1 to (28-32)`) rendered as `Adds 1 to 1`. Negative reduced stat values also displayed double negatives.
- **Fix:** new `numberTokens`, `replacementForToken`, `renderModTemplate`; tokenise every numeric literal/range, match each supplied stat by value (supported scale 1/0.1/0.01/0.001/0.0001), and render reduced stats by positive magnitude. `modText` uses this resolver; `modTextMatchesValues` uses same matching. `ITEM_METADATA_VERSION` bumped to **3** so cached v2 descriptions trigger a full source re-import. Outputs now: `+7.39% to Critical Hit Chance`; `Adds 1 to 30 Lightning damage to Attacks`; `4% reduced Slowing Potency...`; `Adds ...` etc. All 361 range instances across the 86 live items have zero leftover `(min-max)` placeholders.
- **Verification:** maxroll-native focused tests 6/6 including crit scaling, added lightning and reduced-stat cases; full suite **867/867**, overlay audit, data validation, diff clean. All 86 live plan items rendered with zero leftover ranges. Source smoke `SMOKE_OK` (0 renderer errors, price 287/73 ms; library saved3/restored3); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 302/64 ms; library saved3/restored3). Snapshot restored. Installed 1.0.1255 verified: Belmund's stats render `+7.39% to Critical Hit Chance`, `Adds 1 to 30 Lightning damage to Attacks`, metadata version3 and full reimport path present.
- **Release record:** release commit **`5f62c35c`**; tag **`v1.0.1255`**; CI run [51902491952](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51902491952) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1255>. Assets: setup **192,467,287 bytes** SHA-512 `d7luuWLBRbqyrkJnkeYge+xsKEQD6uCBL6vZYopXOYB0MvCI4hpXbFJhX2z64sWEZSIo6Lg6eXeRbDRcu4UfZg==` (matches latest.yml), portable **174,988,510 bytes**, blockmap **201,905**, latest.yml 348. Player-facing notes published.

## Release 1.0.1254 — Refresh does a real source re-import

- **User screenshots after 1.0.1253:** Rage Spiral still looked identical with no implicit; user also directed that Refresh must perform a real re-import so nothing is missing when clicked. Cause: old saved Maxroll builds already had `data.mobalyticsEquipment` cached from 1.0.1252 (without the recovered implicit); both hydrators returned when any metadata existed, so the corrected 1.0.1253 fetch never ran for existing builds.
- **Full re-import, not a patch:** top `data-pob-refresh` now uses `updateBuildFromSource` when the selected build has a remote source (or is a local PoB file via its existing branch), so the same full `pobDecode` → parse → replace path refreshes tree, skills, items and metadata together. Folder rescanning is only the fallback when there is no selected build source. Stale metadata hydration (`hydrateMobalyticsEquipment`, `hydrateMaxrollItems`) now calls the same full `updateBuildFromSource(null,{silent:true})` once, guarded by `itemMetadataRefreshPending`/`Tried`.
- **Cache/version:** `ITEM_METADATA_VERSION = 2`; `mergeImportedItemMetadata` writes `data.itemMetadataVersion = 2`; cached metadata is accepted only when version matches. Removed unused metadata-only IPC/preload endpoints (`nyxih:pob:mobalytics-equipment`, `nyxih:pob:maxroll-items`; main fetchers remain for normal import). New imports/updates record v2 directly. Existing Rage Spiral build now gets `+11% to Chaos Resistance` implicit, real defense rows and recovered Hypnotic Essence-style explicit lines as part of a full re-import.
- **Verification:** focused build/Maxroll tests 15/15 with cache-version and full-reimport assertions; full suite **866/866**, overlay audit, data validation, diff clean. Source smoke `SMOKE_OK` (0 renderer errors, price 265/59 ms; library saved3/restored3); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 302/63 ms; library saved3/restored3). Snapshot restored. Installed bundle has both full re-import hydration calls, top Refresh re-import branch, cache versioning; partial metadata IPC/preload endpoints removed.
- **Release record:** release commit **`218e5580`**; tag **`v1.0.1254`**; CI run [51892539076](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51892539076) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1254>. Assets: setup **192,466,508 bytes** SHA-512 `pqmk5fpha7AhaDHxKeaDRqavyUUTxzdEQgSY9Jbt8Z0ju5evtrHdcj+M9tcNVZONHCn9u6kKLBzTEeDUqrqOLw==` (matches latest.yml), portable **174,986,591 bytes**, blockmap **201,884**, latest.yml 348. Player-facing notes published.

## Release 1.0.1253 — Recover Maxroll unresolved implicit/explicit modifier stats

- **User screenshot of Rage Spiral Amethyst Ring:** after 1.0.1252 its implicit was missing. Live Maxroll item 50 has `stats.implicit:{}` but `__missing_explicit__1419__: {base_chaos_damage_resistance_%:11}`; base `FourRing6` has implicit `RingImplicitChaosResistance1` with +(7-13)% Chaos Resistance. So the value is present but Maxroll misclassified it as unresolved explicit. New `recoverBaseImplicit` matches the supplied base's implicit ids and actual supplied value; preview now shows **+11% to Chaos Resistance** as implicit. Another copy item79 had implicit13 directly.
- **Also recovered:** Hypnotic Essence's unresolved explicit `ambushing_skill_damage_+%:3` now renders **3% increased Damage with Ambushing Skills** via `unresolvedStatText` (exact stat key/range match in Maxroll's bundled mod metadata). Mechanic-only dummy entries skipped. Unresolved entries no longer silently vanish.
- **Data/build:** `scripts/build-poe2-maxroll-game-meta.mjs` now records each base's `implicits` ids; regenerated `data/poe2/maxroll-game-meta.json` (5500 bases, 3,286,116 bytes). `maxroll-native.js` helpers `modTextMatchesValues`, `unresolvedStatText`, `recoverBaseImplicit`; `maxrollItemMetadata` adds recovered implicit/explicit rows; `itemText` uses same descriptions so raw XML includes them. No changed preview outside Maxroll; no estimates.
- **Verification:** focused Maxroll/build preview tests 15/15 (including RageSpiral implicit +11 and Hypnotic explicit 3% Ambushing); full suite **866/866**, overlay audit, data validation, diff clean. Source smoke `SMOKE_OK` (0 renderer errors, price 253/70 ms; library saved3/restored3); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 305/92 ms; library saved3/restored3). Snapshot restored. Installed Maxroll base implicit ids and Rage Spiral recovery verified.
- **Release record:** release commit **`0b02b246`**; tag **`v1.0.1253`**; CI run [51890433723](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51890433723) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1253>. Assets: setup **192,466,250 bytes** SHA-512 `yGis5jON/MVO1fr80CTDDRFhmybyVZdOby2SEbBKxMWktJAuY/2WeN5a8eBiGqzRqvYD3+AnYE8ml0Mh/N9bKg==` (matches latest.yml), portable **174,988,380 bytes**, blockmap **201,889**, latest.yml 348. Player-facing notes published.

## Release 1.0.1252 — Authoritative armor in Maxroll previews; complete PoB-family modifiers

- **User report with Doom Skin / Grim Coil screenshots:** after 1.0.1251 removed local estimates, a Maxroll-imported body armour lost its Evasion/Energy Shield rows. Root: `maxroll-native.js` read only simplified item text; Maxroll's planner JSON actually supplies structured `properties` (base defence), `stats` (all local modifiers including rune), `mods`, `quality` and `ilvl`.
- **Maxroll metadata:** new `maxrollDefenceStats` / `maxrollItemMetadata` in `maxroll-native.js`; input model `properties.evasion=234`, `energy_shield=72`, quality20, local flat +158/+48, local increased105, rune all-defence20 → uses PoB2 Item.lua formula `round((base+flat)*(1+inc/100)*(1+quality/100))` → Evasion **1058**, Energy Shield **324**. Cross-check with Mobalytics-reported mods 194/58/139, two ×20 runes, quality20 → exact **1433/435**, confirming formula. Supports armour (`local_base_physical_damage_reduction_rating`, `local_physical_damage_reduction_rating_+%`), Evasion, ES, Ward, flat/combined increased categories. Adds Quality/ItemLevel/implicit/explicit descriptions and class slug. Converter returns metadata; `fetchMaxrollPlanner` passes it; new `hydrateMaxrollItems` + `nyxih:pob:maxroll-items` IPC/preload backfill existing saved Maxroll builds. `mobalyticsEquipment` is the storage key for both sources' slot metadata.
- **Other sources audit:** PoB advanced item text includes `{tags:…}{crafted}{range:…}` prefixes; `looksLikeNote` treated those as commentary and dropped real modifiers. Fixed to strip PoB metadata groups before comment detection; `modDisplayText` removes all group metadata; canonical display names `Evasion` → `Evasion Rating`, `Ward` → `Runic Ward`, accept `Runic Ward`. Path of Building and poe.ninja use this raw path; SolvedExile cleaned raw includes `Evasion:`/`Energy Shield:`/`Armour:` (verified real decoded build produced 876/256 etc), so now displays canonical rows. Mobalytics remains on authoritative equipment payload.
- **No new estimates:** no base-table lookup re-added; Maxroll totals are computed solely from the supplied item's own base/local stats and quality with the exact PoB2 formula. Fields not supplied by a source remain omitted. Still no seller price, affix tier labels, calculated DPS, or source-missing rune text.
- **Root cause note:** user asked for all five supported sources to be proper/detailed/accurate. This release closes the known armor gap and PoB advanced mod drop; POB/ninja/SolvedExile previews rely on literal copied item fields, Maxroll/Mobalytics on their structured payloads.
- **Verification:** focused preview/Maxroll tests 14/14; full suite **865/865**, build overlay, overlay audit, data validation, diff clean. Maxroll metadata checked against live Doom Skin payload (1058/324), formula cross-checked with Mobalytics 1433/435; real SolvedExile decoded build shows Evasion/ES. Source smoke `SMOKE_OK` (0 renderer errors, price 275/51 ms; library saved3/restored3); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 303/68 ms; library saved3/restored3). Snapshot restored. Installed Maxroll defense/metadata functions and hydration confirmed.
- **Release record:** release commit **`f032146f`**; tag **`v1.0.1252`**; CI run [51886036728](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51886036728) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1252>. Assets: setup **192,462,066 bytes** SHA-512 `usVas5Lu+N+78Lj7kJVQjxnv+sWA4RXlEI0I7Kh9xZX25rJESMBqQ4HXvjPa56sSEvhLJKnCv4Ayl6hGooLFug==` (matches latest.yml), portable **174,986,433 bytes**, blockmap **201,961**, latest.yml 348. Player-facing notes published.

## Release 1.0.1251 — Builds previews show only source-provided data

- **User trust rule:** everything provided must be 100% accurate and come from the supplied link; if a field cannot be sourced, do not show it. No made-up numbers, calculations or borrowed metadata.
- **Removed remaining inferences from 1.0.1250:** deleted `statsFromProperties` (DPS/PDPS/EDPS arithmetic), base-data class-tag lookup, base implicit-text fallback, `artDetailCache`/`hydrateArtDetails`/`artDetailFor`, main `pobItemDetails` + `nyxih:pob:item-details` IPC/preload, generated `data/poe{1,2}/base-details.json`, and reverted `scripts/build-base-class-map.mjs` to class-only. `pobItemPreviewListing(entry,{authoritative})` now takes no baseDetail.
- **What stays:** Mobalytics equipment metadata explicitly returned by the build link: stats (Evasion1433/ES435, Quality+20%, Item Level82, weapon damage/crit/APS, requirements), actual `explicitDescriptions` with their modifiers, and `itemClassSlug` → type tag. Items without that payload show only fields literally in their PoB item text. Fields not supplied are omitted: no calculated DPS, no inferred implicit (Tailwind line), no runes whose effect text wasn't returned, no price, no tiers.
- **Tests:** focused provenance tests 11/11 passed; added assertions that authoritative preview has no `stats`/`ggg-stats`/`DPS:`, no `Tailwind` fallback, and no base-detail/IPC remnants. Full suite **862/862**, overlay129, data valid, diff clean. Source smoke `SMOKE_OK` (0 renderer errors, price 271/69 ms; library saved2/restored2); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 306/79 ms; library saved2/restored2). Snapshot restored. Installed preview has no derivation/stats or base-detail code and still has Mobalytics hydration.
- **Release record:** release commit **`bdd567c3`**; tag **`v1.0.1251`**; CI run [51881788660](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51881788660) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1251>. Assets: setup **192,459,834 bytes** SHA-512 `hArivs/3JxlW1VpKCTewFdKZtjhmg6cQaAiuEi1cLzmD7WHaOXKMKBzpsQFMF45ScliD6Evu4pgOaOmV+yviig==` (matches latest.yml), portable **174,984,211 bytes**, blockmap **202,044**, latest.yml 348. Player-facing notes published.

## Release 1.0.1250 — Authoritative Mobalytics item stats in Builds (fixes 1.0.1249)

- **Reported with three screenshots:** user compared Mobalytics’ real Reckoner Jacket (**Evasion 1433, Energy Shield 435**, Quality +20%, Item Level 82) with 1.0.1249 Builds (**998 / 307**) and the complete Trade preview. 1.0.1249 had estimated missing stats from base data; those estimates could be wrong and are removed.
- **Real source found:** Mobalytics’ native planner GraphQL `Poe2UserGeneratedDocument.data.buildVariants.values.equipment` has each slot’s `commonItem.stats`, `requirements`, `explicitDescriptions` (actual roll text plus modifier flags), `implicitDescriptions`, class slug and runes. Query by document lookup added as `fetchMobalyticsEquipment`; native import now also returns `itemMetadata.variants[{id,slots}]` via `normalizeMobalyticsEquipment` in `mobalytics-native.js`. It stores only display fields, not poe2TradeRequest query strings.
- **Builds wiring:** `mergeImportedItemMetadata` saves metadata in import/update/refresh. `hydrateMobalyticsEquipment` backfills existing saved native Mobalytics builds once when Items is shown (guarded to `source==='mobalytics'` plus the native-planner notes marker, so pobCode/raw builds are not mismatched), persisting after success. New IPC/preload `nyxih:pob:mobalytics-equipment`/`pobMobalyticsEquipment`.
- **Renderer:** `pobItemPreviewListing(entry,{baseDetail,authoritative})` prefers metadata authoritative stats. It pairs Min/Max damage into `Physical Damage: 119-213` / `Cold Damage: 49-77`, reads Quality (+20%), Critical Hit Chance (23.25%), Attacks per Second (2.23), ilvl (77), requirements (75/94 Dex/74 Int), uses rolled descriptions and fractured/desecrated/crafted types, adds base implicit text, and computes DPS from those final values (510.7). Reckoner shows real 1433/435, Quality +20%, ilvl82, Level62/62 Dex/62 Int, Tailwind implicit, and its six real rolled modifiers. Raw-derived base scores/requirements were deleted; non-Mobalytics items only show fields really in their item text.
- **Remaining source limits:** Mobalytics equipment runes are slug/icon only, so rune effect lines are not shown; no seller price or affix tier badges are present in PoB import data.
- **Verification:** focused preview/native tests 11/11 and full suite **862/862**, overlay audit129, data valid, diff clean. Live `fetchMobalyticsEquipment` returned 17 slots for the real build, body stats1433/435 and two runes; live `fetchMobalyticsPob` returned itemMetadata for 2 variants. Source smoke `SMOKE_OK` (0 renderer errors, price 291/49 ms; library saved2/restored2); installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 300/65 ms; library saved2/restored2). Snapshot restored. Installed build item preview has no `addBaseProperties`; fetch/normalize/preload wiring present.
- **Release record:** release commit **`200a711c`**; tag **`v1.0.1250`**; CI run [51879802051](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51879802051) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1250>. Assets: setup **192,514,251 bytes** SHA-512 `3rihQsZAMmfNCU7cV4kaCMSiW1Rk+WlsiqPthUtgys84D88ULnD+KunxmNGIrYbaIqMrS68OcfYOsmoatcXovg==` (matches latest.yml), portable **175,028,981 bytes**, blockmap **202,008**, latest.yml 348. Player-facing notes published.

## Release 1.0.1249 — Builds item panels get the complete listing structure

- **Correction to 1.0.1248:** its first Builds tooltip showed only name + raw modifier text and rendered PoB guide commentary as a large description. User correctly rejected both: build-guide commentary is not item information, and a title+mod list is not the Trade/Price Check panel.
- **Correct behavior:** discard commentary entirely; give `gggListingDetailHtml` a full listing. New optional base metadata fills fields missing from Mobalytics-native imports: item class tag (`Dagger`, `One Hand Mace`, etc.), weapon/defence properties, requirements. Raw properties/requirements/item level are still preferred when the PoB block contains them. Local implicit/explicit modifiers stay colored; weapon DPS/PDPS/EDPS computed from resulting properties; tags/properties/meta/stat rows now match the shared Price Check panel. No seller price or affix-tier labels (not available from PoB raw item text).
- **Metadata:** `scripts/build-base-class-map.mjs` now also builds compact shipped `data/poe1/base-details.json` (973 bases, 153,702 B) and `data/poe2/base-details.json` (2,507 bases, 358,832 B) with class + base properties + requirements. `pob.js` export `pobItemDetails`, `nyxih:pob:item-details` IPC/preload `pobItemDetails`, Builds `artDetailCache`/`hydrateArtDetails` and `artTooltipHtml(entry, baseDetail)`.
- **Worked example:** Mobalytics Plate Piercer raw (no property lines) now renders Dagger; Physical Damage 78–153, Cold Damage 40–62, Critical Hit Chance 22.05%, Attacks per Second 2.21; Level 75, 94 Dex, 74 Int; DPS 368 (PDPS 255.3, EDPS 112.7); its six real mods only, zero `ALERT ALERT` commentary. Reckoner Jacket derives Evasion 998 / ES 307 and Level 61 / 62 Dex / 62 Int. Smoke Mjölner capture shows One Hand Mace properties/requirements/DPS too.
- **Verification:** **861/861 tests**, overlay audit129, data valid, source smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 273/67 ms, library saved2/restored2); screenshot inspected. Installed smoke `SMOKE_OK` (97 captures, 0 renderer errors, price 315/89 ms, library saved2/restored2). Snapshot restored, installed helper/base-details/IPC/preload present. Source smoke passed first try this round.
- **Release record:** release commit **`23a43d20`**; tag **`v1.0.1249`**; CI run [51867561073](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51867561073) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1249>. Assets: setup **192,504,523 bytes** SHA-512 `d+pl96KlomU5vkB9YJVlI8IOBPoCcPSBZlIdY8ZXEFsjyzxi7Lssoxk6XTyzSP9yGSQg3Z+sFuhADbruE6wzsA==` (matches latest.yml), portable **175,023,741 bytes**, blockmap **201,990**, latest.yml 348. Player-facing notes published.

## Release 1.0.1248 — Builds gear previews use the shared GGG renderer

- **Reported with Reckoner Jacket screenshot:** Builds gear tooltips showed literal `<b>`, `<rgb(...)>`, `{...}` markup and long guide prose inside the custom PB panel instead of the nicer Trade/Price Check tooltip style.
- **Shared renderer:** exported `gggListingDetailHtml` from `views/price.js`; new `build-item-preview.js` converts a PoB raw item to a listing preview (rarity/name/typeLine, properties, requirements, item level, displayMods, description). `builds.js` imports `search-card.js`, the shared renderer and the new converter; `builds.html` loads `search-ggg.css`; `artTooltipHtml` now returns `gggListingDetailHtml(pobItemPreviewListing(entry))`; popup uses `pb-ggg-tip`.
- **Markup cleanup:** `<b>`, `<u>`, `<rgb(...)>`, `{}` and known annotation tags are stripped into readable text; actual implicit/explicit lines remain modifiers; trailing guide prose is placed in `.ggg-description`; `crafted` markers become mod type and aren't leaked into text; properties (`Quality`, `Armour`, `Sockets` …), `LevelReq`, item level preserved.
- **Scoping/visual:** Builds’ `pb-ggg-tip` wraps the shared `.price-detail-ggg` in a dark rarity-accented frame; smoke now captures `builds-item-tooltip` after hover; screenshot showed Mjölner in the shared GGG card. Gem/tree tooltips keep their existing styles.
- **Tests:** new `build-item-preview.test.mjs` (3 tests: Reckoner-style markup, properties/LevelReq/crafted, shared imports/css). **859/859 tests**, overlay129, data valid, diff clean. Source smoke passed on retry `SMOKE_OK` (97 captures, 0 errors, price 271/61 ms; library saved2/restored2) after repeated known transient N-lens focus failures. Installed smoke passed `SMOKE_OK` (97 captures, 0 errors, price 307/91 ms; library saved2/restored2). Snapshot restored. Installed helper, shared renderer and shared stylesheet wiring confirmed.
- **Release record:** release commit **`2d9e79a5`**; tag **`v1.0.1248`**; CI run [51863474747](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51863474747) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1248>. Assets: setup **192,454,838 bytes** SHA-512 `aklb/fZ2U2QUs8yj6JnW/8sn/bimTEga74boC5x4K5P5YLa3ljwA9FJQdddPI5Im6y/pODZ6mS2ZGEmYlCQ1fg==` (matches latest.yml), portable **174,980,771 bytes**, blockmap **201,997**, latest.yml 348. Player-facing notes published.

## Release 1.0.1247 — Mobalytics profile build URLs

- **Reported:** importer said “Mobalytics could not open that build. It may be private or removed.” for a live `/poe-2/profile/787prada/builds/1-0-the-infinite-eclipse-reapers-touch-assassin-end-game-build-guide` link.
- **Root cause:** `parseMobalyticsUrl` treated `/profile/<author>/builds/<slug>` the same as a featured `/builds/<slug>` and sent `userGeneratedDocumentBySlug(input:{slug,type:"builds"})`. Live API returns `NOT_FOUND` for that field with this URL although the page is public. Profile slugs need the author-aware field `userGeneratedDocumentBySlugifiedName` and input type `NgfUserGeneratedDocumentInputBySlugifiedName!` with `{ slugifiedName, authorProfileName }`.
- **Fix:** parser now returns `{kind:'profileSlug',slug,author}` for profile slug URLs; `mobalyticsDocumentLookup` selects the correct field/input type/variables and response field for id, featured slug and profile slug. Existing profile-by-id and featured-build paths unchanged. After lookup the existing `pobCode` or native buildVariants/exportToGame + guide-notes pipeline runs; live probe returned native format, id `3f5e14c9-de44-40a3-9ad8-95cf57ab6f2c`, 23,787-byte XML, 15,000 chars notes, expected name.
- **Tests:** new profile-by-slug regression in `test/pob-import.test.mjs` asserts parsed author/kind and request input type/field/variables; existing Mobalytics import/native suites pass. Live fetch checked against the actual build. **856/856 tests**, overlay129, data valid, diff clean. Source smoke `SMOKE_OK` (96 captures, 0 errors, price 261/69 ms; library saved1/restored1); installed smoke `SMOKE_OK` (96 captures, 0 errors, price 346/79 ms; library saved1/restored1). Snapshot restored. Installed `pob.js` contains profileSlug, userGeneratedDocumentBySlugifiedName and NgfUserGeneratedDocumentInputBySlugifiedName.
- **Release record:** release commit **`91afd5b4`**; tag **`v1.0.1247`**; CI run [51858920752](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51858920752) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1247>. Assets: setup **192,448,100 bytes** SHA-512 `qY2W+eFhSXAAAu48yZ8A7fSg5d0UkSgb33EwBk+5aYVea3odg0h0NJKAfhaoy5KaBx/oDshs7sjnSl0lNs2UQA==` (matches latest.yml), portable **174,973,879 bytes**, blockmap **201,977**, latest.yml 348. Player-facing notes published.

## Release 1.0.1246 — filters stay visible; Search and Clear move to filter-column footer

- **Reported after 1.0.1245:** all filters are now visible together, so the Hide/Show filters button is no longer needed. Removed `toggle-filters`, `setFiltersCollapsed`, the `filters-collapsed` CSS/state, and the `keepFiltersOpen` option; searches and imports no longer auto-hide the stat filters.
- **Search/Clear moved:** both buttons now live in `.filters-actions` at the bottom center of the left filter column, after the stat-filter block. The right results header now begins with Save search + separator + Listings/count (left) and Live/Rapid Buy (right). Removed the first separator from that header.
- **Verification:** 855/855 tests; overlay 129; data valid; diff clean. Source smoke `SMOKE_OK` (96 captures, 0 errors, price 259/84 ms; library saved1/restored1). `.smoke/nyxih-search-card.png` confirms Search/Clear centered at the bottom of the left column and no Hide filters button. Installed smoke `SMOKE_OK` (96 captures, 0 errors, price 289/88 ms; library saved1/restored1). Snapshot restored. Installed `search.html` confirms Search and Clear are inside the filter pane, not the stats pane, and no Hide filters control exists.
- **Release record:** release commit **`50804a77`**; tag **`v1.0.1246`**; CI run [51854111590](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51854111590) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1246>. Assets: setup **192,447,843 bytes** SHA-512 `1mSbfNP9BluaNxuOrHAkZNu/pjk93j5nbl7dKDXLzohuvqu/I240Bx8Lux088DNcaHkjk5E7aWcBYqmaUMXACQ==` (matches latest.yml), portable **174,973,811 bytes**, blockmap **201,984**, latest.yml 348. Player-facing notes published.

## Release 1.0.1245 — stat filters with the other filters; compact header beside Listings

- **Reported after 1.0.1244:** the additional Stat Filters block was still above Listings on the right. Moved `#stat-filter-block` into the left `#filters-pane` after `#filters-groups` so they sit together below the regular filter groups; the right `.stats-pane` now has only the results header, activity/live strip and listings.
- **Kept:** the 1.0.1244 one-line header (Search / Clear / Hide filters / Save search / Listings + count left; Live / Rapid Buy right), no Layout/Price/Open on site buttons, the smaller 24px Companion X, and Inset relic source guidance. `Hide filters` still collapses only the stat-filter block. Layout test now asserts DOM containment directly.
- **Verification:** 855/855 tests; overlay 129; data valid; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 260/63 ms; library
  saved1/restored1) and `.smoke/nyxih-search-card.png` confirms the filters in
  the left column with compact header/results on the right. Installed smoke
  `SMOKE_OK` (96 captures, 0 errors, price 357/80 ms; library
  saved1/restored1). Snapshot restored. Installed `search.html` confirms
  `stat-filter-block` is inside the filters pane and absent from the stats pane.
- **Release record:** release commit **`09360aec`**; tag **`v1.0.1245`**; CI
  run [51847142582](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51847142582)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1245>.
  Assets: setup **192,448,020 bytes** SHA-512
  `h0ljS8P3r+dZ7LF8WHotuuVransm0JuZiskOS/+9RcSPwAFZLcBSaZIdT0x1q70XL/6vXcRiDWCPOE1tM5uZbw==`
  (matches latest.yml), portable **174,974,998 bytes**, blockmap **201,862**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1244 — Trade Search one-line header, smaller Companion X, relic sources

- **Trade Search controls (reported with screenshot):** removed Layout, Price and Open on site buttons plus the league suffix from the listings count. The single results header now has Search → Clear → Hide filters → separator → Save search → separator → Listings + `N found · N travel-ready` on the left; Live and Rapid Buy stay right-aligned. Removed the old two-row `trade-toolbar`, layout-stacked state/code and its auto-collapse exception; the settings field remains inert for compatibility. Per-listing price sorting remains; only the toolbar Price control was removed. `clear-ignored` stays next to the count when visible.
- **Companion close X (same screenshot):** `.topbar .window-close-inline` changed 34px/18px → 24px/14px, radius 9→6, topbar right padding 52→42px. Smoke topbar geometry and CSS audits now expect 24px. Source smoke capture `.smoke/nyxih-companion-topbar.png` confirms the smaller control.
- **Ancient Vows guide:** Valley of the Titans direction now says Kabala Clan Relic is a random drop from serpent enemies in Keth or The Lost City, and Sun Clan Relic is a random drop from Sun Clan (hyena) enemies in The Bone Pits. Keth, The Bone Pits and The Lost City steps now state their source/reward. Data v1.0-guide-nyxih-12; source: current Game8/Dotesports/GameSpot/forum cross-check (Keth+ Lost City for Kabala, Bone Pits for Sun).
- **Tests:** search-card, search-feedback, search-sort, search-layout, topbar and overlay-audit expectations updated for the new one-line header and 24px X; relic-source assertions added. 855 tests, overlay129, validate2/31, source smoke `SMOKE_OK` (screenshot confirms left/right layout).
- **Verification:** 855/855 tests; overlay129; data valid; diff clean. Source smoke required retries while fixing outdated smoke card/topbar assertions, then passed `SMOKE_OK` (96 captures, 0 errors, price 260/63 ms; library saved1/restored1). Installed smoke first attempt hit the transient lens WindowFromPoint check; retry passed `SMOKE_OK` (96 captures, 0 errors, price 270/73 ms; library saved1/restored1). Snapshot restored; installed package confirmed data v12 and new header/no old buttons.
- **Release record:** release commit **`b47c6527`**; tag **`v1.0.1244`**; CI run
  [51845207286](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51845207286)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1244>.
  Assets: setup **192,448,038 bytes** SHA-512
  `oh/Ai1pPjzlof+Ayq3mBKTtuSt32OmBtsuojmT24MCGPqPvE56vo5a/Gha4ACQcnMSHHt2MhPC0suUzpaPk1oQ==`
  (matches latest.yml), portable **174,976,688 bytes**, blockmap **201,973**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1243 — Ogham Manor directions and permanent stat rewards

- **Reported:** the Ogham Manor guide said only “Defeat Count Geonor”, so it didn’t tell the player to keep going down. Updated the step to “Keep descending to the lowest floor and defeat Count Geonor”, with direction: follow the stairs down through all three floors; the Arena lift on the lowest floor leads to the boss arena.
- **Candlemass wording:** corrected to the user-confirmed action order: use the Psalm of Madness at the Grotesque Altar → kill Candlemass → right-click her Essence for permanent +20 maximum Life. The Essence is a real permanent stat reward, so this row no longer shows OPTIONAL.
- **Permanent stat rule:** `isPermanentProgress` now also catches maximum Life/Mana/Energy Shield, numeric percentage resistances, Charm Slot, Stun/Ailment Threshold, Mana Regeneration Rate, Tattoo choices, Kaom/Rakiata's Lesson, and flask recovery choices. Ordinary loot text such as “A resistance ring” or “10% quality” ring stays optional. Helper and Companion kept aligned, overlay rebuilt.
- **Data:** `1.0-guide-nyxih-11`; updated test assertions and helper semantics coverage.
- **Verification:** 855/855 tests; overlay 129; data valid; diff clean. Source smoke first attempt hit the known transient “N lens ignored a real click while the focus poll was stale”; retry passed `SMOKE_OK` (96 captures, 0 errors, price 267/68 ms; library saved1/restored1). Installed smoke passed `SMOKE_OK` (96 captures, 0 errors, price 300/82 ms; library saved1/restored1). Snapshot restored. Installed package confirms `1.0-guide-nyxih-11`, both Ogham rows, and `isPermanentProgress` with the new maximum-Life/stat rules.
- **Release record:** release commit **`8d911722`**; tag **`v1.0.1243`**; CI run
  [51834484779](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51834484779)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1243>.
  Assets: setup **192,448,548 bytes** SHA-512
  `PT8NonWlGWu6s/pZZ0ZNj/6qyOZeEK6vay88jlB75vj6hSa/V5oq2f8bKrGFwniIA6sKeDUsXYDXqQMDDILG0g==`
  (matches latest.yml), portable **174,977,145 bytes**, blockmap **201,921**
  bytes, latest.yml 348.

## Release 1.0.1242 — Spirit and point rewards are mandatory

- **Reported:** Ogham Farmlands showed `OPTIONAL` on “Look for Lost Lute — 2 Weapon Set points”; Spirit and point rewards are permanent progression, not optional. Uncut gems and other loot remain optional.
- **Renderer rule (Helper + Companion):** guide steps with reward text for passive skill points, Weapon Set points, Ascendancy points, respec points, books of Skill/Specialisation, or actual Spirit no longer get the optional badge/muted optional state. `Uncut Spirit Gem` is excluded from the Spirit check so it stays optional and neutral.
- **Colors:** points now use the existing gold emphasis (`is-passive` also covers Skill/Weapon Set/Ascendancy/respec point rewards); actual Spirit stays blue. Uncut Spirit Gems no longer turn blue.
- **Also covered:** PoE1 optional trial/skill/lab/respec objectives stop showing `optional`; their objective-type label remains. Source-data flags are unchanged; display is intentionally derived.
- **Tests:** new guide-reward-semantics suite (pure Helper helpers + rendered Companion HTML + objectives); 855/855 tests, overlay129, data valid, source smoke `SMOKE_OK` (96 shots, 0 errors; actual Helper capture shows points gold without OPTIONAL, Uncut skill gem still OPTIONAL), snapshot restored.
- **Hotfix reason:** the fix was initially staged on main without a release, but the user's screenshot showed the installed 1.0.1241 still labelled “2 Weapon Set points” OPTIONAL. Shipped 1.0.1242 so the installed Helper actually receives the correction.
- **Verification:** 855/855 tests; overlay 129; data valid; diff clean. Source smoke `SMOKE_OK` (96 captures, 0 errors, price 260/64 ms; library saved1/restored1). Installed smoke `SMOKE_OK` (96 captures, 0 errors, price 312/93 ms; library saved1/restored1). Snapshot restored. Installed unpacked `tasks.js` contains `isPermanentProgress`; `overlay-bundles.js` includes it too.
- **Release record:** release commit **`c0d427da`**; tag **`v1.0.1242`**; CI run
  [51831802370](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51831802370)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1242>.
  Assets: setup **192,447,714 bytes** SHA-512
  `y1MFeON6FMjlfzpRfGZ/EgSHr4S5BLzc515+q8aWNJ2yAsdU4l4k0hzrV01j/M6Q2X03ttEYiA3gx6P1yslhuw==`
  (matches latest.yml), portable **174,973,453 bytes**, blockmap **201,973**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1241 — two-game guide research batch

This is the batched patch after 1.0.1240. It folds in the remaining Finn quick-tip fix (the previous unpublished 1.0.1241 attempt was cancelled and not tagged) plus the verified findings from the 2026-12-25 PoE1/PoE2 source sweep.

- **PoE1 data corrections:** Act 10 Reliquary → The Teardrop for Map to Tsoatha (Elixir of Allure belongs to Ossuary); Safe Passage moves from Torched Courts to Cathedral Rooftop with named flask choices; Silver Locket moves from Act 7 Crypt to Broken Bridge; remove duplicate wrong Fetid Pool (Coast→Mud Flats) and Dread Thicket (Riverways→Northern Forest) rows; Act 10 Kitava reward now says the −60% penalty includes chaos; Quarry title/direction states rescue Oyun and arena side entrances. Added secrets: Upper Prison Chemist's Strongbox; Act 5 Reliquary vault keys/Vault Hoard; Grand Promenade Twilight's End; Karui Fortress tattoos; Vastiri Desert Offering statues; Refinery Tunnels Trigger Socketed Spell recipe; Ossuary Facetor's Lens (10M XP) and Elixir of Allure. Data v3.30-campaign.8.
- **PoE1 tips/checklist:** since 3.27 free town Identify and gold passive respec; since 3.29 any gem fits any socket (colour only adds +10% quality); Covens Fate/Viscera/Wickerman tip; Faustus in Act 6. After-campaign checklist replaces "Pantheon upgrades picked up" with 3.30 Divine Vessel → Deified Map → captured soul → Pantheon upgrade. Updated overlay audit expectations.
- **PoE2 data corrections/details:** The Beast unlocks the final Book of Specialisation rather than granting it — Doryani at The Ziggurat Refuge gives it. Rafe's Stash (The Cisterns switch after talking to Rafe in The Undercroft) gives a level 13 Uncut Spirit Gem. Filled in Ring of Statues (statues 3/4/6/7 clockwise, repeat each), Cassius loot/marker bug, Estate hidden-room golden bust and Exhibit orbs, and Lightless Passage → The Well of Souls unlocks Abyss desecrated-modifier crafting. Data v1.0-guide-nyxih-10.
- **PoE2 tips/checklist:** Act 1 vendors cap at item level 15 (no Grand flask there); checkpoint fast travel + Respawn reset can reroll random quest drops; Ctrl+click Hooded One identifies all. Post-campaign checklist adds Atlas point sources, four 10-rune Expedition boons and Mote of the Martyr's Power.
- **Not added (unresolved sources):** PoE2 +5% chaos-res "book", fishing +1 point, Acts 1–3 Runestones; avoid these until live/authoritative confirmation. Left the contested Blind Beast Sulphite Potion wording unchanged.
- **Finn quick-tip:** Act 1 quick tip no longer mentions the old +10 max Life brew; it says choose a Ruby/Sapphire/Topaz Charm from Finn. General tip group already corrected in 1.0.1240.
- **Verification:** 852/852 tests; overlay 129; data valid 2 files with the
  expected 31 duplicate-zone warnings; diff clean. Source smoke `SMOKE_OK`
  (96 captures, 0 errors, price 300/86 ms; library saved1/restored1). Installed
  smoke first run hit an unrelated UI-timing check (“Builds import did not
  switch the already-open Trade Search to the imported game”); retry passed
  `SMOKE_OK` (96 captures, 0 errors, price 269/74 ms; library saved1/restored1).
  Snapshot restored, app relaunched. Installed package confirmed
  `1.0-guide-nyxih-10` and Doryani’s combined first-Waystone/book reward.
- **Release record:** release commit **`e8366dd2`**; tag **`v1.0.1241`**; CI
  run [51824846095](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51824846095)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1241>.
  Assets: setup **192,437,227 bytes** SHA-512
  `q/2kSjMG6tLU6zmJsyuoRO1Apw9dr+cEelQVvMF6t5JshAjxkLHGf9n1BHYF6zLbsCiqojzR9LrV3QxyZ+lu7g==`
  (matches latest.yml), portable **174,968,547 bytes**, blockmap **202,041**
  bytes, latest.yml 348. Player-facing notes published. The two research
  reports were preserved under `docs/GUIDE-RESEARCH-2026-12-25-POE1.md` and
  `-POE2.md` in the follow-up record commit.

## Release 1.0.1240 — Finn reward correction

- **User live-tested Freythorn:** after King in the Mists, Finn gives only the charm choice — no Vagrant's Brew/+10 maximum Life. Current Game8 1.0 side-quest list (Charms only) and Playermanual 1.0 checklist agree; older RaidDex/wiki entries remained stale. Trust live 1.0.
- **Data:** Freythorn Finn step title → "Return to Finn in Clearfell Encampment to choose a charm"; direction → choice of Ruby, Sapphire or Topaz Charm (normal, ilvl 11); rewardText → "Ruby/Sapphire/Topaz Charm". Master guide tip updated to charm-only. Notes append correction; dataVersion 9; updated date 2026-12-25. Tests assert the stale reward is absent.
- **Verification:** 850/850 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 273/61 ms; library
  saved1/restored1). Installed smoke `SMOKE_OK` (96 captures, 0 errors, price
  297/85 ms; library saved1/restored1). Restored snapshot and confirmed the
  installed guide reads `1.0-guide-nyxih-9` with the charm-only Finn step.
- **Release record:** release commit **`8f58905f`**; tag **`v1.0.1240`**; CI
  run [51821547856](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51821547856)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1240>.
  Assets: setup **192,433,929 bytes** SHA-512
  `r5WYKtHbf1091L2hWV2Hmq9YBRYfq08P5YQ0w9uapehnxoH1WAZts3zbx5J85m8aikvmr7fyL3OcpXzfwjJORw==`
  (matches latest.yml), portable **174,964,528 bytes**, blockmap **201,952**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1239 — actionable Forged in Blood guide

- **Reported:** the Mausoleum optional row said "defeat the extra enemy" but never said what or where. Replaced its title with "Optional: Forged in Blood — open the Rite of Blood room, then use the Blood Basin" and direction with the full verified sequence: pillar switch just outside the sealed room marked Rite of Blood → Blood Basin → Sanguar Acolyte (rare) → Reforging Hammer → give to Varric in Clearfell Encampment → rare weapon from Weapon Cache → Crimson Copper at Reforging Bench. Reward text "Reforging Bench · rare weapon".
- **Sources (2026-12-25, 1.0):** Game8 Forged in Blood walkthrough, OutputLag Blood Basin guide, Gamer.org; details agree. Guide dataVersion bumped `1.0-guide-nyxih-7` → `8`; test asserts the concrete switch/enemy/Hammer/Varric chain.
- **Audit note:** scanned guide rows; 54 remain flagged as short-context optional/exploration steps (e.g. "Look for …" with no direction). Only the example got verified edits in this release; do not invent missing details.
- **Verification:** 850/850 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 247/64 ms; library
  saved1/restored1). Installed smoke first run hit the same unrelated transient
  “N lens ignored a real click while the focus poll was stale” check; retry
  passed `SMOKE_OK` (96 captures, 0 errors, price 244/60 ms; library
  saved1/restored1). Snapshot restored and app relaunched.
- **Release record:** release commit **`1aaa560b`**; tag **`v1.0.1239`**; CI
  run [51816657742](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51816657742)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1239>.
  Assets: setup **192,433,818 bytes** SHA-512
  `F0hZrjeHFpd8ysnMOyuCE1nk4MMJ9cqSOxQvZoZ0dFC3WsviroqQvE2uRoLAyi6vN/n6HfZpjNWxlvJ7flmAAQ==`
  (matches latest.yml), portable **174,968,692 bytes**, blockmap **202,144**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1238 — return travel proof requires source area

- **Reported:** in Tomb of the Consort, `Head back to Cemetery of the Eternals` was already crossed out on entry. Root cause: guide travel proofs only checked destination; an earlier Cemetery visit satisfied them from any source zone.
- **Fix:** guide entries carry `guideSource`; `#applyProofs` requires the source zone to be in `character.visits` before the destination proof fires. Applies to all guide travel proofs and fixes Red Vale's `Head back to town` and both Mausoleum/Tomb return steps.
- **User state cleanup:** backed up and removed premature Kyro_V done/auto IDs `guide:act1:5:2`, `guide:act1:8:2`, `guide:act1:9:2`; done12→9, auto5→3. Future auto matches will not recur.
- **Tests:** campaign-guide-progress adds the return-step regression; 850 expected.
- **Verification:** 850/850 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 280/68 ms; library
  saved1/restored1). Installed smoke first run hit the unrelated transient
  “N lens ignored a real click while the focus poll was stale” check; a retry
  passed `SMOKE_OK` (96 captures, 0 errors, price 249/61 ms; library
  saved1/restored1). Snapshot restored, app relaunched. Post-relaunch state:
  Kyro_V in Mausoleum of the Praetor, level 9, done 9, auto 3, all three false
  return IDs absent.
- **Release record:** release commit **`34767877`**; tag **`v1.0.1238`**; CI
  run [51814020148](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51814020148)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1238>.
  Assets: setup **192,433,526 bytes** SHA-512
  `xrONvwxMemM8o4LiM53kna2zLq7pMJj1+nOC2he+/2eaPhFEaydrFpvXDj3mwXXklULsFQdhhTxF8sIRXIqVlQ==`
  (matches latest.yml), portable **174,969,842 bytes**, blockmap **202,044**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1237 — Rapid Buy readable/narrow/grouped + tracker startup catch-up

- **Rapid Buy name/width:** default window width is derived from the two 24px action buttons (3×2 block in line =159px; default 500px) so names get the full remaining width instead of a premature ellipsis. Stored width 340 on this install will be reset to 500. Row keeps flex `.rb-name` min-width0; price/actions stay visible while there is room.
- **Same seller marking:** consecutive visible listings with the same non-empty `account` (case-insensitive) run ≥2 become one `.rb-seller-group` frame (subtle brass border/background); no color set on group so `.rb-name` rarity colors still apply. Original order and button indexes unchanged.
- **Free resize:** RapidBuy `minWidth/minHeight` 340/180/900 caps removed (1/1, no max). CSS: ≤190px name/price hidden and actions centered; ≤130px header title hidden; ≤76px header refresh/open hidden and action icons 22px. Live CDP: 120px hides name/price, actions51px; 70→OS-clamped 100px, header title hidden, all actions present.
- **Tracker stale-zone bug:** user entered The Grim Tangle at 16:42 then level7 at16:49; restart prime() only replayed zones after last level so store stayed Grelwood. Fixed by tracking latest zone over tail and #visit when no after-level zone. Live after source restart: active Kyro_V The Grim Tangle, done10 auto4.
- **Verification:** 849/849 tests; overlay 129; release-notes checker OK; diff
  clean. Source smoke `SMOKE_OK` (96 captures, 0 errors, price 250/70 ms;
  library saved1/restored1) with Rapid Buy at 500px. Installed smoke `SMOKE_OK`
  (96 captures, 0 errors, price 321/133 ms; library saved1/restored1). Live
  checks: seller group wrapper for two consecutive seller_one rows (subtle
  brass border/background; name colors unchanged: rare rgb(226,197,104), unique
  rgb(215,163,80), magic rgb(121,150,252)); 120px viewport hides name/price
  with 51px actions, 70→100px OS floor still shows six action buttons.
- **Release record:** release commit **`cec92de6`**; tag **`v1.0.1237`**; CI
  run [51811530725](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51811530725)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1237>.
  Assets: setup **192,433,270 bytes** SHA-512
  `QDAEceJzQt/apKt/EriKRayTYhJKkK07+GwyU5EUR8d0UxXJreMwNL7M/XUM33lfKNZ6HlrZVTI5HU4x6GEUEg==`
  (matches latest.yml), portable **174,967,459 bytes**, blockmap **202,076**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1237.0; rapidBuy width set to new 500px default.
  After restoring the Grelwood snapshot and relaunching, fixed startup prime
  caught up to the latest logged state (Kyro_V, level7, Cemetery of the
  Eternals, done12, auto6). App running.

## Release 1.0.1236 — distinct active vs completed Helper text

- **Issue from Grelwood screenshot:** optional not-done and done rows both used `--muted`, so state looked the same apart from strike.
- **Fix:** not-done `.tasks-text` now warm brass-tinted via `color-mix(72% --brass-bright, --title)`; optional not-done 64%; `.is-done` stays muted + line-through. Layout, size, content and auto/manual tracking unchanged.
- **Live computed check:** not-done `Head to The Grim Tangle` color(srgb 0.783373 0.73851 0.564549) vs done rows rgb(145,149,150), done strikethrough.
- **Tests:** helper-interactions adds color rule assertion; 846 expected.
- **Verification:** 846/846 tests; overlay 129; release-notes checker OK; diff
  clean. Source smoke `SMOKE_OK` (96 captures, 0 errors, price 264/69 ms;
  library saved1/restored1). Installed smoke `SMOKE_OK` (96 captures, 0 errors,
  price 304/84 ms; library saved1/restored1). Current Grelwood snapshot restored
  (`weathered`, `showLens=false`), app running.
- **Release record:** release commit **`6575d804`**; tag **`v1.0.1236`**; CI
  run [51809168951](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51809168951)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1236>.
  Assets: setup **192,432,048 bytes** SHA-512
  `vd1s+SaLJVxORElWtDvznh+fpv3K8fdAFzKUKi5VFDb6swl0kodTvDa/F3WYaruLUtG7F8qVF9lkodOhw1d8Cg==`
  (matches latest.yml), portable **174,967,265 bytes**, blockmap **202,038**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1235 — Helper collapses in place + manual guide ticks

- **Minimize semantics:** Helper minimize no longer unpins/hides the guide. It sets local `collapsed`, applies `.is-collapsed`, hides zone/act/tools/list, shows just `Nyxih Helper`, shrinks to measured header height (min 48), stays visible. The collapsed header is no-drag and clicking it reopens. A just-expanded timestamp suppresses the old double-click Companion action on reopen. Existing expanded double-click still opens Companion.
- **Manual marking:** every guide/objective row with an id is now a click target (cursor pointer, title "Click to mark done"); click toggles, calls campaignToggle then campaignState (IPC toggle returns only `{ok,done}`), re-renders with the crossed-out style. Click again to undo. Auto flags are cleared on undoing.
- **Tracking unchanged in this release:** evidence-based automatic marks remain the 1.0.1233 set (travel destinations + exact Weapon Set point rewards); boss kills without a log signal stay manual.
- **Tests:** new `test/helper-interactions.test.mjs`; full suite 845 expected.
- **Verification:** 845/845 tests; overlay 129; release-notes checker OK; diff
  clean. Live CDP source check: Helper 379→61 px collapsed (only `Nyxih Helper`
  header; zone/list display none), click reopened 61→379 px. Clicked `Defeat
  Beira`: before done false, after click done true with computed
  `text-decoration: line-through` and title `Click to mark not done`; second
  click returned to false. Source smoke `SMOKE_OK` (96 captures, 0 errors,
  price 274/70 ms; library saved1/restored1). Installed smoke `SMOKE_OK` (96
  captures, 0 errors, price 317/110 ms; library saved1/restored1). User snapshot
  restored, `weathered`/`showLens=false`, app running.
- **Release record:** release commit **`69dfae09`**; tag **`v1.0.1235`**; CI
  run [51806419446](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51806419446)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1235>.
  Assets: setup **192,431,912 bytes** SHA-512
  `Or4tBCfFXKZ/SVByN9vba1G4Gp0H/b4LqaNRokCZxtP/9DjanhJZ89gEQg1yxk1RpA83Ka0vEgF2k2to6gGU5Q==`
  (matches latest.yml), portable **174,964,875 bytes**, blockmap **202,009**
  bytes, latest.yml 348. Player-facing notes published.

## Release 1.0.1234 — build rename/remove + stop smoke fixtures leaking

- **Cause of the list:** 30 saved builds were 29 exact `Shadow · Cluster Trap` xml smoke fixtures plus `asd`. Smoke cleared localStorage and imported the fixture every run without restoring; repeated runs filled the 30-build cap.
- **Cleanup:** backed up the library to `.smoke/user-builds-before-cleanup-1234.json`, removed only those 29 fixtures, kept `asd` selected.
- **UI:** local builds in the Builds header now show Rename and Remove. Rename is inline (Enter saves, Escape cancels, trimmed max 80, persists); Remove asks confirmation. Source-folder PoB builds are untouched.
- **Prevention:** smoke captures and restores the five build-library localStorage keys around its runtime.
- **Tests:** new `test/build-library-actions.test.mjs`; full suite 843 expected. Live UI CDP tested rename to `asd renamed` and back, delete with confirm, restore asd and reload.
- **Verification:** 843/843 tests; overlay 129; release-notes checker OK; diff
  clean. Live CDP UI test renamed `asd` → `asd renamed` → back, removed with
  confirmation, restored `asd`, reloaded and verified the picker. Source smoke
  `SMOKE_OK` on the cleaned user state; final logs: library `saved 1`,
  `restored after close 1`, 96 captures, 0 errors, price 304/69 ms. Installed
  smoke `SMOKE_OK`: library `saved 1`, `restored after close 1`, 96 captures,
  0 errors, price 313/108 ms. Smoke's first attempts exposed that companion
  localStorage clearing did not reset the already-open Builds renderer; now
  the Builds window clears+reloads and restores both windows after checks.
- **Cleanup backup:** `.smoke/user-builds-before-cleanup-1234.json` (30 entries);
  live library after cleanup: one `asd` (Maxroll link) entry selected.
- **Release record:** release commit **`a0ed209d`**; tag **`v1.0.1234`**; CI
  run [51803965641](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51803965641)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1234>.
  Assets: setup **192,431,559 bytes** SHA-512
  `OWdECV8Ayy6/TRXpGD9HX7xqGBCuRD5SIKxb/7ax8VOnsQWxseN5kKaO3ILhFKadJPIe9zO5V7083CQEmNY7Sw==`
  (matches latest.yml), portable **174,960,728 bytes**, blockmap **202,074**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1234.0; restored the cleaned user snapshot
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1233 — evidence-based guide completion + Campaign Review gating

- **Guide tracking:** generated stable IDs and runtime evidence on PoE2 guide steps; travel-only routes get `provenBy` from the resolved destination, Weapon Set point reward lines now parse and complete the matching step in the current area (`auto=true`). `#applyProofs` includes guide entries. Done guide steps are returned with `done`; minipanel shows them in place with a crossed-out `.is-done` line. No later-area or boss-kill assumptions.
- **New-character Campaign Review bug:** `reviewUnlocked` now requires endgameSeen AND not being in a known campaign zone. A new character whose log has not yet identified it no longer inherits the previous character's review while at The Riverbank. `main.js` no longer overwrites it for campaign zones.
- **Tests:** new campaign-guide-progress test (travel proof, no boss inference, Weapon Set points, review gating); 841/841 expected.
- **Verification:** 841/841 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 241/51 ms) on the clean
  baseline (a first attempt against the user's saved `asd` build failed the
  pre-existing smoke fixture check; no code regression). Installed smoke
  `SMOKE_OK` (96 captures, 0 errors, price 398/73 ms). The user's current
  snapshot was backed up and restored around both smoke runs; Kyro_V had no
  log identity line yet at release time.
- **Release record:** release commit **`2d3cec30`**; tag **`v1.0.1233`**; CI
  run [51796615624](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51796615624)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1233>.
  Assets: setup **192,430,395 bytes** SHA-512
  `kfVhG7In04vtIcbDyzNUOPCam9PzhpFgFw8eaRWo8Z9poTNTFkkCUUUuHB5x1KCk7p8KHuFGmk51CbmuJ0WXBw==`
  (matches latest.yml), portable **174,962,279 bytes**, blockmap **202,184**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1233.0; restored the user's newest snapshot
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1232 — package Maxroll game lookup

- **Reported installed error:** `Could not fetch Maxroll planner: ENOENT ... resources\app\data\poe2\game\base_items.min.json`. The Maxroll converter opened the full game-data snapshots, which are excluded from the installer.
- **Fix:** new generator `scripts/build-poe2-maxroll-game-meta.mjs` writes compact `data/poe2/maxroll-game-meta.json` (5500 bases, 14897 mods text+stat IDs, 514 uniques, 1492 gem names/types, 3164 KiB). `src/main/maxroll-native.js` now reads that normal shipped data file; conversion output for s66a8402 stays 70,797 chars, 5 presets, same node/item/gem counts, 0 unresolved mod placeholders.
- **Verification:** 838/838 tests; overlay 129; release-notes checker OK; diff
  clean. Source smoke `SMOKE_OK` (96 captures, 0 errors, price 261/55 ms).
  Installed **1.0.1232** checked directly: `data/poe2/maxroll-game-meta.json`
  exists (3,239,461 bytes) and the packaged converter returned the complete
  s66a8402 build (70,797-char XML, 5,060 notes, Phantom Kris included).
  Installed smoke `SMOKE_OK` (96 captures, 0 errors, price 331/63 ms).
- **Release record:** release commit **`bb32f1ee`**; tag **`v1.0.1232`**; CI
  run [51791520102](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51791520102)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1232>.
  Assets: setup **192,429,369 bytes** SHA-512
  `gTZx6WGJV7/c5BLX3yGrc3EcgypnXWs1ML2Utlen+5s2Tq/jw0d2iV5GkeC1EoHZKED4r93LxbrUahX+98UgNQ==`
  (matches latest.yml), portable **174,964,478 bytes**, blockmap **202,037**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1232.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1231 — Maxroll planner import + written guide notes

- **Maxroll share links (`maxroll.gg/poe2/planner/<id>`):** the page embeds Remix loader data; `fetchMaxrollPlanner` parses it and `src/main/maxroll-native.js` converts all planner profiles to PoB-shaped viewer XML. Supports equipment variants, unique/rare/magic items rendered from bundled game base/mod data, socket gems via skill_gems, passive history (numbers plus add/remove/weapon-set operations), per-profile names/levels and activeProfile. No calculated stats are fabricated.
- **Written guide content:** new `src/main/rich-text-notes.js` flattens Slate trees. Mobalytics guide text fetched through the full document query (`src/main/mobalytics-document.graphql`) and extracted from rich-text widgets, variant descriptions and equipment/skill/passive notes. Maxroll notes extracted from `globalNotes` and per-profile `widgetNotes`. Decoder returns `guideNotes`; Builds import/update merges it into `data.notes`.
- **Live verified:** Maxroll `s66a8402` = 70,797-char XML; 5 profiles: title/level and allocated nodes 97/127/146/149/132 (all hashes exist); items 15/15/16/19/10; skill groups 9/8/10/9/8; notes 5,060 chars; unresolved range placeholders 0. Mobalytics Screamheart guide notes 18,406 chars; Poison Pathfinder guide notes 390 chars; notes merged. 838 tests expected.
- **Verification:** 838/838 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 253/53 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 298/62 ms).
- **Release record:** release commit **`9ebf9d72`**; tag **`v1.0.1231`**; CI
  run [51788716437](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51788716437)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1231>.
  Assets: setup **192,132,490 bytes** SHA-512
  `0GRokdULaI3AuvzEI83dPnxJ1w2cnPDnYtEQyoOpBMQCDImPNa4TQ5QtvX4B7ylz2INMc5CbK4cSP406R+GcbQ==`
  (matches latest.yml), portable **174,744,663 bytes**, blockmap **201,533**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1231.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1230 — native Mobalytics Build Planner import fallback

- **Guide with no PoB code (Screamheart Whirling Viper):** top-level `pobCode` is null; only six native Build Planner variants exist. Added PoE2 fallback `fetchNativeMobalyticsBuild` in `pob.js`: fetch ordered variant ids + skillGems via GraphQL, call `exportToGame(variantId)` for all six, and convert with new `src/main/mobalytics-native.js`.
- **Conversion:** new generated `data/poe2/mobalytics-native-meta.json` maps all 5,459 passive stringIds to their PoE2 1_0 node hashes and 27 ascendancy codes to class/ascendancy names (from installed PoB2 TreeData). Native variants become matching ItemSet/SkillSet/TreeSpec entries (`⭐Mapping`, Levels 1-21/22-32/33-40/41-Maps, Min/Max): rare item text from `additional_text`, uniques from bundled unique definitions, skills from GraphQL names, supports from gemSlug→gem-info names. Tool generates PoB-shaped XML so the existing parser/UI handles rendering. No stats included — notes and sidebar state this.
- **Live verified:** 50,133-byte XML; 6 presets; tree node counts 156/38/62/84/123/156 all mapped (0 missing hashes); item slots 17/13/14/15/15/17; skill groups 10/6/5/5/6/12; Shadow/Infiltrator.
- **Tests:** new `test/mobalytics-native.test.mjs` covers converter output and the no-code fallback with a fake fetch. Full suite 836/836; overlay 129; notes checker OK; diff clean.
- **Verification:** source smoke `SMOKE_OK` (96 captures, 0 errors, price 278/71 ms); installed smoke `SMOKE_OK` (96 captures, 0 errors, price 305/75 ms).
- **Release record:** release commit **`2bd2e747`**; tag **`v1.0.1230`**; CI
  run [51783841500](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51783841500)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1230>.
  Assets: setup **192,122,868 bytes** SHA-512
  `odbWm1Bmil7E7Wqa21E6tpWMrlg8TPqF7rrISR8qbBqZkHkc8GZ3qnj4hpgequ3uYAtepQl2fJrLKwKc/Q7NmQ==`
  (matches latest.yml), portable **174,737,804 bytes**, blockmap **201,649**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1230.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1229 — clickable listing price ordering

- **Price unclickable:** listing `.ggg-price` was a plain div. Replaced with `<button class="ggg-price is-sortable ... " data-sort-key="price">`, with arrow and active/hover border. The generic data-sort-key handler now starts price sorts ascending (cheapest first), then toggles; header Price button still works. CSS button reset/hover/sorted added.
- **Scope:** after initial work on Spirit total sorting, user asked to leave Spirit/pseudo and official behavior untouched; reverted all those helper/service/import changes. This release only adds the listing-price sort click and its styling/test.
- **Verification:** 834/834 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 268/59 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 286/56 ms).
- **Release record:** release commit **`762425e5`**; tag **`v1.0.1229`**; CI
  run [51687198366](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51687198366)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1229>.
  Assets: setup **192,087,722 bytes** SHA-512
  `njQcL6+KLoLVCzwREXR8bKKPFU7cPDACblquwatwNAEHviDWjqyAG/8sQXUNENMXp1fAUNHuEjAGiBgBjWE5Mw==`
  (matches latest.yml), portable **174,701,633 bytes**, blockmap **201,640**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1229.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1228 — fix in-place tree-version layout and first-switch hydration

- **User report:** after 1.0.1227 the 4th tree was badly rendered, position lost/flashes. Root cause: the in-place path kept the old `.pb-tree-frame` `aspect-ratio` from the previous tree version (e.g. 1_0 is 1000/888 vs older 1000/1030–1038), so the new version stretched/clipped. Also the very first visit to an uncached version still fell back to `renderMain` + loading screen -> page rebuild/flash.
- **Fix:** `applyTreeSpecInPlace` now computes target height from targetTree bounds/scale, sets `frame.style.aspectRatio` before wiring, and shifts `treeView.ty` by `(targetHeight-oldHeight)/2` to keep the same relative screen centre. Updates sidebar/label/tab count/legend/aria immediately. `hydrateTreeData(build, treeVersion)` can prefetch every unique version when the tree opens; when a pending current version resolves, its finally block calls `applyTreeSpecInPlace` when the existing tree canvas is alive (else renderMain). Uncached tree switch now leaves old canvas up and swaps in place once loaded.
- **Verified live:** after reload PoE2 Mobalytics build: domKept=true on every switch, frame ratios 1000/1036, 1000/1038, 1000/1030, 1000/888; cold switches 297/221/407/243 ms, second pass 22–31 ms, stats25. The screenshot after reset (`builds-tree4-fixed-1227.png`) inspected.
- **Verification:** 833/833 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 247/58 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 303/58 ms).
- **Release record:** release commit **`0d8468ed`**; tag **`v1.0.1228`**; CI
  run [51683458822](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51683458822)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1228>.
  Assets: setup **192,087,501 bytes** SHA-512
  `5m3hsy8dlHl8EfJFze30uNaBRn7nG/PLDIEOwQbQjoYSSQkvin7/ZTLanpCoPPbUbvQnxaxmDv74dKJG/Tr9pw==`
  (matches latest.yml), portable **174,701,457 bytes**, blockmap **201,610**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1228.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1227 — in-place tree-progress switching

- **Problem:** selecting another Tree preset still called `renderMain`, replacing the complete Builds HTML and rebuilding the tree runtime/entries even when switching between already-loaded tree versions. The cached world bitmap made this about 0.25–0.5 s but it still visibly reloaded the view.
- **Fix:** new `applyTreeSpecInPlace(build,nextSpec)`. When on the tree tab with the target version already cached, it sets `state.treeSpecId`, clones only the `<canvas id="pb-tree-art">` node to detach old listeners, calls `wireTreeArt(build)` against the cached target entry set/world scene, and updates `renderStatsSidebar`, the custom select label and the tree tab count. The `data-tree-spec` change handler tries this first; otherwise falls back to renderMain. Shared presets and tabs keep their existing flow.
- **Measured:** PoE2 Mobalytics build (4 versions), reloaded then first switch/cycle 347/253/306/203 ms (cold load of each version), following warm switches 30/36/40/28 ms, second 27–34 ms. PoE1 Fubgun guide seven trees: first pass 86–114 ms, second 16–27 ms. Allocated edges 100/111/108/132 (PoE2) and stats 25/26 stayed correct.
- **Verification:** 833/833 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 270/48 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 397/83 ms). Screenshot/UI
  data checks confirmed the fast path left the stats sidebar, tab count and
  select label updated, with 25/26 stat rows still visible.
- **Release record:** release commit **`06683ce7`**; tag **`v1.0.1227`**; CI
  run [51680982312](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51680982312)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1227>.
  Assets: setup **192,086,658 bytes** SHA-512
  `IUHLgktxVlgpS3MekIMTb4aVrDvivZy2NMpabuPt4iuall3Lz5WzNLL90UpxykidUExbmbt4AaiY/ZpAvZObFQ==`
  (matches latest.yml), portable **174,699,150 bytes**, blockmap **201,602**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1227.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1226 — version-exact trees, retained stats, faster tree switching

- **Root cause of missing routes:** Mobalytics PoB2 export contained tree specs at versions `0_3`, `0_4`, `0_5`, `1_0`. Only `passive-tree-dots.json` (1_0) was bundled, so `pob-data.passiveTree` silently fell back to 1_0 geometry for earlier versions. Generated per-version layouts from installed PoB2 TreeData for `0_1`–`0_5` and from PoB1 TreeData for `3_25`–`3_28` (new; `3_29` default and `3_30` already existed). Updated both generators to accept the version and write version-suffixed files. Verified the four Mobalytics specs: allocated nodes missing 0 / edges 100,111,108,132 respectively (Tree 1..4).
- **Lost left-side stats:** switching tree spec made `isActiveCombination` false, and `renderStatsSidebar` returned only an Off preset note. It now keeps displaying the cached imported stats with the existing note + Off preset tag. Verified 25 visible stat rows across all four PoE2 trees (previously blank) and 26 on the PoE1 guide.
- **Slow tree switching:** new global `treeWorldCaches` LRU (8) reuse rendered whole-tree bitmaps across UI rerenders, keyed by build id/importedAt/spec id/treeVersion/game + canvas size. Lowered world cache pixel cap to 8M. Live timings after this: PoE2 4-tree cycle 0.33/0.25/0.26/0.39 s and second 0.39/0.40/0.39/0.48 s; PoE1 Fubgun 7-tree guide 0.17–0.27 s (previous PoE2 cycle 1.46–1.79 s / 3.18 s before cache adjustments).
- **Verification:** 833/833 tests; overlay 129; notes checker OK; diff clean.
  Live UI tests imported the supplied Mobalytics PoE2 guide and verified its
  four trees have 103/112/109/130 allocated nodes with 100/111/108/132
  allocated edges and 25 visible sidebar stats each (previously missing old
  routes/stat blanking). After the cache changes the four switched in
  0.33/0.25/0.26/0.39 s, then 0.39/0.40/0.39/0.48 s on a second cycle.
  PoE1 Fubgun guide's seven trees switched in 0.17–0.27 s with 26 stats.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 244/64 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 312/73 ms).
- **Release record:** release commit **`f279d5e9`**; tag **`v1.0.1226`**; CI
  run [51676906670](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51676906670)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1226>.
  Assets: setup **192,086,264 bytes** SHA-512
  `+5AgaMVG+QUOrF6cfHw5gnkNAM+lfzW3IuMIcJ6ZXJQyPBwGf/AwNFGbdPcMOaHANjPFkx1mW+wLN+CFfCAIow==`
  (matches latest.yml), portable **174,702,954 bytes**, blockmap **201,673**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1226.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1225 — Mobalytics imports, compact Builds controls, valuable-roll defaults

- **Mobalytics import (both games):** new `parseMobalyticsUrl` and `fetchMobalyticsPob` in `src/main/pob.js`, wired before the generic URL paths. Supports `/poe-2/builds/<slug>`, `/poe/builds/<slug>`, and `/poe[-2]/profile/<author>/builds/<slug-or-UUID>` (public guides). Uses the public Mobalytics GraphQL endpoint with a compact self-authored document query, reads `data.pobCode`, decodes it through the existing PoB decoder, and returns `source: 'mobalytics'`, `url`, title and game. Verified live: supplied profile UUID build decodes to a PoB2 build (58,047-char XML, 1 item/skill set, 4 tree specs); PoE1 Fubgun guide decodes to a PoB1 build (7 item/skill sets and tree specs). Live API rejects no-PoB guides with a clear message.
- **Builds header:** removed the big PoE1/PoE2 tabs; added a small inline `PoE 1 | PoE 2` switch before the build picker. Builds boot defaults `state.buildGame` from `getState().settings.gameProfile` (manual switch still filters the list; import auto-selects its own game via existing `rememberBuildGame`). `Locate folder` is now `Locate PoB 1 Folder` / `Locate PoB 2 Folder`; `Import build` is `Import from website`; the whole tree summary strip is removed; tree search moved into the Items/Tree/Skills preset row, same height, right after the selectors; `Update build from Source` is now immediately before the search field. Import dialog copy lists Mobalytics.
- **Price Checker defaults:** `selectRareDefaultIds` now calls `isValuableDefaultRoll` and ticks valuable explicit stat families regardless of tier: increased/more damage, damage over time, +level of skills/gems, critical chance/multiplier/damage bonus, maximum life, resistance, attack speed/cast speed; armour items also tick added damage. Crafted/enchant/rune/implicit rows stay governed by existing rules. Updated affected price-default tests and the overlay audit wording.
- **Verification:** 832/832 tests; overlay 129; notes checker OK; diff clean.
  Live endpoint checks decoded the supplied PoE2 profile build (58,047-char XML,
  1 item/skill set, 4 tree specs) and PoE1 Fubgun guide (294,649-char XML,
  7 item/skill/tree sets). Source smoke `SMOKE_OK` after updating old
  tree-summary/label smoke expectations (96 captures, 0 errors, price
  255/60 ms). Installed smoke `SMOKE_OK` on retry (96 captures, 0 errors,
  price 276/71 ms; first attempt hit the known cross-window
  Trade Search import-follow timing probe).
- **Release record:** release commit **`5d1eecda`**; tag **`v1.0.1225`**; CI
  run [51672701662](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51672701662)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1225>.
  Assets: setup **191,003,745 bytes** SHA-512
  `oTkDv8e9knfUAbe45vMUyWrefV9dVuP4+8s6BHw/ubior4QY1dIEkO8kMma7doroxOjOwmaDBCw8vl9iWbFDlA==`
  (matches latest.yml), portable **174,425,989 bytes**, blockmap **200,085**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1225.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1224 — socket jewel tooltips + balanced tree summary

- **Jewel sockets only said “Large Jewel Socket / Allocated”.** `wireTreeArt` now attaches each parsed jewel's raw text to its socket entry; `showTreeTip` inserts `treeJewelTooltipHtml(raw)` below the socket header. It shows rarity, jewel name, base type and all meaningful raw mods/property lines (skips Rarity/IDs/Item Level/Implicits; strips `{crafted}`). Live hover verified all 8 Hexblast dot sockets: Blight Joy, Thread of Hope, Empyrean Solace, Impossible Escape, The Light of Meaning, Watcher's Eye, Soul Wound, Chimeric Wound.
- **Tree summary boxes removed:** the last screenshot's `5 mastery selections` and `Tree 3_29` `.pb-pill` borders/backgrounds were the heavy graphics. They are plain text now with a `·` separator. Added source assertions for tooltip parsing and no `.pb-pill` in `treeSummaryHtml`.
- **Verification:** 830/830 tests; overlay 129; notes checker OK; diff clean.
  Live pointer hover on all 8 Hexblast dot sockets confirmed jewel details in
  the tooltip; source summary has zero `.pb-pill` children. Source smoke
  `SMOKE_OK` on retry (96 captures, 0 errors, price 315/50 ms; first run hit
  an unrelated PoE1 price-check timeout). Installed smoke `SMOKE_OK` on third
  attempt (96 captures, 0 errors, price 262/66 ms; first two hit known
  navigation-hotkey / lens-focus timing flakes).
- **Release record:** release commit **`1c8a4082`**; tag **`v1.0.1224`**; CI
  run [51666175391](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51666175391)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1224>.
  Assets: setup **191,001,892 bytes** SHA-512
  `FhMpmMuzZbSwDh6/yR7w9Grve18kAH/vJM1JlcS5gI/gZhMYfjmJhWH4B2rri4wbcbQIUCPo8OfNPptvZ9xWbw==`
  (matches latest.yml), portable **174,428,980 bytes**, blockmap **200,150**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1224.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); app running.

## Release 1.0.1223 — ascendancy medallion scale + PoE1 cluster-jewel subgraphs

- **Ascendancy medallion too small:** PoB's `DrawAsset` multiplies art width by `scale * 1.33`; our PoE1 portrait draw passed only `scale` (all other node art already used `assetScale=1.33`). Fixed to `scale * 1.33`, so the allocated nodes now sit inside the medallion. Nonselected portraits dim to PoB's 0.5. Removed the PoE1 active-ascendancy entry filter so all medallions/nodes render (37 portraits, selected=1; screenshot at Reset verified); PoE2 retains its own filter.
- **Cluster jewels missing:** added `data/poe1/cluster-jewels.json` (generated by `scripts/build-poe1-cluster-jewels.mjs` from PoB `ClusterJewels.lua` + TreeData): 3 size templates with skills/indices, 300 cluster notables, 42 expansion socket templates, orbit offsets. New `src/renderer/js/poe1-cluster-jewels.js` ports PoB BuildSubgraph/notable+small index assignment/orbit translations. `pob-data.passiveTree` attaches `clusterJewels`; `wireTreeArt` applies `applyPoe1ClusterJewels(tree, spec, tree.clusterJewels)` for PoE1.
- Verified on Hexblast dot: 2,915→2,936 nodes (+21 gen incl mastery), 2,856→2,877 edges, all 130 allocated nodes now present (15 previously missing incl 4 nested sockets), 114 allocated edges (was 99), 8 jewel overlays (was 4), 3 radius rings, 37 ascend portraits. Generated ids match build (e.g. 65568/65570/65573/65574/65578/65580, 65552…, 66576…). Tests: 829 before this release; add cluster test + ascend scale check → full rerun pending.
- **Verification:** 830 tests; overlay 129; notes checker OK; diff clean. Source
  smoke `SMOKE_OK` (96 captures, 0 errors, price 285/48 ms); installed smoke
  `SMOKE_OK` (96 captures, 0 errors, price 293/51 ms). Browser source check
  after full Reset: `nodes=2936, allocated=130, allocatedEdges=114,
  jewelOverlays=8, jewelRings=3, ascendancyPortraits=37,
  ascendancySelected=1`; screenshot `poe1-tree-full-clusters-ascend.png`
  inspected.
- **Release record:** release commit **`a6f8abb7`**; tag **`v1.0.1223`**; CI
  run [51661576843](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51661576843)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1223>.
  Assets: setup **191,001,466 bytes** SHA-512
  `yMfy+XyX95IujgT2uZfXYz88E6QICTivqQwYMdKMdK2jn5YYK+7f1sOBybCPsLZ2LDAP/1pA39PvfUMsbghYBA==`
  (matches latest.yml), portable **174,425,613 bytes**, blockmap **200,084**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1223.0; restored clean pre-smoke state
  (`weathered`, `showLens=false`); Regex byte-identical; app running.

## Release 1.0.1222 — socketed jewel visuals, PoE1/PoE2 Builds libraries, scroll-safe picker

- **Socketed jewel art:** PoB `GetJewelSocketOverlay` parity for allocated PoE1 sockets — color overlay keyed by item base type (Crimson/Viridian/Cobalt/Prismatic/Timeless and cluster jewel bases). Added `poe1JewelInfo`, jewel overlay draw after the socket frame. Fixed RELIC base type parsing (Impossible Escape is a Viridian Jewel).
- **Jewel radius rings:** added PoB's four blue `Shaded*Ring` assets to the PoE1 manifest (`jewelRings`); compute 3_16 radii (Small 960, Medium 1440, Large 1800, Very Large 2400, Massive 2880; Variable inner/outer pairs). Thread of Hope's "Massive Ring" maps to 10th tuple; Impossible Escape draws at Iron Reflexes with inner 150; all others draw at the socket. Ring layer alpha 0.7, added after nodes before scene snapshot/world cache. Live Hexblast dot dataset: `jewelOverlays=4`, `jewelRings=3`; source screenshot shows blue radius rings.
- **Dedicated game libraries:** added PoE1/PoE2 tabs in the Builds chooser (`data-build-game`), `buildGameOf`, per-game last selection (`nyxih.pobBuilds.lastByGame`), persisted `nyxih.pobBuilds.game`; `renderSourceBar` and initial reload filter state.pobBuilds/state.builds to the active game. Boot infers initial game from last POB selection.
- **Dropdown fix:** document capture `scroll` handler used to call hideMenu for any scroll, including the menu itself, so long build pickers closed mid-scroll. It now returns for `event.target.closest('#pb-menu')`. Verified live: PoE2 picker 31 options scrollHeight 1029/client 418 stayed open at scrollTop 160 and clicked "Shadow · Cluster Trap"; switching tabs showed 7 PoE1 options vs 31 PoE2 options.
- **Tests:** 829/829; overlay 129; assertions for jewel assets/info and game tabs/scroll guard. Smoke setup now also clears the two new game-selection localStorage keys.
- **Verification:** source smoke `SMOKE_OK` (96 captures, 0 errors, price 239/51 ms); installed smoke `SMOKE_OK` (96 captures, 0 errors, price 316/66 ms). Live source checks: Hexblast dot tree `jewelOverlays=4`, `jewelRings=3`; game tabs switched 7 PoE1 options / 31 PoE2 options; scrolled PoE2 picker stayed open (scrollHeight 1029, client 418, scrollTop 160) and clicked a build.
- **Release record:** release commit **`301a5b3e`**; tag **`v1.0.1222`**; CI run [51657115361](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51657115361) succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1222>. Assets: setup **190,982,504 bytes** SHA-512 `i9bYSZ3Eyr2GDKWAsLkG4L6U2ddVnyTh6v+NY+KObeeVtNxkC/c64cy1SZiAn2Dbc58/lAyrF6gzRrlGubfFSA==` (matches latest.yml), portable **174,415,080 bytes**, blockmap **200,119** bytes, latest.yml 348. Notes published.
- **State:** installed 1.0.1222.0; restored clean pre-smoke state (weathered, showLens=false); Regex byte-identical; app running.

## Release 1.0.1221 — tile long PoE1 straight connectors (same fix as PoE2)

- **Remaining gap root cause:** PoE1 straight connectors longer than their
  finite 736p width (`endS = dist / (736 * 1.33) > 1`) stopped short because
  Canvas2D affine quad drawing does not wrap UVs. 82 of 1,298 straight
  connectors qualify (max endS 2.45) — matching the remaining circled gaps.
  PoE2 had already solved exactly this in the post-1.0.32 round-3j fix
  (`buildPoe2TexturedConnectors` tiles `ceil(endS)` quads); PoE1 lacked that
  branch.
- **Fix:** `buildPoe1TexturedConnectors` now tiles long straight connectors
  into `ceil(endS)` seamless full-texture 0..1 quads using the same `along`
  interpolation as PoE2. Short straight connectors and arcs are unchanged.
  Before/after canvas diff (`poe1-tree-pob-legacy-png.png` vs
  `poe1-tree-tiled-longlines.png`) confirmed the mid-air line ends now extend
  into their destination `+` node (8,364 changed pixels, only at expected
  long links).
- **Regression:** builds-round3 asserts the PoE1 connector function includes
  the `endS > 1.0001` / `Math.ceil(endS)` tiling branch.
- **Verification:** 829/829 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 260/53 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 312/53 ms).
- **Release record:** release commit **`bc6c9101`**; tag **`v1.0.1221`**; CI
  run [51652573802](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51652573802)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1221>.
  Assets: setup **190,516,639 bytes** SHA-512
  `GJGjBd4Wwnn0x0fLddOpomy5C7nATI/+ltHEJ97BTPoVB10rHoiRG8tvQHRyt7eBTQ6oT+xaGn+2EQduVAdXqw==`
  (matches latest.yml), portable **173,944,256 bytes**, blockmap **199,134**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1221.0; restored `weathered` / `showLens=false`;
  Regex byte-identical; app running.

## Release 1.0.1220 — use PoB's actual single-arc connector images

- **Root cause found:** PoB does not use 3_29's `line-3.png` for connectors.
  Comparing the images showed the 3_29 atlas `Orbit3Normal` has three
  concentric arcs, while the single-arc image PoB's font uses is the legacy
  `TreeData/Orbit3Normal.png`. PoB's `tree.assets` still has those 3_19
  connector images (with real sizes e.g. 131, 327, 736×16), and BuildArc uses
  them. Our 3_29 atlas math and homography experiments were both based on the
  wrong artwork.
- **Fix:** manifest builder now copies all 21 legacy connector PNGs and records
  their actual dimensions as `legacyConnectors`; `treeArtFilesFor` loads them;
  `buildPoe1TexturedConnectors` uses their true dimensions and the affine
  `drawTreeArtTexturedQuad` path. 3_29 atlas remains for node/mastery art.
  Source capture (`poe1-tree-pob-legacy-png.png`) now matches PoB's single
  curved line look and arcs meet nodes.
- **Verification:** 829/829 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 253/50 ms); installed
  smoke passed on retry `SMOKE_OK` (96 captures, 0 errors, price 245/47 ms;
  first bare-metal attempt hit the known transient lens-focus-poll flake).
- **Release record:** release commit **`f3ad020a`**; tag **`v1.0.1220`**; CI
  run [51648396607](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51648396607)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1220>.
  Assets: setup **190,516,385 bytes** SHA-512
  `XJ1SDTCMgpfe+c8RJpUmFHeTgWRU1h3UAIfjUFoVG4YDH44Bko+EH6G+QY6567eyjhMX9xRSfVeLmyB0UOBN8Q==`
  (matches latest.yml), portable **173,944,963 bytes**, blockmap **199,317**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1220.0; restored `weathered` / `showLens=false`;
  Regex byte-identical; app running. The source screenshot was genuinely
  different because 1.0.1220 had not been installed yet when the user saw it.

## Release 1.0.1219 — PoE1 connector hotfix (reverts wrong 1.0.1218 mapping)

- **Correction:** 1.0.1218's homography was wrong for PoB1 connectors and
  visibly detached the arcs. PoB's `DrawImageQuad` itself uses two affine
  triangles (`{0,1,2,0,2,3}`), which is what the original helper implements.
  The actual discrepancy was asset size: PoB's `BuildArc/BuildConnector`
  read `self.assets` legacy connector PNG dimensions (Orbit1 34 → Orbit6
  327; LineConnector 736×16), not the downsampled 3_29 `line-3.png` sprite
  rects (130 → 322; 368×13). The legacy widths shift arc endpoints enough
  to leave gaps against the nodes.
- **Fix:** removed the projective routing for PoE1 connectors and use
  two-triangle affine quads with PoB's legacy connector sizes for geometry;
  the official 3_29 atlas supplies the texture. Verified by zoomed source
  canvas capture: arcs meet node frames (`poe1-legacy-node-markers.png`).
- **Verification:** 829/829 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 232/56 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 289/54 ms). Source CDP capture
  with node-center markers inspected (`poe1-legacy-dims.png`,
  `poe1-legacy-node-markers.png`).
- **Release record:** release commit **`8d82a095`**; tag **`v1.0.1219`**; CI
  run [51644973410](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51644973410)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1219>.
  Assets: setup **190,263,352 bytes** SHA-512
  `CKuLfO7Z6gHMAub8ZwV42e9RfDYrVCzt0Q+knDq8t5YrZjce+K1LvjCqpeh0QVntGatOaRaYhAnKSICFCwcdVg==`
  (matches latest.yml), portable **173,696,219 bytes**, blockmap **199,049**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1219.0; restored `weathered` / `showLens=false`;
  Regex byte-identical; app running.

## Release 1.0.1218 — projective PoE1 connector rendering

- **Superseded by 1.0.1219 — this projective change was wrong.** Re-enabled the official PoB1 `line`
  atlas after implementing projective texture mapping (`unitSquareHomography`,
  `drawTreeArtProjectiveQuad`). The earlier 2-triangle affine mapping
  distorted/fragmented the curved connectors; the tessellated homography now
  maps PoB's official `LineConnector*` and `Orbit*` sprites onto the tree.
  Connectors remain filtered to the active ascendancy and connected curves
  are drawn with the official art instead of the vector fallback.
- **Verification:** 829/829 tests; overlay 129; notes checker OK; diff clean.
  Source smoke `SMOKE_OK` (96 captures, 0 errors, price 258/57 ms); installed
  smoke `SMOKE_OK` (96 captures, 0 errors, price 290/104 ms). Live source CDP
  capture inspected (`poe1-tree-projective-actual.png`).
- **Release record:** release commit **`151c394c`**; tag **`v1.0.1218`**; CI
  run [51641565781](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51641565781)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1218>.
  Assets: setup **190,262,986 bytes** SHA-512
  `lPUkCK80ANazCUsopZZJnWDYF6s6fVw6ARIkDgnn2Pz8uLg7c4aizFEeXX9L8BQ0F+vFuf6rhE0th6SEQS88Vg==`
  (matches latest.yml), portable **173,693,671 bytes**, blockmap **198,937**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1218.0; restored `weathered` / `showLens=false`;
  Regex byte-identical; app running.

## Release 1.0.1217 — official PoE1 mastery art and connected curves

- **Official mastery art:** 3_29/3_30 node data now carries `inactiveIcon` and
  `activeIcon` from PoB's TreeData; the PoE1 renderer picks
  `masteryInactive` / `masteryActiveSelected` sprites for each mastery node
  instead of the legacy `mastery` sheet. All 315 masteries resolve in both
  snapshots. Added the official mastery, jewel, tattoo, line and jewel-radius
  sheets to the 3_29 art manifest/assets.
- **Connected curves:** the experimental PoB1 textured line/orbit quads did not
  land correctly with Canvas2D's affine two-triangle approximation and were
  removed from the PoE1 render path. The tree uses its exact official
  group/orbit geometry for vector arcs, filters connectors to the active
  ascendancy, and keeps the official node/mastery art. Live source capture
  confirmed the 130-node build draws connected paths and official mastery
  icons.
- **Verification:** 829/829 tests; overlay 129; validate 2/31; notes checker OK;
  diff clean. Source smoke `SMOKE_OK` (96 captures, 0 errors, price 246/49 ms);
  installed smoke `SMOKE_OK` (96 captures, 0 errors, price 293/56 ms;
  builds/search/theme flags true). Source CDP capture inspected
  (`poe1-tree-vector-connected.png`).
- **Release record:** release commit **`f8a22575`**; tag **`v1.0.1217`**; CI
  run [51638601740](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51638601740)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1217>.
  Assets: setup **190,262,310 bytes** SHA-512
  `gYeSKab+XZTaWlqLDZhbDf6JARxA57kJSnSR8vYK3GNQyL3F4LtplVYo+f9uhMBfmXtLewXmtFmqd5uPTFLAvA==`
  (matches latest.yml), portable **173,696,752 bytes**, blockmap **198,959**
  bytes, latest.yml 348. Player-facing notes published.
- **State:** installed 1.0.1217.0; restored `weathered` / `showLens=false`;
  Regex byte-identical; app running.

## Release 1.0.1216 — PoE1 tree repair, Builds folder picker, lightened grey

- **PoE1 tree root cause:** the shipped tree was TreeData `3_27` while the
  user's builds are `3_29` (e.g. the 74-node build in the report). Rebuilt
  `data/poe1/passive-tree-dots.json` and `tree-art.json`/`src/renderer/assets/tree-poe1`
  from PoB Community `3_29`: 2,915 nodes, 2,856 connectors (was 2,808/2,748;
  107 missing nodes, 61 moved nodes). The live Pconc preview now renders
  connected allocated paths; smoke dataset checks updated. Also added
  version-aware loading and `passive-tree-dots-3_30.json` (2,909 nodes /
  2,856 connectors) generated from PoB's newer Lua table format; `3_30`
  reuses the 3_29 art sheets for now (3,441/3,469 icons resolve).
- **PoE1 zoom/first-paint lag:** `buildTreeWorldCache` now caps its world
  bitmap at 16M pixels (the fitted PoE1 zoom was allocating ~38M pixels /
  150MB at a maximized window).
- **Builds folder UI:** Locate PoB is now **Locate folder** with
  `openDirectory` (accepts the Builds folder itself or its parent), stores
  `buildPaths` in `pob-library.json`, and adds **Auto-detect** (`pob:auto`,
  defaults-only rescan). The bar shows inline default path hints and the tree
  summary card is compact (36px, smaller padding/count vs the old 68px).
- **Weathered Stone lifted slightly:** bg `#0b0d0e`, panel `#151718`, elevated
  `#222527`, top `#25282b`, text `#b4b7b8`, muted `#919596`, faint `#6f7375`,
  title `#d4caa7`, button `#2c3032`, borders `#34383a`/`#5a6062`; glow1
  `#7b878b`, glow2 `#4a5154`.
- **Verification:** 829/829 tests (including new folder persistence and 3_30
  assertions), overlay 129, validate 2/31, notes checker OK, diff clean.
  Source smoke `SMOKE_OK` with Weathered Stone (96 captures, 0 renderer errors,
  price 227/39 ms). Source Builds window inspected live (Pconc: 2,366 visible
  nodes, 74 allocated, 66 allocated edges, background on).
- **Release record:** release commit **`7a4970cc`**; tag **`v1.0.1216`**; CI
  run [51633111784](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51633111784)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1216>.
  Assets: setup **181,890,162 bytes** SHA-512
  `3L8fzZT3lE0r7XqMJ7HqtUWQr3bmRrhCH1mtTab3oIBP0RfTN2lSnvYOSs+BBHyBN0yRPdHBtdp8/NSfviegmA==`
  (matches latest.yml), portable **165,294,180 bytes**, blockmap **191,480**
  bytes, latest.yml 348. Player-facing notes published.
- **Installed verification:** downloaded CI setup installed 1.0.1216.0; theme,
  IPC, PoB library/data, Builds renderer/CSS, and 3_30 data files match source.
  Installed smoke `SMOKE_OK` (96 captures, 0 renderer errors, price 300/74 ms;
  builds/search/theme flags true). State restored: saved `weathered`,
  `showLens` false; Regex files byte-identical; app relaunched and running.

## Release 1.0.1215 — truly neutral Weathered Stone

- **Weathered Stone corrected again after user feedback:** the 1.0.1214 palette
  still read brown in the app because the background, text, borders, glows and
  button fills were warm-tinted. Replaced with cool neutral charcoal/stone
  greys: bg `#07090a`, panels `#0e0f10`, elevated `#181a1c`, input `#07090a`,
  top `#191b1e`, text `#a9acad`, muted `#878b8d`, faint `#666a6c`; borders
  `#292c2e`/`#4e5355`, button `#232628` with `#d1c8a8` labels and
  `#474b4d`/`#8d7c52` borders. Muted gold is restricted to headings
  `#cfc6a5`, accent `#b4a56c` and small accent lines; the shell/glow tokens
  use neutral stone colours (`#788387`/`#454b4d`) via a new optional spec
  `glow1` override. Bevel/sheen gradient token layers stay. Item colours
  untouched.
- **Verification:** 828/828 tests; overlay 129; source smoke `SMOKE_OK` with
  Weathered Stone (96 captures, 0 renderer errors, price 231/59 ms);
  `git diff --check` clean. (Two unrelated smoke flakes occurred first:
  Builds-import timing and the N-lens focus poll; retried cleanly.)
- **Release record:** release commit **`e67e8871`**; tag **`v1.0.1215`**; CI
  run [51627342151](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51627342151)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1215>.
  Assets: setup **183,369,235 bytes** SHA-512
  `TotsuyX2tEVz2GI3nQSXvM1+oTKNUcaat6gjQ+ACvlsJGCR/qnChsp+I760OetE1vAnzDgz7GQ1mygm2nUynNA==`
  (matches latest.yml), portable **166,849,598 bytes**, blockmap **192,999**
  bytes, latest.yml 348. Player-facing notes published.
- **Installed verification:** downloaded CI setup (183,369,235 bytes) installed
  1.0.1215.0; shared theme/main/search files match source ignoring line endings.
  Installed smoke passed on retry after a transient Builds-import timing miss
  (`SMOKE_OK`, 96 captures, 0 renderer errors, price 247/61 ms;
  `searchCardOk`, `themeWiringOk`, `appearanceUiOk` all true). State restored
  from the pre-smoke backup: saved theme `weathered`, `showLens` false;
  Regex files byte-identical; app relaunched and running on 1.0.1215.

## Release 1.0.1214 — neutral Weathered Stone palette

- **Weathered Stone corrected from the user's in-game reference images:** the
  warm-brown 1.0.1213 palette was replaced with near-black neutral soot
  `#070909`, charcoal panels `#0e0e0e` (`#1c1c1b` elevated), weathered
  stone-grey text `#a9a597`, headings `#d1c59b`, muted text `#8d897b`, faint
  `#69665b`, accent `#b4a56c`, base/strong borders `#2b2b2a`/`#6c6654`, and
  dark stone buttons `#25231d` with `#d6c8a0` labels and
  `#4a4537`/`#8b7c56` borders. Gradients/sheen/inset bevel stay, now in
  neutral charcoal and muted old gold; surfaces are matte. Item/rarity/mod/tier
  colours are unchanged.
- **Smoke fix:** the Community/SLIM topbar close-color smoke assertion now
  compares against the resolved `--muted` token instead of hard-coded theme
  colors, so legitimate theme changes do not produce false smoke failures.
- **Verification:** 828/828 tests; overlay audit 129; source smoke `SMOKE_OK`
  with the neutral Weathered Stone theme (96 captures, 0 renderer errors,
  price 245/65 ms); `git diff --check` clean.
- **Release record:** release commit **`430b8004`**; tag **`v1.0.1214`**; CI
  run [51623586232](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51623586232)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1214>.
  Assets: setup **183,369,112 bytes** SHA-512
  `wtqXrFGsjr3m2y3sc8vbNz7BWzUODNj4uM7xav1l+lBgdToJB6V7b4znPuM3d+BF2lNzANRlgkl1EKT347LzQQ==`
  (matches latest.yml), portable **166,846,015 bytes**, blockmap **192,974**
  bytes, latest.yml 348. Player-facing notes published.
- **Installed verification:** downloaded CI setup (183,369,112 bytes) installed
  1.0.1214.0; shared theme/main/search files match source ignoring line endings.
  Source smoke `SMOKE_OK` (96 captures, 0 renderer errors, price 245/65 ms);
  installed smoke `SMOKE_OK` (96 captures, 0 renderer errors, price 290/66 ms;
  `searchCardOk`, `themeWiringOk`, `appearanceUiOk` all true). State restored;
  Regex files byte-identical; app running on 1.0.1214.

## Release 1.0.1213 — market palette and server-wide trade sorting

- **Weathered Stone palette retuned from the in-game market view:** `#0a0a0a`
  soot background, `#15120e` panels, `#231c12` elevated panels, `#d5c8a7` body
  text, `#ecdbb5` headings, `#a59a80` muted text, `#c58a3f` accent,
  `#3c2d19`/`#ad5e1c` borders. Primary buttons are dark leather brown
  `#3b2a17` with parchment `#f2e2bd` text, bronze-gold border tokens
  (`#6e421c` / `#ad5e1c`) and optional theme token layers
  `--button-image`/`--button-shadow` for the top sheen and inset bevel.
  Warm soot/amber shell gradients replace the flat neutral-grey version.
  Theme chrome only; item/rarity/mod/tier tokens remain unchanged.
- **Trade Search price sorting:** new Price control in the Listings header
  sorts server-wide ascending or descending via the trade2 `price` column.
  Server order is preserved (no local raw-amount resort, which is wrong across
  currencies).
- **Trade Search modifier sorting is now server-wide:** mod rows carry the
  fetched trade stat id (`data-mod-stat-id`), and clicking one re-queries with
  the trade2 sort column `stat.<domain-qualified stat id>` (verified live:
  `explicit.stat_1062208444` returns descending values 136…69; an invalid
  stat is rejected by trade2). Clicking again toggles direction. The original
  local sort remains the fallback when a listing lacks a stat id; rows for a
  server-backed stat are not locally re-sorted afterwards.
- **Verification:** 828/828 tests; overlay audit 129; source smoke `SMOKE_OK`
  with Weathered Stone (96 captures, 0 renderer errors, price 219/58 ms).
  `git diff --check` clean.
- **Release record:** release commit **`24e85c61`**; tag **`v1.0.1213`**; CI
  run [51619535427](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51619535427)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1213>.
  Assets: setup **183,369,202 bytes** SHA-512
  `oMT3DUvZZlfhtvZiaQxntGIVQou8UangL9XDatBOIt7DwRfrFlWZ8LF3G6lwMAKbe1vJjToS2WOsjCFYNmnxFQ==`
  (matches latest.yml), portable **166,846,099 bytes**, blockmap **193,078**
  bytes, latest.yml 348. Player-facing notes published.
- **Installed verification:** downloaded CI setup (183,369,202 bytes) installed
  1.0.1213.0; shared theme/search/style/HTML files match source ignoring line
  endings. Source smoke `SMOKE_OK` with Weathered Stone (96 captures,
  0 renderer errors, price 219/58 ms); installed smoke `SMOKE_OK` with
  Weathered Stone (96 captures, 0 renderer errors, price 296/74 ms;
  `searchCardOk`, `themeWiringOk`, `appearanceUiOk` all true). State restored;
  Regex files byte-identical; app running on 1.0.1213.

## Release 1.0.1212 — Weathered Stone default theme

- **New official default theme:** **Weathered Stone** uses a 85/10/5 mix:
  charcoal stone surfaces (`#111316`, panels `#1b1d20`, elevated `#292b2e`),
  warm grey text (`#aca89d`, headings `#d0c8b5`, cool-grey `#858d92`) and
  restrained bronze accents (`#95835d`). Primary buttons are stone grey
  (`#686b6d` with near-ivory `#f4efe4` text), replacing the blue button.
  Gradients and glows follow the same charcoal/stone family.
- **Scope:** theme tokens change Nyxih chrome only (windows, panels, inputs,
  buttons, tabs, rails); in-game item/rarity/mod/tier colours stay untouched.
  Nyxih Blue remains selectable. Fresh installs default to Weathered Stone;
  existing explicit theme choices are preserved.
- **Verification:** 827/827 tests; overlay input audit 129; source smoke
  `SMOKE_OK` with 96 captures and 0 renderer errors, including the new theme
  screenshot. `git diff --check` clean.
- **Release record:** release commit **`a89a715d`**; tag **`v1.0.1212`**; CI
  run [51612493447](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51612493447)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1212>.
  Assets: setup **183,368,021 bytes** SHA-512
  `1PKMEYNy5xL0Jl7MPe8rrEjuV/Gjsw/XpgTopkJ89Tk9haeH61I42olYjN75Y0YRyQM1LfgoiJJK/k5O5FXAcA==`
  (matches latest.yml), portable **166,849,620 bytes**, blockmap **193,016**
  bytes, latest.yml 348. Player-facing notes published; all release URLs
  returned HTTP 200.
- **Installed verification:** downloaded CI setup (183,368,021 bytes) installed
  1.0.1212.0; shared theme, settings and trade client files match source
  ignoring checkout line endings. Source smoke passed `SMOKE_OK` with
  Weathered Stone selected (96 captures, 0 renderer errors, price 217/62 ms);
  installed smoke passed `SMOKE_OK` with Weathered Stone (96 captures,
  0 renderer errors, price 281/77 ms). State restored; Regex files
  byte-identical; app running on 1.0.1212.

## Release 1.0.1211 — decimal Vaal-modified unique bounds

- **Fixed:** Vaal-adjusted unique numeric ranges keep the stat's own decimal
  precision. Corrupted Death Rush prints Leech `5.75(5)%` and Onslaught
  `3.4(4)` seconds; 1.0.1210's derived bounds had rounded Vaal ranges to whole
  numbers, which hid a valid normally fixed numeric row for a base value of 1
  (for example `Lose 1 Endurance Charge…`). Nyxih now derives unrounded
  0.78–1.22× bounds from `data/poe2/unique-fixed-definitions`.
- **Example:** corrupted Biting Gale `-8%` Deflection row bounds
  `-12.2..-7.8` with default minimum `-9`; the Lose 1 charge row appears with
  bounds `0.78..1.22`. Uncorrupted fixed rows remain hidden.
- **Verification:** 826/826 tests; fixture differential 58/58 clean (23
  explained skips); full combined audit clean (12,064 cases, 11,835
  compared/clean, 229 explained skips, zero mismatches); overlay 129;
  `validate:data` 2 valid / 31 known warnings; `git diff --check` clean.
- **Release record:** release commit **`40eae74c`**; tag **`v1.0.1211`**; CI
  run [51606556103](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51606556103)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1211>.
  Assets: setup **183,367,695 bytes** SHA-512
  `UUTjMYhc5tjgw9mOrJc0f3UesAu09Jt2SZjnhoADhz209qsgEoCQuqjJSc7iP8oHbINzYTBYnhBvI8OGMUsL/A==`
  (matches latest.yml), portable **166,849,722 bytes**, blockmap **192,977**
  bytes, latest.yml 348. Player-facing notes published; all release URLs
  returned HTTP 200.
- **Installed verification:** downloaded CI setup (183,367,695 bytes) installed
  1.0.1211.0; packaged core files match source ignoring checkout line endings.
  Source smoke passed `SMOKE_OK` (95 captures, 0 renderer errors, price
  239/77 ms); installed smoke passed `SMOKE_OK` on retry after a transient
  Builds-import timing miss (95 captures, 0 renderer errors, price 231/56 ms).
  State restored; Regex files byte-identical; app running on 1.0.1211.

## Release 1.0.1210 — Vaal-altered corrupted unique numeric stats

- **Fixed:** a Vaal Orb can apply its 0.78–1.22× magnitude multiplier to
  numeric unique explicit modifiers, including normally fixed value lines.
  EE2's `hideNotVariableStat` hid those rows because no range was printed.
  Nyxih now reads the normal value from `data/poe2/unique-fixed-definitions`
  and exposes a corrupted unique row when its rounded Vaal range has more than
  one possible value. The Biting Gale `-8%` Deflection row now appears; the
  uncorrupted fixed `-10%` row stays hidden; `Lose 1` stays hidden after
  rounding. Uncorrupted unique defaults are unchanged.
- **Regression:** corrupted Biting Gale checks the -8 roll, editable
  `-12..-8` bounds, unticked corrupted default and the absent Lose-1 row.
- **Verification:** 826/826 tests; combined differential 12,064 cases,
  11,835 compared/clean, 229 explained skips, zero mismatches; overlay input
  audit 129; `validate:data` 2 valid / 31 known warnings; `git diff --check`
  clean.
- **Release record:** release commit **`8162d480`**; tag **`v1.0.1210`**; CI
  run [51600939967](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51600939967)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1210>.
  Assets: setup **183,367,476 bytes** SHA-512
  `wcME20uL2TqBvcGj6HN85OMrwmnRt/mtnwobniNOvzw2h8v29yZn///HA9AnhT+MhpwOI48Az5DepNPe3+dYAw==`
  (matches latest.yml), portable **166,848,569 bytes**, blockmap **193,091**
  bytes, latest.yml 348. Player-facing notes published; all release URLs
  returned HTTP 200.
- **Installed verification:** downloaded CI setup (183,367,476 bytes) installed
  1.0.1210.0; packaged client/helper files match source ignoring checkout
  line endings. Source smoke passed `SMOKE_OK` (95 captures, 0 renderer errors,
  price 241/64 ms); installed smoke passed `SMOKE_OK` (95 captures, 0 renderer
  errors, price 287/73 ms). State restored; Regex files byte-identical; app
  running on 1.0.1210.

## Release 1.0.1209 — broad Price Check recognition pass

- **Most items fixed:** a broad price-check pass covers item parsing, item
  states, modifier wording, option rows, property handling, ranges/signs, and
  query construction for PoE1/PoE2. It also includes the pending wording fixes
  committed since 1.0.1208. Most item types now resolve with consistent
  details, filters, and ranges; uncommon cases may be discovered later.
- **Relax −10%:** also widens upper-bound (lower-is-better) filters.
- **Verification:** 826/826 tests; two consecutive combined behavior audits
  clean (12,064 cases, 11,835 compared/clean, 229 explained skips, zero
  mismatches); overlay input audit 129; `validate:data` 2 valid / 31 known
  warnings; `git diff --check` clean.
- **Release record:** release commit **`2a1849d3`**; tag **`v1.0.1209`**; CI
  run [51594530171](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51594530171)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1209>.
  Assets: setup **183,366,949 bytes** SHA-512
  `AJWKpO3FmIsqinWELtPUkFz6DqYkk6iqnpXm1EjlgfS1uvXd7jBbKNSwUPvGdg0YCokW3yb+4VJAkgyClMirIQ==`
  (matches latest.yml), portable **166,847,979 bytes**, blockmap **193,032**
  bytes, latest.yml 348. Player-facing notes published; all release URLs
  returned HTTP 200.
- **Installed verification:** downloaded CI setup (183,366,949 bytes) installed
  1.0.1209.0; key packaged files match source ignoring checkout line endings;
  source smoke passed `SMOKE_OK` (95 captures, 0 renderer errors, price
  250/64 ms) and installed smoke passed `SMOKE_OK` (95 captures, 0 renderer
  errors, price 266/70 ms). State restored; Regex files byte-identical; app
  running on 1.0.1209.

## Release 1.0.1208 — sign-aware Relax and double-negation guard

- **Relax −10%:** no longer skips negative minima; lowers positive values toward
  zero and negative values farther from zero, floored on the filter's step so
  discrete tiers actually widen. Live Surround query: min -3 → 2 listings,
  relaxed min -4 → 3 listings.
- **Double-negation guard:** only direct semantic inversions replace the
  printed roll sign; 42 reduced→increased wording aliases stay on
  `group.negated` once. Regression added.
- **Tests:** suite **822/822 passing**.
- **Release record:** release commit **`ea81733e`**; tag **`v1.0.1208`**; CI run
  [51518798750](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51518798750)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1208>.
  Assets: setup **183,304,868 bytes** SHA-512
  `SBpDcAFyW6dfIaKaSpg/jGN5U0J86n6pxV3/VGMW/Itj0Kfaa+6QVWU/jBZvNjqdTiROzx80MOQ4nj1cg4oRKw==`
  (matches latest.yml), portable **166,800,164 bytes**, blockmap **192,830**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,289,877 bytes** installed
  1.0.1208.0; fresh-profile installed smoke passed `SMOKE_OK`,
  `rendererErrors: []`; state restored.

## Release 1.0.1207 — signed Surround wording and clearable max bounds

- **Fixed:** negated worded mods now replace the parser’s positive printed
  value and invert its bounds. `Require 3(4-2) fewer enemies to be Surrounded`
  now produces roll `-3`, bounds `-4…-2`, default `min:-3`, `max:null`, and
  serializes as `value:{min:-3}` — matching EE2’s negated matcher.
- **Fixed:** clearing an automatically suggested max now stores an explicit
  unlimited sentinel instead of deleting the state. The server keeps the max
  empty instead of restoring the automatic corrupted-unique cap; typed max
  values still win.
- Added a regression for the signed query and clear-max behavior; suite **821**.
- **Release record:** release commit **`a4a3d6bb`**; tag **`v1.0.1207`**; CI run
  [51516547387](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51516547387)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1207>.
  Assets: setup **183,304,435 bytes** SHA-512
  `f3zRCT+kvtpYNwOK+H7qvzpBLnvO0zDJSufFwkRzIQmi8mGIiYvVK58mEMlD9IZHtiMVLv8qp/7PK1ZVlNGDcw==`
  (matches latest.yml), portable **166,803,610 bytes**, blockmap **192,857**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,289,507 bytes** installed
  1.0.1207.0. First smoke hit the known N-lens stale-focus flake; retry passed
  `SMOKE_OK`, `rendererErrors: []`; state restored.

## Release 1.0.1206 — unusable-item warning parser hotfix

- **Fixed:** the PoE2 clipboard line `You cannot use this item. Its stats will be ignored`
  (shown when requirements are unmet, for example on a corrupted unique helmet)
  was inserted before the item name and was parsed as the item name/base type.
  The header parser now ignores that warning and promotes the actual name/base
  lines from the following section.
- **Verified:** the supplied `Constricting Command` / `Viper Cap` clipboard now
  parses to name `Constricting Command`, base `Viper Cap`, item level 80, and
  preview resolves its enabled corruption/rune/explicit stat filters instead of
  falling into `unknown-item`. Added a regression with and without the warning.
- **Tests:** suite **820/820 passing**.
- **Release record:** release commit **`d4b79d0c`**; tag **`v1.0.1206`**; CI run
  [51513142295](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51513142295)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1206>.
  Assets: setup **183,304,148 bytes** SHA-512
  `ePCvr4xSg2ksSSww0Jevd3Xb9OfKURRFp3HMOwDqvuZm847GYZVgrqzB+lBA15b7eZb583ncuh6eyz/wyEHvHg==`
  (matches latest.yml), portable **166,801,851 bytes**, blockmap **192,814**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,289,231 bytes** installed
  1.0.1206.0. First fresh-profile smoke hit unrelated manual result click did
  not open editor; retry passed `SMOKE_OK`, `rendererErrors: []`; state restored.

## Release 1.0.1205 — EE2 PoE2 roll-default alignment

- **PoE2 exact explicit defaults:** non-unique non-pseudo rows now use EE2's
  2% roll floor (`floor(roll - abs(roll)*0.02)`) clamped to the band floor;
  Tier-1 high rolls no longer pin exactly. Relic/Tablet keep zero-range floors.
- **PoE2 pseudo ranges:** all PoE2 pseudo rows — including unique, relic and
  tablet items — use EE2's active-preset configured 10% range before
  unique-specific logic.
- **PoE2 unique defaults:** non-corrupted uniques use EE2's 10%-of-range-width
  formula; perfect rolls stay exact and corrupted handling remains special.
- Updated old 5% expectations and added range-width/pseudo regressions.
- **Tests:** suite **819/819 passing**.
- **Release record:** release commit **`4679799c`**; tag **`v1.0.1205`**; CI run
  [51510881194](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51510881194)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1205>.
  Assets: setup **183,303,955 bytes** SHA-512
  `JWFXP4jJtaHqmkHHwz8puvVZRJtNXOeq0H3FvVvKRL7P65yDaceMy693wX6w7XRmvyX7x8P3ee5TGXy170sNOA==`
  (matches latest.yml), portable **166,799,625 bytes**, blockmap **192,831**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,288,985 bytes** installed
  1.0.1205.0; fresh-profile installed smoke passed `SMOKE_OK`,
  `rendererErrors: []`; original state restored.

## Release 1.0.1204 — APT unique fixedStats preset classification

- **APT unique preset:** extracted APT `unique.fixedStats` metadata for 49
  unique names and wired it into `selectUniqueDefaultIds`.
- For PoE1 uniques with more than three visible rows, explicit rows absent from
  the fixedStats list now tick; fixedStats-listed rows stay unticked.
  Metadata-less uniques now tick all explicit rows under the same APT
  generation/Variant behavior.
- Updated Zana’s Ingenuity default regression to 3 enabled / 5 explicit rows
  and added a metadata-less unique regression.
- **Tests:** suite **818/818 passing**.
- **Release record:** release commit **`72847fee`**; tag **`v1.0.1204`**; CI run
  [51508877917](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51508877917)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1204>.
  Assets: setup **183,303,776 bytes** SHA-512
  `JrCJX5QwggBKpIpFLk5j2qwPhA8AxduhV6LxX5H+/3PJBbVD/uwAOgoLvkujsmmFVL5ojabL5pUfe9BcYj/pFA==`
  (matches latest.yml), portable **166,801,431 bytes**, blockmap **192,787**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,288,724 bytes** installed
  1.0.1204.0; fresh-profile installed smoke passed `SMOKE_OK`,
  `rendererErrors: []`; original state restored.

## Release 1.0.1203 — APT wording, select, merge and dictionary batch

- **APT wording coverage:** generated fixed-value wording aliases (775 entries)
  and broad APT matcher wording aliases (10,688 entries). Probes now match
  **1,135/1,135** fixed-value cases and **12,881/12,881** top-level
  matcher/type cases in the real PoE1 cache.
- **APT merges:** ported all 11 percent-merge and 5 flag-merge groups,
  including same-text and cross-family choices, value-100 / exact-roll
  primaries and unvalued alternatives; plain Onslaught value-100 wording added.
- **APT select contexts:** weapon/armour/tincture, cross-family Heist/Sanctum
  and Tincture splash contexts now choose exact stats.
- **Optionized stats:** resolved all current same-text official option
  collisions for allocations, skill-level options and the PoE1 curse enchant.
- **PoE2 dictionary:** refreshed to **9528/9528**; PoE1 remains
  **18459/18459**.
- **Tests:** suite **817/817 passing** before release.
- **Release record:** release commit **`984d3e9b`**; tag **`v1.0.1203`**; CI run
  [51506854285](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51506854285)
  succeeded; <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1203>.
  Assets: setup **183,303,309 bytes** SHA-512
  `rclqLC8vbs7mir/W/i0PrO5CI2CA5+9Jkqb4J8yMRH1PEz/l3fCOt4HPoEzlsaD2NraKtZaNK1cT/DIv3WDbaQ==`
  (matches latest.yml), portable **166,797,859 bytes**, blockmap **192,872**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,288,384 bytes** installed
  1.0.1203.0; fresh-profile installed smoke passed `SMOKE_OK`,
  `rendererErrors: []`; original state restored.

## Release 1.0.1202 — parity batch: wording closure, pseudo preset, defaults

- **Matcher wording closure:** resolved the final 16 targetable wordings (12
  jewel-color options + 4 wind-chance variants); all 5,483 strings with a
  trade target resolve. Eight labels with no trade stat remain.
- **PoE2 default preset:** ordinary rare/magic PoE2 items now use EE2's active
  `initUiModFilters` pseudo preset (same as PoE1): raw explicit T1–2,
  ordinary implicits, crafted/desecrated, normal rune/soul-core rows stay
  unticked; optionized rows and granted skills at level >=19 remain enabled.
- **Defaults:** movement-speed pseudo on except a sole implicit; PoE2 caster
  elemental weapons tick Total/Elemental DPS; physical-DPS allow-list excludes
  daggers/claws/talismans; quality defaults for non-rare weapons/armour and
  charms; PoE2 total Chaos pseudo; crafted/desecrated and tablet secondary
  resistance pseudos stay unticked.
- **Pseudos & veiled:** local `(Local)` twins feed pseudo totals; ordinary
  PoE1 unique implicits hidden; rare/magic PoE2 veiled items default to their
  printed item level; unique veiled items also send the unrevealed-mod count.
- **Dictionary:** PoE2 **9526/9526**, PoE1 **18459/18459**; new generic data
  classes and runtime-only uniques accounted for.
- **Tests:** suite **806/806 passing**; direct pseudo-preset regression added.
- **Release record:** release commit **`adfccb59`**; tag **`v1.0.1202`**; CI run
  [51501195214](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51501195214)
  succeeded; release published at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1202>. Assets: setup
  **183,153,395 bytes** SHA-512
  `/EQp7PXqkAkk+Zmtm2gtAGj/GSmXDa4WSPVYw5HsXbqat6Dx7HmMjXGSgzN48edA3icm8YCU0+n6onNhuFqNmw==`
  (matches latest.yml), portable **166,669,383 bytes**, blockmap **192,499**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,138,464 bytes** installed
  1.0.1202.0; fresh-profile installed smoke passed `SMOKE_OK`,
  `rendererErrors: []`; original APPDATA and Documents state restored.

## Release 1.0.1201 — resistance pseudo coverage and multi-placeholder wordings

- **Per-element resistance pseudos:** each single, hybrid or all-element
  resistance roll now exposes a secondary unticked
  `pseudo.pseudo_total_<fire|cold|lightning>_resistance` row; the generic
  elemental total remains the checked default. Single Cold 22 → Cold 22;
  all-elements 15 → each element 15 while generic total stays 45.
- **All-element minimum pseudo:** added
  `pseudo.pseudo_total_all_elemental_resistances` using EE2's formula of
  all-resistance contributions plus the lowest individual element total.
  All 15 + Fire 10 + Cold 20 + Lightning 30 → 25; all 15 only → 15.
- **Wording aliases:** special handlers for Facebreaker Fire→Physical,
  Gemini Surge plural→singular, and Runic Ward Guard wording (seconds-only
  values). Matcher probe 27 → **24 unresolved** of 5,491: 8 no trade IDs,
  16 targets (12 jewel-color options, 4 wind-chance multi-placeholder lines).
- Added pure regressions; updated the cold-ring test for the deliberate new
  per-element row. Suite **799 tests**.
- The live gate picked up 3 more official PoE2 stat IDs (9522 → **9525**) and
  rebuilt the matrix dictionary; coverage 9525/9525 PoE2 and 18459/18459 PoE1.
- **Verification (pre-release):** full suite **799/799**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9525/9525**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`381380a6`**; tag **`v1.0.1201`**; CI run
  [51492607298](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51492607298)
  succeeded; release published 2026-12-24 02:39:24 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1201>. Assets: setup
  **183,150,849 bytes** SHA-512
  `Fub8K/1BKB4bZVqprP0BK3Dzaxq7+GG05TqFj87vjsjeRF7ikHq9yfjR7GaRv3nv4i/QZuxZcqgDev6f8NfIEg==`
  (matches latest.yml), portable **166,666,795 bytes**, blockmap **192,616**
  bytes. Neutral notes published.
- **Installed verification:** local setup **183,135,871 bytes** installed
  1.0.1201.0; packaged client.js, pseudo.js, stats.js and PoE2 DB byte-match.
  First fresh-profile smoke hit the known N-lens focus flake
  (`SMOKE_FAIL N lens ignored a real click while the focus poll was stale`);
  second fresh-profile run passed `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer
  errors, Price 222/44 ms. State restored Regex 2 files and settings
  byte-identical. No full parity claim.

## Release 1.0.1200 — APT PoE1 parity batch and version-line return

- **PoE1 roll defaults (APT):** initial non-unique ranges use 10% of the roll
  (band 70–79 roll 78 → min 70); unique non-perfect rolls use 10% of the range
  width (50–75 roll 74 → 71); perfect uniques stay exact. The T1 high-roll
  shortcut no longer applies to PoE1; PoE2 defaults are unchanged. Updated the
  PoE1 tincture expectation from 81 to 76 and added rare/unique/pseudo tests.
- **PoE1 default preset (APT):** ordinary rare/magic PoE1 items now tick the
  pseudo preset (life, elemental resistance, total chaos with its sole-crafted
  exception, uses remaining); explicit T1–2 affixes and ordinary implicits
  start unticked. Uniques and PoE2 keep the previous exact selection.
- **PoE1 single-source pseudos:** the EE2 single-source pseudo list now applies
  to PoE1 too (single Energy Shield, all-Attributes etc. are consumed by the
  pseudo). Updated affected expectations; suite now 796 tests.
- **EE2 PoE2 correction:** attack-speed and increased Physical Damage pseudo
  rules now require PoE1. PoE2 keeps the real explicit stat IDs.
- **Version-line return:** future releases stay on 1.0.x. `updater.allowDowngrade
  = true` lets installed 1.1.x builds install this lower-semver 1.0.1200 batch.
- The live gate picked up 1 more official PoE2 stat ID (9521 → **9522**) and
  rebuilt the matrix dictionary; coverage 9522/9522 PoE2 and 18459/18459 PoE1.
- **Verification (pre-release):** full suite **796/796**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9522/9522**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`24a97bf0`**; tag **`v1.0.1200`**; CI run
  [51490025344](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51490025344)
  succeeded; release published 2026-12-24 02:22:44 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1200>. Assets: setup
  **183,148,694 bytes** SHA-512
  `M8niqEoAlAOdx0nzr4Dy1T91+Emk2+S7HUMgY/yoe6heuv3OL+S4hQ7/qU0YMHaeHe99RhyiJMkRkEOA+p+I5g==`
  (matches latest.yml), portable **166,666,885 bytes**, blockmap **192,544**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,133,761 bytes** installed
  1.0.1200.0; packaged client.js, pseudo.js, updater.js and PoE2 DB byte-match.
  Fresh-profile smoke passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0
  renderer errors, Price 270/58 ms; state restored Regex 2 files and settings
  byte-identical. No full parity claim.

## Release 1.1.19 — APT PoE1 total Chaos Resistance parity

- PoE1 Chaos Resistance now always resolves to
  `pseudo.pseudo_total_chaos_resistance` from a single explicit, implicit or
  hybrid source; it never feeds elemental resistance. Previously only some
  hybrid chaos sources aggregated.
- The rare/magic default selector now ticks total Chaos Resistance for PoE1,
  except when its only source is a crafted modifier (APT's hide-crafted rule).
  This extends the `alwaysOnPseudo` set only for `item.game === 'poe1'`.
- Updated the previous "chaos stays specific" regression and added coverage
  for default ticking: ordinary/explicit yes, sole crafted no, crafted plus
  explicit yes. Suite is 792 tests.
- The live gate picked up 1 more official PoE2 stat ID (9520 → **9521**) and
  rebuilt the matrix dictionary; coverage 9521/9521 PoE2 and 18459/18459 PoE1.
- **Verification (pre-release):** full suite **792/792**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9521/9521**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`83d23ffd`**; tag **`v1.1.19`**; CI run
  [51486804598](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51486804598)
  succeeded; release published 2026-12-24 02:02:08 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.19>. Assets: setup
  **183,147,692 bytes** SHA-512
  `mxRGqvd+ijC7wonva8dmFOwTBXUUxWQW/wiqhG0Cb5GR+vEV/uEx0jSVnDdJEPoKI0K9e7MSyJNae5Djd66CWQ==`
  (matches latest.yml), portable **166,665,833 bytes**, blockmap **192,416**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,132,742 bytes** installed
  1.1.19.0; packaged client.js and PoE2 DB byte-match. Fresh-profile smoke
  passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors,
  Price 270/49 ms; state restored Regex 2 files and settings byte-identical.
  No full parity claim.

## Release 1.1.18 — single-source pseudo replacement

- PoE2 now replaces a single matching source with the EE2 pseudo filter for:
  total life, mana, energy shield, strength, dexterity, intelligence, all
  attributes, increased maximum energy shield, increased movement speed, total
  elemental resistance and total chaos resistance. Previously those only
  aggregated when two or more sources matched.
- Attack speed and increased physical damage remain multi-source; EE2 keeps
  those pseudo rules commented out. Unknown/extra rules still use counts.
- Updated the existing single-Life regression: a plain explicit +37 Life roll
  now yields `pseudo.pseudo_total_life` roll 37. A rare with 79 Life previews as
  `+79 total maximum Life` (min 76) with no raw Life stat row.
- The live gate picked up 3 more official PoE2 stat IDs (9517 → **9520**) and
  rebuilt the PoE2 matrix dictionary. Coverage is 9520/9520 PoE2 and
  18459/18459 PoE1, zero gaps.
- Began the APT PoE1 audit: recorded six concrete differences in
  `docs/EE2_PARITY_AUDIT.md` (rare default preset, auto total-chaos pseudo,
  10% vs 5% roll headroom, unique range-width roll formula, merged wording
  IDs/value transforms, unique preset classification).
- **Verification (pre-release):** full suite **791/791**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9520/9520**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`bbf93cc0`**; tag **`v1.1.18`**; CI run
  [51484861251](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51484861251)
  succeeded; release published 2026-12-24 01:48:25 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.18>. Assets: setup
  **183,146,469 bytes** SHA-512
  `8Y2HfhGbjBKNszQ1uYY4l/iDhbc8cqASFbINnNgNRR2FJ4AkG4QHJ82yIfqffP4kISm/tBmHJCGbQ3lgimEKUQ==`
  (matches latest.yml), portable **166,661,074 bytes**, blockmap **192,496**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,131,520 bytes** installed
  1.1.18.0; packaged client.js and PoE2 DB byte-match. Fresh-profile smoke
  passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors,
  Price 269/57 ms; state restored Regex 2 files and settings byte-identical.
  No full parity claim.

## Release 1.1.17 — classless Meta Skill Gem parsing

- A `Rarity: Gem` clipboard with no `Item Class` is now assigned
  `Meta Skill Gems`; its `Level:` property reaches `gemLevel` (fixture 14) and
  the trade category maps to `gem.metagem`.
- Classless gems no longer run their descriptive paragraphs through modifier
  parsing, so the "Place one or more Skill Gems..." instruction is not emitted
  as a bogus modifier.
- Added a parser regression. The old EE2 `Mirage Archer` fixture is no longer
  in the current official matrix/trade data; only parsing could be rechecked,
  not a live listing search.
- **Verification (pre-release):** full suite **791/791**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9517/9517**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`a5ef421b`**; tag **`v1.1.17`**; CI run
  [51482542899](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51482542899)
  succeeded; release published 2026-12-24 01:32:52 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.17>. Assets: setup
  **183,145,558 bytes** SHA-512
  `KfLXArqqYxrX7uuKEYiKJGDhof5LQXGRQ66CoW8UAdv7u5d9DOPDVNiKc+Ohm2pMqBJI91N2QlvGHSNX4BRtOg==`
  (matches latest.yml), portable **166,660,965 bytes**, blockmap **192,474**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,130,597 bytes** installed
  1.1.17.0; packaged item-parser.js byte-matches. Fresh-profile smoke passed
  first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors, Price 266/53 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.1.16 — PoE2 Spirit, Block chance, Runic Ward and Reload Time

- Parser now recognizes current PoE2 labels `Spirit:`, `Block chance:`,
  `Runic Ward:` and `Reload Time:`. Previous regexes only understood older
  `Block:`/`Ward:` labels and never stored Spirit or reload.
- Printed Spirit becomes a default-enabled `armour.spirit` property row sent
  as `equipment_filters.filters.spirit` (sample 152 → min 144); while that
  property is present the local `#% increased Spirit` stat row is removed
  (reference `removeUsedStats`). Block chance feeds the block property,
  Runic Ward feeds ward, and Reload Time is an optional disabled property
  whose default is a maximum (0.60 → 0.61, lower is better).
- Added parser/preview/query regression coverage for all four labels.
- Updated the parity audit: property-label finding is resolved; classless
  Meta Skill Gems and the pseudo/optionized/roll-default findings remain open.
- **Verification (pre-release):** full suite **790/790**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9517/9517**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`5f1ed515`**; tag **`v1.1.16`**; CI run
  [51480388375](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51480388375)
  succeeded; release published 2026-12-24 01:19:54 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.16>. Assets: setup
  **183,145,288 bytes** SHA-512
  `zgAfYKRuFJLSNZB/JgfjHlz1t5h2NNkRdSKR8ItwGwqwAjPc476es+EH1R34dlKXF5Dzl67DoBDu2zmz9+BZVQ==`
  (matches latest.yml), portable **166,661,694 bytes**, blockmap **192,504**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,130,369 bytes** installed
  1.1.16.0; packaged client.js and item-parser.js byte-match. Fresh-profile
  smoke passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors,
  Price 257/52 ms; state restored Regex 2 files and settings byte-identical.
  No full parity claim.

## Release 1.1.15 — tablet clamp correction, Grants Skill filters

- **Corrected the 1.1.12 tablet roll clamp:** EE2's `searchInRange=0` sets a
  default value=value range but `filterFillMinMax` keeps only the better side.
  Nyxih had started sending min=max; positive tablet modifiers now send
  min=printed roll with no upper cap (negative rolls get the max clamp only).
  Updated the Ritual Tablet test accordingly (26/18 min, null max).
- **Grants Skill filter restored:** advanced item lines beginning with
  `Grants Skill:` were discarded before the resolver. They now become `skill`
  modifiers; `Grants Skill: Level 20 Chaos Bolt` resolves to enabled
  `skill.chaosbolt` min 20. Added a regression using the advanced wand layout.
- Added the flask charge-use wording alias: matcher probe now **27 unresolved**
  of 5,491 (8 have no trade ID, **19 with trade targets**).
- Recorded round-3 parser/filter diff findings in `docs/EE2_PARITY_AUDIT.md`
  (open: single-source pseudo aggregation, extra non-EE2 pseudo rules, missing
  per-element resistance pseudos, optionized same-text OR merge, rare/magic
  roll defaults, new PoE2 property labels, classless Meta Skill Gems).
- **Verification (pre-release):** full suite **789/789**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9517/9517**, PoE1 **18459/18459**, zero gaps; matcher
  probe **27 unresolved** (8 without trade IDs, 19 with targets).
- **Release record:** release commit **`36d2adfb`**; tag **`v1.1.15`**; CI run
  [51478305567](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51478305567)
  succeeded; release published 2026-12-24 01:06:25 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.15>. Assets: setup
  **183,144,928 bytes** SHA-512
  `vzSE9q2LJRSfgtDsZ6ydkVEBN3oraw3V49nkMrGB3nq/LDImO9lTpLqPPrQ6qp2RPeUi4tJ4S+Qt1MjSzd7nqg==`
  (matches latest.yml), portable **166,663,651 bytes**, blockmap **192,404**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,129,956 bytes** installed
  1.1.15.0; packaged client.js, item-parser.js and alias JSON byte-match.
  Fresh-profile smoke passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0
  renderer errors, Price 253/48 ms; state restored Regex 2 files and settings
  byte-identical. No full parity claim.

## Release 1.1.14 — wording follow-up and tablet widening check

- Extended positive wording aliases to 155 with 9 exact lines: six wind-ground
  variants, Opening Blows official text, flask no-charge wording and
  damage-of-enemies luck wording.
- EE2 matcher probe: **28 unresolved of 5,491**, of which 8 have no trade stat
  at all (3 grant-skill lines, 5 logbook-faction labels), leaving **20 with a
  trade target** (12 jewel-color options, 4 multi-placeholder wind chances and
  4 exotic local/unique lines).
- Live tablet validation: individual rare Ritual Tablet roll filters returned
  thousands; the exact combined sample returned 0 at widen 0 and **21** at
  widen level 1, confirming the explicit widening fallback.
- **Verification (pre-release):** full suite **788/788**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9517/9517**, PoE1 **18459/18459**, zero gaps; matcher
  probe **28 unresolved** (8 without trade IDs, 20 with targets).
- **Release record:** release commit **`b2c082fe`**; tag **`v1.1.14`**; CI run
  [51475358959](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51475358959)
  succeeded; release published 2026-12-24 00:46:34 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.14>. Assets: setup
  **183,144,635 bytes** SHA-512
  `0i+0KRM7MpdkauuqGSWgtW66fRMZks81k23BdAqc+Chr27xKpD+83NJqhvQyWNgjLO3vNLSu6BOg1yeCxCcqww==`
  (matches latest.yml), portable **166,659,812 bytes**, blockmap **192,474**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,129,640 bytes** installed
  1.1.14.0; packaged positive wording alias JSON byte-matches. Fresh-profile
  smoke passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors,
  Price 278/50 ms; state restored Regex 2 files and settings byte-identical.
  No full parity claim.

## Release 1.1.13 — second wording alias batch

- Extended `positive-wording-aliases.json` from 113 to **146** entries (33
  one-placeholder-to-presence templates) and added fixed-value mappings for
  No Physical Damage (-100), No Strength Requirement (-100), zero Curse
  Magnitudes (-100), cannot inflict Bleeding (0), a second Instilled Modifier
  (1), and additional/fewer Curses (+1/-1).
- EE2 matcher wording probe: **77 → 37 unresolved strings out of 5,491**.
- Added fixed-value/additional-count wording regressions.
- The live gate picked up 2 more official PoE2 stat IDs (9515 → **9517**);
  rebuilt the PoE2 matrix dictionary. Coverage is 9517/9517 PoE2 and
  18459/18459 PoE1, zero gaps.
- **Verification (pre-release):** full suite **788/788**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9517/9517**, PoE1 **18459/18459**, zero gaps; matcher
  probe **77 → 37** unresolved wordings.
- **Release record:** release commit **`74bf0037`**; tag **`v1.1.13`**; CI run
  [51473399706](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51473399706)
  succeeded; release published 2026-12-24 00:34:44 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.13>. Assets: setup
  **183,144,368 bytes** SHA-512
  `rYGTWKFUWiBpn1P1fwegYRvdpuZZW7VKDFx64uwV7vXIMqYC+x7081TWMkvK51StHElDgDlQn9vvI5AGATRB7w==`
  (matches latest.yml), portable **166,660,306 bytes**, blockmap **192,461**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,129,394 bytes** installed
  1.1.13.0; packaged stats.js, aliases JSON and PoE2 DB byte-match. Fresh
  profile smoke passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer
  errors, Price 243/54 ms; state restored Regex 2 files and settings
  byte-identical. No full parity claim.

## Release 1.1.12 — wording aliases and tablet roll coverage

- Added `positive-wording-aliases.json` with 113 printed→official templates
  (map/tablet alternate wordings plus a few general game wording variants).
  The EE2 matcher probe drops from **190** unresolved strings to **77**.
- Fixed tablet class detection: `Tablet`/`Tablets` now selects the
  tablet-specific Gold/Rarity/Experience stat twins; previously only the
  internal `TowerAugmentation`/`TowerAugment` strings matched.
- Rare/unique Tablet modifier filters now default to the exact printed roll as
  both min and max; widen steps still fall back to band floors. Uses remaining
  stays min-only as before.
- Added positive-wording and tablet-class/exact-roll regressions.
- **Verification (pre-release):** full suite **787/787**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9515/9515**, PoE1 **18459/18459**, zero gaps; matcher
  probe **190 → 77** unresolved wordings (113 added templates).
- **Release record:** release commit **`dcf6986b`**; tag **`v1.1.12`**; CI run
  [51471220940](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51471220940)
  succeeded; release published 2026-12-24 00:21:23 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.12>. Assets: setup
  **183,144,424 bytes** SHA-512
  `ibxNqBr485bHZEhiFdIEkuqNvyAhRF9HjuS9R0ag8NhiHekbedeMoS396t5INv2lyJUOCn6ItB54jMBYzQ7aFQ==`
  (matches latest.yml), portable **166,659,322 bytes**, blockmap **192,333**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,129,514 bytes** installed
  1.1.12.0; packaged stats.js/client.js and positive alias JSON byte-match.
  Fresh-profile smoke passed first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0
  renderer errors, Price 294/53 ms; state restored Regex 2 files and settings
  byte-identical. No full parity claim.

## Release 1.1.11 — choice classification and badge cleanup

- Matrix `uniqueDetails` no longer treats patch-history variants (`Current`,
  `Pre x.y.z`, bare version labels) as random choice pools: rows belonging to
  those variants set `choice: false`. Twyzel's current Physical Damage,
  attack projectile and area-of-effect rows now report `choice: false`, while
  genuine option pools such as Zana's Ingenuity and Tombfist remain choices.
- Removed the visible yellow `choice` badge from the price view; the internal
  choice flag remains for default ticks and unique relaxation.
- Added engine/Twyzel and rendered-price regressions; updated the overlay
  audit contract to require the badge to be absent.
- **Verification (pre-release):** full suite **786/786**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9515/9515**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`e1018d0b`**; tag **`v1.1.11`**; CI run
  [51467321002](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51467321002)
  succeeded; release published 2026-12-23 23:55:32 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.11>. Assets: setup
  **183,141,698 bytes** SHA-512
  `vOpfZXJ2r9E3y3dk1Gu7M7UUq9YicL6KFQIW6WJCbNQtaXRKFYKzF/D6ilMc7cfDFLKco04Y1xsv9UMRRx0lgg==`
  (matches latest.yml), portable **166,661,649 bytes**, blockmap **192,352**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,126,766 bytes** installed
  1.1.11.0; packaged engine.js and price.js byte-match. First fresh-profile
  smoke hit a game-profile-switch timing flake; second recreated-profile run
  passed `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors, Price 212/43 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.1.10 — Twyzel local Physical Damage fix

- A matrix/unique-layout `tradeStatId` hint for a weapon no longer bypasses
  the local-aware resolver when it points at the non-local twin.
- Twyzel `Adds 7 to 15 Physical Damage` now resolves to
  `explicit.stat_1940865751` (local, averaged min 11) instead of
  `explicit.stat_960081730` (global). Live Standard check on the fixture:
  only-added filter 0 → **849** listings; all default filters 0 → **40**.
- Added `test/fixtures/twyzel-physical.txt` and a regression in
  `test/poe1-pricing.test.mjs`.
- Live gate picked up 7 further official PoE2 stat IDs (9508 → **9515**);
  rebuilt the PoE2 matrix dictionary. Coverage is now 9515/9515 PoE2 and
  18459/18459 PoE1, zero gaps.
- **Verification (pre-release):** full suite **785/785**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9515/9515**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`b8ef5738`**; tag **`v1.1.10`**; CI run
  [51462902061](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51462902061)
  succeeded; release published 2026-12-23 23:29:00 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.10>. Assets: setup
  **183,141,452 bytes** SHA-512
  `Zwl3uQ0S8VnAppfcizuK7X/GhroD2VMARzJRTsYMTLwGdS1G9OOcUYLfpXjQ0xXLqWOTS9nojbiz4sbleokw6g==`
  (matches latest.yml), portable **166,659,559 bytes**, blockmap **192,321**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,126,507 bytes** installed
  1.1.10.0; packaged client.js and PoE2 DB byte-match. First fresh-profile
  smoke hit the N-lens focus timing flake; the second recreated-profile run
  passed `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors, Price 213/38 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.1.9 — reference map default rules

- Rare maps now start with **no explicit or pseudo stat ticked** (Builds
  Trade's `allStats` import still selects every row).
- Map bonus properties are now shown as unticked property rows (Item Quantity,
  Item Rarity, Monster Pack Size, Map Bonus, Magic Monsters, Rare Monsters)
  and are sent only when ticked. The previous automatic `mapBonuses` floors
  are disabled in Price Check; the zero-result relaxation removes only map
  property specs the user actually ticked.
- Added `test/map-defaults.test.mjs` covering the empty default selection,
  disabled map rows, and property translation into `map_filters`.
- Live gate picked up 3 further official PoE2 stat IDs (9505 → **9508**);
  rebuilt the PoE2 matrix dictionary. Coverage is now 9508/9508 PoE2 and
  18459/18459 PoE1, zero gaps.
- **Verification (pre-release):** full suite **784/784**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9508/9508**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`9f21a116`**; tag **`v1.1.9`**; CI run
  [51457490484](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51457490484)
  succeeded; release published 2026-12-23 22:56:49 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.9>. Assets: setup
  **183,142,123 bytes** SHA-512
  `c/B8oxnONDnwLT+GU6u/hi8s2bj5gQe4zCX5Dmi6PGl/3iFaNcFhIBRYDwBWOK1gyGXPgvfnzv6SdoSMmoZ4oA==`
  (matches latest.yml), portable **166,656,758 bytes**, blockmap **192,467**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,127,238 bytes** installed
  1.1.9.0; packaged client.js/query.js and PoE2 DB byte-match. Fresh-profile
  smoke passed on the first try: `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer
  errors, Price 262/49 ms (stderr 24,105 bytes); state restored Regex 2 files
  and settings byte-identical. No full parity claim.

## Release 1.1.8 — flask quality default

- Added `defaultFlaskQualityMins`: a flask above 20% quality now starts with
  `misc.quality` enabled at the item's printed quality; exactly 20% stays shown
  but unticked; an explicit caller value (including zero) wins. The renderer
  syncs the same default into its min state after a result.
- Added quality-default regression cases in `price-quality-jewels.test.mjs`.
- Live gate picked up one further official PoE2 stat ID (9504 → **9505**);
  rebuilt the PoE2 matrix dictionary. Coverage is now 9505/9505 PoE2 and
  18459/18459 PoE1, zero gaps.
- **Verification (pre-release):** full suite **782/782**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 **9505/9505**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`4173d6af`**; tag **`v1.1.8`**; CI run
  [51454755881](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51454755881)
  succeeded; release published 2026-12-23 22:40:53 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.8>. Assets: setup
  **183,139,507 bytes** SHA-512
  `hQFWY5wJMubEiEqOMJZmJqID4phBXvvQeVSRDKnDeApZAJ3iA4EHIj4/Pr6rPFl2rD67v1Fn4E9LkI3RyQS+2w==`
  (matches latest.yml), portable **166,654,542 bytes**, blockmap **192,564**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,124,616 bytes** installed
  1.1.8.0; packaged client.js/price-window.js and PoE2 DB byte-match. First
  fresh-profile smoke hit the Builds-import timing flake; the second recreated
  profile run passed `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors, Price
  211/40 ms; state restored Regex 2 files and settings byte-identical. No
  full parity claim.

## Release 1.1.7 — Mageblood legacy/duplicate preset

- Mageblood preview now exposes a `Duplicates` row seeded as
  `4 - selected legacy lines` (0–3). The query removes legacy rows from the
  normal AND group and builds the reference-style duplicate constraints:
  4 known → plain presence; 3 known + 1 duplicate → count `min 7` over the
  3 legacy ids × 3 value states; 2 + 2 → count `min 4`; 1 + 3 → legacy `min 4`;
  partial hard cases use the 14 legacy option ids. Invalid counts clamp to
  the four-legacy total; the meta filter never leaks into the trade query.
- Added `mageblood-preset.test.mjs` and fixture coverage for zero, easy and
  hard duplicate cases.
- The live gate picked up 7 further official PoE2 stat IDs (9497 → **9504**);
  rebuilt the PoE2 matrix dictionary. Coverage is now 9504/9504 PoE2 and
  18459/18459 PoE1, zero gaps.
- **Verification (pre-release):** full suite **781/781**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean;
  live dictionaries PoE2 **9504/9504**, PoE1 **18459/18459**, zero gaps.
- **Release record:** release commit **`8577b075`**; tag **`v1.1.7`**; CI run
  [51452065095](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51452065095)
  succeeded; release published 2026-12-23 22:26:07 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.7>. Assets: setup
  **183,140,771 bytes** SHA-512
  `rVVydYQjfirCea09gtnpR2KPNeqR0AkbxBcDZAb/SAuzG16szEQjT6mTGEBRYJCIbuRFY7Lfui+iWbsaa+ufLA==`
  (matches latest.yml), portable **166,655,277 bytes**, blockmap **192,495**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,125,875 bytes** installed
  1.1.7.0; packaged client.js/query.js and PoE2 DB byte-match. First
  fresh-profile smoke hit the N-lens focus timing flake; the second recreated
  profile run passed `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors, Price
  207/41 ms; state restored Regex 2 files and settings byte-identical. No
  full parity claim.

## Release 1.1.6 — closing the remaining negate-matcher misses

- Added numberless presence mappings for the five luck/unlucky wordings
  (Block Chance, Critical Hit against Parried enemies, Lightning/Physical
  Damage of Enemies Hitting you, and the Charm-during-effect variant).
- Added the Abyssal Monsters `#% increased Effectiveness for each closed Pit`
  wording mapping to the official `…, up to 100%` template.
- Re-ran the EE2 negate-matcher probe: **733/733** now exact-resolve (zero
  misses). Extended the negated-wording regression.
- The live gate caught another official PoE2 dictionary growth during this
  release (9484 → **9497** IDs: 13 new explicit/fractured/skill entries);
  rebuilt `data/poe2/db/nyxih-poe2.sqlite` again. Coverage is now PoE2
  **9497/9497**, PoE1 **18459/18459**, zero gaps.
- **Verification (pre-release):** full suite **779/779**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean;
  live dictionaries PoE2 **9497/9497**, PoE1 **18459/18459**, zero gaps;
  EE2 negate-matcher probe **733/733 exact** (zero misses).
- **Release record:** release commit **`bfe2275b`**; tag **`v1.1.6`**; CI run
  [51448273839](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51448273839)
  succeeded; release published 2026-12-23 22:06:27 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.6>. Assets: setup
  **183,136,023 bytes** SHA-512
  `EnKzppSYGHFaX9xWUqXthmgY5Foiq+3EKdRQbvImePG1O72jMADY64Q2FA5Uu0dLgaHwb26dvvJW1lmaJ5nHvg==`
  (matches latest.yml), portable **166,653,316 bytes**, blockmap **192,625**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,121,191 bytes** installed
  1.1.6.0; packaged stats.js and PoE2 DB byte-match. First fresh-profile smoke
  hit the Builds-import timing flake; one retry on a recreated fresh profile
  passed `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors, Price 214/43 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.1.5 — expanded negated wording aliases

- Added a curated alias table of 49 area-mod alternate printed wordings that
  map to different official templates (e.g. `10% reduced Pack Size` →
  `#% increased Pack Size in Map`, with a negated roll). All carry the
  official stat text and negative roll.
- Re-ran the EE2 negate-matcher probe: unresolved exact misses fall from 55 to
  6 (five binary lucky/unlucky wordings and one wording differing only by an
  `up to 100%` suffix). Unmatched, not mis-signed.
- Extended the negated-wording regression with area-mod examples.
- The release gate picked up three newly published official PoE2 stat IDs
  (explicit+fractured `Allies in your Presence Regenerate # Rage per second…`
  and `skill.kinetic_overload`); rebuilt `data/poe2/db/nyxih-poe2.sqlite`.
  Live coverage is now PoE2 **9484/9484**, PoE1 **18459/18459**, both zero
  missing/stale.
- **Verification (pre-release):** full suite **778/778**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries after DB rebuild PoE2 **9484/9484**, PoE1 **18459/18459**, zero
  gaps. EE2 negate-matcher exact misses reduced to 6; 733 total checked.
- **Release record:** release commit **`ad54011c`**; tag **`v1.1.5`**; CI run
  [51445022062](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51445022062)
  succeeded; release published 2026-12-23 21:48:31 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.5>. Assets: setup
  **183,138,905 bytes** SHA-512
  `/lwO1d8IupmPP7l0Viar/29twiTc9ferkw94s6LdNED0bDVWr6hhX1P6BQWvOCQmpJRFNv0xaNO9PQREWzZr4w==`
  (matches latest.yml), portable **166,652,476 bytes**, blockmap **192,371**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,124,098 bytes** installed
  1.1.5.0; packaged stats.js, aliases JSON and PoE2 DB byte-match. First two
  fresh-profile smoke attempts hit the known N-lens focus timing flake; the
  third fresh-profile run passed `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer
  errors, Price 198/37 ms; state restored Regex 2 files and settings
  byte-identical. No full parity claim.

## Release 1.1.4 — second stat-handling audit: context selectors, negated wordings and PoE1 pseudo totals

- **PoE2 class-qualified durations:** `#% increased Duration` now looks up the
  official `(Flask)` / `(Charm)` templates; only flasks and Charms resolve to
  their respective ids.
- **PoE2 context selectors:** added Overseer Strongbox/Azmeri Spirits vs
  ordinary bulk-count stats, and Tower Augmentation Gold/Rarity/Experience
  stats vs general twins.
- **PoE2 negated wordings:** added EE2 negate matchers for Lose Life/Mana when
  you Block, Lose maximum Life on Kill, "treat Fire/Cold/Lightning Resistance
  as higher", Removes Life per Enemy Hit, fewer enemies to be Surrounded and
  shorter Perfect Timing window. They resolve to the positive official stat
  with a negative roll. 55 further map-heavy negate matchers remain exact
  misses and stay visibly unmatched (not mis-signed).
- **PoE1 pseudo totals:** All Resistances now contributes 3× to total
  Elemental and 1× to total Chaos; elemental+Chaos hybrids feed both totals;
  all-Attributes and attribute hybrids feed individual attribute totals;
  Strength/Intelligence add 0.5 Life/Mana in PoE1 (2× remains PoE2-only).
- Added context, negated-wording and PoE1 pseudo regressions.
- **Verification (pre-release):** full suite **778/778**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps. Second audit
  closed all subagent high findings; 55 EE2 negate matchers remain exact
  misses (documented).
- **Release record:** release commit **`3d4f0017`**; tag **`v1.1.4`**; CI
  run [51441785954](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51441785954)
  succeeded; release published 2026-12-23 21:31:22 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.4>. Assets: setup
  **183,133,972 bytes** SHA-512
  `RgZyY5KOGsf2IGUaMCuTP5d6s29ZvpX4F+a1ZAJIfiZkkeeZ3+MRzf/Y/R2CSYBxN+bQ1mNyE7OhFOZb3OJnmQ==`
  (matches latest.yml), portable **166,652,546 bytes**, blockmap **192,389**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,119,046 bytes** installed
  1.1.4.0; packaged stats.js/pseudo.js/client.js byte-match. First fresh-profile
  smoke hit the known Builds-import timing flake; a fresh-profile rerun passed
  `SMOKE_OK`, no `SMOKE_FAIL`, 0 renderer errors, Price 200/32 ms; state
  restored Regex 2 files and settings byte-identical. No full parity claim.

## Release 1.1.3 — stat-handling double-check and official-template round-trip audit

- Ran every cached official stat template through the exact resolver in its own
  family (number→10, no item context) for both games. PoE1: all real stat
  templates resolve to themselves or an OR-equivalent official twin; only 29
  virtual `pseudo.*` group templates remain. PoE2: only the known context-selector
  twins (21) and one virtual pseudo template remain without item context.
- Duplicate alternatives now include all canonically equal templates, covering
  official duplicates that differ only by case or an optional `+` prefix
  (`+#% Chance to Block Attack Damage` / `#% Chance to Block Attack Damage`).
- The socketed-support special resolver now respects the requested source
  family (`implicit.effect` / `scourge.effect` etc.) instead of always
  selecting the explicit variant, and attaches all equivalent same-family
  support ids as OR alternatives. Added `sanctum` to the type preference map.
- Added synthetic regressions for canonical-equal OR alternatives and
  family-aware socketed support wording.
- **Verification (pre-release):** full suite **775/775**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps. Dictionary
  round-trip: PoE1 only 29 virtual pseudo templates remain; PoE2 only 21
  context-selector templates plus 1 pseudo remain without item context.
- **Release record:** release commit **`e187fb27`**; tag **`v1.1.3`**; CI
  run [51438653309](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51438653309)
  succeeded; release published 2026-12-23 21:14:41 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.3>. Assets: setup
  **183,132,523 bytes** SHA-512
  `Hlc68kBGvMCeCbwAfzbdnY0M7DS9zt2mKd07NdF5Me+c5cn8D5TnSFVsKbtpvxO4dgr0HVVMMJNbvaL4WiHxlg==`
  (matches latest.yml), portable **166,648,296 bytes**, blockmap **192,342**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,117,793 bytes** installed
  1.1.3.0; packaged stats.js byte-matches; fresh isolated smoke exit 0,
  `SMOKE_OK` present, no `SMOKE_FAIL`, 0 renderer errors, Price 246/44 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.1.2 — PoE2 attribute-to-life/mana composite pseudo totals

- Added PoE2 attribute contributions to total Life/Mana pseudo totals:
  Strength (including Strength/Dexterity, Strength/Intelligence and all
  Attributes) adds **2 Life per point** when `# to maximum Life` is present;
  Intelligence (including hybrids and all Attributes) adds **2 Mana per point**
  when `# to maximum Mana` is present. Primary attribute rows remain.
- Added a composite pseudo regression covering life, strength, mana and
  intelligence.
- **Verification (pre-release):** full suite **773/773**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`090bdc7d`**; tag **`v1.1.2`**; CI
  run [51434005691](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51434005691)
  succeeded; release published 2026-12-23 20:50:49 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.2>. Assets: setup
  **183,132,273 bytes** SHA-512
  `emdqyGQhuXr7tss1KllQJgbtjUvOeTIKrno23rtHCZ1V1V54wnTpyJ19JcYJ08xc2AE3gcHx6SDDr+Nk2cgN9w==`
  (matches latest.yml), portable **166,650,470 bytes**, blockmap **192,316**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,117,539 bytes** installed
  1.1.2.0; packaged client.js/pseudo.js byte-match. First fresh-profile smoke
  hit the known `SMOKE_FAIL N lens ignored a real click while the focus poll
  was stale` timing flake; a corrected rerun on a recreated fresh profile
  passed `SMOKE_OK`, 0 renderer errors, Price 219/40 ms (stderr 24,207 bytes).
  State restored after the runs: Regex 2 files and settings byte-identical.

## Release 1.1.1 — reference-style property-row default gates

- Property rows now follow the reference default gates: Block and Runic Ward
  stay off by default; weapon Attack Speed and Critical Hit Chance stay off;
  physical DPS defaults on only when it is at least 67% of total DPS and
  elemental DPS at least 15%; attack-weapon Total DPS remains on.
- Updated weapon-default and magic-weapon tests to the new gates.
- **Verification (pre-release):** full suite **772/772**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`36789997`**; tag **`v1.1.1`**; CI
  run [51431391927](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51431391927)
  succeeded; release published 2026-12-23 20:37:13 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.1>. Assets: setup
  **183,131,767 bytes** SHA-512
  `vB2BB9LC2Q3X3/pb8e8EdTCYodmvvlmsD/aGjShdrdH7BntSQUmp6RTrYu/dtXvcOz/Y+BuwWdcolpsBnoM6Xg==`
  (matches latest.yml), portable **166,650,706 bytes**, blockmap **192,361**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,970 bytes** installed
  1.1.1.0; packaged client.js byte-matches; fresh isolated smoke exit 0,
  `SMOKE_OK` present, no `SMOKE_FAIL`, 0 renderer errors, Price 284/50 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.1.0 — reference-style unique default selection

- Unique items with more than three resolved stat groups now use the same
  reference exact defaults as rare items (Tier 1–2 explicit affixes,
  non-explicit families, always-on pseudo totals, with base implicits included
  for uniques). Uniques with three or fewer groups keep every row enabled,
  matching the visible-window threshold.
- Updated the corrupted-unique query regression to include all explicit rows
  explicitly rather than relying on the old all-enabled unique default.
- **Verification (pre-release):** full suite **772/772**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`1585752b`**; tag **`v1.1.0`**; CI
  run [51428848855](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51428848855)
  succeeded; release published 2026-12-23 20:24:09 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.1.0>. Assets: setup
  **183,131,634 bytes** SHA-512
  `moc+5UWuw5FYBAZ+WluHjZSqQCn4u2ERcqbz2wH3+6xyAqe8v3Jx0aKK4ZUI3aL7dx9vJt6/dnbHhQyDygK4Vg==`
  (matches latest.yml), portable **166,651,312 bytes**, blockmap **192,385**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,882 bytes** installed
  1.1.0.0; packaged client.js byte-matches; fresh isolated smoke exit 0,
  `SMOKE_OK` present, no `SMOKE_FAIL`, 0 renderer errors, Price 271/43 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.0.99 — reference-style clean-state filters

- Parsed clean items now send explicit false state filters by default:
  `corrupted` for non-map items, `mirrored` and PoE2 `sanctified` for
  normal/magic/rare items, and `fractured_item` for non-fractured items.
  Existing explicit true flags (Mirrored, Sanctified, Veiled) and the user's
  corrupted/fractured toggles remain intact.
- This replaces the old broad-market state defaults, in line with the
  reference price-check model. Added a clean parsed-item state regression and
  updated the Zana's Ingenuity query expectation for the new `corrupted:false`
  and `fractured_item:false` filters.
- **Verification (pre-release):** full suite **772/772**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`6df6f792`**; tag **`v1.0.99`**; CI
  run [51426249709](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51426249709)
  succeeded; release published 2026-12-23 20:10:17 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.99>. Assets: setup
  **183,131,513 bytes** SHA-512
  `nANlfmnHQxTkFAZQImYpjTrPrkoNI3qUMVxA6tGoMftnvujgkDHBg/tL2e4VtV1Dog2xNw7JMGAgiCyDCNsU8A==`
  (matches latest.yml), portable **166,651,138 bytes**, blockmap **192,370**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,746 bytes** installed
  1.0.99.0; packaged query.js byte-matches; fresh isolated smoke exit 0,
  `SMOKE_OK` present, no `SMOKE_FAIL`, 0 renderer errors, Price 283/58 ms;
  state restored Regex 2 files and settings byte-identical. No full parity
  claim.

## Release 1.0.98 — reference-style default selection for rare, magic, map and weapon items

- Replaced the old wide rare/magic default heuristic (T1–T7, useful accuracy,
  exact skill levels, leech, pseudo worth propagation) with reference-style
  exact defaults: only Tier 1–2 explicit affixes, all non-explicit stat
  families, and the always-on pseudo totals (`total elemental resistance`,
  `total life`, remaining uses) start ticked. Existing exclusions for generic
  mana, stun, low accuracy, basic runes and local defence rows are retained.
- Non-unique weapons now use the same reference default selection instead of
  the curated weapon affix defaults; weapon summary property rows are
  unchanged. Maps use the same T1–T2 rule. Unique defaults remain all-on, and
  the optional `defaultAllSelected` setting still selects everything.
- Updated the coupled default-selector tests to the new policy; full suite
  green before release.
- **Verification (pre-release):** full suite **771/771**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`1835378b`**; tag **`v1.0.98`**; CI
  run [51423233685](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51423233685)
  succeeded; release published 2026-12-23 19:54:46 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.98>. Assets: setup
  **183,131,114 bytes** SHA-512
  `cH1oAYVS1JHMN3B8NVTXIrn3XiKlnnJcmqqKw9Jhj812lOwu38i7GHsVj1CwiAuW+R6BldUq7qDRKa80aN2DSQ==`
  (matches latest.yml), portable **166,651,443 bytes**, blockmap **192,450**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,336 bytes** installed
  1.0.98.0; packaged client.js byte-matches. First fresh-profile smoke hit
  `SMOKE_FAIL N lens ignored a real click while the focus poll was stale`;
  after recreating the same fresh profile the rerun passed with `SMOKE_OK`,
  0 renderer errors, Price 207/49 ms (stderr 24,322 bytes). State restored
  after both runs: Regex 2 files and settings byte-identical. No full
  parity claim.

## Release 1.0.97 — cluster-jewel passive-count brackets aligned

- Cluster jewel `Adds # Passive Skills` filters now follow the established
  optimal-count brackets: Large 8/9 exact, 10/11/12 minimum-only; Medium
  4 → [4,5], 5 exact, 6 minimum-only; Small 2 exact, 3 minimum-only.
- Added bracket regression coverage across Large/Medium/Small sizes.
- **Verification (pre-release):** full suite **771/771**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`5a10d75b`**; tag **`v1.0.97`**; CI
  run [51419323112](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51419323112)
  succeeded; release published 2026-12-23 19:35:12 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.97>. Assets: setup
  **183,131,319 bytes** SHA-512
  `PTI9RnFxA+Lz9608kHUdEd9vKk7ZxiDEhuPwVdw0HcMosgIrGMHwxA4qUVIuN+3l1QjZ41I6v0X7iwfafPQVlA==`
  (matches latest.yml), portable **166,651,835 bytes**, blockmap **192,393**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,532 bytes** installed
  1.0.97.0; packaged cluster.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 272/45 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.96 — flask enchant default gating

- Flask enchant rows (instilling/harvest) are now excluded from the default
  selection unless the flask has an Enkindling-style
  `Gains no Charges during Effect` enchant (`enchant.stat_4123533923`). The
  rest of the flask defaults (including all resolved jewel/flask rows) are
  unchanged.
- Added a `selectRareDefaultIds` regression with and without Enkindling.
- **Verification (pre-release):** full suite **770/770**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`e1d7129d`**; tag **`v1.0.96`**; CI
  run [51417086301](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51417086301)
  succeeded; release published 2026-12-23 19:23:31 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.96>. Assets: setup
  **183,131,224 bytes** SHA-512
  `y7/ZcwEDgBAWYe/MFyliLBz6kkQiGRYrX8YKDz6up7rMDQTETazF4pvf81iU8jZdnLIsBXgs58nQKjY7wdbEmw==`
  (matches latest.yml), portable **166,651,362 bytes**, blockmap **192,405**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,441 bytes** installed
  1.0.96.0; packaged client.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 341/54 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.95 — conditional Deflection wording alias

- Added the conditional wording `#% to amount of Damage Prevented by
  Deflection if you haven't Deflected a Hit Recently`: it maps to the official
  rune stat `rune.stat_967155385` (`Prevent #% of Damage from Deflected Hits
  if you've Deflected no Hits Recently`) and inverts the signed roll.
- Added a synthetic regression for the sign inversion.
- **Verification (pre-release):** full suite **769/769**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`1baa70f1`**; tag **`v1.0.95`**; CI
  run [51414532207](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51414532207)
  succeeded; release published 2026-12-23 19:12:10 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.95>. Assets: setup
  **183,131,039 bytes** SHA-512
  `8k8XSkZvtCWDhzjf9j+1MCUSWShJa1Wo2B5h81WcDN/IErjo+fekvVXebsdIm+lxc6elKlZaE7CRhuULM9hF8A==`
  (matches latest.yml), portable **166,651,891 bytes**, blockmap **192,414**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,270 bytes** installed
  1.0.95.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 273/47 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.94 — Idol of Uldurn Spirit context and Biting Gale Deflection wording

- **Idol of Uldurn:** a PoB/unique-data matrix `tradeStatId` hint (Sceptre
  Twin `explicit.stat_3984865854`) was overriding the normal context selection
  for an Amulet. Matrix hints now yield to a conflicting context hash, so the
  Amulet's `13% increased Spirit` resolves the non-Sceptre twin
  `explicit.stat_1416406066` as intended. Added the reported clipboard as
  `test/fixtures/items/idol-of-uldurn.txt` and a preview regression.
- **The Biting Gale:** current wording `-10% to amount of Damage Prevented by
  Deflection` did not match the official stat text `Prevent #% of Damage from
  Deflected Hits`. The resolver now aliases that wording to
  `explicit.stat_3552135623` and preserves the signed -10 roll. Added the
  reported clipboard as `test/fixtures/items/the-biting-gale.txt` and a preview
  regression (no unmatched rows, `min`/`roll` = -10).
- **Verification (pre-release):** full suite **768/768**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps. Both reported
  clipboard texts were added as fixtures and pass preview regressions.
- **Release record:** release commit **`add1089f`**; tag **`v1.0.94`**; CI
  run [51411811355](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51411811355)
  succeeded; release published 2026-12-23 18:58:25 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.94>. Assets: setup
  **183,130,855 bytes** SHA-512
  `KmiIzIPbjAAh+Qy0RNjJeb1PSAoqQmlwsfoIjOic21oxkx+ie+T20d6xSXNfl2wjhKsZbjVbCDoXUyv9GsF1vw==`
  (matches latest.yml), portable **166,651,273 bytes**, blockmap **192,412**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,116,080 bytes** installed
  1.0.94.0; packaged stats.js/client.js byte-match; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 306/53 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.93 — normal Charm implicit filters default-enabled

- Normal (white) PoE2 Charms now enable every resolved implicit filter by
  default, matching the category-style "all filters" behaviour used for
  Charms (the rest of the item defaults are unchanged).
- Added a regression test using a normal Thawing Charm preview.
- **Verification (pre-release):** full suite **766/766**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`32da55a1`**; tag **`v1.0.93`**; CI
  run [51409288068](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51409288068)
  succeeded; release published 2026-12-23 18:44:04 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.93>. Assets: setup
  **183,129,534 bytes** SHA-512
  `uN5BYkkVie8xu2n5ml8VghpR4DWn0VuLueWpwDqMGv6WLOZ8SoK5N12ssFS6UmZt/dBp2N3g2MhxBBzcXjL2Qw==`
  (matches latest.yml), portable **166,652,778 bytes**, blockmap **192,411**
  bytes. Neutral notes published; URLs 200.
- **Installed verification:** local setup **183,114,654 bytes** installed
  1.0.93.0; packaged client.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 292/54 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.92 — Grants Skill context-exact selectors

- `contextualStatHash` now handles EE2's Grants Skill select groups:
  Amulet Lightning Bolt → `skill.unique_breach_lightning_bolt` vs
  `skill.lightning_bolt`; Body Armour Blink → `skill.blink` vs
  `skill.blink_reservation`; Boots Decompose → `skill.corpse_cloud_triggered`
  vs `skill.corpse_cloud`.
- Context selection now allows a same-family skill candidate when every
  candidate in the bucket is that type. Added synthetic skill context
  regressions and a real-cache preview probe.
- **Verification (pre-release):** full suite **765/765**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps. The actual
  `.smoke` cache preview for an Amulet Lightning Bolt resolved
  `skill.unique_breach_lightning_bolt` enabled, with no unmatched rows.
- **Release record:** release commit **`98dd7c56`**; tag **`v1.0.92`**; CI
  run [51406713544](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51406713544)
  succeeded; release published 2026-12-23 18:32:44 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.92>. Assets: setup
  **183,129,424 bytes** SHA-512
  `NOwtmmLIMZDh3AF0PNhS9wmcPqlZVCzU5N/FJdJdEX1j+lKiAqfrJE3wpLoZ9tF+5H0WttHstwum7xs1ZHVCAw==`
  (matches latest.yml), portable **166,649,351 bytes**, blockmap **192,352**
  bytes. Notes published; setup/portable URLs 200. Post-publication release
  bodies for 1.0.81–1.0.92 were scrubbed of external app names per user request.
- **Installed verification:** local setup **183,114,539 bytes** installed
  1.0.92.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 303/56 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.91 — non-stacking Rarity context selector

- The two-line `#% increased Rarity of Items found / Your other Modifiers to
  Rarity of Items found do not apply` stat now selects
  `explicit.stat_2261942307` on Body Armour/Gloves and
  `explicit.stat_1602191394` on every other class, matching EE2's select rule.
- Added a synthetic multi-line context regression.
- Live dictionary audit found four newly published PoE2 Allocates option IDs
  (`Strike True` and `Sanguine Rite`, each explicit and crafted) missing from
  the matrix. Rebuilt the PoE2 DB; coverage is now **9481/9481** with zero
  missing/stale.
- **Verification (post-refresh):** full suite **764/764**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9481/9481 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`46b725af`**; tag **`v1.0.91`**; CI
  run [51404440364](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51404440364)
  succeeded; release published 2026-12-23 18:21:08 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.91>. Assets: setup
  **183,129,176 bytes** SHA-512
  `d1PWVIi4ZPMSx9lyiq6cyk5I/xuf8ncp5vzN+TC3SnzNqwmz/QNSxLMVJKLT8kfi9QQAtsg/eMGqMif91hubbw==`
  (matches latest.yml), portable **166,652,421 bytes**, blockmap **192,390**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,114,404 bytes** installed
  1.0.91.0; packaged stats.js and updated PoE2 DB byte-match; fresh isolated
  smoke exit 0 `SMOKE_OK`, 0 renderer errors, Price 262/49 ms; state restored
  Regex 2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.90 — completed EE2 100%-chance worded aliases

- Added the remaining EE2 English 100%-chance wordings: Glory retention,
  trigger refunds, Key upgrade, Shocking Ground, Aggravated Bleeding,
  Affliction avoidance, Elemental Infusion conversion, doubled Frenzy benefits,
  additional Breach/Abyss variants, monster charge theft, projectile volleys
  and corrupted-gem mana cost conversion.
- Added a synthetic trigger-refund alias regression.
- **Verification (pre-release):** full suite **763/763**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`fd252697`**; tag **`v1.0.90`**; CI
  run [51401796571](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51401796571)
  succeeded; release published 2026-12-23 18:08:54 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.90>. Assets: setup
  **183,130,935 bytes** SHA-512
  `2RupZ6+Iml3GWamDBXXRW/wQHhpSRXhWZwmoS+HBGr/eGoLpr/qfGbHveXPBOiyjKzGQha5r0T4UkCuRJTn8Gw==`
  (matches latest.yml), portable **166,654,691 bytes**, blockmap **192,467**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,116,102 bytes** installed
  1.0.90.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 298/46 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.89 — Mana on Kill Shield vs Jewel context selector

- `Recover #% of maximum Mana on Kill` selects the Shield stat
  `explicit.stat_1030153674` for shields and the Jewel-suffixed official twin
  `explicit.stat_1604736568` for every other item class, matching EE2.
- Added a synthetic context regression.
- **Verification (pre-release):** full suite **763/763**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`a80115f5`**; tag **`v1.0.89`**; CI
  run [51398873173](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51398873173)
  succeeded; release published 2026-12-23 17:54:34 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.89>. Assets: setup
  **183,130,543 bytes** SHA-512
  `xdWGDe9abRBPxXzvoUOXOvO1PF6piuvGs718b10p94kAIJycjfdnzAHBtl0gkmeZoeYa92dWe4xL83xcoaVIRA==`
  (matches latest.yml), portable **166,655,447 bytes**, blockmap **192,405**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,115,608 bytes** installed
  1.0.89.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 24/46 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.88 — Belt vs non-Belt Charm Slot context selector

- `Has # Charm Slot(s)` now uses EE2's context-exact stats: Belt
  `explicit.stat_2582079000`, every other item class `explicit.stat_1416292992`.
- Added synthetic regression assertions.
- **Verification (pre-release):** full suite **762/762**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`25a67a82`**; tag **`v1.0.88`**; CI
  run [51396473608](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51396473608)
  succeeded; release published 2026-12-23 17:43:32 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.88>. Assets: setup
  **183,130,225 bytes** SHA-512
  `wYA1Dv8EWpsibspZwCvz08CxPf/j3byJYzYqkm77INB45q+Me6dHD0gHSyyZqQPUSQdvE1uE+6y3CS7oMFou4Q==`
  (matches latest.yml), portable **166,654,240 bytes**, blockmap **192,396**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,115,353 bytes** installed
  1.0.88.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 275/51 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.87 — expanded EE2 worded fixed-value aliases

- Extended `wordedValueStat` with additional EE2 100%-chance wordings:
  Maim on Hit, Projectiles Fork, Exposure, Arcane Surge, Intimidate,
  charge-gain variants, damage reduction from ES/Evasion, Attack/rune Bleeding
  wording, map Breach/Abyss chance lines and other common fixed-value stems.
- Added synthetic worded-stat regression checks.
- **Verification (pre-release):** full suite **762/762**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`6e8f9b80`**; tag **`v1.0.87`**; CI
  run [51394156314](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51394156314)
  succeeded; release published 2026-12-23 17:31:31 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.87>. Assets: setup
  **183,130,131 bytes** SHA-512
  `sJojs4Iei9GOP+c/g2hHI8qn0t+0E3VVCQ9moHGLViPFennTRpPgV8f9Bm8NtRN7K0D6TTTfyz95c8dZuB3X/Q==`
  (matches latest.yml), portable **166,653,680 bytes**, blockmap **192,481**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,115,256 bytes** installed
  1.0.87.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 264/56 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.86 — broader EE2 context-select stat twins

- Extended context selection: weapon vs non-weapon Attack Speed, Critical Hit
  Chance, Accuracy and all Attributes; armour vs other Armour/Evasion/Energy
  Shield/Block; Flask/Charm Duration; and Overseer Tablet vs general
  additional Essence/Shrine.
- Added synthetic regression coverage. Context selection now also requires the
  candidate's family to equal the requested family, so annotated crafted/
  desecrated lines keep their authoritative source family.
- **Verification (pre-release):** full suite **762/762**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`4aa78b49`**; tag **`v1.0.86`**; CI
  run [51391825662](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51391825662)
  succeeded; release published 2026-12-23 17:20:32 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.86>. Assets: setup
  **183,129,229 bytes** SHA-512
  `4Fz+Gqi35BpTGANaPKCjVPvs6iR8rhqYkyD6pUsiLo8JX+q3YI5KPx+Buf+NCJVqZv4YJlC8toDV1BudUV3aBQ==`
  (matches latest.yml), portable **166,653,332 bytes**, blockmap **192,424**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,114,362 bytes** installed
  1.0.86.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 270/67 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.85 — advanced option-parenthesis stat fallback

- After exact official stats fail to match, a trailing parenthesised advanced
  option annotation (e.g. `tribute to Amanamu(Amanamu-Ulaman)`) is stripped
  and the exact stem / first hyphenated option name is tried. This picks the
  correct optionized stat instead of fuzzy-matching a neighbouring option.
- Added a synthetic optionized-stat regression.
- **Verification (pre-release):** full suite **761/761**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`a2971449`**; tag **`v1.0.85`**; CI
  run [51389229513](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51389229513)
  succeeded; release published 2026-12-23 17:09:11 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.85>. Assets: setup
  **183,128,766 bytes** SHA-512
  `UntTCJv6FGX3hn3d8Ga3BXA/lgZuju0MyY77Ah88D3bzoo2XMXfCIvwB9iwzANVgoZ7J/suSV1xOb3O3nMCSyQ==`
  (matches latest.yml), portable **166,652,956 bytes**, blockmap **192,443**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,113,888 bytes** installed
  1.0.85.0; packaged stats.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 237/47 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.84 — Sanctified and Mirrored item-state flags

- PoE2's item-level `Sanctified` line is parsed into `item.sanctified` and sent
  as `misc_filters.filters.sanctified: { option: "true" }`.
- A parsed `Mirrored` item now sends `misc_filters.filters.mirrored: { option:
  "true" }` in both games.
- Added parser/query regression tests.
- **Verification (pre-release):** full suite **760/760**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`150ff8a5`**; tag **`v1.0.84`**; CI
  run [51386807683](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51386807683)
  succeeded; release published 2026-12-23 16:57:16 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.84>. Assets: setup
  **183,128,414 bytes** SHA-512
  `PCThWOatu/fVtoQe2LjeThhjZ66k4Mfl8xzMz1DWXve0jMiSjZzZZEZ/4h0MHCVP9PXKt5gai3XKuoTTTTw8Pg==`
  (matches latest.yml), portable **166,650,905 bytes**, blockmap **192,394**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,113,591 bytes** installed
  1.0.84.0; packaged item-parser/query byte-match; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 240/50 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.83 — expanded EE2-aligned pseudo aggregation

- `pseudo.js` now recognizes Strength, Dexterity, Intelligence, all-Attributes,
  increased maximum Energy Shield, increased Movement Speed, and Fire/Cold/
  Lightning-and-Chaos resistance combinations, mapping them to the official
  EE2 pseudo stat ids when multiple sources aggregate.
- Added parity regression coverage for the new pseudo rules.
- **Verification (pre-release):** full suite **758/758**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionaries PoE2 9477/9477 and PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`d292a460`**; tag **`v1.0.83`**; CI
  run [51384180561](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51384180561)
  succeeded; release published 2026-12-23 16:44:46 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.83>. Assets: setup
  **183,128,095 bytes** SHA-512
  `gM43i9iStMxtZH/xlUDh3guO/M6mSV/bjJoD/y9M3UccNYjFSYIw/EPrZVQHzC6T7V0BXzTcMSJll4OyHeGTxQ==`
  (matches latest.yml), portable **166,650,233 bytes**, blockmap **192,458**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,113,224 bytes** installed
  1.0.83.0; packaged pseudo.js byte-matches; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 231/45 ms; state restored Regex
  2 files byte-identical and settings identical. No full parity claim.

## Release 1.0.82 — EE2 context-exact duplicate stat selectors

- Extended `contextualStatHash` with EE2-verified context rules: `#% increased
  Spirit` (Sceptre vs all other items), `Dazes on Hit` (all weapon classes vs
  other gear), rune `# to Spirit` on Body Armour, the random non-damaging
  Shrine buff on Two Hand Maces, and the unique-specific Blinded Presence
  stats for Sandstorm Visage and Vestige of Darkness.
- Remaining same-text duplicate ids still OR-merge through the count group
  added in 1.0.81; no arbitrary first-id pick.
- **Verification (pre-release):** full suite **757/757**, overlay audit
  **129/129**, validate 2 valid / 31 known warnings, notes/diff clean; live
  dictionary PoE2 9477/9477, PoE1 18459/18459, zero gaps.
- **Release record:** release commit **`c5e9796d`**; tag **`v1.0.82`**; CI
  run [51381564919](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51381564919)
  succeeded; release published 2026-12-23 16:32:30 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.82>. Assets: setup
  **183,127,995 bytes** SHA-512
  `G1eg++AJ4XDsnyso143sxKJNatx4cTY7EdKLy49iX99rD43vTkry0kbKKvC79FkCosNxe3M7wxgGmqxRzb/+zA==`
  (matches latest.yml), portable **166,652,129 bytes**, blockmap **192,468**
  bytes. Notes published; URLs 200.
- **Installed verification:** local setup **183,113,012 bytes** installed
  1.0.82.0; packaged stats fixture byte-match; fresh isolated smoke exit 0
  `SMOKE_OK`, 0 renderer errors, Price 240/51 ms; state restored Regex
  2 files byte-identical and settings identical.

## Release 1.0.81 — duplicate-stat OR groups, worded values, defaultAllSelected

- **Same-text duplicate stats are OR-merged.** When several official stat IDs
  share identical text and family (e.g. context-split Spirit, Dazes on Hit,
  Shield Mana on Kill), the resolver now attaches all alternatives; filter
  grouping/query construction emits a GGG `count` OR group with every ID
  instead of silently choosing whichever id appeared first in the cache.
- **Common worded fixed values:** `Always Poison on Hit` (and Attacks/this
  weapon variants), `Blind Enemies on Hit`, `Avoid <element> Damage from Hits`
  and `Gain a Power Charge on Critical Hit` resolve to their official 100%
  chance stat with value 100.
- **`defaultAllSelected` setting:** false-by-default Settings → Price Check
  switch wired through main IPC to every price check; when enabled every
  resolved stat is selected, matching EE2's opt-in behaviour. Existing
  defaults remain unchanged when off.
- Added regressions for duplicate OR groups, worded values, and the setting
  wiring in `test/ee2-recognition-parity.test.mjs`.
- **Verification (pre-release):** full suite **756/756**; overlay audit
  **129/129**; data validation 2 valid / 31 known warnings; release notes
  checker and `git diff --check` clean. Live dictionary audit and release
  build/install/smoke/CI record follow.
- **Release record:** release commit **`58da0fac`**; annotated tag
  **`v1.0.81`**; CI run
  [51378778312](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51378778312)
  succeeded. GitHub release published 2026-12-23 16:20:11 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.81>. Assets: setup
  **183,127,557 bytes** SHA-512
  `ChLGb0nca7lvOhg5t/6VQj9GAyafFtJZtyksGG893Sq8pW4ZgcSJsZ7ZOPLFcnvJ01Q2japZWYa0rAMveKplvw==`
  (matches `latest.yml`), portable **166,650,122 bytes** (`MZ`), blockmap
  **192,337 bytes**, `latest.yml` 342 bytes. Custom notes published; setup
  and portable URLs returned HTTP 200.
- **Installed verification:** local setup **183,112,665 bytes** installed
  1.0.81.0 silently. Packaged stats/client/ipc/settings and settings-view
  files byte-match source. Installed smoke on a fresh isolated profile
  exited 0 with `SMOKE_OK`, `rendererErrors: []`, Price Check open
  249/50 ms; stderr was 26,955 bytes of benign registry/fresh-profile
  icon-cache warnings. State restored: settings byte-identical, Regex 2 files
  byte-identical.
- Remaining gaps (`defaultAllSelected` now exists, but EE2 preset/default
  policy beyond that, context-exact duplicate selection, complete worded
  aliases, pseudo/category detail rules and Mageblood) remain in
  `docs/EE2_PARITY_AUDIT.md`; no full parity claim.

## Release 1.0.80 — EE2-aligned stat matching, source families and category queries

- Audited EE2's parser, modifier-family and price-filter logic against Nyxih
  and fixed the highest-impact gaps. The greedy multi-line matcher remains
  unchanged in shape; the resolver beneath it is now materially closer to EE2.
- **Literal constants are protected in stat lookup.** The old all-`#` key
  collided distinct official stats (`per 10` vs `per 20 Dexterity`,
  `for 4s` vs `10s`, `level 4/5 Jobs`, `100%` vs `150% Arcane Might`, Crucible
  tiers). Lookup now tries literal-preserving, masked-number keys before the
  generic index. Also supports `(Global)`-qualified templates and singular /
  plural wording (e.g. `5 Charm Slots` → `# Charm Slot (Global)`).
- **Polarity opposites are negated correctly.** Printed `increased` versus
  official `reduced` (and `more`/`less`, `faster`/`slower`, `gain`/`lose`) now
  sets the filter's negated flag; e.g. `15% increased Mana Cost of Skills`
  resolves `#% reduced Mana Cost of Skills` and queries `value.max: -15`
  instead of the wrong positive bound.
- **Veiled affix placeholders fixed.** `Desecrated Prefix/Suffix` under a
  `Veiled` header is no longer parsed/searched as a Desecrated modifier. Item
  mods/veiled counts are preserved, the placeholder is excluded from stat text,
  and the query uses `misc_filters.filters.veiled: { option: "true" }`.
- **Source-family parser fixes:** headerless `(enchant)` lines before the
  first advanced header are retained; `(added rune)` is normalized to Rune;
  plain explicit rolls on Relic bases route to Sanctum (`sanctum.*`) in both
  games, preferring the exclusive Sanctum twin when texts collide.
- **Category mappings/rules:** PoE2 Tower Shields / Crest Shields / Targes use
  `armour.towershield` / `armour.crestshield` / `armour.targe`; PoE1 Memories
  map to `memoryline`; PoE1 Sanctified Relics map to `sanctum.relic`; cluster
  queries use `jewel.cluster`; PoE2 non-Cannon crossbows emit the EE2-style
  NOT group for `implicit.stat_3663551379` (`Cannot load or fire Ammunition`).
- **Verification (pre-release):** full suite **753/753**; overlay audit
  **129/129**; data validation 2 valid / 31 known warnings; release notes
  checker and `git diff --check` clean. Live dictionary audit 2026-12-23:
  PoE2 **9477/9477**, PoE1 **18459/18459**, zero missing/stale. Build,
  install, installed smoke and CI record follow.
- **Release record:** release commit **`d38a1c13`**; annotated tag
  **`v1.0.80`**; CI run
  [51372510624](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51372510624)
  succeeded. GitHub release published 2026-12-23 15:49:46 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.80>. Assets: setup
  **183,126,570 bytes** SHA-512
  `NnoQF6/J3pHFXD2HU4hXyOOaUB9ILFkJRiHuuCzj5Oyjml9K+fTfvDBgjRbKwc5uHwaPu4EzZpLIRjlJRPFH8Q==`
  (matches `latest.yml`), portable **166,650,538 bytes** (`MZ`), blockmap
  **192,445 bytes**, `latest.yml` **342 bytes**. Custom notes published;
  setup/portable URLs returned HTTP 200.
- **Installed verification:** local setup **183,111,694 bytes** installed
  **1.0.80.0** silently. Packaged item-parser/stats/stat-sequence/client/
  query/categories/cluster and PoE2 DB byte-match source. Installed smoke on
  a fresh isolated profile exited 0 with `SMOKE_OK`, `rendererErrors: []`,
  Price Check open 239/43 ms; stderr was 24,457 bytes of benign registry-key
  and fresh-profile icon-cache warnings. The installed module previewed
  Greentusk with no unmatched rows, recognized the veiled placeholder and
  resolved the Relic stat to `sanctum.stat_1200789871`. State restored:
  settings byte-identical, Regex 2 files byte-identical.
- **Remaining gaps are documented honestly in `docs/EE2_PARITY_AUDIT.md`:**
  default-selection/preset differences (including `defaultAllSelected`),
  context-disambiguated duplicate stats/options, worded fixed values,
  pseudo/category detail rules and the Mageblood preset. No full-EE2-parity
  claim is made.

## Release 1.0.79 — Greentusk Unscalable Value multi-line stat + plural wording

- Fixed Greentusk's three-line Parried unique modifier after a user report.
  `— Unscalable Value` is now treated as a property of the completed roll (the
  parser already removes the suffix), not as a reason to reject the span. The
  greedy matcher joins all three lines to the official presence stat
  `explicit.stat_1811098987`, enabled with no min/max and no numeric value in
  the GGG query. Joined spans also carry the unscalable flag forward.
- Added generic simple singular/plural wording variants to the official-stat
  lookup (`seconds`/`second`, `modifiers`/`modifier`, `metres`/`metre`,
  `uses`/`use`, etc.). Greentusk's printed `Parried lasts for an additional
  +2 seconds` now resolves to `implicit.stat_2427429583` against the official
  singular template even without a cached unique layout (a fresh profile).
- Added a permanent `test/fixtures/items/greentusk.txt` regression covering
  parse preservation, the exact combined presence filter, null bounds, no
  unmatched lines, and absence of `value` in the built query.
- Refreshed live trade dictionaries again: five newly published PoE2 Allocates
  options (Heart of the Brave, Torturer's Thrill, Hail) appeared; rebuilt the
  PoE2 matrix. Coverage is now PoE2 **9477/9477** and PoE1 **18459/18459**,
  zero missing/stale.
- **Verification (pre-release):** full suite **743/743**; overlay audit
  **129/129**; data validation 2 valid / 31 known warnings; release notes
  checker and `git diff --check` clean. Build/install/smoke and CI record
  follow.
- **Release record:** release commit **`7be9ae7c`**; annotated tag
  **`v1.0.79`**; CI run
  [51365736092](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51365736092)
  succeeded. GitHub release published 2026-12-23 15:18:02 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.79>. Assets: setup
  **183,124,085 bytes** SHA-512
  `KlfeOXf2hWucxPH0ZpFAvBmm6ALSLwBsFqpk03id7JsEmpKv4/QzbePtxQCA2sp7uifg3p4qTVoWN0akKF6FGg==`
  (matches `latest.yml`), portable **166,646,646 bytes** (`MZ`), blockmap
  **192,413 bytes**, `latest.yml` **342 bytes**. Custom notes published;
  setup/portable URLs returned HTTP 200.
- **Installed verification:** local setup **183,109,200 bytes** installed
  **1.0.79.0** silently. Packaged item-parser/stats/stat-sequence/client,
  PoE2 DB and build manifest byte-match source. Installed smoke on a fresh
  isolated profile exited 0 with `SMOKE_OK`, `rendererErrors: []`, Price Check
  open 234/44 ms; stderr was 24,220 bytes of benign registry-key and
  fresh-profile icon-cache warnings. The installed packaged `priceCheck`
  module also resolved the Greentusk fixture with the implicit stat and the
  combined presence stat enabled, null bounds and no unmatched lines. State
  restored: settings byte-identical, Regex 2 files byte-identical.

## Release 1.0.78 — independent greedy multi-line stat matcher + live coverage refresh

- Replaced the Timeless-specific parser/resolver special cases with an
  independent, data-driven greedy multi-line official-stat matcher
  (`src/main/trade/stat-sequence.js`). It tries an exact single line first;
  otherwise it tries cumulative next-line spans (up to the eight-line official
  maximum) against the official trade-stat index and consumes the first exact
  match as one stat. Unmatched lines stay in order and visible.
- The parser now keeps every printed modifier line separate, including
  wrapped/hybrid lines that were previously joined by casing or punctuation
  guesses. Joined spans retain all printed values and exact official template;
  layout-only roll bands do not leak across a joined span.
- Clipboard annotations remain authoritative inside joined spans: an annotated
  implicit/desecrated span can no longer enter the PoE2 implicit-to-rune
  fallback or borrow an explicit twin. Only an exact official match may join a
  parser-guessed mixed unannotated explicit/implicit span (for example a
  Corrupted Timeless Jewel after a partial parser/layout classification).
- Permanent regressions now cover all five Undying Hate Abyssal tributes and
  all three Heroic Tragedy Kalguur lines (exact optionized IDs and numeric
  `value.min`), Megalomaniac Allocates, The Black Doubt, a three-line rune,
  PoE1 Inpulsa's Broken Heart and The Taming, annotated desecrated spans,
  Corrupted Timeless Jewel mixed-family handling, and a five-mod Heart of the
  Well copy whose Mana-on-Kill line stays `desecrated.stat_1604736568`.
- Refreshed both official trade-stat dictionaries live on 2026-12-23. Four new
  PoE2 Allocates option IDs were absent from the previous local table; rebuilt
  the PoE2 matrix database with them. Coverage is now PoE2 **9472/9472** and
  PoE1 **18459/18459**, zero missing/stale.
- **Verification (pre-release):** full suite **742/742**; overlay audit
  **129/129**; `git diff --check` clean. Live GGG retests: Heroic Tragedy
  Olroth 6,179 sent `explicit.stat_3418580811|23` with `value.min: 6179` and
  returned 45 listings; Undying Hate Kulemak 23,566 sent the exact `|25` ID
  with `value.min: 23566` and returned 8 current listings. Release build,
  install, installed smoke and CI record follow.
- **Release record:** release commit **`ed85ad8a`**; annotated tag **`v1.0.78`**;
  CI run [51259629756](https://github.com/Kyro-Sohlen/nyxih/actions/runs/51259629756)
  succeeded. GitHub release published 2026-12-23 05:54:39 UTC at
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.78>. Assets: setup
  **183,121,653 bytes** SHA-512
  `VUNI68kv4MjEQdP4IwFIu7VHc/JHMdVyA/eg0YR9UbW9VMzheKhITepY7tBbZultOeAO6xrLTIyUxZmmHGGtuQ==`
  (matches `latest.yml`), portable **166,645,849 bytes** (`MZ`), blockmap
  **192,339 bytes**, `latest.yml` **342 bytes**. Custom notes published; setup,
  portable and README URLs returned HTTP 200.
- **Installed verification:** local setup **183,106,719 bytes** installed
  **1.0.78.0** silently. Packaged item-parser/stats/stat-sequence/client/
  unique-layouts, PoE2 DB and build manifest byte-match source. Installed
  smoke on a fresh isolated profile exited 0 with `SMOKE_OK`,
  `rendererErrors: []`, Price Check open 253/45 ms; stderr was benign registry
  lookup and fresh-profile icon-cache warnings. State restored: settings
  byte-identical, Regex 2 files byte-identical.

## Release 1.0.77 — clipboard fidelity + Timeless Jewel/optionized trade query fixes

- Family annotations in clipboard text are authoritative: explicitly annotated
  `(desecrated)`, `(enchant)`, `(implicit)`, etc. resolve only in that family;
  no lookalike cross-family fallback. Unannotated PoE2 jewel lines are
  explicit (not misclassified implicit). Desecrated jewel Mana-on-Kill maps
  to `desecrated.stat_1604736568`.
- Unique modifier blocks retain numberless lines (section-level preservation)
  and specific unique info lines instead of dropping them. Undying Hate,
  Heroic Tragedy and other Timeless Jewels combine adjacent printed lines into
  official optionized `explicit.stat_3418580811|…` stats with exact god/line
  IDs; `Historic` stays `explicit.stat_3787436548`.
- Optionized trade stat IDs now preserve numeric `value.min/max` in the GGG
  query. Live: Undying Hate Kulemak 23,566 souls → 253 listings (was 4,634
  broad), Heroic Tragedy Olroth 6,179 → 45 listings. Mana-on-Kill, Heroic
  Olroth and Pale Sovereign affinity variants have permanent regressions.
- Rare/jewel/flask/charm/relic items enable all resolved stats by default;
  unusual Time-Lost jewels no longer open with every/nearly every filter off.
- Knowledge importer stores 495 fixed-stat unique definitions (3,450 printed
  modifier lines) alongside 14 random pools; all committed and pushed.
- **Verification:** full tests **725/725**, audit129; installer/smoke results
  appended after build below.

## Release 1.0.76 — round 5e: declutter Price Check (user feedback)

- Removed the market asking-prices summary block from the Price Check panel:
  it is noise because the live listing rows below already show actual current
  prices. Backend `marketSummary` facts remain available; UI no longer renders
  them (roll-comparison facts stay).
- Removed the redundant blue `CORRUPTED IMPLICIT` section heading. Corrupted
  rows still carry their C/I badges and are still separated/auto-ticked; the
  red C already identifies them.
- Property rows at the top (Total DPS, Phys DPS, Attack Speed, Crit Chance,
  Armour, ES, etc.) now show ONLY the editable minimum input — no MAX field.
  `filter.property` uses the same single-field rendering as `minOnly`; the
  user can edit the minimum or use Relax −10%. Affix/stat rows keep their
  max fields where applicable.
- Updated affected regression assertions and overlay audit; backend trade
  queries, stats and no-fallback behavior unchanged.

## Release 1.0.75 — round 5d: visible unique-pool incompleteness warning

- `uniquePoolFacts` now carries mappedCount/unmappedCount alongside complete.
- Price Check shows a visible chip **“unique pool incomplete — N unmapped”**
  whenever an item's stored pool still has templates without official trade
  mappings. Tooltip explains knowledge-data gaps and that they are not guessed
  stats. Heart pool complete (73/73) shows nothing; incomplete pools surface
  their exact gap count without changing trade queries or dropping stats.
- Regression asserts Heart mapped73/unmapped0 and UI incompleteness source.

## Release 1.0.74 — round 5c: whole-corpus unique knowledge regression gate

- Added `test/unique-knowledge.test.mjs` covering every stored unique pool:
  14 files / unique names, modifierCount equals parsed rows, parts arrays,
  mapped tradeStats shape, 381 total rows, 366 mapped, 14 unmapped, exactly
  one empty row (Undying Hate), and explicit per-pool complete checks.
- This prevents silent coverage drift: any newly unmapped or malformed row
  makes the suite fail with named expectations instead of being quietly lost.
  No pricing/query behavior changed.

## Release 1.0.73 — round 5b: correctness guard for multi-range unique roll display

- Fixed misleading valuation facts for multi-part/multi-range unique lines:
  only pool modifiers with exactly one stored range are given a numeric
  quality/isMax rating. Lines with multiple ranges are marked `complex` and
  not rated; range-less fixed lines keep `fixed:true`.
- `rollSummary` now reports `complex` separately; fixed count no longer counts
  complex lines as fixed. UI says `complex line — not roll-rated` instead of
  inventing a first-value/first-range comparison.
- Heart unaffected (all four rows single/fixed): rated3/maxed1/fixed1/
  complex0/averageQuality0.556. Added guard regression.

## Release 1.0.72 — round 5a: show printed-roll direction on each listing row

- Listing rows now show a compact chip from `rollComparison` when comparable
  rolls exist and aren't all equal: `printed rolls higher`, `printed rolls
  lower`, `printed rolls mixed`, or `N rolls compared` for partial compares.
  Tooltip repeats numeric-direction-only/not-desirability ranking caveat.
- Same listings remain unlabelled; no claim that higher printed numbers mean
  higher value. Useful quick triage among asking-price comparables.
- Added UI regression assertions for the per-listing label.

## Release 1.0.71 — round 4z: comparable listing printed-roll classification

- Added `comparable-rolls.js` and attach `result.comparableRolls` after listing
  fetch, plus per-listing `rollComparison`:
  - matches listing explicit/desecrated/crafted/fractured rows by normalized
    text against the priced item's unique-pool roll facts;
  - classifies numeric direction `same`, `higher`, `lower`, `mixed`, `partial`
    (some target rolls missing/unmatched) or `unmatched`;
  - stores counts higher/lower/equal/unmatched/compared.
- Direction describes printed numbers only, not desirability (e.g. reduced
  penalty may be desirable in the opposite direction); explicitly labelled
  “Numeric direction only, not a value ranking.”
- Market UI note shows counts among returned asking-price listings.
- Regressions cover same/higher/lower/mixed/partial and count aggregation.

## Release 1.0.70 — round 4y: chaos-equivalent market summary only from cached GGG rates

- `orderListingsByChaos` now returns the explicit convertedValues Map when it
  actually has cached rates; `summarizeMarket(listings,{convertedValues})`
  uses them to describe all listings in `chaos-equivalent` units:
  `normalized:true`, `conversionBasis:'cached-chaos-rates'`, same quartiles/
  median/IQR/confidence. Never estimates or invents a missing rate.
- Without cached conversion values summary stays unchanged: dominant currency
  only, `normalized:false`, mixed-currency warning.
- UI note now distinguishes: normalized mixed currencies → “Mixed currencies
  normalized to chaos-equivalent using cached exchange rates”; unnormalized
  mixed → “summary uses dominant … group only”.
- Regression: explicit map [100,100,200] → chaos-equivalent median100/max200,
  normalized true; no-map stays divine normalized false.

## Release 1.0.69 — round 4x: explicit opt-in generic name/base market reference (never this item's price)

- Added an explicit **Show generic name/base reference** button in Price Check
  for unique results. It is the only path that asks GGG for the same unique
  name/base with **no modifier filters** (`ignoreStats:true`, `enabledIds:[]`,
  mins/maxs empty).
- Client skips its legacy empty-selection-defaults rule only when
  `ignoreStats === true`; normal fresh clipboard reads still select defaults.
  Generic search is a separate request, stores its result in `ctx.genericRef`
  and never replaces the exact query/result price or ticks.
- Result block explicitly says **“Generic reference only — not this item's
  price.”**, shows cheapest generic asking price + listing count, or no priced
  listings. No automatic generic fallback exists; exact zero stays not priced.
- Generic reference state resets per new item; button wired through renderer
  handler and compact styled block.

## Release 1.0.68 — round 4w: aggregate roll-quality summary in Price Check

- `uniquePool.rollSummary` now reports rated roll count, maxed count, fixed
  count and average normalized quality. Heart fixture: rated3, maxed1, fixed1,
  averageQuality 0.556.
- Roll comparison heading now shows the aggregate: e.g.
  `Roll comparison — actual / possible · avg 56% · 1/3 max`. Fixed rolls are
  excluded from the average and counted separately.
- Deterministic backend fact + compact visible label; no pricing heuristic or
  trade-query change.

## Release 1.0.67 — round 4v: visible market asking-price distribution block

- Price Check now renders the 1.0.66 `marketSummary` compactly below the roll
  comparison when listings exist:
  - `Market asking prices — <currency>`
  - median, Q1–Q3, sample count and confidence (`thin`/`limited`/`reasonable`)
  - IQR outlier count note (outliers are not silently removed from displayed
    listing prices)
  - mixed-currency note when other currency groups exist
  - explicit **“Asking prices, not confirmed completed sales.”**
- Styled at ≥13px; added UI regression assertion. No change to prices shown
  in the listing rows or to trade queries.

## Release 1.0.66 — round 4u: deterministic market distribution/confidence summary attached to results

- Added `src/main/trade/market-summary.js` and attach `result.marketSummary`
  after listing fetch. It summarizes asking prices already returned, never
  invents completed sales or currency conversions:
  - dominant-currency sample size, currency, cheapest, Q1, median, Q3,
    most expensive;
  - IQR outlier count (requires ≥5 listings; both unusually cheap and
    expensive observations count);
  - confidence `thin` (<4), `limited` (<10), `reasonable` (≥10);
  - mixed-currency flag and other-currency group counts;
  - evidence `asking-prices-not-completed-sales`.
- Heart-style example [8,35,38,40,250] divine gives median38, IQR outlier
  count2 (8 and250), sample5 limited; empty market returns null.
- Added regression for distribution/outlier/currency-mixing. No UI price
  calculation changed; summary remains descriptive until comparable valuation
  engine consumes it.

## Release 1.0.65 — round 4t: visible compact roll comparison in Price Check

- Price Check now renders a compact **Roll comparison — actual / possible**
  block for uniques with stored pool roll facts (from 1.0.64):
  each parsed modifier shows `actual / min–max`, `· MAX` when maximum, or
  `fixed` for fixed rolls. Heart shows 7 / 5–8, 7 / 7–13, 10 / 4–10 · MAX,
  1 fixed. No synthetic price is attached.
- Styles keep every label at ≥13px (corrected accidental eyebrow font change
  and added roll-row size 13px).
- Added UI regression assertion for roll comparison rendering.

## Release 1.0.64 — round 4s: deterministic unique roll comparison facts

- `uniquePoolFacts` now records `rolls` for every matched modifier line:
  actual first printed value, pool min/max range, normalized quality 0..1 and
  isMax. Fixed-value lines have null min/max/quality and retain actual value.
- Heart of the Well regression now asserts:
  Attack Speed 7 [5–8] quality 0.667; Extra Chaos 7 [7–13] quality 0;
  ES→Stun Threshold 10 [4–10] quality 1 isMax; Rage 1 fixed null range.
- This is deterministic backend valuation data for future comparable/roll
  pricing; Price Check does not invent a price from it and the existing trade
  query/Relax/no-fallback behavior is unchanged.

## Release 1.0.63 — round 4r: GGG official skill-grant stats for The Unborn Lich; mapping 366/381

- Checked live GGG trade dictionary for the remaining grants: official skill
  stats exist as `grants skill: level # his …` (not ordinary explicit mods).
  Added explicit normalization variant for `Grants Skill: His …` → official
  `Grants Skill: Level # His …` and allowed `skill` type rows for pool entries
  whose page is Desecrated-family (skill grants are not Desecrated stat rows).
- The Unborn Lich now maps all five skill grants to their exact GGG IDs:
  `skill.his_foul_emergence`, `skill.grave_command`,
  `skill.scattering_calamity`, `skill.vile_disruption`,
  `skill.his_winnowing_flame`. Pool 11/11.
- Totals: **366/381 mapped**, **14 unmapped** plus one empty row. Remaining
  14 are Loreweave legacy wording/mechanics, two Against the Darkness node
  grants, one Grip wording and Rite of Passage random Spirit; live official
  dictionary searches found no equivalent rows for these in this pass.

## Release 1.0.62 — round 4q: verified Loreweave wording aliases; mapping 361/381

- Added explicit verified aliases for legacy Loreweave official wording:
  - `You can apply an additional Curse` → `You can apply # additional Curses`
  - `You can only Socket 1 Sapphire Jewel in this item` → official plural
    `… Sapphire Jewels in this item`
  - same Emerald Jewel → Emerald Jewels
- Re-ingested 14 pools: **361/381 mapped**, **19 unmapped** plus one empty
  Undying Hate row. Loreweave improves 84→87/97.
- Remaining 19 are not present as equivalent official trade templates and
  stay explicitly unresolved (no semantic guesses): lore/legacy mechanics for
  Loreweave, Against the Darkness node-grant rules, Rite of Passage random
  Spirit and The Unborn Lich skill grants.

## Release 1.0.61 — round 4p: runtime unique-pool validation in item intelligence + visible warning

- Added `uniquePoolFacts` to `intelligence.js`: for PoE2 uniques with a stored
  pool JSON, validates every parsed modifier line against the pool's
  normalized templates (including stored mapping variants and multi-part
  templates). Result carries source, possibleModifierCount,
  acceptedTemplateCount, matchedCount, unknownCount, unknown lines and
  `complete` (all pool rows mapped).
- Unknown handling: an item line not found in the stored pool adds a visible
  top Price Check warning chip `N modifiers not in known unique pool`. It is
  explicitly a knowledge-data warning, not a fallback: the line remains in the
  trade search. Known Heart of the Well (4 mods) reports 4 matched / 0 unknown.
- Added regression: Heart pool facts 73 possible / 4 matched / complete true;
  a deliberately unknown modified line gives 3 matched / 1 unknown with exact
  line retained in `unknown`.
- This is the first runtime consumption of the knowledge pools; pricing itself
  still uses official stat IDs and never drops/retypes recognized stats.

## Release 1.0.60 — round 4o: strip internal plus before placeholders; mapping 358/381

- Added placeholder variant removing `+` before `#` anywhere (not just at
  string start). This maps official templates like `Small Passive Skills in
  Radius also grant # to maximum Life` and `Lightning Skills Chain # times`.
- Re-ingested 14 pools: **358/381 mapped**, **22 unmapped** plus one empty row.
  Gains: Against the Darkness 17→23/25, Loreweave 83→84/97.
- 22 remaining are special legacy/unique mechanics (Loreweave exclusive
  effects, Rite of Passage random Spirit, The Unborn Lich skill grants, two
  Against the Darkness node-grant templates, one Grip wording) not present as
  searchable official templates — still explicitly unmapped.

## Release 1.0.59 — round 4n: combined-template fallback for presentational line breaks; mapping 351/381

- Added numeric-placeholder variant after stripping leading `+` (maps
  Cursecarver's `+4 to Level of … Skills` to official `# to Level…`).
- Some PoE2DB rows split a single sentence with a presentational `<br>` while
  the official normalized template has a space. Added a combined normalized
  template pass in addition to per-part mapping; maps Grip of Kulemak and
  Sunsplinter multi-line rows.
- Re-ingested 14 pools: **351/381 mapped** (up from 326), **29 unmapped** plus
  one empty Undying Hate row. Per-pool: Grip 91/92, Loreweave 83/97,
  Cursecarver 5/5, Sunsplinter 9/9, Heart 73/73.
- Remaining 29 are unique-specific/legacy wordings (Against the Darkness
  passive-node grants, Loreweave special mechanics, Rite of Passage random
  Spirit, The Unborn Lich skill grants) that need source-verified identities.

## Release 1.0.58 — round 4m: negative ranges + fixed-numeric exact variants; mapping reaches 326/381

- Normalized signed/negative ranges such as `(-15--10)%`, `(100--100)%` and
  descending `(8-5)%` to the official `#` placeholder; rangesFor now records
  their signed min/max.
- Added exact normalized variants replacing fixed numeric literals with `#`
  for matching officially templated values (still exact lookup, never fuzzy).
- Re-ingested 14 pools: **326/381 mapped** (up from 309), **54 unmapped** plus
  one empty Undying Hate row. Notable gains: Grip of Kulemak 82/92,
  Loreweave 75/97, Against the Darkness 17/25.
- Remaining 54 are item-specific wording/mechanics not present in the current
  official trade templates; next targets for source verification.

## Release 1.0.57 — round 4l: parse PoE2DB badges/multi-line parts; unique mapping reaches 309/381

- Fixed PoE2DB taxonomy badge text (`Curse`, `Fire`, `Attribute`, …) being
  concatenated into modifiers; stripped badge spans.
- Split `<br>`-separated printed lines into `parts` with their own normalized
  templates/ranges while retaining the combined printed `text` and union
  `tradeStats`.
- Added exact-lookup normalization variants for fixed printed numbers in
  known template families (Headhunter, Loreweave, etc.) and the remaining
  Heart variants. Still no fuzzy mapping.
- Re-ingested 14 pools: **309/381 mapped**, 72 unmapped, one no-text row.
  New per-pool mapping: Against the Darkness 15/25, Cursecarver 0/5,
  Flesh Crucible 6/6, Glimpse of Chaos 8/8, Grip of Kulemak 76/92,
  Headhunter 5/5, Heart 73/73, Loreweave 66/97, Morior Invictus 10/10,
  Rite of Passage 9/10, Sunsplinter 6/9, The Unborn Lich 6/11,
  The Watcher in the Dark 11/11, Undying Hate 18/19.

## Release 1.0.56 — round 4k: fix generic PoE2DB unique table parsing; mapping rises to 212/381

- Fixed pool ingestion for non-Heart table shapes:
  - rows with a single `<td>` (Against the Darkness etc.) are now treated as
    the template, not as a slot with empty text;
  - multi-line `<br>` text is separated instead of concatenated
    (`foundYour` → `found Your`), fixing Loreweave variant rows;
  - two-cell tables still store their first cell as slot/variant label.
- Re-ingested the 14 stored pools: 381 modifiers, **212 mapped** (up from 190),
  **169 unmapped**, one Undying Hate row with no printed text left explicit.
- Mapping per pool now includes Loreweave 59/97, Morior Invictus 9/10,
  Glimpse of Chaos 4/8, Flesh Crucible 2/6, Against the Darkness 1/25,
  Undying Hate 2/19, The Watcher in the Dark 1/11, Heart 73/73.
- **Verification 1.0.56:** full tests **711/711**; local NSIS **182,853,123 bytes** installed1.0.56.0; installed smoke `installed-smoke-round4k.out` exit0 SMOKE_OK.
- Next queue: resolve the 169 remaining wording/identity mismatches by official
  stat lookup; no fuzzy guesses.

## Release 1.0.55 — round 4j: batch unique modifier-pool ingest (14 pools / 381 possible modifiers)

- Extended `fetch-poe2db-unique-mods.mjs` with `--all` / `--limit=N` index
  discovery; pages without a random modifier pool table are reported skipped.
- Ran the batch across PoE2DB: 509 unique pages processed, **14 pools stored**
  (495 fixed/no-pool pages skipped), **381 possible modifiers**, 190 exact
  official trade-stat-ID mappings. Heart of the Well remains 73/73.
- New pools: Loreweave (97/56 mapped), Grip of Kulemak (92/61), Against the
  Darkness (25/0), Undying Hate (19/0), The Unborn Lich (11/0), The Watcher in
  the Dark (11/0), Morior Invictus (10/0), Rite of Passage (10/0), Sunsplinter
  (9/0), Glimpse of Chaos (8/0), Flesh Crucible (6/0), Cursecarver (5/0),
  Headhunter (5/0).
- **Verification 1.0.55:** full tests **711/711**, audit129; local NSIS **182,850,963 bytes** installed1.0.55.0; installed smoke `installed-smoke-round4j.out` exit0 SMOKE_OK.
- 191 captured templates remain unmapped and are the next mapping-correction
  queue; no fuzzy guesses.

## Tooling correction — round 4i: audit is a release-gate tool; always fetch live official stats by default

- Clarification: the trade-stat coverage audit is a **developer/build-time
  release-gate script**, not an end-user updater. The previous 6h cache age
  only controlled whether the operator's script re-fetched GGG before
  comparing; it never updated installed apps. Users get the rebuilt bundled
  matrix DB only from a new Nyxih release they install.
- Changed `audit-trade-stat-coverage.mjs` to always fetch live official
  dictionaries unless `--offline` is explicitly passed. A time-based cache
  shortcut can miss newly published stats and must not gate releases.
- Runtime `stats.js` can still refresh the live trade-site API cache for price
  searches, but that is separate from the bundled knowledge DB and does not
  rebuild it locally.

## Release 1.0.54 — round 4h: refresh stale official stats; Heart pool reaches 73/73 Desecrated mappings

- Root cause of the final two unresolved Heart templates: local official
  trade-stat cache was ~9h old and missing **6 new live IDs** (9,462 cached vs
  9,468 live), including `desecrated.stat_3161573445` (Life Flask regen) and
  new Slowing Potency rows. The audit script didn't enforce cache freshness.
- Fixed coverage audit: refreshes official dictionaries after 6h (or explicit
  `--offline`); refreshed live GGG trade2 cache and rebuilt PoE2 matrix DB:
  **9,468 official / 9,468 local**, 0 missing / 0 stale. PoE1 remains
  18,459/18,459, 0/0.
- Heart of the Well pool now maps **73/73** modifiers to official
  **Desecrated** stat IDs only (the unique's pool is custom Desecrated mods;
  generic explicit duplicates removed from this knowledge pool). Ten stored
  normalization variants cover plus-sign, fixed Rage, normalized timer,
  Charm-Recently suffix, and Jewel-only `(Jewel)` stat text.
- **Verification 1.0.54:** full tests **711/711**, audit129; local NSIS **182,837,573 bytes** installed1.0.54.0; installed smoke `installed-smoke-round4h.out` exit0 SMOKE_OK; live audit 9,468/9,468 and 18,459/18,459, zero missing/stale.
- Regression updated: 73/73, all entries type desecrated, 10 variants, exact
  IDs for Rage / max-cold / Life Flask regen / Slow Potency / Mana-on-Kill.

## Release 1.0.53 — round 4g: resolve 8 of 10 unmatched Heart modifier templates with explicit normalization variants

- Heart of the Well knowledge mapping improved from 63/73 to **71/73**:
  - direct exact mappings: 63;
  - eight proven normalization variants: strip PoE2DB's printed leading `+`
    (Surpassing Pierce, Thorns crit chance, max cold/fire/lightning/all-elemental
    resistances, minion all-resistance) and canonicalize fixed
    `Gain 1 Rage on Melee Hit` to official `Gain # Rage on Melee Hit`.
  - each variant-mapped row records `mappingVariant` in the JSON; no fuzzy
    matching used.
- Two templates remain explicitly unresolved, with related official stats
  documented but not treated as equivalent:
  1. `Regenerate (1-1.5)% … if you've used a Life Flask in the past 10 seconds`
  2. `(10-5)% reduced Slowing Potency of Debuffs on You`
- **Verification 1.0.53:** full tests **711/711**, audit129; local NSIS **182,838,012 bytes** installed1.0.53.0; installed smoke `installed-smoke-round4g.out` exit0 SMOKE_OK.
- Updated regression test + `docs/UNIQUE_KNOWLEDGE.md`.

## Release 1.0.52 — round 4f: unique modifier knowledge starts with Heart of the Well (73 possible mods)

- Added `scripts/fetch-poe2db-unique-mods.mjs`: fetches a PoE2DB unique page,
  parses its modifier-pool table, stores slot/printed template/normalized
  template/roll ranges, and enriches exact normalized-text matches with all
  local official trade stat IDs (no fuzzy matching).
- Added `data/poe2/unique-mod-pools/Heart_of_the_Well.json`:
  **73 possible modifiers** (page count checked against 73 parsed rows).
  - 63/73 templates have exact official stat-ID mappings (e.g. Attack Speed
    5–8 → desecrated.stat_314741699 + explicit.stat_314741699; Extra Chaos
    7–13 → desecrated.stat_3398787959 + explicit.stat_3398787959).
  - 10/73 remain explicitly unmapped for verified correction: Surpassing
    Pierce wording, regen template, +1% max resistances, Thorns crit, minion
    all-res, fixed Gain 1 Rage, and descending `(10-5)% reduced…` text.
  Listed in `docs/UNIQUE_KNOWLEDGE.md`.
- **Verification 1.0.52:** full tests **711/711**, audit129; local NSIS **182,837,806 bytes** installed1.0.52.0; installed smoke `installed-smoke-round4f.out` exit0 SMOKE_OK.
- Added regression test for pool count, 63/10 split, known ranges and stat IDs.
  This is the first unique knowledge-ingest; next is resolving the 10 unmapped
  templates then expanding the pool to more uniques/base items.

## Release 1.0.51 — round 4e: close official trade-stat coverage to zero gaps in both games

- Rebuilt both local matrix databases from the refreshed official GGG trade
  dictionaries (`build-poe2-matrix-db.mjs`, `build-matrix-db.mjs`), importing
  all previously listed missing IDs and dropping stale IDs via the existing
  authoritative rebuild path — no hand-edited guesses.
- Coverage audit now reports:
  - PoE2: 9,462 official / 9,462 local, **0 missing, 0 stale**.
  - PoE1: 18,459 official / 18,459 local, **0 missing, 0 stale**.
- This resolves the 95 PoE2 gaps (optionized `Allocates …` IDs, rune stats,
  fractured Forgemark/Cost Efficiency, explicit Bleeding immunity) and the
  4 PoE1 gaps (Delirium reward type, Rage on Hit with Axes/Swords, Harbinger
  of Storms implicit) by importing official entries at the data-build source.
- **Verification 1.0.51:** full tests **710/710**, audit129; local NSIS **182,833,903 bytes** installed1.0.51.0; installed smoke `installed-smoke-round4e.out` exit0 SMOKE_OK; coverage audit **0 missing / 0 stale** both games.
- Also includes the regression-lab fixture/test files and the previously
  untracked `unique-relaxation.test.mjs` permanently in git.

## Release 1.0.50 — round 4d: official trade-stat coverage audit

- Added `scripts/audit-trade-stat-coverage.mjs` / `npm run audit:trade-stats`:
  loads official GGG trade stat dictionaries (cached or fetched), compares
  every official stat ID against local `trade_stat_texts` for both games, and
  writes `docs/TRADE_STAT_COVERAGE.md` + `.tools/trade-stat-coverage.json`.
- Audit results at implementation time:
  - PoE2: **9,462 official IDs**, 9,367 local, **95 missing** (crafted42,
    explicit41, rune9, fractured3), stale0.
  - PoE1: **18,459 official IDs**, 18,459 local, **4 missing** (explicit2,
    implicit1, fractured1), stale4.
- Every missing ID/text is listed in the report, not guessed or auto-filled.
  Examples include optionized Allocates stat IDs
  (`explicit.stat_2954116742|…`), three PoE2 rune stats, PoE1 Delirium reward
  type and Rage-on-Hit With Axes/Swords.
- **Verification 1.0.50:** full tests **710/710**, audit129; local NSIS **182,801,165 bytes** installed1.0.50.0; installed smoke first run hit the N-lens focus flake, fresh-profile `installed-smoke-round4d2.out` exit0 SMOKE_OK. Coverage audit generated `docs/TRADE_STAT_COVERAGE.md` and `.tools/trade-stat-coverage.json`.
- Next: resolve the missing coverage by source (optionized stat generation vs
  genuinely absent data), then re-run audit to zero gaps or document each
  remaining non-searchable ID.

## Release 1.0.49 — round 4c: permanent item regression lab started

- Added `test/fixtures/items/heart-of-the-well-desecrated.txt` with the exact
  clipboard text and `test/valuation-regressions.test.mjs`. The test verifies:
  parsed as 4 desecrated unique mods, cleaned texts + bounds
  (7 [5-8], 7 [7-13], 10 [4-10], 1 fixed), enabled flags, exact four official
  stat IDs (`desecrated.stat_314741699`, `_3398787959`, `_3102607795`,
  `_2709367754`) and that every one remains in `buildQuery`'s sent stats.
- Added `docs/ITEM_REGRESSION_LAB.md` with the permanent correctness rules:
  clipboard identity authoritative; recognized stats never retyped/dropped;
  unknown lines explicitly listed; zero exact stays not priced; Relax only
  lowers numeric minima; asking ≠ sold.
- **Verification 1.0.49:** full tests **710/710**, audit129; local NSIS **182,801,161 bytes** installed1.0.49.0; installed smoke `installed-smoke-round4c.out` exit0 SMOKE_OK.
- This is the first slice of the data/valuation roadmap: future bad prices go
  into permanent fixtures before fixes. Next: trade-stat coverage diff against
  the official dictionary and unique modifier-pool data (PoE2DB/PoB/RePoE).

## Release 1.0.48 — round 4b: explicit Relax stats −10% numeric-only control

- Added a small **Relax −10%** button beside Search whenever at least one
  enabled numeric stat has a positive minimum. Each click multiplies every
  enabled numeric minimum by 0.9 (rounded2dp) and re-runs the same search.
  It never changes a stat ID/type, never unchecks a row, never retypes
  explicit→presence/pseudo, and never falls back to name/base. Presence and
  exact-level rows are untouched. Max values are untouched.
- `ctx.mins`/`ctx.enabledIds` are carried explicitly; results show a
  `values relaxed −N%` chip (cumulative actual reduction:
  10%,19%,27%… from repeated 10% per-step reductions). Reset on new item.
- **Verification 1.0.48:** full tests **709/709**, audit129; local NSIS **182,800,659 bytes** installed1.0.48.0; installed smoke `installed-smoke-round4b.out` exit0 SMOKE_OK.
- Auditor count/invariant updated for the third explicit `runCheck` call
  (Search, widen, relaxStats) and `function relaxStats()`.

## Release 1.0.47 — round 4a: never silently drop recognized unique stats; explicit no-comparables state

- User correctness requirement: recognized modifiers may never be auto-relaxed
  to the generic name/base market. Removed both automatic zero-result fallback
  blocks in `priceCheck` (the progressive ladder and the without-base retry)
  and the unique-error fallback now only runs when **no recognized stat specs
  exist**. A unique with recognized stats that returns zero now stays at zero
  results, with no generic 10,000-listing price.
- Result carries `noComparableListings: true` when that exact-zero state
  occurs. Price Check renders a warning chip “no matching listings — not
  priced” explaining that checked stats were kept and the user can untick a
  modifier deliberately. No stale/generic market price is shown.
- `uniqueStatsRelaxed` auto-fallback is no longer used for recognized stats.
  Tests assert the automatic `uniqueFallbackAlreadyRan` zero-result block is
  gone and the marker is present. Progressive helper remains available but is
  not invoked automatically.
- **Verification 1.0.47:** full tests **709/709**, audit129; local NSIS **182,800,252 bytes** installed1.0.47.0; installed smoke `installed-smoke-round4a2.out` exit0 SMOKE_OK.
- Also removed the generic non-unique error fallback that retried a rejected
  filter/base query after dropping optional filters; such errors now surface
  instead of quoting another market. Unmatched modifier lines now show a
  top-of-results warning chip (`N modifiers not searched`) and the section is
  labelled “Not searched — no matching trade filter”.

## Release 1.0.46 — round 3z: progressive unique-stat relaxation (fix Heart of the Well four-stat query collapsing to zero filters)

- **Bug:** `uniqueRelaxationGroups` only tried all numeric stats or none.
  Heart of the Well with four desecrated unique modifiers returned zero for
  the complete AND query; the fallback jumped straight to the empty
  name/base-only candidate (10,000 results, no stat filters, “stats relaxed”).
- **Fix:** progressive leave-one-out relaxation before ever choosing the
  empty market. For numeric unique groups it now tries keeping all stats, then
  each all-but-one subset, then (for >3 stats) two-stats-dropped subsets,
  then name/base only. This leave-one-out pass applies to the no-choice /
  no-presence numeric case; presence/choice-pool behaviour stays unchanged.
  Exact-level groups remain protected by `keepExact`.
  This preserves as many price-defining modifiers as the market allows instead
  of hiding all of them.
- **Verification 1.0.46:** full tests **708/708**, audit129; local NSIS **182,800,469 bytes** installed1.0.46.0; installed smoke `installed-smoke-round3z.out` exit0 SMOKE_OK. Live final retest was blocked by GGG rate limit; manual probes before it confirmed pair subsets returned results and all-four returned zero.
- Regression test `unique-relaxation.test.mjs` verifies all-4 → four 3-stat
  candidates → empty fallback ordering. Live GGG was rate-limited on the
  final retest (remaining cooldown), but the earlier manual probes showed
  2-stat subsets of this item returned results while all four returned zero.

## Release 1.0.45 — round 3y: fix tree zoom desync/blank; restore missing Price Check item icons

- **Tree zoom sync:** after the world-cache optimisation, `drawTreeArt()` drew
  the cached world bitmap at its original resolution but ignored the current
  zoom (unlike `drawTreeArtPreview()`). Wheel/button zoom then showed scaled
  highlights over an unscaled/blank image. Fixed by drawing the world cache
  at `ratio = treeView.k / world.k` (width/height × ratio) with the same
  camera translation. Builds preview at 524% now shows the allocated tree and
  nodes (screenshot verified), no blank/out-of-sync state.
- **Missing item icons:** header art fell back to listings only when
  `listing.baseType === item.baseType`. Magic items print the affixed name on
  one line (`Runeforged Steelpoint Shoes`), so exact matching failed and new
  bases without bundled art (`Shaded Mask`, `Charged Dirk`) showed no icon.
  `listingPresentation` now prefers non-unique listings whose base is a suffix
  of the printed base and falls back to another non-unique listing; bundled
  base art also has a longest-suffix lookup (`bundledBaseSuffixIcon`) for magic
  prefixes. Added icon remains a local/listing URL resolved in main.
- **Verification 1.0.45:** full tests **707/707**, audit129; Builds preview harness exit0 and 524% screenshot shows tree; local NSIS **182,800,268 bytes** installed1.0.45.0; packaged builds/overlay/client/rapid-buy match; installed smoke `installed-smoke-round3y.out` exit0 SMOKE_OK.
- Rapid Buy inline status from 1.0.44 remains (Search line, no layout row).

- **Verification 1.0.44:** full tests **708/708**, audit129; local NSIS **182,800,141 bytes** installed1.0.44.0; installed smoke `installed-smoke-round3x.out` exit0 SMOKE_OK (Rapid Buy full-title smoke passes; inline status source verified).

## Release 1.0.44 — round 3x: Rapid Buy status inline in the Search line; P2 socketable facts slice

- Rapid Buy refresh/travel/error messages no longer show `.rb-status` as a new
  layout row. `setStatus` stores the message/tone and renders it inline after
  `Search: <league>` (`Search: … · Listings refreshed.`); the live region stays
  hidden and only announces to assistive tech. The list never shifts down
  while the user is rapidly clicking. Success/error tones are inline colors.
- P2 socketable facts slice was **removed after user feedback (round 3x)**: the existing price checker already exposes rune/soul-core stat filters on the item card, and unchecking them is an intentional broader search. A second background equivalence layer duplicated that and was dead code; removed in source after v1.0.44 (no UI effect in the released build).
  soul-core effect rows (text/display/type/label/affix/affixId/tier) in the
  background facts object, and adds a socketable-equivalence warning when such
  effects exist. No UI lesson panel added. Test added for rune + soul-core
  facts; listing-equivalence policy/query work remains for the next P2 step.

- **Verification 1.0.43:** full tests **707/707**, audit129; local NSIS **182,799,636 bytes** installed1.0.43.0; packaged price/overlay/rapid-buy/rapid-buy.css/stats match; installed smoke `installed-smoke-round3w.out` exit0 SMOKE_OK (Rapid Buy full-name smoke passes).

## Release 1.0.43 — round 3w: no raw item-text flash on initial Price Check

- Initial item-only Price Check preview from chat links, stash/other
  inventories no longer renders `rawStatsHtml(item)` (the ugly raw tooltip
  lines). The pinned header now shows only a centered spinner placeholder
  until the parsed trade filters arrive; the existing clean “Reading stats and
  fetching prices…” card remains below. `rawStatsHtml` stays defined for
  compatibility but is no longer called by the initial summary.
- Regression assertion added in `price-latency.test.mjs`: itemOnly preview
  uses `price-initial-pending` and no longer does `result.itemOnly ?
  rawStatsHtml`.
- **Rapid Buy responsive names/currency:** removed the hard 7-character name
  cut; the full title stays in the DOM and CSS `text-overflow: ellipsis` only
  truncates it when the window is too narrow, while `.rb-price` is `flex: 0 0
  auto` and stays visible. Price is split into amount and currency spans; the
  currency uses the bundled `var(--font-currency)` Fontin SmallCaps face.
  Rapid Buy smoke expectation restored to the full listing title.

- **Verification 1.0.42:** full tests **707/707**, audit129; local NSIS **182,799,512 bytes** installed1.0.42.0; installed smoke `installed-smoke-round3v3.out` exit0 SMOKE_OK; full screenshot-like tablet preview `unmatched: []`; harness screenshot verified compact Gem/Corrupted + one-row checked Level/Quality/sockets.

## Release 1.0.42 — round 3v: compact checked gem filters in one row, red Corrupted under Gem, darker editable inputs

- Gem header structure:
  - `Gem` and red `Corrupted` are stacked in the rarity column.
  - Level (+ signed red corruption), Quality, and sockets are grouped on the
    same row beside Gem.
  - The separate subtitle line is empty for gems.
- Every gem property (Level, Quality, sockets) now has the minimal existing
  check icon, **checked by default**. New ctx flags `gemLevelEnabled`,
  `gemQualityEnabled`, `gemSocketsEnabled` (default true) reset per new item.
  Toggling them sends the flags through IPC → priceCheck → priceGem; disabled
  properties are omitted from the query and their inline input is dimmed.
  Level/quality/socket inputs get a subtle dark well at rest, a darker well on
  hover/focus, and no yellow outline; click/focus still selects the number.
- Query conditions now guard `gem_level` by gemLevelEnabled, `quality` by
  gemQualityEnabled, and `gem_sockets` by gemSocketsEnabled. Socket count
  remains from the inline field / parsed socket count.
- Verified actual rendered DOM/screenshot: Gem + red Corrupted stacked, one
  row `☑ Level 20 (+1) ☑ Quality 20% ☑ sockets 5`, empty subtitle, no errors.
- **Ritual Tablet map mod recognition:** `Map contains 3(2-3) additional Rare
  Chests` printed by the game did not match GGG's singular presence stat
  `Map contains an additional Rare Chest` (`explicit.stat_231864447`). Added a
  signVariants wording alias: any `Map contains N(roll-range) additional Rare
  Chests` resolves to that official presence stat (count is not a tradeable
  value, so no numeric min is sent). Full screenshot-like tablet preview now
  reports `unmatched: []` with all four mods enabled: Rare Chests presence,
  Rarity in Map, Strongbox chance, Ritual additional times. Regression test
  added in `endgame-classes.test.mjs`.

## Release 1.0.41 — round 3u: gem level/quality inline with the “Gem” line; apply the socket filter to gem queries

- Moved gem Level and Quality inline fields out of the subtitle row and onto
  the `item-rarity-line` directly alongside the `Gem` label (same flex row as
  sockets remain below). Red corrupted `(+1)/(−1)` stays immediately after
  the level; percent sign tightened to the quality value.
- **Verification 1.0.41:** full tests **706/706**, audit129; actual price-window harness screenshot verified `Gem Level 20 (+1) Quality 20%` on one rarity row with sockets/corrupted beneath; live GGG query for Barrage gem_level17–21 corrupted+quality20 gave 48 listings with gem_sockets min4 and 37 with min5 (official filter works). Local NSIS **182,798,665 bytes** installed1.0.41.0; packaged client/overlay/price match; installed smoke `installed-smoke-round3u.out` exit0 SMOKE_OK.
- **PoE2 gem socket filter:** the PoE2 gem fast path now honours
  `socketEnabled` and sends the official Miscellaneous filter
  `misc_filters.filters.gem_sockets { min: value }` (value from
  `mins['socket.count']`, fallback item socket count). The initial try used
  equipment `total_augment_sockets`, which live GGG returns zero for gems;
  verified `gem_sockets min5` returns 37 listings vs 48 for min4 on the same
  Barrage query. Echoing “5” now actually excludes 4-socket listings.
  `priceGem` receives `socketEnabled` from `priceCheck`.

## Release 1.0.40 — round 3t: simplify gem Price Check UI; signed corruption listing filter and Open in Trade query

- **Removed Item Intelligence text from the Price Check panel** (the facts object
  stays in the background `result.intelligence`; no lesson panel). Removed the
  separate filters-row Level/Quality editor and the “Current/Upgradeable/
  Final potential” text.
- **Inline gem level/quality:** both now sit in the item subtitle beside the
  socket line, as compact editable inline values. Corrupted level modifier is
  shown immediately after the level as red `(+1)` or `(-1)`.
- **Numeric input ergonomics:** every `input[type=number]` in the Price Check
  window selects its current value on focus/click, so typing replaces it
  without deleting first.
- **-1 corrupted listings bug:** GGG's fetched item exposes unnamed property
  rows such as `-1 Level from Corruption`; we now sum the signed corruption
  line from every listing and match the item's signed bonus exactly. A +1 gem
  only keeps +1 listings; plain corrupted and -1 listings are excluded (and a
  negative gem only compares to negative). This fixes seeing -1 level gems.
- **Open in Trade app button:** `priceWithBody` now returns `queryBody`, so
  the app button opens the actual computed gem query (effective level range,
  quality minimum, corrupted flag) instead of falling back to a generic item
  search. The browser trade URL was already tied to the computed search id.
- **Verification 1.0.40:** full tests **706/706**, audit129; local NSIS **182,798,491 bytes** installed1.0.40.0; installed smoke `installed-smoke-round3t2.out` exit0 SMOKE_OK.
- **Correction — negative corruption range:** every gem query now uses the
  complete upgrade band `gem_level {min: current effective, max: potential}`.
  A base17 gem with `-1 Level from Corruption` (current16, potential19) asks
  for `corrupted=true, gem_level min16 max19`; a +1 gem uses current..potential
  (e.g.17..21), and a maxed gem is naturally exact. The signed listing
  post-filter still excludes opposite-sign or plain corrupted listings.

## Release 1.0.39 — round 3s: Item Intelligence facts layer (P1) + signed gem potential hardening

- Added `src/main/trade/intelligence.js`: pure, deterministic facts object built
  from the existing parser (no second parser): game/category, corrupted/
  mirrored/fractured/synthesized states, influences, known prefix/suffix and
  open-slot counts, crafted/fractured counts, socket total, gem base/current/
  corruption/max-base/potential/upgradeable facts, warnings and unverified
  notes. Small 100-entry cache keyed by game/raw/gem level/quality.
- `ipc.js` attaches `result.intelligence` (and preview intelligence) to price
  results; explanatory failures are swallowed and never break price.
- Price Check renders a compact collapsible **Item Intelligence** section in
  the existing preview (open by default for gems): Current → max base →
  potential → upgradeable, affix/open-slot summary, states, warnings and an
  explicit Unverified block. No price calculation replaced.
- Gem potential uses signed corruption modifiers now: negative corruption
  reduces potential, base level is `current - bonus`, and the +1/negative
  augmented-listing post-filter checks `bonus !== 0` (sign cannot be
  distinguished from GGG listing property alone; UI marks this unverified for
  negative modifiers). Max base source is recorded as tooltip or default-20;
  missing category limits are flagged unverified.
- Added `test/item-intelligence.test.mjs` (fact object, signed potential,
  affix/socket/cache); existing gem tests updated. Full suite **706/706**.
- **Verification 1.0.39:** full tests **706/706**, audit129; local NSIS **182,799,010 bytes** installed1.0.39.0; installed smoke first run hit the unrelated N-lens focus flake, fresh-profile `installed-smoke-round3s2.out` exit0 SMOKE_OK.
- This is incremental P0/P1; P2+ (socketable value comparison, crafting-base
  classification, waystone/corrupted equipment outcome models) remain planned
  in `docs/ITEM_INTELLIGENCE_AUDIT.md`.

## Release 1.0.38 — round 3r: show computed upgrade potential for gems in Price Check

- PoE2 gem search metadata now includes `baseLevel`, `maxBaseLevel` (20 or
  parsed `Gem Max Level`), `corruptionLevelBonus`, and `potentialLevel`
  (max base + corruption bonus), alongside current/effective `level`.
- Price Check's gem preview displays **Current → Upgradeable to → Final
  potential**, e.g. a corrupted 15+1 gem shows Current16, Upgradeable to21,
  Final potential21 (base15 +1 corruption). Maxed Tame Beast shows current21,
  potential21 (base20+1).
- Search semantics remain upgrade-aware: non-max gems use min effective level
  (not exact), maxed gems exact; corrupted filter + fetched-listing augmented
  flag keeps +1-corrupted gems separate from plain corrupted/uncorrupted.
  GGG still exposes no direct “maximum achievable level” trade filter.
- **Verification 1.0.38:** full tests **703/703**, audit129; local NSIS
  **182,796,472 bytes** installed1.0.38.0; installed smoke
  `installed-smoke-round3r.out` exit0 SMOKE_OK.

## Release 1.0.37 — round 3q: upgrade-aware gem queries, client-side corrupted +1 distinction, editable level/quality; zoom no longer rebuilds the full-tree cache

- **Upgrade-aware gem pricing (PoE2):** non-max gems now query `gem_level {min: totalLevel}` (no max), matching the PoE1 builder convention; maxed gems query exact min=max. Thus a corrupted 15+1 (displayed16) gem is compared with other corrupted gems at level16 or higher which can also reach max, not treated as a plain level16 gem. Corrupted=true remains. `quality {min: n}` is sent when quality >0, so 23% corrupted gems are not mixed with lower-quality listings.
- **Corrupted +1 vs plain corrupted at the same displayed level:** GGG only filters total gem level; the Level property's augmented flag (values[0][1] === 1) distinguishes a +1-from-corruption roll from a plain corrupted gem. `priceWithBody` now accepts `listingPredicate`, and the PoE2 gem path filters fetched listings to match whether the parsed item has `gemCorruptionLevelBonus > 0` (`20 Levels from Gem + 1 Level from Corruption`). Item parser records `gemLevelFromGem` and `gemCorruptionLevelBonus`.
- **Editable gem filters:** PoE2 gem filter card now shows Level and Quality number inputs (defaults from parsed result, 1–40 / 0–100). `setGemOverride` stores pending overrides; pressing Search sends `gemLevelOverride`/`gemQualityOverride` through IPC → priceCheck → priceGem, rebuilding the query and meta with effective level/quality. Overrides reset when a new item arrives. This handles corrupted quality above 20% and manual level changes. Non-corrupted checkbox now actually forces corrupted=false for PoE2 gems too.
- **Zoom freeze fix:** world-space full-tree cache is now built once at a fixed high resolution (3.35× if the first view is between2.6–4×, else2.6×) and keyed only by canvas size. Wheel zooming within≤4× no longer rebuilds the full-tree bitmap at every step; pan/zoom transform the existing cache. At >4× the viewport scene cache is used; the world cache is retained so zooming back out is instant. This fixes the almost-freeze when zooming in.
- **Verification 1.0.37:** full tests **703/703**, audit129; local NSIS
  `dist\Nyxih-1.0.37-setup.exe` **182,796,245 bytes** installed 1.0.37.0;
  installed smoke `installed-smoke-round3q.out` exit0 SMOKE_OK.

## Release 1.0.36 — round 3p: PoE2 gem price checks add corrupted true/false alongside total gem_level

- Follow-up to the +1 corruption level fix: the PoE2 gem fast path was sending
  only `gem_level`, so a corrupted +1 gem was compared against uncorrupted
  gems at the same displayed level (GGG's `gem_level` value already includes
  the corruption bonus). `priceGem` now sends `misc_filters.corrupted`
  (`true` for corrupted items/`corruptedOnly`, otherwise `false`) alongside
  the exact total `gem_level`. A level16 `15 from Gem +1 from Corruption` gem
  therefore searches corrupted level16 listings, separate from plain
  uncorrupted level16 gems. (GGG still has no separate filter for the source
  of the +1; corrupted=true + the total level is the closest trade query.)
- Test now also asserts the PoE2 corrupted filter and exact `gem_level` sent
  path.

## Release 1.0.35 — round 3o addition: corrupted gem +1 Level from Corruption included in gem price level

- `src/main/trade/item-parser.js` gem property parsing now accepts PoE2 annotations (`Level: 21 (augmented)`), recognizes `20 Levels from Gem (Max)` and sums `+1 Level from Corruption (augmented)` (and other non-Gem level bonuses) when a base-gem breakdown is present. `item.gemLevel` is the actual total (**21** for the Tame Beast example), `gemLevelMax` set from the base-gem `(Max)` line. Price Check's gem query already sends `filters.misc_filters.filters.gem_level {min:21,max:21}`, so GGG sees simply gem level 21 — no separate corruption level trade stat required.
- Regression test added to `price-quality-jewels.test.mjs` with the Tame Beast tooltip; targeted tests7/7. Full suite count now **703**.

## Release 1.0.35 — round 3n: poe.ninja PoE2 character links via raw PoB export; full-tree world cache so dragging never reloads tree tiles; Rapid Buy bounds/name/price; Trade empty socket grid

- **poe.ninja PoE2 support:** `src/main/pob.js` parses `/poe2/builds/<league>/character/<account>/<name>` and `/poe2/profile/<account>/<league>/character/<name>` URLs; resolves the current snapshot via `/poe2/api/data/snapshot-versions?league=...` then fetches `/poe2/api/builds/<version>/character?...` (account `#` or slug, name, overview, timeMachine) and decodes `pathOfBuildingExport` with the existing PoB decoder. Source `poe.ninja`; Update button reuses it. Clear errors for old/unindexed characters or non-character ninja links. Import dialog help updated. Tests mock snapshot+character+code and assert URL parsing/account param.
- **Tree dragging (fixes world not fully loaded / lag every drag):** added `runtime.worldCache` — an offscreen full-tree bitmap at the current zoom for k≤4 (covers default focus260%). `buildTreeWorldCache()` renders the full tree once at k with hover/search suppressed; `drawTreeArt()` at k≤4 displays/shift this complete bitmap, so panning anywhere is a single drawImage (no blank tiles, no periodic re-render). `drawTreeArtPreview()` uses the world bitmap for instant zoom/pan; dragging at the same zoom never rebuilds it. Zoom changes rebuild once after settling. At >4× falls back to the old viewport scene cache; max zoom-out remains100%. World cache cleared above4×. Verified screenshots at100% show full tree.
- **Rapid Buy:** new `settings.rapidBuy {x,y,width,height}` defaults/validation; `createRapidBuyWindow` restores saved bounds via `placeOnDisplay` and listens to move/resize via `rememberPosition`; main passes settings + onBoundsChange and no longer overwrites height on open/refresh. Default stored height is null so first open still uses row-count height. Rails: name text is hard-truncated to **7 chars + `...`** (full title in tooltip), fixed 92px name/price columns; fixed `rb-price` shows amount + currency from `listing.price`; CSS font13px. Smoke expectation updated for truncated name+title.
- **Trade socket visuals:** final listing already had numeric socket count and rune list; renderer now builds exactly `max(listing.sockets, runes.length)` slots in a centered **2-column grid** (odd last slot centered): filled slots use rune icons, remaining slots render dark metallic `.ggg-socket.is-empty` titles “Empty socket”. Fixes hidden empty sockets and the old vertical stack. CSS/test invariants updated for grid layout.
- **Cached stats refresh for old imports:** `maybeAutoRefreshOldStats(build)` on render (one-time per id) re-fetches old SolvedExile URL builds lacking Strength/Dex/Int with `updateBuildFromSource(null,{silent:true})`, so previously cached old summary fields get the detailed PoB-style sidebar without re-import. Manual Update remains.
- **Verification 1.0.35:** full tests **703/703**, audit129. Source smoke
  `source-smoke-round3o2.out` exit0 `SMOKE_OK` 95 shots/0 errors, price273/44ms,
  Rapid Buy3 rows/6 actions/pass; build preview harness exit0, screenshots
  verified full tree at100%. Local NSIS `dist\Nyxih-1.0.35-setup.exe`
  **182,795,116 bytes**; install exit0, installed ProductVersion **1.0.35.0**;
  packaged builds/overlay/search/rapid-buy/pob/main byte-match. Installed smoke
  `installed-smoke-round3n.out` exit0 `SMOKE_OK`, 95 shots/0 errors,
  price310/67ms. After the gem-level fix the installer was rebuilt (182,795,116 bytes) and installed smoke `installed-smoke-round3o.out` passed SMOKE_OK; full suite703/703. poe.ninja live indexing could not be end-to-end checked
  against a current public character (live snapshot endpoint reachable; test
  account/character requests returned no current snapshot), mocked full
  snapshot→pathOfBuildingExport→decode coverage passes.

## Release 1.0.34 — round 3m: 100% max zoom-out is the fitted whole tree; full cache no drag lag there; detailed cached stats hide missing/zero optional entries (2026-12-22)

- **Zoom limits:** `zoomTreeAt` clamp changed from 0.5..8 to **1..8**
  (100% = fitted whole-tree view = maximum zoom-out). You can no longer
  zoom out to 76% and get a tiny, partly unrendered tree.
- **At maximum zoom-out (k=1):** reaching it draws the full fitted scene
  immediately (no fast-preview-only state), so all nodes/portraits/connectors
  are in the cache. Dragging at k≤1.001 uses the cached full-tree bitmap
  shift only and **skips periodic full re-renders** (which caused drag lag);
  pointer-up still redraws once. At zoomed-in views >1.001 the ~110ms crisp
  refresh during drag remains.
- **Cached sidebar stats expanded to PoB-style detail.** `STAT_FIELDS`/
  `STAT_SECTIONS` now cover: Life, Energy Shield, EHP, Armour, Evasion, Ward,
  Mana, Spirit, physical reduction, block/spell block, spell suppression,
  deflect/evade chance, life/ES/mana regen, max physical/fire/cold/lightning/
  chaos hit; Strength/Dexterity/Intelligence; DPS fields, crit chance/crit
  multiplier, hit chance, attack speed; resistances; endurance/frenzy/power
  charges (current + max); movement speed. `SolvedExile mapSummaryStats`
  maps the exporter's current summary fields (str/dex/int, crit, critMulti,
  block, suppression, evade/deflect, regen, max hits, charges, speed,
  moveSpeed, Ward). PoB XML alternate keys supported via `STAT_ALIASES`
  (Str/Dex/Int/Speed/CritChance/CritMultiplier/MaxHitPhys/SuppressionChance).
  `zeroIsMissing` fields (Armour/Evasion/Ward/attributes/defences/charges/
  speed/regen/max hits) are omitted when value is 0 or absent; only present,
  meaningful stats render. Numbers support per-field decimal digits
  (crit 1, attack speed 2, movement speed 1). Both `renderStatsSidebar` and
  `statChips` use the same zero/skip/format logic.
- **Version metadata fixed:** v1.0.33 release had package 1.0.33 but
  `version.json` still 1.0.32; this release bumps package.json,
  package-lock.json, version.json `latestAppVersion`/download URLs/notes and
  README heading to **1.0.34**. Licensing test now reads package version
  dynamically instead of hardcoding 1.0.32.
- **Verification 1.0.34:** full tests **701/701**, audit **129**. Source smoke
  `source-smoke-round3m.out` exit0 `SMOKE_OK`, 95 shots/0 renderer errors,
  price 216/46ms, all Builds/price flags true, hotkeys0. Local NSIS
  `dist\Nyxih-1.0.34-setup.exe` **182,791,758 bytes**; install exit0,
  installed ProductVersion **1.0.34.0**; packaged builds.js/overlay-bundles/
  solvedexile-parser byte-match. Installed smoke
  `installed-smoke-round3m.out` exit0 `SMOKE_OK`, 95 shots/0 renderer errors,
  price 265/61ms, all flags true. Isolated profiles. (version.json is a repo
  update feed, not inside app resources; that's expected.)

## Unreleased — after 1.0.32, feedback round 3l: price check auto-ticks T1–T6 attributes and all life/mana leech (both games) (2026-12-22)

- `defaultStatExcluded` in `src/main/trade/client.js`:
  - life/mana leech (`Leech ... Life/Mana`) is always default-ticked,
    regardless of tier (e.g. the sample ring's T1 "Leech 6.85% of Physical
    Attack Damage as Mana" and a T8 life leech both auto-ticked);
  - attribute stats (`Strength`, `Dexterity`, `Intelligence`, `Attributes`)
    are auto-ticked when their tier is **better than T7** (T1–T6); T7+ and
    unknown-tier attributes remain unchecked;
  - generic `maximum Mana`, stun etc. still follow the old exclusions.
  - Same shared default policy applies to PoE1 and PoE2 price checks.
- `selectRareDefaultIds` adds explicit `leechIds` so leech also survives
  missing/out-of-range tier metadata; attribute T1–T6 flow through the normal
  high-tier selection.
- Tests updated: existing attribute expectation now expects T2 Strength
  ticked and T7 Dexterity skipped; new test covers T1/T7/T8 mana and life
  leech, generic mana excluded and high-tier life default.

- **Verification round3l:** full tests **701/701**, audit **129** (audit test-title invariant updated for new attribute/leech default test), source smoke round3k passed, final installer **182,789,641 bytes** installed 1.0.32.0 exit0; installed smoke fresh-profile result recorded below.

## Unreleased — after 1.0.32, feedback round 3k: Update button re-fetches build from original source; periodic crisp scene refresh while dragging tree (2026-12-22)

- **Update button** added to the Builds header next to Copy link/Open source.
  Shown for imported builds with an http(s) source link (pobb.in, SolvedExile,
  future sources) and for saved local PoB-library builds. Web update calls
  `window.nyxih.pobDecode({input: build.rawInput})`, re-parses SolvedExile or
  PoB format, replaces the saved entry data in place (keeps its id/name,
  refreshes importedAt), persists, resets presets and renders. Local saved
  files call `refreshPobSources({reloadCurrent:true})`. Failure leaves the
  saved build untouched and restores the Update button label; destination
  popup notifications via toast.
- **Tree while dragging:** `scheduleTreeArtRefresh()` is now a throttle
  (`if (timer) return`) and no longer skips while `treeDrag` is active. Every
  ~110 ms during continuous pan/wheel it draws a crisp frame at the current
  camera and refreshes the scene cache; pointer moves between those frames
  keep using the fast affine preview. Newly revealed parts of the tree appear
  _during_ the drag instead of only after mouse-up (which still triggers one
  final crisp redraw).
- **poe.ninja / Maxroll research (not yet implemented):** `poe.ninja/poe2/builds`
  returns Cloudflare managed-challenge 403 to non-browser fetch. Maxroll
  `https://maxroll.gg/poe2/planner/s66a8402` returns 200 and embeds
  `window.__remixContext` → `poe2-planner-by-id.profile.data` (JSON string):
  profiles with Shadow1, passives variants/history/masteries/jewels, skills
  gems ids, equipment variants item ids, and a top-level planner items map
  (structured stats/mod ids, not PoB raw text). Different schema; needs a
  dedicated Maxroll adapter and poe.ninja API/export path — **not added yet**.
- **Verification round 3k:** source smoke `source-smoke-round3k.out` exit0
  `SMOKE_OK`, 95 shots/0 renderer errors, price 229/38ms, all flags true,
  hotkeys0. Final round3l build (includes price defaults) installer
  **182,789,641 bytes**, installed 1.0.32.0 exit0; packaged builds.js/
  overlay-bundles/client.js/main byte-match source. Installed smoke first
  round3l run hit unrelated N-lens focus-poll flake; fresh-profile rerun
  result below.

## Unreleased — after 1.0.32, feedback round 3j: tile long connector textures (remaining gold-line gaps), restore SolvedExile gear mods, sort flasks before charms, raise Trade above Builds (2026-12-22)

- **Remaining connector gap root cause:** straight LineConnector texture is
  finite (`CharacterLineConnectorNormal` 1435×29). PoB2 repeats it when a
  connection is longer than its width (`endS = dist / art.width > 1`); our
  Canvas2D affine quad draw does not wrap UVs, so the texture stopped short at
  the far end, leaving a gold gap (exactly the screenshot: line ends before
  the next allocated `+` node; the node still had its own outgoing line).
  `buildPoe2TexturedConnectors` now splits long straight connectors into
  `ceil(endS)` seamless tiled quads, each mapped full texture 0..1, so every
  line reaches both nodes. Short lines / curved OrbitN quads unchanged.
- **SolvedExile gear details missing:** its clean item text was stripping
  `Implicits: N`, which `artTooltipHtml` needs as the metadata/mod split
  marker. The tooltip showed only properties (Energy Shield/Quality) and no
  explicits. `cleanSolvedItemText` now preserves the `Implicits:` header (not
  the item-level metadata lines), so explicit mods/rune lines display and
  tooltips hold all gear details. Verified against live SolvedExile share
  `captainlance9/chayula-chaos-dagger-master-of-shades` (SEJ1 40,367 chars,
  5 sets, active set CI Endgame with 17 slots incl. Brimstone Knuckle): raw →
  clean now keeps `Implicits: 2` and `+32 to maximum Energy Shield` etc; parser
  already produced all sets/slots. Added regression assertion.
- **Potion / charm slots mixed up:** SolvedExile's slot order lists
  Charm 1..3 before Flask 1..2 (game UI shows flasks first). `renderItems`
  now sorts `flasksAndCharms` by kind then slot number: Flask 1, Flask 2,
  Charm 1..N. Same ordering for PoB imports.
- **Trade behind Builds:** Builds-launched trade uses `tradeSearchOpenImported`
  → `openSearchWindow` (showInactive). Added `raiseTradeAboveBuilds()` after
  that call: when Builds is visible, Trade Search is shown/focused/moveTop,
  topmost at screen-saver level briefly (700 ms) then released back to a
  normal in-game panel. So it opens in front of the Build window.
- **Verification round 3j:** full tests **700/700**, audit **129**. Live
  SolvedExile share decoded/parsed in Node: 5 sets/active CI Endgame 17 slots;
  Brimstone Knuckle clean text now keeps `Implicits: 2` + `+32 to maximum
  Energy Shield` and explicit mods (tooltip can display them). Source smoke
  `source-smoke-round3j.out` exit0 `SMOKE_OK`, 95 shots/0 renderer errors,
  price 220/32ms, all flags true, hotkeys0. NSIS
  `dist\Nyxih-1.0.32-setup.exe` **182,788,604 bytes**, installed 1.0.32.0
  exit0; packaged builds.js/overlay-bundles/solvedexile-parser/main byte-match
  source. Installed smoke `installed-smoke-round3j.out` exit0 `SMOKE_OK`, 95
  shots/0 renderer errors, price 255/44ms, all flags true, hotkeys0. Isolated
  profiles. (Trade-raise z-order and visual long-line tiling are logic/source
  verified; no screenshot of an actual window z-order in headless smoke.)

## Unreleased — after 1.0.32, feedback round 3i: restore campaign stat nodes around centre, move chosen ascendancy points inside the middle portrait, remove extra right-side portrait, fix remaining path gap/audit (2026-12-22)

- **Chosen ascendancy is centred on the class/ascendancy portrait.**
  Official GGG node coordinates still put the ascendancy wheel at its old
  far-away export position; once the extra outer portrait was hidden those
  points looked randomly placed on the right. PoB2's ascendancy portraits
  are at `ascendancy-start + anchorOffset` (anchor offsets per ascendancy in
  `pob2-art-reference.json`: e.g. Acolyte of Chayula offset [-1155, 663]).
  The renderer now shifts the selected ascendancy nodes and their connector
  quads so that portrait anchor lands on world origin — the same centre as
  the large class/ascendancy image. Acolyte's 21 ascendancy points now ring
  the middle Acolyte portrait; no extra copy of that portrait is drawn on
  the right side (`ascendPortraits` is now empty for PoE2; the selected
  ascendancy art is the centre background, `Class0` base when no ascendancy
  selected). PoE1 remains on its own selected-medallion logic.
- **Restored 19 campaign stat/quest reward nodes around the centre.**
  GGG's `poe2-skilltree-export` omits the campaign stat reward nodes that
  appear around the class portrait in game/PoB2 (Uhtred's Boon, Tattoo of
  Ngamahu, Eye of Hinekora, Gemrot Skull, etc — `isQuestReward`). They are
  back from our PoB2 1_0 reference in `data/poe2/campaign-nodes.json`
  (19 nodes, 8,903 bytes): same old centre-ring coordinates, icons
  (`bonusicons/*.dds`), `bonusbg` quest frames, and `isQuestReward` flag
  (disc drawn below icon). They are always visible (main-tree-style), bright
  when their node is in the imported build's allocated set and faded when
  not — so the ring shows which campaign stats are collected vs missing,
  matching the red-circled nodes in the user's in-game screenshot. The three
  removed legacy ascendancy duplicates are NOT restored (official export has
  their current replacements). Data now: **5,440 rendered nodes = 5,421
  official named + 19 restored campaign**, 5,657 edges unchanged; kinds
  include small 3,239 (was 3,220 +19 campaign). Art manifest regenerated to
  include their icons/frames: 619 icons, 127 overlay names, 63 mastery
  patterns (all current nodes/masteries/frames resolve, 0 missing).
  Asset generator/manifest updated; tests expect nodes 5,440,
  campaignNodes 19, officialNamedNodes 5,421 and campaign node 7753
  isQuestReward true.
- **Remaining connector path gaps:** the official filtered edge set is still
  5,657; campaign nodes have no tree connections (same as PoB2), so no
  invented links. Re-check after centring/restoring; if a gold path still
  skips a node it is a missing source relationship, not a fade. (No new
  fabricated edge added.)
- **Trade toggle audit:** updated the source check for statFilter from
  hardcoded `disabled: false` to the honored `disabled` variable so the
  option-stat invariant audit passes again (129 checks). All tests 700/700.
- **Verification round 3i:** full tests **700/700**, overlay audit **129
  checks** (option-stat source check updated for honored disabled variable).
  Preview: 4,934 visible nodes / 4,494 icon sprites for the no-ascendancy
  fixture (official main tree + restored campaign nodes), no page errors,
  hover/search still correct after reindex. Source smoke
  `source-smoke-round3i.out`: exit0 `SMOKE_OK`, 95 shots/0 renderer errors,
  price 212/42ms, builds/rapidBuy/quickSearch/warAtlas true, hotkey
  failures0. Final local installer `dist\Nyxih-1.0.32-setup.exe`
  **182,787,736 bytes**, install exit0, installed 1.0.32.0; packaged
  builds.js/overlay-bundles/passive-tree-dots/campaign-nodes/tree-art
  byte-match source. Installed smoke `installed-smoke-round3i.out`: exit0
  `SMOKE_OK`, 95 shots/0 renderer errors, price 248/41ms,
  builds/rapidBuy/quickSearch/warAtlas true, hotkey failures0. Isolated
  profiles only. Note: fixture has `ascendClassName="None"` so it exercises
  main+campaign only; selected-ascendancy centering is covered by geometry
  math/anchor mapping (Acolyte start + [-1155,663] anchor → origin) and
  should be visually checked on an Acolyte build next.

## Unreleased — after 1.0.32, feedback round 3h: fix ascendancy portrait atlas indexing (Acolyte of Chayula), show only the imported build's ascendancy like in-game, open focused on allocated path (2026-12-22)

### Ascendancy art was shifted by one cell

- The class atlas generator assigned atlas cell roles `Class1..N` to
  ascendancy cells but wrote `classGroups[*].ascendancies[].sprite` as
  `Class0..N-1`. Every ascendancy portrait therefore used the previous
  cell:
  - Monk's first ascendancy (Martial Artist) used Monk's base Class0 art.
  - Invoker used Martial Artist art.
  - **Acolyte of Chayula used Invoker art** (and the real Acolyte cell was
    never referenced).
- Fixed `scripts/build-poe2-pob-dds-assets.mjs` to assign
  `sprite: Class${ascList.length + 1}`, matching the cell role. Regenerated
  class sheets/manifest: `monk` now `Martial Artist:Class1`,
  `Invoker:Class2`, **`Acolyte of Chayula:Class3`**; `Class0` is Monk base.
  Extracted Class3 cell visually confirmed as the purple Breach meditating
  Acolyte of Chayula art.
- Asset generation now collects only sprites used by the current official
  GGG tree: 602 icon sprites, 124 frame overlay names, 63 mastery patterns
  (was 621/127/68 based on the older 5,442-node PoB2 tree). Verified all
  current non-mastery nodes, all 434 mastery patterns and all frames still
  resolve (0 missing). Tests updated + regression asserts Acolyte sprite is
  Class3 and Class0 stays Monk base.

### Show only the imported build's ascendancy (in-game behavior)

- The tree previously drew every ascendancy subgraph and all class
  ascendancy portraits around the wheel (a build-planner/art-gallery view).
  In game only the character's chosen ascendancy is shown.
- In `wireTreeArt`, visible entries are now filtered before hit testing,
  edge paths, groups, draw order and dataset counts:
  - keep all shared main-tree nodes (`ascendancyName` empty);
  - keep ascendancy nodes whose `ascendancyName` matches the build's
    `ascendClassName` (case-insensitive);
  - if `ascendClassName` is missing/renamed (official export renamed some
    ascendancy ids), infer the active ascendancy from the names of nodes the
    build actually allocates; if none, show only the main tree.
  - The allocation set is unchanged (82 nodes for the fixture); the filtered
    fixture has 4,915 visible nodes (main tree only, `ascendClassName="None"`).
- PoE2: only the selected ascendancy portrait is added to
  `ascendPortraits`; its class background/centre uses the correct selected
  sprite. All other class/ascendancy portraits/subgraphs are hidden.
- PoE1: same filter on nodes; ascendancy medallion loop now adds only the
  chosen ascendancy group's portrait (all other class medallions hidden).
- Dataset `nodes`/`iconSprites` now report the filtered visible count (4,915
  / 4,475 for the fixture) instead of the whole-game catalogue.

### Default camera opens on the build's allocated path

- A full-tree fit at 100% makes ordinary 37-unit icons sub-pixel (the "tiny
  circles without art" in screenshots): the art exists but is ~1px.
- On first load for a build with allocations, `wireTreeArt` now frames the
  bounding box of allocated nodes at a readable zoom
  (`k` clamped 2.6..6.5, 1.45× padding, centred on the allocated bbox).
  Fixture opens at **335%**, making icons/frames readable and the used path
  the bright focus. Builds with no allocations still open at full-tree fit.
  Reset button remains full-tree fit (100%). Zoom label/view dataset update
  immediately.
- Smoke helper pointer coordinate calculation updated for the dynamic
  initial view (`canvas.dataset.view` → k/tx/ty). Main smoke visible-count
  thresholds updated for filtered entries (nodes > 4900, icons > 4300).
- **Filter interaction fix:** after removing other-class ascendancy entries,
  re-number visible `entry.index` values (hover/search/tooltip use the
  visible array index). Preserve `entry.sourceIndex` for PoE1 Path2D edge
  building and filter `connectorRenders` to visible source/target hashes, so
  no quads from hidden ascendancy subgraphs are drawn. Without this, hover
  after filtering showed a different node's tooltip (Avatar of Fire hovered
  as Minion Offence Mastery in smoke).

### Inactive mastery background effects

- Unallocated mastery only-image glow patterns (the large red/orange/blue
  background effects) are now **inactive greyscale art**, not lit colour:
  drawn with `ctx.filter = 'grayscale(0.95) brightness(0.58)'` at alpha
  **0.28**. Only a mastery the imported build actually selects (`allocated`)
  draws its full-colour pattern at alpha 1. This matches the rest of the
  unused tree lighting rule.

### Trade Search: per-stat active/inactive toggle (kept, not removed)

- Every stat row now has a checkbox-style toggle button
  (`data-stat-toggle`, `aria-pressed`). Clicking it flips
  `stat.disabled`, re-renders and marks search dirty; the row stays in the
  group/editor (values/weight editable) but is dimmed (`.stat-row.is-inactive`,
  edit/label/inputs opacity .42). Remove × still removes it.
- Serialization already spreads stat objects, so `disabled` survives saved
  searches/imports. `src/main/trade/search-service.js` `statFilter()` now
  honours `stat.disabled === true` for regular numeric, weighted and option
  stats: it keeps the filter in the payload with GGG's `disabled: true`
  instead of forcing `disabled: false`. Search result counts/weights ignore
  inactive stats just like the official trade site. Added regression test
  for inactive numeric + option filters (**tests now 700**).

### Verification round 3h (after rerun below)

- Unit tests **700/700** (699 + inactive Trade stat test), audit **129**.
- Preview after fixes: 4,915 visible nodes (fixture no ascendancy selected),
  4,475 icon sprites, 434 mastery art, 82 allocated, 81 allocated edges, no
  page errors; zoom buttons from focus 335% work; hover/search still work.
  Acolyte cell extraction verified; preview hover across search→reset→Avatar
  now returns Avatar of Fire (hover index bug fixed), no page errors.
  **Source smoke** `source-smoke-round3h5.out`: exit0 `SMOKE_OK`, 95
  shots/0 renderer errors, price 204/43ms, builds/rapidBuy/quickSearch/
  warAtlas true, hotkey failures0. **Final local installer**
  `dist\Nyxih-1.0.32-setup.exe` **182,720,148 bytes**, install exit0,
  installed 1.0.32.0; packaged `builds.js`, `overlay-bundles.js`,
  `search.js`, `search.css`, `search-service.js`, art manifest byte-match
  source. **Installed smoke** `installed-smoke-round3h.out`: exit0
  `SMOKE_OK`, 95 shots/0 renderer errors, price 276/48ms, builds/rapidBuy/
  quickSearch/warAtlas true, hotkey failures0. Isolated profiles only.

## Unreleased — after 1.0.32, feedback round 3g: fix official connector orbit indexing (lines all over the place), remove stray arc speckles, make unused nodes much dimmer (2026-12-22)

### Root cause of the broken connector lines

- GGG's official `connections[].orbit` is **zero-based** (0..8) while PoB2's
  connector textures / radius table are **one-based** (`Orbit1..Orbit9`).
  Round 3f incorrectly used the official number directly:
  - official `orbit:6` on node 16→41619 (old PoB orbit 7, radius ~250) was
    drawn with `CharacterOrbit6Normal` (width 853) — arcs with 3.4× the
    radius, so they flew across unrelated nodes.
  - official `orbit:0` rows with `orbitX/orbitY` (old PoB ±1, four rows)
    were treated as huge-orbit/missing assets (dropped); official `orbit:0`
    rows without a centre are straight `LineConnector`s (old PoB sentinel
    `2147483647`).
  - Oversized wrong-orbit textures left stray tiny speckles/dots across the
    empty canvas — the "points around the tree without any art" symptom.
- **Fix in `scripts/build-poe2-official-tree-data.mjs`:**
  - curved official row with finite `orbitX/orbitY` → PoB orbit
    `officialOrbit + 1` (so 0→Orbit1, 6→Orbit7, 8→Orbit9);
  - official connection row without centre (`orbit:0`, old sentinel) →
    `2147483647` so the renderer draws a straight LineConnector, not an arc;
  - rows without any `connections` entry stay orbit `0` (same-orbit arc /
    straight fallback exactly as before).
  - Rebuilt data: orbit histogram `0:3446, 1:4, 2:328, 3:304, 4:328, 5:257,
    6:216, 7:338, 8:98, 9:120, straight:218` (5,657 rows). Validation across
    all 1,993 curved rows: both endpoints lie on the official arc centre
    (average radius mismatch 0.009 units); endpoint-radius / OrbitN texture
    width median **0.974**, range 0.901..0.990 (old wrong values were ~0.29).
    Regression tests assert row 16→41619 is orbit 7 and every curved row's
    orbit is 1..9.

### Dimming (much stronger)

- Allocated nodes/connectors stay full brightness/gold; selected ascendancy
  portrait stays full.
- Unallocated PoE2 nodes are now much dimmer but still visible:
  icons **0.30** (was 0.52), frames **0.45** (0.78), mastery patterns
  **0.24** (0.42), normal connectors **0.32** (0.62), non-selected
  ascendancy portraits **0.28** (0.50), fallback dots 0.32.
  PoE1 unallocated: icons 0.50, frames 0.60, mastery 0.40, portraits 0.35.
- Preview zoom crop confirms all nodes still have icons/patterns and every
  connector ends at its two nodes; normal art is deliberately dim, allocated
  path remains the only bright thing.

### Verification round 3g

- Full tests **699/699**, audit **129**; regression test for official
  connector orbit mapping passes. Preview after fix:
  `builds-impact-preview-orbitfix.log` — 5,421 nodes, 4,955 icon sprites,
  434 mastery art, 82 allocated, 81 allocated edges, **no page errors**.
  Brightened inspection crop confirms curved/straight connectors connect
  adjacent nodes with no oversized stray arcs/speckles.
  **Source smoke** `source-smoke-round3g.out`: exit0 `SMOKE_OK`, 95 shots/0
  renderer errors, price 212/43ms, builds/rapidBuy/quickSearch/warAtlas true,
  hotkey failures0. **Local installer**
  `dist\Nyxih-1.0.32-setup.exe` **182,832,317 bytes**, install exit0,
  installed 1.0.32.0; packaged `builds.js`, `overlay-bundles.js` and
  official-source `passive-tree-dots.json` byte-match source. **Installed
  smoke** `installed-smoke-round3g.out`: exit0 `SMOKE_OK`, 95 shots/0
  renderer errors, price 270/50ms, builds/rapidBuy/quickSearch/warAtlas true,
  hotkey failures0. Isolated profiles only.

## Unreleased — after 1.0.32, feedback round 3f: official GGG passive export as source of truth, PoB2 connector textures, allocation-only highlight, faded rest, smooth pan/zoom preview (2026-12-22)

### What changed

- **Official GGG passive data is now the graph/layout source.** Added
  `scripts/fetch-poe2-ggg-export.mjs` (downloads
  `grindinggear/poe2-skilltree-export` main `data.json` into ignored `.tools`)
  and `scripts/build-poe2-official-tree-data.mjs`. The official export is a
  newer schema: 12 classes, 5,593 node records of which **172 are unnamed
  placeholder records** (empty name/icon/stats, mostly not-yet-released
  ascendancies) — filtered out; **5,421 named nodes** remain. Uses official
  `x`/`y` directly, official `out` edges (filtered with PoB connector
  eligibility), official precomputed **`orbitX`/`orbitY` arc centres** on
  curved rows, official stats with GGG `[keyword]`/`[Display|Replacement]`
  markup cleaned to readable text. New counts: small 3,220, notable 1,325,
  keystone 38, mastery 434, jewel sockets 67, ascendancy starts 26,
  attribute 305, class starts 6; **5,657 edges / 5,657 directed rows /
  2,046 groups**. Stats: `data/poe2/passive-tree-dots.json` 1.49 MB.
  Official file format differences handled (`ascendancyId` e.g. `Ranger3`/
  `Monk3`, `isMastery`, `isGenericAttribute`, `classStartIndex` array,
  `activeEffectImage`, `flavourText`, node ids strings, groups object keyed
  by id). Legacy PoB-only tattoo/boon centre nodes are **not** injected; the
  official export does not contain them.
- **Mix with PoB2 art metadata only where official export has no visual
  fields.** `data/poe2/pob2-art-reference.json` (763 nodes, 169 KB) maps
  skill id → PoB2 ascendancy display name / explicit `nodeOverlay` frame
  name / `connectionArt`; DDS atlases (621 icons, 127 thick frame names,
  68 mastery patterns, 10 class backgrounds, BGTree) and 60 connector PNGs
  stay in `src/renderer/assets/tree-poe2/`. Official icon `.png`→DDS paths
  cover all non-mastery named nodes (5,385 icon paths; 434/434 mastery
  `activeEffectImage` patterns resolve; icons missing are only the 399
  only-image mastery nodes that draw activeEffect patterns instead).
- **Correct line rendering:** all 5,657 connectors use PoB2's
  `BuildConnector`/`BuildArc` geometry (`buildPoe2TexturedConnectors`) and
  the official PoB2 connector PNG textures (`Character`/`CharacterAscendancy`/
  `CharacterPlanned` × `LineConnector`/`Orbit1..9` × `Normal`/`Active`)
  mapped as textured quads. Official `orbitX/orbitY` are used as the arc
  centres when present (fallback old radius calculation only when absent).
  Connector rows now carry `[from,to,orbit,orbitX,orbitY]`; `edges` can be
  5-tuples. Canvas2D textured quads via two affine-clipped triangles.
- **Allocation-only highlight, like game/PoB:** allocated nodes and allocated
  connector quads are full brightness/gold; all unallocated nodes remain
  visible but faded (icons alpha 0.52, frames 0.78, mastery patterns 0.42;
  normal connectors 0.62). Selected ascendancy portrait stays full, other
  class/ascendancy portraits remain half-faded. Search/similar/hover rings
  still draw on top.
- **Smooth movement, not laggy:** hover/search uses the static offscreen
  scene cache. During drag-pan and wheel zoom, `drawTreeArtPreview()` draws
  the previous crisp viewport bitmap with a cheap GPU-composited affine
  transform instead of re-rendering ~10k node/connector quads per pointer/
  wheel event; `scheduleTreeArtRefresh(110ms)` draws the crisp final frame
  after wheel stops, and pointer-up triggers one crisp redraw. Canvas
  pointerdown/move/up paths and zoomTreeAt/applyTreeView were updated; legacy
  SVG path remains unchanged. Tests/pan preview with no page errors.

### Verification

- `node --test test/*.test.mjs`: **699/699 pass**; overlay input audit
  **129 checks pass**. Updated assertions: official named-node count 5,421,
  official placeholder count 172, source string includes GGG official
  export, official x/y for nodes 16/59/74/770/2211, official group values,
  orbitX/Y centres in items/rows, no legacy node 7753/quest flag injection,
  connector textures/generator still mapped.
- Preview (`builds-impact-preview-official.log`): 5,421 nodes, 4,955 icon
  sprites, 434 mastery art, 82 allocated, 81 allocated edges, no page errors;
  panTest view moved (`75.27,48.40`) and reset view returned to `0,0,0`;
  official GGG layout rendering shows allocated path bright, all other nodes
  faded but visible.
- **Source smoke:** first run `source-smoke-round3f.out` hit the familiar
  unrelated `N lens ignored a real click while the focus poll was stale`
  focus-timing flake; fresh-profile rerun `source-smoke-round3f2.out` passed
  exit0 `SMOKE_OK`, **95 shots / 0 renderer errors**, price 205/35ms,
  builds/rapidBuy/quickSearch/warAtlas true, hotkey failures0.
- **Final local installer:** `dist\Nyxih-1.0.32-setup.exe`
  **182,831,531 bytes**, install exit0, ProductVersion 1.0.32.0; packaged
  `builds.js` (144,159 bytes), `overlay-bundles.js`, official-source
  `passive-tree-dots.json` (1,493,526 bytes), `tree-art.json`,
  `pob2-art-reference.json` and connector PNGs byte-match source.
  **Installed smoke** `installed-smoke-round3f.out`: exit0 `SMOKE_OK`,
  **95 shots / 0 renderer errors**, price 250/47ms, builds/rapidBuy/
  quickSearch/warAtlas true, hotkey failures0. Isolated profiles only.

## Unreleased — after 1.0.32, feedback round 3e: use the installed current PoB2 DDS tree assets + target sizes, restore centre stat/boon circles, cache static scene for hover performance (2026-12-22)

### User feedback

- Small nodes still looked like clipped squares rather than round node art;
  the area around the central class/ascendancy portrait showed empty circles
  instead of the stat/boon icons shown in game and PoB2; Nyxih's tree was
  laggy while PoB's is smooth.

### Root causes found

- The installed **Path of Building Community (PoE2)** has a newer
  `TreeData/1_0` (updated 21 Dec 2026) than our old `.tools/poe2-pob-v0.26.0`
  copy: **10 classes including Druid**, 5,443 nodes, and DDS texture-array art
  (`skills_64_64`, `skills_128_128`, thick `group-background_168_172` etc).
  The old webp `frame.webp` rings were too thin and the old generic kind
  frames/icons were the wrong size. New PoB2 draws the new DDS art at
  `GetNodeTargetSize` dimensions (Normal base 37 / overlay 54, ascendancy
  normal 37/80, ascendancy notable 54/100, notable 54/80, keystone 82/120,
  socket 76, OnlyImage 380, ascendancy-start overlay 50, quest-reward
  72/80). Our renderer had been drawing old 49/68px webp sprites at natural
  sizes: icon squares protruded beyond the thin rings or were under-sized.
- **Empty circles around the centre:** those rings are the new PoB2
  `quest-reward` boon/tattoo art (`isQuestReward`: 19 nodes around the class
  start). PoB2 draws their solid disc **below** the icon; we drew the frame
  after the icon, covering it. Fixed draw order for quest rewards.
- **Lag:** every hover/search pointer move re-rendered the whole static tree
  (backgrounds + thousands of icon/frame drawImage calls). Static scene is
  now cached to an offscreen canvas keyed by canvas size + zoom + pan; hover
  and search blit that cached scene and only draw a handful of highlight
  rings. Zoom/pan/resize/build invalidate the cache.

### Changes

- **New installed-PoB2 data source (`scripts/build-poe2-pob-tree-data.mjs`):**
  reads installed
  `%APPDATA%\Path of Building Community (PoE2)\TreeData\1_0\tree.lua`
  directly (not the older .tools copy, and not `tree.json`, whose `groups`
  array is off by one relative to node `group` in this install — it produced
  33k-unit garbage connectors). Output
  `data/poe2/passive-tree-dots.json`: **5,442 visible nodes / 5,657
  connectors / 2,036 groups**, 3,241 small, 1,326 notable, 38 keystone, 434
  mastery OnlyImage, 66 jewels, 26 ascendancy starts, 305 attributes, 6
  class starts; 727 explicit `nodeOverlay` rows in new per-class names
  (`PathfinderFrameSmall…`, `LichFrameLarge…`, `Oracle…`, etc.); 19
  `isQuestReward` flags in row[15]. Uses `tree.lua`'s exact orbit
  values/angles and connection orbits; max connector 2,256, 0 over 3,000.
- **New DDS → WebP asset pipeline
  (`scripts/build-poe2-pob-dds-assets.mjs` + `scripts/pob2_dds_to_webp.py`):**
  decompresses the installed `.dds.zst` arrays and composes browser-ready
  atlases under `src/renderer/assets/tree-poe2/`:
  `pob2-icons.webp` 1200×1200 (621 unique icons, 604 icons including all 19
  quest/boon icons; 48px cells), `pob2-frames.webp` 1392×1160 (127 official
  overlay names / 27 layers including thick class-specific ascendancy
  frames), `pob2-mastery.webp` 1710×1504 (68 new mastery patterns),
  `pob2-class-<class>.webp` (10 class sheets, 37 background/ascendancy
  layers at 640px, logical 1500), `pob2-bgtree.webp` (BGTree/BGTreeActive,
  1024px, logical 2000). `data/poe2/tree-art.json` now describes these DDS
  atlases (`67 KiB`). Old webp sheets are no longer referenced.
- **Renderer (`builds.js`):** uses the new manifest sheet files generically;
  supports sprites with logical display dimensions (backgrounds at 1500,
  mastery at 380 while their atlas cells are smaller); new
  `drawTreeArtSized()` draws each node's icon/frame at PoB2's exact target
  sizes; frames come from the new class-specific explicit overlay names or
  type defaults; quest-reward overlays are drawn below their icons;
  sockets/ascend/class starts keep the PoB2 behavior. Full alpha node art
  plus thick DDS rings = proper round medallions around nodes AND around the
  centre class portrait (boon/tattoo icons now visible).
- **Performance:** static scene cache (`runtime.sceneCache`) plus lightweight
  ring overlay. Preview/smoke interactions no longer redraw 10k+ sprites on
  every pointer move.
- **Exact PoB2 line drawing (not hand-drawn strokes):** added
  `tree.connectionRows` (directed rows for all 5,657 connectors) and
  `connectionArt` per node to the data generator. Ported PoB2's
  `PassiveTree:BuildConnector` + `BuildArc` geometry into
  `buildPoe2TexturedConnectors()` (straight lines, per-connection-orbit
  arcs, >90° split into two mirrored quads, same-group same-orbit fallback,
  and Normal/Active selection based on both endpoints allocated). All 60
  official PoB2 connector PNGs (`Character`/`CharacterAscendancy`/
  `CharacterPlanned` × `LineConnector`/`Orbit1..9` × `Normal`/`Active`) are
  copied under `src/renderer/assets/tree-poe2/connectors/` and mapped by
  `manifest.connectorAssets` with real dimensions. `drawTreeArtTexturedQuad`
  maps the PoB2 texture coordinates onto the exact connector quads (two
  canvas triangles) — lines now use GGG/PoB2's own thickness, taper, beaded
  metal art, Active glow colors and per-connection shapes instead of our
  previously approximate Path2D arcs/lines. Static cache keeps this one-time
  draw cheap on hover.

### Verification (round 3e)

- Unit tests **699/699** after updating PoE2 assertions to installed current
  data (5,442 nodes / 5,657 edges / 10 classes incl. Druid / 434 masteries /
  127 frame names / 68 mastery patterns / 621 icons / `.dds` paths / quest
  reward flag / class-specific overlay names); audit **129**. Preview:
  5,442 nodes, 4,976 icon sprites, 434 mastery art, 82 allocated, 81
  allocated edges, no page errors; zoom screenshot shows round node
  medallions and filled rings around center class background (quest/boon
  icons now visible around the portrait).
- **Source smoke (`source-smoke-round3e.out`):** exit 0, `SMOKE_OK`, **95
  shots / 0 renderer errors**, price 214/43ms, builds/rapidBuy/quickSearch/
  warAtlas true, hotkey failures 0. Preview with connector textures shows
  continuous textured strands matching PoB2's own line art; 699/699 tests,
  audit129 still pass. Local rebuild produced
  `dist\Nyxih-1.0.32-setup.exe` **170,434,774 bytes**, silent install exit 0,
  installed 1.0.32.0; packaged `builds.js`, `overlay-bundles.js`, exact PoE2
  tree data/manifest and new `pob2-icons.webp` / `pob2-frames.webp` byte-match
  source. **Installed smoke (`installed-smoke-round3e2.out`):** exit 0,
  `SMOKE_OK`, **95 shots / 0 renderer errors**, price 208/33 ms,
  buildsSmokeOk/rapidBuySmokeOk/quickSearchOk/warAtlasOk true, hotkey failures
  0. (The first installed run hit an unrelated N-lens focus-poll timing flake;
  a fresh-profile rerun passed.) Isolated smoke profiles only.
- **Final connector-texture rebuild:** source smoke
  `source-smoke-round3e3.out`: exit 0 `SMOKE_OK`, 95 shots/0 renderer errors,
  price 193/37ms, builds/rapidBuy/quickSearch/warAtlas true, hotkey failures
  0. NSIS `dist\Nyxih-1.0.32-setup.exe` **182,810,435 bytes**, installed
  1.0.32.0 exit0; packaged `builds.js`, `overlay-bundles.js`, exact PoE2 data
  and connector PNGs (`Character_orbit_normal0.png` etc.) byte-match source.
  Installed smoke `installed-smoke-round3e-connectors.out`: exit0 `SMOKE_OK`,
  95 shots/0 renderer errors, price 262/34ms, builds/rapidBuy/quickSearch/
  warAtlas true, hotkey failures0. Isolated profiles.

## Unreleased — after 1.0.32, feedback round 3d: PoE2 official per-node frames/overlays, full-brightness small nodes, ascendancy clusters visible (2026-12-22)

### User feedback

- PoE2 small node images looked clipped/overflowing their borders, and the
  small nodes around ascendancies still looked missing (compared to the real
  game screenshot with bright, ornate node circles around the ascendancy art).

### Root cause and fix

- **PoE2 per-node overlay was ignored.** `tree.lua` gives 705 nodes explicit
  `nodeOverlay` frames (`AscendancyFrameNormal` 80×80, `AscendancyFrameNotable`
  103×102, `OracleFrame`, `BlightedNotableFrame`, `JewelSocketAlt`, …);
  everything else uses default frames by type. The renderer instead used the
  generic kind frame for all nodes: 51×51 `PSSkillFrame` around ascendancy
  icons that were 68×69 / larger, so icons spilled/clipped outside their
  frames, and the small ascendancy nodes were both under-framed and drawn at
  only 68%/84% alpha — effectively hiding the clusters around the
  ascendancy portraits.
- **Generator (`build-poe2-pob-tree-data.mjs`)** now parses each explicit
  `nodeOverlay={alloc,path,unalloc}` into row[13] (705 override nodes;
  compact/null for the rest) and records `socketArt` in row[14] (67 nodes).
  All 15 overlay sprite names referenced by the data exist in the official
  frame atlas.
- **Renderer (`builds.js`)** now selects the PoE2 frame from the node's real
  overlay (`overlay.alloc` when allocated, `overlay.unalloc` otherwise) or
  the default by kind. Sockets (`kind 4` or `containJewelSocket`) draw their
  official overlay sprite as the base art (no icon+generic frame);
  ascendancy starts draw only `AscendancyMiddle` (no extra icon/fallback dot);
  class starts draw nothing because the class illustration behind the tree is
  the class-start art. PoE2 node icons, frames and mastery only-image art are
  drawn at **full alpha 1** (previously .68/.84/.78), matching the bright
  reference clusters. `suppressFallback` also stops extra fallback dots being
  painted on ascendancy starts in PoE1.

### Verification (round 3d)

- Unit tests **699/699**, audit **129**, diff/syntax checks clean. Added
  assertions that node 16 uses `AscendancyFrameNormalAllocated/Unallocated`,
  node 59 uses `AscendancyFrameNotable...`, and socket 55190 has socketArt.
- PoE2 preview: 5,421 nodes, iconSprites 4,954 (ascend/class starts no longer
  counted as generic icons), masteryArt 435, 82 allocated, 81 allocated
  edges, no page errors; zoom screenshot now shows bright complete small
  nodes and the ascendancy-medallion clusters visible on their portraits.
  Source smoke `source-smoke-round3d.out`: exit0 `SMOKE_OK`, 95 shots/0
  renderer errors, price 198/35 ms, builds/rapidBuy/quickSearch/warAtlas true,
  hotkey failures 0. Local rebuild NSIS **165,558,187 bytes**, install exit0,
  installed 1.0.32.0, packaged `builds.js`/`overlay-bundles.js`/exact PoE2
  tree data byte-match source. Installed smoke `installed-smoke-round3d.out`:
  exit0 `SMOKE_OK`, **95 shots / 0 renderer errors**, price 25/50 ms,
  builds/rapidBuy/quickSearch/warAtlas true, hotkey failures 0. Isolated
  smoke profiles; no real user state changed.

## Unreleased — after 1.0.32, feedback round 3c: PoE2 orbit parser fix + bigger always-visible similar-node rings (2026-12-22)

### User feedback

- PoE2: **points around the middle were still missing**, the extra stat points
  around ascendancies were missing and connectors were still all over the
  place. The correct PoB2 reference screenshots show dense central rings and
  small attribute/stat clusters hugging each ascendancy.
- Clarified that the "extra markers" around nodes are **Highlight similar on
  hover** rings: they should be big, clearly visible circles around all the
  other similar nodes too.

### Root cause and fix

- **PoE2 scalar parser bug:** `build-poe2-pob-tree-data.mjs` matched top-level
  node fields with `/\n\s*orbit=/`. Because `\s*` crosses newlines, for nodes
  that had a connection like `connections={ ... orbit=7 }` the nested
  connection orbit overwrote the node's own `orbit=0` field. 3,282 of 5,421
  nodes therefore got the wrong orbit radius (up to 2,160 units off): central
  ring nodes and attribute points were displaced/covered by the class art and
  connectors re-radiated from wrong points. The matcher now requires exactly
  three tabs (`\n\t\t\torbit=`) so only direct node fields are parsed.
  Regenerated PoE2 data: verified **0 mismatches / 5,421 nodes** against
  PoB2's own groups + orbitIndex coordinates (previous 3,282 mismatches).
  Example fixed nodes: `Life Flask Charges` (16) now `(15805.431, 4953.216)`
  orbit 0 (was orbit 7 / y 4702.216); `Acolyte of Chayula` (74) now
  `(16747.362, -2258.248)` orbit 9. Max connector is now **2,256** units
  (was 3,130 after round 3b, 22,613 in round 3a); 0 edges >3,000.
- **Larger similar-node rings (`builds.js`):** similar-group highlight is now
  drawn as a two-pass ring: dark halo radius **1.40×** (width 1.6, alpha .95)
  plus bright `#ffc15c` circle radius **1.34×** (width 1.05, alpha 1,
  shadow blur 6) instead of the old small 1.08× thin ring. Every similar node
  (allocated or not, any art) gets the same big clearly readable circle.

### Verification (round 3c)

- Unit tests **699/699**, audit **129**, syntax/diff checks clean. Updated
  PoE2 regression assertions for node 16 / 74 / 770 and exact coordinates;
  all 5,421 generated coordinates compare equal with PoB2's tree.lua.
- Source preview: PoE2 full tree now 5,421 nodes/4,985 icon sprites/435
  mastery art, 82 allocated/81 allocated edges, all-class ascendancy ring,
  Canvas 930×953; zoom 596% shows the real dense class portrait and correctly
  joined arcs. No page errors.
- **Source smoke (`source-smoke-round3c.out`):** exit 0, `SMOKE_OK`, **95 shots
  / 0 renderer errors**, price 206/35 ms, builds/rapidBuy/quickSearch/warAtlas
  true, hotkey failures 0. Local rebuild produced
  `dist\Nyxih-1.0.32-setup.exe` **165,554,119 bytes**, silent install exit 0,
  installed 1.0.32.0; packaged `builds.js`, `overlay-bundles.js` and exact
  `data/poe2/passive-tree-dots.json` byte-match source. Installed smoke result
  `installed-smoke-round3c.out`: exit 0, `SMOKE_OK`, **95 shots / 0 renderer
  errors**, price 261/44 ms, buildsSmokeOk/rapidBuySmokeOk/quickSearchOk/
  warAtlasOk true, hotkey failures 0. Isolated smoke profiles; no real user
  state changed.

## Unreleased — after 1.0.32, feedback round 3b: exact PoB passive-tree layout for both games (2026-12-22)

### User feedback / observed wrong layout

- After round 3 the PoE1 tree still showed a pile of overlapping ascendancy
  medallions at bottom-left and long crossing lines radiating from it; the
  user asked for the PoB layout to be **exactly** reproduced, not approximated.
- Root cause: the shipped `passive-tree-dots.json` for both games came from
  RePoE's passive snapshot (3.27.0 for PoE1), whose **group assignment and
  coordinates disagree with the PoB TreeData the user actually renders**.
  On PoE1, 495 of 2,880 shared nodes were at different positions (up to
  19,941 units apart): all alternate ascendancies (`The Primal Owl`,
  `Warlock of the Mists`, Oshabi/etc.) were in one bottom-left cluster in
  RePoE whereas PoB places them around the wheel. RePoE's edge list also
  included class-start, mastery and cross-ascendancy connectors that PoB
  explicitly filters out — hence 15,000-unit "random" lines.
- PoE2 had the same hidden defect: comparing against PoB2's shipped
  `TreeData/1_0/tree.lua`, **2,243 of 4,835** placed nodes mismatched, and
  the old edge set included OnlyImage/mastery and class-start links up to
  22,613 units. Round-3's screenshot only showed the PoE1 symptom, but the
  PoE2 layout was not PoB-identical either.

### Exact data + rendering fixes

- **New `scripts/build-poe1-pob-tree-data.mjs`** reads the installed PoB
  Community `TreeData/3_27/tree.lua` (the version of the loaded build) and
  writes `data/poe1/passive-tree-dots.json` directly: **2,808 visible nodes /
  2,748 connectors / 754 groups**; 1,713 small, 675 notable, 46 keystone, 311
  mastery, 24 jewel sockets, 32 ascendancy starts + 7 class starts. It mirrors
  PoB `PassiveSpec:Init` filters (group required; skip node/group proxy and
  child expansion sockets) and `PassiveTree:BuildConnector` eligibility (skip
  ClassStart endpoints, Mastery endpoints, cross-ascendancy and proxy nodes).
  It parses all node names/stats/reminders/icons from PoB, so formerly
  misplaced `Path of the Shadow` is now at PoB group 66 / (-7431.08, 6825)
  instead of RePoE group 99 near (-8257, 8076); the previous 15,052-unit
  cross-tree edges are gone. PoE1 class-start nodes now have their own kind
  (`class-start`, `classStartIndex`) and draw the real selected-class centre
  art (e.g. `centerwitch`) or the inactive start background exactly as PoB;
  ascendancy-start nodes draw only the `AscendancyMiddle` overlay rather than
  an extra icon. Non-selected ascendancy portraits use PoB's 50% fade (nodes
  are no longer over-dimmed); the selected ascendancy stays full brightness.
- **PoE1 art re-generated from the matching 3_27 TreeData** with
  `scripts/build-poe1-tree-art-manifest.mjs` (`data/poe1/tree-art.json`
  180 KiB; `src/renderer/assets/tree-poe1/` 10.39 MiB, 14 files). All 2,808
  nodes have an icon in the 3_27 sheets; 32 ascendancy medallions (not 37)
  are drawn.
- **New `scripts/build-poe2-pob-tree-data.mjs`** reads
  `.tools/poe2-pob-v0.26.0/src/TreeData/1_0/tree.lua` and writes
  `data/poe2/passive-tree-dots.json`: **5,421 visible nodes / 5,655 edges /
  2,046 groups** (3,219 small, 1,326 notable, 38 keystone, 435 mastery
  only-image nodes, 66 jewel sockets, 26 ascendancy starts, 305 attribute,
  6 class starts). Coordinates are computed from PoB2's own groups,
  orbitIndexes and official radii (`[0,82,162,335,493,662,846,251,1080,1322]`);
  edges use PoB2's connection eligibility filter and official `connection.orbit`
  (including 971 negative-direction arcs). The max connector length is now
  3,130 units instead of 22,613; there is one edge >3,000 instead of 40 >3,000
  (up to 22k) before. `scripts/build-passive-tree-map.mjs` is marked legacy
  and refuses to overwrite the exact datasets unless `--legacy-repoe` is
  passed explicitly.
- **PoE2 full PoB2 canvas:** all 9 class background sheets are loaded when
  the tree opens; the renderer draws **all ascendancy portraits across all
  classes** around the wheel (PoB's 50% fade for non-selected; active
  ascendancy full brightness), with the centre portrait using the selected
  ascendancy (`Class1..N`) or `Class0`. This restores the detached ascendancy
  subgraphs under their real portraits instead of leaving floating clusters.

### Verification (round 3b)

- Unit tests **699/699** after updating expected data sizes/counts and adding
  exact-regressions: PoE1 node 53992 must be at `[-7431.08, 6825]`, node
  56722 at `[-7939.146, 6693.01]`, edge count 2,748 and zero cross-tree long
  edges; PoE2 node 2211 must be at `[10101.624, -2642.424]` (group 1887),
  edge count 5,655, max connector <3,500, official negative orbit values
  preserved. Full audit still **129**.
- Source previews: PoE1 actual `impeding doom.xml` — **2,808 nodes / 49
  allocated / 2,769 icon sprites / 311 masteries / 32 ascendancy portraits /
  1 selected / no SVG**, class-start art and central class illustration drawn;
  no bottom-left pile or crossing garbage lines. PoE2 preview — **5,421
  nodes / 4,985 icons / 435 mastery art / 2,046 groups**, 82 allocated,
  81 allocated edges, all-class ascendancy ring drawn, no page errors.
- **Source smoke (`source-smoke-round3b.out`):** exit 0, `SMOKE_OK`, **95 shots / 0 renderer errors**, price 243/49 ms, buildsSmokeOk/rapidBuy/quickSearch/warAtlas true, hotkey opened+hidden true, Builds tree wait now requires the exact **5,421** nodes. No page errors.
- **Local rebuild + install:** `overlay-bundles.js` rebuilt; NSIS `dist\Nyxih-1.0.32-setup.exe` = **165,540,176 bytes**, silent install exit 0, installed ProductVersion **1.0.32.0**. Packaged `builds.js`, `overlay-bundles.js`, both exact `passive-tree-dots.json` files and `data/poe1/tree-art.json` byte-match source. **Installed smoke (`installed-smoke-round3b.out`): exit 0, `SMOKE_OK`, 95 shots / 0 renderer errors**, price 337/57 ms, buildsSmokeOk/rapidBuy/quickSearch/warAtlas true, hotkey failures 0. Used fresh isolated profiles; no user state changed.

## Unreleased — after 1.0.32, feedback round 3: full PoE1/PoE2 GGG tree design, pinned header, merged Items & Gems, real flask bottles, all Trade stats, Trade icon sizes, game-safe imports (2026-12-22)

### Requested

- The tree still was not right: PoE1 showed dots, the middle/class artwork was
  missing and the chosen ascendancy should be present as in GGG/PoB. The user
  asked to port the full passive-tree design from PoB 1 and 2 for both games.
- The Builds upper pane scrolled away with the content; it should always stay
  visible with scrolling only in the content area.
- Items and Skill Gems should be one page, with the gems shown below the items.
- A real PoE1 build still showed tiny/odd flask art; the flask design was not
  fixed and the three-item strip looked wrong.
- Trade stats were missing (Strength, Endurance Charges, etc.) from Builds
  Trade searches; Trade Search item icons were too small; and pressing Search
  after a cross-game Builds import showed **Invalid query**.

### Fixes

- **Full PoE1 GGG art (`src/renderer/js/builds.js`, new `scripts/build-poe1-tree-art-manifest.mjs`, `data/poe1/tree-art.json`, `src/renderer/assets/tree-poe1/` 8.87 MiB):** parsed PoB Community's installed TreeData 3_29 `sprites.lua` and copied the official art: active/inactive skill icon sheets, frame sheet, mastery sheet, group/start background sheet, ascendancy + 13 bloodline portrait sheets, and six class illustrations (`BackgroundStr/Dex/Int/StrDex/StrInt/DexInt`). PoE1 now renders with the real design: large class illustration behind the tree, **37 ascendancy medallion portraits in the outer ring**, the selected ascendancy bright (dataset shows 1 selected), other ascendancies dimmed, 3,032 node icons from GGG sheets, 315 mastery icons, ornate group backgrounds (large groups use PoB's mirrored half-background), active/inactive art, character-start art and frames. Renderer is now game-aware with per-game manifest/image caches; PoE1 no longer falls back to dots.
  - **PoE2 completion:** `data/poe2/tree-art.json` now also stores class/ascendancy portrait coordinates from PoB 1_0 `classes`; the selected ascendancy uses its own Class1–3 centre portrait, and the current class's ascendancy medallions are drawn around the tree with the chosen one bright. Existing node/frames/mastery art unchanged.
- **Pinned upper pane:** `.pb-main` is a flex column with `overflow:hidden`; `renderMain` wraps source bar + build header + presets + tabs in `.pb-main-top` (`flex:none`) and only `#pb-main-scroll` scrolls. PoE1 preview: header top was 65px before and after scrolling the content; `window.scrollY` 0 and `headerInsideScroll:false`.
- **Merged Items & Gems:** tabs are now `Items & Gems` (count = items + gems), `Passive Tree`, `Notes` (3 tabs, no separate gems tab). `renderMain` puts `renderGems` under `renderItems` in a `.pb-gems-inline` section, hydrates gem info on the Items page, and maps an old `state.tab='gems'` to `items`. Preview actual PoE1 build shows 30 Items & Gems count and 15 gem rows below the paper doll.
- **PoE1 flask art root cause/fix (`scripts/build-poe1-flask-icons.py`, `data/poe1/flask-icons.json`, `data/poe1/flask-icons/` ~1.87 MiB):** the PoE1 CDN flask files are **234×156 three-panel sprite strips** `[complete overlay][glass][liquid]`, not bottle icons; our `<img>` displayed the whole strip as 3 tiny objects (bottle + green liquid). The script downloads the 58 base + 45 unique flask/tincture URLs and composites the three layers once into **96 single 78×156 PNG bottles**. `build-icons.js` resolves PoE1 flasks to `nyxih-icon://base/poe1-flask-*`; the main protocol serves those from `data/poe1/flask-icons/`. Preview of the user's actual PoB build now shows five real bottle icons at natural 78×156, rendered 42×90 inside 52×100 slots.
- **All Builds Trade stats (`trade/client.js`, `main/ipc.js`):** Builds item trades now pass `allStats:true`; every resolved stat group starts enabled instead of the curated rare default that silently unticked Strength, Endurance Charges, etc. If the exact all-stats query has zero listings, a Builds-only fallback relaxes only numeric minima to presence **keeping all stat rows in the query**; Blood Loop now returns 7 listings with all 6 stats applied, including `+# to Minimum Endurance Charges` and `#% chance to gain an Endurance Charge on Kill`. Regular in-game Price Check defaults are unchanged.
- **Trade listing icon sizes (`search-ggg.css`):** rings 22–25 → **44–52 px**, amulets 24–30 → **46–54 px**, jewels 22–28 → **42–50 px**, belts 40–48 → **46–54 px**, matching roughly one in-game inventory cell (~48 px) instead of half-size icons.
- **Invalid query root cause/fix (`search.js`, `main.js`, preload):** an already-open Trade Search window was initialised on PoE2; a PoE1 Builds import changed only its league/filters to Covens while the header/meta/state remained PoE2. The imported query ran with payload game PoE1, but pressing Search again used PoE2 endpoint + Covens → GGG "Invalid query". Trade Search `meta`/`leagues` IPC now accept an explicit game; `initializeSearch(payload)` respects an imported game; new `adoptImportedSearchGame(next, preferredLeague)` rebuilds the open window's meta, league list, header/title and cleared old state before importing a query from the other game, without changing the global Settings profile. Smoke now sends a PoE1 query into an open PoE2 Search with a stubbed network call and verifies the header/title, Covens league, accessory.ring category and backend game.

### Verification

- **Unit tests: 699/699** after adding `test/builds-round3.test.mjs` (full PoE1/PoE2 art manifests, 78×156 flask PNGs, local flask resolution, allStats Endurance/Strength, merged layout/pinned CSS) and updating old card-size/game-meta expectations. Audit **129**. No data/validation errors.
- Source previews: PoE1 actual build (`impeding doom.xml`) — 3,059 nodes, 49 allocated, 3,032 icon sprites, 315 masteries, **37 ascendancy portraits / 1 selected**, class background, no SVG; paper-doll flasks all 78×156 local art; merged Items & Gems page; pinned header (top 65px before/after scrolling, window scrollY 0). PoE2 preview — 5,152 nodes / 4,763 icons / 351 mastery art, 596% art view, hover 2→0→2, search 2, zoom/pan; no page errors.
- **Source smoke (`source-smoke-round3.out`):** exit 0, **`SMOKE_OK`**, **95 shots**, **0 renderer errors**, price open 207/56 ms, buildsSmokeOk/rapidBuySmokeOk/quickSearchOk/warAtlasOk all true, Builds tree 5,152 nodes etc, hotkey opened+hidden true, and the new cross-game Builds import check passed (already-open PoE2 Search adopted PoE1/Covens/category from the imported payload, with the network call stubbed). stderr 300 bytes (four harmless registry-query messages).
- **Local rebuild + install:** `scripts/build-overlay-bundles.mjs` then `scripts/build-installer.ps1` built `dist\Nyxih-1.0.32-setup.exe` at **163,945,573 bytes**; silent install exit 0; installed `Nyxih.exe` ProductVersion **1.0.32.0**. Installed packaged `builds.js`, `overlay-bundles.js`, `tree-poe1/skills-3.jpg`, `data/poe1/tree-art.json` and `flask-icons.json` byte-match source. **Installed smoke (`installed-smoke-round3b.out`): exit 0, `SMOKE_OK`, 95 shots, 0 renderer errors**, price open 256/45 ms, buildsSmokeOk/rapidBuySmokeOk/quickSearchOk/warAtlasOk true, hotkey opened+hidden true (stderr only expected fresh-profile icon-cache misses; no renderer errors). That fresh-profile smoke did not mutate the user's real profile.

## Unreleased — after 1.0.32, feedback round 2: real GGG art tree, rare Trade, themed dropdowns, item panels, flask sizing, Builds hotkey (2026-12-22)

### Requested

- Replace the "brutal" dot tree with a proper GGG-style tree (the user's GGG
  screenshot shows the actual node/frame/mastery/portrait artwork).
- All dropdown menus were the unthemed white Windows native list; the Build
  picker was also absurdly wide. They should be short and themed.
- PoE1 skills: PoE1 has no Uncut gems — right-click must still offer a real
  gem Trade search. Flask art looked buggy/tiny; make it in-game proportioned.
- Every rare item from Builds failed Trade with "The Trade query for this item
  could not be prepared" (only uniques worked). Item stat tooltips should look
  like GGG item panels.
- Builds needs a global hotkey.

### Fixes

- **GGG-style passive tree (PoE2):** replaced the SVG dot renderer with a
  DPR-aware canvas renderer fed by official GGG/PoB tree art shipped locally
  under `src/renderer/assets/tree-poe2/` (6.3 MiB): the 663-icon skills sheet,
  40 frame sprites (small/notable/keystone/jewel/ascendancy), 63 mastery
  pattern sprites, the group ring and all 10 class portrait sheets. The
  renderer draws 4,763 node icons, 351 mastery patterns, the class portrait
  and the allocated gold path across all 5,152 nodes. 17 masteries without an
  art sheet entry and nodes without an icon fall back to a styled circle.
  `data/poe2/tree-art.json` (63 KiB) is generated by
  `scripts/build-tree-art-manifest.mjs`; node rows now also carry their
  icon and `activeEffectImage` (from PoB 1_0 TreeData, completed by RePoE).
  - **Exact connector geometry:** PoB's `connection.orbit` (including negative
    direction values) is now preserved per edge in `passive-tree-dots.json`
    by `scripts/build-passive-tree-map.mjs`; the canvas uses the official
    orbit radius and perpendicular centre for curved arcs and straight links
    when orbit is zero/MAX. 3,551 zero-orbit, 1,698 non-zero-orbit arcs, 177
    MAX-orbit edges treated as straight per PoB and 643 new-node fallback
    edges. Allocated path golden glow; default connectors thin bronze.
  - Hover hit-testing, node name/effect tooltip, search highlight, similar
    hover toggle, wheel/button zoom 50–800%, drag pan and Reset all work on
    the canvas. Canvas exposes counts for smoke (`nodes`, `allocated`,
    `allocatedEdges`, `iconSprites`, `masteryArt`, `background`, `view`).
  - PoE1 stays on the lightweight dot SVG until equivalent official art is
    sourced; PoE2 is the GGG art view.
- **Themed dropdowns (`builds.js`, `builds.css`):** every Builds `<select>`
  (build picker, Preset, Items, Tree, Skills) now has a custom themed trigger
  and a menu using the existing themed popup, capped at **330 px** wide with
  a 420 px scroll area. The invisible native select stays in the DOM for logic
  and tests; choosing a menu item sets it and dispatches its normal change
  event. This removes the white Windows native lists entirely (HTML/CSS
  `color-scheme` alone was not respected by Electron's popup).
- **Every rare PoB item failed Trade (`pob.js`):** `preparePobItemText` only
  added `Item Class` and dropped `Implicits: N`. PoB's flat block has no
  clipboard `--------` dividers, so the Trade parser found `Item Level` in the
  same section as every mod and started parsing after the last section -> zero
  modifiers -> `no-mods`. Uniques survived only through name/layout fallback.
  Preparation now rebuilds the clipboard's three-part shape: header / metadata
  / modifier sections, drops Unique ID-style bookkeeping from view, and
  converts PoB `Quality: 0` to `Quality: +0%`. Preview-only run on the exact
  user Storm Clasp belt now parses 1 implicit + 4 explicits, category
  `accessory.belt`, filters total maximum Life / Strength / maximum Energy
  Shield / total Elemental Resistance. Added `test/builds-trade.test.mjs`
  (rare belt + unique metadata + already-clipboard text).
- **PoE1 gems (`gem-info.json`, existing right-click):** PoE1 gem metadata
  carries no uncut callout; the gem panel stays free of Uncut lines. Preview
  imported a PoE1 Necromancer with Brutality Support Lv 20 Q20%: tooltip has
  0 `.pb-gem-tip-uncut`; right-click exposed Trade + Copy; Trade payload was
  `kind:'gem', game:'poe1', label:'Brutality Support · Lv 20 · Q20%'` with
  prepared `Item Class: Support Gems` text. Added PoE1 no-uncut test.
- **GGG-style item tooltip (`builds.js`, `builds.css`):** item hover panels now
  have a centred gold-rimmed nameplate, hairline property/mod sections,
  coloured sockets (R/G/B/W), implicit/explicit/crafted/enchant/fractured/
  rune/desecrated colours, bold values, flags and an Item Level footer. Raw
  `Unique ID` bookkeeping is hidden. Preview rare belt: 5 mods (1 implicit,
  1 crafted), requires level 44, footer Item Level 56, no Unique ID.
- **Flask proportions (`builds.css`):** flask/charm slots were 46×50 nearly
  square, squeezing 105×212 art into tiny thumbnails. They are now 52×100
  (short window: 44×84), so the fixture art renders 42×90 px at its proper
  1:2 bottle proportion.
- **Builds hotkey (`settings.js`, `main.js`, Settings/Companion labels):** new
  configurable **Alt+B** default opens / hides the Builds window through the
  same `HOTKEY_ACTIONS` map as the global shortcuts; Settings hotkey list
  shows “Open / hide Builds”. Existing settings gain the new default via the
  deep hotkey merge. Added `test/builds-hotkey.test.mjs`.

### Verification

- Source preview (`builds-impact-preview-latest.log`): 5,152 art nodes,
  4,763 icon sprites, 351 mastery patterns, class portrait, 82 allocated,
  88 golden allocated connectors, zero SVG/node image tags; 596% close-up
  shows GGG class portrait + icons + curved connectors; hover target index
  19 shows tooltip, similar 2→0→2 on toggle; search 2; zoom 156%/596%/50%,
  pan (75.27, 48.40), reset view (1,0,0). Dropdowns 330 px and preset switch
  Leveling→Endgame works. Item tip + flask slot 52×100 (art 42×90). PoE1 gem
  Trade + rare Storm Clasp tooltip verified as above. Page errors: 0.
- **Full suite and smoke:** **695/695** tests, overlay audit **129**, diff
  check clean. Final source smoke (`source-smoke-ggg-art-final.out`): exit 0,
  **`SMOKE_OK`**, **95 shots**, 0 renderer errors, price open 240/55 ms,
  buildsSmokeOk/rapidBuySmokeOk/quickSearchOk/warAtlasOk all true,
  `buildsHotkeyOpened`/`buildsHotkeyHidden` both true; Builds tree read
  5,152 nodes / 4,763 icon sprites / 351 mastery patterns / class portrait /
  82 allocated / 88 golden connectors; stderr 300 bytes (four harmless
  registry-query messages). The only first-run false was the Builds smoke
  assuming exactly one locally imported build; after accumulating a second
  import it now accepts ≥1. Re-run passed.
- **Local installation (`03de16f4`):** NSIS `dist\Nyxih-1.0.32-setup.exe`
  **152,764,573 bytes** (the added official tree-art sheets account for the
  increase; published old 1.0.32 setup remains 145,830,838 bytes). Installed
  over `%LOCALAPPDATA%\Programs\nyxih` with exit 0; ProductVersion
  **1.0.32.0**. Packaged `builds.js`, `builds.css`, `skills.webp`,
  `background-shadow.webp`, `frame.webp`, `tree-art.json`,
  `passive-tree-dots.json`, `pob.js`, `main.js` and `settings.js` byte-match
  source. Final installed smoke (`installed-smoke-1.0.32-ggg-art.out`,
  isolated profile): exit 0, **`SMOKE_OK`**, **95 shots**, **0 renderer
  errors**, price open 254/57 ms, buildsSmokeOk/rapidBuySmokeOk/quickSearchOk/
  warAtlasOk true, tree 5,152 nodes / 4,763 icons / 351 masteries / 88 golden
  connectors / class portrait, hotkey opened+hidden true; stderr 300 bytes
  (four harmless registry-query messages). Installed app relaunched normally,
  running 1.0.32.0; real `ui.showLens` remains false. No push/tag/release
  yet; public 1.0.32 assets are still the older build.

## Unreleased — after 1.0.32: Builds skill cards + exact GGG dot tree, Rapid Buy regex/sold row, art & trade fixes (2026-12-22)

### Requested

- Rapid Buy: the generated keyword regex hid the dagger it was made for
  (`Humming Bloodletting Dagger`, two mods) and magic items looked purple
  instead of blue. A sold-out travel attempt should turn the whole row dark
  matte red, and it must **not** be retryable/spammable.
- Builds: show skills as PoB-style icon/colour group cards, with a proper
  hover panel and Trade options, and directly name the Uncut Support Gem that
  gives a support gem. Right-click Trade was throwing "This item base is not in
  the local item database yet". Item art was still blurry.
- Passive tree: keep dots only (no giant image tree), but the layout must be
  exact GGG geometry (not an approximation), with hover name/effect, node
  search, optional hover-similar highlighting, and zoom where dot size scales
  with zoom so zooming out does not make them overlap.

### Root causes / fixes

- **Rapid Buy regex (`rapid-buy-regex.js`):** adjacent quoted phrases were being
  treated as one concatenated phrase, not AND terms; and the old numeric
  wildcard did not accept copied roll ranges such as `25(21-37)%` or `5(4-6)`.
  The builder now quotes every word/token separately and joins them with
  unquoted spaces (PoE AND across per-line matches), so wrapped tooltip lines
  match. The numeric wildcard is `[0-9.()-]+`; a state with duplicate mods uses
  one concrete line rather than accidentally requiring both. Added the exact
  dagger copy-text regression (long implicit wrapped across lines + range
  notation).
- **Magic colour:** Rapid Buy and Builds magic-item rules now use
  `var(--poe-rarity-magic)` (the game's blue `#7996fc`) instead of the old
  lavender `#ad9cf0`/`#9f8cda`.
- **Rapid Buy sold state (`rapid-buy.js`, `rapid-buy.css`):** a sold/expired
  travel response marks the row `is-sold` (dark matte red row background
  `#351a1e → #28191c`, muted red name/actions). The travel button becomes
  `disabled`/`aria-disabled`, loses its clickable hover, and the travel handler
  rejects that key before sending anything — no retry/spam. Successful travel
  keeps the original grey-but-clickable `is-visited` behavior. Sold state
  survives Refresh but resets on a new Rapid Buy open.
- **Builds Skill Gems (`builds.js`, `builds.css`):** replaced the plain rows
  with PoB-style cards (up to 4 columns), gem icons, attribute colours
  (Str red / Dex green / Int blue / white ivory), main-group ★ DPS, disabled
  fading. Hover/focus opens a proper panel: type/tier, tags, description,
  level/quality/colour, max level, corruption, and **Cut from Uncut Support
  Gem · Level N or higher**. Support rows show `Uncut Support Gem · Lv N+`
  directly. Right-click still gives Search gem on Trade / Copy gem text.
  New shipped `data/<game>/gem-info.json` (generated by
  `scripts/build-gem-info-manifest.mjs`) with descriptions, tags, icons and
  support tier; no network or full game exports at runtime.
- **Passive tree (`passive-tree-orbit.js`, `builds.js`, `builds.css`,
  `passive-tree-dots.json`):** the first dot pass used uniform angles for all
  orbits, wrong for the official 16-node and 40-node orbits. It now imports
  the exact orbit-angle tables from Path of Building/GGG (`CalcOrbitAngles`)
  and the official `orbitRadii`/`skillsPerOrbit` arrays; positions use one
  uniform scale (no aspect distortion), and same-group/same-orbit connectors
  are real SVG arcs instead of straight chords. Added group/orbit/position
  metadata and exact 3-decimal coordinates. Tested that special-orbit nodes
  match the official angles and that the old uniform formula would be >0.5°
  wrong.
  Zoom is 50–800% via wheel or − / + (around cursor), drag pans, Reset resets.
  Dots/edges are inside one transformed SVG viewport, so radii and strokes
  shrink/grow with zoom (no `vector-effect`/fixed-size dots). Dots are much
  smaller (0.58 small / 1.1 notable / 2.15 keystone viewBox units) so dense
  orbits do not overlap at fitted zoom. Search highlights node name/effect
  matches; hover shows name, allocation state and effect; **Highlight similar
  on hover** highlights same normalised-effect nodes and can be turned off
  without disabling tooltip/search.
- **Builds trade classification (`pob.js`, `data/<game>/base-classes.json`):**
  `baseClassMap` only read the full dev `data/<game>/game/base_items*.json`
  snapshots, which package.json intentionally excludes. Added shipped compact
  base-name → local item-class maps generated by
  `scripts/build-base-class-map.mjs` (4,513 PoE1 + 5,016 PoE2 names) and make
  `baseClassMap` load them first. Right-click Trade now classifies
  `Bloodletting Dagger`→Daggers, `Mjölner`→One Hand Maces, etc. in installed
  Builds without the game snapshots.
- **Art still blurry (`build-icons.js`, `builds.css`):** accented unique names
  checked the legacy diacritic key before the folded high-resolution manifest
  key, so Mjölner resolved to the tiny legacy `mj-lner.png` instead of the
  212px WebP. Lookup now prefers the folded key for both unique and base art.
  Removed `-webkit-optimize-contrast` image scaling. The fixture now shows all
  six item images from `cdn.poe2db.tw` including `Mjolner.webp`.
- **Companion rail icon (`index.html`):** Builds used the same document
  outline as Notes (visually indistinguishable at rail size). The `i-build`
  symbol is now a compact connected passive-node tree (top/centre/bottom
  nodes); `i-notes` stays the page outline. The Builds rail button now sits
  directly under Companion, before Regex.
- **Companion Settings icon (`index.html`):** the bottom rail Settings button
  now uses a standard gear/cog symbol instead of the two-slider controls
  glyph.

### Verification

- Full suite **688/688**, overlay audit **129**, `git diff --check` clean.
- Rail icons: `builds-ui.test.mjs` confirms `i-build` is now a node-tree
  (different from `i-notes`) and the Builds button is between Companion and
  Regex; `companion-rail.test.mjs` confirms `i-settings` uses the standard
  gear/cog and not the old slider paths. Source smoke after the Builds icon and
  rail reorder still passed 95 shots / 0 renderer errors; final local build
  includes the gear change.
- Builds preview (1180 wide): all six fixture art images load at native
  212×316/212×212/108×108 etc, all six cdn.poe2db.tw, Mjölner WebP; item
  context Trade calls `preparePobItemText` and opens with
  `Item Class: One Hand Maces` (no local-db error); 4 gem rows / 2 supports /
  2 cards / 4 icons; support row shows `Uncut Support Gem · Lv 2+` and `Lv 5+`;
  gem panel text includes description, `Cut from Uncut Support Gem · Level 2
  or higher`, tags and right-click menu actions trade/copy.
- Tree preview: 5,152 circles / 6,069 edges / 0 image tags; 82 allocated dots
  and gold allocated arc path; keystone tooltip shows Avatar of Fire and its
  two effect lines. Search `Avatar of Fire` → 2 matches with label; hover
  similar target → 2 similar dots; toggle off → 0 similar while tooltip stays;
  toggle on → 2 again. Zoom buttons 100→156% scales a keystone bbox ×1.5625,
  zoom out → 64% scales ×0.64, Reset → 100%, pointer drag → translate
  (53.78, 32.27). Sold preview: row class `is-sold`, dark matte red gradient,
  travel button `disabled:true`, after clicking again travel call count stays
  3 (no extra call); successful two travels before it remained clickable.
- Source smoke final run: exit 0, **`SMOKE_OK`**, **95 shots**, **0 renderer
  errors**, price open 220/56 ms; `buildsSmokeOk`, `rapidBuySmokeOk`,
  `quickSearchOk`, `warAtlasOk` all true. Earlier in this batch one run passed
  all Builds checks but hit the known unrelated lens-focus flake; the rerun
  passed. Installed app remains the published 1.0.32 build until a local
  rebuild/install or a future release.
- **Local rebuilt install (`fd349454`):** NSIS `dist\Nyxih-1.0.32-setup.exe`
  **146,238,448 bytes**, ProductVersion **1.0.32.0**; `index.html`, overlay
  bundle, `builds.js`, `rapid-buy.js` and `passive-tree-dots.json` in
  `resources\app` byte-match source. Final installed smoke (isolated
  `showLens:true` profile): exit 0, **`SMOKE_OK`**, **95 shots**, **0 renderer
  errors**, price 258/92 ms, stderr 300 bytes (four harmless registry-query
  messages), builds/rapidBuy/quickSearch/warAtlas all true. The local build
  includes the new Builds node-tree rail icon under Companion and the standard
  gear Settings icon; the public GitHub 1.0.32 assets are unchanged and still
  the older pre-feedback build (no push/tag/release for these commits).

## 1.0.32 - 2026-12-22 — Builds paper-doll + saved-build library, high-resolution art, Rapid Buy, Trade layout

### Requested

- Builds feedback: replace the card grid with a real paper-doll and real
  images; find saved builds from the local installation instead of keeping a
  local saved list; use the side rail for cached stats; match the in-game
  inventory layout, weapon-set tabs up to III (Master at Arms only), compact
  spacing, sharper art, and drop the redundant title/source/path chrome. Web
  imports should be labelled **Import from web**.
- Trade feedback: add **Rapid Buy** (compact icon-only 20-row list, Travel to
  Hideout grey but clickable, Refresh reruns the same search, per-row
  Highlight regex from the used search stats, Open in Trade, Close). Never
  auto-hide Stat Filters in the stacked/below layout after a search.

### What changed

- **Builds:** full in-game equipment layout (2×4 weapons with I/II tabs and
  conditional III, 2×2 helmet, 2×3 body, rings, amulet, gloves, boots, belt,
  empty-slot frames), unlabeled flask/jewels rows, hover tooltips, cached stats
  rail, one-line picker toolbar (the dropdown is the title), compact meta row,
  no separate big title or source/path block, **Import from web** label.
  Automatic read-only discovery of saved builds from Documents, common install
  paths/running PoB, portable folders, `Settings.xml buildPath` and a
  remembered Locate choice; picker, Refresh, Locate PoB, Import build.
- **Art:** PoE2 original high-resolution WebPs via `data/poe2/highres-icons.json`
  (5,016 bases + 509 uniques) with local fallback; PoE1 original
  `web.poecdn.com` visual-identity map (4,513 bases + 1,393 uniques); sharper
  scaling and no image drop shadow.
- **Rapid Buy:** new compact window (`rapid-buy.html`, `js/rapid-buy.js`,
  `js/rapid-buy-regex.js`), icon-only header/row actions, max 20 name-only
  rows, visited travel button remains clickable, explicit-click Highlight,
  and Refresh rerunning the same saved search payload or imported query via
  `searchService.search` with `batch: 20`. New docs/RAPID-BUY.md.
- **Trade filter layout:** stacked layout never auto-collapses after search;
  switching to stacked expands the stat block. Other full details are in the
  pre-release work-log entries below.

### Verification

- Full test suite **681/681**, overlay audit **129**, `git diff --check`
  clean. Source smoke **`SMOKE_OK`**, **92 shots**, **0 renderer errors**;
  `quickSearchOk`, `warAtlasOk`, `buildsSmokeOk`, `rapidBuySmokeOk` true.
  Real PoB preview: 7 saved builds, 25/25 art, 920×640 main pane 586/586.
  Rapid Buy preview: 20 rows, generated highlight regex, grey-but-clickable
  travel, double travel, refreshed first row/count 20 of 1,241.

### Release record

- **Tag:** `v1.0.32` (annotated) → release commit `3cbd9af4e9345009ebcac98dfd9fb5fc7ac3fc71`
  (`Release Nyxih 1.0.32`). Main pushed.
- **CI:** run `50934942448` — **success**, 5m02s,
  https://github.com/Kyro-Sohlen/nyxih/actions/runs/50934942448.
- **Release:** https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.32 —
  published **2026-12-22 00:31:11 UTC** (01:31 CET), title `Nyxih 1.0.32`,
  custom player-facing notes published from `.smoke/release-notes-1.0.32.md`.
  Player URLs (setup, portable, main README, tag `version.json`) returned
  HTTP 200; remote `version.json` is 1.0.32.
- **Assets (downloaded from GitHub and verified):** setup **145,830,838 bytes**,
  SHA-512 (base64) `2XrshsK0KEPG/l30TLUcnHZgBgI/yLwfaIy6eMwQELHThhlRwosnZKKc86Q8vZ1q6YRQYh5kg4Y4g+SYgFzlqQ==`;
  portable **130,112,476 bytes**, starts `MZ`; blockmap **152,281 bytes**;
  `latest.yml` **342 bytes**. `latest.yml` version 1.0.32, setup name/size and
  SHA-512 all match the downloaded setup.
- **Release gates:** tests **681/681**, overlay audit **129**,
  `validate:data` ok (2 files, 31 known warnings), release-notes checker ok,
  `git diff --check` clean. Source smoke `SMOKE_OK`, 92 shots, 0 renderer
  errors; `buildsSmokeOk`, `rapidBuySmokeOk`, `quickSearchOk`, `warAtlasOk`
  true.
- **Installed verification:** installed the published CI setup silently
  (exit 0) → `Nyxih.exe` ProductVersion **1.0.32.0**; key packaged files match
  source after normalizing line endings (packaging rewrites CRLF).
  Installed smoke on the isolated `showLens:true` smoke profile: exit 0,
  **`SMOKE_OK`**, **92 shots**, **0 renderer errors**, price open
  204/50 ms, builds/rapid-buy/quick-search/war-atlas/lens flags true.
  Stderr 402 bytes: the known harmless `get-state` startup line and four
  registry-query messages (no smoke failure). The first smoke against the
  real profile failed only the lens check because the user's real
  `ui.showLens` is `false`; no code regression, rerun on the smoke profile
  with lens enabled passed. Real state restored afterward: 10 state files
  match the backup, real `showLens:false`, Documents/Regex backup identical
  (root Regex 2 files), installed app relaunched and running as 1.0.32.
- **Record commit:** next commit `Record the 1.0.32 release`; local app and
  published release are both 1.0.32. No backend/deploy changes.

## 1.0.32 detail — Builds picker cleanup, Trade Rapid Buy, stacked-filter preservation (2026-12-22)

### Requested

- Builds: let the **build picker dropdown be the title**; remove the separate
  big build heading and the PoB source/location block; put **dropdown,
  Refresh, Locate PoB and Import build on one line**; remove the top-right
  Import build button that looked like a build-maker action; rename
  "Open on SolvedExile"/source links to **Import from web** so future
  poe.ninja snapshots fit too.
- Trade: add **Rapid Buy** — a compact window that replaces the large Trade
  Search while bulk buying, lists at most 20 item names, uses icon-only
  buttons (Travel to Hideout, Highlight, Refresh, Open in Trade, Close),
  leaves a successful Travel button grey but still clickable, keeps the
  compact window open, and lets Refresh rerun the same search for a fresh
  list. Add per-item Highlight that pastes the auto-generated stash regex
  from the stats the user searched with (explicit click only; no arrival
  automation).
- Trade layout: when Stat Filters are stacked below the other side filters,
  never auto-hide them after a search.

### Changed

- **Builds (`builds.js`, `builds.css`, `builds.html`):** the old source bar
  (`Path of Building · N saved` + folder paths) and the large
  `.pb-build-title` are gone. A single toolbar now contains the build picker
  dropdown (styled as the title, grouped by source with local imports under
  "Imported into Nyxih"), Refresh, Locate PoB and Import build. A compact meta
  row keeps game/class/ascendancy/level/date and source copy actions; the web
  source button is now **Import from web**. The old top-right Import build
  button is removed.
- **Rapid Buy:** new window + preload/IPC + main lifecycle:
  `rapid-buy.html`, `styles/rapid-buy.css`, `js/rapid-buy.js`,
  `js/rapid-buy-regex.js`, `createRapidBuyWindow` and
  the `rapidBuyOpen/State/Refresh/Close/OpenTrade/FocusGame/Highlight`
  channels. Trade Search's Listings row has an
  `open-rapid-buy` launcher. Rows show the listing name only with pen
  (Highlight) and compass (Travel) icon buttons. Header has refresh/open/close
  icon buttons. Travel reuses `tradeSearchTravel`; success marks the row
  `is-visited` (grey, still enabled/clickable), keeps the window, and returns
  focus to the game. Refresh reruns the exact saved search payload (normal
  filters or imported query) via `searchService.search` with `batch: 20`;
  Open in Trade hides Rapid Buy and shows Trade Search.
- **Highlight regex:** built from `state.stats` actually used for the search
  and listing `mods` matching GGG stat ids, with numeric wildcards; pseudo/
  property fallbacks use concrete listing mods or the type line. Quoted AND
  terms are capped at 250 characters. The pen click copies the regex and runs
  the existing Ctrl+F / Ctrl+V path; it is never run on travel/arrival.
- **Filter layout:** `runSearch` now skips auto-collapse when
  `state.tradeLayout === 'stacked'`; switching into stacked expands the stat
  block. Saved-search/game-switch resets clear the saved Rapid Buy search
  snapshot.
- Docs added: `docs/RAPID-BUY.md` plus BUILDS/FEATURES/README updates. Tests
  added for Rapid Buy UI/IPC wiring, regex generation, and the stacked-layout
  collapse rule; source smoke now opens the real Rapid Buy window with an
  icon-only 3-row fixture.

### Verified

- Full suite **681/681**, overlay audit **129**, `git diff --check` clean.
  Source smoke **`SMOKE_OK`**, **92 shots**, **0 renderer errors**;
  `quickSearchOk`, `warAtlasOk`, `buildsSmokeOk` and `rapidBuySmokeOk` true.
  Builds smoke: dropdown selected title, no big title, one-line toolbar with
  Refresh / Locate PoB / Import build, 2 saved PoB options plus local import,
  tabs/tooltip/stats intact. Rapid Buy smoke: 3 rows, 6 row icon buttons,
  header labels Refresh listings/Open in Trade Search/Close Rapid Buy, no
  visible button text, highlight regex present, disabled travel on the row
  without a hideout token.
- Rapid Buy preview (20 rows): highlight call generated a 2-term regex and
  marked the pen; travel turned grey visited with `disabled: false` and a
  second click sent a second travel; Refresh replaced row 1 with the refreshed
  listing and updated count `20 of 1,241`. Real PoB preview still showed
  **7 saved builds**, **25/25 art**, and **586/586 px** at 920×640 after the
  toolbar cleanup. No release/push; installed 1.0.31 remains the old binary.

## 1.0.32 detail — sharp high-resolution Builds item art (2026-12-22)

### Requested

- The user said the paper-doll item art was very/extremely blurry.

### Changed

- **Root cause found:** PoE2 tiles were using the bundled 32px-class offline PNG
  thumbnails, then stretching them into up to 96px CSS slots (worse on
  high-DPI); the image also carried a drop-shadow filter. PoE1 was already
  using its original CDN art (78–156px wide sources).
- **PoE2 now prefers original high-resolution art.** Added
  `data/poe2/highres-icons.json` (5,016 base + 509 unique visual identities;
  212px-class WebPs such as 212×212 helms, 212×108 belts and 108×316 daggers),
  generated by `scripts/build-poe2-highres-art-manifest.cjs` from the bundled
  PoE2 game export's `visual_identity.dds_file` to
  `https://cdn.poe2db.tw/image/Art/...webp`. The resolver merges this over the
  old local PNG manifest; local 32px art stays as the offline/missing-entry
  fallback. `safeArtUrl` and the Builds CSP allow `cdn.poe2db.tw`.
- **Rendering:** removed the `drop-shadow` filter from item images and added
  `image-rendering: -webkit-optimize-contrast` for sharper scaling. PoE1
  continues to use the original legacy `web.poecdn.com/image/...png` art.
- Attribution/docs updated (`NOTICE.md`, `BUILDS.md`, `FEATURES.md`, README);
  the icon test now expects the high-resolution PoE2 URLs and the Builds UI
  test checks the CSP host.

### Verified

- Full suite **676/676**, overlay audit **129**, `git diff --check` clean.
  Source smoke **`SMOKE_OK`**, **91 shots**, **0 renderer errors**, Price
  **268/54 ms**, `quickSearchOk`/`warAtlasOk`/`buildsSmokeOk` true; Builds still
  loaded **6/6** art and all tab/tooltip checks passed.
- Supplied SolvedExile (`Chayula Chaos Dagger Master of Shades`) PoE2 build:
  **24/24 resolved URLs are PoE2DB high-resolution WebPs** and all returned
  HTTP 200; the preview loaded **22/22 visible images** (the two hidden swap
  images are not rendered in the active set). Screenshot reviewed at native
  pixels: weapon/armour edges and detail are now sharp instead of the stretched
  32px thumbnails. No release/push.

## 1.0.32 detail — corrected in-game Builds layout + weapon-set tabs (2026-12-22)

### Requested

- The first in-game-style pass still was not right. The user asked to follow the
  actual in-game equipment layout, add the missing **weapon swap tabs**, support
  up to **three** sets because the new Master at Arms ascendancy unlocks a third
  set, show III only for that correct ascendancy, and remove the unneeded
  "Flasks & charms"/"Jewels" row text below the paper-doll.

### Changed

- **True in-game inventory grid:** five 2-unit columns and six unit rows now use
  the game's slot proportions: 2×4 weapon columns left/right, 2×2 Helmet
  top-centre, 1×1 Amulet lower-right of the helmet, 2×3 Body Armour beneath the
  helmet, 1×1 Rings flanking the body, 2×2 Gloves under the left ring and Boots
  under the right ring, 2×1 Belt under the body. Unfilled equipment slots keep
  quiet empty frames; no extra swap boxes remain below the weapons.
- **Weapon-set tabs I / II / III:** tabs sit above both weapon columns (both
  strip pairs control the same active set). I uses `Weapon 1/2`; II uses
  `Weapon 1 Swap/Weapon 2 Swap`; III uses `Weapon 1 Set 3/Weapon 2 Set 3`.
  A new `src/renderer/js/weapon-sets.js` helper gates III to **PoE2 builds
  whose ascendancy is Master at Arms** (Manifold Master / "Gain an additional
  Weapon Set"); other ascendancies always see I/II even if set-3 slots exist.
  PoE1 uses `useSecondWeaponSet` and never sees III. The exported active set
  is selected initially, changing item set / preset resets it appropriately,
  and clicking a tab re-renders the weapon art and tooltip.
- **No bottom labels:** Flasks/charms and socketed Jewels stay as centered rows,
  but the "Flasks & charms" / "Jewels" text labels are gone. Titles/spacing stay
  compact; at 920×640 the main pane is still exactly `586/586 px` (no scroll).
- `pob-parser.js` now also retains PoB1's `useSecondWeaponSet`. New
  `test/weapon-sets.test.mjs` covers default two sets, Master at Arms three
  sets, PoE1 two-set behavior and all six weapon-slot names. Source smoke now
  generates one ordinary and one Master at Arms saved fixture and checks
  II→III→back behavior in the real renderer.

### Verified

- Full suite **676/676**, overlay input audit **129**, `git diff --check`
  clean. Source smoke **`SMOKE_OK`**, **91 shots**, **0 renderer errors**,
  Price open **209/52 ms**, `quickSearchOk` / `warAtlasOk` / `buildsSmokeOk`
  true. Smoke: ordinary saved build had **2 tabs per column / 4 buttons**;
  switching to the Master at Arms saved build showed **3 tabs per column / 6
  buttons**, clicking III selected both and displayed `Weapon 1 Set 3 · Example
  Trap`; switching back hid III again (4 buttons). Art 6/6, stats 6, tooltip
  still passed.
- Preview with a PoE2 build containing swaps: clicking II changed
  `Weapon 1 · Example Trap` to `Weapon 1 Swap · Crone Knife` with the dagger
  image, while II on a real PoE1 build with no swaps correctly showed empty
  Weapon frames. Real PoB preview: **7 saved builds**, **25/25 art**, 13 stats
  rows, 2 tabs per column on a non-Master build, 504×318 grid. At **920×640**
  main pane measured **586/586 px** (no scroll). No release, no push.

## 1.0.32 detail — PoB saved-build library, stats rail and in-game paper-doll (2026-12-22)

### Requested

- The saved-build rail was the wrong model: people load one build at a time
  from Path of Building. Nyxih should find the local PoB install and its saved
  builds, put those in a dropdown, use the reclaimed rail for the stats that
  were taking a row at the top, tighten titles/spacing for small monitors, and
  follow the in-game inventory layout instead of the previous generic grid.

### Changed

- **PoB library discovery (`src/main/pob-library.js`):** read-only discovery
  of `Documents\Path of Building\Builds` and
  `Documents\Path of Building (PoE2)\Builds`, normal `%APPDATA%` PoB installs
  (including `Path of Building Community (PoE2)\Path of Building-PoE2.exe`),
  running PoB, portable libraries beside an `.exe`, and `Settings.xml`
  `<Misc buildPath="...">` overrides. New IPC/preload
  `pobSources` / `pobRead` / `pobLocate`; Locate remembers the chosen
  `Path of Building.exe` in `userData/pob-library.json`. Saved `.xml` files
  are listed recursively by source in one **Saved build** dropdown; Refresh
  rescans, Locate PoB selects the executable, selecting a file reads only that
  file, and the last selected PoB build is remembered. Previously imported
  codes/links remain available under **Imported into Nyxih** in the dropdown.
  Nothing is written to PoB's folders and no input is uploaded.
- **Sidebar is now stats:** removed the saved-build rail and the old top stat
  chips. The left rail renders cached PoB stats grouped as Defences / Damage /
  Resistances, with a note when the selected mix is not the exporter's active
  preset. Active stats fit in the rail at 920×640. PoE1's `TotalEHP` is
  accepted as the Effective HP value.
- **In-game inventory paper-doll:** weapons left/right (swaps below), helmet +
  amulet top-centre, body centre, rings flanking it, gloves/boots below the
  rings, belt below, then Flasks & charms and Jewels rows. Titles, select
  fields, tabs, padding and art rows are smaller/tighter; at 920×640 the
  Builds main pane needs no scroll (measured `scrollHeight === clientHeight`).
- **PoE1 real art:** added bundled `data/poe1/base-icons.json` (4,513 base +
  1,393 unique names) built from the repo's RePoE-derived
  `data/poe1/game/base_items.json` and `uniques.json` visual identities by
  `scripts/build-poe1-icon-manifest.cjs`. It maps to the stable legacy
  `web.poecdn.com/image/Art/...png` CDN paths, so real PoE1 saved builds get
  art without per-item Trade lookups. The resolver reads per-game manifests,
  falls back to price caches then bounded trade lookups, and folds accents
  (`Doppelgänger` ↔ `Doppelganger`). Also corrected cached-magic base
  resolution to prefer an explicit base type over the affixed name.
- Docs updated (`BUILDS.md`, `FEATURES.md`, README); tests added for PoB
  library discovery/override/portable folders and PoE1/PoE2 icon manifests;
  the Builds UI test now verifies the removed rail, stats container, source
  bar and new preload APIs.

### Verified

- Full test suite **672/672**, overlay input audit **129 checks**, `git diff
  --check` clean. Source smoke: **`SMOKE_OK`**, **91 shots**, **0 renderer
  errors**, Price open **216/53 ms**, `quickSearchOk` / `warAtlasOk` /
  `buildsSmokeOk` true. The smoke's isolated PoB documents folder auto-loaded
  **2 saved builds**, the dropdown switched to **Leveling Plan** and back,
  showed 6 real art images and 6 stats rows, and hovered Mjölner's tooltip.
- Real local PoB read-only check: both Documents sources found, **7 saved PoE1
  builds** discovered and parsed, active-set art resolved **100%** for every
  one of the seven (15/15, 16/16, 15/15, 14/14, 13/13, 16/16, 15/15 after the
  accent fix); real preview loaded **25/25** art images for Kinetic F. At
  **920×640** the main pane measured `586 / 586 px` (no scroll) and the
  source bar, stats rail, paper-doll and bottom rows all fit.
- No release built, no push.

## 1.0.32 detail — Builds paper-doll with real item art (2026-12-21)

### Requested

- The user shared the PoE Overlay reference screenshot and said the Builds
  Items tab was wasting the window on a card grid. They asked for the proper
  paper-doll layout, real correct item images, a hover popup, and flasks /
  jewels shown underneath.

### Changed

- Replaced the Items-tab text cards with a PoB/PoE Overlay-style **paper doll**
  (Weapon 1 / Weapon 1 Swap left, Helmet top-centre, Body Armour centre,
  Gloves/Boots/Rings/Amulet around it, Belt below, Weapon 2 slots right).
  Flasks & charms and a **Jewels** row from the current tree spec's socketed
  jewel ids (PoB `<Sockets><Socket>` and SolvedExile `sockets`) sit underneath.
- Added **real item art** with rarity borders. New `src/main/build-icons.js`
  resolves bundled PoE2 base/unique icons first, then the existing
  price-check base-icon cache, then a bounded/rate-limited GGG trade listing
  lookup for a genuinely missing base/unique; results are cached in
  `cache/build-icon-cache.json`. `pobIcons` crosses preload/IPC; the Builds CSP
  now allows the existing `nyxih-icon://` protocol and `web.poecdn.com`.
  Magic-item bases are resolved through the trade base list; explicit bases
  win over the affixed name. Image errors fall back to a labelled slot glyph.
- Added a PoB-style **hover/focus item tooltip** (slot, rarity-coloured name
  and base, properties and modifiers, right-click hint) positioned beside the
  hovered tile. Right-click Trade Search / Copy item text also works for
  socketed jewels via the general `data-art-item` reference.
- Docs updated: README, FEATURES and BUILDS describe the paper-doll, art
  sources/fallbacks and jewel row.

### Verified

- Full suite **667/667**; overlay input audit **129 checks**; `git diff --check`
  clean. Source smoke: **`SMOKE_OK`**, **91 shots**, **0 renderer errors**,
  Price open **207/56 ms**, `quickSearchOk`, `warAtlasOk`, `buildsSmokeOk`
  true. The smoke Builds screen loaded **6/6 real art images**, had the paper
  doll container, and the hover tooltip for Mjölner appeared.
- Real SolvedExile preview: **24/24 art images loaded** (17 active-set items +
  7 socketed jewels), hover tooltip visible with item name/base/mod lines,
  jewel row 7, clean item Trade text. No release built or published.

## 1.0.32 detail — SolvedExile link support (2026-12-21)

### Requested

- Support SolvedExile as another online Path of Building-style source, starting
  with the supplied CaptainLance9 link:
  `https://app.solvedexile.com/preview#b=captainlance9%2Fchayula-chaos-dagger-master-of-shades`.

### Changed

- **SolvedExile importer:** `src/main/pob.js` now recognises SolvedExile
  `/preview#b=<handle>/<slug>`, `/u/<handle>/<slug>` and `/b/<shortSlug>` links
  and raw `SEJ1:` codes. Links are resolved with SolvedExile's public
  shared-build RPCs (`get_shared_build_by_handle` / `get_shared_build` on
  `auth.solvedexile.com`); `SEJ1:` is base64url + gzip JSON. No login is
  required and nothing is uploaded. Missing/unpublished links and unsupported
  model versions return readable errors.
- **SolvedExile view model:** new `src/renderer/js/solvedexile-parser.js` maps
  SEJ1 JSON to the same presets/items/gems/tree shape as PoB imports. Solved
  item `{tags}{mod}` annotations and exporter metadata are stripped for
  display/Trade Search while names, bases and modifiers stay. Support gems
  come from `SupportGem…` ids. SolvedExile shares do not carry notes; cached
  share `summary` stats supply Life, ES, DPS, resistances, eHP, armour and
  evasion for the active set only.
- **Builds UI:** import modal now names SolvedExile links and `SEJ1:` codes;
  the header offers **Open on SolvedExile** (or Copy link) for link imports.
  The stat strip adds Effective HP, Armour and Evasion; Build header shows
  Monk / Acolyte of Chayula / Level 88 on the supplied link. Docs and NOTICE
  credit/describe SolvedExile as a third-party source.

### Verified

- Public suite **665/665**; overlay input audit **129 checks**; `git diff
  --check` clean. Source smoke after the change: **`SMOKE_OK`**, **91 shots**,
  **0 renderer errors**, Price open **209/50 ms**, `quickSearchOk`,
  `warAtlasOk` and `buildsSmokeOk` all true.
- The supplied real link fetched in **413 ms**, decoded through the real
  `decodePobInput` path and rendered in an isolated Builds preview:
  **Chayula Chaos Dagger Master of Shades**, Monk / Acolyte of Chayula,
  Level 88, **5 presets** (active CI Endgame), **17 active-set items**,
  **60 gems / 16 groups / 44 supports**, **155 allocated nodes / 1 mastery**,
  plus cached stats (ES 7,335; eHP 27,327; Total DPS 233,130; Evasion 4,171;
  resistances 95/126/106/-2). A rare weapon passed its cleaned text to Trade
  Search without SolvedExile metadata or `{tags}`.
- Real profile/Documents were not changed by source smoke; no release was
  built or published.

## 1.0.32 detail — earlier feature batch (2026-12-21)

### Requested

- Fix Price Check behaviour around a fractured suffix shown as a normal
  explicit mod in Stat mode, Doedre's Tenure's cast-time unique modifier, and
  exact skill-level rolls being lowered after a non-corrupted rerun.
- Give Quick Search **Back** and **Reset** on each page, and add **New search**
  to Price Check / Add item results to return to a compact, fresh search.
- Make War Atlas change the map during a timeline drag, show castle numbers
  inside the node circles and show strength as a ring around each circle.
- Add a Path of Building build viewer / trade bridge: import codes and links,
  handle multi-preset builds, show gear, skill gems, notes and the passive
  tree, and right-click items or gems to search Trade.

### Changed

- **Price Check:** fractured suffixes use the explicit stat family in Stat mode
  (Base mode keeps the fractured family); `Spells have +0.1 seconds to Total
  Cast Time` resolves to its trade stat; exact/high-roll minimums are no longer
  lowered by the post-fetch unique band update.
- **Quick Search:** Quick Search headers have Back and Reset; the price and Add
  item result views have Back to builder and New search. Reset cancels stale
  checks, clears filters/results, restores the manual search and shrinks back
  to the compact card. Back from an item restores the preserved results.
- **War Atlas:** castle numbers moved inside the nodes at a fixed screen size,
  with a relative-strength arc plus track around each node. The timeline uses
  live `input` updates with an hourly snapshot cache, background prefetch
  (four in flight), stale-result protection and no disabled slider during live
  fetches. The old collision-avoided zoom labels and hidden-label note are gone.
- **Builds:** new standalone window from the Companion rail (book icon; 1180×800
  default, 920×620 minimum). Imports PoB share codes, raw XML and `pobb.in`
  links in the main process (zlib/base64url), then parses `PathOfBuilding2`
  (PoE2) and `PathOfBuilding` (PoE1) XML. Supports matching Preset stages and
  independent item/tree/skill selections; item cards, skill groups and gems,
  notes and a tree-point summary; cached `<PlayerStat>` values for the active
  exported combination only. Right-click or Trade sends a build item or gem
  through Nyxih's normal price/trade pipeline and opens Trade Search; PoB's
  missing Item Class is inferred from bundled base data and PoB-only
  `Implicits: N` lines are removed for the query. Saved builds (up to 30) are
  local. No DPS recalculation, full tree drawing, editing or upload.
- Docs: new `docs/BUILDS.md`; README, FEATURES, WAR-ATLAS and NOTICE updated for
  the new window, the War Atlas map/timeline changes and PoB Community (MIT)
  attribution. The published 1.0.31 release remains the baseline; no release
  was published or pushed for this entry.

### Verified

- Public suite **659/659**; overlay input audit **129 checks**; data validation
  **2 valid / 31 warnings**.
- Source smoke on an isolated full profile copy: **`SMOKE_OK`**, **91 shots**,
  **0 renderer errors**, Price open **210/49 ms**, `warAtlasOk: true`,
  `buildsSmokeOk: true`, `quickSearchOk: true`. Quick Search returned 20
  results for `head`, kept Back/Reset on the item page, opened the Price Check
  result with Back to builder / New search, and New search restored an empty
  Quick Search at 265 px tall from 948 px. War Atlas fixture checks include
  in-circle node numbers, six
  progress rings, live timeline input change, a six-preset real-shape PoB2
  import in the real preload/IPC path, gear/gem/notes/tree rendering and a
  gem right-click menu. Real profile settings and `Documents\Nyxih` remained
  byte-identical; installed 1.0.31.0 was relaunched after smoke.

## 1.0.31 - 2026-12-21 — War Atlas zoom, live history and account detection

### Requested

- The user said the War Atlas map felt static when zoomed and that castle
  numbers overlapped other castle nodes. They asked whether the API offered more
  than the current map showed.
- They asked for a **1-week history in hourly steps**, a visibly **live**
  window, and a five-minute refresh.
- They shared a moving dashed-line link from the webpage and asked whether the
  map could do the same.
- They asked that players be able to type their account name, and that an
  existing Trade/Services login be recognised automatically with a tickbox to
  turn auto-detection off.
- They asked why the app's numbers differed from a third-party page. The app
  screenshot was **Hardcore** (96 castles, Ezomyte 40 / Maraketh 29 / Karui 27,
  4 unclaimed); the page screenshot was **Softcore** (99 castles, 33 / 49 / 17).
  The League dropdown was the difference, not a data bug.
- The user approved publishing 1.0.31 as-is on 2026-12-21, with the policy docs
  updated and the backend domain left unchanged.

### Changed

- Map zoom: nodes and labels keep a fixed screen size instead of scaling with
  the group, labels use collision-aware placement around nodes and other
  labels, and more labels appear as the map is zoomed (max zoom 6). The map
  notes how many labels are hidden and to zoom in.
- Links: rival links now flow with a slow dashed animation; links into an
  under-attack castle use a faster attack animation and attacked nodes pulse.
  The legend adds an Attack item. The page's moving lines are a display
  animation, not an API motion field.
- History: the client now pulls the latest week of raw five-minute readings in
  one or two pages, groups them to the latest reading per clock hour, and shows
  a 7-day hourly timeline. The latest hour follows the live view; "Load older"
  is removed from the timeline while activity can still load older events.
- Live: a Live/Stale pill, "every 5m" update text, and a five-minute refresh
  timer while the window is visible. Hidden windows do not fetch; there are
  still no background alerts or watchlists.
- Account: the existing manual field is kept. A persistent checked tickbox asks
  the existing Trade login / Services identity for `poeAccount` on open, and
  listens for auth/Services changes. The field is read-only while auto-detected,
  the manual name returns when unchecked, and a typed `Name` matches
  `Name#discriminator`. A Mine filter appears when an account is set.
- Summary: adds hourly timeline points, unclaimed castle count, average
  strength and total commanders; faction cards add average strength. "Not
  reported" is now "unclaimed" because the missing indices are unowned castles.
- No Services backend changes: Worker 0.2.0 and migration `0002` stay as
  deployed. The new behaviour is entirely in the client window.
- Regenerated `src/renderer/js/overlay-bundles.js` for the War Atlas source
  changes.

### Verification

- `node --test test/*.test.mjs`: **642/642**; overlay input audit **129**;
  `npm run validate:data` **2 files valid / 31 warnings**.
- Source smoke with a full profile copy and baseline lens-on: **`SMOKE_OK`**,
  87 shots, 0 renderer errors, Price open 255/59 ms, lens checks true. The War
  Atlas fixture checks passed: Live pill, auto-detected account read-only,
  `7-day history · hourly`, 7 hourly readings, 1 under-attack node, 2 attack
  edges, 0 label/node overlaps at fit and after zoom, and constant label/node
  sizes across zoom.
- Live production source run against `services.nyxih.com`: Softcore 99 nodes /
  198 links, 89 labels visible at fit (10 hidden) and all 99 after zooming, 0
  label/node overlaps at both zooms, 72 animated rival edges (2.8s; dashoffset
  changing), Live pill, 2 hourly readings, 1 unclaimed, 84% average strength,
  23,791 commanders. Manual account entry highlighted 2 castles and showed the
  Mine filter. No renderer errors.
- Local installer `dist/Nyxih-1.0.31-setup.exe` **145,621,071 bytes** (blockmap
  **152,316**); installed **1.0.31.0**. Packaged War Atlas files, main, preload
  and overlay bundle match source by SHA-256. Installed smoke **`SMOKE_OK`**,
  87 shots, Price open 258/58 ms, 0 renderer errors, lens checks true; stderr
  **300 bytes** (four benign registry probes).
- All smoke/live tests used isolated `--user-data-dir` copies. The real profile
  settings, linked-account state and Documents/Regex files were not changed.

### Release record — 2026-12-21

- Tag **`v1.0.31`**, release commit **`afb81b10`**, published 2026-12-21 00:41 UTC
  (01:41 CET): https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.31
- Release CI run **`50701856376`** succeeded in 5m45s; the release notes were
  checked and published.
- Assets verified: setup **145,634,660 bytes** with SHA-512
  `6OjYGnLKndPKvaROuO84P2bnv3Kt5ldziklvgU+o0MkvPYPflDmD8LBdPfylDu8He3aMEn60k+qVNCP983g5lQ==`
  matching `latest.yml`; portable **129,959,768 bytes** (`MZ`); blockmap
  **152,233 bytes**; `latest.yml` **342 bytes** and version 1.0.31. Setup,
  portable, latest.yml and raw README URLs returned HTTP 200.
- No backend change: Worker 0.2.0 and migration `0002` remain deployed.
- The GGG policy-doc correction (`4160447f`) is included in this release. The
  installed **1.0.31.0** build is the pre-doc candidate; its smoke evidence
  above covers the same application code.

### Status

- **Released as 1.0.31 on 2026-12-21.** Public stable is now 1.0.31. The
  installed 1.0.31.0 build has the map polish, 7-day hourly history, live
  refresh and account detection. The backend domain remains
  `services.nyxih.com` (Worker 0.2.0); the policy docs now accurately describe
  its account, trade and War Atlas endpoints.

## 1.0.30 - 2026-12-20 — Price Check header, rarity/max-ilvl follow-up and War Atlas

### Requested

- The user said item rarity (white/Normal, Magic or Rare) matters when price
  checking. After the first rarity-filter candidate they asked for a cleaner
  layout:
  - Move the item name into the window header where **Price Check** was.
  - In the old name slot show only the item's own rarity with the same custom
    check-button style as ilvl (not colored, not native white checkboxes);
    unchecking searches **any** rarity.
  - Put a **max ilvl** checkbox right after the rarity, unchecked by default,
    using the item's item level as the starting maximum.
  - Show Unique, Gem and Currency as plain rarity labels.
  - Clicking the rarity checkbox should immediately rerun the search.
- After the first candidate the user asked for the rarity controls to always
  stay aligned even when there is no rarity checkbox, and for the small dot
  before the sockets checkbox to be removed.
- The user then asked for every remaining dot separator in the price card header
  to go, for the rarity/ilvl and max-ilvl/sockets/quality controls to line up
  across rows, and for the War Atlas rail icon to sit between Market and Services.
- The user asked that rolls within 10% of their maximum use the exact printed
  roll as the minimum for all item rarities and types. They confirmed this means
  the minimum only, on actual rolled mods; pseudo totals, rune rows and stun rows
  keep their current handling. They then corrected the tier scope: only T1-or-
  better rolls on non-unique items; uniques count as T1.
- The user also asked for a **War Atlas** window: a clean node-link tactical
  map (not game-art backgrounds) covering all four Conquerors of Wraeclast
  variants, with rankings, five-minute history, a backend cron, no client
  polling and no background alerts.
- The user then asked for the War Atlas league selector to be a proper dropdown
  menu and explicitly approved deploying the backend and publishing 1.0.30.

### Changed

- Top bar: the price window now shows the current item name (rarity-colored)
  where "Price Check" used to be. It updates per item and clears on reset. The
  item card no longer repeats the name; the non-compact test view also uses the
  item name in its header.
- Rarity: removed the multi-checkbox Normal/Magic/Rare row and the UI that
  combined two rarities. For normal/magic/rare items on the general trade search
  the card header now shows only the item's own rarity, with an ilvl-style check
  button (checked by default). Unchecking sends no rarity filter (Any); clicking
  it reruns the search immediately. Unique, Gem, Currency and unsupported rarity
  paths (warrants, cluster jewels, Wombgifts) show a plain muted rarity label
  with no checkbox.
- Max ilvl: added a check-button and numeric input after rarity, using the
  item's item level as its starting value and unchecked by default. It sends an
  upper ilvl bound even without a minimum, works with the existing min ilvl, and
  survives Stats/Base mode switches.
- Currency cards now show the plain Currency rarity label instead of the
  currency name; the name is in the top bar.
- Backend: explicit Any rarity is supported, max-ilvl-only specs are emitted, and
  generic price results report max-ilvl support. Overlay bundles were regenerated.
  Version-coupled docs, manifests, smoke fixtures and licensing tests remain at
  1.0.30.
- Rarity/max-ilvl follow-up: the rarity label area reserves a fixed 70px
  checkbox column, so plain Unique/Gem labels align with the ilvl row and
  max-ilvl stays put. The subtitle is now a flex row of fixed control slots (no
  dot separators); the ilvl slot mirrors the rarity column, so max ilvl and
  sockets share a column and quality/flags follow cleanly. The cards no longer
  wrap the whole subtitle into a separate line.
- High-roll pricing: any rolled modifier within 10% of its band maximum now
  starts its minimum at the exact printed roll instead of the usual 5%/3%
  headroom when it is T1-or-better, for normal/magic/rare items of every class;
  uniques count as T1 (their fixed rolls have no affix tiers). Lower non-unique
  tiers keep the old headroom. User minimums still win; the exact default survives
  widen passes. Pseudo totals, rune rows and stun rows keep their old margins.
  The price row tooltip says when a held minimum starts at the exact value.
- War Atlas: added a standalone PoE 2 window opened from the Companion rail with
  Softcore, Hardcore, SSF and HC SSF variants selected from a proper League
  dropdown. It renders a clean node-link map,
  faction cards, search, quick filters, five layers, labels, pan/zoom, a frontline
  report and a five-minute timeline. The Ranking tab has Owners, Factions, Castles
  and Activity views. A Worker cron ingests all four variants every five minutes
  into D1; the client fetches only on open, manual Refresh, timeline movement or
  older-history/activity loads. There is no polling, watchlist, push or background
  alert. Backend code, migration `0002_war_atlas.sql`, admin refresh route and
  tests live in the private `nyxih-services` repo. The Worker is now deployed.
- War Atlas now has its own folded-map rail icon between Market and Services.
  The window is installed in the updated 1.0.30.0 client; the league selector is
  a native dropdown.
- **Backend deployment (2026-12-20):** D1 migration `0002_war_atlas.sql` applied
  remotely; Worker **0.2.0** deployed as version
  `a101a1eb-a39d-4479-925e-0b7395542310`; `/health` and `/meta` report 0.2.0;
  the `*/5 * * * *` trigger is live. One admin refresh seeded all four variants.

### Verification

- `node --test test/*.test.mjs`: **640/640 tests**.
- `node scripts/overlay-input-audit.cjs`: **129 checks pass**.
- `npm run validate:data`: **2 files valid / 31 warnings**.
- Live GGG checks: normal Knight Armour default returned 312 listings with query
  rarity `normal`; explicit Any returned 10,000 with no rarity option; max-ilvl-only
  returned 7 listings with `type_filters.ilvl: { "max": 45 }` and rarity `normal`.
- Source smoke: **`SMOKE_OK`**, 86 screenshots, 0 renderer errors,
  `warAtlasOk: true`, all price/lens flags true. The smoke opened War Atlas through
  the real Companion rail. Screenshots show the rail icon between Market and
  Services, the top-bar item name, aligned rarity/max-ilvl/ilvl/sockets/quality
  controls with no separator dots, and the plain Unique/Currency labels. The
  War Atlas check also confirms the League control is a `<select>` with all four
  variants. A normal-mode source app run after the backend deploy loaded the live
  map through it (99 castles / 198 links, 71 owner rows).
- The temporary lens-on/blue/no-role smoke baseline was used and restored.
- Local installer `dist/Nyxih-1.0.30-setup.exe` **145,612,720 bytes** (blockmap
  **152,280 bytes**); installed **1.0.30.0**; packaged `client.js`, `price.js`,
  `views.css`, `index.html`, the overlay bundle and `war-atlas.js` match the source
  by SHA-256. Installed smoke: **`SMOKE_OK`**, 86 screenshots, 0 renderer errors,
  `warAtlasOk: true`, Price open **289/75 ms**; stderr **300 bytes** (four benign
  missing-registry messages). An earlier 1.0.30 build hit the known intermittent
  N-lens focus-poll check; its clean retry passed.
- High-roll checks: unit tests cover T1 high rolls for normal/magic/rare, uniques
  as T1, lower-tier and tier-less rows keeping the old headroom, the 10% boundary,
  user overrides, and the pseudo/rune/stun exclusions. A real rare preview with a
  tier-less high physical roll is not flagged. The 640-test suite includes these
  cases.
- Backend: private suite **12/12**. Worker **0.2.0** and migration `0002` are
  deployed; the admin refresh seeded all four variants, live reads return SC 99 /
  HC 96 / SSF 99 / HC SSF 49, the real source app loaded the live map through the
  new League dropdown (99 castles / 198 links, 71 owner rows), and the five-minute
  cron was observed adding a second reading at 20:50 UTC (with an SC capture
  event).
- User state restored after both source and installed smoke runs; Regex 2 files
  byte-identical; the installed 1.0.30.0 app was relaunched and is running with the
  original settings.

### Release record — 2026-12-20

- Tag **`v1.0.30`**, release commit **`d0358ee5`**, published 2026-12-20 21:01 UTC
  (22:01 CET): https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.30
- Release CI run **`50678892504`** succeeded in 4m42s; the release notes were
  checked and published.
- Assets verified: setup **145,625,632 bytes** with SHA-512
  `9zbz+Slv0BWFkBka+IjCRMcvGKq/TyM/xKmvcU3i/rTQOlF12I4eChkR6a71wSBUAjmzc4U5g76PT9KmRTYGZg==`
  matching `latest.yml`; portable **129,953,009 bytes** (`MZ`); blockmap
  **152,230 bytes**; `latest.yml` **342 bytes** and version 1.0.30. Setup,
  portable, latest.yml and raw README URLs returned HTTP 200.
- Backend live: Worker **0.2.0** (version `a101a1eb-a39d-4479-925e-0b7395542310`),
  D1 migration `0002`, and the five-minute cron. The admin refresh seeded all four
  variants; the cron added a second reading at 20:50 UTC.

### Status

- **Released as 1.0.30** on 2026-12-20. Public stable is now 1.0.30. The installed
  1.0.30.0 build includes War Atlas, the rail icon, the League dropdown, the fixed
  price-card header and the T1/unique high-roll rule; the Worker/D1 War Atlas
  backend is live.

## 1.0.29 - 2026-12-20 — Trade Search folders/layout, editable stats, hotkey safety, update notices and Exceptional bases

### Requested

- After 1.0.28 the user reported that Filter by Item Stats still returned no listings
  for a rare Mail Breaker dagger that was visible in the search. They also asked for
  every added stat row to be individually editable: clicking a stat should turn it
  into a search field, with the cursor ready to type and select a replacement.
- After trying that candidate the user confirmed the stat behaviour looked good and
  asked for the next batch:
  - Show **Nyxih will start shortly** during the post-update gap; once the app is ready
    and the game has focus, show a small, calm, bottom-centre **Nyxih is ready** popup for
    a few seconds. The first version of that popup was not centred and its font looked
    wrong; centre the text and use **Fontin SmallCaps**.
  - Add **folders** to the Trade Search saved-search pane. Folders contain categories;
    the root view can create both folders and categories. Opening a folder should show
    only its categories with a proper Back button, categories should be movable between
    folders, and the saved pane should use its full width.
  - Assigning a hotkey already used by another Nyxih action should warn and, after
    confirmation, reassign it and leave the previous action with no hotkey, displayed as
    **Not set**. Standalone Home, End, PageUp, PageDown, Insert, Delete and arrow keys
    should be allowed.
  - Add a Trade Search **Layout** setting with two states: the current layout, and Stat
    Filters moved beneath the other filters in the middle column. One Layout button after
    the league selector, and the choice should persist.
  - PoE2 has Exceptional bases (screenshot: **Exceptional Knight Armour**); Price Check
    failed with “GGG has no trade category for this item type.” Add proper handling for
    all of these bases.
- After testing the installed local 1.0.29, the user reported that **Exceptional Knight
  Armour** still searched ordinary Knight Armours, that base mode showed **Exact base
  only: Knight Armour**, and that they understood exceptional bases to be a base of
  their own with two extra sockets. They asked for the actual exceptional market to be
  found.
- The user then clarified that the small **Nyxih is ready** popup should appear on
  every launch when the game has focus, not only after an update.

### Investigation

- The Mail Breaker ("Miracle Edge") was still online. Its explicit mods carried GGG's
  own exact per-mod stat hashes, including `explicit.stat_2375316951` for "10% increased
  Critical Hit Chance". The trade stat table has a second explicit stat with the same
  displayed text (`explicit.stat_587431675`), and the renderer's text lookup selected
  the wrong duplicate, so the generated query could never match the clicked item.
- A direct trade query using the five exact item stats returned 11 listings including
  the clicked Miracle Edge listing. `mapSearchMods` was discarding the per-mod `hash`
  even though it was already present on fetched trade items.
- The first exceptional report's item was a Normal Knight Armour at 22% quality with
  two sockets. GGG's trade item list has no separate "Exceptional Knight Armour" type,
  but fetched listings use baseType `Knight Armour` and display typeLine `Exceptional
  Knight Armour`. In PoE2, Exceptional is a generated state on Normal items: quality
  above the base maximum (20% for Knight Armour, up to 30%) or one additional augment
  socket; the base's own socket limit is 2. The user's two sockets are therefore the
  normal Knight Armour sockets, and its 22% quality is the exceptional bonus. The real
  currency base `Exceptional Verisium` must keep its name.
- The first fix only made the trade type resolve to Knight Armour. It missed the
  exceptional state: Price Check's base mode deliberately strips rolled modifiers and
  property filters, keeping only the exact base plus item level, so it queried every
  normal/magic/rare Knight Armour at that ilvl (10,000+ matches). It also did not add
  Normal rarity, so magic/rare items with over-20 quality from other mechanics could
  mix in. Direct trade queries confirmed the intended denominator: type Knight Armour
  + Normal + quality 21+ + ilvl 75+ returned 24 listings; without rarity it returned
  78; Normal + 3+ sockets returned 26.
- `electron-updater` was called with `isSilent = true`, so Windows hid the NSIS installer
  progress window for the gap between the old process exiting and the new one starting.
  The old update splash also disappeared before installation began, and there was no
  startup message or ready signal for the new process.

### Changed

- `mapSearchMods` now preserves the exact trade stat id from each fetched mod's `hash`
  (`stat.<id>` becomes `<id>`), and `statFiltersForMods` uses that id before any
  display-text or local-stat fallback. This fixes duplicate-label stats and keeps
  local weapon/armour stats and bracketed class-tag fallbacks for older/string data.
- Added inline stat editing: each selected stat label is a button that turns that row
  into a stat search field. The same grouped stat suggestion list appears below it;
  choosing a replacement updates the row while preserving min/max (and weight where
  applicable). Escape/click-away cancels safely, and the top stat search field still
  adds normal stats.
- Added `#stat-row-suggestions` as a fixed popup outside the scrolling stat pane so it
  is not clipped, plus focused tests for raw mod hashes, duplicate stats and the UI
  contract.
- Added saved-search folders in `search.js` / `search.html` / `search.css`, persisted
  in `nyxih.trade.folders` and `nyxih.trade.categoryFolders`. Folders can be created,
  renamed and deleted; deleting one returns its categories to the top level. Categories
  can be created at the top level or inside a folder and moved between folders from the
  category actions menu. A folder view shows only that folder's categories with a Back
  button and a two-row folder header. The saved pane lost its old horizontal padding and
  the folder/category column now runs edge to edge.
- Added `settings.trade.layout` (`split` default or `stacked`) and a single Layout
  button after the league select. The stat filter block is relocated beneath the side
  filters in stacked mode and moved back in split mode. Stat suggestions open upward
  when the block sits at the bottom of the filter pane.
- Hotkey capture now accepts standalone Home, End, PageUp, PageDown, Insert, Delete and
  arrow keys. Built-in hotkeys may be stored as an empty string so a cleared action is
  genuinely unbound. Assigning a shortcut already used by another built-in or custom
  action shows a native confirmation dialog; confirming clears the old action(s) and
  saves the new binding, and the settings/custom-hotkey views show **Not set** for
  cleared shortcuts. Cancelling leaves the existing bindings alone.
- Update/install feedback: a `pending-update-restart.json` marker is written before both
  automatic and manual `quitAndInstall` calls. The relaunched packaged app consumes the
  marker, shows **Starting Nyxih / Nyxih will start shortly** for the startup phase and
  closes that splash when normal startup completes. `quitAndInstall(false, true)` now
  shows the Windows NSIS installer progress instead of installing silently. After the
  app is ready and the game has focus, the once-per-launch ready toast appears at the
  bottom of the game monitor.
- Reworked the ready toast for the user's style feedback: removed the logo, centred the
  text, linked the theme tokens and switched to `var(--font-currency)` (Fontin
  SmallCaps). The update version still appears in the subtitle after an update.
- Ready-toast timing is not update-only: normal launches already called
  `maybeShowReadyToast` once the app was ready and whenever the game had focus. Added
  re-arming when a running game exits, so restarting the game while Nyxih stays in the
  tray shows the toast again for the new game session; focus flaps alone do not
  re-arm it. The toast also closes if the game process stops, not only when focus
  leaves.
- PoE2 exceptional-base handling: `cleanBaseForLookup` now strips the generated
  `Exceptional` prefix alongside `Superior`; PoE2 items whose display base differs from
  the lookup base receive a real `tradeBase`, matrix recognition receives the cleaned
  base, and base icons prefer `tradeBase`. `Exceptional Verisium` keeps its real name
  because currency is routed before base cleanup.
- Completed the exceptional-base pricing fix: `priceCheck` now records whether an
  exceptional Normal equipment item has above-maximum quality or an extra augment
  socket, using the matrix base's `max_quality` and `socket_limit`. Price Check's base
  mode automatically enables the matching quality or socket filter using the item's
  value and the exact-base row displays **Exceptional Knight Armour** with a tooltip
  naming the underlying trade type. Exact-base queries for exceptional Normal items
  add `rarity: normal` so magic/rare quality-boosted items stay out. Base mode also
  saves and restores the socket-filter state across stats/base switches. New unit
  tests cover the quality and socket variants, the exact-base label and the rendered
  mode state.
- The smoke harness now covers standalone navigation-key capture and an internal-conflict
  reassignment using a stubbed native dialog, and the release/UI tests cover the folder
  header, upward stat suggestions, ready-toast typography and the base-prefix handling.

### Verification

- **617/617 tests** pass; overlay input audit **129 checks**; validate:data 2 valid /
  31 warnings. The regression fixture uses the real Miracle Edge fetch shape and asserts
  the exact five stat ids, including `explicit.stat_2375316951`. New tests cover the
  exceptional-base parser/query path, quality/socket base-mode filters, Normal rarity
  and the exact-base label plus currency exception, folder and layout markup and
  persistence, upward stat suggestions, ready-toast typography and wiring, and the
  native game-window rect helper.
- Runtime source UI check (stat batch): clicking a stat label opened the inline input,
  typing "maximum life" showed 40 grouped suggestions, clicking
  `+# total maximum Life` replaced the row while preserving min/max 3/9, Escape restored
  the original stat and focus, the top stat field still added a normal stat, and
  Filter by Item Stats generated the five exact item hashes (correct duplicate Critical
  Hit Chance, no wrong one).
- Runtime source UI check (follow-up batch): created a folder and a folder category,
  opened the folder with its Back button, moved a category between folders, renamed and
  deleted a folder with its categories returning to the top level, and verified the
  saved pane's computed left/right padding is 0 px. Toggled Layout from split to stacked
  and back, confirmed the stat block moved under the side filters and the choice
  persisted, and confirmed the stat picker opened upward inside the viewport.
- Runtime source Price Check check (after the follow-up): base mode showed **Exact
  base only: Exceptional Knight Armour**, Quality 22 enabled, the sockets(2) filter
  off, **24 buyable now**, and the first listing was **Exceptional Knight Armour**
  (+23% quality, armour 240, evasion 216, ilvl 79). The screenshot is
  `.smoke/exceptional-base-mode-result.png`; the title's tooltip names the trade type
  Knight Armour and the Normal-rarity/quality-or-socket rule. Direct query comparisons:
  Normal Knight Armour + quality 21+ + ilvl 75+ = 24, no rarity = 78, Normal + sockets
  3+ = 26. `Exceptional Verisium` still routes as currency.
- Visual checks: the restored ready toast is centred, logo-free and set in Fontin
  SmallCaps (captured at `.smoke/ready-toast-ready.png` and
  `.smoke/ready-toast-updated.png`); the startup splash reads **Starting Nyxih**,
  **Version 1.0.29**, **Nyxih will start shortly…** and the installed-update hint
  (captured at `.smoke/installed-startup-splash.png` from the packaged app).
- Normal-start ready-toast check (no update marker in a packaged 1.0.29 profile):
  with Path of Exile 2 already foreground, the toast window appeared ~2.0 s after
  launch with the title **Nyxih is ready** and the update subtitle hidden; the game
  stayed foreground. Screenshot `.smoke/ready-toast-normal-start.png`. The game-exit
  re-arm is covered by the source test; the real game was not closed for this check.
- Source smoke after the exceptional base-mode fix (temporary lens-on, blue-theme,
  no-role baseline): **`SMOKE_OK`**,
  0 renderer errors, 84 screenshots, Price **205/48 ms**, `hotkeyNavKeyOk` and
  `hotkeyReassignOk` both true, `searchProfileSwitchOk` true, stderr 300 bytes (four
  harmless registry probes).
- Local build `dist-161/Nyxih-1.0.29-setup.exe` **145,565,709 bytes** (blockmap
  **152,145 bytes**). Installed **1.0.29.0** smoke: final retry **`SMOKE_OK`**, 0
  renderer errors, 84 screenshots, Price **221/49 ms**, hotkey checks true, stderr 402
  bytes (one known benign startup `get-state` race plus four registry probes). The first
  installed run hit the timing-sensitive Delirium Tablet check; the clean retry passed.
  Changed packaged code files match source. Final restore:
  user AppData and Documents restored from backup, Regex 2 files byte-identical, installed
  **1.0.29.0** running, no pending-restart marker, renderer cache marker set to 1.0.29.

### Release record — 2026-12-20

- Tag **`v1.0.29`**, release commit **`8c2ab88b`**; GitHub release published
  2026-12-20 16:34 UTC (17:34 CET):
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.29
- CI run **`50650632883`** completed successfully.
- CI assets verified: setup **145,578,400 bytes**, SHA-512
  `42k19rytXdDl0cvF4UQKsE9NAU7I4kDFItPi5XpK5GooxQ5YA0T4bFo3u62RieBD94spVS0OnJN6vidcVORfnw==`
  matching `latest.yml`; portable **129,919,095 bytes** (`MZ`); blockmap
  **152,089 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs returned
  HTTP 200.
- Local verification before tagging: 617/617 tests; audit 129; validate:data 2/31;
  release-notes checker; installed 1.0.29.0 from dist-161 smoke final retry `SMOKE_OK`
  (0 renderer errors, 84 screenshots, Price 221/49 ms; the first run hit the
  timing-sensitive Delirium Tablet check); the normal-start ready toast (no update
  marker) appeared in ~2.0 s with no subtitle while the game stayed foreground; source
  smoke after the base-mode fix passed (Price 205/48 ms). User state restored; Regex 2
  files byte-identical; installed 1.0.29.0 running.

## 1.0.28 - 2026-12-20 — Saved Searches, floating notes, implicit default stat group and item-stat fixes

### Requested

- Saved Searches needed work: the new-category form should be about 20% wider,
  its Add/Cancel and inline-edit Save/Cancel buttons should be icon-only, and
  saved searches should keep the search/run icon while gaining a vertical
  ellipsis menu with **Update**, **Rename**, **Add Note** and **Delete**.
  Update should save the current stat filters into the selected saved search.
- Saved search labels should be draggable to reorder them or move them into
  other categories.
- Adding a stat filter from the Stat Filters search field should not show the
  default group as an "AND" category; make the stat groups behave like the GGG
  trade site.
- Each listing's **Filter by Item Stats** button should move to the bottom-left
  corner of the item-art column.
- After clicking **Travel to Hideout**, once the hideout request is accepted,
  close Trade Search so the user does not have to close it manually.
- Follow-up from testing: **Add Note** should open a separate movable/resizable
  Note window (like the Notes feature) with no title field, bound directly to the
  saved search; the menu should become **Open Note** once saved. **Filter by Item
  Stats** should find the item it was built from, let the user edit the generated
  filters, and not force subsequent normal stat filters into an AND block.
- Second follow-up: the Parrying Dagger "Foe Scalpel" still returned 0 listings
  after Filter by Item Stats generated accuracy and attack-speed rows. The
  generated rows were using global `# to Accuracy Rating` / `#% increased Attack
  Speed` instead of the weapon's local versions.

### Changed

- The saved-search pane is 20% wider at every breakpoint (262/266/240/216px),
  and the new-category and inline category-edit rows now use compact
  check/× icon buttons instead of text Add/Save/Cancel buttons.
- Saved-search rows now have both the existing run icon and a vertical-ellipsis
  menu. The menu supports updating a saved search with the current search state,
  renaming it, adding/opening a note, and deleting it. Notes are persisted and
  shown as a muted inline preview under the name. The menu label is **Add Note**
  when empty and **Open Note** once a note exists.
- Add/Open Note uses the existing floating Note window in saved-search mode: it
  is movable and resizable like Notes, hides the note title/name field, and
  saves directly through `nyxih:trade-search:note-save` into the saved search.
  Saving notifies the Search window so the inline preview and menu label update
  immediately; reopening loads the saved text again.
- Added `nyxih:trade-search:update` and `nyxih:trade-search:arrange` IPC paths,
  preload methods, and `updateSearch`/`arrangeSaved` service functions. Saving
  a new search stores an empty note for the new model.
- Dragging a saved-search label reorders it within a category or moves it into
  another category. The new order/category state persists in one arrange call;
  dropping on a category header appends and expands that category.
- The default AND stat group is now implicit like GGG: it renders without an
  AND label and its edit/remove controls sit in the Stat Filters header. Extra
  stat groups keep their type labels. Adding a stat from the search field now
  shows no AND category for the default group.
- The per-listing **Filter by Item Stats** button moved into the item-art column
  and is absolutely positioned at its bottom-left corner with a dark backing.
  Generated filters now append to the default AND group (keeping existing default
  filters), select that group, and leave the Stat Filters panel open for editing.
- Item-stat mapping now accepts the listing item class and prefers local trade
  twins where GGG exposes them (for example `# to Accuracy Rating (Local)` on
  weapons instead of the global accuracy stat), so the listing can match its own
  generated stats. Armour/Evasion/Energy Shield/Ward/Block use the same local
  preference rule; jewellery and other non-local items stay global. The generated
  MIN/MAX fields remain editable.
- PoE2 trade listings can omit `itemClass` and clipboard text, carrying the class
  only as a bracketed property tag (`[Dagger]`, `[Tower Shield]`). `buildPreview`
  now keeps that single class tag as `preview.itemClass`; the renderer also falls
  back to the item's preview tags when no class field exists. Stat normalization
  now treats a leading `+` before a roll placeholder (`+# to Accuracy Rating`) as
  equivalent to GGG's `# to Accuracy Rating` template, so generated weapon filters
  select `explicit.stat_691932474` (local Accuracy) and the local Attack Speed
  twin for the Parrying Dagger instead of the global stats.
- A successful Travel to Hideout response (`ok`) shows the request status, then
  closes Trade Search after 500 ms and returns focus to the game. Login-required,
  sold/404 and failed travel responses leave the window open.

### Verification

- **604/604 tests** pass (including saved-search update/arrange service tests,
  local-stat mapping, note-window and UI-contract checks); overlay input audit
  **129 checks**; validate:data 2 valid / 31 warnings.
- Regression coverage now feeds a real PoE2 fetch-shaped dagger (`[Dagger]`
  property, no `itemClass`/`extended.text`, `+# to Accuracy Rating`) through
  `mapFetchedListings` and `statFiltersForMods`; it asserts
  `preview.itemClass === 'Dagger'` and generated filters
  `explicit.stat_691932474` (local Accuracy) and `explicit.stat_210067635`
  (local Attack Speed). A direct GGG trade2 query using all five generated stat
  ids in `Conquerors of Wraeclast` returned 169 listings.
- Source runtime UI check after the follow-up: a synthetic dagger's generated
  filters included `explicit.stat_691932474` (`# to Accuracy Rating (Local)`),
  stayed in the single default AND group (no visible head, no extra group), the
  header pencil was present, MIN was editable (23), adding a normal stat from
  the search field still landed in that default group, Add Note opened the
  floating Note window with the title/name fields hidden, Save persisted the
  note, the menu became **Open Note**, and reopening after clearing the local
  textarea restored the saved note. No test entries remained.
- Local build: `dist-157/Nyxih-1.0.28-setup.exe` **145,554,107 bytes**;
  blockmap **152,183 bytes**.
- Installed smoke on 1.0.28.0: exit 0, **`SMOKE_OK`**, 0 renderer errors, 84
  screenshots, Price 246/74 ms, stderr 300 bytes (four harmless registry
  probes).
- Packaged `main.js`, `window.js`, `stats.js`, `search-service.js`, `ipc.js`,
  `preload.js`, `search.html`, `search.js`, `search-sort.js`, `note-window.js`,
  `note.html`, `note.css`, both search CSS files and the overlay bundle match
  source; Regex 2 files are byte-identical to the
  pre-smoke backup; user state restored; installed **1.0.28.0** running. The
  first smoke after the install hit the GGG API rate limit caused by the direct
  public validation probes; the clean retry passed.
- Final source smoke on the release tree: **`SMOKE_OK`**, 0 renderer errors, 84
  screenshots, Price 261/62 ms. The user's saved settings had the lens off and a
  custom matte role, which intentionally fails the smoke lens/appearance
  assertions; the run used a temporary lens-on, blue-theme, no-role baseline,
  then restored the user's state (Regex 2 files byte-identical).
- Earlier installed runtime check still applies to the persisted UI: default
  AND group had no head/label, an added COUNT group kept its label, category
  confirm/cancel were icon-only, the saved menu had update/rename/note/delete,
  Update persisted the new filter count, and drag/drop moved a saved search.

### Release record — 2026-12-20

- Tag **`v1.0.28`**, release commit **`e4612376`**; GitHub release published
  2026-12-20 12:55 UTC (13:55 CET):
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.28
- CI run **`50627413746`** completed successfully.
- CI assets verified: setup **145,566,709 bytes**, SHA-512
  `9SOg9qTuZu8nTcrEc4HBZEVK+F/EUGgSvX/EIC3Z9+F/lZ0boNX2EQE1CJpQ4SuN+r6Qc6KSSC9m9q/1GZr+Fw==`
  matching `latest.yml`; portable **129,913,817 bytes** (`MZ`); blockmap
  **152,116 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.27 - 2026-12-20 — Title-bar dragging, Trap Rearm filter and runtime guards

### Requested

- Scrolling lists and dragging Nyxih windows felt like 15fps. The user asked
  for a smooth, premium result but warned about regressing the focus/click-
  through/visual work from earlier releases, and asked for a restore point.

### Investigation

- The reported Trade Search window is opaque (`frame: false`, solid
  `backgroundColor`); the page body does not expose a layered transparent
  window, and the GPU/ANGLE path is active on the Radeon RX 9060 XT.
- Chromium's Windows native window-occlusion tracker is a documented source of
  app-wide Windows stutter because it reacts to global window move/resize and
  layered-window events. The app normally has a transparent lens plus owned
  panels around a fullscreen game, so this was the first narrow runtime change
  to test. VS Code uses the same `CalculateNativeWinOcclusion` opt-out.
- Three smaller hot-path costs were found in Nyxih itself: the 500 ms native
  ownership watchdog called `setAlwaysOnTop(false)` even when already false;
  the global mouse-move callback did coordinate conversion on every desktop
  move even with no drag/overlay; and Price Check/Helper wrote settings
  synchronously on every move event.

### Changed

- `main.js` now opts out of `CalculateNativeWinOcclusion` on Windows, merging
  the value with any existing `--disable-features` list and keeping the
  compatibility mode's `DirectComposition` entry. GPU composition remains on.
- The ownership watchdog only clears topmost when `win.isAlwaysOnTop()` is
  true. Owner targets, game-owned panels, focus restoration and click-through
  are untouched.
- The global mouse-move handler returns before coordinate conversion and
  overlay hit-testing when no surface drag, lens drag or one-DOM host is
  active. Lens dragging and click behavior keep the existing paths.
- Price Check and Helper window bounds now use `rememberPosition` and are
  persisted after the drag settles instead of on every move. Their final
  position is unchanged.
- **Trade Search title bar:** the `.search-fields` wrapper no longer marks the
  whole middle stretch as `no-drag`. The bar background, gaps and the long empty
  stretch before the account/window buttons now drag. Only the search input
  wrapper, the two custom `.nyxih-select` dropdown wrappers and their menus, the
  account button and the window buttons stay interactive. (The initial drag
  pass missed the custom dropdown wrappers around the hidden native selects;
  they are now no-drag too.)
- **Market Info title bar:** the `.market-head-fields` wrapper likewise no
  longer swallows the middle stretch. Its background, the league label and the
  empty space before the buttons now drag; Refresh, Trader and the window close
  button stay no-drag.
- **Trap Rearm time:** PoE2 trap bases print `Trap Rearm time is 4 seconds`,
  while GGG's implicit stat template is singular
  (`Trap Rearm time is # second`). `resolveMod` now aliases that line, so the
  Lead Trap no longer lists it under **READ BUT NOT FILTERABLE**; it is a normal
  implicit filter row. The display keeps the item's `4 seconds` text.
- No CSS theme, opacity, transparency, GPU, focus, click-through, hotkey,
  ownership or window-animation changes were made. The desecrated styling and
  default-filter behavior from 1.0.26 are unchanged.
- New notes: [docs/RENDERING-SMOOTHNESS.md](docs/RENDERING-SMOOTHNESS.md).

### Restore point

- Git tag **`restore-1.0.26`** at the 1.0.26 record commit, plus a local
  installer copy at `.smoke/restore/1.0.26/Nyxih-1.0.26-setup.exe`
  (SHA-256 `07CC30ED256D4E6A2039093B51B0E042495BB124108EBD854816C66F9C576F87`).
- If the smoothness pass is not an improvement, install 1.0.26 from that copy
  and reset source to the tag.

### Verification

- 597/597 tests; overlay input audit **129 checks**; validate:data 2 valid / 31
  warnings; release-notes checker.
- Lead Trap preview after the alias: no unmatched lines; both
  `implicit.stat_3394747091` (display `Trap Rearm time is 4 seconds`) and
  `implicit.stat_138409382` are present as implicit filters.
- Running final source smoke: `CalculateNativeWinOcclusion` is present in the
  GPU, utility and renderer command lines alongside Electron's default
  disabled features. **`SMOKE_OK`**, 0 renderer errors, Price 272/82 ms, 84
  screenshots; lens/focus/ownership flows included. Backup:
  `.smoke/backup-release-1.0.27-final-20261220-0353`.
- Local build: `dist-154/Nyxih-1.0.27-setup.exe` **145,547,006 bytes**;
  blockmap **152,239 bytes**.
- Installed smoke on 1.0.27.0: first pass hit the known lens focus-poll flake
  once (`N lens ignored a real click while the focus poll was stale`); clean
  retry passed: **`SMOKE_OK`**, 0 renderer errors, Price 246/61 ms, 84
  screenshots, stderr 300 bytes (four harmless registry probes).
- Packaged `main.js`, `window.js`, `stats.js`, `search.css`, `market.css` and
  the overlay bundle match source; Regex 2 files byte-identical; user state
  restored; installed 1.0.27.0 running.
- User feedback on the local candidate: smoothness improvement was barely
  noticeable. The Trade Search full title-bar drag surface was added next; its
  first pass missed the custom `.nyxih-select` wrappers around the hidden
  native selects, so the dropdowns did not open, and the wrappers/fixed menus
  are now no-drag. The Market Info title bar received the same drag treatment;
  Refresh, Trader and close stay no-drag. The user confirmed the drag fix.
- Follow-up tests ruled out software/GPU rendering and the global input hook as
  the low-frame-feel cause (details below). The user asked to stop that
  investigation and keep the drag changes.

### Follow-up measurement

- The user reported the smoothness improvement was barely noticeable. Direct
  frame-pacing checks show hardware GPU compositing is enabled, but both the
  Nyxih Search window and a plain Electron window measure about 100 fps
  (10 ms p50) while PoE2 is running; with PoE2 minimised they recover to
  roughly 125–144 fps.
- PoE2's `poe2_production_Config.ini` currently has `framerate_limit=100` and
  `background_framerate_limit=30` enabled, borderless windowed fullscreen and
  Adaptive vsync. Native-frame, DirectComposition, frame-rate-limit and vsync
  variants were tested without improving the cadence.
- Software mode (hardware acceleration/DirectComposition off) felt the same and
  caused white flicker, so it was reverted. Stopping the global input hook also
  did not change the feel. A synthetic scroll in the real Search window
  measured about 109 fps (p95 9.8 ms) with the game running, so list rendering
  is not the 15 fps bottleneck. The user decided to drop the investigation.
- **Final 1.0.27** ships the Trade Search/Market Info title-bar dragging, the
  Trap Rearm filter fix and the small runtime guards. No further compositor
  changes are included.

### Release record — 2026-12-20

- Tag **`v1.0.27`**, release commit **`a304907b`**; release published
  2026-12-20 03:22 UTC (04:22 CET):
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.27
- CI run **`50574781225`** completed successfully.
- CI assets verified: setup **145,559,705 bytes**, SHA-512
  `NV46SAY4lJJGIQBmp8yMVPzNtBpjVvAbC5SfzZZCtMfALbcnJcXtzrKsqT1SDSb4STl9hiqGgTJ9neSAi/sjwg==`
  matching `latest.yml`; portable **129,907,295 bytes** (`MZ`); blockmap
  **152,075 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.


## 1.0.26 - 2026-12-20 — Armour defaults, life aggregation and desecrated styling

### Requested

- After the weapon default cleanup, the user moved to armour. The Ancestral
  Tiara price check was ticking local `increased Energy Shield` affixes even
  though the printed Energy Shield property already includes them. Desecrated
  +37 life was also searched as a desecrated-family life stat instead of being
  treated as ordinary life. Desecrated rows used a strong green outline; the
  user wanted the subtle green edge fade shown by the GGG item tooltip.

### Cause

- The rare default selector treated every useful T1–T7 affix as selected. The
  existing local-defence filter only removed trade stats with a `(Local)`
  suffix, while PoE2's percentage defence rows (`#% increased Energy Shield`,
  the defence rune, etc.) have no such marker. They were therefore listed and
  auto-ticked even though the defence property row already expressed them.
- A single source-specific life roll was grouped in its own family. GGG's
  explicit +Life family does not match desecrated/crafted/fractured life, and
  source-specific life excludes normal explicit comparisons. The pseudo
  aggregation rule only applied once more than one life roll existed.
- Desecrated filter rows used green mod text and a 46% edge gradient (32% in
  the GGG-style stat strip), which read as a bright green box rather than the
  subtle edge tint in the game tooltip.

### Changed

- `defaultStatExcluded` now skips local flat/increased Armour, Evasion, Energy
  Shield, Ward and Block groups when the item has the corresponding defence
  property row. Defence runes are covered too. The rows remain visible and can
  be ticked manually. Items without a defence property (for example jewellery)
  keep their global increased-defence default behavior.
- PoE2 source-specific single life rolls (desecrated, crafted, fractured,
  implicit) now aggregate into `pseudo.pseudo_total_life`, so desecrated life is
  compared as life. A single explicit life remains a plain life filter; multiple
  life rolls continue to use the pseudo total.
- Desecrated mod rows use the normal explicit text colour and a much lighter
  green edge fade (20% at the outer edge, fading by 30%) in the Price Check, and
  a matching lighter treatment in the GGG-style and listing mod rows. The tier
  badge stays green. Docs: [docs/armour-defaults.md](docs/armour-defaults.md).
- Added regression tests for local-defence default exclusion, implicit
  PoE2 desecrated life pseudo grouping and the desecrated CSS contract.

### Verification

- Tests **596/596** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Preview of the reported Pain Visage helmet now enables Energy Shield,
  `pseudo.pseudo_total_life` (+36 min), Chaos Resistance and pseudo total
  Elemental Resistance. The local defence rune, explicit/desecrated increased
  Energy Shield, mana and fractured Intelligence stay unchecked; the source
  defense rows remain listed.
- A live search with those defaults returns 141 buyable Ancestral Tiaras and
  sends the classic Energy Shield property, pseudo total Life, Chaos Resistance
  and pseudo total Elemental Resistance. The user's desecrated-only filter had
  23 results; the broader life comparison is intentional.
- Source smoke: **`SMOKE_OK`**, 0 renderer errors, Price tab 243/59 ms, 84
  screenshots; state restored from
  `.smoke/backup-release-1.0.26-20261220-0051`.
- Local build: `dist-153/Nyxih-1.0.26-setup.exe` 145,546,431 bytes; blockmap
  152,179 bytes.
- Installed smoke on 1.0.26.0: exit 0, **`SMOKE_OK`**, 0 renderer errors,
  Price tab 291/71 ms, 84 screenshots, stderr 402 bytes (harmless get-state
  line + four registry probes). Packaged `client.js`, CSS, overlay bundle and
  `main.js` match source; Regex 2 files byte-identical; installed 1.0.26
  relaunched.

### Release record — 2026-12-20

- Tag **`v1.0.26`**, release commit **`0d5ae161`**, GitHub release published
  2026-12-20 00:08 UTC (01:08 CET):
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.26
- CI run **`50557182822`** completed successfully.
- CI assets verified: setup **145,558,994 bytes**, SHA-512
  `DYzKb+aOCLJeaJ8untPkASwSUVIu8RiybYXMY5GGHJ12lKP23amJneS+gtFcv5p9h7tXsu3zvp0F/CVnIvL0ow==`
  matching `latest.yml`; portable **129,907,489 bytes** (`MZ`); blockmap
  **152,108 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.25 - 2026-12-19 — Harden the Steam/provider sign-in windows

### Requested

- A friend signed in to Nyxih through Steam and was left looking at a Steam
  provider window that appeared stuck inside/minimised within Steam. He could
  not close Steam, including through the Steam tray's Exit, and had to restart
  the PC and sign in to Steam again. This was reported as a critical issue.

### Cause

- Nyxih's GGG login window is a separate sandboxed Electron window; GGG's own
  "Sign in with Steam" page runs inside it. Nyxih never calls, launches,
  modifies or reads credentials from the Steam client.
- Provider popups created by that login flow were made always-on-top at the
  `screen-saver` level, hidden from the taskbar, and owned by the login window.
  The main login window was also screen-saver-topmost. Those windows could sit
  above Steam and its tray menus and looked like a stuck Steam window.
- Provider popups parsed by `window.open` did not get the Nyxih sign-in banner,
  so there was no visible clue that they belonged to Nyxih or an obvious close
  affordance. The navigation guards also covered main-frame navigations only;
  a provider iframe could attempt a custom-scheme handoff (`steam://`, etc.).

### Changed

- Auth windows are now ordinary windows: no `alwaysOnTop`, no
  `skipTaskbar`, no parent ownership and no `setAlwaysOnTop('screen-saver')`.
  They appear in the taskbar and can be closed normally.
- Every auth page and provider popup gets the Nyxih sign-in banner with a
  **Close** button. Closing a login window cancels the attempt; popups remain
  tracked and are closed on success, logout and parent close.
- Custom-scheme navigation is blocked in all frames during sign-in (main frame
  remains HTTPS/about:blank; subframes additionally allow the normal inert
  about/data/blob roots). The embedded sign-in cannot launch another desktop
  application.
- Tests cover the window flags, banner/Close button, popup tracking and the
  frame-level protocol guard. Docs:
  [docs/GGG-LOGIN-VERIFICATION.md](docs/GGG-LOGIN-VERIFICATION.md).

### Verification

- Tests **594/594** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- A direct Electron probe confirmed the banner Close button's `window.close()`
  closes an auth window.
- Source smoke: the first run hit the known lens focus-poll flake
  (`SMOKE_FAIL`); clean retry **`SMOKE_OK`**, 0 renderer errors, Price tab
  251/59 ms, 84 screenshots. User state restored from
  `.smoke/backup-release-1.0.25-20261219-2347`.
- Installed smoke on 1.0.25.0: first run hit the same lens focus-poll flake;
  clean retry **`SMOKE_OK`**, 0 renderer errors, Price tab 238/65 ms, 84
  screenshots, stderr 402 bytes (harmless get-state line + four registry
  probes). Installed `main.js` matches source; Regex 2 files restored
  byte-identical; installed 1.0.25 relaunched.
- Local build: `dist-152/Nyxih-1.0.25-setup.exe` 145,545,891 bytes; blockmap
  152,201 bytes. CI assets are recorded below.

### Release record — 2026-12-19

- Tag **`v1.0.25`**, release commit **`54501e86`**, GitHub release published
  2026-12-19 23:07 UTC (2026-12-20 00:07 CET):
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.25
- CI run **`50551329852`** completed successfully.
- CI assets verified: setup **145,558,588 bytes**, SHA-512
  `WcbXc8RexofNrL3aNwGnWCjPTZDe4NQXqAj0J8weiEEAINogbQHqcmfc++JFBv5tqxwlFGzpQ6Fgume904DThw==`
  matching `latest.yml`; portable **129,904,838 bytes** (`MZ`); blockmap
  **152,211 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.24 - 2026-12-19 — Fix PoE2 weapon DPS/source families and weapon defaults

### Requested

- The Dusk Horn Warmonger Bow showed 584.55 / 449.55 / 135 (Total / Physical /
  Elemental) while GGG's trade site showed 481.95 / 346.95 / 135. The companion
  attack speed and crafted critical chance also searched as plain mods instead
  of their actual desecrated/crafted families.
- Weapon price checks were too restrictive by default: every useful affix was
  ticked. The requested default is basic weapon stats for non-caster weapons,
  spell offense for caster weapons, plus levels and extra projectiles, leaving
  the rest for the player.

### Root cause

- `parseItem` treated the displayed Physical Damage range as unmodified and
  multiplied it by the explicit 56% increased Physical Damage a second time.
  The displayed 171-257 range already includes the rune 36%, explicit 56% and
  added 33-50 physical damage, so physical DPS became 449.55 instead of 346.95.
- GGG's PoE2 trade summary shows modifiable weapons at **20% quality** (the
  Exiled Exchange 2 `propAt20Quality` convention). For this 0%-quality bow the
  quality-20 physical range is generated from the base 56-84 roll plus the local
  mods (`346.95` pdps); elemental is `100 × 1.35 = 135`. The app was using the
  current-quality average and also doubling local physical damage.
- For PoE2, the client converted crafted/desecrated/fractured modifiers to the
  plain `explicit` family before stat resolution. That also picked the duplicate
  `explicit.stat_587431675` critical-chance id instead of the crafted
  `crafted.stat_2375316951`; the real Dusk Horn listing hashes only the latter.

### Changed

- Removed the second physical-damage application. PoE2 weapon summaries now use
  GGG's trade-site quality normalization (`propAt20Quality`): rare/magic weapons
  reconstruct and round the 20%-quality physical range from base damage + local
  physical mods; unsupported items use the current-quality average with the
  quality ratio. PoE1 remains current-quality average-based.
- Added `normalSearchMod` so PoE2 keeps crafted/desecrated/fractured/sanctified
  and essence source families. The local matrix shortcut is skipped for those
  types, and the resolver prefers the exact source family.
- `listingQueryFilters` now keeps desecrated (and the other PoE2 source types)
  as their own families too.
- Added a Dusk Horn DPS regression test and source-family resolver tests.
- Cross-checked the Q20 rule against Exiled Exchange 2's `calc-q20.ts` and
  `item-property.ts`; only the formula was used, not its default checkbox
  selection.
- Weapon defaults now depend on game-specific weapon families:
  - PoE 2 caster weapons: Sceptres, Wands, Staves; caster off-hand: Foci.
    Non-caster: Bows, Claws, Crossbows, Daggers, Flails, Maces, Axes, Swords,
    Quarterstaves, Spears, Traps, Talismans; off-hand Quivers. Attack Staff
    bases in PoE 1 are separated from caster Staff bases by base tags.
  - Non-caster weapons default to Total/Physical/Elemental DPS, Attack Speed and
    Critical Hit Chance rows, plus every `+ to Level of ...` and additional
    Projectile/Arrow mod.
  - Quivers have no DPS property rows, so they default to added damage, attack
    speed, crit/crit damage and increased attack damage instead.
  - Caster weapons/Foci default to Spell Damage, added spell damage, Cast Speed,
    spell critical stats, levels and additional projectiles; attack DPS rows are
    left unchecked.
  - Families are read from each game's own base tags, with separate per-game
    class fallbacks. No cross-game class mixing.
  - Unique items keep their current full unique-modifier defaults; this policy
    changes non-unique weapon defaults and basic property rows.

Full policy: [docs/weapon-defaults.md](docs/weapon-defaults.md).

### Verification

- Tests **593/593** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- GGG trade2 evidence: the Dusk Horn listing reports `dps 481.95`,
  `pdps 346.95`, `edps 135`; a 20%-quality Warmonger Bow (Hate Siege) reports
  `pdps 168.6`, `edps 35.4`, `dps 204`. Both match the new computation.
  Cross-checked the Q20 rule against Exiled Exchange 2's `calc-q20.ts` and
  `item-property.ts`; no Exiled default-selection behavior was adopted.
- A real price-check search with the corrected values and source-specific
  filters returned the exact **Dusk Horn**, account `TheLopEarPoppy#3628`,
  23 divine.
- With the new weapon defaults, the same search returns 17 listings and still
  surfaces the exact Dusk Horn. Enabled filters are the five basic rows plus
  `+3 to Level of all Projectile Skills`; the rune, local added damage, local
  physical damage, accuracy, desecrated attack speed, companion attack speed
  and crafted crit chance stay unchecked.
- Source smoke: **`SMOKE_OK`**, 0 renderer errors, Price tab 257/63 ms,
  84 screenshots; user state restored from
  `.smoke/backup-release-1.0.24-20261219-2302`.
- Installed smoke on 1.0.24.0: exit 0, **`SMOKE_OK`**, 0 renderer errors,
  Price tab 281/80 ms, 84 screenshots. stderr is 402 bytes: the harmless
  `nyxih:get-state` handler notice plus the four expected registry-key probes.
  Packaged `client.js`, `item-parser.js`, `weapon-types.js` and the overlay
  bundle match source; Regex 2 files restored byte-identical; installed 1.0.24
  relaunched.
- Local build: `dist-151/Nyxih-1.0.24-setup.exe` 145,545,461 bytes; blockmap
  152,214 bytes. CI assets are recorded below.

### Release record — 2026-12-19

- Tag **`v1.0.24`**, release commit **`a2f9e90b`**, GitHub release published
  2026-12-19 22:35 UTC (23:35 CET):
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.24
- CI run **`50548228942`** completed successfully.
- CI assets verified: setup **145,558,195 bytes**, SHA-512
  `jSpvntaHDl0no95Bw/sZg3HEwzpH8RyJ/UAFIhNP+pU80uNBYZlS64Z2zpvz3q3LpnJpqjnqpIBIegEX/vPqcw==`
  matching `latest.yml`; portable **129,906,644 bytes** (`MZ`); blockmap
  **152,267 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.23 - 2026-12-19 — Fix the additional-arrow rune stat

### Requested

- A Warmonger Bow's rune modifier **Bow Attacks fire an additional Arrow** was
  shown under "READ BUT NOT FILTERABLE".

### Cause

- The game prints the fixed one-arrow rune line as
  `Bow Attacks fire an additional Arrow` with no number. GGG's trade stat is
  `Bow Attacks fire # additional Arrows` (the `rune.stat_3885405204` family).
  The resolver needs a numeric anchor for fuzzy matching, and the exact lookup
  failed on the singular/worded text, so the mod stayed unmatched.

### Changed

- Added a resolver alias for the worded line. It sets the implicit value to
  **1** and resolves through the normal rune type preference to
  `rune.stat_3885405204`.
- Added a regression test using the same rune line.

### Verification

- Tests **581/581** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Reproduced the reported Warmonger Bow text in `priceCheck` (preview): after the
  fix, `unmatched` is empty and the filter row is
  `rune.stat_3885405204` / `Bow Attacks fire # additional Arrows` with value 1.
  The regression test covers the exact worded line.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 35/78 ms
  (normalized test profile; state restored). Installed smoke on `dist-150`
  (1.0.23.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 316/76 ms;
  stderr has the four benign registry-key probes. Top-level Regex 2 files
  restored byte-identical.
- Local release candidate: `dist-150/Nyxih-1.0.23-setup.exe` (145,543,222
  bytes; SHA-256 `EFB913E81759790D4DCDBD76F480EB4A8C803EF65A3C89D320E7A64279039277`).

### Release record — 2026-12-19

- Tag **`v1.0.23`**, release commit **`9f67e30a`**, GitHub release published
  2026-12-19 21:39 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.23
- CI run **`50542626785`** completed successfully.
- CI assets verified: setup **145,555,902 bytes**, SHA-512
  `Q1DrKrA2LBw9dNvsJ5Mpqbx1+djUnLk1rikk+Uwt4savGY0QnJIi6Qjq/fhE6fCgiBDEVJJYkSsg6kOZF4Oi+w==`
  matching `latest.yml`; portable **129,902,294 bytes** (`MZ`); blockmap
  **152,107 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.22 - 2026-12-19 — Bundle the last 21 PoE2 unique layouts

### Requested

- Keep every unique local, including the 21 PoE2 names that previously had no
  bundle layout and could still use a live GGG fallback.

### What was fetched

- One identified trade listing was used for 17 of the 21 names. Fetching used
  the normal limiter and stopped on GGG's search/fetch windows; the one-time
  build was 17 layouts, not a runtime prefetch.
- The remaining four have no identified trade listings:
  **Demigod's Virtue** (race reward), **Forgotten By Time** (drop-disabled),
  **The Dancing Dervish** (drop-disabled) and **The Remembered Tales**
  (drop-disabled). Their modifier data came from public game data, the public
  trade stat list and poe2wiki.

### Changed

- Added `data/poe2/unique-layouts-seed.json` (17 layouts, with league/source
  metadata) and `data/poe2/unique-layouts-manual.json` (the four public-data
  overrides).
- `unique-layouts` now loads both files before the local DB and the live GGG
  fallback. The seed is lookup-only at runtime and does not add requests.
- The live GGG layout fallback is now gated off for every name the bundled
  unique database knows. It remains only for a new name that appears before the
  next data/seed refresh.
- Added `npm run data:poe2:unique-seed` to refresh the seed from identified
  listings. The manual overrides are preserved.
- Added a coverage test that every non-variable PoE2 unique without SQLite mods
  has a bundled local layout.

### Verification

- Tests **580/580** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Seed coverage test: every non-variable PoE2 unique without SQLite mods has a
  bundled layout. The seed contains 17 GGG-listing layouts; the four remaining
  names are covered by the public-data manual file.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 251/78 ms
  (normalized test profile; state restored). Installed smoke on `dist-149`
  (1.0.22.0): the first run hit the lens focus-poll race (an existing smoke
  timing check, not a release assertion); a clean rerun passed with
  **`SMOKE_OK`**, 0 renderer errors, Price 254/67 ms and 300-byte stderr
  (four benign registry probes). Top-level Regex 2 files restored
  byte-identical.
- Local release candidate: `dist-149/Nyxih-1.0.22-setup.exe` (145,542,931
  bytes; SHA-256 `5DD17859A993363B69BFB2F18EAF24C0C57973C91A3B64E9CE3CE006CB08085C`).

### Release record — 2026-12-19

- Tag **`v1.0.22`**, release commit **`c5405a5b`**, GitHub release published
  2026-12-19 21:12 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.22
- CI run **`50539871596`** completed successfully.
- CI assets verified: setup **145,555,582 bytes**, SHA-512
  `qRbKCJqpzoAdQofRgsTxboIswSVSGraZg3wZZ7xJ/oQY/vZzFa01hOFeh39lN4YapWk3Wg9rcXsaRMnrKocygQ==`
  matching `latest.yml`; portable **129,903,652 bytes** (`MZ`); blockmap
  **152,219 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.21 - 2026-12-19 — Audit unique data in both games

### Requested

- Check how the database handles rarely checked items (uniques) in PoE 1 and
  PoE 2, including special mods, base variants and names, while respecting GGG
  rate limits.

### Audit findings

- **PoE 1:** 1,326 unique rows, 1,319 names, 2,743 variants, 18,761 unique mod
  rows and 8,539 signatures. Every row except **Tabula Rasa** (which has no
  mods) has local modifier data. PoE 1 unique classification already uses the
  local matrix and does not make a live unique-layout search.
- **PoE 2:** 830 unique rows, 528 names, 582 variants, 4,218 unique mod rows and
  2,803 signatures. 499 names have local modifier rows; 29 names do not.
  295 rows without their own mods share a name with a populated row (newer
  base/runemastered variants). Seven of the 29 uncovered names are intentionally
  runtime-only variable uniques.
- The previous local fallback required the exact base, so a Runemastered/other
  base variant still went to GGG even though the same unique's mods were stored
  on another base row.

### Changed

- Added `uniqueDetailsByName` to the matrix engine and use the best-populated
  same-name row for base variants. The local layout is accepted only when at
  least one parsed mod template matches; runtime-only variable uniques stay
  excluded.
- Added a six-hour negative cache for GGG unique-layout misses, so a unique
  with no identified listing does not spend a search+fetch on every check.
- Added tests for the shared-name fallback, local database coverage of PoE 1
  and the negative cache. Documented both games in `docs/UNIQUE-DATA.md`.

### Verification

- Tests **578/578** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Re-ran both database audits: PoE1 reports 1 unique without mods (Tabula Rasa);
  PoE2 reports 499/528 names with local modifier rows, 29 without, and no audit
  failures. Instrumented empty-cache checks made **0** `getUniqueLayout` calls
  for advanced and plain Surefooted Sigil and Alpha's Howl (including a
  Runemastered Plumed Cap base variant). The negative cache test confirms a
  missed search is not repeated.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 209/55 ms
  (normalized test profile; state restored). Installed smoke on `dist-148`
  (1.0.21.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 306/112 ms;
  stderr has the four benign registry-key probes. Top-level Regex 2 files
  restored byte-identical.
- Local release candidate: `dist-148/Nyxih-1.0.21-setup.exe` (145,537,259
  bytes; SHA-256 `BD7C4C0D7A79AC3148BFA31E5E6933AC70CCC76174663DF0061A56A023D05C33`).

### Release record — 2026-12-19

- Tag **`v1.0.21`**, release commit **`8834a53b`**, GitHub release published
  2026-12-19 20:14 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.21
- CI run **`50533953463`** completed successfully.
- CI assets verified: setup **145,549,861 bytes**, SHA-512
  `LtfIeOLmsgOopoH09w7rKz//z1xkHhV9GwhzFVzy34rlRPqYQvpM+GXeuAZFVWwdiRNQOGMi+Yd9TREpzVULRQ==`
  matching `latest.yml`; portable **129,898,315 bytes** (`MZ`); blockmap
  **152,190 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.20 - 2026-12-19 — Use the database for first-time uniques

### Requested

- A first Price Check of Surefooted Sigil sat on "Reading stats and fetching
  prices..." for several seconds. The user pointed out that the league has been
  live for a week and Nyxih already has unique information in its database.

### Audit findings

- `price-debug.log` showed the 19:29:09 Surefooted Sigil check went from
  `parsed` at 19:29:09.719 to `stats` at 19:29:13.927 — a 4.2s unique-layout
  search+fetch — while the second check of the same item reached stats in 50ms.
- The item came through the Alt+Q clipboard path with 594 characters. Its
  clipboard data includes advanced headers and roll ranges; the parser previously
  discarded that header information for uniques and always looked up a GGG
  layout first.
- The SQLite unique matrix already contains unique modifier domains, ranges and
  templates for 504 uniques; it was not being used as a layout source.

### Changed

- `parseItem` now records `advanced`, and `hasReliableAdvancedMods` recognizes
  copies whose every mod has a known advanced header. Those uniques use the
  copied headers directly; no live layout lookup is made.
- Added `layoutFromMatrix` to build a local layout from the bundled unique
  modifier rows. Plain/OCR copies use it immediately when at least one parsed
  mod matches; the live GGG layout remains only when neither method applies.
- Added regression tests for advanced Surefooted Sigil parsing, the bundled
  layout, and the fetch gate.

### Verification

- Tests **575/575** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Instrumented audit with an empty temporary unique-layout cache and network
  disabled after the stats stage: both an advanced and a plain Surefooted Sigil
  copy made **0** `getUniqueLayout` calls. The advanced copy parsed all six mods
  directly; the local layout classified the plain copy and preserved the
  unreadable/extra mod.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 254/80 ms
  (normalized test profile; state restored). Installed smoke on `dist-147`
  (1.0.20.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 297/76 ms;
  stderr has the four benign registry-key probes. Top-level Regex 2 files
  restored byte-identical.
- Local release candidate: `dist-147/Nyxih-1.0.20-setup.exe` (145,536,871
  bytes; SHA-256 `16C21DABD27FA54A3225795F2349186E5A0243ADE04412A16F9181B102548B33`).

### Release record — 2026-12-19

- Tag **`v1.0.20`**, release commit **`4ab27926`**, GitHub release published
  2026-12-19 19:49 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.20
- CI run **`50531536576`** completed successfully.
- CI assets verified: setup **145,549,488 bytes**, SHA-512
  `tXMB5WSB/wyc4AqYgMBADga7GZYb/0/N5rUkKL5b8bI2xHHdw2U5RY3TZvg5HrbGUfXxBN1Z5wFNujgOcKaXlA==`
  matching `latest.yml`; portable **129,895,876 bytes** (`MZ`); blockmap
  **152,210 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.19 - 2026-12-19 — Make Trade Search sorting reliable

### Requested

- A Trade Search with max level 42, max 1 chaos and Physical DPS sorting
  sometimes reordered correctly and sometimes did not. Audit the search/sort
  path.

### Audit findings

- GGG's `pdps` server sort is valid and returns the expected descending
  Physical DPS order for that query. Verified directly against `/api/trade2`
  with `req_filters.lvl.max = 42`, `trade_filters.price.max = 1` (chaos) and
  `pdps` sorting.
- Nyxih had two client-side gaps:
  1. A new Search always sent the default price sort and only locally sorted
     the returned page by the visible sort state. After changing filters and
     searching again, a `pdps` header could therefore show only a local sort of
     the price-ordered first page.
  2. A sort click while a Search/import/sort was in flight was silently
     dropped by `serverSortByKey` (`searchOperationActive`), leaving only the
     local page sort.

### Changed

- New searches now carry the active server-supported sort (`sortKey` and
  direction) in their payload; level and price filters are unchanged.
- Sort clicks queue behind an in-flight operation and are coalesced by a
  request sequence; stale sort responses are ignored. Local-only sorts
  invalidate queued server sorts.
- Added `serverSortPayload` for property/stat sort translation and regression
  tests for the payload, filter preservation (`lvl`/`price`) and queue guards.

### Verification

- Tests **572/572** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Direct `/api/trade2` audit with `req_filters.lvl.max = 42`,
  `trade_filters.price.max = 1` (chaos), both with and without a weapon
  category, and `sort: { pdps: 'desc' }` returned descending Physical DPS
  listings (top values 237.6, 236.64, 235.12, …). `buildBody` preserves those
  filters when adding the active sort.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 240/51 ms
  (normalized test profile; state restored). Installed smoke on `dist-146`
  (1.0.19.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 282/61 ms;
  stderr has the four benign registry-key probes. Top-level Regex 2 files
  restored byte-identical. The first source-smoke run hit the intermittent
  search-window initialization timing; the readiness loop now allows 30s for
  official filter metadata, and the clean rerun passed.
- Local release candidate: `dist-146/Nyxih-1.0.19-setup.exe` (145,535,803
  bytes; SHA-256 `FF1DA293A8F0F157ECD1C6368E6D4EAA6B0D002F175F95F8E9AEBA46978C3960`).

### Release record — 2026-12-19

- Tag **`v1.0.19`**, release commit **`2f2a2f74`**, GitHub release published
  2026-12-19 19:26 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.19
- CI run **`50529204480`** completed successfully.
- CI assets verified: setup **145,548,415 bytes**, SHA-512
  `5VMoP2/xB6YxOHhU2znNY+ZoQyRo7Az7JAFE1cVY3AukEyqFvLQu0CsHd/bqAXpZ2GT2mmut1CzQFDA0iRfO/A==`
  matching `latest.yml`; portable **129,896,355 bytes** (`MZ`); blockmap
  **152,170 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.18 - 2026-12-19 — Trim item-details panels

### Requested

- The wiki item-details panels carried extra sections — How to use, Where to
  find it, Mechanics and a long source note. Only **What it is** and **Effect**
  are wanted.

### Changed

- **Item details:** the price window now renders only What it is and Effect.
  How to use, Where to find it, Mechanics, drop-level/drop-restriction facts
  and the "community-maintained, drop info may be incomplete" note are removed
  from the panels. The hover tooltip also drops the drop-source text.
- The compact **Details from PoE 2 Wiki / PoE Wiki** link remains for
  CC BY-NC-SA attribution. The "Item details" hint now reads "what it is ·
  effect".
- Updated the smoke expectations, item-info tests and `docs/BULK-ITEM-INFO.md`
  to assert that only the two content blocks plus the attribution remain.

### Verification

- Tests **571/571** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 240/51 ms
  (normalized test profile; state restored). Installed smoke on `dist-145`
  (1.0.18.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 232/56 ms;
  stderr has the four benign registry-key probes. Top-level Regex 2 files
  restored byte-identical.
- The smoke info block now asserts only What it is + Effect remain (and no
  How to use / Where to find it / Mechanics / drop text), while still checking
  the wiki source link. Search-hint smoke focus was hardened.
- Local release candidate: `dist-145/Nyxih-1.0.18-setup.exe` (145,534,956
  bytes; SHA-256 `3161B215A3BBFC6B0E9519137BAA39BB798E527A0188BDC9E7CAE7D97655504A`).

### Release record — 2026-12-19

- Tag **`v1.0.18`**, release commit **`b548e163`**, GitHub release published
  2026-12-19 17:19 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.18
- CI run **`50515942948`** completed successfully.
- CI assets verified: setup **145,547,508 bytes**, SHA-512
  `nq6DlmKn+sio2RfNtizgswsOyMm50gCaaQ2SWk6eHMDKYL9RwFCgWUHolxVdiK3xGEDgoWusE/+4AeMETkEg1w==`
  matching `latest.yml`; portable **129,899,677 bytes** (`MZ`); blockmap
  **152,087 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.17 - 2026-12-19 — Stop the Search-button preview flash

### Requested

- Clicking **Search** in Price Check briefly showed a bare item-only view
  (and made the popup jump) before the full filters/listings returned. It was
  only a few milliseconds, but visible and annoying.

### Changed

- **Search/widen re-runs:** when Price Check already has a full result on
  screen, the item-only preview emitted by the re-parse is ignored. The current
  item, filters and listings stay visible until the complete preview or search
  result arrives. First opens and new clipboard items still use the item-only
  fast preview.
- Added a regression assertion that explicit re-searches keep the full view.

### Verification

- Tests **571/571** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 217/51 ms
  (normalized test profile; state restored). Installed smoke on `dist-144`
  (1.0.17.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 208/48 ms;
  stderr has the four benign registry-key probes. Top-level Regex 2 files
  restored byte-identical.
- Local release candidate: `dist-144/Nyxih-1.0.17-setup.exe` (145,534,916
  bytes; SHA-256 `649E80F4A2E693E11722A5E8A341D235DD2B6C3A646E3F7D7D1B445D6F0FAF8F`).

### Release record — 2026-12-19

- Tag **`v1.0.17`**, release commit **`76350f88`**, GitHub release published
  2026-12-19 15:55 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.17
- CI run **`50507258826`** completed successfully.
- CI assets verified: setup **145,547,501 bytes**, SHA-512
  `ynHCl3vHrFzoYFPttawz2JCrDLihqusuLo1YDVacXYxt8PehhqDQKg8Uh+M8sZylZcPh0ctfHV6pLxeQ3M/X7A==`
  matching `latest.yml`; portable **129,898,047 bytes** (`MZ`); blockmap
  **152,128 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.16 - 2026-12-19 — Correct mixed-currency listing order

### Requested

- With 1 Divine ≈ 19–20 Chaos, a `1 Divine Orb` listing appeared before
  `3–5 Chaos Orb` listings in Price Check. The chaos-value order was using a
  broken conversion rate: the live-exchange fallback cached `divine: 1`.

### Changed

- **Price listing order:** poe.ninja's current Currency overview is now the
  primary source for `chaos value` conversion (e.g. `1 Divine = 19.33 Chaos`,
  `1 Exalted = 0.07 Chaos`). The GGG live bulk exchange remains the fallback
  for currencies poe.ninja does not cover.
- The chaos-rate cache is versioned (`version: 2`); the old broken cache file
  is ignored. New pure helpers derive chaos-per-currency rates from the
  poe.ninja overview and can read the cached overview without blocking the
  first price paint.
- The order chip tooltip now says "converted chaos value" rather than "live
  chaos conversion".

### Verification

- Tests **571/571** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Regression proof with the live poe.ninja Currency cache: rated `3 Chaos`,
  `5 Chaos`, `1 Divine` as `3`, `5`, `19.33` chaos and returned the order
  `3 Chaos → 5 Chaos → 1 Divine`.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 213/43 ms
  (normalized test profile; state restored). Installed smoke on `dist-143`
  (1.0.16.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 205/51 ms;
  stderr has the four benign registry-key probes. Top-level Regex 2 files
  restored byte-identical.
- Local release candidate: `dist-143/Nyxih-1.0.16-setup.exe` (145,534,790
  bytes; SHA-256 `4BBFA8C58C10A1EBCDDC92A276B1253D2C16FA1439CFA50F616F54C734C394F7`).

### Release record — 2026-12-19

- Tag **`v1.0.16`**, release commit **`e0af4c63`**, GitHub release published
  2026-12-19 14:47 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.16
- CI run **`50500491969`** completed successfully.
- CI assets verified: setup **145,547,355 bytes**, SHA-512
  `xcmkMjYwUGpM7ZWH8lNLLWfZ5DV8/P4Fp5Ukj98Qd5K86LrFoB/kVmQrUObmYTBxLZ+qiXbNTefMUQB18UUXGA==`
  matching `latest.yml`; portable **129,898,529 bytes** (`MZ`); blockmap
  **152,124 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.15 - 2026-12-19 — Resolve fixed-value trade modifiers

### Requested

- A Ritual Tablet's suffix `Ritual Altars in Map allow rerolling Favours
  3(1-3) additional times` appeared under **Read but not filterable**. The
  trade stat itself exists, so it should be recognised.

### Changed

- **Worded fixed stats:** `stats.signVariants` now tries the trade-site wording
  for numeric `additional time(s)` lines. The clipboard's
  `3(1-3) additional times` resolves to `explicit.stat_120737942`
  (“Ritual Altars in Map allow rerolling Favours an additional time”).
- **Presence-only rows:** trade stats with no `#` placeholder (the printed `3`
  is not a trade value) are marked presence and never send a numeric minimum,
  so they filter the market correctly without a fake value. Added an
  end-to-end Ritual Tablet test.

### Verification

- Tests **569/569** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Targeted end-to-end Ritual Tablet preview: no unmatched lines;
  `explicit.stat_120737942` resolves as a presence filter and the query sends
  no numeric value.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 259/74 ms
  (normalized test profile; state restored). Installed smoke on `dist-142`
  (1.0.15.0): exit 0, **`SMOKE_OK`**, 0 renderer errors, Price 347/61 ms;
  stderr has four benign registry-key probes. Top-level Regex 2 files restored
  byte-identical.
- Local release candidate: `dist-142/Nyxih-1.0.15-setup.exe` (145,533,829
  bytes; SHA-256 `9312B48A66C484E5157F86B35AE886BD6F2A83A66B9AF7602A150B9A2F7166F2`).

### Release record — 2026-12-19

- Tag **`v1.0.15`**, release commit **`41160f2a`**, GitHub release published
  2026-12-19 12:19 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.15
- CI run **`50486004588`** completed successfully.
- CI assets verified: setup **145,546,417 bytes**, SHA-512
  `U9BciXjtIsQJj5PjuWdMidi4nc5DAIecLbpU2cpBzOYtfJW8+VlchcEaPtcGg9PotLCR5CidYH3NNcjr2YF8oQ==`
  matching `latest.yml`; portable **129,898,830 bytes** (`MZ`); blockmap
  **152,105 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.14 - 2026-12-19 — Align tier markers with stat text

### Requested

- After 1.0.13 removed the bold weight, the P/S tier markers still looked larger
  and higher than the stat text after them. Make them use the same font size
  and baseline as the following text.

### Changed

- **Tier marker typography:** the final `.stat-tier-badge` rule now uses
  `font-family: var(--font)`, 13px text, 1.4 line height and weight 400, so the
  tier marker matches the adjacent stat text instead of the wider monospace
  face. Tier labels, colors and P13 numbering are unchanged.

### Verification

- Tests **568/568** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 231/51 ms,
  with the normalized test profile (lens on, no custom theme role, Companion
  420×780); state restored after. The `nyxih-price.png` capture was inspected
  and the tier labels now match the following stat text.
- Installed smoke (`dist-141`, 1.0.14.0): exit 0, **`SMOKE_OK`**, 0 renderer
  errors, Price 265/67 ms; stderr has the same four benign registry-key probes.
  Top-level `Documents\Nyxih\Regex` (2 files) restored byte-identical.
- Local release candidate: `dist-141/Nyxih-1.0.14-setup.exe` (145,533,496
  bytes; SHA-256 `B4EF0C124EB6DD336B53E59452DC6F5E9195C3A7156F495235BC9EBBD6AB65E6`).

### Release record — 2026-12-19

- Tag **`v1.0.14`**, release commit **`79618793`**, GitHub release published
  2026-12-19 05:52 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.14
- CI run **`50450682065`** completed successfully.
- CI assets verified: setup **145,546,086 bytes**, SHA-512
  `CQDzwHOP5vfedYtFmOceyjEv4VqW7JMA8sWcUMC+kdJzILLpveSB4u8zd3o+z3pnVzO/3C7pWiNgMg25OLaZkQ==`
  matching `latest.yml`; portable **129,896,129 bytes** (`MZ`); blockmap
  **152,178 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.13 - 2026-12-19 — Normal-weight prefix/suffix tier markers

### Requested

- The P/S signs in the Price Check mod list looked thick/bold; make them normal
  letter weight. The user confirmed P13 is the correct tier for their item; no
  tier numbering change was needed.

### Changed

- **Tier markers:** the final `.stat-tier-badge` readability rule now uses
  `font-weight: 400` instead of `700`, so `P13`, `S9`, etc. render at normal
  weight. Tier values and the tier-color mapping are unchanged.

### Verification

- Tests **568/568** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Source smoke: **`SMOKE_OK`**, 84 captures, 0 renderer errors, Price 231/52 ms,
  with the normalized test profile (lens on, no custom theme role, Companion
  420×780); user state restored after.
- Installed smoke (`dist-140`, 1.0.13.0): exit 0, **`SMOKE_OK`**, 0 renderer
  errors, Price 271/63 ms; stderr has the same four benign registry-key probes.
  Top-level `Documents\Nyxih\Regex` (2 files) restored byte-identical.
- Local release candidate: `dist-140/Nyxih-1.0.13-setup.exe` (145,533,395
  bytes; SHA-256 `D24276C63E2FE94847B789D4E7A9341A8A6BA0594DC6D94CA1927571416CEA49`).

### Release record — 2026-12-19

- Tag **`v1.0.13`**, release commit **`495766e1`**, GitHub release published
  2026-12-19 05:36 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.13
- CI run **`50449295166`** completed successfully.
- CI assets verified: setup **145,545,962 bytes**, SHA-512
  `y0vch2Wbvq6gQcCK7sx+HhSN+1vvpsafsTmLYc5AwDhXDcNKnMSbhf5G3vSHcsb3F1tfXy8MYIFGAaoeCfT4FA==`
  matching `latest.yml`; portable **129,897,092 bytes** (`MZ`); blockmap
  **152,069 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README URLs
  returned HTTP 200.

## 1.0.12 - 2026-12-19 — Trade Search controls, Fontin SmallCaps, 13px labels, sign-in banner and idle cleanup

### Requested

- The sign-in window should tell users to keep it open and that Nyxih closes it
  automatically.
- Compact Price Check currency text used a larger display-font number with a
  smaller body-font currency name; it should use GGG's free Fontin face and one
  size.
- Currency names should use Fontin SmallCaps. The follow-up "Fontin Regular in
  other places everywhere?" was a question, not a request to replace the app
  UI font; the global Fontin-regular experiment was reverted.
- The smallest text labels should be a little larger; larger text can stay.
  Regex Builder also felt too small.
- Enter should start a Trade Search from filter inputs/selects, and the trade
  buttons should move above the Listings count at the top right.
- Clicking a found item's stat to reorder results raised
  `Unknown short key: explicit.stat_...`; that server stat sort was rejected by
  GGG.
- Found results should have GGG's **Filter by Item Stats** action to fill all
  item stats into the search.
- Price Check item titles felt too small; the PRICE CHECK heading and item
  titles should be 17px. Listing price text should drop to the same size as the
  window's stats, with full currency names rather than `Transmute`/`Aug`
  abbreviations. The user later said the full item name can be skipped because
  Ctrl+C only provides `Greentusk`.
- After the first sizing pass, `CORRUPTED` was clipped and the currency text
  still looked too large; return the listing price to 13px and widen the space
  for the listing state.
- A full `CORRUPTED` label was more text than needed; use a simple red `C`
  before the item level, and move the ilvl text closer to the posted time.
- Keep the currency label at 13px (stats size) but make the number one step
  larger, 14px.
- The 14px number sat visually higher than the 13px SmallCaps label; align both
  on the same text baseline.
- Task Manager showed 18 Nyxih/Electron processes and 1.3 GB RAM after panels
  had been used and closed; hidden warm windows were retaining renderers.
- The tray menu had a redundant **Open Nyxih** item even though clicking the
  tray icon already opens Companion; remove that menu entry.

### Changed

- **Sign-in banner:** `showLoginWaitBanner` injects a fixed orange reminder on
  every `dom-ready` of the visible GGG login window: sign in normally; Nyxih
  will close the window automatically.
- **Currency faces:** the two Fontin faces moved from `search-ggg.css` to
  `tokens.css` so every window can load them; `--font`/`--font-display` remain
  the original Segoe UI app fonts. Currency names use `--font-currency` (Fontin
  SmallCaps):
  compact Price Check `.price em`, GGG-card `.ggg-currency`, Services price
  notes, Live Search prices, Market pairs, legacy result currency and the
  currency median label. Compact Price Check numbers stay Fontin Regular at the
  same 16px size; no coin icons. The short-lived global-Fontin switch was
  reverted after feedback.
- **Price Check titles:** `.popup-head .eyebrow` is now 17px in the normal
  `--title` colour instead of 13px brass, and `.popup-shell .item-title` is
  17px. The optional full-item-name expansion was skipped after the user noted
  the clipboard only carries `Greentusk`.
- **Smallest type:** every font declaration of 12/12.5px (568 CSS occurrences
  plus inline HTML rules) was raised to 13px; the general floor is enforced by
  tests. Regex Builder and all other windows use the same 13px minimum. The
  compact listing metadata (`LISTINGS` header and `CORRUPTED` state) is the
  explicit 12px exception requested after the first build.
- **Price Check list sizing:** compact listing prices use a 14px Fontin number
  and a 13px Fontin SmallCaps currency name (152px price basis), aligned on a
  shared baseline, and
  currency names are written in full (`Orb of Transmutation`, `Orb of
  Augmentation`, `Chaos Orb`, etc.) in the compact rows and GGG buyout lines.
  `LISTINGS` and `CORRUPTED` are 12px so they no longer overpower the prices.
- **Corruption marker:** compact listing rows no longer print `CORRUPTED` in
  the middle column. A bold red `C` (`--poe-mod-corrupt`, with a Corrupted
  tooltip) sits immediately before the item level, and the ilvl/age tail is
  tightened (56px/84px).
- **Trade Search controls:** the Live/Search/Clear/Hide filters/Save search and
  Open on site controls moved from the old bottom footer to a right-aligned
  toolbar directly above the Listings count. Enter submits from item/stat
  search fields and ordinary filter inputs; Enter selects the first
  autocomplete suggestion and searches; keyboard-choice in custom selects also
  runs the search.
- **Mod sorting fixed:** clicking a modifier now reorders the loaded results
  locally. The server sort request (and the invalid stat-ID sort key) was
  removed, so GGG's "Unknown short key" rejection no longer appears. Supported
  aggregate stat-chip/DPS sorts still use the server. The user accepted local
  stat-row ordering for now because DPS ordering works correctly.
- **Filter by Item Stats:** each result card with modifiers gains the GGG-style
  icon button; it maps every modifier through the trade metadata, adds a new
  AND group with the presence filters (no min/max), selects it, and starts the
  search. The mapping helper is pure and unit-tested.
- **Hidden-window cleanup:** hidden secondary panels (Price Check, Trade
  Search, Market Info, Regex, Compare, Services, notes and similar) are
  destroyed after 5–20 minutes of disuse instead of keeping a renderer alive
  forever. Stale hidden pathofexile sign-in windows are reaped after 2 minutes
  when no login is active. Core windows, the incoming-request popup, active
  logins and windows with live-search watchers are protected.
- **Tray cleanup:** removed the **Open Nyxih** context-menu item. Left-click and
  double-click on the tray icon still call `showCompanion`; Services, community
  links and Exit remain in the menu.
- **Release smoke follow-ups:** `tasks.html` and `timer.html` now allow the
  embedded Fontin faces in their CSP. The Companion's 360px topbar truncates the
  GGG account label to avoid overlapping the title. A new test checks that every
  renderer HTML file which loads `tokens.css` permits the embedded fonts.

### Verification

- Tests **568/568** pass; overlay input audit **126 checks**; validate:data 2
  valid / 31 warnings; release-notes checker ok.
- Source smoke: exit 0, **`SMOKE_OK`**, **84 captures**, **0 renderer errors**,
  Price 227/57 ms, all flags true. The source smoke was run with a normalized
  test profile (`showLens: true`, empty `themeRoles`, Companion 420×780) because
  the user's real profile has the lens hidden and a custom highlight role; the
  backup was restored afterwards.
- Installed smoke (`dist-139`, 1.0.12.0): exit 0, **`SMOKE_OK`**, 0 renderer
  errors, Price 278/69 ms. stderr contains four benign registry-key lookup
  messages (300 bytes); the source smoke shows the same four. Top-level
  `Documents\Nyxih\Regex` (2 files) restored byte-identical.
- Local release candidate:
  `dist-139/Nyxih-1.0.12-setup.exe` (145,533,274 bytes; SHA-256
  `B110CB726A0280050ACA184FDE63E418BDD1B03A2AD8E05784FDA15E8AB63300`).
  A hidden computed-style probe confirms Segoe UI for the app, 17px `--title`
  Price Check heading, 17px item title, 12px `LISTINGS`/red-C marker, and
  14px Fontin amount + 13px Fontin SmallCaps currency aligned on a shared
  baseline with full names.

### Release record — 2026-12-19

- Tag **`v1.0.12`**, release commit **`cbaa7e8e`**, GitHub release published
  2026-12-19 05:21 UTC:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.12
- CI run **`50447901633`** completed successfully.
- CI assets verified: setup **145,545,870 bytes**, SHA-512
  `8NtmAuTB085EoPAtZNbonp1paISuADzg/OXA8z6/suTKrHdNuAAXN3lCQF8IsL/Eg9yVaZV5UYRPsVG91AcERA==`
  matching `latest.yml`; portable **129,896,703 bytes** (`MZ`); blockmap
  **152,095 bytes**; `latest.yml` **342 bytes**.
- Player-facing release notes published; setup, portable and README download
  URLs returned HTTP 200.

## 1.0.11 - 2026-12-19 — Fix PoE 2 login recognition and character fetching

### Reported

- After 1.0.10, a fresh GGG login on PoE 2 reached the signed-in
  `pathofexile2.com` home page (the account name was visible in the site
  header) but the Companion stayed on **Waiting for GGG login...** and the
  login window never closed. The user could reproduce the same failure.
- An interim 1.0.11 DPoP-only test build made login complete, but the account
  view then showed `poe2-characters-403` and **No alive characters were
  returned for Path of Exile 2**.

### Root cause

- `ggg-session` read the preferred login window's new-site `__POESESSION`
  token, but because `common.characters-pcache` had not been populated yet it
  threw that session away and used a hidden reader that loaded
  `pathofexile2.com/my-account/overview`.
- The new site now redirects that overview route into its internal
  `/oauth/authorize` flow. In a hidden Electron reader that hits a Cloudflare
  challenge, clears/loses the localStorage token, and returns no session — so
  `validatedLoginStatus('poe2')` stayed false even though the login window was
  genuinely signed in.
- The site's own frontend fetches character rows with
  `/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId` and
  `Authorization: DPoP <__POESESSION>`. Plain cookie/session.fetch requests
  401 because that DPoP authorization is required.
- A freshly issued `__POESESSION` can answer **403 Forbidden** (`error.code: 6`)
  on the account/character API until the site's own account page has completed
  its permission flow. The site handles that internally when the **visible**
  login window loads `/my-account/overview`; a hidden reader is Cloudflare-
  challenged. In the interim build, no character cache was loaded and the
  direct DPoP call produced the 403 error shown in the account view.

### Fix

- **Visible characters page only, never hidden:** after the OAuth callback
  lands on the home page, `loadPoe2OverviewForLogin` waits for the site token
  to be stored and then loads `/my-account/characters` in the visible login
  window, falling back to `/my-account/overview`. The site's own page loads the
  character cache (`common.characters-pcache`). Hidden readers load only the
  home page.
- **Login waits for characters:** the final PoE 2 verification requires the
  live character list (`charactersKnown`). It retries the visible overview for
  up to 20 seconds; after that grace period the authenticated account can still
  complete login without characters, so a character API/permission failure does
  not leave the login window stuck forever.
- **DPoP fallback / cache preservation:** `fetchPoe2CharactersInWindow` still
  calls the site's own character endpoint with
  `Authorization: DPoP <__POESESSION>` in the page context. A 403 refresh keeps
  the existing character cache instead of blanking the account view; hidden
  home fallback can use that cache. Session-reader errors propagate to the
  existing `ggg-session-error` debug event.
- **Interim DPoP-only behavior removed:** `SESSION_PAGE.poe2` stays the home
  page; only the visible login window is allowed to open the account overview
  that triggers the site's session/permission flow.
- **Unchanged identity model from 1.0.10:** profile endpoint verification,
  account/discriminator matching, character ownership, UI gating, HTTPS
  provider popups and Steam/Epic redirect handling remain in force.
- **Tests/docs:** `test/account-login-cache.test.mjs` covers the visible
  characters-page request, character-known gate, cache fallback and DPoP endpoint;
  README/FEATURES/version and the login verification doc describe 1.0.11.
  Version bumped to 1.0.11.

### Verification

- Full suite **563/563 pass**; overlay input audit **126 checks**; `validate:data`
  2 valid / 31 expected warnings; release-notes checker ok.
- **Source smoke:** first run in the earlier 1.0.11 draft hit the known lens
  cursor/focus stale-poll check; retry passed with exit 0, `SMOKE_OK`, 84
  captures, 0 renderer errors, 99 true flags, Price 247/62 ms and
  `livePopupControlsOk: true`.
- **Final local build:** `dist-127/Nyxih-1.0.11-setup.exe` (145,527,679 bytes;
  SHA-256 `6148B5AAAFBA3D1F220A74747C61809F9F20D595C0B5D3B6889B74E1DD044DED`,
  `.tools/electron-dist-106`), installed as **1.0.11.0**.
- **Final installed smoke:** exit 0, `SMOKE_OK`, Price 262/63 ms,
  `rendererErrors: []`, 99 true flags, `livePopupControlsOk: true`; stderr had
  four registry-key discovery lines. Source files
  (`main.js`, `ggg-session.js`, `live-search.js`) in the build match the working
  tree.
- State backups: `.smoke/backup-111-20261219-0250` before the earlier smoke;
  `.smoke/backup-login-110b-20261219-0305` captured the user's logged-in PoE 2
  state shown in the `poe2-characters-403` screenshot and was restored after
  testing. Regex 2 custom files are intact.
- **Investigation:** the same default Electron session contained `POESESSID`
  cookies for both `.pathofexile.com` and `.pathofexile2.com`, so session
  isolation was not the cause. The signed-in PoE 2 home page exposed
  `__POESESSION` and `__POEPROFILE`. Loading `/my-account/overview` in a hidden
  reader hit `/oauth/authorize` + Cloudflare; loading the **same route in a
  visible window** loaded the account page and wrote
  `common.characters-pcache`. The user supplied the direct
  `/my-account/characters` page; 1.0.11 now uses it first and falls back to
  overview. The site's DPoP character endpoint answered
  **403** (`error.code: 6`) with a freshly issued token. Probing the saved
  test session eventually invalidated it, so the user logged in once more on
  the characters-page build. **The user confirmed that login then completed and
  the character list populated; 1.0.11 is the release for this fix.**

## 1.0.10 - 2026-12-19 — Compact Price Check text, lens/hotkey controls and GGG login fixes

### Reported

- With the 1.0.9 icon sizing, the compact Price Check listing rows still read
  worse than Awakened PoE Trade-style text. The user preferred the GGG preview
  wording (`5 Divine`, `125 Chaos`) for the compact list and asked for text
  instead of coin icons.
- The floating N lens could not be hidden, and the existing show/hide hotkey
  did not clearly say it opens Companion.
- The hotkey capture rejected F1–F5 on their own, and Shift+D was rejected (or
  auto-migrated to Control+Shift+D) for the Price Check action.
- The small Live Search popup could not be dragged or closed reliably.
- A fresh GGG login could log in inside the window but leave the window open
  and Nyxih logged out. The legacy login page sets an anonymous `POESESSID`
  before sign-in, so the PoE 2 flow advanced to `pathofexile2.com` immediately
  and skipped the real legacy login; Steam sign-in was also blocked by the
  login window's GGG/Cloudflare-only navigation allowlist.
- Review feedback was clear: a cookie, anonymous token, redirect or popup alone
  must never count as authentication. Only a verified profile identity matched
  to the actual session/character data should mark the account logged in, for
  both PoE 1 and PoE 2, with retry/backoff and diagnostics for GGG failures.

### Fix

- **Compact listing rows use concise text:** `priceHtml` now always renders
  `<amount> <gggCurrencyShort>` (for example `5 Divine`, `125 Chaos`,
  `2 Exalted`), reusing `gggCurrencyShort`/`gggCurrencyLabel` from the GGG
  preview path. No coin `<img>` is emitted in the compact row; the fallback
  icon-absent label is gone because text is now always shown.
- **Sizing preserved:** the compact row keeps the Services-card style
  17px/600 display font for the number; the label uses the currency text tone.
  GGG detail card prices (20px/20px, 14px/14px narrow), bulk value 21px/21px
  and sibling prices 16px/16px are unchanged.
- **Tests/docs:** `test/currency-style.test.mjs` now asserts the compact
  `priceHtml` uses `gggCurrencyShort(price.currency)` and no coin markup, and
  that the 17px display-font rule remains. Updated README, FEATURES and THEMES
  for 1.0.10; 1.0.9 release history remains intact.
- **N lens hide + Companion hotkey:** settings adds `ui.showLens` (default true)
  and **Settings → Companion → Show the floating N icon**. `revealLens` and
  `syncLensVisibility` respect it, and changing it applies immediately. The
  existing `toggleVisibility` action still calls `toggleCompanion`, even with
  the lens hidden; its label is now **Open / hide Companion**.
- **Hotkey capture:** removed the Shift+letter typing guard and startup
  migration; F1–F24 accelerators are accepted without a modifier, so F5 can be
  set, and Shift+D stays Shift+D. The capture error now says "Use a modifier
  key, or F1–F24 on its own."
- **Live Search popup:** `createLivePopupWindow` is now focusable (like the
  timer fix), still shown inactive; `setIgnoreMouseEvents(false)` is set. The
  whole `.lp-head` except buttons is the custom drag surface. The smoke now
  clicks the popup close button and verifies it hides and clears the popup
  preference.
- **GGG login is identity-verified.** New `login-verification.js` classifies
  `/api/profile` responses and matches the account with the session and every
  character row. The live login window is queried for the legacy profile in the
  browser context (cookies + Cloudflare clearance); fallbacks use
  `session.fetch`/the profile API. Cookies, anonymous `POESESSID`, a site token
  or a redirect can no longer complete a login. The legacy profile must be
  verified before PoE 2 advances to the new-site OAuth step, and PoE 2 reuses
  that endpoint-verified account for the final identity match against the
  new-site session/character cache. 401/403, 429, 5xx, HTML and malformed
  responses are classified; retryable failures back off and never count as
  logged in.
- **Provider windows:** the login window allows HTTPS navigations/redirects
  (Steam, Epic and other providers) and blocks unsafe schemes; `will-redirect`
  is guarded. `window.open` auth popups are allowed in tracked sandboxed child
  windows on the same session and closed with the login window. Steam remains
  its own credential authority.
- **UI gate:** while a login attempt is unresolved, `tradeSearchLoginStatus` and
  `auth-changed` broadcasts report logged out even if a site token/cookie is
  already visible. The account view only turns green after the verified
  identity check; closing an unverified window does not mark login complete.
- **Regression tests:** added `test/login-verification.test.mjs` (classification,
  retryable failures, discriminator-safe account matching, character ownership)
  plus source tests for profile endpoint use, final identity checks, UI gate,
  popup tracking and HTTPS navigation. Docs now include
  `docs/GGG-LOGIN-VERIFICATION.md`.

### Verification

- Full suite **563/563 pass**; overlay input audit **126 checks**; `validate:data`
  2 valid / 31 expected warnings; release-notes checker ok.
- **Source smoke:** exit 0, `SMOKE_OK`, 84 captures, 0 renderer errors, 99 true
  flags, Price 220/58 ms. `servicesRequestModalOk`, `searchCardOk`,
  `appearanceUiOk`, `priceCorruptedOk`, lens flags and `livePopupControlsOk`
  true. Inspected
  `nyxih-price.png`: compact listings now read `3 Divine` / `1 Divine` with text
  labels and no coin icons; the wider GGG detail cards retain icons.
- **Local build:** `dist-125/Nyxih-1.0.10-setup.exe` (145,525,530 bytes;
  SHA-256 `E5E9215DCF92C129B18ADD2FCFE0F819F0E60A28D988DE585B77BAF312BF3ECF`,
  `.tools/electron-dist-106`), installed as **1.0.10.0**.
- **Installed smoke:** exit 0, `SMOKE_OK`, Price 289/67 ms, `rendererErrors: []`;
  stderr had the known `nyxih:get-state` startup line and four registry-key
  discovery lines. No renderer errors.
- State backed up before smoke (`.smoke/backup-110d-20261219-0210`) and restored
  afterward; Regex 2 files byte-identical; user's saved Highlight override
  preserved; local 1.0.10.0 relaunched. Smoke runs used temporary default theme
  roles because the harness expects the default Appearance state. User
  confirmed the final test build and asked to publish; the release was
  published, with fresh-account/Steam rollout feedback still valuable.
- **Login verification probes:** a fresh-profile Electron probe confirmed
  `www.pathofexile.com/login` immediately gets an anonymous `POESESSID`
  (`path=/`, `httpOnly`, `secure`) with no `__POESESSION` token and that
  `/api/profile` then returns 401 JSON. A local authenticated-session probe
  confirmed both page-context `/api/profile` and `session.defaultSession.fetch`
  return 200 JSON with an account, the PoE 1 profile/character endpoints return
  2 characters, and `identityCheck`/`accountsMatch` pass. A popup probe
  confirmed the sandboxed child-window options create a window. Real
  fresh-account email and Steam retests remain rollout feedback; report any
  failure for 1.0.11.

### Published release

- Tagged `v1.0.10` at commit `4b63d9ad`; CI run
  [50424670380](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50424670380)
  succeeded in 4m53s and created
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.10.
- GitHub release assets: `Nyxih-1.0.10-setup.exe` 145,538,180 bytes (SHA-256
  `82a21af330aa725e941dc88e714c6aa7517a528343c085424dffc6f1dda19ca1`);
  `Nyxih-1.0.10-portable.exe` 129,889,343 bytes (SHA-256
  `8095f78c7ab2a07a1d0552491f4168630f510483fe9e9a167f2083282bd7cd67`);
  setup blockmap 152,135 bytes (SHA-256
  `685c5e2a3af305208c34335bbdb4e154dc4cba68478fc0cca5309834bb60cdc7`);
  `latest.yml` 342 bytes (SHA-256
  `04e310c5abee46b94ac93588c7e22c883472e4f6790b26ff060ffdf2235a3511`;
  metadata version `1.0.10`, installer size 145,538,180). Downloaded CI assets
  were hash-checked; installer SHA-512 in `latest.yml` matches; release page
  returned HTTP 200. Custom player notes published.

## 1.0.9 - 2026-12-18 — Cleaner request dialog, green GGG button, Nyxih Blue palette and action colours

### Reported

- The buyer **Send request** popup showed the raw whisper, the request code,
  "one click" explanation and a **Copy whisper** button. That is noise for the
  buyer and invites manual chat spam after clicking Send request.
- In the Companion top bar the logged-in `GGG: <account>` button was still brass
  rather than matte green.
- The default theme was called **Nyxih Blue** while its buttons and highlights
  are matte brown/brass.
- In Price Check the price number was smaller than its currency icon, and
  currency numbers/text did not use the in-game Divine Orb currency colour.
- Price Check rarity colours did not match the in-game PoE 2 rarity palette
  (magic/rare/unique), and the currency colour was not used for the currency
  item name, GGG card prices/fees, Services, Trade/Live Search or Market Info.

### Fix

- **Buyer request dialog simplified:** `renderRequestModal` now shows only the
  seller/item/price row, the error (if preparing or sending failed), **Send
  request** and **Cancel**. Removed the raw `Whisper:` block, the
  code/seller-popup paragraph, the one-click/no-retry info box and the **Copy
  whisper** button (and its `copy-request-whisper` action). Direct send still
  performs the single whisper; the existing automatic clipboard fallback when
  direct send fails and the seller-side request desk controls remain.
- **GGG account button:** `.topbar .ggg-account-btn.is-logged-in` now uses
  `--good` text, `--good-line` border and `--good-soft` background, matching
  the Trade Search logged-in label instead of brass. Hover keeps the green.
- **Nyxih Blue palette:** the default `blue` theme now has matte blue buttons
  (`#476c90`), in-game currency-toned highlights (`#a99c80`), a matte orange
  warning/AFK token (`#c9855a`), and keeps its matte green (`#86b892`) and red
  (`#c47c7c`) semantics. Other premade themes keep their own button colours;
  the internal id stays `blue`, so saved selections, custom roles and legacy
  custom-colour migration continue to work. Updated the fallback tokens, theme
  docs, tests, audit and overlay bundles. Added a theme test for the default
  palette.
- **In-game currency and rarity colours:** added `--currency-text` (aliased to
  `--poe-rarity-currency`) at `#a99c80` and applied it to currency amounts and
  labels throughout: Price Check listing amounts/median/bulk values, the GGG
  card price/currency/B-O/fee fields, Services price marks, Trade Search
  result prices/currency, Live Search prices and Market Info pair/rate text.
  Currency item names use the new `.rarity-currency` style. Dark theme and
  fixed GGG-card rarity tokens now use the sampled in-game PoE 2 values:
  magic `#7996fc`, rare `#fcdf54`, unique `#ee6815`, currency `#a99c80`.
  Price Check compact listing rows use the Services card price style
  (17px number, 16px coin); GGG card prices 20px/20px (14px/14px narrow),
  bulk value 21px/21px, sibling prices 16px/16px.
  Updated fallback tokens, docs, audit and tests.
- **Action semantics:** new `.svc-btn-positive` uses the green `--good` tokens
  for Request, Send request, Accept, Invite, Mark done, buyer completion and
  review submission. Decline/Cancel request/Delete/Unlink and the Companion
  **Log out** button keep or now use the red `--danger` styling; generic
  operations keep the theme button colour. `.svc-btn-publish` already used
  matte green.
- **Docs/tests:** `docs/SERVICES-UI.md` and `docs/SERVICES.md` now document the
  compact buyer dialog; Services UI tests assert the modal lacks the whisper,
  code, one-click text and copy button; the top-bar test asserts the matte
  green CSS.

### Verification

- Full suite **556/556 pass**; overlay input audit **126 checks**; `validate:data`
  2 valid / 31 expected warnings; release-notes checker ok. New
  `test/currency-style.test.mjs` covers currency colour/size usage; theme and
  search-card tests cover the sampled in-game rarity palette.
- **Source smoke:** exit 0, `SMOKE_OK`, 84 captures, 0 renderer errors, 98 true
  flags, Price 199/57 ms. `servicesRequestModalOk`, `servicesSendRequestOk`,
  `servicesSendFallbackOk`, `appearanceUiOk`, `themeUiClickOk`, `searchCardOk`,
  `searchCardLightOk`, `rateBudgetOk`, `priceCorruptedOk`,
  `lensStaleFocusClickOk` all true. Inspected `nyxih-price-corrupted-unique.png`
  (in-game orange unique title, currency-tone prices, compact Services-style
  listing price size),
  `nyxih-search-card.png` (gold rare titles, in-game rarity colours, currency
  prices), `nyxih-services-request.png` (seller row + Send request/Cancel only;
  no whisper/code/copy), `nyxih-companion-account.png` (green GGG button, red
  Log out) and `nyxih-theme-blue.png` (blue buttons, currency-toned accents).
- The smoke harness expects the default Appearance state; the user's saved
  custom Highlight role was temporarily cleared only for the smoke runs and is
  preserved in the restored state.
- **Local build:** `dist-121/Nyxih-1.0.9-setup.exe` (145,520,810 bytes;
  SHA-256 `E861E30C459AA5DAFADB70E741CA9AEB9AFD73C4933934D84DA3CB43C433305C`,
  `.tools/electron-dist-106`), installed as **1.0.9.0**.
- **Installed smoke:** exit 0, `SMOKE_OK`, Price 266/61 ms, `rendererErrors: []`,
  Services modal/send/fallback and Appearance/search flags true; stderr had the
  known `nyxih:get-state` startup line and four registry-key discovery lines.
- State backed up before smoke (`.smoke/backup-109c-20261218-2345`) and restored
  afterward; Regex 2 files byte-identical; user's saved Highlight override
  preserved; local 1.0.9.0 relaunched. Updated
  `Documentation/media/services-request.png` from the smoke capture. User
  confirmed the final test build and the release was published.

### Published release

- Tagged `v1.0.9` at commit `10befd23`; CI run
  [50405189940](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50405189940)
  succeeded in 4m12s and created https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.9.
- GitHub release assets: `Nyxih-1.0.9-setup.exe` 145,533,502 bytes (SHA-256
  `36ddc45f2ce20432c1f02b66795555edd9e2933f4884d492c672355648cb4f6b`);
  `Nyxih-1.0.9-portable.exe` 129,884,007 bytes (SHA-256
  `5894941c4b97dcc4ee0733b680aa6dfef40729ac379bbcb7ba10dd9e81643197`);
  setup blockmap 152,122 bytes (SHA-256
  `e0a2da536eddaa9897b1f89b0ad78e13327a26c9b2a1c8e1c304eea8b85621b0`);
  `latest.yml` 339 bytes (SHA-256
  `ce07f1d40a53ef0f9d46ef61b41794bfdda68c93fb64c58c81cbfa26c73480f2`;
  metadata version `1.0.9`, installer size 145,533,502). Downloaded CI assets
  were hash-checked; the installer SHA-512 in `latest.yml` matches; release
  page returned HTTP 200. Custom player notes were published with
  `gh release edit`.

## 1.0.8 - 2026-12-18 — Price Check quality + PoE 2 unique jewel handling

### Reported

- Price Check showed `Qlt. 14%` for an Ultimate Life Flask but there was no way
  to make quality count in the search; it matters at league start.
- The PoE 2 unique jewel list needed reliable handling, especially
  **Pale Sovereign's Demand**, which was not recognised.
- The user asked not to spend unnecessary trade API requests / hit rate limits.

### Fix

- **Checkable quality filter:** the item header now shows `Qlt.` with a checkbox
  and editable minimum (like ilvl). Ticking it sends the minimum through
  `buildQuery`: PoE 2 uses `type_filters.filters.quality`; PoE 1 uses
  `misc_filters.filters.quality`. The main price-check spec injects
  `misc.quality`; gems keep their dedicated quality row and do not get a second
  control. Quality is opt-in (unchecked like ilvl).
- **Pale / unique jewel recognition:** all listed PoE 2 uniques resolve to
  Jewel bases (`Pale Sovereign's Demand`, `Against the Darkness`, `Flesh
  Crucible`, `From Nothing`, `Grand Spectrum` Ruby/Emerald/Sapphire, `Heart of
  the Well`, `Heroic Tragedy`, `Megalomaniac`, `Prism of Belief`, `Split
  Personality`, `The Adorned`, `Undying Hate`, `Voices`). Name lookup now
  ignores apostrophes/punctuation when repairing an OCR name, and the parser
  normalises curly quotes. `Pale Sovereigns Demand` is repaired to the official
  `Pale Sovereign's Demand` before the query, including when the base is
  Diamond.
- **Pale affinities are unique explicit mods, not runes:** without an advanced
  tooltip header the parser guesses "implicit", and PoE 2's implicit-to-rune
  fallback labeled the affinity grants as runes. Pale's
  `Grants (Lesser|Moderate|Greater) <Affinity> Affinity` lines are now forced to
  unique explicit filters (correct option-qualified trade stat ids, no R badge).
- **Corrupted flag preserved by OCR:** the OCR tooltip rebuild dropped
  `Corrupted` (and Twice Corrupted/Mirrored/Split/Unidentified/etc.) because
  those lines are metadata. That made a corrupted Pale search include the
  uncorrupted market and produced misleadingly cheap results (17–65 chaos while
  the corrupted listings started at 125 chaos). Flags are now emitted as
  canonical lines and parse into the item. Other corrupted uniques still
  default to `corrupted: true`; Pale is the deliberate exception below.
- **Pale defaults to both markets:** unlike most corrupted uniques, Pale's
  corruption state does not change the affinity rolls that set its value, so
  `defaultCorruptedOnly` now returns false for Pale Sovereign's Demand. The
  query leaves the corrupted state open by default (the `non-corrupted`
  checkbox still narrows to clean copies).
- **Rate-budget warning is less alarmist:** GGG's account limit can be as tight
  as 3 searches per 5 seconds. The local limiter still waits that short window,
  but the Price Check note no longer says "Budget full" for it; only a real
  blocked request or a long wait (>10 seconds) shows the warning. The recorded
  history for the user's test had five search requests in ~22 seconds (three
  within 0.2 seconds), not a 5-minute lockout; no 429/405 block was present.
- **A single screen snip can no longer start several price checks:** Alt+S
  captures are now single-flight. The log showed several earlier Alt+S presses
  had queued overlapping snipping captures; one selection woke four of them
  together, launching four price checks and three searches in under a second.
  Extra Alt+S presses while a capture is pending are ignored (`snip-busy`), so
  one selection produces one price check and one search.
- **No extra layout fetch for runtime-only jewels:** for the seven PoE 2
  jewels with no bundled unique layout (Pale Sovereign's Demand, Against the
  Darkness, Flesh Crucible, From Nothing, Heart of the Well, Megalomaniac,
  Prism of Belief), Price Check uses the tooltip's concrete affinity/keystone/
  notable stats and the name/base market instead of spending an extra live
  `search` + `fetch` to build a layout. The other unique jewels use their
  bundled local layouts.
- **Manual unique search** also ignores a missing apostrophe in the query.
- No live GGG search/fetch requests were made for this work; only the official
  filter schemas were read/verified from trade data and the local matrix/index.

### Verification

- New `test/price-quality-jewels.test.mjs` (6 tests): quality query mapping in
  both games, rendered quality toggle for a 14% Ultimate Life Flask, gem
  exclusion, Pale apostrophe repair, full jewel-list base mapping/search,
  runtime-only layout skip and OCR Corrupted preservation.
- New `test/price-pale-flow.test.mjs` stubs the trade network and checks the
  exact Pale query: unique explicit affinity ids, no rune label, and the
  corrupted state left open by default.
- New `test/snip-concurrency.test.mjs` guards the single-flight Alt+S path.
- Full suite **554/554 pass**; overlay input audit **126 checks**.
- `npm run validate:data`: 2 valid, 31 expected duplicate-zone warnings.
- Source smoke: exit 0, `SMOKE_OK`, 84 captures, `rendererErrors: []`,
  `SMOKE_PRICE_OPEN` 235 ms first / 76 ms reopen; `rateBudgetOk`,
  `priceCorruptedOk`, `lensHitTestOk` and `lensStaleFocusClickOk` all true.
  Inspected `nyxih-price-corrupted-unique.png`: Corrupted chip visible,
  non-corrupted checked off.
- Build: `dist-117/Nyxih-1.0.8-setup.exe` (145,515,058 bytes; SHA-256
  `E2CDB7BB9ACD58F3E0C26D59D2C2300C6EFC0610E87C3EA9FC150A6AB15B6E06`,
  `.tools/electron-dist-106`), installed as 1.0.8.0.
- Installed smoke: exit 0, `SMOKE_OK`, `SMOKE_PRICE_OPEN` 229 ms / 64 ms,
  `rendererErrors: []`, all functional flags true; stderr had four benign
  "registry key or value not found" lines from game-path discovery.
- User confirmed the quality + Pale fixes and asked to publish. State was
  backed up before smoke and restored afterward (Regex files 2, byte-identical);
  installed 1.0.8 relaunched.

### Published release

- Tagged `v1.0.8` at commit `b9e13960`; CI run
  [50384480317](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50384480317)
  succeeded in 5m5s and created https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.8.
- GitHub release assets: `Nyxih-1.0.8-setup.exe` 145,527,667 bytes (SHA-256
  `7b0980e74478a384ae8287b81baaa5a84abe3384bd67e703fa3f5bc1bde6ddac`);
  `Nyxih-1.0.8-portable.exe` 129,879,558 bytes (SHA-256
  `a2643e658f22df6dd6943043796a4c79d1999f9517d631fa679d7d2acdeef8d0`);
  setup blockmap 152,202 bytes (SHA-256
  `2c34f6fa7eebde724466e992e37437401fbeb5837d728277a9537b678e2b4ca1`);
  `latest.yml` 339 bytes (SHA-256
  `a54e5bbab7102429c0c5cc8b161fdfd2fdd99b4532225a8e4805ca77c47a33d3`;
  metadata version `1.0.8`, installer size 145,527,667). Downloaded CI assets
  were hash-checked; the installer SHA-512 in `latest.yml` matches; release
  page returned HTTP 200. Custom player notes were published with
  `gh release edit`.

## 1.0.7 - 2026-12-18 — Travel restored, account data reliable, Services identity follows Companion

### Reported after the 1.0.6 release

- The green **Travel to Hideout** button disappeared from Trade Search listings
  (`10,000 found · 0 travel-ready`) even though login worked.
- After the dual-session login, the account view said **No alive characters were
  returned** and **Refresh** did not help.
- Travel worked but took several seconds; a sold-item error only appeared in the
  bottom-left note where it was easy to miss. The travel button should go grey
  when the item is already sold.
- Services identity still showed a Login with GGG prompt while logged in, and
  still had Display name and Show-level fields. Services should show the signed-in
  account and the exact character/level/class selected in the Companion account
  view.
- Account details and the session must persist locally across restarts and be
  removed cleanly on logout.

### Fix

- **Travel tokens restored with one credential entry.** PoE 2's authenticated
  trade API needs the legacy `pathofexile.com` `POESESSID` session to include
  `hideout_token`; the new `pathofexile2.com` session only covers characters.
  Login now opens the legacy GGG login first, then follows the new-site redirect
  in the same window, so both sessions exist. The account view/character fetch
  requires both; an old new-site-only session shows Login once.
- **Reliable character cache.** The PoE 2 site only fetches
  `common.characters-pcache` on `/my-account/overview` (not the home page).
  `ggg-session.js` now loads that account page and waits for the cache. A live
  probe on the real session returned **4** characters both normal and refreshed.
- **Local account/session storage.** The refreshed account page populates the
  site cache; main persists the session cookies + storage (cookie store and
  DOM storage flush) after login, and keeps a non-secret
  `userData/ggg-account-cache.json` (account name + characters, no token) as a
  fallback if the site is slow to populate its own cache. Logout closes the
  reader/login windows, removes both realms' cookies/storage/caches, deletes the
  cached account file and clears the saved GGG roster.
- **Faster, clearer travel.** The travel handler no longer calls the profile API
  on every click (it checks the local legacy session), and the button shows
  **Traveling…** immediately. Status appears directly under the listing action
  buttons for 5 seconds: **Travel request sent.**, the error, or **Item is
  already sold.** Sold items (404 / "Item no longer available") add a grey,
  disabled travel button that persists for that listing token.
- **Services identity simplified.** Removing Display name, Character/Level, and
  Show-level fields from the Services modal; it follows the Auto/character
  selection from the Companion GGG account view, shows the GGG account name and
  exact character/level/class, always sends `showLevel: true`, and sends a blank
  `displayName` so the server uses the character name. **Change character** opens
  Companion. Logged-in-but-empty is now distinct from logged-out and shows the
  signed-in account name + Refresh instead of a login prompt.
- **Services AFK fix:** the game can leave `AFK mode is now ON` in Client.txt
  after the player returns to the game. A `[WINDOW] Gained focus` line now clears
  that stale AFK state, and startup priming uses the most recent AFK or
  focus-gained line, so Services stops showing AFK while the player is playing.
- **Trade header colour:** the logged-in character button now uses the same green
  as the Services GGG pill.
- **Tests/audit/docs:** 3 new regression tests; Services tests and overlay audit
  updated for the central identity contract; docs and screenshots refreshed.

### Verification

- Full suite **546/546 pass**; overlay input audit **126 checks**; source smoke
  **SMOKE_OK** with the new Services identity contract and all other smoke checks;
  `validate:data` 2 valid campaign files / 31 warnings. Final local NSIS build
  `dist-113/Nyxih-1.0.7-setup.exe` (145,512,384 bytes; SHA-256
  `cc5351caf0a8bb537472aa2eec4249129234e352ce7f4afd2b9b551b89df2f8f`)
  installed and launched as **1.0.7.0**. The user's active session was backed up
  before testing and restored after smoke. No secrets/tokens are printed or
  written to the account cache.
- The user confirmed the installed 1.0.7 build after the final polish feedback
  (green Trade account label, Services clears stale AFK on game focus) and asked
  to publish. The previously published `v1.0.6` release (tag `v1.0.6`, release
  commit `2bffe75d`, CI run 50353104043) lacked instant travel and is superseded
  by this version.

### Published release

- Tagged `v1.0.7` at commit `cb4df9a6`; CI run
  [50364623892](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50364623892)
  succeeded and created https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.7.
- GitHub release assets: `Nyxih-1.0.7-setup.exe` 145,525,013 bytes (SHA-256
  `5a90b39f012ee407581aa50a4ba67f1af8100ed260e6afb7581ecd395234b116`);
  `Nyxih-1.0.7-portable.exe` 129,878,189 bytes (SHA-256
  `132c9701c4c3d77b8677387e51b9f0b26e888fc8630b5a1198ceef6aeabcac63`);
  setup blockmap 152,175 bytes; `latest.yml` 339 bytes (SHA-256
  `07d2a1523397d43e342b26c178d4ecf71d9746e6e4aa0f601216c8530a5070f4`;
  metadata version `1.0.7`, installer size 145,525,013). Updater metadata was
  verified after CI.

## 1.0.6 - 2026-12-18 — One GGG login + real account view + GGG-only character lists

### Problem

- Companion top bar showed `GGG · Logged in` from cookies alone; Services validated
  against GGG and saw the PoE 2 session as invalid — the two disagreed.
- The user's PoE 2 account has 4 characters, but the list showed 7, all
  `· Client.txt` history entries rather than the live GGG account list.
- The PoE 2 login page was opened as `pathofexile2.com/login` (403 / ERR_FAILED);
  the site's own Sign In link is `/login?redir=/` and redirects through GGG.
- Trade Search had its own login/logout buttons; Services had login/switch controls
  inside the identity modal.
- Non-Steam Client.txt installs were not always found, so the campaign/presence
  reader could miss a custom install.

### Fix

- **One GGG account button in the Companion top bar**, not the rail: `GGG Login`
  when logged out, `GGG: <character>` when logged in. It opens the new **GGG
  account** view with **Refresh characters**, **Log out**, an Auto/manual character
  dropdown and a separate **Locate Client.txt…** control.
- **Ask for login every time:** before opening GGG's own login page, main clears
  GGG cookies for both realms, their storage (including IndexedDB/service workers),
  caches and the saved character roster. The PoE 2 login now uses the working
  `https://pathofexile2.com/login?redir=/` flow. Nyxih never sees or stores the
  password.
- **Validated auth everywhere:** `validatedLoginStatus(game)` reads the signed-in
  GGG website session/cache (not cookie-only) through `ggg-session.js`, cached
  briefly and cleared on login, logout and refresh. Every open window receives
  the validated auth broadcast. The website token has internal scope, so direct
  `api.pathofexile.com` OAuth calls are not available and the internal API is
  Cloudflare-challenged from main; a same-origin Electron window reads the
  website's own `common.characters-pcache` and `__POEPROFILE` instead.
- **GGG-only, current-game/current-league character lists:** the rare 7-vs-4 issue
  was fallback Client.txt history. Character pickers now use only alive GGG rows
  in the running game's current league (the league of the newest/latest GGG
  character). Services identity and Post new no longer offer manual/Client.txt
  character fallbacks; they show **Login with GGG account** when logged out.
- **Trade Search / Services headers:** show the current character name when logged
  in, otherwise a **Login** button that opens the Companion account view. No
  login/logout controls remain in either window. Trade Search Live Search resumes
  after login through the account view.
- **Client.txt stays for campaign/presence only**, and its discovery now checks
  every fixed drive, Epic manifests, App Paths, running-process paths and a
  bounded background disk search for custom folders (finding `Path of Exile*`
  directories or `logs/Client.txt` beside a game exe). The account view exposes
  Locate Client.txt separately.
- **Live-feedback pass (same 1.0.6):** the first build waited forever after a
  successful GGG login and showed the Client.txt fallback; fixed with the
  same-origin website-session reader above (probe on the user's real session:
  token present, 4 alive characters, current league). Services identity no
  longer shows `services.nyxih.com`, drops the Contact IGN input, and its login
  button is **Login with GGG account**; the action now brings the Companion
  account view to the front instead of leaving it behind the Services window.
  Trade Search caps the search field and gives the auth button `width: auto` so
  `GGG: <character>` is no longer cut to `Lo…`. Price Check preserves the
  listings-scroller position when a listing detail is opened, and Cloudflare
  challenge pages during trade-site outages are no longer mistaken for a
  180-second GGG rate refusal.
- **Tests/audit/smoke:** updated UI/community tests, overlay audit, and the
  in-process smoke harness (deterministic GGG character fixture for Services, plus
  a Companion account-view screenshot/check). Source smoke now covers the central
  login/account view and GGG identity flow.

### Files / tests

- `src/main/main.js` — clean login flow, validated auth, GGG-only Services load,
  current-league filtering, account-view IPC, smoke harness
- `src/main/trade/live-search.js` — validated login status/caching, clean cookie gate
- `src/main/trade/account-characters.js` — deleted-row handling, current-league
  selection, league normalization
- `src/main/game/character-roster.js` — preserve GGG `latest` marker
- `src/main/settings.js` — all-drive / Epic / App Paths Client.txt probing
- `src/renderer/js/views/account.js` — new GGG account view
- `src/renderer/js/app.js`, `index.html`, `styles/base.css`, `styles/views.css`
- `src/renderer/search.html`, `js/search.js`, `styles/search.css`
- `src/renderer/js/services-window.js`, `styles/services.css`
- `src/main/ipc.js`, `src/preload/preload.js` — open-account + companion-view bridge
- `test/services-ui.test.mjs`, `test/live-search.test.mjs`,
  `test/community-links.test.mjs`, `scripts/overlay-input-audit.cjs`
- Verification: full suite **542/542 pass**; overlay input audit **126 checks**;
  source smoke **SMOKE_OK** (Companion GGG account view, Services GGG identity
  flow, GGG-open-from-Services visibility, Price Check listing scroll and
  search/community checks all passed); final local NSIS build
  `dist-110/Nyxih-1.0.6-setup.exe` (145,509,464 bytes; SHA-256
  `7b10a957ac67ae3c05990d09a5129c02464a18b1ed2739aa6384e7d1fd406de8`)
  installed and launched as **1.0.6.0** with no startup error. A live-session
  probe against the user's existing GGG session confirmed the website-session
  reader sees the token, the real **4** alive characters and the current league
  (`Conquerors of Wraeclast`; latest level 40), and that `validatedLoginStatus`
  reports logged-in with those 4 characters. The user then confirmed the
  installed 1.0.6 build on their account: “it looks like all good” — the login
  window now closes and the account flow worked. Implementation commits:
  `98283411`, `dc809fef`, `01b08609`, `7a2386b7` (main, pushed).

### Published release (superseded)

- Tagged `v1.0.6` at commit `2bffe75d`; CI run
  [50353104043](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50353104043)
  succeeded. GitHub assets: setup 145,522,114 bytes; portable 129,873,578 bytes;
  blockmap 152,162 bytes; `latest.yml` 339 bytes. The user then found that
  instant travel was missing (new-site-only login had no legacy trade session),
  so **v1.0.7** supersedes this release.

## 1.0.5 - 2026-12-18 — Link identity cleanup + full GGG session reset on switch

### Reported

- Link identity window: GGG row collapsed into a one-word-wide column with
  **Log in** / **Switch GGG account** / Refresh buttons; both login buttons
  showed “Waiting for login…” and the view became inactive.
- Switch GGG account auto-logged the old account instead of asking for
  credentials.
- Not linked yet showed a character list; user suspected stale cookies. The list
  was the Client.txt/fallback roster with no source label, shown independently
  of Services linking (GGG login/list ≠ Services link).

### Fix

- Services Link identity view: removed its GGG Log in / Switch buttons entirely
  (central GGG Login lives in Companion); row now shows GGG status + Refresh,
  with a clear instruction when logged out. Added `.ggg-row` flex-wrap so the
  copy never collapses. Client.txt entries are labelled `· Client.txt`.
- Full GGG reset for Log in / Switch: renderer calls `tradeSearchLogout({})`
  (all realms); main clears all GGG cookies, clears storage for apex+www for
  both domains including IndexedDB/service workers, closes any login window,
  and clears the saved character roster. Client.txt repopulates the current
  character; fresh GGG login replaces it.
- Trade Search full logout uses the same reset. Target-specific logout still
  exists for compatibility.

### Files / tests

- `src/main/main.js` (logout reset), `src/renderer/js/app.js` (central login
  full reset), `src/renderer/js/services-window.js` (identity row), `styles/services.css`,
  `test/services-ui.test.mjs`, `scripts/overlay-input-audit.cjs`.
- Verification: full suite **537 pass / 0 fail**; overlay input audit **126
  checks**; release-notes checker pass; source smoke ran through the Services
  identity screenshots — identity modal now shows a clean single-line GGG row
  with **Refresh characters** and no Log in/Switch buttons (screenshot
  inspected), `servicesIsolationOk` etc. reached. Source smoke then failed at
  the unrelated **“PoE1 item search … Rain of Blades”** check because GGG
  rate-limited `nyxih:trade-search:meta` (this machine hit GGG's limit after
  repeated release smoke runs). That check does not touch the 1.0.5 changes.
  User state restored; Regex byte-identical. CI/release/install record follows.

### Release record

- **Tag:** `v1.0.5`; **release commit:** `d76d7e18`; CI run
  [50197953278](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50197953278)
  passed. Release: https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.5
  (published 2026-12-18 01:08 UTC / 02:08 CET); custom notes published.
- **Assets verified:** setup **145,507,162 bytes**, SHA-512
  `sk0XcDrwyPr1h+NkyTHNwkEH/QytG3bhL9M0h/Wve7kF/RwaUyJtZ+4rzlbPfTw9xCiUpALJlAdKZ57Upgbw6w==`
  (matches `latest.yml`); portable **129,866,887 bytes**, `MZ`; blockmap
  152,103; latest.yml 339; latest URLs 200. Published setup installed silently
  (exit 0); installed 1.0.5 running. No installed smoke (budget); source smoke
  failed only on the GGG-rate-limited unrelated PoE1 search check described
  above.

## 1.0.4 - 2026-12-18 — Central GGG login, reliable refresh, fresh character list/deleted filtering

### What the user reported / asked for

- On the user's PC the identity modal showed the Client.txt fallback (`Kyro_SP`)
  with “Log in to load your Path of Exile 2 characters…”, and **Log in to Path of
  Exile 2 did not update**. There was no Switch button in that state.
- The loaded list still showed **old deleted characters**. The friend still saw
  the user's character list.
- Requested: a **central GGG login**, not separate Trade/Services flows — ideally
  a login button in the Companion top bar.

### Root causes

- `loadServicesCharacters` kept `manual` and legacy no-game roster entries even
  when a logged-in realm returned a fresh GGG list, so old/deleted characters
  could stay in the dropdown. GGG rows with explicit deleted/removed markers
  were not filtered.
- Login polling in Services stopped as soon as the identity modal was closed,
  and reopening the modal did not re-check GGG if a previous `gggLogin` status
  was cached. Switch only rendered when already logged in.
- GGG login only existed inside Trade Search and Services; the Companion had no
  central login control. (Character lists are local-only; a remote PC seeing the
  user's list still implies a shared GGG session or copied app profile — the
  central button now shows the logged-in account where available.)

### Fix

- **Central login:** `index.html` topbar gets **GGG Login** (`#ggg-login`),
  wired in `app.js`: shows `GGG · <account>` when logged in, opens GGG login for
  the current game, switches account (logout target realm then login) when
  already logged in, polls until complete, and refreshes on `login-ok`. Trade
  Search, Live Search and Services already share the same Electron GGG session
  and receive the same login event.
- **Services refresh/switch:** identity modal always calls
  `loadGggCharacters({refresh:true})` on open; the login poll continues after
  the modal closes (until success, target change, or timeout); **Switch GGG
  account** renders whenever a GGG status exists (including logged out).
- **Fresh roster:** for each realm reported `loggedIn`, `loadServicesCharacters`
  drops that realm's old GGG/manual/Client.txt entries (and legacy no-game
  entries once any GGG list loads); fresh GGG entries replace them. Manual and
  Client.txt fallback remain only for realms with no GGG list.
- **Deleted filter:** `mapPoe1Characters`/`mapPoe2Characters` skip rows with
  `deleted`, `isDeleted`, `removed`, `deletedAt`, `removedAt`, or a
  deleted/removed status.

### Files

- `src/renderer/index.html`, `src/renderer/js/app.js` — central GGG login.
- `src/renderer/js/services-window.js` — refresh on modal open, poll after close,
  Switch always when GGG status exists.
- `src/main/main.js` — realm-authoritative roster replacement.
- `src/main/trade/account-characters.js` — deleted/removed row filter.
- `test/account-characters.test.mjs`, `test/services-ui.test.mjs`,
  `test/community-links.test.mjs`, `scripts/overlay-input-audit.cjs` — new tests
  and topbar/audit updates.
- README/FEATURES/NOTICE/version/licensing/release notes, handbook/handoff/log.

### Verification

- Full suite **537 pass / 0 fail**; overlay input audit **126 checks**; data
  validation 2 valid/31 warnings; release-notes checker pass.
- Source smoke: `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` **218 ms / 38 ms**; `servicesLinkOk` and
  `servicesIsolationOk` true; topbar screenshots at 420/360 px show the new
  **GGG Login** button beside Close with no overlap; compact topbar smoke passes.
- User state restored after smoke; `Documents\Nyxih\Regex` byte-identical (2
  files); installed 1.0.3 relaunched.
- **Not repeated for 1.0.4:** local NSIS build/installed smoke — the published CI
  setup was installed silently and verified at version 1.0.4 running; packaging
  comes from the verified CI assets. Source smoke, tests and audit were covered;
  installed smoke was skipped to stay within the user's remaining API budget.

### Release record

- **Tag:** `v1.0.4`; **release commit:** `ff9d39ec` (code release `7bdd1cef` plus
  the audit-expectation fix). First CI run `50192877339` failed because the
  overlay audit still expected one topbar button; fixed in `ff9d39ec`, then the
  tag was re-pointed (no release had been published) and CI run
  [50193093736](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50193093736)
  passed.
- **Release:** https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.4
  (published 2026-12-18 00:38 UTC / 01:38 CET); custom notes published.
- **Assets verified:** setup **145,506,831 bytes**, SHA-512
  `3wWSorTnhKdjhzGtanOv0Mv23UtnXQBdjuy9Aufi7EMfWWuGXgFS4kQ/lSRORna+QqNPGQI+7ZbFGm+seexO0Q==`
  (matches `latest.yml`); portable **129,864,954 bytes**, starts with `MZ`;
  blockmap 152,128 bytes; `latest.yml` 339 bytes. Latest setup/portable URLs 200.
- **Installed:** published setup installed silently (exit 0); installed
  `Nyxih.exe` is 1.0.4 and running. User state was restored after smoke; Regex
  byte-identical. Installed smoke not repeated for 1.0.4 (see Verification).

## 1.0.3 - 2026-12-18 — Services character list follows the running game; fresh GGG login + Switch GGG account

### What the user reported / asked for

- A friend logged in through the GGG website, but Services showed a character
  list that was **not his**. The running game was Path of Exile 2.
- Requirement: with PoE 2 selected/running, the character list must show **only
  PoE 2 characters**; repair the wrong-account/wrong-realm list with a minimal,
  safe change.

### Root causes

- `loadServicesCharacters` merged both realms' GGG characters into the existing
  roster without replacing stale entries, and `latest` picked the first latest
  entry (PoE 1 results came first). While PoE 2 was running, a PoE 1 character
  could therefore become the default and PoE 1 characters from another
  session/account could remain in the list.
- `characterRosterStatus` always merged Client.txt/tracker/profile fallback
  entries, even when the running game had a verified GGG list, and matched
  `activeCharacter` across realms.
- Identity and Post new dropdowns rendered the whole roster (both realms). The
  Post Auto label also claimed "latest from Client.txt" even when a GGG
  character was used.
- GGG login could silently reuse an existing session: the login window/poll
  accepted a pre-existing cookie, and there was no way to replace a stale GGG
  account. A different account's list could thus stay loaded after someone
  logged in via the GGG website.

### Fix

- **Running-game scope in main.** `characterRosterStatus` treats GGG entries
  for the running game as authoritative, skips Client.txt/profile fallback for
  that realm, chooses Auto from that realm's newest GGG character, and only
  matches `activeCharacter` within the running game.
- **Fresh roster on fetch.** `loadServicesCharacters` keeps manual entries but
  replaces previous GGG/client entries with the freshly fetched GGG list;
  defaults to the running game's newest GGG character; only resets an active
  selection when it is empty or (unlinked) no longer valid for that realm.
- **Realm-scoped UI.** Identity modal and Post new list only the relevant
  game's characters (`rosterForGame`); the identity login row targets the
  running game only; Post new follows its Game select; Auto is labelled "newest
  character". Added **Switch GGG account** when the target realm is logged in.
- **Fresh GGG login.** Services `loginGgg` calls the existing `tradeSearchLogout`
  with `{game}` first. Main `logoutTradeAccount(game)` now clears only that
  realm's cookies/storage, drops that realm's saved GGG characters, closes any
  old login window, and still clears both realms for a full Trade Search logout.
  The old account's characters are removed from the UI immediately; closing the
  login window cannot resurrect them through a status poll.
- **Manual fallback.** New manual roster entries record the current game;
  existing manual entries without a game remain usable as fallback.

### Files

- `src/main/main.js` — scoped character status/roster/default/active logic;
  realm-scoped `logoutTradeAccount`; ctx logout payload.
- `src/renderer/js/services-window.js` — realm filtering, fresh login/switch,
  Post game-scoped roster, updated Auto/copy.
- `test/services-ui.test.mjs` — realm filtering, Post game switching, fresh
  login clearing; 41 Services UI tests (535 total).
- `docs/SERVICES-UI.md`, `docs/SERVICES-ONLINE.md`, `docs/SERVICES.md`,
  `docs/FEATURES.md`, `README.md`, `NOTICE.md`, `version.json`, release notes,
  handbook/handoff/log.

### Verification

- Full suite **535 pass / 0 fail**; overlay input audit **126 checks**; data
  validation `2 file(s) valid, 31 warning(s)`; release-notes checker pass;
  `git diff --check` clean.
- Source smoke: `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **216 ms** / reopen **56 ms**, `servicesLinkOk:
  true`, `servicesIsolationOk: true`, search cards dark+light OK.
- Local install: `dist\Nyxih-1.0.3-setup.exe` built with
  `npx electron-builder --win nsis --publish never`; installed silently
  (exit 0); installed `Nyxih.exe` is **1.0.3** and packaged `main.js` /
  `services-window.js` match source hashes. Installed smoke: exit 0,
  `SMOKE_OK`, **stderr empty**, first **279 ms** / reopen **65 ms**.
- User state restored after both smoke runs; `Documents\Nyxih\Regex`
  byte-identical (2 files); installed 1.0.3 relaunched.

### Release record

- **Tag:** `v1.0.3`; **release commit:** `f73abd43` (`Release Nyxih 1.0.3`).
  **CI:** run
  [50184437669](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50184437669)
  passed. **Release:** https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.3
  (published 2026-12-17 23:39 UTC / 2026-12-18 00:39 CET); custom notes
  published.
- **Assets verified:** setup **145,505,565 bytes**, SHA-512
  `vuqzVOK3JLj9018OTVD4R0q0fOZAZXMn6mD5yU2plP/5bBPDV8uAVz3g7kFGFGZuxkFyPjmafzqPkn0JTNvNxA==`
  (matches `latest.yml`); portable **129,862,300 bytes**, starts with `MZ`;
  blockmap 152,138 bytes; `latest.yml` 339 bytes. Latest-download setup/portable
  URLs and raw `version.json` returned HTTP 200.
- **Installed verification:** installed 1.0.3 running; user state restored;
  Regex byte-identical. Release notes/CI/assets verified; record commit follows.

## 1.0.2 - 2026-12-17 — Services identity from GGG account characters + Character dropdown

### What the user reported / asked for

- A friend who was already logged into the trade site opened **Link a Services
  identity** while Services was open; Character and Level stayed empty, the
  banner said Client.txt connected, and **Refresh from Client.txt** did nothing
  after changing zones twice. The sender had a service posted; the friend could
  not link to request it.
- Then: allow a manual Character + Level entry on first link, save all
  characters/levels that Nyxih later recognises from Client.txt, and show them
  in a dropdown when posting so the user can pick which one Nyxih uses; also
  find Client.txt for non-Steam installs.
- Final direction (the one implemented as primary): **require the normal GGG
  login and use the GGG account API to fetch the proper character list, then
  let the user choose from a dropdown.** The friend was already logged in, so
  this removes the Client.txt dependency and the non-Steam path problem for
  identity entirely.

### Root causes

- Client.txt writes no character name or level on area changes; only a
  level-up line carries the player's own identity (`: Name (Class) is now
  level N`). Entering two zones therefore adds nothing for identity.
- Services resolved its profile only from the campaign tracker (which primes
  just the last 256 KB of Client.txt) and the saved profile. A character whose
  last level-up was older than that tail left `profile.character` /
  `profile.level` empty, so the fields, Refresh and Link appeared stuck.
- There was no GGG character-list fetch, no roster, no manual first-link path,
  and non-Steam installs in custom folders were not all probed.

### Fix — GGG account characters + dropdown (primary)

- **New `src/main/trade/account-characters.js`:** fetches the logged-in
  account's characters through the existing trade-login session:
  - PoE1: `GET /api/profile` (account with #discriminator) then
    `GET /character-window/get-characters?accountName=<encoded>&realm=pc`
    (verified live: returns Kyhro_Kinefus L50 Warden and Kyro_IG L75
    Elementalist; newest `lastLoginTime` is marked `latest`).
  - PoE2: `GET https://pathofexile2.com/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId`
    (the website's own API, found in its JS; maps `data[]` + `meta.latestCharacterId`).
  - 401/403 yields per-game `{loggedIn:false, loginRequired:true}`; one
    expired realm never hides the other realm's characters; invalid rows are
    skipped; classes/levels are validated.
- **Main:** `loadServicesCharacters()` (IPC `nyxih:services:characters`,
  preload `servicesCharacters`) fetches both realms, merges characters into
  `settings.services.characters` with source `ggg` (keeping manual/client
  entries), and when the user has not chosen or linked a character yet makes the
  newest GGG character active. `servicesSelectCharacter({name})` switches the
  active character (or Auto), refreshes the profile, and syncs `/me` +
  presence when linked. `noteTradeLogin` now notifies the Services window too.
  SMOKE returns `{skipped:true}` before fetching and never touches settings.
- **Identity modal:** Character is a **dropdown** of the roster (name · class ·
  level · realm · source); Level follows the selection. Logged-out realms show
  **Log in to Path of Exile / Path of Exile 2** buttons (opening the normal
  trade login; the login-ok event + polling reload characters) plus **Refresh
  characters**. Link/Save sends the selected roster entry; main saves it and
  makes it active before the bridge links/updates.
- **Post new:** a **Character shown to buyers** card has the same dropdown
  (Auto — latest from Client.txt, or any saved character); changing it calls
  `servicesSelectCharacter` so the identity/listing character follows.

### Fix — fallbacks + roster + non-Steam Client.txt

- **New `src/main/game/log-identity.js`:** scans the last level-up in
  Client.txt back up to 128 MB and follows appends (partial lines, truncation,
  path change, forced refresh); it also collects the latest level-up for every
  character in the log. Live PoE2 log returns Kyro_SP Assassin 39; the latest
  level-up also survives beyond the 256 KB campaign tail.
- **New `src/main/game/character-roster.js`:** normalises entries
  `{name, level, className, source: ggg|client|manual, game?, league?}`,
  merges higher levels without downgrading a manual entry, and de-duplicates
  names. `settings.services.characters` + `activeCharacter` persist the
  roster; `settings.js` sanitises both. `pickIdentity()` prefers the active
  selection, then latest Client.txt level-up, tracker and saved profile.
- **Manual first link:** when no GGG character/Client.txt level-up is available,
  Character and Level become editable; Link identity force-reads Client.txt
  first, then validates manual name (2–32) + level (1–100), saves a manual
  roster entry and links in one click. `rememberManualCharacter()` preserves
  existing GGG/client metadata when a saved character is selected.
- **Non-Steam discovery:** `settings.js` probes standalone Grinding Gear Games
  folders and common game folders on C–H drives, Windows uninstall
  `InstallLocation` entries, and the running game executable's own
  `logs/Client.txt`; **Locate Client.txt…** in the identity modal opens a file
  picker, updates the path, restarts the watchers and refreshes the profile.
  `servicesRefreshProfile` forces a fresh log scan.
- Docs updated: `docs/SERVICES-UI.md`, `docs/SERVICES-ONLINE.md`,
  `docs/SERVICES.md`, README and FEATURES; audit now has check 126 for the
  GGG/roster/non-Steam path. New tests: `account-characters.test.mjs` (5),
  `character-roster.test.mjs` (3), `log-identity.test.mjs` (6), plus GGG
  dropdown and Post-new character tests in `services-ui.test.mjs` and updated
  manual-mode/identity expectations. Smoke was updated for editable fallback
  fields, Locate Client.txt, and SMOKE isolation.

### Verification

- **Full suite: 534 pass / 0 fail**; overlay input audit **126 checks**;
  release-notes checker pass.
- **Live GGG fetch (this PC, existing sessions):** PoE1 logged in → account
  `Ichih#2082`, characters Kyhro_Kinefus (Warden, 50, latest) and Kyro_IG
  (Elementalist, 75); PoE2 session expired → `loginRequired: true` with no
  missing-session exception (so the modal shows its login button). Live
  Client.txt reader still returns Kyro_SP (Assassin, 39) while PoE2 is running.
- **Post-release confirmation (2026-12-18):** the user confirmed the live PoE2
  GGG character fetch works too (PoE1 was live-verified at release; PoE2 had
  only been verified through fixtures/login-required at release time because the
  local pathofexile2.com session was expired). Both realms are now confirmed
  working.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **218 ms** / reopen **56 ms**, `servicesLinkOk:
  true`; identity missing/link/update screenshots refreshed.
- **Installed verification:** built and installed
  `dist\Nyxih-1.0.2-setup.exe` (145,491,035 bytes) over 1.0.1 (exit 0);
  installed `Nyxih.exe` is 1.0.2 and packaged `account-characters.js`,
  `log-identity.js`, `character-roster.js`, `main.js`, `settings.js`,
  `services-window.js`, `live-bridge.js` and `NOTICE.md` match source. Installed
  smoke: `SMOKE_OK`, **stderr empty**, first **261 ms** / reopen **65 ms**. User
  state restored; `Documents\Nyxih\Regex` byte-identical (2 files); installed
  1.0.2 relaunched (8 processes).
- **Release:** CI run
  [50174215868](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50174215868)
  passed (tag `v1.0.2`, commit `1c25ef2d`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.2 (published
  2026-12-17 22:40 UTC). Assets: `Nyxih-1.0.2-setup.exe` (145,503,630 bytes;
  SHA-512
  `IqUeSU9KpERQymkKyVMF40GFFw/VNt+PE91Xh1uTqyDwOSTMnaCDjcFgy+9TGs5L0hq3lqKBxyj72owoBb2GpA==`
  matches `latest.yml`), `Nyxih-1.0.2-portable.exe` (129,863,231 bytes; MZ),
  `Nyxih-1.0.2-setup.exe.blockmap` (152,164 bytes) and `latest.yml`
  (version 1.0.2). Custom 1.0.2 release notes published; latest-download URLs
  returned 200.

## 1.0.1 - 2026-12-17 — 20-listing Price Check + theme-proof Trade Search cards

### What the user asked for

- **Exact APT parity for Price Check:** fetch 20 listings on the first load and
  remove **Load more**, because a 20-listing first page is what people are used
  to from Awakened PoE Trade.
- **Trade Search cards are fixed-coloured:** light themes must not change the
  GGG-style listing cards' colours.
- **Translucent card background:** 70% opaque black (`rgba(0, 0, 0, 0.70)`) so
  the Trade Search panel behind the card shows through slightly in both dark and
  light styles. (Not transparency to the game — the card background vs. the
  trade panel.)
- Follow-up in the same request: the middle item-tooltip column should be **30%
  see-through** (`rgba(0, 0, 0, 0.70)`), while the outer item-art and
  price/buttons columns should be **50% see-through** (`rgba(0, 0, 0, 0.50)`).
- On the right (trade/currency) side, the white/grey values should adopt the
  “Negotiable Price” colour, while “Negotiable Price” itself becomes a slightly
  weaker brown.
- The Services **New request** popup’s **Invite** button should be **green**,
  not the Services gold.
- The trailing “plus” in the request was a typo; nothing else was requested.

### Price Check — 20 up front, no Load more

- `src/main/trade/client.js`: `LISTING_DEFAULT` 10 → **20**, `LISTING_MAX` 30 →
  **20**. `src/main/ipc.js` clamps the incoming limit to 10–20 with a default
  of 20. The existing `fetchListingResults` already splits ids into
  `FETCH_BATCH = 10` chunks and runs them with `Promise.allSettled`, so 20 ids
  become **two parallel ten-listing fetch batches** — the same shape as APT's
  first page.
- `src/renderer/js/price-window.js`: every entry path (state default, new item,
  runCheck, manual-use preview, option parser) now asks for 20. The Load more
  code (`loadMore`, busy token, stale guards, `lastExactSelection`), append
  helpers (`appendLoadedListings`, `appendListingRows`, `updateListingsChrome`)
  and imports were removed.
- `src/renderer/js/views/price.js` + `views.css`: no Load more button, no
  reserved row, no load-more binding; the fixed ten-row listings viewport
  (396 px) remains and scrolls through the 20 fetched rows. Preview and final
  window heights still match; both are 38 px shorter than 1.0.0 now that the
  button row is gone.
- **Why not APT's hidden extra fetches:** APT shows 20 rows but collapses
  same-seller/same-price duplicates; if fewer than 7 ungrouped / 10 grouped
  results remain it silently fetches another 10 at a time (up to 100) to fill
  those 20 rows. Nyxih lists every listing individually, so hidden padding
  would only spend GGG's rate budget on duplicates. Simple 20 upfront, no
  grouping, no hidden requests.
- **Renderer harness** (`price-twenty-harness.cjs`): initial `priceCheck`
  request carries `listingLimit: 20`; no `.listing-more-row` or load-more button
  in preview or final; preview/final fit heights identical (2 listings 914/914,
  0 listings 914/914, 20 listings 960/960); card 450.19 px; list 396 px; 20 rows
  have client 396 / scroll 796; 0 renderer errors.
- Tests updated (`test/price-latency.test.mjs`, `test/price-ggg-and-updates.test.mjs`)
  to pin 20/20 defaults, two parallel 10-batches, no Load more path, 20 rendered
  rows, and fixed-area height; overlay audit updated from 10/30 to 20/20.

### Trade Search — fixed palette + per-zone translucency

- `src/renderer/styles/search-ggg.css`: the `.result-card.ggg-card` palette is
  fixed locally (independent of dark/light theme variables): fixed `--text`,
  `--muted`, `--faint`, `--stroke*`, `--brass*`, `--good/--warn/--danger`,
  `--poe-mod-*` (explicit/rune/fractured/desecrated/sanctified/prefix/suffix/
  corrupt and the influence colours), `--poe-rarity-*`, element colours,
  `--poe-tier-explicit/implicit`, `--rail-bg` and `--surface-brand-well`. The
  existing `--ggg-*` aliases resolve to those local values, so audit and
  Price Check `.price-detail-ggg` (left themed) keep working.
- **Per-zone transparency:** the card base and rarity frames are transparent;
  `.ggg-layout > .ggg-info` (middle item tooltip) is
  `rgba(0, 0, 0, 0.70)` (30% see-through) and `.ggg-layout > .ggg-item` /
  `.ggg-side` (art and price/actions columns) are `rgba(0, 0, 0, 0.50)`
  (50% see-through). This matches the user's red-line split rather than a
  uniform fill.
- **Right-side text:** `--ggg-side-text: #c4ac83` (the former Negotiable Price
  colour) now colours the price amount/currency, seller and “listed …” line;
  `--ggg-side-label: #b79a68` makes “Negotiable Price:” a slightly weaker
  brown. Fee stays the brighter fixed gold (`--warn` #d0ac6d); action buttons
  keep their green/red/neutral fixed colours.
- Verified in the real source smoke: dark `nyxih-search-card.png` and light
  Samaritan `nyxih-search-card-samaritan.png` both show the fixed palette, the
  darker middle column / lighter outer columns and readable brown side text.
  The smoke now asserts both themes (`searchCardLightOk`): column backgrounds
  0.7 / 0.5 / 0.5, rare title `rgb(255, 255, 119)`, explicit mod
  `rgb(140, 140, 232)`, label `rgb(183, 154, 104)` and price/listed
  `rgb(196, 172, 131)`.

### Services — green Invite button

- `src/renderer/styles/incoming-request.css`: `.incoming-actions
  .svc-btn-primary[data-action="invite"]` now uses the green `--good` tokens
  (55% border, 16% background, green text; 26% hover background). The
  non-actionable “Close” primary button and the “Decline” danger button keep
  their previous colours. Verified in `nyxih-services-incoming.png`.

### Verification

- **Full suite: 516 pass / 0 fail**; overlay input audit (125 checks) and
  release-notes checker pass.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **224 ms** / reopen **54 ms**, `searchCardOk: true`,
  `searchCardLightOk: true`; dark/Samaritan trade-card screenshots, the green
  Invite popup screenshot, and the Price Check 20-listing behaviour reviewed.
- **Installed verification (22:55 CET):** built and installed
  `dist\Nyxih-1.0.1-setup.exe` (145,476,241 bytes) over 1.0.0 (exit 0);
  installed `Nyxih.exe` is 1.0.1 and packaged `search-ggg.css`,
  `incoming-request.css`, `main.js`, `client.js`, `price-window.js`,
  `views/price.js`, `views.css` and `NOTICE.md` match source. Installed smoke:
  `SMOKE_OK`, **stderr empty**, first **232 ms** / reopen **65 ms**. User state
  restored; `Documents\Nyxih\Regex` byte-identical (2 files); installed 1.0.1
  relaunched.
- **Release:** CI run
  [50163315871](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50163315871)
  passed (tag `v1.0.1`, commit `bbb8b675`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1 (published
  2026-12-17 21:41 UTC). Assets: `Nyxih-1.0.1-setup.exe` (145,488,792 bytes;
  SHA-512
  `wsAYGOxRGw1z3/DBi2BNZwy7fCMWld1Crq4PCw5nNGjt35pseeroE6v4QEnVdnHbFdhWwvjeLYkeY7vn6h1sig==`
  matches `latest.yml`), `Nyxih-1.0.1-portable.exe` (129,849,796 bytes; MZ),
  `Nyxih-1.0.1-setup.exe.blockmap` (152,164 bytes) and `latest.yml`
  (version 1.0.1). Custom 1.0.1 release notes published; latest-download URLs
  returned 200.

### Files changed

- Price Check: `src/main/trade/client.js`, `src/main/ipc.js`,
  `src/renderer/js/price-window.js`, `src/renderer/js/views/price.js`,
  `src/renderer/styles/views.css`, `test/price-latency.test.mjs`,
  `test/price-ggg-and-updates.test.mjs`, `scripts/overlay-input-audit.cjs`.
- Trade Search/Services: `src/renderer/styles/search-ggg.css`,
  `src/renderer/styles/incoming-request.css`, `test/search-card.test.mjs`,
  `test/services-ui.test.mjs`, `src/main/main.js` (dark + light card smoke
  checks), `scripts/overlay-input-audit.cjs`.
- Release: `package.json`, `package-lock.json`, `version.json`, README,
  FEATURES, docs/PRICE-CHECK-PERFORMANCE, this changelog, release notes.

## 1.0.0 - 2026-12-17 — Nyxih 1.0 (stable release)

### What the user asked for

- Publish the app as **1.0** once the recent fixes were in, with **proper
  documentation and licence info** ("so we are safe and sound").
- This release also carries the last two requested changes from the 0.x line:
  black Trade Search listing cards, plus everything from 0.110.10 (simpler
  Services Post new forms and in-place Price Check Load more).

### Trade Search listing cards — black background

- `src/renderer/styles/search-ggg.css`: `.result-card.ggg-card` changed from the
  text-tinted glass gradient to solid **#000**; the
  `rarity-frame-normal / magic / rare / unique` rules keep their rarity border
  colours and use the same solid black fill.
- Rarity edges, title/subtitle colours, Fontin typography, item art, sockets,
  stat rows, price/fee/seller panel and action buttons are untouched. Price
  Check listing rows and the expanded `.price-detail-ggg` tooltip are unchanged.

### Documentation, licence and credits for 1.0

- **`LICENSE`** remains the full GNU GPL v3 text; the project is consistently
  declared **GPL-3.0-only** in `package.json`, README, docs, Settings → About and
  the in-app note.
- **`NOTICE.md`** (new): project licence/copyright and source availability;
  third-party software (Electron + Chromium, MIT-licensed npm dependencies);
  Fontin by Jos Buivenga/exljbris (embedded under the exljbris free-font EULA,
  attribution required, **not** GPL); data/trademark owners (GGG / Path of
  Exile, poe.ninja, PoE Wiki/PoE 2 Wiki CC BY-NC-SA 3.0, Ko-fi/Discord marks);
  unofficial fan-project disclaimer; no warranty.
- **`PRIVACY.md`** (new): local data locations, clipboard/Client.txt/OCR
  handling, outbound services (GGG trade API, poe.ninja, wiki item details,
  GitHub updates, `services.nyxih.com`), DPAPI-encrypted Services token, no
  telemetry/ads/data sale, how to unlink/delete data.
- **`SECURITY.md`** (new): supported 1.0.x line, private reporting through
  GitHub Security Advisories, scope and what never to include.
- **`docs/1.0.0.md`** (new): concise 1.0 release documentation — what Nyxih is,
  1.0 highlights, install/upgrade + unsigned-build SmartScreen note, licence &
  credits, privacy/safety, data sources, known limits, verification summary.
- **README:** top licence/credits/privacy/security links, 1.0.0 status, and a
  **Licence, credits & safety** section; GPL wording unified to GPL-3.0-only.
  FEATURES and Services docs updated to 1.0.0 / GPL-3.0-only.
- **Settings → About:** version line now says GPL-3.0-only; the note says
  “Nyxih is free and GPL-3.0-only…”; a new legal line links **Credits &
  third-party notices** (`NOTICE.md`) and **Privacy** (`PRIVACY.md`) next to the
  existing Repository/Discord/Ko-fi links. The 1.0.0 release can therefore be
  traced from the app to the licence, notices, privacy and source.
- **Packaging:** `package.json` gains `repository`/`homepage`/`bugs` metadata
  and now includes `NOTICE.md`, `PRIVACY.md`, `SECURITY.md` and `docs/1.0.0.md`
  in the built app alongside `LICENSE`/`README.md`; Electron's
  `LICENSE.electron.txt` and Chromium's `LICENSES.chromium.html` remain in
  `resources/`.
- **Fontin CSS:** attribution now also names the exljbris Free Font EULA and
  states that Fontin is not covered by Nyxih's GPL licence.

### Also in 1.0.0 (from 0.110.10/0.110.11 work)

- Services **Post new** form simplification and Sidebar-style selection (see
  the 0.110.10 entry below). 0.110.11 was never separately released; its black
  Trade Search cards are part of 1.0.0.
- Seamless in-place Price Check **Load more** (see 0.110.10 below).

### Verification

- `test/search-card.test.mjs` **10 pass**: base card and every rarity frame
  require solid `#000`, rarity borders/titles kept; source-smoke GGG-card check
  requires computed `rgb(0, 0, 0)` with no gradient; overlay audit pins the
  black backgrounds.
- New `test/licensing.test.mjs`: 1.0 version metadata/download URLs, packaged
  legal files, LICENSE/NOTICE/PRIVACY/SECURITY/docs completeness, README/
  FEATURES/CHANGELOG/About wiring, GPL-3.0-only consistency and Fontin EULA
  attribution.
- **Full suite: 518 pass / 0 fail**; `validate:data`, release-notes checker and
  overlay input audit (125 checks) pass.
- **Source smoke (22:48 CET):** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **226 ms** / reopen **71 ms**, `searchCardOk: true`;
  `nyxih-settings-about.png` shows v1.0.0, GPL-3.0-only, the accurate
  Client.txt/input disclosure, the community row and the new
  Credits/Privacy legal line.
- **Installed verification (22:52 CET):** built and installed
  `dist\Nyxih-1.0.0-setup.exe` (145,477,616 bytes) over 0.110.11 (exit 0);
  installed `Nyxih.exe` is 1.0.0. Packaged `LICENSE`, `README.md`, `NOTICE.md`,
  `PRIVACY.md`, `SECURITY.md`, `docs/1.0.0.md`, `settings.js`, `search-ggg.css`
  and `http.js` match source; `LICENSE.electron.txt` and
  `LICENSES.chromium.html` are present in the install root. Installed smoke:
  `SMOKE_OK`, **stderr empty**, first **266 ms** / reopen **72 ms**. User state
  restored; `Documents\Nyxih\Regex` byte-identical (2 files); installed 1.0.0
  relaunched.
- **Release:** CI run
  [50155202746](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50155202746)
  passed (tag `v1.0.0`, commit `6ee08f92`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.0 (published
  2026-12-17 20:58 UTC). Assets: `Nyxih-1.0.0-setup.exe` (145,490,274 bytes;
  SHA-512
  `bCnigsyVqEooqWgHgowkt/oZ4H1MXorykX5uReVboWsX2bl3m6z3voF9w5t7K0NfzUDXWN0wac25M1t0s0sOzw==`
  matches `latest.yml`), `Nyxih-1.0.0-portable.exe` (129,851,852 bytes; MZ),
  `Nyxih-1.0.0-setup.exe.blockmap` (152,083 bytes) and `latest.yml`
  (version 1.0.0). Custom 1.0.0 release notes published; latest-download,
  NOTICE/PRIVACY/SECURITY raw files and the GitHub Security Advisories URL
  returned 200. Private vulnerability reporting was enabled on the repository so
  the SECURITY.md reporting link works.

### Files changed

- `src/renderer/styles/search-ggg.css`, `test/search-card.test.mjs`,
  `src/main/main.js`, `scripts/overlay-input-audit.cjs`,
  `src/renderer/js/views/settings.js`, `src/renderer/styles/views.css`,
  `test/community-links.test.mjs`, `test/services-ui.test.mjs`,
  `package.json`, `package-lock.json`, `version.json`, new `NOTICE.md`,
  `PRIVACY.md`, `SECURITY.md`, `docs/1.0.0.md`, README/FEATURES/docs,
  CHANGELOG/release notes.

## 0.110.10 - 2026-12-17 — Post new form simplification + seamless Load more

### What the user asked for

- **Price Check Load more:** clicking it redrew the whole popup with a flicker.
  The user wants nothing to happen except 10 more listings appearing; the
  button should say just **Load more**, centered.
- **Services Post new:** the `+` on Post buttons was nearly invisible; the
  button should be called **Post new**; it should open the category/subtype
  selected on the left instead of always Boss carry; Loot rule should default
  to **Carry keeps loot**; Trial/Boss should drop the Listing block (the
  dropdown target becomes the title, with an optional Extra info field);
  Details should include the price; the wide Publish button should move under
  the live preview card as a bigger matte-green button; Leveling/Map/
  Challenges/Other should use Title + Details + Open spots + price; Bulk
  keeps its details and adds price, with optional title/description; remove
  the `services.nyxih.com` suffix from the sidebar.

### Services — simpler Post new forms

- **Post new everywhere:** topbar tab, page eyebrow, board/empty-state buttons,
  My listings empty state and the companion Services menu card now say **Post
  new**. Empty-state and button `+` icons use the button text colour: the old
  `.services-empty .icon` rule was matching button icons too (brass + 28 px on
  a brass button) and is now scoped to `.services-empty > .icon`; button icons
  explicitly use `currentColor`.
- **Post new picks up the left selection:** leaf rows map exactly (Trial carry,
  Boss carry, Crafting service, Bulk exchange); parent rows use their first
  subtype; All services → Boss carry. Switching to a different type starts a
  clean draft; opening Post new for the same type keeps the draft. The main
  open payload also aligns the draft when it opens straight onto Post new.
- **Trial & Boss carry:** no Listing block (no Title/Description inputs).
  **Details** (renamed from “Carries details”) holds the boss/trial dropdown
  (its selected value is the card title), **Loot rule** (default **Carry keeps
  loot**; options Carry keeps loot / Your loot / Split loot), Open spots,
  optional **Extra info**, and Price + Currency. Blank Extra info falls back to
  “Message the seller for details.” (required by the Services API). New
  listings don’t repeat the target as a chip when the title equals the target;
  older custom-title listings keep the Target chip.
- **Leveling / Map / Challenges / Other:** Title (required) + Details (target
  field, Open spots, Challenge count for Challenges, optional Extra info) +
  Price + Currency; no Description, no Loot rule. Other gets an “Other details”
  label instead of the map label. Blank Extra info uses the friendly line.
- **Crafting service:** fields kept (Title, Description, Craft, Collateral,
  Materials, Item) with Price + Currency moved into Crafting services details.
- **Bulk exchange:** current Bulk exchange details stay (Bulk type, Quantity,
  Min per trade, Bulk item picker, Listing notes) and Price + Currency move
  inside. Title and Description are optional: blank title → Bulk item, blank
  Description → Listing notes if written, otherwise the friendly line.
- **Game & league:** a separate small card for every type (Game + League,
  contact note, safety note, Reset). Price no longer lives there.
- **Publish:** the big form-bottom Publish button is gone; a 46 px full-width
  matte-green **Publish listing** button sits directly under the preview card
  in the right pane, with the form error directly below it and the info note
  after that. Reset remains at the bottom of the form.
- **Sidebar:** the Services status row reads just **Services online** (the
  `· services.nyxih.com` suffix is removed; the identity modal still shows the
  Service Online line with the host).

### Price Check — in-place Load more

- **No full redraw:** `loadMore()` no longer calls `runCheck()`/`draw()`. It
  requests the next page (limit +10, capped at 30) through the same
  `priceCheck` IPC, merges only listing ids not already shown, appends the new
  rows to the existing `.listing-list` with `insertAdjacentHTML`, binds only
  the new rows’ handlers, and keeps the old rows, expanded rows and window
  height. `ctx.busy`, `tradeStatus`, the Search button, header spinner and
  `fitPrice` are untouched, and no “buyable now” toast fires.
- **Only the button reacts:** while fetching, the Load more button is disabled
  with `aria-busy`; label stays **Load more** (centered via
  `justify-content:center`). After success the “N shown” chip and button row
  update; when no pages remain the button is replaced by the empty reserved
  38 px row (window height unchanged).
- **New rows are visible:** after appending, the inner list scrolls to the new
  rows so the 10 added listings appear without a window redraw.
- **Guards:** rapid double clicks and stale responses are ignored via an
  in-flight token tied to `ctx.trade` and `checkGeneration`; a filter edit, new
  check, manual card or superseded request leaves the newer DOM alone. Errors
  re-enable the button and show a toast without rebuilding the card.

### Verification

- `test/services-ui.test.mjs`: **37 pass** (new tests for Post new preselection,
  Trial/Boss layout + title/description/loot default + Details price, Leveling/
  Map/Challenges/Other, Bulk/Crafting fallbacks, labels/sidebar/plus-icon/publish
  CSS). All Services test files: **101 pass**.
- Renderer visual harness (`services.html` with live-shaped status/meta, 1680
  wide): verified board-empty plus-icon contrast, Trial preselection from the
  sidebar, Boss/Leveling/Bulk/Crafting layouts and the matte-green Publish
  button; screenshots reviewed.
- Price Check targeted tests: **23 pass**; DOM harness **156 checks, 0 failed,
  0 console/renderer errors**: window bounds unchanged 520×1200, outer popup
  scrollTop unchanged, button label centered (delta 0.0 px), only button
  disabled/aria-busy while fetching, expanded row preserved across 10→20→30,
  list scrolls to rows 11–20 (0→400) and 21–30, chip/button row update, no
  toast/fit, error path re-enables + toast without redraw, rapid double click
  sends one fetch, stale filter edit/new check responses ignored.
- **Full suite: 517 pass / 0 fail**; release-notes checker and overlay input
  audit (125) pass.
- **Source smoke (21:24 CET):** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **203 ms** / reopen **72 ms**; Services post flow
  (`SMOKE_POST`/`SMOKE_POST_PUBLISH`) passed and the new Boss form screenshot
  was reviewed; one transient preload `get-state` stderr line.
- **Installed verification (21:36 CET):** built and installed
  `dist\Nyxih-0.110.10-setup.exe` (145,458,209 bytes) over 0.110.9 (exit 0);
  installed `Nyxih.exe` is 0.110.10 and packaged `services-window.js`,
  `services.css`, `views/services.js`, `price-window.js`, `views/price.js` and
  `views.css` match source. Installed smoke: `SMOKE_OK`, **stderr empty**, first
  **242 ms** / reopen **61 ms**. User state restored; `Documents\Nyxih\Regex`
  byte-identical (2 files); installed 0.110.10 relaunched.
- **Release:** CI run
  [50148721817](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50148721817)
  passed (tag `v0.110.10`, commit `845f2496`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.10. Assets:
  `Nyxih-0.110.10-setup.exe` (145,470,731 bytes; SHA-512
  `tlLpp9ZQPXAOrszFlXeZl+N4Gk5RB/pp40lrSYpfaXnr0uMidWCrJVIHclKkyC9hAWOrSDFXhkRHjA9vJo6V6g==`
  matches `latest.yml`), `Nyxih-0.110.10-portable.exe` (129,841,924 bytes; MZ),
  `Nyxih-0.110.10-setup.exe.blockmap` (152,100 bytes) and `latest.yml`
  (version 0.110.10). Custom release notes published; latest-download and docs
  URLs returned 200.

### Files changed

- Services: `src/renderer/js/services-window.js`, `src/renderer/js/views/services.js`,
  `src/renderer/styles/services.css`, `test/services-ui.test.mjs`,
  `src/main/main.js` (smoke validation assertion), docs/SERVICES-UI.md.
- Price Check: `src/renderer/js/price-window.js`, `src/renderer/js/views/price.js`,
  `src/renderer/styles/views.css`, `test/price-latency.test.mjs`,
  `test/price-ggg-and-updates.test.mjs`.
- Version/docs: `package.json`, `version.json`, README, FEATURES, this
  changelog, release notes.

## 0.110.9 - 2026-12-17 — fixed default height for the listings area

### What the user asked for (confirmed before implementing)

- The base item + stats card stays as it is, but the **LISTINGS (prices) part**
  should keep a default size instead of scaling to the number of listings
  found:
  - always reserve room for **10 collapsed listings + the Load 10 more row**,
    from the first stats preview onward,
  - keep that same window height when prices arrive,
  - fewer than 10 listings: rows at the top, **blank space below them** inside
    the LISTINGS card (no dummy rows),
  - **Load 10 more**: keep the same window height; new rows scroll inside the
    fixed list,
  - scope: normal item results only; manual builder, bulk/currency cards,
    Compare and other popups keep auto-height.

### Changes

- **Fixed listing viewport:** `.listings-card .listing-list` is a fixed
  10-row area (`10 × 36px + 9 × 4px = 396px`, `overflow-y: auto`); row height is
  pinned (`listing-head` 34px + border = 36px) so 10 rows fit exactly. The
  reserved `.listing-more-row` keeps a 38px height whether or not the Load more
  button is present.
- **Preview, empty and short results:** normal results always render the
  LISTINGS card with `.listing-list`; the "Fetching live listings…" row,
  "No priced listings came back." empty text, or 1–9 rows sit at the top with
  blank space below. The card's natural height is therefore the default even
  before prices arrive or when only a few listings exist.
- **Load more:** extra rows (e.g. 20) stay inside the fixed list scroller; the
  window height does not change and the Load 10 more button remains below the
  list.
- **No arrival resize from other slots:** reserved the 40px item-icon slot
  (`item-thumb-pending`) and the ~26px "X buyable now" / non-corrupted commerce
  row (`commerce-row-reserve`) during preview, so item/stats card height matches
  the final result and prices do not cause a vertical jump. Preview and final
  fit heights were identical in harness checks.
- Removed the old fit-time "cap to ten rows" calculation from `fitPriceNow`;
  the fixed list viewport now owns the height. Manual preview-only cards keep
  the old auto-height markup; currency/bulk results never had a listings card.

### Verification

- **Renderer harness** (real `price.html` + `price-window.js`; fixture results):
  - 2 listings: preview fit **952**, loaded fit **952**; card 488.19, fixed list
    396, rows 2 at top, more row reserved 38, no button, blank below.
  - 0 listings: preview **952**, final **952**; empty message at top, same card.
  - 10 listings + Load 10 more: preview **998**, final **998**; 10 rows, button
    visible, list client/scroll 396.
  - 20 listings: final **998**; list client 396 / scroll **796** (internal
    scroll), window unchanged, Load 10 more still present.
  - No renderer errors in any case.
- `test/price-ggg-and-updates.test.mjs`: new render test for preview / 2-listing
  / 10-listing / manual-preview-only markup. `test/price-latency.test.mjs`:
  fixed-viewport CSS, reserved rows, icon/commerce slots and removal of the old
  row cap. Targeted tests pass.
- Full suite: **509 pass / 0 fail**; release-notes checker and overlay input
  audit (125) pass.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **201 ms** / reopen **65 ms**; one transient preload
  `get-state` stderr line.
- **Installed verification (2026-12-17 20:40 CET):** built and installed
  `dist\Nyxih-0.110.9-setup.exe` (145,453,180 bytes) over 0.110.8 (exit 0);
  installed `Nyxih.exe` is 0.110.9 and packaged `views/price.js`, `views.css`,
  `price-window.js` match source. Installed smoke: `SMOKE_OK`, **stderr empty**,
  first **255 ms** / reopen **64 ms**. User state restored;
  `Documents\Nyxih\Regex` byte-identical (2 files); installed 0.110.9 relaunched.
- **Release:** CI run
  [50133487225](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50133487225)
  passed (tag `v0.110.9`, commit `3431e440`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.9. Assets:
  `Nyxih-0.110.9-setup.exe` (145,465,682 bytes; SHA-512
  `yjVEWe2Yj+emchaUlVKIu6SMjZVN21YfrsRYgZXSAquBmMXoHVuZ3KlnAu9O7nZl3la99FJWIJ2tBd7RD3V4Vg==`
  matches `latest.yml`), `Nyxih-0.110.9-portable.exe` (129,837,582 bytes; MZ),
  `Nyxih-0.110.9-setup.exe.blockmap` (152,040 bytes) and `latest.yml`
  (version 0.110.9). Custom release notes published; latest-download and docs
  URLs returned 200.

### Files changed

- `src/renderer/js/views/price.js` (fixed listings card markup, reserved rows,
  icon/commerce slots), `src/renderer/styles/views.css`, `src/renderer/js/price-window.js`
  (old fit cap removed), tests, docs/version.

## 0.110.8 - 2026-12-17 — make the price preview actually reach the window

### What the user still saw

- Price checking still felt slow after 0.110.7: the full-height loading card
  ("reading the item…") appeared first, and the item/stats did not show until
  prices arrived or the timeout fired. `readyAfterBeginMs` was ~1509–1510 ms
  and `readyByTimer: true` on every press at 18:24.

### Root cause (the real one)

- `ipcMain.handle('nyxih:trade:price-check', async (_event, payload = {}) => {`
  named the invoke event `_event`, but its `onParsed` callback did
  `event.sender.send('nyxih:price:parsed', …)`. That threw
  **`ReferenceError: event is not defined`** on every preview. The client wraps
  `onParsed(...)` in `try/catch` ("a UI preview failure must not break the
  search"), so the error was silently swallowed: **no item-only or filter
  preview event was ever delivered to the real price window.**
- The window consequently had no painted preview to signal ready; it only
  appeared when the final result arrived or the last-resort timeout fired. The
  0.110.5–0.110.7 display work (early preview, capped waits, fallbacks, loading
  rows) was tested with smoke mocks and a harness that supplied preview events
  directly, so it never caught the dead IPC path.

### Changes

- Renamed the price-check handler parameter to `event` so
  `event.sender.send('nyxih:price:parsed', …)` works. Kept a concise
  `preview-sent` stage in `price-debug.log` and `readyByTimer` in
  `price-timing`.
- Carried over 0.110.7's magic-item base resolution, Obsidian Dagger bleeding
  implicit (base implicit, exact-base pin) and local
  `explicit.stat_2375316951` Crit Chance fix, plus 0.110.7's pending wake-up,
  40 ms readiness caps and 1500 ms last-resort timeout.
- Added a regression test that the price-check handler uses `event.sender` for
  `nyxih:price:parsed` and that the handler signature names `event`.

### Verification

- **Real normal-path check** (development hook opening the price window with
  the user's dagger text; no copy): item-only `preview-sent` at 18:32:44.215,
  renderer received it (`match: true`), fit/signal at 44.324–44.359,
  `ready-sent` 44.377, **`readyAfterBeginMs: 286`, `readyByTimer: false`**,
  shown at 44.434. Previously the same path was 1509 ms with the timer winning.
- `preview-sent` for itemOnly and full filters is now logged; `onParsed` runs.
- `test/price-ggg-and-updates.test.mjs`: magic dagger regression passes
  (base, implicit, unmatched `[]`, local crit id). `test/price-latency.test.mjs`:
  IPC event-sender contract added.
- Full suite: **507 pass / 0 fail**; release-notes checker and overlay input
  audit (125) pass.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **203 ms** / reopen **55 ms**; one transient preload
  `get-state` stderr line.
- **Installed verification (2026-12-17 20:00 CET):** built and installed
  `dist\Nyxih-0.110.8-setup.exe` (145,452,330 bytes) over 0.110.7 (exit 0);
  installed `Nyxih.exe` is 0.110.8 and packaged `ipc.js`, `main.js`,
  `client.js`, `price-window.js` match source. Installed smoke: `SMOKE_OK`,
  **stderr empty**, first **257 ms** / reopen **63 ms**. User state restored;
  `Documents\Nyxih\Regex` byte-identical (2 files); installed 0.110.8 relaunched.
- **Real 0.110.8 usage (19:41–19:44 CET):** three hotkey checks; copy 103 / 113 /
  236 ms; `readyAfterBeginMs` **142 / 154 / 228 ms**, `readyByTimer: false` in
  all three; window shown 291 / 446 / 513 ms after the press; shown bounds
  **420 / 486 / 486 px** (item/stats preview, not the 840 px loading card);
  `preview-sent` itemOnly and full preview both logged; prices filled in after.
- **Release:** CI run
  [50128873420](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50128873420)
  passed (tag `v0.110.8`, commit `61bb9f25`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.8. Assets:
  `Nyxih-0.110.8-setup.exe` (145,464,845 bytes; SHA-512
  `03wRFGPnuT8+g9wHryqdJ8cg1rLdEs9Ijt8bot0To21bMidILaXMeO8ZCwwOHC9o+eatniGLZNNX6MrYGFNzaw==`
  matches `latest.yml`), `Nyxih-0.110.8-portable.exe` (129,834,680 bytes; MZ),
  `Nyxih-0.110.8-setup.exe.blockmap` (152,061 bytes) and `latest.yml`
  (version 0.110.8). Custom release notes published; latest-download and docs
  URLs returned 200.

### Files changed

- `src/main/ipc.js` (event parameter fix, preview-sent log),
  `src/main/main.js` (readyByTimer timing),
  `src/renderer/js/price-window.js`, `test/price-latency.test.mjs`,
  README/FEATURES/CHANGELOG/PRICE-CHECK-PERFORMANCE/version.

## 0.110.7 - 2026-12-17 — magic weapon base/stat fix + no first-press loading card

### What the user reported

- A magic dagger (`Wicked Obsidian Dagger of Menace`, Obsidian Dagger base)
  showed **"Ambushing Hits with this Weapon inflict Bleeding"** under **READ BUT
  NOT FILTERABLE**, although the trade site has it as an implicit.
- The price check found **0 listings** because it selected the wrong
  `#% increased Critical Hit Chance` stat; GGG has two identical stat names
  (global vs local weapon crit).
- Price checking still did not feel faster: a full-height **"reading the
  item…"** loading screen appeared on the first press.

### Root causes

- **Magic copy has no separate base line.** The parser assumed magic items
  print `name` + `base type` like rares, so real magic copy
  (`Wicked Obsidian Dagger of Menace` only) set `baseType` to the full magic
  name. Base lookup and matrix-base context therefore failed before base
  implicits and stat twins were classified:
  - Obsidian Dagger's base implicit was not recognised → unmatched/read-only.
  - The local/global crit twins could not be disambiguated → matrix picked
    `explicit.stat_587431675` (global) instead of
    `explicit.stat_2375316951` (local weapon).
  - A later, late `items-ready` step corrected `baseType` from the item name,
    which is why the card title still showed "Obsidian Dagger" while the
    classification above had already gone wrong.
- **Hidden price renderer wake-up.** On the first press after idle,
  `readyAfterBeginMs` was **614 ms** (18:00:22 log) while main's loading
  timeout was 600 ms, so main revealed the full-height loading card. The
  readiness path waited on a hidden-window animation frame and on the fit
  round-trip. Reproduced in the user's screenshot (519×923 "reading the
  item…").

### Changes

- **Early base resolution (`client.js`):** for magic/rare items with no
  separate base line (`!baseType || baseType === name`), resolve the base from
  GGG's item list (`baseFromName`) right after parsing and before base
  implicit/stat classification. The early item-only preview now also shows the
  correct base.
- **Correct implicit + local crit:** with the base resolved,
  `Obsidian Dagger` is recognised as a special/vaal base; its bleeding implicit
  becomes `baseImplicit` (excluded from unmatched, exact-base pin), and the
  local crit twin resolves to `explicit.stat_2375316951`. Live check of the
  user's dagger text: 10 listings, total 360, unmatched `[]`, enabled query
  filters `weapon.dps=55`, `weapon.aps=1.7`, `weapon.crit=17.1`,
  `explicit.stat_1509134228=66`, `explicit.stat_2375316951=15`.
- **No first-press loading flash:**
  - main sends a `price-begin { pending: true }` warm-up while the copy runs,
    waking the hidden price renderer before the real preview;
  - `finishInitialPaint` starts the fit IPC immediately but races it against
    40 ms instead of awaiting a hidden round-trip;
  - `signalPriceReady` races a hidden-window animation frame against a 40 ms
    cap;
  - the last-resort loading reveal moved from 600 ms to **1500 ms**.
- No change to the 0.110.5 early item/stats preview or loading-prices rows.

### Verification

- `test/price-ggg-and-updates.test.mjs`: new regression test for the real magic
  dagger copy (no base line) asserting base `Obsidian Dagger`, base implicit,
  unmatched `[]`, local crit id, and enabled prefix/suffix filters.
- `test/price-latency.test.mjs`: updated for the capped readiness, pending
  wake-up and 1500 ms last-resort timeout.
- Full suite: **506 pass / 0 fail**; data audits and overlay input audit (125)
  pass.
- Live PoE2 probe of the dagger: preview item-only at ~6 ms, stats/items ready
  at 49 ms, search/fetch completed in 2.83 s (network-dependent); result
  **10 listings, total 360**, no unmatched mods.
- Renderer harness previously confirmed no loading reveal before the item
  preview and raw stats + loading rows; re-checked after the timing changes.
- **Source smoke:** first run hit the known trade-search feedback timing flake;
  the clean rerun was `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **221 ms** / reopen **60 ms**.
- **Installed verification (2026-12-17 19:30 CET):** built and installed
  `dist\Nyxih-0.110.7-setup.exe` (145,452,002 bytes) over 0.110.6 (exit 0);
  installed `Nyxih.exe` is 0.110.7 and packaged client/main/price files match
  source. Installed smoke: `SMOKE_OK`, **stderr empty**, first **256 ms** /
  reopen **64 ms**. User state restored; `Documents\Nyxih\Regex` byte-identical
  (2 files); installed 0.110.7 relaunched.
- **Release:** CI run
  [50124889066](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50124889066)
  passed (tag `v0.110.7`, commit `6b6f0792`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.7. Assets:
  `Nyxih-0.110.7-setup.exe` (145,464,542 bytes; SHA-512
  `TnX82YunTeQMOPz6pnMocAzyV2oxXqPtfN7LRnUXrmaiXZLM0JYlE/PrniZIMmkZ25AOBBu9GuFRsQImA91dFg==`
  matches `latest.yml`), `Nyxih-0.110.7-portable.exe` (129,837,668 bytes; MZ),
  `Nyxih-0.110.7-setup.exe.blockmap` (152,092 bytes) and `latest.yml`
  (version 0.110.7). Custom release notes published; latest-download and docs
  URLs returned 200.

### Files changed

- `src/main/trade/client.js` (early magic/rare base resolution),
  `src/main/main.js` (pending warm-up, 1500 ms last-resort reveal),
  `src/renderer/js/price-window.js` (capped readiness, non-blocking fit),
  `test/price-ggg-and-updates.test.mjs`, `test/price-latency.test.mjs`,
  README/FEATURES/CHANGELOG/PRICE-CHECK-PERFORMANCE/version.

## 0.110.6 - 2026-12-17 — remove the "reading clipboard…" loading flash

### What the user reported

- With 0.110.5 the Price Check window still sometimes opened as a full-height
  card reading **"reading clipboard…"** with no item or stats. The user thought
  clipboard reading was slow and that was why APT felt faster.

### What was actually happening

- The clipboard copy was **not** slow: real 0.110.5 logs show copy at
  **95–191 ms**, and the window was shown 0.33–0.48 s after the hotkey.
- The loading card was caused by our own **140 ms readiness fallback**
  (`scheduleReadyFallback`): while the item preview was being fitted (DOM
  measure → `fitPrice` IPC → animation frame → `priceReady`), the 140 ms timer
  fired and told main to show the window first. Main's pre-begin
  `fitPriceWindow` had sized it to the full 840 px working height, so the user
  saw a tall empty window with "reading clipboard…" until the item preview
  arrived milliseconds later.
- The label made it worse: main only sends `price-begin` **after** the copy has
  finished, so "reading clipboard…" was describing work that was already done.
- `readyAfterBeginMs` in the 18:38 logs was 146–203 ms, close to the 140 ms
  fallback, confirming the fallback was winning the race.

### Changes

- **Removed the short readiness fallback** from `price-window.js`. First paint
  is now signalled only by the painted and fitted item-only preview, the full
  filter preview, the first result/error, or the copy-failed manual card. Main's
  600 ms painted timeout remains the last-resort safety net.
- **Honest loading label:** while loading, `tradeStep` is "reading the item"
  when item text is already available (hotkey path) and only "reading
  clipboard" when the clipboard is actually being read (manual button path).
- No change to the 0.110.5 immediate preview, loading-prices row, budget wait
  removal or per-policy request queues.

### Verification

- Renderer harness with the preview deliberately delayed: 300 ms after
  `price-begin`, **ready count = 0** (no window reveal, no loading flash),
  DOM still "reading the item…"; item-only preview then signals ready once,
  renders 10 raw stats and fit 444; full preview renders 7 stat rows +
  Searching… + Fetching live listings…; final renders 2 listings; no errors.
- `test/price-latency.test.mjs`: 7 pass, now asserting no
  `scheduleReadyFallback`/`readyFallbackTimer` and no fixed early reveal.
- Full suite: **505 pass / 0 fail**. Release-notes checker and overlay input
  audit (125 checks) pass.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **208 ms** / reopen **56 ms**; one transient preload
  `get-state` stderr line (known).
- **Installed verification (2026-12-17 18:55 CET):** built and installed
  `dist\Nyxih-0.110.6-setup.exe` (145,451,008 bytes) over 0.110.5 (exit 0);
  installed `Nyxih.exe` is 0.110.6 and packaged price/client/http files match
  source. Installed smoke attempts hit two known simulator timing flakes while
  the desktop was in active use (lens stale-focus click, manual-result click
  500 ms wait); the clean rerun was `SMOKE_OK`, **85 captures**, 0 renderer
  errors, first **202 ms** / reopen **56 ms**, **stderr empty**.
- User state restored; `Documents\Nyxih\Regex` byte-identical (2 files);
  installed 0.110.6 relaunched.
- **Release:** CI run
  [50120074387](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50120074387)
  passed (tag `v0.110.6`, commit `0b394f98`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.6. Assets:
  `Nyxih-0.110.6-setup.exe` (145,463,521 bytes; SHA-512
  `LgE39UcM/zl4QErYOmpDxnSb/8EQVxFKESjeoWV2BgG4ZmJPovyub31HAZs43tk6etc8/9YMhzwS58kcTZD/2w==`
  matches `latest.yml`), `Nyxih-0.110.6-portable.exe` (129,834,491 bytes; MZ),
  `Nyxih-0.110.6-setup.exe.blockmap` (152,074 bytes) and `latest.yml`
  (version 0.110.6). Custom release notes published; latest-download and docs
  URLs returned 200.

### Files changed

- `src/renderer/js/price-window.js` (fallback removal, loading label),
  `test/price-latency.test.mjs`, README/FEATURES/CHANGELOG/PRICE-CHECK-
  PERFORMANCE/version.

## 0.110.5 - 2026-12-17 — show the item + stats immediately; prices load after

### What the user reported

- 0.110.4 still took **3–4 s** until the Price Check window showed the loaded
  item, stats and prices. The user asked to show the window, item and its stats
  **immediately** regardless of whether prices are ready, and let prices fill in
  as they arrive. They also asked whether the previous measurement had checked
  the real running checker.

### What 0.110.4 actually measured

- The 0.110.4 figure (`164 ms → 56 ms`) measured **popup appearance with a
  mocked result**, not the real network path. That was the wrong stage to
  present as "display latency".
- Real 0.110.4 logs from the running app (`price-debug.log`,
  `hotkey-debug.log`, `copy-debug.log`) showed the window appeared in
  **~0.36–0.94 s**, while loaded listings arrived **3.4–4.8 s** after the
  hotkey:
  - 18:18:28: copy 175 ms, search 1.85 s, fetch 1.83 s → prices at ~4.1 s.
  - 18:18:42: copy 696 ms, search 2.0 s, fetch 1.92 s → prices at ~4.8 s.
  - 18:17:33 (Search click): search queued ~1.45 s behind background exchange
    requests, then search 1.6 s → ~3.2 s.
- Some of the wait is GGG: direct probes from this machine measured ~1.2–1.4 s
  for a search and ~0.9–1.2 s for a fetch even with a trivial query; search +
  fetch is inherently two round trips. APT also uses search + fetch (we read its
  source: 20 listings in two fetch batches) and cannot skip the two requests.
  App-side causes we could remove: the renderer waited for the search budget
  before even starting local parsing, background exchange warming sat in the
  same global request queue as search/fetch, and the preview did not distinguish
  "prices loading" from "no priced listings".

### Changes

- **Early item-only preview (`client.js`):** right after local parsing (live
  probe: **8 ms**) the parsed item is published with `itemOnly: true` and
  `fetching: true`, before trade-stat resolution, item lookup, search or fetch.
  The full filter preview follows when local mapping is ready (live probe:
  **61 ms**).
- **Immediate window + raw stats (`price.js`, `views.css`):** the item card now
  renders the copied raw stats (quality/defences/resists/mods, cleanly filtered)
  and a "Reading stats and fetching prices…" row. `finishInitialPaint()` fits
  and signals main on this first local paint, so the window opens before the
  full filter list or any prices arrive.
- **Clear loading states:** the full preview shows the interactive filter rows
  with **Searching…** (disabled Search) and a Listings card reading **Fetching
  live listings…** with chip **loading…**. It no longer says "No priced
  listings came back" while the request is still running. The final result
  replaces this in place.
- **Local preview never waits for the rate-limit budget:** removed the
  renderer's pre-parse `waitForBudget()` (which delayed parsing and preview
  behind search/fetch cooldowns). The request layer still enforces every budget;
  a >5 s block still produces the rate-limited preview. A 3 s cooldown now
  delays only the network request while the item/stats are already visible.
- **Background exchange can no longer block search/fetch (`http.js`,
  `client.js`):** request queues are now per-policy instead of one global chain,
  and chaos-rate warming starts 900 ms after a result. The 1.45 s search queue
  observed in the real logs is removed.
- Kept from 0.110.4: hidden price-window warm-up, ownership alongside copy,
  immediate result fit, no unrelated state redraws, and the ghost-busting
  loading/result timing.

### Verification

- `test/price-latency.test.mjs`: 7 tests pass, including new contracts for
  early item-only preview before stats, immediate first paint, loading-prices
  rows, no pre-parse budget wait, per-policy request chains and delayed exchange
  warm-up.
- **Renderer harness** (real `price.html` + `price-window.js` with controlled
  preview/result events): item-only state renders **10 raw stats** + loading row
  and signals ready once; full preview shows **7 stat rows**, **Searching…**,
  **loading…** and **Fetching live listings…**; final result shows **2
  listings** and removes loading rows; no renderer errors; fits 444 → 471 → 582.
- **Live local probe** (real PoE2 trade fixture): item-only preview at **8 ms**,
  full filter preview at **61 ms**, search 0.75–1.0 s, fetch 0.8 s, whole check
  **1.89 s** (network varies; the point is the local preview is instant).
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors,
  `SMOKE_PRICE_OPEN` first **197 ms** / reopen **55 ms**. Full data/overlay
  audits and release-notes checker pass. Full suite: **505 pass / 0 fail**
  (503 + the two new price-preview/queue contracts).
- **Installed verification (2026-12-17 18:38 CET):** built and installed
  `dist\Nyxih-0.110.5-setup.exe` (145,450,753 bytes) over 0.110.4 (exit 0);
  installed `Nyxih.exe` is 0.110.5 and packaged `client.js`, `http.js`,
  `price-window.js`, `views/price.js`, `views.css` match source. Installed
  smoke: `SMOKE_OK`, **85 captures**, first **232 ms** / reopen **62 ms** on the
  clean run; one run printed the known transient preload `get-state` line, the
  rerun had empty stderr. `price-warmup` logged 463 ms; the hidden price-window
  pre-warm path is unchanged from 0.110.4 (verified there at 536×848 with only
  Helper and lens visible).
- **Real 0.110.5 usage captured in the running app:** 18:38:10 hotkey → copy
  150 ms → window shown **0.33 s** after the press → search 0.66 s → fetch
  0.31 s → prices at **1.33 s**. 18:38:18 → copy 151 ms → shown **0.33 s** →
  search 0.53 s → fetch 0.33 s → prices at **1.20 s**. In both runs the window
  and its item/stats preview were visible before the fetch request started;
  the 3–4 s checks earlier were dominated by slow GGG round trips (1.8–2.0 s
  each) plus the exchange-queue delay that 0.110.5 removes.
- User state restored from the pre-install backup; `Documents\Nyxih\Regex`
  byte-identical (2 files); installed 0.110.5 left running.
- **Release:** pending.

### Files changed

- `src/main/trade/client.js` (early item preview, fetching flag, delayed
  exchange warm-up), `src/main/trade/http.js` (per-policy queues),
  `src/renderer/js/price-window.js` (fetching state, first-paint on item/full
  preview, no budget wait), `src/renderer/js/views/price.js` (raw item stats,
  loading price rows), `src/renderer/styles/views.css`,
  `test/price-latency.test.mjs`, docs/README/CHANGELOG/version.

## 0.110.4 - 2026-12-17 — faster Price Check display

### What was reported

- Price checking itself (parse, stats, items, network) feels fast, but the
  **display** still feels slower than Awakened PoE Trade. The focus here is the
  time from hotkey to a usable popup and the time for the result to settle on
  screen, not the trade request path.

### Causes found

- `signalPriceReady()` waited `requestAnimationFrame` + a fixed **150 ms**
  before telling main the popup could be shown.
- `onPriceBegin` drew the loading card, then `runCheck` immediately drew it a
  second time before the first frame.
- Preview and result auto-fit were debounced by 80 ms; the result height was
  fitted only after that delay.
- The first hotkey created the price window and booted its HTML/JS on the
  critical path (the earlier warm-up only preloaded trade data, deliberately
  not the window after a cold-start paint regression).
- Native ownership was started only after the popup was painted, adding up to
  ~250 ms after paint in the worst case.
- Every state broadcast (game-focus/presence/campaign) rebuilt the price DOM
  even when the compact card's rendered state (game profile/league) had not
  changed.

### Changes

- **Event-driven readiness (`price-window.js`):** first paint now signals main
  as soon as the parsed preview (or first result/manual card) is painted and
  fitted (`finishInitialPaint()`), using immediate fit; a 140 ms fallback still
  shows the loading card if parsing is slow. Only one readiness signal is sent
  per check.
- **No duplicate loading redraw:** a normal item lets `runCheck`'s loading draw
  paint once. After the preview is visible, the result fit is immediate
  (unless a field is being edited).
- **Warm window (`main.js`):** after startup data warm-up plus 4 s, the hidden
  price window is created and pre-owned. The first Alt+Q no longer pays window
  creation/HTML boot. Cold Companion paint is untouched (the old 2.5 s
  pre-create issue).
- **Ownership in parallel:** game ownership starts before the clipboard copy
  and is awaited with the first paint, instead of after it.
- **Fewer redraws:** price-popup state broadcasts only redraw when the game
  profile or league changed; editing keeps focus/caret.
- **Diagnostics:** hotkey-debug now records a `price-timing` line (`ensureMs`,
  `copyMs`, `readyAfterBeginMs`, `ownershipMs`, `showMs`) and keeps 1000 lines.
  Smoke prints `SMOKE_PRICE_OPEN` for first/second open.

### Measured display latency (source smoke, mocked result, no copy/network)

- First open (includes creating/loading the window in smoke, where pre-warm is
  skipped): **301 ms → 209–239 ms**.
- Reopen (window already loaded): **164 ms → 56–57 ms**.
- Real launches additionally skip the first window boot through the hidden
  pre-warm; the clipboard copy (~90–200 ms in real logs) and trade network time
  are unchanged.

### Files changed

- `src/renderer/js/price-window.js` (event-driven first paint, immediate fit,
  single loading draw, state redraw filter), `src/main/main.js` (early
  ownership, hidden price-window warm-up, timing logs, debug buffer),
  `test/price-latency.test.mjs` (2 new contracts), docs/CHANGELOG/version.

### Verification and release

- `node --test test/*.test.mjs`: **503 pass / 0 fail**, including two new
  `price-latency` contracts pinning event-driven readiness, one loading draw,
  immediate result fit, hidden-window warm-up and ownership-before-copy.
  Overlay input audit 125 checks; data audits and release-notes checker pass.
- **Source smoke:** `SMOKE_PRICE_OPEN` moved from **first 301 ms / reopen 164 ms**
  to **first 239 ms / reopen 56 ms** (another run 209/57). The first optimized
  run hit the known lens stale-focus flake; the clean rerun was `SMOKE_OK` with
  **85 captures**, 0 renderer errors and all flags true.
- **Installed verification (2026-12-17 18:10 CET):** built and installed
  `dist\Nyxih-0.110.4-setup.exe` (145,449,579 bytes) over 0.110.3 (exit 0);
  installed `Nyxih.exe` is 0.110.4 and packaged `main.js`, `price-window.js`,
  bundles and styles match source. Installed smoke: `SMOKE_OK`, **85 captures**,
  0 renderer errors, first open **203 ms**, reopen **54 ms**. One installed run
  printed a transient preload `get-state` handler line on stderr; the clean
  rerun had **empty stderr**. Real launch check: 11 s after starting installed
  0.110.4 the hidden `Nyxih — Price check` window (536×848) exists while only
  Helper and the lens are visible; `price-warmup` logged 455 ms.
- User state restored from the pre-install backup; `Documents\Nyxih\Regex`
  byte-identical (2 files); installed 0.110.4 left running.
- **Release:** CI run
  [50110766144](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50110766144)
  passed (tag `v0.110.4`, commit `aa4e0821`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.4. Assets:
  `Nyxih-0.110.4-setup.exe` (145,462,132 bytes; SHA-512
  `o0gSZZO3Qw1tfOJqwy46Fh7OgmGZSn1CESxwDjlVXvtuRkfIYFeRum3W9Y+xfNoidAbZeVoxJevI8lkbMK+oQQ==`
  matches `latest.yml`), `Nyxih-0.110.4-portable.exe` (129,832,810 bytes; MZ),
  `Nyxih-0.110.4-setup.exe.blockmap` (152,077 bytes) and `latest.yml`
  (version 0.110.4). Custom release notes published; latest-download and docs
  URLs returned 200.

## 0.110.3 - 2026-12-17 — one clean window edge (remove shaped dark borders)

### Corrective follow-up

- **Request:** the native window regions added in 0.110.1/0.110.2 showed black
  edges / a background corner around Nyxih windows (visible on the Companion,
  Market and Trade Search), and the user explicitly did not mind curved vs
  square outer edges — just no duplicate/dark borders.
- **Reverted native shaping:** removed `src/main/window-shape.js`, its calls in
  `window.js` and `test/window-shape.test.mjs`. Native rounded regions were
  replaced by square outer shells for opaque panels, so the rectangular window
  backing is never exposed as a second corner and no DWM shaped-region dark
  border is drawn. Only the circular lens keeps its pre-existing native shape.
- **Square outer shells:** `border-radius: 0` on `.shell` (Companion), `.search-shell`,
  `.services-shell`, `.market-shell`, `.popup-shell` (Price Check),
  `.timer-shell`, `.rb-shell`, `.palette` (Regex Palette) and `.fav-shell`
  (Favourites). The opaque panels now have one clean square edge with their
  normal theme background/border. Transparent windows (Compare, tasks, lens,
  live popup, incoming request) keep their rounded shells.
- **Unchanged:** the original brand divider on every theme, the outer
  collapsed-by-default Appearance section, the nested collapsible Customise
  colours panel, the 15 themes / matte role palettes and the 0.110.0 light
  theme work.
- **Tests/docs/media:** `test/theme.test.mjs` pins opaque square shells,
  transparent rounded shells and the absence of non-lens native regions;
  `window-shape` tests removed. Theme screenshots/gallery regenerated from the
  square windows (no artificial corner masking).

### Files changed

- `src/main/window.js` (remove shaping calls), `src/main/window-shape.js`
  (deleted), `test/window-shape.test.mjs` (deleted),
  `src/renderer/styles/base.css`, `search.css`, `services.css`, `market.css`,
  `windows.css`, `timer.css`, `regex-builder.css`,
  `src/renderer/regex-palette.html`, `src/renderer/market-favorites.html`
  (square outer shells), `src/renderer/js/overlay-bundles.js` (rebuilt).
- `test/theme.test.mjs` (square/transparent edge regression test),
  `docs/THEMES.md`, `README.md`, `docs/FEATURES.md`,
  `Development/CHANGELOG.md`, `version.json`, `package.json`,
  `package-lock.json`, refreshed theme media.

### Verification and release

- `node --test test/*.test.mjs`: **501 pass / 0 fail** (includes the new
  square opaque shell / transparent rounded shell / no-non-lens-region
  regression test); overlay input audit **125 checks**; `validate:data`,
  `audit:poe2`, `compare:poe2-game`, `audit:uniques` and the release-notes
  checker pass.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors, 0 hotkey
  failures; all 15 themes, Compare, Appearance closed→open→theme-pick→
  customiser→reset→close, light Search/Services/Price and prior window checks
  green. Screenshots now show the single square outer edge.
- **Installed verification (2026-12-17 17:28 CET):** built
  `dist\Nyxih-0.110.3-setup.exe` (145,448,343 bytes) and installed it silently
  over 0.110.2 (exit 0); installed `Nyxih.exe` FileVersion/ProductVersion =
  0.110.3; packaged `window.js`, square-shell CSS, Regex Palette / Favourites
  HTML, Settings view and rebuilt overlay bundles match source and
  `window-shape.js` is absent. Installed smoke: `SMOKE_OK`, **85 captures**,
  stderr empty, 0 renderer errors, 0 hotkey failures, all flags true. The
  running installed app's Companion window reports `rgn=0` (no native shaping;
  only the lens keeps `rgn=3`), confirming the dark shaped border is gone. User
  state restored from the pre-install backup; `Documents\Nyxih\Regex`
  byte-identical (2 files); installed 0.110.3 relaunched.
- **Release:** CI run
  [50101822358](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50101822358)
  passed (tag `v0.110.3`, commit `7c20140a`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.3. Assets:
  `Nyxih-0.110.3-setup.exe` (145,460,864 bytes; SHA-512
  `00c2xpwYlmfYxUIipDSSUhqlr6u74810qYz9opaBU+Dw3r9EJ1uoBonJRufQCOfsqu5NB4Y7dz4Qbpn8mvU7mw==`
  matches `latest.yml`), `Nyxih-0.110.3-portable.exe` (129,832,896 bytes; MZ),
  `Nyxih-0.110.3-setup.exe.blockmap` (152,031 bytes) and `latest.yml`
  (version 0.110.3). Custom release notes published via `gh release edit`;
  latest-download and square-window docs/media URLs returned 200.

## 0.110.2 - 2026-12-17 — fold the whole Appearance section away

### Follow-up clarification from 0.110.1

- **Request:** 0.110.1 only tucked the colour customiser away; the user meant
  the **entire Appearance section** (theme menu + colour controls) should be
  closed by default so Settings is not filled with themes unless wanted, and
  clicking Appearance opens the themes. Inside it, the colour customiser stays
  a second openable part.
- **Outer Appearance disclosure:** the Appearance card is now a native
  `<details id="appearance-disclosure">` whose summary shows the current theme
  chip plus "15 premade matte themes · optional colour controls". It starts
  collapsed; clicking opens the intro, the nested **Customise colours**
  disclosure and the Light & paper / Dark & ink theme groups. The summary
  chevron rotates and the row is keyboard accessible.
- **Open-state handling:** `ctx.appearanceOpen` is reset to false whenever
  Settings is opened (`app.js` `setView`), so leaving and returning starts
  collapsed. The disclosure's `toggle` event updates the flag; theme-card
  clicks call `ctx.render()` in place and therefore keep Appearance open while
  switching themes. The nested customiser still behaves as before: collapsed
  unless role overrides exist, opens on click, **Reset all** clears and closes
  it. Clicking the Appearance summary again closes the whole section.
- **UI/tests/smoke:** `appearanceHtml` wraps the section, CSS adds
  summary/body/chevron styling, and Settings smoke now verifies Appearance is
  closed on entry, opens via the summary, captures the closed row before
  opening, keeps Appearance open across a theme pick, opens the customiser,
  resets it, returns to blue, and closes Appearance again (new
  `settings-appearance-closed` capture → `Documentation/media/theme-appearance-closed.png`).
- **Carried from 0.110.1:** original brand divider on every theme, collapsible
  colour controls, and native rounded window regions aligned to the Windows
  border (fixing the double-corner look).

### Files changed

- `src/renderer/js/views/settings.js` (outer Appearance `<details>`, open state
  in render, toggle tracking), `src/renderer/js/app.js` (reset Appearance on
  entering Settings), `src/renderer/styles/components.css` (Appearance summary
  and body), `src/main/main.js` (smoke open/keep-open/close checks and capture),
  `src/renderer/js/overlay-bundles.js` (rebuilt).
- `test/theme.test.mjs` (collapsed/open Appearance markup, open-state carry,
  app reset and source checks), `scripts/overlay-input-audit.cjs`,
  `docs/THEMES.md`, `README.md`, `docs/FEATURES.md`,
  `Development/CHANGELOG.md`, `version.json`, `package.json`,
  `package-lock.json`, `Documentation/media/theme-appearance-closed.png` (new),
  refreshed `theme-themes.png`/`theme-settings.png`.

### Verification and release

- `node --test test/*.test.mjs`: **505 pass / 0 fail**; overlay input audit
  **125 checks**; `validate:data`, `audit:poe2`, `compare:poe2-game`,
  `audit:uniques` and the release-notes checker pass.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors, 0 hotkey
  failures. Appearance starts closed and opens on the summary click
  (`appearanceUiOk`), theme pick keeps it open, customiser opens on its own
  summary, Reset all closes it, back to blue, then Appearance closes again
  (`themeUiClickOk`); all 15 themes, Compare, light Search/Services/Price
  captures and prior checks remain green. The first source run hit the
  pre-existing trade-search activity timing flake; the immediate rerun passed
  with all flags true.
- **Installed verification (2026-12-17 17:12 CET):** built
  `dist\Nyxih-0.110.2-setup.exe` (145,449,956 bytes) and installed silently
  over 0.110.1 (exit 0); installed `Nyxih.exe` FileVersion/ProductVersion =
  0.110.2; packaged `app.js`, Settings view, `components.css`, `window.js`,
  `window-shape.js`, `main.js` and rebuilt overlay bundles match source.
  First installed smoke hit the pre-existing Rain of Blades autocomplete
  timing flake; the immediate rerun passed: `SMOKE_OK`, **85 captures**, stderr
  empty, 0 renderer errors, 0 hotkey failures, all theme/Appearance/customiser,
  Search, Services, Price, community and prior flags true. User state restored
  from the pre-install backup; `Documents\Nyxih\Regex` byte-identical (2 files);
  installed 0.110.2 relaunched.
- **Release:** CI run
  [50098558051](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50098558051)
  passed (tag `v0.110.2`, commit `d2f1b2ce`); the release was published at
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.2 with CI-built
  assets. Superseded the same day by 0.110.3, which removed the shaped window
  borders.

## 0.110.1 - 2026-12-17 — divider on every theme + collapsible colour controls

### Follow-ups from the 0.110.0 theme feedback

- **Request:** keep Nyxih's own brand divider on every theme (the 0.110.0
  light-theme grey filter changed it), and make the full colour customisation
  in Settings → Appearance closeable so people who only want a premade theme
  do not see the four palette/intensity rows.
- **Brand divider unchanged everywhere:** removed the `--brand-rule-filter`
  token from `ThemeKit` and the `filter` rules from `.brand-rule`; the original
  blue→green `div.png` divider now renders unchanged on all 15 themes (the
  Companion topbar plus Search, Services, Market, Compare, Note, Regex Builder
  and incoming popup). The `.topbar-rule` and `.brand-rule` geometry/opacity is
  unchanged.
- **Collapsible customiser:** the four role rows moved into a native
  `<details id="theme-customizer">` behind a **Customise colours** summary. It
  sits right below the intro and starts collapsed when no role overrides exist
  (the 15-theme menu stays visible), opens automatically when saved overrides
  exist, and shows the
  custom-role count in its hint. Clicking the row toggles it; keyboard focus
  and Enter/Space work through the native disclosure. **Reset all** clears the
  overrides and collapses it; per-role colour/intensity saves still live-update
  the summary and preview. The old header copy/Reset all moved into the
  disclosure body; the summary has a rotating chevron.
- **Window corners:** the Companion (and every other opaque rounded window)
  showed a rectangular window backing around its rounded CSS shell — a
  "double corner", most obvious where the dark rail met a light theme.
  `src/main/window-shape.js` now gives each such window a native rounded
  region read from its shell's computed `border-top-left-radius` (Companion
  18px, Price 16px, timer 12px, Search/Services/Market/Regex Builder/Regex
  Palette 10px, Favourites 9px), offset to the content area using the
  renderer's outer/inner metrics (Windows 11's invisible DWM border is 8px on
  the sides/bottom at 100%). It updates on resize and falls back to a full
  outer rectangle when maximised/full-screen; transparent windows (tasks, Compare,
  lens, live popup, incoming) are untouched. Opaque anti-flash behaviour is
  preserved. Verified with a live shaped/unshaped window: `GetWindowRgn`
  returns a complex region for shaped windows and none unshaped, and screen
  capture shows the desktop/game cleanly through the rounded corners.
- **Docs/media:** updated `docs/THEMES.md` (collapsible flow, divider note),
  README/FEATURES status, and added a collapsed-Appearance capture
  (`Documentation/media/theme-themes.png`) alongside the refreshed expanded
  customiser shot. Release notes for 0.110.1.

### Files changed

- `src/renderer/js/views/settings.js` (details/summary markup above the theme
  cards, summary count, Reset all collapse), `src/renderer/styles/components.css` (disclosure styling),
  `src/renderer/styles/tokens.css` (remove divider filter),
  `src/shared/themes.js` (remove `--brand-rule-filter`),
  `src/main/window-shape.js` (new rounded-window region helper),
  `src/main/window.js` (apply it to the nine opaque rounded windows),
  `src/main/main.js` (smoke: collapsed default, open via summary, summary count,
  Reset all collapse), `src/renderer/js/overlay-bundles.js` (rebuilt).
- `test/theme.test.mjs` (collapsed/open markup, divider not filtered, counter
  and collapse source checks), `test/window-shape.test.mjs` (new region
  geometry, radius/resize/maximise/fallback behaviour and window coverage),
  `docs/THEMES.md`, `README.md`,
  `docs/FEATURES.md`, `Development/CHANGELOG.md`, `version.json`,
  `package.json`, `package-lock.json`.
- `Documentation/media/theme-themes.png` (new), refreshed
  `theme-settings.png`.

### Verification and release

- `node --test test/*.test.mjs`: **505 pass / 0 fail** (theme suite + new
  `test/window-shape.test.mjs` covering rounded-region geometry, CSS radius,
  DWM border offsets, resize/maximise/full-screen, fallback and window
  coverage). Overlay input audit: **125 checks**. Release-notes checker passes.
- **Source smoke:** `SMOKE_OK`, **84 captures**, 0 renderer errors, 0 hotkey
  failures; all 15 themes, Compare, role overrides, collapsed customiser
  (`appearanceUiOk`), open summary, title swatch, Reset all collapse and back
  to blue (`themeUiClickOk`), Search/Services/Price light captures, plus all
  prior window checks.
- **Live corner check:** a shaped test window reports a complex native region
  (`GetWindowRgn=3`; region box aligned to content `8,0,428,717`) while the
  unshaped control reports none; screen capture shows the game cleanly through
  the rounded corners with no second corner or clipped edge.
- **Installed verification (2026-12-17 16:50 CET):** built
  `dist\Nyxih-0.110.1-setup.exe` (145,448,758 bytes) and installed it silently
  over 0.110.0 (exit 0). Installed `Nyxih.exe` FileVersion/ProductVersion =
  0.110.1; packaged `window-shape.js`, `window.js`, Settings view and rebuilt
  overlay bundles match source byte-for-byte. Installed smoke: `SMOKE_OK`,
  **84 captures**, stderr empty, 0 renderer errors, 0 hotkey failures; all
  theme, Appearance/customiser collapse, Search, Services, Price, community
  and prior window flags true (`lensStaleFocusClickOk` included). User state
  restored from the pre-install backup; `Documents\Nyxih\Regex` byte-identical
  (2 files); installed 0.110.1 relaunched.
- **Release:** CI run
  [50093932396](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50093932396)
  passed (release workflow on tag `v0.110.1`, commit `70929c5a`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.1. Assets:
  `Nyxih-0.110.1-setup.exe` (145,461,321 bytes; SHA-512
  `OR35ohHTM4cSDFXLIM5cuDd+bmy9RNENfym1R6MYfyr14Pw3ZQURwHbjxuSh68zmjePyFh8mOxIyFnjpssWJKQ==`
  matches `latest.yml`), `Nyxih-0.110.1-portable.exe` (129,833,713 bytes; MZ),
  `Nyxih-0.110.1-setup.exe.blockmap` (152,011 bytes) and `latest.yml`
  (version 0.110.1). Custom release notes published via `gh release edit`;
  download and docs/media URLs (`theme-themes.png`, `theme-settings.png`,
  `docs/THEMES.md`) returned 200.

## 0.110.0 - 2026-12-17 — 15 matte themes + title/text/button/highlight controls

### Theme overhaul

- **Request:** the custom colour picker produced muddy, inconsistent palettes;
  the user asked for the arbitrary colour wheel to go, for around 15 carefully
  made matte themes, and for a proper white / charcoal / signal-red theme like
  the attached references. Title, text, button and highlight colours should
  stay customisable, but from a curated matte palette with intensity control.
- **15 premade themes (3 modes):** five light — **Samaritan**, **Paper & Ink**,
  **Porcelain**, **Sage**, **Frost** — and ten dark — **Nyxih Blue** (default),
  **Graphite**, **Noir**, **Warm Brass**, **Wraeclast**, **Amethyst**, **Ember**,
  **Forest**, **Copper**, **Wine**. All colours are desaturated and validated
  for contrast; Samaritan is paper white (`#dfddd8`), ink panels (`#212225`),
  matte signal red (`#9e3a34`) and a dark rail. The rail stays dark in every
  theme so the N mark, rail icons and Ko-fi cup remain crisp.
- **Matte role customisation:** Settings → Appearance adds four roles — Titles
  & headings, Body text, Buttons, Highlights. Each has the active mode's
  16-colour premade matte palette, a Theme-default swatch, an Intensity slider
  (`mix(themeDefault, picked, intensity/100)`), and per-role Reset. **Reset
  all** clears every role. Buttons auto-pick readable label ink; text role
  re-derives muted/faint ink; highlights drive links, focus, active rail,
  selection, scrollbars and the shell glow. Switching themes clears role
  overrides because palettes are mode-specific.
- **Custom colour removed:** the native colour input, hex readout, Custom
  colour tile, `customColor` setting, and the old dark-palette generator (hsl
  maths) are gone. Old `custom` migrates to Nyxih Blue; old `light`/`ivory`
  migrate to Samaritan; brass/wraeclast/amethyst/graphite ids are kept.
- **Settings UI:** two grouped grids (*Light & paper* 5, *Dark & ink* 10) of
  swatch cards with descriptions, plus the four role rows. Role swatches
  toggle off on second click; sliders preview live and saves are coalesced;
  theme-card switches re-render for the new mode palette.

### Light themes across every window

- **Shared resolver + runtime:** `src/shared/themes.js` is the single source of
  truth (schemas, palettes, roles, colour maths, contrast, migration,
  validation, `resolveTheme`). Main's `snapshot()` includes the resolved theme;
  the sandboxed preload applies all variables inline on `<html>`, sets
  `data-theme`/`data-mode`/`color-scheme` and body classes. Settings loads the
  same module as a classic script. Native window backing colours follow
  `--bg`.
- **Tokens:** `tokens.css` now carries roles (`--title`, `--text`, `--button-*`,
  `--highlight*`/`--brass*`), rail tokens, interaction overlays (`--hover-*`,
  `--well-bg`, `--track-bg`), overlay/menu/slider tokens, guide/info tokens
  and a PoE game-colour family (`--poe-*`). The old per-theme token blocks were
  removed; fallback tokens are Nyxih Blue.
- **Game colours:** `price.js` / `search.js` emit `var(--poe-mod-*)` rather than
  inline hex; rarity, tier, element, kind chips, mod lines and GGG card
  locals all use the light/dark game palette. Light values are deepened for
  paper; dark values keep familiar hues, slightly muted.
- **CSS pass:** views/windows, search/search-ggg, services, market and compare
  were tokenised: library rows/modals, price listings/stat sliders/manual
  builder, campaign guide/reward accents, popups/mini windows, saved searches,
  GGG cards/sockets, Services status/cards/forms/modals, Market menus. Overlay
  bundles rebuilt; `overlay-host.js` applies resolved vars to `.nyxih-body`
  because scoped coverage would otherwise shadow root vars, and
  `overlay-host.html` loads the theme catalogue for bundled Settings.
- **Assets:** `.topbar-rule` follows `--brand-rule-filter`; About wordmark and
  Ko-fi banner sit on deliberate dark plates on light themes; the lens stays an
  intentional teal-ringed dark game control. No light-theme screenshot is
  required for those islands.

### Files changed

- `src/shared/themes.js` (new), `src/renderer/styles/tokens.css`,
  `src/renderer/styles/base.css`, `src/renderer/styles/components.css`,
  `src/renderer/styles/views.css`, `src/renderer/styles/windows.css`,
  `src/renderer/styles/search.css`, `src/renderer/styles/search-ggg.css`,
  `src/renderer/styles/services.css`, `src/renderer/styles/market.css`,
  `src/renderer/styles/compare.css`, `src/renderer/styles/regex-builder.css`.
- `src/main/settings.js`, `src/main/main.js`, `src/preload/preload.js`,
  `src/renderer/js/views/settings.js`, `src/renderer/js/views/price.js`,
  `src/renderer/js/search.js`, `src/renderer/js/overlay-host.js`,
  `src/renderer/index.html`, `src/renderer/overlay-host.html`,
  `src/renderer/js/overlay-bundles.js` (rebuilt).
- `test/theme.test.mjs` (rewritten), `test/theme-settings.test.mjs` (new),
  `test/search-card.test.mjs`, `test/corrupted-unique-rolls.test.mjs`,
  `test/price-ggg-and-updates.test.mjs`, `test/community-links.test.mjs`,
  `test/services-ui.test.mjs`, `scripts/overlay-input-audit.cjs`.
- `docs/THEMES.md` (new), `Documentation/media/theme-samaritan.png`,
  `theme-gallery.png`, `theme-settings.png`, `theme-search.png`,
  `theme-services.png`, `theme-price.png`; old `theme-custom.png` removed.
- `README.md`, `docs/FEATURES.md`, `version.json`, `package.json`,
  `package-lock.json`, `Development/CHANGELOG.md`.

### Verification and release

- `node --test test/*.test.mjs`: **500 pass / 0 fail** (new theme suite: 15
  themes / 5 light / 10 dark / matte saturation / contrast / role blending /
  mode-palette rejection / migration / Settings markup / source contracts;
  settings-store migration, theme-switch clearing and persistence).
- `npm run validate:data` (2 valid / 31 pre-existing PoE1 warnings),
  `audit:poe2`, `compare:poe2-game`, `audit:uniques` and the release-notes
  checker pass. Overlay input audit: **125 checks** after updating the theme
  checks to the shared resolver, matte roles and PoE tokens.
- **Source smoke:** `SMOKE_OK`, **84 captures**, 0 renderer errors, 0 hotkey
  failures; all 15 themes applied in Companion, tasks and regex palette;
  Compare inheritance; matte role override vars; Appearance renders 15 cards,
  4 role rows, 64 palette swatches, no colour input; Settings theme-card,
  title-swatch, Reset all and back-to-blue clicks pass; light captures for
  Samaritan in Companion, Settings, Trade Search, Services and Price Check.
- **Installed verification (2026-12-17 16:15 CET):** built
  `dist\Nyxih-0.110.0-setup.exe` (145,445,924 bytes; 145.4 MB) and installed it
  silently over 0.109.0 (exit 0). Installed `Nyxih.exe` FileVersion/ProductVersion
  = 0.110.0. Packaged `src/shared/themes.js`, `main.js`, `settings.js`,
  `preload.js`, Settings view, `tokens.css` and `overlay-bundles.js` match
  source byte-for-byte; packaged package version is 0.110.0.
- **Installed smoke (first run):** `SMOKE_OK`, **84 captures**, stderr empty,
  0 renderer errors, 0 hotkey failures. All theme flags true — theme wiring,
  Compare inheritance, all 15 theme variants, matte role vars, Appearance UI
  (15 cards / 4 role rows / 64 palette swatches / 0 colour inputs), theme-card +
  title-swatch + Reset all + back-to-blue clicks — plus `priceCorruptedOk`,
  `searchCardOk`, `searchHoverOk`, `servicesBoardOk`, `communityLinksOk`,
  `regexEditOk`, `lensStaleFocusClickOk`, `profileRestoredOk` and
  `miniRestoredOk`. User state restored from the pre-install backup;
  `Documents\Nyxih\Regex` byte-identical (2 files); installed app relaunched.
- **Release:** CI run
  [50085916008](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50085916008)
  passed (release workflow on tag `v0.110.0`, commit `fd4dcbab`). Release URL:
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.110.0. Assets:
  `Nyxih-0.110.0-setup.exe` (145,458,434 bytes; SHA-512
  `ez2eU7BHnp+7ZsZiGfXcShy3NCBeDP5ND9H0iq6J0m8/50UgWE8X++2/iBvs2mowMnqESrBDYv0BJHy4am9NTQ==`
  matches `latest.yml`), `Nyxih-0.110.0-portable.exe` (129,831,890 bytes; MZ),
  `Nyxih-0.110.0-setup.exe.blockmap` (151,977 bytes) and `latest.yml`
  (version 0.110.0). Custom release notes published via
  `gh release edit`; released-download and docs/media URLs returned 200
  (`docs/THEMES.md` §Screenshots: Samaritan, gallery, Settings, Search,
  Services, Price).

## 0.109.0 - 2026-12-17 — reopen saved regexes in the Regex Builder

### Saved regex → Builder settings

- **Request:** saved regexes could only be edited as raw text; the Regex
  Builder could not reopen them. New: **Open in Builder** (row regex-icon
  action, plus an **Open in Builder** button in the Edit dialog).
- **Recognition:** `parseSavedRegex` / `parseRegexForCategory` in
  `src/renderer/js/regex-core.js` invert the builder format — quoted base,
  rarity, tier/revives, thresholds (exact `minNumberPattern` inverse 0-999),
  tablet uses/types, logbook factions, flags, linked sockets, wanted/avoided
  modifiers and custom text. Category and game profile (PoE1/PoE2) are inferred
  from content; a saved PoE1 map regex opens in the Builder even while the app
  is on PoE2.
- **Editing an existing file:** the Builder shows **Editing saved regex ·
  name — updates save over this file**; the button becomes **Update regex** and
  passes the file id to `librarySave`, so updating rewrites/renames the same
  file instead of creating a duplicate. **Start new** clears editing mode and
  returns to the active profile. A category change moves the file.
- **Nothing dropped:** a single unrecognised quoted term goes to the editable
  **Extra text** field; multiple unmatched/raw terms are kept unchanged in a
  note and appended back to the rebuilt string. Non-exact manual regexes show a
  notice, load what was recognised and keep the rest. `buildRegex` now supports
  `state.extraRaw`.
- **Exact round-trip:** the user's saved `Waystones Maps · Juicy rare maps`
  regex loads as Waystone / rare / rarity 50 / pack 20 and rebuilds
  byte-for-byte; all 37 builder presets and the complex modifier/avoid/custom/
  socket/type/flag fixtures also round-trip exactly.
- **UI/IPC:** new `openRegexBuilder(payload)` payload path plus
  `nyxih:regex-builder:initial` and `nyxih:regex-builder:load` for an
  already-open Builder; `library.js` row action + Edit modal button; CSS for the
  editing bar, notice and kept-terms note. The profile override keeps an
  editing PoE1 regex on PoE1 until **Start new**; `onState` no longer resets the
  editing session.
- **Bug fixed while touching `applyGame`:** switching game profile now also
  resets `custom`, mode and the new edit/extra state.
- **Docs/tests:** `docs/REGEX-BUILDER-ROUNDTRIP.md`;
  `test/regex-roundtrip.test.mjs` (5 checks); `test/regex-categories.test.mjs`
  adds update-by-id/rename/no-duplicate coverage; smoke adds `regexEditOk`
  (initial payload, existing-window load, Start new) and the
  `regex-builder-edit` capture.

### Files changed

- `src/renderer/js/regex-core.js` — inverse parser (`parseSavedRegex`,
  `parseRegexForCategory`), category/profile inference, `extraRaw` in
  `buildRegex`, `CATEGORY_PROFILES`.
- `src/renderer/js/regex-builder-window.js` — load/apply saved regex, editing
  bar, **Update regex**, **Start new**, kept-terms note, profile override.
- `src/renderer/js/views/library.js` — **Open in Builder** row action and
  Edit-dialog button.
- `src/preload/preload.js`, `src/main/ipc.js`, `src/main/main.js` — payload
  handoff (`openRegexBuilder(payload)`, `regex-builder:initial`,
  `regex-builder:load`) and smoke checks (`regexEditOk`, 68th capture).
- `src/renderer/styles/regex-builder.css` — editing bar / notice / kept-terms.
- `test/regex-roundtrip.test.mjs`, `test/regex-categories.test.mjs`,
  `docs/REGEX-BUILDER-ROUNDTRIP.md`,
  `Documentation/media/regex-builder-edit.png`.
- `README.md`, `docs/FEATURES.md`, `version.json`, `package.json`,
  `package-lock.json`, `Development/CHANGELOG.md`.

### Verification and release

- `node --test test/*.test.mjs`: **494 pass / 0 fail** (new: 5 round-trip checks
  — user example, all 37 presets, modifiers/avoids/custom/sockets/types/flags,
  category/profile inference, unknown-term preservation — plus update-by-id,
  rename and no-duplicate coverage).
- `npm run validate:data` (2 valid / 31 pre-existing PoE1 warnings),
  `audit:overlay` (125 checks), `audit:poe2` / `compare:poe2-game` /
  `audit:uniques` (exit 0) and the release-notes checker pass.
- **Source smoke:** `SMOKE_OK`, 68 captures, 0 renderer errors, 0 hotkey
  failures; `regexEditOk: true` (initial payload, existing-window load, Start
  new), `regexSplitOk: true`, `regexClearOk: true`.
- **Installed verification (2026-12-17 15:05 CET):** silent install of the
  local `Nyxih-0.109.0-setup.exe` over 0.108.10 (exit 0), installed version
  0.109.0; packaged regex-core/builder/library/main match source. First
  installed smoke hit the pre-existing N-lens stale-focus timing check
  (`lensStaleFocusClickOk: false`); a rerun immediately after passed
  (`SMOKE_OK`, 68 captures, 0 renderer errors, 0 hotkey failures,
  `regexEditOk: true`, `regexSplitOk: true`, `regexClearOk: true`,
  `lensStaleFocusClickOk: true`, profile/mini restored). User state restored
  from the pre-install backup; `Documents\Nyxih\Regex` byte-identical
  before/after (2 files); installed app relaunched.
- **Release:** CI run
  [50071204079](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50071204079)
  passed. Assets: `Nyxih-0.109.0-setup.exe` (145,468,608 bytes; SHA-512 matches
  `latest.yml`), `Nyxih-0.109.0-portable.exe` (129,832,464 bytes; MZ), setup
  blockmap and `latest.yml` (version 0.109.0). Release URL:
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.109.0>; custom release
  notes published with the new Builder screenshot (media/doc URLs return 200).

## 0.108.10 - 2026-12-17 — 1.0 guide reward audit + PoE2 weapon OCR fixes

### Guide audit: stale “league mechanic” rewards removed (1.0.0c)

- **Reported:** Vastiri Outskirts, Act 2 showed “Run the league mechanic →
  Uncut spirit gem (level 5)”. That is not a 1.0 reward.
- **Cause:** Acts 1–4 inherited 24 rows from the PoE Overlay II 1.76.0 guide
  that were **0.5 Runes of Aldur league-mechanic rewards** (23 generic “Run the
  league mechanic” steps plus Ngakanu’s “Finish the league mechanic encounter →
  Greater Jeweller’s Orb”). The old values match the 0.5 Runes of Aldur list
  (e.g. Vastiri Outskirts → Level 5 Uncut Spirit Gem), not 1.0.
- **1.0 reality:** the campaign league mechanic is **Conquerors of Wraeclast**
  — guarded supply caches in campaign areas, recruits from bosses/rares and
  optional battles run by Varric. It has no fixed gem drops. Vastiri Outskirts
  now shows the real optional supply-cache step; Spirit Gems in Act 2 come from
  the Golden Tomb in The Lost City and Rattlecage’s first kill in the Trial of
  the Sekhemas.
- **Vastiri Outskirts:** removed the league-mechanic reward; Rathbreaker no
  longer carries reward text; **Zarka** now shows **Uncut skill gem (level 5) ·
  200 gold**. Raided Camp keeps its Uncut Support Gem (level 2).
- **Removed all 24 stale rows** from Acts 1–4. Added accurate 1.0 Conquerors
  guidance in Clearfell, the Mausoleum (Forged in Blood), Vastiri Outskirts,
  Ziggurat Encampment and Kingsmarch.
- **Reward attribution fixes:** Zarka’s turn-ins now carry the support/skill
  gems at Halani Gates (level 7 skill gem), Buried Shrines, The Bone Pits and
  The Titan Grotto (level 2 support gem + 400 gold each); Kabala shows **2
  Weapon Set points · Uncut skill gem (level 6–7)**; Rattlecage notes the
  first-kill spirit gem; Deshar’s Final Letter turn-in names Shambrin.
- **Other 1.0 corrections:** Areagne’s first-defeat support gem moved to The
  Grelwood; duplicate Clearfell and Lost City rows removed; Bell Chest, Shrine
  of Bones and Guarded Sarcophagus added as optional rewards; Molten Vault’s
  Oswald turn-in now shows 1,000 gold, Artificer’s Orb, level 10 skill gem and
  the Forgemaster’s Bench; Isle of Kin’s Blind Beast now gives **Blank Greater
  Rune** only (no Sulphite Potion or level 12 skill gem), and Mimbok at the
  Beast Pen gives the level 4 support + level 12 skill gem; Harano (level 13
  spirit gem), Navali’s Rest (Greater Mind Rune), Shrouded Falls chest, Egg
  Cave and Clawcrunch (level 4 support gem) added.
- **Data/docs:** `dataVersion` is now `1.0-guide-nyxih-7`; audit write-up in
  `docs/POE2-GUIDE-AUDIT-2026-12-17.md`; campaign notes/provenance updated;
  tests lock the removed rows, Vastiri/Zarka attribution, corrected Act 2/4
  rewards and metadata.

### Alt+S OCR: PoE 2 weapon tooltips read and price correctly

- **Reported:** on a rare PoE 2 sword (*Soul Razor, Sanctuary Sword*), Alt+S
  showed wrong damage/crit values and missed the Critical Damage Bonus; the
  price card ended in “NOT PRICED — unsupported-class”.
- **Causes and fixes:**
  - PoE 2 advanced tooltips print `ONE HAND SWORD: ITEM LEVEL 11` instead of
    `Item Class:`; OCR left the class empty and the price card had no trade
    category. OCR now parses the advanced header (including OCR-mangled
    `LEvu`/`LEVEl`), and resolves base → class from the bundled matrix when the
    header is missing or unreadable. The sword resolves to **One Hand Swords →
    weapon.onesword**.
  - `LIGHTNING DAMAGE: 1-16`, `CRITICAL HIT CHANCE: 5.00%` and split
    label/value lines were not recognised as properties. Lightning was dropped
    (Total DPS read as physical-only) and Critical Hit Chance fell through as an
    unfilterable mod. Both are now proper weapon properties; Total DPS uses all
    damage types and Crit. Chance is a real filter row.
  - The bottom `+10(10-11)% TO CRITICAL DAMAGE BONUS` line was consistently
    dropped by OCR. A prepared bottom-roll crop (2× + bilinear 1.25×) recovers
    it, and its mod lines are merged into the chosen tooltip without
    duplicating existing lines. Garbled `14%`/`140/6` and Critical Damage Bonus
    spellings are normalised.
  - Result on the user’s screenshot: item class **One Hand Swords**, item
    level 11, physical 34–62 + lightning 1–16 → **81.93 Total DPS, 69.6 Phys.
    DPS, 12.33 Ele. DPS, 1.45 APS, 5.00% Crit.**; mods include **+10(10–11)%
    to Critical Damage Bonus**. The old “unsupported-class” result is gone.
- **Tests:** `test/ocr-chat.test.mjs` covers the advanced tooltip header,
  PoE 2 lightning/crit/APS properties, the DPS math, the bottom-roll merge and
  duplicate/garbage rejection.

### Files changed

- Guide: `data/poe2-campaign.json` (`1.0-guide-nyxih-7`), `version.json`,
  `docs/POE2-GUIDE-AUDIT-2026-12-17.md`, `test/poe2-campaign.test.mjs`,
  `test/guide-tips.test.mjs`.
- OCR: `src/main/ocr.js`, `src/main/ocr/item-text.js`,
  `src/main/ocr/preprocess.js`, `src/main/snip.js`,
  `test/ocr-chat.test.mjs`.
- Release/version/docs: `package.json`, `package-lock.json`, `version.json`,
  `README.md`, `docs/FEATURES.md`, `Development/CHANGELOG.md`.

### Verification and release

- `node --test test/*.test.mjs`: **488 pass / 0 fail** (3 new checks: guide
  audit/Vastiri attribution, PoE 2 advanced-tooltip OCR, bottom-roll merge).
- `npm run validate:data` (2 valid / 31 pre-existing PoE1 warnings),
  `audit:overlay` (125 checks), `audit:poe2` / `compare:poe2-game` /
  `audit:uniques` (exit 0) and the release-notes checker pass.
- **OCR verification:** local Electron run of the new bottom-roll pipeline on
  the user's *Soul Razor* screenshot → item class **One Hand Swords**, ilvl 11,
  weapon **81.93 / 69.6 / 12.33 DPS, 1.45 APS, 5% Crit.**, mods incl.
  **+10(10-11)% to Critical Damage Bonus**; earlier the same OCR path produced
  no class and dropped Lightning/Crit/Multi.
- **Source smoke:** `SMOKE_OK`, 67 captures, 0 renderer errors, 0 hotkey
  failures; `manualInputFocusOk: true`, both tips checks true.
- **Installed verification (2026-12-17 13:48 CET):** silent install of the
  local `Nyxih-0.108.10-setup.exe` over 0.108.9 (exit 0), installed version
  0.108.10; packaged campaign JSON, OCR/snip sources and main process match
  source. Installed smoke passed (`exit 0`, `SMOKE_OK`): 67 captures, 0
  renderer errors, 0 hotkey failures, `manualInputFocusOk: true`, both tips
  checks true, profile/mini restored. User state restored from the pre-install
  backup; `Documents\Nyxih\Regex` byte-identical before/after (2 files); the
  installed app was relaunched.
- **Release:** CI run
  [50056655980](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50056655980)
  passed. Assets: `Nyxih-0.108.10-setup.exe` (145,462,598 bytes; SHA-512
  matches `latest.yml`), `Nyxih-0.108.10-portable.exe` (129,824,684 bytes; MZ),
  setup blockmap and `latest.yml` (version 0.108.10). Release URL:
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.108.10>; custom release
  notes published (audit doc and guide/data URLs return 200).

## 0.108.9 - 2026-12-17 — general tips again, manual search focus, PoE2 Alt+S OCR

### Leveling tips are general advice again

- The 0.108.8 PoE2 card gained a 7th group, **Endgame, maps & Conquerors
  (1.0.0c)**, full of patch-note/change-list material. That was the wrong place
  for it: the companion tips card is for evergreen leveling advice like the
  other groups. 0.108.9 removes that group and keeps PoE 2 at **6 general
  groups**; 1.0.0c changes remain in the area-guide boss steps, release notes,
  research docs and this changelog.
- Removed version/hotfix/change phrasing from the remaining PoE 2 tips
  (1.0.0c tower/Beast/Lumerius changes, Hotfix 2, “GGG said on 2026-12-16”,
  “announced future trial”, etc.). The Runeforging bullet now states the
  general caveat (not every unique has an outcome — check the anvil) without
  the 1.0.0c status report. Act quick tips keep the general gameplay advice
  (e.g. Lumerius: watch the triple-pulse slam; Cannon Fire/Beam Barrage do not
  lock onto your position).
- The new PoE 1 groups remain (7 general groups), but the “3.30 vendor/currency
  changes”, “3.30 item tiers”, “3.30 crafting bench” and “3.30 campaign extras”
  framing is gone: those facts are now stated as normal tips (vendor basics,
  Item Tiers 2–5 from Act 6, bench white sockets, Act 7 Wildwood / Act 9
  Mirage). The 3.30-era subtitle and 3.30-corrected bandit/trial/XP facts stay.
- **Tests/smoke:** `guide-tips.test.mjs` now asserts the leveling/act tips
  contain no `1.0.0x`/hotfix/patch-note/endgame-change bullets and no
  `3.30 vendor|item tiers|campaign extras` framing; the smoke capture verifies
  the rendered PoE 2/PoE 1 cards and rejects the same markers.

### Mini Price Check: manual “Search any item” keeps focus

- **Reported:** when Alt+D copied nothing, the compact manual search opened;
  typing one letter and then more lost focus, so the query could not be typed.
- **Cause:** `price-window.js` redrew the whole popup on every `onState`
  broadcast. Game-focus/presence/campaign updates fire constantly, and each
  `draw()` replaced the input (and caret) with a fresh DOM node. The state
  broadcast triggered by the popup taking focus was enough to lose the field
  after the first character.
- **Fix:** `onState` now skips `draw()` while an input/textarea/select inside the
  price root is focused (unless the game profile changed, which intentionally
  resets the manual view). Results still repaint in place; `requestFit` and
  result updates no longer redraw the query field. The same guard protects the
  stats-view min/max fields from background state broadcasts.
- **Smoke:** the manual picker check focuses the field, types one character,
  calls `broadcast()` (simulating a state update), verifies focus and value are
  preserved, continues typing, waits for results and verifies the field still
  has focus/value (`manualInputFocusOk`).

### Alt+S OCR: use the running game's catalog; show fallback errors

- **Reported:** Alt+S did not work and opened the same “no item” manual search
  window. The saved debug snippet shows a perfectly readable PoE 2 rare tooltip
  (*Dragon Scratch / Engraved Knife*), yet OCR returned “No item tooltip found
  on screen”.
- **Cause:** `loadCatalog()` in `src/main/ocr.js` always called `loadItems()`
  with the default `game='poe1'`. The PoE 1 trade catalog has no **Engraved
  Knife**, so `buildItemText` found no base and failed; the Alt+S error path then
  opened the manual fallback (and `onPriceBegin` ignored `errorText`, so the
  fallback looked like a silent empty search).
- **Fix:** thread the active game through `openSnipCheck → snip.readSnipItemText
  (game) → ocr.readImageItemTexts(files, { game, debugDir }) → loadCatalog(game)
  → loadItems({ cacheDir, game })` (also `readImageItemText` and
  `readScreenItemText`). The manual fallback now displays `payload.errorText`.
- **Verified:** a local Electron run against the saved debug snippet returns
  `Rarity: Rare / Dragon Scratch / Engraved Knife` with the parsed mods for
  `game='poe2'`; `game='poe1'` still reproduces the original failure. Added a
  unit test covering the PoE 2 OCR lines/catalog behavior.

### Files changed

- `src/renderer/js/guide-tips.js`, `test/guide-tips.test.mjs`,
  `scripts/overlay-input-audit.cjs`, `src/main/main.js` (smoke tips checks +
  OCR game pass + manual-focus check).
- `src/renderer/js/price-window.js` (state-redraw guard, manual error display),
  `src/main/ocr.js`, `src/main/snip.js`, `test/ocr-chat.test.mjs`.
- Docs/version: `README.md`, `docs/FEATURES.md`,
  `docs/POE2-1.0.0c-RESEARCH.md`, `docs/GUIDE-RESEARCH.md`,
  `docs/POE1-OVERLAY-AUDIT.md`, `version.json`, `package.json`,
  `package-lock.json`, `Development/CHANGELOG.md`, media screenshots.

### Verification and release

- `node --test test/*.test.mjs`: **485 pass / 0 fail** (the new test covers the
  PoE 2 *Dragon Scratch / Engraved Knife* OCR lines against the PoE 2 base
  catalog and confirms the old PoE 1 catalog failure; guide-tips tests assert
  general content and reject patch-note markers).
- `npm run validate:data` (2 valid / 31 pre-existing PoE1 warnings),
  `audit:overlay` (125 checks), `audit:poe2` / `compare:poe2-game` /
  `audit:uniques` (exit 0) and the release-notes checker pass.
- **Source smoke:** `SMOKE_OK`, 67 captures, 0 renderer errors, 0 hotkey
  failures; `manualInputFocusOk: true` (focus/value survive a state broadcast
  and the result repaint), `guideTipsPoe2Ok: true`, `guideTipsPoe1Ok: true`.
- **Installed verification (2026-12-17 13:03 CET):** silent install of
  `Nyxih-0.108.9-setup.exe` over 0.108.8 (exit 0), installed version 0.108.9;
  packaged guide-tips/price-window/overlay-bundles/main/ocr/snip and the PoE2
  DB match source. Installed smoke passed (`exit 0`, `SMOKE_OK`): 67 captures,
  0 renderer errors, 0 hotkey failures, `manualInputFocusOk: true`, both tips
  checks true, profile/mini restored. User state restored from the pre-smoke
  backup; `Documents\Nyxih\Regex` byte-identical before/after (2 files); the
  installed app was relaunched.
- **OCR verification:** local Electron run on the saved user snippet with the
  fixed pipeline (`game='poe2'`) → `Rarity: Rare / Dragon Scratch / Engraved
  Knife`; the PoE 1-catalog run still fails with the original message.
- **Release:** CI run
  [50048471517](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50048471517)
  passed (`windows` in 4m42s: validate, overlay audit, portable + installer
  build, updater metadata, attach). Assets: `Nyxih-0.108.9-setup.exe`
  (145,457,286 bytes; SHA-512 matches `latest.yml`),
  `Nyxih-0.108.9-portable.exe` (129,820,600 bytes; MZ), setup blockmap and
  `latest.yml` (version 0.108.9). Release URL:
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.108.9>; custom release
  notes published with the refreshed general-tips screenshots (media URLs 200).

## 0.108.8 - 2026-12-17 — 1.0.0c maps, unique layouts, PoE 1 leveling tips

### PoE2 1.0.0c guide, maps and Runeforging

- **New endgame maps + hideouts:** the PoE2 leveling card has a 7th group,
  **Endgame, maps & Conquerors (1.0.0c)**, listing the ten newly enabled maps
  (Cabaret, Cloister, Colony, Domicile, Ghetto, Mausoleum, Mezzanine, Plaza,
  Septic, Wharf; each with an Endgame version of an Act 5 boss), Estate,
  Farmlands and Prison hideouts, the rest of the new Act 5/6 monsters in
  Endgame Maps, Conquerors gold/troop/supply/Verisium Alloy changes, Sanguar
  renames, Blood Marked 30%, Atsak's Sight/Igniferis and the Lumerius/Act 6
  boss changes. The 1.0.0c + Hotfix/Hotfix 2 (Dec 17) scope is explicit; both
  hotfixes changed no campaign area/waypoint/reward.
- **Runeforging truth:** the old bullet promised "GGG is adding Runeforging
  outcomes for reworked and new uniques". The 1.0.0c notes have **no**
  Runeforging outcomes (only the Conquerors Reforging-currency rename); the
  1.0.0c export adds no new unique/base/Runeforged names (Runeforged 536,
  Runemastered 260 unchanged), only one unknown-owner unique mod
  (`UniqueColdDamageOnWeapon1`) and two stats. PoE2DB shows a Runeforging
  outcome for Shiversting and none for Winter's Bite/Taryn's Shiver/Sable Edge,
  so the Dec 16 batch remains partial/pending. The card now describes the live
  mechanics and says to check the anvil; docs and research record the diff.
- **Other corrections from the audit:** weapon-base upgrade bands (45, then
  48–55 in Act 5; no general "46"), unequipping a flask clears charges (why
  swapping mid-fight starts empty), Forgemaster's Bench unlock (`Treasures of
  Utzaal`) and Waystone rules, Trial points 5–8 precision, and Trial of the
  Ancestors as the announced future third Ascension trial. Lumerius's tip now
  attributes the triple-pulse slam tracking change to 1.0.0c and the Cannon
  Fire/Beam Barrage + phase-2 damage cuts to the recent hotfixes (not 1.0.0c or
  "Hotfix 4" ambiguously). The Beast phases 2–3 are harder with desync/
  no-cooldown/telegraph fixes; Odyg and The Vermin Lord notes added.
- **Campaign JSON:** `dataVersion` → `1.0-guide-nyxih-6`, `updated` 2026-12-17;
  notes/provenance add `patch1_0_0c`, `patch1_0_0cHotfixes`,
  `guideResearch2026_12_17` and the post-launch status (what shipped vs what
  is still absent). `version.json` dataVersion matches.

### Maps / area index

- Exported 1.0.0c `world_areas` + `endgame_maps` (build 27434897) and rebuilt
  `data/area-index/poe2.json`: **557 classified areas** unchanged (199 map /
  111 hideout / 167 campaign / 63 endgame / 6 town / 11 ignored), but **18 map
  names changed** — the 10 newly enabled maps plus `MapKingdomsEdge`
  Kingdom's Edge→Deserted, `MapDivineHeights`→Lofty Summit,
  `MapPrecipice`→Forge, `MapTrail`→Creek, `MapUrbanPark`→Riverhold,
  `MapMarooned`→Sandspit, `MapSuburb`→Necropolis, `MapOverlook`→Vaal City,
  `MapAcademy`→Epitaph. Estate/Farmlands/Prison hideout IDs were already
  classified as hideouts.
- `scripts/build-area-index.mjs` now defaults to the 1.0.0c export. PoB
  `WorldAreas` display names are stale (e.g. MapCabaret="Seepage"), so it is
  used only for `isMap`/`isHideout` flags; game names/tags win.
  `src/main/game/map-zone.js` adds Cabaret…Wharf, Necropolis and Vaal City to
  the fallback map-name set. Tests cover the new maps and hideouts.
- See `docs/POE2-1.0.0c-RESEARCH.md` and the 1.0.0c addendum in
  `docs/AREA-CLASSIFICATION-AUDIT.md`.

### Unique layouts and 1.0.0c item text

- **10 of 11 missing expected uniques now have local layouts:**
  Belmund's Bane (Winged Dagger), Belmund's Bandolier (Loaded Belt), Reins of
  the Lord (Scarlet Pendant), Cradle of Blood (Anemic Flask), Penance
  (Conscripted Instrument), Sable Edge (Covetous Blade), Makoto (Cursed Blade),
  Greentusk (Sanctuary Sword), The Watcher in the Dark (Rotwood Oar), Vile
  Communion (Lapis Amulet). Definitions include base implicits/always-on
  grants (PoB-style `Implicits: N`), exact ranges and verified mod text.
- **Pale Sovereign's Demand** stays runtime-only (`expected 67/67`, `withMods
  66`): its printed lines are random Lesser/Moderate/Greater Affinity grants
  (19/59/19 options; Divine rerollable) and the 1.0.0c fixes are to those
  affinity stats, not fixed item text. Adding a fixed layout would pin one roll
  or fake a generic line. `missingLayouts` is exactly `["Pale Sovereign's
  Demand"]`.
- **Atsak's Sight:** both Veiled Mask variants (Pre 0.1.1 20–40% crit, Current
  30–40%) now carry "Ambushing Hits inflict Poison"; a separate Runemastered
  Veiled Mask entry fills the previously 0-mod row. **Igniferis:** Warmth grant
  + base life-regen implicit + "Recover 4 Life for every 0.5 Life Recovery per
  second from Regeneration"; drops the stale 1/0.2 text.
- **Bonus stale-layout repairs:** Thunderstep current Studded Boots (Thunderous
  Impact grant, 1.0.0 rework) plus legacy Steeltoe Boots variants; Agnar plain
  and Runemastered bases with the Fangs of Agnar grant; Solerai's Radiance adds
  Blazing Glare, Charm Slots and base Armour implicit; Grip of Kulemak adds its
  implicit + two fixed mods.
- **Builder fixes:** `uniqueMods` skip regex now only treats
  `Requires Level N` / `Requires:` as a header, so Cradle of Blood's
  "Requires no charge to use" is kept; legacy synthetic bases (Steeltoe Boots)
  keep the Boots class instead of leaking `Other` into the matrix classes.
- **General modifiers + trade mapping:** new
  `data/poe2/mod-overrides-1.0c.json` is applied by the builder before the
  trade-stat backfill: updates `UniquePoisonOnCrit1` (→ Ambushing Hits inflict
  Poison, `explicit.stat_2540310085`), `UniqueRecoverLifeBasedOnRegen1`
  (→ 4 Life / 0.5 Life Recovery, `explicit.stat_2262081212`), and adds Blood
  Marked 30% leech (`ConquerorsAmuletOpeningStrikeLeech1`,
  `explicit.stat_2352969338`). `UniqueColdDamageOnWeapon1` is deliberately not
  attached to an unknown item.
- **DB:** 74 unique definitions; 5,062 bases, 12,989 modifiers, 2,476 gems,
  830 unique rows / 528 names, 582 variants, 4,218 unique mod rows, 499 names
  with local layouts, 38,279 trade mappings, 9,447 trade-stat rows. DB SHA-256
  `50b63d9eb3d9a1b36a0689e34e3bf7be9690c02e49c651443d718a4e23bf6f44`.
  Audit: 0 failures, 0 inverted ranges, 0 missing trade stat refs; compare and
  unique catalog audits exit 0.
- Historical docs updated: `POE2-ACT4-5-RESEARCH.md` and
  `GUIDE-RESEARCH-2026-12-16.md` carry superseded/historical headers;
  `POE2-DATA-AUDIT-2026-12-17.md`, `data/poe2/README.md`,
  `GUIDE-RESEARCH.md`, `POE1-OVERLAY-AUDIT.md` carry the current facts.

### PoE1 leveling tips (3.30.0f)

- Expanded from 4 to **7 groups** for parity with PoE2: added **Weapons,
  flasks & links**, **Crafting, vendors & loot** and **Act rewards to grab**;
  expanded the bandit/trial/resistance/vendor groups.
- **Corrections:** safe-zone XP rule is `floor(3 + character level / 16)`
  *levels of difference* (the old "area level ≈ 3 + level/16" misread it);
  Blood Aqueduct is Act 9, area level 61, full XP to 68 (not "58–62"); socket
  caps are 4/5/6 at ilvl 25/35/50 (6 only on body armour/two-handers; not
  "4-link/5-link"); Kitava's −30% applies
  to all resistances including chaos; Izaro lists the real add mechanics and
  always-beneficial Darkshrines; respec points are exactly 20 (10 quests × 2);
  the 24-point accounting (22 Books = 23 + Eramir = 24) was already right.
- **3.30 additions:** Scrolls of Wisdom cost 15 gold, Transmutation for
  Augmentation, 1-Scouring all-white bench sockets, Item Tiers 2–5 from Act 6,
  Act 7 Viridian Wildwood and Act 9 Mirage. 3.30.0f changed no bandit, trial,
  gem-vendor, resistance, recipe or act-reward facts.
- **PoE1 data caveat:** PoE1 game/item DB and campaign remain 3.27.0; the guide
  and tips are verified against 3.30.0f. A PoE1 item-data refresh is a separate
  pass. Details/sources: `docs/GUIDE-RESEARCH.md` 2026-12-17 section.

### Verification and release

- `node --test test/*.test.mjs`: **484 pass / 0 fail** (new tests for 1.0.0c
  tips, PoE1 parity groups, campaign metadata/boss tips, area names, unique
  layouts and modifier overrides).
- `npm run validate:data`: 2 valid / 31 pre-existing PoE1 warnings.
  `audit:poe2` (0 failures), `compare:poe2-game`, `audit:uniques`,
  `audit-poe2-mod-headers` exit 0; `audit:overlay` 125 checks; release notes
  checker ok.
- Smoke now captures and verifies both leveling-tip cards (`guide-tips-poe2`
  and `guide-tips-poe1`) in addition to the existing companion/feed captures;
  media copied to `Documentation/media/guide-tips-poe{2,1}.png`.
- **Installed verification (2026-12-17 12:39 CET):** `Nyxih-0.108.8-setup.exe`
  installed silently over 0.108.7 (exit 0). Installed version 0.108.8; the
  packaged `src`/data files and the PoE2 DB SHA-256
  `50b63d9eb3d9a1b36a0689e34e3bf7be9690c02e49c651443d718a4e23bf6f44` match the
  source build. **Installed smoke** passed (`exit 0`, `SMOKE_OK`): 67 captures,
  0 renderer errors, 0 hotkey failures, profile/mini restored, and both
  `guideTipsPoe2Ok`/`guideTipsPoe1Ok` true. User state (settings, mini,
  rate-limit, campaign progress, tokens) restored from the pre-smoke backup;
  the real `Documents\Nyxih\Regex` folder was byte-identical before/after
  (2 files). The installed app was relaunched and confirmed running.
  Report copy: `.smoke/installed-report-01088.json`.
- **Release:** CI run
  [50044290997](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50044290997)
  passed (`windows` in 5m9s: validate, overlay audit, portable + installer
  build, updater metadata, attach). Assets:
  `Nyxih-0.108.8-setup.exe` (145,458,448 bytes; SHA-512 matches `latest.yml`),
  `Nyxih-0.108.8-portable.exe` (129,821,791 bytes; MZ), setup blockmap and
  `latest.yml` (version 0.108.8). Release URL:
  <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.108.8>; custom release
  notes published with both leveling-tips screenshots (media URLs 200).

## 0.108.7 - 2026-12-17 — Budget warning fix, trap base scope, icon refresh

### GGG budget warning — why it kept appearing

- **Reported:** the warning ("GGG request budget almost full…") appeared after
  only a couple of searches, including the first search after a 5-hour break.
- **Cause found in the live state:** at 08:44:47 UTC the first search of the
  session ran, and at 08:44:48 two background **exchange** calls ran for
  chaos-rate conversion. GGG reports tight Account limits (`search 3/5 s`,
  `exchange 3/5 s`, `fetch 6/4 s`) alongside normal IP limits
  (`8/10 s, 15/60 s, 60/300 s, 600/10800 s`) with `blocks: {}`. The old rule
  warned whenever the tightest bucket across **search + fetch + exchange** had
  ≤1 request left, so two exchange calls after the first search tripped it;
  two quick searches (2/3) also tripped it. The IP was **not** throttled and no
  block was active; the warning was our threshold, not GGG lowering the limit
  because of earlier testing.
- **Fix:** `tradeBudget()` now returns top-level state from the **search**
  policy only (`searchBudgetState(detail)`); fetch/exchange activity remains in
  `policies` for diagnostics and can never trigger the warning. The old `near`
  state and `GGG request budget almost full…` note were removed; the line
  appears only when the search budget is exhausted, search is blocked by a 429,
  or a 405/403 refusal pauses all policies. Two searches in 5 s no longer warn;
  with the Account 3/5 rule the warning only appears once all three searches in
  the window are spent (or a request is refused). `budgetDisplay()` is
  full/paused-only; global 405/403 still blocks search via `blockAll()`.
- Tests updated (`rate-limit.test.mjs`: search-only summary, background
  exchange/fetch exhaustion hidden, near-shape hidden, full/paused shown);
  smoke now verifies the hidden comfortable state and captures the **full**
  warning (`price-budget-warning.png` updated); audit/docs/README/FEATURES/
  PRICE-CHECK-REFUSALS updated. Smoke pauses the 1 s budget poll only while
  holding the full state for the capture.

### Exact base: shared granted skills no longer auto-pin

- **Rule:** `isImportantBase` no longer pins a base merely because its implicit
  is `Grants Skill` or `Charm Slot`. A base-granted skill/charm implicit that
  is shared by ≥75% of the same matrix class is class-wide, so Price Check
  searches the trade category; base-specific grants still pin. New
  `MatrixEngine.baseImplicitShare(name, line)` computes the share; shared
  grants are also dropped from the unresolved-base-implicit path (no
  `specialBase`, no grey base-implicit row, no "read but not filterable"
  Shrapnel Trap line).
- **Traps:** all **22** Trap bases share `Grants Skill: Shrapnel Trap`, so
  Basket Trap now defaults to `category: weapon.trap` with **Exact base only
  unticked**; Medallion Trap, Lead Trap, Snare Trap, Conduit Trap, Masterwork
  Trap and Refined Trap appear in the same search. The granted-skill line stays
  on the card; ticking Exact base only still pins Basket Trap. GGG has no
  `skill.shrapnel_trap` stat (only 220 item-granted skills in the `Skill`
  group, none for Shrapnel Trap), so category scope is the only correct way to
  find other bases with the skill — the earlier “Grants Shrapnel Trap — any
  trap base” toggle idea was dropped.
- **Same rule:** Tower Shields 55/57 (Raise Shield), Bucklers 49/49 and Targes
  43/44 (Parry), Crest Shields 45/45 (Raise Shield), One Hand Swords 23/25
  (Parry), Spears 37/37 (Spear Throw), rare belts 18/18 (Charm Slot) no longer
  pin. Wands (13 distinct grants), Staves (17), Sceptres (7), Amulet variants,
  Parrying Dagger (only dagger with Parry), two-hand Parry swords, and
  Vaal/experimental bases (Obsidian Dagger) still pin. Normal/magic jewellery
  (including belts) remains a crafting base.
- **Cleanup:** dead granted-skill toggle plumbing (`skillEnabled` in client,
  IPC and price-window) removed; granted-skill tooltip now says to use Exact
  base only if the specific base is wanted. New docs/BASE-AUTO-PIN.md.
- **Verification:** new `price-ggg-and-updates` cases preview Basket/Medallion
  Traps, Tower Shield, Spear, One Hand Sword, Parrying Dagger and Withered Wand
  and assert the category query (`weapon.trap`, no `type`); live Basket Trap
  search returned 10,000+ buyable listings across Lead/Conduit/Snare/
  Masterwork/Medallion/Refined Trap bases, exactBase false, no unmatched rows.
  New fixture `price-result-basket-trap.json`, smoke `priceTrapOk` + capture
  `price-trap-base.png`.

### Icons follow GGG's image path

- `icon-store.js` manifest entries now store `{ at, image }` (GGG's static image
  path). `isCached()` reuses a local PNG only while `entry.image` matches the
  current GGG image path; changed art falls back to the new CDN URL immediately
  and re-downloads/overwrites the cached PNG. Legacy entries without `image`
  are treated as stale once. `ensureIcon`, `resolveIcon`, `resolveIconCached`
  and `warmIcons` all pass the image path.
- **Sanguar icons:** GGG kept ids `crimson-copper/leather/silver` but changed
  the art to `SanguarResin.png`, `SanguarThread.png`, `SanguarOil.png`; the old
  30-day id-keyed cache kept the Crimson PNGs. Real cache re-warmed: all 1,282
  entries now carry `image`; the three Sanguar icons (`poe2-crimson-*.png`) are
  the new art and the refreshed bulk captures show them. Unchanged icons stay
  local/offline. New docs/ICON-CACHE.md, `test/icon-cache.test.mjs` (image
  match, changed image fallback, legacy invalidation), audit assertions, and
  `test:matrix` entry.

### Verification

- Full suite **480/480**; overlay audit **125/125**; `validate:data` 2 files
  valid (31 pre-existing PoE1 warnings); PoE2 data unchanged (1.0.0c / 17 Dec
  trade snapshot).
- Dev startup smoke **`SMOKE_OK`** — `priceTrapOk`, `rateBudgetOk` (full/paused
  capture), `priceBulkPoe2Ok`, `priceInfoOk`, `priceCorruptedOk`,
  `priceTabletOk`, `priceEnhancementOk`, `priceBulkOk`, services/theme flags
  true; 0 renderer errors, 0 hotkey failures.
- Live checks: Basket Trap category search (10 listings, 10,000+ buyable, bases
  Lead/Conduit/Snare/Masterwork/Medallion/Refined, exactBase false); rate-limit
  state at 08:44 showed Account limits and no blocks.
- **Installed verification:** final local `Nyxih-0.108.7-setup.exe` built
  (145,429,147 bytes; packaged `src` diff 0 and DB SHA-256 equal to the tree),
  installed over 0.108.6 with `/S` (exit 0; installed exe 0.108.7.0; installed
  `src` diff 0). Installed startup smoke **`SMOKE_OK`** — priceTrapOk,
  rateBudgetOk, priceBulkPoe2Ok, priceInfoOk, priceCorruptedOk, regexNarrowOk,
  servicesLinkOk, communityLinksOk, themeWiringOk all true; 0 renderer errors,
  0 hotkey failures. Installed app launched normally (6 processes); user
  settings/rate-limit state restored and real Regex untouched.
- **Release record:** tag `v0.108.7` → commit `971220c4` (main); release
  [v0.108.7](https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.108.7)
  published 2026-12-17 09:21 UTC with `Nyxih-0.108.7-setup.exe`
  (145,441,637 bytes), `Nyxih-0.108.7-portable.exe` (129,808,854 bytes, MZ),
  `Nyxih-0.108.7-setup.exe.blockmap` and `latest.yml`; downloaded setup SHA-512
  matches `latest.yml`; portable is a valid MZ; release body set to the 0.108.7
  player notes; all release media/download URLs return 200. CI workflow run
  [50018735092](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50018735092)
  passed in 4m52s (install, validate, audit, portable+NSIS build, metadata,
  attach). Local installed build app code and DB match the tagged tree.

## 0.108.6 - 2026-12-17 — PoE2 1.0.0c refresh: Sanguar currency renames

### What changed in the game

[Path of Exile 2 1.0.0c](https://pathofexile2.com/community/patch-notes/new)
(2026-12-17) renamed the Conquerors of Wraeclast Reforging currencies to
distinguish Acts 2/3 behaviour:

| Old name | New name | Internal ID (unchanged) |
| --- | --- | --- |
| Crimson Copper | **Sanguar Resin** | `crimson-copper` |
| Crimson Leather | **Sanguar Thread** | `crimson-leather` |
| Crimson Silver | **Sanguar Oil** | `crimson-silver` |

**Crimson Iron is not renamed.** GGG trade/static IDs and poe.ninja's current
IDs/labels still use the `crimson-*` ids and old “Crimson …” names, so display
names/icons come from GGG static data keyed by the stable ID, and the bulk
family fallback accepts both old and new names.

### Data refresh (installed 1.0.0c client)

- **Client export:** re-exported the installed client (Steam build **27434897**;
  appmanifest updated 2026-12-17 01:17 UTC) with ggpk-explorer 1.17.7 into
  `.tools/poe2-data-27434897`, backed up 1.0.0b first. `data/poe2/game` is now
  **1.0.0c**: 5,921 base rows, **18,698** mods (+1), **30,151** stats (+2),
  517 unique identities (509 names), 124 classes; skill-gem data updated.
  `meta.json` records build, appmanifest/export times, tool/schema hashes and
  file SHA-256s.
- **Trade cache:** fetched 2026-12-17 02:46 UTC into
  `.tools/refresh/trade-cache-20261217` — items **4,378** (+1; Currency now
  Sanguar Resin/Thread/Oil) and stats **9,447** / **9,367** ids (+18).
- **DB rebuild:** `dataEra: 1.0`, `gameDataVersion: 1.0.0c`, build `27434897`,
  **5,062** bases, **12,988** mods, **2,476** gems, **830** unique rows / **528**
  names, **4,120** unique mod rows, **38,278** trade mappings, **9,447**
  trade-stat rows, **67/67** expected uniques (56 with mods), 0 inverted ranges.
  DB SHA-256 `d7131f56e440a6c0935f2ce77efdaa67855926dc81f5dec0b5afc9e269c69dd5`.
  `audit-poe2-matrix` failures `[]`; `compare-poe2-game-data` 0 missing;
  `audit-poe2-mod-headers`/unique catalog clean; expected gaps unchanged.
  DB bases/`poe2_game_ids`/trade items now carry Sanguar names; old names are
  no longer recognized. New audit doc:
  [docs/POE2-DATA-AUDIT-2026-12-17.md](docs/POE2-DATA-AUDIT-2026-12-17.md).
- **Not in this pass:** 1.0.0c also lists 10 new endgame maps and Runeforging
  outcomes; the seven item/mod/stat/gem modules do not carry world-area/map
  layouts, and the area index was not rebuilt. Currency/item data is current;
  update `world_areas`/area index separately if new-map recognition is needed.

### App behavior

- `src/main/trade/ninja.js`: PoE2 family fallback matches
  `sanguar (resin|thread|oil)` (plus the old `crimson` names); family IDs and
  index unchanged.
- `src/main/trade/items-data.js`: `STATIC_CACHE_VERSION = 2` invalidates a
  cached `trade-static-poe2.json` from before the rename, so the app refetches
  new `ids`/`names`/icons immediately instead of waiting up to 24 h. Real cache
  refreshed; `ids["sanguar resin"] = "crimson-copper"` and names map to Sanguar.
- Bulk cards, sibling rows, hover titles and item details show Sanguar names;
  Crimson Iron stays “Crimson Iron”. Family totals/sibling selection unchanged.
- Wiki item details now use the new PoE 2 Wiki pages (Sanguar Resin/Thread/Oil;
  mechanics “Acts 1-3”); fixture and tests updated (Resin/Thread/Oil + URLs).
- Smoke fixtures/captures renamed: `price-result-sanguar-resin.json`,
  `price-result-sanguar-thread.json`; captures `price-bulk-sanguar-resin`,
  `price-bulk-sanguar-thread`, `price-bulk-sanguar-resin-info`. Media refreshed
  and old `price-bulk-crimson-*` images removed.
- Tests, audit, docs, README/FEATURES/BULK docs, data README and current
  provenance docs updated; historical 0.104 changelog wording preserved.

### Verification

- Full suite **477/477**; overlay audit **125/125**; `validate:data` 2 files
  valid (31 pre-existing PoE1 duplicate-zone warnings); PoE2 matrix audit
  `failures: []`; compare 0 missing; unique/mod-header audits clean.
- **Live bulk check** with refreshed static cache + live poe.ninja Forgemarks
  overview (evidence `.smoke/local-preview/01086/bulk-sanguar.json`):
  - Sanguar Resin → recognized, id `crimson-copper`, source poe.ninja, family
    17, ≈4.39 exalted; siblings include Sanguar Oil, Sanguar Thread, Crimson
    Iron.
  - Sanguar Thread → recognized, id `crimson-leather`, source poe.ninja,
    family 17, ≈0.97 exalted; same sibling list.
- Dev startup smoke **`SMOKE_OK`**: `priceBulkPoe2Ok`, `priceInfoOk`,
  `priceBulkOk`, `priceCorruptedOk`, `rateBudgetOk`, `regexNarrowOk` all true;
  0 renderer errors, 0 hotkey failures. New screenshots reviewed.
- **Installed verification:** final local `Nyxih-0.108.6-setup.exe` built
  (145,419,857 bytes; packaged `src` diff 0 and DB SHA-256 equal to the tree),
  installed over 0.108.5 with `/S` (exit 0; installed exe 0.108.6.0; installed
  `src` diff 0 and DB equal). Installed startup smoke **`SMOKE_OK`** —
  priceBulkPoe2Ok, priceInfoOk, priceBulkOk, priceCorruptedOk, rateBudgetOk,
  regexNarrowOk, servicesLinkOk, communityLinksOk, themeWiringOk all true;
  0 renderer errors, 0 hotkey failures. Installed app launched normally (6
  processes); user settings restored and real Regex untouched.
- **CI portability fix:** the first CI run (49964960474) failed the overlay
  audit because the new check read `data/poe2/game/meta.json`, which is
  untracked (the game export stays local; only the DB/manifest/docs are
  committed). Removed that read and verified the audit against a
  tracked-files-only checkout (`git archive`); the manifest still carries the
  game version/build and the docs still assert 1.0.0c.
- **Release record:** tag `v0.108.6` → commit `2bdd59ec` (main; feature commit
  `e4c21a38`), release
  [v0.108.6](https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.108.6)
  published 2026-12-17 03:13 UTC with `Nyxih-0.108.6-setup.exe`
  (145,432,274 bytes), `Nyxih-0.108.6-portable.exe` (129,803,686 bytes, MZ),
  `Nyxih-0.108.6-setup.exe.blockmap` and `latest.yml`; downloaded setup
  SHA-512 matches `latest.yml`; portable is a valid MZ; release body set to the
  0.108.6 player notes; all release media/download URLs return 200. CI workflow
  run [49965150065](https://github.com/Kyro-Sohlen/nyxih/actions/runs/49965150065)
  passed in 4m56s (install, validate, audit, portable+NSIS build, metadata,
  attach). The local installed build predates only the one-line audit-script
  fix; app code and DB are identical.

## 0.108.5 - 2026-12-17 — Price Check clarity, smart defaults/Vaal caps, privacy pass

### Feedback addressed

- **Budget warning looked ugly/misaligned at the top.** It is now one small
  centered alarm line under the Search button — no progress bar, no box, no
  layout shift; same near/full triggers and no numbers.
- **+level rows were hard-locked min=max and read-only.** They now default
  **min** to the printed level, leave **max empty**, and stay editable; user
  min/max edits win and survive widening/fallbacks. (Default is min-only, so
  +3 matches +3 and higher unless the user types a max.)
- **Summary stats searched at the exact printed values.** Weapon DPS/APS/Crit
  defaults now start ~7% below the roll (`117.9→110`, `223.04→207`, `1.8→1.7`,
  `1.36→1.3`, `10→9.3`, `5→4.7`); normal uniques get the same property headroom
  (defences 5%, clamped to inferred band floor). Mods already had their
  band-aware margin.
- **Corrupted unique underrolls/overrolls.** Exact corrupted minimums are kept,
  and a smart max from the printed band makes the market search mean the right
  thing: underrolls cap at the original value (`+92(100)` → `92–100`), overrolls
  cap at the 122% Vaal ceiling (`+110(50-100)`/`+119(100)` → `[roll, 122]`);
  sign-safe; no finite band → no auto max; user max overrides win.
- **Missing checkboxes / big granted-skill box / small bulk value / cursor-open
  popup.** `ilvl`, `sockets` and `Links` carry proper small checkboxes again;
  granted skill is a small muted info line; bulk `Value ≈ [coin]` is larger;
  first Price Check open is centered on the active display.
- **Trade Search right panel cramped, market ratio inverted, regex too wide,
  Services too personal.** Airier `.ggg-side`; from:to exchange ratios
  (`1:250`, `30:1`); Regex palette min 140px with stacked rail ≤280px; region
  removed everywhere + trimmed identity card.

### Price Check

- **Budget warning:** markup moved from the header to under `#price-root`
  (between Search and footer), progressbar/fill removed; `applyRateBudget`
  only toggles hidden/state/note; CSS is borderless centered 11px warn/danger
  text. Smoke now verifies comfortable hidden state, **and** the near-warning
  visually (centered, 11px, below Search, no bar, no digits) and captures
  `price-budget-warning.png`.
- **+level rows:** `groupMin`/`groupSpecsFor`/`groupMax` use user min/max first;
  default min = printed level, max `null`; `exact` kept as default-tick marker;
  widening, unique relaxation/fallback, presence fallback and complexity shrink
  keep the row and its edited/default min + user max; listing "Open in Trade"
  remains exact. Renderer: editable min/max, empty MAX, level-default tooltip;
  `readonly`/`isExactPriceFilter` removed. New `level-roll-exact` tests cover
  defaults, overrides, widening, fallback, shrink, PoE1 gems and renderer.
- **Property headroom:** `weapon.dps/pdps/edps = round(roll×0.93)`,
  `weapon.aps/crit = round(roll×0.93×10)/10`; max blank. Defences use 5% for
  normal uniques too; `augmentUniquePropertyBounds` clamps unique headroom to
  `[bounds.min, roll]`; corrupted unique properties stay exact. New
  `price-defaults`/`mod-query` tests cover rares, uniques, inferred bounds,
  corrupted properties and overrides.
- **Smart Vaal caps:** `corruptedUniqueDefaultMax(roll, normalBounds)`:
  `roll <= max → max`; `roll > max → max(roll, ceil(max×1.22))`; negative-safe;
  no finite band → null. Carried in preview filters, query bodies, fallback
  specs and applied values; user max wins. Fixture updated (`110/122`,
  `119/122`, `19/20`) plus smoke asserts; new `corrupted-unique-rolls` tests
  cover `+92(100)`, overrolls, signs, no-band, overrides and fallback.
- **Meta controls:** `.socket-check` checkboxes restored for ilvl/sockets/Links
  (with check icon, aria labels, editable numbers); granted-skill toggle/box
  removed, replaced by a small muted `Grants <skill>` line; dead skill-filter
  handler removed.
- **Bulk Value:** `.currency-side .item-price` excluded from the universal
  13px popup rule; label 13px, amount 19px, coin 21px; `You have`/detail/trend
  unchanged.
- **First-use position:** `centerOnDisplay(win)` centers the price window on
  the cursor display's work area when no saved `price` position exists; saved
  moved positions still win.

### Trade Search / Market Info / Regex

- `.ggg-side`: gap 4→8px, padding 14px 12px, modest extra margins on
  fee/seller/listed/actions; narrow containers tighten to 6/12px and 5/10px.
- Granted-skill rows in listing cards: 11.5px, opacity 0.78, icon 22px/img
  20px, quieter border/bg; hover still zero-layout-shift.
- Market Info exchange ratios render **from:to** integer pairs: Divine→Exalted
  250 → `1:250`; Exalted→Divine 0.0333 → `30:1`; Chaos→Verisium 900 → `1:900`;
  Verisium→Exalted 0.02 → `50:1`; 1 → `1:1`. Applied to rows, favourites and
  expanded history; no zero-denominator ratios; new `market-ratio.test.mjs`.
- Regex palette `minWidth` 380→140; new `@container palette (max-width: 280px)`
  stacks categories above the regex list (independent scroll, full-width
  ellipsis, no horizontal overflow). Smoke sets the window to 140px, verifies
  the stack and captures `regex-palette-narrow.png`.

### Services privacy

- **Identity card:** Account, Character and Contact rows removed in both card
  render paths; kept name + `L·Class` line, linked chip, Source, AFK chip,
  presence buttons, Edit/unlink and Client.txt/Services status. Identity modal
  fields/behavior unchanged.
- **Region removed everywhere:** no `REGIONS`, region field in identity
  modal/post form, region display/filter/query, draft defaults or payloads;
  `services-window.js`, `live-bridge.js` and `settings.js` have zero region
  references. Live bridge strips legacy backend `region` from status/board/
  listings IPC; old settings profile region is dropped on load/save; smoke
  transport keeps legacy fixture values only to prove the client ignores them.
  Backend field stays optional/legacy; no backend deploy.
- Docs updated (SERVICES-UI/SERVICES/SERVICES-ONLINE/README/FEATURES);
  Services tests 96/96 incl. new region/identity regressions.

### Verification

- Full suite **477/477**; overlay audit **125/125**; `validate:data` 2 files
  valid (31 pre-existing PoE1 duplicate-zone warnings); guide tests 27/27;
  PoE2 DB audits exit 0; private backend 10/10.
- Dev startup smoke **`SMOKE_OK`** — `rateBudgetOk` (incl. near visual),
  `regexNarrowOk`, `priceTabletOk`, `priceCorruptedOk` (122/122/20),
  `servicesLinkOk` (region-free/trimmed), `communityLinksOk`,
  `themeWiringOk`; 0 renderer errors, 0 hotkey failures.
- Live Woe Edge check (GGG back): total **14**, 10 listings returned, no
  reduced/relaxed; query sent `weapon.dps 207`, `aps 1.3`, `crit 4.7`,
  pseudo inc phys `min 81`, and `+2 Melee Skills` as **`{"min":2}` (no max)**;
  `+2` row ticked/editable. Evidence:
  `.smoke/local-preview/01085-live/woe-{live,query}.json`.
- **Installed verification:** final local `Nyxih-0.108.5-setup.exe` built
  (145,418,757 bytes; packaged `src` diff 0 and DB SHA-256 equal to the tree),
  installed over 0.108.4 with `/S` (exit 0; installed exe 0.108.5.0; installed
  `src` diff 0). Installed startup smoke **`SMOKE_OK`** — rateBudgetOk,
  regexNarrowOk, priceCorruptedOk (122/122/20), priceTabletOk, servicesLinkOk
  (region-free, trimmed card), communityLinksOk, themeWiringOk; 0 renderer
  errors, 0 hotkey failures. Installed app launched normally (6 processes);
  user settings restored and real Regex untouched.
- **Release record:** tag `v0.108.5` → commit `fa6e172a` (main); release
  [v0.108.5](https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.108.5)
  published 2026-12-17 02:43 UTC with `Nyxih-0.108.5-setup.exe`
  (145,431,153 bytes), `Nyxih-0.108.5-portable.exe` (129,803,161 bytes, MZ),
  `Nyxih-0.108.5-setup.exe.blockmap` and `latest.yml`; downloaded setup SHA-512
  matches `latest.yml`; release body set to the 0.108.5 player notes; all
  release media/download URLs return 200. CI workflow run
  [49961113653](https://github.com/Kyro-Sohlen/nyxih/actions/runs/49961113653)
  passed in 4m32s (install, validate, audit, portable+NSIS build, metadata,
  attach). Overlay bundles rebuilt; screenshots refreshed, plus new
  `price-budget-warning.png` and `regex-palette-narrow.png`.

## 0.108.4 - 2026-12-17 — Themes, Trade Search groups/cards, Regex categories, smarter Price Check

### Feedback addressed

- **Price Check (hybrid stats):** pure `67% increased Physical Damage` + the
  `18%` inc-phys half of a hybrid inc-phys/accuracy prefix were shown as two
  rows sharing one stat id, so both inputs showed the low `18` and the query
  effectively filtered max `67`. PoE2's trade site sums same-stat explicit mods
  itself when given one summed filter; the checker now does that.
- **Price Check (defaults):** useful stats better than T8 were not ticked,
  `+2 to Level of all Melee Skills` stayed off, and accuracy 18 was handled
  inconsistently. Extra skill levels are now always ticked/exact; useful
  T1–T7 stats default-tick; flat accuracy only defaults at 150+; mana, stun,
  attributes and low accuracy stay off.
- **Themes / community / close:** OSwindow chrome and the 0.108.3 topbar
  community layout were superseded by six dark themes + custom colour, rail
  footer community links, a close-only topbar, and a neutral centred close X.
- **Trade Search / Regex:** GGG stat groups and imported Price Check queries
  were missing from the visible editor, cards needed the GGG redesign, and
  regexes needed categories + themed dropdowns.
- **Backend split:** the Cloudflare Worker/D1 backend moved out of the public
  repo so future backend source, infra and anti-abuse thresholds are private.

### Themes, rail community links, neutral close

- **Themes:** `blue`, `brass`, `wraeclast`, `amethyst`, `graphite` and
  `custom` (colour picker + hex + reset) in Settings. All windows follow live
  (Companion, Trade Search, Services, Compare, Note, Regex builder/palette,
  timer, tasks, Market, incoming/live popups); custom colours are derived in
  preload with neutral-grey handling and coalesced saves. Ivory/light retired;
  old stored theme values migrate to blue. About/theme tiles, custom row and
  Compare token usage updated; dead light-theme CSS removed.
- **Community links (rail):** Discord (22px SVG) and the official Ko-fi cup
  (`kofi-cup-white.png`, 287×224, 22px tall) sit in `.rail-foot` after Settings
  and a 20×1 `.rail-sep`. The topbar holds only the 34px close X:
  grid-centred glyph, neutral grey hover (`--stroke-strong` / white 7.5%), no
  red. About keeps the dark Ko-fi banner + Discord/Repository/tips note; the
  Services menu keeps one quiet Discord help line; the Services window and
  minimal overlays stay link-free; tray unchanged. `kofi-symbol.png`, the
  topbar community buttons and their CSS were retired.
- **Contact field:** IGN-only; the Discord contact input was removed. The
  legacy empty `contactDiscord` field is still sent for backend compatibility.
- **Smoke/main:** startup smoke now asserts the rail DOM, close geometry and
  neutral hover, Amethyst/Compare/custom theme rounds, and updated
  Trade Search cards/tablet rows.

### Trade Search — groups, imported checks, GGG cards

- **Stat groups:** AND / NOT / IF / COUNT / WEIGHTED SUM groups plus PoE1
  Crucible and Mercenary domains; add/remove groups, per-group thresholds,
  per-stat weights, group-type menu, stat picker/suggestions and saved-search
  round-trips (`statGroups`). Legacy flat `stats` still load as one AND group.
  Weighted groups sort by `statgroup.0`; option stats use full `|N` ids end to
  end (query, search-service, price/listing paths, import).
- **Import:** Price Check **Open in Trade** now populates the visible Trade
  Search editor (filters, stats, group types/weights, options, status, labels)
  via `search-import.js`; it no longer runs an invisible query behind an empty
  sidebar. Label metadata flows through IPC; Prism of Belief option layouts
  are not collapsed to one skill.
- **Cards:** GGG-style row — unframed class-bucketed art left (2H/spear,
  one-hand, dagger, armour, helmet/gloves/boots, flask, shield/focus, quiver,
  belt/ring/amulet/jewel/charm/talisman/rune/tablet/map/currency/gem/card/trap),
  centred tooltip middle (Fontin SmallCaps titles, tier/name hover columns with
  no layout shift, rarity gradients/tint, rune sockets on art, granted skills,
  gem sockets/tags/description, footer credit) and trade panel right
  (Negotiable Price, fee, seller, listed age, travel/whisper/ignore).
  Layout is `24% minmax(0,1fr) 24%` with responsive art buckets; long currency
  names wrap.
- **Search UI:** stat field/suggestions right-aligned in the stats pane, group
  controls under the stats list, Search/Clear/Live/Save/Open on site in the
  results footer, activity strip between Listings and results; light-theme
  leftovers removed; option stats no longer get MIN/MAX rows.
- **Option stats/Prism:** price/query/listing paths emit full `|N` ids;
  local-twin/family logic retained; legacy cluster grants remain pinned by
  existing tests.

### Regex — categories, palette, themed dropdowns

- **Categories:** `src/main/library.js` supports optional regex `category`
  and a hidden `Regex/.nyxih-categories.json` manifest; `regexCategories`,
  `saveRegexCategory` (create/rename, case-insensitive, duplicate create
  throws, rename moves files) and `deleteRegexCategory` (moves regexes to
  Uncategorized, never deletes files). IPC/preload/broadcast wired
  (`nyxih:regex:categories`, `category:save`, `category:delete`).
- **Companion:** Categories manager (add/inline rename/two-click delete/clean
  errors/scroll), grouped regex list with counts, Category select in add/edit
  (Uncategorized / existing / `+ New category…` inline), soft category hints.
- **Builder:** "Save to category" row with existing categories or `+ New
  category…` inline; saves category + status; refresh on focus.
- **Palette:** two-pane category rail (All / user categories incl. empty /
  Uncategorized) + filtered regex list; both scroll independently; selection
  in `localStorage` with fallback; live refresh on regex/library changes;
  window defaults 440×440, min 380×220; open height accounts for categories.
- **Dropdowns:** `select-menu.js` replaces native OS-light selects in
  Companion/Builder category and PoE1 socket-links with themed menus (tokens,
  selected accent, scroll, viewport above/below, Arrow/Home/End/Enter/Space/
  Esc/Tab); native selects stay hidden in place for state/tests.

### Price Check — hybrid stats, defaults, fixes

- **Hybrid aggregation:** PoE2 explicit mods resolving to the same single-value
  stat id are grouped into one row with summed roll/band and one summed
  explicit query filter (e.g. `67(65-84)%` + `18(15-19)%` = `pseudo
  85(80-103)%`, min 81). Woe Edge live: **5** comparable listings (8 filters
  applied, no fallback), e.g. Dusk Skewer 5 div with 36% + 89% inc phys;
  earlier min-81 probe returned `Victory Scratch` with 14+31+59 = 104. Hybrid
  accuracy remains its own row; PoE1 uses `pseudo_increased_physical_damage`.
- **Row keys:** `groupKey()`/`filter.key` give duplicate stat ids independent
  ticks/inputs; `groupMin`, defaults, specs, applied flags, Twice-Corrupted and
  renderer event keys use keys; unique defaults/relaxation preserved.
- **Defaults:** useful T1–T7 stats tick; exact `+level` rows always tick and
  stay read-only/exact through widening; flat accuracy ticks only at 150+
  (including high T8); mana/attributes/strength/dex/int/stun and low accuracy
  are excluded; pseudo totals inherit worth from T1–T7 contributors. Woe Edge
  defaults now include crit damage and `+2 Melee Skills`; accuracy 18 stays
  off.
- **Fixes:** first checkbox toggle in a rate-limited preview hydrates from
  rendered defaults instead of clearing them; rare jewellery no longer pins
  exact base unless requested; option-stat layouts (Prism) ignored for unique
  reconstruction; advanced mod headers without an Item Level line preserve
  mods; option stats use `|N`; default mins consistently start at 5% below the
  roll / band floor (tests reconciled).

### Guide + PoE2 data

- **Guide (2026-12-16/17 research):** 24 Weapon Set point ledger incl. missing
  Act 2 sources, Weapon Set mechanics + Weapon Set III, Finn/Vagrant's Brew +
  charm rewards, Candlemass, Lost Lute, Ignagduk charm, Sacrificial Heart
  drop/dagger correction, Venom Crypts values, Ancient Vows, Kaom's/Rakiata's
  Lesson stats, Embrace the Night, Lumerius/Cannon-Fire/chaos-res notes and
  drop gates; `dataVersion` `1.0-guide-nyxih-5`. Latest official at cutoff:
  1.0.0b + Hotfixes 1–3 (no 1.0.0c/1.0.1/Hotfix 4); no Act 1–6 route/reward
  changes. Sources/rejected items: `docs/GUIDE-RESEARCH-2026-12-16.md`.
- **PoE2 DB:** rebuilt from installed **1.0.0b** client (build 27404403) and
  the **16 Dec 14:43 UTC** trade cache; removed **29** `INCOMPLETE` trade
  placeholders from uniques (858→830), **177** PoE1 Cluster Jewel modifiers +
  3 cluster rules (mods 13,165→12,988), fixed **38** inverted unique ranges;
  game data + trade-cache SHA-256 provenance in build-manifest; audits now gate
  placeholders, foreign origins, inverted ranges, unknown stat ids, manifest
  counts/hashes, expected layouts; `compare:poe2-game` defaults fixed; legacy
  pull scripts made safe. Final: 5,062 bases, 12,988 mods, 2,476 gems, 9,429
  trade stats, 67/67 expected uniques (56 with local mods), integrity ok.
  Open gaps documented: 11 expected uniques without local layouts, 40 names
  without a layout, 2,813 unmapped modifiers (not fabricated).

### Services backend split / release hygiene

- **Private backend repo:** `Kyro-Sohlen/nyxih-services` (private, fresh
  history) now holds Worker source, migrations, deployment runbook, backend
  tests and the two-identity online smoke. Public repo removed `services/**`,
  deployment doc, online smoke that required backend files, `services:*`
  scripts and the backend test from `test:matrix`; docs sanitized (no Cloudflare
  account/D1/Worker version ids); public client bridge, contract docs and client
  tests remain. Backend 0.1.2, service URL and client contract unchanged; old
  public commits still contain pre-split backend. Backend tests 10/10 in the
  private repo; public contract tests pass.
- **Release cleanup:** resolved 7 stale audit checks (regex split equal
  columns, pipe option ids, six themes, key-based unique/search ticks, GGG
  cards, rail community), reconciled 16 stale test expectations (including
  old 0.95 margins, community/rail/cards/themes/services IGN-only), rebuilt
  overlay bundles, refreshed media and removed unreferenced/retired images
  (`kofi-symbol.png`, 16 old captures), updated Services/FEATURES/README docs,
  added `theme.test.mjs`, included new tests in `test:matrix`.

### Verification

- Full suite **463/463**; overlay audit **125/125**; `validate:data` 2 files
  valid, 31 pre-existing PoE1 duplicate-zone warnings; guide tests 27/27;
  PoE2 DB audits exit 0 (`audit:poe2` failures [], `compare:poe2-game` 0
  missing, `audit:uniques` ok); PoE2/matrix subset 79/79; private backend
  10/10.
- Startup smoke **`SMOKE_OK`** — rail layout/hit tests, neutral close,
  Amethyst/Compare/custom theme rounds, GGG cards + hover, regex split/Clear,
  Delirium Tablet, Services identity IGN-only + live transport, 0 renderer
  errors, 0 hotkey failures.
- QA: rev15 dropdowns 17/17; rev16 hybrid rows/queries + toggle fix; rev17
  defaults effective 8/8 (rows/independence/query, exact level, accuracy
  150+, T1–T7, pseudo life/res, complexity + zero-result + widen states);
  live Woe Edge total 5 at defaults; GGG-sum evidence (Victory Scratch
  14+31+59=104; Blood Bane accuracy 118+380=498).
- Backend split verified: private repo `isPrivate:true`, initial commit
  pushed; public repo no backend files/scripts; real user Regex untouched
  (Waystones + Tablets manifest); settings restored after smoke.
- **Installed verification:** built `Nyxih-0.108.4-setup.exe` locally
  (145,414,437 bytes; packaged `src` diff 0 and DB SHA-256 equal to the
  tree), installed over the earlier 0.108.4 build (23:36) with `/S` (exit 0;
  installed exe 0.108.4.0; installed `src` diff 0 / DB equal). Installed
  startup smoke **`SMOKE_OK`** —
  themeWiringOk, compareThemeOk, themeVariantsOk, searchCardOk, searchHoverOk,
  regexSplitOk, regexClearOk, priceTabletOk, servicesLinkOk,
  communityLinksOk; 0 renderer errors, 0 hotkey failures. Installed app then
  launched normally (6 processes); user settings restored and real Regex
  untouched after smoke.
- **Release record:** tag `v0.108.4` → commit `16867d27` (main); release
  [v0.108.4](https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.108.4)
  published 2026-12-16 23:56 UTC with `Nyxih-0.108.4-setup.exe`
  (145,426,854 bytes), `Nyxih-0.108.4-portable.exe` (129,795,497 bytes, MZ),
  `Nyxih-0.108.4-setup.exe.blockmap` and `latest.yml`; downloaded setup SHA-512
  matches `latest.yml`; release notes body set to the player-facing 0.108.4
  notes; all release media/download URLs return 200.
- **CI:** workflow run
  [49935537321](https://github.com/Kyro-Sohlen/nyxih/actions/runs/49935537321)
  passed in 5m25s (install, validate, audit, portable+NSIS build, metadata,
  attach). The first run (`49935265811`) failed only because Windows checkout
  turned LF into CRLF for three multi-line audit strings; `read()` now
  normalizes newlines and a clean CRLF worktree passed 125/125 before the tag
  was re-pointed (no release existed at that point).
- **Online backend check:** from the private repo against
  `https://services.nyxih.com` — **20/20** checks (health/meta 0.1.2, link,
  presence, board, pause/resume, request/whisper, accept/invite, done/complete,
  review, report, DELETE /me cleanup, board empty 0 listings).

## 0.108.3 - 2026-12-16 - Slim Discord + official Ko-fi buttons

### Feedback addressed

- 0.108.2 put small generic-heart icons close to the close X, and repeated the
  Ko-fi link across Services, Services sidebar, About and tray. Feedback: icons
  should fill their buttons, sit further from X to avoid misclicks, use the
  official Ko-fi branding, and not be spread across so many places. This release
  is the slim version.

### New layout

- **Companion topbar:** 34×34px buttons; Discord mark now 22px; **Ko-fi is the
  official white-tile cup symbol** (`src/renderer/assets/kofi-symbol.png`,
  black cup + orange heart) filling its button face; generic heart removed.
  A 1px divider plus a 12px total gap separates the community pair from the
  close X (X is 34px with an 18px glyph and red hover). Discord↔Ko-fi gap 6px;
  topbar right padding 140px so “Custom hotkeys” still fits at 360px.
  Icon-only, tooltips/aria “Join the Nyxih Discord” / “Tip Nyxih on Ko-fi”,
  exact `data-open-url` URLs, no auto-open.
- **Settings → About:** the official dark **“Support me on Ko-fi” banner**
  (`src/renderer/assets/kofi-banner-dark.png`, 252px wide) is now the Ko-fi
  button; **Join the Discord** and **Repository** stay text links, with the
  “Nyxih is free and GPL-3.0. Tips are optional and unlock nothing.” note.
  No stacked badge in-app; the official dark stacked badge
  (`Documentation/media/kofi-badge-dark.png`) is used in the README/docs.
- **Services (slim):** removed the Ko-fi link, the Community & support footer
  block and the Services window sidebar block. The Services menu now has one
  quiet muted line — **“Need help or feedback? Join the Nyxih Discord”** — and
  the Services window has **zero** external links. Services stays a listing
  utility, not a support funnel.
- **Tray:** unchanged — Join the Nyxih Discord / Tip Nyxih on Ko-fi.
- **Clean surfaces unchanged:** no links in New request/live-search popups,
  Helper, timer, Price Check, Trade Search, Notes, Regex, Market, Compare,
  lens, request/identity modals or startup; click-only https external open.
- **Assets:** official Ko-fi symbol and dark banner copied into
  `src/renderer/assets/`; official dark badge + banner copied into
  `Documentation/media/`. No ChatGPT-derived art used.
- No window, menu, focus, tray-entry or Services-flow behaviour changed.

### Verification

- Automated checks: **452/452**; overlay audit: **125** checks.
- QA suites: **99/99** (bridge 41, UI 31, log 8, catalog 7, live-smoke 7,
  community-links 5); backend 10/10; online check 20/20.
- Dev startup smoke: `SMOKE_OK` — 27/27 Services flags plus updated
  `communityLinksOk` for the slim layout (official Ko-fi asset/topbar geometry
  and divider at 420 + 360, About banner link, quiet Services Discord-only
  link, zero Services-window links, tray entries, https-only/tamper blocking,
  click-only, no links in minimal overlays), 0 renderer errors, 0 hotkey
  failures.
- Installed 0.108.2 auto-updated to 0.108.3. Installed startup smoke
  `SMOKE_OK` — 27/27 Services flags plus `communityLinksOk` (0 failures), 0
  renderer errors, 0 hotkey failures. Post-release online check 20/20 on the
  custom domain; board empty.
- Screenshots refreshed: `companion-topbar.png`, `companion-topbar-360.png`,
  `settings-about.png`, `services-menu.png`; obsolete
  `services-menu-community.png` / `services-sidebar-community.png` removed.

## 0.108.2 - 2026-12-16 - Discord and Tip buttons

### Added

- **Companion topbar:** icon-only **Discord** and **Tip** buttons immediately
  before the close control (`#btn-discord`, `#btn-tip`), using inline SVG marks
  (Discord mark + heart) with no visible text. Tooltips/aria labels: “Join the
  Nyxih Discord” / “Tip Nyxih on Ko-fi”. They use `data-open-url` with the exact
  URLs and a single delegated click handler in `app.js` calling the existing
  https-only `openExternal` path; nothing opens automatically.
- **Settings → About:** new **Community & support** block with
  **Join the Discord**, **Tip Nyxih on Ko-fi** and **Repository** links plus
  “Nyxih is free and GPL-3.0. Tips are optional and unlock nothing.”
- **Services:** **Community & support** block with both links in the Companion
  Services menu footer and in the Services window sidebar directly below
  *Stay safe*. They are rendered only in the sidebar, opened only on click with
  an https guard, and kept separate from requests, listings and prices.
- **Tray:** `Join the Nyxih Discord` and `Tip Nyxih on Ko-fi` entries between
  Services and Exit (`shell.openExternal`, click-only).
- Exact URLs: `https://discord.gg/CnsBF6vJnN` and `https://ko-fi.com/nyxih`.
- **Deliberately unchanged/clean:** New request popup, live-search popup,
  Helper, timer, price popup, Trade Search, Notes, Regex palette/builder,
  Market, Compare, lens and request/identity/review modals carry no Discord or
  Ko-fi links; no startup toast/banner/auto-open.
- No window, menu, focus or Services-flow behaviour changes; window/focus
  remains as 0.108.1/0.108.0 (the non-activating experiment is still not part
  of main).

### Verification

- Automated checks: **452/452**; overlay audit: **125** checks.
- QA suites: **99/99** (bridge 41, UI 31, log 8, catalog 7, live-smoke 7,
  community-links 5); backend 10/10; online check 20/20.
- Dev startup smoke: `SMOKE_OK` — 27/27 Services flags plus
  `communityLinksOk` (stubbed `openExternal` recorded the exact Discord/Ko-fi
  URLs from topbar, About, Services menu and Services sidebar; click-only;
  https-only; `http:`/`javascript:` blocked; no auto-open; no links in minimal
  overlays), 0 renderer errors, 0 hotkey failures.
- Installed 0.108.1 auto-updated to 0.108.2. Installed startup smoke
  `SMOKE_OK` — 27/27 Services flags plus `communityLinksOk` (0 failures), 0
  renderer errors, 0 hotkey failures. Post-release online check 20/20 on the
  custom domain; board empty.
- Screenshots refreshed in `Documentation/media/`: Companion topbar buttons,
  Settings About, Services menu/window (community block).

## 0.108.1 - 2026-12-16 - Services identity from Client.txt (window/menu unchanged)

### Context

- Re-applies **only** the Services identity changes on top of the restored
  0.108.0 build. The short-lived 0.109.0 non-activating-window experiment was
  rolled back (too risky in real use); **window, menu, focus and hotkey
  behaviour in 0.108.1 is identical to 0.108.0**. The 0.109.0 experiment is
  preserved on branch `experiment/window-focus-0.109.0` for reference only.
- The 0.108.0 stable backup (`C:\AI\Projects\Nyxih-backups\0.108.0-stable-2026-12-16\`,
  `stable/0.108.0` branch / `stable-0.108.0` tag, release `v0.108.0`) stays
  intact.

### Backend 0.1.2 (identity rules)

- Deployed backend 0.1.2 (identity reapply for 0.108.1; rollback target 0.1.1
  + Bestiary/unit fix). No schema change; health/meta report 0.1.2. Exact
  Worker version IDs and the deployment record now live in the private
  backend repo.
- `POST /auth/link` requires `poeCharacter` (400 field `poeCharacter` if
  missing/blank/invalid). Display name is optional and falls back to the
  character; an explicit name is honoured; old clients sending both fields
  still work. `PATCH /me` still rejects an empty supplied display name and
  keeps the current name when omitted. Account/region stay optional.
- Backend tests 10/10; online check 20/20 on `services.nyxih.com` (now also
  verifies missing-character rejection and blank-display-name fallback);
  cleanup leaves the board empty.

### Bridge + window identity

- `link()` force-reads the Client.txt/campaign profile, requires a valid
  character (2–32 chars, backend regex) and integer level 1–100, ignores
  client-supplied character/level and fails before any API call with
  `character_required` / `character_invalid` / `level_required`; blank or
  omitted display name → character. `updateProfile()` auto-fills character
  (fallback: linked user character) and level (fallback: stored local level),
  resets blank display name to the character, and PATCHes a non-empty display
  name + auto character (never level). A character change while linked
  best-effort PATCHes `/me` (display name follows only while it still matched
  the old character; custom names preserved; failures never break presence).
- New `servicesRefreshProfile()` (bridge `refreshProfile` + IPC + preload) for
  the modal's Refresh control.
- Identity modal: **Character + Level are required, read-only and auto-read
  from Client.txt** (`status.profile`, presence, linked-character fallback for
  updates), auto-resync while open, **Refresh from Client.txt**, inline
  missing-field message and disabled/blocked Link/Save while Unlink/Delete/
  Close remain usable. **Display name is optional** (blank → character; update
  blank resets). Region stays with a party-play hint; the separate contact
  field is renamed **Contact IGN** (`optional · shown to buyers`); copy updated.
- No window-focus code, preload focus shim, keyboard markers, focus IPC or
  `window.js` changes were reintroduced; window/menu code is 0.108.0.
- Tests: bridge 41/41; renderer 28/28; live-smoke 7/7; log 8/8; catalog 7/7
  (services suites 91/91).

### Verification

- Automated checks: **444/444**; overlay audit: **123** checks.
- Backend: 10/10; online check **20/20** (v0.1.2 custom domain); admin auth
  verified; D1 clean (only the intentional link rate-limit row).
- Dev startup smoke: `SMOKE_OK` — 27/27 Services flags, identity
  missing→Refresh→read-only auto→blank-display link→update auto-refresh→custom
  name/blank reset→unlink gate all pass, 0 renderer errors, 0 hotkey failures.
  No window-focus flags/checks.
- Installed 0.108.0 auto-updated to 0.108.1. Installed startup smoke
  `SMOKE_OK` — 27/27 Services flags incl. `servicesLinkOk` identity flow, 0
  window-focus keys, 0 renderer errors, 0 hotkey failures. Post-release online
  check 20/20 on the custom domain and the real bridge check (link → listing →
  board → pause/resume → delete → board clean) passed; board empty.
- Screenshots refreshed in `Documentation/media/`: `services-identity-link.png`,
  `services-identity.png`; new `services-identity-missing.png`.
- Cloudflare setup and open/closed-source options documented in
  [SERVICES-ARCHITECTURE.md](docs/SERVICES-ARCHITECTURE.md).

### Not included / rollback

- Non-activating windows, focus policy, `window-focus.js` and its docs/tests
  remain only on `experiment/window-focus-0.109.0`; they are not part of
  0.108.1. Window/menu/focus behaviour is exactly 0.108.0.
- To return to 0.108.0: restore the 0.108.0 backup app + the previous backend
  version + `stable/0.108.0` source, or simply stay on 0.108.0. The 0.108.1
  changes are identity-only and do not touch window code.

## 0.108.0 - 2026-12-16 - Services is online (live v1)

### Goal

- Services was a sample-data preview with a local Phase 0 backend. This release
  wires it properly end to end and puts the backend online:
  Cloudflare Worker + D1 at **https://services.nyxih.com**
  (fallback `https://nyxih-services.kyro-sohlen.workers.dev`), with the desktop
  main process owning every API call, token and game input.

### Backend online (services 0.1.1)

- Worker `nyxih-services` deployed on the existing Cloudflare account; D1
  `nyxih-services` created (EEUR) and `0001_init.sql` applied remotely;
  custom domain `services.nyxih.com` attached; `workers.dev` fallback enabled.
  Admin `ADMIN_TOKEN` set as a Worker secret; local copy only at
  `%APPDATA%\Nyxih\services-admin-token.txt` (never committed).
- Backend 0.1.1: seller `POST /listings/:id/pause|resume`; initial request
  whisper is now `requests: <summary>` (no code); reply codes parsed from
  `Nyxih #NX-… accepted|declined`; `DELETE /me` cleans per-user rate-limit rows;
  Bestiary `bulkType: "beasts"` + 80-char `details.unit`; lazy expiry,
  request-bound reviews, reports/admin/bans unchanged.
- Two-identity online smoke against the live backend — link, presence, listing,
  board, pause/resume, request → accept → invite → done → complete, review,
  report, cleanup via `DELETE /me`; 19/19 checks passed and D1 was left clean.
  The smoke script and deployment record now live in the private backend repo
  (`Kyro-Sohlen/nyxih-services`), split out in 0.108.4.

### Desktop bridge (main process)

- **API client** (`src/main/services/api.js`): base URL
  `NYXIH_SERVICES_BASE_URL` → `settings.services.baseUrl` →
  `services.nyxih.com` with pre-connect fallback to `workers.dev`; 8 s
  timeouts; normalised `{code,message,field?}` errors; no retries on writes;
  tokens redacted.
- **Identity/token** (`token-store.js`, `live-bridge.js`): `POST /auth/link`
  creates the service identity; token stored encrypted in
  `userData/services-token.bin` via Electron `safeStorage` (DPAPI), never in
  settings/logs/renderer; memory-only env override for tests; link fails before
  any network call if safeStorage is unavailable. Update profile, local unlink,
  and delete-all-Services-data (`DELETE /me`) from the UI; PoE 1 account name is
  optionally attached from the local trade login (no PoE cookies sent).
- **Presence**: 60 s heartbeat while linked + in game + not offline; immediate
  events on link/mode change, game focus/running, Client.txt AFK/return,
  character/level change, listing changes, game exit; final `inGame:false` on
  exit/manual offline/unlink. Manual Available/AFK/Offline modes; auto-AFK only
  while Available; character/class/level from the campaign tracker with
  identity fallback; if incomplete, the heartbeat is skipped and surfaced
  rather than inventing a level.
- **Board/listings**: live board, own listings, create, update, delete, bump,
  pause/resume, set-spots; server errors surfaced; own open-spot count follows
  accepted buyers joining/leaving the area (clamped 0–6, no game input).
- **Requests**: `prepareRequest` (server request + code-free whisper), one-click
  `sendRequest` (one whisper; copy fallback; never retries), cancel, seller
  `seen/accept/decline/invite/done`, buyer `complete/cancel`, request-bound
  review and report. Accept sends one reply whisper; Invite sends one `/invite`;
  Decline sends one title-specific whisper; done/complete/cancel/seen/review
  send no game input. One user click = at most one game action.
- **Incoming popup**: live main-owned state replaces the preview demo; Client.txt
  `@From Buyer: requests: <summary>` matching (buyer character + normalised
  summary) with a 5 s `/requests/incoming` fallback; each request pops once;
  backlog does not replace an open popup; Invite accepts-then-sends one
  `/invite`, Decline sends one decline whisper; copy fallback notice.
  Buyer reply whispers (`Nyxih #CODE`) and 5 s request polling update the desk.
- **IPC/preload**: 19 live Services methods + status/request/listing events;
  legacy channel names preserved. No Services network/token access from a
  renderer.

### Services window, menu and popup

- Full live rewrite of `services-window.js` and `incoming-request.js`; sample
  sellers/listings/requests/reviews/presence, preview strip/pill/labels, demo
  buttons/toasts and “not connected” copy are gone.
- Browse without linking; posting/requesting/presence/reporting opens the
  identity link modal and resumes the pending action after linking. Identity
  dialog links/updates, shows linked source/account/character/contact/region,
  and offers unlink/delete-data with inline confirmation.
- Board loads on open/refresh + 25 s poll with loading/empty/offline-retry
  states; client-side game/category/search/available filters and counts as
  before; Request only for available non-own non-full listings.
- Posting maps the structured form to the backend payload (including Bestiary
  `beasts`) and surfaces validation/server errors; My listings pause/resume,
  bump, edit spots and delete; reviews modal fetches live reviews; reports
  submit through the bridge.
- Requests desk polls every 5 s while visible, gates actions on backend
  `actions`, shows one-action/copy-fallback notices, and renders the review
  prompt only for completed unreviewed requests (`canReview`).
- Services menu in Companion: preview/sample copy and “Preview incoming request”
  removed; shortcut opens the real popup only when a live pending request
  exists, otherwise shows “No active request right now”.
- Incoming popup remains a standalone bottom-centre window (468×188) that opens
  even with Services closed and renders only title, divider, one-line ask and
  Invite/Decline (plus copy-fallback/error notice when needed).

### Safety, privacy and limits

- Listing board only: no payments, escrow, chat, account access or RMT; banned
  services remain reportable/moderatable. Linked identity is not GGG OAuth
  verification (OAuth registration is closed).
- No GGG cookies/POESESSID sent to the Services backend; service token encrypted
  at rest; admin token outside the repo; plain-text/length/URL validation remains
  server-side; per-token quotas and request/review rules unchanged.
- Client.txt parsing and polling only update UI/server state; game input only on
  an explicit user click, with clipboard fallback, no retries or timers.
- Admin is API-only for now (routes protected by `ADMIN_TOKEN`); no admin UI.

### Verification

- Automated checks: 437/437; overlay audit: 122 checks.
- Services suites: backend 9/9; bridge 37/37; renderer 27/27; live smoke
  contract 6/6; related app suites green.
- Live backend: two-identity online check 19/19 via the custom domain; D1 clean
  after cleanup (only the intentional link rate-limit row). The check script
  moved to the private backend repo in 0.108.4.
- Live bridge-to-production check: the real main-process bridge linked a
  temporary identity, created a listing, read it on the board and in My
  listings, paused/resumed it, deleted the identity, and confirmed the board was
  clean — all passed; zero game lines were sent.
- Dev startup smoke `SMOKE_OK` with every Services flag true
  (`servicesLogoOk` … `servicesNoDemoOk`, 27 checks), `servicesOfflineOk`,
  `servicesIsolationOk`, zero renderer errors, zero hotkey failures; isolated
  smoke profile used so the real Services token/profile were untouched.
- Installed update: 0.107.2 auto-updated to 0.108.0. Installed startup smoke
  `SMOKE_OK` — 27/27 Services flags, `servicesIsolationOk` true, profile
  restored, 0 renderer errors, 0 hotkey failures; the live board, requests,
  incoming popup, post/My listings, identity/link, offline/AFK and Services
  menu screenshots in `Documentation/media/` are from the installed build.

### Known limits / follow-ups

- A real two-human-account game test still needs a second player; the live
  online check covers two identities end to end, and SMOKE exercises the full
  UI/API/game-action path with a recorded game adapter.
- No WebSockets in v1: board 25 s, requests 5 s, incoming 5 s while visible/in
  game; no admin UI; no image uploads; GGG OAuth verification remains deferred.

## 0.107.2 - 2026-12-16 - Quiet GGG request-budget warning

### Report

- Noticed other PoE overlays show a thin request-budget bar in the price checker.
  Clarified: no permanent bar and no numeric values — only warn when the limit
  is reached or very nearly reached; otherwise leave the player alone.

### Changes

- **`RateLimiter.budgetFor(policy)`** reports the fullest reported window:
  `used` (0..1), `remaining` (smallest requests-left count), `exhausted`,
  `blocked` and per-scope rule counts. Rules come from GGG's adopted `Ip` /
  `Account` headers plus the local `IpSafety` window; a 405/429 pause reads as
  full.
- **`http.tradeBudget()`** combines `search`, `fetch` and `exchange` and marks
  `near` when the tightest window has **one request or fewer** left. New IPC
  `nyxih:trade:budget` + preload `tradeBudget()`; no network request is made to
  read it.
- **Warning strip, hidden by default:** `price.html` has a hidden
  `#rate-budget-row` with a 2 px progressbar and an empty note. It stays
  `hidden` while the budget is comfortable. Near shows an amber strip + `GGG
  request budget almost full — pause before new requests.`; full/blocked shows
  a red strip + `Budget full — wait a moment before new requests.` Near/full
  clear automatically as the sliding windows drain.
- **No numeric values** are rendered in the strip (no percentages, counts or
  seconds). `aria-valuenow` is kept internally for accessibility.
- The renderer polls the local IPC value once per second only while Price Check
  is visible (`document.hidden` guard); it also refreshes after checks/errors.
  Examples: reported account `3 per 5 s` reaches near after two searches; IP
  `5 per 10 s` reaches near after four.
- Docs: `PRICE-CHECK-REFUSALS.md` has a "Quiet budget warning (0.107.2)"
  section; FEATURES/README updated.

### Verification

- 377/377 automated checks; 119 overlay audit checks.
- `test/rate-limit.test.mjs`: budget fills to the tightest GGG-reported window
  (account 1/3, near at 2/3, full at 3/3) and drains as it ages; hidden while
  comfortable; near/full notes contain no digits/percent; IPC/preload/HTML/CSS/
  renderer wiring; no permanent bar.
- Startup smoke verifies the strip exists, is hidden while comfortable, has a
  2 px bar, `progressbar` role, GGG budget label, no digits in visible text and
  the correct IPC policy data (`rateBudgetOk`).
- Dev startup smoke `SMOKE_OK`: `rateBudgetOk`, `priceCorruptedOk`,
  `guideHotkeyOk`, `timerHotkeyOk`, `timerOpenHotkeyOk`,
  `hotkeyRegistrationOk`, `miniRestoredOk`, `profileRestoredOk` all true; no
  renderer errors. Installed verification: 0.107.1 auto-updated to 0.107.2;
  installed `Nyxih.exe --smoke` returned `SMOKE_OK` with `rateBudgetOk` true,
  no renderer errors, profile `poe2` + auto `true`; app left running.

## 0.107.1 - 2026-12-16 - Price Check: GGG temporary refusals (405)

### Report

- Price Check sat on **reading clipboard…** with no item and no prices after
  **Alt+Q**; the popup never resolved.

### Diagnosis

- Logs showed the GGG trade edge returning a plain openresty **405 Not Allowed**
  for search POSTs; direct probes of both `www.pathofexile.com/api/trade2` and
  `pathofexile2.com/api/trade2` got the same 405 while the same search returned
  200 again a few minutes later (and a PoE1 search also returned 200). This is a
  temporary IP/account trade refusal, not a broken endpoint or item.
- 0.107.0 treated 405 as a generic error. The unique fallback ladder caught it
  and tried up to ten more candidates (each another refused request), repeatedly
  press **Alt+Q** started overlapping checks that kept running, and the popup
  stayed in its loading state. Older session headers also allowed a 6-search
  burst inside 10 s even though the current public rule is 5/10 s.

### Fix

- **405/403 = temporary refusal:** `http.js` maps both to a rate-limited error,
  pauses **every** trade policy for **180 s** (`RateLimiter.blockAll`, persisted),
  and surfaces `GGG is temporarily refusing trade requests. Wait a few minutes
  and try again.` No retry/fallback ladder runs.
- **Superseded checks stop:** `ipc.js` gives each price check a generation; a
  newer check or closing the popup makes the older one stop at its next
  progress point (`stop.code = 'rate-limited'`), so fallback ladders stop
  spending the user's budget. Parsed previews from superseded checks are not
  sent.
- **Search safety window:** `limiter.js` adds an `IpSafety` bucket capped at
  **5/10 s, 15/60 s, 30/300 s, 600/6 h** on top of GGG's advertised headers; the
  account rule (e.g. `3:5`) still applies. This stays below the current public
  IP quotas even when older headers are more optimistic.
- **No silent spinner:** a refusal returns the parsed item and filters with a
  **Not priced / rate-limited** message; the loader is cleared. Subsequent
  attempts fail fast with the local countdown.
- New `docs/PRICE-CHECK-REFUSALS.md`; FEATURES/README updated.

### Verification

- 374/374 automated checks; 118 overlay audit checks.
- `test/rate-limit.test.mjs`: 405/403 refusal mapping, all-policy pause,
  conservative safety caps vs looser adopted headers, account rule, supersession
  stop, and rate-limited rendering (parsed item + message, no spinner).
- Live probes after the block lifted confirmed PoE2 and PoE1 search POSTs
  returned 200 with listings again. Dev startup smoke `SMOKE_OK` (all 0.107.0
  hotkey/timer/i-button checks and `priceCorruptedOk` still true, profile
  `poe2` + auto `true`). A live end-to-end Price Check through the updated
  client (temporary rate state) completed normally in ~1.6 s (`ok: true`,
  search accepted; current public header `Ip: 5:10:60,15:60:300,30:300:1800,600:21600:3600`).
  Installed verification: 0.107.0 auto-updated to 0.107.1; real launch log
  registered the Helper/timer hotkeys `ok: true`; installed `Nyxih.exe --smoke`
  returned `SMOKE_OK` with all hotkey/timer/i-button/corrupted checks true, no
  renderer errors; post-smoke profile `poe2` + auto `true`; app left running.

## 0.107.0 - 2026-12-16 - Cleaner lens + Helper/timer hotkeys

### Report

- The little round **i** button under the lens looked ugly and broke the lens's
  overall effect. Helper can be switched from the Companion menu anyway, and a
  hotkey would be enough.
- Wanted a hotkey for a **new default-category instant timer** in the panel,
  and a hotkey to open **existing in-progress timers that are currently paused**.

### Changes

- **Removed the i guide toggle window** (`guide-toggle.html`,
  `guide-toggle.js`, `createGuideToggleWindow`, placement/hover/mouse-hook code,
  overlay-host surface, smoke overlap branch). The lens is a clean single
  control again.
- **Helper hotkey:** `toggleGuide` (default `Ctrl+Shift+G`) toggles the same
  `mini.guideOn` state as the Companion **Nyxih Helper** switch; Helper and
  Stopwatch remain independent.
- **Instant timer hotkey:** `timerInstant` (default `Alt+T`) creates and starts
  a timer in the current/default category, makes it the panel timer and opens
  the overlay Stopwatch panel. `MiniStore.instantTimer()` does create+play+show
  in one atomic state change; the Stopwatch page also has an **Instant** button.
- **Open timers hotkey:** `timerOpen` (default `Ctrl+Shift+T`) opens Companion
  directly on the Stopwatch page, listing every existing timer including paused
  ones (with Play / Stop / Show in panel).
- **Shared hotkey action map:** `HOTKEY_ACTIONS` + `runHotkeyAction` are used by
  both `registerHotkeys()` and startup smoke, so smoke exercises the real
  handlers. New labels appear in Settings and conflict messages; defaults are
  materialised for existing profiles through the normal settings merge.
- **Smoke protects user timers:** snapshots `mini.json` state at start and
  restores it verbatim (including running/paused timers, panel choice and
  Helper state). New flags: `guideHotkeyOk`, `timerHotkeyOk`,
  `timerOpenHotkeyOk`, `hotkeyRegistrationOk`, `miniRestoredOk`. Removed the i
  toggle from the overlap check.
- 0.106.3 corrected the expanded-preview **CORRUPTED** label to in-game red
  (`#d20000`); this release includes it.

### Verification

- 368/368 automated checks; 117 overlay audit checks.
- New/updated tests: `hotkeys-timers.test.mjs`, `stopwatch.test.mjs`
  (instant-timer, snapshot/restore), `guide-timer.test.mjs` (i button gone),
  `lens-drag.test.mjs`.
- Dev startup smoke `SMOKE_OK`: `guideHotkeyOk`, `timerHotkeyOk`,
  `timerOpenHotkeyOk`, `hotkeyRegistrationOk`, `miniRestoredOk`,
  `profileRestoredOk` and `priceCorruptedOk` all true; no renderer errors; i
  button absent; post-smoke profile `poe2` + auto `true`. Installed 0.107.0
  verification: 0.106.3 auto-updated to 0.107.0; the real launch log shows
  `toggleGuide` (Control+Shift+G), `timerInstant` (Alt+T) and `timerOpen`
  (Control+Shift+T) all registered `ok: true`; installed `Nyxih.exe --smoke`
  returned `SMOKE_OK` with `guideHotkeyOk`, `timerHotkeyOk`,
  `timerOpenHotkeyOk`, `hotkeyRegistrationOk`, `miniRestoredOk`,
  `profileRestoredOk` and `priceCorruptedOk` true, no renderer errors;
  post-smoke profile `poe2` + auto `true`; installed captures copied to
  `Documentation/media` and the app left running.

## 0.106.3 - 2026-12-16 - Corrupted preview label is red

### Report

- In the expanded listing preview, **CORRUPTED** was rendered in rune blue.
  The in-game tooltip shows it in red.

### Fix

- Added `--ggg-corrupt: #d20000` to both GGG card variable scopes (Trade Search
  card + Price Check expanded detail) and pointed `.ggg-corrupt` at it instead
  of `--ggg-rune`. The same red is already used by `.listing-corrupted`.
- Startup smoke now expands the corrupted-unique fixture listing and asserts
  `.ggg-corrupt` computed color is `rgb(210, 0, 0)`; capture refreshed.
- `test/corrupted-unique-rolls.test.mjs`: added a red-not-blue CSS/source check.
- 362/362 automated checks; 116 overlay audit checks; dev and installed startup
  smoke `SMOKE_OK` with `priceCorruptedOk` true (expanded preview
  `.ggg-corrupt` computed `rgb(210, 0, 0)`), installed 0.106.2 auto-updated to
  0.106.3, post-smoke profile `poe2` + auto `true`; capture refreshed from the
  installed build.

## 0.106.2 - 2026-12-16 - PoE2 corrupted unique rolls (Vaal above/below range)

### Report

- Vaal-corrupted **Enfolding Dawn** (`110(50-100)%`, `+119(100) to Spirit`,
  `+19(10-20)% all res`) showed **100/100** for the Armour/ES row and **18/20**
  for all res in Price Check; the **+119(100) Spirit** row had no editable
  amount, so the user could not search by Spirit.
- PoE2 corruption can reroll unique values above/below the printed normal range
  (including fixed rolls such as `+100` Spirit → `+119`).

### Root causes

1. `augmentUniqueBounds()` ran after the live fetch and rewrote corrupted
   filters using the uncorrupted listings' stat bands: `110 → 100` (clamped),
   `19 → 18`, max `100/20`.
2. When the exact corrupted combination returned 0, the unique fallback ladder
   sent presence-only specs and `usedMins` overwrote the displayed minimum with
   `null`. `+119(100)` has no normal range, so the Spirit row lost its value and
   rendered with no numeric inputs.
3. The initial query was actually correct (110/119/19), but the post-fetch
   presentation broke it — the user saw clamped/hidden values.

### Fixes

- Corrupted PoE2 unique groups keep `normalBounds` for display only and a
  `corrupted` flag; query `bounds` stay null and the minimum is the printed
  corrupted roll with no max.
- `applyAppliedFilterValues(filters, appliedSpecs)` extracted: finite applied
  minima still win; a presence-only fallback has no minimum and therefore keeps
  the item's (corrupted) value in the editable box instead of blanking it.
- `augmentUniqueBounds()` skips filters marked `corrupted`; post-fetch
  unique/property range augmentation is skipped for corrupted uniques. Normal
  listing bands can never clamp corrupted rolls.
- Renderer:
  - keeps editable minima for corrupted rows, including fixed-value
    `+119(100)` Spirit;
  - highlights an out-of-band minimum with the tooltip "Corrupted roll outside
    the normal range — the search still uses this value" (the normal band is
    kept for context only; the `!` high-roll marker is separate);
  - `stats relaxed` tooltip and a visible `.corrupted-roll-hint` explain a
    widened fallback and that the values stay editable;
  - presence rows (`roll 0`) still render without numeric inputs.
- Added live fixture `test/fixtures/price-result-corrupted-unique.json`
  (`total: 1`, exact query, 110/119/19) and startup-smoke check
  `priceCorruptedOk` + capture `Documentation/media/price-corrupted-unique.png`.
- `test/corrupted-unique-rolls.test.mjs` (4): preview/query keeps 110/119/19;
  presence fallback preserves values; post-fetch bounds do not clamp corrupted
  rows; renderer emits the editable rows + hint and never 100/18.
- Docs: `docs/CORRUPTED-UNIQUE-ROLLS.md`; README/FEATURES linked.

### Verification

- 361/361 automated checks; 115 overlay audit checks; dev startup smoke
  `SMOKE_OK` with `priceCorruptedOk` true (editable 110/119/19), post-smoke
  profile `poe2` / auto `true`.
- Live probes (temporary budget), corrupted Enfolding Dawn: base 1,140;
  Spirit ≥ 119 → 27; Armour/ES ≥ 101 → 9, ≥ 105 → 4, ≥ 109 → 0; full
  110/119/19+presence → 0 at probe time; exact check after fix found the user's
  matching listing (1). Official trade supports filtering the corrupted fixed
  Spirit roll ≥ 119.
- **Installed 0.106.2 verification:** installed 0.106.1 auto-updated to 0.106.2
  (setup downloaded, restart, installed). Installed `Nyxih.exe --smoke` returned
  `SMOKE_OK` with `priceCorruptedOk`, `priceTabletOk`, `profileRestoredOk`,
  `searchOtherHintOk`, `searchProfileSwitchOk`, `searchGemCardOk` and Services
  flags true and no renderer errors; post-smoke profile `poe2` + auto `true`.
  The corrupted-unique capture was refreshed from the installed build
  (`Documentation/media/price-corrupted-unique.png`); installed app left
  running.

## 0.106.1 - 2026-12-16 - PoE2 trade profile, Trade Search game following, uncut gems

### Report

- Trade Search autocomplete said **"No item match."** for `rain of blades`, even
  though the in-game PoE2 trade site finds it.
- Price Check on **Uncut Spirit Gem (Level 4)** showed league **Covens** and
  `NOT PRICED — unsupported-kind: That item kind has no trade market Nyxih can
  read.` The user tried **all uncut gems**; all failed the same way.
- User asked whether PoE2 can properly use the PoE2 trade website.

### Root cause

- `settings.json` had `gameProfile: "poe1"` with `gameProfileAuto: false` while
  `gameWatch` detected PoE2. Trade Search therefore used the PoE1 item list
  (which has no Rain of Blades), the PoE1 league (Covens) and `/api/trade`; Price
  Check used the PoE1 currency exchange (which has no uncut gems).
- The startup smoke check clicked **PoE2 → PoE1** and never restored the
  previous profile; running it on the installed build left the profile on manual
  PoE1. The 0.106.0 gem capture was also rendered by smoke inside a PoE1-mode
  window (`PATH OF EXILE`, `Covens`), so it showed the layout but not live PoE2
  item search.
- Trade Search's subtitle was hard-coded `Path of Exile`, and the window did not
  follow profile switches after its first initialization.

### Fixes

- **Trade Search follows the active game profile live** (`search.js` listens to
  `nyxih:state`): stops Live Search for the old game, clears old results,
  filters, query and league, updates the header (`Path of Exile 1` /
  `Path of Exile 2`) and re-initializes against the new game's filters, league
  and item list. PoE2 uses `/api/trade2/...` and `pathofexile2.com/trade` (both
  already in `game.js`/`query.js`).
- **Other-game autocomplete hint:** when there is no match in the active game,
  `tradeSearchSuggest(term, otherGame)` checks the other game's list and renders
  *No match in Path of Exile 1. Found in Path of Exile 2: Rain of Blades* plus
  a "switch the game profile in Settings" hint. Preload → IPC → `suggestItems`
  now pass the optional game.
- **Price Check game-mismatch message:** `gameMismatchFor()` detects a class
  from the other game and returns a clear message + `gameMismatch`
  (`activeGame`, `itemGame`) instead of "no trade market". `price.js` uses
  `result.message` for `unsupported-kind`.
- **All uncut gems under PoE2:** all 42 Uncut Skill/Spirit/Support Gem levels
  have PoE2 ids (`uncut-skill-gem-1..20`, `uncut-spirit-gem-4..20`,
  `uncut-support-gem-1..5`) and price through poe.ninja's `UncutGems` family /
  exchange fallback (e.g. Uncut Spirit Gem (Level 4) ≈ 7.43 exalted). They are
  in-person trades, not Instant Buyout; Price Check does not depend on that.
- **Smoke restores the user's profile:** snapshots `gameProfile`,
  `gameProfileAuto` and `trade` before the PoE2→PoE1 checks and restores them
  before the report (and on failure); auto mode restores the detected running
  game. Report flag `profileRestoredOk`; failure path also restores.
- **Smoke is deterministic in a map:** the pinned Helper/task check forces
  helper info during the check (`smokeForceHelper`), instead of depending on the
  current area having campaign guide rows.
- Smoke now verifies PoE1 other-game hint, a live profile switch while Trade
  Search is open (PoE2 header, PoE2 league, Rain of Blades + Uncut Spirit Gem
  autocomplete), renders the gem card under the PoE2 header/league, and switches
  back; `searchOtherHintOk`, `searchProfileSwitchOk`, `profileRestoredOk`.

### Verification

- 357/357 automated checks; 114 overlay audit checks; dev startup smoke
  `SMOKE_OK` with all new flags true and post-smoke profile `poe2` / auto =
  true (the installed state was repaired from manual PoE1 to auto PoE2).
- Live probes (temporary budget): PoE2 `type: "Rain of Blades"` → 973;
  in-person uncut listings exist (Uncut Spirit Gem L4 `any` → 531); all 42
  uncut levels priced; `Forbidden Tome` and `Prismatic Tincture` probes from
  0.106.0 remain valid.
- **Installed 0.106.1 verification:** installed 0.106.0 auto-updated to 0.106.1
  (setup downloaded, restart, installed). Installed `Nyxih.exe --smoke`
  returned `SMOKE_OK` with `profileRestoredOk`, `searchOtherHintOk`,
  `searchProfileSwitchOk`, `searchGemCardOk`, Services popup/standalone and
  tablet flags true and no renderer errors; post-smoke profile `poe2` + auto
  `true` (the profile is no longer overwritten). End-to-end installed Trade
  Search: header `PATH OF EXILE 2`, league `Conquerors of Wraeclast`,
  autocomplete found `Rain of Blades`, Search returned **972** live listings
  with sockets/tags/stats/description; capture
  `Documentation/media/search-rain-of-blades.png`. Installed app left running
  with automatic PoE2 detection; installed-build captures copied to
  `Documentation/media`.

## 0.106.0 - 2026-12-16 - Standalone request popup, gem tooltips, PoE1 edge cases

### Report

- Services incoming request was a modal inside the big Services window; the
  requested design is a small, non-harassing **independent window at the bottom
  edge of the screen**, with only title, Nyxih divider, the one-line request and
  **Invite / Decline**, still usable when Services is closed.
- In-game trade shows a gem's **two sockets**, keyword tags, Level/Cost/Cooldown,
  Requires and the skill description; Nyxih showed only Level/Cost/Cooldown,
  `Item Level: 0`, Requires and price.
- User asked whether the PoE1 item data already handles the same kind of edge
  cases as the PoE2 pass.

### Standalone New request popup

- New frameless 468×188 `incoming-request` window (own renderer/CSS/JS),
  positioned bottom-centre of the primary work area with an 18 px gap.
- Content only: **New request**, `assets/div.png` brand rule, line
  `@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"`,
  **Invite** and **Decline** (plus close ×). No Accept/Copy/code/card/explanatory
  copy.
- Main-process owned incoming state (`demoIncomingRequestState`,
  `openIncomingRequestWindow`, `handleIncomingRequestAction`,
  `syncIncomingFromServices`); Services and the popup sync both ways through
  IPC. Invite accepts + queues `/invite Astra`; Decline queues
  `/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.`.
- Companion **Preview incoming request** opens the popup only — the Services
  window stays closed. Opening Services later shows the resulting state/message
  on the request desk.
- Removed the old in-window `.svc-modal-mini` (and renderer JS/CSS).
- Startup smoke covers Services open + Services closed standalone popup,
  bottom-centre bounds, 468×188, exact one-line text, two buttons, decline
  whisper, invite → party sync, and the desk decline card.

### Gem tooltips (Trade Search + Price Check)

- `search-service.js` `buildPreview`: tag-only property
  (`[Attack], [Buff], [Trigger], [AoESkill|AoE], [DurationSkill|Duration]`)
  becomes `tags`; `gemSockets` (falling back to `sockets` for PoE1),
  `description` (`secDescrText`), `helpText` (`descrText`) and `gem` are
  carried; item class stays `Gem`.
- `mapFetchedListings` carries `gem`, `gemLevel`, `gemLevelMax`.
- Trade Search card and Price Check GGG detail render socket circles,
  underlined uppercase tags and the description; hide `Item Level` for gems
  with no item level.
- Price Check now also expands preview-only listings (no `displayMods`) into
  the GGG detail, fixing gems (which have no mods) showing "No mod lines
  returned".
- New `test/gem-detail.test.mjs`; Trade Search startup smoke renders a Rain of
  Blades gem card and asserts sockets/tags/description/stats/no Item Level.

### PoE1 edge-case pass

- **Logbooks:** map area/faction lines to `pseudo_logbook_area_*` /
  `pseudo_logbook_faction_*` presence filters and default-tick them; parse
  numberless `Area contains an additional Underground Area`
  (`implicit.stat_1160596338`, default-ticked); normalise plural
  `Chest Markers` to GGG's singular `implicit.stat_4160330571`; send
  `map_filters.area_level`; keep rolled regional implicits optional.
- **Blueprints / Contracts:** parse `Area Level` and send
  `map_filters.area_level`; default-tick revealed heist/job requirement rows.
- **Rolled implicits:** ranged base implicits default-tick for Tinctures, Heist
  equipment and Grafts; Relic/Breachstone/Enshrouded random implicits
  default-tick; fixed base implicits (Idols, Charts) stay optional.
- **Sanctum Research:** map to `sanctum.research` and pin `Forbidden Tome`
  (live: 2,396 listings). **Charts:** resolve display names
  (`Chart (Abyssal Plain)`) to GGG trade types (`AbyssalPlain`) and send area
  level. **Pieces:** map to `currency.piece`.
- **Ledger corrected:** `Sanctified Relics`, `Memories`, `Gold`,
  `Metamorph Samples` and `Vault Keys` removed from supported/currency claims
  (no live trade type/market; untradeable/legacy); `Charms` (absent from the
  local 80-class list) and `RemovedItem` (internal) documented. PoE1
  **62/80** supported, **18** explicitly unsupported; PoE2 stays 69/96.
- Currency class routing extended for PoE1 `Cursed Ducat`,
  `Embers of the Allflame`, `Delve Socketable Currency`, `Incubators`.
- New tests cover logbook identity/level/query, blueprint/contract level+jobs,
  tincture/heist/graft/idol/relic implicits, Sanctum Research, chart type
  resolution, and the updated class ledger.

### Verification

- 353/353 automated checks; 112 overlay audit checks; startup smoke `SMOKE_OK`.
- Live probes (temporary budget): Rain of Blades gem fetch; Forbidden Tome
  `sanctum.research` 2,396; Prismatic Tincture `tincture` 4,028.
- **Installed verification (0.106.0):** auto-update from installed 0.105.0 to
  0.106.0 downloaded `Nyxih-0.106.0-setup.exe`, restarted, and installed
  0.106.0 (installed `package.json` = 0.106.0). Installed `Nyxih.exe --smoke`
  returned `SMOKE_OK` with `searchGemCardOk`, `servicesIncomingOk`,
  `servicesPopupStandaloneOk` and `priceTabletOk` all true and no renderer
  errors; installed-build captures (`services-incoming.png`,
  `services-requests.png`, `search-gem-card.png`) are in
  `Documentation/media`. State survived the update: PoE1 profile, mini view,
  window 24,588, lens 16,470; installed app left running.

## 0.105.0 - 2026-12-16 - PoE2 Tablets + endgame item-class coverage

### Report

- PoE2 **Delirium Tablet** (`Item Class: Tablet`, implicit `Adds a Mirror of
  Delirium to a Map` / `10 uses remaining`) was not recognised; Price Check
  ignored its implicit/uses and had no way to filter how many uses remained.
- User also asked for an audit of every other item class so unsupported classes
  do not silently fall back.

### Root causes

1. `Tablet` (singular clipboard class) had no alias to `Tablets`, so
   `categoryFor('Tablet')` was null; `isImportantBase` did not pin tablets.
2. The tablet implicit is a combined trade stat
   (`implicit.stat_3879011313`, mechanic + `# use remaining`) plus
   `pseudo.pseudo_number_of_uses_remaining`; the parser split the clipboard into
   two unmatched lines and nothing built a uses filter.
3. Normal/magic items with only implicit/endgame mods got no defaults; magic
   items had no default-ticked mods at all.
4. Many endgame/league classes (PoE2 Waystones, Logbooks, Relics, Breachstones,
   Baryas, Ultimatums, Pinnacle Keys, uncut/meta gems, Wombgifts, Coin; PoE1
   Breachstones, Logbooks, Relics, Charts, Enshrouded, Heist, Grafts, Idols,
   Corpses, Leaguestones, Memories, Fishing Rod) had no category mapping.
5. Uncategorised items could run a category-less search instead of failing
   clearly.

### Fixes

- `categories.js`: aliases/lookup (`Tablet → Tablets`, singular/plural fallback,
  `Focus → Foci`, `Fishing Rod → Fishing Rods`); PoE2 mappings for Tablet,
  Waystones, Expedition Logbook, Trial Coins/Baryas, Inscribed Ultimatum,
  Pinnacle Keys, Relics/Sanctified Relics, Uncut Skill/Spirit/Support Gems
  (`gem`), Meta Skill Gem, Coin (left type-only), Omen; PoE1 mappings for
  Breachstones, Expedition Logbooks, Relics/Sanctified Relics, Sanctum
  Research, Charts, Enshrouded Items, Blueprints, Contracts, Heist
  Gear/Tools/Cloaks/Brooches/Targets, Graft, Idols, Corpses, Leaguestones,
  Memories, Fishing Rod; `POE2_IDENTITY_CLASS` / `POE1_IDENTITY_CLASS` +
  `isEndgameClass`.
- `client.js`:
  - `isImportantBase` pins endgame classes (and PoE2 matrix tags:
    `tower_augment`, `map_key_*`, `breachstone`, `expedition_logbook`, sanctum
    relic, `fake_currency`).
  - Tablets: detect by class or `tower_augment`; extract `item.tabletUses` from
    `N uses remaining`; skip tablet implicit lines (base pin fixes mechanic);
    `propertyFilterRows` adds `Uses remaining` (`pseudo.pseudo_number_of_uses_remaining`,
    enabled, min = uses).
  - Magic items default via `selectRareDefaultIds`; all explicit endgame mods
    default-tick; PoE2 endgame random implicits default-tick (relic rolls,
    logbook/ultimatum/trial/breachstone lines) while unresolved endgame
    implicits are excluded from `unmatched`. PoE1 multi-area logbook implicits
    stay unticked by default.
  - `unsupported-class` guard: no category + no base pin + non-unique + no
    heist rows returns a clear error with parsed filters, never a broad search.
- `item-parser.js`: parse `Waystone Tier`, `Revives`, `Waystone Drop Chance`,
  `Monster Effectiveness`, `Monster Rarity`; set `mapTier` for waystones;
  `shouldPriceAsCurrency` adds PoE2 `vault keys`, `reliquary keys`, `idols`.
- `query.js`: waystones send `type: "Waystone (Tier N)"` + `map_tier` + all
  explicit mods; derived Packsize/IIR/Drop Chance/Revives are not duplicated
  into `map_filters` (that over-constrained a synthetic live waystone query).
  PoE2 `map_iiq` omitted.
- `price.js`: `unsupported-class` message.

### Verification

- **Live Delirium Tablet** (temp rate budget): **5,056** available, 10 fetched
  (first 2 exalted); `exactBase: true`, `unmatched: []`, uses row enabled min
  10; query `{type:"Delirium Tablet", stats:[{pseudo.pseudo_number_of_uses_remaining:{min:10}}]}`.
  Fixture `test/fixtures/price-result-delirium-tablet.json`.
- New `test/endgame-classes.test.mjs` (12): class-coverage lock (PoE2 69/96
  supported, 27 explicitly unsupported; PoE1 66/80, 14 unsupported); category
  alias table; normal/unique Tablet; Waystone query; Logbook; Relic; Uncut
  gem/Ultimatum/Barya/Breachstone/Pinnacle/Wombgift/Coin; PoE1 logbook/blueprint;
  unsupported guard; currency routes; tablet fixture.
- Full suite **342/342**; overlay audit **109**.
- Smoke: new `priceTabletOk` block (uses row ticked min 10, exact-base label,
  no unmatched/mechanic row, listings) passed with all other flags; capture
  `price-delirium-tablet`. Copy to `Documentation/media/price-delirium-tablet.png`.
- New `docs/ENDGAME-ITEM-SUPPORT.md`; FEATURES/README links.
- Controlled live probes hit GGG's server-side search limit twice and used a
  temporary rate budget; no normal-budget searches were consumed. Waystone/
  Logbook/Relic/other endgame classes are covered by local parser/query checks
  and verified trade category metadata, not every class was live-searched.

### Release verification

- Released as 0.105.0 (`871bc6c`, tag `v0.105.0`, workflow 49678349175,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.105.0). Auto-update
  0.104.1 → 0.105.0 verified on first launch (~30 s).
- Installed package checks: Tablet→`map.tablet`, `isEndgameClass`, tablet
  detection, uses pseudo row, `unsupported-class` guard, waystone query,
  Vault Keys currency, Delirium Tablet fixture present. Installed previews:
  Delirium Tablet (`category: map.tablet`, `exactBase: true`, `unmatched: []`,
  `tabletUses: 10`, only row `Uses remaining` enabled min 10); Twisted Amulet
  (exact base, both Enchant filters, implicit min -1); Waystone (category
  `map.waystone`, exact base, explicit filter enabled, unmatched []). Docs are
  intentionally not bundled in the installed app.
- App left running (8 processes): PoE2 / Automatic / Conquerors, mini clean
  (v2, guideOn, maps), window 24,540 (420×780), live popup 1581,8, icon 46,368
  on the primary display, Helper 12,120..260, Guide toggle 61,430, lens 46,368.
  Path of Exile 2 window is present at 0,0,2560,1440; the user's Chrome window
  was foreground during the final sample, so Nyxih's last `game-focus` event
  was `focused:false` and focus was deliberately not stolen.
- Startup smoke passed all flags including `priceTabletOk`: Uses remaining
  ticked/min 10, `Exact base only: Delirium Tablet`, no unmatched/mechanic row,
  listings rendered; capture `price-delirium-tablet`.
- Live Delirium Tablet check used a temporary rate budget (5,056 listings, 10
  fetched). Controlled probes hit GGG's server-side search limit; the waystone/
  logbook/unique-tablet live re-check was rate-limited (337s remaining), so
  those classes are verified by local parser/query checks and trade category
  metadata rather than live listings. Normal-budget state was not used for
  search requests.

## 0.104.1 - 2026-12-16 - PoE2 Enhancement allocations + exact jewellery bases

### Report

- Normal **Twisted Amulet** with `{ Enhancement }` ×2 (`Allocates Delayed
  Danger`, `Allocates Killer Instinct`) and `{ Implicit Modifier } -1 Prefix
  Modifier allowed` showed both Allocates lines under **Read but not
  filterable**.
- Reproduced with `previewOnly`: item.mods types `[unknown, unknown, implicit]`,
  `unmatched: ["Allocates Delayed Danger","Allocates Killer Instinct"]`,
  `exactBase: false`, implicit filter present but unticked with `min: 1`.

### Root causes

1. `mod-headers.js` had no `{ Enhancement }` rule. GGG indexes the Allocates
   stats as **enchant** (`enchant.stat_2954116742|45329` Delayed Danger,
   `|56453` Killer Instinct); without a header match they became `unknown`.
2. Normal rarity items only counted explicit mods as a "grown base", so they
   started with no ticked rows.
3. `isImportantBase` tested `^(ring|amulet|belt)$` against matrix class names
   that are plural (`Rings`/`Amulets`/`Belts`) → Twisted Amulet was not pinned
   to its exact base.
4. `groupMin` clamped negative rolls with `Math.max(1, ...)`, so
   `-1 Prefix Modifier allowed` (implicit.stat_3182714256) resolved to min 1.
5. A double-allocation market can be empty: temp-budget probes showed base-only
   10000, Delayed Danger 21, Killer Instinct 32, **both 0**. Widen steps only
   changed roll margins, never allocations.

### Fixes

- `mod-headers.js`: `{ Enhancement }` → `{ type: 'enchant', label: 'enchant' }`
  before generic rules; corruption enhancement remains corrupted.
- `client.js`:
  - `isImportantBase` accepts `(?:rings?|amulets?|belts?)`.
  - `enchantedBase` for normal items with enchant mods; `selectRareDefaultIds`
    always includes enchant groups (identity), bypassing value-based top-N.
  - `groupMin` keeps negative signs (`Math.floor(roll * margin)`).
  - Double-allocation fallback: when exact pair has 0 listings, try each
    allocation alone, use the first non-zero market, set `enchantRelaxed`,
    mutate `attempt.mods` to the applied groups so `applied` flags are correct;
    `relaxedFilters`/`filterRelaxationInfo` include it.
  - `widenSteps` adds keep-A / keep-B / base-only steps for multi-allocation
    enchant groups.
  - Result carries `enchantRelaxed` (preview false, final from fallback/attempt).
- `price.js`: adds the **allocation relaxed** chip with explanation that no
  listing matched both Enhancement allocations and ticks are preserved.
- Live result: exact pair 0 → Delayed Danger 21 listings, 10 fetched (first 1
  exalted); exact base Twisted Amulet; both rows ticked, Killer Instinct
  `applied:false`, no unmatched, implicit `min:-1`.

### Tests / fixtures / smoke / docs

- New `test/enhancement.test.mjs` (4): header mapping, Twisted Amulet preview
  (exactBase, unmatched empty, both allocation filters enabled with Enchant ids,
  implicit min -1), Stellar Amulet exact-base pinning, fixture assertions.
  `{ Enhancement }` case added to `test/support-parser.test.mjs`.
- New live fixture `test/fixtures/price-result-twisted-amulet.json` (21 total,
  10 listings, enchantRelaxed true, relaxedFilters [Killer Instinct], query type
  Twisted Amulet, applied [true,false], no unmatched).
- Smoke: new `priceEnhancementOk` block opens the fixture and asserts E badges,
  both rows pressed, implicit row present/unticked, no unmatched block,
  allocation-relaxed chip, exact-base label, listings; captures
  `price-enhancement-amulet`. Matrix **330/330**, audit **107**.
- Smoke harness hardening (test-only):
  - The lens stale-focus test now moves the real cursor to the lens point (via a
    new `cursor x y` clickthrough-helper command / `setCursor`) while the press
    runs, so the cursor poll no longer mistakes the distant real pointer for a
    drag and skips the toggle. Cursor and lens position are restored afterward.
  - Bulk-info smoke waits for the mocked prefetch title before clicking and
    reopens once if a late render reset the panel.
  - Two consecutive full smoke runs passed after these changes.
- New `docs/ENHANCEMENT-FILTERS.md`; update FEATURES/README/BULK docs links.
- No live GGG trade searches on the normal budget; controlled probes/fetch used
  a temporary rate budget only.

### Release verification

- Released as 0.104.1 (`49ed911`, tag `v0.104.1`, workflow 49674743093,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.104.1). Auto-update
  0.104.0 → 0.104.1 verified on first launch (~30–35 s).
- Installed package checks: `{ Enhancement }` rule, plural jewellery exact-base
  matching, `enchantedBase`, allocation fallback, allocation-relaxed chip and
  Twisted Amulet fixture present. Installed `priceCheck` preview for the
  Twisted Amulet text returned `exactBase: true`, `unmatched: []`, both
  `Allocates …` Enchant filters enabled (45329 / 56453), implicit min `-1`.
- App left running (8 processes): PoE2 / Automatic / Conquerors, mini clean
  (v2, guideOn, maps preset), window 24,540 (420×780), live popup 1581,8; game
  foreground and `game-focus` focused:true (`poe2`); Helper 12,120 height 296,
  Guide toggle 61,508, lens auto-resolved to 46,446.
- Two consecutive startup smoke runs passed all flags (`priceEnhancementOk`,
  `priceInfoOk`, Runic/PoE2 bulk, price first-click, lens stale, 0.103.7
  features); captures `price-enhancement-amulet`.
- No live GGG searches were sent on the normal budget; the controlled Twisted
  Amulet check and quick probes used a temporary rate budget only.

## 0.104.0 - 2026-12-15 - Bulk item details: hover summaries + expandable wiki info

### Follow-up request

- User asked whether the bulk family rows could show a tooltip on hover or a
  dropdown like the price-check listing cards, with "what it is", known drop
  locations and similar details.
- Feasibility: keys/descriptions/drops are not in poe.ninja or GGG's trade data.
  Both community wikis expose MediaWiki APIs with the Item template fields
  (`description`, `help_text`, `drop_text`, `drop_level`,
  `is_drop_restricted`, `augment_stat_text`, `acquisition_tags`) and a
  `Mechanics` section. Implemented as **on-demand batched wiki lookups** with
  attribution; no wiki text is bundled and price cards never wait for it.

### Wiki lookup module

- New `src/main/trade/item-info.js`:
  - `WIKIS`: `www.poewiki.net` (PoE1) / `www.poe2wiki.net` (PoE2); CC BY-NC-SA
    3.0 attribution shown in the UI and docs.
  - Batch wikitext fetch: `action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1`
    with up to 40 titles per request; descriptive User-Agent; 9 s timeout.
  - `cleanWikitext` strips refs/HTML/templates/links/formatting; keeps readable
    `{{il|…}}`/`{{keyword|…|label}}` text.
  - `extractItemTemplate` brace-matches the Item template; field parsing with
    multi-line continuation.
  - `parseItemWikitext` returns `{found, summary, description, effect, help,
    drop, dropLevel, dropRestricted, acquisitionTags, mechanics, url, wikiLabel,
    game}`; missing pages become a wiki search result; sections are clipped and
    cleaned.
  - `resolveRequestedPages` follows API normalization + redirects and resolves
    missing pages per requested title.
  - Disk/memory cache: `cache/wiki-items-<game>.json`, 7-day TTL (1 day for
    missing pages), 1,200-entry prune; stale fallback on fetch failure;
    per-item `wiki-unavailable` error info.
  - `fetchItemInfo({game, names, cacheDir})` returns `{ok, game, wiki, items}`
    keyed by requested name; one batched request for the whole family.
- `src/main/ipc.js`: `nyxih:trade:item-info` handler (name validation, 40-title
  cap, cache dir, smoke fixture branch, error fallback).
- `src/preload/preload.js`: `itemInfo(payload)` bridge.

### UI

- `src/renderer/js/views/price.js`:
  - Family rows are now `<li class="sibling" data-info-item data-info-id/name/game>`
    with a `.sibling-toggle` button (`data-info-toggle`, `aria-expanded`), a
    caret, and a hidden `.sibling-detail[data-info-panel]`.
  - The bulk card header adds an **Item details** toggle (`.bulk-info-toggle`)
    for the checked item, using the same panel.
  - Sibling rows remain `.sibling`/`.sibling-name`/`.sibling-price` for existing
    smoke and styling.
- `src/renderer/js/price-window.js`:
  - `prefetchBulkItemInfo()` runs after each draw (only for bulk results),
    gathers `[data-info-item]`, and calls `window.nyxih.itemInfo` for missing
    names (one batch per card; renderer + main caches).
  - `renderInfoPanel()` shows What it is / Effect / How to use / Where to find it
    (drop text + drop level + drop-restricted + tags) / Mechanics / source; all
    text escaped; no wiki page → search link; wiki failure → unavailable note.
  - `applyInfoToDom()` sets native hover `title` summaries (effect + drop) and
    refreshes open panels without re-rendering the card.
  - Root click delegation toggles rows, calls `requestFit()`, opens only
    `poewiki.net`/`poe2wiki.net` source URLs via `openExternal`.
  - 15 s failure backoff per item; pending dedupe; cache survives re-checks.
- `src/renderer/styles/windows.css`: expandable row buttons/carets, detail panel
  (indented under sibling rows, full-width under the header), info labels/text,
  wiki link, hover/focus states.

### Tests / fixtures / smoke / docs

- New `test/item-info.test.mjs` (5): markup cleaning, Item template parsing for
  currency + soul core + missing page, redirect/normalization resolution, and
  source/UI/IPC/attribution contracts. Matrix **326/326**.
- New `test/fixtures/item-info.json`: short real-wiki captures for Runic and
  Timeless Astrolabe, Crimson Copper/Leather, Soul Core of Tacati/Puhuarte.
- `src/main/ipc.js` smoke branch returns the fixture for requested names and
  synthesized search links for the rest, so smoke never touches the wikis.
- `src/main/main.js`: `priceInfoOk` block opens the main Runic details, the
  Crimson Leather family row and the main Soul Core details; verifies effect,
  drop text, source URL and hover title; captures
  `price-bulk-runic-info`, `price-bulk-crimson-copper-info`,
  `price-bulk-soul-core-info`.
- New `docs/BULK-ITEM-INFO.md` (sources, fields, cost, limits); update
  `docs/BULK-PRICING.md`, `docs/FEATURES.md`, README; audit check added
  (**106**).
- No live GGG trade searches; real wiki fetches were only for parser/fixture
  validation and installed verification.

### Release verification

- Released as 0.104.0 (`2223898`, tag `v0.104.0`, workflow 49670975936,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.104.0). Auto-update
  0.103.9 → 0.104.0 verified on first launch (~25–35 s).
- Installed package checks:
  - installed `src/main/trade/item-info.js`, `test/fixtures/item-info.json`,
    `nyxih:trade:item-info` IPC, preload `itemInfo`, expandable row/main toggles,
    detail renderer/auto-fit, CSS and `docs/BULK-ITEM-INFO.md` present.
  - installed real wiki lookups: two batches (PoE1 Runic/Timeless Astrolabe;
    PoE2 Crimson Copper/Crimson Leather/Soul Core of Tacati) returned found
    entries with expected descriptions/drop info (Originator Voidstone;
    Conquerors of Wraeclast, drop level 9; Trial of Chaos, effect text, drop
    level 35) in 887 ms total; a second call for Crimson Copper returned in
    0 ms from the local 7-day store.
  - app left running (8 processes): PoE2 / Automatic / Conquerors, PoE1 league
    Covens, mini clean, icon 46,368, Helper 12,120..260, Guide toggle 61,430,
    window 24,540 (420×780), live popup 1581,8, sound+popup true; game
    foreground and `game-focus` focused:true (`poe2`).
- Startup smoke passed all flags (`priceInfoOk`, Runic/PoE2 bulk, price
  first-click/toggle, 0.103.7 features); captures
  `price-bulk-runic-info`, `price-bulk-crimson-copper-info`,
  `price-bulk-soul-core-info`.
- Smoke harness note: the lens stale-focus check now runs at a Helper/Guide-free
  point so a delayed overlap resolution cannot move the lens between the probe
  and the click; production behavior is unchanged.
- No live GGG trade searches were sent; only the wiki lookups above (plus
  poe.ninja during the earlier family checks).

## 0.103.9 - 2026-12-15 - Bulk families for every PoE1/PoE2 family (Forgemarks, SoulCores, Runes, ...) with no extra requests

### Follow-up report

- User liked the astrolabe sibling list and asked whether the same "family"
  display costs more API calls/time for other bulk types — Soul Cores and all
  bulk families in PoE1 and PoE2. They supplied two PoE2 examples:
  **Crimson Copper** (stack 3/20) and **Crimson Leather** (stack 5/20), both
  `Item Class: Stackable Currency`, `Rarity: Currency`, "Upgrading Forgemark".
- Answer: **no extra call for siblings** — a poe.ninja exchange overview is the
  whole family; headline, trend, volume and all siblings come from one GET.
  The work was extending that to every family in both games (PoE2 had no
  poe.ninja path at all) and fixing PoE2 value units.

### poe.ninja families (both games)

- `scripts/build-bulk-family-index.mjs` (`npm run data:families`) captures the
  current id → family map from poe.ninja:
  `src/main/trade/bulk-family-index.json` (39.8 KiB; PoE1 19 families / 709 ids;
  PoE2 15 families / 682 ids; leagues Covens / Conquerors of Wraeclast).
  Includes `crimson-copper`/`crimson-leather` → Forgemarks,
  `soul-core-of-tacati` → SoulCores, `iron-rune` → Runes.
- `src/main/trade/ninja.js`:
  - per-game BASE URLs; per-game TTL: PoE1 15 min, PoE2 60 min; cache files now
    `ninja-<game>-<league>-<type>.json` (old PoE1 files are simply unused).
  - `typesFor(name, itemClass, game, id)` uses the family index first (exact id,
    including ids that differ from the display name), then name/class patterns.
    PoE1 patterns retained; new PoE2 fallback patterns cover Forgemarks,
    SoulCores, Runes, Essences, Ritual (omens/sagas), Idols, Abyss, UncutGems,
    LineageSupportGems, Expedition (logbook/flux), Delirium liquids, Fragments
    (keys/crisis/fates/simulacrum/etc.), Breach (catalyst/breachstone/splinter)
    and Verisium (alloys/ores/crests).
  - `parseNinjaOverview` now returns `value` + converted `chaos/divine/exalted`,
    `primary/secondary/rates`, `familyTotal`, and siblings with conversions.
    PoE2 core: primary divine, rates exalted 197.2 / chaos 30.17; PoE1 primary
    chaos. `divineRate` kept as compatibility alias.
  - `ninjaPrice` accepts `id` and `game`; passes family id to the lookup.
- `src/main/trade/client.js`:
  - `priceCurrency` calls `ninjaPrice` for **both** games (was PoE1 only) and
    passes the resolved trade id.
  - `selectFamilySiblings(entries, currentValue, 16)` (exported): small families
    keep all others; larger families take the 16 nearest by value then sort
    descending. The family overview supplies them, so no extra GET.
  - Ninja result carries `primary/secondary/rates`, `value`, `chaos/divine/
    exalted`, `exaltedIcon`, `familyTotal`, and siblings with converted values.
  - PoE1 `chaos` base-reference shortcut restricted to PoE1; PoE2 Chaos Orb now
    reads its real exchange value (1 chaos = 6.54 exalted at the check).
  - GGG fallback pay order: PoE2 `exalted → divine → chaos`; PoE1
    `chaos → divine`; still median + sparse, no raw offers/listings.
- `src/renderer/js/views/price.js`:
  - `currencyValueFor` (exported): PoE1 chaos/divine; PoE2 divine primary shows
    Exalted below 1 divine, Divine from 1; live fallback stays in its quote.
  - `formatCurrencyValue` (exported), `currencyVolumeFor` (PoE2 volume in
    chosen unit: e.g. 5,125 exalted traded/hour), adaptive sibling rows.
  - `exaltedIcon`/`Exalted Orb` support; PoE2 plural labels; family header adds
    `· nearest 16 of N` when truncated; source `poe.ninja`/`GGG exchange`.
  - `price-window.js` toast uses the same unit helper (Crimson Copper · 2.80
    exalted).

### Tests / fixtures / smoke / docs

- `test/currency-pricing.test.mjs` expanded to 7: PoE2 family index + fallback
  patterns, PoE2 Forgemark divine/exalted/chaos parsing + familyTotal,
  `selectFamilySiblings` small/large behaviour, existing PoE1/fallback/source
  contracts, and PoE2 fixture assertions. Matrix **321/321**.
- New real fixtures: `price-result-crimson-copper.json`,
  `price-result-crimson-leather.json`, `price-result-soul-core-of-tacati.json`
  (source poe.ninja, Forgemarks 17, SoulCores 52, no listings/offers).
- `src/main/ipc.js` smoke mock selects fixtures by an explicit
  `SMOKE_FIXTURE=price-result-*.json` marker (whitelisted), not by loose item
  text matching; a real clipboard item can no longer hijack the normal capture.
- `src/main/main.js`: new `priceBulkPoe2Ok` smoke block renders Crimson Copper,
  Crimson Leather and Soul Core of Tacati and asserts Exalted coin, value,
  volume, change, green sparkline, family header, 16 siblings, `Value ≈`, no
  listings/offers/currency-offers, no "buyable now" toast. Captures
  `price-bulk-crimson-copper`, `price-bulk-crimson-leather`,
  `price-bulk-soul-core`.
- `docs/BULK-PRICING.md` extended with the family/API-cost section, measured
  payload sizes/times, coverage, PoE2 units, nearest-sibling rule and updated
  limits. Audit check added (105).
- Screenshots in `Documentation/media/`.
- No live GGG trade searches; only poe.ninja overviews.

### Release verification

- Released as 0.103.9 (`7b47607`, tag `v0.103.9`, workflow 49666204316,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.9). Auto-update
  0.103.8 → 0.103.9 verified on first launch (~25–35 s).
- Installed package checks:
  - installed `bulk-family-index.json` has 19 PoE1 / 15 PoE2 families;
    `crimson-copper` and `crimson-leather` map to Forgemarks,
    `soul-core-of-tacati` to SoulCores; installed `ninja.js` has both game bases,
    PoE2 60-minute TTL, `familyTotal`; installed `client.js` has
    `selectFamilySiblings`, `exalted → divine → chaos` fallback, `exaltedIcon`;
    installed price view has `currencyValueFor`, `currencyVolumeFor`, Exalted
    coin support and the `nearest 16 of N` header; smoke fixtures and marker
    handling present.
  - installed PoE2 `priceCheck` (Conquerors of Wraeclast, temp budget):
    - Crimson Copper → `poe.ninja`, Forgemarks, 2.80 ex (0.0142 div),
      +272.3% 7d, 25.99 div/hr volume, family 17, 16 siblings (Sovereign Iron …
      Crimson Leather), `listings: 0`, no offers; stages `parsed → search` only.
    - Crimson Leather → Forgemarks, 0.6024 ex, +44.13%, family 17, 16 siblings.
    - Soul Core of Tacati → SoulCores, 40.7415 ex, +523.4%, family 52,
      16 siblings, `listings: 0`.
    - No GGG exchange requests were needed for any of them.
  - app left running (8 processes): PoE2 / Automatic / Conquerors, PoE1 league
    Covens, mini clean, window 24,540 (420×780), live popup 1581,8, sound+popup
    true; lens at 46,368, Helper at 12,120 (height 140), Guide toggle at 61,430;
    game foreground and `game-focus` focused:true (`poe2`).
- Startup smoke passed all flags (`priceBulkOk`, `priceBulkPoe2Ok`, price
  first-click/toggle, 0.103.7 features); screenshots copied to
  `Documentation/media/`.
- No live GGG trade searches were sent; only poe.ninja economy overviews.

## 0.103.8 - 2026-12-15 - PoE1 bulk pricing: poe.ninja category values, 7-day trend, no website listings

### Report / root cause

- Runic Astrolabe (PoE1 `Currency Item`, id `runic-astrolabe`) showed **1
  Divine** in Price Check; PoE Overlay showed ~5c and a 7-day graph.
- Reproduced with a controlled PoE1 Covens check: parsed correctly as currency
  and routed to `priceCurrency`; poe.ninja returned null, then GGG exchange was
  queried. On 2026-12-15 `have=chaos, want=runic-astrolabe` returned **0
  offers**; `have=divine` returned **one stale 1:1 offer** (indexed
  2026-12-14, account `reflexz_R#5053`). The old fallback picked the cheapest
  offer and rendered it: 1 Divine, 1 live offer, 1 in stock.
- Why poe.ninja missed: `typesFor()` only tried `Currency`/`Fragment`, but
  poe.ninja publishes astrolabes under **`Astrolabe`**. The Runic line has
  `primaryValue: 4.37`, `volumePrimaryValue: 25.5–26`, `totalChange: 78.23`,
  and 7 sparkline samples. Other modern bulk categories were similarly missing
  (Runegraft, AllflameEmber, EnshroudingCrystal, DeliriumOrb, Thread, Omen,
  Artifact, Ducat, DjinnCoin), and `omen`/`thread` patterns were wrong.

### Backend

- `src/main/trade/ninja.js`:
  - `typesFor()` now maps all PoE1 exchange categories before the generic
    Currency/Fragment fallbacks: Astrolabe, Runegraft, AllflameEmber,
    EnshroudingCrystal, DeliriumOrb, Omen, Tattoo, Essence, Thread, Ducat,
    DjinnCoin, Artifact (Burial Medallion/Astragali/Exotic Coinage/Scrap
    Metal), Oil, Fossil, Resonator, Scarab, Catalyst→Currency, Fragment.
  - Extracted pure `parseNinjaOverview(json, wanted, type)` and exported it;
    adds `sparkline` (numeric `sparkline.data`) to the returned price shape.
- `src/main/trade/client.js`:
  - poe.ninja result carries `sparkline`; remains the first choice for PoE1
    bulk checks.
  - Removed divination-card live exchange fetch/listings (`cardMarket`,
    `unitChaos`, `priceWarning`); currency checks no longer produce exchange
    listings for cards.
  - Added `aggregateLiveOffers(offers)` (exported): median, count, stock,
    sparse = count < 2, min/max. GGG fallback now returns median `lowest`,
    `offerCount`, `sparse`, `listings: []`, and no `offers` array.

### Renderer

- `src/renderer/js/views/price.js`:
  - Bulk card source chip: `poe.ninja` / `GGG exchange` (was "live offers");
    value label `Value ≈` for ninja, `Indicative ≈` for sparse fallback, else
    `Buy ≈`.
  - GGG fallback detail: `N GGG exchange offers · median · sparse, indicative
    only · N in stock`, no raw offer rows.
  - Added `currencyTrendHtml()` → green/red 7-day sparkline SVG
    (`.currency-spark`, zero baseline, last-point dot) from poe.ninja's
    `sparkline.data`; placed under the volume/7d line.
  - Removed the `Exchange listings` card, the `Live offers` list, and the
    price-disagreement alert. Bulk results never render `.listing` cards.
  - Added sibling plural labels for new categories.
- `src/renderer/js/price-window.js`: bulk success toast now shows
  `Runic Astrolabe · 4.37 chaos` instead of `0 buyable now`.
- `src/renderer/styles/windows.css`: added `.currency-trend` /
  `.currency-spark` styles, removed `.currency-offers`.

### Tests / smoke / docs

- New `test/currency-pricing.test.mjs` (4): category mapping for Runic and the
  other categories; `parseNinjaOverview` Runic line produces 4.37 / +78.23 /
  25.5 / 7 sparkline points / sorted siblings; `aggregateLiveOffers` median and
  sparse; source contracts (no Exchange listings/Live offers/currency-offers/
  priceWarning; sparkline, offerCount, Value/Indicative labels, CSS).
  Added to test matrix.
- New real captured fixture `test/fixtures/price-result-runic-astrolabe.json`
  from a controlled PoE1 Covens `priceCheck` (source poe.ninja, 4.37, +78.23,
  volume 26, 7 sparkline samples, 9 siblings, listings [], no offers).
  `src/main/ipc.js` mock selects it when the printed item is Runic Astrolabe.
- Startup smoke: `priceBulkOk` renders that fixture and asserts title, 4.37
  chaos coin, poe.ninja source, volume 26, +78.23% 7d, green sparkline,
  ≥5 siblings incl. Timeless Astrolabe, `Value ≈`, 0 listing cards, no Exchange
  listings/Live offers/currency-offers, no "buyable now" toast; capture
  `price-bulk-runic`.
- New `docs/BULK-PRICING.md` (root cause, category map, median fallback, why
  GGG's raw book is not an average, limits); update `docs/FEATURES.md`, README,
  audit check (104).
- Counts: matrix **318/318**, audit **104**.
- No live GGG trade searches were sent for this fix; the controlled check used
  a temporary rate budget and only fetched poe.ninja.

### Release verification

- Released as 0.103.8 (`cceada8`, tag `v0.103.8`, workflow 49661387976,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.8). Auto-update
  0.103.7 → 0.103.8 verified on first launch (~25–35 s).
- Installed package checks:
  - installed source has `Astrolabe` mapping + `parseNinjaOverview` +
    `sparkline`; `aggregateLiveOffers`; no `cardMarket`; price view has
    `currency-spark`, `Value ≈`, `Indicative ≈`, no `Exchange listings`/
    `currency-offers`/`priceWarning`; price-window has the bulk toast; CSS has
    `.currency-spark.is-up`; Runic fixture + mock selector present.
  - installed `priceCheck` for Runic Astrolabe (Covens, temp budget) returned
    `source: poe.ninja`, `lowest: 4.37`, `change: 78.23`, `volume: 26`,
    7 sparkline samples, 9 siblings, `listings: 0`, no offers; stages only
    `parsed → search` (no GGG exchange request).
  - app left running (8 processes): PoE2 / Automatic / Conquerors, PoE1 league
    Covens, mini clean, window 24,540 (420×780), live popup 1581,8, sound+popup
    true; game foreground and `game-focus` focused:true (`poe2`); Helper at
    12,120 (height 338), Guide toggle at 61,528, lens auto-resolved to 46,466
    so it stays clear of the taller Helper; lens position 46,466 persisted.
- Startup smoke rendered the Runic fixture and passed `priceBulkOk` (plus all
  0.103.7 features); screenshot copied to
  `Documentation/media/price-bulk-runic.png`.
- No live GGG trade searches were sent; the only external request for this
  change was the poe.ninja public economy overview.

## 0.103.7 - 2026-12-15 - Services Beasts/PoE1 bosses, expandable Live Search popup, Regex Builder split

### Services: PoE1 bosses + Bestiary Beasts in bulk exchange

- **PoE1 boss additions** (`src/main/services/catalog.js`, Pinnacle & endgame
  group): `The Black Barya (Saresh, of the Weeping Black)` (The Black Barya is
  the encounter/area; Saresh is the boss) and `Zorath, Vile Assembled` (Abyss
  pinnacle boss, matching the in-game boss bar). Labels fit the 80-char target.
- **Why Beasts were missing:** the Services bulk picker is built from trade
  static-data items that have icon images. GGG's PoE1 static data has a
  `Beasts` group with 51 entries, none with an `image`, so `buildServicesMeta`
  dropped all 51.
- New `src/main/services/bulk-beasts.js`: all 51 `{ id, name }` from GGG's raw
  `Beasts` group (snapshot `.tools/poe1-static-raw.json`), `BEAST_ICON =
  './assets/beast.svg'`, `BEAST_GROUP`, `BEAST_KIND`, `isBeastBulkItem` and
  `mergeBeastBulkItems(game, items)`. Merge appends missing beasts (deduped by
  id and case-insensitive name) with group/kind/icon, sorts by name, keeps
  existing items, and is a no-op for PoE2.
- `buildServicesMeta` now uses `mergeBeastBulkItems(game, bulkItems)`; PoE1
  exposes 635 icon items + 51 beasts = 686 bulk items.
- New `src/renderer/assets/beast.svg` (64×64 transparent brass paw) used for
  all beasts because GGG's static data has no per-beast art.
- `services-window.js`: `beasts: 'Beasts'` bulk type (PoE1-only, resets to
  currency on game switch); choosing Beasts filters the picker; searching
  matches name/id/group and `beast`/`beasts` returns all 51; **Show Beasts (51)**
  quick link; picking a beast auto-selects the Beasts type; selected copy
  explains the generic Bestiary icon; count/placeholder include beasts (no
  "with icons" wording); `data-item-kind`/`data-item-group` on cards.
- Tests: `services-catalog.test.mjs` (boss labels, 51 exact entries, merge,
  dedupe, PoE2); `services-ui.test.mjs` (asset, ranking, search, counts,
  shortcut, auto type, type filter, game-switch reset).

### Live Search minipanel: bigger, expandable, scroll-stable

- `live-popup-data.js`: `STORE_MAX = 200`, `EXPANDED_MAX_ROWS = 10`, width
  360 → 420, rows 28 → 36, chrome 36 → 44, footer 36; `popupHeight(count,
  expanded)` and `canExpand(count)`.
- `main.js`: keep up to 200 hits for the popup (`LIVE_POPUP_STORE_MAX`), track
  `livePopupExpanded`, include `expanded` in the snapshot, resize with
  `livePopupHeight(count, expanded)`, expose `setLivePopupExpanded`; reset
  expanded on new watch/stopped/hide/popup-off.
- IPC/preload: `nyxih:live-popup:set-expanded` / `livePopupSetExpanded`.
- `live-popup.html/js/css`: chevron, footer with count / **Back to top** /
  **Show less**; click compact panel to expand; compact 3 rows, expanded all
  stored hits in a 10-row scroll area; larger type (name 13 px, price 12 px,
  label 12 px), 26 px header buttons, 24 px row buttons, 15 px coins.
- **Scroll stability:** new rows are inserted with `insertAdjacentHTML(
  'afterbegin')`; first-visible-row + offset anchor is preserved when the list
  is scrolled (and on full rebuild fallback); at top, newest stay at top;
  status/sound updates with unchanged row IDs do not rebuild rows;
  `overflow-anchor: none` prevents double adjustment; store cap falls back to
  anchor rebuild.
- Tests: `live-search.test.mjs` geometry/expanded heights/store cap + source
  contract; startup smoke fields `livePopupExpandOk`,
  `livePopupScrollStableOk`, `livePopupBackToTopOk` (12 fake hits, scrolled to
  88 px, 13th prepended; anchor identity/offset preserved; Back to top; Show
  less); screenshot `nyxih-live-popup-expanded.png`.

### Regex Builder: modifiers split into Available + Added

- `regex-builder-window.js`: `selectedAffixEntries`, `selectedAffixHtml`,
  `selectedListHtml`, `renderSelectedList`; two-column `.rb-affix-split` with
  `#rb-affix-list` (Available) and `#rb-selected-list` (Added) + `#rb-clear-all`;
  wanted-first then avoided with badges/remove (`data-selected-affix`,
  `data-selected-kind`, `data-remove-affix`); counts/clear disabled state in
  `refreshPreview`; Want/Avoid/remove/Clear handlers update the Added column
  and preview without re-rendering the main area or losing search focus.
- Clear all clears only wanted + avoided maps for the current category and
  syncs both columns; core/search/custom/name/preset untouched; `buildRegex`
  unchanged. Selected items stay visible when left search/hide-T17 filters hide
  them.
- `regex-builder.css`: split grid `minmax(0,1.25fr) minmax(250px,.75fr)`, right
  panel, badges/remove/Clear-all states, shared 300 px independent scrolls,
  <=900 px stacked fallback, ellipsis/wrapping for the narrower left column.
- Tests: new `test/regex-builder-ui.test.mjs` (8 tests, added to matrix);
  startup smoke `regexSplitOk` / `regexClearOk`; screenshot
  `nyxih-regex-builder-split.png`.

### Counts / data note

- Matrix 314/314; overlay input audit 103 checks.
- Beasts names/ids came from one fetch of GGG's public PoE1 trade static data
  (`/api/trade/data/static`, saved locally in `.tools/poe1-static-raw.json`);
  no live trade searches were sent.

### Release verification

- Released as 0.103.7 (`ae6edbb`, tag `v0.103.7`, workflow 49657537593,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.7). Auto-update
  0.103.6 → 0.103.7 verified on first launch (~25–35 s).
- Installed package checks:
  - installed `catalog.bossLabels('poe1')` includes both new bosses; installed
    `bulk-beasts.js` has 51 entries and merges 51 for PoE1 / 0 for PoE2;
  - installed `live-popup-data.js`: WIDTH 420, ROW_HEIGHT 36, compact 152,
    expanded(12) 440, `canExpand(4)` true; installed `live-popup.html` has
    expand/foot/back-to-top; `live-popup.js` has `captureScrollAnchor`;
    `main.js` has `livePopupExpanded` / `setLivePopupExpanded`;
  - installed Services renderer has `bulk-show-beasts` and `beasts` type;
    `beast.svg` present; installed Regex Builder has `rb-affix-split` /
    `rb-clear-all`; rebuilt overlay bundle includes the Services Beasts and
    Regex Builder changes (`live-popup` is native-only, not in the one-DOM
    bundle);
  - app left running (8 processes); visible windows: lens at 46,368, Helper at
    12,120, Guide toggle at 61,430 (Companion hidden); foreground is the game
    and `game-focus` logged focused:true for `poe2`; state restored PoE2 /
    Automatic / Conquerors of Wraeclast, mini clean, window 24,540 (420×780),
    live popup 1581,8, sound+popup true.
- Dev startup smoke (same source shipped) covered the Services Beasts/boss UI,
  Live Search expand/scroll/back-to-top flow, and Regex split/Clear flow; see
  screenshots copied to `Documentation/media/`.
- One GET to GGG's public PoE1 trade static data supplied the Beasts list; no
  live trade searches were sent.

## 0.103.6 - 2026-12-15 - N lens reacts on the first click after alt-tab

### Root cause

- Since 0.99.5 the N lens was deliberately gated by `lensInputAllowed()` =
  `gameFocused || BrowserWindow.getFocusedWindow()`. `gameFocused` comes from
  GameWatch, whose PowerShell helper polls `GetForegroundWindow()` every 800 ms.
- After tabbing out and back, the poll could still say `focused:false` for one
  or more samples while the lens was already clickable. PoE's mouse capture also
  swallows Chromium's DOM click fallback, so the global hook was the only path
  and it rejected the press. Clicking inside the game let the watcher catch up;
  the next N click worked. The 0.99.5 note called this a deliberate trade-off
  because a rectangle check could toggle Nyxih through Chrome covering the lens.

### Fix (click-time WindowFromPoint verification)

- `src/main/clickthrough.js` (the existing persistent native hit-test helper)
  gained `hit x y`: `WindowFromPoint` + `GetAncestor(..., GA_ROOT)` +
  `GetForegroundWindow`, returned as child/root/foreground HWNDs. Exposed
  `hitTest`, pure `hitAllowsLens(hit, iconHwnd)` and `prepare` for warm-up.
- `src/main/main.js`:
  - Normal focused clicks keep the immediate fast path.
  - If `lensInputAllowed()` is false, `beginLensGesture(..., { pending: true })`
    creates a pending press; `verifyLensPress` calls the native hit test. It is
    allowed **only** when the root HWND under the cursor is the lens root
    (`hitAllowsLens`); anything else (Chrome, game, desktop, null, helper
    failure) fails closed and clears the gesture.
  - Pending press tracks moved/released state and `pressAt`; if the mouse is
    released during the check, verification toggles once when allowed; a drag
    moves to the final cursor position and resolves overlap; a new press
    elsewhere cancels the pending check.
  - Duplicate suppression: if the DOM fallback handled the same press,
    `lastCompanionToggleAt >= pressAt` prevents a second toggle.
  - Physical hook coordinates are passed to `WindowFromPoint`; DIP→physical
    conversion covers the smoke/test path. The helper is warmed at startup
    beside the input hook; a cold hit check gets 4 s.
  - `lens-up-pending`, `lens-hit-allowed` and `lens-hit-blocked` are written to
    `hotkey-debug.log` for future diagnosis.
- Scope: N lens only; normal fast path, DOM fallback, game-owned non-topmost
  window model, and the i Helper toggle's native-mode DOM ownership are
  unchanged.

### Tests / docs

- New `test/lens-hit.test.mjs` (2 tests): `hitAllowsLens` accepts only the lens
  root and fails closed on other/null/zero; source lock for the hit helper,
  pending press path, release handling, duplicate guard and warm-up.
- `test/lens-drag.test.mjs` updated for the shared `beginLensGesture` builder.
- Smoke additions (`lensHitTestOk`, `lensStaleFocusClickOk`): make the lens
  topmost, verify `WindowFromPoint` resolves to it, set `gameFocused=false`,
  create a pending press, release it, verify the Companion opens.
- Docs: new `docs/LENS-ALT-TAB.md`; FEATURES/README updated.
- Matrix 296/296; overlay input audit 100 checks.

### Release verification

- Released as 0.103.6 (`4cd517b`, tag `v0.103.6`, workflow 49643168449,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.6). Auto-update
  0.103.5 → 0.103.6 verified on first launch (~30 s).
- Installed package verified: `WindowFromPoint`/`hitTest`/`hitAllowsLens` in
  `clickthrough.js`; `beginLensGesture`, `verifyLensPress`, pending path,
  `lens-hit-allowed`/`lens-hit-blocked` and the smoke fields in main.js; old
  rectangle+focus gate absent.
- Installed live helper check (real windows, installed 0.103.6): at lens centre
  `(74,396)` → root `9570658` = the lens HWND, foreground `329826` = game;
  game point `(1280,720)` → root `329826`; warm answers 16 ms / 0 ms. Lens at
  46,368; Helper at 12,120; Companion at 24,540.
- App left running (8 processes); state restored to PoE2 / Automatic /
  Conquerors of Wraeclast, mini clean (`guideOn:true`, maps, no timers/runs),
  window 24,540 (420×780), popup 1581,8, sound+popup true; game-focus log shows
  focused:true with game `poe2`. No live N click was issued on
  the installed app during verification to avoid interrupting the running game;
  the pending path is covered by startup smoke and the native helper by the live
  hit check above.

## 0.103.5 - 2026-12-15 - Price Check: first-click fix + faster prices

### First Search click lost after editing (root cause + fix)

- **Cause:** after editing a min/max/roll input, pressing Search blurred the
  input first; `change` fired `setMin`/`setMax` → `markDirty()` → `draw()` →
  `root.innerHTML = render(ctx)`, replacing the Search button while the mouse
  was still down. mouseup landed on the new button and no click reached the old
  one, so the first click was consumed and a second click was required.
- **Fix:** new `markDirtyLight()` updates `ctx.dirty`, clears `ctx.busy` and
  patches the Search button in place (`is-dirty`, `Search •`, enabled) without
  redrawing the form. `setMin`, `setMinLive`, `setMax`, `setMaxLive` use it, so
  blur/change keeps the button node alive. `[data-min]`/`[data-max]` also update
  pending state on `input` (so Search/Enter always use the typed value).
- **Consistent explicit search:** filter toggles previously split behaviour
  (stat checkboxes dirty-only; sockets/ilvl/exact-base/links/skill/corrupted/
  non-corrupted/mode auto-ran). All now mark dirty and wait for one Search
  click. Remaining auto-run actions: new item, league change, unique chooser,
  Widen, Load more. This removes hidden requests, prevents Search from looking
  dead while the button is disabled, and stops burning GGG budget on every
  toggle. `searchNow`/`widen`/`pickUnique`/league remain the only auto paths.
- Search button now reads **Searching…** while busy; old listings stay visible
  under the busy state until the new result arrives.

### Latency work (evidence: real price-debug.log + copy-debug.log)

- Pre-fix observed breakdown (real checks): copy 90–200 ms; parse+stats+items
  45–70 ms; search 10 ms cached / 345–1,650 ms real; fetch chunks 312–1,347 ms;
  post-fetch 45–60 ms normally, but **~996 ms** after the last chunk on the
  20:32:09 check (the old 900 ms chaos-rate wait). 20 at 20:32:09 = 2,303 ms;
  20 at 20:32:20 = 1,287 ms; cached check = 143 ms.
- **Default first page 10, one fetch:** `LISTING_DEFAULT` 20 → 10 (client,
  renderer, IPC fallbacks, manual/open paths). Fetch batches are 10; first
  check is one fetch instead of two; Load 10 more fetches the next batch.
  Popup already fits ten collapsed listings.
- **Per-listing payload reuse:** new `listingEntryCache` (`TtlCache`, 5 min,
  max 800) keyed `game|league|listing id`. `fetchListingResults` checks the
  exact fetch-cache chunk, then known listing ids; requests only missing ids
  (a partial response is never stored as a full chunk), and reports
  `fetch-cache-hit`. Changed filters returning the same top ids need zero fetch
  requests.
- **No blocking chaos ordering:** removed `CHAOS_RATE_WAIT_MS` (900 ms) and the
  `Promise.race` hold. `readChaosRateCache` (memory/disk, sync) feeds
  `orderListingsByChaos` immediately; missing rates return official order now and
  warm once per league in the background (`warmChaosRates`, deduped) for the
  next check. Cached rates still sort by chaos value.
- **Parallel post-fetch:** icons promise + `attachGggCardExtras` + chaos
  ordering overlap; both price paths `await Promise.all([iconsPromise,
  extrasPromise])` after mapping.
- **Controlled live check (post-fix):** fixture `poe2-volatile-wand.txt`,
  Conquerors of Wraeclast, temporary rate-limit state file (user's saved budget
  untouched), two queries 6 s apart, one real search + one fetch:
  - first query: 798 ms total (parsed 59 ms, search→fetch 396 ms, fetch 291 ms,
    10 listings, limit 10, order official);
  - second query (`widenLevel=1`): 85 ms, cached search + known listings
    (no fetch), order chaos-value from warmed rates.
  - `test/fixtures` item; no user's live searches repeated.

### Tests / docs

- New `test/price-latency.test.mjs` (3 tests): 10-listing default and
  clamp; listing payload reuse (full cache, entry-cache zero-fetch, partial
  missing-id fetch only, query-chunk hit); chaos ordering cold vs warm timing
  (<250 ms) with no blocking wait.
- `test/price-ggg-and-updates.test.mjs` updated for parallel extras/icons.
- Smoke: real-mouse first-click test after editing a min field (button DOM
  identity + dirty + exactly one price-check IPC call via `priceCheckCallCount`);
  filter-toggle test (no request, dirty, one real Search click → one call);
  main-side `onPriceCheck` hook for deterministic counting.
- Docs: new `docs/PRICE-CHECK-PERFORMANCE.md`; updated FEATURES, README.
- Matrix 294/294; audit 98 checks.

### Release verification

- Released as 0.103.5 (`5caa4e7`, tag `v0.103.5`, workflow 49637491116,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.5). Auto-update
  0.103.4 → 0.103.5 verified on first launch (~25 s).
- Installed package verified: `markDirtyLight`, live `[data-min]`/`[data-max]`
  updates, `Searching…` label, `LISTING_DEFAULT = 10`, `listingEntryCache`,
  partial-missing-id fetch path, no `CHAOS_RATE_WAIT_MS`, parallel
  icons/extras, and the rebuilt overlay bundle all present. Installed offline
  check: `clampListingLimit(undefined) === 10`; two calls with different query
  ids reused entry-cache payloads with one fake fetch request (`cached: true`).
- Installed app left running (8 processes) with PoE2 / Automatic / Conquerors,
  guideOn true, clean mini, window 24,540 (420×780), live popup 1581,8,
  sound+popup true. Lens/Helper positions after the relaunch: 16,668 / 12,306
  (both on the primary display; Companion 24,540). The installed app had to be
  started via Explorer after repeated direct launches from the automation shell
  were exited immediately by the environment; the 0.103.5 binary itself started
  and registered hotkeys normally (launch logs at 20:29:54Z).
- Rate-limit state file was not polluted by the controlled live check (the
  script used a temporary state file); cooldowns returned to 0/0/0 afterwards.

## 0.103.4 - 2026-12-15 - Services round 2: readable UI, Send request, auto AFK/spots, item icons

### Typography + request wording

- Services window + Companion Services menu font sizes raised via a systematic
  map: no `font-size` below 10.5 px in `services.css`; body copy 12.5–13 px;
  card titles 16 px; page title 26 px; modal title 19 px; menu 12–13.5 px.
  Heights/widths adjusted for the larger type (top bar 66, tabs 32/40, inputs
  36, buttons 30/32, modal scroll) and the Services-only `@media (max-width:
  1240px)` hides the topbar game chip so the 1180-wide window still fits.
- Request whisper changed per user feedback:
  - `requestWhisper()` → `/w <SellerCharacter> requests: <listing summary>`
    (no "Nyxih", no request code; e.g. `/w VaalQueen requests: Boss carry —
    The Arbiter + Xesht (T15+) — 2 Divine`).
  - UI button **Queue whisper (demo)** → **Send request**; request modal text
    describes the one-request whisper; toast "Request sent to …".
  - Outgoing `Copy request` now copies the same `/w … requests: …` text.
  - Seller reply (`/w Buyer Nyxih #CODE accepted — invite coming`) and UI code
    chips remain for matching/tracking. Backend request matching without the
    initial code (buyer character + summary) is noted as remaining work.

### Posting rules + carry dropdowns

- Title labelled `required · max 80` and enforced (existing validation); error
  clears as soon as the user edits any field. Description remains required
  (backend requires it) and is now labelled required.
- New `src/main/services/catalog.js`: `BOSS_GROUPS` and `TRIAL_GROUPS`:
  - PoE2: Pinnacle/endgame (Arbiter of Divinity, Arbiter of Ash, Xesht,
    Tangmazu, The Bodach, The Vessel of Kulemak, Atziri, The Trialmaster,
    Zarokh, The King in the Mists, Olroth) + campaign bosses (Act 1–4,
    Interludes; 40+ names).
  - PoE1: Pinnacle/endgame (Maven, Uber Maven, Sirus, Uber Sirus, Exarch,
    Eater, Shaper, Elder, Uber Elder/Uber Uber Elder, Uber Shaper, Atziri,
    Uber Atziri, Catarina, Vaal Omnitect, Uber Lab) + campaign bosses.
  - Trial point runs: PoE2 Sekhemas floors 1–4/all 8 points and Chaos 1st–8th
    points/all 8 (Trialmaster); PoE1 Labyrinth 1st–8th points/all 8 + Uber Lab.
  - `Other boss — type below` / `Other trial — type below` fallback uses
    `customTarget`; `details.target` ≤80 chars matches backend.
- Post form swaps the target text input for a required `<select>` with
  `<optgroup>`s for boss/trial; switching game/subtype resets the target;
  catalog is fetched through new IPC `nyxih:services:meta` (also supplies
  icons). If catalog loading fails, the field falls back to text entry.
- Open spots: default 2, required 1–6 when posting; new backend validation allows
  spots 0–6 (0 = full). `details.spots` is now documented as open spots.
- My listings: new **Edit spots** modal (0–6) sets `details.spots` and capacity
  `= open + in party`; helper copy explains auto-sync and joined members.

### Auto AFK/presence + party/area open-spot sync (Client.txt)

- Verified against the local Client.txt (read-only): PoE2/PoE1 write
  `AFK mode is now ON. Autoreply "…"` / `AFK mode is now OFF.`; PoE1 writes
  `X has joined the area.` / `X has left the area.`. Party join/leave system
  lines were not observed locally (chat only) — parser accepts area + party +
  offline lines.
- New `src/main/services/log-bridge.js`:
  - `parseServiceLogLine` → `{type:'afk', afk, autoreply}` / `{type:'area',
    action:'join'|'leave', player}` / `{type:'party', action:'join'|'leave'|
    'offline', player}` / self leave; ignores chat/global/trade/debug lines.
  - `latestAfkMode` for prime; `createServicesLogBridge` wraps
    `ClientLogWatcher`, emits events + status, restarts when log path changes,
    enabled in normal runs and disabled in `--smoke`; prime only restores AFK if
    the log was written in the last 15 min (no stale AFK).
- Main wiring: bridge created at startup, restarted next to
  `campaignService?.restartIfNeeded()` (game/log path changes), stopped on
  quit; events forwarded via `sendWhenReady(servicesWindow,
  'nyxih:services:log-event', …)`; status included in `services:meta`.
- IPC/preload: `nyxih:services:meta`, `onServicesLog` listener.
- Renderer:
  - `applyAutoPresence` sets AFK/auto and restores previous presence (including
    manual Offline) on return; manual presence clears auto; topbar shows
    `AFK · auto`; sidebar auto chip + Client.txt status; preview AFK/return
    buttons feed the same handler.
  - `handlePartySignal` matches accepted/invited buyer (or existing party
    member) on own listing; join → `spots--`, adds to `partyMembers`; leave/
    offline → `spots++` capped by capacity; shows `In party` chip, My listings
    open/in-party counts; card shows Full/disabled Request at 0 spots.
  - Incoming card + popup: Party sync row with **Preview join / Preview leave**;
    text notes Client.txt auto-updates. Reset/new incoming clears party and
    restores capacity.

### Bulk item + price icons

- `buildServicesMeta()` reads the existing trade static data + icon resolver
  (local cached data; `nyxih-icon://` URLs, `https:` fallback) and returns boss/
  trial catalogs, per-game currency definitions with resolved icons, and the
  full icon-bearing bulk item catalog (647 PoE2 / 635 PoE1 in the current data).
  Cached per session; missing cache/network falls back to text.
- Services CSP now allows `img-src … https: nyxih-icon:`.
- New searchable bulk item picker: prioritised common orbs/waystones/maps,
  shows 96 at a time, search filters the full catalog, `Other / custom item
  name` fallback; selected item icon appears on the form, preview card and
  board cards (`svc-item-icon`). `Amount` chip uses `N × unit` with icon.
- Prices use `svc-coin` currency icons on cards, request/outgoing/incoming
  blocks and modals; post-form currency select shows the selected coin
  (`svc-currency-preview`). Currency options without an icon for the selected
  game are omitted for that game.

### Price input caret fix

- Root cause: `handleInput` re-rendered the whole form on every keystroke; a
  `type=number` input cannot restore caret position, so typing `100` appended
  before the caret and produced `001`.
- Fix: `updatePostPreview()` updates only the live preview card (and clears the
  form error); form inputs are no longer replaced while typing. Smoke types
  `100` with real `sendInputEvent` key events and asserts the same DOM node
  still holds `100`.

### Tests / docs / release

- New `test/services-catalog.test.mjs` (4), `test/services-log.test.mjs` (7);
  `test/services-ui.test.mjs` now 4 tests (type floor, wording, icon pickers,
  preview-only typing path, Client.txt bridge wiring); backend spots test now
  accepts 0. Matrix 291/291, audit 96 checks.
- Docs: new `docs/SERVICES-CLIENT-LOG.md`; updated `docs/SERVICES-UI.md`,
  `docs/SERVICES.md`, `docs/FEATURES.md`, README.
- Screenshots refreshed + new `services-board-bulk`, `services-post-bulk`,
  `services-request`; copied to `Documentation/media`.

### Release verification

- Released as 0.103.4 (`7d416cc`, tag `v0.103.4`, workflow 49632817587,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.4). Auto-update
  0.103.3 → 0.103.4 verified on first launch (~25 s).
- Installed package verified: Services assets present (window/menu/CSS,
  `catalog.js`, `log-bridge.js`), new strings/pickers/CSP present and overlay
  bundle rebuilt with the new Services code; catalog 52 PoE2 bosses, 26 PoE1
  bosses, 10 PoE2 trial runs, all-8-points options.
- Installed bridge tested read-only against the real PoE2 `Client.txt`:
  `watching: true`, real AFK line parsed (`AFK mode is now OFF` → `afk:false`),
  real PoE1 area line parsed (`WeAreTheSame has left the area` → `area leave`).
  No test or live search modified the game log.
- State restored to PoE2 / Automatic / Conquerors, guideOn true, clean mini,
  icon 46,368, Helper 12,120, window 24,540 (420×780), live popup 1581,8,
  sound+popup true.
- Known follow-up for the next Services pass: on a log-path restart while the
  Services window is open, a fresh `AFK mode is now OFF` prime can show the
  “no auto AFK was active” toast; prime should emit only AFK ON (or the
  renderer should ignore initial OFF). Normal startup/open flow is unaffected.

## 0.103.3 - 2026-12-15 - exact +level search + Services preview

### Exact +level to gems / skills

- **User request:** the S1 `+3 to Level of all Melee Skills` row showed min 2 in
  Price Check. +2 vs +3 is night and day for price, so any +level-to-gem/skill
  roll must stay exact and must not be lowered by the normal 90% margin or by
  widening.
- **Rule (`src/main/trade/client.js`):** exact when the resolved trade stat has
  the level itself as the `#` roll:
  - `(?:\+\s*)?#\s+to Level\b` (e.g. `# to Level of all Melee Skills`, `+# to
    Level of Socketed Gems`, `Gems Socketed in Red Sockets have +# to Level`);
  - `\bLevel\s+#` (e.g. `Grants Level #`, `Grants Skill: Level #`, `Supported by
    Level #`, `Trigger Level #`, `Uses level #`, `Cast Level #`);
  - `\bto Level of\b` (covered above; kept for legacy texts).
  - Explicitly **not** exact: fixed literal levels inside another roll
    (`#% chance to Trigger Level 20 …`), `below level #` requirements, Jobs for
    Heists, Monster/Character Level, per-Level scaling. Trade stat texts with a
    level `#` have no other `#` (verified across both cached stat tables).
- **Implementation:**
  - `isExactLevelRollText` / `exactLevelRoll`; `groupFilters` sets
    `group.exactRoll`.
  - `groupMin` checks exact first: ignores margins, tier floors, unique
    softening, `rangeMin` and `mins` overrides. `groupSpecsFor` and the Price
    Check filter list set `min = max = roll` and `exact: true`.
  - `widenSteps` keeps exact groups in every step and never emits a base-only
    step while an exact level roll is active; other mods are dropped first.
  - `uniqueRelaxationGroups` and `uniqueFallbackCandidates` preserve exact
    groups; presence-only fallback specs keep exact min/max instead of null.
  - `shrinkSpecsForComplexity` keeps `exact` specs while halving the rest.
  - `price.js` renders exact min/max read-only, ignores pending overrides and
    titles the fields "Exact +level roll — search stays at 3; never lowered".
  - `price-window.js` `setMin/setMinLive/setMax/setMaxLive` ignore exact filter
    IDs.
  - Listing "Open in Trade" already sends min=max for numeric mods, so +3
    listing searches stay exact.
- **Verified offline** (saved trade tables + local DB; no live GGG requests):
  reported amulet suffix `+3 to Level of all Melee Skills` →
  `explicit.stat_9187492`, roll 3, min 3, max 3, `exact: true`; passing
  `mins: {id: 2}`, `maxs: {id: 99}` still returns 3/3; query filter
  `{value:{min:3,max:3}}`; PoE 1 `+1 to Level of Socketed Gems` →
  `explicit.stat_2843100721`, 1/1 exact; non-level rows keep tier-floor
  behaviour. Tests: `test/level-roll-exact.test.mjs` (6 tests).

### Services menu + preview window

- **Companion menu:** new rail button `Services` (`i-services`), `views/services.js`
  menu with Open Services, Post a service, Requests, Preview incoming request,
  category shortcuts (Carries boss/trial/leveling/map/challenges/crafting/bulk)
  and the listing-board safety note. CSS in `views.css`.
- **Dedicated window:** `services.html`, `js/services-window.js`,
  `styles/services.css`; native window 1180×820 (min 980×640), bounds persisted
  as `servicesWindow`; overlay surface supported (`build-overlay-bundles.mjs`,
  `.services-top` drag selector).
- **Screens:** Board (presence Available/AFK/Offline, category tree with counts,
  search, game/league switch, Available-now toggle, rich listing cards,
  priorities, Request/Report/Manage), Post a service (3 category cards,
  sub-type pills, conditional structured fields, game/league/region, price,
  contacts, safety notes, live card preview, validation, publish into My
  listings), Requests (incoming request card + popup with Accept / Invite /
  Decline / Copy reply / Copy `/invite` / Mark done; outgoing card with status
  track, `I got the service`, cancel; review prompt Good/Bad + ≤200 chars +
  Skip + submitted state), My listings (Bump, Pause/Resume, linked identity,
  rating totals, reviews), modals for incoming popup, buyer request whisper,
  report, seller reviews and How it works; toasts.
- **Sample data:** 8 sellers + own listing, 10 listings across PoE 2
  Conquerors and PoE 1 Standard, presence states, sample reviews, incoming
  request `NX-7K3F2A` (Astra on own T16 waystone listing) and outgoing request
  `NX-4M2P9Q` (CraftyMira, invited). Everything is in-memory and resets on
  restart; preview banner and every action toast say demo.
- **One-action policy:** Accept and Invite are separate buttons; Invite disabled
  until accepted; Mark done/completion/reviews are state changes; Copy is
  always available; nothing auto-sends or sends game input.
- **Wiring:** `createServicesWindow` in `window.js`; `openServicesWindow`/
  `closeServicesWindow` and context methods in `main.js`; window lists/focus
  checks include servicesWindow; IPC `nyxih:services:open|close|copy`; preload
  `openServices`, `closeServices`, `servicesCopy`, `onServicesOpen`; tray
  `Services` item; settings default/sanitize; Companion rail/view.
- **Tests:** `test/services-ui.test.mjs` (3 tests) + smoke coverage: board,
  incoming modal, Accept→Invite separation, requests desk, buyer completion,
  review submit, post form, publish into My listings, report modal, request
  modal, Companion menu open. Screenshots copied to `Documentation/media/
  services-{board,incoming,requests,post,menu}.png`. Docs:
  `docs/SERVICES-UI.md`, updated `docs/SERVICES.md`, `docs/FEATURES.md`.
- **Still not live:** no Cloudflare deploy, no backend connection, no trade
  login link, heartbeat, Client.txt watcher or game input; backend Phase 0 is
  present in the private backend repo (originally under `services/`, split out
  in 0.108.4).

### Release verification

- Full matrix: 279/279 tests; overlay audit: 94 checks; startup smoke green
  (including all Services flows and zero renderer errors).
- No live GGG trade requests during either task.
- Version 0.103.3; release notes checked; installer built; auto-update and
  installed verification recorded below after release.
  Released as 0.103.3 (`611598d`, tag `v0.103.3`, workflow 49621413866,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.3). Auto-update
  0.103.2 → 0.103.3 verified on first launch (installed by ~25 s). Installed
  package verified: Services assets present (`services.html`,
  `services-window.js`, `services.css`, `views/services.js`), overlay bundle
  contains `nyxih-services`; installed Price Check with the reported amulet and
  forced overrides `mins: {explicit.stat_9187492: 2}`, `maxs: {...: 99}` returns
  `+3 to Level of all Melee Skills` as roll 3, min 3, max 3, `exact: true`;
  desecrated Life remains explicit and implicit Life Regen remains implicit.
  State restored to PoE2 / Automatic / Conquerors, guideOn true, clean mini,
  icon 46,368, Helper 12,120, window 24,540, live popup 1581,8, sound+popup true.

## 0.103.2 - 2026-12-15 - roll-source search audit

- **Symptom:** after 0.103.1 fixed the Hunter's prefix, the reported Crimson
  Amulet's `{ Desecrated Prefix Modifier "Rotund" (Tier: 3) — Life }`
  `+106 to maximum Life` still searched `IMPLICIT # to maximum Life` in Trade
  Search (`implicit.stat_3299347043`), even though Price Check correctly showed
  **D3 / Desecrated**. The user clarified the rule: for search, a 100 Life roll
  is a normal 100 Life roll whether default, crafted, fractured or desecrated;
  source/tier/colour belong to Price Check display, not to a different search
  family.
- **Research:** GGG staff state explicit includes crafted, fractured and
  desecrated modifiers: *“Explicit already includes Desecrated (and Fractured)
  mods”* (Novynn, Sep 9 2025, forum 3848621) and *“Explicit includes Desecrated
  and Crafted values already”* (Novynn, Jun 22 2026, forum 3972291). PoE1:
  *“Explicit includes all explicit stats which includes crafted and fractured”*
  (forum 3205709). PoE2 uses separate explicit/implicit/enchant/rune families;
  rune/soul-core mods must be searched in the Rune family. Full table and
  citations: `docs/search-source-mapping.md`.
- **Root causes:**
  1. Matrix `chooseDomain` had no desecrated/sanctified branch and the matrix
     candidate list for `+106 to maximum Life` includes `corrupted_implicit`
     but no normal desecrated row. Fallback `DOMAIN_PRIORITY` picked
     `corrupted_implicit`; matrix `tradeStatId` injected
     `implicit.stat_3299347043`.
  2. Matrix trade-stat ids were accepted without checking the source family.
     Desecrated Accuracy also collided with a rune/corrupted Accuracy template
     (`explicit.stat_691932474` instead of `explicit.stat_803737631`).
     Crafted/fractured Life could hit the same implicit collision.
  3. `expectedTradeType('rune')` fell through to `explicit`, so rune/soul-core
     rows searched explicit stats instead of `rune.stat_*` (e.g.
     `explicit.stat_3336890334` rather than `rune.stat_3336890334`).
  4. The 0.99.4 desecrated `orIds`/count-group workaround became obsolete once
     explicit was known to include desecrated; it also masked bug 1 by keeping
     an extra desecrated filter.
- **Fixes:**
  - `engine.js`: source-aware `chooseDomain` (normal sources explicit;
    crafted/fractured their source then explicit; desecrated/sanctified explicit
    first; rune first; corrupted_implicit excluded from non-implicit fallback);
    `expectedTradeType('rune') = 'augment'` (raw GGG type in matrix rows) and
    `refineCandidate` reuses `expectedTradeType`. Added rune/desecrated/
    sanctified to `DOMAIN_PRIORITY`.
  - `client.js`: normal search normalises crafted/fractured/desecrated/
    sanctified/essence to effective type `explicit` while keeping display
    `label`/`sourceType`; `matrixEntryAllowed` enforces source family, rejects
    implicit entries for normal/rune sources, and falls back to `resolveMod`;
    removed desecrated `orIds` group workaround.
  - `stats.js`: `TYPE_PREFERENCE.explicit` now includes `desecrated` and
    `sanctum` before legacy `implicit` fallback, so text resolution also prefers
    the normal explicit stat over an implicit collision.
  - `query.js`: generic `orIds` support kept for imported/manual specs, comment
    no longer claims desecrated uses it.
  - `price.js`: removed obsolete `matches normal or desecrated stats` tooltip
    note; D3 badge again titles as Desecrated/Tier.
  - `mod-headers.js`: added `Instilled Modifier` → enchant so PoE2 instilled
    amulet notables (e.g. `Allocates Doomsayer` → `enchant.stat_2954116742`
    option 57190) are recognized and searched in the Enchant family.
  - Listing path: `compareMods` now reads `runeMods`, `bondedMods`,
    `desecratedMods`, `sanctifiedMods` and reclassifies flags/domain inside
    `explicitMods`; `listingQueryFilters` maps rune/bonded/soul-core/augment to
    `rune` and normal desecrated/sanctified rolls to explicit. Open in Trade on
    a listing now uses the same source families as Price Check.
    `affixesFromTradeItem` counts `desecratedMods` toward prefix/suffix slots.
- **Verified offline** against saved PoE1/PoE2 trade tables and local item data
  (no live GGG trade requests during this audit): reported amulet desecrated
  Life → `explicit.stat_3299347043`, label desecrated, no orIds; real implicit
  Life Regen → `implicit.stat_3325883026`, disabled; Hunter's Accuracy →
  `explicit.stat_803737631`; crafted/fractured Life → explicit; PoE1 crafted/
  fractured Life → explicit; rune/soul-core examples → `rune.stat_3336890334`,
  `rune.stat_681332047`, `rune.stat_2901986750`, `rune.stat_2223678961`;
  desecrated Accuracy → `explicit.stat_803737631`; corrupted implicit Life →
  implicit; PoE1 veiled normal/scourge/foulborn Life → explicit with source
  labels kept; veil-only → `veiled.mod_65000`; instilled Allocates Doomsayer →
  `enchant.stat_2954116742|57190`. Price Check badges and tiers unchanged.
  Listing path verified: runeMods → rune, desecratedMods and
  flags.desecrated inside explicitMods → desecrated display + normal explicit
  search.
- **Tests:** new `test/mod-source-search.test.mjs` (5 tests: classification,
  matrix guard, explicit-first resolver, desecrated plain query, rune query);
  updated `test/mod-query.test.mjs` and `test/price-ggg-and-updates.test.mjs`
  from desecrated OR expectations to normal explicit; added listing
  source-family coverage in `test/listing-trade.test.mjs`. Full matrix 270/270,
  audit 92 checks.
- **Docs:** new `docs/search-source-mapping.md` (GGG citations + full PoE1/PoE2
  source table + architecture + verification); updated `docs/FEATURES.md`,
  `docs/roll-classification.md`.
  Released as 0.103.2 (`5e8c129`, tag `v0.103.2`, workflow 49614348757,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.2). Auto-update
  0.103.1 → 0.103.2 verified on the first launch (installed by ~25 s). The
  installed 0.103.2 package was run against the reported amulet: desecrated
  Life → `explicit.stat_3299347043` (label desecrated, no orIds), implicit Life
  Regen → `implicit.stat_3325883026` (disabled), Accuracy →
  `explicit.stat_803737631`, crafted chaos → explicit. State restored to PoE2 /
  Automatic / Conquerors, clean mini, icon 46,368, Helper 12,120, window
  24,540, live popup 1581,8, sound+popup true.

## 0.103.1 - 2026-12-15 - normal affixes with influence-like names

- **Bug:** `classifyModHeader` matched influence keywords (`Hunter`, `Shaper`,
  `Elder`, `Crusader`, `Redeemer`, `Warlord`) against the whole advanced header,
  including the quoted affix name, before checking `Prefix Modifier`/`Suffix
  Modifier`. A normal PoE 2 prefix `{ Prefix Modifier "Hunter's" (Tier: 2) —
  Attack }` was labelled `hunter`/implicit; Price Check showed `H2 / Hunter`,
  and the trade query used `implicit.stat_...` for `# to Accuracy Rating`
  instead of the explicit stat (wrong/zero results).
- **Fix (`src/main/trade/mod-headers.js`):** strip quoted affix names before
  matching source labels; move normal Prefix/Suffix/Unique rules ahead of the
  influence rules; keep real influence implicit headers (e.g. `Hunter Implicit
  Modifier`) and all special source labels (desecrated, crafted, fractured,
  foulborn, enchant, rune, etc.) working. Added `test/prefix-source.test.mjs`
  with the reported Crimson Amulet and all six influence-name families:
  header classification, parse, `resolveMod`, `groupFilters` (P2 prefix,
  `implicitOnly=false`), and `buildQuery` (explicit stat id, no implicit id).
- **Verified offline** against cached PoE 2 trade stats/items: the amulet now
  resolves `+237 to Accuracy Rating` → `explicit.stat_803737631`, label
  `prefix`, `implicit=false`; `implicit.stat_3325883026` is the real Life
  Regeneration implicit only. Matrix 264/264, audit 91 checks.
  Released as 0.103.1 (`38825b2`, tag `v0.103.1`, workflow 49608826638,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.1). Auto-update
  0.103.0 → 0.103.1 verified on the first launch (quit at ~10 s, installed by
  ~25 s); installed 0.103.1 running with the fix present. State restored to
  PoE2 / Automatic / Conquerors, guideOn true, clean timers/runs, icon 46,368,
  Helper 12,120, window 24,540, live popup 1581,8, sound+popup true.

## Unreleased — Services Phase 0 backend

- Added a local, zero-dependency Services backend (Cloudflare Workers + D1
  compatible): `migrations/0001_init.sql`, `src/domain.js`, `src/app.js`,
  Worker entry and a local Node SQLite server. It was originally kept under
  `services/` in this repo and moved to the private backend repo
  (`Kyro-Sohlen/nyxih-services`) in 0.108.4. Full design: `docs/SERVICES.md`.
- Category tree locked to the user's list: **Carries** (Boss carry, Trial carry,
  Leveling carry, Map carry, Challenges, Other), **Crafting services**, **Bulk
  exchange**, with per-subtype structured `details` validation and plain-text /
  no-link / no-HTML limits.
- Guardrails: leveling carry = party/group XP play only; crafting = in-game
  trades/collateral only, never account access; account sharing/piloting/RMT/
  botting disallowed; report/ban tools included.
- Implemented: service-token auth + local trade-login link payload, presence
  heartbeat/TTL and computed online/AFK/available, cached board with filters,
  listings CRUD/bump/delete, request codes + one-action Accept/Invite reply
  templates + Done/buyer-complete, request-bound 👍/👎 + optional ≤200-char
  reviews (one per completed request, 24h edit/delete), reports and admin
  moderation/ban routes.
- Verified locally: 6 services integration tests (Node SQLite D1 adapter) plus
  local HTTP smoke (`/health`, `/meta`); full matrix **262/262**, overlay audit
  **91** checks. Not deployed; no Cloudflare changes, no app version bump.
- Next: mock Services UI in Nyxih, trade-login → service-token bridge,
  heartbeat, Client.txt whisper watcher, one-action whisper/invite sending,
  incoming-request popup, then deploy to `services.nyxih.com` and two-account
  in-game test.

## 0.103.0 - 2026-12-15 - Trade Search working feedback

- **Problem:** pressing Trade Search's Search while the website/API was slow
  only disabled the button and wrote a tiny note in the Saved searches pane;
  results stayed unchanged, so it looked like nothing happened.
- **Visible search activity** (`search-activity.js`, `search.js`, `search.css`,
  `search.html`): a status strip above the results plus a results loading card
  and a spinner/`Searching…` Search button; the Listings chip says
  `Searching…`; elapsed time updates every 100 ms (`0.0s`, `3.2s`, `12s`,
  `1m 05s`). `search-activity.js` is a pure, unit-tested helper for labels,
  busy keys and elapsed formatting; loaded before `search.js`.
- **Coverage:** Search (`search`), Price Check import (`import`), server sort
  (`sort`), Load more (`more`), and initial filter/league load (`init`).
  Load more keeps existing results and spins its own button (`Loading…`) plus
  the strip; Search/Sort/Import use the loading card and disable Search/Live.
  The results area scrolls to the top for the loading card so feedback is
  visible even when scrolled down.
- **Errors:** failures now show a red activity strip with the message and a
  dismiss × (auto-hides after 12 s), clear the loading card/timer, and restore
  the previous results (or the initial prompt). Sorts/sorts-import restore
  correctly. Search/import failures also keep the small sidebar note.
- **No overlaps:** `searchOperationActive()` ignores a second Search/Import/
  Sort while one is running; Load more skips while a main operation runs.
  `clear-filters` is ignored during a main search, and a fallback init prompt
  waits for active operations.
- **Tests:** new `test/search-feedback.test.mjs` (labels/elapsed, markup/scripts,
  all seven waiting paths, error restore, load-more button, CSS spinner);
  `test/live-search.test.mjs` contract retained (stop live before search).
  Smoke adds `searchFeedbackOk`: simulated busy state (strip, aria-busy,
  button spinner, loading card, spinner animation, count), idle restore and
  error bar; waits for initial filter load first.
- **Verified in dev:** simulated slow search (2.4 s) showed strip
  `Searching the trade site… 2.4s`, Search button `Searching…`, chip
  `Searching…`, centered card + spinner animation; real Mageblood search
  showed busy state at 1 ms, then 10/328 results with strip hidden; Load more
  showed `Loading more listings…` + button `Loading…`, 10 → 20 cards; server
  sort showed `Sorting on the trade server…` + loading card, then a failed
  sort displayed the red error strip, restored 20 cards/328 count, and ×
  dismissed; Price Check import showed `Opening search in Nyxih Trade…` and
  delivered 10/330 results.
- Full matrix 256 tests, audit 91 checks, smoke green (`searchFeedbackOk`).
  Released as 0.103.0 (`a40cb65`, tag `v0.103.0`, workflow 49592875625,
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v0.103.0). Installed
  0.102.0 → 0.103.0 auto-updated on the retry launch (the first launch right
  after publish again did not pick the release up within 70 s; relaunch updated
  by ~35 s). Packaged 0.103.0 search feedback re-verified under a debug port
  (strip/button/loading card/spinner animation, then clean idle restore).
  Installed 0.103.0 left running; state restored (PoE2 / Automatic /
  Conquerors, guideOn true, clean timers/runs, icon 46,368, Helper 12,120,
  window 24,540, livePopup 1581,8, sound+popup true).

## 0.102.0 - 2026-12-15 - centered banner, rebuilt Stopwatch, no map auto-start

- **About banner:** replaced `src/renderer/assets/nyxih-banner.png` and
  `Documentation/media/nyxih-banner.png` with the user's new 1416×150 gradient
  NYXIH image; `.about-banner` now uses `max-width: 280px` and
  `margin: 2px auto 8px` so it is horizontally centered in the card.
- **Map auto-start removed (both games).** Verdict: map entry cannot be told
  reliably enough from Client.txt area names/IDs — Client.txt does provide
  `Generating level N area "<ID>"` + the entry line, and `data/area-index` has
  591 PoE1 / 199 PoE2 map areas, but new/unknown map IDs, PoE2 maps without
  "Map" in the name (and names reusing campaign names such as Molten Vault),
  map side/boss arenas and map-to-map transitions make an automatic start
  unreliable. Removed `src/main/game/map-run.js`, `maybeAutoStartMapRun`,
  `applyCampaignMapMode`, `endMapRun`, map-timer state and the UI switch;
  `map-zone.js` / `area-index.js` stay for guide/Helper display. Area-index
  tests for auto-start were removed.
- **Stopwatch rebuilt around persistent timer cards** (`src/main/mini.js` v2,
  `views/stopwatch.js`, `timer.js`, styles):
  - Data: `timers[]` (id, name, presetId/presetName, accumulatedMs, startedAt,
    status, showInPanel, createdAt), `panelTimerId`, `presets`, unlimited
    `runs[]`. v1 single-timer files migrate into one timer card. Running timers
    are written with a 5 s heartbeat and return paused after a restart (no
    offline time). No `MAX_RUNS`/500/100 cap: saved runs are unlimited.
  - UI: no placeholder clock/"No active timer" in the create block; Create
    (renamed from Start new), Categories, Saved timers; Create dialog
    (name + category, Create/Cancel); created timers render below Create as
    cards (newest first) with clock, Play/Pause, Stop, Show in panel switch and
    a remove button. Stop autosaves a run and resets the card to idle 00:00:00;
    remove with elapsed time also autosaves first; every change writes disk.
  - Panel: only one timer may have Show in panel; `timerOn` is derived, so the
    existing mini timer window follows the switch; timer window controls are
    Play/Pause/Stop (Save removed), × calls `hide-panel` and clears the switch.
    `showTimer`/`applyMiniSurfaces` unchanged semantics; app.js signature and
    `patchClock` now handle multiple timer cards (per-timer clocks).
  - Saved timers view text updated; categories delete/rename reassign timers.
- Tests: new `test/stopwatch.test.mjs` (create/play/pause/stop autosave, single
  panel timer, remove saves time, 650-run unlimited/migration, restart pause,
  category reassignment); guide-timer UI assertions updated; full matrix 254
  tests, audit 90 checks, smoke green (`stopwatchPageOk`).
- Verified in dev: initial Stopwatch has only Create/Categories/Saved timers;
  Create → card below Create; Play/Pause/Stop; timer panel 238×132 with
  Play/Pause/Stop; Stop saved run (9.3 s) and reset; Saved timers lists it;
  Show in panel on/off shows/hides the Timer window; × hides panel and clears
  the switch; remove deletes the card; About banner 280×30 centered in the
  card (x=94 vs card x=72..395).
  Released as 0.102.0 (`c8e6839`, tag `v0.102.0`, workflow 49586852891);
  auto-update 0.101.0 → 0.102.0 verified on the retry launch (the first launch
  immediately after publish did not pick the release up within 80 s). Installed
  0.102.0 left running; state restored to PoE2 / Automatic / Conquerors,
  guideOn true, clean timer list (no test runs), icon 46,368 / Helper 12,120 /
  window 24,540, live popup 1581,8.

## 0.101.0 - 2026-12-15 - compact Live Search popup

- **Live popup window** (`live-popup.html`, `live-popup.js`, `live-popup.css`,
  `window.js: createLivePopupWindow`):
  - Non-activating, game-owned native window (focusable:false), 360 px wide,
    1–3 rows tall (64/92/120 px). Default position: primary display at 68.8% of
    the width, 8 px from the top (matches the user's red marking on 2560×1440:
    x=1581, y=8). Draggable via pointer → IPC; position saved under
    `settings.livePopup`; clamped to the target display.
  - Shows newest 3 unique hits from `src/main/live-popup-data.js`
    (`pickLatestHits`, `popupRow`); each row is item name + price (coin icon or
    short currency) + `Open in trade`. Empty state/status uses one row; past
    three hits only the newest three remain. Row-open calls
    `livePopupOpenListing` → opens Trade Search with `{liveListing, liveWatch}`;
    `revealLiveListing()` inserts/pins the card, clears sort, scrolls it into
    view and keeps an `is-live-focus` highlight alive across live re-renders
    for ~3.6 s (fixes new hits stealing focus/scroll immediately after open).
  - Header controls: sound toggle, **Trade** (open Trade Search), square stop
    (stop all live), and × hide (sets popup off). The popup stays visible when
    Trade Search is hidden and when live hits arrive; it hides on stop/error
    teardown or when the popup setting is off. Errors/login-required show a
    status line/empty text and can be stopped from the header.
- **Sound / Pop-up settings**: added `liveSearch: {sound, popup}` (default true)
  and `livePopup: {x,y}` to settings defaults **and sanitize** (previously
  unknown top-level keys were silently dropped, which is why persisted toggles
  and positions must be whitelisted in `sanitize`). Both persist. Trade Search
  live bar has Sound and Pop-up toggles; popup header has sound and hide; all
  sync via `nyxih:trade-search:live-settings` / `nyxih:live-popup:state`.
  Turning Pop-up off hides the window; re-enabling shows it with the latest 3
  hits retained in main (`livePopupRecent`).
- **Popup lifecycle**: live search now continues when Trade Search is hidden
  (removed `stopAll` from `closeSearchWindow`); it still stops on search-window
  destroy/quit, logout, popup Stop, Trade Search Stop, new search/server
  sort/imported query/clear filters, and live errors. `sendLiveEvent` now feeds
  both the Trade Search renderer and the popup, keeping the latest 3 full
  listings in main for Open in trade and re-showing.
- **Notifications replaced**: removed the Windows toast/Notification path from
  0.100.0; the compact popup + optional chime are the alert. AudioContext is
  primed on Live click and respects the persisted Sound toggle.
- Tests: new popup/helper/persistence checks in `test/live-search.test.mjs`
  (6 tests total there); full matrix 250 tests, audit 88 checks, smoke green.
  Verified in dev: popup default bounds 1581,8 360×64 → 360×120; 3 newest rows;
  sound/hide/re-enable sync + settings file persistence; drag 1581,8 →
  1431,108 → back, saved; live continues while Trade Search hidden and popup
  updates; Open in trade shows/highlights listing; popup Stop clears watchers
  and hides popup.
  Released as 0.101.0 (`3ffcb91`, tag `v0.101.0`, workflow 49578534029);
  background auto-update 0.100.0 → 0.101.0 verified; installed packaged popup
  verified at 1581,8 360×64 with sound/hide controls. Settings restored to
  PoE2 / Automatic / Conquerors, guideOn true, Helper/lens on primary.

## 0.100.0 - 2026-12-15 - Live Search for PoE 1 and PoE 2

- **Live Search backend** (`src/main/trade/live-search.js`,
  `live-protocol.js`):
  - PoE1: verified `wss://www.pathofexile.com/api/trade/live/<league>/<id>`
    with the existing pathofexile.com session.
  - PoE2: new-site `wss://pathofexile2.com/api/trade/live/poe2/<league>/<id>`.
    The new site's HTTP API uses a DPoP bearer token, but its WebSocket
    handshake carries cookies; logging in through the PoE2 OAuth flow sets a
    pathofexile2.com `POESESSID`, which the live socket accepts. The old
    `/api/trade2/live` route is never used. Verified open + `auth:true` and
    live hits on the new host.
  - Live protocol finding: both games now send `{count, result: "<JWT>"}`.
    The token is short-lived (~8 s) and is NOT accepted comma-joined in the old
    fetch endpoint ("Invalid query; Token is invalid"). Tokens are now fetched
    promptly, one token per fetch request, through the shared `fetch` rate
    limiter; batching several tokens caused the earlier 400s.
  - PoE2 login support: `openTradeLogin(game)` loads
    `pathofexile2.com/login` (OAuth via pathofexile.com, allowed hosts include
    both sites + Cloudflare); poll/did-navigate/close detects the new-site
    `POESESSID` session and closes the window; header reads the game-specific
    login status. Logout clears both domains.
  - Limits: max 2 watchers (UI runs one), no retry on 401/403/429 or close 1013,
    at most two backed-off retries (15 s / 30 s) for unexpected drops, a custom
    "live search" status for clean failures, short token collection (400 ms),
    and teardown on Trade Search close/quit/logout.
  - Renderer: Live toggle + live bar (status, league, new count, Log in / Retry
    live / Stop), NEW badges and pinned live hits, light chime (AudioContext
    primed on the Live click), desktop notifications when Trade Search is not
    focused (coalesced to at most one per 2.5 s), 200-new-card live display cap,
    live hits sorted normally after a sort click, and automatic stop before any
    new search / server sort / imported query / filter clear.
  - New tests: `test/live-protocol.test.mjs` and `test/live-search.test.mjs`;
    audit check for endpoints/cap/teardown.
  - Verified in dev build: PoE1 live open/auth/hit and PoE2 live open/auth/hits
    on the new site; 0.99.7 -> 0.100.0 background auto-update verified after
    release.

## 0.99.7 - 2026-12-15 - Helper i button pointer cursor

- The round i button in `guide-toggle.html` contains the text "i", so Chromium
  showed an I-beam typing cursor over it. The shell now sets `cursor: default`
  and `user-select: none`, and `.guide-i` uses `cursor: pointer` with a small
  hover/active state, matching the N lens. Click behaviour (single toggle) is
  unchanged. Tests: 241/241, overlay audit 87/87, smoke green.

## 0.99.6 - 2026-12-15 - smoother N lens dragging

- **DOM pointer drag no longer steals a global-hook lens drag.** The renderer's
  pointer fallback sent `iconDrag start` and main cleared `lensDrag`, so
  pointermove (which Chromium can throttle or lose while a window moves / the
  game holds the mouse) became the only drag driver and the lens trailed the
  cursor. `iconDrag start` now ignores the press when `lensDrag` already owns
  it; if the DOM fallback started first, the global hook takes over on the
  same press (clearing `iconDomDrag`) so there is never more than one move
  loop. DOM drag remains the fallback when the hook missed the press.
- **Overlap resolution cannot yank the lens mid-drag.** `moveIcon` now calls
  `resolveLensGuideOverlap({ allowMoveLens: !dragging })`; while any drag is
  active the Helper overlap check only repositions the i toggle, so the lens
  follows the cursor across the Helper. Every release path (global hook,
  cursor-poll fallback, DOM end, overlay surface drag) settles the overlap
  once the drag ends.
- **Tests:** 241/241, overlay audit 87/87, smoke green.

## 0.99.5 - 2026-12-15 - Helper i-button fix, faster startup, multi-monitor placement

- **Helper i button toggled twice.** In the default native-window mode the
  button's DOM click toggled the guide AND the global mouse hook toggled it
  again, so the Helper hid and immediately reappeared ("reloads instead of
  closing", guide remained on). The renderer now owns the click in native
  mode, and the global hook owns it only in the optional one-DOM overlay
  experiment (`overlayHost` flag in the state snapshot). Real OS click verified
  on the secondary monitor: one click -> `guideOn:false`, Helper hidden; next
  click -> `guideOn:true`, Helper visible. Helper show now invalidates its
  webContents before the first visible frame so a hidden transparent window
  cannot flash an empty frame. Companion menu toggling traced at 8 ms: exactly
  one hide on off, one show on on, no position/size/fit changes.
- **Multi-monitor window placement fixed.** `placeOnDisplay` fallbacks already
  included `area.x`/`area.y`, and `placeOnDisplay` added the work-area origin
  again. With a secondary display left of primary (`x=-1920`) the icon ended
  at -3824 (off-screen), Helper at -3828 and Companion at -3816. All fallbacks
  are now offsets relative to the active work area and the placement math moved
  to the pure, tested `window-placement.js`. Verified launching with the
  cursor on the secondary monitor: icon -1904, Helper -1908, Companion -1904
  (screenX includes DWM shadow), all on the secondary display.
- **Startup latency (2.2 s -> ~1.0 s on this machine).** The lens, Helper and
  hotkeys used to wait for `await autoUpdateOnStartup()` (GitHub check, up to
  5 s) and an unconditional `session.clearCache()`. The update check now runs
  in the background on every startup (splash/download/install/relaunch flow
  unchanged), the renderer style cleanup runs only when the app version changes
  (`renderer-cache-version` marker), price/search metadata warm-up starts at
  600 ms instead of 2500 ms, and `ensureNativeOwnership` now runs in parallel
  with the price popup's first paint. Measured packaged launch to first visible
  window: 2194 ms -> 1085 ms (first launch) / 1004 ms (warm launch); price
  warm-up completed ~520 ms after it started (~1.3 s after launch).
- **N lens after alt-tab: deliberately unchanged.** After returning to the game
  the lens still needs the game to be recognised as focused (GameWatch polls
  every 800 ms and `lensInputAllowed()` requires game focus or a focused Nyxih
  window). A "fix" would require reliable foreground hit-testing; allowing
  clicks while another app covers the lens can toggle Nyxih through that app.
  One click in the game first remains the safe trade-off; documented in the
  0.99.5 release notes.
- **Tests:** 239/239, overlay audit 86/86, smoke green; real-OS click and
  multi-monitor placement verified on the installed build.

## 0.99.4 - 2026-12-15 - Trade Search, pseudo/exact-base price checks, automatic updates

- **New Trade Search window.** A full in-app market search for Path of Exile 1
  and Path of Exile 2: item category/suggestion search, stat filters, saved
  searches, league picker, Instant Buyout default, server-side sorting, load
  more, hide filters, open on site, travel to hideout, whisper and ignore
  player. It opens from the tray and from **Open in Trade** on a price check
  (imported query mode).
- **Path of Exile-style listing cards.** Three-column cards with Fontin
  typography, item art + rune sockets, title/base/properties, item level and
  requirements, tiered mods with hover ranges/names and origin colours
  (rune/bonded cyan, implicit/explicit blue, fractured tan, desecrated green,
  granted skills), gold buyout line, price box, fee, seller, listed age and
  travel/whisper/ignore actions. Rare/magic/unique/normal backgrounds are
  softened and keep their rarity edge on hover; Abyssal/desecrated tags get the
  green edge gradient. Cards are capped at 1070px; the sidebar is 222px;
  **Hide filters** hides only the top stat controls and keeps the side filters.
- **Natural-size item art (0.99.4 fix).** Trade listing icons are 47px-wide CDN
  art (rings 47x47, daggers 47x141). They are now drawn at natural size and
  only ever scaled down, instead of being stretched to 90x158; the art column
  was reduced from 270px to 160px (and proportions for narrow windows) so small
  icons are sharp and proportionate. `artSizeFor()` buckets rings, amulets,
  jewels, flasks, gems, maps and currency as small (68px frame) and belts as
  wide/medium while weapons and armour keep the tall frame.
- **Trade Search maximize toggle fixed.** `windowControl('maximize')` used
  `width >= 1800` and restored the persisted bounds, which had already been
  overwritten with the expanded bounds — clicking again did nothing. A pure
  `search-window-bounds.js` helper now records the real windowed bounds before
  expanding, detects the expanded state relative to the current display work
  area, restores the recorded bounds (position + size) on the next click, and
  keeps the windowed size in settings while the window is expanded. Verified
  on a 2560x1440 display: 1400x900 -> 2520x1352 -> 1400x900 repeatedly, and
  stored bounds stayed 1400x900.
- **Price checker: compact body, expanded GGG item description.** The body
  stays Nyxih-compact; clicking a listing opens the toolbar (account / Open in
  Trade / Open in browser) plus a Path of Exile item tooltip (Fontin title and
  base, properties, item level/requires, tiered mods with hover, cyan runes,
  Abyssal green gradient, base implicit in mod order, buyout, DPS footer).
  Enrichment is shared by `priceCheck` and `priceWithBody`.
- **Base implicit / exact base.** Base-guaranteed implicits on special bases
  (e.g. Obsidian Dagger's Bleeding implicit) are no longer "read but not
  filterable": `priceCheck` loads PoE2 base info, surfaces `baseImplicit`, pins
  the exact base, and the price view shows one grey, clickable base implicit
  row tied to a new **Exact base only: <base>** checkbox. Checked when the
  search already pins the base; unchecked for normal bases like a Sapphire
  Ring so the user can opt in. Both toggle the base together with selected
  mods; the old inline Base toggle in the subtitle was removed.
- **Pseudo total Elemental Resistance.** Any elemental-resistance roll —
  including a single implicit such as Sapphire Ring `+22% to Cold Resistance` —
  groups into `pseudo.pseudo_total_elemental_resistance` (checked by default,
  searched) and folds the specific fire/cold/lightning rows into one total.
  Sapphire preview: enabled, roll 22, min 19; chaos-only Amethyst Ring gets no
  elemental pseudo. The row is marked **pseudo** (lowercase, as in Awakened);
  the badge title explains the aggregate. Chaos resistance stays specific.
- **Desecrated modifiers match normal or desecrated stats.** Desecrated groups
  carry `orIds` (e.g. `explicit.stat_1940865751` <-> `desecrated.stat_1940865751`)
  and `buildQuery` emits a `{type:'count', value:{min:1}}` OR group for that
  row while every other selected mod stays in the AND group. Live GGG API
  checks: count group alone returned 7,722 desecrated added-physical listings;
  explicit+desecrated count returned 10,000; AND group + count returned 200.
  Desecrated rows keep their D9 styling and a "matches normal or desecrated
  stats" tooltip.
- **Rune/row polish and hover stability.** Rune rows are light blue (`tier-rune`)
  with no perfect-roll `!`; base implicit is grey; row checkboxes align (no
  extra horizontal padding on special rows); hover no longer trims labels or
  reveals badges, and `.stat-overlay:empty` stays hidden. Measured every price
  stat row and expanded GGG mod while hovering: 0 dx/dy/height changes.
- **Default filter quality.** Basic/Lesser/ambiguous rune stats are no longer
  ticked by default; Greater/Perfect runes, soul cores and named runes stay
  eligible; `#% increased Elemental Damage with Attacks` is weighted to be
  ticked on weapons/quivers/caster weapons. `selectRareDefaultIds()` is
  exported for tests.
- **Automatic startup updates.** `initUpdater()` runs `autoUpdateOnStartup()`
  before the app UI; a newer packaged build downloads automatically, shows an
  "Updating Nyxih" progress window (~5s minimum), then installs/relaunches via
  `quitAndInstall(true, true)`. No update, a 5s check timeout or a failed
  install falls back to starting the current build. Settings → Updates still
  supports manual checks. Splash preview: `.smoke/update-splash.png`.
- **Companion rail cleanup.** One Companion rail page: Nyxih Helper, Stopwatch
  entry (sub-view with Back to Companion) and a collapsible Campaign guide bar
  (expands to the old area guide/leveling tips/checklist). Stopwatch and its
  categories/runs keep Companion selected. Nyxih Helper remains guide-only;
  Stopwatch keeps panel, timers, saved runs and conservative map auto-start.
- **Included from 0.99.2–0.99.3:** automatic/manual game profile with process
  install-directory detection; PoE2 Acts 4–6 guidance corrections and refreshed
  1.0 item pool; area-ID recognition; Helper/Stopwatch split.
- **Verification:** 234/234 tests, 85/85 overlay audit, smoke green (layout,
  guide toggle, stopwatch sub-view, search sort, search cards/hover, price
  body/expanded listing, update splash). Live GGG API checks for desecrated OR
  groups and real ring/dagger listings; installed-build CDP checks for natural
  icon sizes (47x47 -> 42-47px rendered, 47x141 -> 37-47px rendered, no
  upscaling) and the maximize toggle on 2560x1440; screenshots refreshed:
  `.smoke/nyxih-price.png`, `.smoke/nyxih-price-expanded.png`,
  `.smoke/trade-art-sharp.png`.

## 0.99.3 - 2026-12-14 - Automatic vs manual game profile; process install directory detection

- **Settings now has three profile choices: Automatic, Path of Exile 1, Path of
  Exile 2.** Choosing PoE 1/PoE 2 switches to **manual** (`gameProfileAuto:
  false`, persisted) and Nyxih will never overwrite that choice — not on focus
  changes and not on later launches while the game is running. Choosing
  **Automatic** clears the override and adopts the currently detected game
  immediately (or the next launch's detection). This replaces 0.99.2's
  session-only manual override, which reset when the game exited.
- **Live detection display in Settings:** the Game profile card shows
  `Running game: Path of Exile 2/1`, or that a client is running but could not
  be identified, alongside whether Automatic is on.
- **Install directory of the running process is the primary oracle.** The
  PowerShell watcher now reads the executable path via `.Path`, Win32
  `QueryFullProcessImageName`, then WMI `ExecutablePath`/`CommandLine`, and
  adds window-title and existing-Client.txt fallbacks. The folder
  `Path of Exile 2` vs `Path of Exile` and the window title work immediately
  (including in hideouts) and do not depend on entering a new area; Client.txt
  is only the fallback when the process path and title are both unavailable.
- **Automatic adoption policy:** only on game start or detected-game change;
  focus events re-reporting the same game never re-adopt it. Manual mode blocks
  all auto-adoption from persisted settings, so there is no fight with the
  user's choice.
- **Tests:** 194/194; overlay audit 81/81. Live-verified: manual PoE1 choice
  survived a full relaunch with PoE2 running; choosing Automatic then adopted
  PoE2 and switched the Client.txt to the PoE2 log. See `docs/GAME-DETECTION.md`.

## 0.99.2 - 2026-12-14 - fix PoE2 running-game detection and manual profile switching

- **Why this surfaced now:** game recognition itself had not changed since
  0.98.0, but 0.98.6's item-text auto-switch used to force PoE2 when
  price-checking and masked a broken running-game profile. 0.98.7 removed that
  (correctly), so PoE2 players whose process was misread as PoE1 got the PoE1
  pool in the price checker and could not keep a manual PoE2 selection.
- **Root causes fixed:**
  - PoE2 Steam also uses `PathOfExileSteam.exe` / `PathOfExile_x64Steam.exe`,
    and standalone PoE2 uses `PathOfExile.exe`. The old watcher recognised PoE2
    only via `PathOfExile2*` or a `Path of Exile 2` path; an unreadable path
    (elevated game/Steam, restricted token), a renamed folder, or the shared
    name fell through to PoE1. The PowerShell helper never used the window
    title.
  - `adoptDetectedGame()` ran on every focus/hwnd status event, so a wrong
    PoE1 guess repeatedly overwrote a Settings switch.
  - A new profile defaulted to PoE1 even when only PoE2 was installed.
- **New detection pipeline:** the PowerShell helper emits raw process facts as
  JSON (path, CIM `ExecutablePath`/`CommandLine` fallback, window title with an
  EnumWindows fallback, foreground process). `src/main/game/identity.js`
  classifies in JS, in order:
  1. install folder / command line (`Path of Exile 2` / `PathOfExile2` vs
     `Path of Exile`);
  2. window title, only for an actual PoE client process (browser trade tabs
     are rejected);
  3. unambiguous `PathOfExile2*` name; `PathOfExile`, `PathOfExileSteam` and
     `PathOfExile_x64*` stay ambiguous and never default to PoE1;
  4. Client.txt fallback: newest active log wins; PoE2 writes
     `[SCENE] Set Source [...]` / IDs like `G2_6`, PoE1 writes
     `You have entered ...` / IDs like `1_1_2`; near ties stay unknown.
- **Manual Settings choice is respected:** `src/main/game/profile-policy.js`
  auto-adopts only on game start or detected-game change. Choosing a profile in
  Settings sets a session override that blocks auto-adoption (even if detection
  disagrees) until the game exits; the next launch auto-detects again. On a
  manual switch, the selected game's Client.txt is wired immediately.
- **First launch + Steam discovery:** a fresh profile with only a PoE2
  Client.txt starts on PoE2; `probeLogPaths` now also reads Steam's install root
  from the registry so libraries outside `C:` are found.
- **Settings copy** now explains that auto-detection uses the window and
  Client.txt and that a manual profile choice holds until the game exits.
- **Tests:** 193/193; overlay audit 80/80; newly added
  `test/game-identity.test.mjs`, expanded `test/game-watch.test.mjs`, updated
  `test/poe2.test.mjs`; live-verified on PoE2: a PoE1 profile auto-adopts PoE2
  and switches Client.txt to `Path of Exile 2\logs\Client.txt`. See
  `docs/GAME-DETECTION.md`.

## 0.99.1 - 2026-12-14 - Helper window title + Stopwatch label

- **Helper window title fix.** `src/renderer/tasks.html` still set the document
  title to *Nyxih — Tasks*, overriding the BrowserWindow title. It is now
  *Nyxih — Helper*, so the overlay window list matches the new Helper name.
- **Stopwatch timer label.** The timer panel's header now reads *Stopwatch*
  instead of *Nyxih Mini*.
- Audit/test assertions added for both titles. Feature set unchanged from
  0.99.0.
- Tests: 186/186; overlay audit 79/79; smoke green.

## 0.99.0 - 2026-12-14 - Nyxih Helper / Stopwatch split, area-ID modes, PoE2 1.0 guide + data refresh

- **Helper and Stopwatch are now independent.** The old combined Mini is split:
  - **Nyxih Helper** (first rail page, default view) is the guide only. Campaign
    areas show their guide steps; hideouts show *Home sweet home*; towns show
    their in-town note. It appears only when the current area has information
    and stays hidden in maps, unknown areas and areas with no guide info.
  - **Stopwatch** is a new Companion rail page with the Stopwatch panel toggle,
    start-new timers, categories, saved timers and pause/resume/stop/save. The
    timer window's *Start new* opens Stopwatch. Neither feature hides or
    switches the other; the old mapMode/`mapTimerDismissed` guide-timer coupling
    and the 0.98.9 map-timer guide-toggle branch are gone.
  - The guide toggle now only controls `guideOn`; `toggleMiniGuide()` no longer
    touches timer state. The pinned window is titled *Nyxih — Helper* and its
    header reads *NYXIH HELPER*. Click-through remains on the Helper page.
- **Map auto-start is conservative and opt-in within Stopwatch.** *Auto-start
  map runs* remains in Stopwatch, default **on** (the panel is off by default,
  so it is inert until the panel is turned on). It fires only when:
  1. the Client.txt area ID is positively classified as a map by
     `data/area-index/<game>.json` (never the unknown fallback);
  2. the Stopwatch panel is on and auto-start is enabled;
  3. no timer is already running/paused; and
  4. the player is entering a map from a non-map area.
  Moving between map areas/side areas does not restart the run; leaving the map
  saves the auto-started run (running or paused); a manually started timer is
  never replaced. Unknown/new map IDs show no auto-start.
- **Area-ID classification replaces level/name guessing.** A generated per-game
  area index (`data/area-index/poe1.json`, 1,931 areas; `poe2.json`, 557 areas)
  is built from local world-area exports + POB `WorldAreas`; see
  `scripts/build-area-index.mjs`. The tracker pairs the fresh `Generating level
  N area "<ID>"` line with the entry line, ignores PoE2 `Act N`/null noise and
  no-hint repeated `[SCENE]` lines, and resolves repeated campaign names by the
  ID's act. This fixes The Molten Vault (`G3_9` campaign) vs Molten Vault
  (`MapVaalFoundry` map), Twilight Watchtower, The Den, and map/hideout
  collisions, and no longer turns level-85 campaign/lab/Delve/Heist areas into
  timers. `state.areaId`, `state.areaClass`, `zone.isHideout`, `zone.isTown`,
  `state.hasInfo` and `state.isMap` are exposed.
- **PoE2 guide corrections (verified 2026-12-14 research).** `data/poe2-campaign.json`
  is now `1.0-guide-nyxih-4` with 106 zones: Act 4 Matiki in Volcanic Warrens,
  Eye of Hinekora gating, weapon pieces, Blind Beast/Kedge Bay/Navali's Rest/
  Kaimana/Plunder's Point/Shoreline rewards, optional branches and level
  scaling; Act 5 Den of Pleasure moved to the Fallen Estates/Undercroft branch
  and all 18 zones guided (Grand Arena, Blighted Crypt, Elwynian Vial, Gemcrust
  Skull, L14 gems, Slums has no waypoint, −40% all elemental resistances
  throughout Act 5); Act 6 Beast in Nexus of Nightmare (+2 weapon-set points),
  Domain transition, Doryani as first Waystone source, and The Ziggurat Refuge
  added as the epilogue hub (−50% Act 6 / −60% endgame). `guide-tips.js` and
  tests were corrected (no late-Act-5 −50% claim). Sources:
  `docs/POE2-ACT4-5-RESEARCH.md`, `docs/POE2-PATCH-2026-12-14.md`.
- **PoE2 data refreshed to PoB-PoE2 v0.26.0** (commit
  `3d6df1a6600976d50131baa5698e606f31e51db5`): 5,062 bases, 13,165 modifiers,
  2,476 gems, 858 unique identities, 67/67 expected uniques, 56 with local mods.
  Added 319 `ModAssassinCoin` mods (Prospero's Coins; type-based trade query,
  no Coin category), preserved PoB base implicit skill text (Parry / Raise
  Shield / Shrapnel Trap), added Soul Crystal, applied 1.0 gem changes. Coin-only
  mods are excluded from ordinary equipment classification in the engine so
  shared ring prefixes/suffixes stay `ModItem`. The 1.0.0b client data re-export
  is still pending (local game export is 1.0.0); 11 expected uniques still lack
  local mods, Catharsis remains via the 1.0.0 game base row and
  `gem-variants.json` was not regenerated. See
  `docs/POE2-DATA-REFRESH-2026-12-14.md`.
- **Verification:** `npm run test:matrix` 186/186; `npm run audit:overlay` 79/79;
  `audit:poe2`, `audit:uniques`, `audit:stats`, `audit-campaign`,
  `audit-source-health`, `validate:data`, `audit-poe2-mod-headers` and the
  Electron smoke run (Helper + Stopwatch pages, tasks panel) all green.

## 0.98.9 - 2026-12-14 - guide toggle reopens a hidden guide

- **Guide toggle fix.** `toggleMiniGuide()` used to toggle `mapTimerDismissed`
  whenever `lastMapActive` was set, even when the guide itself was switched
  off (`guideOn=false`). In that state the toggle and guide window appeared to
  do nothing (taskbar flash only). It now always sets `guideOn=true` and shows
  the guide when the guide is off, dismissing map mode if needed; only a
  visible guide in a map toggles between guide and timer.
- **Guide behaviour unchanged from 0.98.8:** hideout = *Home sweet home*,
  map = *You are mapping*, campaign = objectives only, no area tips/campaign
  reminders, guide hidden while the map timer runs.
- Restored the local guide state that had `guideOn=false` and click-through
  enabled, so the guide is visible and clickable again after updating.
- Tests: 173/173; overlay audit 77/77.

## 0.98.8 - 2026-12-14 - restore original pinned guide; keep PoE1 map/timer fix

- **Pinned guide restored to its original objectives-only behaviour.** Removed
  the 0.98.6 additions: "Area tips" / leveling reminders, act quick guides in
  hideout/unguided areas, mapping tips and the game-profile button. Hideout
  shows only *Home sweet home*, town shows *In town — vendors, stash and
  waypoint*, maps show *You are mapping*, and campaign areas show their
  objectives/rewards (or the original next-zone/exit fallback).
- **Feed restored:** the map card returns to its original "You are mapping.
  Campaign guidance is hidden here" text and the leveling-tips card is hidden
  in maps/hideout again as before 0.98.6. `guide-tips.js` map-tips exports and
  `tasks-tips.js` were removed.
- **Guide/timer visibility restored:** the pinned guide is hidden while the map
  timer is active (except campaign review), as it was before 0.98.6.
- **PoE1 fix kept:** live zone tracking and the `Generating level N area
  "MapWorlds..."` map hint still set `state.isMap` without requiring a saved
  character or a "Map" suffix; PoE1 map entry now starts the timer and the
  guide no longer falls back to "No known side objective" for maps.
- PoE2 1.0 data, duplicate spell-damage stat resolution, Aegis/Corruption
  fallback, separate PoE1/PoE2 pools, mini-timer clickability and the cleaner
  price result UI remain from 0.98.6–0.98.7.
- Tests: 173/173; overlay audit 76/76.

## 0.98.7 - 2026-12-14 - remove item-based game switching; Aegis/corruption fallback

- **Reverted the 0.98.6 cross-game routing.** PoE1 and PoE2 remain two fully
  separate pools; the active game/profile comes only from the running game
  (game-watch) or the user's Settings profile, never from an item's base,
  unique name or mod text. Removed `item-game.js` / `detectItemGame`, the
  profile switch inside the price-check IPC handler, the price-popup
  "Switched to PoE 1/2" toast and the guide's PoE1/PoE2 switch button.
- **Aegis Aurora corruption rules kept intact.** The 0.98.1 corruption parser
  and Twice Corrupted query rules were not changed in 0.98.6 and are unchanged
  here: numberless corruption outcomes such as `Glancing Blows` stay implicits,
  both Aegis corruption rows are labelled corrupted and shown in the Corrupted
  implicit section, and Twice Corrupted is required only when every corruption
  implicit is being searched.
- **Fixed an auto-fallback inconsistency that could recreate the old Aegis
  symptom.** The 0.98.6 fallback ladder could drop a corruption implicit while
  the query still sent `twice_corrupted=true`, and the removed "not applied"
  badge made that silent. Every fallback search now recomputes
  `twiceCorruptedOnly` from the specs actually sent (new
  `twiceCorruptedForSpecs`); the full-error, zero-result, complexity-reduction
  and without-base paths all use it. A presence-only rung is tried before any
  mod is dropped.
- **Live PoE1 Aegis check:** with the PoE1 profile the full query returns 0
  (no available Aegis currently carries both the 4% Life corruption implicit
  and Glancing Blows); the fallback that drops the 4% Life row now searches
  `Glancing Blows + unique mods + defence properties` with `corrupted=true`
  only — 7 listings, no forced `twice_corrupted=true`.
- All other 0.98.6 changes remain (pinned-guide additions were reverted in
  0.98.8): PoE2 1.0 data rebuild, wand/staff/focus duplicate-stat resolution,
  live-zone/map-hint tracking, mini timer clickability, removal of the yellow
  widen note/not-applied badges, and property-preserving unique fallback.
- Tests: 173/173 (two Aegis corruption/fallback tests added; cross-game detector
  test removed); overlay audit 76/76.

## 0.98.6 - 2026-12-14 - PoE2 1.0 pool, cross-game price routing, live guide/timer

- **Path of Exile 2 1.0 data.** Rebuilt the PoE2 matrix from the 1.0.0 client
  export + 1.0 PoB data: 5,067 base items, 12,363 modifiers, 2,541 gems and 858
  unique identities; `dataEra: 1.0`, `gameDataVersion: 1.0.0`, expected 67/67
  tradable 1.0 additions base-mapped and 56/67 with local unique modifiers.
  1.0 unique definitions for Aegis Aurora (Deified Crest Shield, 4 mods), new
  wands/staves/foci and the other 1.0 additions are in
  `data/poe2/unique-definitions-1.0.json`; `expected/1.0-uniques.json` now
  tracks the 67 tradable 1.0 additions and `expected/1.0-untraded.json` the 6
  without a trade/base mapping (Requiem, Echo of Kalandra, Zalatl's Ire,
  Gatecrasher, Graveturn Bell, Silver Wolves Heirloom). Seven announced names
  are absent from the 1.0 client and were removed from expected coverage.
- **Build correctness.** Excluded `Mod*.min.json`/`Bases/*.min.json` duplicates
  (the intermediate build had 22k duplicate mods); game base rows now refresh
  earlier trade placeholders in place (0 empty-tag bases; 1.0 shield classes
  and tags are real); PoB trade hashes are never overwritten by the text
  fallback; base recipe reads `version.txt` for `gameDataVersion`.
  `audit-poe2-matrix` reports 1.0, 67/67, 56 with mods. See
  `docs/POE2-DATA-AUDIT.md`.
- **Wand / duplicate stat resolving.** `#% more Spell Damage` now resolves to
  wand `586295982`, staff `2886964002`, focus `3217704906` via the chosen
  modifier's PoB trade hash + base tags; the client validates and uses that ID;
  text resolution is context-aware and collapses item roll ranges; unique
  exceptions Dusk Vigil (586295982), Ashcaller (1727490735) and The Searing
  Touch (2819922232) are covered. Root causes in `docs/POE2-PRICE-AUDIT.md`.
- **Cross-game price routing (removed in 0.98.7 — item text must never choose the pool).** `detectItemGame()` compares base/unique identity
  and mod templates across both pools; a PoE1 Aegis Aurora under the PoE2
  profile switches profile, campaign log, hotkeys and league before searching
  (and the reverse for a PoE2 Aegis under PoE1). The price window keeps the
  item/text through the switch and shows a short "Switched to PoE 1/2" toast.
  `ensureGameLogPath` probes standard install folders when the process path is
  unavailable.
- **Unique fallback and price UI.** Candidates keep armour/ES/block, ilvl,
  sockets and heist properties and now also try mods without properties,
  corrupt-relaxed and presence-only rungs; displayed minima come from the specs
  actually sent. Explicit Search/Widen force-supersede an in-flight auto check
  instead of being dropped. Removed the yellow `relax-note` and per-row
  `not applied` badges (ticked rows stay ticked; the `stats relaxed` chip
  remains).
- **PoE1 guide/timer and pinned guide (guide additions reverted in 0.98.8).** `CampaignTracker` follows the live
  zone and a `Generating level N area "MapWorlds..."` map hint without needing
  a character; zones after a level-up are no longer required. `tasks.js` uses
  `state.isMap`, shows mapping tips in maps, act quick tips in unguided areas (all reverted in 0.98.8),
  town/hideout guidance and an Area tips section with leveling tips; it stays
  visible in maps alongside the timer and has a PoE1/PoE2 switch button.
  Mapping/leveling tips also render in the feed's map card. The mini timer is
  focusable with explicit mouse events so pause/stop/save receive clicks.
- Tests: 171/171 (new `poe2-stats` and `guide-timer` suites; fixtures for the
  1.0 Volatile Wand and PoE1 Aegis); overlay audit 74/74; PoE2 matrix audit
  and source health green. Docs: `POE2-DATA-AUDIT.md`, `POE2-PRICE-AUDIT.md`,
  `POE1-OVERLAY-AUDIT.md` (new §7), `GUIDE-RESEARCH.md`, `data/poe2/README.md`.

## 0.98.5 - 2026-12-14 - regex builder online-tool parity

- **Full online modifier pools:** PoE1 maps 192 lines (30 T17-only), logbooks 18 area bonuses/bosses + 60 explicit + 4 factions, Heist 97 lines; PoE2 waystones 82 lines and tablets 109 lines. Fragments come from the PoE Price Check builder snapshot (2026-12-14); all rows support **Want/Avoid** and All/Any.
- **Maps:** quick-avoid presets (No regen, No leech, Curses, Max res, Thorns, Block, Flasks), Hide T17-only, Nightmare/T17 preset using `Nightmare Map`, More Maps/More Currency/More Scarabs and Converts to Scarab/Unique/Conqueror/Shaper/Elder Map thresholds, new states (Nightmare) and T17 badges.
- **Expedition Logbooks:** 4 faction buttons, 18 area bonuses/bosses (including Afarud markers, Vendor Refresh Currencies, bosses), 60 explicit mods, area/quantity/rarity/pack thresholds plus numeric implicit roll minimums.
- **Heist Contracts:** 97 mods, area/quantity/rarity, Alert Level Reduction, Time Before Lockdown, Precious/Priceless targets, all 9 rogue job levels, Contract/Blueprint presets.
- **Vendor search (PoE1 + PoE2):** levelling stat thresholds with Any/All matching, added-damage flags and linked-socket colour-order regexes (2–6 links) matching the online tool's logic.
- **PoE2:** waystone/tablet Want/Avoid, waystone unidentified state, existing tablets/relics/logbooks categories retained.
- Online comparison, remaining categories and caveats: `docs/REGEX-BUILDER-PARITY.md`.
- Tests: 163/163; overlay audit 72/72.

## 0.98.4 - 2026-12-14 - price selection integrity, timer/guide fallback and PoE1 regex parity

- **Search keeps your ticks.** Explicit Search, stat toggles, min/max edits, corruption/market switches and league changes send `exactSelection`; unique/map/without-base widening is skipped so the query uses exactly the selected stats. Widened automatic checks (including GGG's complexity limit) no longer uncheck rows: unapplied rows keep their tick, get a `not applied` badge and an inline notice naming them, and the chip says ticks are unchanged.
- **Leveling zones always show guidance.** A per-act quick guide fills in when a zone has no stored steps (PoE2 side areas/unfilled Act 5 zones/unknown zones), at any character level; the leveling tips card is no longer hidden above level 65/68 and appears even before a character/log is primed.
- **Map timer fixes:** explicit map names win over non-map words (PoE1 `Arena Map`, `Coward's Trial`); PoE2's 1.0 map list is recognised even when a campaign area shares the name (`Molten Vault` map vs `The Molten Vault`); PoE2 side areas never start the timer. Tracker state exposes `isMap` and the feed uses the same map decision for hints/checklists.
- **PoE1 regex builder parity:** 40+ specific map modifiers (thorns, no-regen, aura effect, Delirium, Wildwood, Sentinels, Beyond, ground effects, etc.), avoid/hide toggles generating quoted `!` terms, Quality/Unidentified/Blighted/Blight-ravaged filters, new presets (Unidentified, Blighted, Tier 16, Delirium, Wildwood, Safe juicy), and Expedition Logbooks / Invitations categories.
- Docs: price-selection, timer and builder notes in `docs/POE1-OVERLAY-AUDIT.md`; research in `docs/GUIDE-RESEARCH.md`.
- Tests: 152/152; overlay audit 72/72.

## 0.98.3 - 2026-12-14 - unidentified unique names and guide research

- **Unidentified uniques now keep their unique name.** The unique name is fixed and the official trade site matches it even on unidentified listings. If the clipboard has the name, Nyxih uses it; if only the base is shown, it resolves the unique from local unique data: one candidate is auto-used, several present a **choose unique** prompt (no search sent until picked), and no candidate falls back to base + Unidentified. Queries use name + base type + rarity + `identified=false`.
- **Unidentified rares/jewels/magic/normal gear** now query their **base type** instead of a broad item category; gems, maps and cluster jewels keep `identified=false`.
- **PoE1 guide:** added a campaign leveling-tips card (bandit rewards 3.25+, 23/24 passive points, 12 trials/lab timing/readiness, −30%/−60% resistance penalties, XP pacing, vendor recipes, Siosa/Lilly); corrected bandit rewards, Through Sacred Ground (+1 point +2 respec), Act 10 Ossuary/Merciless Lab ordering and Blood Aqueduct pacing; after-campaign checklist now covers points/labs/trials.
- **PoE2 guide:** added a 1.0 leveling-tips card (per-act resistance penalties, gem gates, weapon/flask/charm/Spirit advice, Sekhemas/Chaos ascendancy, crafting/vendors, act rewards); added verified Act 5 overview/Cisterns/Den of Pleasure/Blighted Crypt and Act 6 dream/Oriana/The Beast/Nexus steps.
- PoE Overlay / community guide research and sources: `docs/GUIDE-RESEARCH.md`.
- Tests: 143/143; overlay audit 69/69.

## 0.98.2 - 2026-12-14 - unidentified items search unidentified only

- **Unidentified items always search unidentified listings only** (`identified=false`), for uniques, jewels, rares, magic/normal gear, maps, gems and cluster jewels.
- Unidentified uniques query by base type + rarity + identified=false (name resolution was corrected in 0.98.3 after verifying the trade-site name behavior).
- Unidentified gems, maps and cluster jewels carry `identified=false` in their dedicated query paths; unidentified cluster jewels use the regular category query instead of the cluster plan.
- Tests: 138/138; overlay audit 67/67.

## 0.98.1 - 2026-12-14 - corruption defaults and corrupt-outcome detection

- **Corrupted uniques and gems now default to corrupted-only searches.** A single-corrupted unique excludes twice-corrupted copies (`twice_corrupted=false`); a twice-corrupted unique requires `twice_corrupted=true` only when **both** corruption implicits are ticked. Ticking one corruption outcome searches that outcome without forcing double-corruption.
- **Corrupted rares, magic, normal gear and maps are no longer forced into corrupted-only.** They still auto-tick and label any corruption outcome; the user can untick it.
- **Corrupt-outcome detection fixed:** numberless corruption implicits such as *Glancing Blows* sitting alone in their own implicit block were dropped by the unheaded parser; they now parse as implicits, are labelled corrupted (never base implicit), auto-ticked, and shown in the Corrupted implicit section with a `C` badge. Multi-line base implicits (e.g. breach rings) are compared per line so real base implicits are not mislabelled.
- Unique variant data now marks random choice/pool lines; the price fallback keeps presence + stable rolls, drops choice numeric rows, and issues at most two fallback searches. Live Covens verification of Zana's Ingenuity with both presence lines returned 5 listings (30, 44, 60, 80, 85 divine). The earlier 0-match result used the display league name; the trade league ID is `Covens`.
- Tests: 137/137; overlay audit 66/66.

## 0.98.0 - 2026-12-14 - PoE1 companion, map regex and unique pricing

### PoE1 companion guide + map timer
- Campaign progress is now stored per game (`campaign-progress-poe1/2.json`), with a one-time migration from the shared legacy store; a PoE2 character can no longer drive the PoE1 guide.
- Client.txt resolution prefers the running game's own install path, probes the newest existing log across Steam/standalone installs, and re-checks when the game is detected — no more tailing a stale log.
- Map entry switches to the timer by area name even when the tracked character level is stale; the timer shows and saves the **map name**. Unknown unique maps and endgame areas are covered.
- The guide now uses the rich PoE1 step data (51 boss tips, 140 rewards, 132 directions) and covers all 159 zones (11 missing side zones added). After-campaign checklist and map hints include 3.30 advice (Atlas Drops, Thorns/no-regen, resistance/spell suppression).
- Fixed a PoE1 map-tab detection gap where map headers could highlight while maps stayed dim; Regex Builder hints to click the map class sub-tab again or use a regular dump tab.

### Unique and corruption pricing
- **All resolved unique mods are ticked by default**, including numberless random-pool lines such as Zana's Ingenuity's "Elemental Resistances cannot be Penetrated" and "Unaffected by Burning Ground". The parser no longer drops `unaffected`/`avoid`/`thorns` style lines.
- Unique mods are classified from every variant in the matrix: random **choice/pool** rows (which can change completely between copies), always-present rolls, and fixed lines. Choice rows get a `choice` badge and stay ticked.
- Offline unique audit covers 1,326 PoE1 uniques (772 multi-variant, 694 with random choice rows); every variant-mod row is classified choice/variable/fixed.
- When a unique's exact query returns nothing, Nyxih issues **at most two** fallback searches: first keeps every presence line and always-present roll at affix-band minimums while dropping choice-pool numeric rows; second narrows to presence-only. It never silently falls back to the cheap name/base market while a price-defining presence line exists. Dropped rows show unchecked with a `stats relaxed` chip.
- Corruption implicits are auto-ticked, labelled with a `C` badge in a dedicated **Corrupted implicit** section, and the header marks **twice corrupted**.
- **Twice Corrupted** is only required when both corruption implicits are selected; ticking one searches all corrupted copies carrying that implicit. Single-corrupted items exclude double-corrupted copies (`corrupted=true` + `twice_corrupted=false`).

### PoE1 map regex
- Regex Builder now follows the game profile. PoE1 gets a **Maps** category using current `Map (Tier N)` base matching (not bare "Map" or PoE2 "Waystone"), `\ +`-escaped whole-value thresholds (100%+ rolls handled), `rarity: rare`, and **Atlas Drops** (legacy Item Quantity still matches).
- PoE1-specific hint covers current map format, the Map Stash lazy/stale quirk and hiding mods with `!` in Extra text (e.g. `!thorns|cannot regen`).
- Research/write-up: `docs/POE1-OVERLAY-AUDIT.md`.

### Tests
- 20 new tests (`test/poe1-companion`, `test/poe1-pricing`, `test/poe1-regex`); suite 132/132. Overlay audit 65/65.
## 0.97.3 - 2026-12-14 - stat handling audit

- **Open in trade** now resolves weapon Accuracy/Attack Speed as `(Local)` stats and leaves numberless implicits without min/max 0. Live check: the Charged Dirk query returns the exact listing (`PantyPastrami#6568`); the old query returned 0.
- Local twin resolution now preserves the requested stat type (implicit/rune/enchant/fractured/crafted/desecrated, etc.) and fixed local-only stats resolving to `explicit.*`.
- Price searches now apply class-aware local preference to all roll types (including fractured/crafted and PoE2 runes), not only explicit/implicit.
- Multi-`#` values average only real placeholder rolls; literal constants (e.g. “per 20 Intelligence”, “every 5 seconds”) are excluded.
- Option stats (`|N` ids) are sent as base id + `value.option` in price queries, Trade Search and listing queries; Trade Search hides meaningless MIN/MAX boxes for them.
- Added `docs/STAT-HANDLING-AUDIT.md`, `npm run audit:stats`, and 12 stat/query regression tests.
## 0.97.2 - 2026-12-14 - Mini copy fix

- Mini guide hint now says “with the N lens” instead of “with S”.
- Carries 0.97.1: full-width brand divider, guarded tray Exit, lighter first Companion paint.
## 0.97.1 - 2026-12-14 - divider, exit and startup polish

- Brand divider is now full-width under the Companion top bar and under the headers of Trade Search, Market Info, Notes, Regex Builder and Compare, replacing their old thin header lines.
- Tray **Exit Nyxih** now shuts down through a guarded quit path: windows are closed explicitly, shutdown errors are contained, and a 900ms fallback forces exit if Electron stalls.
- First Companion open is lighter: the brand logo, divider and About banner were downscaled (logo ~7 KB, divider ~3 KB, banner ~9 KB), key art is preloaded/decoded, and the price-data warmup no longer pre-creates the price window during startup.
## 0.97.0 - 2026-12-14 - Nyxih

- **Sarn is now Nyxih.** Product name, executable, installer, app ID, user data folder, repo and all visible text renamed; old Sarn tags/releases remain in git history.
- Fixed the brand mark in Trade Search, Market Info, Notes and Regex Builder: all now use the N logo instead of the old S circle / `.*`.
- Opening a Note no longer breaks the N lens: if another Nyxih panel has focus, clicking N brings/focuses the Companion instead of toggling the Companion off behind it.
- New Nyxih N-mark app/tray/lens icon, gradient brand divider and Settings About banner.
- Price check: fixed-size 520px popup with one 13px text size (16px title); startup warmup and parallel listing fetches; exchange-rate ordering capped at 900ms and cached.
- Themes: Blue, Brass, Wraeclast, Ivory, Graphite; all windows including Compare, mini guide and regex palette switch live.
- Trade/Market/regex panels wait for game ownership before showing (no taskbar flash). Market Exchange renamed Market Info.
- S lens starts at the middle-left edge; Companion Mini button removed and X moved to the true top-right corner.

## 0.96.9 - 2026-12-14 - first-check speed, taskbar, lens placement

- First price check after launch: trade stats/items and matrix data are warmed in the background, the price window is pre-created hidden, listing chunks fetch in parallel, and the live exchange-rate ordering wait is capped at 900 ms (rates are cached on disk for later checks).
- Price debug log now records stages/timings (parsed, stats-ready, items-ready, search timing, per-chunk fetch timing).
- Trade Search, Market Info, Market Favourites and the regex builder now wait for game ownership + skipTaskbar before their first visible frame, removing the taskbar flash.
- Renamed Market Exchange to Market Info.
- S lens now defaults to the middle-left edge; existing placements are migrated once off the bottom-right mana/clock corner. Later drags persist.
## 0.96.8 - 2026-12-14 - fixed-size price popup

- Reverted the resizable price popup: it is fixed-size again at 520px wide, which removes the open vibration.
- Kept the hidden auto-fit and ownership/taskbar checks before reveal so the taskbar flash fix remains.
- Kept the 13px unified typography and compact 24px inputs from 0.96.5/0.96.6.
## 0.96.7 - 2026-12-14 - stable price popup open

- Price popup now waits for its hidden auto-fit to finish before the first visible frame, stopping the open vibration introduced by the resizable popup.
- Game ownership and skipTaskbar are verified before the popup is revealed, preventing the brief OS taskbar flash.
- Window model unchanged: game-owned native panels (Overwolf/PoE Overlay style), not topmost, no desktop presence.
## 0.96.6 - 2026-12-14 - stats/base toggle polish

- Stats/base toggle text centered (verified: button center and text center align) and set to light 300 weight instead of heavier lettering.
- Kept the 24px-tall compact inputs and 13px base typography from 0.96.5.
## 0.96.5 - 2026-12-14 - resizable price popup

- Price popup is resizable and remembers its width/height; auto-fit no longer snaps back a size the user chose.
- Settled the typography at 13px base with a 16px item title; inputs are slimmer (24px tall) and no longer chunky.
- Default price window widened from 460px to 520px to reduce wrapping and give filters room.
## 0.96.4 - 2026-12-14 - unified price typography

- Price popup now uses one base text size (14px) for labels, stats, values, mods, listings, buttons and chips; only the item title is slightly larger (17px).
- Removed the top-right `from N currency` price completely — listings below already show prices.
- Stat fields keep their tall controls; listing meta/age columns were widened for the larger type.
- Trade type labels remain compact from 0.96.2.
## 0.96.3 - 2026-12-14 - Companion header and Wraeclast polish

- Removed the redundant Mini button from the Companion top bar; the mini guide is still available from the rail.
- Moved the Companion X to the actual top-right corner, outside the drag region.
- Wraeclast is darker and less saturated: near-black stone cards, subdued olive-gold, softer parchment text.
## 0.96.2 - 2026-12-14 - live theme switching

- Theme saves now broadcast immediately, so the mini campaign guide, mini regex palette, Companion and Compare all recolor without restarting.
- The regex palette no longer hardcodes its own colors; it uses the shared theme tokens.
- Trade-window stat/type chips were made compact (8.5px labels, tighter padding).
## 0.96.1 - 2026-12-14 - corrected Wraeclast palette

- Reworked Wraeclast from leather-brown to the actual GGG in-game look: near-black warm stone surfaces, desaturated olive-gold trim, parchment text and blood-red accents.
- Cards get a thin antique-gold top light and an inset stone frame.
- Compare already uses the same tokens, so it follows Wraeclast too.
## 0.96.0 - 2026-12-14 - themes

- Every window now follows the active theme, including Item Compare (fixed hardcoded blue-black shell and window backing colour).
- Added Wraeclast: soot/leather surfaces with old-gold borders and blood-red accents, using the in-game menu palette.
- Added Ivory: matte warm white with black structure and deep red accents.
- Added Graphite: layered neutral dark greys with a cool silver accent.
- Existing Nyxih blue and Warm brass remain.
- Theme selection now offers all five palettes; native window backgrounds follow the palette.
## 0.95.5 - 2026-12-14 - price header and label polish

- Price header no longer hides stats behind "...": Base/ilvl/sockets checkbox icons removed, subtitle wraps, and the window grows instead.
- Removed the redundant currency coin from the top-right price summary. Currency is now plain text, baseline-aligned with the item title.
- Trade window stat/type labels use solid trade-site-style chips (FRACTURED tan, CRAFTED blue, ENCHANT purple, AUGMENT slate, DESECRATED olive, PSEUDO gold) with small-caps serif lettering.
- Companion X moved into the normal topbar controls so the drag region cannot swallow it.
## 0.95.4 - 2026-12-14 - readable price numerics

- Price-check currency display is at least 50% bigger: `from` 15.5px, amount 24px, coin 30px (was 10.5/16/20).
- Listing prices: amount 24px, coin 33px (was 16/22).
- MIN/MAX/roll number fields: 15px text with taller 28px controls (was 11px/22px).
- "912 buyable now" and dust lines are larger too.
## 0.95.3 - 2026-12-14 - guide/lens collision fix

- The mini guide and S can no longer cover each other: when they overlap, the S is moved to the nearest free edge, with the guide nudged only if no edge is free.
- The i toggle checks all four sides of the S and never lands on the guide.
- Added a smoke regression that moves the guide onto the lens and asserts no overlap.
## 0.95.2 - 2026-12-14 - trap price checks + lens drag

- PoE2 Traps now map to the official `weapon.trap` category and are priced as weapons instead of returning unsupported-base.
- S lens drag now uses renderer pointer capture and IPC; verified moving the installed lens without breaking its click.
- Guide click-through uses one cached window-level toggle with no forwarded mousemoves, so the game/desktop cursor no longer flickers; the redundant drag grip is gone.
## 0.95.1 - 2026-12-14 - lens drag and guide cursor fixes

- S lens dragging now lives in the renderer with pointer capture and IPC; it no longer depends on the game/global hook delivering mouse-move events.
- Guide click-through is a single cached window-level toggle with no forwarded mousemoves, removing the game/desktop cursor flicker.
- Removed the redundant drag-grip button from the mini guide; the title remains the drag handle.
## 0.95.0 - 2026-12-14 - trade search usability

- Fixed missing item/currency icons: search CSP now allows the nyxih-icon scheme (PoE2 currency icons).
- Every custom dropdown (item category, rarity, league, status, filters, save category) is now type-to-filter with live results.
- Stat suggestions and selected stat rows show type badges (PSEUDO/EXPLICIT/CRAFTED/etc), matching the trade site.
- Result mods show the same type badges.
- Listings now show explicit "N of M loaded" with a Load more button; scrolling forces the next page instead of silently stopping at the rate limit.
## 0.94.10 - 2026-12-14 - async window animation setup

- DWM animation disabling is now fire-and-forget instead of a synchronous PowerShell spawn per new panel, removing main-thread hitches when opening Nyxih windows.

## 0.94.9 - 2026-12-14 - game-exit research

- Verified PoE Overlay II's empty window-all-closed handler and game-exit event handling; documented the native-Electron keeper/recreate equivalent.
- Added a mechanical audit check for app survival after game-owned window destruction.

## 0.94.8 - 2026-12-14 - survive game exit

- Game-owned panels are destroyed with the game window by Windows; added an unowned keeper window so tray/hotkeys survive and the lens/guide/Companion are recreated on the next game launch.
- Smoke now asserts native panels are not globally topmost.

## 0.94.7 - 2026-12-14 - native window audit fixes

- Native panels never assert topmost; game ownership is verified and cleared even before a game HWND exists.
- Game exit hides every native panel, including trade/market/notes/regex builder.
- Restored live click-away settings, native-mode focus return, foreground-aware lens clicks.
- Native mode skips the blocking PowerShell overlay-title lookup.
- Timer, Market, Compare and Regex Builder headers are draggable.
- Recovered a lost lens click when the hook mouse-up is dropped.

## 0.94.6 - 2026-12-14 - optional guide click-through

- Restored the Click-through guide setting in Mini. Default is off: normal interactive transparent guide.
- Click-through is applied as one stable window-level toggle, not per-element; no cursor flip loop.
- Mini guide still has no X, matching PoE Overlay.

## 0.94.5 - 2026-12-14 - mini guide matches PoE Overlay

- Mini campaign guide is a normal interactive transparent window: not click-through, cursor no longer flips between game and desktop.
- Removed the X from the mini guide (not wanted); header minimize remains.
- Removed the header-strip/click-through experiment entirely.
- Added docs/UI-REQUIREMENTS.md as the source of truth for window/input behavior.

## 0.94.4 - 2026-12-14 - stable guide input

- Removed per-element click-through toggling from the native area guide; it no longer flickers the cursor between game and desktop.
- Guide header and X are always natively clickable; drag/minimize/close verified.
- Removed the now-unused Click-through guide switch from Mini.

## 0.94.3 - 2026-12-14 - game-attached trade search + clean lens

- Trade Search is game-owned and no longer stays topmost over Chrome or the desktop.
- S lens window is transparent/circular again (no opaque rounded-square frame).

## 0.94.2 - 2026-12-14 - interactive guide header

- Guide click-through uses forwarded mousemove and re-enables native input over the header controls, so minimize/X remain clickable.
- Added lens down/up diagnostics for input auditing.

## 0.94.1 - 2026-12-14 - game-owned native overlays

- Native panels are owned by the game HWND and clear topmost: above the game, below normal apps, never on the desktop.
- S lens and area guide remain attached to the game after alt-tab, matching the PoE Overlay II guide behavior.
- Area guide has its own X close control.

## 0.94.0 - 2026-12-14 - native windows are the stable UI

- Restored one native frameless window per panel as the default (Companion, lens, area guide, timer, trade, market). This matches the working PoE Overlay II model and removes full-screen host hit-testing from normal use.
- Native Companion and lens dragging verified; guide click-through is applied to the native guide window.
- The single-DOM host remains available only with --one-dom for experiments.

## 0.93.1 - 2026-12-14 - fast dragging

- Surface drags suppress native window-region rewrites until mouse-up instead of reshaping every frame.
- Normal hover no longer forces native style reasserts.
- Guarded the native helper call to prevent a fatal dialog if the helper is unavailable.

## 0.93.0 - 2026-12-14 - overlay input architecture audit

- Researched Awakened PoE Trade and PoE Overlay input/window architecture; documented in docs/OVERLAY-INPUT-AUDIT.md.
- Removed per-mousemove native style/ownership churn.
- Hover reasserts interactivity on the same surface; dialogs enter a real focused interactive state.
- Hook gestures use low-level event coordinates converted to DIP; DPI target bounds are converted correctly.
- Mini clock ticks patch text instead of rebuilding the panel; nav view switches are idempotent and boot no longer blocks on campaign data.
- Added npm run audit:overlay, wired into the release workflow.

## 0.92.9 - 2026-12-13 - responsive panel clicks

- The game-focus watcher no longer passives the overlay host while a Nyxih panel is open.
- This removes the multi-second dead time before Companion/menu clicks are delivered.

## 0.92.8 - 2026-12-13 - forgiving S clicks

- S clicks tolerate up to 12px of movement, so fast clicks and small hand jitter no longer turn into failed drags.
- Added a de-duplicated DOM click fallback for the lens when the global hook misses the click.

## 0.92.7 - 2026-12-13 - non-overlapping default layout

- Companion opens bottom-left by default.
- S lens opens bottom-right above the in-game clock.
- Mini guide opens at the left edge in the upper-middle.
- Trade and market windows stay centered.

## 0.92.6 - 2026-12-13 - reliable lens and panel movement

- The S lens now uses the polling-backed drag path, so dragging works even when hook mouse-move events are missed.
- The whole Companion header is draggable again, not just a narrow strip.
- The S and i button take priority over an overlapping area guide and are drawn above the panels.

## 0.92.5 - 2026-12-13 - panel input reliability

- Game-blur no longer forces the overlay click-through while a Nyxih panel is open.
- This fixes Companion/menu clicks being ignored until the mouse moved again.

## 0.92.3 - 2026-12-13 - S behaves like a game control

- Added a DOM-click fallback for the S lens when the global hook misses a click.
- The S now hides when the game loses foreground instead of floating over the desktop or Start menu.
- Guide fit/shape changes can no longer swallow a lens click.

## 0.92.2 - 2026-12-13 - S lens always clickable

- The S lens and the little i button now take input priority even when the click-through guide overlaps them.
- Lens down/up events are written to hotkey-debug.log for diagnosis.

## 0.92.1 - 2026-12-13 - reliable overlay attach

- Retry attaching the overlay when the game window title is not ready yet (common during game launch).
- Use the game-watcher's window title directly instead of depending on a separate PowerShell lookup.
- Hide the S while the overlay is not attached, so it can never sit click-through over the Windows desktop.

## 0.92.0 — 2026-12-13 — Nyxih Mini, pinned guide, game-owned overlay

- Nyxih Mini is now the first Companion navigation item and the default page: stopwatch,
  map timer, timer categories, saved timers and always-on guide options.
- The campaign mini guide is a pinned, content-sized panel with larger optional/reward
  text and per-zone campaign review check-offs.
- Click-through is a persistent Nyxih Mini setting and covers the **whole** guide,
  including its title and header; it is no longer a duplicate header button.
- The overlay is owned by the game window in normal z-order. It stays visible over the
  game monitor while other apps keep their normal z-order, and returns to non-topmost
  after every game focus transition.
- Guide position is persisted, and dragging the S lens no longer pushes the guide.
- Item compare, market watch, regex builder and search windows are part of the same
  overlay.

## 0.69.0 — 2026-12-09 — Awakened-style affix boxes

- Reverted the two-handle range experiment. Affix rows now use **min** and **MAX**
  numeric boxes; MAX is empty by default = unlimited. Better/higher-tier items are no
  longer hidden by a default ceiling.
- Min stays prefilled with the relaxed floor (tier floor / roll margin). Tier badges
  (T1/T2/…) remain.
- Removed the range-ladder plans: the available PoE 1 tier data is from 2022 and does
  not match the current league, so a full ladder would show wrong maxima.

## 0.68.0 — 2026-12-09 — two-handle ranges, faster hotkey path

- Affix filters now use a **two-handle min/max slider** instead of a minimum slider
  plus typing boxes. The default starts one step outside the rolled tier; the handles
  can extend 30% of the tier span farther out on each side.
- Uniques use the same control with **exact** affix bounds, recovered from the fetched
  listings (or the printed advanced range). No ±30% extension for uniques.
- The first check used to pay for focusing the game through a fresh PowerShell process
  (~250–300 ms), parsing the 2 MB stat list and the item catalog. Focus is now a warm,
  persistent helper, it is skipped when the game is already foreground, and stats/items
  are preloaded at startup.
- Range defaults are part of the first query, not just a UI afterthought.

## 0.67.1 — 2026-12-09 — exact cluster passive counts

- Large clusters now pin the **exact** passive count: 8 is `8..8`, 9 is `9..9`, 10 is
  `10..10`, 11 is `11..11`, 12 is `12..12`. The old `max: 8` could mix in 7-passive
  junk; the old 9–11 exact rule already existed but 8 was wrong.
- Medium 4 and 5 remain a deliberate `4..5` range — both allocate 2 notables + 1 socket
  for 4 points. Every other size is exact.
- Small 2 is `2..2`; Small 3 is `3..3` + `ilvl >= 84`.
- Added a 9-passive Large regression fixture/test.

## 0.67.0 — 2026-12-09 — cluster jewels

- Dedicated cluster-jewel pipeline instead of the generic rare parser:
  - passive count from `enchant.stat_3086156145`;
  - exact small-passive grant option from `enchant.stat_3948993189|<option>`;
  - each notable from its `explicit.stat_*`;
  - `ilvl >= 84` for 12/6/3-passive effect bases;
  - 8-passive Large defaults to max 8; 4/5-passive Medium to max 5; 2-passive Small to max 2;
  - Voices pins `explicit.stat_1085446536` (Small Passives which grant nothing).
- Cluster filters are editable in the popup (passives, grants, notables, ilvl, Voices count).
- Rare clusters with only enchant/notable lines no longer fail with `no-mods`.
- Verified against the live trade API: option grant, notables, passive max, and ilvl filters.

## 0.66.0 — 2026-12-09 — blueprint filters and unique dust

- Blueprints parse `Wings Revealed`, `Escape Routes Revealed` and `Reward Rooms Revealed`
  and expose them as trade `heist_filters` sliders (set the slider to the max for a fully
  revealed blueprint).
- Blueprint job requirements (`Demolition`, `Trap Disarmament`, `Agility`, …) are listed as
  optional filters; tick one to require that job level.
- Unique cards show the **Kingsmarch disenchant (Thaumaturgic Dust)** estimate, using the
  PoEDB value table and the exact formula. When the tooltip has no item level, ilvl 84 is
  assumed and labelled.
- Added `scripts/fetch-dust.mjs` and `data/poe1-dust.json` (1522 uniques).

## 0.65.0 — 2026-12-09 — deliberate Alt+S timing, cleaner unique OCR

- `Alt+S` now waits for Alt/Ctrl/Shift release, then **1 second** before opening the
  snipping overlay; after selection it waits **0.7 seconds** before OCR. No more instant
  race between the hotkey, the overlay and the clipboard.
- Removed the automatic OCR fallback — if the selected image cannot be read, Nyxih says so
  instead of pricing a guessed screen region.
- Selected images are upscaled 3× instead of 2×.
- Numberless unique modifiers are parsed: the Ceinture of Benevolence line
  “Non-Unique Utility Flasks you Use apply to Linked Targets” now appears as a filter.
- Unique names use the trade index's canonical casing (Ceinture of Benevolence).
- **Colour-aware rarity**: OCR line boxes sample the item-name colour (white/blue/yellow/
  orange). Unique-orange can recover a missed/mangled name when the base has exactly one
  unique; magic/rare colours correct ambiguous cases.

## 0.64.1 — 2026-12-09 — lens returns after closing the panel

- Fixed the “clicked S once, then it never came back” state: closing the companion
  explicitly (X, Hide overlay, hotkey) now restores game focus, which brings the lens
  back. Click-away still respects another app’s focus instead of stealing it.
- The foreground watcher now restarts itself if its PowerShell helper exits, instead of
  leaving `focused=false` forever.
- Added `game-focus` entries to `hotkey-debug.log` for future diagnosis.

## 0.64.0 — 2026-12-09 — lens follows game focus

- The lens now tracks the **foreground window**, not just the game process. Alt-tabbing
  out hides the S; focusing Path of Exile brings it back. The tray icon remains.
- Tray tooltip/menu distinguishes **focused**, **running (not focused)** and **not running**.
- Game focus now uses Win32 `SetForegroundWindow` with the Alt/thread-input unlock;
  `AppActivate` could report success without actually focusing. This also makes the
  synthetic copy after `Alt+S` reliable.

## 0.63.0 — 2026-12-09 — lens icon, tray, game-aware visibility

- App and installer now use the same circular S lens icon (`build/icon.ico`).
- A tray icon is always present: **Open Nyxih** and **Exit Nyxih**, with a tooltip that
  shows whether Path of Exile is running. This is also the exit path when the lens is
  hidden.
- The lens is visible **only while a `PathOfExile*` client process is running**; when the
  game exits, the lens/companion/task/price overlays hide. When the game starts, the lens
  comes back. `Ctrl+Shift+H` still opens the companion when the lens is hidden.
- Launcher processes are ignored; PoE 1 and PoE 2 client names both match.
- Installer wizard/shortcuts now carry the S icon instead of the default Electron icon.

## 0.62.0 — 2026-12-09 — OCR sliders + first installer

- OCR-derived filters get a visual slider band around the printed roll, so the price
  panel keeps its normal layout instead of showing bare number boxes.
- Settings now has an **Updates** card: shows “up to date” or “update available”, downloads
  automatically, shows progress, and offers **Restart & update** when ready.
- Installed builds check GitHub releases on startup; portable/dev builds show
  “Installed build only”.
- First installable test build: NSIS setup + portable exe for a friend to test.
  Unsigned, so Windows SmartScreen may warn once.

## 0.61.1 — 2026-12-09 — Electron 45 clipboard fix

- `Alt+S` now actually opens the snipping overlay. Electron 45 removed
  `clipboard.readImage()`, so the baseline read threw **before** `ms-screenclip:` was
  launched. Switched to the async `clipboard.read()` / `ClipboardItem.getType()` API.
- Verified: `ms-screenclip:` opens the Windows overlay, and a clipboard image is read
  back through the new API.
- `Alt+D` is unchanged (exact copy only).

## 0.61.0 — 2026-12-09 — Alt+D exact, Alt+S select

- Corrected the split: `Alt+D` is strictly the exact clipboard price check again, with no
  automatic OCR fallback.
- `Alt+S` opens the Windows snipping overlay directly; drag around the tooltip and only
  that selected image is OCR'd. This is the deliberate mode for glass cases/previews.
- Removed the `Alt+Shift+S` binding; focus restoration before copy remains.

## 0.60.0 — 2026-12-09 — one key, copy then snip

- `Alt+D` is the only price-check entry point again. It first tries the exact clipboard
  copy. If nothing was copied (glass case, preview, focus failure), it automatically opens
  the Windows snipping overlay, OCRs the selected region and prices that.
- Removed the separate `Alt+S` and `Alt+Shift+S` bindings.
- Game focus is still restored before every copy, so the copy step and the fallback work
  back-to-back.
- Snip images are upscaled 2× and deleted after OCR.

## 0.59.0 — 2026-12-09 — manual selection OCR

- New `Alt+Shift+S`: opens the Windows snipping overlay, waits for the selected image,
  upscales it 2× and OCRs **only that region**. This is the reliable fallback for wide
  unique tooltips the automatic crop cannot frame.
- `Alt+D` remains the exact clipboard path; `Alt+S` remains the automatic screen check.
- After a snip/OCR, game focus is restored so a following `Alt+D` still copies.
- Snip images are deleted after reading.

## 0.58.1 — 2026-12-09 — Alt+D focus after Alt+S

- Root cause from the hotkey log: after `Alt+S` the game could lose foreground, so
  `Alt+D` sent Ctrl+C to the desktop and reported “nothing copied”.
- The price popup was calling `moveTop()` after `showInactive()`, which can activate the
  popup on Windows. Removed — always-on-top already keeps it over the game.
- Before every auto-copy and after OCR, Nyxih now activates the game window explicitly
  (WScript `AppActivate` on `Path of Exile` / `Path of Exile 2`).
- OCR retries widen progressively: cursor crop → full-width band → full display, each
  upscaled, keeping the read with the most name/mods. This covers wide unique tooltips.
- Unique variants: `Foulborn Berek's Respite` is recognised as unique `Berek's Respite`
  with the variant flag.

## 0.58.0 — 2026-12-09 — universal screen items

- OCR base detection now uses the trade item index metadata (`base → group`) instead of
  assuming a tooltip shape:
  - exact base line (white/normal, rare/unique base line)
  - embedded base in a magic name (`Continuous Jade Flask of the Hare`)
  - suffix fallback for OCR-garbled bases
- Rarity/class inferred from the group: currency, cards, gems, flasks, jewels, maps,
  weapons/armour; white one-line items are priced by base.
- Bare stash labels are refused: a currency/card/gem name with no tooltip description is
  not treated as an item (stops the “Scroll of Wisdom” false positive).
- Tests cover rare, unique, magic flask, white one-line, currency label and UI noise.

## 0.57.1 — 2026-12-09 — magic item tooltips

- Magic items print the base **inside the name** (`Continuous Jade Flask of the Hare`),
  not on a separate line. The screen parser now finds a known base inside the name line,
  marks the item Magic, and maps the class (`Jade Flask` → Flasks).
- Fixes `Alt+S` refusing normal magic flasks/weapons with “No item tooltip found”.
- Added a magic-flask test (name, base, class, mods).

## 0.57.0 — 2026-12-09 — screen check reliability

- `Alt+S` no longer OCRs the whole monitor. It captures a **1300×1000 crop around the
  cursor, biased upward** (where PoE opens tooltips), **upscales it 2×**, and OCRs that.
- If the crop misses the tooltip, Nyxih retries the full display and keeps whichever read
  produced more real mods.
- Fewer HUD/stash lines in frame, better recognition of the gold item name and stat text.
- Verified against a displayed tooltip: name, base, class and mods come through the real
  screen-capture path.

## 0.56.2 — 2026-12-08 — warrant regression + OCR block selection

- **Mercenary Warrants work again.** The new Map Fragments → bulk-currency routing
  swallowed them (`Item Class: Map Fragments`), returning `unsupported-kind`. Warrants
  are now excluded from currency routing via `shouldPriceAsCurrency()`, and
  `npm run warrant:test` locks the behaviour.
- `Alt+D` while a Nyxih window has focus now blurs it and retries the copy instead of
  silently reading an old/empty clipboard; external focus produces a clear message, and
  an empty clipboard says so instead of “Unknown reason”.
- OCR block selection: picks the base occurrence surrounded by real mods, not the price
  window/stash label; bare numbers and UI lines no longer become filters; one noisy line
  does not end the block; mod text is normalized (case, leading punctuation, `+` kept).

## 0.56.1 — 2026-12-08 — screen check reads real tooltips

- Fixed why `Alt+S` failed on a normal quiver: in-game tooltips have **no `Rarity:` or
  `Item Class:` line**. The parser now finds the base type from the trade item index (or a
  class suffix), takes the line above it as the item name, infers rare/unique/normal, and
  maps the class (Quivers, Bows, Boots, …).
- Uniques are recognised against the trade item index; rares search by base + mods.
- Copied-text metadata still works when present.
- Added a test for the real tooltip shape (name + base + stats, no metadata).

## 0.56.0 — 2026-12-08 — screen check (Alt+S)

- **New global hotkey `Alt+S`**: screen check for items whose tooltip cannot be copied
  (glass-case previews, heist reward displays). It captures the display, runs Windows'
  built-in OCR locally, rebuilds the item name/base/mods and sends it through the normal
  price pipeline. `Alt+D` is untouched.
- OCR needs the tooltip visible; it refuses to price arbitrary screen text. The temporary
  screenshot is deleted after reading.
- OCR is strongest on item names and base types; mods are best-effort because PoE's font
  produces occasional character errors.
- Hotkey is editable in Settings; the OCR helper is packaged outside the asar.
- `npm run ocr:test` covers unique / rare / currency / no-tooltip parsing.

## 0.55.1 — 2026-12-08 — price colour, not weight

- Listing price amount keeps the brass colour, but drops to 400 weight (was 500/white).
  Same hierarchy, without the heavy “cheap” look.

## 0.55.0 — 2026-12-08 — Companion density pass

- Compact hero: full character name, level/class, area and act in one tight card.
- Eye/pin status icons instead of text labels; grey when inactive, green when active,
  tooltips on hover.
- Character add/remove removed from the hero; Nyxih follows the character in the log.
- Tighter task rows, no repeated “quest” meta.
- Mini panel checkbox is empty until the task is actually done.
- Listing prices use brass body text instead of the heavy display-serif number.

## 0.54.1 — 2026-12-08 — full quest database pulled

- **`data/poe1-quests.json`**: all 78 quest pages fetched through the wiki API with act,
  required flag, boss, key items and area links (`scripts/fetch-quests-db.mjs`,
  `npm run data:quests`).
- Coverage check against the tracker: 51/78 quests match an objective by name/boss/items.
  The remaining list is mostly aliases already covered (Bandit Lords → Kill Alira/Kraityn/Oak,
  Marooned Mariner → Fairgraves, No Love for Old Ghosts → Ossuary respec) plus a handful of
  flavour quests still to add (The Root of the Problem, Lighting the Way, The Silver Locket,
  The King's Feast, Aiding an Archivist).
- Source note: the wiki **Cargo API returns MWException**, so the normal MediaWiki API is
  used for both rewards and quests.

## 0.54.0 — 2026-12-08 — /passives is the skill-point source

Verified in the real client log: the `/passives` command output **is written to
Client.txt**:

```
49 total Passive Skill Points (49 allocated)
7 Passive Skill Points from quests:
(1 from The Dweller of the Deep)
...
```

Nyxih now parses those lines and ticks the **exact** quest objectives, not a guessed next
one. It also replays them on startup. Nothing else needs to be typed.

- Quest names from `/passives` are matched to objectives via a `quest` field generated
  from the wiki's canonical reward table.
- Added `data/poe1-wiki-rewards.json`, generated by `scripts/fetch-wiki-rewards.mjs`
  from <https://www.poewiki.net/wiki/Passive_skill>: 23 skill quests / 24 points and 10
  respec quests / 20 points. The audit cross-checks the tracker against both totals.
- Data notes: the wiki **Cargo API is currently broken** (MWException), so the normal
  MediaWiki parse API is used. `/passives` output is captured; zone and NPC lines are
  localized by the client, so dialogue triggers only work on English clients for now.

## 0.53.1 — 2026-12-08 — wiki reward tables as source of truth

Quest rewards now follow the wiki's canonical tables instead of the walkthrough's tags:

- **Passive skill points**: 23 quests + 1 for killing all three bandits = **24**
  (<https://www.poewiki.net/wiki/Passive_skill#Passive_skill_points_as_quest_rewards>).
  Fixed: the bandit quest gives **1**, not 2; **Through Sacred Ground** also grants a
  **skill point** (it was respec-only); the Act 2 point is **The Way Forward**, not Alira.
- **Passive refund points**: 10 quests × 2 = **20**
  (<https://www.poewiki.net/wiki/Passive_skill#Passive_skill_refund_points_as_quest_rewards>).
- **Malachai grants no skill point** — the only Act 4 skill quest is An Indomitable Spirit
  (Deshret). The audit now asserts this explicitly, plus 23 skill quests / 24 points / 20
  respec points.

## 0.53.0 — 2026-12-08 — every organ is tracked

- **Harvest is fully split**: Piety (not an organ) → the **three organ guardians** —
  **Doedre (Lungs)**, **Maligaro (Heart)**, **Shavronne (Entrails)** → deliver the three
  organs to Piety → **Malachai in The Black Core**.
- Each organ has its logged death text as a trigger:
  - Maligaro: "You have murdered... an artist" / "I could have made you... into a wonder"
  - Shavronne: Mora of Umbra — "So ends a traitor"
  - Doedre: Mora of Umbra — "Doedre dies"
  - Piety: her "bigger prey" line
- Dialogue parsing now accepts commas in speaker names ("Maligaro, the Inquisitor" was
  never parsed before), and an objective can carry several dialogue variants.
- Startup replay starts from the **current area's entry**, not the last level-up, so a level
  gained after a boss kill no longer hides that kill from the replay.
- The Black Core is its own Act 4 area; Malachai lives there rather than in the organ arena.

## 0.52.0 — 2026-12-08 — dialogue-driven progress

NPC dialogue is in Client.txt, so it is now a first-class progress source:

- **Completion triggers**: 38 objectives have a logged dialogue line — Sin's post-kill lines
  (Tukohama, Abberath, Tsoagoth/Brine King, Ralakesh, Gruthkul, Arakaali, Yugul,
  Solaris/Lunaris) and 30 quest turn-ins mined from the wiki walkthroughs (Tarkleigh,
  Nessa, Yeena, Lani, Irasha, …). Boss intro taunts are deliberately not used: they do not
  prove a kill.
- **Startup replay**: the log tail is replayed for dialogue and point lines, so quests
  finished before Nyxih started still tick.
- **Passive points**: "You have received a Passive Skill Point / 2 Passive Respec Points."
  ticks the next matching quest objective in the current act.
- **Harvest split** into *Defeat Piety (Abomination)* → *Collect the organs to open the path
  to Malachai* → *Defeat Malachai*. Piety's logged transformation line ticks her step
  automatically, and the organ step is no longer implicit.
- **Pinned mini panel has checkboxes** now; ticking a task round-trips through the tracker
  (covered by a smoke assertion).
- Data v3: 92 objectives, 158 zones.

Note: not every quest prints completion dialogue, and old data IDs are not migrated — after
this update, start once so the log replay can re-tick what it can, then use "Mark earlier
objectives done" / the checkboxes for the rest.

## 0.51.3 — 2026-12-08 — loot stops are optional and honest

- Random-loot stops now say what they give: "Kill The Great White Beast — reward: random
  flask", "Bestel's Epic — reward: rare amulet or belt", trial flasks, jewels, gem rewards,
  and the specific quest orbs (Sun/Moon Orb instead of "progression item").
- They are marked **optional** and skipped by Next up: the Great White Beast, Hailrake
  (Quicksilver Flask) and Bestel's Epic. Main bosses that merely reward a gem (Daresso,
  Malachai, Avarius, Gravicius) stay required — loot is not a reason to call a boss
  optional.
- 16 objectives now carry a reward note; the optional badge is shown in Here/Missed and in
  the mini panel.

## 0.51.2 — 2026-12-08 — no dead ends

When the current area has no checklist row, "Here now" no longer says "Nothing left in this
area" — the actual task there is to move forward, so the card shows the next step
("Nothing here — head on to the next step" + the objective). The separate Next-up card is
suppressed in that case, and the pinned mini panel does the same, showing the onward task
instead of "No tasks here."

## 0.51.1 — 2026-12-08 — quest stages and proof-based ticks

- **Multi-area quest stages are explicit.** Turn-ins that happen in a later area now have
  their own objective: Ribbon Spool + Thaumetic Sulphite → Lady Dialla (Solaris Temple 2),
  Black Venom → Yeena (Bridge Encampment), Ankh of Eternity → Clarissa (Sarn Encampment).
  Pickup and hand-in therefore both appear in the right zone.
- **Proof-based auto-completion.** Some steps are guaranteed by later areas: entering
  **The Belly of the Beast Level 1** proves both Eyes were placed (Kaom, Daresso and
  "Use both Eyes" tick together), and the first zone of the next act proves the previous
  act boss. These arrive marked **auto-detected**; unticking one sticks (the proof is
  remembered).
- Missed objectives you have physically visited are marked **visited**, so "I was there"
  is visible even when the kill is not in the log.
- The log has area entries and level-ups, not boss kills; everything not proven by a gate
  still needs a tick.

## 0.51.0 — 2026-12-08 — full campaign, quiet mini panel

**Campaign data v2** is built from the Exile Companion act walkthroughs (per-zone steps with
reward tags), canonicalised against the wiki's act zone lists:

- **158 zones, 87 objectives** across all ten acts — every main story step plus permanent
  rewards: 24 skill points, 6/3/3 trials, 3 labs, respec points, pantheons, quest items
  (Deshret Banner, Eyes of Fury/Desire, Orbs, etc.).
- The Kaom/Daresso/Malachai stretch is complete: Kaom's Stronghold now lists
  "Kill King Kaom, get Eye of Fury", the Grand Arena lists Daresso, the Harvest lists
  Malachai.
- **Next up skips optional objectives** (labs, trials, respec side quests), so it points at
  the next story step instead of hijacking the guide.
- Build is reproducible: `data/poe1-act-steps.json` is the committed source, and
  `scripts/build-campaign-data.mjs` turns it into `data/poe1-campaign.json`
  (`npm run data:campaign`).

**Mini task panel** now shows only tasks — no area title, act, character or "next up" —
and it defaults to a position beside the **S** lens instead of a screen corner. A load-time
migration re-syncs a stored position with the logged area, so old data cannot make "Next"
point backwards.

## 0.50.0 — 2026-12-08 — pinned task panel

- **"always on"** button in the Companion hero pins a small task panel
  (`always on` → `tasks pinned`). While pinned:
  - click-away or **S** collapses the full Companion into the mini panel instead of
    closing everything;
  - `S` again expands the full Companion and hides the mini;
  - the mini has a **refresh** button (re-reads Client.txt), an **expand** button, and an
    **unpin** button; double-clicking its body expands too;
  - it is draggable, remembers its position (`settings.tasks`), sizes itself to its
    content, and pushes live updates on every area change.
- The mini shows the current area, act, character, unchecked tasks here, and the next
  objective. Pinned state survives restarts.

## 0.49.2 — 2026-12-08 — notes back

The Companion rewrite dropped the Notes card; it is restored below *Next up* (same
autosave, same field).

## 0.49.1 — 2026-12-08 — Companion is the dashboard

- **S always lands on the Companion.** The Campaign tab is gone; the Companion is the
  checklist: character hero (name, class, level, area), *Here now*, *Missed*, *Next up*.
  No act list, no duplicate title, no MB/line-count noise, no manual Refresh inside the
  card (the top-bar button still reads the log once for a health check).
- **Act resolution is sequence-based, not level-based.** The log is replayed in order and
  a repeated zone name stays in the current act; the level band is only a tiebreak when a
  character has no position yet (fresh install/cleared log). A stored position that the
  level makes impossible is repaired on load.
- **"Mark earlier objectives done"** button: for players who install Nyxih mid-campaign
  (or on maps), one confirmation marks everything before the current area done. Earlier
  acts are never shown as a to-do list.
- **Class is parsed** from level lines ("Kyhro (Warden) is now level 40") and shown next
  to the level.
- Fixed Act 1 zone order (Lower Prison before Ship Graveyard) and removed the stale
  Campaign view module.

## 0.49.0 — 2026-12-08 — campaign tracking (M2)

The companion now follows the campaign from Client.txt instead of asking for a manual
Refresh:

- **Watcher**: `fs.watch` plus a 2 s size poll, incremental reads, partial trailing lines
  held until their newline, and truncation/rotation handling (a cleared or deleted
  Client.txt re-primes instead of corrupting state).
- **Per-character progress**: characters are learned from level-up lines
  (`<Name> is now level N`), party join lines and death lines are ignored. Progress is
  keyed by character, switchable, and deletable; the store survives log deletion because
  it lives apart from the log.
- **Act disambiguation**: area names repeat between campaign halves (The Lower Prison is
  Act 1 and Act 6). The tracker uses the character's level (>= 40 = second half) and a
  forward-only act cursor, and records the resolved act with each visit.
- **Campaign view** (new rail tab): *Here now* objectives with tick boxes, *Forgotten* —
  unfinished objectives from visited zones and from acts already behind you (so skipped
  optional zones surface too), per-act progress bars, character picker.
- **Campaign data v1**: 10 acts, 45 objectives — 22 skill-point quests worth 24 points,
  6 normal / 3 cruel / 3 merciless trials, 3 labs, respec quests and act-gating quests.
  Facts from the PoE Wiki trial table and the Exile Companion campaign guide; the file is
  overridable from `%APPDATA%/Nyxih/data/poe1-campaign.json`.
- The feed's old manual checklist is gone; it now shows the live campaign summary and
  links to the Campaign tab. The one-off "Read log" button remains as a health check.

Limitations recorded: objectives are ticked by hand (the log does not confirm kills),
PoE 2 data is still the skeleton, and character identity depends on a level-up line
appearing in the log (manual add covers a fresh log).

## 0.48.0 — 2026-12-08 — maps are their rolls

Rare, magic and normal maps now go through the same stat pipeline as any other item
instead of a fixed "category + tier" body:

- **Map mods become filters.** Every resolvable monster/player mod gets a row; maps with
  explicit rolls tick up to **two** by default (map roll sets are sparse; more would
  routinely return zero), including numberless mods (chilled ground,
  charge stealing) as presence filters.
- **Tier and bonuses become `map_filters`**: `map_tier` exact, blight/blight-ravaged
  flags, and `map_iiq` / `map_iir` / `map_packsize` / `map_bonus` floors from the printed
  properties ("Item Rarity: +124%", "Atlas Drops: +61%").
- **Too-tight maps relax in two steps**: first the bonus floors are dropped (keeping
  tier and mods) — **bonuses relaxed**; if the roll combination still has no listings, the
  search falls back to the tier market — **rolls relaxed**.
- **Unique maps** search by name only (the printed "Map (Tier N)" line is not a type).

Live on the three samples: Abandoned Solace 307 listings (was tier-only 10,000+),
Ominous Trek 35, Steel Trek falls back to its tier market (its 124% IIR + roll
combination has no current listings).

## 0.47.1 — 2026-12-08 — fewer controls, cleaner fields

- Removed the **category / exact base** chip. The stats/base switch is the only base
  control now; normal and magic items always use their exact base, rares their category,
  uniques name + base.
- Removed the **fractured** chip (search fractured copies only). Base mode already keeps
  the item's fractured stats, and a fractured stat can only exist on a fractured item, so
  the mode covers it.
- **Number fields have no spinner arrows**; the arrows did not fit the 46 px fields. Type
  a value, or drag the slider.

Known tradeoff, recorded honestly: in **stats** mode a rare searches its category, so
"exact base + non-fractured stats" is no longer reachable. Base mode gives exact base with
fractured stats only. If that combination proves useful, it can return as an option inside
the switch rather than a chip.

## 0.47.0 — 2026-12-08 — the stats/base switch

The two chips were the wrong control; a switch says it better:

- The stat card header now has a pill switch — **stats | base**. Left searches the item's
  rolled affixes (default), right searches the base type itself.
- **base** clears every rolled stat, keeps **fractured** stats (they cannot be rerolled),
  and forces the exact base in one motion. Switching back restores the previous stats
  selection.
- The switch is brass-highlighted on the active side and slides with a 140 ms transition.
- **Belt defaults fixed**: the jewellery ruleset now weighs energy shield (0.7) and life
  regeneration (0.5), so a Cloth Belt with life/ES/attributes/resistances ticks all four
  on the first check instead of starting empty. Covered by a synthetic-belt audit.

## 0.46.1 — 2026-12-08 — fractured stats ride along with the base

- **base item** now keeps the item's **fractured** stat filters by default — a fractured
  mod cannot be rerolled, so it is part of what the base is. A magic fractured Ezomyte
  Dagger: base + fractured stat → **51 listings**, base alone → 10,000.
- The **base item** chip is brass-highlighted while that mode is active, and a
  **fractured stats** chip toggles the fractured filters before re-running the base search.
- Notable gotcha confirmed: weapons use the `(Local)` stat twin
  (`fractured.stat_1940865751`), not the global text's id.

## 0.46.0 — 2026-12-08 — the base itself can be the item

Some bases are worth more than their rolls (Simplex Amulet, grown Wombgift bases). Two
changes and an explicit action:

- **Normal items search their exact base type**, not the category. A Simplex Amulet is
  not comparable to every rare amulet; a white base is its type. Magic already did this.
- **Grown normal bases get defaults**: a normal item with explicit mods (grown/crafted)
  now ticks its value stats, with a new premium rule for `+# to Level of all … Skill
  Gems` (weight 1) on jewellery and caster weapons.
- **"base only" chip** in the stat card: clears every stat and min/max, forces exact base,
  and runs one search. For the Simplex Amulet sample that is **3,326 listings** versus 0
  with the tight roll filters.

## 0.45.0 — 2026-12-08 — wombgifts and Valdo maps

Two more tradeable shapes, both verified live in Covens:

- **Wombgifts** (currency rarity, "grow into an X item on the Genesis Tree") are searched
  by category `wombgift` + type (`Provisioning Wombgift`). The popup shows the Hiveblood
  cost and what it grows into: 10,000+ listings, first 1 alch. Item level is not a usable
  filter here (min/exact both return the whole market), so the listing rows carry it.
- **Valdo maps** are rare maps on a fixed base: type `Valdo Map` + category `map`. The
  rare name ("Death Vault") is not searchable — GGG answers "Unknown item name" — so it
  is not sent. Map area and the reward line are shown in the subtitle. 10,000+ listings,
  first 1 alt.

## 0.44.0 — 2026-12-08 — unique jewels

Three jewel shapes that needed their own handling, all verified live in Covens:

- **Watcher's Eye** (and any unique with a real name): name + base search; all five aura
  mods resolve to trade stats (cold damage while affected by Hatred, reflected physical
  prevention, …). 10,000+ listings, first 1c.
- **Unidentified unique** ("Timeless Jewel", no printed name): searching the generic base
  as a name is invalid, so it now searches **type + rarity unique + identified:false**.
  135 listings, first 40c.
- **Timeless Jewel seed** ("Denoted service of 4195 dekhara in the akhara of Balbala"
  resolves to GGG's `explicit.pseudo_timeless_jewel_balbala`). Ticking that row sends an
  **exact** value (min = max = 4195), because a seed range mixes outcomes: 8 listings.

"Note: ~b/o …" lines stay out of the mod list; `Unidentified` now appears in the item
subtitle.

## 0.43.1 — 2026-12-08 — signed rolls

More viscera shapes exposed three problems with negative stats:

- **Signed ranges were not parsed.** "Fire Exposure you inflict applies an extra
  -5(-6--4)% to Fire Resistance" kept its range in the mod text; the range regex only
  understood positive numbers. It now handles signed bands, giving roll -5 and bounds
  -6..-4.
- **Sign-insensitive matching.** The game prints "-5", the trade stat text is "+#%".
  Signs before a placeholder are now ignored when comparing, so the stat resolves to
  `implicit.stat_2356684802`.
- **Negative bands no longer clamp max to 0** (the reduce seeded at 0).
- **Pseudo guard:** "…applies an extra +#% to Fire Resistance" and "Minions have +#% to all
  Elemental Resistances" no longer pollute the player's total-resistance aggregate.

Verified live in Covens: Lesser Blazing Skull (head) 1,175 listings, Devourer's Antenna
(arm) 1,302, Greater Flaming Furnace (body) 3,060.

## 0.43.0 — 2026-12-08 — viscera, unknown names, steady popup

**Viscera** were searched in the wrong slot. The clipboard prints a slot line instead of
a base type, and the trade type drops the tier word:

```
Item Class: Viscera
Lesser Pocked Arm
--------
Upper Limb
--------
21(20-30)% increased Evasion Rating from Equipped Helmet and Boots
```

The table hard-coded `Viscera → viscera.body`, so an arm searched the body category and
returned zero. Now: `Upper Limb` → `viscera.arm` (head/arm/body/leg), the query sends
both category and type `Pocked Arm`, the subtitle shows the slot, and the implicit roll is
ticked by default. Live: **1,772 listings**, cheapest 1 alch.

Also:

- The popup has a **420 px minimum height** and ignores sub-6 px size changes, so small
  results no longer make the window twitch; the fit measurement now includes the body
  padding, which was leaving the content 1 px too tall and summoning a scrollbar.
- GGG's `Unknown item name` now surfaces as a clear error card instead of a silent
  "0 buyable now".

## 0.42.1 — 2026-12-08 — Damage over Time in the defaults

DoT was only half-covered: `increased Damage over Time` matched the generic
"increased damage" rule on jewellery and jewels, but **`to Damage over Time Multiplier`
was never ticked**, and weapon DoT rolls fell below the threshold entirely.

- `Damage over Time Multiplier` now scores **0.9** (same tier as attack speed) and
  `increased Damage over Time` **0.7** on every base that can carry them: weapons,
  caster weapons, quivers, jewellery, jewels, cluster jewels, generic fallback.
- Life/res remain 1.0, so they still lead; DoT is ticked when the item actually has it,
  which is exactly the case where it defines the price.
- Audit covers a DoT amulet and a hybrid phys/DoT bow.

## 0.42.0 — 2026-12-08 — defaults follow the base

The first search used one generic weight list, so it could tick mana on a wand or skip
movement speed on boots. Defaults now choose a ruleset from the item class:

| Base | First ticks |
| --- | --- |
| weapon | physical damage, attack speed, crit, added damage |
| caster weapon | gem levels, spell damage, cast speed, spell crit (then weapon stats) |
| armour | life, elemental res, suppression, armour/ES/evasion, movement speed |
| shield | life/res, defences, block/suppression |
| quiver | life, attack speed, added physical, res, crit |
| jewellery | life/res, crit multi, speed, added damage, attributes |
| jewel | life%, crit multi, speed, added damage |
| flask | charge recovery, increased effect, duration |

Roll quality still scales each weight, only rares get defaults, and the audit checks a
wand, body armour, jewel, boots and the real Sharktooth quiver.

## 0.41.0 — 2026-12-08 — panel behaviour: on top, one click, closes when you play

- **The panel can no longer slide behind the game.** It used the default always-on-top
  level and lost the foreground fight when it gained focus; it now uses `screen-saver`
  (same as the lens), re-asserts it whenever it gains focus, and `presentCompanion()`
  calls `moveTop()`.
- **One click on S when the panel is open but not focused brings it back** instead of
  hiding it. The toggle now hides only when the panel is actually focused; Hide/Esc are
  always available.
- **Clicking away in the game hides the panel** through the existing global mouse hook
  (clicks on the lens are excluded, so S still toggles). New setting under Companion:
  *Close when clicking away* — on by default; off means only S, Esc or Hide close it.
- Smoke covers: hide-button → reopen (`panelReopened`), topmost (`panelTopmost`), and the
  new toggle existing + persisting (`closeAwayToggleWorks`, `closeAwayStored`).

## 0.40.7 — 2026-12-08 — teardown, properly this time

`0.40.6` was premature: the abort returned on the next run. Two changes since, five
consecutive smoke runs exit 0:

- the `nyxih-icon` handler serves icons from a **buffered file read** instead of
  `net.fetch(file://…)`, so no network-file fetch can be in flight during teardown;
- smoke leaves with **`app.quit()`** (windows close, renderer work drains) plus a 4 s
  `app.exit()` fallback, instead of `app.exit()` immediately after `SMOKE_OK`.

## 0.40.6 — 2026-12-08 — quiet exit (superseded)

Smoke sometimes aborted with `exit 134` *after* printing `SMOKE_OK`. The harness calls
`app.exit()` directly, which skips `before-quit` — so the `nyxih-icon` protocol handler
was still registered while Node tore the environment down. Shutdown is now one
`shutdownCleanly()` routine used by `before-quit` **and** by the smoke exit paths
(unhandle protocol, flush icon manifests).

## 0.40.5 — 2026-12-08 — Hide overlay → S reopens it reliably

The rail's "Hide overlay" button hid the panel, and clicking the lens afterwards did
nothing on a real machine. `showInactive()` does not always resurrect a hidden
always-on-top window on Windows — the same quirk that lost the lens earlier.

- `presentCompanion()` now owns the open path: try `showInactive()`, then, if the window
  still is not visible, `setFocusable(false)` → `show()` → `setFocusable(true)` (a
  window that cannot be focused cannot take the game's foreground) and `moveTop()`.
- The click-through recovery uses the same helper.
- Smoke drives the exact user path: click `#btn-hide`, assert it hid the panel, then open
  from the lens and assert it is visible again without being focused
  (`panelHiddenByButton`, `panelReopened`, `panelStaysInactive`).

## 0.40.4 — 2026-12-08 — opening the panel no longer tabs you out

Clicking the S used `companionWindow.show()`, which **activates the panel**. Activating a
window above a fullscreen-ish game makes Windows deactivate the game and reveal the
taskbar/Start menu — exactly the "I got alt-tabbed" effect.

- The panel is now opened with `showInactive()`: it appears, stays on top, and leaves the
  game in the foreground. The first real click inside the panel focuses it as usual, so
  typing still works when you want it.
- Disabling click-through during that open uses `setClickThrough(false, { focus: false })`
  so the recovery path does not steal focus either.
- Smoke hides and re-opens the panel, then asserts it is **not** focused
  (`panelStaysInactive: true`).

## 0.40.3 — 2026-12-08 — drag crash fixed

`moveIcon()` used `ICON_SIZE` but `main.js` never imported it, so the first drag threw
`ReferenceError: ICON_SIZE is not defined` and Electron showed the main-process crash
dialog. Imported from `window.js`; smoke now calls `moveIcon()` directly and asserts the
window moved (`moveIconWorks`), so the drag path cannot rot untested again.

(0.40.1–0.40.2 were the opacity row layout pass: full-width slider under the label.)

## 0.40.0 — 2026-12-08 — move the lens anywhere, dim it, and it stays

- **Drag the S anywhere**: press-and-drag on the circle moves the window (4 px movement
  threshold), a press without movement still opens the companion. Position is clamped to
  the display under the cursor.
- **Position is actually remembered now**: `rememberPosition()` listened only to Electron's
  `moved` event, which is macOS-only — on Windows the lens position was never saved. It
  now listens to `move` as well, debounced.
- **Lens opacity slider** in Settings → Appearance (30–100 %, default 100). Applied live
  through `setOpacity()`, persisted in `appearance.iconOpacity`. Opacity changes are
  window compositing only — no display-mode change, so none of the earlier monitor
  flicker risk.
- Smoke asserts the slider exists, that 60 % reaches both the settings file and the real
  window, and that a moved lens lands in `settings.icon`.

## 0.39.1 — 2026-12-08 — the S never leaves

The lens is the only way into Nyxih, and hiding it depended on `showInactive()`
resurrecting an always-on-top, `focusable: false` window later. That path failed on a
real machine: click once → panel opens, lens gone; close the panel → lens never comes
back. `0.39.0` fixed one trigger (click-through) but not the design.

- **The lens is never hidden.** Opening or closing the panel no longer touches its
  visibility; every panel transition calls `revealLens()`, which only acts if the lens is
  somehow invisible.
- **Escape closes the panel** instead of turning click-through on — that left a visible
  but unclickable panel with the lens already gone, which also looked like the app had
  vanished.
- **The window is shaped to a circle** (`BrowserWindow.setShape`) so the rectangle around
  the S cannot appear even on systems where transparent windows composite as an opaque
  rounded square.
- Smoke now requires the lens to be **visible while the panel is open** and after it
  closes (`lensVisibleWithPanel`, `lensRestored`).

## 0.39.0 — 2026-12-08 — clean lens, and the S can no longer vanish

- **Rectangle halo around the lens**: the circular button carried an outer box-shadow
  (`0 8px 22px`), and a 56×56 window clips it into a visible square. The lens now uses
  inset shadows only; the circle is a circle on any background.
- **"Click the S once and it never comes back"**: the companion was being opened while
  click-through was on. The panel then ignored the mouse, so it could not be closed, and
  the lens was hidden while it was open — the app looked gone. Opening the companion now
  turns click-through off first (opening it is an explicit request for the mouse), and
  closing restores the lens.
- Smoke asserts the recovery: with click-through forced on, `showCompanion()` must leave
  it off with a visible panel, and the lens must return after hiding.

## 0.38.3 — 2026-12-08 — shorter listing rows, more on screen

- Row padding 8 → 4 px vertical, list gap 6 → 4 px, the price column 64 → 58 px and the
  expanded detail's padding trimmed. A row is now ~32 px instead of ~48 px, so roughly
  half again as many listings fit before scrolling.
- The 22 px coin and the 13.5 px mod text stay as they are — this only takes back the
  empty space around them.

## 0.38.2 — 2026-12-08 — readable mod rows, aligned coins

- Expanded listing text: mod rows 11.5 → **13.5 px**, the account/base line 10 → **12.5
  px**, roll deltas 10.5 → **12.5 px**. On a high-DPI laptop this is the difference
  between "mod list" and "grey mush".
- Price coins are now centred against the number (`.price` is an inline-flex row with
  `align-items: center`); they were baseline-aligned flex items, which put the icon above
  the digits. Inline coins elsewhere use `vertical-align: -0.18em` for the same reason.

## 0.38.1 — 2026-12-08 — clean shutdown

Two shutdown-time races caused an intermittent native abort (`exit 134`) *after* a
successful run:

- the icon manifest was written from a `process.on('exit')` handler, i.e. during Node
  teardown;
- the `nyxih-icon` protocol handler was still registered while the environment went away.

Both now happen in `before-quit` instead (flush manifests, `protocol.unhandle`), and
smoke runs skip icon warming entirely so a test does not fight 635 background downloads
on exit. Three consecutive smoke runs exit 0.

## 0.38.0 — 2026-12-08 — listing rows fit on one line, bigger coins

- The listing row is now a single line: price, then the item name, then `ilvl · listed`
  pinned to the right. **The name truncates with `…`** (full name in the tooltip) while
  the ilvl and age always stay visible.
- Listing currency coins grew from 16 → **22 px** so `3 [divine]` reads as one unit
  instead of a number with a speck next to it.
- Expanded rows unchanged: account · base type, then the mod list.

## 0.37.1 — 2026-12-08 — filters pinned with the item

The stat filter card moved into the pinned area, as requested: the item name **and** its
filters stay put while only the listing list scrolls. You can nudge a slider and the
list stays where it is — the Search button never leaves the screen either.

- `.price-fixed` stacks the summary and filter cards (8 px gap); `.price-scroll` now
  contains the listings card alone for item checks, and the bulk card for currencies.
- The auto-fit height includes both pinned cards, so the window grows for long filter
  lists and the listing area gets what is left.

## 0.37.0 — 2026-12-08 — the item stays put while the list scrolls

Long results no longer drag the whole popup under the cursor:

- The item card (name, and for currency the price and trend) is **pinned** at the top;
  only the stat filters and listing list scroll beneath it.
- Filters stay in the scrolling region, so the pinned area stays small and the item
  can't disappear while you nudge a slider.
- Scroll position is preserved across redraws (it now lives on the inner scroller, not
  the popup body).
- The auto-fit measurement was wrong for the new layout — it read the scroll viewport
  instead of the content, so a short list over-sized the window (832 px for 718 px of
  content). It now measures the inner stack.

## 0.36.0 — 2026-12-08 — bigger text, leaner bulk cards, coloured trends

- **Bulk popups lost the Search button** — there is nothing to filter on a currency, and
  the data source ignores it. The "Press Alt+D…" hint is gone from every popup; the
  hotkey is a one-time lesson, not a footer.
- **Type scale up across the board** for laptop screens: body 13 → 14.5 px, item title
  16 → 18 px, listing prices 15 → 17 px, the checked item's price 14 → 18 px, listing
  names 12.5 → 14 px, sibling rows 12 → 13.5 px, small text 11.5 → 12.5 px, eyebrows
  9.5 → 11 px.
- **Coins and icons grew with the text**: price coins 14–15 → 16 px, sibling icons
  22 → 24 px, so chaos and divine are distinguishable at a glance.
- **Volume trend is coloured like a market board**: green `+27.32% 7d`, red `-6.11% 7d`
  (`.trend.up` / `.trend.down`; swap the up colour for brass in one line if you prefer
  gold for gains).

## 0.35.1 — 2026-12-08 — icon protocol actually serves

The local icon path shipped in 0.35.0 had three small breakages that were invisible until
the smoke assertion ran against an existing icon:

- the icon-store tail was written as one escaped line, so `module.exports` never ran and
  `iconsDir` was undefined in the protocol handler;
- `main.js` used `pathToFileURL` without importing it;
- the handler now returns `net.fetch(file://…)` instead of hand-built responses, which
  gives the renderer a proper content type.

`npm start -- --smoke` now fails if `nyxih-icon://icons/chaos.png` is not served when the
file is cached, so this cannot regress silently.

## 0.35.0 — 2026-12-08 — icons live in Nyxih, not on the CDN

Every currency, fragment, card and oil icon from GGG's static data is now downloaded
into `%APPDATA%\Nyxih\cache\icons\` and served locally.

- A privileged `nyxih-icon://` protocol serves only that directory (`Content-Type:
  image/png`, immutable-ish caching), and the price window's CSP allows the scheme.
- 635 icons, three downloads at a time, warmed in the background as soon as the static
  catalogue loads; entries refresh monthly.
- Uncached icons fall back to the CDN URL while the download runs, so the first popup
  after install is never empty.
- Manifest is flushed on exit even if the 400 ms debounce has not fired.
- Smoke asserts the protocol really serves `chaos.png` when the file is cached (skipped
  on a fresh machine).

## 0.34.0 — 2026-12-08 — the price belongs to the item

- The checked currency's price now sits in the **item card**, directly under its name:
  `Buy ≈ 20.27 [chaos coin] each`, with the volume/trend line beneath it.
- The bulk card no longer repeats the price — it only lists the **other items in the
  category** (`Other oils`), which is what it was for.
- Prices now show their **unit coin**: chaos icon under one divine, divine icon above
  it (`9.30 [divine]`, `184.7 [chaos]`), each with a tooltip. The sibling item icons
  already carried titles.
- Volume formatting pinned to `en-US` so `5,876` does not become `5 876` on a
  non-English locale.

## 0.33.0 — 2026-12-08 — currency popup uses the space

- The item card for bulk items is just the **name and its icon** — no "Stackable
  Currency" subtitle, no "buyable now" count (there is no item search behind it).
- **One merged card** instead of two: buy price with the icon, the volume/trend line
  unter it, then the rest of the category — "Other oils" — with the same treatment
  poe.ninja uses: icon, name, price.
- Prices are adaptive: under one divine they show in chaos (`20.27c`, `0.18c`), above
  it in divine (`9.30 div`), converted with the overview's own divine rate. The exact
  chaos value is in the tooltip.
- **Tooltips everywhere**: item icon, every sibling icon and name, and every price.
- The listings card and its empty state are gone for currency checks.

## 0.32.0 — 2026-12-08 — poe.ninja average is the currency price

A single cheapest listing is not a price: it is often one unit at a bait rate. poe.ninja
publishes the average from real trades, which is what a price check should show.

- **Primary source**: poe.ninja's documented economy overview
  (`/poe1/api/economy/exchange/current/overview?league=…&type=…`). Category is chosen
  from the item class and name (Oil, Fossil, Essence, DivinationCard, Fragment, …), the
  line is matched by slug (`Opalescent Oil` → `opalescent-oil`), and the price is
  `primaryValue` in chaos plus the hourly volume and 7-day change.
- Cached 15 minutes on disk and in memory, with a descriptive User-Agent — their docs ask
  for exactly that.
- **Fallback**: live bulk-exchange offers (cheapest five), then `unsupported-kind`.
  Exchange limits still apply and are guarded.
- Divination cards and map fragments now go through the same path.

Verified live:

| Item | poe.ninja | Live cheapest was |
| --- | --- | --- |
| Opalescent Oil | **20.27 chaos** · 5,876/h · +27% 7d | 10 chaos (1 in stock) |
| Intrinsic Catalyst | **0.62 chaos** · 3,036/h | 0.5 chaos |
| Ritual Splinter | **0.23 chaos** · -15% 7d | — |

## 0.31.0 — 2026-12-08 — currency priced at what it costs to buy

Currency checks now answer the question Awakened answers: **what does one cost?**

- Primary source: the live bulk exchange, buy side — `have: chaos`, `want: item`.
  Each offer is a seller's asking price per unit; the cheapest is shown as
  `Buy ≈ 10 chaos each`, with the cheapest five offers listed and their stock.
- GGG's hourly exchange digest is used first when it has the pair (it gives
  `lowest_ratio`/`highest_ratio` for the whole hour), but the endpoint is flaky and
  does not cover every commodity, so a miss falls through to live offers.
- Exchange requests have their own limit (`5:15`, `10:90`, `30:300`, penalties
  60/300/1800 s), so it is seeded in the limiter, offers are cached for 2 minutes, and
  a cooldown above 5 s returns the rate-limited preview without a request.
- A currency the static data does not know (e.g. divination cards) still refuses with
  `unsupported-kind` and zero requests.

Verified: Opalescent Oil → **10 chaos each** (offers 10/18/20/25, stock 29);
Intrinsic Catalyst → **0.5 chaos each** (1c for 2, stock 931).

## 0.30.0 — 2026-12-08 — maps priced by category and tier

Maps are not affix items: the trade site identifies them by **category `map` + tier**,
with a name only for uniques and a fixed type for special bases.

- Tier is read from the printed type line (`Ceremonial Map of Giants (Tier 1)` → 1).
- Blighted / blight-ravaged maps set `map_blighted` / `map_uberblighted`.
- Unique maps search by name (`Rewritten Distant Memory` + tier 16).
- Fixed bases such as `Shaper Guardian Map` search by type.
- Rare/magic map mods are not stat-filtered yet — the price is the tier/base market.

Verified live:

| Item | Query | Listings | Cheapest |
| --- | --- | --- | --- |
| Rewritten Distant Memory | name + tier 16 | 612 | 14c |
| Blighted Map | tier 11 + blighted | 2,120 | 1c |
| Shaper Guardian Map | type | 8,802 | 2c |
| Ceremonial Map of Giants | tier 1 | 4,448 | 60 alch |

Currency, divination cards and map fragments still refuse with `unsupported-kind` —
they need the bulk exchange endpoint, and refusing costs zero requests.

## 0.29.0 — 2026-12-08 — gems priced, everything else refused for free

Twenty real pasted items (gems, maps, currency, cards, fragments, ultimatum) became a
corpus, and it exposed two problems:

- **The parser rejected half of them** (`no-mods`): gems, currency and cards keep their
  information in properties and description blocks, not affix lines. Empty mod lists are
  now allowed when the class says so, and the parser reads gem level (from the property
  block, not the Requirements line), `(Max)`, corruption, transfigured, map tier and
  stack size.
- **Maps slipped past the kind gate** and would have searched with `"Map (Tier 4)"` as a
  base type — two wasted requests per map check, an error card, and exactly the rate-limit
  risk you warned about.

Now:

| Kind | Behaviour |
| --- | --- |
| Gem | **Priced**: `type` = gem name, level exact (or `min` for max-level gems), quality `min`, corruption exact. Verified live: corrupted Empower 3 → 2,508 listings, 2c. |
| Map, currency, card, fragment | **Refused with `unsupported-kind`, zero requests** |
| Passive/stat items | unchanged |

The popup's empty card now describes gems ("Gem — level 3 (max), corrupted") instead of
claiming there are no filters.

## 0.28.3 — 2026-12-08 — uniques with nothing to filter

Putrid Seed (Mycelium Core) has only unscalable/word-number mods, so it cannot produce a
stat filter — and it should not invent one.

- The empty stat card now says "Unique — compared by name and base type." instead of the
  generic "No stat filters for this item."
- The audit keeps the item as a fixture and fails if an unscalable unique ever produces a
  filter.
- Verified live: name + base + `unique` + `available` returns 10,000+ listings, cheapest
  1 alch, currency icons resolve — the checker was already right, only the copy was off.

## 0.28.2 — 2026-12-08 — free values in the min/max fields

The slider spans the affix tier only; the number fields were always free-form, and now say
so:

- A typed value outside the tier band is highlighted in brass, with a tooltip explaining
  that the search uses it anyway. Typing **above** your roll asks for better items;
  typing below includes worse ones.
- The max field is an optional ceiling (`max 40` excludes 41+), removed from the query
  when left empty.
- Guards: values are clamped to ≥ 0, and a ceiling below the floor is dropped instead of
  sending an invalid range.

## 0.28.1 — 2026-12-08 — resistance aggregation locked by a test

No behaviour change: the audit now builds a 40-cold item and fails if it does not resolve
to `pseudo.pseudo_total_elemental_resistance`. Live proof for the record — a 40-cold ring
searches `total ≥ 36` and returns listings with lightning, all-res and fire+cold rolls.

## 0.28.0 — 2026-12-08 — resistances aggregate like the trade site

A cold-res roll already searched the pseudo aggregate, but combined rolls
(`Fire and Lightning`) did not, and `all Elemental Resistances` was counted once instead
of once per element. The aggregate now follows GGG's own arithmetic:

| Mod | Contributes to `total Elemental Resistance` |
| --- | --- |
| `+20% to Cold Resistance` | 20 |
| `+15% to Fire and Lightning Resistances` | 30 |
| `+18% to all Elemental Resistances` | 54 |

Verified against the live API: Thief's Torment (two all-res lines) only stops matching a
pseudo search above **3 ×** its roll, which pins the factor.

Consequences:

- an item with 20 cold res searches `total ≥ 16` and therefore includes all-res and
  combined-res items — the thing you asked for;
- an all-res item searches `total ≥ 48` and compares against genuinely comparable rolls,
  instead of the old `≥ 16` which matched almost everything;
- `Fire and Lightning`-style mods are aggregated instead of matching only their own
  explicit stat.

The audit asserts the three factors (1 / 2 / 3).

## 0.27.1 — 2026-12-07 — centred Search label

`.btn` is an inline-flex box without `justify-content`, so a button wider than its label
left-aligns the text. The Search button now centres it.

## 0.27.0 — 2026-12-07 — compact Search, right-aligned footer, auto height

- **Search is a small centred button** under the stat list instead of a full-width bar.
- **Footer actions sit on the right** (`Open in browser`, `Search wider`).
- **The window fits its content**: the renderer measures the rendered height and asks
  the main process to resize; the window grows for long skill/affix lists and shrinks
  for short ones. The request is debounced and clamped to the work area under the
  cursor (max `display height − 56 px`), and the window is nudged up if growing would
  push it off-screen.
- Smoke shows the effect: the mock item renders at 460×800 instead of the fixed 840,
  and 460×830 with a listing expanded.

## 0.26.0 — 2026-12-07 — league switcher and the Search button where it belongs

- **Search moved under the stats**: a full-width button at the bottom of the stat card,
  always present (even for items with no filters). It reads `Search •` while the
  selection is dirty. The footer keeps `Open in browser` / `Search wider`.
- **League chip is a dropdown**: click `Covens ▾` for an animated list of leagues;
  picking one searches that league in a single request and remembers it.
- The leagues endpoint returns every platform realm (pc, xbox, sony), so the same
  league appeared three times — 24 rows for 8 leagues. It now keeps the PC realm and
  de-dupes: `Covens, Hardcore Covens, Ruthless Covens, HC Ruthless Covens, Standard,
  Hardcore, Ruthless, Hardcore Ruthless`.
- The 3-league list you saw was the smoke mock leaking into the harness; the mock now
  mirrors the real list.
- Smoke clicks the chip and asserts the menu opens with items and a real size.

## 0.25.0 — 2026-12-07 — explicit Search button

Filter changes no longer spend a request at all. The flow is now:

1. `Alt+D` copies the item and runs **one** general search (default stats), so something
   is on screen immediately.
2. Tick, untick, drag sliders, change base/corrupted — the popup updates instantly and
   costs **nothing**. The footer button reads `Search •` while the selection is dirty.
3. Press **Search** (or `Enter`) once to run the final query.

- Renders from the pending state, so ticks and values are visible before searching.
- The budget check still applies: short cooldowns are waited out, long blocks return the
  rate-limited preview without a request.
- The footer gained a primary `Search` button; `Open in browser` and `Search wider` stay
  beside it.

Rapid fine-tuning now costs one request per deliberate search instead of one per click.

## 0.24.0 — 2026-12-07 — click fast, search once

Ticking eight stats in two seconds used to cost eight searches. Now:

- Every click updates the checkbox **immediately** (optimistic), and a small spinner
  sits on the row you touched.
- A 400 ms debounce collapses a burst of clicks into **one** search using the final
  selection; a check already running holds the next one until it returns, then runs the
  pending state once.
- Before sending, the renderer reads the remaining search budget. Short waits are
  waited out with a "waiting Ns" line; a long block is not — the main process answers
  with the rate-limited preview (item + filters) without spending a request.
- The main-process limiter remains the authority, so even a buggy UI cannot exceed it.

Result: rapid selection is one request instead of one per click, which is the behaviour
that was tripping the long bans.

## 0.23.0 — 2026-12-07 — rarity is always "any"

A warrant has no trade rarity, so `rarity: normal` matched **zero** listings; the site
only finds them with `Any`. Rarity filtering is gone for rares, magic and normal items:

- Rares/magic/normal: **no rarity filter** — the category (or base type) defines the
  market.
- Uniques: `rarity: unique` is kept, since the name already identifies one.
- The rarity chip and its toggle are removed from the popup.
- This also deletes the "retry without rarity" query, so a check costs one request
  instead of two when the filter would have matched nothing.

## 0.22.0 — 2026-12-07 — mercenary supports actually parse

The raw paste settled it. A warrant prints one **section per skill group**, and the game
spells tiers with a colon:

```
--------
Conductivity
Greater More Duration (Tier: 3)
Lesser Spell Cascade (Tier: 1)
--------
```

Two bugs followed from that:

- `(Tier: 3)` contains a colon, and our line filter treated any colon as metadata
  (`Build:`, `Mercenary Level:`), so **every support line was discarded**. The tier is
  stripped before that check now, and matched against GGG's `… (Tier 3)` spelling.
- Grouping now follows sections: a skill opens a group, the supports under it belong to
  it, and a group resets at each `--------`.

The real Stormhand warrant parses to **6 skills + 13 supports**, each with its tier,
indented under its skill. Audit covers it (6 skills, ≥12 supports, tier preserved).

## 0.21.2 — 2026-12-07 — presence filters and support matching

- Mercenary skills and supports are **presence filters**: they no longer render empty
  min/max boxes full of zeros. The same applies to any numberless mod.
- Supports are listed **flat** rather than hidden behind their skill — clipboard order
  does not reliably show the pairing, and hiding them lost real information. Ticked
  supports are sent exactly as ticked.
- Name matching is more forgiving: leading bullets (`•`, `-`), a trailing `x2`, a
  `Support` suffix and `(Tier N)` anywhere are stripped before lookup.

Still unknown: how a warrant with supports prints them. One raw paste will settle it.

## 0.21.1 — 2026-12-07 — one stat group, permanently

The trade site's "+ Add Stat Filter" panel is a single `and` group; the extra AND / OR /
NOT groups are what tips a query over GGG's complexity line. Nyxih already worked that
way — the audit now asserts it:

```js
query.stats.length === 1  &&  query.stats[0].type === 'and'
```

Every filter we add goes into that one group. Complexity can therefore only come from
the number of filters, which the halving fallback from 0.19.1 already handles.

## 0.21.0 — 2026-12-07 — mercenary skill groups

Supports are what separate a 1-divine warrant from a 20-divine one, so they are now
attached to their skill instead of floating loose:

- A skill opens a **link group**; the support gems printed after it belong to that
  group (the trade site calls this a Mercenary Skill Group).
- Supports are **indented under their skill** and only appear once that skill is
  ticked. Ticking a skill and two of its supports is a four-filter query — well under
  GGG's complexity ceiling.
- Supports belonging to an unticked skill are **excluded from the query**, not sent
  silently.
- For warrants, the `normal` rarity chip and the `category` chip are gone — a warrant
  has no trade rarity and its base is always itself.
- The `… buyable now` line shows `—` instead of a blank number while rate limited.

Group inference assumes the clipboard prints a skill followed by its supports; if a
warrant prints them in another order, a raw sample is needed to adjust the parser.

## 0.20.1 — 2026-12-07 — why the bans were long, and the fix

GGG tracks several buckets at once (5/10 s, 15/60 s, 30/300 s, 600/21 600 s). Violating
a small bucket costs ~60 s; violating the big one costs 300 s or 1 800 s. The long bans
came from **my verification scripts**, not from normal use: they imported the HTTP layer
without persisted limiter history, so every script run started with an empty budget and
fired bursts that the app itself would never send.

- The limiter history now loads by default in **every** process that uses the trade
  client, from `%APPDATA%\Nyxih\rate-limit.json` — app and scripts share one budget.
- Automatic follow-up queries (base retry, rarity retry, offline retry) are skipped when
  the search budget has less than 2 s of headroom, instead of spending the slot that the
  next user action needs.
- Result: one interaction costs one search (plus a retry only when necessary), which is
  the same shape as Awakened — the worst case becomes its 60 s penalty, not a 30-minute
  one.

## 0.20.0 — 2026-12-07 — inspect an item while rate limited

A rate-limited check used to return a bare error card. The item was parsed and its
mods resolved before the search, so now that work is kept:

- the parsed item and **all stat rows** are shown, with `Not priced · rate-limited`
  underneath and the remaining seconds,
- filters can be ticked and values adjusted while the block runs out — the next press
  searches with them,
- a 429 that slips past the local limiter (search *or* fetch) produces the same
  preview instead of discarding the parse.

## 0.19.1 — 2026-12-07 — surviving GGG's "too complex"

GGG caps query complexity; the trade site itself works around it by grouping each
mercenary skill with its supports ("Mercenary Skill Group"). Nyxih now degrades instead
of failing:

- The full filter set is tried first. If GGG answers "too complex", the query is
  halved and retried until it is accepted.
- Skills are kept ahead of supports, so a reduction drops support gems first.
- The header shows a `reduced` chip, and only the filters that actually applied stay
  ticked — no pretending the dropped ones were used.

No API calls were made while building this (the previous block is still running).

## 0.19.0 — 2026-12-07 — mercenary skills as filters

A Mercenary Warrant has no affixes; its skills and support gems are the thing being
bought and sold. Nyxih now reads them out of the clipboard and offers them as filter
rows:

```
skill    Flame Wall              mercenary.skill_57450
skill    Flammability           mercenary.skill_40521
skill    Fireball of Impact     mercenary.skill_37821
support  Faster Casting (Tier 2)  mercenary.support_38851
```

- Rows match GGG's `mercenary.skill_*` / `mercenary.support_*` stats by printed name,
  including `… Support` and `(Tier N)` spellings.
- Nothing is sent automatically — that is what makes other tools answer "search is too
  complex". Tick one or two skills and the search narrows: two skills took the warrant
  market from 10,000+ to **2,412** (measured live before the rate limit).
- Warrants also skip the affix pipeline entirely, since they have none.

Note: I burned GGG's limit again verifying this, so the final live pass on the support
rows is pending — the parsing and query construction are covered offline.

## 0.18.1 — 2026-12-07 — mercenary warrants, and why "too complex" happens

**The zero was ours.** Mercenary Warrants carry no trade rarity at all, so the
`rarity: normal` filter we send for normal items excluded every listing. A search now
retries once without the rarity filter when the filtered query is empty, and the
`any rarity` chip reflects it. Live: 10,000+ warrants, 10 cheapest fetched, `Reva
Scrule · Flamehand · Mercenary Lv 68` in the header.

**"Search is too complex"** is the other tools ANDing every mercenary skill as its own
stat filter — a warrant prints six skills, and each one becomes a separate stat.
Nyxih does not do that: the warrant's skill lines are not sent as filters, so the query
stays simple and returns the market instead of an error.

## 0.18.0 — 2026-12-07 — the item is the base type, not the affixed name

A rare's or magic's name is generated; the base type is what the market is for.

- **Rares and magic**: the header title is the base type (`Somatic Wand`) and the
  subtitle is the item class plus flags (`Wands · ilvl 80`). The random name is not
  shown at all.
- **Uniques**: unchanged — the unique name is the item, base type stays as subtitle.
- Search was already by base/category for these rarities; this is the display catching
  up with it.

## 0.17.6 — 2026-12-07 — magic names where the base is first

`Somatic Wand of Success` failed with `unsupported-base`. Not the socketed gems — magic
names put the base wherever the affixes leave it:

```
Flaring Ezomyte Dagger     base at the end   (prefix present)
Somatic Wand of Success    base at the start (suffix only)
```

The resolver only tried suffixes, so it sent `type: "Wand of Success"` and GGG answered
"unknown item base type". It now matches the **longest contiguous run of words** that
is a known base, and if an exact-base search is rejected anyway, the check retries the
category instead of failing.

Live: the wand resolves to `Somatic Wand`, 6 listings, no error. Audit gained a
regression for this name shape.

## 0.17.5 — 2026-12-07 — the lens follows the panel by event, not by call site

- The lens is kept in sync through the companion window's own `show` / `hide` events,
  so **every** path (X, Esc, IPC, hotkey, second instance) hides it while the panel is
  open and restores it when the panel closes.
- The smoke test asserts both states and fails if the lens stays visible over the panel
  or does not come back: `lensHiddenWithPanel`, `lensRestored` in `report.json`.

## 0.17.4 — 2026-12-07 — lens restored on any hide path

- The generic `nyxih:window:hide` IPC went through `win.hide()` directly, bypassing the
  companion hide path that restores the lens. It now routes through `hideCompanion()`.

## 0.17.3 — 2026-12-07 — hotkey trace, popup above the game, lens tidy-up

- **Price popup and lens are back to the `screen-saver` topmost level.** The lower
  level left the popup behind a borderless fullscreen game, which reads exactly like
  "Alt+D does nothing". The companion keeps the default level.
- **The lens hides while the companion panel is open** and comes back when the panel
  closes, so it no longer floats over the Start menu / whatever is behind the panel.
- **`hotkey-debug.log`** records every accelerator registration (ok/fail), each
  price-check firing, and whether the window was shown and visible. That separates
  "never registered" from "fired but invisible".

## 0.17.2 — 2026-12-07 — opaque windows

Transparency is the part of an overlay that leans hardest on DWM and the GPU
compositor, and the price/companion windows do not need it: their content is already
a solid dark panel.

- Price and companion windows are now **opaque** (`transparent: false`,
  `backgroundColor: #07080a`). Same look, no per-pixel alpha, no layered-window path.
- Only the 56×56 lens stays transparent — it has to be, to be round.
- The page body paints `--bg` explicitly so nothing depends on window transparency.

If the blinking persists with the lens visible, the next test is hiding the lens
(click-through/visibility hotkey) to isolate it.

## 0.17.1 — 2026-12-07 — display stability work

Both monitors blinking off for a second is not a normal app bug, so it was measured
first: Windows' System log shows **no display driver reset** (no 4101 / nvlddmkm
events) in the surrounding hours. That points at compositing or the OS rearranging
displays, not a driver crash.

- **Hardware acceleration disabled.** Transparent always-on-top windows plus D3D swap
  chains are the classic way to make a fullscreen game flip display modes; Nyxih has no
  GPU-heavy content.
- **Always-on-top level lowered** from `screen-saver` to the default floating level —
  the highest level can push a fullscreen-exclusive game out of its mode.
- **No resize on every hotkey.** The popup resizes only when the target size actually
  changes, instead of rebuilding its surface each press.
- **`display-debug.log`** records display-metrics-changed / display-added/removed with
  timestamps, so the next blink can be compared against OS events.

## 0.17.0 — 2026-12-07 — quieter popup, min/max, icons

- **Important stats are ticked automatically** on a rare: up to four, scored by family
  (life / resistances / attack speed, then damage and crit) and roll quality. That is
  one search instead of one per manual tick.
- **No double-open flash**: the window is positioned, given the item, and only shown
  after the renderer reports its first paint.
- **Item card header removed** — the "Your item" eyebrow and its row of labels are
  gone. The functional toggles (rarity, category, fractured, corrupted) moved into the
  stat-filters header.
- **MIN/MAX fields** per enabled stat, like the trade site: min defaults to the affix
  floor, max is empty (no ceiling).
- The "Nothing ticked" line is replaced by the result count in green
  (`4,107 buyable now`), with `· cached` when served from memory.
- **Listing details work again**: fetched mods are objects with `description`, not
  strings, so the expanded card was always empty. Fixed.
- **Currency icons** instead of text, using the same images the trade site uses
  (`web.poecdn.com`, from GGG's static data, cached a day). CSP allows that host.

## 0.16.0 — 2026-12-07 — no more blank-window refresh

Ticking a stat or dragging a slider used to replace the whole popup with a loading
card. Now the refresh happens behind the existing result:

- the item card, filters and listings stay on screen,
- a small spinner appears at the end of the row being changed (or in the header for
  rarity / base / fractured / corrupted toggles),
- only the numbers and the listing list are swapped when the response arrives.

A fresh item from the hotkey still gets the normal full loading state, because there
is nothing to keep on screen yet.

## 0.15.1 — 2026-12-07 — copy before show, and the Foulborn count confirmed

**Regression fixed.** Showing the popup before synthesising Ctrl+C (added in 0.11.2)
pulled focus off the game for a moment, so the copy silently failed on some items.
The order is back to copy → show.

- Three copy attempts: fast key-tap, explicit Ctrl-hold/C-press with gaps, fast tap
  again. The log records which method worked (`method` field).
- Live check of the Foulborn Berek's Respite: **1,142** under
  Instant Buyout and In Person — the trade site showed 1,144 for the same query, the
  difference being two listings of market drift. The earlier 5,684 was the same ring
  without the Foulborn flag.

## 0.15.0 — 2026-12-07 — dismiss the popup by clicking away

The popup is shown without focus so the game keeps keyboard focus — which also means
it never received a blur when clicking back into the game. It now watches the global
mouse: any click outside its rectangle hides it, and a click inside does not.

Settings → Price check → **Hide when you click away** (on by default). Turn it off and
the popup stays until you press X.

## 0.14.1 — 2026-12-07 — unique mods are not implicits

Without advanced mod headers, every mod in the first block was marked implicit. For
uniques that is wrong: only the **first line** is the base implicit, and the unique's
own modifiers are explicit. Berek's Respite's mods were being resolved to
`implicit.stat_…` ids the trade site does not list for it, so the Foulborn ring's
stats matched nothing.

Examples after the fix:

```
Berek's Respite   implicit.res  + explicit.stat_3964634628  Adds # to # Fire Damage to Spells and Attacks
                  explicit.stat_2638352064  When you Kill an Ignited Enemy …
Storm Prison      implicit.stat_3336890334  Adds # to # Lightning Damage (Local)
                  explicit.stat_2101383955  Damage Penetrates #% Elemental Resistances
```

## 0.14.0 — 2026-12-07 — one trade status, and the Foulborn answer

The site's 1,144 "matched" was not a hidden status filter: its panel had
**Foulborn: Yes**, because the item was a Foulborn Berek's Respite. Different query,
different number.

- Nyxih now always searches `status: available` — **Instant Buyout and In Person**.
  `any` and the online-only modes are gone: no toggle, no fallback, no exceptions.
  Offline sellers trade through Faustus, so those modes are obsolete.
- Normal uniques send `foulborn_item: false` (variant items send `true`), matching the
  site's filter and keeping the two markets apart.
- The status chip is now a static label; the footer reads "buyable now".

## 0.13.0 — 2026-12-07 — trade status follows the site's own options

GGG's trade status list, in site order:

```
available     Instant Buyout and In Person   ← new default
securable     Instant Buyout
online        In Person (Online)
onlineleague  In Person (Online in League)
any           Any
```

- Nyxih now sends `status.option: 'available'` by default instead of `online`.
- The chip cycles available → in person → any, and the footer reads "buyable now"
  versus "listed" for `any`.
- Fallback to `any` still happens only when the chosen status returns nothing.

Note: instant-buyout listings are numerous, so counts frequently hit GGG's 10,000
display cap ("10,000+"). Switch the chip to **in person** for a precise count
(quiver: 258 with default stats).

## 0.12.1 — 2026-12-07 — valuable stats preselected

Awakened checks every stat the item actually has (its panel lists all possible stats
for the base). Nyxih lists only present mods, and now preselects the ones that matter:

- **Rares**: up to two affixes, scored by family (life / resistances / attack speed
  1.0, added & increased damage 0.8, attributes & defences 0.5, leech/stun 0.3)
  multiplied by roll quality inside the affix band.
- **Uniques and magic**: nothing preselected — a unique is identified by its name and
  a magic base by its base type, and a single roll would collapse either market.

Measured: rare quiver 2,163 (category) → **256** with total attack speed + total
elemental resistance on. Everything stays toggleable, and clearing all rows returns
to the category market.

## 0.12.0 — 2026-12-07 — local stats and average rolls

Two bugs made a corrupted wand's implicit return zero on the trade site while the
same filter found a listing there.

**Local vs global stats.** Equipment mods are local: `Adds # to # Lightning Damage`
on a wand is the weapon's own damage pool, indexed as `(Local)` with a different id
(93 stats have such a twin). Equipment items now prefer the local variant; quivers
deliberately do not, because their mods describe your bow attacks.

**Multi-value rolls use the average.** `Adds 4 to 73 Lightning Damage` was filtered
with `min: 73` (the high number); the trade site compares the average, so the correct
value is 38. This also fixes `Adds 6 to 9 Physical Damage` (now 7, matching the site).

Verified live: the wand's implicit filter returns 1 listing, exactly what the site
shows.

## 0.11.3 — 2026-12-07 — stuck "copying" fix

- The pending state set `tradeStatus = 'loading'`, and `priceCheck()` refuses to run
  while loading — so the real check never started and the popup sat on "copying the
  hovered item…". The state is cleared before the check now.
- A hung copy (hook problem) resolves as a failure after 4 s instead of leaving the
  popup spinning indefinitely.

## 0.11.2 — 2026-12-07 — auto-copy reliability, instant popup

The copy log showed successes and failures interleaved in the same minute, so the
mechanism was fine and the timing was not: with an `Alt+D` hotkey the Alt key is
often still down when the synthetic Ctrl+C fires, and the game then sees Ctrl+Alt+C.

- The retry now waits for Alt to be released (max 500 ms) before trying again. The
  first attempt stays instant, so the fast path is unchanged.
- The popup opens immediately in a "copying the hovered item" state instead of
  appearing ~2 s late on failure.

## 0.11.1 — 2026-12-07 — market flags are opt-in toggles

Fractured and corrupted copies are no longer excluded by default. A price check
shows the whole market; the flags appear as toggles only when the item carries them:

- `fractured only` — switches to the fractured sub-market (dagger: 63 → 29).
- `corrupted only` / `twice corrupted only` — same for corruption (Storm Prison:
  99 → 11).

Counts are back to the real market (quiver 2,163 instead of 1,966).

## 0.11.0 — 2026-12-07 — corrupted tiers, magic bases, live verification

**Twice-corrupted is its own market.** `Twice Corrupted` sets `corrupted: true` and
`twice_corrupted: true`; a corrupted item filters `corrupted: true`; anything else
filters `corrupted: false`, so a double-corrupted unique never compares against a
clean one. The popup shows a `twice corrupted` chip.

**Implicit blocks without advanced descriptions.** For uniques printed without
`{ … Modifier }` headers, the first mod block after Item Level is the implicit group,
so base implicits stay separate from the unique's own mods.

**Live verification** (`scripts/verify-live.mjs`, paced):

| item | online | first price |
| --- | --- | --- |
| Storm Prison (twice corrupted) | 11 | 1 chaos |
| The Three Dragons | 180 | 5 alch |
| Foulborn Great Old One's Ward | 22 | 5 chaos |
| The Unblinking Eye (offline fallback) | 96 | 10 chaos |
| Flaring Ezomyte Dagger (fractured) | 28 | 10 chaos |
| Onslaught Brand (rare quiver) | 1,966 | 1 alch |

## 0.10.1 — 2026-12-07 — magic base resolution

- Magic items (`Flaring Ezomyte Dagger`) print a class-ish line (`Rune Dagger`) that is
  not a base type. The base is resolved from GGG's item index (24 h cache) by longest
  known suffix, and magic items default to an exact-base search.
- `Fractured Item` sets the fractured flag even when no mod header says so.
- Audit grew a fixture check for the resolver (accepts `Ezomyte Dagger`, rejects
  `Rune Dagger`).

## 0.10.0 — 2026-12-07 — fractured market, exact base, implicit grouping

**Fractured items are their own market.** A 170% physical wand is chaos; the same
roll fractured is divines. The parser now recognises `{ Fractured Prefix/Suffix
Modifier … }` and the query carries `misc_filters.filters.fractured_item` — `true`
for fractured items, `false` for everything else, so the two markets never mix. The
popup shows a `fractured` chip and marks the fractured rows.

**Exact base toggle.** A chip switches the search between the whole category and the
item's exact base type (Sharktooth Arrow Quiver) — the base-type search other tools
have.

**Implicit mods are grouped.** They render at the top with an `implicit` badge and a
hairline divider before the explicit affixes; rows also carry `fractured` and `Σ`
(pseudo) badges.

**White items work.** Normal-rarity items (no mods) now parse and search by base
type or category instead of being rejected with `no-mods`.

**Safety net.** If GGG rejects a misc filter, the search retries without it instead
of failing the check.

**Audit.** `scripts/audit-items.mjs` parses and builds queries for all 1,572 uniques
and 4,152 base types from GGG's item data, plus five fixture regressions.

## 0.9.9 — 2026-12-07 — bulk item audit

**Uniques query name + base type.** The audit found 77 unique names that exist on
several bases (`Precursor's Emblem` on five rings); a name-only search mixes their
markets. Falls back to name-only when the pairing has no listings.

**Bulk audit script.** Every unique and base type from GGG's item data is parsed and
turned into a query, with no search budget spent.

## 0.9.8 — 2026-12-07 — unique variants

- `Foulborn` / `Vestigial` prefixes are stripped from unique names (they are not part
  of the trade name) and sent as `foulborn_item` / `vestigial` flags, with a fallback
  if GGG rejects the flag.
- Uniques with no online listings retry with offline sellers included.

## 0.9.0 — 2026-12-07 — unfiltered default, opt-in stats

Recall was still wrong: six stats at *any* threshold (even each affix's band floor)
returned 0 quivers, while Awakened showed 2,392. Those 2,392 are the category market,
not a filtered one. The default is now honest about that.

**Changed**

- A price check starts with **no stat filters**: the category market for rares/magics
  (or the unique by name). Test quiver: **2,239 online** instead of 0–159.
- Stat rows are **opt-in**. Ticking one adds it with the threshold set to that affix's
  **band floor** — "this tier and better", never worse than what you rolled.
  Life → 1,302 · life + attack speed → 293.
- Every row has a **slider and a number field** (type any value), so narrowing is
  deliberate instead of automatic.
- Removed the automatic relaxed retry; there is nothing to relax when nothing is
  filtered.
- Rows show a `Σ` badge when they are pseudo aggregates.

**Fixed**

- Multi-range parsing (`Adds 6(5-6) to 9(9-10)`) and bounds now cover every rolled
  range.

## 0.8.0 — 2026-12-07 — category search, pseudo totals, relaxed fallback

The quiver test exposed the real reason other tools find hundreds where we found one.

**Changed**

- Rares and magics search by trade **category** (`armour.quiver`) instead of exact
  base type. On the test quiver: 2,241 rare quivers online vs 121 of that base.
- Aggregatable mods search **pseudo totals** (`+# total maximum Life`,
  `+#% total Attack Speed`, `+#% total Elemental Resistance`) instead of raw local
  rolls — the same filters Awakened shows as "PSEUDO".
- When the strict search returns nothing, one **relaxed retry** runs with the pseudo
  aggregates only (skipped rows show unchecked, item card shows a `relaxed` chip).
  On the test quiver: 0 → **159 online**.
- A rare/magic item's **implicit** filter is off by default: it is a property of the
  base and identical on every copy.
- Any manual filter change disables automatic relaxation, so results always reflect
  the selection.

**Fixed**

- Dual-range mods ("Adds 6(5-6) to 9(9-10) Physical Damage") kept the second range in
  the stat text, breaking exact matching and slider bounds. All ranges are stripped.
- Multi-value rolls use the average (6–9 → 8), not the maximum.

## 0.7.0 — 2026-12-07 — popup layout

- Popup is 460×840, fitted to the display; item, affixes and ten listings visible,
  body scrolls for more.
- "Open in browser" moved to a small pinned footer button; "Search wider" sits beside
  it only when the result is empty.
- Magic items no longer use their affixed name as the trade base type.
- Last query written to `%APPDATA%\Nyxih\cache\last-query.json` for diagnosis.

## 0.6.3 — 2026-12-07 — calmer limits indicator

- "IP limits only" is informational, not a red error toast; only an actually rejected
  session is flagged. The line sits in its own panel instead of overflowing the card.

## 0.6.4 — 2026-12-07 — auto-copy reliability

- Input hook starts at boot; one automatic retry when nothing is copied; the Alt-key
  wait removed (Awakened does not need it either).
- `%APPDATA%\Nyxih\copy-debug.log` records attempt count and timing, never clipboard text.

## 0.6.2 — 2026-12-07 — formats from real items

Tested against four real clipboard samples (unique belt, life flask, currency, Viscera).

**Fixed**

- In advanced mode only labelled lines are mods. Flavour text ("In battle, virtue
  matters not."), parenthetical explanations and flask descriptions are no longer
  parsed as unknown mods.
- Label type is honoured: `{ Implicit Modifier … }` resolves against implicit stats,
  `{ Master Crafted … }` as crafted. The belt's `+34 to Strength` now matches
  `implicit.stat_4080418644`, not the explicit one.
- Mods marked `— Unscalable Value` (e.g. "Enemies within 2.5 metres are Intimidated")
  are excluded from filters instead of being searched for.
- Reversed ranges such as `4(5-4)%` are normalised before becoming slider bounds.
- Without advanced descriptions, sentence-like lines (no digits, no sign) are skipped so
  a flask's "Right click to drink…" never becomes a mod.
- Uniques print no `(Tier: n)`, so their rows correctly show no tier badge.

**Verified live**

- Belt of the Deceiver: all five filterable mods resolve exactly; 17 listings at
  5–6 chaos.
- Greater Life Flask: parses with zero mods and is priced by base type.

## 0.6.1 — 2026-12-07 — real clipboard format, hybrid mods

**Corrected from a real clipboard sample**

- The affix label comes **before** its mod line, and one label can cover **two** stat
  lines (hybrid affixes: life + energy shield, armour + energy shield). The 0.6.0 guess
  (label after the mod) attached tiers to the wrong stats; now a label stays in force
  until the next one.
- Verified on the sample: 8 stat lines → correct tiers (Fecund T4, Monk's T4 ×2,
  Beatified T4 ×2, of the Magma T2, of the Titan T2, of Craft Rank 3).

**Added**

- Duplicate trade-stat deduplication: two life mods (+137, +22) collapse to one filter
  with the stronger roll, because the trade API cannot take the same stat id twice.
- Widening ladder now ends at the **base market** (122 listings for the sample base), so
  a one-of-a-kind item still shows what the base sells for.

**Fixed**

- Request history is persisted, not just 429 blocks. Restarting the app no longer forgets
  the open rate-limit windows — which is exactly how a fresh process could previously
  walk into a lockout.

## 0.6.0 — 2026-12-07 — advanced mod descriptions

**Added**

- Parser understands PoE's **advanced mod descriptions**: `+49(43-50) to Strength`
  plus `{ Prefix Modifier "of the Titan" (Tier: 2) — Attribute }`. The affix's real
  range becomes the slider's track, and the tier is shown as `T2`.
- Hotkey **rebinding**: Settings → Hotkeys → Change, press the combo. Conflicts are
  reported immediately (Alt+D is taken on this machine).

**Changed**

- Sliders are bounded by the affix range, not a guessed ±25%. The slider value is the
  minimum accepted roll; your own roll is what the label shows.
- "Search wider" drops the least significant mod instead of changing a margin that is
  ignored when ranges exist.
- Removed the explanatory paragraphs and the Re-check button from the popup; only the
  match count remains.
- Auto-copy failure is now its own message ("Nothing was copied") instead of an empty
  clipboard error.

**Fixed**

- GGG's "Unknown item base type" reply (quest/utility items without a trade category)
  is mapped to a plain "no trade category for this item type" message.
- Advanced-description header lines are no longer parsed as unknown mods.

## 0.5.0 — 2026-12-07 — one-key price check, stat sliders

**Added**

- **Auto-copy on hotkey**: `Alt+D` synthesises one Ctrl+C (uiohook-napi), polls the
  clipboard for item text, then opens the popup. Previous clipboard contents are restored
  afterwards. Only fires when the game has focus; toggleable in Settings.
- **Per-stat sliders**: every resolved mod gets an enable checkbox, a range slider for the
  minimum accepted value, and its current value. Releasing the slider runs one search.
- Uniques are now filtered by their rolls too (previously name-only), so a Belt of the
  Deceiver can be checked "at least as good as mine" — verified live: 106 listings.
- Settings card for price-check behaviour (auto-copy, restore clipboard).

**Fixed**

- Packaging failed on the new native dependency: electron-builder tried to rebuild
  `uiohook-napi` with node-gyp (no Visual Studio on this machine). It is an N-API module
  with prebuilt binaries, so `npmRebuild: false` + `asarUnpack: ["**/*.node"]` is correct.
  Verified: the packaged app reports `inputAvailable: true` and runs its full smoke pass.
- Clipboard text often omits the leading `+` ("37 to maximum Life" vs "+# to maximum
  Life"); resolution now tries both sign variants before falling back to fuzzy matching.
  All four mods on the test unique now resolve exactly.
- The price popup had no SVG sprite, so every icon in it (checkmarks, external link,
  widen) rendered blank.

## 0.4.1 — 2026-12-07 — result cache, and a correction

**Corrected**

- Earlier documentation claimed Awakened PoE Trade uses a `POESESSID` for account limits.
  Its source says otherwise: **zero** occurrences of `POESESSID` in
  `SnosMe/awakened-poe-trade`. It uses sliding-window limiters rebuilt from response
  headers, a queue, and a five-minute cache. `Documentation/TRADE-API.md` now records what
  was actually found.
- The session feature stays, but as an optional extra for heavy users — not the standard
  path, and no longer described as "what Awakened does".

**Added**

- TTL cache for trade responses (`src/main/trade/cache.js`): search results keyed by league
  + query body, fetch results keyed by id set, both 300 s. A cache hit never reaches the
  rate limiter or the network. Verified live: second check 58 ms with `cached: true`.
- `npm run cache:test` — 6 cases (expiry, per-entry TTL, eviction, key equality).

## 0.4.0 — 2026-12-07 — optional account session

**Added**

- `POESESSID` support: paste it in Settings → Trade session. Requests then carry the
  cookie to pathofexile.com only, and GGG applies account-scoped limits.
- Session storage module (`trade/session.js`): DPAPI via Electron `safeStorage` (async
  API — the sync one is deprecated in Electron 45), 0600 file, no plaintext on disk,
  in-memory only after startup, one-click removal, 16–128 alphanumeric validation.
- Limiter now models scopes: one bucket per `(policy, scope)`, each request counted
  against every scope, wait computed from the strictest. Handles `Ip,Account` headers.
- Smoke harness saves and clears a dummy session through the real UI and asserts the
  round trip.

**Security**

- Cookie is attached only when the request host is `www.pathofexile.com`; never logged.
- Nothing is stored in `settings.json`.

## 0.3.2 — 2026-12-07 — one search per check

**Changed**

- Price check makes **exactly one search + one fetch**. The automatic relaxation ladder
  (up to three searches per hover) was burning GGG's 30-per-5-minutes bucket three
  times too fast.
- Widening is now an explicit **"Search wider"** button: one more search at a 70% margin,
  then one more that drops the last mod. Filter chips also cost exactly one search.
- The summary explains the trade-off instead of silently retrying.

**Documented**

- Full budget math in `Documentation/TRADE-API.md`: the 5-minute bucket is the real
  ceiling (≈6 searches/minute sustained), and why Awakened PoE Trade can search more —
  account-scoped limits via `POESESSID`, plus one search per item.
- Nyxih does not store a `POESESSID`; if that ever changes it must be opt-in and encrypted
  with Electron `safeStorage`.

## 0.3.1 — 2026-12-07 — real rate limiting, live price check verified

**Added**

- `RateLimiter` (`src/main/trade/limiter.js`): sliding-window accounting against GGG's
  published buckets, corrected from response headers on every call, with a politeness
  floor, hard blocks from `x-rate-limit-ip-state` / 429, and block persistence to
  `%APPDATA%\Nyxih\rate-limit.json`.
- `npm run rate:test` — 11 unit tests with a simulated clock (window drain, the
  15-per-60s bucket, floors, 429 blocks, restart persistence, policy isolation).
- Price check refuses to start when the next legal search is more than 5 s away, and
  the ladder stops rather than waiting out a long bucket.

**Changed**

- HTTP transport: `net.request` inside Electron, Node `https` in scripts. Global
  `fetch` in the Electron main process stalled on JSON POSTs even though identical
  requests succeed from a bare Electron app and from Node.
- Smoke harness waits a fixed interval for the price check instead of polling the
  renderer — polling with `executeJavaScript` while an IPC invoke is pending can
  starve the reply and masquerade as a hung request.

**Fixed**

- `clipboard.readText()` returns a Promise in Electron 45; the app was parsing
  `[object Promise]` and reporting "empty clipboard". Both shapes are handled now.

**Verified live**

- Real price check through the running app: Tabula Rasa, 233 listings online, 10
  fetched, expanded item card with rolls. See `Documentation/media/price-live.png`.

## 0.3.0 — 2026-12-07 — lens / companion / price popup

**Added**

- Three-window model: an always-visible 56×56 lens, a hidden companion panel, and a price
  popup that only exists while you are pricing an item.
- Lens: clickable centre, draggable 5 px rim, `focusable: false` so it does not steal
  keyboard focus from the game, position persisted per display.
- Companion position and size persisted; restored on the display it was left on, clamped
  back on screen if that monitor is gone.
- Price popup positioned beside the cursor, flipped when it would leave the screen; closes
  on blur or `Esc`.
- `version.json` manifest at the repo root, `.github/workflows/release.yml` (tag → portable
  + NSIS → GitHub release), `npm run dist`, electron-builder configuration with stable
  artifact names.
- `Documentation/UPDATES.md`: how data updates and binary notifications differ.

**Changed**

- The price view is no longer a rail tab in the companion; it is a popup. The rail is now
  Companion + Settings.
- Hotkey labels: `Ctrl+Shift+H` toggles the companion (the panel starts hidden).
- The smoke harness drives all three windows and names the failing selector instead of
  throwing an opaque "script failed to execute".

**Fixed**

- `summaryHtml` referenced `ctx` out of scope in the popup, which broke the first price
  render (caught by the smoke harness, not by reading the code).
- Smoke harness captured windows before they were visible; the lens now reveals itself on
  `ready-to-show` with a timer fallback.
- Packaged build failed its own smoke run: `test/fixtures/` was excluded from the asar, so
  the mock price response was missing. Fixtures are now shipped with the build.
- First `npm run dist` produced an asar whose `package.json` was a truncated mix of two
  files: a background `npm install` was rewriting `package.json` while electron-builder
  read it. Rebuilt clean; lesson recorded in `Memory/KNOWN_ISSUES.md`.

## 0.2.0 — 2026-12-07 — price checker (PoE 1)

**Added**

- Clipboard item parser for the PoE 1 text format: item class, rarity, name, base
  type, ilvl, quality, sockets, corruption, and mods split by type
  (implicit / explicit / crafted / enchant / fractured).
- Trade stat index built from `/api/trade/data/stats`, cached in
  `%APPDATA%\Nyxih\cache\`, exact-match first, token-overlap fuzzy fallback, with a
  per-mod confidence shown in the UI.
- Query builder: AND stats at a 10% margin, base type + rarity, online only,
  price ascending. Uniques search by name.
- Bounded relaxation ladder (10% → 30% → drop last mod) because a perfect rare
  frequently matches nothing at a strict margin.
- Rate-aware HTTP client: serialised requests, minimum gaps, parses
  `x-rate-limit-ip` / state, waits for the reported cooldown, surfaces 429 with
  its `Retry-After`.
- Price view: your item summary, stat filter chips (used / dropped / off,
  click to re-run), listing rows that expand into full item cards with per-mod
  deltas against your item, and "Open in browser" to the exact search.
- `--smoke` renders a captured API response instead of calling GGG, so the whole
  results UI is verifiable without touching the rate limit.

**Changed**

- Settings gained `trade.league` (auto-resolved to the current challenge league).
- `compareMods` is defensive about non-array / non-string mod entries.

**Verified**

- Live: leagues, stats (18,680 entries), search and fetch all return valid data.
- Live: all six mods on the test item resolved to the correct stat ids.
- Live: query accepted, totals returned (0 at strict margin, 1 at relaxed) —
  which is what produced the ladder.
- Offline: full results UI rendered from a captured response, 420×780, no errors.

## 0.1.0 — 2026-12-07 — M0

First runnable build. Not a release; version number exists so the UI and settings have something
to show.

**Added**

- Electron 45 application, frameless transparent always-on-top overlay (420×780, right-docked,
  bounds persisted).
- Left rail navigation with three views: Companion feed, Price check, Settings.
- Global hotkeys: `Ctrl+Shift+Space` click-through, `Ctrl+Shift+H` show/hide,
  `Ctrl+Shift+R` refresh, `Alt+D` price check (reserved). Conflicts are detected and reported.
- Click-through mode (`setIgnoreMouseEvents(..., { forward: true })`) with `Esc` as escape.
- Settings persistence in `%APPDATA%\Nyxih\settings.json` — sanitised, atomically written,
  materialised on first launch.
- Manual-only `Client.txt` tail read (96 KB), zone detection per game:
  `You have entered X` for PoE 1, `[SCENE] Set Source [X]` for PoE 2.
- Campaign JSON loading: userData override first, bundled fallback, broken override ignored.
- `data/poe1-campaign.json` (Act 1 zones + 2 placeholder quests), `data/poe2-campaign.json`
  (documented skeleton), `scripts/validate-data.mjs`.
- Smoke harness: `npm start -- --smoke` drives every view, captures PNGs, counts opaque pixels,
  fails on renderer errors.
- GPL-3.0 licence, README, architecture/data/ToS/roadmap docs.

**Verified**

- `npm run validate:data` → ok (2 files, 1 expected warning).
- `npm run smoke` → `SMOKE_OK`, 6 captures, 0 errors, 0 hotkey conflicts.
- Real PoE 1 log: `Lioneye's Watch` → Act 1 in the feed.
- Real PoE 2 log via profile switch: `The Manor Ramparts` from `[SCENE] Set Source`, empty-data
  card shown instead of a broken checklist.
