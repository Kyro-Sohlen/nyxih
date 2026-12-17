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
- **Unidentified uniques keep their fixed unique name.** The official trade site
  matches the unique name filter even on unidentified listings (GGG confirmed
  the trade whisper exposes the name; Awakened PoE Trade resolves unidentified
  uniques the same way). Nyxih resolves the name from local unique data when the
  clipboard only prints the base:
  - clipboard already contains a real unique name → use it directly;
  - base maps to **one** unique → use that unique's name automatically
    (e.g. `Assassin's Garb` → *Cospri's Will*, PoE2 `Grand Regalia` → *Morior
    Invictus*);
  - base maps to **several** uniques → **choose unique** prompt (e.g. Timeless
    Jewel variants, PoE2 Stellar Amulet) and no search is sent until picked;
  - no candidate known → base type + rarity + `identified=false`.
  The query then uses **name + base type + rarity + `identified=false`**.
- **Unidentified rares, magic and normal gear** use their **base type** (e.g.
  `Cobalt Jewel`, `Vaal Regalia`) + rarity + `identified=false`, not a broad item
  category. Identified uniques continue to use name + base as normal.
- Dedicated paths are covered too: gems include `identified=false` in the gem
  query, maps include it in map queries, and unidentified cluster jewels use the
  base-type query instead of the cluster plan; the cluster plan itself also sets
  `identified=false` as a guard.
- Checked with single-candidate uniques (PoE1/PoE2), the multi-candidate Timeless
  Jewel / Stellar Amulet cases, a clipboard with the unique name line, an
  unidentified rare jewel, an unidentified gem and an unidentified cluster
  jewel: every query carries `identified=false`, and resolved uniques send their
  name + base type.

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
  - State: corrupted / uncorrupted, **unidentified**, **Blighted** and
    **Blight-ravaged**; Tier min–max.
  - Map bonuses: Quality, Pack size, Item Rarity and Atlas Drops (legacy Item
    Quantity still matches).
  - Tier: `"Map \(Tier (?:15|16)\)"` etc.
  - Whole-value minimum patterns include the 100%+ branch
    (`[1-9][0-9]{2,}`), so 105/136% rolls are handled (two-digit patterns miss
    them).
  - Groups use plain capturing `(...)`, which is in PoE's documented regex
    subset; non-capturing `(?:...)` is not documented.
- **Full map modifier pool:** all **192** map modifier lines (including the 30
  T17-only lines), each with Want/Avoid per row, All/Any matching, quick-avoid
  presets (No regen, No leech, Curses, Max res, Thorns, Block, Flasks), a
  **Hide T17-only** checkbox and a Nightmare/T17 preset using the
  `Nightmare Map` base.
- **Map thresholds:** Tier, Quality, Pack size, Item Rarity, Atlas Drops
  (legacy Item Quantity), **More Maps, More Currency, More Scarabs** and
  **Converts to Scarab / Unique / Conqueror / Shaper / Elder Map**; states
  Corrupted, Uncorrupted, Unidentified, Blighted, Blight-ravaged, Nightmare.
- **Expedition Logbooks:** 4 faction buttons, **18 area bonuses & bosses** and
  **60 explicit modifiers** (all Want/Avoid), plus area level, quantity,
  rarity, pack size and numeric implicit roll minimums (Explosive Radius,
  Explosives, Artifacts, Remnants, Markers, Placement Range, Suffix chance).
- **Heist Contracts/Blueprints:** 97 modifiers Want/Avoid, area level,
  quantity, rarity, Alert Level Reduction, Time Before Lockdown, Precious/
  Priceless targets and all 9 rogue job levels; Contract/Blueprint presets.
- **Vendor search (PoE1 + PoE2):** levelling stat thresholds with Any/All
  matching, added-damage flags and linked-socket colour-order regexes
  (2–6 link).
- Additional PoE1 categories: **Invitations** and flexible Other items.
- PoE2 gets the same treatment: **82 waystone mods** and **109 tablet mods**
  with Want/Avoid, waystone states (Corrupted/Uncorrupted/Delirious/
  Unidentified), vendor search and existing logbook/tablet/relic categories.
- Custom text supports hiding mods, e.g. `!thorns|cannot regenerate`.
- UI hint explains the current map format, the Map Stash lazy/stale quirk
  (click the class sub-tab again or use a regular dump tab), and the hide-mod
  syntax.
