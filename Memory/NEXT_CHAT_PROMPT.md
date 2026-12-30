# New-chat continuation prompt — Nyxih Farming Plans work

> **STATUS UPDATE — 2026-12-30 (current release):** **Nyxih 1.0.1326 is published and installed** from release commit **52f59b37ff3d8f7695c82569d2c09b6e98115b8a** / annotated tag **v1.0.1326** (CI **52658981723** success, published 2026-12-30T02:04:14Z), with **Services 0.6.3 live** (migrations `0008_public_plan_likes.sql` + `0009_public_plan_league_backfill.sql`; backfilled legacy plans appear in the default league filter). Public Plans now has the two-line liked list, description-first detail, like-after-copy, Most Liked ranges/league filter, an in-place copy update, 1200-char description and league selectors. Confirmation dialogs, installer folder prompt, Nyxih-blue installer/update surfaces and the **Nyxih Companion** installer header are included. Verification: public **995/995**, backend **27/27**, overlay130, data2valid/31warnings, npm audit0, post-bump source and installed smoke both **SMOKE_OK 127 captures 0 renderer errors**; installed1.0.1326.0 matched 621/621 files. State restored hash-exact and installed app relaunched8. See top of `Memory/HANDOFF.md` / `Memory/LOCAL_MODEL_LOG.md` and CHANGELOG `Release1.0.1326` for hashes/evidence. **No pending approval/action.**

> **SUPERSEDED pre-release note (now released as 1.0.1326):** the redesign source was committed as **99ab49ca6692a2fc55fcff6c764e8698eb22b050** + **2b405efe5836a134c0528ce58fb2344b54c61b15**, and backend 0.6.3 as **9523c58b07e8c2c2900340506c7b9dd4dbb84373** (migration `0008_public_plan_likes.sql`) followed by deployment record **d69d68a**. The previously pending approval, deployment and install are complete.

> **PREVIOUS RELEASE — 1.0.1325 (2026-12-30):** published from release commit **5a6d7a8368aa4f4e3f70dde6cbfff29f7fec5d82** / tag **v1.0.1325**, CI **52644868810** success, 00:26:04 UTC. Prior implementation commits **e57afbff22d0fd8499d7d7da702788daebaa8c33** and **ec306cfd2011c429e9f68438dfd941c7a2345a03**. Correct choice totals remain **48 nodes / 155 options**. The rest of this file is the historical brief.

You are continuing work on **Nyxih**, the user's Path of Exile 1/2 companion, overlay, Price Check, Trade Search, Builds and Farming Plans app.

## Start here — authoritative memory and state

1. Read `C:\AI\AI_Memory\AGENTS.md` and the project `AGENTS.md` (some current-release wording in it is stale; Git and the newest `Memory/HANDOFF.md` entries win).
2. Read the top/newest entries of `Memory/HANDOFF.md` and `Memory/LOCAL_MODEL_LOG.md`; also `Development/CHANGELOG.md` and `docs/FEATURES.md` newest entries.
3. Workspace: `C:\AI\Projects\Nyxih`. Repo: `https://github.com/Kyro-Sohlen/nyxih`, branch `main`.
4. In this shell `ELECTRON_RUN_AS_NODE` is set to `1`; set `$env:ELECTRON_RUN_AS_NODE=$null` before launching Electron, smoke, or the app. Also `$env:NYXIH_OCR_DEBUG=$null`.
5. Use `read`/`grep` tools rather than shell file reading/searching where possible. Before edits read the actual files.

## Git / release state

- Working tree was clean when this prompt was written.
- Current `main` HEAD: **`683f4418 Add official PoE1 Atlas schema converter`**.
- Recent commits:
  - `5989f96a` Vendor official GGG 3.30.0c PoE1 Atlas tree and art
  - `57c37297` Document PoE1 atlas candidate data findings
  - `0776175c` Add typed tablet affix budgets to farming plans
  - `a020fe40` Release Nyxih 1.0.1324; `2bc0225c` Record the 1.0.1324 release
  - `70277845` Release Nyxih 1.0.1323; `ae8603de` record; `2bc6a4dc` roll-comparison removal/exact-unique fix
- **Published/current release: 1.0.1324** (tag `v1.0.1324`, release commit `a020fe40`, CI run 52625882303 success, published 2026-12-29T22:23:35Z). Backend **Services 0.6.2 unchanged**, no backend work.
- **Installed app: 1.0.1324.0**, running (about 7–8 Nyxih processes). None of the new Farming Plans or PoE1 data work is released or installed.
- Previous 1.0.1323 included the Rite of Passage Price Check recognition fix and rare 5% defaults. 1.0.1324 removed unsolicited roll-comparison UI and fixed exact unique minima being overwritten after fetch. Do not reintroduce those removed UI features.
- Release requires **fresh explicit user approval for that version** before bump/tag/publish/install. No release has been approved for the current farming/Atlas work.

## Current user objective (paused/blocked autonomous goal)

