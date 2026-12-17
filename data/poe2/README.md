# PoE2 data matrix

The PoE2 matrix is a separate SQLite database from PoE1. Nothing in this folder
is read by the PoE1 matrix engine.

- `pob/` — PoB-PoE2 **v0.26.0** `src/Data` snapshot (converted), used for trade
  hashes, gems and legacy unique layouts; `Uniques/Special/Generated1_0.json`
  overlays the 1.0 unique definitions from `unique-definitions-1.0.json`
- `game/` — normalized actual-game export (`base_items`, `item_classes`,
  `uniques`, `unique_details`, `mods`, `stats`, `skill_gems`); authoritative for
  base items and ordinary mods
- `db/nyxih-poe2.sqlite` — the installed matrix
- `db/build-manifest.json` — source, counts, data era, game-data build + file
  hashes, trade-cache provenance and database hash
- `db/header-types.json` — generated advanced-header reference from the game mods
- `expected/1.0-uniques.json` — the 67 tradable 1.0 unique additions
  (`1.0-untraded.json`: the 6 with no trade/base mapping)
- `unique-definitions-1.0.json` — 56 generated 1.0 unique definitions (PoE2DB
  layouts/ranges); the build copies them to `pob/Uniques/Special/Generated1_0.json`
- `poe2_game_ids` — original game IDs for bases, mods, uniques and stats
- `poe2_gems` — one row per gem export entry, preserving its game id

Audit/freshness details: [docs/POE2-DATA-AUDIT-2026-12-17.md](../../docs/POE2-DATA-AUDIT-2026-12-17.md)
(1.0.0c / Sanguar renames) and
[docs/POE2-DATA-AUDIT-2026-12-16.md](../../docs/POE2-DATA-AUDIT-2026-12-16.md)
(1.0.0b baseline).

## Rebuild

```powershell
# Inputs already present: data/poe2/game (1.0.0c) and data/poe2/pob (PoB v0.26.0)
node scripts/build-poe2-matrix-db.mjs
node scripts/audit-poe2-matrix.mjs
node scripts/audit-poe2-mod-headers.mjs
node scripts/compare-poe2-game-data.mjs
npm run validate:data
```

The build writes to `nyxih-poe2.build.sqlite`, verifies integrity and coverage,
then swaps it over the live database. A failed build leaves the previous
database untouched. `audit-poe2-matrix.mjs` exits non-zero on DB/manifest hash
mismatch, missing classes/bases/text, placeholder (`INCOMPLETE`) uniques, any
foreign (PoE 1) modifier origin, PoE 2 cluster rules, inverted unique ranges,
trade mappings to unknown stat ids, unexpected missing game unique identities,
game-data hash/version mismatches, or missing expected 1.0 uniques.

`npm run data:poe2` is **not** the rebuild path for 1.0: its pull steps point at
legacy community snapshots. `pull-poe2-data.mjs` now refuses by default (the
upstream is game-derived, has no 1.0 unique layouts and is not the trade-hash
source); run `build-poe2-matrix-db.mjs` directly as above.

### Deterministic trade cache

The app's cache (`%APPDATA%\Nyxih\cache`) changes at runtime. For a reproducible
build, copy `trade-items-poe2.json` and `trade-stats-poe2.json` to a dated folder
under `.tools/refresh/` and point the build at it. The 2026-12-16 build used the
16 Dec 14:43 UTC cache pinned at `.tools/refresh/trade-cache-20261216/`:

```powershell
$env:POE2_TRADE_CACHE_DIR = '.tools\refresh\trade-cache-20261216'
$env:POE2_GAME_DATA_DIR = 'data\poe2\game'
node scripts/build-poe2-matrix-db.mjs
node scripts/audit-poe2-matrix.mjs
```

The manifest records the cache mode (`cache`/`live`), file, timestamp, SHA-256,
entry count and group count, plus the game version/build/extractedAt and SHA-256
of every game input file the build consumed. If the cache is older than 12 h the
build fetches from the official trade data endpoints (one static metadata GET,
not a search) and records `live` with no file hash.

`dataEra` is automatic: `1.0` when the game export is 1.0.x (or every expected
unique is present), `pre-1.0` otherwise. Expected-unique coverage is reported
separately (`found` by base, `withMods` by local unique modifiers,
`missingLayouts` by name).

## Preload / patch day (actual client data)

The normalized repo export normally catches up after a patch, but a direct
client export is the authoritative and fastest route:

```powershell
# Installed Steam client -> versioned folder (records build + file hashes)
.\scripts\export-poe2-game-data.ps1 -Out .tools\poe2-data-<build> -GameVersion 1.0.0c `
  -Tool .tools\refresh\ggpk-explorer-1.17.7.exe
