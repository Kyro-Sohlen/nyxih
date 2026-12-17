# PoE2 price-check failure audit

**Date:** 2026-12-14
**Baseline audited:** commit `74a61c1` (Nyxih 0.98.5) with the pre-fix database preserved at
`.tools/poe2-db-0.5.5-backup-20261214-202417.sqlite` and
`.tools/poe2-manifest-0.5.5-backup-20261214-202417.json`.
**Scope:** PoE2 Volatile Wand (duplicate trade-stat text), Aegis Aurora (legacy/cross-game
mods and fallback), the yellow "widened" note and per-row "not applied" badges, and the
PoE2 data build/refresh path.
**Constraint:** application source and the SQLite database were not edited. Only this report
and scratch files under `.tools/audit/` were written. No live trade searches were made;
network-dependent paths were exercised with an offline stub of `trade/http.request`.

Line numbers below are from the baseline commit. A concurrent remediation was in progress in
the working tree while this audit ran (see Appendix A); that is reported separately and is
not treated as evidence for the baseline failures.

> **0.99.0 refresh addendum (2026-12-14).** The PoE2 data pool was refreshed to
> PoB-PoE2 v0.26.0: 5,062 bases, 13,165 modifiers, 2,476 gems, 858 uniques,
> 67/67 expected uniques. Prospero's Coins are supported via the type query
> (the trade site has no Coin category); coin-only `ModAssassinCoin` templates
> are excluded from ordinary equipment recognition. The 1.0.0b client data
> re-export remains pending; see [POE2-DATA-REFRESH-2026-12-14.md](POE2-DATA-REFRESH-2026-12-14.md).

> **2026-12-16 data addendum.** The build/refresh defects in §4.5 were
> re-checked and the remaining ones fixed: the client export is now **1.0.0b**
> (build 27404403), the trade cache is the **16 Dec 14:43 UTC** snapshot (9,429
> stat rows), `INCOMPLETE` placeholders and PoE 1 Cluster Jewel rows are no
> longer imported, unique ranges are sign-correct, and the audit/compare scripts
> gate these cases. Current counts: **5,062** bases, **12,988** modifiers,
> **2,476** gems, **830** unique rows, **67/67** expected, **56** with local mods.
> See [POE2-DATA-AUDIT-2026-12-16.md](POE2-DATA-AUDIT-2026-12-16.md). The
> §4.5 table and the "source limitations" bullets above describe the 0.98.5
> baseline/history, not the current build.

> **2026-12-17 addendum (current).** Client export is now **1.0.0c**
> (build 27434897) with the **2026-12-17 02:46 UTC** trade cache (4,378 items,
> 9,447 stat entries). Sanguar Resin/Thread/Oil replace the three Crimson
> Reforging currency names; internal trade IDs stay `crimson-*` and poe.ninja
> still uses those IDs/old labels, so bulk cards resolve names/icons from GGG
> static data and the family fallback accepts Sanguar. Counts: **5,062** bases,
> **12,988** modifiers, **2,476** gems, **830** unique rows, **38,278** trade
> mappings, **67/67** expected. See
> [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md).

---

## Executive summary

There are four independent failures, not one:

1. **Volatile Wand: the wrong duplicate trade stat is chosen.** The cache has three
   identical `#% more Spell Damage` texts with different IDs — wand `586295982`, staff
   `2886964002`, focus `3217704906`. Both resolvers are text-first and order-dependent:
   `trade_stat_texts` is inserted in cache order and the engine picks `ORDER BY id LIMIT 1`
   (`2886964002`), while `stats.resolveMod` returns `candidates[0]` in the same cache order.
   The client deliberately ignores the matrix's chosen trade stat ID
   (`src/main/trade/client.js:3048-3050`), and the baseline database has **zero**
   `modifier_trade_stats` / `trade_stat_texts` rows anyway, so no PoB trade hash can win.
   Result: a wand query is sent as `explicit.stat_2886964002` (the staff stat), which returns
   `total: 0` — exactly the body in `%APPDATA%\Nyxih\Cache\last-query.json`.

2. **Aegis Aurora's mods are old/other-game wording, and unresolved rows fall through a
   widening ladder that drops property filters.** In the current 1.0 trade cache,
   "17% increased Elemental Damage with Attack Skills" has no exact match (the 1.0 text is
   "... with Attacks", Jaccard 0.625, below the 0.78 cutoff) and the non-"over 4 seconds"
   block-recovery text is absent, so the resolver fuzzy-matches it to
   `explicit.stat_1574714713` ("... over 4 seconds ...", Jaccard 0.786). The unique fallback
   then keeps only `attempt.mods` (lines 3745-3748), never the Evasion/Energy Shield/Block
   property specs, and drops numeric rows down to presence-only. With
   `[Recover ES, Glancing Blows] -> [Glancing Blows]`, all ticked property rows and the
   Recover row end up `applied=false`, which is exactly the reported "all ticked rows
   unapplied except Glancing Blows".

3. **The yellow note and "not applied" badges expose an internal stale-state bug.** The
   renderer marks a row `not applied` whenever `enabled && filter.applied === false`
   (`views/price.js:481-482`). `filter.applied` belongs to the *last result*; `toggleFilter`,
   `setMin`, and `markDirty` never clear or recompute it (`price-window.js:871-875`,
   `1033-1039`, `1108-1112`). A newly ticked row can therefore show "not applied" before
   Search, and old badges/chips stay visible while the user edits.

4. **The data build that produced the installed DB cannot reproduce the data it claims.**
   The DB is a manual/hybrid 1.0 candidate (1.0 game bases and 328 1.0 `GameMods`, GGG 1.0
   unique identity/definition tables) plus pre-1.0 PoB uniques, with no trade mappings, while
   the manifest says `gameDataVersion: 0.5.5.10`, `builtAt` two days earlier, and different
   counts. `data/poe2/pob` was absent at audit start; the committed build never populates the
   `ggg_*` tables, never imports 1.0 unique identity into `unique_items`, and silently accepts
   a missing trade cache.

There is also strong evidence that the reported Aegis Aurora mod set is **a corrupted PoE1
Aegis Aurora** (Champion Kite Shield + PoE1 corruption implicit Glancing Blows) or a
legacy-text item, not a genuine 1.0 PoE2 Aegis (Deified Crest Shield). Section 2.6 lays out
the evidence; the fix should detect the wrong game/profile rather than price an item from the
other game through the PoE2 market.

---

## 1. How a mod text becomes a trade stat ID, and why the wand gets 2886964002

### 1.1 The path

```
clipboard text
  -> src/main/trade/item-parser.js: parseItem()
      item.mods[] = { text, display, values, bounds, type, label, tier, affix, affixType }
  -> src/main/trade/client.js: priceCheck()
      engine.recognize(item)                  (src/main/data/matrix/engine.js)
        -> classify(mod.text)                 -> classification.tradeStat
        -> mod.matrix = { domain, origin, tradeStatId }
      layout lookup (unique only)             -> applyLayout() sets mod.statId
      for each mod
        -> if mod.statId: stats.byId.get(id)
        -> else: stats.resolveMod()           (src/main/trade/stats.js)
      groupFilters()                           -> filter rows + stat IDs
      groupSpecsFor()                          -> [{ id, min, max }]
      buildQuery()                             (src/main/trade/query.js)
  -> trade search request
```

Key locations:

- `item-parser.js:543-650` — mod extraction, advanced headers, implicit/first-mod handling.
- `client.js:2921-2937` — local matrix recognition.
- `client.js:3027-3073` — per-mod matrix metadata (`mod.matrix`).
- `client.js:3259-3275` — layout-provided `statId` path.
- `client.js:3276-3290` — `stats.resolveMod()` path.
- `stats.js:305-419` — text resolution.
- `client.js:1533-1649` — grouping into filter rows.
- `client.js:3464-3500` — spec generation.
- `query.js:78-117` — stats array in the trade body.

### 1.2 Every place duplicate texts are resolved

The PoE2 1.0 trade cache (`trade-stats-poe2.json`, 9,325 entries) contains three distinct
explicit IDs with the identical text `#% more Spell Damage`:

| Stat ID | Text | Cache / `trade_stat_texts` order |
| --- | --- | --- |
| `explicit.stat_2886964002` | `#% more Spell Damage` | first (new-DB `trade_stat_texts.id = 691`) |
| `explicit.stat_586295982` | `#% more Spell Damage` | second (`id = 726`) |
| `explicit.stat_3217704906` | `#% more Spell Damage` | third (`id = 875`) |

PoB 1.0 `ModItem.json` is the only local source that knows the context:

| PoB 1.0 mod | Affix / roll | `tradeHashes` | `weightKey` |
| --- | --- | --- | --- |
| `MoreSpellDamageOnWeapon3` | Scholar's, (27-31)% | `586295982` | `wand`, `default` |
| `MoreSpellDamageOnTwoHandWeapon3` | Scholar's, (44-50)% | `2886964002` | `staff`, `default` |
| `MoreSpellDamageOnFocus3` | Scholar's, (16-17)% | `3217704906` | `focus`, `default` |
| `MoreSpellDamageAndManaOnWeapon*` | hybrid + mana | `586295982` (+ mana hash) | `wand` |