The user asked, in order:

1. Farming Plans tablets:
   - Rare tablet max **2 prefixes and 2 suffixes**.
   - Signal Prefix/Suffix like item modifiers: red **P**, blue **S**.
   - Mandatory section shows prefix/suffix counts and blocks adding over budget.
   - Picker interactive: show all types when both available, only suffix when prefixes full (and vice versa).
   - Rename **Optional / luxury** to **Optional / extra**.
   - Mandatory rows search as required AND terms.
   - Optional rows are **any-one-matches**, and only included if mandatory leaves a free slot of that affix type.
   - Regex and Trade must not AND every selected modifier together; Trade must open above Farming Plans.
2. Then make Farming Plans work with **PoE 1 with its own Atlas tree**.
3. Also fix the existing **PoE 2 Atlas artwork**: not every node has correct background image; some are repeated/wrong.

The autonomous goal was marked blocked after repeated rounds because application integration and art audit were not finished. Do not claim completion.

## Completed: tablet affix/budget/Trade batch (unreleased, pushed)

Implementation commit **`0776175c`**.

- Added `src/renderer/js/atlas-farming-core.js`.
- `src/renderer/js/regex-affixes-poe2.js`: all 97 tablet tokens now have `affix:'prefix'|'suffix'`.
  - Counts: **13 prefixes, 84 suffixes**.
  - 73 were directly observed from live GGG listing mod tier strings (`P1`, `S1`, etc.); remaining 24 were suffix-specific and classified suffix. This evidence is in ignored `.smoke/live-tablets*.json` and `.smoke/tablet-affix-types.json`.
- `atlas.js`, `atlas.html`, `atlas.css`, `atlas-public-core.js`, `atlas-trade-core.js`:
  - P/S badge and `P n/2`, `S n/2` mandatory counters; accessible titles.
  - mandatory picker filters to available types and rejects over-budget picks.
  - optional eligibility based on mandatory free prefix/suffix slots; invalid previously stored optional chips remain stored but display struck-through “no free slot — not searched”, and are excluded from generated search.
  - Optional / extra label everywhere current (old changelog/history naturally remains).
  - `buildTabletFarmingRegex`: mandatory each as separate quoted AND term; eligible optional as one quoted `(...|...)` any-one term.
  - `buildAtlasGroupQuery(tablet, required, {optionalMods})`: first `{type:'and',filters:required}` group, then `{type:'count',value:{min:1},disabled:false,filters:optional}` only when eligible optional exist. Waystone queries unchanged.
- `src/main/main.js` `raiseTradeAboveNyxihPanels`: after explicit Farm Trade, re-lifts at 180/550/1100ms, release normal alwaysOnTop at 2200ms. Existing 130 overlay audit passed.
- Tests added to `test/atlas.test.mjs`; `test/atlas.test.mjs test/currency-style.test.mjs` passed **25/25**.
- Full suite after farming changes: **984 tests, 983 pass, 1 fail** — `test/price-rarity-filter.test.mjs:39` is existing **live GGG** test blocked by GGG Rate limited cooldown caused by temporary affix probe; not a code assertion. It still showed cooldown on retry a few minutes later. Retry once cooldown clears before final claim. The probe used ignored `.smoke/fetch-tablet-affixes.cjs`, `.smoke/rate-limit-affix-probe.json`; no tracked state.
- After adding PoE1 converter test, full total is likely 985 but full suite was not rerun. New converter regression passed 1/1.
- **No source/installed smoke yet for this batch.** It changes UI and should get smoke after integration; fresh backup/restore required.

## Completed: official PoE1 Atlas data + converter (unreleased, pushed)

The local `.tools/poe1-data-current/passive_skill_trees/Atlas.json` (and AtlasCurrentLeague) is **stale 3.27.0**. Do not use it. Candidate from trigun0x2 was useful research only; **do not use**. User approved proceeding with GGG official source.

- Pinned official source: <https://github.com/grindinggear/atlastree-export>, commit **`24bd611b33fb727c0d1264185599fdd973d02d2d`**, message `3.30.0c`, dated 2026-11-18.
- Committed in **`5989f96a`**:
  - `data/poe1/atlas/tree.json` = official standard `data.json` (1,119 raw nodes incl. helper root rows; 150 points)
  - `data/poe1/atlas/assets/` = all 42 matching GGG webp/png sprite sheets from same commit
  - `data/poe1/atlas/SOURCE.md` pins commit and warns not to mix versions; `UPSTREAM-README.md`.
