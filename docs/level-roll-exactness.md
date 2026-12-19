# Skill-level rolls, property headroom and corrupted-unique caps

**Date:** 2026-12-17 (first version 2026-12-15)
**Scope:** PoE 1 + PoE 2 Price Check and Trade Search
**Status:** implemented in the working tree after 0.108.4 (unreleased)

## Why

`+2 to Level of all Melee Skills` and `+3 to Level of all Melee Skills` are not
close substitutes — the market treats them as different products. The normal
Price Check margin (90% of the roll, or the tier floor) would turn a `+3` roll
into a minimum of `2`, and widening could drop it entirely. Skill-level rows
therefore default their minimum to the printed level.

The first version (0.103.3) also locked those rows: both inputs were read-only
and the query forced `min = max` at the printed value. The current behaviour is
**min-only by default and fully editable**:

- ticked by default, minimum = printed level, maximum = empty;
- the user can lower the minimum or type a maximum, and user input always wins;
- no path forces `min = max`, and for level rows the only maximum in a query is
  one the user typed (corrupted-unique caps below are a separate rule).

The same pass gives summary properties a sane headroom and gives PoE2
Vaal-corrupted uniques a smart maximum instead of an open-ended one.

## What counts as a +level roll

The rule is based on the resolved **trade stat text** and only when the level
itself is the `#` roll:

| Text pattern | Example | Level row? |
| --- | --- | --- |
| `# to Level of …` / `+# to Level of …` | `+# to Level of Socketed Gems`, `# to Level of all Melee Skills`, `+# to Level of all Fire Spell Skill Gems` | yes |
| `+# to Level` (no “of”) | `Gems Socketed in Red Sockets have +# to Level` | yes |
| `Grants Level #` | `Grants Level # Precision` | yes |
| `Grants Skill: Level #` | `Grants Skill: Level # Raise Shield` | yes |
| `Supported by Level #` | `Socketed Gems are Supported by Level # Blind Support` | yes |
| `Trigger Level #` / `Triggers Level #` / `can Trigger Level #` | `Trigger Level # Void Shot`, `Queen's Demand can Trigger Level # Flames of Judgement` | yes |
| `Uses level #` / `Cast Level #` | `Uses level # Overcharged Sinews`, `Cast Level # Fire Burst on Hit` | yes |
| Fixed literal level and a different roll | `#% chance to Trigger Level 20 Summon Volatile Anomaly on Kill` (the roll is chance %, level 20 is fixed) | no |
| Non-skill level stats | `+# to Monster Level of Area`, `+# to Level of all Jobs for Heists`, `Cannot be used with Trials below level #`, `+# to Character Level`, `#% increased Effect per Level` | no |

Only trade stats where the level has a `#` placeholder are level rows; this
avoids locking unrelated chance rolls that merely mention a fixed skill level.

## +Level behaviour

- **Price Check defaults:** each level row is ticked by default, `min` = the
  printed level, `max` = `null` (the MAX box starts empty).
- **Editing:** both fields are normal editable number inputs. A typed minimum
  always wins, including one below the printed level (e.g. `+3` → min `2`); a
  typed maximum (e.g. `99`) is sent as-is. Clearing the maximum removes it
  again. The row keeps `exact: true` / `group.exactRoll` as a marker (used for
  the “Level default” hint and for complexity reduction), not as a lock.
- **Query:** the trade filter carries `{ min: 3 }` by default. With user input
  it carries `{ min: 2 }`, `{ min: 3, max: 99 }` or `{ min: 2, max: 99 }`. A
  `max` only ever appears when the user typed one.
- **Search wider:** every widen step keeps the level row at its default or
  user-edited minimum and its user maximum; only other mods are dropped. While
  a level row is selected, widening never falls back to a base-only search. If
  only the level row is selected, widening does not relax it.
- **Unique fallback:** the unique relaxation ladder always retains level rows
  with their default or edited minimum and any user maximum; presence-only
  fallbacks keep the level row's minimum/user maximum instead of `null`.
- **Complexity reduction:** `shrinkSpecsForComplexity` keeps specs marked
  `exact` unchanged (same min/max), while halving the rest.
- **Open in Trade on a listing:** unchanged. Listing import still searches
  numeric mods (including a `+3`) at the printed value, so a `+3` listing
  searches exactly `+3` (`{ min: 3, max: 3 }`).
- **Gem items:** unchanged. A gem’s own level filter starts at the gem’s level
  (never lower); PoE 2 active gems are already searched at exact level. This
  rule is about modifiers that grant +levels.

Level rows take precedence over the corrupted-unique cap below: a level row
never gets an automatic maximum, even on a corrupted unique.

## Summary property headroom

`propertyFilterRows()` builds the Armour/Evasion/Energy Shield/Ward/Block and
Total/Phys/Ele DPS / Attack Speed / Crit Chance rows. Defaults are now:

