# PoE2 data matrix

The PoE2 matrix is a separate SQLite database from PoE1. Nothing in this folder
is read by the PoE1 matrix engine.

- `pob/` — exported Path of Building data, used for unique definitions, gems and
  hand-maintained modifier trade hashes
- `game/` — normalized actual-game export (`base_items`, `item_classes`,
  `uniques`, `mods`); this is authoritative for base items and ordinary mods
- `db/nyxih-poe2.sqlite` — the installed matrix
- `db/build-manifest.json` — source, counts, data era and database hash
- `expected/1.0-uniques.json` — the 67 tradable 1.0 unique additions
  (`1.0-untraded.json`: the 6 with no trade/base mapping)
- `unique-definitions-1.0.json` — generated 1.0 unique definitions for the
  added uniques; the build copies them into `pob/Uniques/Special/Generated1_0.json`
  and lets them supersede pre-1.0 definitions
- `poe2_game_ids` — original game IDs for bases, mods, uniques and stats
- `poe2_gems` — one row per gem export entry, preserving its game id

## Rebuild

```powershell
npm run data:poe2
npm run test:matrix
```

The build writes to `nyxih-poe2.build.sqlite`, verifies integrity and coverage,
then swaps it over the live database. A failed build leaves the previous
database untouched.

`dataEra` is automatic: `1.0` when the game export is 1.0.x (or every expected
unique is present), `pre-1.0` otherwise. Expected-unique coverage is reported
separately (`found` by base, `withMods` by local unique modifiers).

## Preload / patch day (actual client data)

The normalized repo export normally catches up after a patch. If it lags, use
the installed client or the patch CDN:

```powershell
# Installed Steam client
.\scripts\export-poe2-game-data.ps1 -Out .tools\poe2-data-1.0 -GameVersion 1.0.0

# Or read the live patch from the CDN without waiting for the install
.\scripts\export-poe2-game-data.ps1 -CdnVersion 1.0.0 -Out .tools\poe2-data-1.0 -GameVersion 1.0.0

$env:POE2_GAME_DATA_DIR = ".tools\poe2-data-1.0"
npm run data:poe2
```

`POE2_GAME_DATA_DIR` overrides `data/poe2/game` for the build. The extractor
writes `base_items.json`, `item_classes.json`, `mods.json`, `uniques.json`,
`unique_details.json` and their minified copies, plus `export_report.json`.

## Current build (0.99.0 / PoE2 1.0.0 / PoB-PoE2 v0.26.0)

The installed matrix combines the **PoE2 1.0.0** client export with the
**PoB-PoE2 v0.26.0** snapshot (commit
`3d6df1a6600976d50131baa5698e606f31e51db5`; see
[`docs/POE2-DATA-REFRESH-2026-12-14.md`](../../docs/POE2-DATA-REFRESH-2026-12-14.md)).
The client export in `data/poe2/game` is 1.0.0 build 27308842; a 1.0.0b client
re-export is still pending.

- `dataEra: 1.0`, `gameDataVersion: 1.0.0`
- **5,062** base items, **13,165** modifiers, **2,476** gems, **858** unique identities
- **Prospero's Coins:** 319 `ModAssassinCoin` modifiers ingested (318 trade-mapped),
  base `Prospero's Coin` class `Coin`, type-based trade query (no Coin category).
  Coin-only modifiers are ignored for ordinary equipment in recognition.
- **Base implicit skills:** `Grants Skill: Parry` / `Raise Shield` / `Shrapnel Trap`
  retained from PoB base data; **Soul Crystal** added; PoB's removed `Catharsis`
  key is gone, though the 1.0.0 client base pass still lists a Catharsis gem row.
- `data/poe2/pob` is now PoB-PoE2 `src/Data` (converted via the build helper), not a
  ggpk-explorer export; local 1.0 unique layouts and `unique-definitions-1.0.json`
  remain preserved.
- **67 / 67** expected tradable 1.0 additions have a base mapping; **56** also
  carry local unique modifiers. The other 11 use the live trade layout at
  price-check time: `Belmund's Bane`, `Belmund's Bandolier`, `Reins of the
  Lord`, `Cradle of Blood`, `Penance`, `Sable Edge`, `Makoto`, `Pale
  Sovereign's Demand`, `Greentusk`, `The Watcher in the Dark`, `Vile
  Communion`.
- Six 1.0 additions have no trade/base mapping and are listed in
  `expected/1.0-untraded.json`: `Requiem`, `Echo of Kalandra`, `Zalatl's Ire`,
  `Gatecrasher`, `Graveturn Bell`, `Silver Wolves Heirloom` (Gatecrasher's
  PoE2DB base is Sturdy Crossbow, but it has no trade listing/mod text in the
  snapshot).
- Seven names announced for 1.0 are not present in the 1.0 client export:
  `Ancestral Commander`, `Blue Tongue`, `Conqueror's Demand`, `Ervig's Ruin`,
  `Hand of the Lords`, `Reach of Night`, `The River`. They are not in the
  expected coverage list.
- All 517 unique identities from the 1.0 game export remain mapped (legacy
  definitions come from PoB); the 67 tradable 1.0 additions use
  `data/poe2/unique-definitions-1.0.json` (PoE2DB snapshot, ranges preserved).

### 0.98.6 data-input notes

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
# game data 1.0.0 from the client/CDN export
$env:POE2_GAME_DATA_DIR = "data/poe2/game"
node scripts/build-poe2-matrix-db.mjs
node scripts/audit-poe2-matrix.mjs
```

The audit reports `dataEra: "1.0"`, `expectedUniques.found: 67` and
`withMods: 56`.

## 1.0 update checklist (historical)

1. Wait for the 1.0 preload/client or the normalized game export.
2. Extract game data if the repo export is behind.
3. Run `npm run data:poe2`.
4. Confirm the audit reports `dataEra: "1.0"`, `expectedUniques: 67/67`, and no
   missing released base names.
5. Run `npm run test:matrix`, build and install the app.

Do not hand-edit the SQLite file. Rebuild from POB + game JSON so the manifest,
trade mappings, unique signatures and base pools stay consistent.