The duplicate resolution is broken at four layers:

1. **Build, text backfill (`scripts/build-poe2-matrix-db.mjs:815-838`).** The final SQL joins
   every `modifier_texts.normalized` to `trade_stat_texts` and inserts the row with the
   smallest `trade_stat_texts.id`. Before the WIP guard this added the first ID
   (`2886964002`) to modifiers that already had a correct PoB hash (`586295982`). The
   baseline old DB has no mappings at all (see §4), so this layer is latent there.
2. **Build, canonical table shape (`build-poe2-matrix-db.mjs:407-425, 815-838`).**
   `trade_stat_texts` is populated in trade-cache iteration order, so "first official table
   entry wins" is really "first entry in today's cache wins".
3. **Matrix engine (`engine.js:328-336`).**
   ```js
   const canonical = db.prepare(`SELECT ... FROM trade_stat_texts
     WHERE normalized = ? AND stat_type = ? ORDER BY id LIMIT 1`).get(...);
   const tradeStat = canonical || pickTradeStat(chosen.statIds, chosen.code);
   ```
   Even when the chosen modifier has its own `modifier_trade_stats` rows, `canonical` wins.
   The engine also does not pass base tags or affix context in the baseline
   (`engine.js:807-813`), and `refineCandidate` (`engine.js:140-169`) only scores trade-type
   validity + source-file priority, so all wand/staff/focus PoB candidates tie.
4. **Client + text resolver (`client.js:3048-3050`, `stats.js:341-349`).**
   `client.js` stores `classification.tradeStatId` but explicitly does not inject it:
   "Trade stat IDs are resolved later by stats.resolveMod... Do not inject the matrix's
   canonical ID here." `stats.resolveMod` then builds `byText` in cache order
   (`stats.js:147-160`), loops `signVariants`, and for the first sign variant with candidates
   returns the first entry of the preferred type:
   ```js
   return finish({ ...candidates[0], confidence: 'exact' }); // stats.js:348
   ```
   Nothing in `resolveMod` consults PoB hashes, item base, affix name, or roll range.

The baseline old database is worse: it has **0** rows in `modifier_trade_stats` and **0** in
`trade_stat_texts`, and **no PoB 1.0 mods** (only 328 `GameMods` from 1.0 game data). The
engine's classification of `29% more Spell Damage` against the old DB is:

```json
{ "key": "GameMods:MoreSpellDamageOnWeapon1", "origin": "GameMods",
  "domain": "explicit_prefix", "tradeStat": null, "statIds": [] }
```

That `GameMods` row has `tradeHashes_json = '{}'`, so the trade-hash path cannot fire even in
principle. The only thing left is runtime `stats.resolveMod`, which returns
`explicit.stat_2886964002` in both the plain and the ranged (`29(27-31)%`) cases. The latter
also explains the `min: 27` in `last-query.json`: `groupMin` for a rare with parsed bounds
returns the band minimum (`client.js:1702-1705`).

There are **48** `(stat_type, normalized text)` keys in the PoE2 1.0 trade cache that map to
more than one distinct base stat ID, 30 of them in `explicit`. Other examples:
`#% increased Attack Speed per # Dexterity`, `# to Spirit`, `#% increased Critical Hit Chance`,
`# to all Attributes`, and plain keystones that also exist as option stats
(`Eldritch Battery` = `explicit.stat_2262736444` and
`explicit.stat_3831171903|9`). This is not a spell-damage special case.

### 1.3 Offline reproduction

Using the baseline client, baseline DB, and current trade cache (no network):

```
29% more Spell Damage                  -> explicit.stat_2886964002  (exact)
29(27-31)% more Spell Damage           -> explicit.stat_2886964002  (exact, bounds 27-31)
Gain 18% of Damage as Extra Fire Damage-> explicit.stat_3015669065
15% increased Critical Spell Damage Bonus -> explicit.stat_274716455
11% increased Mana Regeneration Rate   -> explicit.stat_789117908 (explicit in the full item)
17% increased Elemental Damage with Attack Skills -> null
17% increased Elemental Damage with Attacks       -> explicit.stat_387439868 (when typed explicit)
Recover Energy Shield equal to 2% of Armour when you Block -> fuzzy -> explicit.stat_1574714713
Recover Energy Shield equal to 2% of Armour over 4 seconds when you Block -> exact -> 1574714713
Glancing Blows                         -> explicit.stat_4266776872 (exact in a full item)
```

The full ran `priceCheck` preview gives `explicit.stat_2886964002` with
`min: 27`, `roll: 29`, `bounds: {27,31}`. A stubbed searcher with only that row enabled
reproduces the logged body exactly:

```json
{"query":{"status":{"option":"available"},"type":"Volatile Wand",
 "stats":[{"type":"and","filters":[{"id":"explicit.stat_2886964002","value":{"min":27}}]}]},
 "sort":{"price":"asc"}}
```

(`last-query.json` also has `total: 0`; no other mod filter is present. The full preview ticks
three rows by default — Spell Damage, Extra Fire, Critical Spell Damage Bonus — so the logged
single row means the user had unticked the other two, or an equivalent single-filter run.)

### 1.4 Making context/PoB trade hashes win

The successful order is:

1. **PoB trade hash first, validated against the live trade table.** A PoB mod's own
   `tradeHashes` entry (e.g. `ModItem:MoreSpellDamageOnWeapon3 -> 586295982`) is authoritative
   for its slot. Only use it if the ID still exists in the current trade cache
   (`stats.byId.has(id)`) and its text normalizes to the printed mod text; otherwise fall
   back.
2. **Candidate chosen with item context.** Match the modifier by base spawn tags
   (`wand` vs `staff` vs `focus`), and where available by advanced-header affix name/type and
   printed roll range. WIP `engine.js` adds base-tag weights (`+20` per matching tag); this is
   the right direction, but the score should also use the affix name/level/roll so a hybrid
   mod (`MoreSpellDamageAndManaOnWeapon*`) is not preferred over the pure mod merely because
   both carry `wand`. A safer implementation is to filter candidates to those whose
   `modifier_weight_tags` contain a base tag with positive weight, then score by affix,
   level and roll-range fit.
3. **Engine returns the chosen modifier's own stat, not a text-canonical one.** Prefer
   `chosen.statIds` whose `stat_text` normalizes to the mod text; only use canonical text when
   the key is unambiguous (exactly one distinct ID for `normalized + stat_type`) or when the
   chosen modifier has no trade IDs.
4. **Client uses the matrix ID** when it matches the current trade table and text (WIP does
   this), with `resolveMod` only as fallback.
5. **`resolveMod` becomes context-aware and ambiguity-safe.** Accept `{ tradeStatId, itemTags,
   affix, roll, game }`; prefer plain (non-`|option`) exact IDs for plain text; if a key still
   has multiple same-type candidates and no context, return an ambiguity marker / leave the
   row unmatched rather than returning `candidates[0]`.
6. **Build keeps hash and text sources distinct.** Do not add a canonical-text mapping to a
   modifier that already has trade-hash mappings. Store the mapping source/rank and an
   ambiguity list so audits can see how many keys are inherently ambiguous.

Tests are listed in §6.

---

## 2. Aegis Aurora path

### 2.1 What the item and local data actually contain

The prompt's mod set is:

- `17% increased Elemental Damage with Attack Skills`
- `Recover Energy Shield equal to 2% of Armour when you Block` (referred to as "Recover ES")
- `Glancing Blows`

Local facts:

- **1.0 PoE2 client** (`ggg_unique_identities` in the old DB, 517 rows):
  `Aegis Aurora`, `item_class: Shield`, visual `FourUniqueShieldStrInt11`.
  The 1.0 trade item index maps `Aegis Aurora` to base **`Deified Crest Shield`**.
  `Champion Kite Shield` does not exist in PoE2 1.0 base data.
- **Old DB**: Aegis is *not* in `unique_items` (only in `ggg_unique_identities`), has no
  `unique_mods`, no `unique_signatures`, and therefore no matrix `unique` metadata, no
  choice/presence flags, and no unique names in manual/identity search. `uniqueCandidates`
  returns none.
- **Trade cache**: current 1.0 (fetched `2026-12-14T13:17:43Z`). It has **no** entry for
  "increased Elemental Damage with Attack Skills"; the nearest is
  `explicit.stat_387439868` `#% increased Elemental Damage with Attacks`.
  It has **no** non-"over 4 seconds" recover stat; the only block-recovery ES stat is
  `explicit.stat_1574714713` `Recover Energy Shield equal to #% of Armour over 4 seconds when
  you Block`. `Glancing Blows` exists twice: plain `explicit.stat_4266776872` and the option
  form `explicit.stat_3831171903|22`.
- **PoB 1.0** (`ModItemExclusive.json`): has both recover variants as candidate unique mods:
  `EnergyShieldGainedOnBlockUniqueShieldStrInt4` / `UniqueEnergyShieldGainedOnBlockBasedOnArmour1`
  -> hash `3681057026` ("... when you Block"), and
  `UniqueRecoverEnergyShieldPercentOfArmourOnBlock1` -> hash `1574714713`
  ("... over 4 seconds ..."). Hash `3681057026` is **absent** from the current PoE2 trade
  cache. Across all PoB 1.0 mod files, 2,295 of 10,795 trade hashes are absent from the
  current 1.0 cache, so "use the PoB hash" must always be validated.