| Property rows | Default minimum | Step | Default maximum |
| --- | --- | --- | --- |
| `weapon.dps`, `weapon.pdps`, `weapon.edps` | `Math.round(roll * 0.93)` | `0.01` | blank |
| `weapon.aps`, `weapon.crit` | `Math.round(roll * 0.93 * 10) / 10` | `0.01` | blank |
| `armour.ar`, `armour.ev`, `armour.es`, `armour.ward`, `armour.block` | `Math.round(roll * 0.95)` (5%, same as rares) | `1` | blank |

- Applies to rares, magics and **normal uniques** alike. Examples: DPS
  `117.9 → 110`, `223.04 → 207`, `45.5 → 42`; Attack Speed `1.8 → 1.7`,
  `1.36 → 1.3`; Crit `10 → 9.3`; defences `112 → 106`, `98 → 93`, `40 → 38`,
  `20 → 19`, `30 → 29`.
- **PoE2 row source values:** GGG's trade2 summary shows property filters at
  20% quality for modifiable items (the same `propAt20Quality` rule used by
  Exiled Exchange 2 / Awakened PoE Trade), using average physical and elemental
  damage. Nyxih now applies that normalization for PoE2; PoE1 stays
  current-quality average-based. The 7% default headroom above is still applied
  to the search minimum after the printed values are calculated.
- **Corrupted uniques stay exact:** a corrupted unique’s property rows use the
  printed value as the minimum with no headroom (e.g. Armour 52, Energy Shield
  34, DPS 117.9), and no automatic maximum.
- **Inferred unique bounds:** after a fetch, `augmentUniquePropertyBounds()`
  learns a non-corrupted unique’s defence band from the listings/mod ranges.
  The 5% headroom default is clamped to `[bounds.min, roll]` instead of being
  replaced by `Math.floor(roll)`; the maximum stays blank for uniques. For
  example, roll 100 with an inferred floor of 97 gives min 97 (`95` clamped up);
  with a floor of 90 it stays 95. Rares keep their existing `bounds.min` /
  `bounds.max` behaviour, and user-edited property values are never replaced.
- Non-corrupted unique modifier rows keep the existing band-aware
  `uniqueDefaultMin()` logic (3% below the roll, clamped to the affix band).

## Corrupted unique smart caps (PoE2 Vaal)

PoE2 Vaal corruption multiplies a unique roll by roughly 78–122%, so a corrupted
roll can sit outside the printed band (including fixed values such as
`+119(100) to Spirit`). For every corrupted unique stat row:

- the minimum stays the exact corrupted roll (no headroom);
- when the user has not typed a maximum, a smart default maximum is computed
  from `group.normalBounds.max` (the original printed band maximum `M`):
  - `roll <= M` → `max = M` (e.g. `+92(100)` → `92–100`, `+19(10-20)` → `19–20`);
  - `roll > M` → `max = Math.max(roll, Math.ceil(M * 1.22))` (e.g. 110 on
    `50-100` → `110–122`; `+119(100)` → `119–122`; 130 on fixed 100 →
    `130–130`; 80 on `50-75` → `80–92`);
  - no finite normal band → `max = null` (a numberless row, or a band-less
    fixed value, stays open-ended).
- The comparison is numeric, so signed rolls stay valid: `-15` on `-20..-10`
  caps at `-10` (`-15..-10`), `-8` on `-20..-10` stays `-8..-8`, and the
  computed max is never below the minimum. Non-finite/invalid inputs fall back
  to an empty maximum.
- The smart max appears in preview filters/specs and in the query
  (`{ min: 110, max: 122 }`), and survives widening and unique fallbacks:
  `groupMax()` is used by `groupSpecsFor()`, the filter preview and presence
  fallback specs, and `applyAppliedFilterValues()` reflects the applied caps.
- A user-typed maximum always overrides the smart cap; a lowered minimum keeps
  it. For example, lowering Spirit to 100 leaves max 122; typing max 130 gives
  `100–130`.
- Corrupted unique **property** rows are not capped (max stays blank); the
  normal ranges remain visible for context only.

See [CORRUPTED-UNIQUE-ROLLS.md](CORRUPTED-UNIQUE-ROLLS.md) for the original
Vaal report and history.

## Implementation

