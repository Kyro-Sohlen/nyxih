# Exact +Level to gems / skills

**Date:** 2026-12-15  
**Scope:** PoE 1 + PoE 2 Price Check and Trade Search  
**Status:** implemented in 0.103.3

## Why

`+2 to Level of all Melee Skills` and `+3 to Level of all Melee Skills` are not
close substitutes — the market treats them as different products. The normal
Price Check margin (90% of the roll, or the tier floor) would turn a `+3` roll
into a minimum of `2`, and widening could drop it entirely. Anything that adds
levels to a gem or skill is therefore searched **exactly at the printed roll**.

## What counts as a +level roll

The rule is based on the resolved **trade stat text** and only when the level
itself is the `#` roll:

| Text pattern | Example | Exact? |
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

Only trade stats where the level has a `#` placeholder are exact; this avoids
locking unrelated chance rolls that merely mention a fixed skill level.

## Behaviour

- **Price Check:** for an exact level row, min = max = printed roll (e.g. `+3`
  shows `3` / `3`). The min and max inputs are read-only and titled
  “Exact +level roll — search stays at 3; never lowered”.
- **Overrides:** `mins`/`maxs` arguments are ignored for exact rows; a user or
  caller cannot accidentally lower `+3` to `2` or cap it at `99`.
- **Query:** the trade filter is emitted with `{ min: 3, max: 3 }` — exactly the
  printed level. The query builder receives the same bounds.
- **Search wider:** every widen step keeps the exact level row; only other mods
  are dropped. It never falls back to a base-only search while an exact level
  row is active. If only the level row is selected, widening does not relax it.
- **Unique fallback:** the unique relaxation ladder always retains exact level
  rows; presence-only fallbacks keep their exact min/max instead of `null`;
  complexity reduction keeps exact specs while halving others.
- **Open in Trade on a listing:** listing filters already use min = max = the
  printed value for numeric mods, so a `+3` listing searches exactly `+3`.
- **Gem items:** unchanged. A gem’s own level filter starts at the gem’s level
  (never lower); PoE 2 active gems are already searched at exact level. This
  rule is about modifiers that grant +levels.

## Implementation

- `src/main/trade/client.js`
  - `isExactLevelRollText(text)` / `exactLevelRoll(group)`.
  - `groupFilters` marks `group.exactRoll`.
  - `groupMin` returns the exact roll before margins, tier floors, unique
    softening and user overrides; `groupSpecsFor` and the Price Check filter
    objects set `min`/`max` to the exact roll and add `exact: true`.
  - `widenSteps` protects exact groups; `uniqueRelaxationGroups` and
    `uniqueFallbackCandidates` keep exact groups and their min/max;
    `shrinkSpecsForComplexity` keeps `exact` specs.
- `src/renderer/js/views/price.js`
  - Exact rows ignore pending min/max overrides and render both fields
    read-only with an explanatory title.
- `src/renderer/js/price-window.js`
  - `setMin`, `setMinLive`, `setMax`, `setMaxLive` ignore exact filters.

## Verification

Offline only (saved trade stat/item tables + local database; no live GGG trade
requests):

- Reported PoE 2 Crimson Amulet suffix `+3 to Level of all Melee Skills`:
  `explicit.stat_9187492`, roll 3, **min 3**, **max 3**, `exact: true`. Passing
  `mins: { 'explicit.stat_9187492': 2 }` / `maxs: { ...: 99 }` still yields
  3 / 3. Other rows in the same item keep their normal tier-floor behaviour.
- Generated query filter: `{ id: 'explicit.stat_9187492', value: { min: 3, max: 3 } }`.
- PoE 1 `+1 to Level of Socketed Gems`: `explicit.stat_2843100721`, min 1, max 1,
  `exact: true`.
- Pure checks cover the exact/not-exact text table, widening, unique fallback,
  complexity reduction, read-only rendering, and Open in Trade on a listing.

Automated: `test/level-roll-exact.test.mjs` (6 tests). Full suite and audit
counts are recorded in the release changelog.