- Official schema: nodes keyed by skill id (`skill,name,icon,stats,group,orbit,orbitIndex,out,in`, flags `isNotable/isMastery/isKeystone/isWormhole/isMultipleChoiceVariant`, `variantEffects`, `flavourText/reminderText`); groups have `x,y,orbits,nodes,background`; constants `orbitRadii`, `skillsPerOrbit`; `sprites` has multiple zoom levels with rect coordinates keyed by official icon path; `tree:'Atlas'`, `min_x...`, `points`.
- Converted in **`683f4418`**:
  - `scripts/convert-poe1-atlas.mjs` exports `convertPoe1Atlas(source)` and CLI `node scripts/convert-poe1-atlas.mjs <official-tree.json> <normalized.json>`.
  - Validated normalized graph: **1,118 nodes**, **1,052 symmetric edges**, root **29045**, 150 points.
  - Coordinates formula confirmed against candidate: `x = group.x + radius*sin(2π*orbitIndex/skillsPerOrbit[orbit])`, `y = group.y - radius*cos(...)`; sample node 31 = (-2758.59,-4383.38).
  - Root 29045 has blank official name -> normalized name `Atlas Start`, `atlasRoot:true`; placeholder node id `root` skipped.
  - 149 mastery markers `mastery:true, allocatable:false`; kinds root/keystone/wormhole/notable/mastery/passive. Multi-choice variants stored as `choices:[{name:'1'..n', stats:[...]}]` (official gives no option names).
  - Preserves sprites/groups/constants for renderer, `iconKey` original icon path.
  - `test/poe1-atlas-converter.test.mjs` passes: geometry, counts, root, mastery, choices and existing `buildGraph/cleanPlan/toggleNode/spent` produce 9 points path to node31.
  - Normalized output only in ignored `.smoke/poe1-atlas-normalized-draft.json`; **not loaded by app yet**.

## What remains — next coding steps

### A. PoE1 Farming Plans integration

- Current app is PoE2-only in `src/main/atlas-store.js` (requires fixed `data/poe2/atlas/tree.json` and `masters.json`) and IPC `nyxih:atlas:tree` returns that singleton.
- Need load both official normalized PoE1 graph and existing PoE2 graph, select by **explicit atlas/game profile** (user asked “with its own atlas tree”; avoid conflating Trade/character game profile unless decided/verified). Likely `atlas-store` state per-game or payload `game:'poe1'`, migration preserving existing PoE2 plans. No implementation started.
- Renderer `atlas.js` imports fixed PoE2 `atlas-core`, `POE2_AFFIXES`, hardcoded TABLET_TYPES and `SUBTREES` 7 PoE2 names; `atlas-core.js` `spentByTree` expects those. Need dynamic PoE1 regions/subtrees, 150-point budget (PoE2 displayed no capped blocking; PoE1 official points150 likely enforce), no merchants/warmasters masters catalog for PoE1 unless sourced. Do not invent.
- Renderer `atlas.js` canvas drawing uses PoE2 `tree.art.background/subtrees`, node.icon files and frames. PoE1 official uses sprite sheets at multiple zoom levels; draw correct rectangle from `iconKey` and official states, backgrounds/group backgrounds/frames/lines. Assets live in data not renderer assets; main IPC must expose read/URL or copy via build stage. None implemented.
- Existing PoE2 current tree `data/poe2/atlas/tree.json` patch `1.0.1.2.2`, 281 nodes/300 edges, 6 subtree bgs + main; masters catalog. Preserve it.
- Likely tests for store migrations, IPC payload, graph switching, 150 budget, saved plan game isolation, PoE1 sprite draw mapping. None yet.

### B. Wrong/repeated Atlas backgrounds audit

- `tree.art` PoE2 current has `background` plus six named subtree backgrounds (Ritual/Breach/Delirium/Abyss/Incursion/Expedition) and frame array; node icons are separate `atlas-icons/*.webp`.
- User reported some node/background images repeated/wrong. Not diagnosed or fixed. Need authoritative GGG PoE2 current export / screenshot matching; do not guess. Inspect `data/poe2/atlas/tree.json`, `src/main/data/atlas?` builder `scripts/build-atlas-dataset.mjs`, `src/renderer/js/atlas.js` `artImage/draw`. Candidate official PoE1 has proper group backgrounds; PoE2 may need similar group background mapping or icons audit.

### C. Verify and release

- Full test after cooldown, style/audit, source smoke and installed smoke (fresh backup of `%APPDATA%\Nyxih` and `Documents\Nyxih`; smoke mutates user state, restore exact and relaunch).
- Run overlay audit, validate:data, npm audit.
- Do not release until all above done and user explicitly approves new version (next would be1.0.1325 after existing1.0.1324).
- After release: bump package/lock/version.json/NOTICE/README/docs/FEATURES/licensing/readme test/CHANGELOG/release notes, commit/tag/CI/assets/attestation/install/record. Follow previous release records.

## User preferences / lessons

- User is direct and has been frustrated by long delays and unsolicited UI. Do **not** add features not asked. Price Check must show actual filters and listing prices only; roll comparison UI and listing “printed rolls higher/lower” labels were removed in1.0.1324 and must stay gone.
- Be honest about incomplete work and test limitations; never claim smoke/release complete without evidence.
- User wants an accurate tree: use official GGG export pinned, not random forks or stale local data.
