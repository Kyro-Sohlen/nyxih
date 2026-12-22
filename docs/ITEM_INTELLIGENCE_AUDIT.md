# Nyxih Item Intelligence — current-state audit and incremental plan

Date: 2026-12-22. Scope: review of the existing PoE 1/PoE 2 price-check code
before implementing the ChatGPT Item Intelligence proposal. This is an audit,
not a rewrite plan.

## What already exists (reuse, do not duplicate)

| Area | Existing implementation | Assessment |
| --- | --- | --- |
| Raw item parsing | `src/main/trade/item-parser.js` parses base, rarity, item class, item level, sockets, properties, advanced-mod headers (prefix/suffix, tier, fractured/crafted/rune/augment/desecrated/sanctified), flags (`Synthesised Item`, `Fractured Item`, `Corrupted`, `Mirrored`), influences (`Shaper`, `Elder`, `Crusader`, `Hunter`, `Redeemer`, `Warlord`, Searing Exarch, Eater of Worlds), gem properties and gem variant flags (`gemTransfigured`, `gemVaal`, `gemImbued`). | Strong parser foundation. It should remain the single item parser. |
| Mod stat resolution | `src/main/trade/stats.js`, matrix engine, `client.js` resolve printed mods to trade stat ids, including local/global twins, hybrid/pure sharing, influence-exclusive labels and option stats. | Reuse as the stat normalizer. Do not build a second resolver. |
| Fractured/influenced items | Fractured modifiers are typed and carried into query construction; influences are parsed and used for listing/icon identity checks and stat labelling. | Already materially supported; needs a dedicated intelligence summary/test matrix rather than reinvention. |
| Cluster jewels | `src/main/trade/cluster.js`: size, added-passive counts, notable grants, small/mid/large passive rules, ilvl-84 breakpoints, enchant/passive option stats, Voices special case. Tests exist (`matrix.test.mjs`, `mod-query.test.mjs`). | ChatGPT item 10 is largely already implemented. Do not replace. |
| Unique rolls | Unique stat bounds, exact/min roll filters, negative rolls, corrupted roll relaxation, unique identity/variant handling and `uniqueStatsRelaxed` UI explanation exist in `client.js`/`views/price.js`. | Strong baseline. Remaining gaps are special identity systems (for example Timeless jewel seeds) and richer comparable-listing explanations, not basic roll parsing. |
| GGG pseudo stats | Trade-stat metadata and client resolution already expose some GGG-supported pseudo/aggregate groups (for example resistance totals) with existing weighted/total handling. | Prefer GGG pseudo ids where available. Do not invent unsupported aggregates or simulate character-specific conversions. |
| Sockets | `item-parser.js` extracts socket groups; `search-service.js` sends socket count; `search.js` now renders every socket including empty ones in a two-column layout, with rune/soul-core icons for filled slots. | Visual socket recognition is done. Rune identity/value equivalence and selection rules are not yet in the pricing query. |
| Gem variants | Gem name/base variants, transfigured/Vaal/imbued flags, corrupted state, quality and level filters exist. Round 3q/3r added total level from Gem + corruption bonus, base/max/potential metadata, upgrade-aware min ranges, corrupted true/false and client-side +1 vs plain-corrupted distinction. | Best-developed part of the proposal. Continue here first. |
| Waystones/maps | Generic map/waystone property + mod pricing and map-specific default stat selection exist in the trade client. | Tier/affix pricing exists generically; corruption-created tier changes and explicit danger/desirability classification are not a dedicated mechanic. |
| UI/explanation | Price popover renders cached item/stats card, editable filters, listing previews, price comparisons, widen/unapplied explanations, stat toggles and (new) gem Level/Quality + potential line. | Add a compact “Item Intelligence” facts section; do not replace the current trade filter UI. |

## Gaps against the proposal

1. **Gem potential is shown, but comparison is not fully potential-normalized.**
   Nyxih now computes base, current effective, max base and potential final
   level. Trade still only filters the displayed total level. Current query
   uses minimum effective level for non-max gems, exact for maxed gems, plus a
   corrupted flag and a local augmented-Level-property post-filter. GGG has no
   direct “final potential” or “level from Gem” filter. Negative corruption
   levels (for example -1) are parsed into `gemCorruptionLevelBonus` but the
   potential math currently only treats a positive bonus. Maximum base level
   falls back to 20 and uses `gemMaxLevel` when the tooltip prints it; category
   limits (skill/support/meta, special gems) still need verification.
2. **No unified Item Intelligence result object.** Facts are spread across
   parser fields, query behavior and scattered UI strings. There is no single
   pure, cached summary that the UI can explain.
3. **Corrupted equipment has no outcome model.** Existing corrupted state and
   corrupted-unique roll relaxation are not the same thing as detecting
   corruption enchants, corruption-added sockets, rerolled implicit/white
   sockets, or identity-changing variants. No equivalence policy exists.
4. **Rune/soul-core value is not part of comparability.** Socket count and
   visuals exist; installed socketable identities/effects are displayed but
   not used to separate listings with different installed value.
