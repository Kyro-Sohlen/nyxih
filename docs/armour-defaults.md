# Armour default filters and life aggregation

This extends the 1.0.25 weapon policy to armour-type items in 1.0.26.

## Defence properties, not local defence affixes

- For an item with an Armour, Evasion, Energy Shield, Ward or Block property row
  (helmets, body armour, gloves, boots, shields and foci), the printed defence
  property is the default filter.
- Local flat or percentage defence affixes are **not** ticked by default: that
  includes `increased Armour`, `increased Evasion`, `increased Energy Shield`,
  `increased Armour, Evasion and Energy Shield`, `increased Ward`,
  `increased Block chance`, their flat `to maximum ...` forms, and defence
  runes. They stay visible in the list if the user wants to add one manually.
- The existing trade-stat filter already hides local defence stats that carry
  GGG's `(Local)` marker; the new rule covers the percentage defence rows that
  do not carry that marker in the PoE 2 stat table.

This matches the weapon rule: the property row is the basic stat; local rolls
that are already baked into it should not narrow a fresh price check.

## Life from any source

GGG exposes source-specific life families separately. A plain
`explicit.# to maximum Life` filter does not match a desecrated, crafted or
fractured life roll, and the reverse is also true. For trade value:

- one ordinary explicit life roll remains the plain life filter;
- one source-specific life roll in PoE 2 (desecrated, crafted, fractured or
  implicit) uses `pseudo.pseudo_total_life`, so it compares with ordinary life
  items;
- multiple life rolls continue to aggregate into `pseudo.pseudo_total_life`.

The pseudo row is shown as the pseudo total; the item's source labels are still
visible on the individual mod rows.

## Desecrated styling

Desecrated mod rows in the Price Check use the normal mod text colour (the same
blue as explicit affixes) with a subtle green fade at the left and right edges,
matching the in-game item tooltip. The tier/source badge remains green, and the
Trade Search stat list keeps its green desecrated labels.