- Verified in the Electron smoke capture: PoE1 builder shows the new
  categories (Maps, Expedition Logbooks, Invitations, Heist Contracts, Vendor
  search, Other items), Nightmare/T17 and safe presets, state checkboxes and
  quality field. Full online-tool comparison: [REGEX-BUILDER-PARITY.md](REGEX-BUILDER-PARITY.md).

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
- Map detection:
  - Explicit map names win **before** non-map words: `Arena Map` and
    `Coward's Trial` now correctly start the timer (they used to be blocked by
    the `arena`/`trial of` filters).
  - PoE2 1.0 map names (poe2wiki List of maps, ~100 areas) are matched even if
    the campaign index knows the name. `Molten Vault` works for the map, while
    the Act 3 `The Molten Vault` stays a guide zone during leveling.
  - PoE2 leveling side areas (`Arid Reservoir`, `Sacred Temple`, quest areas)
    never start the timer even at high level.
  - Unknown endgame areas still fall back to level ≥ 60; timer displays the
    **map name** (saved runs keep it).
- **Leveling zones always show guidance:** the act quick-guide block fills in
  when a zone has no area-specific steps (PoE2 side zones, Act 5 areas, unknown
  zones) and appears at any character level; the leveling tips card is no
  longer hidden above level 65/68 and shows even before a character/log is
  primed. PoE1/PoE2 map mode uses the same `tracker.isMap` decision as the
  timer, so maps show the map hint/checklist instead of leveling guidance.
- Guide uses the rich `poe1-act-steps.json` (56 boss tips, 142 rewards, 134
  directions) and now covers all 159 campaign zones (11 missing ones added:
  Fetid Pool, Crypt Level 2, Act 2 Dread Thicket, Archives, Aspirants' Plaza,
  Black Core, Hidden Underbelly, Solaris Concourse, Grand Promenade, Lunaris
  Concourse, Boiling Lake).
- **Leveling tips card** during the campaign covers 3.25+ bandit rewards,
  23/24 passive points, 12 trials/lab timing/readiness, −30%/−60% resistance
  penalties, XP pacing, vendor recipes and Siosa/Lilly gem access. Bandit reward
  values, Through Sacred Ground (+1 point +2 respec), Act 10 Ossuary/Merciless
  Lab ordering and Blood Aqueduct pacing were corrected in the step data.

> **PoE1 3.30.0f re-check (2026-12-17).** Current live PoE1 is 3.30.0f
> (2026-12-11) + its hotfix; 3.30 changed nothing in bandit rewards, quest
> passive/respec points, the 12 trials, Labyrinth requirements, gem vendors,
> resistance penalties, vendor recipes or act rewards. The PoE1 card is now
> expanded from 4 to **7 groups** for parity with PoE2: *Weapons, flasks &
> links*, *Crafting, vendors & loot* and *Act rewards to grab* were added, and
> the card now includes 3.30's leveling-relevant changes (Scrolls of Wisdom
> 15 gold, Orb of Transmutation for an Orb of Augmentation, 1-Scouring
> all-white bench sockets, Item Tiers 2–5 from Act 6, Act 7 Viridian Wildwood
> / Act 9 Mirage) plus corrections (safe-zone XP rule, Blood Aqueduct Act 9
> area level 61 / full XP to 68, socket caps 4/5/6 at ilvl 25/35/50, Kitava
> includes chaos, Izaro mechanics/Darkshrines, 20 respec points). The PoE1
> game/item database itself remains 3.27.0 — a separate data-refresh gap; the
> guide/tips are verified against 3.30.0f.
- PoE1 after-campaign checklist adds point/lab/trial accounting, resistance/
  chaos/spell-suppression and map regex readiness; the map hint calls out 3.30
  mods (Thorns, no-regen, reduced aura effect) and Atlas Drops.
- **PoE2 companion** gets a 1.0 leveling tips card (resistance penalties/gem
  gates, weapons/flasks/charms/Spirit, trials, crafting, act rewards) and
  verified Act 5–6 steps/boss tips (Lumerius prep, dreams, Oriana, The Beast).
  See [GUIDE-RESEARCH.md](GUIDE-RESEARCH.md).

### PoE Overlay / community comparison

PoE Overlay's PoE1 Campaign Guide ships an all-act route, an interactive world
map with area previews/route links/objective details, auto-visible campaign
overlay, optional objectives tagged gems/recipes/hideouts/trials, reward
filters, share codes, and campaign/XP/mapping trackers. It does not document
bandit or league-start branching or trial walkthroughs; Exile-UI remains the
depth benchmark (adaptive route, optional toggles, effective-XP, layouts,
Sekhema planner). Nyxih now adds the missing **bandit/points/trial/lab/XP/
recipe** reminders directly to the guide, while remaining gaps are the
interactive world map, per-zone layout overlays, a verifiable trial/lab
completion tracker, bandit presets and custom guide sharing. Full sources and
the PoE2 research are in [GUIDE-RESEARCH.md](GUIDE-RESEARCH.md).

