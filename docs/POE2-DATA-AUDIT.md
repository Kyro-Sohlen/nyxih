# PoE2 1.0 data audit — pools, unique definitions, and trade-stat mappings

**Date:** 2026-12-14 (Europe/Budapest) · **Game:** Path of Exile 2 1.0.0 / Conquerors of Wraeclast (released 2026-12-11)
**Scope:** Read-only audit of the installed 1.0 client exports, PoB 1.0 export, 1.0 trade caches, PoE2DB/poe2wiki, and the current 1.0 DB. No code edited.
**Evidence labels:** **[V]** verified from primary data (client, trade cache, official notes, GitHub, fetched PoE2DB page); **[I]** inference; **[3P]** third-party claim. Companion runtime analysis: [`POE2-PRICE-AUDIT.md`](POE2-PRICE-AUDIT.md).
**Snapshot:** DB rebuilt by the team during the audit; figures below are the **20:42** snapshot unless marked as the 0.5.5 baseline. Authoritative source counts do not depend on the DB.

> **2026-12-16 audit addendum (current).** A follow-up audit/refresh rebuilt the DB on
> **PoE2 1.0.0b** (Steam build **27404403**) and the **2026-12-16 14:43 UTC** trade cache,
> and removed PoE 1 Cluster Jewel rows and 29 `INCOMPLETE` trade placeholders. Current
> counts: **5,062** bases, **12,988** modifiers, **2,476** gems, **830** unique rows /
> **528** names, **67/67** expected uniques, **56** with local mods, **0** inverted unique
> ranges. DB SHA-256 `b1947117c0d5c9b39ff1dd392ad5ba39d3b7081f370c4cbca99e382933147041`.
> See [POE2-DATA-AUDIT-2026-12-16.md](POE2-DATA-AUDIT-2026-12-16.md). Statements below
> about pre-1.0/PoB-only sources and the 11 layout gaps remain partly historical; the
> 11 missing layouts and 6 untraded identities are still open.

> **2026-12-17 audit addendum (current).** The installed client updated to
> **1.0.0c** (Steam build 27434897). The export and trade cache were refreshed
> and the DB rebuilt: 1.0.0c renames the Conquerors Reforging currencies to
> **Sanguar Resin / Sanguar Thread / Sanguar Oil** (internal IDs unchanged),
> adds 1 mod and 2 stats, and updates skill-gem data. Current counts:
> **5,062** bases, **12,988** modifiers, **2,476** gems, **830** unique rows /
> **528** names, **38,278** trade mappings, **9,447** trade-stat rows, **67/67**
> expected uniques, **56** with local mods, **0** inverted unique ranges. DB
> SHA-256 `d7131f56e440a6c0935f2ce77efdaa67855926dc81f5dec0b5afc9e269c69dd5`.
> See [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md). The
> 2026-12-16 addendum above is history.

> **0.99.0 refresh addendum (2026-12-14).** The current DB was refreshed to
> PoB-PoE2 v0.26.0 after this audit: **5,062 base items, 13,165 modifiers,
> 2,476 gems, 858 unique identities, 67/67 expected uniques, 56 with local mods**;
> Prospero's Coins (319 `ModAssassinCoin` mods, 318 trade-mapped), base implicit
> skills and the 1.0 gem changes are included. The 12,363-modifier figure below
> is the 0.98.6 snapshot, kept for audit history. Coin-only mods are excluded
> from ordinary equipment classification in the engine. See
> [POE2-DATA-REFRESH-2026-12-14.md](POE2-DATA-REFRESH-2026-12-14.md).

> **Final 0.98.6 reconciliation.** The final name diff is **73 added 1.0 unique
> names** = **67 expected tradable** (`data/poe2/expected/1.0-uniques.json`,
> all base-mapped) + **6 untraded** (`1.0-untraded.json`: Requiem, Echo of
> Kalandra, Zalatl's Ire, Gatecrasher, Graveturn Bell, Silver Wolves
> Heirloom). The "70 added / 3 untraded" figure below was a transient snapshot;
> the 6-item file is authoritative. The trade-item placeholder bug is fixed:
> game base rows now refresh placeholder rows in place, so 1.0 shield families
> and `Deified Crest Shield` have real classes/tags (0 empty-tag bases). The
> final DB has 12,363 modifiers, 0 `.min` origins, `dataEra: 1.0`,
> `gameDataVersion: 1.0.0`, and `expectedUniques {expected: 67, found: 67,
> withMods: 56}`. Generated unique definitions are committed as
> `data/poe2/unique-definitions-1.0.json`.

