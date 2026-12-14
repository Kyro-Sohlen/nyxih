# PoE1 companion, map regex and unique pricing audit

Date: 2026-12-14 · Applies to Nyxih 0.98.0.

This covers the PoE1 findings from testing: missing unique/price-defining stats,
corrupted/double-corrupted implicits, map stash regexes, and the broken PoE1
companion guide / map timer. Sources are the official game/trade data, the local
matrix DB, live trade-API spot checks and community tool documentation.

## 1. Unique stats and "Open in trade"

### What was wrong

- Nyxih only auto-ticked "valuable" unique mods. Numberless lines such as
  **Elemental Resistances cannot be Penetrated** and **Unaffected by Burning
  Ground** were treated as fixed (or not parsed at all) and left unchecked, so a
  rare, expensive Zana's Ingenuity was priced as the cheapest name-only ring.
- The unheaded clipboard parser dropped numberless lines whose wording was not
  in its small verb list (`unaffected`, `avoid`, `thorns`, …).
- If a unique's exact query returned 0, Nyxih jumped straight to the name/base
  market — silently pricing the cheapest copy instead of the closest comparable
  market.

### What changed

- **Every resolved unique mod is ticked by default**, matching PoE Overlay's
  PoE1 convention ("selects all mods by default on unique items"). This includes
  numberless presence lines, random choice-pool mods, fixed rows and corrupt
  implicits. Users can untick rows they don't care about.
- Numberless parsing accepts `unaffected`, `avoid`, `thorns`/`reflect`,
  `suppress`, `steal`, `leech`, `penetrate`, `block` and similar unique wording.
- **Variant-aware mod metadata** comes from the full unique database: each row
  is classified as a random **choice/pool** option (present only on some
  variants — even when `variable = 0` within its own variant), an always-present
  roll, or an always-present fixed line. Choice rows carry a `choice` badge and
  stay ticked.
- Offline audit: **1,326** PoE1 uniques, **772** multi-variant, **694** with
  random choice rows; every variant-mod row is classified as choice, variable
  or always-fixed (`npm run audit:stats`). This is the data that tells Nyxih
  what can change completely between copies.
- **Price-aware fallback with at most two searches** when a unique's full query
  returns 0:
  1. Keep every presence/numberless line and every always-present roll, with
     numeric values relaxed to affix-band minimums; drop only choice-pool
     numeric rows (they can change completely between copies).
  2. Keep presence lines only.
  - No silent fallback to the cheap name/base market while a price-defining
    presence line exists. Rows dropped from the actual query show unchecked,
    with a `stats relaxed` chip.

### Zana's Ingenuity (3.29+ random-pool unique)

The ring rolls two random modifiers from an 18-mod pool plus its prefix/suffix
rolls; both numberless pool lines are price-defining.

- Offline preview before the fix: 5–6 rows, 4 ticked, both pool stats unchecked
  or missing.
- After the fix: all 6 rows present and ticked. Matrix metadata marks Attack
  Speed, 20% ES, ER-cannot and Unaffected-by-Burning-Ground as `choice`; the base
  implicit and `+all res` are always-present rolls; the two numberless pool lines
  are both ticked.
- **Live result (Covens, 14 Dec, one price check):** the exact all-mod query
  returned 0 because the random choice rows differ between copies (ES / Attack
  Speed vs Cast Speed / Life / Mana). The first fallback — keeping both presence
  lines plus the implicit and explicit all-res with relaxed thresholds, dropping the
  choice numeric rows — returned **5 live listings: 30, 44, 60, 80 and 85
  divine**, all with both `Elemental Resistances cannot be Penetrated` and
  `Unaffected by Burning Ground`. The 30d copy has Cast Speed + Life; the 80d
  copy has ES + Cast Speed; this is the high-value market, not the 15c base
  ring. The user's report of an online match with both mods was correct; the
  earlier research spot-check of 0 did not reflect the live market.
