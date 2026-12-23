# Nyxih valuation engine — current state

This is an extension of the existing Price Check, not a replacement.

## Scope decision (2026-12-23)

The critical path is **deterministic item understanding and exact GGG trade
query construction**, not an opinionated price oracle.

- Nyxih must recognize every existing modifier/stat and use the official GGG
  stat ID/type correctly.
- Unknown or ambiguous lines must be visible; never guessed, dropped or
  silently substituted.
- Rare-item desirability weights, “expert” price suggestions and static
  valuation heuristics are **out of scope**. They depend on live meta/build
  popularity (which can change overnight) and stale advice is dangerous.
- Market observations currently shown are descriptive facts from live fetched
  listings (asking prices, caveat explicit), not predicted or suggested values.
- Any future price-suggestion feature would require live up-to-date market and
  meta awareness and must not be presented as reliable without it.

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
   - last verified live: PoE2 9,481/9,481, PoE1 18,459/18,459, zero missing/stale
     (2026-12-23). Newly published PoE2 Allocates option IDs, including four
     from the 1.0.91 audit (Strike True and Sanguine Rite), were included in
     the PoE2 matrix rebuilds.
2. **Unique mod knowledge / permanent lab**
   - 14 PoE2 unique pools, 381 possible modifiers, 366 mapped official IDs,
     14 explicitly unmapped + one empty page row;
   - Heart of the Well 73/73, all Desecrated;
   - fixtures/tests under `test/fixtures/items` and `test/valuation-regressions.test.mjs`.
3. **Parser/identity**
   - clipboard parser preserves printed lines and annotations; the independent
     greedy multi-line matcher (`stat-sequence.js`) joins consecutive lines only
     when their combined text matches an official trade stat, consuming the
     span as one id/type/value. Unmatched lines remain visible;
   - annotated families stay strict inside joined spans; only exact official
     matches may bridge inconsistent parser-guessed unannotated explicit and
     implicit lines;
   - source-tagged headerless lines, `(added rune)`, veiled placeholders,
     Relic → Sanctum families and PoE1 Memories/Sanctified Relics are parsed
     into the correct official families/categories;
   - official literal numbers are preserved during lookup, polarity opposites
     are negated in the query, and common singular/plural or `(Global)`
     wording differences are tried against the dictionary;
   - an `— Unscalable Value` suffix marks a presence-only roll property of the
     matched span (for example Greentusk's three-line Parried modifier) rather
     than blocking matching; simple singular/plural wording variants are tried
     against the official template index.
   - Heart four/five-mod fixtures, Timeless Jewel tribute variants, wrapped
     unique/rune stats and PoE1 wrapped stats assert exact ids and bound values.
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
   - per-listing printed-roll direction chip;
   - explicit Relax −10% numeric-only control;
   - explicit separate generic name/base reference button;
   - visible unknown-mod and incomplete-pool warnings.

   `marketSummary` remains available in the backend result but is no longer
   rendered in Price Check (the live listing rows already show asking prices).

## Critical-path work still needed

- Resolver/query-fidelity audit over real fixtures for every item class;
- resolve the remaining 14 unmapped unique templates from authoritative sources;
- ingest fixed-unique definitions and additional item classes;
- verify generated query fields/flags against GGG for every special case.

## Optional / explicitly not planned as core

- roll-aware comparable buckets driving deterministic price bands (current
  direction facts are descriptive only) — not a price oracle;
- rare item valuation policy, tier awareness, crafted/socket weighting —
  would be stale without live meta awareness and is not required for an
  accurate Price Check;
- full market history / stale-listing checks beyond current fetch metadata.