## 6. Price checker selection integrity (0.98.4)

### What was wrong

- When a unique's exact query returned nothing, the automatic relaxation dropped
  choice-pool numeric rows and then rewrote every row's `enabled` flag to the
  applied set. The renderer copied those flags into its selection state.
- Clicking **Search** (or toggling a stat) triggered the same automatic widening,
  so stats the user had deliberately ticked (e.g. Zana's 20% ES and Attack
  Speed) were silently unticked and the result jumped from the narrow market to
  the wider one.

### What changed

- **Explicit user searches are exact.** The Search button, stat checkboxes,
  min/max edits, corrupt/uncorrupted toggles, league changes and mode switches
  send `exactSelection=true`; unique fallback, map bonus/roll fallback,
  without-base retry and 502 fallback are skipped. Ticked stats stay ticked and
  are all applied.
- **Widening never mutates ticks.** Automatic initial checks may still widen to
  find a price, and GGG's complexity limit may still reduce the applied set, but
  rows keep `enabled=true`; unapplied rows get `applied=false`, a `not applied`
  badge, and an inline notice naming them. The `stats relaxed` / `reduced` /
  `rolls relaxed` chips now say "Your ticks are unchanged".
- `filterRelaxationInfo()` computes `appliedCount` and `relaxedFilters`; the
  renderer keeps the user's selection and explains the difference instead of
  silently unchecking.
- Tests: `test/price-relax.test.mjs` covers the tick-preserving result and the
  rendered notice/row; the anchor "Search keeps user-marked stats" is part of
  the overlay audit.

## 7. Guide/timer, game pool selection and mini timer (0.98.6–0.98.7)

### What was wrong

- The pinned Campaign guide only read `state.guide` / undone objectives and
  hard-coded `...Map$`; maps whose PoE1 area name has no "Map" suffix
  (e.g. `Cemetery`, typed from `MapWorldsCemetery`) fell through to
  "No known side objective". The window was also hidden whenever the map timer
  was active, and it never showed the act/map/leveling tips.
- `CampaignTracker` required an active character. A level-95 character whose
  level-up lines predate the install had `state.zone = null`, so neither the
  guide nor the automatic map timer could work; and `isMapZone` only saw map
  names ending in "Map" or unique-map names.
- **Aegis Aurora corruption handling** was fixed in 0.98.1 (numberless
  corruption outcomes stay implicits, both rows are labelled corrupted, and
  Twice Corrupted is required only when every corruption implicit is searched).
  A 0.98.6 audit found the new unique auto-fallback could drop a corruption
  implicit while still sending `twice_corrupted=true`, recreating the old
  "corrupted row + double corrupt" mismatch; the removed "not applied" badge
  made it silent. This was a fallback consistency bug, not a cross-game item
  pool issue.
- 0.98.6 briefly added **item-based game routing** (`detectItemGame` auto-switch
  and a guide PoE1/PoE2 button) after misreading an Aegis screenshot's PoE2
  league chip as a profile mismatch. That violated the rule that PoE1 and PoE2
  pools stay separate and the active pool comes from the running game. It was
  removed in 0.98.7.
- The native mini timer was created with `focusable: false`; it displayed but
  its pause/stop/save buttons did not reliably accept clicks.
- The price popup showed a long yellow "This check was widened…" note and
  per-row "not applied" badges, which the user asked to remove; stale badges
  also appeared on newly ticked rows before Search.

### What changed

- **Live area tracking:** `CampaignTracker` records the current zone and a map
  hint from `Generating level N area "MapWorlds..."` even with no active
  character; `state.zone` is populated with the live zone, `state.live` and
  `state.mapHint` are exposed, and `isMapZone` honours the hint. `state()` now
  resolves `zoneEntry` for the live zone so campaign objectives/acts appear
  without a character.
- **Pinned guide (`tasks.js`):** restored in 0.98.8 to the original
  objectives-only behaviour: town = "In town — vendors, stash and waypoint",
  hideout = "Home sweet home", map = "You are mapping", campaign = area
  objectives/rewards (or the original next-zone/exit fallback). `state.isMap`
  is now also consulted for the map branch, so PoE1 maps without a "Map"
  suffix are recognised instead of falling through to "No known side
  objective". No area tips, leveling reminders, mapping tips or game-switch
  button are added to the guide.
