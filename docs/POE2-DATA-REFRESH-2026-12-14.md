# PoE2 data refresh — PoB-PoE2 v0.26.0 — 2026-12-14

> **Historical (1.0.0/1.0.0b).** The current matrix was rebuilt for 1.0.0c in
> 0.108.8; see [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md)
> and [POE2-1.0.0c-RESEARCH.md](POE2-1.0.0c-RESEARCH.md).

**Date:** 2026-12-14 22:50 CET · **Scope:** refresh the PoB-derived PoE2 inputs to
PoB-PoE2 **v0.26.0** (commit `3d6df1a6600976d50131baa5698e606f31e51db5`, tag
`v0.26.0`, committed 2026-12-14 02:12 −06:00), ingest Prospero's Coins / base
implicit skills / 1.0 gem changes, rebuild and validate the 1.0 DB, and check
coin price-check support. No live trade searches were run. No game data was
replaced.

**Result:** DB rebuilt green — `dataEra: 1.0`, `expectedUniques 67/67`,
`withMods: 56`, `gameDataVersion: 1.0.0`, integrity `ok`, DB SHA-256
`07ffbf14ddac9134e447f9f890d92b4cfbe11d5965ce7c29bf64b125908c10a7`.
`git status` outside the allowed PoE2 scope was left untouched (other agents'
campaign/timer work is present in the tree).

> **Superseded 2026-12-16.** The game export was refreshed to **1.0.0b** (build 27404403),
> the trade cache to 16 Dec, and the DB rebuilt again. The 11 missing layouts, 6 untraded
> uniques and Catharsis note below were re-checked; see
> [POE2-DATA-AUDIT-2026-12-16.md](POE2-DATA-AUDIT-2026-12-16.md) for the current state
> (12,988 mods, 830 unique rows, trade stat cache 9,429 rows). This document remains the
> 14 Dec PoB v0.26.0 refresh record.

## What was refreshed

### PoB input (the prior snapshot was not PoB repo data)

`.tools/poe2-pob-1.0` was **ggpk-explorer `export-pob`** output (report format +
`modules_run` match that tool; v1.17.0-era export from the 1.0.0 client), not
PoB-PoE2's `src/Data`. ggpk-explorer v1.17.7 (downloaded to
`.tools/refresh/ggpk-explorer-1.17.7.exe` for any future client export) still
has no AssassinCoin mod domain, so it cannot produce the v0.26.0 coin data.
The clean path used instead:

1. Cloned `PathOfBuildingCommunity/PathOfBuilding-PoE2` at tag `v0.26.0` into
   `.tools/poe2-pob-v0.26.0` (shallow; raw, gitignored).
2. Converted v0.26.0 `src/Data` Lua tables to the PoB-format JSON layout the
   build already consumes (fengari VM; helpers in `.tools/refresh/`:
   `pob-lua.mjs`, `build-pob-snapshot.mjs`). Output snapshot:
   `.tools/poe2-pob-v0.26.0-export` → installed as `data/poe2/pob`.
   Prior snapshot backed up at
   `.tools/poe2-pob-data-before-refresh-20261214`.
3. Refreshed `Bases/`, mod pools, `Gems.json`, `WorldAreas.json`, and added
   `ModAssassinCoin.json`; preserved `Uniques/` (legacy pre-1.0 layouts +
   `Generated1_0.json` generated from `data/poe2/unique-definitions-1.0.json`),
   `ClusterJewels.json`, `Rares.json`, and the non-build modules
   (`Skills/`, `StatDescriptions/`, `TimelessJewelData/`, etc.).

`data/poe2/pob/meta.json` now records the PoB SHA/tag/method; the build manifest
records `source.commit: 3d6df1a6…`, `sourceDate: 2026-12-14`.

### Ingested data and DB effect

| Input | Change | Verification |
| --- | --- | --- |
| `ModAssassinCoin.json` | **+319** mods (142 prefix / 177 suffix), 329 hash entries / 232 unique hashes | 319 rows in DB, **318 trade-mapped**; the 1 unmapped mod is disabled `Blackened Heart` (`hash 3073133883`, absent from the 9,325-entry trade-stat cache) |
| `Bases/coin.json` | 2 metadata rows collapse to 1 base **Prospero's Coin** (class `Coin`, tag `default`) | code `categoryFor('Coin') === null`; type-only trade query |
| `Uniques/coin` | v0.26.0 `Uniques/coin.lua` is **empty** (no unique coins) | 0 unique coin rows; local 1.0 layouts preserved |
| Base implicits | PoB bases carry implicit lines the game export misses; gpk/game-base pass no longer erases them | DB has `Grants Skill: Parry` on 118 modifier rows / 119 bases, `Raise Shield` 100/100, `Shrapnel Trap` 22/22; 804 bases non-empty implicit; 979 `BaseImplicit` modifiers |
| `Bases/*.json` | **1,842** unique base names (was 1,700): +146 names (Tower/Crest/Targe shield families, coin, etc.), −4 legacy names (`Maligaro's Perfection`, 3 `Shrine Sceptre (Purity of …)`) | 68 duplicate display names collapse last-wins, matching prior behaviour |
| Mod pools | `ModCharm 51, ModCorrupted 127, ModFlask 78, ModIncursionLimb 0, ModItem 2,672, ModItemExclusive 6,427, ModJewel 398, ModRunes 318, ModScalability 15,834, ModVeiled 443` | shared mod texts/trade hashes unchanged; v0.26.0 changes are `statOrder` renumbering (+1 in many rows), a few `weightVal`/`unscalable`/rune-field changes |
| `Gems.json` | **1,243** keys (was 1,331): removes 89 local-only keys incl. **Catharsis**, adds **Soul Crystal** | Soul Crystal present in DB; old PoB Catharsis support-gem key gone (see remaining gaps) |
| `WorldAreas.json` | 543 keys; keys/names match v0.26.0 (already true) | `monsterVarieties` differs for 52 areas; not a DB build input; `.tools/poe2-pob-1.0/WorldAreas.json` left for `build-area-index` |