# Copy/rename the export to data\poe2\game (back up the old folder first), or:
$env:POE2_GAME_DATA_DIR = '.tools\poe2-data-<build>'
node scripts/build-poe2-matrix-db.mjs
```

`POE2_GAME_DATA_DIR` overrides `data/poe2/game` for the build. The extractor
writes `base_items.json`, `item_classes.json`, `mods.json`, `uniques.json`,
`unique_details.json`, `stats.json`, `skill_gems.json` and their minified copies,
plus `export_report.json`; `version.txt` files it. `scripts/pull-poe2-game-data.mjs`
is an alternate community-normalized pull (honours an output dir or
`POE2_GAME_DATA_DIR`, fetches all seven modules and records commit/hashes); it
does not know the exact client patch label, so prefer the direct export.

## Current build (PoE2 1.0.0c / PoB-PoE2 v0.26.0, rebuilt 2026-12-17)

- **Game data:** PoE2 **1.0.0c**, Steam build **27434897** (updated 2026-12-17
  01:17 UTC; client files 02:14 CET), exported 2026-12-17 02:47 UTC with
  ggpk-explorer 1.17.7: **5,921** base rows (5,918 released), **18,698** mods,
  **30,151** stats, **517** unique identities (509 names), **124** classes.
  1.0.0c adds 1 mod and 2 stats over 1.0.0b (build 27404403), updates skill-gem
  data, and renames the Conquerors of Wraeclast Reforging currencies:
  **Crimson Copper → Sanguar Resin**, **Crimson Leather → Sanguar Thread**,
  **Crimson Silver → Sanguar Oil** (internal IDs unchanged; Crimson Iron stays).
- **PoB input:** PoB-PoE2 **v0.26.0** (commit `3d6df1a6600976d50131baa5698e606f31e51db5`,
  tagged 2026-12-14). PoB dev after v0.26.0 (`732031f`, 2026-12-16) changed only
  `ModCache.lua` and `Skills/*.lua`, none of this build's inputs.
- **Matrix:** **5,062** base items, **12,988** modifiers, **2,476** gems,
  **830** unique identity rows (**528** names, **582** variants), **4,120** unique
  mod rows, **9,447** trade stat rows / **9,367** ids, **38,278** trade mappings.
  `dataEra: 1.0`, `gameDataVersion: 1.0.0c`, game build `27434897`, DB SHA-256
  `d7131f56e440a6c0935f2ce77efdaa67855926dc81f5dec0b5afc9e269c69dd5`.
  Trade cache: **2026-12-17 02:46 UTC** (4,378 items, 9,447 stat entries);
  pinned at `.tools/refresh/trade-cache-20261217/`.
- **Expected uniques:** **67 / 67** base-mapped, **56** with local modifiers.
  11 missing layouts use the live trade listing layout at price-check time:
  `Belmund's Bane`, `Belmund's Bandolier`, `Reins of the Lord`, `Cradle of Blood`,
  `Penance`, `Sable Edge`, `Makoto`, `Pale Sovereign's Demand`, `Greentusk`,
  `The Watcher in the Dark`, `Vile Communion`.
- **Unique identities:** 488 of 528 names have at least one local modifier row.
  The other 40 are the 11 expected above + 10 unique tablets + 6 unique relics +
  13 other names (including `Prism of Belief`, `Loreweave`, `Tabula Rasa`,
  trade-only/legacy uniques); they need a PoE2DB/PoB layout source. Variant rows
  (`Pre 0.x`/`Current`, `Runemastered`/`Runeforged`) are intentional.
- **No PoE 1 leak:** PoB carries `ClusterJewels.json`, but PoE 2 1.0 has no
  Cluster Jewels (no cluster bases; GGG's exporter marks `cluster_jewels` a PoE 1
  module); the build no longer ingests it. The 29 trade `INCOMPLETE` placeholders
  are skipped too.
- **Prospero's Coins:** 319 `ModAssassinCoin` modifiers (318 trade-mapped; the
  disabled `Blackened Heart` hash is absent from the cache), base `Prospero's Coin`
  class `Coin`, type-based trade query (no Coin category). Coin-only modifiers are
  ignored for ordinary equipment in recognition.
- **Base implicit skills:** `Grants Skill: Parry` / `Raise Shield` / `Shrapnel Trap`
  retained from PoB base data; **Soul Crystal** added. Removed `Catharsis` is still
  present as a 1.0.0c game base/gem row (client data); PoB's removed key is gone.
- **6 untraded 1.0 names** (absent from `unique_items`): `Requiem`, `Echo of
  Kalandra`, `Zalatl's Ire`, `Gatecrasher`, `Graveturn Bell`, `Silver Wolves
  Heirloom`. The wiki marks five of the six `is_in_game=false` / "not yet found";
  the `Requiem` page is a Crossbow skill gem and no unique page was found. Known
  bases from the wiki: Echo of Kalandra → Primordial Blade; Gatecrasher → Sturdy
  Crossbow; Graveturn Bell → Bone Wand; Zalatl's Ire (Talisman), Silver Wolves
  Heirloom (One Hand Sword) and Requiem (Sword) have no base line. `Requiem` is
  also the name of a Crossbow skill gem, so check the page before importing.
- **Announced names are aliases, not missing items:** `Hand of the Lords` →
  Dreamer's Benediction and `Reach of Night` → Sable Edge, with Blue Tongue →
  Bluetongue, Ervig's Ruin → Ervig's Cane, The River → Viper's Pledge,
  Conqueror's Demand → Pale Sovereign's Demand and Ancestral Commander →
  Ancestral Arbalest. No announced new unique is unaccounted for.
- **Trade cache (1.0.0c):** 2026-12-17 02:46 UTC (items 4,378 entries; stats
  9,447 / 9,367 ids; +1 item, +18 stat entries over 1.0.0b). `Sanguar Resin`,
  `Sanguar Thread` and `Sanguar Oil` replace the three Crimson Reforging names;
  ids (`crimson-copper/leather/silver`) are unchanged. Pinned at
  `.tools/refresh/trade-cache-20261217/`.
- **Trade cache (1.0.0b, historical):** 2026-12-16 14:43 UTC (items 4,377 entries / 845 unique
  entries; stats 9,429 / 9,349 ids). New ids: 57 `+# to Level of all <skill>
  Skills` options (most likely Prism of Belief; 1.0.0b can roll new skills + Rhoa Mount),
  Allocates/Forgemark options, and 3 rune + 3 desecrated ids now used by 9
  additional type-scoped mappings. 98 new ids have no local modifier text yet.
- **1.0.0b relevant:** Atsak's Sight Current variant has 30–40% crit and still
  `Critical Hits Poison the enemy`; the Ambushing Hits wording is future. The
  Mutable Star Hotfix 1 was server-side armour, not an item-text change.
- **Upcoming (not in 1.0.0b):** Dec 16 "What We Are Working On" announces new
  **Enriched Crimson Amulet** and **Enriched Bloodstone Amulet** bases (Hunting
  Grounds) plus Shadow/Duelist/league changes; neither base exists in the current
  client export. Re-export and rebuild when that patch lands.

### 0.98.6 data-input notes (historical)

- `data/poe2/pob` is a local build input (untracked): merge the 1.0 PoB export
  (`Bases/`, `ModItem*.json`, `Mod*.json`, `Gems.json`, `Skills/`,
  `StatDescriptions/`, `TimelessJewelData/`) with the legacy `Uniques/`,
  `ClusterJewels.json`, `Rares.json` and a `meta.json`. The build overlays
  `data/poe2/unique-definitions-1.0.json` for the 1.0 uniques.
- `.min.json` files are excluded from the base/mod/unique walk; the earlier
  `Mod*.min.json` walk duplicated 22k modifiers and is fixed.
- The final text→trade-stat backfill is a fallback only: rows carrying a PoB
  trade hash keep it (`NOT EXISTS` guard), so wand/staff/focus duplicate texts
  keep their correct IDs (`586295982` / `2886964002` / `3217704906`).
- Rebuild:

```powershell
$env:POE2_GAME_DATA_DIR = "data/poe2/game"
node scripts/build-poe2-matrix-db.mjs
node scripts/audit-poe2-matrix.mjs
```

The audit reports `dataEra: "1.0"`, `expectedUniques.found: 67` and
`withMods: 56`.

## 1.0 update checklist (historical)

1. Wait for the 1.0 preload/client or the normalized game export.
2. Extract game data if the repo export is behind.
3. Run `node scripts/build-poe2-matrix-db.mjs` (not `npm run data:poe2`, whose
   pull steps are legacy/guarded).
4. Confirm the audit reports `dataEra: "1.0"`, `expectedUniques: 67/67`, no
   `INCOMPLETE` uniques, no PoE 1 cluster rows, and no missing released base names.
5. Run the PoE2/matrix tests, build and install the app.

Do not hand-edit the SQLite file. Rebuild from POB + game JSON so the manifest,
trade mappings, unique signatures and base pools stay consistent.