- **Guide in the main window:** restored to the pre-0.98.6 map text
  ("You are mapping. Campaign guidance is hidden here…") and the leveling-tips
  card is hidden in maps/hideout again. `guide-tips.js` map-tips exports and
  `tasks-tips.js` were removed.
- **Timer:** map entry detected from the log signal starts the map run without
  needing a character. The pinned guide is again hidden while the map timer is
  active (except campaign review), matching pre-0.98.6 behaviour. The timer
  window is focusable and explicitly accepts mouse events so its buttons work;
  `showInactive()` still avoids stealing focus on auto-open.
- **Guide toggle (0.98.9):** `toggleMiniGuide()` now turns `guideOn` back on
  and shows the guide whenever the guide is off, including while a map is
  active. Previously, if the guide had been switched off and `lastMapActive`
  was set, the toggle only flipped `mapTimerDismissed` and nothing appeared.
- **Game pool selection (0.98.7):** the active profile is set only by the
  running game (`game-watch` → `adoptDetectedGame`) or the user's Settings;
  `ipc.js` prices with `settings.gameProfile` and its league. No item base,
  unique name or mod template can switch the database. `ensureGameLogPath`
  probes standard install folders when the process path is unreadable.
- **Aegis/corruption fallback (0.98.7):** the 0.98.1 parser and query rules are
  unchanged. Every fallback search (error, zero result, complexity reduction,
  without-base) recomputes `twiceCorruptedOnly` from the specs it actually
  sends via `twiceCorruptedForSpecs`, and a presence-only rung is tried before
  dropping any mod. Live PoE1 check: full Aegis query returned 0 (no available
  listing carried both the 4% Life corruption implicit and Glancing Blows);
  dropping the 4% Life row now searches `corrupted=true` without forcing
  `twice_corrupted=true` (7 listings), instead of the previous 3 forced
  twice-corrupted listings.
- **Price UI:** the yellow `relax-note` and per-row `not applied` badges are
  removed; explicit Search/Widen now force-supersede an in-flight auto check,
  and fallback minima come from the specs actually sent. Unique fallback keeps
  properties and now includes property-relaxed rungs.
- **PoE2 data:** the matrix was rebuilt from the 1.0 client/PoB exports and
  PoE2DB unique definitions (Aegis on Deified Crest Shield, 67/67 expected
  tradable identities, 56/67 local layouts, 0 `.min` duplicates). See
  [POE2-DATA-AUDIT.md](POE2-DATA-AUDIT.md) and
  [POE2-PRICE-AUDIT.md](POE2-PRICE-AUDIT.md).

## Verification

- Unit tests: `poe1-companion` (per-game migration, guide coverage, map zone),
  `poe1-regex` (preset/threshold/tier/Atlas Drops/hide-mod), `poe1-pricing`
  (numberless parsing, all unique mods ticked, twice-corrupt semantics, fallback
  ordering, single-corrupt `twice_corrupted=false`, corrupted unique/gem/rare
  defaults, corrupt-outcome auto-tick/uncheck, Glancing Blows corruption
  implicit parsing, variant choice metadata, unidentified-only queries and
  unique-name resolution/chooser), `guide-tips` (PoE1 bandit/trial/lab facts,
  PoE2 Act 5–6 steps and the rendered leveling tips card), `poe1-regex`
  (quality/unidentified/Blighted states, specific map modifiers, avoid-hide,
  Logbooks/Invitations), `regex-parity` (full online mod lists, T17/Nightmare,
  map conversions, Heist, vendor sockets, PoE2 waystone/tablet Want/Avoid),
  `price-relax` (tick-preserving widened searches), `poe2-stats` (duplicate
  trade IDs, 1.0 DB integrity), `guide-timer` (live zones, map log hints,
  restored hideout/map/campaign guide states).
- Electron/CDP run:
  - PoE1 log zone `The Coast` → campaign state `Hero lvl 90`, guide step present.
  - Append `Cemetery Map` → campaign zone updates, timer auto-starts with
    `runName = "Cemetery Map"`, `timerOn = true`.
  - Regex Builder opens in `PATH OF EXILE 1` mode with categories Maps /
    Expedition Logbooks / Invitations / Other items, the new presets and state
    fields; smoke capture shows the new builder.
  - Map/timer unit coverage: PoE1 Arena Map and Coward's Trial, PoE2 Molten
    Vault map vs The Molten Vault campaign zone, PoE2 map list and side areas.