- **League IDs:** the trade API league ID is `Covens` (not the full display name
  "Covens of Umbra", which returns `HTTP 400 Invalid query`). Nyxih resolves IDs
  from `/api/trade/data/leagues` and defaults to `Covens`; never hard-code the
  display name in test queries.

## 2. Corrupted and double-corrupted implicits

### What was wrong

- Corrupted implicits were not clearly marked: no `C` badge when they had no
  affix tier, and no labelled corruption section.
- `Twice Corrupted` was sent whenever the item was twice-corrupted, even if the
  player ticked only one corrupted implicit. That forced the query to
  double-corrupted copies only; marking one implicit should search every
  corrupted copy carrying that implicit.
- Single-corrupted items did not exclude twice-corrupted copies.

### What changed

- **Default market by item kind:** corrupted **uniques and gems** search
  corrupted copies only by default; corrupted **rares, magic, normal gear,
  weapons, armour, jewellery and maps** are not forced into corrupted-only just
  because the copy was corrupted (the user can still use the market filters).
- **Corruption outcomes are auto-ticked mods:** any corrupt implicit/enchant is
  ticked by default, labelled corrupted, and shown with a `C` badge in a
  **Corrupted implicit** section; the user can untick any row. The unheaded
  parser used to drop numberless corruption lines sitting alone in their own
  block (e.g. *Glancing Blows*); it now accepts known PoE1 modifier text and the
  first corrupted implicit block. Base implicits are compared **per line** so
  multi-line bases (breach rings) are not mislabelled; anything that is not the
  base implicit is a corruption outcome, not a base implicit.
- The header marks **twice corrupted**.
- Trade query semantics:
  - **Corrupted unique, single-corrupted:** `corrupted=true` +
    `twice_corrupted=false`.
  - **Corrupted gem:** `corrupted=true`.
  - **Corrupted rare/magic/normal/map:** no forced corrupted filter; corrupt
    outcome stat filters are still applied, and the user can filter manually.
  - **Twice-corrupted, both corruption implicits ticked:** `corrupted=true` +
    `twice_corrupted=true` + both implicit stat filters.
  - **Twice-corrupted, only one ticked:** `corrupted=true` only (no twice flag)
    + that implicit filter → single- and double-corrupted copies with that
    implicit.
  - **Twice-corrupted, none ticked:** `corrupted=true` only.
- The Twice Corrupted flag is derived from the **ticked** corruption implicits,
  not from the item metadata alone; ticking one never forces double-only.

## 3. Unidentified items

- **Any unidentified item searches unidentified listings only**: uniques, jewels,
  rares, magic/normal gear, maps, gems and cluster jewels set
  `identified=false`.
- An unidentified unique hides its name (no name filter), skips stat-based
  unique identification and unique layout application, and queries by base
  type + rarity + `identified=false`.
- Dedicated paths are covered too: gems include `identified=false` in the gem
  query, maps include it in map queries, and unidentified cluster jewels bypass
  the cluster plan and use the regular jewel category query; the cluster plan
  itself also sets `identified=false` as a guard.
- Checked with the unidentified Timeless Jewel fixture, an unidentified rare
  jewel, an unidentified gem and an unidentified cluster jewel: every query
  carries `identified=false`, and unique names are absent.

## 4. PoE1 map stash regex

### What the research showed

- **3.28 (Mirage):** normal map items are no longer tied to a map area; a normal
  map prints **`Map (Tier N)`**. Area/layout names are chosen on the Atlas.
- **3.30 (Covens of Umbra):** **Item Quantity** on map modifiers was replaced by
  **Atlas Drops** at the same values (pre-existing maps too). Item Rarity and
  Monster Pack Size remain.
- Stash search runs on the item **tooltip text**, checks **each line
  separately**, is **case-insensitive**, and only highlights items — never tab
  names. Quoted terms are ANDed; `|` is OR; leading `!` hides; `+` must be
  escaped.
