# PoE2 1.0.0c refresh and Sanguar currency renames — 2026-12-17

**Date:** 2026-12-17 02:45–03:00 UTC · **Game:** Path of Exile 2 **1.0.0c**
(Steam build **27434897**, appmanifest LastUpdated 2026-12-17 01:17:54 UTC)
· **DB:** `data/poe2/db/nyxih-poe2.sqlite`

**Result:** DB rebuilt green on the installed 1.0.0c client export and the
17 Dec trade cache. The three Conquerors of Wraeclast Reforging currencies now
use their new names everywhere:

| Old name | New name | Internal ID (unchanged) |
| --- | --- | --- |
| Crimson Copper | **Sanguar Resin** | `crimson-copper` (game/trade/poe.ninja) |
| Crimson Leather | **Sanguar Thread** | `crimson-leather` |
| Crimson Silver | **Sanguar Oil** | `crimson-silver` |

`Crimson Iron` is **not** renamed (it is a different currency).

## Sources

- Official patch notes: [pathofexile2.com/community/patch-notes/new](https://pathofexile2.com/community/patch-notes/new)
  (1.0.0c, 2026-12-17) — “Conquerors of Wraeclast Reforging currencies have been
  renamed to distinguish the difference in behaviours in Reforging currencies
  between Acts 2 and 3”, listing the three renames. Also mirrored at
  [pathofexile.gg](https://pathofexile.gg/1-0-0c-patch-notes) and
  [maxroll.gg](https://maxroll.gg/poe2/news/1-0-0c-patch-notes-add-new-endgame-maps-and-fixes-bugs).
- Installed client: `Bundles2` updated 2026-12-17 02:14 CET; Steam
  `appmanifest_2694490.acf` buildid **27434897**. Export uses
  `.tools/refresh/ggpk-explorer-1.17.7.exe` + `.tools/schema.min.json`;
  backup at `.tools/poe2-game-before-1.0.0c-20261217-1.0.0c/`.
- GGG trade data fetched 2026-12-17 02:46 UTC into
  `.tools/refresh/trade-cache-20261217/`:
  - items: **4,378** entries (was 4,377); Currency entries are `Sanguar Thread`,
    `Sanguar Oil`, `Sanguar Resin` (no old names).
  - stats: **9,447** entries / **9,367** ids (was 9,429 / 9,349).
  - static: IDs stay `crimson-copper/leather/silver`; `text` is now
    `Sanguar Resin/Thread/Oil` (so `ids["sanguar resin"] = "crimson-copper"`).
- poe.ninja Forgemarks overview (02:52 UTC) still publishes the **old IDs and
  old display names** (`crimson-copper` = “Crimson Copper”). Nyxih therefore
  resolves display names/icons from GGG static data by the stable ID; siblings
  render as Sanguar Resin/Thread/Oil.
- PoE 2 Wiki pages moved to [Sanguar Resin](https://www.poe2wiki.net/wiki/Sanguar_Resin),
  [Sanguar Thread](https://www.poe2wiki.net/wiki/Sanguar_Thread),
  [Sanguar Oil](https://www.poe2wiki.net/wiki/Sanguar_Oil) (old titles are gone);
  mechanics now say “Acts 1-3”.

## Game data (1.0.0c vs 1.0.0b)

Exported 7 modules (`item_classes`, `stats`, `base_items`, `uniques`,
`unique_details`, `mods`, `skill_gems`) from build 27434897.

| Table | 1.0.0b (27404403) | 1.0.0c (27434897) | Change |
| --- | ---: | ---: | --- |
| base rows | 5,921 | 5,921 | unchanged |
| mods | 18,697 | **18,698** | +1 |
| stats | 30,149 | **30,151** | +2 |
| uniques | 517 rows / 509 names | 517 / 509 | unchanged |
| classes | 124 | 124 | unchanged |
| skill gems | 1,492 | 1,492 | data updated (file grew) |

The currency rename appears in `base_items` (Sanguar Resin/Thread/Oil replace the
three Crimson names; internal metadata IDs unchanged). `Crimson Iron`, `Crimson
Amulet` and `Crimson Watchstone` remain.

The 1.0.0c patch notes enable **10 new endgame maps** and **3 hideouts**, but
they do **not** list any Runeforging outcomes (the only "reforging" line is the
Conquerors Reforging-currency rename). No new unique names or Runeforged/
Runemastered base names exist in the export: `base_items` stays 5,921 (Sanguar
renames only; Runeforged 536 and Runemastered 260 unchanged), `uniques` stays
517/509, and `mods` gains one unknown-owner unique-generation mod
(`UniqueColdDamageOnWeapon1`, "(100-140)% increased Cold Damage") plus two
stats (`poison_on_ambushing_hit`, `recover_4_life_per_30_life_regeneration_per_minute_every_4_seconds`;
`poison_on_critical_strike` removed). PoE2DB shows a Runeforging outcome for
Shiversting while several other 1.0 uniques show none, so the Dec 16 batch is
still pending/partial. World-area changes were exported and the area index was
rebuilt separately in 0.108.8 — see
[AREA-CLASSIFICATION-AUDIT.md](AREA-CLASSIFICATION-AUDIT.md) and
[POE2-1.0.0c-RESEARCH.md](POE2-1.0.0c-RESEARCH.md).

## Trade cache and DB rebuild

- DB rebuilt with `POE2_TRADE_CACHE_DIR=.tools/refresh/trade-cache-20261217`:
  `dataEra: 1.0`, `gameDataVersion: 1.0.0c`, game data build **27434897**,
  built 2026-12-17 02:49 UTC.
- **5,062** bases, **12,989** modifiers (after the 1.0.0c override pass below),
  **2,476** gems, **830** unique rows / **528** names, **4,218** unique mod rows,
  **582** variants, **38,279** trade mappings, **9,447** trade-stat rows,
  **824** trade items, **67/67** expected uniques (**66** with local mods;
  Pale Sovereign's Demand is runtime-only).
- DB SHA-256 `50b63d9eb3d9a1b36a0689e34e3bf7be9690c02e49c651443d718a4e23bf6f44`
  (rebuilt 2026-12-17 11:26 UTC).
- `audit-poe2-matrix` → `failures: []`, integrity `ok`; `compare-poe2-game` →
  0 missing bases/gems/uniques; `audit-unique-catalog` clean.
- At the 0.108.6 Sanguar pass the open gaps were the 1.0.0b ones (11 expected
  uniques without local layouts, 40 names without a local layout, 6 untraded
  identities absent, unmapped modifiers); the 0.108.8 pass below fills 10 of
  those expected layouts and repairs the stale Thunderstep/Agnar/Solerai/Grip
  rows, leaving 29 names without a local layout (Pale Sovereign's Demand + 28
  non-expected names) and 6 untraded identities absent. The 1.0.0b baseline is
  in [POE2-DATA-AUDIT-2026-12-16.md](POE2-DATA-AUDIT-2026-12-16.md).
- `data/poe2/game/meta.json` records build 27434897, appmanifest timestamp,
  tool/schema provenance, file SHA-256s and the 1.0.0c comparison.

## App / bulk-pricing handling

- DB `item_bases` / `poe2_game_ids` carry Sanguar names; the trade item index
  carries Sanguar names; old names are no longer recognized as bases.
- `src/main/trade/ninja.js`: PoE2 family fallback accepts
  `sanguar (resin|thread|oil)`; internal family index and IDs are unchanged.
- `src/main/trade/items-data.js`: `STATIC_CACHE_VERSION = 2` — an older
  `trade-static-poe2.json` (old names) is now treated as stale and refetched
  immediately instead of waiting out the 24 h TTL.
- Smoke fixtures, wiki fixtures, audit checks and docs now use Sanguar:
  `price-result-sanguar-resin.json`, `price-result-sanguar-thread.json`,
  `item-info.json` (Resin/Thread/Oil, Acts 1-3, new wiki URLs), captures
  `price-bulk-sanguar-resin` / `price-bulk-sanguar-thread` /
  `price-bulk-sanguar-resin-info`.
- `test/currency-pricing.test.mjs`, `test/item-info.test.mjs` and the overlay
  audit assert the new names, IDs, family mapping and wiki fixture.

## Live verification

`priceCheck` with the refreshed static cache and live poe.ninja Forgemarks
overview (evidence `.smoke/local-preview/01086/bulk-sanguar.json`):

- **Sanguar Resin** → recognized as `Sanguar Resin`; id `crimson-copper`; source
  `poe.ninja`; family **17**; currency value ≈ 4.39 exalted; siblings include
  `Sanguar Oil` and `Sanguar Thread` (plus unchanged `Crimson Iron`).
- **Sanguar Thread** → recognized as `Sanguar Thread`; id `crimson-leather`;
  source `poe.ninja`; family **17**; ≈ 0.97 exalted; same sibling family.
- No `Crimson Copper` / `Crimson Leather` / `Crimson Silver` remain in the
  current DB, trade items, static cache, fixtures, source, tests or current docs
  (historical 0.104 changelog entries keep their original wording).

## 0.108.8 follow-up — 1.0.0c maps, unique layouts and modifier overrides

- **Area index:** rebuilt from the 1.0.0c `world_areas` export. Counts are
  unchanged (557 classified; 199 map / 111 hideout / 167 campaign / 63 endgame /
  6 town / 11 ignored), but 18 map names changed, including the 10 newly enabled
  maps (Cabaret, Cloister, Colony, Domicile, Ghetto, Mausoleum, Mezzanine,
  Plaza, Septic, Wharf), 3 hideouts (Estate, Farmlands, Prison) and renames
  such as Kingdom's Edge→Deserted / Academy→Epitaph. PoB `WorldAreas` names are
  stale, so it is only used for `isMap`/`isHideout` flags.
- **Unique layouts:** `unique-definitions-1.0.json` now has **74** audited
  entries. 10 of the 11 missing expected uniques received local layouts
  (Belmund's Bane, Belmund's Bandolier, Reins of the Lord, Cradle of Blood,
  Penance, Sable Edge, Makoto, Greentusk, The Watcher in the Dark, Vile
  Communion). **Pale Sovereign's Demand** stays runtime-only: its printed lines
  are random Lesser/Moderate/Greater Affinity grants (19/59/19 options) and the
  1.0.0c fixes are to those affinity stats, not fixed item text. Atsak's Sight
  (Pre 0.1.1 + Current variants and the Runemastered base) and Igniferis were
  updated to the 1.0.0c item text; bonus repairs fixed the stale Thunderstep
  layout (Studded Boots + legacy Steeltoe Boots), Agnar (both bases + Fangs of
  Agnar), Solerai's Radiance (Blazing Glare/Charm Slots/base implicit) and Grip
  of Kulemak (fixed 2 mods + implicit; random Volatility removed).
- **Builder fixes:** `uniqueMods` no longer drops real modifiers that begin
  with "Requires" (Cradle of Blood's "Requires no charge to use"); legacy
  synthetic bases (Steeltoe Boots) keep their real class instead of `Other`.
- **General modifiers / trade mapping:** `mod-overrides-1.0c.json` updates
  `ModItemExclusive:UniquePoisonOnCrit1` → "Ambushing Hits inflict Poison",
  `ModItemExclusive:UniqueRecoverLifeBasedOnRegen1` → the 4 Life / 0.5 Life
  Recovery/s line, and adds the missing Blood Marked modifier
  (`ConquerorsAmuletOpeningStrikeLeech1`, 30% Opening Blow leech, mapped to
  `explicit.stat_2352969338`). The unknown-owner `UniqueColdDamageOnWeapon1`
  is deliberately not attached to any item. `modifiers` grows 12,988→12,989 and
  trade mappings 38,278→38,279.
- **Coverage after the pass:** 499 of 528 unique names have local layouts; 29
  do not (Pale Sovereign's Demand + 28 trade-only/random/layout-less names).
  `audit:poe2` reports `failures: []`, 0 inverted ranges and 0 missing trade
  stat refs; `compare:poe2-game` and `audit:uniques` exit 0.

**0.108.8 files:** `data/poe2/unique-definitions-1.0.json`,
`data/poe2/mod-overrides-1.0c.json`, `data/poe2/db/nyxih-poe2.sqlite`,
`data/poe2/db/build-manifest.json`, `data/poe2/README.md`,
`data/area-index/poe2.json`, `scripts/build-poe2-matrix-db.mjs`,
`scripts/build-area-index.mjs`, `src/main/game/map-zone.js`,
`src/renderer/js/guide-tips.js`, `src/renderer/js/views/feed.js`,
`data/poe2-campaign.json`, docs and tests listed in the changelog.

### Files changed (0.108.7 Sanguar pass)

- Data: `data/poe2/game/**`, `data/poe2/db/nyxih-poe2.sqlite`,
  `build-manifest.json`, `header-types.json`, `data/poe2/README.md`.
- Provenance/caches: `.tools/poe2-data-27434897/`,
  `.tools/refresh/trade-cache-20261217/`, `.tools/backup-20261217-1.0.0c/`.
- Code: `src/main/trade/items-data.js`, `src/main/trade/ninja.js`,
  `src/main/ipc.js`, `src/main/main.js` (smoke labels/captures).
- Fixtures/tests: `test/fixtures/price-result-sanguar-{resin,thread}.json`,
  `test/fixtures/item-info.json`, `test/currency-pricing.test.mjs`,
  `test/item-info.test.mjs`, `scripts/overlay-input-audit.cjs`.
- Docs: `README.md`, `docs/FEATURES.md`, `docs/BULK-PRICING.md`,
  `docs/BULK-ITEM-INFO.md`, `docs/game-data.md`, `docs/matrix-database.md`,
  `docs/POE2-DATA-AUDIT.md`, `docs/POE2-PRICE-AUDIT.md`,
  `Development/CHANGELOG.md`.
