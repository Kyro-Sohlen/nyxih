# Exiled Exchange 2 price-check parity audit

Source checkout: `.tools/Exiled-Exchange-2` (github.com/Kvan7/Exiled-Exchange-2).

## Verified implemented in Nyxih

- independent, data-driven greedy multi-line official-stat matcher
  (`src/main/trade/stat-sequence.js`): tries the current printed line, then
  cumulative spans of up to eight lines against the live/offline cached
  official trade-stat index; consumes a matched span as one stat and preserves
  unmatched lines in order;
- wrapped modifiers, Timeless Jewel tribute/conquest blocks, wrapped runes and
  other multi-line stat templates resolve without per-item regexes or
  parser-side continuation guesses; the old Timeless-specific resolver and
  parser merge special cases were removed;
- `— Unscalable Value` is carried as a roll property of the joined stat (the
  suffix is stripped before matching), not as a reason to skip it; Greentusk's
  three-line Parried block becomes one enabled presence filter with no numeric
  bound;
- simple singular/plural unit variants are tried against the official index
  (for example printed `seconds` vs official `second`), and trailing
  `(Global)` templates are tried when the clipboard omits that qualifier;
- literal constants are preserved before generic placeholder matching
  (`per 20 Dexterity`, `for 10 seconds`, `100% Arcane Might`, crucible Tier);
  this prevents different official stats from colliding on an all-`#` key;
- opposite polarity wording (`increased`/`reduced`, `more`/`less`,
  `faster`/`slower`, `gain`/`lose`) is recognized and the query value is
  negated when the printed wording is the inverse of the official stat;
- annotated families stay strict across joined spans too (`(desecrated)`,
  `(implicit)`, `(rune)`, etc.), while only an exact official match may bridge
  inconsistent parser-guessed unannotated explicit/implicit families;
- source-tagged headerless lines (`(enchant)`, `(rune)`, `(added rune)`, …)
  are accepted before the first advanced header; `(added rune)` maps to the
  Rune trade family;
- veiled placeholders (`Desecrated Prefix` / `Desecrated Suffix` under a
  `Veiled` header) are recorded as veiled, excluded from stat text, and sent
  with the trade site's veiled flag rather than searched as Desecrated stats;
- plain explicit modifiers on Relic bases resolve in the Sanctum trade family
  (PoE2 and PoE1), and the exclusivity-aware resolver picks the Sanctum twin
  when both families share the same text;
- PoE2 Tower Shields, Crest Shields and Targes use their dedicated official
  trade categories; PoE1 Memories and Sanctified Relics map to `memoryline`
  and `sanctum.relic`; cluster-jewel queries use `jewel.cluster`;
- PoE2 crossbows emit the EE2-style NOT group for
  `implicit.stat_3663551379` (`Cannot load or fire Ammunition`), except for
  Trarthan Cannon itself;
- same-type official stat IDs with identical text are OR-merged in a count
  group instead of silently taking whichever ID appears first (this covers
  context-split twins such as Spirit/Dazes/Mana-on-Kill, though it does not
  yet select the context-exact ID);
- EE2-style context selectors now choose exact twins where the rule is explicit:
  `#% increased Spirit` by Sceptre, `Dazes on Hit` by weapon class, `# to
  Spirit` rune on Body Armour, the random Shrine buff by Two Hand Mace, and
  Blinded Presence by the two unique names;
- additional EE2 `select` twins are context-exact: weapon vs non-weapon
  Attack Speed, Critical Hit Chance, Accuracy and all Attributes; armour vs
  other Armour/Evasion/Energy Shield/Block; Flask/Charm Duration; and
  Overseer Tablet vs general additional Essence/Shrine; Belt vs non-Belt
  `Has # Charm Slot(s)`; Shield `Recover #% of maximum Mana on Kill` vs the
  Jewel-suffixed twin; and the non-stacking Rarity of Items found line for
  Body Armour/Gloves vs other items; and Grants Skill Lightning Bolt (Amulet),
  Blink (Body Armour) and Decompose (Boots) context-exact skill stats;
- a matrix `tradeStatId` hint is no longer allowed to override a conflicting
  context selector. This fixes Idol of Uldurn's Amulet `13% increased Spirit`
  using `explicit.stat_1416406066` (the non-Sceptre twin) instead of the
  Sceptre `explicit.stat_3984865854`;
- current game wording `#% to amount of Damage Prevented by Deflection` is
  recognized as the official `Prevent #% of Damage from Deflected Hits` stat
  `explicit.stat_3552135623`; signed rolls are kept (The Biting Gale's
  `-10%` line is now a `-10` filter instead of unmatched); the conditional
  `if you haven't Deflected a Hit Recently` wording maps to the rune conditional
  Prevent stat with its sign inverted;
- common worded fixed values (`Always Poison on Hit`, `Blind Enemies on Hit`,
  `Avoid <element> Damage from Hits`, `Gain a Power Charge on Critical Hit`)
  and the remaining EE2 English 100%-chance wording aliases (Maim, Fork,
  Exposure, charge gain, damage reduction, map Breach/Abyss wording, Infusion
  conversion and others) resolve to their official stat with value 100;