- **PoE1 comparison**: PoE1's Aegis Aurora is on `Champion Kite Shield` and its definition
  (`data/poe1/pob/Uniques/shield.json`) contains
  `(10-20)% increased Elemental Damage with Attack Skills` and
  `Recover Energy Shield equal to 2% of Armour when you Block` (plus armour/ES/resists/block).
  PoE1's trade cache maps those exactly to `explicit.stat_387439868` and
  `explicit.stat_3681057026`, and has `explicit.stat_4266776872` for `Glancing Blows`.
  `Glancing Blows` as a numberless corruption implicit is a documented PoE1 path
  (`docs/POE1-OVERLAY-AUDIT.md`); the exported 1.0 PoE2 data only contains
  `UniqueMutatedVaalGlancingBlows` for that text.

### 2.2 Why the two mods are unmatched / fuzzy

| Printed text | 1.0 trade cache candidate | Result | Why |
| --- | --- | --- | --- |
| `17% increased Elemental Damage with Attack Skills` | `#% increased Elemental Damage with Attacks` (`387439868`) | **unmatched** | wording changed (`Attack Skills` -> `Attacks`); token Jaccard 5/8 = **0.625**, below the 0.78 cutoff (`stats.js:406-418`). Under PoE1 cache it is an exact match. |
| `Recover Energy Shield equal to 2% of Armour when you Block` | `#% ... over 4 seconds when you Block` (`1574714713`) | **fuzzy** -> `1574714713` | 11 shared tokens / 14 union = **0.786**, just above the 0.78 cutoff. The two mechanics are not equivalent: instant recovery vs recovery over 4 seconds. PoB's exact hash for the instant version (`3681057026`) is missing from the current cache. |
| `Glancing Blows` | plain `4266776872` and option `3831171903\|22` | exact -> `4266776872` | plain entry is chosen first. `resolveMod` has no general "prefer non-option ID" rule, so this depends on cache order. |

Critical UI consequence: `groupFilters` only sets `group.fuzzy` when confidence is
`ocr-fuzzy` (`client.js:1608`). A normal `fuzzy` match from `resolveMod` is therefore rendered
with no fuzzy/approximate indicator at all and is auto-ticked like an exact match.
`filter.fuzzy` is passed through (`client.js:3529`) but is false for this row.

### 2.3 Why all ticked rows end up unapplied

`priceCheck` builds:

- `active` = grouped mod rows enabled by defaults;
- `specs` = ilvl/socket/heist specs + **all enabled property rows** + group specs
  (`client.js:3474-3500`);
- `filters` = property rows + grouped rows, with `enabled` flags (`client.js:3504-3556`).

For a unique with zero results, the automatic ladder at `client.js:3745-3765` runs
`uniqueRelaxationGroups(attempt.mods)`. It considers **only** `attempt.mods`, never the
property specs:

```js
const presence = groups.filter(isPresence);       // Glancing Blows (no roll/bounds)
const numeric  = groups.filter((g) => !isPresence(g)); // Recover ES (roll 2)
// Aegis: candidates = [[Recover, Glancing], [Glancing]]
```

The ladder then builds `altSpecs = groupSpecsFor(groups, { margin: 0.9, rangeMin: true })`.
Properties are not in `altSpecs`. If candidate 2 succeeds, the query contains only
`explicit.stat_4266776872`, so `appliedIds` contains only Glancing Blows.

Offline stubbed run of the baseline (item with Evasion 612, Energy Shield 178, Block 25,
legacy mods, `Corrupted`):

```
search 1 (layout fetch, name+type, no stats)              -> 0
search 2 (full: stats [1574714713, 4266776872] + equipment) -> 0
search 3 (candidate 1: stats [1574714713, 4266776872])   -> 0
search 4 (candidate 2: stats [4266776872])               -> total 7

result: total 7, uniqueStatsRelaxed true, appliedCount 1
relaxedFilters:
  Evasion Rating
  Energy Shield
  Block
  Recover Energy Shield equal to 2% of Armour when you Block
rows:
  Evasion Rating      enabled=true applied=false
  Energy Shield       enabled=true applied=false
  Block               enabled=true applied=false
  Recover ...         enabled=true applied=false
  Glancing Blows      enabled=true applied=true
```

That is the reported state: every ticked row except Glancing Blows is unapplied, and the
yellow note lists the four unapplied rows. Even if candidate 1 (presence + Recover) had
succeeded, the three property rows would still be unapplied, because property specs are
never part of any unique fallback candidate.

Two further silent-widening paths compound this:

- **Drop base**: `client.js:3767-3784` retries the current `appliedSpecs` with
  `withBase:false`, but does not update `appliedSpecs`, `uniqueStatsRelaxed`, or
  `relaxedFilters`. Listings can come from a different base while every row appears applied.
- **Complexity reduction**: `client.js:3663-3675` halves `specs` from the end even when
  `exactSelection=true`; this drops mod rows before property rows and sets
  `filter.applied=false` for them (`reduced` chip/note). For multi-mod uniques this can drop
  the price-defining mods while keeping lower-value properties.

`uniqueRelaxationGroups` also computes `isPresence` from the absence of roll/bounds, but
`filter.presence` comes only from `mod.unscalable` (`client.js:3278`, `group.presence` at
`client.js:1607`). Thus Glancing Blows is treated as presence inside the fallback but is not
flagged as a presence row in the result/UI. This inconsistency matters for any future
fallback/UI logic and for choice/presence tests.

### 2.4 What happens when the user presses Search

`searchNow()` calls `runCheck({ exactSelection: true })` (`price-window.js:1017-1019`).
In `priceCheck`, every automatic fallback is guarded by `!exactSelection`:

- map bonuses / map rolls: `3711`, `3727`;
- unique fallback ladder: `3745`;
- name-only without-base retry: `3768`;
- unique error retry: `3691` ("else if (exactSelection) throw error").

The initial `runSearch(item, appliedSpecs, ...)` still runs, with **all** `specs` (including
properties) and the selected values. Therefore:

- On a successful exact search, every ticked row gets `applied=true`, `relaxedFilters` is
  empty, and no note/badges should remain. If the wrong stat IDs are still in the query
  (e.g., Recover fuzzy-mapped to 1574714713, or 17% unmatched), Search can return **0** while
  looking fully applied; the user then sees "0 buyable now" rather than a relaxed result.
- Offline stub for legacy Aegis with `exactSelection:true`: request body contains
  `stats: [source: 1574714713, 4266776872]` plus `equipment_filters` ev/es/block; result has
  `appliedCount: 5`, `uniqueStatsRelaxed: false`, `relaxedFilters: []`, `unmatched:
  ["17% increased Elemental Damage with Attack Skills"]`, `total: 0`. So the internal flags
  are now consistent, but the query is still wrong/partial.
- `getUniqueLayout()` still runs for non-preview unique checks before resolution, even with
  `exactSelection:true` (`client.js:2970-2972`). That is an extra search+fetch and needs a
  live league/rate budget; it can also succeed and fix stat IDs if the item text matches the
  listing. If it fails, resolution falls back to the fuzzy/unmatched text path.
- If the exact search throws a non-complexity error, `runCheck` catches it and keeps the
  previous `trade` object (with its old `applied` flags), setting `tradeError`; the UI does
  not clear the old badges/note.
- If the user instead presses Search while the initial automatic check is in flight,
  `searchNow` is silently ignored: `runCheck` returns immediately when
  `checkInFlight && !force` (`price-window.js:898`), and `searchNow` passes no `force`
  (`1017-1019`). The initial Aegis check can issue a layout request, a full query, and one or
  more fallback queries, so this window is not negligible. The user's explicit Search must
  be pressed again after the automatic result lands.

`widen()` (`price-window.js:1021-1025`) is not a fallback for this item: `widenSteps`
returns a single step for a unique with no bounds (`client.js:1716-1733`), so `canWiden`
is false and the Widen button (`price-window.js:271-272`) never appears. The automatic
unique ladder is currently the only way to widen a no-range unique like Aegis.

### 2.5 Layout lookup and missing 1.0 unique data

For a non-preview unique, `getUniqueLayout` (`unique-layouts.js:154-189`) searches by
`name` + `type`, fetches up to 10 listings, picks an identified listing with matching name
and base, and builds a layout from `explicitMods`/`implicitMods` hashes and descriptions.
`applyLayout` (`unique-layouts.js:191-239`) matches each parsed mod to a layout mod by
`templateOf(text)` (numbers -> `#`, lowercase, whitespace collapsed) and copies `statId`,
`type`, `parts`, `bounds`.

Consequences for Aegis:

- The layout is the only reliable source for 1.0-only stat IDs that are missing from PoB
  or the local DB. If the live listing has the exact same mod text as the clipboard, layout
  `statId` wins at `client.js:3259-3275` and the fuzzy/unmatched resolution never runs.
