# Exiled Exchange 2 price-check parity audit

Source checkout: `.tools/Exiled-Exchange-2` (github.com/Kvan7/Exiled-Exchange-2).

## Verified implemented in Nyxih

- authoritative annotated families, unknown lines preserved visibly;
- combined optionized Timeless stat IDs with numeric value bounds;
- all resolved filters enabled for jewels/flasks/charms/relics;
- permanent regressions for Heart, Megalomaniac, Undying Hate, Heroic Tragedy,
  Pale Sovereign variants and rare Time-Lost jewels.

## Open parity gaps

- EE2 `defaultAllSelected` is a user-configurable setting (default false);
  Nyxih has no equivalent settings toggle.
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