## 0. TL;DR

1. **Wand `29% more Spell Damage`** = **`explicit.stat_586295982`** (wand). The 1.0 trade table has three identical texts: **wand `586295982`**, **staff `2886964002`**, **focus `3217704906`**. Scholar's L16 = `(27-31)%`; 29% is wand-only (focus max 21, staff min 32). The logged query used the staff ID, hence 0. `MoreSpellDamageOnWeapon3` → `586295982` in PoB 1.0; root cause was text-canonical order (staff ID is first in `trade_stat_texts`). **Dusk Vigil** (Ashen Staff, `(52-59)%`) uses the **wand** hash — don't hard-code staff→`2886964002`.
2. **The “Aegis Aurora” screenshot is PoE1**, not the 1.0 PoE2 unique: it exactly matches PoE1 Aegis Aurora on **Champion Kite Shield** (300–400%, +10% all res, +5% max cold, +6% block, **instant** ES-on-block, 10–20% Elemental Damage with Attack Skills) plus PoE1 shield double-corruption implicits `(4-6)% increased maximum Life` and `Glancing Blows`. PoE2 1.0 Aegis is on **Deified Crest Shield** with different mods. Route PoE1 items to PoE1; don't fuzzy-map instant→over-4s.
3. **PoE2 1.0 Aegis Aurora** (Deified Crest Shield, level 61, 48 Str/48 Int, 25% base block, grants Raise Shield): `(200-300)%` inc Armour/ES → **`3321629045`**; `+5%` max Cold → **`3676141501`**; `+(15-25)%` all Elemental Resistances → **`2901986750`**; `Recover Energy Shield equal to 2% of Armour over 4 seconds when you Block` → **`1574714713`**. It is **over 4 seconds**; the instant `when you Block` stat **`3681057026`** is PoE1 (and a legacy 1.0 client/PoB row) and is absent from the 1.0 trade cache.
4. **Pools:** pre-1.0 → 1.0 client: bases **5,496 → 5,921** (released 5,482 → 5,907), mods **16,911 → 18,697**, unique identities **449/441 → 517/509** (rows/names), stats **27,299 → 30,149**, gems **1,191 → 1,492**, classes **118 → 124**. 1.0 trade index: **844 entries / 524 unique names** (0.5.5h: 742/463). PoE2DB: 510 unique entries + 48 cultivated.
5. **Actual 1.0 uniques vs announced:** team reconciliation = **70 added names → 67 tradable with base + 3 untraded (Requiem, Echo of Kalandra, Zalatl's Ire)**; **7 announced names absent** from 1.0 client/trade (Ancestral Commander, Blue Tongue, Conqueror's Demand, Ervig's Ruin, Hand of the Lords, Reach of Night, The River). The current `expected/1.0-uniques.json` holds the **67 tradable names** (all in client+trade); `1.0-untraded.json` currently lists **6** (the 3 above + Gatecrasher, Graveturn Bell, Silver Wolves Heirloom — see §4). Layout coverage: **56/67**, 11 missing; 6 untraded not in `unique_items`.
6. **Best source:** **PoE2DB** per-unique pages for 1.0 layouts/ranges/Vaal outcomes; **1.0 client + trade item cache** for identity/base; **PoB 1.0** for trade hashes; **poe2wiki Cargo** only supplemental (51 items with `release_version 1.0.%`; Aegis absent); **PoB-PoE2 `dev` Uniques are stale** (no Aegis; `sword.lua`/`dagger.lua` empty; repo HEAD 0.26.0 on 2026-12-14, Uniques last touched 2026-12-12).

## 1. 0.5.5 → 1.0 pool changes and counts

| Source / measure | Pre-1.0 (0.5.5-era) | 1.0.0 build 27308842 | 1.0.0 build 27312575 | Notes |
| --- | ---: | ---: | ---: | --- |
| Client base rows (released) | 5,496 (5,482) | 5,921 (5,907) | 5,921 (5,907) | `.tools/poe2-data-current` → `-1.0` → `-27312575`; +556 names added / 177 removed |
| Client item classes | 118 | 124 | 124 | 1.0 adds Sword, Dagger, CrestShield, Targe, TowerShield, TrapTool; Shield split into 3 |
| Client mods | 16,911 | 18,605 | **18,697** | 1.0 build-to-build +92 (93 added, 45 changed, 1 removed) |
| Client unique identities | 449 rows / 441 names | 517 / 509 | **517 / 509** | 73 names added, 5 removed (renames) |
| Client stats / gems | 27,299 / 1,191 | 30,148 / 1,492 | 30,149 / 1,492 | |
| Trade unique base entries | 742 / 463 names (0.5.5h, EverGamer [3P]) | — | **844 / 524 names** | 14 Dec cache: 503 client names + 4 trade-only equipment + 10 tablets + 6 relics + 1 `INCOMPLETE` placeholder |
| PoE2DB unique index | — | — | 118 weapons + 203 armour + 189 other = **510**; **48 cultivated** | 515 unique page links; [3P, current] |
| DB baseline manifest | 5,168 items / 2,322 gems / 13,878 mods / 756 uniques / 679 tradeItems; `pre-1.0`, `0.5.5.10`, `0/67` | — | — | Git HEAD at audit start (PoB-derived mods) |
| DB current (20:42) | — | — | 5,067 items / 2,541 gems / **12,506 mods** / 858 uniques / 926 tradeItems; `1.0.0`, `67/67`, **`withMods 56`** | 37,003 trade mappings; 0 `.min` rows; 20:27 build had 35,009 mods / 22,503 `.min` rows (fixed) |

**Count definitions:** client “unique identities” = `uniques.json` rows/names; DB `unique_items` = identity/layout rows (858 incl. PoB/manual variants) — not comparable directly. Manifest `tradeItems` = trade-only base types added (not uniques); 926 at snapshot equals empty-tag base rows. The old “unique identities 785” in docs was a DB row count, not the 1.0 client table (517/509).

**What changed in 1.0 [V]**
- **Wand/staff/focus prefix rework** (official patch notes): “increased Spell damage” / “increased Damage of a specific type” prefixes changed to **more** damage; spell skill-level mods moved to prefixes and caps cut (wand +3 all/+4 tag, staff +4/+5, focus +1 all); new caster suffixes (Curse Magnitude, Decay, +2 projectiles, Infusions, Exposure, Withered, Power). 0.5.5 PoB has **zero** “more Spell Damage” mods; old `SpellDamageOnWeapon*` now has wand/focus spawn weight 0.
- **Shield class split:** Tower Shields / Crest Shields / Targes; Deified Crest Shield moves Shield (drop 65, `SkillGemShieldBlock`) → CrestShield (drop 61, base implicit Raise Shield).
- **New classes/weapons:** Duelist + Shadow; one-hand/two-hand swords, daggers, traps; client diff adds 12 one-hand swords, 33 two-hand swords, 12 daggers, 14 traps, 17 body armours, 194 active/158 support/16 meta gem bases.
- **Uniques:** 67 new announced; 50 reworked + ~65 rebalanced [3P]; 5 renames in client diff (Kingsguard→The Biting Gale, The Dancing Mirage→Vow of Naoma, Horns of Bynden→Horns of Brynden, Aerisvane's Wings→Pledge of Absolution, Infernoclasp→Molten Tenet).
- **Corruption:** Vaal Orbs add **corruption enchantments** (client header `ModDescriptionLineCorruptedImplicit` = “Corruption Enhancement”; trade group **`enchant`**); twice-corrupted via Architect's Orb (50% second enchantment, destroys on fail); Vaal cultivation Intrinsics for Vaal uniques only.

## 2. Volatile Wand / “Wrath Charm” — correct stat IDs

| Printed mod | 1.0 mod / tier / req. level | Correct 1.0 trade stat | Notes |
| --- | --- | --- | --- |
| `Gain 18% of Damage as Extra Fire Damage` | Ardent, `DamageGainedAsFire`, L16 `(16-18)` | `explicit.stat_3015669065` | no duplicate |
| `29% more Spell Damage` | **Scholar's**, `WandMoreSpellDamage`, L16 `(27-31)` | **`explicit.stat_586295982`** | 3 IDs; 29% wand-only |
| `15% increased Critical Spell Damage Bonus` | of Anger, `SpellCriticalStrikeMultiplier`, L21 `(15-19)` | `explicit.stat_274716455` | no duplicate; wand/focus |
| `11% increased Mana Regeneration Rate` | of Excitement, `ManaRegeneration`, L1 `(10-19)` | `explicit.stat_789117908` | hybrid of Warmth shares ID but would print Light Radius |
| `Grants Skill: Level 7 Volatile Dead` | base-granted skill (`Volatile Wand` `skills_granted: SkillGemVolatileDead`) | `skill.volatile_dead` (optional; not an explicit mod) | base tag `fire_implicit_skill` |

- **The three `#% more Spell Damage` IDs:** wand **`586295982`** (pure + hybrid + all unique wand mods), staff **`2886964002`** (`MoreSpellDamageOnTwoHandWeapon*`; Screamcatcher 83–97%), focus **`3217704906`** (`MoreSpellDamageOnFocus*`). Official values: wand Scholar's 27–31, staff 44–50, focus 16–17. PoB 1.0 `MoreSpellDamageOnWeapon3` → `586295982`; client stat `wand_mod_all_spell_damage_+%_final`, spawn `wand`.
- **Why 0 listings:** `last-query.json` used `explicit.stat_2886964002` (staff) with `type: "Volatile Wand"`; staff min is 32%, so 0 is expected. The PoB-derived DB mapping is already `586295982`; the text-canonical fallback (`ORDER BY trade_stat_texts.id`, staff ID first) won.
- **Edge cases:** **Dusk Vigil** (Ashen Staff) `(52-59)%` → **`586295982`** (PoE2DB stat `wand_mod_all_spell_damage_+%_final`; PoB `UniqueMoreSpellDamageOnStaff5`). `#% more Spell Fire Damage` has **two IDs**: Ashcaller `(49-59)%` → `1727490735`; The Searing Touch `(51-62)%` → `2819922232` **[I for item↔ID pairing; ranges/classes verified]**. `#% more Spell Cold Damage` `1545988421`; `#% more Spell Physical Damage` `3353271318` (single IDs).
- **Rule:** prefer the mod's own PoB trade hash (validated against the pinned 1.0 cache and text), then base/class tags + affix + roll range; use canonical text only when exactly one ID exists for `(normalized, type)`; otherwise mark ambiguous. Do not assume staff→`2886964002` when the hash says otherwise.

## 3. Aegis Aurora — PoE1 screenshot vs PoE2 1.0 unique

| Property | Printed / screenshot | PoE1 Aegis Aurora (current) | PoE2 1.0 Aegis Aurora |
| --- | --- | --- | --- |
| Base | not shown | **Champion Kite Shield** (exists PoE1; absent PoE2 1.0) | **Deified Crest Shield** (Crest Shields, str/int, req 61/48/48, 25% block, grants Raise Shield) |
| `increased Armour and Energy Shield` | 302 → `(300-400)%` | `(300-400)%` | **`(200-300)%`** |
| all Elemental Resistances | `+10%` | `+10%` | **`+(15-25)%`** |
| max Cold | `+5%` | `+5%` | `+5%` |
| Chance to Block | `+6%` | `+6%` | **none** |
| ES on Block | `2% of Armour when you Block` | instant | **`2% of Armour over 4 seconds when you Block`** |
| Elemental Damage with Attack Skills | 17 → `(10-20)%` | `(10-20)%` | **none** (PoE2 wording is “with Attacks”; no such shield unique mod) |
| Corruption | `4 (4-6)% increased maximum Life`; `Glancing Blows` | PoE1 shield double-corruption implicits | 7 Vaal enchantments, none matching |

**PoE2 1.0 Aegis — exact mods and trade IDs [V]** (PoE2DB, Game8, 1.0 client, PoB 1.0, trade cache agree)

| Mod | Range | 1.0 trade stat |
| --- | --- | --- |
| `#% increased Armour and Energy Shield` | 200–300 | `explicit.stat_3321629045` |
| `#% to Maximum Cold Resistance` | +5 | `explicit.stat_3676141501` |
| `#% to all Elemental Resistances` | 15–25 | `explicit.stat_2901986750` |
| `Recover Energy Shield equal to #% of Armour over 4 seconds when you Block` | 2% | `explicit.stat_1574714713` |

- **`3681057026` vs `1574714713`:** `3681057026` = PoE1 instant “when you Block” (PoE1 explicit/implicit; PoB 1.0 legacy rows `EnergyShieldGainedOnBlockUniqueShieldStrInt4` / `UniqueEnergyShieldGainedOnBlockBasedOnArmour1`, **absent from 1.0 trade cache**). `1574714713` = PoE2 “over 4 seconds” (`UniqueRecoverEnergyShieldPercentOfArmourOnBlock1`; present in 1.0 trade cache). Authoritative: **over 4 seconds**, high confidence. Contradiction: ConquestCapped drops “over 4 seconds” (abbreviation); no source supports the instant version for PoE2 Aegis.
- **+6% Chance to Block** (`4253454700`, `AdditionalBlockChanceUniqueShieldStrInt4`) is PoE1-only / absent from 1.0 trade cache; PoE2 block stats are `#% increased Block chance (Local)` `2481353198` and `#% to Block chance` `1702195217`.
- **Vaal outcomes (enchant group):** `(15-25)%` inc Armour/ES `enchant.stat_3321629045`; `(10-20)%` reduced Attribute Requirements `enchant.stat_3639275092` (trade text “#% increased Attribute Requirements”, negative); `(40-50)%` inc Thorns `enchant.stat_1315743832`; `(10-15)%` inc Block chance `enchant.stat_2481353198`; `+3%` max Block `enchant.stat_480796730`; `(20-25)` Life on Block `enchant.stat_762600725`; `(10-15)` Mana on Block `enchant.stat_2122183138`. 1.0 client corrupted mods match one-for-one.
- **Screenshot corruption lines:** PoE1 `V2GlancingBlowsCorrupted` (shield, weight 1000) → **`implicit.stat_4266776872`**; `V2IncreasedMaximumLifeCorrupted` (armour, weight 1000) → **`implicit.stat_983749596`**. In PoE2 1.0, `Glancing Blows` is only item/Intrinsic **`explicit.stat_4266776872`** (`UniqueMutatedVaalGlancingBlows`; different keystone) and the random-keystone option `explicit.stat_3831171903|22` (Flesh Crucible); `(4-6)% increased maximum Life` is the **Vitalic Ring** base implicit (`implicit.stat_983749596`), not a corruption outcome. So the screenshot item is **PoE1**; “Glancing Blows applied” is just the one PoE2-matching text.
- **PoE1 IDs for the screenshot mods:** `3321629045`, `3676141501`, `2901986750`, `4253454700`, `3681057026`, `387439868`; implicits `983749596`, `4266776872`. The local PoE1 DB already has this layout (unique id 1145 on Champion Kite Shield).
- **Confidence:** very high that the screenshot is PoE1; high that 1.0 Aegis uses over-4s and the 4 IDs above. **Contradiction to ignore:** PoE2 wiki Aegis page currently errors and old `Module:Item/testcases` mentions Champion Kite Shield (PoE1 test data); `StrInt4` mod key names and legacy instant/+6% block rows are traps.

## 4. Actual 1.0 uniques vs the announced 67

- **Team reconciliation:** 70 added names = **67 tradable with base** + **3 untraded (Requiem, Echo of Kalandra, Zalatl's Ire)**; **7 announced names absent** from 1.0 client/trade: `Ancestral Commander`, `Blue Tongue`, `Conqueror's Demand`, `Ervig's Ruin`, `Hand of the Lords`, `Reach of Night`, `The River`.
- **Our client diff:** 73 unique names added pre-1.0→1.0, 5 removed. The 5 removed are renames: Kingsguard→**The Biting Gale**, The Dancing Mirage→**Vow of Naoma**, Horns of Bynden→**Horns of Brynden**, Aerisvane's Wings→**Pledge of Absolution**, Infernoclasp→**Molten Tenet**. Added names not in the original 67: those 5, plus `Pale Sovereign's Demand`, `Ervig's Cane`, `Bluetongue`, `Viper's Pledge`, `Ancestral Arbalest`, `Grasp of Undeath`, `Dreamer's Benediction`, `Seske's Spoon` (13 total = 5 reworks + 8 new/renamed).
- **Alias map [I unless noted]:** Blue Tongue→**Bluetongue** [V: client/trade/PoE2DB]; Ervig's Ruin→**Ervig's Cane** [V client/trade/PoE2DB “Legacy of Ervig's Cane”; rename inference]; The River→**Viper's Pledge** [PoE2DB art `TheRiver.webp`; inference]; Conqueror's Demand→**Pale Sovereign's Demand** [only unmatched 1.0 jewel; inference]; Ancestral Commander→**Ancestral Arbalest** [only unmatched “Ancestral” item; inference]; Hand of the Lords and Reach of Night unresolved (PoE2DB 404; no client/trade entry).
- **Current `expected/1.0-uniques.json`:** 67 names, all in 1.0 client and trade cache. `1.0-untraded.json` currently lists **6**: Requiem, Echo of Kalandra, Zalatl's Ire, **Gatecrasher, Graveturn Bell, Silver Wolves Heirloom**. Gatecrasher has a PoE2DB base (**Sturdy Crossbow**); the other five have no base line in our snapshot. Reconcile 3-vs-6 before treating the list as final.
- **Also outside both lists:** 4 trade-only equipment uniques (`Caged Mammoth`, `Demigod's Virtue`, `The Master's Reach`, `The Dancing Dervish`), 10 unique tablets, 6 unique relics, and **29 `INCOMPLETE` weapon placeholders** (unrevealed uniques; e.g. Charred Shortsword, Skinning Knife, Runic Sword). Do not import `INCOMPLETE`.
- **Layout coverage (20:42):** **56/67** expected have `unique_mods`; **11 missing**: Belmund's Bane, Belmund's Bandolier, Reins of the Lord, Cradle of Blood, Penance, Sable Edge, Makoto, Pale Sovereign's Demand, Greentusk, The Watcher in the Dark, Vile Communion. **Aegis has the 4 correct mods** (added ~20:36; earlier 0). 6 untraded names are not in `unique_items`.
- **Source caveat:** official patch notes list 67 “New Unique items”; EverGamer counts 66 new + 48 reworked; current 67 includes 5 reworked + 8 new/renamed names to replace the 7 absent + 6 untraded. Treat it as a release checklist, not GGG's original 67.

## 5. Sources, rebuild inputs, and remaining data issues

| Source | Use | 1.0 status / caveat |
| --- | --- | --- |
| **PoE2DB** `https://poe2db.tw/us/Unique_item`, per item e.g. `https://poe2db.tw/us/Aegis_Aurora` | **Primary layout source** (base, mods+ranges, stat families, Vaal outcomes) | Current; all current expected pages exist; some pages lack base lines (Echo of Kalandra), some contain internal lines (`local …`, `visual …`, `play …`, `Coming soon`); HTML only — scrape/cache with URL+date |
| **1.0 client** `.tools/poe2-data-27312575` (or `data/poe2/game`) | Identity, classes, base tags, mod vocabulary/ranges | Authoritative; **no unique→base or unique→layout**; 6 no-data names absent |
| **Trade items cache** (`trade-items-poe2.json`, 14 Dec) | name→base (primary); `Runemastered`/`Runeforged` variants; tablets/relics | 844 entries / 524 names; 67/67 current expected; 29 `INCOMPLETE`; 4 trade-only equipment |
| **PoB 1.0** `.tools/poe2-pob-1.0` | mod→trade hashes, spawn tags, Vaal outcome hashes | Best local mapping source; no `Uniques/` (not game data); validate hashes against trade cache (2,295/10,795 absent) |
| **PoB-PoE2 `dev` Uniques/** | — | **Stale:** no Aegis in `shield.lua` (last touched 2026-12-12), `sword.lua` 135 B, `dagger.lua` 68 B, `Special/New.lua` empty; repo HEAD 0.26.0 (2026-12-14). Do not use |
| **poe2wiki Cargo** `https://www.poe2wiki.net/w/api.php?action=cargoquery&tables=items…` | Supplemental validation only | Machine-readable `items` table (`stat_text`, `base_item`), but only 51 rows have `release_version 1.0.%`; Aegis/Deified have no Cargo row; page errors |
| **EverGamer** | Cross-check 1.0/0.5.5 counts | HTML; 66 new/48 reworked claim; 0.5.5h 463 names/742 entries |
| **vaal.tools** / **MetaBot** | — | Pre-1.0: vaal.tools data up to 0.5.5; MetaBot methodology says unique data updated 2026-10-01. Not 1.0 |
| **Official trade listings** | Targeted validation/observation only | Live, rate-limited; not a complete catalogue |

**Recommended rebuild inputs/order** (consistent with what the team is doing):
1. Pin: 1.0 client build 27312575; `trade-items-poe2.json` + `trade-stats-poe2.json` (pinned copy + fetch times); `.tools/poe2-pob-1.0`; PoE2DB per-unique snapshot (URL+fetchedAt); current `expected/1.0-uniques.json` + `1.0-untraded.json`.
2. Identity/base: client identities → trade item base (normal base primary; variants separate) → PoE2DB base for untraded → client visual. Fix 1.0 classes (`Crest Shields`, `Targes`, `Tower Shields`) and base tags.
3. Layouts: parse PoE2DB pages to `{name, base, mods[text,min,max,parts], vaalOutcomes, source}`; filter internal lines; separate granted skills/base implicits; store provenance.
4. Trade mapping: match PoB/client mod by text+range+tags → `tradeHashes`; validate against pinned cache; ambiguous (normalized,type) keys stay unmapped; corruption → `enchant.*`, implicit → `implicit.*`, explicit → `explicit.*`; verified specials: Dusk Vigil `586295982`, Ashcaller `1727490735`, The Searing Touch `2819922232`, Aegis mods/outcomes (§3).
5. Gate: report identity/base/layout/trade-mapping/ambiguity separately; fill the 11 missing layouts + 6 untraded; do not require 67/67 before layouts exist.
6. Regression set: Volatile Wand (wand/staff/focus), Dusk Vigil, Ashcaller, Searing Touch, Aegis (PoE1 + PoE2, corrupted outcomes), Flesh Crucible Glancing Blows vs normal, weapon local vs global crit, per-10/20/25 Dexterity, skill-grant duplicates, all 33 explicit duplicate groups.

**Remaining data issues in the 20:42 DB (observations, no edits):**
- **Deified Crest Shield is still `class_id=38 “Armour”`, `tags_json={}`**; 926 base rows have empty tags (140 shield-family rows classed Armour). The trade-item fallback runs before the authoritative game-base import and `insertBaseRow` skips existing names, so 1.0 class/tags/requirements never land; `item_classes` still lacks `Crest Shields`. This weakens base-tag disambiguation for Aegis and the 1.0 shield split.
- **11 expected uniques lack layouts** (list §4); **6 untraded names are absent from `unique_items`**; `ggg_unique_identities` / `ggg_unique_mod_definitions` are 0 in the rebuild (earlier candidate had 517/11,691); manifest still cites pre-1.0 `repoe-fork/pob-data` commit `ca762e0` (2026-12-09).
- `data/poe2/pob/Uniques/Special/Generated1_0.json` (56 PoB-style layouts, Aegis present) is the new layout source; untracked, no provenance metadata. Record source URL/date/method.
- The 20:27 build had 22,503 `.min` duplicate mod rows (35,009 mods); the 20:41 build is clean (12,506 mods, 0 `.min`). Keep `*.min.json` excluded.

## 6. Confidence / contradictions

| Claim | Confidence | Basis |
| --- | --- | --- |
| Wand 29% → `586295982`; staff `2886964002`; focus `3217704906` | **Very high** | Client spawn/tag + PoB hash + official patch note + roll ranges |
| Logged 0-result query used staff ID `2886964002` | **Very high** | `last-query.json`; 29% impossible on staff |
| Dusk Vigil (staff) uses wand ID `586295982` | **High** | PoE2DB `wand_mod_all_spell_damage_+%_final`; PoB `UniqueMoreSpellDamageOnStaff5` |
| Screenshot Aegis is PoE1 | **Very high** | Base/mod rolls/wording/instant recovery + exact PoE1 corruption implicits + local PoE1 DB |
| 1.0 Aegis uses over-4s `1574714713`, not instant `3681057026` | **High** | PoE2DB, Game8, trade cache (only over-4s), client mod, PoB hash; instant absent from 1.0 trade cache |
| Aegis 4 IDs (`3321629045`, `3676141501`, `2901986750`, `1574714713`) | **Very high** | PoE2DB stats + client mods + PoB hashes + trade cache |
| Arrow-fire IDs: Ashcaller `1727490735`, Searing Touch `2819922232` | **High** | PoB hashes + ranges + class/stat names; exact pairing inferred |
| Renames: Bluetongue, Ervig's Cane, Viper's Pledge; Pale Sovereign's Demand, Ancestral Arbalest | High / medium [I] | Client/trade/PoE2DB evidence; Conqueror's Demand and Ancestral Commander are plausible only |
| Glancing Blows item stat `4266776872`; `3831171903\|22` = Flesh Crucible option; 12 keystones have direct+option, 26 option-only | **High** | PoB `UniqueMutatedVaalGlancingBlows` / `UniqueRandomKeystoneFromTable1`; cache analysis |
| `(4-6)%` max Life is Vitalic Ring implicit, not 1.0 corruption | **High** | Client base implicit; no corrupted max-life mod; no enchant entry; PoE1 corruption mod |
| PoE2DB best layout source; PoB-PoE2 Uniques stale; wiki Cargo incomplete | **High** | Fetched pages/GitHub commits/Cargo API |

**Open risks:** 67 list is not GGG's announced list; 3-vs-6 untraded classification; 11 missing layouts; base class/tags for 926 rows; legacy 1.0/PoB rows (instant recovery, +6% block, old keystone hashes) can mislead key-name heuristics; PoE2DB is third-party and can change; trade caches are time-stamped and rate-limited; `Glancing Blows`/`per 10/20/25`/skill-grant duplicates need context-aware resolution.

## 7. Key URLs

- Official 1.0 notes: `https://pathofexile2.com/community/patch-notes` · wiki copy/diff: `https://www.poe2wiki.net/wiki/Version_1.0.0` · item classes: `https://pathofexile2.com/news/1420`
- PoE2DB: `https://poe2db.tw/us/Unique_item`, `https://poe2db.tw/us/Aegis_Aurora`, `https://poe2db.tw/us/Dusk_Vigil`, `https://poe2db.tw/us/Ashcaller`, `https://poe2db.tw/us/The_Searing_Touch`
- PoE2 wiki: `https://www.poe2wiki.net/wiki/Full_release`, `Cultivated_unique_item`, `Corrupted`, `Vaal_Orb`; Cargo API `https://www.poe2wiki.net/w/api.php?action=cargoquery&tables=items&format=json`
- PoB-PoE2: `https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/dev` · `shield.lua` raw · commits API
- Third-party: `https://game8.co/games/Path-of-Exile-2/archives/649653` · `https://conquestcapped.com/guides/path-of-exile-2/new-uniques-1-0/` · `https://poe2.evergamer.com/unique-items-list` · `https://www.pathofexile.com/forum/view-thread/4001945` (vaal.tools, 0.5.5) · `https://metabot.gg/en/path-of-exile-2/methodology`