- If the item text is legacy/PoE1 wording (`Attack Skills`, instant recover), its templates
  do not equal the 1.0 listing templates (`Attacks`, over 4 seconds), so only `Glancing
  Blows` matches; the other two fall through to fuzzy/unmatched. That reproduces the exact
  observed split: Glancing applied, everything else relaxed.
- `applyLayout` intentionally never replaces the parsed mod list; layout-only extra mods are
  not added. That protects the item text but means an incomplete/mismatched layout cannot
  fix wording differences by itself.
- No `unique-layouts-poe2.json` exists in the audited cache at audit start, so every Aegis
  check pays for the layout lookup. The layout cache has a 7-day TTL and is keyed by
  game|league|name|base|variant (`unique-layouts.js:73-77`).

The 1.0 client has **no unique -> base or unique -> mod-layout relation** (already documented
in `docs/poe2-data-audit-1.0.md:83-155`). PoB 1.0 also has no `Uniques/` export:
`.tools/poe2-pob-1.0/export_report.json` lists `Uniques` under `not_game_data`, and the
directory has no `Uniques/`. The pre-1.0 PoB `Uniques/` directory is partial (many class files
are 2 bytes) and does not contain Aegis or the other 1.0 new uniques. The old DB therefore
has **0/67** expected 1.0 uniques with modifier rows.

Expected-list reality check (from the 1.0 client and trade cache):

- `expected/1.0-uniques.json`: 67 names.
- Present in GGG 1.0 `uniques.json`/`ggg_unique_identities`: **60/67**.
- Present in the 1.0 trade item index: **54/67** (a subset of the 60).
- Missing from both: `Ancestral Commander`, `Blue Tongue`, `Conqueror's Demand`,
  `Ervig's Ruin`, `Hand of the Lords`, `Reach of Night`, `The River`.
- GGG-only names (no trade base in the current item index): `Echo of Kalandra`,
  `Gatecrasher`, `Graveturn Bell`, `Requiem`, `Silver Wolves Heirloom`, `Zalatl's Ire`.

So the manifest's "expected 1.0 uniques 0/67" is a **layout/mod coverage** metric (it counts
only uniques with `unique_mods`), not an identity metric. It hides the fact that 60 names are
known and that Aegis is one of them.

### 2.6 PoE1 vs PoE2: the most likely explanation for this exact Aegis item

The three printed lines are an exact match for a **corrupted PoE1 Aegis Aurora**:

- PoE1 base: `Champion Kite Shield`; PoE1 Aegis mods include
  `(10-20)% increased Elemental Damage with Attack Skills` and
  `Recover Energy Shield equal to 2% of Armour when you Block`.
- `Glancing Blows` is a known PoE1 corruption implicit (numberless, in its own implicit
  block), which is exactly the solo row that survived the fallback.
- PoE1 trade cache resolves all three exactly: `387439868`, `3681057026`, `4266776872`.
- In PoE2 1.0, Aegis is on `Deified Crest Shield`; `Champion Kite Shield` is not a PoE2 base;
  the 1.0 trade cache uses `... with Attacks` and only the "over 4 seconds" recover variant.

If the copied base line is `Champion Kite Shield`, the app is pricing a PoE1 item while the
profile is PoE2. The current pipeline never checks this; it searches `Aegis Aurora` +
`Champion Kite Shield` in the PoE2 market, gets no match, silently drops base/mods, and
"widens" to Glancing Blows.

If the copied base line is `Deified Crest Shield`, the item is a 1.0-shaped Aegis with
legacy-style text (or a 1.0 item whose current trade listing wording differs from the
clipboard). In that case the layout lookup may rescue the stat IDs only if the text matches
the live listing; otherwise the wording gaps above apply.

Concrete fix direction: detect the item's game from base + unique name + mod templates
(already directionally implemented in WIP `src/main/trade/item-game.js`) and either switch
profiles before selecting the league/market or show an explicit "this looks like a PoE1 item
— switch profile" message. Do not auto-relax across games. For a Deified-base item, use the
live listing layout as the authority, and do not fuzzy-map the non-"over 4 seconds" text to
the 4-second stat.

---

## 3. The "not applied" UI, yellow note, and selection state

### 3.1 Current rendering

All of this is in the baseline `src/renderer/js/views/price.js` and
`src/renderer/js/price-window.js`.

- Per-row badge:
  ```js
  // views/price.js:481-482
  enabled && filter.applied === false
    ? '<span class="stat-tier stat-tier-warn" ...>not applied</span>'
  ```
  `enabled` is computed from pending `ctx.enabledIds` while the selection is dirty
  (`views/price.js:314-316`), but `filter.applied` is from the last search result. The two
  live in different time frames.
- Yellow note:
  ```js
  // views/price.js:594-599
  const relaxNote = relaxedNames.length
    ? `<p class="relax-note" role="note">This check was widened: <strong>...</strong>
       were not applied. Your ticks are unchanged — untick any of them to keep the search narrow.</p>`
  ```
  The note is inserted at `views/price.js:614`; CSS is `.relax-note`
  (`views.css:1509-1518`, amber border/text).
- Top chips: `rolls relaxed`, `bonuses relaxed`, `reduced`, and `stats relaxed`
  (`views/price.js:579-591`); the `stats relaxed` chip is also amber (`chip-warn`).
- `filter.applied` is assigned only after a search (`client.js:3814-3815`), from
  `appliedIds = new Set(appliedSpecs.map(spec => spec.id))` (`client.js:3806`).
  `relaxedFilters` is computed by `filterRelaxationInfo` (`client.js:1816-1835`) from
  `filters` whose `enabled` is true and whose id is not in `appliedIds`.

### 3.2 Newly ticked rows before Search

`toggleFilter` only updates `ctx.enabledIds` and calls `markDirty` (`price-window.js:1033-1039`).
`markDirty` (`871-875`) sets `ctx.dirty = true`, clears `ctx.busy`, and redraws. It does not
clear `filter.applied`, `uniqueStatsRelaxed`, `relaxedFilters`, or the current `trade`.
Therefore:

- Ticking a previously off row whose last result had `applied=false` (e.g., a rare's
  Mana Regeneration Rate row, or an Aegis property/Recover row) immediately renders
  **"not applied"**, even though the row is now pending and has not been searched yet.
- Ticking then unticking a row keeps the old `applied` state; the badge can flicker based on
  the previous search, not on the pending selection.
- Editing a value (`setMin`/`setMax`, `price-window.js:1108-1134`) keeps the old note and
  badges visible until the next search; the displayed pending value and the previous
  `filter.applied` state are inconsistent.
- The top "Search •" dirty button (`views/price.js:194-200`) is the only indication that the
  pending selection differs from the last result.

After a result, `runCheck` overwrites `ctx.enabledIds` with
`result.filters.filter(f => f.enabled).map(f => f.id)` (`price-window.js:955-962`), using the
*request's* enabled flags. If the user ticked/unticked rows while that search was in flight,
the response resets their edits. For unique results, it also merges band floors into
`ctx.mins` (`963-983`), potentially overwriting a pending user value.

### 3.3 Search, races, and stale values

- **Search during auto-check**: `searchNow` (`price-window.js:1017-1019`) calls `runCheck`
  without `force`; `runCheck` returns immediately if `checkInFlight` (`898`). The click is
  silently lost. `priceCheck(..., immediate:true)` from `onPriceBegin` uses `force:true`
  (`1011`, `1295`), but Search does not.
- **Search after auto-check**: `exactSelection:true` avoids unique/map fallbacks, but the
  layout lookup still runs before the main search. The exact query applies all selected
  specs; if the user's selection includes a wrong/fuzzy stat it can still return 0.
- **Stale `filter.applied` on errors**: if an exact search throws, `runCheck` keeps the
  previous `trade` object (`price-window.js:940-951`); its old `applied` flags and chips
  remain while `tradeError` is shown.
- **Values vs query**: fallback specs use `groupSpecsFor(groups, { margin: 0.9, rangeMin: true })`
  (`client.js:3747`), while `usedMins` is built from the original `specs`
  (`client.js:3787`) and assigned back to `filter.min` (`3816`). A widened search can
  therefore display the pre-widening minimum while the query used the band floor. For
  Aegis the relevant rows have no bounds, so this is not the current trigger, but it is a
  general "values not applied" bug.
- **`withoutBase` fallback** changes the query without updating applied/relaxed state
  (`client.js:3767-3784`); the user is not told the base was dropped.
- **Complexity reduction** runs even when `exactSelection=true` and drops rows from the end
  (`client.js:3663-3675`); because specs order is property rows then group rows, it tends to
  drop the price-defining mods first.
- **Manual widen unavailable**: as noted in §2.4, `widenSteps` yields one step for a
  bounds-less unique, so `canWiden` is false and the Widen button never appears. Removing
  automatic fallback without adding a unique-specific widen path would leave no way to
  broaden the search.

### 3.4 Replacing, not merely hiding, the warnings

Removing the note and per-row badges is reasonable UX, but only if the ticked rows and
values always equal the query that was sent. Otherwise the UI silently lies about the
filters. Two workable designs:

1. **Recommended: ticks are the query, always.**
   - On any automatic fallback, return `appliedIds` (and applied mins/maxs) and have the
     renderer set `ctx.enabledIds`/`ctx.mins` to exactly what ran. The user sees what was
     searched; there are no "not applied" rows to warn about.
   - On the user's explicit Search (`exactSelection:true`), never fall back or drop rows.
     Apply every ticked row/value exactly. If the result is 0, show a neutral "0 listings for
     these filters" state with an explicit **Widen** action that runs the unique ladder
     deliberately (and make that action available for bounds-less uniques too).
   - Remove the amber note and per-row badge; optionally replace the `stats relaxed` chip
     with neutral, compact status (or keep it only when the user explicitly widens).
   - Clear result-derived warning state as soon as the selection becomes dirty; never compute
     `applied` against pending ticks.
2. **No automatic fallback at all.** Initial check runs the selected defaults exactly; a
   zero result offers one explicit Widen/Search wider action. This is simpler and most
   predictable, and it avoids spending multiple rate-limited requests before the user has
   asked for them.

In either design, `uniqueRelaxationGroups` should preserve property specs in the candidate
set (see §5) so a deliberate widen does not discard the shield's Evasion/ES/Block identity.
The existing `test/price-relax.test.mjs:26-90` currently asserts the note and badge; it
should be replaced, not merely inverted, with tests for "ticks == applied query" and
"Search uses selected values".

---

## 4. Data build and 1.0 refresh audit

### 4.1 Sources present at audit start

| Path | State |
| --- | --- |
| `data/poe2/db/nyxih-poe2.sqlite` | installed production DB (audited via backup `.tools/poe2-db-0.5.5-backup-*.sqlite`) |
| `data/poe2/db/build-manifest.json` | manifest for old DB (backed up) |
| `data/poe2/game/` | gitignored; at audit start `meta.json` said `0.5.5.10` (repo export) |
| `data/poe2/pob/` | **absent** at audit start (not tracked; no `Uniques/`) |
| `data/poe2/expected/1.0-uniques.json` | 67 expected 1.0 names |
| `.tools/poe2-data-1.0/` | 1.0 client export (build 27308842): 5,921 base rows, 18,605 mods, 30,148 stats, 517 uniques |
| `.tools/poe2-data-27312575/` | 1.0 client re-export (build 27312575): 18,697 mods, `unique_details.json` |
| `.tools/poe2-pob-1.0/` | PoB 1.0 `Mod*.json` + Bases; **no `Uniques/`**; minified copies present |
| `.tools/poe2-pob-pre-1.0/` | PoB pre-1.0, including `Uniques/` (many empty class files) |
| `.tools/poe2-db-candidate-27312575/` | candidate built from 1.0 game + PoB pre-1.0; trade mappings present; not swapped |
| AppData `Cache/trade-stats-poe2.json` | current 1.0 trade stats, fetched 2026-12-14T13:17:43Z (9,325 entries) |

`README.md:32-50` documents `data/poe2/pob` as present and describes `POE2_GAME_DATA_DIR`; at
audit start the directory did not exist, so a clean build from the checked-in tree fails
before generating a DB (the build also has no early "missing PoB" error; it throws on
`data/poe2/pob/meta.json`).

### 4.2 Old DB vs manifest vs source reality

Old DB (backup):

| Fact | Value |
| --- | --- |
| `dataset_meta.built_at` | `2026-12-11T11:02:25Z` |
| `data_era` | `pre-1.0` |
| item_bases / modifiers / unique_items | 5,168 / 13,878 / 756 (785 before 29 placeholder removals) |
| unique_items with any `unique_mods` | 434 |
| trade-derived bases (`properties_json` has `tradeGroup`) | 760 |
| `modifier_trade_stats` / `trade_stat_texts` | **0 / 0** |
| `GameMods` modifiers | 328 (1.0 game text, including `MoreSpellDamageOnWeapon1`, absent from 0.5.5.10) |
| `ggg_unique_identities` / `ggg_unique_mod_definitions` | 517 / 11,691 (provenance: 1.0 build 27308842) |

Manifest backup:

| Field | Manifest | DB reality |
| --- | --- | --- |
| `builtAt` | 2026-12-10T18:13:34Z | DB built 2026-12-11T11:02:25Z |
| `gameDataVersion` | `0.5.5.10` | DB contains 1.0 bases and 1.0 `GameMods` |
| `counts.uniques` | 756 | 756 actual, DB meta says 785 |
| `counts.tradeItems` | 679 | actual trade-derived bases 760, DB meta 760 |
| `dataEra` | `pre-1.0` | matches, but only because layout coverage is 0/67 |
| `databaseSha256` | matches DB | only consistency check that holds |

The DB content is a hybrid candidate artifact: 1.0 game bases/mods + 1.0 GGG unique
identity/definitions + pre-1.0 PoB unique layouts + no trade mappings. The committed build
script cannot produce it: `scripts/build-poe2-matrix-db.mjs` never inserts into
`ggg_unique_identities` / `ggg_unique_mod_definitions` (only `schema.sql` defines them), and
it only reads `Uniques/` from `data/poe2/pob`. The 1.0 candidate import was done by an
uncommitted/manual path; the 29 placeholder cleanup happened afterwards, leaving the manifest
and `counts` partially stale.

### 4.3 What unique-definition data is missing

- **Unique -> base**: absent from the GGG client; trade item cache supplies it for 54/67
  expected names (including Aegis -> Deified Crest Shield); 6 GGG-only names have no trade
  base; 7 names are in neither source.
- **Unique -> modifier layout**: absent from the client and absent from PoB 1.0. PoB 1.0's
  `Uniques` are explicitly not exported; pre-1.0 PoB Uniques lack 1.0 names.
- **Unique mod definitions/ranges**: present in the client (11,691 unassigned unique mod
  rows) and in PoB 1.0 (`ModItemExclusive`), but there is no assignment to item names.
  Aegis's likely mods exist as definitions, including both block-recovery variants, but
  nothing says which belongs to Aegis.
- **Aegis live layout**: only a trade listing can tell whether 1.0 Aegis uses the instant
  (`3681057026`) or over-4-seconds (`1574714713`) recovery and whether its listing text is
  "Attacks" or "Attack Skills". That is why the layout lookup matters and why a live
  listing's hashes must outrank local text matching.

### 4.4 What breaks if only bases/mods are updated

Updating `base_items.json`/`mods.json` (and rebuilding) without unique identity/layout data
fixes some stat text coverage but leaves:

- `unique_items` without the 1.0 uniques (old DB) or with identity-only rows (new DB):
  no `matrixRecognition.unique`, no unique signatures, no `choice`/`alwaysFixed`/`variable`
  metadata. Unique fallback cannot tell random choice rolls from fixed rolls.
- `manualUnique`/manual search and `unidentifiedUniqueCandidates` cannot list/resolve 1.0
  uniques; unidentified uniques fall back to base-only questions.
- `expectedUniques` remains 0/67, `dataEra` remains `pre-1.0`, so anything gated on 1.0 data
  stays gated.
- Base import order still drops GGG's authoritative fields for names that PoB already
  supplied: `insertBaseRow` returns early on an existing name (`build-poe2-matrix-db.mjs:198-199`),
  and PoB bases are inserted before the GGG game bases (`241-244` before `325-405`).
  This can leave stale tags/implicits/requirements that are also used for candidate
  disambiguation and `importantBase`.
- If only POB mods are updated and the trade cache is unavailable, mappings stay empty
  (`modifier_trade_stats` 0), so duplicate text resolution falls back to cache order.
- If only the runtime trade cache is updated without rebuilding the DB, `trade_stat_texts`
  and `modifier_trade_stats` can be stale relative to the cache; a runtime cache-order change
  can silently change which ID is chosen.

### 4.5 Concrete build defects found