### Build script changes (`scripts/build-poe2-matrix-db.mjs`)

- **Base implicit preservation:** when the game export's `implicit_text` does not
  cover every PoB implicit line, the PoB text is kept instead of being overwritten
  in place. Game text still wins when it is complete (normalises `{unscalable}` /
  `{variant:N}` markers and reversed ranges for comparison).
- **Coin mod ordering:** `ModAssassinCoin` mods are inserted after the normal mod
  pools. Before this, alphabetically-first coin mods like
  `AssassinCoinPrefixColdResistance1` hijacked ordinary `#% to Cold Resistance`
  classification (e.g. Blistering Bond's `-(15-10)%` mod became a prefix).
  Coin-only mods remain available; shared texts prefer the normal item template.
  **Follow-up (lead):** ordering alone did not stop `ModAssassinCoin` rows from
  winning candidate selection for ordinary rings, so `src/main/data/matrix/engine.js`
  now excludes `ModAssassinCoin` candidates unless the item class is `Coin` (or its
  tags include `coin`). This restores Blistering Bond's +Life prefix and
  Fire/Cold resistance suffixes to `ModItem` while keeping coin recognition.

## Before / after counts

| Measure | Before | After |
| --- | ---: | ---: |
| DB items (`item_bases`) | 5,067 | **5,062** |
| DB gems (`poe2_gems`) | 2,541 | **2,476** |
| DB modifiers | 12,363 | **13,165** |
| DB unique identities | 858 | **858** |
| Trade-only base rows (`tradeItems` in manifest) | 926 | **823** |
| Trade mappings (`modifier_trade_stats`) | 37,003 (audit snapshot) | **38,261** |
| Expected uniques found / with local mods | 67/67 · 56 | **67/67 · 56** |
| `dataEra` / `gameDataVersion` | 1.0 / 1.0.0 | **1.0 / 1.0.0** |

`items` and `tradeItems` fall because the refreshed PoB bases now supply the
1.0 shield families and other bases that the old 1.0 export lacked, so fewer
trade-index placeholder rows are added. `gems` falls by 65: 89 PoB gem keys were
removed and 24 game-base gem rows were added by the authoritative base pass.

## Coin / Prospero's Coin price-check support

- Official trade metadata `https://www.pathofexile.com/api/trade2/data/filters`
  (fetched once, static metadata — **not a search**; cached at
  `.tools/refresh/trade-filters-poe2.json`) lists **65 item categories** and has
  **no Coin category** (accessories are only `accessory`, `.amulet`, `.belt`,
  `.ring`).
- The 14 Dec trade-items cache lists `Prospero's Coin` under the `accessory`
  group as a **type** (`{"type":"Prospero's Coin"}`). Mapping `Coin` to
  `accessory` would mix all accessories, so the correct query is the existing
  type fallback when `category` is `null`.
- Verified end-to-end with a synthetic rare coin clipboard (`Item Class: Coin`,
  `Prospero's Coin`, concrete rolls): parser accepts it, recognition resolves
  `explicit.stat_1177404658` and `explicit.stat_4245807640`, and `buildQuery`
  emits `type: "Prospero's Coin"` with no category filter.
- **No change to `src/main/trade/categories.js` was needed** (kept as-is; no
  partial category code). `categoryFor('Coin')` stays `null` deliberately.

## Tests and commands

```powershell
# refreshed PoB inputs -> DB
$env:POE2_GAME_DATA_DIR = 'data/poe2/game'
node scripts/build-poe2-matrix-db.mjs
node scripts/audit-poe2-matrix.mjs      # exit 0, integrity ok, SHA matches manifest
node scripts/audit-poe2-mod-headers.mjs # exit 0
node --test test/poe2-stats.test.mjs test/poe2.test.mjs test/poe2-matrix.test.mjs test/poe2-recognition.test.mjs test/trap-category.test.mjs
```

- `test/poe2-stats.test.mjs`: **7/7 pass** (4 existing + 3 new: coin
  parse/query, implicit-skill/coin-mod DB checks, gem refresh checks).
- Combined PoE2 subset above: **25/25 pass**.
- `audit-poe2-matrix`: `dataEra 1.0`, `integrity ok`, `basesWithoutClass 0`,
  `uniquesWithoutBase 0`, `modifiersWithoutText 0`, `expectedUniques 67/67`,
  `withMods 56`, DB SHA = manifest SHA
  `07ffbf14ddac9134e447f9f890d92b4cfbe11d5965ce7c29bf64b125908c10a7`.
- `audit-poe2-mod-headers`: exit 0.
- Full `npm run test:matrix` after integrating the coin guard: **194/194 pass**
  (186 at 0.99.0; 8 detection/profile tests added in 0.99.2–0.99.3).
  `test/poe2-recognition.test.mjs` now also asserts the Blistering Bond +Life /
  Fire / Cold mods resolve to `ModItem` (not `ModAssassinCoin`).
- `npm run audit:overlay` 81/81; `audit:poe2`, `audit:uniques`, `audit:stats`,
  `audit-campaign`, `audit-source-health`, `validate:data` and the Electron
  smoke run all exit 0 on the refreshed tree.

## Game data status — not re-exported (remaining gap)

- `.tools`/`data/poe2/game` actually matches **1.0.0 build 27308842**
  (5,921 bases / 18,605 mods / 30,148 stats / 517 unique identities; hashes match
  `.tools/poe2-data-1.0`). The patch report's "27312575" refers to
  `.tools/poe2-data-27312575` (18,697 mods / 30,149 stats), which is **not** what
  `data/poe2/game` contains. `data/poe2/game/version.txt` is `1.0.0`.
- Installed Steam manifest: **buildid 27353744**, updated 2026-12-13 09:25 CET;
  the game has been running since then. The reported **1.0.0b client build
  334003** is not installed (would need a client update / game restart). No
  PathOfExile process was touched.
- Re-export was therefore **deferred**: a client export now would yield
  27353744 data, not the 1.0.0b client. `data/poe2/game` was left untouched and
  the DB's `gameDataVersion` remains `1.0.0`. Use
  `.tools/refresh/ggpk-explorer-1.17.7.exe` (or `-CdnVersion` when a 1.0.0b patch
  id is confirmed) and `scripts/export-poe2-game-data.ps1` in the next pass, then
  re-check Atsak's Sight's announced Ambushing Hits wording and the unique list.

## Remaining gaps / notes

- **Catharsis:** removed from `Gems.json` (PoB key
  `Metadata/Items/Gems/SkillGemCatharsisSupport` gone), but the authoritative
  1.0.0 game base pass still adds `Metadata/Items/Gem/SupportGemCatharsis`
  (`Catharsis`, Support Skill Gem) to `poe2_gems` and `item_bases`. It will drop
  once a client export without Catharsis is used, or if gem bases removed by
  PoB are explicitly filtered (not done; game data is authoritative).
- **89 PoB-removed gem keys** remain in the 1.0.0 client `base_items`, so many
  still appear via the game-base gem pass; `data/poe2/gem-variants.json` was not
  regenerated (still contains Catharsis).
- **11 expected uniques still have no local modifiers** (`withMods 56/67`,
  unchanged): Belmund's Bane, Belmund's Bandolier, Reins of the Lord, Cradle of
  Blood, Penance, Sable Edge, Makoto, Pale Sovereign's Demand, Greentusk, The
  Watcher in the Dark, Vile Communion. Unique layouts remain preserved, not
  refreshed from PoB (PoB `Uniques/` is stale for 1.0 layouts).
- **Base implicit display markers:** keeping PoB implicit text restores skill
  grants and charm slots, but 3 amulet bases keep PoB `{variant:N}…` lines and
  Fists of Stone keeps `{unscalable}` prefixes. Harmless in DB filters; could be
  cleaned in a later pass.
- **Non-build modules** (`Skills/`, `StatDescriptions/`, `TimelessJewelData/`,
  `Assets`, `Misc`, etc.) in `data/poe2/pob` remain from the prior snapshot
  because the PoE2 build never reads them. Stale `*.min.json` copies also remain
  in the snapshot; the build excludes them (0 `.min` origins).
- **WorldAreas:** `data/poe2/pob/WorldAreas.json` is refreshed from v0.26.0
  (`monsterVarieties` changed for 52 areas). `.tools/poe2-pob-1.0` is kept as the
  old snapshot and remains the default input for `build-area-index.mjs`; keys,
  names and map/hideout flags are unchanged, so the area index was not rebuilt.
- **Coin test caveat:** no real Prospero's Coin clipboard text was captured; the
  end-to-end test uses a synthetic rare coin item with concrete rolls. The trade
  metadata fetch was one static `data/filters` GET; no listing/search request
  was made.
- Raw/clone/backup artifacts are under `.tools/` (gitignored): PoB clone
  `.tools/poe2-pob-v0.26.0`, export `.tools/poe2-pob-v0.26.0-export`, backup
  `.tools/poe2-pob-data-before-refresh-20261214`, helper scripts
  `.tools/refresh/*`, audit output `.tools/poe2-audit-refresh.json`.