5. **No crafting-base evaluator.** Rarity, base, item level, open affix slots
   and available mod tiers are not combined into a “crafting base” classification.
6. **Open-affix facts are not surfaced.** Prefix/suffix counts may be inferred
   from mod headers; there is no explicit occupied/open summary or restriction
   explanation.
7. **Waystone corruption mechanics are not first-class.** Map tier/mod pricing
   exists, but corrupted tier upgrades and danger/value combinations are not
   modelled separately.
8. **Effectiveness/pseudo comparison is partial.** Existing GGG-supported
   pseudo stats are reused; there is no character-context independent
   effective-life/resistance aggregator and no conversion/double-count engine.
   Building a PoB-like simulator here would be a separate, high-risk project.
9. **Synthesized implicit / influence modifier-pool intelligence** is partial:
   status/influence are parsed, but synthesized implicits are not a dedicated
   equivalence class and modifier-pool availability by influence/ilvl is not
   evaluated in one place.
10. **Legacy/version-dependent mechanics** (alternate-quality gems, Timeless
    seeds, old corruption outcomes) need explicit game/version gates and
    “unverified” status rather than guessed rules.

## Recommended architecture (within existing code)

Add one small pure module, not a new stack:

`src/main/trade/intelligence.js`

Input: existing parsed item + game + existing resolved filter/query context.
Output: plain JSON facts:

```
{
  game, category, states: { corrupted, mirrored, fractured, synthesized },
  influences: [],
  affixes: { prefixes, suffixes, crafted, fractured, openPrefixes, openSuffixes },
  gem: { baseLevel, currentEffectiveLevel, corruptionBonus, maxBaseLevel,
         potentialLevel, upgradeable, verified },
  sockets: { total, empty, filled: [{ kind, name, icon }] },
  waystone: { tier, corruptedTierUpgrade, ... },
  comparability: { requiredFilters: [...], warnings: [...] },
  unverified: [...]
}
```

The function must be deterministic, side-effect free and cached by a hash of
`game + normalized item text + relevant settings`. `priceCheck` attaches the
result as `result.intelligence`; `views/price.js` renders a compact facts block.
Existing trade filters/listings/price logic remain authoritative.

## Priority order

### P0 — finish and harden gem potential (current work)

- Handle positive and negative corruption level modifiers explicitly; separate
  base level, current effective level and final potential.
- Verify max base level per gem category from structured data; stop assuming
  20 where the tooltip/data does not prove it. Mark unknown limits unverified.
- Extend tests with maxed/non-max, positive/negative corruption, support/meta
  and corrupted quality >20.
- Add a clear definition/preview copy: current effective, max base, potential
  final, upgradeable yes/no. Do not change existing gem UI.
- Audit the local augmented-Level-property post-filter against real GGG
  listings before claiming perfect equivalence; fall back to an explicit
  “unverified comparator” warning if the flag is not reliable.

### P1 — Item Intelligence facts object + UI

- Add the pure module and tests for state flags, affix counts, open prefix/
  suffix, sockets, influences, fractured/synthesized state and gem facts.
- Render only facts; no score/value weight yet.
- Cache per item; no per-frame work.

### P2 — socket and socketable comparability

- Use parsed runes/soul cores to label installed value and mark listings with
  different socket content as not directly equivalent.
- Add corruption-created extra socket detection after checking real tooltip
  syntax; never assume all corrupted sockets are added sockets.
- Verify socket replacement mechanics against current game/trade data before
  adding a query filter or warning.

### P3 — open-affix / crafting-base classification

- Compute occupied/open prefix/suffix slots from parsed mod headers.
- Classify normal/magic/rare bases using existing base/ilvl/tier data; show
  “crafting base” facts and restrictions, not a made-up currency estimate.
- Treat corrupted/mirrored/fractured states as explicit restrictions.

### P4 — waystones and corrupted equipment outcomes

- Separate waystone mechanics: tier, corruption tier upgrade, mod quality/
  danger combinations; version-gate rules.
- Add corruption-outcome facts only where the tooltip/trade data proves them
  (enchants, added sockets, corrupted unique variants).

### P5 — effective/pseudo comparison

- First reuse GGG-supported pseudo filters and expose them as an optional
  explicit-vs-pseudo explanation.
- Do not build character-context calculations. If a stat needs character
  assumptions, label it as requiring context and leave it out of the query.

### P6 — PoE 1 gaps and legacy variants

- Synthesized implicit dedicated extraction/equivalence, influence/ilvl mod
  pool facts, Timeless seed identity, legacy alternate-quality gates.
- Reuse existing unique roll/cluster/fractured logic; add tests rather than
  parallel implementations.

## Explicit non-goals / cautions

- Do not infer market value from theoretical craft potential alone.
- Do not auto-premium every corrupted item; corruption can be negative.
- Do not add guessed pseudo stats or unsupported trade filters.
- Do not add a second parser/normalizer; extend the existing one.
- Do not put LLM-generated weights into the price path.
- Keep “verified”, “version-dependent” and “unverified” distinct in UI data.