- **Map Stash Tab lazy loading/staleness:** players report tier/class headers
  lighting up while maps inside don't until the class sub-tab is opened, and
  rolled maps staying stale until removed/reinserted. A highlighted tab header
  is not proof the map matched.
- The old Regex Builder was PoE2-only: it required **`"Waystone"`**, which never
  appears on a PoE1 map, and had no **Atlas Drops** field. Bare `"Map"` is also
  wrong because it matches the footer "Maps can only be used once".

### What changed

- Regex Builder now follows the active game profile (and updates on profile
  changes). PoE1 has its own **Maps** category:
  - Base: `"Map \(Tier"` (current 3.28+ maps; avoids the footer/prose).
  - Rarity: `"rarity: rare"` / `magic` / `normal` (full words, validated
    case-insensitively).
  - Pack size: `"Monster Pack Size: \+<min>%"`; Item Rarity:
    `"Item Rarity: \+<min>%"`; Atlas Drops:
    `"(Atlas Drops|Item Quantity): \+<min>%"` (legacy pre-3.30 still matches).
  - Tier: `"Map \(Tier (?:15|16)\)"` etc.
  - Whole-value minimum patterns include the 100%+ branch
    (`[1-9][0-9]{2,}`), so 105/136% rolls are handled (two-digit patterns miss
    them).
  - Groups use plain capturing `(...)`, which is in PoE's documented regex
    subset; non-capturing `(?:...)` is not documented.
- Custom text supports hiding mods, e.g. `!thorns|cannot regen`.
- UI hint explains the current map format, the Map Stash lazy/stale quirk
  (click the class sub-tab again or use a regular dump tab), and the hide-mod
  syntax.

Generated PoE1 "Juicy rare maps" preset (CDP-checked):

```
"Map \(Tier" "rarity: rare" "Monster Pack Size: \+([3-9][0-9]|2[1-9]|20|[1-9][0-9]{2,})%" "Item Rarity: \+([6-9][0-9]|5[1-9]|50|[1-9][0-9]{2,})%"
```

## 5. PoE1 companion guide and map timer

### Root causes

1. **Shared campaign progress store:** PoE1 and PoE2 characters lived in the
   same `campaign-progress.json`; the active character from one game could drive
   the other game's guide, and switching could replay the wrong character.
2. **Stale log selection:** Nyxih picked the first `Client.txt` that existed.
   Steam + standalone installs, or an unused install, could leave it tailing a
   stale log; log selection never reconsidered when the running game was already
   the active profile.
3. **Map timer level gate:** map detection required a character level ≥ 60
   before checking the map area name. A stale tracked low-level alt meant
   entering `Cemetery Map` never switched to the timer.
4. **Wrong guide set used:** the loader preferred the terse
   `poe1-area-guide.json` (no directions, no boss tips, no rewards) over the rich
   `poe1-act-steps.json`; 11 zones had no steps.

### What changed

- Per-game stores (`campaign-progress-poe1.json` / `campaign-progress-poe2.json`)
  with a one-time migration from the legacy shared store. Legacy characters are
  classified by their visited zones; unclassified characters are preserved in
  both games; the legacy file is left untouched.
- Log path resolution:
  - Prefer the running game executable's own `logs\Client.txt` (game-watch now
    reports the process path).
  - Auto-probe the newest existing client log across Steam libraries and
    standalone installs (not the first existing path).
  - Re-check the log path when the game is detected, even if the profile was
    already correct.
- Map detection: a `... Map` area (or known unique map/Nightmare name, or an
  endgame unknown zone at level 60+) switches to the map timer even when the
  tracked character level is stale. Timer displays the **map name** (and saved
  runs keep it).
