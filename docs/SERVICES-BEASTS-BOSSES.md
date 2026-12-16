# Services: PoE1 bosses + Bestiary Beasts in bulk exchange

**Date:** 2026-12-15  
**Updated:** 2026-12-16 (0.108.0 live launch)  
**Scope:** Services posting catalog (0.103.7; live-wired in 0.108.0)

> **0.108.0 live-launch update:** PoE1 Beasts now post as
> `bulkType: 'beasts'` directly — the backend `BULK_TYPES` allowlist includes
> `beasts` and the bulk `details.unit` cap is 80 characters (long beast names
> like `Farric Flame Hellion Alpha` fit). SMOKE does not read the local trade
> catalog (it stays fully offline), so the picker/51-beast coverage lives in
> `test/services-ui.test.mjs` and the backend suite, while startup smoke keeps
> the PoE1 boss options, post-form preview/title checks and the custom-unit
> fallback.

## Requests

1. PoE1 boss dropdown was missing **The Black Barya** and **Zorath**.
2. PoE1 **Bulk exchange** was missing **Beasts — all types**.

## PoE1 bosses

Added to the PoE1 `Pinnacle & endgame bosses` group in
`src/main/services/catalog.js`:

- `The Black Barya (Saresh, of the Weeping Black)` — the area/encounter is The
  Black Barya; Saresh, of the Weeping Black is its boss (PoE1 Mirage).
- `Zorath, Vile Assembled` — the Abyss pinnacle boss, matching the in-game boss
  bar.

Both are selectable in the Services post form (PoE1 + Boss carry → Which boss?).
Labels stay under the 80-character `details.target` limit and the existing
`Other boss — type below` path remains for anything else.

## Bestiary Beasts in bulk exchange

### Why they were missing

The Services bulk picker is built from GGG's trade static-data items that have
icon images. GGG's PoE1 static data has a dedicated `Beasts` group with **51**
entries, but none of those entries carry an `image` field, so
`buildServicesMeta()` dropped every one of them. Beasts were therefore absent
from the picker and from the count/search.

### Catalog

- New `src/main/services/bulk-beasts.js`:
  - `POE1_BEAST_BULK_ITEMS` — all **51** `{ id, name }` pairs, copied verbatim
    from the raw GGG `Beasts` group (snapshot `.tools/poe1-static-raw.json`).
  - `BEAST_ICON = './assets/beast.svg'`, `BEAST_GROUP = 'Beasts'`,
    `BEAST_KIND = 'beast'`.
  - `isBeastBulkItem(item)` and `mergeBeastBulkItems(game, items)` — for PoE1,
    appends any missing beast (deduped by id and case-insensitive name) with
    `group: 'Beasts'`, `kind: 'beast'` and the shared icon, then sorts by name;
    existing items and their icons are never overwritten; PoE2 is unchanged.
- `buildServicesMeta()` in `src/main/main.js` now calls
  `mergeBeastBulkItems(game, bulkItems)` after resolving icon-backed items.
  PoE1 therefore exposes 635 icon-bearing trade items + 51 beasts = **686**
  bulk items; PoE2 stays as before.
- New `src/renderer/assets/beast.svg` — a 64×64 transparent brass/tan clawed
  paw used for all 51 entries. GGG's static data has no per-beast art for the
  bulk group, so one Bestiary icon keeps every type visually identifiable
  without inventing image URLs.

### Services UI

- `BULK_TYPES` gains `beasts: 'Beasts'`; the option appears only for PoE1 and
  is reset to `currency` if the drafted game switches to PoE2. Publishing posts
  `details.bulkType: 'beasts'` directly (no client-side rewrite to `other`).
- Choosing Bulk type **Beasts** before opening the picker filters the grid to
  the 51 Beasts.
- Searching matches name, id, and group, so `beast` / `beasts` returns all 51;
  a **Show Beasts (51)** link in the picker footer sets that filter in one
  click. This matters because the picker shows 96 cards at a time and beasts
  rank behind the first currency tier.
- Picking a beast sets the listing's Bulk type to **Beasts** automatically; the
  selected-item copy explains that it uses the generic Bestiary icon; the card
  and preview show the icon/name and the `Beasts` chip.
- Count text reads e.g. `51 of 51 shown · 686 bulk items · 51 beasts`; the
  search placeholder advertises `Beast` for PoE1. "with icons" was removed
  because beasts intentionally use the shared icon.
- Grid buttons carry `data-item-kind` / `data-item-group` for tests/smoke and
  future filtering.
- Names follow GGG's raw strings (for example `Craicic Croaker` for
  `craicic-chimeral`, `Black Mórrigan` for `the-black-morrigan`).

## Verification

- `test/services-catalog.test.mjs`:
  - PoE1 boss labels include both new bosses;
  - 51 unique beast ids/names, exact match against the raw GGG `Beasts` group
    (when `.tools/poe1-static-raw.json` or the app cache is available), length
    limits, merge/dedup/icon/group markers, PoE2 unchanged.
- `test/services-ui.test.mjs`:
  - beast icon asset is transparent/self-contained and matches `BEAST_ICON`;
  - ranking, group/kind/name/id search, counts and placeholder;
  - **Show Beasts (51)** shortcut sets search and renders all 51 cards;
  - Bulk type Beasts is PoE1-only and resets on game switch; picking a beast
    auto-selects the type; `bulkType === 'beasts'` filters the open picker;
  - main meta wiring is asserted.
- `services/test/services.test.mjs` (9/9): PoE1 Bestiary bulk posts accept
  `bulkType: 'beasts'` and a long (~25-char) unit name under the 80-char cap.
- Startup smoke (live-wired, offline SMOKE transport):
  - switches the Services post form to PoE1 and verifies the PoE1 target
    options contain `The Black Barya (Saresh, of the Weeping Black)` and
    `Zorath, Vile Assembled` (`servicesPoe1BossesOk`);
  - verifies the post form, live preview, required title, trial/boss dropdowns
    and the empty-catalog bulk fallback (`Item catalog unavailable …`), then
    publishes a real bulk listing through the fake backend
    (`servicesPostOk`, `servicesPostPublishOk`);
  - SMOKE intentionally has no trade catalog (no network/cache read), so the
    bulk picker/51-beast UI is not exercised there; `scripts/overlay-input-audit.cjs`
    enforces the renderer tests, backend beasts/unit checks and meta merge.

## Limits / notes

- Beasts share one generic Bestiary icon; GGG's trade bulk static data does not
  include per-beast images.
- The default picker order still starts with currency items (96-card window);
  use **Show Beasts**, the **Beasts** bulk type, or a beast name/id search to
  reach all 51.
- Non-beast picks after a beast do not reset Bulk type to currency; switching
  the game from PoE1 to PoE2 does.
