# Modifier source → trade-search mapping

**Date:** 2026-12-15  
**Scope:** PoE1 + PoE2 Price Check and Trade Search  
**Status:** implemented in 0.103.2

## Why this exists

Price Check should show the truth about the item: a desecrated Life roll is
labelled **D3 / Desecrated**, a fractured roll **F**, a crafted roll **C**, a
rune **R**, an implicit **I**, and so on. The trade search has a different job:
find **similar items**. For that, a +100 to maximum Life roll is a +100 Life
roll whether it was naturally rolled, crafted, fractured or desecrated.

The display source and the search stat family are therefore separate pieces of
information:

- **Parser/matrix**: identify the real source for the badge, colour and tier.
- **Search**: put the roll into the trade stat family that finds all
  player-equivalent copies, without crossing into a different slot (implicit,
  rune, enchantment, etc.).

## GGG behaviour (researched)

### Explicit is the inclusive normal-roll family

GGG staff have stated repeatedly that **Explicit includes crafted, fractured
and desecrated** modifiers:

- PoE2, Sep 9 2025 — Novynn (GGG): *“Explicit already includes Desecrated (and
  Fractured) mods. You don't need to separately include them in your search.”*
  [forum thread 3848621](https://www.pathofexile.com/forum/view-thread/3848621)
- PoE2, Jun 22 2026 — Novynn (GGG): *“Explicit includes Desecrated and Crafted
  values already. The reason all options are presented is so you can mix and
  match the arrangement you want.”*
  [forum thread 3972291](https://www.pathofexile.com/forum/view-thread/3972291)
- PoE1 — GGG/community confirmation: *“Explicit includes all explicit stats
  which includes crafted and fractured. If you want to exclude a specific
  crafted stat you can use a ‘Not’ stat group.”*
  [forum thread 3205709](https://www.pathofexile.com/forum/view-thread/3205709)

The PoE2 wiki describes the underlying item terms the same way: Explicit is a
modifier generated on a magic/rare/unique item (including crafting);
Fractured is an explicit modifier locked in place; Desecrated mods are special
modifiers added with preserved bones; Crafted (in PoE2) is a guaranteed
modifier from essences/alloys/emotions.
[PoE2 wiki: Modifier](https://www.poe2wiki.net/wiki/Modifier)

**Consequence:** for a normal roll, searching `explicit.stat_…` is the correct
player-equivalent search. Adding a separate desecrated/crafted/fractured OR
filter is unnecessary and makes the search UI say something other than the
normal roll. The old desecrated OR workaround in 0.99.4 was removed in 0.103.2.

### The other trade families are genuinely different slots

The trade stat tables downloaded from GGG expose separate families:

- **Both games:** `explicit`, `implicit`, `fractured`, `crafted`, `enchant`
  (plus `veiled`/`scourge`/`delve`/`sanctum` special families in PoE1 and
  `sanctum` in PoE2).
- **PoE2 additionally:** `rune` (rune/soul-core/augment mods) and `skill`.

These are not interchangeable:

- **Implicit** is the base/innate slot (or a corruption implicit). It is not a
  normal explicit roll and stays in `implicit`; base implicits are still shown
  disabled by default in Price Check.
- **Rune / soul core / augment / bonded** are socketed augment-family mods.
  PoE2 trade has a Rune filter specifically for them; searching explicit does
  **not** find them. Players are told to pick the option tagged “Rune” when
  searching, for example for an all-resist soul core.
  [forum thread 3698776](https://www.pathofexile.com/forum/view-thread/3698776)
  The published `rune` stat group contains entries whose raw GGG type is
  `augment`; that is why the matrix DB stores the raw type `augment` for rune
  domain rows while the trade table groups their ids under `rune`.
- **Enchantment / corruption enhancement / instilled** use the enchantment
  slot and stay in `enchant`.
- **Veiled / Scourge / Delve / Sanctum relics** are special families. Normal
  unveiled veiled rolls resolve to the normal explicit stat; veil-only stats,
  scourge mods, delve properties and sanctum relic mods stay in their own
  families.

## Mapping table

| Item copy / source | PoE1 | PoE2 | Search stat family |
| --- | --- | --- | --- |
| Natural prefix / suffix | yes | yes | `explicit` |
| Unique modifier | yes | yes | `explicit` |
| Essence mod | yes | yes (essence/alloy/emotion counted as crafted) | `explicit` |
| Crafted (bench, essence, alloy, emotion) | yes | yes | `explicit` (GGG explicit includes crafted) |
| Fractured | yes | yes | `explicit` (GGG explicit includes fractured) |
| Desecrated (preserved bones) | — | yes | `explicit` (GGG explicit includes desecrated) |
| Sanctified item / normal affix | — | yes | `explicit` (item state stays visible separately) |
| Foulborn unique modifier | yes | — | `explicit` |
| Normal unveiled veiled stat | yes | — | `explicit` |
| Veil-only stat (`Veiled`, `of the Veil`, …) | yes | — | `veiled` |
| Base implicit | yes | yes | `implicit` |
| Corruption implicit | yes | yes | `implicit` |
| Influence / synthesised / delve implicit | yes | yes (when present) | `implicit` |
| Enchantment (anoint, instill, lab, …) | yes | yes (instilled/amulet) | `enchant` |
| Corruption enhancement | yes | yes | `enchant` |
| Cluster jewel enchant | yes | — | `enchant` |
| Rune / soul core / augment / bonded | — | yes | `rune` |
| Scourge mod | yes (legacy) | — | normal template → `explicit`; Scourge-only stats → `scourge` |
| Delve implicit / fossil-crafted / Delve properties | yes | — | implicit (Delve implicit); explicit/crafted (fossil rolls); `delve` (Delve item properties) |
| Sanctum relic mod | yes | yes | `sanctum` |
| Socketed support/skill | yes | yes | `skill` / existing gem pipeline |

The badge shown in Price Check is always the **source** (P/S/D/C/F/R/I/…), not
the search family. A desecrated Life row therefore keeps its green **D3**
badge while its trade filter is the normal explicit Life stat.

## What was wrong in 0.103.0/0.103.1

Three separate bugs made the trade search contradict the item truth:

1. **Matrix source fallback picked `corrupted_implicit`.** The local matrix DB
   query for `+106 to maximum Life` returns candidates including
   `corrupted_implicit` and `explicit_prefix`, but not a normal `desecrated`
   row. `chooseDomain` had no desecrated/crafted-fallback handling for the
   parsed source, so it fell through to `DOMAIN_PRIORITY`, where
   `corrupted_implicit` sorts before explicit. The resulting matrix metadata
   injected `implicit.stat_3299347043`, and the price-check query used
   `IMPLICIT # to maximum Life`.
2. **Matrices could override the parser's source family.** `matrixEntryAllowed`
   did not exist; any matrix trade stat id with matching text was accepted.
   Desecrated Accuracy even collided with a rune/corrupted template
   (`explicit.stat_691932474` instead of `explicit.stat_803737631`). Crafted
   or fractured Life could hit the same implicit collision depending on which
   matrix candidates existed.
3. **Runes/soul cores were mapped to explicit by the matrix.** The trade stat
   table has a separate `rune` family, but `expectedTradeType('rune')` fell
   through to `explicit`; the matrix then selected `explicit.stat_…` for rune
   rows. Price Check could label a row R while Trade Search looked in the
   explicit family and missed rune listings.
4. **The desecrated OR workaround was obsolete.** Because GGG's explicit
   family already includes desecrated/crafted/fractured, the old `orIds` count
   group made a desecrated roll search “normal or desecrated” instead of just
   the normal stat. It also masked bug 1's symptom by keeping an extra
   desecrated filter in the query.

## Implementation

### Matrix classification (`src/main/data/matrix/engine.js`)

- Source-aware `chooseDomain`:
  - normal sources `explicit/prefix/suffix` → explicit candidates;
  - crafted/fractured → their own candidate, then explicit fallback;
  - desecrated/sanctified → **explicit candidate first**, then the special
    source, then fallback. A desecrated +Life roll gets the normal explicit
    trade id.
  - rune/augment/soul core → rune candidate first, otherwise explicit
    fallback;
  - implicit/corrupted implicit → existing implicit logic (corruption wins only
    for corrupted items).
- `fallback()` never lets `corrupted_implicit` win a non-implicit context.
- `expectedTradeType('rune')` returns the matrix raw type `augment` (the
  published trade family is `rune`); `refineCandidate` reuses
  `expectedTradeType`.

### Search normalisation (`src/main/trade/client.js`)

- For normal search (not exact-base mode), `crafted`, `fractured`,
  `desecrated`, `sanctified` and `essence` mods get an effective type of
  `explicit` while keeping their original display `label` and `sourceType`.
  Exact-base searches keep source-specific ids where applicable.
- `matrixEntryAllowed` accepts a matrix stat id only when it belongs to the
  expected family:
  - implicit → implicit;
  - explicit/normal rolls → explicit (crafted/fractured source entries allowed
    only while normalisation is bypassed);
  - rune → rune only; otherwise delegate to the rune-aware text resolver;
  - enchant → enchant/implicit;
  - desecrated/sanctified → explicit (or sanctum for sanctified special stats),
    never implicit.
- If a matrix id is rejected, resolution falls back to `resolveMod` with the
  mod's source type. `TYPE_PREFERENCE.explicit` now lists
  `explicit → fractured → crafted → desecrated → sanctum → implicit → scourge →
  veiled → delve`, so a normal roll resolves to explicit first, a
  crafted/fractured/desecrated-only stat can still use its own group if no
  explicit counterpart exists, and implicit is only a late legacy fallback.
- `TYPE_PREFERENCE.rune` remains `rune → implicit → explicit`; real rune stats
  resolve to `rune.*`.

### Query construction

- `groupFilters` no longer adds desecrated `orIds` or a count group. A
  desecrated Life row produces one normal AND filter:
  `explicit.stat_3299347043`.
- Generic `orIds` support remains in `buildQuery` for imported/manual query
  specs, but Price Check does not generate it for desecrated mods.
- The Price Check tooltip for `orIds` was removed; D3 again titles simply
  “Desecrated, Tier 3”.

### Listing rows and “Open in Trade”

- Fetched listing mods are aligned to the same source families:
  `compareMods` now reads `runeMods`, `bondedMods`, `desecratedMods`,
  `sanctifiedMods` and reclassifies `flags`/`domain` markers inside
  `explicitMods` (fractured, crafted, desecrated, sanctified, rune, bonded).
  Before this, fetched PoE2 listings dropped rune/desecrated rows from the
  comparison and could show them as plain explicit mods.
- `listingQueryFilters` maps rune/bonded/soul-core/augment rows to the Rune
  family, keeps enchant/implicit/fractured/crafted families, and maps
  desecrated/sanctified normal rolls to explicit. “Open in Trade” on a listing
  therefore searches the same families as Price Check.
- `affixesFromTradeItem` now includes `desecratedMods` when counting prefix /
  suffix slots, because a desecrated affix takes a normal prefix/suffix slot on
  the item.

## Verification (offline, no live GGG trade searches)

All checks used the cached GGG trade stat/item tables and the local matrix DB;
no live trade API requests were made during the 0.103.2 audit.

| Case | Result |
| --- | --- |
| Reported Crimson Amulet | Life regen → `implicit` (correct, disabled); rarity → `explicit` P1; **desecrated Life → `explicit.stat_3299347043`, label desecrated, no orIds**; accuracy → `explicit.stat_803737631` P2; melee skills/crit → explicit; crafted chaos → explicit C3 |
| Crafted +106 Life | `explicit.stat_3299347043`, label crafted |
| Fractured +106 Life | `explicit.stat_3299347043`, label fractured |
| Desecrated +106 Life | `explicit.stat_3299347043`, label desecrated, no OR |
| Desecrated +237 Accuracy | `explicit.stat_803737631`, label desecrated (no rune/corrupted collision) |
| Rune “Adds 1 to 10 Lightning Damage” | `rune.stat_3336890334` |
| Rune “7% increased Attack Speed” | `rune.stat_681332047` |
| Rune “+12% to all Elemental Resistances” | `rune.stat_2901986750` |
| Soul core “Adds 19 to 29 Chaos Damage” | `rune.stat_2223678961` |
| Rune +106 Life / +10 all Attributes | `rune.stat_3299347043` / `rune.stat_2897413282` (fallback after matrix entry rejected) |
| Corrupted implicit +106 Life | `implicit.stat_3299347043` |
| PoE1 explicit/crafted/fractured +106 Life | all `explicit.stat_3299347043` |
| PoE1 implicit +106 Life | `implicit.stat_3299347043` |
| PoE1 veiled normal +106 Life / veil-only “Veiled” | `explicit.stat_3299347043` / `veiled.mod_65000` |
| PoE1 scourge normal +106 Life / foulborn +106 Life | both `explicit.stat_3299347043` (labels scourge / foulborn) |
| PoE2 instilled “Allocates Doomsayer” | `enchant.stat_2954116742\|57190` (option 57190), label enchant |
| PoE2 listing with rune + flagged desecrated Life + desecrated Fire res | rune row → `rune.stat_lightning`; both desecrated rows → normal explicit stats, never implicit |

Automated coverage in `test/mod-source-search.test.mjs`:

- source-aware matrix classification for explicit/crafted/fractured/desecrated/
  sanctified Life, desecrated Accuracy, rune Lightning Damage and real base
  implicit;
- `matrixEntryAllowed` family checks;
- explicit-first resolver order over desecrated/implicit candidates;
- desecrated Life → explicit group → plain AND query with no count group;
- rune/soul-core → rune group → rune query filter.
- `test/support-parser.test.mjs` covers `Instilled Modifier` → enchant and all
  existing source headers.
- `test/listing-trade.test.mjs` covers listing source mapping (runeMods,
  desecratedMods and flags.desecrated inside explicitMods) plus Open in Trade
  query families.

`test/mod-query.test.mjs` and `test/price-ggg-and-updates.test.mjs` now assert
the normal explicit query instead of the removed desecrated OR group.

## Known limits / follow-ups

- **Special source-only stats**: crafted options such as jewel radius upgrades
  or desecrated option stats may have no explicit counterpart; those resolve to
  the appropriate source family (`crafted.*` / `desecrated.*`) rather than
  silently becoming implicit.
- **Legacy Scourge / Delve / Sanctum relic stats**: normal stat templates resolve
  through the normal explicit family; stats that exist only in the special
  family stay there (e.g. Scourge-only stats → `scourge`, veil-only → `veiled`).
  If a future GGG change includes them in explicit, add them to the
  normal-source list with a test.
- **Enchant fallback** for texts with no `enchant.*` entry still uses the
  existing enchant preference (`enchant → implicit`); real enchantment text
  exists in the enchant family and was left unchanged.
- The matrix DB is an offline snapshot; if GGG changes which source families are
  inside explicit, the authoritative reference is the GGG staff statements
  above, and the mapping in this document should be updated with it.