- Guide uses the rich `poe1-act-steps.json` (51 boss tips, 140 rewards, 132
  directions) and now covers all 159 campaign zones (11 missing ones added:
  Fetid Pool, Crypt Level 2, Act 2 Dread Thicket, Archives, Aspirants' Plaza,
  Black Core, Hidden Underbelly, Solaris Concourse, Grand Promenade, Lunaris
  Concourse, Boiling Lake).
- PoE1 after-campaign checklist adds resistance/chaos/spell-suppression and map
  regex readiness; the map hint calls out 3.30 mods (Thorns, no-regen, reduced
  aura effect) and Atlas Drops.

### PoE Overlay / community comparison

PoE Overlay (the PoE1 app) and PoE Overlay II both treat the companion as:
campaign route + area tips + auto area detection, a mapping timer auto-started
on map entry (resume/pause per area), and all unique mods selected by default.
Awakened PoE Trade has a map-check panel and manual stopwatch; Exile-UI's
Map-Tracker is the clearest reference for auto start/pause and per-map history.
The fixes above close the functional gap for guide tracking, map timer and map
name; remaining PoE Overlay features not built here are its interactive world
map, per-map completion-rate analytics and XP tracker.

## Verification

- Unit tests: `poe1-companion` (per-game migration, guide coverage, map zone),
  `poe1-regex` (preset/threshold/tier/Atlas Drops/hide-mod), `poe1-pricing`
  (numberless parsing, all unique mods ticked, twice-corrupt semantics, fallback
  ordering, single-corrupt `twice_corrupted=false`, corrupted unique/gem/rare
  defaults, corrupt-outcome auto-tick/uncheck, Glancing Blows corruption
  implicit parsing, variant choice metadata, unidentified-only queries for
  unique/jewel/gem/map/cluster items).
- Electron/CDP run:
  - PoE1 log zone `The Coast` → campaign state `Hero lvl 90`, guide step present.
  - Append `Cemetery Map` → campaign zone updates, timer auto-starts with
    `runName = "Cemetery Map"`, `timerOn = true`.
  - Regex Builder opens in `PATH OF EXILE 1` mode with nav `Maps | Other items`,
    base `Map \(Tier`; preset preview matches the generated string above.
- Live trade API (league ID `Covens`): one Zana's Ingenuity price check after
  cooldown — exact-all-mods 0 results, smart first fallback found 5 listings
  (30/44/60/80/85 div) all carrying both presence mods. Verification was kept
  to that single price check (2 search requests) after the earlier blocked
  window; no further probing.
- Audits: `npm run audit:overlay` (67 checks), `npm run audit:campaign`,
  `npm run audit:stats` (trade-stat mapping + unique variant/choice metadata),
  `npm run test:matrix` (138 tests), overlay smoke.

## Sources

- [PoE Wiki — Guide:Regex](https://www.poewiki.net/wiki/Guide:Regex)
- [PoE Wiki — Stash](https://www.poewiki.net/wiki/Stash)
- [3.28.0 patch notes](https://www.pathofexile.com/forum/view-thread/3913392)
- [3.30.0f notes](https://www.pathofexile.com/forum/view-thread/4023682),
  [3.30.0 wiki](https://www.poewiki.net/wiki/Version_3.30.0)
- [Exiled Bench — PoE Regex Guide](https://www.exiledbench.com/blog/poe-stash-search-regex-guide)
- [Exiled Bench — Map Rolling 3.30](https://www.exiledbench.com/blog/efficient-map-rolling-guide)
- [PoE Overlay changelog](https://www.poeoverlay.com/changelog/poe-overlay) /
  [2.46.0 campaign guide](https://www.poeoverlay.com/changelog/poe-overlay/2.46.0)
- [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade) —
  unique filter and item-filter serialization conventions.
- [Exile-UI Map-Tracker](https://github.com/Lailloken/Exile-UI/wiki/Map%E2%80%90Tracker)
- [Zana's Ingenuity on PoEDB](https://poedb.tw/us/Zanas_Ingenuity)
