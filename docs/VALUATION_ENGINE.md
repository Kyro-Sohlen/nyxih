# Nyxih valuation engine — current state

This is an extension of the existing Price Check, not a replacement.

## Non-negotiable correctness rules

- Clipboard identity/modifiers are authoritative.
- Recognized stats keep their official stat ID/type and are never dropped or
  retyped to force results.
- Zero exact matches stays zero / not priced. Generic name/base is only an
  explicit, clearly labelled, separate user request.
- Numeric relaxation is explicit only (Relax −10%); it never changes stat types
  or unticks rows.
- Unknown/unsearchable modifier lines are visibly listed.
- Asking prices are observations, never claimed completed sales.
- No invented rates, ranges, mappings, prices or desirability rankings.

## Implemented layers

1. **Official trade-stat coverage**
   - live GGG dictionaries imported into PoE1/PoE2 matrix DBs;
   - `npm run audit:trade-stats` always fetches live unless `--offline`;
   - last verified: PoE2 9,468/9,468, PoE1 18,459/18,459, zero missing/stale.
2. **Unique mod knowledge / permanent lab**
   - 14 PoE2 unique pools, 381 possible modifiers, 366 mapped official IDs,
     14 explicitly unmapped + one empty page row;
   - Heart of the Well 73/73, all Desecrated;
   - fixtures/tests under `test/fixtures/items` and `test/valuation-regressions.test.mjs`.
3. **Parser/identity**
   - existing clipboard parser resolves mods → official trade IDs; Heart fixture
     asserts all four Desecrated stat IDs stay in `buildQuery`.
4. **Runtime unique facts**
   - `intelligence.uniquePool`: matched/unknown lines, completeness,
     mapped/unmapped counts, roll facts (`actual`, `min`, `max`, `quality`,
     `isMax`, `rated`, `fixed`, `complex`) and rollSummary.
   - multi-range lines are never given a misleading single first-roll rating.
5. **Comparable market observations**
   - exact search listings → roll direction per listing (`same`/`higher`/`lower`/
     `mixed`/`partial`/`unmatched`) — numeric only, not desirability;
   - `marketSummary`: dominant currency or explicit cached GGG
     `chaos-equivalent` conversion, sample size, cheapest, Q1/median/Q3,
     max, IQR outlier count, confidence (`thin`/`limited`/`reasonable`).
6. **Price Check UI**
   - compact roll comparison with actual/possible, MAX, fixed, aggregate avg/max;
   - market asking-price summary with non-sale caveat;
   - per-listing printed-roll direction chip;
   - explicit Relax −10% numeric-only control;
   - explicit separate generic name/base reference button;
   - visible unknown-mod and incomplete-pool warnings.

## Not yet complete

- resolve the remaining 14 unmapped unique templates from authoritative sources;
- ingest fixed-unique definitions and more item classes/rare modifier weights;
- roll-aware comparable buckets driving deterministic price bands (current
  direction facts are descriptive only);
- rare item valuation policy, tier awareness, crafted/socket weighting;
- full market history / stale-listing checks beyond current fetch metadata.