| # | Defect | Evidence / location | Impact |
| --- | --- | --- | --- |
| 1 | `.min.json` PoB files are ingested as separate mods | `build-poe2-matrix-db.mjs:427-433` (`^Mod.*\.json$`) only excludes exact `ModScalability`, `ModRunes`, `ModCache`; `.min` variants slip through. Rebuilt WIP DB: 35,009 mods, 22,503 with `.min` origins (`ModScalability.min` 12,307, `ModItemExclusive.min` 6,427, `ModItem.min` 2,672, ...), 3,478 duplicate normalized texts. | DB bloat; duplicate candidates; `ModScalability.min` metadata pollutes `modifier_texts`/classification. |
| 2 | Trade cache failure is silent | `build-poe2-matrix-db.mjs:407-425` wraps the whole trade-stats load in `try/catch` with no warning/fail; a build at 11:02 without the cache produced 0 mappings. | DB can pass integrity/count checks while `modifier_trade_stats = 0`; engine trade IDs null; runtime text order decides. |
| 3 | 1.0 uniqueness coverage is impossible by construction | `build-poe2-matrix-db.mjs:852-885`: `knownUniques` requires `unique_mods`; `DATA_ERA` is `1.0` only if all expected names have mod rows; PoB 1.0 has no `Uniques/`. | `dataEra` stays `pre-1.0`; the 1.0 validation can never pass; identity (60/67) is ignored. |
| 4 | GGG 1.0 identity/definitions not populated by committed build | Old DB has 517/11,691 rows; HEAD build script has no inserts; new WIP build has 0/0. | The most authoritative unique identity data is dead weight; `unique_items` comes from PoB + trade cache flags. |
| 5 | 1.0 PoB has no unique layouts, but build still treats PoB Uniques as required | `walkUnique(path.join(ROOT, 'Uniques'))` (`build-poe2-matrix-db.mjs:793`); `.tools/poe2-pob-1.0` has no `Uniques/`. | Merging pre-1.0 Uniques into a 1.0 PoB root makes a hybrid DB; using raw 1.0 PoB would throw. |
| 6 | `gameDataVersion` metadata mismatch | Build reads `GAME_META.gameVersion` (`build-poe2-matrix-db.mjs:16-22, 907`); `.tools/poe2-data-1.0/meta.json` has `version`, not `gameVersion`; `.tools/poe2-data-27312575` has no `meta.json`. | Documented 1.0 export path yields `gameDataVersion: null` unless a hand-written `data/poe2/game/meta.json` is supplied. |
| 7 | Pull scripts are unpinned/overwrite/stale | `pull-poe2-data.mjs:8-18` pulls master and includes `.min.json`; `pull-poe2-game-data.mjs:4-27` always writes `data/poe2/game` (ignores `POE2_GAME_DATA_DIR`), omits `unique_details.json`, and writes repo `0.5.5.10`; `npm run data:poe2` runs it before build. | Following the README 1.0 checklist can overwrite 1.0 inputs with 0.5.5.10; builds are not reproducible. |
| 8 | Manifest/DB metadata drift is not checked | `audit-poe2-matrix.mjs` checks hash, integrity, missing classes/bases/text, and expected only when `dataEra === '1.0'`; it does not compare counts, builtAt, gameDataVersion, unique identity coverage, or `tradeMappings > 0`. | Old build passes audit despite 0 trade mappings and 0/67 layout coverage; manifest count/builtAt errors survive. |
| 9 | `POE2_DATA_ERA` override can assert 1.0 | `build-poe2-matrix-db.mjs:24, 128, 871-873`; guard only if expected file is non-empty. | Manual env var can mislabel a hybrid DB unless tests cover it. |

### 4.6 Rebuilding to 1.0 safely

Minimum required inputs for a coherent 1.0 pricing DB:

1. 1.0 game data from the installed client/CDN (`export-poe2-game-data.ps1` into a versioned
   directory with `base_items.json`, `item_classes.json`, `mods.json`, `stats.json`,
   `uniques.json`, `unique_details.json`, `version.txt`, and a `meta.json` carrying
   `gameVersion`). `.tools/poe2-data-27312575` is the newest snapshot.
2. 1.0 PoB `Mod*.json`/`Bases/` (non-min only), or an explicit decision to use game-data
   modifiers only; do not mix pre-1.0 `Uniques/` into the 1.0 root without labelling it.