- `src/main/trade/client.js`
  - `isExactLevelRollText(text)` / `exactLevelRoll(group)` identify level rows;
    `groupFilters` sets `group.exactRoll`.
  - `groupMin()` returns the user minimum (finite override) or the printed level
    for level rows, before margins/tier floors/widening. For normal rows it
    keeps the existing band/5% logic and unique band-aware softening.
  - `groupMax()` returns the user maximum (rounded) if set; otherwise `null` for
    level rows and non-corrupted rows, or the smart corrupted cap for corrupted
    unique rows.
  - `corruptedUniqueDefaultMax(roll, normalBounds)` implements the band/max
    formula, including signed-roll and invalid-input safety.
  - `groupSpecsFor`, the preview `filters` rows, presence fallback specs and
    `applyAppliedFilterValues` reflect `groupMin`/`groupMax`; `widenSteps`,
    `uniqueRelaxationGroups`, `uniqueFallbackCandidates` and
    `shrinkSpecsForComplexity` keep level rows/mins/max and corrupted caps.
  - `propertyFilterRows()` applies the weapon/defence headroom defaults and
    keeps corrupted unique properties exact. `augmentUniquePropertyBounds()`
    clamps non-corrupted unique headroom to `[bounds.min, roll]` with no auto
    max; `uniquePropertyHeadroomMin()` holds the clamp.
- `src/renderer/js/views/price.js` / `src/renderer/js/price-window.js`: level
  rows render as editable min/max inputs with an empty MAX and the “Level
  default — starts at +N; edit it freely” hint; `setMin`/`setMax` no longer
  ignore `exact` rows.

## Verification

Offline only (saved trade stat/item tables + local database; no live GGG trade
requests):

- Level rows (`test/level-roll-exact.test.mjs`):
  - PoE 2 Crimson Amulet suffix `+3 to Level of all Melee Skills`
    (`explicit.stat_9187492`): default **min 3**, **max null**, `exact: true`,
    ticked; generated query filter `{ min: 3 }`.
  - `mins: { …: 2 }` → min 2, max null, query `{ min: 2 }`;
    `maxs: { …: 99 }` → min 3, max 99, query `{ min: 3, max: 99 }`;
    both → min 2, max 99, query `{ min: 2, max: 99 }`.
  - PoE 1 `+1 to Level of Socketed Gems` (`explicit.stat_2843100721`): min 1,
    max null, `exact: true`, ticked.
  - Widening keeps the level row and its default/edited min; unique relaxation
    keeps it too; complexity reduction keeps its edited min/max; no step forces
    `min = max`.
  - The rendering check sees editable min/max inputs, no `readonly`, min 3 and
    an empty max; pending overrides render 2 / 99.
  - Open in Trade from a listing still produces `{ min: 3, max: 3 }`.
- Property defaults (`test/price-defaults.test.mjs`):
  - DPS `117.9/223.04/45.5 → 110/207/42`; APS/Crit `1.8/1.36/10 → 1.7/1.3/9.3`;
    step `0.01`; max blank.
  - Defences `112/98/40/20/30 → 106/93/38/19/29` for rares and normal uniques;
    corrupted unique properties use `112/98/40/20/30`; all max blank.
  - Inferred unique bounds: roll 100 with floor 97 → min 97; floor 90 → min 95;
    user edits preserved; rares keep bounds min/max; mod-range branch roll 90 →
    min 90 with bounds `90-100`; corrupted unique defence stays 112.
- Corrupted uniques (`test/corrupted-unique-rolls.test.mjs`):
  - Enfolding Dawn preview: `110(50-100)` → **110–122**, `+119(100)` → **119–122**,
    `19(10-20)` → **19–20**, numberless row max null; Armour 52 / Energy Shield
    34 stay exact. Query filters carry the same min/max pairs.
  - Smart cap unit checks: 92 on 50–100 → 100; 119 on 100–100 → 122; 110 on
    50–100 → 122; 19 on 10–20 → 20; 130 on 100–100 → 130; 80 on 50–75 → 92;
    no band/zero/NaN → null; signed rolls keep `max >= min`.
  - Presence-only fallback keeps mins `110/119/19` and smart caps
    `122/122/20`; user min 100 and user max 130/122 overrides work; post-fetch
    `augmentUniqueBounds` leaves corrupted 119/122 untouched.
  - The rendering check shows editable minimums 110/119/19 and max values
    122/122/20, property maxes blank, the corrupted tooltip, the widened-check
    note and never 100/18.

Automated: `node --test test/level-roll-exact.test.mjs
test/price-defaults.test.mjs test/corrupted-unique-rolls.test.mjs
test/unique-defaults.test.mjs test/mod-query.test.mjs
test/price-ggg-and-updates.test.mjs test/price-relax.test.mjs` — 65 tests, 65
pass. The wider price suite (`poe1-pricing`, `poe2-matrix`, `endgame-classes`,
`breach-ring`, `enhancement`, `trade-game-profile`, `weapon-gem`,
`listing-trade`, `price-latency`) adds 76 tests, all passing.

## Related docs

- [CORRUPTED-UNIQUE-ROLLS.md](CORRUPTED-UNIQUE-ROLLS.md) — Vaal report and
  history.
- [FEATURES.md](FEATURES.md) — feature summary.
