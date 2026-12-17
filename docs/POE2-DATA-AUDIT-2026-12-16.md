# PoE2 data audit and 1.0.0b refresh — 2026-12-16

> **Historical (1.0.0b).** 1.0.0c shipped 2026-12-17 and is covered by
> [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md) and
> [POE2-1.0.0c-RESEARCH.md](POE2-1.0.0c-RESEARCH.md). Atsak's Sight's Ambushing
> Hits wording and Igniferis's 4 Life / 0.5 Life Recovery line are now live;
> 10 of the 11 missing expected unique layouts were filled in 0.108.8 (Pale
> Sovereign's Demand remains runtime-only). This file is the 1.0.0b record.

**Date:** 2026-12-16 23:00–2026-12-17 00:15 CET · **Game:** Path of Exile 2 **1.0.0b**
(Steam build **27404403**, updated 2026-12-16 08:04 UTC) · **DB:** `data/poe2/db/nyxih-poe2.sqlite`
**Scope:** PoE2 database/data audit and fixes, freshness check against the live client,
PoB-PoE2 and trade caches. No commits or pushes. No live trade searches were made; the
only trade reads are the app's already-fetched cache files (copied out, never written).

**Result:** DB rebuilt green — `dataEra: 1.0`, `gameDataVersion: 1.0.0b`,
`expectedUniques 67/67`, `withMods 56`, integrity `ok`, DB SHA-256
`b1947117c0d5c9b39ff1dd392ad5ba39d3b7081f370c4cbca99e382933147041`.
The audit now fails on the classes of defect found below. Backup of the previous DB,
manifest and game data: `.tools/backup-20261216/` and
`.tools/poe2-game-before-1.0.0b-20261216/`; old PoB snapshot untouched.

---

## 1. TL;DR — fixed, open, freshness

**Fixed (evidence in §3):**

1. **29 `INCOMPLETE` trade placeholders were imported as unique items.** They are unrevealed
   1.0 unique placeholders in the trade item index (e.g. `INCOMPLETE Charred Shortsword`),
   not item names. Removed; the build now skips `INCOMPLETE`. `unique_items` 858 → 830.
2. **177 PoE 1 Cluster Jewel modifiers and 3 `cluster_rules` rows were in the PoE 2 DB.**
   They came from PoB-PoE2's carried-over `ClusterJewels.json`; PoE 2 1.0 has no Cluster
   Jewels and no cluster bases (see §2). Removed from the PoE 2 build.
   Modifiers 13,165 → **12,988**; `enchant` domain 61 → 0; `unique_explicit` 6,543 → 6,427.
3. **Game data was 1.0.0 build 27308842, not current 1.0.0b.** Exported the installed
   client (build 27404403) and rebuilt: **5,921** bases, **18,697** mods (+92 vs 1.0.0),
   **30,149** stats (+1), **517/509** unique identities, **124** classes. 1.0.0b fixes
   IncursionLimb / AssassinCoin domains and ConquerorsBodyArmour spawn weights; cleaned mod
   text is unchanged from 1.0.0.
4. **Trade stats cache was 14 Dec; the current cache is 16 Dec 14:43 UTC.** Rebuilt against
   the pinned 16 Dec cache: **9,429** trade stat entries / **9,349** ids (was 9,325 / 9,245,
   **+104** ids). 9 additional type-scoped mapping rows for 6 new ids (3 desecrated, 3 rune)
   were added to modifiers that already had explicit/fractured mappings; no previously
   unmapped modifier gained a mapping. Unmapped mods 2,959 → **2,813** (−146 cluster rows).
   The +1 trade unique pair (`Killjoy` on `Runemastered Buckled Wraps`) is included.
5. **38 unique modifier ranges were stored inverted** (e.g. `-(12-6)` stored 12..6,
   `(10-5)% reduced` stored 10..5). Ranges now carry sign and are stored low..high;
   inverted rows 38 → **0** (e.g. Atziri's Step `-12..-6`, Blistering Bond `-15..-10`).
6. **Provenance and audit gaps:** manifest now records game version/build/extractedAt and
   SHA-256 of each game input file, plus trade-cache file/timestamp/SHA-256/entry count.
   `audit-poe2-matrix.mjs` now checks placeholders, foreign origins, cluster rules,
   inverted ranges, unknown trade stat ids, manifest counts, game unique identities,
   game-data version/hashes and expected layout coverage. `compare-poe2-game-data.mjs`
   defaulted to the pre-1.0 `.tools/poe2-data-current` directory and matched gems by display
   name (14 false positives); it now defaults to `data/poe2/game`, matches gems by game id
   and exits non-zero on real gaps. `audit-poe2-mod-headers.mjs` defaulted to the same
   pre-1.0 directory; fixed and `header-types.json` regenerated.
7. **Legacy pull scripts are now safe:** `pull-poe2-data.mjs` refuses by default (the
   upstream is game-derived, has no 1.0 unique layouts and is not the trade-hash source);
   `pull-poe2-game-data.mjs` honours an output/env directory, fetches `skill_gems.json` /
   `unique_details.json` / `.min` copies and records commit + file hashes.

**Open (not fixed; §6):** 11 expected 1.0 uniques still have no local modifiers; 29 further
unique names (mostly unique tablets/relics, plus `Prism of Belief`, `Loreweave`, `Tabula
Rasa` etc.) have no local layout; 6 untraded 1.0 uniques are absent from `unique_items`;
98 of the 104 new trade stat ids are unused because no local modifier text matches them
(57 are `+# to Level of all <skill> Skills` options — Prism of Belief; see §5);
2,813 modifiers remain unmapped (mostly unique_explicit and base implicits, not fabricated).
Five of the 6 untraded names are listed as *not in game* by the wiki (the Requiem page is a
skill gem), so they are intentionally not imported as fake bases.

**Freshness verdict (2026-12-17 00:05 CET):** current — client 1.0.0b, PoB-PoE2 v0.26.0
inputs, 16 Dec trade cache. No 1.0.0c/1.0.1 or newer PoB release existed. See §2.

---

## 2. Freshness check (web + local)

### Official game

- **Latest live patch: 1.0.0b + Hotfix 1/2/3.** 1.0.0b was posted 2026-12-14 21:35 CET;
  Hotfix 1 on Dec 14, Hotfix 2 and Hotfix 3 on Dec 15. No 1.0.0c, 1.0.1 or Hotfix 4 as of
  2026-12-17 00:05 CET (poe2wiki [Version 1.0.0b](https://www.poe2wiki.net/wiki/Version_1.0.0b)
  latest revision 20:27 Dec 16 lists only Hotfixes 1–3; official index
  <https://pathofexile2.com/community/post/8442>, posts 8957, 9380, 10735).
- **1.0.0b items/stats that matter here:** Atsak's Sight's *Critical Hits Poison the enemy*
  remains live; the announced *Ambushing Hits Poison the enemy* is still a future patch.
  Prism of Belief can now roll new 1.0 skills and Rhoa Mount. Festering Wounds 4 s → 8 s is
  a skill stat, not an item modifier. The Mutable Star Hotfix 1 was a server-side effective
  armour bug; item text/ranges are unchanged. No base/mod table change was announced.
- **Upcoming, not live:** the Dec 16 "What We Are Working On" post
  (<https://pathofexile2.com/community/post/11223>) announces Hunting Ground changes/
  modifiers, Shadow trap/clear-speed changes, Duelist Cyclone changes and **two new amulet
  bases — Enriched Crimson Amulet (Regenerate [1.5–3%] of maximum Life per Second) and
  Enriched Bloodstone Amulet ([5–7]% increased maximum Life)**. Neither base is in the
  1.0.0b client export (only the existing Crimson/Bloodstone Amulets exist). They will need
  a base/mod/trade refresh once deployed.
- **Installed client:** Steam `appmanifest_2694490.acf` buildid **27404403**, LastUpdated
  2026-12-16 08:04:53 UTC; `PathOfExileSteam.exe` timestamp 2026-12-16 09:04 CET. Client is
  **1.0.0b** (`data/poe2/game/version.txt`). `PathOfExileSteam` was running during the
  export; the export only read `Bundles2`.
- Export command: `ggpk-explorer 1.17.7 export-data --poe2 --schema .tools/schema.min.json
  --steam "...\Path of Exile 2\Bundles2" --only item_classes,stats,base_items,uniques,
  unique_details,mods,skill_gems --flat --version 1.0.0b -o .tools/poe2-data-27404403`.
  Result: 7/7 modules, 0 failed. Compared with 1.0.0 (build 27308842): bases 5,921 (same),
  mods 18,605 → 18,697 (+92), stats 30,148 → 30,149 (+1), uniques 517/509 (same), classes
  124 (same), gems unchanged. vs `.tools/poe2-data-27312575`: same counts and cleaned mod
  text; 15 base rows and 371 mod rows differ only in domain/spawn/required-level fields
  (all fixes). New `.tools` export is now `data/poe2/game`; old data in
  `.tools/poe2-game-before-1.0.0b-20261216/`.

### Path of Building — PoB-PoE2

- **Latest release is still v0.26.0** (published 2026-12-14 08:13 UTC, commit
  `3d6df1a6600976d50131baa5698e606f31e51db5`); no v0.27.0. Local `data/poe2/pob` is the
  converted v0.26.0 `src/Data` snapshot with the 1.0 unique overlays.
- **Dev is 9 commits ahead** (HEAD `732031fad4`, 2026-12-16 19:07 UTC), but the only
  `src/Data` changes are `ModCache.lua` and `Skills/{act_int,act_str,spectre,sup_str}.lua`.
  None of the DB build inputs (`Bases/`, `ModItem*`, `ModRunes`, `Gems`, `Uniques`,
  `ClusterJewels`, `Rares`) changed. **No PoB data refresh is needed for the DB; keep
  v0.26.0** until a release updates those files.
- `repoe-fork/pob-data` was updated 2026-12-16 12:01 UTC, but it is a game-derived
  snapshot: no `Aegis Aurora`/1.0 unique layouts, no `ModCache`, and smaller mod sets; it is
  not a safe replacement for the PoB trade hashes. `pull-poe2-data.mjs` now refuses by
  default.

### Trade caches

- The app cache (`%APPDATA%\Nyxih\cache`) was refreshed **2026-12-16 14:43:35 UTC**:
  4,377 item entries / 845 unique entries (`INCOMPLETE` ×29) and 9,429 stats / 9,349 ids.
  Pinned copies used for the build: `.tools/refresh/trade-cache-20261216/` (items SHA-256
  `2400034475e5f4b3122830b374efa67fe044515b5ef5b0bfa4d02c4e45d75002`, stats
  `15627f3f76c095185109829846ddc3f621f26ed5a0757152eb4a82319253288e`). No live listing or
  search request was made.
- No new base types and no removed stat ids; +104 stat ids, +1 unique base pair. The new
  ids are described in §5.

### Upstream repo notes

- `repoe-fork/poe2` now exports `1.0.0.4.3` (updated 2026-12-16 21:20 UTC); it is an
  alternate normalized source, not used here because the direct client export is
  authoritative and records the Steam build/version. `pull-poe2-game-data.mjs` can pull it
  to a separate directory (`node scripts/pull-poe2-game-data.mjs .tools/poe2-data-repoe`)
  and now records commit/version/hashes.

---

## 3. Findings and fixes (before → after)

| # | Severity | Finding | Evidence before | Fix / evidence after |
| --- | --- | --- | --- | --- |
| 1 | **High** | 29 `INCOMPLETE` trade placeholders imported as unique identities | `unique_items` had 29 rows `name='INCOMPLETE'` on 29 weapon bases, 0 mods; trade cache has 29 `{name:'INCOMPLETE', type:<base>, flags.unique}` entries; README already said "Do not import INCOMPLETE" | Build skips `/^INCOMPLETE$/i`; `placeholderUniques=[]`; `unique_items` 858 → 830; unique names 529 → 528 |
| 2 | **High** | 177 PoE 1 Cluster Jewel modifiers + 3 PoE 2 `cluster_rules` rows | `origin='ClusterJewels'` 177 (61 enchant, 116 unique_explicit); `cluster_rules` 3; no base contains `Cluster Jewel`; GGG exporter skips `cluster_jewels` as "a PoE 1 item"; poe2wiki: "Cluster Jewels are not in the game" | Removed ClusterJewels ingestion from the PoE 2 build. `foreignModifierOrigins=[]`, `clusterRules=0`, mods 13,165 → 12,988; audit fails if either returns |
| 3 | **High** | Game export was 1.0.0 build 27308842 | `data/poe2/game` had 18,605 mods / 30,148 stats; installed client is 1.0.0b build 27404403 | Re-exported; `gameDataVersion=1.0.0b`, 18,697 mods / 30,149 stats; manifest records build + 7 file hashes; audit verifies them |
| 4 | **Medium-High** | DB built on the 14 Dec trade cache | `trade_stat_texts` 9,325 rows / 9,245 ids; current cache 9,429 / 9,349 (+104 ids); current item cache +1 unique pair | Rebuilt against pinned 16 Dec cache; 9,429 rows; unmapped 2,959 → 2,813; provenance recorded in manifest |
| 5 | **Medium** | 38 unique mods had `min_value > max_value` | e.g. `-(12-6)` stored 12..6; `-(20-10)` stored 20..10; `(10-5)% reduced` stored 10..5 | Range parser handles leading `-` and stores low..high; inverted rows 0; e.g. Atziri's Step `-12..-6`, Blistering Bond `-15..-10`; test added |
| 6 | **Medium** | Audit false negatives / broken defaults | audit never checked placeholders, cluster rows, inverted ranges, stat-id integrity, game unique coverage, manifest counts or game-data provenance; `compare:poe2-game` defaulted to `.tools/poe2-data-current` (pre-1.0) and flagged 14 gems by display-name mismatch; `audit-poe2-mod-headers` defaulted to the same stale dir | New audit gates (all green); compare defaults to `data/poe2/game`, matches gems by game id, exits 1 on real gaps; `header-types.json` regenerated from 1.0.0b (`itemMods` 9,550 → 11,046; adds `incursion_limb`, `assassin_coin`) |
| 7 | **Medium** | Workflow scripts could overwrite good inputs | `npm run data:poe2` ran `pull-poe2-data` (game-derived `repoe-fork/pob-data`) and `pull-poe2-game-data` (5 files, ignores output env, overwrote `data/poe2/game`) before building | `pull-poe2-data` refuses unless `POE2_ALLOW_REPOE_PULL=1`; `pull-poe2-game-data` honours arg/`POE2_GAME_DATA_DIR`, fetches 7 modules + `.min` + version/commit/hashes |
| 8 | **Low** | Docs misreported game build/provenance | `POE2-PATCH-2026-12-14.md` said local export was 1.0.0 build 27312575 (it was 27308842); README/game-data had older counts and "PoE2 not ingested" claims | Updated README/docs; see §7 |

### DB integrity / coverage after refresh

| Measure | Before | After |
| --- | ---: | ---: |
| `item_bases` | 5,062 | 5,062 |
| `poe2_gems` | 2,476 | 2,476 |
| `modifiers` | 13,165 | **12,988** |
| `modifier_texts` | 14,035 | 13,858 |
| `unique_items` / distinct names | 858 / 529 | **830 / 528** |
| `unique_mods` / `unique_variants` | 4,120 / 582 | 4,120 / 582 |
| `modifier_trade_stats` | 38,261 | 38,239 |
| `trade_stat_texts` rows / ids | 9,325 / 9,245 | **9,429 / 9,349** |
| Unmapped modifiers | 2,959 | **2,813** |
| `expectedUniques` found / with mods | 67/67 · 56 | **67/67 · 56** |
| Game unique identities in DB | 503 / 509 | 503 / 509 (6 untraded missing) |
| `INCOMPLETE` unique rows / cluster mods / cluster rules | 29 / 177 / 3 | **0 / 0 / 0** |
| Inverted unique ranges | 38 | **0** |
| DB integrity / SHA matches manifest | ok / yes | ok / yes |

Remaining unmapped modifiers by domain: `unique_explicit` 1,761; `base_implicit` 537;
`explicit_prefix` 224; `explicit_suffix` 182; `rune` 98; `desecrated` 8; `crafted` 3.
Unique-explicit rows legitimately lack 1:1 trade ids; IDs are never fabricated.

---

## 4. Unique coverage and identity findings

- **Expected 1.0 uniques:** 67/67 base-mapped, 56/67 with local modifiers. Missing layouts
  (11): Belmund's Bane, Belmund's Bandolier, Reins of the Lord, Cradle of Blood, Penance,
  Sable Edge, Makoto, Pale Sovereign's Demand, Greentusk, The Watcher in the Dark, Vile
  Communion. These use the live listing layout at PoE2 price-check time
  (`unique-layouts.js`), so pricing is not blocked; recognition/signatures and item-info
  ranges are incomplete locally.
- **All unique identities:** 830 rows / 528 names. 488 names have at least one local
  modifier row; **40 names have none** = the 11 expected above + 10 unique tablets + 6
  unique relics + 13 other names (Against the Darkness, Caged Mammoth, Demigod's Virtue,
  Flesh Crucible, From Nothing, Grip of Kulemak, Heart of the Well, Loreweave, Megalomaniac,
  Prism of Belief, Tabula Rasa, The Dancing Dervish, The Master's Reach). `Tabula Rasa`
  genuinely has no explicit mods; the rest need a layout source. Many `Runemastered`/
  `Runeforged` variant rows intentionally carry no own mods (the layout is on the base
  row); this is why 830 rows collapse to 528 names.
- **6 untraded 1.0 names** are in the client's 509 unique identities but not in
  `unique_items` (expected/1.0-untraded.json): Echo of Kalandra, Gatecrasher, Graveturn
  Bell, Requiem, Silver Wolves Heirloom, Zalatl's Ire. The wiki marks five of the six
  (all except Requiem) `is_in_game = false` / "not yet found"; the "Requiem" wiki page
  is the Crossbow skill gem, and no unique page was found. No fake bases were added.
  New evidence:
  - Echo of Kalandra — Two Hand Sword, base **Primordial Blade**.
  - Gatecrasher — Crossbow, base **Sturdy Crossbow**.
  - Graveturn Bell — Wand, base **Bone Wand**.
  - Zalatl's Ire — Talisman (no base listed); Silver Wolves Heirloom — One Hand Sword (no
    base listed); Requiem — game identity is a **Sword** (visual `FourUniqueOneHandSword15`),
    but the PoE2DB/wiki "Requiem" page is the Crossbow **skill gem** (name collision).
  These are unreleased/untraded placeholders; keep them out until a patch/base is confirmed.
- **Announced-name aliases resolved** from the official 1.0 patch-note wiki: `Hand of the
  Lords` → **Dreamer's Benediction**, `Reach of Night` → **Sable Edge** (in addition to the
  already-known Blue Tongue→Bluetongue, Ervig's Ruin→Ervig's Cane, The River→Viper's
  Pledge, Conqueror's Demand→Pale Sovereign's Demand, Ancestral Commander→Ancestral
  Arbalest). There are no unexplained absent announced names now.
- **Variant rows are intentional**, not duplicates: e.g. Atsak's Sight has `Pre 0.1.1`
  (20–40% crit) and `Current` (100–150% Evasion/ES, 30–40% crit) variants; Dusk Vigil has
  `Pre 0.4.0` and `Current`; Searing Touch likewise. The current variant matches 1.0.0b.
- **Class table:** 131 classes, 35 with zero bases (legacy singular names such as `Amulet`,
  `Belt`, `Bow`, old `*_OLD` classes, and the `Prospero's Coin` class). Harmless for
  recognition (base rows/classes are correct); optional cleanup.

---

## 5. Items/stats relevant to Price Check (for the lead)

- Verified mappings remain correct after the rebuild:
  - Wand `(27-31)% more Spell Damage` → `explicit.stat_586295982`; staff
    `(44-50)%` → `2886964002`; focus `(16-17)%` → `3217704906`.
  - Dusk Vigil (Ashen Staff) `(52-59)% more Spell Damage` → **`586295982`** (wand hash);
    Ashcaller `(49-59)% more Spell Fire Damage` → **`1727490735`**; The Searing Touch
    `(51-62)%` → **`2819922232`**.
  - Aegis Aurora (Deified Crest Shield): 4 mods; `(200-300)%` → `3321629045`,
    `+5%` max Cold → `3676141501`, `(15-25)%` all res → `2901986750`, over-4s ES on Block
    → `1574714713`.
- **Atsak's Sight** (1.0.0b): Current variant has `(100-150)% increased Evasion and Energy
  Shield`, `(30-40)% increased Critical Hit Chance`, `+(10-20)` Dex/Int, and still
  **`Critical Hits Poison the enemy`**. The old `20-40%` crit row belongs to the Pre 0.1.1
  variant. The announced Ambushing Hits wording is not live yet; re-check when patched.
- **The Mutable Star** has 6 mods/ranges; Hotfix 1 was a server-side effective-armour fix,
  so no local mod change is required.
- **Prism of Belief:** no local unique modifier rows. 57 of the 104 new trade stats are
  `+# to Level of all <skill> Skills` options (Soul Extraction, Viper Strike, Cyclone,
  Earthrend, Rhoa Mount, …); they match Prism of Belief's `+(1-3) to Level of all
  <Random skill> Skills` roll and are most likely its per-skill trade options **[I]**,
  consistent with the 1.0.0b note that Prism of Belief can roll new skills and Rhoa Mount.
  `query.js` already supports `|N` option stat ids; verify Prism of Belief end-to-end in the
  price window. Adding its local layout would also cover the 57 stats.
- **Other new trade stat ids (104 total; 6 used; 98 unused):** 57 `+# to Level of all
  <skill> Skills` (most likely Prism of Belief options); 9 explicit + 10 crafted `Allocates <passive>`;
  2 explicit + 19 fractured Forgemark/Legacy options; 1 `Bonded: ...` rune; 3 used rune ids
  (`Runic Influx`, `Every Rage also grants # Life Regeneration per second`, `Cannot be
  Frozen`) and 3 used desecrated ids. The 98 unused ids have no matching local modifier
  text in the 1.0.0b client or PoB v0.26.0; do not fabricate mappings.
- **New unique base pair:** `Killjoy` on `Runemastered Buckled Wraps` (no mods on that
  variant row, like other Runemastered rows).
- **No real gem gaps:** the old compare script's 14 "missing gems" were display-name
  mismatches (`Toxic Pustules` vs gem base `Poison Pustule`, `Moonbeams` vs `Moonbeam`,
  `Skeletal Sniper` vs `Skeletal Sniper Minion`, `Spectre: {0}`, etc.); all rows exist
  keyed by game id. `poe2_gems` remains 2,476 rows (2,476 game keys).
- **Coin support unchanged:** 319 `ModAssassinCoin` modifiers, 318 trade-mapped; the one
  unmapped (`Blackened Heart` hash 3073133883) is still absent from the cache; no Coin trade
  category; type query `Prospero's Coin` remains correct.
- **New trade item cache:** `tradeItems` 824 (was 823) — one extra trade-index base name
  that the authoritative game pass then refreshed in place; final base set unchanged
  (5,062). No base names added/removed.

---

## 6. Remaining gaps / recommended next steps

1. **Unique layouts:** fill the 11 expected 1.0 layouts and (where possible) the 29 other
   names without layouts. Best source remains PoE2DB per-unique pages; PoB v0.26.0 and
   repoe-fork snapshots do not carry 1.0 layouts. 57 Prism of Belief option stats are ready
   once its layout/ranges are added. Keep layout coverage separate from identity coverage
   (already split in manifest/audit).
2. **6 untraded identities:** add only when a patch/base is confirmed; do not invent bases.
3. **Upcoming patch watch:** 1.0.0c/1.0.1, the Dec 16 "Working On" changes (new Enriched
   Crimson/Bloodstone Amulet bases, Hunting Grounds, Shadow/Duelist) and Atsak's Sight's
   Ambushing Hits wording. Re-export client → update `data/poe2/game` → rebuild; trade cache
   will pick up new bases/stats via the pinned-cache workflow.
4. **Unmapped modifiers (2,813):** mostly unique_explicit and base implicits; optional
   targeted review of high-traffic unique/base mods. No bulk fabrication.
5. **Doc/script cleanup:** `docs/POE2-PRICE-AUDIT.md` still describes pre-0.99 defects
   (`.min` ingestion, missing mappings) that are already fixed; its owner should reconcile.
   `npm run data:poe2` now stops at the guarded legacy pull; use the rebuild commands in §7.
   `item_classes` legacy zero-base rows may be removed in a future schema cleanup.

---

## 7. Commands and artifacts

```powershell
# 1. Direct client export (1.0.0b, build 27404403)
& .tools\refresh\ggpk-explorer-1.17.7.exe export-data --poe2 --schema .tools\schema.min.json `
  --steam "C:\Program Files (x86)\Steam\steamapps\common\Path of Exile 2\Bundles2" `
  --only item_classes,stats,base_items,uniques,unique_details,mods,skill_gems `
  --flat --version 1.0.0b -o .tools\poe2-data-27404403
# old data backed up at .tools\poe2-game-before-1.0.0b-20261216

# 2. Pinned cache + rebuild (read-only copies of the app's 16 Dec caches)
$env:POE2_TRADE_CACHE_DIR = '.tools\refresh\trade-cache-20261216'
$env:POE2_GAME_DATA_DIR  = 'data\poe2\game'
node scripts/build-poe2-matrix-db.mjs
node scripts/audit-poe2-matrix.mjs
node scripts/audit-poe2-mod-headers.mjs
node scripts/compare-poe2-game-data.mjs
node --test test/poe2.test.mjs test/poe2-matrix.test.mjs test/poe2-recognition.test.mjs `
  test/poe2-stats.test.mjs test/unique-defaults.test.mjs test/corrupted-unique-rolls.test.mjs `
  test/matrix.test.mjs test/matrix-completeness.test.mjs test/trap-category.test.mjs test/gem-detail.test.mjs
npm run validate:data
```

Artifacts: `.tools/backup-20261216/` (old DB, manifest, header-types),
`.tools/poe2-game-before-1.0.0b-20261216/`, `.tools/refresh/trade-cache-20261216/`,
`.tools/poe2-data-27404403/`, `.tools/export-27404403.log`, `.tools/poe2-pob-v0.26.0/`
(PoB source clone), `.smoke/poe2-audit-20261216-after.json`.
The old `.tools/poe2-data-27312575` export equals 1.0.0b for `stats.json`, `uniques.json`,
`item_classes.json`, `skill_gems.json` and `unique_details.json`; it differs only in the
1.0.0b domain/spawn fixes and version label.

**Verification results (2026-12-17 00:10 CET):** `audit-poe2-matrix` exit 0 with
`failures: []`; `compare-poe2-game-data` exit 0 (missing bases 0, missing gems 0,
unexpected missing uniques 0); `audit-poe2-mod-headers` exit 0; `npm run validate:data`
exit 0 (2 files valid, 31 PoE1 campaign warnings); `npm run audit:uniques` exit 0.
PoE2/matrix test subset (`poe2.test`, `poe2-matrix`, `poe2-recognition`, `poe2-stats`,
`poe2-campaign`, `unique-defaults`, `corrupted-unique-rolls`, `matrix`,
`matrix-completeness`, `trap-category`, `gem-detail`, `item-info`, `price-defaults`,
`trade-game-profile`): **79/79 pass**.
`endgame-classes.test.mjs` has **2 pre-existing failures** unrelated to this DB refresh
(it already failed before the DB swap): lines 339 and 470 expect the old 0.9 rolled-implicit
margin (9 and 76), while the current `client.js` defaults to 0.95 (10 and 81). That is a
price-default expectation/test mismatch for the `client.js` owner, not a data defect.

**Evidence labels:** **[V]** verified from the local client/PoB/trade cache/DB or the cited
official/wiki page; **[I]** inference; **[3P]** third-party only.

- Official 1.0.0b notes: <https://pathofexile2.com/community/post/8442>; Hotfix 1/2/3:
  <https://pathofexile2.com/community/post/8957>, <https://pathofexile2.com/community/post/9380>,
  <https://pathofexile2.com/community/post/10735>; upcoming changes:
  <https://pathofexile2.com/community/post/11223>.
- PoB-PoE2: <https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/tag/v0.26.0>;
  compare `3d6df1a...732031f`: <https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/compare/3d6df1a6600976d50131baa5698e606f31e51db5...732031fad4a21147c6f15c3d18cb553a32c1d537>.
- poe2wiki: <https://www.poe2wiki.net/wiki/Version_1.0.0b>,
  <https://www.poe2wiki.net/wiki/Guide:PoE2_overview_for_PoE1_players> (Cluster Jewels are not
  in the game), <https://www.poe2wiki.net/wiki/Requiem>, `Echo_of_Kalandra`, `Gatecrasher`,
  `Graveturn_Bell`, `Silver_Wolves_Heirloom`, `Zalatl's_Ire`.