- Live trade API (league ID `Covens`): one Zana's Ingenuity price check after
  cooldown — exact-all-mods 0 results, smart first fallback found 5 listings
  (30/44/60/80/85 div) all carrying both presence mods. Verification was kept
  to that single price check (2 search requests) after the earlier blocked
  window; no further probing.
- Audits: `npm run audit:overlay` (77 checks), `npm run audit:campaign`,
  `npm run audit:stats` (trade-stat mapping + unique variant/choice metadata),
  `npm run test:matrix` (173 tests), overlay smoke.

## 0.99.0 — Helper / Stopwatch split and area-ID modes

- The pinned guide is renamed **Nyxih Helper** and is guide-only. It shows when
  the current area has info (campaign guide steps, hideout/town state) and hides
  in maps/unknown areas with no info; it no longer hides while a map timer runs
  and no longer switches with the timer. The old 0.98.9 map-timer guide-toggle
  branch was removed.
- **Stopwatch** is a separate Companion rail page and the target of the timer
  window's *Start new* action. It owns the panel toggle, start-new dialog,
  categories, saved timers, active-run actions and the optional *Auto-start map
  runs* setting. Old `mini-categories`/`mini-runs` views remain accessible from it.
- **Area classification:** `data/area-index/<game>.json` (generated from local
  world-area data + POB `WorldAreas`) is looked up by the `Generating` area ID
  paired with the entry line. Tracker state now carries `areaId`, `areaClass`,
  `zone.isHideout`, `zone.isTown`, `hasInfo` and `isMap`. PoE1 duplicate names
  (The Coast Act 1 vs Act 6, The Den) resolve by the ID's act; PoE2 The Molten
  Vault (`G3_9`) stays campaign while Molten Vault (`MapVaalFoundry`) is a map.
- **Auto-start gating:** `src/main/game/map-run.js` requires a positively
  classified map ID + `timerOn` + `mapTimerAutoStart` + idle timer; unknown/new
  maps never auto-start, map-to-map moves do not restart, and manual timers are
  never replaced. The Stopwatch panel is independent of Helper visibility.
- **Verification:** `npm run test:matrix` 194/194, `npm run audit:overlay` 81/81,
  Electron smoke (including Helper and Stopwatch page checks), and all data
  audits green.

## Sources

- [PoE Wiki — Guide:Regex](https://www.poewiki.net/wiki/Guide:Regex)
- [PoE Wiki — Stash](https://www.poewiki.net/wiki/Stash)
- [3.28.0 patch notes](https://www.pathofexile.com/forum/view-thread/3913392)
- [3.30.0f notes](https://www.pathofexile.com/forum/view-thread/4023682),
  [3.30.0 wiki](https://www.poewiki.net/wiki/Version_3.30.0)
- [Exiled Bench — PoE Regex Guide](https://www.exiledbench.com/blog/poe-stash-search-regex-guide)
- [Exiled Bench — Map Rolling 3.30](https://www.exiledbench.com/blog/efficient-map-rolling-guide)
- [PoE Wiki — List of modifiers for maps (low tier)](https://www.poewiki.net/wiki/List_of_modifiers_for_maps_(low_tier))
- [PoE2 Wiki — List of maps](https://www.poe2wiki.net/wiki/List_of_maps)
- [PoE Price Check — PoE1 regex builder](https://poepricecheck.eu/tools/poe-map-regex/) / [PoE2 regex builder](https://poepricecheck.eu/tools/poe2-regex/)
- [PoE Wiki — Expedition Logbook](https://www.poewiki.net/wiki/Expedition_Logbook), [List of logbook mods](https://www.poewiki.net/wiki/List_of_logbook_mods), [Nightmare Map](https://www.poewiki.net/wiki/Nightmare_Map), [Contract](https://www.poewiki.net/wiki/Contract)
- [Exiles Base](https://exilesbase.com/), [poe2source Regex Builder](https://poe2source.com/tools/regex), [REGEX-BUILDER-PARITY.md](REGEX-BUILDER-PARITY.md)
- [PoE Overlay changelog](https://www.poeoverlay.com/changelog/poe-overlay) /
  [2.46.0 campaign guide](https://www.poeoverlay.com/changelog/poe-overlay/2.46.0)
- [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade) —
  unique filter and item-filter serialization conventions.
- [Exile-UI Map-Tracker](https://github.com/Lailloken/Exile-UI/wiki/Map%E2%80%90Tracker)
- [Zana's Ingenuity on PoEDB](https://poedb.tw/us/Zanas_Ingenuity)
