# PoE2 Enhancement allocations (Twisted / Distorted Amulet) price-check filters

## The report

A normal **Twisted Amulet** with two instilled passives was showing:

```
Item Class: Amulets
Rarity: Normal
Twisted Amulet
--------
Item Level: 72
--------
{ Enhancement }
Allocates Delayed Danger
{ Enhancement }
Allocates Killer Instinct
--------
{ Implicit Modifier }
-1 Prefix Modifier allowed
```

In Price Check, both **Allocates …** lines appeared under **Read but not
filterable**, so the amulet's two defining passives could not constrain the
search.

## What was wrong

1. **`{ Enhancement }` was an unknown modifier header.** PoE2 1.0 prints
   instilled-amulet allocations as `{ Enhancement }`; GGG's trade site indexes
   those `Allocates …` lines in the **Enchant** family. The header classifier
   only knew `{ Instilled … }` and `{ Enchanted … }`, so both lines became
   `type: unknown` and were dropped to unmatched before stat resolution.
2. **Normal items with enchantments got no defaults.** Default tick selection
   only treated a normal item as a grown/crafted base when it had explicit
   mods. Enhancements (which are often numberless presence filters) were left
   unticked, so even resolvable rows would not be applied automatically.
3. **PoE2 jewellery bases were not pinned to their exact base.** The
   `isImportantBase` check tested `^(ring|amulet|belt)$` against matrix class
   names, but the PoE2 matrix uses plural names (`Rings`, `Amulets`, `Belts`).
   Twisted Amulet was therefore searched as "any amulet" rather than
   `Twisted Amulet`, which also loses the base-specific implicit
   `-1 Prefix Modifier allowed`.
4. **Negative rolls were clamped to +1.** `-1 Prefix Modifier allowed` resolved
   to `implicit.stat_3182714256`, but the minimum builder used
   `Math.max(1, floor(roll * margin))`, turning -1 into +1 if the row was
   ticked.
5. **A double allocation can have no exact-pair listings.** On 2026-12-16 in
   Conquerors of Wraeclast:
   - Twisted Amulet + Delayed Danger + Killer Instinct → **0** listings
   - Delayed Danger only → **21** listings
   - Killer Instinct only → **32** listings

   The search previously failed silently at 0 and "Search wider" only changed
   roll margins, never the allocations.

## The fix

- `mod-headers.js`: `{ Enhancement }` now maps to `type: 'enchant'`
  (label `enchant`) before the generic rules; `{ Corruption Enhancement }`
  still maps to corruption/enchant.
- `client.js`:
  - `isImportantBase` accepts plural jewellery class names
    (`Rings`/`Amulets`/`Belts`), so PoE2 amulets, rings and belts pin their
    exact base by default. Twisted Amulet now searches `type: "Twisted Amulet"`
    with its implicit guaranteed by the base.
  - Normal items with enchant mods are treated as a grown base
    (`enchantedBase`), and `selectRareDefaultIds` always keeps enchant groups
    ticked (they are identity, not top-N filler).
  - `groupMin` no longer clamps negative rolls: `-1 Prefix Modifier allowed`
    searches at -1 (its filter row is available but left unticked since the
    pinned base guarantees it).
  - When a two-allocation pair has 0 listings, the check automatically retries
    one allocation at a time and uses the first market that has listings. The
    result carries `enchantRelaxed`, and the UI shows an **allocation relaxed**
    chip; the user's ticks are unchanged and the untick/tick controls remain
    available.
  - "Search wider" steps also include: keep allocation A, keep allocation B,
    base only (so manual widening works too).
- `price.js`: adds the **allocation relaxed** chip with an explanation that no
  listing matched both Enhancement allocations and that ticks were preserved.
- The actual trade query for the captured item:

```json
{
  "query": {
    "status": { "option": "available" },
    "stats": [{
      "type": "and",
      "filters": [{
        "id": "enchant.stat_2954116742",
        "value": { "option": 45329 },
        "disabled": false,
        "hide": false
      }]
    }],
    "type": "Twisted Amulet"
  },
  "sort": { "price": "asc" }
}
```

The exact-pair query sent both options (`45329` = Delayed Danger, `56453` =
Killer Instinct); the relaxed fallback kept Delayed Danger because its market
had listings. `Allocates Delayed Danger` and `Allocates Killer Instinct` are
filterable rows with the `E` badge and are ticked by default; `-1 Prefix
Modifier allowed` is an `I`/Implicit row with `min: -1`.

## Verified

- Preview (`previewOnly`, Conquerors of Wraeclast):
  - `exactBase: true`, `importantBase: true`, `unmatched: []`;
  - filters: `implicit.stat_3182714256` (min -1, unticked),
    `enchant.stat_2954116742|45329` (enabled),
    `enchant.stat_2954116742|56453` (enabled).
- Live controlled check with a temporary search budget:
  - exact pair → 0; automatic single-allocation fallback → Delayed Danger
    market, **21** listings, **10** fetched (first 1 exalted);
  - `enchantRelaxed: true`, `relaxedFilters: [Allocates Killer Instinct]`,
    `exactBase: true`, `unmatched: []`;
  - result URL is the official PoE2 trade search; fixture saved at
    `test/fixtures/price-result-twisted-amulet.json`.
- Stellar Amulet preview also returns `exactBase: true` (plural jewellery base
  pinning).
- Startup smoke opens the fixture and asserts: both allocation rows have `E`
  badges and are ticked, the implicit row is present/unticked, no "Read but not
  filterable" block, the **allocation relaxed** chip is shown, the exact-base
  label names Twisted Amulet, and listings render. Capture:
  `Documentation/media/price-enhancement-amulet.png`.
- Tests: `test/enhancement.test.mjs`, plus the `{ Enhancement }` case in
  `test/support-parser.test.mjs`.

## Notes and limits

- The exact pair market can legitimately be empty; the relaxed result shows one
  allocation and is labelled. Untick a row and press Search to price a specific
  single allocation; the default double-allocation query is still what runs
  first.
- An implicit guaranteed by the exact base is not ticked by default (it is
  redundant once the base is pinned); untick "Exact base" if you want to search
  the stat explicitly.
- Only `{ Enhancement }` was added as a new header family. If another 1.0
  header appears under "Read but not filterable", the item text (header line +
  modifier) is enough to map it to its trade family.