- pseudo aggregation now also recognizes Strength, Dexterity, Intelligence,
  all-Attributes, increased maximum Energy Shield, increased Movement Speed
  and elemental+Chaos combination resistances (matching EE2's pseudo ids);
- PoE2 attribute-to-life/mana contributions are aggregated when the required
  `# to maximum Life`/`# to maximum Mana` source exists: Strength (and
  Strength hybrids/all Attributes) adds 2 Life per point, Intelligence (and
  Intelligence hybrids/all Attributes) adds 2 Mana per point; the primary
  attribute rows remain queryable;
- item-level `Sanctified` (PoE2) and `Mirrored` flags are parsed and sent as
  true misc filters (`misc_filters.filters.sanctified` / `.mirrored`) when the
  clipboard carries them;
- normal (white) PoE2 Charms now default-enable every resolved implicit filter,
  matching the category-style all-filters behaviour for Charms;
- flask enchant rows are excluded from the default selection unless the
  flask carries the Enkindling-style `Gains no Charges during Effect` enchant
  (`enchant.stat_4123533923`); a flask above 20% quality now starts with the
  minimum-quality filter enabled, while exactly 20% stays shown but unticked;
  explicit caller quality values always win;
- cluster-jewel passive-count brackets follow the current optimal-count rules:
  4 → [4,5], 5 exact, 2/8/9 exact, and 3/6/10/11/12 are minimum-only brackets
  (the existing iLvl-84 high-base pin logic is retained);
- trailing advanced option text in parentheses (for example a Timeless
  tribute ending `Amanamu(Amanamu-Ulaman)`) now falls back to the exact
  official optionized stat stem after the full parenthesised text fails;
- `defaultAllSelected` is now a false-by-default Price Check setting wired
  through Settings → main IPC → `priceCheck`; when enabled every resolved stat
  filter is selected, matching EE2's opt-in behaviour;
- annotated families, unknown lines and unsupported classes stay visible;
  combined optionized Timeless IDs retain numeric value bounds; all resolved
  filters are enabled for jewels/flasks/charms/relics;
- permanent regressions cover Heart, Megalomaniac, Undying Hate, Heroic
  Tragedy, Pale Sovereign variants, rare Time-Lost jewels, wrapped
  unique/rune stats, five-mod Heart copies, Greentusk, veiled placeholders,
  headerless enchants, Relic promotion, category mappings and polarity queries;
- live dictionary audit at 2026-12-24: PoE2 **9528/9528**, PoE1
  **18459/18459**, zero missing/stale; newly published PoE2 Allocates option
  IDs were imported into the local matrix dictionary, including the four
  Strike True / Sanguine Rite explicit+crafted IDs found at 1.0.91. The
  1.1.5–1.1.13 gates picked up 36 newly published PoE2 stats (explicit and
  fractured `Allies in your Presence Regenerate # Rage per second…` and
  `skill.kinetic_overload`, plus a further 31 entries) and rebuilt the local
  matrix dictionary.

## Dictionary round-trip check (2026-12-23)

- Every cached official stat template was passed through the exact resolver in
  its own family (`#` → `10`, no item context) for both games.
- **PoE1 (18,678 entries):** every real item-stat template resolves to itself
  or to an OR-equivalent official twin. The only remaining non-self results
  are 29 `pseudo.*` group-only virtual templates (pseudo groups are not item
  mod types; they are query aggregates), so PoE1 source-template handling is
  clean on this check.
- **PoE2 (9,557 entries):** the only remaining non-self results are the 21
  context-selector twins (Spirit, Dazes, weapon/armour, Charm Slot, Grants
  Skill and similar) plus one pseudo virtual template. With the appropriate
  item context these resolve to the expected twin (covered by the context
  regressions); a nil context intentionally falls back to the general twin.
- Two additional fixes from this check: duplicate alternatives now OR-merge
  every same-literal canonical template (case/optional-plus punctuation
  variants such as block chance), and the socketed-support special resolver
  respects the requested source family (implicit/scourge instead of always
  falling back to explicit).

## Second stat-handling re-audit (1.1.4)

- **PoE2 class-qualified durations fixed:** Flask and Charm prints of
  `#% increased Duration` now look up the official `(Flask)` / `(Charm)`
  templates and select the correct id by item class (`Life Flasks`, `Utility
  Flasks`, `Charms`). Other classes no longer borrow the Charm id. The old
  synthetic test had used fake bare texts; it now uses the authentic official
  suffixed templates.
- **PoE2 tablet selectors completed:** non-Overseer `Map contains an additional
  Strongbox` / `Azmeri Spirit` now resolve to the bulk-count stats
  (`3240183538` / `358129101`); Overseer Tablets keep the powerful-map-boss
  twins (`3040603554` / `775597083`).
- **PoE2 tablet selectors added:** Tablet items (EE2's internal category is
  `TowerAugment`) select the tablet-specific Experience/Gold/Rarity stats
  (`57434274` / `1276056105` / `2306002879`), while ordinary map items use the
  general twins. In 1.1.12 the clipboard class `Tablet`/`Tablets` is also
  recognised directly; the earlier check only named the internal category.
- **PoE2 negated alternate wordings:** added six EE2 negate matchers plus the
  Mana-on-Block twin — Lose Life/Mana on Block, Lose maximum Life on Kill,
  "treat Fire/Cold/Lightning Resistance as higher", Removes Life per Enemy Hit,
  fewer enemies to be Surrounded, and shorter Perfect Timing window. They
  resolve to the official positive-wording stat with a negative roll.
  The next passes added a curated alias table for 49 further area-mod alternate
  wordings (e.g. `#% reduced Pack Size` → official `#% increased Pack Size in
  Map`, with negated rolls), then mapped the five numberless luck/unlucky
  wordings as presence stats and the one `up to 100%`-suffix wording. The
  733-matcher probe now has **zero exact misses**.
- **PoE1 pseudo totals:** `+#% to All Resistances` now contributes 3× to
  total Elemental Resistance and 1× to total Chaos Resistance; single-element
  + Chaos hybrids contribute to both pseudo totals; all-Attributes and
  Strength/Dexterity/Intelligence hybrids feed the individual attribute
  totals; PoE1 Strength/Intelligence now add 0.5 Life/Mana per point to total
  Life/Mana when the direct stat exists (PoE2 keeps the 2× multipliers).

- **Local-stat matrix-hint fix (1.1.10):** a unique-layout/matrix `tradeStatId`
  for a weapon no longer bypasses the local-aware resolver when it points at
  the non-local twin. Twyzel's `Adds 7 to 15 Physical Damage` now resolves to
  local `explicit.stat_1940865751` (and lists), not global
  `explicit.stat_960081730` (which returned zero). The guard applies to all
  weapon-local stats: damage, speed, accuracy and leech.

- **Choice-flag/UI cleanup (1.1.11):** patch-history variants (`Current`,
  `Pre x.y.z`, bare version labels) are no longer treated as random choice
  options. Twyzel's current modifiers are all `choice: false`; genuine random
  pools (Zana's Ingenuity, Tombfist option rows, etc.) remain `choice: true`.
  The yellow `choice` badge was removed from the price view; the internal flag
  still drives default selection and unique relaxation.

- **Wording and tablet-roll follow-up (1.1.12):** 113 positive alternate
  wording templates now resolve (the EE2 matcher probe drops from 190 to 77
  unresolved strings). Tablet-class selectors now match the real clipboard
  class, and tablet modifier filters clamp the better side to the printed roll
  (widen steps still drop to band floors). The initial two-sided clamp was a
  mistake, corrected in 1.1.15: the reference `searchInRange=0` creates a
  default roll range of value=value, but `filterFillMinMax` only keeps the
  better side, so positive tablet mods send a minimum with no maximum.

- **Wording follow-up (1.1.13):** added 33 one-placeholder → presence-template
  aliases (mostly map/tablet and skill/impale/exposure wordings) and 7 fixed
  value mappings (No Physical Damage −100, No Strength Requirement −100, curse
  magnitudes zero −100, cannot inflict Bleeding 0, second Instilled Modifier 1,
  additional/fewer Curses ±1). The EE2 matcher probe is now **37 unresolved
  strings out of 5,491**.

- **Wording follow-up (1.1.14):** added 9 exact wordings (wind-ground variants,
  Opening Blows full official text, flask no-charge text, damage-of-enemies
  luck). The matcher probe is down to **28 unresolved of 5,491**: **8 have no
  trade stat in EE2 at all** (3 grant-skill lines and 5 logbook-faction
  labels), leaving **20 with a trade target** (12 jewel-color socket options,
  4 multi-placeholder wind-chance lines, and 4 exotic local/unique lines).
  Tablet live validation: the rare Ritual sample's exact-roll request returned
  0, while individual filters returned thousands and widen level 1 returned 21.

- **Wording + tablet clamp correction (1.1.15):** added the flask charge-use
  alias, leaving **27 unresolved of 5,491** (8 no trade IDs, **19 with trade
  targets**). Corrected the tablet positive-roll default: minimum = printed
  roll, maximum remains open (negative rolls get the max clamp only). This
  allows better 27–35% tablet rolls to match a 26% sample.
- **Advanced Grants Skill filter (1.1.15):** headerless `Grants Skill:` lines
  are no longer discarded in advanced item text. They become `skill` modifiers
  and resolve to their skill stat (e.g. `Grants Skill: Level 20 Chaos Bolt` →
  `skill.chaosbolt`, enabled, min 20). Regression added.

- **Multi-placeholder wording aliases (1.0.1201 batch):** added
  special handlers for Facebreaker's Fire→Physical wording, Gemini Surge's
  plural-to-singular Cold/Fire wording, and current Runic Ward Guard wording
  (drops the percentage placeholder and keeps seconds). The matcher probe is
  now **24 unresolved of 5,491**: 8 have no trade IDs, and **16 with trade
  targets remain** — 12 jewel-color socket options and 4 multi-placeholder
  wind-chance lines. Suite 798 tests.

- **Final wording pass (1.0.1202 batch):** the 12 jewel-color
  socket wordings (Emerald/Sapphire/juggling variants) and 4 multi-placeholder
  Wind Skills chance variants now resolve to their official single stats
  (`explicit.stat_853326030` and `explicit.stat_1555892157`). The matcher probe
  is **8 unresolved of 5,491, and all 8 have no trade stat IDs at all**
  (3 Grants Skill labels + 5 logbook-faction labels). Every matcher string with
  a trade target now resolves in the no-context probe. Suite 800 tests.

### Filter/parser diff findings after 1.1.15 (open)

- ~~EE2 replaces any matching source with its pseudo filter, including a single
  explicit maximum-Life roll, movement implicit, or single resistance line;
  Nyxih still requires multiple sources for many pseudo rules.~~ — implemented
  in 1.1.18 for EE2's listed pseudo rules; attack speed and physical damage
  remain multi-source because EE2 keeps those rules commented out.
- ~~Nyxih has attack-speed and increased-physical-damage pseudo rules that EE2
  keeps commented out; those can merge distinct local/global explicit IDs.~~ —
  both rules are now PoE1-only in the 1.0.1200 batch below.
- ~~EE2's per-element resistance pseudos (`total Fire/Cold/Lightning`) are not
  implemented; Nyxih only has the generic total-elemental sum.~~ — exposed as
  secondary pseudo totals in the 1.0.1201 batch. The all-element
  minimum pseudo follows in that batch too.
- ~~Same-text optionized entries are OR-merged; EE2 selects the parsed option
  (`tradeId|option.value`) for allocations and same-text level options.~~ —
  post-1.0.1202: the two unambiguous PoE2 allocation collisions (`Allocates
  Strike True` → `|45177`, `Allocates Devastation` → `|48006`) now choose the
  EE2 option ID instead of OR-merging the legacy duplicate. The three
  same-text skill-level collisions now pick EE2's first matcher value
  (Skeletal Sniper → `|160`, Herald of Blood → `|186`, Tamed Companion →
  `|193`). The remaining PoE1 curse-effect duplicate (`Added Small Passive
  Skills grant: 2% increased Effect of your Curses`) now picks APT's option
  **55** instead of OR-merging 25/55; APT's en stats table names that exact
  option ID. All current optionized same-text collisions are therefore
  resolved.
- Rare/magic roll defaults were ported for PoE2 non-unique non-pseudo rows
  after 1.0.1204: `groupMin` now uses EE2's exact-preset **2%** range
  (`floor(roll - abs(roll)*0.02)`, clamped to band floor) and the Tier-1
  high-roll-to-exact shortcut is disabled for those rows. Relic/Tablet rows
  keep EE2's zero-range exact floor. Updated four old 5% expectations
  (e.g. roll 15 → min14, roll 10 → min9). PoE2 non-unique non-pseudo rows
  also use the configured **10%** active-pseudo range for pseudo rows now
  (roll22 → min19; updated cold-ring regression). PoE2 non-corrupted uniques
  now use EE2's 10%-of-range-width default (roll74 on 50–75 → min71;
  perfect roll unchanged) and no longer pin high rolls exactly. Added a
  regression; suite 819. All PoE2 pseudo rows (including unique, relic and
  tablet items) now use EE2's active-preset 10% range before unique-specific
  handling (roll 90 → min81); added assertions. Still open: corrupted-unique
  caps/formula edge cases.
- ~~PoE2 property labels `Spirit:`, `Block chance:`, `Runic Ward:` and
  `Reload Time:` are not parsed yet~~ — resolved in 1.1.16 below.
- ~~Classless `Rarity: Gem` Meta Skill Gems lose `Level:`, are priced as active
  gems and can treat the instruction paragraph as a modifier.~~ — parsing
  resolved in 1.1.17 below.

- **PoE2 property labels (1.1.16):** `Spirit:`, `Block chance:`, `Runic Ward:`
  and `Reload Time:` now parse. A printed Spirit total becomes the default
  enabled `equipment_filters.filters.spirit` property (sample 152 → min 144),
  and the local `#% increased Spirit` roll is suppressed while that property is
  present (EE2's `removeUsedStats`). Block chance feeds `item.block`, Runic Ward
  feeds `ward`, Reload Time is an optional disabled property with a maximum
  (0.60 → 0.61) so lower is treated as better. Regression added.

- **Classless Meta Skill Gems (1.1.17):** a `Rarity: Gem` clipboard without
  `Item Class` is inferred as `Meta Skill Gems`; its `Level:` property now
  reaches `gemLevel` (fixture: 14) and descriptive paragraphs are no longer
  parsed as modifiers. Trade category is `gem.metagem`. Regression added;
  the old `Mirage Archer` fixture is no longer present in the current official
  matrix/trade data, so only the parser regression is live-verifiable.

- **Single-source pseudo replacement (1.1.18):** for PoE2, a single matching
  source now becomes the EE2 pseudo filter for total life/mana/energy shield,
  strength/dexterity/intelligence/all attributes, increased maximum energy
  shield, increased movement speed, total elemental resistance and total chaos
  resistance. Attack speed and increased physical damage remain multi-source
  because EE2's rules are commented out. The existing single-Life regression
  was updated to expect `pseudo.pseudo_total_life` for a plain explicit roll
  (roll 37); suite stays 791 tests.

### APT PoE1 audit findings (round 6, open)

- ~~APT's active default for an ordinary rare is the pseudo preset: exact
  numeric affixes start disabled, with pseudo totals/properties enabled.
  Nyxih's `selectRareDefaultIds` still ticks T1–2 explicit affixes and
  non-explicit numeric families, so its default search can be much tighter
  than APT.~~ — implemented in the 1.0.1200 batch below.
- ~~APT defaults total Chaos Resistance on (except a single crafted source).
  Nyxih only always-enables total elemental resistance, total life and uses
  remaining; total chaos stays unticked from one ordinary explicit.~~ —
  implemented in 1.1.19 below.
- ~~APT's PoE1 default stat range setting is 10% of the roll; Nyxih uses 5% and
  its T1 high-roll-to-exact shortcut. Example 70–79 band roll 78: APT min 70,
  Nyxih min 78.~~ — implemented in 1.0.1200 below.
- ~~APT unique non-perfect rolls use 10% of the range width; Nyxih high-roll
  exact shortcut or 3% of value. Example band 50–75 roll 74: APT min 71,
  Nyxih min 74.~~ — implemented in 1.0.1200 below.
- APT merges equivalent wording groups into count(min 1) ORs and divides or
  converts values (Recovery applied Instantly, Instant Recovery, flag merges,
  poison/percentage conversions). Nyxih resolves only its primary ID.
  Source-traced example: APT's `en/stats.ndjson` uses a `percent-merge` group
  for `#% of Recovery applied Instantly` (explicit.stat_2503377690) plus the
  value-100 matcher `Instant Recovery`; EE2 instead keeps
  explicit.stat_1526933524 for the plain Instant Recovery flag. This is an
  APT-only merge transform and was not ported in the 1.0.1202 batch.
  Post-release work now handles the plain `Instant Recovery` matcher the APT
  way: the primary becomes explicit.stat_2503377690 with value 100; the flag
  stat explicit.stat_1526933524 is an unvalued OR alternative like APT's
  `{empty_if_100}`. The percent and flag merge groups are now both covered;
  other APT stat `select`/`trivial-merge` groups are still only partially
  audited.
APT's `en/stats.ndjson` currently has 16 resolver groups: 11 `percent-merge`
and 5 `flag-merge` (plus `trivial-merge`/`select` groups). All 11
percent-merges now have their plain-matcher explicit path ported, each with a
value-100 primary and an unvalued `{empty_if_100}` alternative. This includes
the same-text ambiguous cases (Flammability, Temporal Chains, Chaos Damage
bypass), handled by explicit primary/flag IDs. Cross-type merges pick the
primary regardless of the flag source's family. All 5 flag-merges are now
ported too: when the exact flag roll matches (Maximum Effect of Shock 40,
Fire Burst level 20, Frozen enemy damage 20%, Ignite immunity 4 seconds,
Shock spread 1.5 metres), the value stat becomes primary with the flag stat as
an unvalued `{empty}` OR alternative. Other rolls resolve the value stat
without the flag merge.
- APT unique preset classification (Variant/fixedStats and hiding non-corrupted
  unique implicits) is only partially ported: the implicit hiding landed in the
  1.0.1202 batch; the Variant/fixedStats row classification remains
  open and was source-traced. Source detail (round 12): in
  `calculatedStatToFilter`, all calculated stat rows start `disabled:true`
  except `stat.trade.option` (enabled, tagged Enchant for enchants else
  Variant) and NotComparable rows without oils (enabled, tagged Variant unless
  Enchant). Unique explicit rows get tag Variant when `unique.fixedStats`
  exists and excludes the statRef, or when fixedStats is absent and the source
  modifier has a prefix/suffix generation; uniquely tagged Enchant keeps its
  separate handling. `finalFilterTweaks` then enables every
  Variant/Foulborn/Vestigial row (`filter.disabled=false`), so unique default
  enabling is not simply EE2's <=3 visible-row rule. The existing Nyxih
  unique selector is still the old visible-window/exact selection and needs a
  larger careful port.
  Post-1.0.1202 data step: extracted APT's `unique.fixedStats` metadata for
  **49** unique names into `data/poe1/apt-unique-fixed-stats.json`. This gives
  the eventual selector the fixed-stat allow-list without adding an APT
  runtime dependency.
  Name validation against the local PoE1 unique DB: **37/49** match directly;
  12 are not DB rows (`Forbidden Shako`, `Megalomaniac`, `Pearl of Tsoatha`,
  `Precursor's Emblem`, `Replica Dragonfang's Flight`, `Skin of the Lords`,
  `Sublime Vision`, `The Balance of Terror`, `The First Crest`, `Twisted Wish`,
  `Vorana's March`, `Watcher's Eye`). The selector must look these up by the
  parsed item name rather than relying only on the unique DB join.
  Selector integration (post-1.0.1203 main): for metadata-known PoE1 uniques
  with >3 visible rows, explicit rows whose stat text is absent from fixedStats
  are now ticked and fixedStats-listed explicit rows stay unticked (optionized
  rows and the <=3 visible-row rule stay enabled). Zana's Ingenuity regression:
  5 ticked → **3 ticked** (Attack Speed, cannot be Penetrated, Unaffected by
  Burning Ground); fixed max ES and all-resistances stay unticked. Uniques
  without fixedStats metadata now also take the APT path: with no allow-list,
  their explicit only groups are all ticked when >3 visible rows (matching
  APT's generated prefix/suffix → Variant → enabled rule). Still open:
  NotComparable/Foulborn/Vestigial tagging and exact validation of which
  non-fixed explicit rows APT would treat as having no generation metadata.

- **APT total Chaos Resistance (1.1.19):** in PoE1 a single explicit, implicit
  or hybrid Chaos Resistance source now resolves to
  `pseudo.pseudo_total_chaos_resistance` (never to elemental resistance). The
  rare/magic default selector ticks that pseudo for PoE1 except when it comes
  solely from one crafted modifier. Updated the old "stays specific" test and
  added the default-selection regression (suite 792 tests).

- **APT PoE1 roll defaults (1.0.1200):** when `item.game === 'poe1'`, default
  non-unique bounds use 10% of the roll (floor, clamped to band floor) and
  unique non-perfect bounds use 10% of the range width (band 50–75, roll 74 →
  71); a perfect unique roll stays exact. The T1 high-roll-exact shortcut is
  disabled for PoE1. PoE2 defaults remain 5%/high-roll exact. Added regression
  for rare, unique and pseudo rows; the old PoE1 tincture expectation changed
  from 81 to 76. Suite 793 tests.

- **APT PoE1 pseudo preset + PoE1 single-source pseudos (1.0.1200
  batch):** for ordinary PoE1 rares/magics (not uniques), the default now ticks
  only pseudo rows — life, elemental resistance, total chaos with its
  sole-crafted exception, and uses remaining. T1–2 explicit affixes and
  ordinary implicits start unticked, matching APT's active pseudo preset.
  PoE2 keeps its EE2 exact selection. The EE2 single-source pseudo list now
  applies to PoE1 as well (single ES, all-attributes, etc. are consumed into
  pseudos). Two old expectations changed: single ES is pseudo, All Attributes
  raw source is consumed, and the PoE1 +level rare row is present but starts
  unticked. Suite 794 tests.

- **PoE2 extra pseudo rules disabled (1.0.1200 batch):** attack speed and
  increased Physical Damage pseudo rules now require `game === 'poe1'`.
  PoE2 keeps the explicit IDs (two attack-speed or physical rolls still merge
  as one *explicit* stat, not `pseudo.pseudo_total_attack_speed` /
  `pseudo.pseudo_increased_physical_damage`). PoE1 behavior unchanged; added
  regression. Suite 795 tests.

- **Per-element resistance pseudos (1.0.1201 batch):** a Cold,
  Fire, Lightning or all-elemental resistance roll now also exposes a
  secondary `pseudo.pseudo_total_<element>_resistance` row: single cold 22
  gives Cold 22, all-elements 15 gives Fire/Cold/Lightning 15 each while the
  generic elemental total stays 45. Per-element rows stay unticked by default;
  the generic total remains the default. Added a pure regression; suite is
  797 tests.

- **All-element minimum pseudo (1.0.1201 batch):** added
  `pseudo.pseudo_total_all_elemental_resistances` synthesis using EE2's formula
  — all-resistance contributions plus the lowest individual element total (all
  15 + Fire 10 + Cold 20 + Lightning 30 → 25; all 15 only → 15; a single Cold
  22 and no other element produces no minimum row). Added regression; suite 799.

- **APT unique implicit hiding (1.0.1202 batch):** for normal
  (non-corrupted) PoE1 uniques, ordinary implicit-only groups no longer default
  tick, following APT's finalFilterTweaks. Corrupted uniques and unique jewels
  keep their implicits. Zana's Ingenuity now has 5 of 6 rows ticked (the base
  implicit unticked); updated that regression. The Variant/fixedStats half of
  APT's unique preset classification remains open. Suite 800.

- **Local-twin pseudo matching (1.0.1202 batch):** pseudo lookup
  and secondary contributions now strip a trailing `(Local)` before matching.
  Local increased Energy Shield/defence twins therefore feed their pseudo
  totals (single `+32 to maximum Energy Shield (Local)` → total Energy Shield
  32); a regression was added. Suite 801.

- **Tablet secondary-resistance guard (1.0.1202 batch):** the new
  per-element/all-element resistance pseudos are excluded from the endgame
  "tick every mod" pass. A Tablet with `+22% to Cold Resistance` now keeps the
  generic elemental total enabled and leaves the Cold-specific pseudo unticked;
  added regression. Suite 802.

- **PoE2 total Chaos Resistance default (1.0.1202 batch):** the
  default tick now applies to both games. PoE1 keeps the sole-crafted
  exception; PoE2 follows EE2 by hiding a sole augment source (an augment plus
  another source remains enabled). Added regression. Suite 802.

- **Crafted/desecrated default rows (1.0.1202 batch):** groups made
  solely of crafted or desecrated modifiers no longer auto-tick in the rare
  default selection. Ordinary Tier-2 explicit affixes still tick. Added a
  regression; suite 803.

- **PoE2 elemental caster-weapon DPS defaults (1.0.1202 batch):**
  Wands/Sceptres/Staves with elemental damage now tick Total DPS, and tick
  Elemental DPS when it is at least 15% of total. Physical DPS, attack speed
  and crit remain unticked for casters. Updated the caster weapon-default
  regression; suite 803.

- **Non-flask quality defaults (1.0.1202 batch):** quality >20 now
  defaults on for non-rare weapons/armour (and remains on for flasks even when
  rare); charms default on at quality >=10, and rare weapons/armour stay off.
  The same threshold is mirrored in the price window so the visible quality
  toggle matches the sent query. Added regression; suite 804.

- **Movement-speed pseudo default (1.0.1202 batch):** the movement
  speed pseudo now defaults on unless its only source is an implicit; explicit
  and mixed sources tick it. Added regression; suite 805.

- **Granted-skill default level gate (1.0.1202 batch):** granted
  skill rows now default only at level >=19; lower-level grants remain visible
  but unticked (EE2 finalFilterTweaks). Extended the Grants Skill regression
  with a Level 12 Chaos Bolt case. Suite 805.

- **Physical DPS category allow-list (1.0.1202 batch):** EE2 only
  defaults physical DPS for axes/swords/maces, bows, warstaves, crossbows,
  spears, flails and traps. Daggers, claws and talismans now keep the row
  unticked (Twyzel/Obsidian Dagger regression updated); PoE1 attack staves
  stay allowed by their warstaff tag. Suite 805.

- **Veiled rare/magic defaults (1.0.1202 batch):** PoE2 non-unique
  veiled items now default to their item level (`misc.ilvl` from the printed
  item level) instead of forcing `misc.veiled=true`; the veiled flag remains for
  unique veiled items. A live query for a rare ilvl 78 veiled ring produced
  19 listings with `ilvl:{min:78}` and no veiled flag. Added checks; suite 805.

- **Unrevealed modifier count (1.0.1202 batch):** unique PoE2
  veiled items now also send
  `pseudo.pseudo_number_of_unrevealed_mods` with the count of printed veiled
  prefix/suffix placeholders (fixture: 5), matching EE2's count alongside the
  veiled flag. Non-unique veiled items do not send the count. Suite 805.

- **PoE2 active pseudo-preset correction (1.0.1202 batch):**
  ordinary PoE2 rare/magic defaults now use the same `initUiModFilters`-style
  pseudo preset as PoE1 in the reference tool: raw explicit T1–2, ordinary
  implicits, crafted/desecrated and non-option rune/soul-core rows stay
  unticked. Optionized rows (`tradeId|N`) and granted skills at level >=19
  remain enabled. About eight old regression expectations were updated; suite
  is 806 tests with an added direct pseudo-preset regression. Uniques still
  retain the previous visible-window rule.

## Open parity gaps after this audit

- **PoE2/PoE1 default selection now uses the active pseudo preset (1.0.1202 batch):** ordinary rare/magic items tick pseudos (life,
  elemental/chaos resistance, movement, uses) plus optionized and max-level
  granted-skill rows; raw explicit tiers (even T1–2), ordinary implicits,
  crafted/desecrated rows and non-option rune/soul-core rows stay unticked.
  This corrects the earlier exact-style selection; the affected regressions
  were updated.
  Uniques with more than three resolved groups use the same exact rules;
  uniques with three or fewer groups enable every row (the reference
  visible-window rule). Property-row gates now follow the reference: Block
  and Runic Ward stay off by default, weapon attack speed/crit stay off,
  physical DPS is on only at >=67% of total DPS and elemental DPS at >=15%;
  attack-weapon Total DPS remains on. Parsed clean items now send the
  reference-style false state
  filters (`corrupted`, `mirrored` for normal/magic/rare, `sanctified` for
  PoE2 normal/magic/rare, and `fractured_item` when not fractured); the
  optional `defaultAllSelected` setting still selects everything.
  PoE1 ordinary rares/magics instead use the APT pseudo preset (pending
  1.0.1200 batch); uniques keep the visible-window rule.
- **Context selectors now cover the documented select groups.** EE2 `select`
  groups are context-exact (Spirit, Dazes, Shrine, Body-Armour rune, Blinded,
  weapon/armour, Flask/Charm, tablet, Rarity, Recover Mana on Kill, and
  Lightning Bolt/Blink/Decompose Grants Skill). Same-text IDs outside those
  groups still OR-merge rather than choosing an arbitrary ID; a conflicting
  unique-data matrix hint no longer overrides a context selector.
- **APT weapon/armour/tincture select contexts (post-1.0.1202):** added the
  remaining high-volume class-exact selectors: Impale, Intimidate, Poison on
  Hit, life/mana physical attack leech, all five Added Damage weapon twins,
  `#% increased Armour`, `#% increased Evasion Rating`, and the Tincture-only
  Cooldown Recovery/increased Effect twins. Verified against the real PoE1
  cache under the actual `preferLocalStat` path. Also added the cross-family
  APT select choices: Heist Equipment → explicit.stat_2435922859 for
  `#% increased time before Lockdown` (other items → enchant.stat_429193272),
  and Sanctum Relics → sanctum.stat_408585189 for `Guards take #% increased
  Damage` (other items → explicit.stat_873692616). Explicit requests may now
  accept a unique context-selected ID from another trade family; the
  all-same-family Grants Skill path and source-specific crafted/desecrated
  rules remain intact. The Tincture-only Melee Strike Skills splash selector
  is now ported too: Tinctures use the official
  `..., with #% reduced Area of Effect` stat (explicit.stat_1039536123),
  while other items keep explicit.stat_3675300253. This closes the remaining
  select-context items from the post-1.0.1202 audit, with real-cache
  verification for the newly added rules.
- **APT `trivial-merge` verification (post-1.0.1202):** probed all groups
  against the real PoE1 cache across explicit/implicit/fractured/crafted/enchant
  (67 multi-ID matcher/type cases). After handling APT's plain value-100
  Onslaught wording (`Gain Onslaught for 4 seconds on Kill` →
  explicit.stat_3023957681, alternatives include stat_665823128, value 100),
  zero unresolved cases remain. Trivial-merge groups otherwise correspond to
  the existing same-text OR-merge behavior.
- **APT fixed-value wording audit — resolved (post-1.0.1202):** generated
  `src/main/trade/apt-fixed-value-wordings.json` from APT's English
  `stats.ndjson` (775 unambiguous fixed-value wordings; four conflicting-value
  entries retained only via normal resolver behavior). The resolver applies
  these aliases before generic lookup, assigns the fixed value only when the
  printed wording has no numeric roll, and preserves requested source family.
  Extended the two special cases found by the probe: Onslaught on Kill 10s →
  explicit.stat_2453026567 (4s remains stat_3023957681) and Projectiles Pierce
  an additional Target keeps implicit/fractured/crafted/enchant families.
  Re-probe: **1,135 of 1,135** fixed-value matcher/type cases now select the
  expected official stat, up from 412. Generator:
  `scripts/build-apt-fixed-value-wordings.mjs`.
- **APT broad wording aliases (post-1.0.1202):** generated
  `src/main/trade/apt-matcher-wordings.json` from all top-level APT English
  matcher strings (10,688 unambiguous entries; 18 conflicting entries skipped).
  Used only as a late fallback after exact/context resolution, except for the
  small set of wordings where the probe proved another official text was
  chosen wrongly (Arrows Pierce additional Targets, immunity wordings,
  Monsters take increased Damage, Endurance Charge each second). Probe:
  **12,881 of 12,881** concrete matcher/type cases now match the expected
  APT stat. The literal 4-second Endurance Charge wording still selects
  stat_2156210979; only the raw `# seconds` APT placeholder uses the
  each-second stat_3331206505 override. Generator:
  `scripts/build-apt-matcher-wordings.mjs`.
- **Advanced matcher strings and complete worded values.** The no-context
  matcher probe now resolves every one of the 5,483 strings that have a trade
  target; the 8 left have no trade stat IDs. Nyxih also handles trailing
  option-parenthesis fallback and the worded rules documented above. Matching
  a matcher string still does not by itself prove every context/allowed-option
  case has exact roll semantics.
- **Mageblood preset:** the preview now exposes a `Duplicates` row seeded as
  `4 - selected legacy lines` (0–3); legacy lines are removed from the normal
  AND block and encoded as reference-style count constraints: 4 known → plain
  presence; 3 known + 1 duplicate → count `min 7` over the 3×3 value set;
  2 + 2 → count `min 4` over 2×3; 1 + 3 → legacy `min 4`; partial hard cases
  use the 14 legacy option ids (min 2 for one duplicate, min 1 for two).
  The meta filter never leaks into the trade query.
- **Map default rules (1.1.9):** a rare map preview starts with no explicit or
  pseudo stat ticked; map-bonus properties are shown as unticked rows and are
  only sent when the user ticks them. The old automatic map-bonus floors are
  no longer applied by default; the zero-result bonus relaxation only removes
  map-property specs that were actually ticked. Builds Trade's `allStats` mode
  still imports every row as before.
- **Full parser/filter diff** of `advanced-mod-desc.ts`, `Parser.ts`,
  `create-stat-filters.ts` and pseudo modules remains to be completed. No
  full-EE2-parity claim is made.

## Signed-stat / Relax audit (post-1.0.1207, current goal)

- **Direct negated wordings:** EE2's `matcher.negate` flips the parsed roll and
  its bounds. Nyxih had set the mapped negative value only when `mod.values`
  was empty; the parser always supplied the positive printed value, so
  `Require 3 fewer enemies to be Surrounded` became `+3, max4`. Fixed to
  replace values and invert bounds: roll `-3`, bounds `-4…-2`, default
  `min:-3`, `max:null`. Live Conquerors of Wraeclast query returned **2**
  listings and sent exactly `{\"min\":-3}`.
- **Clearable maxima:** an empty max deleted the override; the server then
  restored its automatic corrupted-unique cap. A null own-property sentinel is
  now carried through the renderer/spec; an explicitly cleared max remains
  absent, while typed max values win.
- **Relax −10%:** previously skipped every minimum `<=0`, and rounded positive
  results to decimals (3 → 2.7), which need not cross an integer tier. Now it
  lowers positive values toward zero and negative values farther from zero,
  floored on the filter's step. A live Relax of the Surround row sent
  `min:-4` and returned **3** listings versus **2** at `-3`.
- **Double-negation separation:** 42 of APT/EE2 wording aliases are
  `reduced → increased` with polarity-based negation. Only the direct
  semantic inversions (the seven `negated` handlers) set
  `negatesPrintedRoll`; polarity aliases stay positive in `mod.values` and
  rely on `group.negated` once. Regression added; suite **822**.
- **CORRECTED SCOPE (round 16):** EE2 is used only for PoE2 and APT only for PoE1. An earlier "EE2 negate-matcher inventory" was accidentally run against PoE1; that classification is invalid and discarded. The valid EE2/PoE2 differential (`scripts/audit-ee2-wording-parity.mjs`) currently matches 7,208 of 7,874 matcher/type cases after 15 official-text equivalences and 15 fixed-text synthetic exclusions; **651 candidates remain**. APT/PoE1 has two clean wording passes. Overall goal remains open.
- **Full APT wording differential (round 6):** persistent harness
  `scripts/audit-apt-wording-parity.mjs` checks 13,431 non-negated and 2,577
  negated concrete APT matcher/type cases against the real PoE1 cache.
  Non-negated: 13,430 match; the sole candidate is an APT `#` placeholder whose
  canonical official text has no numeric placeholder (synthetic harness
  artifact). Negated: 2,577 → 2,535 after supplying local-defence context for
  Armour/Evasion/Energy Shield wordings; **42 candidates remain** for
  classification/fix. Pseudo stat type is excluded because it is generated by
  the filter layer rather than direct text resolution. Goal is not complete
  until these are cleared and two fresh full sweeps are clean.

## Next

Continue the remaining resolver/category policy work above, with a shared
context-aware official-stat selector and EE2-aligned preset/default-selection
model. The greedy multi-line matcher, source-family parsing and the category
mappings listed as verified are implemented and tested.

## Full PoE2 price-check behavioral differential (final audit)

The differential now runs the unmodified Exiled Exchange 2 parser, presets and
trade-request builder from `.tools/Exiled-Exchange-2` through the test-only
oracle in `scripts/ee2-poe2-oracle/`. It compares EE2's active-preset rows,
search identity and final trade query against Nyxih `priceCheck` (preview mode)
plus `buildQuery`. No network requests are made.

Commands:

```powershell
node scripts/ee2-poe2-oracle/build.mjs
node scripts/build-ee2-poe2-stat-metadata.mjs
node scripts/audit-ee2-poe2-price-behavior.mjs --suite=all --out=.smoke/behavior-audit-all-final-C.json
node scripts/audit-ee2-poe2-price-behavior.mjs --suite=all --out=.smoke/behavior-audit-all-final-D.json
```

Final combined run (two consecutive clean runs; exit code 0 with zero
mismatches): **12,064 cases**, **11,835 compared and clean**, **229 explained
skips**, zero search/query/row mismatches. Components:

- **Synthetic stat corpus (11,983 matcher/context cases):** 11,777 compared
  and clean. Skips: 16 Nyxih no-mod parses, 8 EE2 parse failures, 71 synthetic
  contexts where EE2 does not instantiate the target stat (the wording is
  covered by the wording corpus), 103 EE2 option mappings whose option is
  absent or points to different current official text (the current official
  GGG dictionary is authoritative), and 8 EE2 query-path bounds errors.
- **Fixture/state corpus (81 fixture and inline cases):** 58 compared and
  clean. Skips: 12 EE2 parser failures, 4 No-market-data items (Uncut
  Skill/Spirit gems), and 7 explicitly listed Nyxih-only legacy inline
  fixtures. The legacy inputs have no advanced modifier headers or use older
  `Waystone Tier:`/no-Area-Level labels, so EE2 produces zero modifiers,
  undefined map metadata or an empty area filter for them; they are excluded
  only as `ee2-legacy-fixture-format` entries with reasons in the report.

Parity changes landed in this round include:

- EE2 active preset/default selection for PoE2: pseudo grouping only for
  pseudo-preset items (plus the exact-tablet pseudo exception), optionized
  rows, unique small-window rules, and unique `fixedStats` variant tagging
  (variant rows bypass EE2's const-roll hide and remain visible; fixed
  constants such as `Historic` stay hidden).
- Pseudo-preset source-family conversion of crafted/fractured/desecrated
  stats to the explicit family when that family exists, preserving the source
  label and exposing source-family clones only where EE2 does.
- Signed range semantics: EE2 `better` direction, inverted trade ranges,
  DP-aware/raw-average default ranges (e.g. 3.5 → roll 3 but default range 3,
  not 2.7), ambiguous negative-value bounds, and corrupted/fixed-roll bound
  expansion (e.g. `+119(100)`) plus parenthesized unique bounds.
- Empty-modifier counts and option mapping, exact-tablet pseudo rows, tierless
  explicit default gating, weapon property consumption (local crit and flat
  Spirit stat ownership), exact base/category pinning, and metadata-driven
  alternative/OR rows.
- `Relax −10%` now also raises max-only EE2 lower-is-better thresholds (and
  preserves the existing signed/step-floored min relaxation) via the pure
  `src/renderer/js/relax-stats.js` helper with regression tests.
- Test expectations updated to these verified reference behaviours; suite
  **826/826 passing**. Shipped in Nyxih **1.0.1209** (release commit
  `2a1849d3`, tag `v1.0.1209`, CI `51594530171`).

### Post-release correction — Vaal-altered fixed unique stats

EE2's `hideNotVariableStat` treats a unique explicit row with no parsed bounds
as constant. That is incomplete for current PoE2: a Vaal Orb can apply its
0.78–1.22× magnitude multiplier to numeric unique explicit modifiers even when
the normal tooltip prints a fixed value without a range. In-game evidence:
a corrupted **The Biting Gale** can print
`-8% to amount of Damage Prevented by Deflection` where an uncorrupted copy
prints `-10%` without parentheses; corrupted **Death Rush** prints Leech
`5.75(5)%` and Onslaught `3.4(4)` seconds, confirming Vaal ranges keep the
stat's own decimal precision rather than rounding to integers.

Nyxih now reads the normal fixed value from
`data/poe2/unique-fixed-definitions`, computes the unrounded decimal Vaal
range, and exposes a corrupted row when that range is non-singleton.
Uncorrupted fixed rows remain hidden. A corrupted Biting Gale `-8%` exposes
`explicit.stat_3552135623` with roll `-8` and editable bounds `-12.2..-7.8`
(default minimum `-9`); `Lose 1 Endurance Charge` also becomes visible with
bounds `0.78..1.22`. The EE2 reference oracle still hides these rows, so this
is an intentional, game-evidence-backed departure from that reference gap.
Regression coverage is in `test/ee2-recognition-parity.test.mjs`.

Nyxih **1.0.1210** shipped this fix with integer-rounded derived bounds
(release commit `8162d480`, tag `v1.0.1210`, CI `51600939967`). The decimal
correction followed in **1.0.1211** (release commit `40eae74c`, tag
`v1.0.1211`, CI `51606556103`).
