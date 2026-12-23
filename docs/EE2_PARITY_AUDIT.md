# Exiled Exchange 2 price-check parity audit

Source checkout: `.tools/Exiled-Exchange-2` (github.com/Kvan7/Exiled-Exchange-2).

## Verified implemented in Nyxih

- independent, data-driven greedy multi-line official-stat matcher
  (`src/main/trade/stat-sequence.js`): tries the current printed line, then
  cumulative spans of up to eight lines against the live/offline cached
  official trade-stat index; consumes a matched span as one stat and preserves
  unmatched lines in order;
- wrapped modifiers, Timeless Jewel tribute/conquest blocks, wrapped runes and
  other multi-line stat templates now resolve without per-item regexes or
  parser-side continuation guesses; the old Timeless-specific resolver and
  parser merge special cases were removed;
- `— Unscalable Value` is carried as a roll property of the joined stat (the
  suffix is stripped before matching), not as a reason to skip it; Greentusk's
  three-line Parried block becomes one enabled presence filter with no numeric
  bound;
- simple singular/plural unit variants are tried against the official index
  (for example printed `seconds` vs official `second`), while only an exact
  dictionary match can resolve;
- annotated families stay strict across joined spans too (`(desecrated)`,
  `(implicit)`, `(rune)`, etc.), while only an exact official match may bridge
  inconsistent parser-guessed unannotated explicit/implicit families;
- authoritative annotated families, unknown lines preserved visibly;
- combined optionized Timeless stat IDs with numeric value bounds;
- all resolved filters enabled for jewels/flasks/charms/relics;
- permanent regressions for Heart, Megalomaniac, Undying Hate, Heroic Tragedy,
  Pale Sovereign variants, rare Time-Lost jewels, wrapped unique/rune stats
  and five-mod Heart of the Well copies;
- live dictionary audit at 2026-12-23: PoE2 **9477/9477**, PoE1
  **18459/18459**, zero missing/stale; nine newly published PoE2
  Allocates option IDs were imported into the local matrix dictionary.

## Open parity gaps

- EE2 `defaultAllSelected` is a user-configurable setting (default false);
  Nyxih has no equivalent settings toggle yet. Nyxih already enables all
  resolved filters for uniques and jewels/flasks/charms/relics, but not as a
  general user preference for other categories.
- EE2 category-specific rule modules: Cluster Jewel rules, Flask rules,
  Crossbow rules, pseudo-filter modules (anointments, fractured, reflection,
  maps, item properties).
- EE2 exact filters auto-enable for Memory Lines / Sanctum Relics / Charms /
  Relics; Nyxih now does jewels/flasks/charms/relics by itemClass only.
- EE2 unknown modifier UI pipeline vs Nyxih's unmatched list needs item-by-item
  comparison for non-unique classes.
- Unique-specific presets (EE2 implements Mageblood preset) are not ported.

## Next

Implement the default-all-selected setting and category-rule parity; continue
source-level diff of parser `advanced-mod-desc.ts` and `create-stat-filters.ts`.
The greedy multi-line matcher itself is implemented and verified; this audit
does not claim full EE2 parity.
