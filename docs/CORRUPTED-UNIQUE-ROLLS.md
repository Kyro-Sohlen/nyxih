# PoE2 corrupted unique rolls (Vaal beyond normal ranges)

## The report

A Vaal-corrupted **Enfolding Dawn** (Pilgrim Vestments) prints rolls outside its
normal ranges, including a fixed-value mod that changed:

```text
110(50-100)% increased Armour and Energy Shield
+119(100) to Spirit
+19(10-20)% to all Elemental Resistances
Gain no inherent bonus from Intelligence — Unscalable Value
```

In the Price Check popup the **+119(100) Spirit** row had no editable amount;
the Armour/Energy Shield row showed **100/100** instead of 110, and the
resistance row showed **18/20** instead of 19. The user described the real
market rule: Vaal corruption in PoE2 can reroll unique values above or below the
printed range (roughly ±20%), and even a fixed roll such as `+100` can change
(their copy is `+119`). The check did not apply/keep those corrupted values and
would not let them search by Spirit amount.

## What was actually happening

The parser and initial query were already reading the corrupted rolls correctly:
`110(50-100)` → roll 110, `+119(100)` → roll 119, `+19(10-20)` → roll 19. For
PoE2 corrupted uniques the filter builder also marks every row corrupted, sets
the normal bounds aside and makes the default minimum the printed corrupted
roll. The breakage happened **after the live fetch**:

1. `augmentUniqueBounds()` looked at fetched listings' uncorrupted stat ranges
   (50–100, 10–20) and rewrote the filters: `110 → 100` (clamped to the normal
   max), `19 → 18`, and added `max: 100/20`.
2. If the exact corrupted combination had no listings, the unique fallback
   ladder dropped numeric filters to **presence-only** specs. `usedMins` then
   overwrote the displayed minimum with `null`. The fixed Spirit row has no
   normal band, so it lost its value and rendered with **no input fields at
   all**.

That is why the popup showed the state in the report: the item was recognised,
but the post-fetch range pass and the presence fallback erased/clamped it.

## Fix

- Corrupted unique groups keep `normalBounds` and a `corrupted` flag. The
  minimum is always the printed corrupted roll (exact, no headroom); the
  maximum is a **smart cap** derived from the original printed band
  (`corruptedUniqueDefaultMax`, 0.108.5):
  - roll **≤ original normal max** → `max = original normal max` (an
    underroll searches only similar rolls that are still under the original
    value; e.g. `+92(100)` → **92–100**);
  - roll **> original normal max** → `max = max(roll, ceil(original max × 1.22))`
    (overrolls stay limited to the known Vaal corruption ceiling; e.g.
    `+119(100)` → **119–122**, `110` on 50–100 → **110–122**);
  - no finite normal band → no automatic max (previous behaviour).
  - Negative rolls are sign-safe (`max >= min`, otherwise no auto max); a
    user-typed maximum always wins and replacing the max clears it.
- `applyAppliedFilterValues(filters, appliedSpecs)`:
  - finite applied minima still overwrite the box (user edits win);
  - a presence-only fallback has no minimum, so the box keeps the item's own
    value instead of being blanked.
- `augmentUniqueBounds()` skips corrupted rows, and the post-fetch
  unique/property range augmentation is skipped entirely for a corrupted
  unique. Normal listing ranges never clamp the minimum (110 never becomes
  100, fixed 100 never becomes 100), but the printed band still supplies the
  smart max above.
- `augmentUniquePropertyBounds()` is skipped for corrupted uniques too; Armour
  52 / Energy Shield 34 stay editable exactly as printed.
- Renderer:
  - corrupted rows keep their minimum inputs (including the fixed-value
    **+119(100) Spirit** row);
  - the normal range is still kept for context; it caps the query through the
    smart max instead of constraining the minimum. An out-of-band minimum is
    highlighted and carries the tooltip
    *"Corrupted roll outside the normal range — the search still uses this
    value"* (the existing `!` high-roll marker is separate — it can appear for
    rolls near/above the band maximum);
  - a widened fallback shows **stats relaxed** plus a visible note: corrupted
    rolls can sit above/below normal ranges, the boxes keep the item's rolled
    values, edit the minimums and press Search to narrow (or untick rows).
- The initial query for the sample sends `min: 110 / 119 / 19` with
  `max: 122 / 122 / 20` (smart caps) plus `corrupted: true` and
  `twice_corrupted: false`. If no listing matches all of them, the fallback
  widens, but the boxes retain the corrupted rolls and caps; changing Spirit
  (e.g. to 100 or 130) and unticking/lowering other rows applies the new
  values on the next Search.
- **Corrupted label color (0.106.3):** the expanded GGG listing preview's
  `CORRUPTED` line now uses the in-game red (`#d20000`, `--ggg-corrupt`) instead
  of the rune blue (`--ggg-rune`). This applies to both Trade Search cards and
  Price Check's expanded listing detail. The compact listing row's corrupted
  state was already red (`.listing-corrupted` / `.listing-state.is-corrupted`).

![Corrupted Enfolding Dawn price check with editable 110/119/19 rolls](C:/AI/Projects/Nyxih/Documentation/media/price-corrupted-unique.png)

## Verification

- `test/fixtures/price-result-corrupted-unique.json`: live check of the exact
  sample after the fix (`total: 1`, `uniqueStatsRelaxed: false`; rows
  `110`, `+119`, `19` with normal bands 50–100 / 100–100 / 10–20 and smart
  caps 122 / 122 / 20; the query carries the same maxes).
- `test/corrupted-unique-rolls.test.mjs`:
  - preview keeps 110/119/19 as corrupted editable minimums and sends their
    smart caps (122/122/20);
  - smart caps cover `+92(100)` → 92–100, overrolls, fixed values, sign-safe
    negatives, no-band rows and user max overrides;
  - presence-only fallback keeps the values in the boxes;
  - post-fetch bounds never clamp a corrupted row;
  - renderer emits editable Spirit 119 / Armour 110 / Res 19, the corrupted
    tooltip and the widened-check note, and never 100/18.
- Startup smoke fixture (`priceCorruptedOk`): renders the real Price Check UI
  from that fixture, checks the three editable minimums/maxes (110–122,
  119–122, 19–20) and the Spirit tooltip,
  and captures `Documentation/media/price-corrupted-unique.png`.
- Live probes (temporary rate budget), corrupted Enfolding Dawn, `Conquerors of
  Wraeclast`:
  - corrupted unique base → **1,140**;
  - Spirit ≥ **119** → **27** (so official trade does index the corrupted fixed
    roll);
  - Armour/Energy Shield ≥ 101 → 9, ≥ 105 → 4, ≥ 109 → 0;
  - full 110/119/19 + presence → 0 at probe time; after the fix the exact check
    found the user's matching listing (1).

## Limits / notes

- Nyxih trusts the **printed** corrupted rolls; it does not compute the Vaal
  multiplier locally.
- Official trade itself can return 0 for strict combinations (e.g. Armour/ES
  min 110 when no current listing reaches it). The fallback is intentional; the
  rows now stay editable and explained instead of losing the corrupted values.
- Uncut gems and other currency-path items are unaffected. Corrupted
  non-unique items keep using corruption implicits; this fix targets the PoE2
  corrupted-unique value reroll (including fixed-value modifiers).
