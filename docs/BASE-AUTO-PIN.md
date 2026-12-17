# When Price Check pins the exact base

`Exact base only: <base>` is a search-scope choice, not a default for every
item. Pinning a base replaces the whole trade category with one `type` filter;
that is only right when the specific base is what the buyer is paying for.

## Rule

1. **Endgame classes / base-defined mechanics stay pinned:** maps, waystones,
   tablets, logbooks, relics, breachstones, experiments/vaal bases with
   build-defining implicits, flasks/charms/tinctures, jewels.
2. **White/blue jewellery stays pinned:** normal/magic rings, amulets and
   belts are crafting bases. Rare jewellery (and rare belts) search their
   category.
3. **Base-specific base implicits stay pinned:** e.g. Obsidian Dagger's
   "Ambushing Hits with this weapon inflict Bleeding", unique Amulet variants,
   and base-granted skills that differ per base.
4. **A base-granted skill that is shared by most of the class does NOT pin the
   base.** If at least 75% of the bases in the same class carry the same
   granted-skill (or Charm Slot) implicit, Price Check searches the trade
   category instead. `Exact base only` remains available for the user to tick.

The class is the matrix `class_id` from the installed game export. The share is
computed by `MatrixEngine.baseImplicitShare(name, implicitLine)`; numbers and
ranges are normalized (`Level (1-20)` vs `Level 20`, `Has (1-3) Charm Slot` vs
`Has 1 Charm Slot`).

## What changed in 0.108.7

`Grants Skill` and `Charm Slot` base implicits used to pin the exact base
unconditionally. The 1.0.0c data shows why that was wrong:

| Class | Bases | Shared base implicit | Share | Pinned now? |
| --- | ---: | --- | ---: | --- |
| Traps | 22 | `Grants Skill: Shrapnel Trap` | 22/22 | **No** — Trap category |
| Tower Shields | 57 | `Grants Skill: Raise Shield` | 55/57 | **No** |
| Bucklers | 49 | `Grants Skill: Parry` | 49/49 | **No** |
| Targes | 44 | `Grants Skill: Parry` | 43/44 | **No** |
| Crest Shields | 45 | `Grants Skill: Raise Shield` | 45/45 | **No** |
| One Hand Swords | 25 | `Grants Skill: Parry` | 23/25 | **No** |
| Spears | 37 | `Grants Skill: Spear Throw` | 37/37 | **No** |
| Belts | 18 | `Has (1-3) Charm Slot` | 18/18 | **No** (rare belts); normal/magic still crafting bases |
| Wands | 17 | 13 distinct grants (e.g. Chaos Bolt ×3) | < 75% each | **Yes** |
| Staves | 19 | 17 distinct grants | < 75% each | **Yes** |
| Sceptres | 13 | 7 distinct grants | < 75% each | **Yes** |
| Amulets (skill variants) | 24 | 42 distinct grant variants | < 75% each | **Yes** |
| Daggers | 24 | `Grants Skill: Parry` on Parrying Dagger | 1/24 | **Yes** |
| Two Hand Swords | 32 | `Grants Skill: Parry` on 2 bases | 2/32 | **Yes** |

Basket Trap therefore searches `category: weapon.trap` by default and finds
Medallion Trap, Clay Trap, Clamping Trap, … (all grant Shrapnel Trap and keep
their own second implicit). The granted-skill line (`Grants Shrapnel Trap`)
stays in the card header. `Exact base only: Basket Trap` can still be ticked
when the exact base matters.

![Basket Trap with Exact base unticked; results include other trap bases](../Documentation/media/price-trap-base.png)

### Why not a "Grants Skill" filter?

GGG's trade data has no `skill.shrapnel_trap` stat. The `Skill` stat group has
220 item-granted skills (`Grants Skill: Level # Raise Shield`, `… Volatile
Dead`, `… Chaos Bolt`, …) but not Shrapnel Trap; the trade filter list has no
granted-skill field either. A category search is the only correct way to find
other bases with the same base-granted skill. Base-specific grants that do have
a Skill stat (e.g. Wand grants) keep working as an optional stat filter, and
their base pin is retained.

### Unresolved base implicits

Unfilterable *base-specific* implicits still pin the base and show the grey
base-implicit row (Obsidian Dagger). Unfilterable **shared** grants are dropped
from "read but not filterable" (the Skill line already tells the user) and do
not set `specialBase`. `Vaal`/`experimental_base` tags and the tablet/relic
special bases keep their existing pins.

## Verification

- `test/price-ggg-and-updates.test.mjs` previews Basket Trap, Medallion Trap,
  a Tower Shield, Spear, One Hand Sword, Parrying Dagger and Withered Wand:
  traps/shields/spears/Parry swords are unpinned; Parrying Dagger and Wand are
  pinned; `buildQuery` sends `weapon.trap` with no `type`; explicit
  `exactBase: true` still pins.
- `MatrixEngine.baseImplicitShare` returns 22/22 for Basket Trap + Shrapnel
  Trap and 17 bases / 3 matching for Withered Wand + Chaos Bolt.
- Live 0.108.7 check: Basket Trap exact-base default off; category `weapon.trap`;
  no `baseImplicit` and no unmatched rows; granted skill preserved.

The dead `skillEnabled` plumbing (left over from the removed granted-skill
toggle) was removed from `client.js`, `ipc.js` and `price-window.js`.
