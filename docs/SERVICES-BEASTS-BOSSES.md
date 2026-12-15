# Services: PoE1 bosses + Bestiary Beasts in bulk exchange

**Date:** 2026-12-15  
**Scope:** Services posting catalog (0.103.7)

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
  is reset to `currency` if the drafted game switches to PoE2.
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
- Startup smoke:
  - switches the Services post form to PoE1, opens the bulk picker, verifies
    the `Show Beasts (51)` link, filters to **51** cards all marked
    `kind="beast"` / `group="Beasts"` with the generic SVG icon and count
    `51 of 51 shown · … · 51 beasts`;
  - picks `Black Mórrigan`, verifies the selected copy, `post-bulkType=beasts`,
    preview card name and icon;
  - switches to Boss carry and verifies PoE1 target options contain
    `The Black Barya (Saresh, of the Weeping Black)` and
    `Zorath, Vile Assembled`.
  - Report fields: `servicesBeastsOk`, `servicesPoe1BossesOk`; screenshot
    `nyxih-services-bulk-beasts.png`.

## Limits / notes

- Beasts share one generic Bestiary icon; GGG's trade bulk static data does not
  include per-beast images.
- The default picker order still starts with currency items (96-card window);
  use **Show Beasts**, the **Beasts** bulk type, or a beast name/id search to
  reach all 51.
- Non-beast picks after a beast do not reset Bulk type to currency; switching
  the game from PoE1 to PoE2 does.
