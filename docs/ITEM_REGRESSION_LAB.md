# Item Price-Check Regression Lab

Every item that exposes a parsing, recognition, query or valuation error gets a
permanent fixture under `test/fixtures/items/` and assertions in
`test/valuation-regressions.test.mjs`.

## Non-negotiable rules

1. A clipboard item's identity and printed modifiers are authoritative.
2. Recognized stats keep their stat ID and stat type. Never retype or drop them
   to make a query return results.
3. Unknown/unsearchable lines are listed visibly in Price Check as not searched.
4. Zero exact matches stays zero matches / not priced. The generic name/base
   market is not silently substituted.
5. Manual Relax may lower numeric minima (10% per action); it never changes
   stat type, unticks rows, or turns a stat into presence/pseudo.
6. Asking prices are observations, not confirmed sales.

## Fixtures

### Heart of the Well — four desecrated unique modifiers

- Fixture: `test/fixtures/items/heart-of-the-well-desecrated.txt`
- Correct stat IDs:
  - `desecrated.stat_314741699` — Attack Speed while Rare/Unique Enemy in Presence (roll 7, 5–8)
  - `desecrated.stat_3398787959` — Gain #% Damage as Extra Chaos Damage (roll 7, 7–13)
  - `desecrated.stat_3102607795` — Add #% maximum Energy Shield to Stun Threshold (roll 10, 4–10)
  - `desecrated.stat_2709367754` — Gain # Rage on Melee Hit (roll 1, fixed)
- Expected: all four parsed as `desecrated`, all four enabled and sent in the
  trade query. Zero exact matches must remain zero and show
  `no matching listings — not priced`.
- Regression: `valuation-regressions.test.mjs` checks parser identity, bounds,
  stat IDs, enabled flags and that all four IDs stay in the built query.

### Heart of the Well — five listed desecrated modifiers

- Fixture: `test/fixtures/items/heart-of-the-well-five-desecrated.txt`
- Exact IDs, all enabled: `desecrated.stat_2505884597` (Cold),
  `desecrated.stat_3398787959` (Chaos), `desecrated.stat_3556824919`
  (Critical Damage Bonus), `desecrated.stat_1604736568`
  (Recover maximum Mana on Kill, Jewel variant), and
  `desecrated.stat_2709367754` (Rage on Melee Hit).
- Regression: `valuation-regressions.test.mjs` also checks the built query
  never substitutes `explicit.stat_1030153674` for the annotated Jewel stat.

### Multi-line official stats

- `test/stat-sequence.test.mjs` guards the generic greedy matcher:
  exact multi-line spans consume their lines, fuzzy/offline-alias single-line
  guesses do not preempt a longer official match, annotated families never
  cross, parser-guessed unannotated explicit/implicit splits need an exact
  official match, and unmatched lines stay in order.
- End-to-end live-dictionary regressions cover all five Undying Hate Abyssal
  tributes, all three Heroic Tragedy Kalguur lines, Megalomaniac numberless
  Allocates lines, wrapped The Black Doubt, a wrapped rune, PoE1 Inpulsa's
  Broken Heart, The Taming, annotated desecrated spans and a Corrupted
  Timeless Jewel with mixed parser guess families.

### Greentusk — Unscalable Value three-line unique modifier

- Fixture: `test/fixtures/items/greentusk.txt`
- The final line's `— Unscalable Value` suffix is a property of the completed
  unique block, not a signal to skip matching.
- All three printed lines stay separate in the parsed item; the matcher joins
  them against the official template and resolves one enabled presence filter:
  `explicit.stat_1811098987` (no `min`/`max`, no `value` sent).
- The printed plural `Parried lasts for an additional +2(1-2) seconds` also
  resolves to `implicit.stat_2427429583` against the official singular
  `second` template without needing a cached unique layout, via the matcher's
  generic singular/plural wording variants.
- Regression: `stat-sequence.test.mjs` checks parse preservation, the exact
  combined ID, presence flag, null bounds, zero unmatched lines and that the
  query contains no numeric value for the numberless stat.

### EE2 source/category parity probes

- `test/ee2-recognition-parity.test.mjs` guards literal-number stat
  disambiguation (`per 20 Dexterity`, `for 10 seconds`), opposite wording
  polarity (`increased` vs official `reduced` sends a negative query bound),
  veiled prefix/suffix placeholders (recorded as veiled, sent with the veiled
  flag, never shown as unmatched Desecrated text), headerless `(enchant)` and
  `(added rune)` lines, Relic explicit → Sanctum families (both games),
  PoE2 shield subtype categories, PoE1 Memories/Sanctified Relics, cluster
  `jewel.cluster` queries and the crossbow ammunition NOT group.
- PoE2 and PoE1 official caches are used for the end-to-end preview cases;
  the literal-key and polarity checks also use small synthetic indexes.

Add new fixtures here whenever a real bad price is discovered; do not fix a
single example only in ad-hoc code.