3. A pinned trade-stats snapshot for the build (not the user's live cache), so
   `trade_stat_texts`/`modifier_trade_stats` are deterministic.
4. 1.0 unique identity (60/67 names + bases) and a separate layout coverage report. Without
   an authoritative 1.0 layout source, mark layouts as pending and use lazy listing-layout
   observation for pricing instead of claiming 1.0 unique completeness.

Build changes required before running that:

- exclude `*.min.json` from all PoB mod/base/unique discovery;
- populate or remove the `ggg_unique_identities`/`ggg_unique_mod_definitions` tables from the
  committed build;
- insert GGG base rows before PoB/synthetic rows (GGG wins on conflicts);
- import unique identity from GGG client data and map bases from the trade item index/visual
  identity; do not require `unique_mods` to count identity coverage;
- fail the build when PoB has trade hashes but the trade cache/mapping table is empty;
- separate `identityCoverage` from `layoutCoverage` in the manifest and audits;
- support `meta.version` / `version.txt` and record the actual game data directory/hash;
- make the expected list and `dataEra` rules agree with the 60 names actually present in
  1.0 client data (and record the 7 names missing from both sources).

Until layouts exist, a 1.0 DB can still price by unique name + base (the trade query does not
need local layouts), while local stat filters are supplied by the current trade table and the
live listing layout. That is a much safer "1.0 partial" state than silently mixing pre-1.0
unique rows and calling the DB pre-1.0 while using 1.0 game data.

### 4.7 Concurrent rebuild observation (not baseline)

While this audit was running (20:24–20:32 Europe/Budapest), another process:

- recreated `data/poe2/pob/` by merging `.tools/poe2-pob-1.0` (Mods/Bases) with
  `.tools/poe2-pob-pre-1.0/Uniques`, leaving `pob/meta.json` at the pre-1.0 commit;
- replaced `data/poe2/game/` with 1.0 data (`gameVersion: 1.0.0`);
- modified `engine.js`, `stats.js`, `client.js`, `ipc.js`, `main.js`, `price-window.js`,
  `views/price.js`, `build-poe2-matrix-db.mjs`, and added `src/main/trade/item-game.js`;
- rebuilt `data/poe2/db/nyxih-poe2.sqlite` (observed copy: 5,067 bases, 2,541 gems, 35,009
  mods, 858 uniques, 71,825 trade mapping rows, 9,325 `trade_stat_texts`, Aegis identity on
  Deified Crest Shield with **0** `unique_mods`, `dataEra: pre-1.0`, expected 0/67;
  manifest `counts.mods = 35,009`; 22,503 modifiers from `.min` origins; Duplicate
  normalized texts = 3,478).

This is a hybrid 1.0/legacy build, and the `.min` ingestion makes the modifier count
materially wrong. The build-script fixes in §4.5/§5 should be applied before treating that
database as a 1.0 base. Fixes observed in the WIP snapshot are noted in Appendix A.

---

## 5. Prioritized fix list

### P0 — data correctness (pickup items yield wrong/zero results)

1. **Context-aware trade-stat selection (Volatile Wand and all duplicate texts).**
   - `scripts/build-poe2-matrix-db.mjs`: exclude `.min.json`/`.min` mod files; never add a
     canonical-text mapping to a modifier that has its own trade hashes; store mapping source
     and an ambiguity table for normalized keys with multiple IDs.
   - `src/main/data/matrix/engine.js`: pass base tags + item class into `classify`; filter/score
     candidates by positive base spawn weights, then by affix name/type, level, and roll range;
     return the chosen modifier's own trade stat (matching normalized text) before any
     canonical text fallback. Canonical fallback only for unambiguous keys or when no statIds
     exist.
   - `src/main/trade/client.js`: use `mod.matrix.tradeStatId` when it exists in `stats.byId`
     and its normalized text matches the printed mod (WIP direction); do not insert the
     matrix's canonical/text-only ID blindly.
   - `src/main/trade/stats.js`: accept context in `resolveMod` (tradeStatId, base tags, affix,
     roll, game); prefer non-option plain stat IDs; when a normalized key is ambiguous and no
     context exists, return an explicit ambiguity / null rather than `candidates[0]`; scope
     wording aliases to the game (`Attack Skills` <-> `Attacks` for PoE2), not unconditional.
   - Tests: wand 29% -> `586295982`, staff 44-50% -> `2886964002`, focus -> `3217704906`,
     hybrid mana+spell damage, all 48 duplicate cache keys at least smoke-tested, cache-order
     shuffle test, option-stat preference test, missing-PoB-hash fallback test.

2. **Aegis / legacy wording / cross-game handling.**
   - Detect item game from base/unique identity/mod templates (`item-game.js` direction) and
     switch profile or show an explicit message before quoting the other game's market.
     Test PoE1 Aegis on Champion Kite Shield in a PoE2 profile, PoE2 Aegis on Deified Crest
     Shield, Volatile Wand, and ambiguous shared-base cases.
   - Treat "Attack Skills" and "Attacks" as the same PoE2 stat only where verified; do not
     alias "when you Block" to "over 4 seconds". If an instant-recover stat is genuinely
     absent from the current trade table, surface it as not filterable (or query only a
     verified live hash) instead of fuzzy-matching to a different mechanic.
   - For non-preview unique checks, make the live layout authoritative: match layouts using
     normalized text + known aliases + roll values, use listing `hash` stat IDs when present
     in `stats.byId`, and cache the result. Add a recorded Aegis layout fixture/test for both
     wording variants and for a failed/no-identified-listing response.
   - Propagate non-exact confidence out of `groupFilters` (`confidence !== 'exact'` ->
     approximate indicator) and do not auto-apply a fuzzy match silently as exact.
   - Parser hardening for corrupted and no-advanced-header items (see §7).

3. **Build reproducibility and 1.0 data gates.**
   - Exclude `.min` files everywhere; add duplicate-origin/normalized-text assertions.
   - Require a build trade-stats snapshot; fail or loudly warn when trade mappings are empty
     while PoB trade hashes exist; make runtime cache only a fallback.
   - Populate GGG 1.0 unique identity + definitions, map bases via trade item index/visual
     identity, separate identity coverage from layout coverage, and reconcile the 67 expected
     names with the 60 client identities and 7 absent names.
   - Insert GGG game bases before PoB/synthetic rows; support `meta.version`/`version.txt`;
     make `pull-poe2-game-data.mjs` honor an output/env var and fetch `unique_details.json`;
     pin/record source commits.
   - Extend `audit-poe2-matrix.mjs`: trade mapping coverage, identity vs layout coverage,
     manifest/DB counts, builtAt/gameDataVersion/source, `.min` origins, ggg-table population.

### P1 — fallback and selection semantics

4. **Preserve properties in unique fallback and make ticks/values truthful.**
   - Change `uniqueRelaxationGroups` and its caller to include base/property specs and to
     build an explicit ladder that preserves properties while relaxing mods, e.g.:
     1. all mods + properties;
     2. presence/stable mods + properties;
     3. presence mods + properties;
     4. all mods without properties;
     5. presence mods without properties;
     6. name/base only.
     Keep corruption presence rows; cap automatic searches (e.g. 3) and respect rate budget.
   - Do not mark rows `applied=false` while leaving them ticked unless the UI syncs the
     selection. Preferred: return `appliedIds`/applied mins and set `ctx.enabledIds`/`ctx.mins`
     from them, so ticked rows always match the query.
   - On `exactSelection`, never fall back or drop rows; if zero results, show a neutral
     zero-result state and an explicit Widen action. Add a unique widen step for bounds-less
     uniques (`widenSteps` currently returns only one step).
   - Update `filter.min`/`max` from `appliedSpecs`, not from the original `specs`; apply
     `withoutBase` with explicit state (or remove it from automatic fallback).
   - Complexity reduction should prune optional/low-priority filters (or property rows) before
     price-defining mods, and must report exactly what was dropped.
   - Tests: Aegis with properties (legacy and 1.0 wording) under candidate 1 success, candidate
     2 success, no results, and exact Search; assert property rows stay applied and ticked
     values equal sent values; assert no amber note/badges.

5. **UI state and races.**
   - Remove the amber relax note and per-row "not applied" badges; remove/neutralize the amber
     `stats relaxed` chip (or show it only after an explicit user Widen).
   - Clear old `applied`/`relaxed` state when edits make the result dirty; render rows from
     pending state without stale badges.
   - Make `searchNow` force or queue (`force:true`/pending flag) so Search is never dropped
     while the initial auto-check is running; do not overwrite `ctx.enabledIds`/`ctx.mins` from
     a stale response if the user has pending edits.
   - Propagate `fuzzy` to filter rows and render a neutral approximate-match indication (or
     avoid auto-applying fuzzy rows); currently only `ocr-fuzzy` sets the flag.
   - Replace `test/price-relax.test.mjs` expectations with applied-semantics tests (no
     `relax-note`, no `not applied`, ticks match applied IDs/values).

### P2 — coverage and diagnostics

6. **1.0 unique roadmap.** Keep identity/base coverage separate from layout coverage; add a
   targeted, rate-limited layout observation pass (or live-listing lazy layouts) for the
   missing 1.0 unique names; label legacy/community-sourced layouts. Reconcile the 7 expected
   names absent from both current sources before using 67/67 as a release gate.
7. **Docs and tests aligned with behavior.** Update `docs/matrix-database.md` (claims
   `trade_stat_texts` canonical "first official ID wins" and modifier->trade mapping),
   `docs/game-data.md` (current migration status says PoE2 is gated), `README.md` (1.0
   checklist, actual bootstrap), and add a fixture-based audit command that runs the offline
   experiments in §8 without network.

### P3 — hardening

8. Validate any stat ID from a layout or PoB hash against the current trade table before
   quoting; version/invalidate layouts and trade-stat caches on 1.0 hotfixes; add telemetry
   for unmatched/fuzzy mods (counts only, no item text) and trade-search zero-result rates by
   stat ID; add tests for `POE2_DATA_ERA` and manifest/DB drift.

---

## 6. Test matrix

Suggested new/updated tests (Node `node:test`, offline):

| Area | Test | Expected |
| --- | --- | --- |
| Duplicate text | `test/poe2-stat-resolution.test.mjs`: Volatile Wand 29(27-31)% more Spell Damage | filter id `explicit.stat_586295982`, min 27; query `type: "Volatile Wand"` (granted-skill implicit keeps exact base); no `2886964002`. |
| Duplicate text | staff 44-50% / focus 16-17% equivalents | `2886964002` / `3217704906`. |
| Duplicate text | shuffled trade cache order; same wand | same IDs (no cache-order dependence). |
| Duplicate text | hybrid mana + more Spell Damage, Glancing Blows, `# to Spirit`, option-stat duplicate | correct stat per line; plain ID preferred for non-option text. |
| Duplicate text | PoB hash absent from trade cache | validated fallback (fuzzy/ambiguity) without sending unknown ID. |
| Aegis | legacy wording + Deified base preview | documents unmatched `Attack Skills` or verifies fixed alias; Recover fuzzy not silently exact; no wrong 4s auto-apply unless verified. |
| Aegis | 1.0 wording + Deified base | `387439868`, `1574714713`, `4266776872`; all ticked rows applied. |
| Aegis | corrupted + Glancing Blows, advanced headers on/off | Glancing survives; properties/unique mods keep explicit types; no "all implicit" bug. |
| Aegis | fallback with property rows | properties stay applied in every candidate that succeeds; ticks/values match fallback query. |
| Aegis | `exactSelection:true` with 0 results | all selected rows applied=true, no relax flags, no fallback requests; zero-result UI neutral. |
| Aegis | Search while auto-check in flight | Search is not dropped; older response cannot overwrite pending ticks. |
| Game switch | PoE1 Aegis (Champion Kite Shield) in PoE2 profile | switches/reports PoE1; does not run PoE2 fallback. |
| Game switch | 1.0 Deified Aegis / Volatile Wand | stays PoE2; no switch. |
| Fallback | properties-only exclusion vs property-preserving ladder | explicit ladder picks expected candidate; cap respected; corruption presence kept. |
| UI | render after fallback | no `relax-note`, no `not applied`; pending row changes clear stale applied state. |
| Persistence | `test/price-relax.test.mjs` rewritten | asserts applied IDs/values and no amber notes; no test enshrines the old badges. |
| Build | `test/poe2-build.test.mjs`: `Mod*.min.json` present in input | ignored; mod count equals non-min count; no `.min` origins. |
| Build | trade cache missing | build fails/warns with explicit diagnostic and `tradeMappings=0` audit failure. |
| Build | expected coverage | identity count 60, layout count reported separately; 7 missing names listed; 68? no — 67 expected reconciled. |
| Parser | corrupted PoE2 item without advanced headers | only corruption outcome lines implicit; unique mods remain explicit. |
| Parser | corrupted/twice-corrupted + two corruption outcomes | Glancing Blows and second implicit parsed; `twiceCorruptedOnly` only when both ticked. |
| Granted skills | Volatile Wand implicit / `skillEnabled` | not a stat filter; optional exact base; `importantBase` exact type. |
| Local mods | weapon attack speed/defence local twins; duplicate local/global | correct local/global stat; no type-bucket switch. |
| Layout | synthetic Aegis layout with listing hashes; wording mismatch | matching works with aliases; unmatched text remains visible, not fuzzy-mapped to another mechanic. |
| Cache | stale `unique-layouts-poe2.json` after 1.0 wording change | TTL/schema invalidates or revalidates. |

---

## 7. Edge cases to keep covered

- **Corrupted / twice-corrupted.** Baseline `item-parser.js:589-593, 616-628` marks the whole
  first mod section implicit for a corrupted PoE2 item when advanced headers are absent.
  Without headers, our Aegis test made `17%...`, `Recover...`, and `Glancing Blows` all
  implicit; with uncorrupted text, the first unique mod becomes implicit and a trailing
  numberless `Glancing Blows` is dropped. Use base implicit data for PoE2, identify
  corruption outcomes narrowly (not the entire block), accept known numberless PoE2 uniques,
  and keep `twiceCorruptedOnly` tied to all corruption groups being selected.
- **Granted skills.** `Grants Skill: Level 20 Volatile Dead` is parsed into `grantedSkills`
  (`item-parser.js:473-482`) and must not become a stat filter. `importantBase` treats
  "grants skill" bases as exact-base for rares (`client.js:2753`), which is why the wand
  query has `type: "Volatile Wand"` instead of a category. `skillEnabled` is an optional
  exact-base toggle; test both.
- **Local mods.** Keep `preferLocalStat` (`client.js:66-72`) and `resolveMod` local-twin
  handling; the wand's spell damage has no local twin, while weapon damage/attack speed/leech
  do. Verify duplicate local/global texts and that a local lookup never changes stat type.
- **Legacy 0.5/1.0 text.** Scope wording aliases; don't conflate mechanically different stats
  (instant vs over-4s recovery); mark unmatched legacy text visibly. If the item is from the
  other game, switch or explain before searching; do not widen into the wrong game's market.
- **Choice-pool uniques.** When local unique rows are missing (all 1.0 new uniques), the
  fallback cannot know random choice rolls; be conservative about dropping numeric rows and
  preserve presence rows/base specs. Add fixtures with `unique` metadata for a controlled
  choice-pool case.
- **Property/base specs.** A shield's Evasion/ES/Block are part of the item; never drop them
  from a unique fallback that is described as "rolled stats relaxed". If they must be dropped
  to find a market, make that an explicit user action and sync the ticks.
- **Rate budget/latency.** Aegis initial check can issue layout search + fetch + full search +
  up to two fallback searches. Cap the ladder, reuse cached layouts, and avoid extra requests
  when `exactSelection` is true.
- **Negative/min values and min/max sync.** `ipc.js` clamps negative mins to 0; unique
  negative rolls need explicit handling; fallback mins must match displayed values.

---

## 8. Evidence and reproduction

No live trade request was made. The experiments use the baseline source extracted from
`git archive HEAD src` under `.tools/audit/head/`, the old DB copy
`.tools/audit/old.sqlite`, and a stub for `trade/http.request` with stubbed rate cooldowns.

- `.tools/audit/experiment.cjs` — parse + `stats.resolveMod` + `priceCheck` preview for the
  Volatile Wand and Aegis variants against the old DB.
- `.tools/audit/experiment-aegis.cjs` — Aegis legacy / 1.0-wording / PoE1-base preview,
  `uniqueRelaxationGroups` candidates, and `filterRelaxationInfo` projections.
- `.tools/audit/harness-head.cjs` — stubbed search flow: reproduces the wand body, the Aegis
  full -> candidate 1 -> candidate 2 fallback, `exactSelection` behavior, and applied flags.
  Run with `HARNESS_SRC=.tools/audit/head`; a WIP snapshot can be run with
  `HARNESS_SRC=.tools/audit/newrun`.
- `.tools/audit/probe-*.cjs` — trade-cache, PoB, DB, duplicate-text, expected-coverage,
  layout/game-detection probes.
- Old DB backup: `.tools/poe2-db-0.5.5-backup-20261214-202417.sqlite`; manifest backup:
  `.tools/poe2-manifest-0.5.5-backup-20261214-202417.json`.

Key observed outputs are reproduced in §§1.3, 2.2, 2.3, and 2.4.

---

## Appendix A — WIP observed during the audit (not part of baseline)

At ~20:24–20:32 local time, another process modified the working tree. The following is what
was visible; it may have moved on since.

**Changes seen:**

- `engine.js`: adds `weightTags` to candidates, base-tag scoring in `refineCandidate`, a
  `uniqueBase()` helper, and prefers the chosen modifier's text-matched stat IDs over
  canonical text; `recognize()` passes base tags.
- `client.js`: uses `mod.effective.matrix.tradeStatId` when it exists in `stats.byId` and
  matches the text; adds `baseSpecs` to unique fallback candidates; expands the fallback
  ladder; adds `uniqueRelaxationCandidates` and a corruption-aware ladder; adds game-switch
  support paths.
- `stats.js`: `signVariants` maps `attack skills` <-> `attacks`.
- `ipc.js`/`main.js`/`preload.js`/`price-window.js`: new `item-game.js` auto-detection and
  profile switching, plus a renderer toast when game switched.
- `views/price.js`: removes the `not applied` badge and `relax-note`; `test/price-relax.test.mjs`
  now asserts they are absent.
- `build-poe2-matrix-db.mjs`: adds the `NOT EXISTS` guard against canonical-text backfill
  overriding PoB hashes.

**Residual concerns in that snapshot:**

1. **`.min` ingestion is not fixed**: the rebuilt DB has 35,009 mods, 22,503 `.min` origins
   (including 12,307 `ModScalability.min`), 3,478 duplicate normalized texts. This must be
   fixed before the 1.0 rebuild is considered valid (§4.5, §4.7).
2. **Removing warnings without syncing ticks**: in the WIP fallback simulation, legacy Aegis
   still produced `total 7`, `appliedCount 4` (3 properties + Glancing) with `17%` and
   `Recover` rows enabled but `applied=false`; with the note/badges removed, the UI shows
   ticked rows that were not searched. The `stats relaxed` chip remains. Either sync
   `ctx.enabledIds`/mins to `appliedSpecs` or stop auto-widening and make Search/Widen
   deliberate.
3. **Property preservation is unconditional in every candidate**, so the ladder never tries
   "all mods without properties"; if the property values are the only reason for zero
   results, it jumps to presence-only and drops mods. Add a property-relaxation rung (or use
   property tolerances) after the property-preserving rungs.
4. **Selection/race issues**: `searchNow` still appears not to force; `runCheck` still
   overwrites `enabledIds`; `filter.min` still derives from original `specs`. Re-test after
   the WIP settles.
5. **Aegis data**: rebuilt DB has Aegis identity (trade item index) but 0 `unique_mods`;
   `dataEra` is still `pre-1.0`, expected 0/67, source commit still pre-1.0, `pob/meta.json`
   stale, and `data/poe2/pob` is an untracked hybrid. `item-game.js` switches a PoE1-base
   Aegis (Champion Kite Shield) to PoE1, but a Deified-base legacy-wording item stays PoE2;
   that case still needs the wording/layout handling from §2.
6. **PoB 1.0 hash coverage**: 2,295/10,795 hashes are absent from the current trade cache
   (including the instant ES-on-block hash `3681057026`). Keep the `stats.byId.has` guard and
   add tests for the fallback path.
7. **`gameDataVersion`/meta**: the rebuild achieved `1.0.0` by replacing
   `data/poe2/game/meta.json` manually; the documented `.tools/poe2-data-1.0` path has
   `version`, not `gameVersion`, so the build should read `meta.version`/`version.txt`.

These are remediation notes, not evidence against the baseline findings above.

---

## Appendix B — remediation landed in 0.98.6–0.98.7

The P0/P1 findings above were fixed after the audit snapshot; this appendix
records the final state so the report is not read as current behaviour.
**Correction (0.98.7):** the audit's suggestion to route items between games by
inspecting the item was rejected by the user and removed. The PoE1 and PoE2
pools are separate and the active pool comes only from the running game/profile;
an item's base or mod text must never switch databases. The Aegis screenshot is
PoE1 text, and the corruption-labelling/twice-corrupted rules from 0.98.1 are
the fix that must remain intact.

- **Wand duplicate stat:** the matrix engine now prefers the chosen modifier's
  own PoB trade hash whose stat text matches the printed line, with base tags
  and unique-explicit context; the client validates and uses that ID; the text
  resolver has a context map for wand/staff/focus `#% more Spell Damage` and
  range-collapsed variants. `MoreSpellDamageOnWeapon3` →
  `explicit.stat_586295982`; staff → `2886964002`; focus → `3217704906`.
  The build's text→trade backfill is guarded by `NOT EXISTS` so PoB hashes are
  never overwritten. Covered by `test/poe2-stats.test.mjs`.
- **Aegis / corruption fallback (corrected in 0.98.7):** the 0.98.1 parser and
  Twice Corrupted rules were untouched. The 0.98.6 fallback ladder could drop a
  corruption implicit while still sending `twice_corrupted=true`; every
  fallback (error, zero result, complexity reduction, without-base) now
  recomputes it from the specs actually sent via `twiceCorruptedForSpecs`.
  A presence-only rung runs before dropping mods. Live PoE1 check: the full
  Aegis query returned 0 because no available listing carried both the 4% Life
  corruption implicit and Glancing Blows; dropping the 4% Life row now searches
  `corrupted=true` only (7 listings) instead of forcing `twice_corrupted=true`
  (3 listings). `detectItemGame` and the item-based profile switch were removed.
- **Unique fallback:** candidates keep `baseSpecs` (armour/ES/block, ilvl,
  sockets, heist) and now also include property-relaxed rungs (mods without
  base properties), presence-only rungs and corrupt-relaxed rungs. On error,
  the same ladder runs before name/base. Displayed minima come from
  `appliedSpecs`; Twice Corrupted follows the corruption rows in each
  candidate.
- **UI:** the yellow `relax-note` and per-row `not applied` badges were removed
  at the user's request; ticks stay ticked and `stats relaxed` remains as the
  small chip. Explicit Search/Widen now force-supersede an in-flight automatic
  check (`runCheck({ exactSelection: true, force: true })`, generation guard)
  instead of silently dropping the request.
- **Data/build:** `.min.json` files are excluded (12,363 mods, 0 `.min`
  origins); game base rows now refresh trade placeholders in place (0
  empty-tag bases, 1.0 shield classes/tags); unique definitions for 56 of 67
  expected uniques are committed as `data/poe2/unique-definitions-1.0.json`;
  `dataEra: 1.0`, `gameDataVersion: 1.0.0`, expected 67/67, withMods 56; 6
  untraded names are in `expected/1.0-untraded.json`. The build reads
  `version.txt` when `meta.gameVersion` is absent.
- **Guide/timer:** the pinned guide now uses
  live zone/map data without requiring a character, map hints from
  `Generating level N area "MapWorlds..."`, and keeps its original
  objectives-only layout (hideout/town/map/campaign states); the added area
  tips/reminders and switch button were reverted in 0.98.8. The mini timer
  window is focusable so its pause/stop/save buttons receive clicks.
