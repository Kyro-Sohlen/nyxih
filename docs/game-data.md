# Game data and separation

Final architecture rules for Nyxih's Path of Exile 1 and Path of Exile 2 data.

## Authority

- **GGG game data is the source of truth** for base items, classes, requirements,
  implicits, ordinary modifiers, stats, gems and trade stat IDs. The PoE2 matrix uses
  the **1.0.0c** client export (Steam build 27434897, 2026-12-17). The 1.0.0c
  refresh renamed the Conquerors of Wraeclast Reforging currencies to Sanguar
  Resin/Thread/Oil (internal IDs unchanged); see
  [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md).
- Unique **identity** comes from the GGG client plus the trade item index base mapping.
  Unique **modifier definitions and ranges** are present in the client, but the client
  has no unique → modifier layout relation. Layouts therefore have explicit provenance:
  PoB legacy definitions + the tracked **1.0 unique definitions** snapshot
  (`data/poe2/unique-definitions-1.0.json`, 56 layouts from PoE2DB), with coverage and
  gaps reported separately. PoE2 price checks fill missing layout/range data lazily from
  identified live trade listings (`src/main/trade/unique-layouts.js`); trade listings are
  observations, not a complete catalogue. See [POE2-DATA-AUDIT-2026-12-16.md](POE2-DATA-AUDIT-2026-12-16.md).
- Path of Building may be used only for data with no GGG relation (PoE2 modifier trade
  hashes and legacy unique layouts; PoE1 unique layouts). It is never a silent
  production source: the build manifest records the PoB commit/tag, game build, file
  hashes and trade-cache snapshot.
- Original game IDs are preserved in `poe1_game_ids` / `poe2_game_ids`.

## Two separate databases

| Game | Database | Engine key |
| --- | --- | --- |
| Path of Exile 1 | `data/poe1/db/nyxih-poe1.sqlite` | `poe1` |
| Path of Exile 2 | `data/poe2/db/nyxih-poe2.sqlite` | `poe2` |

Also game-scoped:

- trade item/static caches (`trade-items-poe1.json`, `trade-items-poe2.json`)
- trade stat caches
- unique layout caches
- icon caches
- leagues and trade endpoints
- matrix engine instance (`getEngine(game)`)

Never join, copy or infer rows across the two databases. Game-specific mechanics must be
explicitly gated; a rule that is true for PoE2 sockets is not automatically true for PoE1.

## One shared UI

There is one renderer, one window layout and one set of modifier colour rules for both
games. The PoE2 palette is the canonical one:

| Modifier | Colour |
| --- | --- |
| explicit / implicit / unique | `#8888FF` |
| rune / corruption roll | `#B0D8E8` |
| crafted / enchant | `#B4B4FF` |
| fractured | `#A29162` |
| corrupted label | `#D20000` |

The only game-dependent UI facts are data-driven (base names, skills, socket counts,
leagues), not a separate design.

## Game-specific mechanics

- PoE2 socket counts can imply corruption. PoE1 socket counts never do.
- PoE1 `Corruption Implicit` resolves in the implicit stat group.
- PoE2 `Corruption Enhancement` resolves in the enchant stat group.
- PoE2 corrupted uniques may roll outside their normal modifier range; do not clamp.
- Granted skills are shown in the item header and are an optional exact-base search,
  off by default.
- Gem variant choices are generated from `skill_gems.json` into
  `data/<game>/gem-variants.json`; searching a gem offers its base, Vaal and
  transfigured names, with the real maximum level for corruption inference.
- Socket filtering is optional, off by default, and minimum-only.

## Current migration status

- PoE2: bases, classes, gems, ordinary modifiers, stats and trade IDs come from GGG game
  data (1.0.0c); PoB v0.26.0 supplies modifier trade hashes and legacy unique layouts, and
  `data/poe2/unique-definitions-1.0.json` supplies 56 generated 1.0 layouts. Unique
  identity comes from the GGG client + trade item index; 6 untraded 1.0 names are
  intentionally absent (see `expected/1.0-untraded.json`). 12,988 modifiers, 5,062 bases,
  2,476 gems, 830 unique rows / 528 names, 38,278 trade mappings; 67/67 expected
  uniques, 56 with local mods. Trade cache refreshed 2026-12-17 02:46 UTC
  (4,378 items, 9,447 stat entries / 9,367 ids).
  **PoE2 1.0 has no Cluster Jewels**; PoB's carried-over `ClusterJewels.json` is not
  ingested. `audit-poe2-matrix.mjs` gates placeholders, foreign origins, range inversion,
  trade-stat references, game-data hashes/version and layout coverage.
- PoE1: bases and classes come from GGG game data. Ordinary modifiers and **all
  unique definitions/layouts** are POB-sourced (`data/poe1/pob/Uniques/`), not from
  the GGG client. This is why PoE1 has unique layouts and PoE2 does not: there is no
  equivalent complete PoE2 `Uniques/` export in our POB source. They are not mixed
  into the PoE2 database.
- Neither database contains rows from the other game.

## Data build

```powershell
# PoE1
.\scripts\export-poe1-game-data.ps1 -Out data\poe1\game -GameVersion 3.27.0
npm run data:poe1
npm run compare:poe1-game

# PoE2 (direct client export; see data/poe2/README.md for pinned trade caches)
.\scripts\export-poe2-game-data.ps1 -Out .tools\poe2-data-<build> -GameVersion 1.0.0c `
  -Tool .tools\refresh\ggpk-explorer-1.17.7.exe
$env:POE2_GAME_DATA_DIR = "data\poe2\game"        # or the exported folder
$env:POE2_TRADE_CACHE_DIR = ".tools\refresh\trade-cache-20261217"  # optional pin
node scripts\build-poe2-matrix-db.mjs
node scripts\audit-poe2-matrix.mjs
node scripts\compare-poe2-game-data.mjs
```

`npm run data:poe2` is legacy: its pull steps point at community snapshots and
`pull-poe2-data.mjs` refuses by default. Use the build commands above. Builds fail if
actual game data is missing. The PoE2 matrix is marked `1.0` from the 1.0.x game export;
expected-unique coverage is reported separately (67/67 base-mapped, 56/67 with local
unique modifiers; the rest use the live trade layout, and the 6 untraded additions are
listed in `expected/1.0-untraded.json`).

## Installer builds

`npm run build:installer` / `scripts/build-installer.ps1` closes Nyxih first, clears only
the current version's partial NSIS artifacts, and retries after a Windows/Defender lock.
