# Nyxih — Features

**Status:** current as of 1.0.1335 (2027-01-02)
**Repo:** `C:\AI\Projects\Nyxih`
**Purpose:** Path of Exile 1 & 2 overlay with **campaign guidance companion**, **manual/on-demand price checker** and a local **Path of Building build viewer / trade bridge**. It is not a build planner or DPS calculator.

**Import source policy (since 1.0.1328, 2026-12-30):** automatic website fetching for Mobalytics and Maxroll is disabled pending written permission, and poe.ninja's builds/profiles endpoints are explicitly closed to third-party use by its API documentation. Their fetchers/converters stay in the codebase behind `BUILD_SOURCE_ACCESS` flags; direct PoB codes/XML, pobb.in (documented public `/raw` API) and SolvedExile share links remain enabled.

---

## 1.0.1335 highlights (2027-01-02)

**Released 2027-01-02.** Maintenance release solely to verify the restored startup auto-update path from fixed 1.0.1334 to a newer release. No behavior change beyond version metadata. Existing affected builds older than 1.0.1334 still run the old interactive-installer code and need one manual update to 1.0.1334 or newer; future releases then auto-install silently. **Live verification passed:** normal startup of installed1.0.1334 downloaded1.0.1335, logged `isSilent:true`, executed setup with `--updated,/S,--force-run`, relaunched from installed exe at14:37:48 and reported version1.0.1335 with8 Nyxih processes and0 setup processes. Release commit **`a33fe6d8550b11a6218c56277f56920580ad8f2f`**, tag `v1.0.1335` object **`2a05009c8fe48c2585e8d4c33072b230147c654e`**, CI **53303983255**, published **2027-01-02T13:36:01Z**; setup **201,762,411**, portable **184,103,976**, blockmap **210,843**, latest.yml **348**, attestations pass, packaged compare **627/627**. Actual pre-test state restored hash-exact, installed1.0.1335 relaunched.

## 1.0.1334 highlights (2027-01-02)

**Released 2027-01-02.** Client-only fix for automatic startup updates, plus the previously unreleased Price Check click-away correction; Services 0.6.4 unchanged.

- **Startup auto-update regression confirmed on packaged 1.0.1332:** launched normally at 14:12:08; it checked, downloaded `Nyxih-1.0.1333-setup.exe`, logged `Install: isSilent: false`, `Executing … --updated,--force-run`, exited Nyxih, and left **Nyxih Setup** open on “Choose Installation Options — Next > / Cancel” with 1.0.1332 still installed. Root cause: commit `8c2ab88b` (2026-12-20) changed both `updater.quitAndInstall(true, true)` calls to `false`. With `oneClick:false, allowToChangeInstallationDirectory:true`, false launches the NSIS assisted wizard after the old process is already gone; without a click it never installs or relaunches. This explains users not receiving updates over recent days while manually running the setup works.
- **Fix:** both `installUpdate()` (Update button) and `autoUpdateOnStartup()` now call `updater.quitAndInstall(true, true)` again, passing the installer’s `/S` silent flag so it upgrades and starts the new build. Our own update/starting splash covers the gap. Tests now assert exactly two install calls, both silent, and forbid `quitAndInstall(false, true)`.
- **Also included (previously committed to main only):** `closePrice({refocusGame:false})` on outside click, so dismissing Price Check by clicking another window does not pull PoE foreground. This is separate from the user’s unexplained ordinary-app focus bouncing and is not claimed as its fix. Ordinary-app focus interference is unresolved and currently not occurring per user.
- **Verification:** public **1024/1024**; packaged reproduction evidence saved in `.smoke/autoupdate-test-1.out/.err` and installer screenshot. Release commit **`9e310a41aec9ee860cf36d5a6de0cb073baca026`**, tag `v1.0.1334` object **`c45bb0688466358c5d5eadef0a0ef925a5f146e6`**, CI **53302828166**, published **2027-01-02T13:24:40Z**; setup **201,762,455**, portable **184,103,878**, blockmap **210,736**, latest.yml **348**, attestations pass, notes live. Manual install1.0.1334 needed once on affected older builds because the old updater code is what is running. From installed fixed1.0.1334, ordinary startup successfully auto-downloaded and installed1.0.1335 with `/S`, silently relaunched and cleared the restart marker; see1.0.1335 entry/changelog.

## 1.0.1333 highlights (2027-01-02)

**Released 2027-01-02.** Client-only fixes for attack-weapon default filters and a companion first-frame repaint; Services 0.6.4 remains live.

- **Attack weapon properties now start ticked:** the screenshot’s rare **Engraved Knife** (Daggers, attack weapon) showed `Phys. DPS (179.2)`, `Atk. Speed (1.6)` and `Crit. Chance (15%)` unchecked. PoE2 defaults had copied a heuristic allow-list that omitted daggers for Phys. DPS and unconditionally passed `false` for attack speed and crit; PoE1 had the same speed/crit false gate. All existing offensive weapon property rows now default on for attack weapons in both games: Phys./Ele./Total DPS (whichever exist), attack speed and crit chance. Caster weapons keep their previous selective defaults. For PoE2, enabling DPS/speed/crit summaries also ticks the visible contributing local affixes (physical/attack-speed/crit rolls), like the existing DPS-contributor rule. Verified synthetic **Engraved Knife** ticks `weapon.pdps`, `weapon.aps`, `weapon.crit` with computed floors, and the real parsed Obsidian Dagger integration test ticks its raw physical/crit affixes and all weapon properties.
- **Companion menu first-frame paint:** no Price Check/UI code had changed in 1.0.1332. After the install/relaunch the companion screenshot showed only the right-hand slice of the Companion in a 528px window (the rest was dark backdrop). Reopening/repainting restored the full window. This is the same transparent-window stale-first-frame class already documented for `repaintLens()` and `showTasks()`. New `repaintCompanion()` calls `webContents.invalidate()` before `presentCompanion()` shows the hidden window and at 40/160/420ms afterward, without moving or focusing it. Live recheck after repaint showed the full 530px window with rail, title, cards, guide and version.
- **Verification:** public **1023/1023** (new `test/companion-first-paint.test.mjs`; updated attack-weapon defaults in `test/weapon-defaults.test.mjs` and rare magic-dagger defaults in `test/price-ggg-and-updates.test.mjs`), overlay **130**, validate **2 valid / 31 warnings**, npm audit **0**; post-bump source smoke **SMOKE_OK, 0 renderer errors**. Release commit **`7e26f8a536f9a2c80f27d96fee1ff51779a7b48e`**, annotated tag **`v1.0.1333`** object **`95550fe41cb683b6da8601a53c53b3f7566e67ae`**; CI **53297666702** success; published **2027-01-02T12:36:18Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1333>. Setup **201,762,275 bytes**, SHA-512 `nZDVgC2l9YHppm4u+esbUEnRrjHlPKe2X2r7+wuqWmW78w6opHfl6bRfCjokNjU56Vnf3V85faAc2aP6kLn/0w==` matches latest.yml; portable **184,100,077** (MZ); blockmap **210,729**; latest.yml **348**; four strict attestations passed; custom notes live/body-matched; URLs200. Installed **1.0.1333.0** / file `1.0.1333`; packaged compare **627/627**,0 diffs. Installed smoke first attempt **SMOKE_OK,128 captures,0 renderer errors**, priceAgnarRunesOk/atlasStrategiesUiOk/buildsSmokeOk true. After real state restore, installed first open painted the complete Companion at530px (sha256 `e43a68464be72f872a2b514c022a3f11190f35b4e20ec3c97842d7b332e5c4ce`).

## 1.0.1332 highlights (2027-01-02)

**Released 2027-01-02.** Client-only correction to Price Check’s Open in Trade / Open in browser actions; Services 0.6.4 remains live with no backend change.

- **Per-listing preview buttons now send the real, complete listing.** Root cause reproduced with the live The Unborn Lich listing: the old payload only carried `listing.mods` (the compact comparison row `74% increased Desecrated Modifier magnitudes`), so `listingSearchQuery` emitted only `explicit.stat_586037801 {min:74,max:74}`. It omitted the granted skill and all four unrevealed slots. `listingActionPayload` now also carries the enriched `displayMods` array and corrupted state. GGG’s raw granted-skill hash is preserved as `skill.feast_of_flesh`; unrevealed rows retain `veiledSide` prefix/suffix. `listingQueryFilters` uses a new display-row path that trusts the GGG source `statId`, falls back to text resolution only when needed, and converts unrevealed rows to exact count filters.
- **Live per-listing query after fix:** `The Unborn Lich` + `Ravenous Staff`, `skill.feast_of_flesh {min:20,max:20}`, `explicit.stat_586037801 {min:74,max:74}`, unrevealed prefix `{min:2,max:2}`, unrevealed suffix `{min:2,max:2}`, `misc_filters.veiled=true`, `corrupted=false`. GGG accepted it and returned 31 listings; inspected results had level20 Feast of Flesh, 74% magnitude, two Unrevealed Prefix and two Unrevealed Suffix rows. Both per-listing button handlers are covered by actual event-listener tests proving they send that `displayMods` payload to listing-url and in-app Trade Search actions.
- **Footer buttons no longer reuse a stale or half-finished query.** Previously Open in browser directly opened `ctx.trade.url` and Open in Trade used `ctx.trade.queryBody`; after edits they could send an older query, and during onParsed preview `priceCheck` was enabled with only `item` so it had no query body. New shared `priceCheckSelectionPayload(ctx,…)` is used by both normal Search and footer actions. `previewCurrentPriceSelection` calls a local preview-only check of the current visible filters (previewOnly now returns the would-be `queryBody`), then Open in Trade imports that fresh body, or Open in browser runs it to obtain the URL and opens it. Buttons are disabled while a check/action is in flight; `runFooterAction` prevents double actions and surfaces errors.
- **Unrevealed applies to every item, not only uniques.** `poe2UnrevealedModifierGroups` now builds exact prefix/suffix count rows for normal, magic and rare items as well as uniques; those rows start ticked for every rarity. `buildQuery` sends trade-site `misc.veiled=true` (`Unrevealed: Yes`) whenever `item.isVeiled`, in both games and even if the editable count rows are unticked — it is item identity, never silently dropped. Parser accepts `Desecrated Prefix/Suffix`, ordinary `Unrevealed Prefix/Suffix`, `Veiled Prefix/Suffix` and `Prefix/Suffix Modifier` placeholders. Per-listing query conversion also adds Unrevealed + exact counts for any rarity; PoE1 skips PoE2-only pseudo count ids if absent while still sending Unrevealed.
- **Verification:** public **1021/1021** (new `test/unrevealed-listing-actions.test.mjs`: payload, official stat-index listing query, both bound preview buttons, fresh footer selection helpers and stale-query regression), overlay **130**, validate:data **2 valid / 31 warnings**. Live checks above were made from the shipped source before tagging. Release record follows in the changelog.
- **Release and installed verification:** release commit **`18dad7064d6afbfba8967a835409f798eb217a6c`**, annotated tag **`v1.0.1332`** object **`4100f39a95f34bd7e2b89e54499d5beaaf2125ee`**; CI **53294089898** success; published **2027-01-02T12:03:23Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1332>. Setup **201,761,989 bytes**, SHA-512 `TGoEMRADCJhKMkUzRTPhRNWCvc815mQT7urtrSSiGvlThh03x2P8oIakdEfdYAPgF9528H9muaxz7gbXnrib7w==` matches latest.yml; portable **184,103,212** (MZ); blockmap **210,670**; latest.yml **348**; four strict attestations passed; custom notes live/body-matched; URLs 200. Installed **1.0.1332.0** / file `1.0.1332`; packaged comparison **627/627**, 0 diffs. Post-bump source smoke **SMOKE_OK, 0 renderer errors**; installed smoke clean retry **SMOKE_OK, 128 captures, 0 renderer errors**, priceAgnarRunesOk/atlasStrategiesUiOk/buildsSmokeOk true after an unrelated N-lens focus flake. Real state restored hash-exact and installed 1.0.1332 relaunched.

## 1.0.1331 highlights (2027-01-02)

**Released 2027-01-02.** Client-only correction to 1.0.1330’s unrevealed-modifier handling; Services 0.6.4 remains live with no backend change.

- **Unrevealed Abyss search now uses exact slots plus the official property:** for The Unborn Lich, Price Check sends `pseudo.pseudo_number_of_unrevealed_prefix_mods {min:2,max:2}` and `pseudo.pseudo_number_of_unrevealed_suffix_mods {min:2,max:2}`, plus `misc_filters.veiled=true` (the trade site’s **Unrevealed: Yes** control). The generic property is only kept while a visible unrevealed-count row is enabled; unticking both visible rows removes it too. Removed the old hidden total-count injection. Live GGG checks: all 20 returned listings had raw `item.veiledMods` with exactly prefix×2 and suffix×2.
- **Numeric `Unscalable Value` rolls are now real numeric filters:** `70(60-80)% increased Desecrated Modifier magnitudes — Unscalable Value` was incorrectly marked presence-only (`values:[]`, `bounds:null`, `presence:true`), hiding its min/max inputs and letting post-search bounds widen it to a 67–80 band. Parser now keeps values/bounds when an unscalable line carries a printed range; truly numberless effects (Raven-Touched, Fear Incarnate) stay presence-only. The magnitude row shows editable min70, is `uniqueExact:true`, and remains min70 after live search.
- **Fetched listing previews show unrevealed modifiers:** GGG raw items provide the four hidden slots in `item.veiledMods`, which `mapSearchMods` previously dropped. It now appends `veiled` rows: `Unrevealed Prefix Modifier` ×2 and `Unrevealed Suffix Modifier: of the Veil` ×2, in Abyss colour/tooltip, in Price Check and shared Trade Search cards.
- **Verification:** public **1014/1014**, overlay **130**, validate:data **2 valid / 31 warnings**, diff clean. The live query returned about 2.3k results; response still displayed magnitude min70 / uniqueExact true / presence false, and the first listing’s rendered preview contained the 2 prefix + 2 suffix unrevealed rows. Source smoke **SMOKE_OK, 0 renderer errors**, buildsSmokeOk/priceAgnarRunesOk/atlasChoiceIconOk true after an unrelated Builds hover timing retry. Release record follows in the changelog.
- **Release and installed verification:** release commit **`bf6c1f1403679eb8ca6a4d1d68e769e5d6148d96`**, annotated tag **`v1.0.1331`** object **`b6dbdab89c276a8708c9c0a549b0bddfe05e74cb`**; CI **53289183426** success; published **2027-01-02T11:16:45Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1331>. Assets: setup **201,760,092 bytes**, SHA-512 `cykKDRfAJ8RgINrFgQ6k3wDkNRq8ufoa3HIfVUPQ7P5lRGVLl1L5HXCiYpzeAUlx+ImIRLDLFJ2ZuUU9ORaXhA==` matching latest.yml; portable **184,100,095** (MZ); blockmap **210,795**; latest.yml **348**; four strict attestations passed; custom notes live; URLs 200. Installed **1.0.1331.0** / file `1.0.1331`; **627/627** packaged files matched, 0 diffs. Post-bump source smoke **SMOKE_OK, 0 renderer errors**; installed smoke retry exit0 **SMOKE_OK, 128 captures, 0 renderer errors**, priceAgnarRunesOk/atlasStrategiesUiOk/buildsSmokeOk true. Final shipped-code live check sent exact min/max2 counts plus `misc_filters.veiled=true`, kept magnitude min70/uniqueExact, and first listing preview contained all four unrevealed rows. State restored hash-exact; installed **1.0.1331.0** relaunched (7 processes).

## 1.0.1330 highlights (2027-01-02)

**Released 2027-01-02.** Client-only update-crash and Price Check correction; Services 0.6.4 remains live with no backend change.

- **Update EPIPE dialog fixed:** on some Windows update restarts, the old process wrote diagnostic output after its inherited stdout/stderr reader had closed. Node raised an unhandled `EPIPE` stream error, which Electron showed as “A JavaScript error occurred in the main process” even though the update completed. `src/main/stdio.js` now keeps safe error listeners on both output streams from startup. The failure is reproduced by a child process writing to a closed stdout: unguarded exits 1 with unhandled EPIPE; guarded exits 0 with no stderr.
- **Unique items start with every resolved modifier shown and ticked:** this applies to identified uniques in both games and includes ordinary implicits, fixed-value rolls, numberless presence effects and granted-skill rows. Horror's Flight now shows 8/8 filters ticked and sends both `Gain 1 Fear Incarnate when you Cull a target` and `Raven-Touched`; Grip of Kulemak likewise ticks `Inflict Abyssal Wasting on Hit` with its two numeric rolls. Users can still untick individual rows; the default is no longer a curated subset.
- **Unrevealed Abyss modifiers are searchable and visible:** The Unborn Lich exposes checked, editable rows **2 Unrevealed Prefix Modifiers** and **2 Unrevealed Suffix Modifiers**, using the official prefix/suffix pseudo-stat IDs. The query also sends `misc_filters.veiled=true`. The old invisible count injection in `buildQuery` was removed so unticking a visible count actually removes that constraint. A Heart-of-the-Well fixture (2 prefix, 3 suffix placeholders) verifies the same behavior.
- **Misleading unique-pool warnings removed:** Price Check no longer shows `not in known unique pool` or `unique pool incomplete` chips. Unique-pool facts also stop counting granted-skill lines and veiled placeholders as unknown unique rolls.
- **Verification:** public **1013/1013**, overlay **130**, `validate:data` **2 valid / 31 warnings**, `git diff --check` clean. New regressions cover the exact three supplied items, actual rendered rows, generated queries, manual unticking/editing and the closed-stdout EPIPE reproduction. Source smoke passed `--skip-lens-focus`: **SMOKE_OK, 0 renderer errors**, priceAgnarRunesOk/atlasChoiceIconOk/buildsSmokeOk true, after one retry of an unrelated Sanguar bulk-toast timing flake. Real user state restored hash-exact. Release record follows in the changelog.
- **Release and installed verification:** release commit **`7a223be00a10b033fb0e695e04d803600b49ed62`**, annotated tag **`v1.0.1330`** object **`e515c5a7fa04f2a9ac1266da3a570b5b125fb3b2`**; CI **53281534603** success; published **2027-01-02T10:04:00Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1330>. Assets: setup **201,759,395 bytes**, SHA-512 `AEVcRz/YCqUXZXQWul0pVrs9XhXTCGzvOXK08FiXuev8ANTc9K4BOI2mVbJqvhsKEgnGxK7jLTs1LftZVVb13g==` matching latest.yml; portable **184,100,375** (MZ); blockmap **210,811**; latest.yml **348**; four strict attestations passed; custom notes live; URLs 200. Installed **1.0.1330.0** / file `1.0.1330`; **627/627** packaged source + Atlas + changed passive-tree files matched, 0 diffs. Post-bump source smoke **SMOKE_OK, 0 renderer errors**; installed smoke exit 0 **SMOKE_OK, 128 captures, 0 renderer errors**, priceAgnarRunesOk/atlasStrategiesUiOk/buildsSmokeOk true. State restored hash-exact; installed **1.0.1330.0** relaunched (7 processes).

## 1.0.1329 highlights (2026-12-30)

**Released 2026-12-30.** Client-only Path of Exile 2 passive-tree correction; Services 0.6.4 remains live with no backend change.

- **Class- and ascendancy-specific passives now display correctly:** Nyxih was using only the generic base form from GGG's public tree file, which omits the per-class alternatives. Shadow's allocated **Essence of the Storm** position is now **Weak Points**, with its Extracted Impale effect text and its own icon rather than Storm Weaver art. The same correction covers all 175 switchable nodes.
- **Chosen attributes and player variants are respected:** PoB XML `VariantOverride` and `AttributeOverride` selections are read, so an allocated attribute shows the chosen attribute's name, +5 stat and icon (for example Dexterity), and choice passives show the selected option rather than the generic header.
- **Refreshed tree and artwork:** official tree rows were updated from the previous snapshot to the current 1.0.1 layout (5,458 named nodes, 5,677 edges, 2,054 groups). The icon/overlay atlas was rebuilt to include all replacement icons and Abyssal Lich frames, and leftover formatting codes such as `[Jewel] Socket` or `<underline>` no longer appear in names or effects.
- **Coverage:** all 10 classes and 27 ascendancies were audited as 37 context combinations (583 option selections, 0 resolver mismatches, 0 missing replacement icons). The switchable table belongs to Huntress, Warrior, Duelist, Druid, Witch and Shadow plus Abyssal Lich; Ranger, Mercenary, Sorceress and Monk have no class-key entries in that table. New regression coverage walks every selector.
- **Pre-tag verification:** public **1009/1009**, overlay **130**, `validate:data` **2 valid / 31 warnings**, `git diff --check` clean. Source smoke passed **SMOKE_OK with 0 renderer errors** on a known-good baseline with `--skip-lens-focus`; the real active Atlas plan trips the unrelated harness `Allocate path` check because its node is already allocated. The real state was restored hash-exact.
- **Release and installed verification:** release commit **`a4868936c01c4546bae945169469e67ef4d13277`**, annotated tag **`v1.0.1329`** object **`3948249716569d9a59093b9a6577a14d4dd1ed6d`**; CI **52784994549** success; published **2026-12-30T15:56:58Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1329>. Assets: setup **201,759,239 bytes**, SHA-512 `vb7szxLFyd2sUsUd6ztY2HI/LmujTKcpWfGgNzDZL6igPA9A2iObhVQHHXgAPNvqj/M9Y9kvi9yJ8B9m3scAqQ==` matching latest.yml; portable **184,099,137** (MZ); blockmap **210,702**; latest.yml **348**; four strict attestations passed; custom notes live; URLs 200. Installed **1.0.1329.0** / file `1.0.1329`; **626/626** packaged source + Atlas + changed passive-tree files matched, 0 diffs. Post-bump source smoke **SMOKE_OK, 0 renderer errors**; installed smoke exit 0 **SMOKE_OK, 128 captures, 0 renderer errors**, atlasStrategiesUiOk/atlasChoiceIconOk true. State restored hash-exact; installed **1.0.1329.0** relaunched (7 processes).

## 1.0.1328 highlights (2026-12-30)

**Released 2026-12-30.** Client-only polish and permission cleanup; Services 0.6.4 remains live with no backend change.

- **Matte affix markers:** Farming Plans P/S are simple muted letters without bordered boxes; Regex Builder shows the same small P/S before modifiers only where the source data knows prefix/suffix type. Other token sets have no affix-type metadata and stay unmarked. The no-slot “not searched” treatment is unchanged.
- **Safe note and description formatting:** Bold / Italic / Underline via toolbar or Ctrl+B/I/U is available in the shared note window (generic notes, saved-search/folder/category notes and Farming Plan guide notes) and both Atlas Public description editors. Values stay plain strings using `[b]`/`[i]`/`[u]` markers with safe escaping, so saves, private share payloads, public plan payloads and Public Plans rendering work without HTML or a backend deploy. Saved-note tooltips show plain previews. Imported Build notes are display-only and never editable.
- **Remove local builds without touching files:** local Path of Building-folder builds now have Remove. It hides the entry in Nyxih via `nyxih.pobLibrary.hidden.v1`; the original XML in the Path of Building folder is not deleted. Scan/locate filter hidden ids and recalculate source counts; confirmation text states the file is unchanged.
- **Mobalytics native-tree parser fixed (permission-gated):** `buildVariants.values.passiveTree` (`mainTree`, `ascendancyTree`, `set1Tree`, `set2Tree` `selectedSlugs`) is now authoritative; polluted `exportToGame.passives` remains fallback only when structure is absent. The Screamheart Start Here variant corrected from 38 disconnected/noisy nodes to 26 (24 connected + 2 ascendancy), with all six variant counts and weapon-set allocations retained.
- **Restricted imports disabled pending permission:** `BUILD_SOURCE_ACCESS` gates Mobalytics, Maxroll and poe.ninja builds/profiles off. Recognised links from those hosts return manual browser-copy guidance with zero network calls; renderer keeps the matching `AUTOMATIC_SITE_IMPORT_DISABLED` set and skips existing saved-build metadata hydration. UI copy removes those brands and uses “Import build”; fetchers/parsers stay intact for future written permission. Direct PoB codes/XML and SolvedExile share/SEJ1 remain enabled. pobb.in now uses its owner-documented public `/raw` API (plus `/u/:username/:id`) instead of `/pob/`, with an identifying User-Agent and contact URL.
- **Release and installed verification:** release commit **`54d4567f3cfa5c9dc9112cab58256cb833c9bc8f`**, annotated tag **`v1.0.1328`** object **`31ea0395408d4473655c67f2d21b2a8ef8f763ca`**; CI **52723570551** success; published **2026-12-30T09:48:24Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1328>. Assets: setup **201,598,370 bytes**, SHA-512 `pn/fpEQ1r4EoUtqAitJpiootMlQSyJiPqRukQqk8G9BnZViwqv+yZVh6hx76QOjnibhBk5gmVlcmh9huhwtZ/A==` matching latest.yml; portable **183,944,198** (MZ); blockmap **210,596**; latest.yml **348**; four strict attestations passed; custom notes live; URLs 200. Installed **1.0.1328.0** / file `1.0.1328`; **622/622** packaged source + Atlas files matched, 0 diffs. Installed smoke exit 0: **SMOKE_OK, 128 captures, 0 renderer errors**, buildsSmokeOk/atlasStrategiesUiOk/searchSavedNoteWindowOk true, stderr 300 bytes (expected registry notices). Public **1004/1004**, overlay **130**, `validate:data` 2 valid / 31 warnings, `npm audit` 0, diff check clean; source and installed smoke backups restored hash-exact and installed 1.0.1328 relaunched (8 processes).

## 1.0.1327 highlights (2026-12-30)

**Released 2026-12-30.** Services **0.6.4** with migration `0010_carry_party_spots_repost.sql` is live and Nyxih 1.0.1327 contains the Public Plans fixes and the new carry spot lifecycle.

- **Bottom league picker and public filters fixed:** removed the `backdrop-filter` on the bottom-left Atlas league pill that broke its theme menu positioning. The Services bridge now forwards `sort=liked|new`, `range` and `league` to Public Plans instead of dropping them, so Most Liked ranges and the league filter actually query the server. Smoke chooses through the visible themed menus; `Standard` returns no plans and `All leagues` returns all three.
- **Update your own public listing in place:** an owned Public Plan now offers **Update public listing** (also in the Share dialog). It saves pending edits, finds the local original through its share link, pushes the latest snapshot to the same public listing and keeps its ID, likes and publication date. No remove/re-share needed. Other creators' plans still offer **Update my copy** after copying.
- **Carry base allowance, 0–5:** posting requires 1–5 free spots; **Edit spots** sets the base allowance 0–5. The server keeps that base and stores actual joined party members. Open spots = `max(0, baseSpots − joined)`; editing recalculates against the current party. Accepts and invites never reserve or decrement spots.
- **Real party membership only:** only the poster's Client.txt `has joined the party` and `has left the party` lines for an accepted/invited buyer character change spots. Area joins/leaves, disconnects, sent invites and acceptance do not count. Duplicate joins are idempotent; a third actual join against base 2 still shows zero, and one leave does not falsely reopen a spot.
- **Full hides; Repost reuses the listing:** at 0 open spots the carry becomes **Full**, leaves the board, rejects new requests and no longer expires. A real party leave makes it **Ready to repost** while still hidden; **Repost** reopens the same listing (same details, base, reviews/history) with a fresh one-hour lifetime and bump order, skipping the old 30-minute Refresh cooldown. Pause/Resume remains separate.
- **Services 0.6.4 deployment:** full D1 backup before migration was **223,868,387 bytes** (SHA-256 `C5D525FF11A2C0195753F78F4A77E392B0F88979114C51A59BADA627A909FFA9`); migration `0010` applied; Worker version **`cf6e3574-6218-4437-9392-a1d4db7f22c9`**; `/health` and `/meta` both **0.6.4**. Existing online check **20/20** and a focused five-identity carry lifecycle smoke passed with all temporary rows cleaned.
- **Verification:** public **995/995**, backend **28/28**, overlay input audit **130**, `validate:data` **2 valid/31 warnings**, npm audit **0**. Source smoke with `--skip-lens-focus`: **SMOKE_OK, 128 captures, 0 renderer errors**, all Atlas flags true plus `servicesSpotSyncOk:true`; backup `.smoke/state-backup-spots-pre-smoke` restored byte-exact.
- **Release and installed verification:** release commit **`d79ef372fefe0e8f7b49abdedb27b69d122c1edc`**, annotated tag **`v1.0.1327`** object **`275909d674f5a060d8b11b97e434f9e2693ac1e7`**; CI **52700711471** success; release published 2026-12-30T07:16:01Z. Assets: setup **201,592,180 bytes** (SHA-512 matches `latest.yml`), portable **183,938,540** (MZ), blockmap **210,697**, latest.yml **348**; four strict attestations passed and custom notes are live. Installed **1.0.1327.0** (file `1.0.1327`); **621/621** packaged source + Atlas files matched with 0 diffs. Installed smoke exit 0: **SMOKE_OK, 128 captures, 0 renderer errors**, all Atlas and Services flags true; stderr 3,397 bytes (26 expected `already in use` notices). Pre-release state backup appdata 4,886 files/227,795,539 bytes/hash `32e0dd57788a12f089229f8c7f9e7947142af4533ca53326e69fa960cb4f68e7`, documents 61/5,881/hash `e295bbc835524f2584e015477d07167ce4fe2e57070d187b827042a50ea2a333`, restored hash-exact after source and installed smoke; installed 1.0.1327 relaunched (7 processes). Evidence in `.smoke/` (`full-test-1.0.1327-pre-tag.log`, `source-smoke-1.0.1327-1.log`, `installed-smoke-1.0.1327-report.json`, `packaged-compare-1.0.1327.log`, `ci-view-1.0.1327.json`, `release-view-1.0.1327.json`).

## 1.0.1326 highlights (2026-12-30)

**Released 2026-12-30.** Services **0.6.3** with migration `0008_public_plan_likes.sql` is live and the redesigned Public Plans browser is available in Nyxih 1.0.1326.

- **Public Plans list and sorting:** the left list is exactly two lines per plan — name plus a non-clickable `Liked N` pill on line one; creator name only on line two. Downvotes are gone from the UI and API. Tabs are **New Plans** and **Most Liked**. Most Liked exposes `All time in this league` (default), `Last 7 days`, `Last 14 days` and `Last 28 days`, plus a League filter defaulting to the current plan's league. The list never contains Like controls.
- **Description-first public detail:** opened plans show only name, creator, published/updated date, game and league, total likes, the creator's description, and Copy/Update/Report actions. The public page no longer exposes allocated nodes, point totals, farming set-up, guide note or annotations; those appear after copying the plan. The Like control appears only when a saved local copy is linked to that public plan; one like per Services identity, click again to remove. The like is attached to the original across local edits/updates.
- **Copy provenance and updates:** a copied plan records `publicSource: {id, updatedAt, copiedAt}`. If it already exists, the public detail shows **Update my copy** rather than copy again. Updating asks first in the themed confirmation, then replaces the same saved strategy in place (allocation, description, guide note, annotations, set-up and name) while keeping the like attached; it does not add a duplicate. Duplicating a local copy clears its public provenance, so a fork is not a second linked copy.
- **Public description editor:** **Add description** / **Edit description** sits beside Add guide note in the Farming Plans stage header. It opens a 1200-character editor and explains that this text appears on the Public Plan post. The Share dialog has the matching 1200-character field and a League selector. The store, share payload and backend validator all keep the longer description and optional league.
- **League selector:** **League** at the bottom-left of the Atlas tree lists the current game's live GGG trade leagues (with the saved/current league retained as fallback), defaults to the saved trade league for that game, and mirrors into the Share dialog. Plans store `league`; changing it updates the plan and schedules a share-payload sync so public league metadata follows. New leagues simply appear when GGG refreshes the league list; choose the new league and save/re-share as usual.
- **Nyxih-blue confirmations:** all `window.confirm` prompts were replaced by the shared Nyxih-blue dialog (`confirm-dialog.js`, `confirm-dialog.css`) in Farming Plans, Builds and Trade Search. Delete strategy, remove build, update copied plan and resync shared folder use the same styled modal with focus-safe Cancel/Confirm, Escape and backdrop dismissal. The dialog follows the in-app floating-window style rather than Windows' white system message box.
- **Installer and updater:** NSIS is assisted again (`oneClick:false`, `allowToChangeInstallationDirectory:true`), so setup asks for the destination folder before install. Added Nyxih-blue branded `build/installerHeader.bmp` (150×57) and `build/installerSidebar.bmp` (164×314), wired as `installerHeader`, `installerSidebar` and `uninstallerSidebar`. The header subtitle reads **Nyxih Companion**, covering the whole app rather than Farming Plans alone. The update splash uses the Nyxih-blue gradient/blue progress bar instead of the old black-and-gold look. The native NSIS page body remains Windows-owned; the branding is the blue header/sidebar/bitmap surfaces.
- **Pre-release verification:** backend suite **27/27**; frontend full suite **995/995**; overlay input audit **130**; `validate:data` **2 valid / 31 known warnings**; npm audit **0**; `git diff --check` clean. Source smoke with `--skip-lens-focus`: **SMOKE_OK, 127 captures, 0 renderer errors**, with `atlasStrategiesUiOk`, `atlasDeleteOk`, `atlasPoe1Ok`, `atlasChoiceIconOk`, `atlasPlansRestoredOk`, `searchSavedFoldersShareOk` and `warAtlasOk` true. State backup `.smoke/state-backup-redesign-20261230` restored hash-exact; installed 1.0.1325.0 relaunched (8 processes). Local preview installer built at `.smoke/installer-build-redesign/Nyxih-1.0.1325-setup.exe` and **opened in the UI to confirm the `Choose Install Location` page with editable destination and Browse…** before cancelling without installing; screenshot `.smoke/installer-folder-selection.png`. Post-bump source smoke (`--skip-lens-focus`) also finished **SMOKE_OK, 127 captures, 0 renderer errors** with all Atlas flags true; backup `.smoke/state-backup-1.0.1326-pre-release` (appdata 4,839 files / 221,558,799 bytes, hash `73eacadac202c96570d90006db9f7308fa704a0850be722881039c022682a0a1`; documents 61 / 5,881, hash `56a327f757a3c504387a7d57f8b9da0bafcb7fea6088efc436b884cf29d36b07`) restored hash-exact before release.
- **Services and release record:** Services **0.6.3** (migrations `0008_public_plan_likes.sql` and `0009_public_plan_league_backfill.sql`, Worker `d2baa75b-7b53-4e6d-bb3c-358795a5ca06`) was deployed after a full 218,587,830-byte D1 backup; health/meta both 0.6.3, online check 20/20, and a focused live smoke verified the new league, range, 1200-character description and like-only rules then cleaned its temporary rows. Migration0009 also backfilled the three pre-selector public plans (all for the current PoE 2 league and patch1.0.1.2.2) to `Conquerors of Wraeclast`, so the default league-filtered list returns 3 as expected. Public release commit **52f59b37ff3d8f7695c82569d2c09b6e98115b8a**, annotated tag **v1.0.1326**, CI **52658981723** success; release published 2026-12-30T02:04:14Z at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1326>. Assets: setup **201,588,561 bytes** with SHA-512 `3NuN78i+CRSsM3yzySwi0N24rELZVsKhbVpHIm6e6gyMrhY0M8uCd9jv0vfWNxGvUtP0i0ijpdhRcPRyAJrX6Q==` matching latest.yml; portable **183,933,047 bytes**; blockmap **210,634 bytes**; latest.yml **348 bytes**; four strict attestations passed and custom notes published. Downloaded setup installed **1.0.1326.0**; **621/621** normalized packaged source and Atlas files matched; installed smoke returned **SMOKE_OK, 127 captures, 0 renderer errors**, stderr 300 expected registry notices, Price Check 254/67 ms. State restored hash-exact and installed 1.0.1326.0 relaunched.

## 1.0.1325 highlights (2026-12-30)

### Farming Plans tablet affix budgets, typed pickers and grouped searches

- **Prefix / suffix types and counters:** tablet modifier chips and the picker show red **P** or blue **S**; the mandatory heading shows `P used/2` and `S used/2`. Rare tablets cap at 2 prefixes and 2 suffixes. When a type is full, the mandatory and optional pickers show only modifier types that still fit.
- **Optional / extra is any-one-matches:** mandatory picks form required AND terms. Optional / extra candidates form one any-one-matches group in regex and Trade, and only candidates whose type still has a free slot after mandatory picks are included. Existing over-budget optional chips are marked “no free slot — not searched” rather than silently deleted.
- **Trade stacking:** Trade is kept explicitly above Farming Plans through its initial load (re-raised at 180, 550 and 1100 ms, released at 2200 ms).

### Official PoE 1 Atlas tree and corrected PoE 2 Atlas artwork

- **PoE 1 3.30 Atlas:** Farming Plans has a `Path of Exile 1` / `Path of Exile 2` selector at the top of Atlas Strategies. Switching games swaps the tree and shows only that game's plans; the selection is remembered locally. Existing plans migrate to PoE 2, plans and their active selections are isolated per game, and old PoE 2 plan codes continue to work. PoE 1 data is GGG's pinned official `atlastree-export` 3.30.0c export: **1,118 nodes, 1,052 edges**, one root (29045), 149 mastery markers, **150 points**.
- **PoE 1 rules and art:** allocation uses the normal connected-path model, shows `n / 150 points spent`, and refuses a path that would exceed the export's supplied 150-point budget. Mastery markers are visible but cannot be allocated. GGG's official sprite sheets render normal/notable/keystone/wormhole active and inactive art, frames, group backgrounds, the start node, and the central atlas painting; the opaque atlas background is clipped to its circular artwork. No PoE 2 wheel names, masters, or tablet/waystone data are invented for PoE 1.
- **PoE 1 shares and public plans:** game/patch selection covers local plans, code export/import, private links and public plan browsing/copying. Public point totals, allocated-node lists and group labels use the matching graph; copying/importing a plan for the other game switches the Farming Plans tree. The existing PoE 2-only Master/Waystones/Tablets section is hidden on a PoE 1 plan.
- **PoE 2 root artwork corrected:** the seven subtree root nodes no longer show the repeated `masteryblank` icon or the generic passive frame. Each uses its distinct official ExileDB `subtrees[].icon` image (the central Atlas start plus Ritual, Breach, Delirium, Abyss, Incursion and Expedition).
- **PoE 2 selected multi-choice artwork corrected:** allocated multi-choice keystones now draw the chosen option's icon from the client's authoritative `PassiveSkills` / `PassiveSkillVariants` / `PassiveSkillVariantTypes` data instead of always repeating the base icon. The normalized `choice-variants.json` covers **155 real options on 48 nodes** (38 distinct icons); before a choice is made the base icon stays. Four variant icons missing from the old bundle were added from the installed 1.0.1.2.2 client. The description heuristic's false four-choice reading of Eons of Escalation is removed (it is an ordinary notable with all five stat lines), so the previous guessed 49/159 totals are corrected to **48/155**.
- **Verification and release:** full suite **992/992**, overlay input audit **130**, `validate:data` **2 valid / 31 warnings**, `npm audit` **0**, diff and notes checks clean. Source smoke with supported `--skip-lens-focus` finished **SMOKE_OK**, **124 captures**, **0 renderer errors** after two lens-focus flakes, with `atlasStrategiesUiOk`, `atlasDeleteOk`, `atlasPoe1Ok`, `atlasChoiceIconOk`, `atlasPlansRestoredOk` all true; the `atlas-choice-option-art` capture inspected shows the selected Vastiri Woes / DesertBiome icon. **1.0.1325** was published 2026-12-30 from release commit `5a6d7a83` (tag `v1.0.1325`, CI **52644868810** success); setup 201,472,849 bytes SHA-512 `4iYyv3hF5EOI5k5PjQl1qmtLgNfXZqo2Ri9Gin0Ue5EIaEigbk0NEWeWl+qTXiyI0lHm6tCcbWrseER//5lWVw==` matching latest.yml, portable 183,926,546 bytes, blockmap 210,607, latest.yml 348, four strict attestations and HTTP 200 URLs. Installed **1.0.1325.0** matched 619 packaged source/Atlas files with 0 differences; installed smoke **SMOKE_OK, 124 captures, 0 renderer errors, stderr 300** expected notices with the same Atlas flags true. State backup `.smoke/state-backup-1.0.1325-pre-release` restored hash-exact after source and installed smoke, and the installed 1.0.1325.0 app is running. No backend change (Services 0.6.2).

## 1.0.1324 highlights (2026-12-29)

- **Removed unwanted roll-comparison UI:** Price Check no longer renders the grey “Roll comparison — actual / possible” block, aggregate ratings, or the “printed rolls higher/lower” labels on listing rows. The comparison helpers, attached result fields, CSS and obsolete presentation tests are removed. Price Check shows the item’s actual filters and listing prices only.
- **Exact unique minimums survive the full search:** `augmentUniqueBounds()` still records listing-derived band bounds for display, but it no longer overwrites `uniqueExact` rows. Rite of Passage stays at exact minimum 12 with no automatic maximum after results load instead of reverting to 11 and max 20. Rite and post-fetch regression coverage added; full suite **978/978** passing.

- **Release verification:** 978/978 tests, overlay audit 130, validate:data 2 valid/31 known warnings, npm audit 0. Source and installed smoke both finished `SMOKE_OK` with 121 captures and zero renderer errors using `--skip-lens-focus` after lens-timing flakes; installed stderr300 expected notices, Price Check245/48 ms. Installed build is 1.0.1324.0; setup 193,822,299 bytes SHA-512 `DlRcyKG350+pPCE4wa9tbSzQTOJBvnEZrjmW3dUJHIFXFLQSItHmn54MbN/hDRcXsufnsIS/mrBkAxlSOXblOQ==`, portable 176,298,304, blockmap 203,347, latest.yml 348; four strict provenance checks passed. Release commit a020fe40, tag v1.0.1324, CI 52625882303, published 2026-12-29 22:23:35 UTC. State restored hash-exact and installed app relaunched. Full record in `Development/CHANGELOG.md`.

## 1.0.1323 highlights (2026-12-29)

- **Rite of Passage / actual unique modifiers:** Price Check lists the modifiers printed on the current item. The fixed `Used when you kill a Rare or Unique enemy` implicit is a visible searchable row, unticked by default; the rolled Serpent outcome is ticked at its exact 12-second value. A guaranteed base implicit is no longer compared with the unique-specific roll pool, and unused alternate outcomes are not shown as warnings or filters. This removes both false Rite warning chips while leaving its `explicit.stat_3181677174` trade mapping intact.
- **Fixed versus variable rows on uniques:** fixed actual implicit/explicit/presence modifiers are shown but not ticked by default. Numeric rolls, choice/optionized outcomes and Vaal-altered numeric rows stay ticked. Other pool outcomes are not listed.
- **Rare gear defaults (PoE1 and PoE2):** each numeric stat row starts **5% lower than its roll, rounded down**: `floor(roll × 0.95)` at normal field precision (92→87, 17→16, 12→11). Applies to explicit/fractured/crafted/implicit rolls, rune/enchantment rows, pseudo totals and numeric DPS/defence property summaries on ordinary rare gear. It is relative to the roll (not the tier range width) and is not raised back up to the affix band floor. **T1 remains exact**, uniques and Magic keep their previous defaults, and maps/waystones/tablets/relics/gems are excluded.

- **Release verification:** 980/980 tests, overlay input audit 130, `validate:data` 2 valid with 31 known warnings, npm audit 0. Source and installed smoke both finished `SMOKE_OK` with 121 captures and zero renderer errors using the supported `--skip-lens-focus` after lens-only timing flakes. Installed build is 1.0.1323.0; setup 193,824,218 bytes, portable 176,301,602, blockmap 203,317, latest.yml 348; four strict provenance checks passed. Release record: commit `70277845`, tag v1.0.1323, CI 52619359452, published 2026-12-29 21:43:41 UTC. State restored hash-exact and installed app relaunched. Full details in `Development/CHANGELOG.md`.

## 1.0.1322 highlights (2026-12-29)

- **Empty clean default per category:** user reported the19 read-only Tablet recipe cards made the first view overwhelming. Added `state.showPresets` defaulting to `false`; all categories now render their normal new-regex fields without any preset card grid. `renderMain` shows `presetsHtml(active)` only when `state.showPresets` is true. Category switches, Start new, loading saved regex and profile switches reset `showPresets:false` plus `presetGroup:'Universal'`. Existing blank state behavior stays: first selected category starts with no modifiers, valid default base and normal Want/Avoid available. State was already reset per category rather than preserved.
- **Compact Templates picker:** title row gets a small right-aligned pill button `Templates <count of presets>` (`#rb-template-toggle`, aria-expanded) only when category has presets; help stays beside it. Closed by default. Toggle opens the existing subcategory tabs/cards; first open/start defaults to the first named Tablet group **Universal** (2 cards) rather than All recipes (19). Users can still click All recipes or any of Universal/Ritual/Delirium/Breach/Temple/Abyss/Expedition. Selecting a preset sets `showPresets=false` again so the chosen read-only recipe fills the clean page without the card wall. `presetGroup` persists while toggling but resets on category/new/load/game. Existing editable legacy presets in non-Tablet categories are likewise behind the compact button when they exist; categories without presets show no button.
- **Styling/tests:** `.rb-template-toggle` theme-token pill and count weight. UI static tests assert toggle markup, aria-expanded state, conditional presetsHtml, toggle handler and Universal default. Source smoke **SMOKE_OK**, **121 captures**, **0 renderer errors**, `regexRecipeOk:true`: after selecting Tablets the blank page has0 preset cards/tabs, no lock banner, Save regex,97 Want and97 Avoid choices, enabled fields and `"Tablet"`8/250. Clicking Templates opens with Universal active and2 cards; choose All→19 cards, Ritual→4 read-only cards; choosing Jackpot+support closes picker (`aria-expanded:false`,0 cards). All locked/read-only, Edit a copy, manual OR/Required Add, Save copy checks remain green. New `.smoke/nyxih-regex-builder-category-default.png` inspected: minimal title-row Templates19 button, blank active Any builder, empty Added list. Installed CI **1.0.1322.0**; normalized packaged regex-builder-window/CSS/main match source. Source smoke first run had checks green then unrelated lens focus-poll flake; clean retry **SMOKE_OK/121 captures/0 errors**. Installed smoke attempt1 checks passed with transient external hotkey-conflict stderr23,763 bytes; clean attempt2 **SMOKE_OK/121/0**, `regexRecipeOk:true`, `atlasStrategiesUiOk:true`, `atlasPlansRestoredOk:true`, stderr300. Backup restored exact and installed1.0.1322.0 relaunched. Release commit **2301bd5e38ac807aa44b71378f6d74b2145f9394**, tag **v1.0.1322** (`33e26f94bb04cffcf0cbf6dcb7307d86bb7915b3`), CI **52594835339** success, published 2026-12-29 19:23:36 UTC <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1322>; setup193,822,904 SHA-512 `lVIEn6dbBAVGutXbtLtz+Andk6TcgfnEsISco+Jzr9MxQikei0qypsKqfEZBiZEZLX7yJIp5ZA3tE8y1umt01w==`, portable176,299,963, blockmap203,437, latest348; four strict attestations verified, notes published. Evidence `.smoke/full-test-1.0.1322.log`, `.smoke/source-smoke-1.0.1322-final.log`, `.smoke/installed-smoke-1.0.1322-report.json`, `.smoke/release-view-1.0.1322.json`. No backend change (Services0.6.2).

## 1.0.1321 highlights (2026-12-29)

- **Built-in Tablet recipes are immutable:** any preset containing `wantGroups` is now flagged by `presetHtml` as `is-template` with a `Read-only template` label and tooltip. Selecting one sets `state.templateLocked = true`, clears any previous saved-edit identity, and renders the exact built-in selection with no mutation controls. The lock banner says the original never changes; read-only cards stay selectable for viewing, copying or making a new copy. The19 presets and their source data are never written to or replaced in the user library.
- **Controls locked:** in locked mode the Added panel omits per-row × buttons, any-one target buttons and Available Add/Want/Avoid controls; Available rows show a subtle `Locked` marker. Core checkboxes/fields, base input, name input, tablet type buttons, flat/grouped mode buttons, quick-avoid, sockets, extra text and Clear all are disabled. Search and view-only Hide T17 remain usable. Copy still copies the built-in regex. Name is also read-only so the template itself cannot even be relabelled; the generated placeholder shows its canonical auto-name. Category/save-location and template navigation remain available.
- **`Save copy`:** locked footer shows **Save copy** and **Edit a copy**. Save copy creates a new user-owned library regex from the unchanged template with no `id` passed, then binds the current screen to that saved copy (`editingId` set), clears the template lock/preset marker and switches to normal editable saved-regex mode. Subsequent edits use Update regex on that user copy; the original built-in remains untouched. A new smoke save verified the file has the exact original59-character regex and the UI changes to Editing saved regex with Update regex.
- **`Edit a copy`:** creates an unsaved editable copy in memory. It captures the built-in label, unlocks controls, clears the preset highlight and any old editing id, names the copy `Tablets · <recipe> (copy)`, and shows a banner that the built-in template is unchanged and Save keeps the editable copy. First Save stores it as a new user regex via the same `savingTemplateCopy` branch, binds its id and clears copy-source state; subsequent saves update that copy. It never writes to built-in data. `state.templateLocked` and `state.copySource` clear on start-new, loaded saved regex, category/game switches and normal preset selection.
- **Tests/evidence:** public **975/975**. New UI unit test covers locked preset card class/lock label vs editable old presets, `editTemplateCopy` naming/unlocking/no second recopy, static banner/buttons/disabled selectors/save-copy binding. Source smoke **SMOKE_OK**, **120 captures**, **0 renderer errors**, `regexRecipeOk:true`: locked Ritual Jackpot+support shows read-only banner,4 filtered cards/4 read-only labels,97 Locked rows, no Add/Remove/target buttons, no enabled core/type/mode controls, canonical59-char preview. Edit a copy → banner, name `Tablets · Jackpot + support (copy)`,0 active presets,97 Add buttons enabled as applicable,5 remove targets,1 active OR target. Then manual OR/Required Add flow remains green. Reloading built-in resets lock; Save copy produced a new file with exact initial regex, UI became Editing saved regex + Update regex, active preset cleared,97 Add buttons/5 disabled. New capture `.smoke/nyxih-regex-builder-tablet-template-locked.png` plus refreshed editable-copy captures. Installed CI setup **1.0.1321.0**; normalized packaged regex-builder-window/CSS/main match source. Installed smoke clean on attempt1: exit0, **SMOKE_OK**, **120 captures**, **0 renderer errors**, `regexRecipeOk:true`, `atlasStrategiesUiOk:true`, `atlasPlansRestoredOk:true`, stderr300 expected notices. Final source smoke had recipe checks green then an unrelated lens focus-poll flake; clean retry **SMOKE_OK/120/0**. Fresh backup restored exact and installed1.0.1321.0 relaunched. Release commit **dbfb970ff038df6c47079de6e6b6b00c018fde76**, tag **v1.0.1321** (`874f437b37a62f6c82a7a9f2b7f503082aa1939b`), CI **52586833225** success, published 2026-12-29 18:39:10 UTC <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1321>; setup193,822,400 SHA-512 `YwfhLTf2UBCHnjYXvrXee7nWBAGLaG6K4Vq/7GtY/W/9WI09wbhX7uCnnW0ie0e+ltFxAO4namdpti7pCrDzZA==`, portable176,298,922, blockmap203,364, latest348; four strict attestations verified, notes published. No backend change (Services0.6.2). Evidence `.smoke/full-test-1.0.1321.log`, `.smoke/source-smoke-1.0.1321-final.log`, `.smoke/installed-smoke-1.0.1321-report.json`, `.smoke/release-view-1.0.1321.json`.

## 1.0.1320 highlights (2026-12-29)

- **Manual group editing — four modes:** the existing **All / Any** buttons remain the flat matching shortcuts. Added **Required** and **Any one matches** as grouped editing modes. Selecting either on a flat selection freezes its current meaning without changing the regex: previous Any choices stay one OR group, previous All choices stay separate required modifiers. From then on the active mode chooses where new picks go. `Required` puts each new Add in its own required AND group; `Any one matches` appends the new Add to the active OR group (creating a group named Any one matches if none exists). Selecting Required never converts an existing OR group, and selecting Any one matches never turns existing required modifiers into alternatives.
- **Single Add button in grouped modes:** while Required or Any one matches is active, Available rows no longer show Want/Avoid. Each row has one `Add` button (`data-add-affix`), changing to disabled `Added` once selected. Clicking Add in Required creates a separate required group; clicking Add under Any one matches appends an alternative to the active any-one group. Add ignores duplicates, removes that modifier from Avoid when moving it, and preserves scroll position. Existing selected rows still have their individual × remove control. Switching back to flat All/Any restores Want/Avoid and intentionally flattens grouping. Quick-avoid remains available above the list and selecting a flat mode is the explicit way to return to Avoid editing.
- **Required and OR headings are now distinct roles:** `wantedAffixGroups` carries `role:'required'|'any'` plus the raw group index. The Added panel aggregates all required modifiers under one **Required** heading (each row still must match) and keeps each OR group under its own named heading with `any one matches`; an any-one group that is reduced to one remaining alternative stays an any-one group rather than silently relabelling. Each any-one heading has a small target button (`Add here` / highlighted `Adding here`) so recipes with multiple OR groups (Delirium reward + support) let you choose which group receives the next Add. Roles survive parsing reconstructed regexes: unjoined wanted terms become required groups, OR terms become any groups.
- **Selected-state explainers:** grouped editing shows a note that Required modifiers must all match, while any one modifier under an “Any one matches” heading is enough. Required target active or Any one target active is visible; the current target button in Added says Adding here. Group labels and default target: recipe with an OR group opens with Any one matches active and its first OR group selected; otherwise Required is active. Manual target switch updates headings without rewriting regex semantics. Clear all resets groups and target. Flat manual Want/Avoid selection keeps its original generated regex behavior.
- **Tests/evidence:** public **974/974**. Added renderer unit coverage for four-mode switching, flat-to-group freezing, Required vs Any-one destination, duplicate prevention, first OR group creation, and role preservation for a one-alternative any group. Source smoke **SMOKE_OK**, **119 captures**, **0 renderer errors**, `regexRecipeOk:true`: loaded Ritual Jackpot+support shows Required + Omens/Tribute headings, Any one matches active/Adding here, 97 Add buttons (5 disabled), no Want/Avoid in grouped list,59-char regex. Added an available modifier under Any one matches →6 wanted, same OR group extended with `to ga`; switched to Required → active target changes, no OR target active; added a different modifier →7 wanted, separate Required row appended `"effectiven"` after the OR term, exact78-char regex. New capture `.smoke/nyxih-regex-builder-tablet-recipe-edited.png` plus refreshed initial capture. Installed CI setup **1.0.1320.0**; normalized packaged regex-core/window/CSS/main match source. Installed smoke clean on attempt1: exit0, **SMOKE_OK**, **119 captures**, **0 renderer errors**, `regexRecipeOk:true`, `atlasStrategiesUiOk:true`, `atlasPlansRestoredOk:true`, stderr300 expected notices. Fresh backup restored exact and installed1.0.1320.0 relaunched. Release commit **6d51ccac2b457d9d13a70598ccee1adc305ecdf1**, tag **v1.0.1320** (`327855e7b443fa66a5b876b1652ba59038b50f0a`), CI **52579809787** success, published 2026-12-29 18:00:15 UTC <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1320>; setup193,821,114 SHA-512 `Jp16NWSBDpgxhD00t/mKi9R5IL3gVH7y5/vYOvDVorMFfZWogglt9uphLBblw0br+ISMpAshYBKPGCZM8oBtew==`, portable176,296,743, blockmap203,308, latest348; four strict attestations verified, notes published. No backend change (Services0.6.2). Evidence `.smoke/full-test-1.0.1320.log`, `.smoke/source-smoke-1.0.1320-final.log`, `.smoke/installed-smoke-1.0.1320-report.json`, `.smoke/release-view-1.0.1320.json`.

## 1.0.1319 highlights (2026-12-29)

- **Group-aware Regex Builder:** added `wantedAffixGroups(state)` and changed `generateAffixRegex` from one flat wanted map to an AND-of-OR compiler. Each group becomes one quoted PoE alternation, and the groups are joined as separate required quoted terms, e.g. `"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri"`. Legacy flat **Any** stays one group and **All** stays singleton groups; manual selections added to a grouped recipe become required “Also required” singletons. Duplicate ids only count in the first group, missing ids are ignored, and a grouped recipe does not rely on lookahead. `wantedAffixGroups` also returns explicitness/labels for UI. Reverse recognition now records token ids per wanted term and reconstructs `state.affixGroups` when a saved regex has multiple terms with OR alternatives; simple one-OR-terms and all-singletons round-trip through legacy Any/All. Existing preset and parser round-trip coverage remains green with grouped recipes.
- **19 default Tablet recipes, grouped as subcategories:** `POE2_CATEGORIES.tablet.presets` replaced the three simple “Rare … tablets” shortcuts with 19 curated recipes across **Universal (2), Ritual (4), Delirium (2), Breach (3), Temple (2), Abyss (3), Expedition (3)**. Each uses stable Tablet modifier ids from the bundled97-token game-data set and `wantGroups:[{label,ids}]`. Examples: Ritual Jackpot + any Omens/Tribute support; Breach jackpot + Rare Breach/effectiveness/rarity; Hiveblood + Wombgifts quantity pair; Abyss Rare Monsters + Monster Rarity (+ optional listed Abyss/generic support); Temple Crystal + support; Expedition Runic Remnants + support and Encased Boss + Rare Modifier. The guide’s Expedition “Surpassing Chance … Additional Verisium Remnant” modifier is absent from the bundled current catalog and was intentionally not fabricated; Expedition recipes use the verified current `Surpassing chance to Duplicate Runic Monsters`, Runic Modifier, Encased Boss, generic and related entries. Quantity recipes do not claim a roll threshold; regex cannot compare rolls.
- **Recipe UX:** Tablets now shows a pill tab row `All recipes / Universal / Ritual / Delirium / Breach / Temple / Abyss / Expedition` and filters the recipe cards by subcategory. Cards show descriptive hints and the loaded recipe is highlighted (`is-active`, `aria-pressed`). Applying a grouped recipe fills the editable modifier list and marks the matching Tablet type; it does not force Rare. The Added panel renders `rb-rule-group` headings (`required` or `any one matches`) above each OR alternative, with all wanted rows still individually removable. While grouped, neither flat mode button is active and a note explains that every heading is required; choosing **All** or **Any** intentionally flattens the recipe to normal singleton/one-group matching. Clear all and starting/switching categories/game profiles reset group state. Old regex/import flows reconstruct grouped state when needed.
- **Verification:** public **973/973**; new `test/regex-tablet-recipes.test.mjs` validates all19 recipe ids exist in the97-token set, all regexes fit250, each group's first/alternate sample tooltip lines satisfy its recipe, omitting a required group fails, expected exact Ritual Jackpot+support regex and parsed groups, legacy Any/All plus extra singleton behaviour. Renderer UI tests cover grouped entry metadata/headings, recipe subcategory rendering/active card, flat-mode conversion and clearing groups. Source smoke **SMOKE_OK**, **118 captures**, **0 renderer errors**, `regexRecipeOk:true`: real DOM category→Ritual tab→Jackpot+support; tabs and19 all/4 Ritual counts; loaded recipe active,5 wanted rows, headings `Ritual jackpot · required` and `Omens / Tribute support · any one matches`, grouped note, no flat mode active, no forced Rare, exact59-char preview. Captures `.smoke/nyxih-regex-builder-tablet-recipes.png` and `.smoke/nyxih-regex-builder-tablet-recipe-groups.png`. Installed CI **1.0.1319.0**; normalized packaged core/window/CSS/main/atlas/rapid-buy-regex match source. Installed smoke clean on attempt1: exit0, **SMOKE_OK**, **118 captures**, **0 renderer errors**, `regexRecipeOk:true`, `atlasStrategiesUiOk:true`, `servicesPostPublishOk:true`, stderr300 expected notices. Fresh state backup restored exact; installed1.0.1319.0 relaunched. Release commit **c5bbb30a05fbf050d5c6ce4f4130a03a639adc52**, tag **v1.0.1319** (`5a18287bc929652ba4048107d4b7d6bdd17a96ad`), CI **52572538172** success, published 2026-12-29 17:21:49 UTC <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1319>; setup193,819,258 SHA-512 `qOmr/xExue1HJdF9ipND7gs3q4+vdgH/37ot2jxKWkhOtiTPlxeUrise6lwXIOD3ywSOI5GVgOltnWyrNcxddg==`, portable176,295,148, blockmap203,363, latest348; four strict attestations verified, notes published. No backend change. Evidence `.smoke/full-test-1.0.1319.log`, `.smoke/source-smoke-1.0.1319-final.log`, `.smoke/installed-smoke-1.0.1319-report.json`, `.smoke/release-view-1.0.1319.json`.

## 1.0.1318 highlights (2026-12-29)

- **Share Farming Plan redesigned:** the link is now a single-line readonly field with **Copy link** in the same flex row (old six-row text area and bottom Copy link are hidden in share mode; export/import code flows still use the textarea). Below it is a **Public listing description** textarea (max400, persisted to the plan's description and synced to the private/public share payload on a450ms debounce and immediately before publish/blur), followed by a clear creator-name sentence. Default sentence: `This plan will be shared using your current character name: <character>.` A one-line checkbox says **Use my GGG account name (<account>)**; checking it changes the sentence to that GGG account name. The box is disabled while eligibility/account data is pending or unavailable, and the chosen mode is saved in `share.useGggAccountName` (atlas-store now preserves it). For an already-public plan toggling the checkbox calls publish quietly to update the public byline without resetting votes.
- **Services0.6.2 byline contract:** `POST /trade-shares/:id/publish` accepts optional `useGggAccountName:true`; default is the Services record's current GGG character (`poe_character`, falling back to display name), explicit checkbox selects its GGG account name only (never an arbitrary name). Missing account name returns409 `ggg_account_name_unavailable`. Idempotent own republish can update `author_name` while keeping votes. Public list bylines/search now read the stored `author_name` snapshot instead of live display name, so old profile names no longer silently replace the chosen byline; republish picks up either choice. Public list viewer returns character/gggAccount/displayName for the authenticated caller only; names are not exposed to anonymous guests. The desktop share-eligibility fetch consumes these names for its sentence/checkbox, and bridge/main pass the boolean choice. Share dialog smoke: link field INPUT readonly row same-line copy, bottom copy hidden, description visible max400, default sentence SmokeCharacter, checkbox `Use my GGG account name (SmokeAccount#1234)`, description saved locally and to the in-memory share snapshot, GGG selected+publish authorName SmokeAccount#1234, toggle back while public updates authorName SmokeCharacter, capture `nyxih-atlas-share-dialog.png`.
- **Rapid Buy Endgame Filters in highlight regex:** Trade Search's normal query sends map filters under `payload.filters` (pipe keys such as `map_filters|map_packsize`), while imported Atlas queries put them under `queryBody.query.filters.map_filters.filters`. `openRapidBuy` now forwards the exact applied filter set from the source query; main's Rapid Buy state/renderer payload carries it; `highlightFor` passes `filters:state.filters` into `buildHighlightRegex`. The pure regex builder recognizes all seven numeric keys + `ultimatum_hint`, only when an active bound/option exists, and adds the listing's actual map property lines: Tier from typeLine, Pack Size -> `Monster Pack Size`, Monster Effectiveness, Waystone IIR -> `Item Rarity`, Monster Rarity, Waystone Revives -> `Revives.*n`, Waystone Drop Chance. Values come from the listing's preview properties (including raw `[Key|Display]` markup cleanup), so the generated regex matches copied Waystone tooltip lines and remains listing-specific. Unknown/missing properties and inactive blank filters add nothing. Output adds `matchedFilters`, keeps existing stats behavior/fallback and250-character budget with filter tokens prioritized. Tests cover flat UI filters, nested imported filters, inactive filters, regex match/mismatch, and runtime payload pass-through.
- **Verification:** public **966/966**, backend **26/26**, bridge **45/45**; source smoke **SMOKE_OK,116 captures,0 renderer errors** with new share dialog capture and prior Atlas/Services checks green. Services0.6.2 deployed; `/health` and `/meta` report0.6.2. Live temporary byline smoke: default authorName was GGG character (not custom display name), viewer fields character/gggAccount/displayName returned, GGG checkbox flag switched published byline to exact GGG account, updated description appeared in public list, cleanup done. Installed/source smoke and release record appended after CI.

## 1.0.1317 highlights (2026-12-29)

- **Fixed “not linked to a GGG account” for existing users:** Services accounts created before `poe_account` became mandatory have their GGG-derived character stored but no GGG account name.1.0.1316's gate trusted only the blank account field, so logged-in existing users were told public sharing was unavailable. Services0.6.1 now treats a legacy identity with a GGG character as linked for `viewer.gggLinked`, public publish and public-plan reports; truly unlinked identities with neither field still get403. The desktop bridge automatically reads the signed-in GGG account once and PATCHes it to the existing Services identity, so account-wide moderation/ban propagation works for these older accounts too. `PATCH /me` only allows filling a blank account (rejects a banned account name; a different later account gets409 `ggg_account_locked`); it never overwrites an existing link. Backfill runs during identity load, GGG profile changes and public-plan eligibility checks, with one in-flight request and no repeated traffic once populated.
- **Farming Plans Trade buttons in front:** clicking Waystone or Tablet **Trade** now explicitly raises and focuses the Trade Search window above a visible Farming Plans window. The old raise helper only handled Builds; it now checks both Builds and the Atlas editor, keeps Trade topmost briefly (`screen-saver`), shows/focuses/moves it to the top, then releases topmost so it remains a native game-owned panel. This uses the same `open-in-trade` → `tradeSearchOpenImported` path for both buttons.
- **Verification:** Services backend **26/26**, desktop Services bridge **45/45** including a legacy identity whose `poeAccount` is null: start/getStatus automatically PATCHes the signed-in GGG account once, applies it to the transport user, and does not overwrite or send it on every public request. Public suite includes the Trade raise regression. Live Services0.6.1 check: health/meta0.6.1; a temporary legacy character-linked identity returned `{linked:true,gggLinked:true}`, backfilled its account, rejected a different account409 and was cleaned. Final public suite **964/964**, source and installed smoke **SMOKE_OK,115 captures,0 renderer errors**; installed **1.0.1317.0** relaunched over the real account and a D1 read confirmed its previously null GGG account field was automatically populated. Evidence and release record are in `Development/CHANGELOG.md`.

## 1.0.1316 highlights (2026-12-29)

- **Farming Plans controls tidied:** **Tt** moved from the top action row to directly below **Add guide note** in the stage title block, keeping its annotation mode/toolbar unchanged. **Waystones** now puts **Trade** and **Regex** on the same header line as its title (matching Tablets). **Waystone mods** keeps **+ Add** and now has a single **Avoid** picker action; the redundant `+ Add` beside the `Avoid · NOT` list is gone, and the label reads `Avoid` rather than `Add NOT`. New plans default to **zero tablets** (no premade "New tablet" tab); an empty state hides the tablet fields until **+ Add tablet** is used. Removing the last tablet now leaves a clean empty list; tablet type and modifier actions are safely disabled until one is added. Legacy saved tablet arrays and old count-based plans still migrate unchanged.
- **Public Plans reports and GGG-login gate:** public-list browsing and **Use plan as copy** still need no account. A new **Report** action on other players' plans opens a reason/details dialog; reporting requires a Services identity linked to a GGG account. Reasons include **RMT / real-money trading or advertising**, botting/account sharing, scam, abuse, spam and other; optional details are capped at500 chars. The dialog sends `targetType:'public_plan'` with the share id through `nyxih.atlas:public-report`. On the live Services0.6.0 backend, a report snapshots the creator/display name, GGG account and character, description, strategy guide and all tree-annotation text. **Share publicly** is now hidden until the installation has a GGG-linked Services identity; otherwise the share dialog offers **Open Services login** and explains why. The backend enforces the same rule for publish (403 `ggg_login_required`) and public-plan reporting, so the UI is not the security boundary. Public list responses add `viewer.gggLinked`. **Amendment in1.0.1317:** legacy GGG-character identities with a blank stored account are now recognized and automatically backfilled; see the1.0.1317 entry.
- **Moderation control:** moderators continue using the private Nyxih Moderator app (rebuilt0.1.1) and now see **Public Farming Plan** reports with the full text snapshot. **Remove content** permanently sets `public_hidden_at/public_removed_at`, clears public votes, removes the plan from the Public Plans feed and blocks the author from republishing (`403 public_plan_removed`); the private `/s/:id` link is kept. **Warn user** and **Ban user** use the existing linked Services user attached to the report, so a ban propagates through the normalized GGG account name and blocks future identity linking; removing the content alone does not ban. Report targets that are unpublish/removed/banned return404, and self-report remains409.
- **Services listing lifetimes:** **Carries expire after1 hour**, **Bulk exchange and Crafting services after24 hours**. Carries show **Refresh** (the existing owner bump/refresh action) and can be refreshed every30 minutes; refreshing resets expiry to one hour from the refresh and moves it to the top. Bulk/crafting keep the one-hour bump cooldown and reset to24 hours. Changing a listing's category adjusts expiry for the new category. `GET /meta` adds `ttl.listingByCategory:{carries:3600,crafting:86400,bulk:86400}`; the default `ttl.listing` is86400. Migration0007 clamped existing live listings to the new lifetimes from their last activation. UI copy, previews, My listings notices and toasts are category-aware.
- **Verification:** public suite **963/963** (static additions cover moved Tt, Waystone header/actions, zero-tablet default/empty state, report dialog and IPC wiring); Services backend suite **26/26** including live-expiry/refresh-category tests and public-plan report/auth tests. Source smoke **SMOKE_OK,115 captures,0 renderer errors**: fresh plan starts with0 tabs and add button enabled; first add→1 tab, second add→2 tabs and independent modifiers/type persistence; Waystone header actions on the title line; Avoid action and no duplicated add; report dialog requires a reason, accepts RMT+note, posts `{targetType:'public_plan', targetId, reason:'rmt'}` through the real IPC path and marks the plan Reported; Services carry button reads Refresh with updated limits; publishing a bulk listing says24 hours. Live Services0.6.0 check: health/meta report0.6.0, existing online check20/20, temporary annotated public-plan report→moderator snapshot→remove→permanent republish block→private-link-kept passed and all temporary rows cleaned. Private Nyxih Moderator tests4/4, rebuilt0.1.1.

## 1.0.1315 highlights (2026-12-29)

- **Tt text annotations on the Farming Atlas tree:** a new **Tt** button joins the top toolbar (after Import, before Quick Viewer). Clicking it enters annotation mode, switches the tree cursor to a text caret and highlights the button. Clicking anywhere on the tree places an inline text editor at that world position; type the label and press Enter/click away to save it. Esc or Tt again leaves the mode. Labels are positioned in graph world coordinates and follow panning, zooming, window resizing, theme changes and Quick Viewer fitting without changing scale.
- **Formatting toolbar above the selected label:** four color swatches (gold, red, blue, green, backed by the active theme's guide/status colors so they remain readable on light and dark themes), **A−** / **A+** text-size controls in 2px steps from 12–40px, and a delete button. Click a label once to select, again (or double-click/Enter) to edit its text; Delete/Backspace removes a focused label. The toolbar flips beneath the label if there is no room above and stays inside the stage. Long text truncates in the overlay while the full text is stored; empty edits/cancelled drafts are discarded.
- **Saved with the plan and carried by shares:** annotations are stored as `setup.annotations` entries `{id,x,y,text,color,size}` and normalized in `atlas-setup.js` (trimmed single-line text max160, finite world coordinates, color whitelist with gold fallback, integer size clamped12–40, unique ids, max100 annotations, text required). Existing `setup` persistence, Duplicate, undo snapshots/import and `shareEncode/shareDecode` carry them without a new backend field; the existing private/public share payload passes setup through unchanged. Quick Viewer renders them read-only; public plan details list their text under **Tree annotations**. No backend deploy or schema change.
- **Coverage:** `test/atlas.test.mjs` now covers annotation normalization, coordinate rounding, duplicate-id repair, size/color validation, setup persistence, Duplicate, plan-code round-trip and UI wiring. Source smoke exercised the real UI: Tt pressed → cursor `text`; synthetic click on the tree opened the inline input and four swatches; typing **Start here**, committing, selecting **blue**, pressing **A+** persisted `{text:'Start here',color:'blue',size:18}` through the debounced main-process save; verified selected text style, four swatches, toolbar above the label and captured `nyxih-atlas-annotation-toolbar.png`. It then opened Quick Viewer, confirmed the one read-only annotation rendered with the toolbar hidden, and captured `nyxih-atlas-viewer-annotation.png`. Full suite **963/963**; source smoke **SMOKE_OK**, **114 captures**, **0 renderer errors**; overlay audit **130**, validate:data **2 valid /31 warnings**, npm audit **0**. The backend `validateTradeSharePayload` was also checked directly with an annotation and preserved it unchanged inside `plan.setup`.

## 1.0.1314 highlights (2026-12-29)

- **Price Check — Breath of the Mountains fixed:** the unique's `11(15-10)% reduced Charges per use` roll resolved correctly to GGG's official `#% increased Charges per use` stat (`explicit.stat_388617051`), but its exact-roll threshold was already in signed trade-stat space (`max: -11`). It was then sent through the negated-wording serializer a second time, becoming `min: 11`; no charm has +11% increased Charges per use, so the default search showed no listings. `ee2Poe2ExactThresholdAt` now converts negated-wording exact thresholds back to the positive-magnitude convention used by filter rows and `buildQuery`, once. The row now starts enabled with `min: 11` / no max (the printed reduction) and the actual Trade query contains only `explicit.stat_388617051 value: { max: -11 }` with name/type and non-corrupted constraints. This covers the shared EE2 better/inverted exact-roll paths, not an item-specific exception.
- **Live verification:** after the fix, one paced live `priceCheck` search for the supplied copy returned **7,439 listings** in 0.75s with `relaxed:false`, `widenLevel:0`, and the sent query body carried `value:{max:-11}`. Evidence: `.smoke/live-breath-of-the-mountains.json`, `.smoke/breath-repro.txt`. Added `test/price-negated-rolls.test.mjs` covering the exact default filter and serialized query. Full suite **962/962**, overlay input audit **130**, validate:data **2 valid / 31 warnings**, npm audit **0**, source smoke **SMOKE_OK / 112 captures / 0 renderer errors**. Installed-build smoke and release details are in the changelog.

## 1.0.1313 highlights (2026-12-28)

- **Farming Plans now follows every theme live:** the editor and its Quick Viewer were missing from the shared live-window broadcasts and the native background updater, so an open window did not react when the theme changed in Settings. Both are included now; state broadcasts are deduplicated by web contents so overlay-hosted surfaces do not redraw twice while native windows still receive the theme. Switching from a dark to a light theme updates the open Farming Plans window in place.
- **Theme-aware tree viewport:** the Atlas canvas previously painted a fixed dark radial background and fixed brown/grey edges. It now reads the active theme tokens on every draw: background, grid rings, allocated/unallocated edges, fallback node circles, search and hover rings all follow the theme. Light themes use lower artwork opacity so the chart becomes a pale inked-paper background with the original game art still visible; dark themes keep the full atmospheric artwork. Theme changes schedule a redraw automatically.
- **No fixed dark palette left in the window:** all remaining hard-coded dark surfaces in `atlas.css` were replaced with derived theme tokens: dialogs, pickers, tooltips, toasts, mod chips, master portrait chrome, share/public panels, vote states and forms. A regression test strips the one intentional PoE explicit-stat fallback and rejects any remaining raw colour literal in the Atlas stylesheet.
- **Softer, more crafted sidebar without moving anything:** panels became quiet layered sheets with larger rounded corners, thin highlight edges and a faint themed accent glow instead of flat outlined boxes. Section headings are small tracked labels with fading accent rules; Master/Waystones/Tablets get a short accent dash and subtle inset cards. Point allocations are now three even stat tiles rather than ragged text chips; chips and inputs use soft inset fields; the many tiny heading actions are compact theme-tinted pills instead of raw rectangular buttons. Save and Quick Viewer use the theme's real button colours (with theme bevel tokens), while New/Public Plans use a restrained accent wash. Button hierarchy, hover/focus states, tablet tabs and zero-change layout widths stay intact.
- **Verification:** full suite **961/961**, overlay input audit **130**, validate:data **2 valid / 31 warnings**, npm audit **0**, release-notes and diff checks pass. Source smoke **SMOKE_OK**, **112 captures**, **0 renderer errors**, with a new live-theme assertion: while Farming Plans is open it switches to Samaritan light, checks the computed sidebar and header surfaces against the resolved theme, captures `nyxih-atlas-theme-samaritan.png` and `nyxih-atlas-theme-samaritan-setup.png`, then restores the original dark theme and checks identical computed styles. Captures were visually inspected for dark and light layouts at the default sidebar width, including the themed canvas. Installed published CI build **1.0.1313.0** smoke also passed first attempt: **SMOKE_OK**, **112 captures**, **0 renderer errors**, stderr300 expected notices. Release details and checksums are in the changelog. Current user state was restored exactly (appdata 4,789 files, Documents 61 files); installed **1.0.1313.0** relaunched.

## 1.0.1312 highlights (2026-12-28)

- **Price Check — every item stat stays visible:** removed the two remaining property-consumption passes after the DPS and Spirit totals were built. Rare/magic local defence rolls and `#% increased Spirit` now remain as normal individually tickable rows alongside the derived totals instead of disappearing behind them. The reported Stoic Sceptre shows all four printed explicit rolls: Arcing's added lightning, Duke's `53(51-55)% increased Spirit`, the all-Elemental-Resistances suffix and Euphoria's mana regeneration. The existing default-selection logic is unchanged: valuable rolls and the DPS total's contributing rolls still start ticked automatically, and players can freely untick or overwrite any visible row.
- **Granted skill is header-only:** `Grants Skill: Level 19 Discipline` now appears at the top in the same order as the game's item tooltip. The backend `skill.discipline` row remains available to the default query but is no longer repeated as an ordinary stat row in the middle of the prefixes/suffixes. Actual prefix and suffix rows stay in their printed order.
- **No stray rune label:** matrix rune metadata was attached unconditionally to groups even when the matched group was an ordinary explicit suffix. It is now shown only for real rune groups, so the All-Elemental-Resistances suffix no longer shows **Ox Idol** or behaves like a socketed rune.
- **Socket count is really searched:** an enabled socket count produced no filter when the clipboard omitted a Sockets line and the player typed the count into the header. The property row is now created for an enabled manual count, and the query carries it as `equipment_filters.filters.rune_sockets` (verified sent as `min: 2`). Socket count remains owned only by the header control.
- **Farming Plans — clearer set-up:** Master, Waystones and Tablets are three distinct bordered blocks with headings. Endgame-filter Min/Max labels are now placeholders inside their inputs until typed, reducing row height; new filters start with empty bounds. Tablet tabs are styled like stash tabs, fill the strip with top-radius active/selected styling, and are named for the chosen tablet type (for example **Expedition**) with the slot number only in the tooltip/accessible name.
- **Written guide note per Farming Plan:** the old patch label under the strategy title is replaced by **Add guide note / Open guide note**, showing whether the plan has a guide. It opens a dedicated resizable note window headed by the plan name, with a large writing area, Save/Ctrl+S and status. The note is stored with the plan's setup, persists through reload, follows Duplicate/import, and is carried by private links, code export, public Plans and shared plan details. The public detail shows a separate **Strategy guide** section with preserved line breaks.

## 1.0.1311 highlights (2026-12-28)

- **Unidentified unique listing actions fixed:** the per-listing **Open in Trade** and **Open in browser** buttons now keep the unique chosen in the unidentified chooser (for example Pale Sovereign's Demand) instead of reducing the search to every Diamond. The row payload carries the chosen name and unresolved-market flag, and the generated query restricts `identified` to false while retaining the base type. Identified listing actions still use each listing's own item.
- **Price Check — real rolls stay visible beside DPS totals:** PoE2 weapons no longer hide contributing explicit affixes behind a derived Phys./Ele./Total DPS row. The Flaring Tyrant Blade of Legend report now shows **Adds 38(34-51) to 84(58-86) Physical Damage** as its own T1 explicit row. Whenever a default-enabled DPS total depends on printed affixes, those contributing rolls are ticked too: the default query contains both `weapon.pdps` (`min:213`) and `explicit.stat_1940865751` (`min:61`), plus the other real suffix rolls — never just the aggregate. Players can untick or edit either side.
- **Farming Plans gets real multi-tablet support:** replace the single tablet type/count with one to four tablet slots. Each slot stores its own type and separate mandatory/optional modifier lists, shows in the public plan details, survives save/share/load, and has its own Trade and Regex actions. Legacy plans with a count are migrated into separate entries; no data is discarded.
- **Waystone Trade picker rebuilt from live listings:** GGG's stat index still contains old map modifiers that no current Waystone rolls. Of the old 82-entry picker, 48 were retired and returned zero live listings; the picker now offers only the **34 explicit modifiers** confirmed on current Waystones. Each uses its current official stat id and actual wording, distinguishes numeric rolls from fixed/presence effects, and handles negative rolls (maximum Player Resistances and cooldown recovery use `max:-1`). The query now targets the `map.waystone` category.
- **Waystone Endgame Filters and NOT/Avoid:** a new **+ Add filter** button adds the live GGG Endgame Filters — Waystone Packsize, Monster Effectiveness, Waystone IIR, Monster Rarity, Waystone Revives and Waystone Drop Chance — with editable Min/Max bounds. **+ Add NOT** puts chosen explicit Waystone mods into a GGG `not` stat group, while normal **+ Add** mods stay in the AND group. Waystone tier and the corrupted checkbox are also carried into the query. Plans with only endgame filters still open a search, and the old explicit-stat Packsize/IIR etc. entries are no longer offered.
- **Tablet modifiers re-audited too:** 150 live Precursor Tablets plus targeted probes replaced the old 109-entry picker with **97 current unique modifiers**. The eight new live modifiers were added (for example `Monsters have #% increased Effectiveness`, Verisium drop, Vaal Beacon unique, Breach Pack Size and Magic Monsters), while 20 retired entries were removed. Current Tablet wording and numeric/presence/negative-roll semantics are used for queries; for example `Map contains # additional Rare Chests` and the three negative Delirium/Ritual Tribute penalties now send the correct value direction.
- **Atlas search reaches multi-choice option text:** searching an option name or effect such as **Renowned Weapons**, **Unique Jewellery**, or **Rogue Exiles** finds and highlights the owning choice node (for example Legendary Duels), and the result explains which option matched. Hidden nodes with unlock text are supported in the data model and would be searchable with their unlock requirement; the bundled 281-node snapshot contains no hidden entries. Existing name/base-stat/subtree search still works.

## 1.0.1310 highlights (2026-12-28)

- **Price Check — From Nothing Diamond fixed:** the game prints the rolled passive-name line as `Passives in Radius of Necromantic Talisman() can be Allocated` (empty parentheses) and wraps the sentence onto the next line (`without being connected to your tree — Unscalable Value`). Nyxih previously kept the empty placeholder in its stat lookup, so both lines became “not searched — no matching trade filter.” Stat normalization now removes empty placeholder parentheses from both official-index keys and lookup text; the multi-line stat sequence then resolves to the exact optionized official stat (e.g. `explicit.stat_2422708892|39935` for Necromantic Talisman) as a presence filter ticked by default. Display text is the canonical official wording without `()`.
- **Coverage:** confirmed offline against the official PoE2 trade-stat cache for all **38** rolled passive-name options (including apostrophe names such as Zealot's Oath and Giant's Blood), each in corrupted/uncorrupted and with/without empty parentheses = **152** combinations, zero unmatched modifiers, correct distinct stat option id. **Seven paced live GGG searches** passed for corrupted Necromantic Talisman (with and without parentheses; 118 listings), Chaos Inoculation (286), Zealot's Oath (382), Giant's Blood (269), Avatar of Fire (314), and Primal Hunger (106); the app's persisted trade limiter was used and starts spaced ~11 seconds (HTTP requests and saved state showed no block). An uncorrupted synthetic copy mapped to the same stat but returned zero live listings, consistent with the market being corrupted-only. No backend/Worker change.

## 1.0.1309 highlights (2026-12-28)

- **Farming Plans naming:** the Atlas planner window, document title, default headings and Quick Viewer title now say **Farming Plans** to match the Companion menu. The planner's existing saved strategies, Atlas passives, Waystone/Tablet/Master set-up, codes and private Cloudflare share links still work.
- **Public Plans browser:** a new **Public Plans** button opens a full-sized dialog over the planner. It lists public Farming Plans with creator, points spent, farming category and separate ▲ upvote / ▼ downvote buttons. Tabs sort by **New Plans**, **Top Plans** (net score) or **Most Voted** (total votes); one search box matches plan name or creator; Refresh and Load more use the 20-per-page public feed.
- **View and reuse details:** selecting a plan shows its description, creator, publish date, patch, points spent, node count, upvotes/downvotes, the complete Atlas Master/Waystone/Tablet set-up (including modifier lists) and every allocated passive grouped by subtree with chosen bonus names. **Use plan as copy** validates the patch and imports it as an editable local Farming Plan without changing the original or voting.
- **Public sharing:** the existing Share dialog now shows whether the plan is a private link only or publicly listed. **Share publicly** explicitly publishes that plan (and the creator's Services display name) to Public Plans; **Remove from Public Plans** hides it again. Editing a public plan and clicking Share updates the public snapshot; deleting a local public plan removes its public listing first. The public snapshot uses the same validated `nyxih.atlas.plan` payload as a private share; local `publicAt`/`authorName` state sits beside the existing edit key, which is still stored only locally (server stores only its SHA-256 hash).
- **Voting and anti-abuse:** public browsing/search is anonymous. Upvotes/downvotes require a linked Services identity; one vote per identity per plan, click the active arrow again to clear it, switching an opposite vote is supported, and a creator cannot vote on their own plan. Vote changes update counts immediately and Top/Most Voted reorder. Backend enforces rate limits and linked/unbanned identity.
- **Backend Worker 0.5.0 + migration `0005_public_plans.sql`:** adds author/publish/hidden columns on `trade_shares` and `plan_votes(share_id,user_id,value,created_at,updated_at)` with composite PK. New `POST /trade-shares/:id/publish` (linked Services token + creator edit key), `POST /trade-shares/:id/unpublish`, `GET /public/plans?sort=new|top|voted&q=&limit=&offset=` (optional bearer adds `viewerVote`/`isOwn`), `POST /public/plans/:id/vote {value:1|-1|0}`. Creator names follow the current Services display name; banned/deleted authors' plans disappear. Unpublishing clears votes; deleting an identity hides all its public plans and clears its votes. Existing private share links remain anonymous, unlisted and readable; only Atlas Farming Plans can be published.

## 1.0.1308 highlights (2026-12-28)

- **Reports now cover every Services surface:** listing cards have separate Report listing and Report seller actions; incoming and outgoing request cards can report the other party; seller reviews can be reported individually. The shared report modal accepts a short description (up to 500 characters), requires a linked Services identity and rejects self-reports. The 0.4.0 Worker records a structured content snapshot (title, body and metadata) plus the accused Services user, so moderators can still review the report after a listing or review is edited/removed. Report reasons include scam/non-delivery, RMT/account sharing/piloting/botting, abuse, spam and fake listings.
- **Moderation actions and warnings:** a private moderator desktop app (separate repository, not bundled with Nyxih) lists open or all reports, renders the saved snapshot, and offers dismiss / remove content / warn user / ban user. A warning is stored server-side and shown as a Services banner until the user clicks **I understand** (acknowledged through `POST /me/warnings/:id/ack`). Every action records the named moderator ID in `mod_actions`. [PRIVACY.md](../PRIVACY.md) now discloses reports, snapshots, warnings and account-ban records.
- **Account-name ban propagation:** new Services links require `poeAccount`; the main process reads the account name from the GGG website session for both PoE 1 and PoE 2. The Worker normalizes it, stores active `account_bans`, and a ban applies to every current Services identity with that account name, hides listings, cancels active requests and rejects future `/auth/link` attempts using it with 403 `banned`. Unbanning the last linked identity lifts the account-name ban while retaining history. This is a best-effort name-based enforcement, not a GGG account UUID; OAuth account verification is unavailable. A modified client could spoof the self-reported name, and GGG account renames are not solved.
- **Backend/auth:** Worker 0.4.0 / migration `0004_moderation.sql` adds moderator accounts (per-person tokens stored only as SHA-256 hashes, role owner/moderator, revoke and audit), report target snapshots, user warnings and account bans. The owner bootstraps named accounts using the existing admin secret. Moderator routes under `/admin` accept named credentials; the old shared admin token remains an owner credential. The private `nyxih-moderation` desktop app keeps the moderator token in the main process with Windows DPAPI and talks only through the Worker API.

## 1.0.1307 highlights (2026-12-28)

- **GGG policy documentation audit/recheck:** re-read the live third-party policy, API Reference and Changelog on 2026-12-28. `Documentation/TOS-NOTES.md` now quotes the full independent-executable permission including the public-OAuth-client requirement, records GGG's warning about account termination for user and developer, and notes GGG can withdraw access at discretion. It corrects stale endpoint claims: Endgame Castles was added to the API Reference/changelog on 2026-12-18 (used by the War Atlas Worker) and Currency Exchange is documented (used by Market Info). The remaining compliance gap is narrowed to Nyxih's website-session account-character paths (GGG's documented Account Characters API uses OAuth, registration closed) and trade website search/fetch/live endpoints absent from the API Reference.
- **Consistency/docs/tests:** corrected NOTICE (policy summary, documented endpoints, Electron45.8.2), SECURITY OAuth/no-client wording, WAR-ATLAS and SERVICES endpoint notes. New `test/policy-notes.test.mjs` guards the current policy/endpoint wording and the NOTICE Electron version. Documentation-only; no app code changed from1.0.1306.

## 1.0.1306 highlights (2026-12-28)

- **Fixed intermittent cross-game Builds import:** importing a build from the other game could switch Trade Search back to the previous game seconds later, depending on unrelated state broadcasts among windows. The renderer now tracks the last observed Settings game profile and only reacts when that profile actually changes; a view switched by a Builds import stays on the imported game even while generic broadcasts repeat the unchanged Settings value. New pure helper `src/renderer/js/search-game-profile.js` (loaded before search.js, unit-tested) implements the tracker; initialization seeds it from saved state. Source smoke now deterministically replays `nyxih:state` broadcasts every100ms during the cross-game import, making the race reproducible in every smoke run; the new code passes with108 captures/0 renderer errors.
- **Dependency security refresh:** added scoped npm overrides for vulnerable transitive versions: electron-updater's semver7.7.4→7.8.6; build tooling semver7.7.4→7.8.6, minimatch9.0.9 and10.2.6→11.0.28, tar7.5.24→8.2.3; direct devDependency minimatch11.0.28 so npm resolves the tree. Fresh `npm ci` succeeds and **`npm audit` reports 0 vulnerabilities across production and development dependencies**. Electron resolves to45.8.2 (from45.6.1) within the existing range. Local NSIS builder succeeds with the overrides; source smoke with Electron45.8.2 passes.

## 1.0.1305 highlights (2026-12-28)

- **README rewritten as a concise GitHub landing page:** reduced from **198,866 bytes / 2,722 lines** with a 150+ release status archive to **6,620 bytes / 73 lines**. The new page leads with the product promise, install links, a complete at-a-glance feature list (Price Check, Trade Search, Builds, Atlas Planner, Campaign Companion, War Atlas, optional Services, Compare & Market Info, quality of life), a dedicated Privacy & safety section, download-attestation verification, documentation links, credits/licence, and one current status entry. History now lives only in [Development/CHANGELOG.md](../Development/CHANGELOG.md) and Git history.
- **Tests/docs:** replaced the old all-versions README assertions in `licensing.test.mjs` with a concise current-release/legal-link contract; added `test/readme-landing.test.mjs` enforcing the short length budget, feature coverage, privacy/no-telemetry/security wording, attestation command, one status section, and existence of every relative link/image. No application code changed.

## 1.0.1304 highlights (2026-12-28)

- **GitHub build-provenance attestations:** `.github/workflows/release.yml` now grants `id-token: write` and `attestations: write`, and runs `actions/attest@v4` after the Windows build and updater-metadata check but before attaching the release. Subject paths cover `dist/Nyxih-*-portable.exe`, `dist/Nyxih-*-setup.exe`, `dist/Nyxih-*-setup.exe.blockmap`, and `dist/latest.yml`. Each tag release gets Sigstore-backed SLSA provenance verifiable with `gh attestation verify <asset> --repo Kyro-Sohlen/nyxih`. README documents verification. Code signing/certificate intentionally not added yet.

## 1.0.1303 highlights (2026-12-28)

- **Fixed Open in Trade from a Price Check listing:** GGG listing text for a rune can be worded (`Bow Attacks fire an additional Arrow`) while the trade stat is numeric (`Bow Attacks fire # additional Arrows`). The listing converter treated a missing numeric value as `0` and sent `min:0/max:0`, so the imported Trade Search returned zero listings. It now passes an unresolved value to the stat resolver and uses its inferred value (`1`), including for other worded numeric stats. Verified against the actual listing payload: the full imported query now returns **1** listing and it is the clicked listing; clearing the poisoned value also made it appear. Roll-comparison metadata no longer treats missing values as zero.
- **Verification:** full suite **937/937**, overlay audit **130**, validate:data **2 valid / 31 warnings**. Source smoke `SMOKE_OK`, 108 captures, 0 renderer errors, `atlasDeleteOk`, `priceAgnarRunesOk`, `atlasStrategiesUiOk`, `atlasPlansRestoredOk` true. Live query confirmed the clicked `Slivertongue` listing is the single match with `rune.stat_3885405204` value `{min:1,max:1}`.

## 1.0.1302 highlights (2026-12-28)

- **Atlas Delete now deletes:** the renderer no longer calls the normal plan-selection save path after the active plan is removed. That path briefly re-saved the deleted plan into the local strategy store, so the strategy looked recreated. Delete now clears pending debounced edits, adopts the returned fallback plan without saving the old one, and sets it active. The source smoke clicks Delete after a pending rename, waits past the debounce delay, and confirms the removed strategy stays absent from both the store and the dropdown/current view.
- **PoE2 uniques tick every numeric stat at its exact roll:** all rolled unique modifiers and rolled weapon/defence properties start checked at the printed value instead of the old high-roll-only selection and 5–10% margins. Examples verified: Agnar ticks all 13 rows and uses 9.23% leech, 3.5 added cold per level, 8.33% crit chance, 13.33% Crit Chance property, 1.25 attack speed and 73% immobilisation buildup; Silvertongue-style gear ticks Phys. DPS 255.6, Atk. Speed 1.2, Crit. Chance 15.55, plus its visible numeric modifiers. Lower-is-better and inverted stats use exact directional max/min thresholds. The existing rune untick→empty-socket DPS/query recalculation remains.
- **Verification:** full suite **936/936**, overlay audit **130**, validate:data **2 valid / 31 warnings**. Source smoke with explicit `--skip-lens-focus`: actual `SMOKE_OK`, **108 captures**, **0 renderer errors**, `atlasStrategiesUiOk`/`atlasDeleteOk`/`atlasPlansRestoredOk`/`priceAgnarRunesOk` true. Inspected the all-ticked Agnar capture and the after-Delete Atlas capture.

## 1.0.1301 highlights (2026-12-28)

- **Price Check rune maths matches the checkboxes:** actual socketed rune/soul-core modifiers start ticked because they contribute to the game-printed weapon/defence values. Unticking one immediately rebuilds the affected property rows as if that socket were empty, re-runs the search, and removes the rune’s stat filter. Agnar shows **Total DPS 60 / Ele. DPS 30** with **Perfect Glacial Rune** ticked; unticking gives **Total DPS 30 / Ele. DPS 0**. A rare Dusk Horn’s **Perfect Iron Rune** (36% increased Physical Damage) stays visible and moves its **Total DPS 481.68 / Phys. DPS 346.68** to **416.68 / 281.68** when unticked; Ele. DPS stays 135.
- **Aligned Atlas side columns:** the right-hand league wheels (Abyss, Expedition, Incursion) and their nodes are shifted up to match Ritual, Delirium and Breach wheel centres row-for-row. Topology, node choices, setup data and internal layouts are unchanged.
- **Verification:** full suite **935/935**, overlay audit **130**, validate:data **2 valid / 31 warnings**. Source smoke with explicit `--skip-lens-focus`: actual `SMOKE_OK`, **107 captures**, **0 renderer errors**, `priceAgnarRunesOk` true (ticked 60/30 → unticked 30/0 → restored 60/30), `atlasStrategiesUiOk` and `atlasPlansRestoredOk` true.

## 1.0.1300 highlights (2026-12-28)

- **Atlas farming strategies:** replaced the plain saved-strategy list with one dropdown, **+ New** / **Save** on the next row, and an editable **Strategy name** field. Selecting a dropdown entry loads it immediately; Duplicate and Delete remain as secondary actions. Typing a name updates the dropdown label live and Save persists the renamed strategy.
- **Farming set-up styling:** **Tablet mods** now uses the same uppercase brass heading style as **Waystone mods**, without wrapping. **+ Add**, **Trade** and **Regex** are compact bordered buttons with a visible background, radius and hover state.
- **Price Check:** removed the redundant “no matching listings — not priced” item-header chip. Socketed rune and soul-core modifiers on uniques now remain in the filter list as checkable rows, showing the resolved rune name (for example **Perfect Glacial Rune**) while Total DPS continues to include their damage. Runeforged inherent powers remain filtered as before.
- **Smoke coverage:** source smoke exercised New/rename/Save, dropdown loading of two strategies, name update persistence, computed heading/action styling, Agnar’s rune row toggle/DPS values and chip absence (`SMOKE_OK`, 106 captures, 0 renderer errors; lens-only checks skipped with `--skip-lens-focus`).

## 1.0.1299 highlights (2026-12-27)

- **Dedicated Companion Hotkeys view:** built-in shortcut controls and custom chat-command hotkeys now live together in the existing rail-backed `custom-hotkeys` view. Settings no longer embeds the built-in list or any editor; its Hotkeys card has a single **Change hotkeys** button that calls `setView('custom-hotkeys')`.
- **Preserved custom editing:** add, edit, remove, key capture, toasts, saved bindings and the 20-command limit remain. The Add button is disabled at 20 and the editor refuses to replace the last saved command.
- **Navigation and runtime checks:** the rail entry highlights correctly, Settings returns normally, and source Electron smoke (`--skip-lens-focus`) exercised the full handoff, add/edit/capture/remove path, persistence and state restoration with actual `SMOKE_OK` and zero renderer errors; only lens-dependent visibility/overlap checks were skipped.

## 1.0.1289 highlights (2026-12-27)

- showTip optionsOnly for 49 choice nodes: only option name/stats + selected highlight, no header/base/footer. CSS compact gap2 padding7. Numerals weight500 size1.48r bright#fff1c4 stroke.125r shadow glow.

## 1.0.1288 highlights (2026-12-27)

- Current wiki catalog rebuilt: names/effects/flavour/36 icons, 4x3 ordered, selected names migration. Named labels and effect hover. Planning styling aligned. Modifier chip Trade/Regex actions with GGG stat map65/82 waystones,104/109 tablets; unsupported/custom disabled. Viewer full-tree fit.

## 1.0.1287 highlights (2026-12-27)

- Magic always auto-ticks both open-prefix and open-suffix rows including actual0; grouped-header exact fixture verifies both aria-pressed true and prefilled0. Rare unticked. Positive checked counts sent; checked0 omitted from query. Temporary max3 attempt gave live total0 and was reverted.

## 1.0.1286 highlights (2026-12-27)

- Count label restored concise `Open Prefixes (2)` and numeric field prefilled2 from same filter value; Rare regression renders both value2 and data-min. Positive-only Magic auto-tick remains.

## 1.0.1285 highlights (2026-12-27)

- Open prefix/suffix row rollText now `N free · used of max used`; visible label and input prefilled. Positive only auto-tick Magic defaults; full Magic and Rare unticked. Tested full Magic0/0 vs sparse Magic one suffix free1 ticked/min1 sent; Rare2/2 unticked.

## 1.0.1284 highlights (2026-12-27)

- Initial UI priceCheck with omitted rarities defaults own rarity in priceCheckWithRarities wrapper; explicit [] stays any, explicit selections unchanged. Magic/Rare auto tick own box and query matches. Open slot rows enabledDefault magic only; queryablePropertyRows omits checked zero min to avoid GGG zero result, positive applies. Live omitted-rarities helmet query total76 magic only, checked0 footers.

## 1.0.1283 highlights (2026-12-27)

- Price-check hotfix: final result carries raritySelection; live Magic Maestro Faridun helmet query returned76 total and only magic listings, enabled actual hybrid explicit stat40 plus pseudo Life and fire res. Open Prefix/Suffix footer rows restored in PoE2 property rows; hybrid advanced headers counted as one affix (Magic0/0, Rare2/2).

## 1.0.1282 highlights (2026-12-27)

- Graphical Master board from `masters.json` enriched with original normal/active icons72 files and flavour text; 3x4 grid, active art when picked, hover lore, max4 persists. Enemy: effect texts not yet rendered from raw stat ids; only flavour shown.
- Numeral overlay restored original artwork visible, weight300/ink-bounds centring/thin dark contour. Screenshot inspected.

## 1.0.1281 highlights (2026-12-27)

- Master max4 enforced and selected names shown below; compact modifier picker; global top search live highlights; Save/Load controls; centered bonus numbers.

## 1.0.1280 highlights (2026-12-27)

- Recipient import UI: Import dialog text updated for plan code or Cloudflare link; applyCode detects http(s), atlasShareFetch, validates kind/version/patch, cleanPlan, creates editable copy named "(shared)" with no share token, saves/selects. Verified live created link imported as second plan nodes6 choices16758=2.
- Canvas numbered badge on allocated choice nodes (brass dark circle, bright numeral); visible in shared screenshot editor and same renderer Quick Viewer.

## 1.0.1279 highlights (2026-12-27)

- Frames/enlarged nodes, Nyxih blue modifiers, hover selected/options, no change button, custom pickers, chips, resizable sidebar, Cloudflare shares.

## 1.0.1278 highlights (2026-12-27)

- Current artwork: `tree.art.background` + six subtree paintings downloaded from ExileDB to `src/renderer/assets/atlas-art/`; canvas paints art beneath graph; icons show colour at all zoom levels (small brightness only).
- Choice popup: `atlas-choice-backdrop/dialog`, `openChoiceDialog(hash)`, full description per option (stats lines), selected highlight, hint, close/backdrop/Escape. Allocation of choice node opens it immediately; allocated node click reopens. Detail shows selected-bonus card with Change button; native select removed.
- Planning markup switched to Services classes `services-menu-view`, `services-menu-head`, `services-open-card` twice, `services-menu-note`, `services-menu-help`.
- Source Electron verified artwork screenshot and Essence Dowsing 8-option full descriptions; test assertions for modal, no native select, art files.

## 1.0.1277 highlights (2026-12-27)

- Icon `onload` triggers canvas repaint. Verified in real Electron: current icons appear without interaction; Gift of the Cleansed shows three options after allocation; Jado/T15 corrupted/3 Delirium Tablets setup persisted to atlasState.

## 1.0.1276 highlights (2026-12-27)

- Replaced inaccurate prototype Atlas merge with ExileDB 1.0.1.2.2 game-file verified payload: exact description order/newlines; 281 nodes/300 edges; 49 choice nodes and 159 options; 88 current icons. Old July references removed from generation.
- Removed always-on canvas names; current icons loaded individually; per-tree point counters replace invented budget; Planning hub restyled to Services-like neutral cards/fonts.
- Per-strategy structured farming setup persisted by atlas-store and core share codes; undo/redo snapshots include setup. Fields for master/passives, waystone tier/minimum mods/corruption/rolls, tablet type/count/must/optional lists.

## 1.0.1275 highlights (2026-12-27)

- **Planning hub:** Companion rail second icon now switches to an in-Companion view with two cards Builds and Atlas Tree. Builds window action also opens Atlas. `rail-builds` no longer direct-launches Builds.
- **Atlas data:** `data/poe2/atlas/tree.json` built from ExileData's pinned PoE2 **1.0.1.2.2** Atlas export. Verified 281 nodes, 300 edges, seven roots, 44 choice nodes with labels from MIT reference. `scripts/build-atlas-dataset.mjs` resolves PoB orbit positions and emits normalized compact graph; assets `atlas-icons.webp/json` used with fallback dots for missing icon art (five empty-icon free nodes).
- **Allocation:** `atlas-core.js` DOM-free tests; roots free, ordinary passive=1 point, free nodes=0; Dijkstra by point cost at click attaches shortest path; refund cascades disconnected allocations; budget default123 editable1..999; undo/redo snapshots; choices bound to allocated nodes.
- **Atlas window:** separate `atlas.html`, `atlas.js`, `atlas.css`; canvas node-link viewer with current Nyxih theme fonts/variables, pan, wheel zoom, click path allocation/refund, search by name/stat/mechanic and tree filter, details/stat/choice panel, point bar. Adaptive LOD: small passives render as refined dots at fit zoom, major nodes as muted grayscale icons; icons expand at higher zoom; radii sized below half minimum node spacing to eliminate overlap.
- **Strategies:** `atlas-store.js` atomic local `atlas-plans.json` separate from builds; names, descriptions, farming tags, duplicate/delete, active plan, undo/redo, reset, export/import `NYXATLAS1.` base64url codes. `atlasWindow`/`atlasViewerWindow` bounds in settings; preload/IPC allowlist for state/tree/save/delete/active.
- **Quick Viewer:** compact read-only always-on-top Atlas renderer reuses same graph/renderer/saved plans; frames active strategy; dropdown selection; `Alt+Shift+A` toggles viewer, `Alt+A` editor, configurable in Settings.
- **Verification/tests:** 925-test suite (Atlas model/store + updated intended rail Planning assertions), live source renderer via real Electron canvas click: allocated notable, persisted plan, rename, duplicate, undo/redo, opened viewer; inspected screenshots after theme correction. Release evidence appended below after final gates/smoke.

## 1.0.1274 highlights (2026-12-27)

- **Dedicated note-window modes:** `openNoteWindow` now preserves `search-folder` and `search-category` (was normalizing any non-`search` to generic `note`). `note-window.js` recognizes mode labels Folder note/Category note, placeholder/title/status, and sends `{kind:'folder'|'category'}` to `tradeSearchNoteSave`.
- **Persistence bridge:** new `tradeSearchContainerNoteOpen` IPC/preload. Container note save main invokes renderer `window.nyxihApplyContainerNote(kind,id,noteText)` to update state, saveFolderState, render; returns `{ok,item}`. Search notes unchanged.
- **Open Note chips:** removed inline saved-note dialog and all preview text (`.saved-item-note`, `.saved-category-note`, folder note preview). Folder `#saved-folder-note`, category `.saved-category-note-btn`, saved search `.saved-item-note-btn` are tiny19px-high13px-font buttons labelled Open Note; tooltip carries full note. Saved main row converted button→div role=button tabindex=0 with keyboard support so nested Open Note can be a real button. Handlers reopen proper window; folder chip listener added.
- **Right-click saved column:** new `saved-context-menu`; `openSavedContextMenu(event)` on `.saved-pane contextmenu`, ignoring form inputs; derives folder/category from row/group/current view; offers Add new Category, Add new folder, add/open folder note and category note. Actions open existing forms/note window; global mousedown/click/resize/scroll dismiss.
- **Smoke:** tests actual dedicated note window for folder/category/saved search open→save→state update; all three chips reopen correct window mode; no old preview elements; right-click menu actions New Category/New Folder/Category note/Folder note labels verified. Builds tree threshold now>4000 width/>15m pixels (secondary display4321×3838=16.58m is valid against32M cap). Full suite/audit/source+installed smoke recorded after release.

## 1.0.1273 highlights (2026-12-27)

- **Charm Slots exact:** `isCharmSlotText/isCharmSlotGroup/charmSlotExactRoll/isExactPinnedGroup/withCharmSlotDefaults` in trade client cover printed/synthetic wordings across item types. Every default selector includes them; `priceCheck` force-enables and groupMin/groupMax pin exact current roll before overrides; widening, unique relaxation/fallback and complexity shrink keep them. Canonical stat IDs: implicit `implicit.stat_1416292992`, rune/fractured global `*.stat_554899692`, belt/explicit Has `explicit.stat_2582079000`, other Has `explicit.stat_1416292992`, plain global `explicit.stat_554899692`. Tests `test/charm-slots-exact.test.mjs` cover Pragmatism +2(1-3), no-range +2, implicit Headhunter, rune, variants.
- **Saved-search tree/notes:** folders/categories state was present but incomplete. Added folder-aware Save dialog (`save-dialog-folder`, filtered categories, new category inherits chosen folder), direct `folderId` persistence for folder-only searches, moved/dragged entries carry both category+folderId. Added Move to folder… dialog, drag onto folder row/category, folder/category notes dialogs and localStorage `nyxih.trade.categoryNotes`. Notes renamed/deleted with categories, shown in tree, included in share snapshots. Saved search run button 28×28 with 16px centered SVG (border visible), line-height0, margin auto.
- **Cloudflare shared folders:** backend private repo migration0003 `trade_shares(id,edit_hash,payload,created_at,updated_at)`, module `trade-shares.js` validates exact snapshot schema/bounds (100 cats,300 searches,512KB); anonymous create rate-limited30/IP/hour; public `GET /s/id`; `PUT /trade-shares/id` requires64hex edit token compared to SHA256 hash. Worker0.3.0 deployed version `9b9d652d-3d3f-472b-97b4-fd39a9e27c0a`. Live API check created/fetched/updated and row cleanup succeeded.
- **Desktop share client:** main `src/main/trade/shares.js` (only known HTTPS service hosts, 15s timeout, clear errors); IPC/preload `tradeSearchShareCreate/Fetch/Update`, `tradeSearchImportShared`; main smoke in-memory Cloudflare stub. Renderer builds snapshot with folder + all notes + search states; normalizes/sanitizes incoming; unique-name collision suffix; imports as ordinary editable searches via one `importSharedSearches` write. Stores per-folder `{url,id,editToken?,updatedAt}` in localStorage only for creator. `Update shared link` PUTs current local folder; recipient `Update from link` fetches, confirms overwrite, removes old folder searches and imports latest mapped contents while original stays.
- **Rapid Buy:** agent changed `rapid-buy.html/js/css`, main `goHomeFromRapidBuy`, preload `rapidBuyHome`, IPC channel direct in main. Fixed `rb-sub`27px live status strip (`role=status`, aria-live polite; loading/success/warning/error tones; persistent text), no Search label. Home before Refresh; one click guarded/hides window and calls existing `runCustomHotkey` once with `/hideout` (SMOKE only counts attempt, no input). Our follow-up: compact @media max320 hides only decorative lightning icon and tightens spacing so 239px screenshot no longer overlaps count; smoke asserts headerFits.
- **Tests/UI smoke:** full918/918, audit129; backend16/16. Source smoke100 captures,0 renderer errors, `searchSavedFoldersOk:true`, `searchSavedFoldersShareOk:true`, `rapidBuySmokeOk:true` (Home attempts1, status strip Ready, header fits), prior flags true. Overall still only known active-game lens-focus flake. Screenshots `.smoke/nyxih-saved-folders.png`, `.smoke/nyxih-rapid-buy.png`.

## 1.0.1272 highlights (2026-12-27)

- **Official GGG listing rendering:** `buildPreview` in `src/main/trade/search-service.js` now evaluates templated `properties` such as `Recovers {0} Mana every {1} Seconds` using typed `values`; `preview.properties[i]` gains `inline:true`, `segments:[{text,style,value?}]`. Renderers (`price.js` and `search.js`) output literal blue text + highlighted value classes, preserving augmented style flag1. Legacy plain properties remain same shape.
- **Correct listing blocks:** description now only `secDescrText` (gems); `descrText` stays `helpText` and is not shown as an effect. Added `preview.flavourText` from `item.flavourText` with cleaned line breaks. Both views render `.ggg-flavour` gold italic, move `.ggg-corrupt` after mods/description and before flavour/buyout. New CSS `.ggg-prop-line`, `.ggg-prop-text`, `.ggg-val-aug`, `.ggg-flavour`.
- **Evidence:** live public PoE2 fetch saved to `test/fixtures/trade2-templated-lavianga-item.json`; `test/trade-templated-properties.test.mjs` verifies actual mapping + Price detail HTML incl quality row, no tokens/use hint, flavor, corrupt ordering; existing search-mods/gem/build preview tests pass. Source smoke with live-shaped listing in Trade Search `searchTemplatedCardOk:true` and visual capture `search-card-templated-flask` looks like official.
- **Unchanged:** stable1.0.1270 window lifecycle/hotkey behavior, illustrated1.0.1271 unidentified picker.

## 1.0.1271 highlights (2026-12-27)

- **Illustrated unidentified unique picker:** `uniqueChooserHtml` renders a 3-column image card per candidate (art, name, Diamond base). Backend `priceCheck` now includes `uniqueCandidateCards` with `icon` from bundled unique art while keeping `uniqueCandidates` names. Added missing `data/poe2/base-icons/pale-sovereigns-demand.png` + manifest entry (source highres webp converted to32px RGBA). All eight Diamond candidate icons exist/distinct.
- **Click flow:** each card retains `data-action="pick-unique" data-name="..."`; existing handler calls `pickUnique`, sets `ctx.uniqueName`, marks dirty and `runCheck({exactSelection:true})`. Smoke fixture `price-result-unidentified-diamond.json` + ipc mock acknowledgement verifies clicking Pale Sovereign’s Demand causes a follow-up request with exactSelection/uniqueName and closes chooser. Captured `nyxih-price-unidentified-diamond.png`.
- **Tests:** `guide-tips`: cards render img/name/base + click source; `price-quality-jewels`: actual priceCheck returns8 cards/icons and all8 files resolve. Full suite893 expected. Source smoke `priceUniqueChooserOk:true`,0 renderer errors; overall known lens-focus flake.
- **Not changed:** window lifecycle stays stable1.0.1267/rollback1.0.1270 behavior.

## 1.0.1270 highlights (2026-12-27)

- **Rollback:** runtime code, preload, renderer boot, lifecycle/audit tests restored to the stable1.0.1267 state (`9f4e2562`) after the aggressive hidden-window unload from1.0.1268/1269 broke the Companion hotkey (F4). No hotkey-on-reaped-window patch is shipped.
- Restored: unconditional companion availability, enabled lens lifecycle, old reaper timings5/20min and protected companion/icon, GGG account auto-refresh, price warmup, keeper window.
- Kept: Builds destroy-on-close/tab cache unloading (1.0.1267), 1.0.1266 full-tree cache and frame-tint styling, earlier1.0.1265 weapon-set import and UI fixes.

## 1.0.1267 highlights (2026-12-26)

- **Idle memory fix:** `closeBuildsWindow()` now calls `buildsWindow.destroy()` rather than `.hide()`. The prior hidden renderer retained the 32M tree world bitmap, viewport snapshot/scene canvas and page caches, explaining high memory when no Builds UI was visible.
- **Tab-scoped release:** `releaseTreeArtMemory` resets the full-tree world canvas, crisp viewport snapshot and visible canvas to1×1, clears `treeWorldCaches`, disconnects observers, clears refresh timers and nulls runtime. When no tree/image loaders are pending it also clears `treeImageCache`, `treeImagePromises`, `treeArtManifests`, `treeDataCache` and `treeArtReadyKey`. Leaving Tree calls it; A pending hydration that finishes after leaving also calls it. Reopening Tree reloads manifests/images/maps on demand and rebuilds the world bitmap. Item tab caches `artIconCache`/`gemInfoCache` also clear when Items/Gems becomes inactive and no loader is pending.
- **Smoke proof:** tab switch releases, Tree tab relinks/reloads successfully (`buildsTreeReopenOk:true`, world rebuilt31804290px). After closing, builds window is destroyed (`buildsTreeReleaseOk:true`), not queryable/hidden. `app.getAppMetrics().memory` private sum dropped from1688MB to1519MB (169MB released) in the full smoke session. No renderer errors.

## 1.0.1266 highlights (2026-12-26)

- **Full-tree resolution:** `TREE_WORLD_PIXEL_BUDGET = 32_000_000` replaces the old8M cap. `buildTreeWorldCache` records pixel dimensions, effective k and build time. On smoke's2302×2043 canvas the cache is6003×5330 (31,995,990 px, worldK2.608, ~401ms). `treeWorldCaches` LRU max reduced from8 to1 because each raster is ~128MB.
- **Sharper static view:** `drawTreeArt` builds/looks up the world cache at every zoom, but draws that bitmap as the final frame only when `treeView.k <= world.k +0.001`; above it, renders the viewport from source sprites at full quality. The old fixed `k<=4.001` cutoff that showed a2.6× enlarged world bitmap is gone. Cache/dataset metrics: `worldWidth/Height/K/Pixels/BuildMs`.
- **Smooth pan/zoom:** `drawTreeArtPreview` always uses the full-tree bitmap at any zoom. It also overlays the previous crisp `sceneCache` viewport (when cached.k≥world.k) so visited pixels remain sharp while new areas come from the full-tree bitmap, avoiding blank bands. `scheduleTreeArtRefresh` is now a debounce (clears+resets timer) rather than throttle, so no expensive viewport scene is built during continuous drag/wheel. Pointer-up still clears the timer and builds the crisp scene once. Added counters `previewFrames`, `staticFrames`; smoke probes wheel zoom to4.22× then24 pointer moves synchronously: previews5→29, staticFrames2→2 during drag, pointer-up2→3; 1.3ms total dispatch (~0.054ms/move, indicative only).
- **Subtle set styling:** `drawTreeWeaponSetRings` removed. `tintTreeArtSprite` caches alpha-preserving recolours of the actual active frame sprite; weapon-set allocated nodes draw that tinted frame instead of gold with thick neon rings. Connector overlay lineWidth0.46 vs1.05 and shadowBlur1.15 vs3.4. Colours/legend/tooltip unchanged.
- **Tests:** new `test/builds-tree-cache.test.mjs` covers32M budget, single cache, always-world preview, crisp-window threshold, debounce and tinted sprites. Expected suite889. Preceding1.0.1265 weapon-set import fixes remain.

## 1.0.1265 highlights (2026-12-26)

- **Weapon-set passive rendering in Builds:** `pob-parser.js` now reads `WeaponSet1/2/3` child elements of each `<Spec>` into `weaponSetNodeIds` without changing the combined `nodeIds`/`nodeCount`. Maxroll `decodeHistoryState` keeps normal plain IDs separate from `{id,set:N}` and supports add/remove object lists; its converter emits the matching children. Mobalytics `buildNativeMobalyticsXml` reads `passive.weapon_set` (normal duplicate wins) and emits set children. SolvedExile `parseSolvedExileBuild` maps `trees.specs[].weaponSets` into the same field.
- **Colors and visual treatment:** exact PoB2 palette: set I `#DD0022` red, II `#33FF77` green, III `#40A0FF` blue; normal allocated stays gold. SVG renderer uses `.is-weapon-set-N` fills plus separate colored edge paths. Official-art canvas draws black-backed glowing set-colored rings around nodes (baked into static scene/world cache) and draws colored connector paths over faint gold art connectors. Legend shows only used sets; tooltip state reads “Weapon Set II only”; cache key includes weapon-set nodes. Dataset fields `weaponSet{1,2,3}Nodes`, `weaponSet{1,2,3}Edges` support the smoke assertions.
- **Source smoke coverage:** fixture gains real weapon-set children in its Endgame spec (2 set I, 2 set II, 1 set III; 16 colored edges across all three sets); smoke asserts counts, legend, and weapon-set hover tooltip. Screenshot visually confirms red/green/blue rings and connectors. Expected suite885.
- **Preceding 1.0.1264 remains:** switching stats/base immediately searches; clicking the active mode is a no-op.

## 1.0.1264 highlights (2026-12-26)

- **Mode switch is the search action:** `price-window.js` `switchToBase()` and `switchToStats()` now end with `void runCheck({ exactSelection: true, force: true })` instead of only `markDirty()`. Switching from stats/base saves/restores enabledIds, socket state, ilvl and exactBase, then immediately launches the matching search, superseding any stale request. Re-clicking the active mode returns early. Tests dynamically execute the switch functions with fake ctx/runCheck and verify immediate call, options, state, saved selection restore, and active-mode no-op.

## 1.0.1263 highlights (2026-12-26)

- **Duplicate lower Rune Sockets row removed globally:** `price.js` `propertyFilters` now always excludes `socket.count`; the small header `.inline-socket` control is the only socket-count UI in the window for every item class/rarity. Backend `poe2PropertyFilterRows` still yields the `socket.count` row so default-on corrupted/over-cap state and query semantics remain unchanged.
- **Header checkbox made authoritative in renderer:** after each stats result, `ctx.socketEnabled` is synced from the returned `socket.count.enabled`; `toggleSocketFilter` now also adds/removes `'socket.count'` in `ctx.enabledIds`, so clicking the header both updates state and controls the search. Base/exceptional-base `socketEnabled` paths stay intact.
- **Regression:** real Greentusk (corrupted unique sword, default socket row enabled) rendered under Bows/Body Armours/Helmets/Gloves/Boots/Rings item classes has zero `data-filter="socket.count"` rows and exactly one `data-action="socket-filter"` header control, checked with its input enabled; static assertions cover result sync and toggle owner. Expected suite879.

## 1.0.1262 highlights (2026-12-26)

- **Reservation modifiers always ticked:** added `DEFAULT_ALWAYS_VALUE_ROLL_WORDS = [/reserv(?:ation|e|es)/i]` and `isAlwaysValuableDefaultRoll`. Any eligible explicit/fractured reservation text defaults on regardless of tier, bypassing only the T5 cutoff—not source-family exclusions. `isValuableDefaultRoll` now also accepts fractured mods. Covers `#% increased Reservation Efficiency of Skills`, Spirit reservation efficiency, Meta skills reservation, Companion/Herald/etc. warded wording. User screenshot F1 6(5-10)% Topaz Ring row now ticks at T8-equivalent while unrelated low-tier rows stay unticked.
- **Base-mode fractured bug fixed end-to-end:** added `baseMode: ctx.mode === 'base'` to renderer priceCheck payload; main IPC reads `payload.baseMode===true` and forwards to priceCheckWithRarities. `priceCheck` forces `exactBase=true`, treats `baseMode` separately from Exact-base checkbox, and skips the PoE2 pseudo explicit-family remap only in real Base mode. `normalSearchMod` now keys on `baseMode`, not `exactBase`. Base mode defaultIds are exactly all non-pseudo fractured groups; property rows are disabled. First Search after switch ignores stale stats selection and uses new fractured keys.
- **Verified actual query:** Horror Locket fractured T3 crit now produces `fractured.stat_587431675` in Base mode, enabled, only that stat filter, query type exact `Bloodstone Amulet`; Stats mode (and exact-base-only checkbox) still produces `explicit.stat_587431675`. Added regression for saved old enabledIds after switching, reservation-always unit tests, and normalSearchMod separation.
- **User-visible pseudo wording:** `client.js` filter output adds `pseudoAggregated` (group.pseudo with distinct contributing source mods !=1) and uses distinct-contributor `pseudoCount`. For single-source pseudo conversions, `filter.display`/display tier+label are taken from the original printed mod while trade id stays pseudo.*; renderer no longer calls those rows pseudo. True aggregated rows render the small monospace `pseudo` word after stat text via `stat-pseudo-suffix`, grey via `--muted` instead of lavender; `.stat-row-pseudo .stat-name` lavender override removed. Example multi-source: cold+fire explicit → `+52% total Elemental Resistance` plus trailing pseudo; single cold implicit shows `+22% to Cold Resistance` with I badge and no pseudo word.
- **Tests:** 878 expected. Prior unique-base-stat and T5/exact/Tier1/unique-high-roll fixes remain unchanged.

## 1.0.1261 highlights (2026-12-26)

- **Identified uniques get normal base-stat property rows:** removed the `item.rarity === 'unique'` gate in `poe2PropertyFilterRows` (kept only the exact-preset gate for non-uniques). EE2 clears identified-unique weapon fields in `Parser.ts` (“undo everything”) so it never calls its weapon/armour property builder for them; our earlier parity early-return made unique cards show no DPS/speed/crit/defence rows. Nyxih’s parser retains those fields and now passes them through the same EE2 range/quality math and default enabling as normal items.
- **Result for Silver Tongue-style bow:** `weapon.pdps` (Phys. DPS), `weapon.aps` (Atk. Speed), `weapon.crit` (Crit. Chance); with elemental damage the existing Total/Ele DPS rules also produce those rows. Unique armour gets its `armour.ar/ev/es/ward/block/spirit` rows; no more identified-unique property blind spot. Exact root cause confirmed by comparing EE2 `Parser.ts` unique clearing with Nyxih `item-parser.js`, which does not clear them.
- **Retain visible unique modifiers:** in `priceCheck`, the post-property `usesConsumedStats` filter now runs only for non-uniques. Thus added physical damage, speed, crit, leech etc. that are visible on the unique remain visible/selectable next to the newly shown property rows instead of disappearing. Unique default selection (T5 defaults, exact levels, high-roll auto-check) is unchanged; property rows use normal rare defaults.
- **Tests updated intentionally:** Enfolding Dawn now has Armour/ES property rows (46/30 defaults) and query sends ar/es/rune_sockets; The Black Doubt list begins `armour.es`; Greentusk list includes weapon.pdps/aps/crit. Added real Silver Tongue-style unique bow regression asserting Phys. DPS/Atk. Speed/Crit. Chance rows, values/min/enabled states, and preserved explicit modifier visibility. Full gates/smoke appended after run.

## 1.0.1260 highlights (2026-12-26)

- **Latest user rule overrides pure EE2 default parity:** auto-check **T5 or better (T5–T0)** valuable explicit rolls: critical chance, critical multiplier/damage bonus, increased elemental/all damage, damage-over-time families, added damage any type (including gloves), attack speed including gloves, mana regen/on-kill/recoup, rarity, max life/resistances, ES/defence, Spirit. `DEFAULT_VALUE_MAX_TIER=5`, `defaultValueTierAllowed` uses min numeric tier; lower-tier rows remain visible and editable but unticked. Restored `isDefaultValuableExplicit` wired into actual PoE2 pseudo selector (incl aggregated-explicit rows) and PoE1 `selectRareDefaultIds`.
- **Always exact/checked levels:** any `+# to Level` / skill spell level row (incl granted/skill special cases) is ticked regardless of tier; exact `groupMin` returns printed value before EE2 range logic, so Relax/widen never lowers it. Flasks tick every modifier including enchantments without Enkindling. (These are explicit user overrides, not upstream EE2 defaults.)
- **Exact Tier 1 defaults:** `tierOneExactRoll(group,item)` runs after exact-level and before all range logic; any non-pseudo/non-rune explicit row whose best numeric tier is T1 (or T0) uses the exact printed roll as its default minimum even at the low end of the band (e.g.81 in80–100 stays81). Applies PoE1/PoE2 and survives widening arguments; user-typed mins still win. Relax itself remains a manual widening action.
- **Only visibility deviation remains elemental:** added Fire/Cold/Lightning raw damage rows remain visible beside Total/Ele/Phys DPS instead of property consumption; they now follow the T5 rule (T5–T0 tick, lower visible/unticked). Physical added damage, weapon attack speed/crit and other EE2-consumed non-elemental rows remain hidden by their properties. Dedupe filters/secondary resistance pseudo hiding and source colors restored. 1.0.1258 all-tick/broad unhide remains reverted.

## 1.0.1259 highlights (2026-12-26)

- **Upstream source check:** Exiled Exchange 2 at commit `a025aebee21c7cda8076186806df482bba791204`: `Config.ts` sets `defaultAllSelected=false`; `create-presets.ts` selects `initUiModFilters` (pseudo preset) for craftable rare/magic gear; `create-stat-filters.ts` initUi creates most stat filters disabled, only pseudo rules with `disabled:false` (total Elemental Resistance, total maximum Life, total Chaos unless sole augment, non-implicit-only Movement Speed), option rows and property defaults tick; exact preset auto-enables explicit sources only at tier<=2 (`finalFilterTweaks`/exact). Our 1.0.1257 “valuable Tier5 auto-check” was not upstream behavior and is removed from actual path (legacy helpers remain dead). 1.0.1258 all-tick and visibility removals fully reverted.
- **Only difference requested by user:** do not `removeUsedStats(ctx, WEAPON_STATS)` equivalent for added elemental damage. After the normal EE2 property-consumption filter, remove only `EE2_WEAPON_PROPERTY_REFS.fireFlat/coldFlat/lightningFlat` from the consumed set. Fire/Cold/Lightning damage rows stay individually visible and selectable beside Total/Ele/Phys DPS, instead of only exposing the merged Ele.DPS summary. Physical added damage, attack speed, crit and other EE2-consumed weapon stats are still hidden by their properties. Default enabled/disabled states come from the Exiled Exchange rules above; raw explicit rows are not auto-ticked in the pseudo preset.
- **Reverted 1.0.1258 damage:** secondary resistance pseudos no longer duplicate total Elemental Resistance; total Fire etc. return to upstream hidden state. Restored hide filters for unique fixed/constant rows, waystone explicit mods, low granted skills, low-value allocates, local defence/Spirit collisions and property-consumed physical/crit/attack-speed rows. Source colour CSS/badges were never changed and return with row labels.
- **Retained verified fixes:** one-decimal number fields/roll labels from1.0.1257; exact `+level` groupMin ordering (so Relax/range math cannot lower level); Rapid Buy header drag.

## 1.0.1257 highlights (2026-12-26)

- **The missing Price Check defaults were a wiring bug:** PoE 2 rare/magic items use `selectPoe2PseudoDefaultIds`, but it only handled pseudo totals/options and ignored `isValuableDefaultRoll`; tests exercised `selectRareDefaultIds` instead. Wired `isDefaultValuableExplicit` into the actual PoE 2 pseudo path, including aggregated-explicit pseudo rows (e.g. summed rarity) which previously exited in the pseudo branch. Tier cutoff is **T5 or better** for valuable families; flat added damage and exact +skill/spell levels are always included. `isValuableDefaultRoll` expanded to cover mana regeneration/on kill, life recoup, item rarity, maximum ES, armour/evasion increase, deflection and spirit; added damage no longer limited to armour. `selectPoe2ExactDefaultIds`/PoE1 flask branch now tick all modifiers incl enchantments.
- **Exact skill levels:** moved `exactLevelRoll` before the PoE2 EE2 default-range branch in `groupMin`; previously a bounded +3 could become2 when the item had `game:'poe2'`. Relax already skips `filter.exact`; tests now verify this plus Relax leaves levels untouched. Regression includes bounded `{min:1,max:3}` roll at3.
- **One-decimal number style (all Price Check fields):** `concisePropertyRoll` changed from max2 decimals to max1 with half-up correction (461.47→461.5, 108.05→108.1, 19.95→20); all property roll labels now use it. Renderer `oneDecimalDisplay` formats default min/max input values to one decimal without changing underlying filter thresholds or user-entered values. PoE2 EE2 crit row uses step0.1 and min floored to one decimal (19.81→19.8). Tests cover one-decimal labels and renderer formatting; old rollText19.95 expectation updated to20. Underlying precision/search values stay intact.
- **Rapid Buy drag:** `.rb-head` had `-webkit-app-region: drag` but no user-select suppression, so clicking the title selected the "RAPID BUY..." text. Added `-webkit-user-select:none; user-select:none; cursor:default` to the existing drag header; action buttons remain no-drag. Regression CSS assertions added.

## 1.0.1256 highlights (2026-12-26)

- **Price Check DPS roll label cleanup:** user screenshot showed `Total DPS (353.1041379310345)` and `Phys. DPS (67.92413793103448)`. EE2's computed `roll.value` carries float tails; the `rollText` label used raw `String(value)`. Added `concisePropertyRoll` (round display to max2 decimals, trim zeros) used by both PoE2 EE2 and PoE1 property row rollText. Underlying `roll`, `min`, `max` stay precise. Regression test reproduces `104.39999999999999` / `86.39999999999999` from a simple PoE2 rare bow and expects `104.4`, `86.4`, `18`, `1.2`, `5%`; min stays104.

## 1.0.1255 highlights (2026-12-26)

- **Maxroll numeric formatting bug:** Belmund's Bane showed +739% crit. Maxroll `local_critical_strike_chance:739` is fixed-point hundredths → actual **+7.39% to Critical Hit Chance**; `local_mana_leech_from_physical_damage_permyriad:652` is 6.52%. Old `modText` mapped placeholders by position only, which also produced `Adds 1 to 1 Lightning damage to Attacks` instead of `Adds 1 to 30...` because the template has a fixed minimum token plus a ranged maximum. Negative reduced stats produced double-negative text.
- **Fix:** `numberTokens`/`replacementForToken`/`renderModTemplate` now tokenize every numeric literal/range, sequentially match each supplied stat by value, normalize fixed-point scale when needed, and use the magnitude for positive `reduced` wording. `modTextMatchesValues` uses the same resolver. Audit over all 86 items in the live Maxroll plan: 361 range instances; zero leftover `(min-max)` placeholders after fix. `data.itemMetadataVersion` bump to3 so old descriptions trigger full source re-import.

## 1.0.1254 highlights (2026-12-26)

- **Real Refresh/re-import:** top `data-pob-refresh` now invokes `updateBuildFromSource` for the selected remote build (full `pobDecode` + parse + replacement), falling back to folder rescanning only when no remote/file source exists. For stale metadata (`itemMetadataVersion !== 2`), both Mobalytics/Maxroll hydrators call that same full `updateBuildFromSource` instead of fetching a metadata-only patch; removed the unused `nyxih:pob:mobalytics-equipment` / `nyxih:pob:maxroll-items` IPC/preload handlers. `mergeImportedItemMetadata` records `data.itemMetadataVersion = 2`; pending/tried guards prevent concurrent or repeated auto attempts. Fixes Rage Spiral still missing implicit after 1.0.1253 and ensures source-updated items/tree/skills arrive together.

## 1.0.1253 highlights (2026-12-26)

- **Rage Spiral / Amethyst Ring implicit:** Maxroll item 50 has `stats.implicit:{}` but `stats.explicit.base_chaos_damage_resistance_%:11` under `__missing_explicit__1419__`. Its base `Metadata/Items/Rings/FourRing6` has implicit `RingImplicitChaosResistance1` (range7-13); recovery uses the supplied base identity and supplied value to restore **+11% to Chaos Resistance** as `.ggg-mods` implicit rather than dropping it. For comparison item79 already had implicit13 directly. This is matching actual source data, not inventing.
- **Recovery, not omission:** `maxroll-game-meta.json` now includes each base's implicit mod ids (builder regenerated, 5500 bases). `maxroll-native.js` `modTextMatchesValues`, `unresolvedStatText`, `recoverBaseImplicit` resolve unresolved Maxroll `__missing_explicit__*` entries: an unresolved stat matching the base implicit becomes an implicit row; otherwise its text is recovered from Maxroll's bundled stat definition/range and shown as explicit. Hypnotic Essence recovers `3% increased Damage with Ambushing Skills`; dummy mechanic stats skipped. `itemText` also uses the recovered descriptions so raw XML has them.

## 1.0.1252 highlights (2026-12-26)

- **Cross-source item preview audit:** Mobalytics already uses its native equipment GraphQL payload. Maxroll item JSON (`raw.items[id]`: `properties`, `stats` per modifier category, `mods`, `quality`, `ilvl`) now becomes slot metadata in `maxroll-native.js`: `maxrollDefenceStats` computes final Armour/Evasion/Energy Shield/Runic Ward with the exact Path of Building-PoE2 Item.lua formula — `round((base + local flat) * (1 + local increased/100) * (1 + quality/100))`, considering explicit, crafted, fractured, desecrated, enchant and rune stats. It reproduces Mobalytics-reported 1433/435 for the same inputs; Doom Skin is 1058/324. `maxrollItemMetadata` adds Quality, Item Level, implicit/explicit descriptions/types. The converter returns `itemMetadata.variants`, `fetchMaxrollPlanner` passes it through; `hydrateMaxrollItems` + new `nyxih:pob:maxroll-items` IPC/preload backfill existing saved Maxroll builds.
- **PoB-family sources:** fixed `looksLikeNote`/`modDisplayText`/`modTypeFor` so PoB advanced-copy metadata groups are not treated as comments and their real modifiers survive (e.g. `{tags:…}{crafted}{range:1}(56-74)% increased Energy Shield` → crafted range row). Raw defence names canonicalized (`Evasion` → `Evasion Rating`, `Ward` → `Runic Ward`, plus `Runic Ward`/`Evasion` accepted). This covers Path of Building, poe.ninja (PoB XML export) and SolvedExile (its cleaned item blocks already contain `Evasion`/`Energy Shield`/`Armour` values). Mobalytics remains on its source-backed equipment metadata.

## 1.0.1251 highlights (2026-12-26)

- **Hard provenance rule:** whatever Builds shows must come from the user's imported link. Removed the remaining inferred fields: `statsFromProperties` (computed DPS/PDPS/EDPS), class-tag lookup from `base-details`, base implicit fallback, `pobItemDetails` and `nyxih:pob:item-details` handler/preload. Deleted the non-source `base-details.json` files and reverted `build-base-class-map.mjs`. `pobItemPreviewListing(entry,{authoritative})` now uses only Mobalytics' direct payload for stats/descriptions/requirements and literal item text otherwise. Missing fields are omitted, not estimated. Weapon type tag comes from Mobalytics' own `itemClassSlug` (e.g. dagger → Dagger); without that, only an explicit Item Class line can supply it.
- **1.0.1250 kept accurate real Reckoner defences (1433/435) and rolled modifiers**, but it still calculated DPS from damage and used local base data for the implicit line/class label. 1.0.1251 removes those to satisfy the user's trust rule: no arithmetic guesses, no borrowed metadata beyond what the supplied link returns.

## 1.0.1250 highlights (2026-12-26)

- **Authoritative item values (fixes 1.0.1249):** 1.0.1249 estimated missing Builds properties by applying simplified formulas to base-item data; this produced wrong Reckoner Jacket Evasion/ES (998/307 vs real 1433/435). Removed the estimator. Mobalytics native planner GraphQL now returns each variant’s `equipment` commonItem `stats`, `requirements`, `explicitDescriptions`/`implicitDescriptions`, plus `runes`. `fetchMobalyticsEquipment` fetches this by document slug; `fetchNativeMobalyticsBuild` now also returns `itemMetadata` (`{variants:[{id,slots}]}`) via `normalizeMobalyticsEquipment` to slot names.
- **Persistence/refresh:** `mergeImportedItemMetadata` stores the variant slot metadata on the Builds item data during import/update/refresh. Old saved Mobalytics planner builds have no metadata snapshot; `hydrateMobalyticsEquipment` fetches it once automatically when the Items tab is active and persists it. Non-native Mobalytics (pobCode) and non-Mobalytics builds are excluded from that side-fetch; only their real raw item properties are shown. New `nyxih:pob:mobalytics-equipment` IPC/preload feeds the backfill.
- **Preview:** `pobItemPreviewListing(entry,{baseDetail,authoritative})` prefers authoritative stats: combines Minimum/Maximum Damage pairs, reads quality/item level/requirements from metadata, uses actual descriptions with fractured/desecrated/crafted types and base implicit text. It never derives stats from base data. Shared `gggListingDetailHtml` now shows Reckoner Quality +20%, Evasion 1433, ES435, Item Level82, Level62/Dex62/Int62, implicit Tailwind and six rolled modifiers; Plate Piercer uses its authoritative Quality20, Physical119-213, Cold49-77, Crit23.25%, APS2.23, ilvl77, Level75/94Dex/74Int and DPS510.7. Mobalytics returns rune identities only; their effect text is not included in this source payload.

## 1.0.1249 highlights (2026-12-26)

- **Corrected Builds item previews:** 1.0.1248’s first pass rendered only the title and raw mod list and put build-guide commentary in `.ggg-description`. 1.0.1249 removes that commentary entirely and supplies the complete listing fields to the shared Price Check renderer. Plate Piercer now shows `Dagger`, Physical Damage 78–153, Cold Damage 40–62, Critical Hit Chance 22.05%, Attacks per Second 2.21, Level 75 / 94 Dex / 74 Int requirements and DPS 368; Reckoner Jacket derives Evasion/ES, requirements and stats. Explicit raw values are still preferred when present; missing Mobalytics structural fields are filled from `data/<game>/base-details.json` via new `nyxih:pob:item-details` IPC.
- **Format:** shared `.price-detail-ggg` now gets the same class tag/property/meta/modifier/stats sections as Trade and Price Check. Builds still omits seller price and affix-tier labels because those are not in PoB imports. Smoke capture `nyxih-builds-item-tooltip.png` now shows Mjölner as One Hand Mace with properties, requirements, implicit/explicit mods and DPS.

## 1.0.1248 highlights (2026-12-26)

- **Builds item previews share Trade/Price Check rendering:** new `build-item-preview.js` converts a PoB raw item to the listing subset consumed by the exported `gggListingDetailHtml` (Price Check). Builds loads `search-card.js` and `search-ggg.css`, tags the popup `pb-ggg-tip`, and replaces the old bespoke `artTooltipHtml`. PoB formatting `<b>`, `<u>`, `<rgb(...)>`, `{}` becomes clean text; real implicit/explicit mods stay in `.ggg-mods`; trailing guide prose was moved to `.ggg-description` in this release, then removed as non-item information in 1.0.1249; properties/requirements/item level/rarity framing are retained.
- **Layout:** shared `.price-detail-ggg` sits inside a dark rarity-accented frame with the same typography/colours; old Builds tooltip CSS remains for gem/tree tips but art hover uses the shared panel. New smoke capture `nyxih-builds-item-tooltip.png` verified the framed GGG tooltip. New tests cover Reckoner markup, properties, annotated crafted affix, shared imports/renderer.

## 1.0.1247 highlights (2026-12-25)

- **Mobalytics profile-slug import:** a live `/poe-2/profile/787prada/builds/1-0-the-infinite-eclipse-reapers-touch-assassin-end-game-build-guide` URL returned NOT_FOUND from the featured `userGeneratedDocumentBySlug` query even though the page exists. `parseMobalyticsUrl` now records `kind: 'profileSlug'` plus author; lookup uses `userGeneratedDocumentBySlugifiedName` with `NgfUserGeneratedDocumentInputBySlugifiedName!` and `{ slugifiedName, authorProfileName }`, then handles `pobCode` or the native `buildVariants` fallback with the returned document id. Public `/builds/<slug>` and profile-by-id paths stay unchanged.
- **Verified live:** reported build returned id `3f5e14c9-de44-40a3-9ad8-95cf57ab6f2c`, native format, name `[1.0] THE INFINITE ECLIPSE REAPERS TOUCH ASSASSIN (END GAME BUILD GUIDE)`, 23,787-byte XML and 15,000 chars of guide notes; new mock regression asserts author-aware query/variables.

## 1.0.1246 highlights (2026-12-25)

- **Always-visible filters:** removed `toggle-filters`, `setFiltersCollapsed`, all `filters-collapsed` CSS/state and `keepFiltersOpen`; searches and imports no longer hide the stat filters. No Hide filters/Show filters control exists.
- **Search/Clear moved:** both buttons are now left-aligned in `.filters-actions` at the bottom center of the left filter column after the stat-filter block. Right results header now has Save search + separator + Listings/count on the left, Live/Rapid Buy right. Filters remain in the left column with all other groups.
- **Tests/source smoke:** search-card, search-feedback, search-folders-layout and overlay-audit updated. 855 tests; source smoke `SMOKE_OK`; actual `.smoke/nyxih-search-card.png` confirms Search/Clear at bottom centered and no Hide filters button. Verification pending installed smoke/CI.

## 1.0.1245 highlights (2026-12-25)

- **Trade Search: combined filter column:** moved `#stat-filter-block` from `.stats-pane` into `.filters-pane` after `#filters-groups`, so stat filters sit beneath the other filter groups on the left, as in the user's original screenshot. `.stats-pane` now contains only the results header, activity strip and listings. Kept the 1.0.1244 single-line results header (left actions + count; right Live/Rapid Buy), 24px Companion X, and removed Layout/Price/Open-on-site controls. Source smoke screenshot confirms the combined column.

## 1.0.1244 highlights (2026-12-25)

- **Trade Search one-line header:** `search.html` now has a single `.results-head` with `.results-head-main` (Search, Clear, Hide filters, separator, Save search, separator, Listings eyebrow, results-count, hidden ignored chip) left-aligned and `.results-head-end` (Live, Rapid Buy) right-aligned. Removed `trade-layout-toggle`, `sort-price`, `open-trade`, the entire `trade-toolbar` row, the count’s league suffix, and the layout-stacked code/state (settings field left inert for compatibility). Results count is just `N found · N travel-ready`; per-card price sorting still exists. Top stat filters still auto-collapse; only the old results-header collapse rule was removed.
- **Companion close X:** `.topbar .window-close-inline` 34→24 px, font 18→14 px, radius 9→6, topbar right padding 52→42; smoke geometry updated. Actual `.smoke/nyxih-companion-topbar.png` capture shows the smaller control.
- **Ancient Vows guide:** Valley of the Titans direction now names both relic sources (Kabala Clan Relic from serpent enemies in Keth/The Lost City; Sun Clan Relic from Sun Clan/hyena enemies in The Bone Pits). Keth, Bone Pits, Lost City steps carry matching source text. Data v1.0-guide-nyxih-12.
- **Tests:** updated search-card, search-feedback, search-sort, folders/layout, topbar and overlay-audit expectations for the new one-line header and 24px X; added relic-source assertions. 855 tests, overlay129, validate data, source smoke `SMOKE_OK` with screenshot confirming layout + close X.

## 1.0.1243 highlights (2026-12-25)

- **Ogham Manor guidance:** Count Geonor step → “Keep descending to the lowest floor and defeat Count Geonor”; direction → follow the stairs through all three floors, take the Arena lift on the lowest floor. Candlemass direction now matches the user-confirmed action order: Psalm of Madness at the Grotesque Altar → kill Candlemass → right-click her Essence for permanent +20 maximum Life. Data v1.0-guide-nyxih-11.
- **Permanent stat rewards are mandatory:** extends the display rule to maximum Life/Mana/ES, numeric percentage resistances, Charm Slots, Stun/Ailment Threshold and Mana Regeneration Rate choices, tattoo choices, flask-recovery choices and Kaom/Rakiata's Lesson. Item loot such as a resistance ring or 10%-quality ring stays optional. Tested in Helper helpers and Companion HTML; 855 tests.

## 1.0.1242 highlights (2026-12-25)

- **Guide semantics — mandatory progression:** display derives `isPermanentProgress` from reward text instead of trusting the optional flag. Passive/Weapon Set/Ascendancy/respec point rewards, point books and actual Spirit get no `optional` badge and no muted optional state. Point rewards use the existing gold emphasis; actual Spirit stays blue. `Uncut Spirit Gem` is stripped before the Spirit check, so it stays optional and neutral in both Helper and Companion. PoE1 optional type skill/trial/lab/respec objectives likewise omit `optional`.
- **Tests:** guide-reward-semantics covers the pure Helper helpers, Companion rendered HTML and permanent-progress objectives; 855 tests. Source smoke passed and `.smoke/nyxih-tasks.png` showed Ogham Farmlands with lost-lute points gold/no OPTIONAL while Crop Circle's Uncut skill gem stayed OPTIONAL.

## 1.0.1241 highlights (2026-12-25)

- **Source sweep (2026-12-25):** research reports were collected in `.smoke/research-poe1.md` and `.smoke/research-poe2.md` from current poewiki/poe2wiki, official patch notes, Game8, OutputLag, Maxroll, RaidDex and other guide checks. Only high-confidence, non-conflicting additions went into this patch; single-source/disputed claims (PoE2 +5% chaos book, fishing point, Acts 1–3 Runestones) were left out.
- **PoE 1 data (v3.30-campaign.8):** Reliquary → The Teardrop for Map to Tsoatha; Safe Passage moved from Torched Courts to Cathedral Rooftop with its flask choice; Silver Locket moved from Act 7 Crypt to Broken Bridge; wrong duplicate Fetid Pool/Dread Thicket directions removed; Act 10 Kitava penalty says chaos is included; Quarry now mentions rescuing Oyun. Added secrets: Upper Prison hidden Chemist’s Strongbox; Act 5 Reliquary vault keys/Vault Hoard; Grand Promenade Twilight’s End; Karui Fortress tattoo pack; Vastiri Desert Offering statues; Refinery Tunnels Trigger Socketed Spell; Ossuary hidden Facetor’s Lens (10M XP) and Elixir of Allure.
- **PoE 1 tips/checklist:** free inventory Identify since 3.27; gold respec; 3.29 gem socket colours; 3.30 Covens; Faustus at Lioneye’s Watch; after-campaign Divine Vessel replaces the stale Pantheon line.
- **PoE 2 data (v1.0-guide-nyxih-10):** Beast unlocks the final Book of Specialisation, which Doryani gives at The Ziggurat Refuge; Rafe’s Stash gives a level 13 Uncut Spirit Gem; Ring of Statues solution, Cassius loot marker bug, Estate Hidden Room bust/Exhibit orbs, and Well of Souls Abyss desecrated-modifier crafting. Added Act 1 vendor item-level cap, checkpoint travel/reset and Ctrl-click identify tips; checklist now lists Atlas point sources, Expedition boons and Mote of the Martyr’s Power.
- **Finn quick-tip correction:** `POE2_ACT_TIPS[1]` now says charm-only, matching the corrected zone guide and live 1.0 result.
- **Tests:** 852/852; overlay 129; data validation 2 valid/31 warnings.

## 1.0.1240 highlights (2026-12-25)

- **Live correction — Finn’s Ominous Altars reward:** the +10 Life / Vagrant’s Brew claim is removed. In-game 1.0 result: Finn offers only one Ruby, Sapphire or Topaz Charm (normal, ilvl 11) after Freythorn. Current [Game8 1.0 side-quest list](https://game8.co/games/Path-of-Exile-2/archives/649675) and [Playermanual 1.0 checklist](https://playermanual.com/games/path-of-exile-2/campaign-boss-rewards-checklist/) agree; older wiki/RaidDex data still list Vagrant’s Brew, so don’t trust stale copies. Updated `data/poe2-campaign.json` title/direction/rewardText, master tips card, and tests; dataVersion 8→9, updated 2026-12-25.

## 1.0.1239 highlights (2026-12-25)

- **Guide clarity — Forged in Blood:** replaced the vague “defeat the extra enemy” title and league-lore direction with the verified 1.0 flow from [Game8](https://game8.co/games/Path-of-Exile-2/archives/649441) and [OutputLag](https://outputlag.com/guides/path-of-exile-2-mausoleum-of-the-praetor-blood-basin-forged-in-blood/): sealed room marked **Rite of Blood**, switch on the pillar just outside, Blood Basin summons the rare **Sanguar Acolyte**, it drops the **Reforging Hammer**, then Varric in Clearfell Encampment unlocks the Reforging Bench / Weapon Cache / Crimson Copper. `dataVersion` 7→8; campaign test asserts these specifics.

## 1.0.1238 highlights (2026-12-25)

- **Return travel proof gate:** every generated guide step now carries `guideSource` (its zone). `#applyProofs` requires that source zone to exist in `character.visits` before a `provenBy` destination visit can mark it. This stops `Head back to Cemetery of the Eternals` from Mausoleum/Tomb being ticked on the first Cemetery visit; same for `Head back to town` from Red Vale. Forward travel still works after its origin has been visited.
- **User cleanup:** for Kyro_V removed three premature ticks (`guide:act1:5:2`, `guide:act1:8:2`, `guide:act1:9:2`) from done/auto (backed up `.smoke/kyro-v-done-before-return-fix-1238.json`); done 12→9, auto 5→3. Other entries (including manual Grelwood marks) kept.
- **Tests:** new return-travel regression in campaign-guide-progress: first Cemetery visit does not mark Mausoleum/Tomb; visit Mausoleum leaves its return pending; returning to Cemetery after it completes it.

## 1.0.1237 highlights (2026-12-25)

- **Rapid Buy sizing/grouping:** `window.js` derives default width from the two 24px action buttons: a 3×2 block in line is 159px, default `RAPID_BUY.width = 159*3 + 23 = 500`; `minWidth/minHeight=1`, upper clamp removed. `settings.js` default rapidBuy width 500. CSS media queries: ≤190px hides name/price, centers actions; ≤130px hides title; ≤76px hides header refresh/open and shrinks action icons. Same-seller consecutive runs (`account` trim/lower) ≥2 wrap in `.rb-seller-group` with subtle brass-tinted frame; the group sets no `color` so `.rb-name` rarity rules remain unique/rare/magic. `.rb-row` index order and action data indexes unchanged.
- **Tracker startup fix:** `prime()` collected only zones after last level-up, so a zone entered before the newest level-up was lost on restart. It now records the latest zone/hint/id across the tail and, when no after-level zone was replayed, calls `#visit` once for it. Verified live: after restart active Kyro_V is The Grim Tangle (level7) and done count rose 9→10 / auto 3→4 with `guide:act1:4:6` marked.
- **Tests:** rapid-buy.test adds group/no-color checks + resizable narrow CSS; campaign-guide-progress adds prime catch-up test. 849 expected.

## 1.0.1236 highlights (2026-12-25)

- **Helper step color states:** `.tasks-text` now uses `color-mix(in srgb, var(--brass-bright) 72%, var(--title))`; optional not-done steps use 64% brass; `.is-done .tasks-text` remains `var(--muted)` with line-through. This makes optional not-done steps visibly warmer/lighter than completed rows (computed in live Grelwood: not-done `color(srgb 0.783373 0.73851 0.564549)`, done `rgb(145, 149, 150)`).
- **Tests:** helper interaction test now asserts the color rules.

## 1.0.1235 highlights (2026-12-25)

- **Helper collapse:** local `collapsed` state + `.is-collapsed` shell hides zone/act/tools/list via CSS while keeping the “Nyxih Helper” title. `fit()` reports the shorter measured height and `fitTasksWindow` min lowered 140→48. Collapsed header is `-webkit-app-region: no-drag` and clickable; click reopens. `justExpandedAt` avoids the old double-click Companion shortcut firing on the reopening click.
- **Manual every-step ticks:** every non-divider guide row has its id already from buildZoneIndex; `tasks.js` now adds a title and is clickable. Clicking toggles `done` via `campaignToggle`, refetches `campaignState` (the toggle IPC returns only `{ok,done}`, not full state), then renders; done stays visible with line-through. This works for optional/required/auto-detected steps and PoE1 objective rows.
- **Live verified via CDP:** Helper height 379→61 collapsed, title only, list/zone display none, click reopened at 379. Clicking `Defeat Beira`: before `done:false`, after click `done:true`, computed `text-decoration: line-through`, title `Click to mark not done`; second click back to false. CDP source app was stopped and state snapshot will be restored before final smoke.

## 1.0.1234 highlights (2026-12-25)

- **Build management:** `buildHeader` adds Rename/Remove for local `state.builds` entries only. Rename toggles `state.renamingId`, renders an inline input (`#pb-build-name-input`) with Save/Cancel; Enter saves and Escape cancels; `renameBuild` trims/collapses whitespace, max 80, persists `nyxih.pobBuilds.v1`. Remove reuses the existing confirm + `removeBuild` path. CSS: `.pb-build-name-input`, `.pb-btn-danger`, `.pb-build-rename-row`.
- **Smoke leak fixed:** smoke removed `nyxih.pobBuilds.v1` and related keys then imported its XML fixture on every run, never restoring. It now saves those 5 localStorage keys before clearing and restores them after closing the Builds window, so fixtures no longer accumulate. One-off cleanup of this profile removed 29 exact `Shadow · Cluster Trap` xml entries, kept `asd`, backed up to `.smoke/user-builds-before-cleanup-1234.json`.
- **Tests:** new build-library-actions static checks; live UI CDP rename/delete/restore verified.

## 1.0.1233 highlights (2026-12-25)

- **Evidence-based guide progress:** PoE2 guide entries get stable generated IDs (and existing PoE1 objective IDs) in `buildZoneIndex`. Travel-only guide lines get a proof zone only when the destination is resolvable from the title (longest known-zone match in the destination clause, town fallback), never for combat/talk/reward verbs. Weapon Set point reward steps get `pointReward`; parseLogLine now recognizes `You have received N Weapon Set Passive Skill Points.` at the current area and completes the matching guide step with `auto=true`. `#applyProofs` also scans guide entries. No boss kill is inferred from area progression.
- **Crossed-out UI:** `state.guide` now includes `done`/`auto`; `here` keeps done objectives in the list; `tasks.js` adds `is-done` and `data-task-id`; `tasks.css` line-through styling. Existing labels/layout unchanged.
- **Campaign Review false positive fixed:** `state.reviewUnlocked` is now `endgameSeen && !zoneEntry`, so a known campaign zone hides the reminder even when the previous active character's stored state has endgame visits. Fixes the new `Kyro_V` case where the old character was still active until the first level-up. main.js no longer re-enables it for campaign zones.
- **Tests:** new `test/campaign-guide-progress.test.mjs` covers travel proof, no kill inference, Weapon Set auto completion, and review gating; suite 841/841.

## 1.0.1232 highlights (2026-12-25)

- **Installed Maxroll import ENOENT:** `maxroll-native.js` read the full `data/poe2/game/{base_items,mods,uniques,skill_gems}.min.json`, which are dev-only and not in the installer. Added `scripts/build-poe2-maxroll-game-meta.mjs` producing compact `data/poe2/maxroll-game-meta.json` (5500 base names, 14897 mod text+stat-id entries, 514 unique names, 1492 gem names/types, ~3.1 MiB). `gameData()` now reads this shipped file. Verified the real s66a8402 conversion unchanged: 70,797-char XML, 5 profiles, same counts, no unresolved range placeholders.

## 1.0.1231 highlights (2026-12-25)

- **Maxroll PoE2 planner URLs:** `parseMaxrollPlannerUrl` + `fetchMaxrollPlanner` in `pob.js`; fetch the planner page, parse `window.__remixContext.state.loaderData['poe2-planner-by-id'].profile`, and convert its embedded JSON via new `src/main/maxroll-native.js`. Supports all 5 profiles in `s66a8402` (1.LVL60-78, 2.LVL79+, 3.LVL90+, live setup, Final Form) with passives (history operations add/remove/weapon-set ids), 259-item table text rendered from `data/poe2/game/{base_items,mods,skill_gems,uniques}.min.json`, skill/support groups, and notes. Active preset follows `activeProfile`; Shadow/Assassin/level95 for s66a8402.
- **Written guide text:** `src/main/rich-text-notes.js` flattens Slate rich text. Mobalytics now fetches `mobalytics-document.graphql` (full doc query) and `extractMobalyticsGuideNotes` collects authored rich-text widgets/variant descriptions/equipment, skill and passive notes; merged into build notes in `submitImport` and `updateBuildFromSource`. Maxroll notes come from `globalNotes` and each profile's `widgetNotes` (intro/passives/skills/equipment). `guideNotes` from decoder merges into `data.notes`; native Mobalytics notes also stay.
- **Live checks:** Maxroll `s66a8402` converted to 70,797-char XML; 5 presets with 97/127/146/149/132 allocated nodes, 15/15/16/19/10 items and 9/8/10/9/8 skill groups; notes 5,060 chars; zero unresolved mod placeholders. Mobalytics Screamheart guide guideNotes = 18,406 chars after paragraph-flatten fix.

## 1.0.1230 highlights (2026-12-25)

- **Mobalytics native Build Planner fallback:** when a PoE2 guide has `pobCode: null`, `fetchMobalyticsPob` now reads the document's `buildVariants` and calls `exportToGame(variantId)` for every variant. New `src/main/mobalytics-native.js` converts the native `{ascendancy, inventory_slots, passives, skills}` JSON into PoB-shaped XML consumed by the normal parser. Passives map through `data/poe2/mobalytics-native-meta.json` (5,459 PoE2 `stringId`→node-hash entries + 27 ascendancy codes, generated from PoB2 TreeData 1_0); items use their native text/unique definitions; gem labels/icons come from the guide's skillGems GraphQL data and bundled gem-info. No stats are fabricated — native exports don't include them, and the sidebar says so.
- **Verified on Screamheart's guide:** six presets imported with names `⭐Mapping`, `🔰Levels 1-21`, `🔰Levels 22-32`, `🔰Levels 33-40`, `🔰41-Maps`, `💀Min/Max`. Each got its own ItemSet/SkillSet/TreeSpec; node counts 156/38/62/84/123/156 with zero missing hashes; items 17/13/14/15/15/17; skills 10/6/5/5/6/12 groups. Class Shadow, ascendancy Infiltrator, target tree 1_0.

## 1.0.1229 highlights (2026-12-25)

- **Clickable listing price:** `.ggg-price` is now a `<button data-sort-key="price">`. Listing data-sort-key price starts ascending (`sortDir=1`) so the first click shows cheapest→highest; clicking again flips direction. Existing header Price button unchanged. CSS adds pointer/active/hover states and arrow.
- **Deliberately unchanged:** Spirit/pseudo modifier sorting and the official trade behavior are left as they were.
- **Verification:** tests/overlay/smoke pending.

## 1.0.1228 highlights (2026-12-24)

- **Fixed distorted Tree 4 / wrong frame after in-place switches:** the fast path cloned the canvas inside `.pb-tree-frame` but left the old tree version’s `aspect-ratio`. Different PoE2 tree versions have different heights (1_0 frame `1000/888`, older versions `1000/1030–1038`), so the next version rendered stretched. `applyTreeSpecInPlace` now computes the target height from the target manifest and sets the frame ratio before wiring; it also adjusts `treeView.ty` by half the height delta so the relative screen centre/zoom is preserved.
- **No more full `renderMain` on the first visit to a version:** `hydrateTreeData` accepts a version, background-prefetches every unique treeVersion when the tree opens, and when the current version finishes hydrates through `applyTreeSpecInPlace` if a live tree canvas exists. A switch to an uncached target now leaves the old canvas visible and swaps in place when data arrives. Also updates the legend count and canvas aria-label.
- **Live verification:** PoE2 4-version switch after reload stayed at `domKept=true`; frame ratios 1000/1036, 1000/1038, 1000/1030, 1000/888; cold switches 297/221/407/243 ms, warm 22–31 ms. Screenshot `builds-tree4-fixed-1227.png` inspected after Reset.

## 1.0.1227 highlights (2026-12-24)

- **In-place tree switching:** `applyTreeSpecInPlace` handles the `data-tree-spec` change when the target version is already loaded and the tree canvas exists. It keeps the whole Builds view, replacing only the canvas node to detach old listeners, then rewires the tree runtime from the cached version-matched scene and updates the sidebar, select label and tree tab count. It no longer calls `renderMain` (which rebuilt the page and full tree DOM) for normal tree progress switches. Cold first loads of a version still hydrate that version; subsequent switches update in place.
- **Measured:** after a page reload the supplied PoE2 build's four tree versions loaded in 347/253/306/203 ms; following switches took 30/36/40/28 ms (second cycle 27–34 ms). The PoE1 Fubgun seven-tree guide switched in 86–114 ms first pass, then 16–27 ms. Stats (25 PoE2 / 26 PoE1 rows), labels, tab counts and allocation edges all update correctly in place.

## 1.0.1226 highlights (2026-12-24)

- **Tree-spec versions:** Mobalytics PoB exports can carry multiple `<Spec>` trees for old game versions. PoE2 now bundles exact `passive-tree-dots` data for `0_1`, `0_2`, `0_3`, `0_4`, `0_5`, `1_0`; PoE1 bundles `3_25`, `3_26`, `3_27`, `3_28`, `3_29`, `3_30`. PoE2 `0_3`–`0_5` and PoE1 `3_25`–`3_28` are new. The generator takes a treeVersion argument and writes a suffix.
- **No more lost stats while switching:** `renderStatsSidebar` still renders the imported cached stats when the selected preset differs from the exporter's active combination, with the existing "Off preset" tag and explanatory note. Switching tree specs no longer blanks the sidebar.
- **Faster tree switches:** complete rendered tree bitmaps are cached in a global LRU (`treeWorldCaches`, up to 8) keyed by build/importedAt/spec/treeVersion/game and canvas size. World bitmap cap lowered from 16M to 8M pixels. Live CDP measurements: PoE2 four-tree switches ~0.33–0.48 s (was ~1.5–3.2 s); PoE1 seven-tree guide switches ~0.17–0.27 s.

## 1.0.1225 highlights (2026-12-24)

- **Mobalytics:** both games supported through the public Mobalytics GraphQL document endpoints (`/api/poe-2/...` and `/api/poe/...`), accepting featured guide slugs and public profile links including UUID-by-id links. The document's Path of Building export is decoded and imports through the normal path; decoded results include the title and game. Verified live with the supplied Poison Pathfinder profile build and a PoE 1 Fubgun guide.
- **Builds layout:** replaced the two full-width game tabs with a compact inline `PoE 1 | PoE 2` switch before the build picker. The library defaults to `settings.gameProfile` at window boot; adding/importing a build still recognizes its game and selects that library. `Locate folder` now reads `Locate PoB 1 Folder` / `Locate PoB 2 Folder`; `Import build` is `Import from website`; removed the tree summary strip; the search field is inline after Items/Tree/Skills, with `Update build from Source` immediately before it.
- **Price Checker defaults:** valuable explicit rolls tick by default regardless of tier: damage/spell damage, DoT, +level skills, critical chance/multiplier, maximum life, resistances, attack speed/cast speed, plus added damage on armour. Generic mana/stun, crafted/enchant/rune rows and low flat accuracy remain excluded.

## 1.0.1224 highlights (2026-12-24)

- **Socket jewel tooltip:** `showTreeTip` now attaches `entry.jewelRaw` and `treeJewelTooltipHtml` renders the jewel rarity, name, base type and modifiers (excluding item metadata), e.g. Watcher's Eye/Prismatic Jewel with its 5 mods, Thread of Hope with radius + penalties, cluster jewels with their enchant/skill and notable lines, Impossible Escape with radius and Iron Reflexes text. Verified via live pointer hover on all 8 sockets.
- **Tree summary:** removed `.pb-pill` boxes from the `5 mastery selections` and `Tree 3_29` facts; they are now separated by a subtle dot.

## 1.0.1223 highlights (2026-12-24)

- **Ascendancy sizes fixed:** PoE1 portrait draws now multiply by PoB `DrawAsset`'s 1.33 factor (the nodes were already positioned for the larger medallion; the art was 25% small). The active ascendancy filter was removed for PoE1 so all class medallions and their node rings show, chosen one at full opacity and others at 0.5.
- **Cluster-jewel subgraphs:** added `src/renderer/js/poe1-cluster-jewels.js` (port of PoB `PassiveSpec:BuildSubgraph` + notable/small index rules + orbit-index translations) and `data/poe1/cluster-jewels.json` (parsed `ClusterJewels.lua`, 300 cluster notables, 42 expansion socket templates, orbit offsets). Cluster items are parsed from `Cluster Jewel Skill/Node Count`, notable and Jewel Socket lines; generated nodes use PoB IDs/positions and link to parent sockets. Hexblast dot now renders 2,936 nodes / 130 allocated / 114 allocated edges / 8 jewel overlays (was 2,368 / 130 / 99 / 4).

## 1.0.1222 highlights (2026-12-24)

- **Socketed jewels & radius rings:** allocated socket nodes now get PoB's color overlay from their jewel base type. Jewel radius indices come from `Radius:` (including Thread of Hope Variable rings and Impossible Escape keystone placement); the allocated blue rings use PoB's `Shaded*Ring` images at PoB's 3_16 radii (Small 960 → Massive 2880). The Hexblast fixture renders 4 jewel overlays and 3 radius rings.
- **Separate game libraries:** PoE1 and PoE2 Builds have dedicated tabs; the build chooser only lists saved POB and imported builds for the active game, with per-game remembered selection.
- **Dropdown scroll/click fix:** the document-level capture scroll listener now ignores scroll events originating inside `#pb-menu`; previously it hid the popup on the first scroll so the next click missed.

## 1.0.1221 highlights (2026-12-24)

- **PoE1 long connector tiling:** 82 of 1,298 straight connectors are longer than the 736px connector texture (`endS > 1`, up to 2.45). Canvas2D does not wrap UVs, so those stopped partway and left gaps. `buildPoe1TexturedConnectors` now uses the same `ceil(endS)` seamless tiled quad approach as PoE2, fixing the remaining unconnected-looking long links.

## 1.0.1220 highlights (2026-12-24)

- **PoE1 connector renderer matches PoB:** PoB draws single-arc connector images from `TreeData/Orbit*.png` and `TreeData/LineConnector*.png` (21 legacy images), not the 3_29 multi-arc `line-3.png` atlas. The manifest now bundles those images and `buildPoe1TexturedConnectors` uses their actual widths/heights with PoB's affine quad math, so connectors visually match PoB.

## 1.0.1219 highlights (2026-12-24)

- **PoE1 connector alignment hotfix:** PoB actually rasterizes connector quads with two affine triangles (not a homography). The real mismatch was using the 3_29 atlas rectangle widths (e.g. 130 for Orbit3Normal) where PoB's BuildArc uses the legacy connector PNG dimensions (131; 327 for Orbit6Normal; 736×16 for LineConnector). 1.0.1219 uses the affine mapping plus those legacy dimensions, bringing official arcs back to the nodes.

## 1.0.1218 highlights (2026-12-24)

- **Official PoE1 connector atlas rendered correctly:** PoB1's `line-3.png` line/orbit quads use a homography; Canvas2D has affine transforms only, so the quads are now tessellated through the true projective mapping. PoE1 now draws the official gold curved connector artwork, matching PoB's tree style, with connectors filtered to the selected ascendancy.

## 1.0.1217 highlights (2026-12-24)

- **PoE1 official mastery art:** each mastery node now loads its real active/inactive mastery sprite from TreeData 3_29 (and 3_30) instead of the legacy `mastery` placeholder; extra official mastery effect/jewel/connector sheets are bundled. Connectors use the exact official orbit/group geometry, filtered to the selected ascendancy; the textured PoB line quad was inaccurate in Canvas2D and is not used.

## 1.0.1216 highlights (2026-12-24)

- **PoE1 passive tree fixed:** regenerated `data/poe1/passive-tree-dots.json` and `tree-art.json` from Path of Building's 3_29 TreeData — the 3_27 layout was missing 107 nodes, had 61 moved nodes and dropped newer links. 2,915 nodes / 2,856 connectors now resolve. Version-aware loading also adds TreeData 3_30 (`passive-tree-dots-3_30.json`, 2,909 nodes / 2,856 connectors; 3_29 art reused for the handful of new icons). The world-cache bitmap is capped at 16M pixels to stop the PoE1 zoom/first-paint stall. The tall tree summary card is now a compact 36px strip.
- **Builds folder workflow:** **Locate folder** opens a directory picker (accepts the Builds folder or its parent), remembers the chosen folder, and scans it. **Auto-detect** reruns default/community discovery, and the usual `Documents\Path of Building\Builds` / `Documents\Path of Building (PoE2)\Builds` paths are shown inline.
- **Weathered Stone slightly lifted:** bg `#0b0d0e`, panels `#151718`, elevated `#222527`, text `#b4b7b8`, muted `#919596`, title `#d4caa7`; borders/buttons lifted to match. Still neutral grey + muted old gold.

## 1.0.1215 highlights (2026-12-24)

- **Weathered Stone made neutral:** cool charcoal background `#07090a`, panels `#0e0f10` / elevated `#181a1c`, neutral stone-grey text `#a9acad`, muted grey `#878b8d`, faint `#666a6c`, gold used only for headings `#cfc6a5`, accent `#b4a56c` and small borders. Borders `#292c2e`/`#4e5355`, buttons `#232628` with `#d1c8a8` labels and `#474b4d`/`#8d7c52` borders. The glows now use neutral grey-blue tones instead of gold-tinted warm light. Item/rarity/mod/tier colours remain unchanged.

## 1.0.1214 highlights (2026-12-24)

- **Weathered Stone is now neutral:** near-black `#070909` soot, charcoal panels `#0e0e0e` / elevated `#1c1c1b`, lighter stone-grey text `#a9a597`, muted old-gold headings `#d1c59b` and accents `#b4a56c`. Primary buttons stay dark stone `#25231d` with `#d6c8a0` labels, `#4a4537`/`#8b7c56` borders and the beveled gradient. The previous warm-brown surfaces were replaced; item/rarity/mod/tier colours remain unchanged.

## 1.0.1213 highlights (2026-12-24)

- **Weathered Stone refined from the in-game market palette:** near-black soot background (`#0a0a0a`), warm brown panels (`#15120e` / elevated `#231c12`), parchment text (`#d5c8a7`, headings `#ecdbb5`), muted gold-grey (`#a59a80`), warm accent (`#c58a3f`), bronze-gold borders (`#ad5e1c`) and dark brown beveled buttons (`#3b2a17` with `#f2e2bd`). Button sheen/inset layers and gradients are theme tokens; item, rarity, modifier and tier colours remain unchanged. Nyxih Blue remains selectable.
- **Server-wide Trade Search sorting:** a **Price** button sorts the full result set by price ascending/descending. Clicking a modifier row sends GGG's `stat.<domain-qualified-id>` sort column so the whole search is re-queried, with local sorting kept only as the fallback when a result has no stat id.

## 1.0.1212 highlights (2026-12-24)

- **Weathered Stone default theme:** charcoal stone chrome (`#111316` / `#1b1d20`), warm grey text, stone-grey buttons, subtle bronze accents and matching stone-family gradients. It is the default for fresh setups; existing saved themes stay as chosen, and Nyxih Blue remains available. Item, rarity, modifier and tier colours are unchanged.

## 1.0.1211 highlights (2026-12-24)

- Decimal Vaal roll bounds are preserved (e.g. Leech 5.75%, Onslaught 3.4 seconds); a base value of 1 shows a usable `0.78..1.22` range on corrupted copies. Uncorrupted fixed rows remain hidden.

## 1.0.1210 highlights (2026-12-24)

- Corrupted unique numeric modifiers changed by a Vaal Orb now appear in Price Check, using the normal unique value to expose a usable range. Truly fixed stats stay hidden.

## 1.0.1209 highlights (2026-12-24)

- Broad Price Check item-recognition pass: most items now resolve with consistent details, filters, and ranges. Some uncommon cases may still be discovered and fixed later. Relax −10% also widens upper-bound filters.

## 1.0.1208 highlights (2026-12-24)

- Sign-aware step-floored Relax −10% for negative/discrete stats; double-negation guard for polarity wording aliases. Tests 822.

## 1.0.1207 highlights (2026-12-24)

- Signed fewer/additional Surround wording applies negative roll/bounds; max fields are explicitly clearable. Tests 821.

## 1.0.1206 highlights (2026-12-24)

- Unusable-item warning line no longer becomes the unique name; name/base promoted from the following section. Tests 820.

## 1.0.1205 highlights (2026-12-24)

- EE2 PoE2 roll defaults: 2% exact non-unique, 10% pseudo ranges all classes, 10% unique range-width defaults. Tests 819.

## 1.0.1204 highlights (2026-12-24)

- APT unique fixedStats metadata and explicit default classification; metadata-less unique explicit rows; 818/818 tests.

## 1.0.1203 highlights (2026-12-24)

- APT select contexts, percent/flag merges, fixed-value wordings and broad matcher aliases; optionized same-text resolution; PoE1 wording probe 12,881/12,881 and PoE2 dictionary 9528/9528.

## 1.0.1202 highlights (2026-12-24)

- **Wording closure:** all 5,483 matcher strings with a trade target resolve.
- **Pseudo preset:** PoE2 rare/magic defaults now match EE2's active preset.
- **Defaults & pseudos:** movement, caster DPS, physical-DPS allow-list,
  quality, unique implicit hiding, local-twin pseudo and veiled handling.

## 1.0.1201 highlights (2026-12-24)

- **Resistance pseudos:** per-element Fire/Cold/Lightning totals (unticked
  secondary rows) and the all-element minimum pseudo (all-res contribution +
  lowest individual element total; all15 + fire10 + cold20 + lightning30 =25).
- **Wording:** 3 multi-placeholder unique aliases; remaining probe 24 unresolved
  (8 no trade IDs; 16 optionized/wind-chance).
- **Dictionary refreshed:** PoE2 **9525/9525**, PoE1 **18459/18459**.

## 1.0.1200 highlights (2026-12-24)

- **APT PoE1 batch:** 10% roll defaults, 10% of range width for uniques,
  pseudo preset for ordinary PoE1 rares/magics, single-source pseudo
  replacement for PoE1, sole-crafted chaos exception.
- **EE2 PoE2 correction:** attack-speed and increased Physical Damage no longer
  use the two pseudo rules EE2 leaves disabled.
- **Version line:** returns to 1.0.x; updater accepts the one-time lower
  semver from 1.1.19.
- **Dictionary refreshed:** PoE2 **9522/9522**, PoE1 **18459/18459**.

## 1.1.19 highlights (2026-12-24)

- **APT Chaos Resistance:** single PoE1 Chaos Resistance sources resolve to the
  total-chaos pseudo; rare defaults tick it unless the only source is crafted.
- **Dictionary refreshed:** PoE2 **9521/9521**, PoE1 **18459/18459**.

## 1.1.18 highlights (2026-12-24)

- **Single-source pseudos:** PoE2 matches EE2 by replacing a single matching
  source with its pseudo for life, mana, ES, attributes, movement, elemental
  resistance and chaos resistance. Attack speed/physical damage stay multi-
  source. Updated the existing single-Life regression.
- **Dictionary refreshed:** PoE2 **9520/9520**, PoE1 **18459/18459**.

## 1.1.17 highlights (2026-12-24)

- **Meta Skill Gems:** classless `Rarity: Gem` items keep `Level:` (fixture 14),
  use the `Meta Skill Gems` trade class (`gem.metagem`) and no longer parse
  their instruction paragraphs as modifiers.

## 1.1.16 highlights (2026-12-24)

- **PoE2 properties:** recognizes printed `Spirit:`, `Block chance:`,
  `Runic Ward:` and `Reload Time:`. Spirit is a default-enabled equipment
  property and folds the redundant increased-Spirit roll into itself.
- **Tests:** added parser/preview/query regression coverage for these labels.

## 1.1.15 highlights (2026-12-24)

- **Tablet roll clamp corrected:** positive tablet modifiers use a minimum at
  the printed roll and no upper cap (negative rolls cap the maximum only).
- **Advanced Grants Skill:** `Grants Skill:` lines now become enabled skill
  filters instead of being dropped.
- **Wording:** final charge-use alias; 27 unresolved matcher strings, 19 with
  trade targets. Parser/filter diff findings appended to the audit.

## 1.1.14 highlights (2026-12-24)

- **Wording aliases:** 9 exact templates (wind-ground variants, Opening Blows,
  flask no-charge, damage-of-enemies luck) added; matcher probe now 28
  unresolved, 8 without any trade stat.
- **Tablet live validation:** exact roll filters return a narrow market; the
  widen step returns results (sample: 0 exact → 21 at widen level 1).

## 1.1.13 highlights (2026-12-24)

- **Second wording batch:** 33 one-placeholder-to-presence aliases and 7
  fixed-value mappings; unresolved matcher probe **77 → 37** of 5,491.
- **Official dictionary refreshed again:** PoE2 **9517/9517**, PoE1
  **18459/18459**.

## 1.1.12 highlights (2026-12-24)

- **Tablets:** tablet-class context now selects the tablet-specific
  Gold/Rarity/Experience stat twins; modifier rolls default to exact printed
  min/max ranges, with widening still available as an explicit fallback.
- **Wording coverage:** 113 additional map/tablet and other alternate wording
  templates resolve; the matcher probe drops from 190 unresolved to 77.

## 1.1.11 highlights (2026-12-24)

- **Choice cleanup:** patch-history variants no longer mark fixed modifiers as
  random choices, and the noisy yellow `choice` badge is removed from the
  price view. Genuine random-pool metadata still drives selection/relaxation.

## 1.1.10 highlights (2026-12-24)

- **Twyzel local Physical Damage:** matrix hints no longer override the local
  twin for weapon damage, speed, accuracy or leech. `Adds 7 to 15 Physical
  Damage` now searches local `explicit.stat_1940865751` with its averaged min
  and returns listings again.
- **Official dictionary refreshed again:** PoE2 **9515/9515**, PoE1
  **18459/18459**.

## 1.1.9 highlights (2026-12-23)

- **Reference map defaults:** no map mods ticked initially; map-bonus rows
  shown unticked; only ticked properties are sent; zero-result map bonus
  relaxation handles only ticked property specs.
- **Official dictionary refreshed again:** PoE2 **9508/9508**, PoE1
  **18459/18459**.

## 1.1.8 highlights (2026-12-23)

- **Flask quality default:** above 20% starts enabled; exactly 20% is shown but
  unticked; explicit caller values win.
- **Official dictionary refreshed again:** PoE2 **9505/9505**, PoE1
  **18459/18459**.

## 1.1.7 highlights (2026-12-23)

- **Mageblood legacy/duplicate preset:** a Duplicates row is seeded from the
  selected legacy lines and translated into the reference count constraints
  for 1–3 duplicates and partial hard cases.
- **Official dictionary refreshed again:** PoE2 **9504/9504**, PoE1
  **18459/18459**.

## 1.1.6 highlights (2026-12-23)

- **Negate wording completion:** the last 5 numberless luck/unlucky wordings
  resolve as presence stats and the Abyssal area-mod suffix wording resolves;
  all 733 EE2 negate matchers now exact-resolve.
- **Official dictionary refreshed again:** PoE2 **9497/9497**, PoE1
  **18459/18459**.

## 1.1.5 highlights (2026-12-23)

- **Negated wording coverage:** 49 more area-mod alternate wordings map to
  their official stats with negated rolls; only 6 of 733 EE2 negate matchers
  remain visible exact misses.
- **Official dictionary refreshed:** PoE2 now covers 9484/9484 official stat
  ids (three newly published entries); PoE1 remains 18459/18459.

## 1.1.4 highlights (2026-12-23)

- **Second stat-handling audit:** class-qualified Flask/Charm duration
  templates; Overseer Strongbox/Azmeri and Tower Augmentation selectors;
  seven negated alternate wordings; and PoE1 All-Resistance/attribute-hybrid
  and life/mana pseudo conversions.

## 1.1.3 highlights (2026-12-23)

- **Full template round-trip check:** both official dictionaries were run
  through the exact resolver; PoE1 real templates all resolve to themselves or
  an OR-equivalent twin, and PoE2's remaining nil-context results are the
  documented context-selector twins. Canonical duplicate alternatives and
  family-aware support-socket wording fixed on the way.

## 1.1.2 highlights (2026-12-23)

- **Composite pseudo totals:** PoE2 Strength adds 2 Life per point and
  Intelligence adds 2 Mana per point into the total Life/Mana pseudo when the
  required life/mana stat is present.

## 1.1.1 highlights (2026-12-23)

- **Reference property-row gates:** Block/Runic Ward, weapon attack speed and
  crit are off by default; physical/elemental DPS use the reference
  percentage thresholds.

## 1.1.0 highlights (2026-12-23)

- **Reference unique defaults:** small unique windows (<=3 resolved groups)
  enable all rows; larger uniques use the same Tier 1–2 exact default rules
  as rares.

## 1.0.99 highlights (2026-12-23)

- **Clean-state filters:** parsed clean items now send false `corrupted`,
  `fractured_item`, `mirrored` and PoE2 `sanctified` state filters by default
  (with the existing map/cheap-market exceptions).

## 1.0.98 highlights (2026-12-23)

- **Reference-style default selection:** rare, magic, map and non-unique
  weapon price checks default-select only Tier 1–2 explicit rolls, all
  non-explicit stat families, and always-on pseudo totals. Lower-tier rows
  stay visible but unticked.

## 1.0.97 highlights (2026-12-23)

- **Cluster passive-count brackets:** optimal-count ranges now drive cluster
  jewel passive filters (4–5 bracket, exact 5 and 2/8/9, minimum-only
  3/6/10/11/12).

## 1.0.96 highlights (2026-12-23)

- **Flask enchant default gating:** flask enchant rows stay unticked unless an
  Enkindling-style `Gains no Charges during Effect` enchant is present.

## 1.0.95 highlights (2026-12-23)

- **Conditional Deflection wording:** the conditional rune variant maps to
  its official Prevent stat with inverted sign.

## 1.0.94 highlights (2026-12-23)

- **Idol of Uldurn context fix:** the Amulet's increased Spirit now uses the
  correct non-Sceptre stat; conflicting unique-data hints no longer override
  context selectors.
- **Deflection wording:** The Biting Gale's `-10% to amount of Damage
  Prevented by Deflection` now maps to the official Prevent stat with the
  negative roll preserved.

## 1.0.93 highlights (2026-12-23)

- **Normal Charm defaults:** normal PoE2 Charms enable every resolved implicit
  filter by default.

## 1.0.92 highlights (2026-12-23)

- **Grants Skill context selectors:** exact Lightning Bolt/Amulet, Blink/Body
  Armour and Decompose/Boots `skill.*` stats.

## 1.0.91 highlights (2026-12-23)

- **Rarity non-stacking context:** Body Armour/Gloves vs other-class official
  twin for the two-line Rarity of Items found stat.

## 1.0.90 highlights (2026-12-23)

- **Remaining EE2 100%-chance aliases:** completed English worded fixed-value
  mappings for trigger refunds, charge conversion, Infusions, map
  Breach/Abyss variants, monster charge theft and related modifiers.

## 1.0.89 highlights (2026-12-23)

- **Mana on Kill context selector:** Shield vs Jewel-suffixed official
  `Recover #% of maximum Mana on Kill` stat.

## 1.0.88 highlights (2026-12-23)

- **Charm Slot context selector:** Belt vs non-Belt `Has # Charm Slot(s)` now
  resolves to the EE2-exact official stat.

## 1.0.87 highlights (2026-12-23)

- **Wider worded-stat coverage:** EE2 100%-chance wordings for Maim, Fork,
  Exposure, charge gain, ES/Evasion damage reduction, Breach/Abyss map lines
  and other common stems now resolve to their official numeric stat.

## 1.0.86 highlights (2026-12-23)

- **More context-exact duplicate selectors:** weapon vs non-weapon offensive
  stats, armour vs other defence stats, Flask/Charm Duration and Overseer
  Tablet Essence/Shrine stats.

## 1.0.85 highlights (2026-12-23)

- **Advanced option-parenthesis fallback:** trailing option text in parentheses
  now resolves the exact official optionized stat after exact lookup fails.

## 1.0.84 highlights (2026-12-23)

- **Item state flags:** PoE2 `Sanctified` and `Mirrored` item-state lines are
  parsed and sent as true `misc_filters` options in price-check queries.

## 1.0.83 highlights (2026-12-23)

- **More EE2-aligned pseudo totals:** Strength/Dexterity/Intelligence,
  all-Attributes, increased maximum Energy Shield, increased Movement Speed
  and elemental+Chaos combination resistance stat ids.

## 1.0.82 highlights (2026-12-23)

- **EE2 context selectors:** exact stat-twin selection for Sceptre Spirit,
  weapon Dazes on Hit, Body Armour rune Spirit, Two Hand Mace Shrine buff and
  the Sandstorm Visage/Vestige of Darkness Blinded Presence stats.
- Unmapped same-text duplicates continue to use an OR group fallback.

## 1.0.81 highlights (2026-12-23)

- **Duplicate stat twin handling:** identical same-type official stat IDs are
  OR-merged through a GGG count group rather than silently choosing one; this
  covers Spirit, Dazes on Hit, Shield Mana on Kill and similar context twins.
- **Worded fixed values:** common worded 100% chance lines (`Always Poison on
  Hit`, `Blind Enemies on Hit`, `Avoid <element> Damage from Hits`, `Gain a
  Power Charge on Critical Hit`) now resolve to their official numeric stat.
- **`defaultAllSelected` setting:** Settings → Price Check → “Select all stats by
  default” (false by default) enables every resolved stat filter on new checks,
  matching EE2's opt-in setting.

## 1.0.80 highlights (2026-12-23)

- **EE2-aligned stat matching:** official literal constants are preserved
  during lookup (avoiding `per 10`/`per 20`, `4s`/`10s` and `100%` collisions),
  opposite polarity wording is negated in the query, and `(Global)` and simple
  plural variants are tried against the official dictionary.
- **Modifier-family parity:** veiled placeholders are recorded as veiled and
  sent via the veiled filter; headerless `(enchant)`/`(added rune)` lines are
  not dropped; Relic explicit rolls resolve to Sanctum stats; source-tagged
  lines and annotated spans keep their authoritative families.
- **Category parity:** PoE2 shield subtype categories, PoE1 Memories and
  Sanctified Relics, `jewel.cluster` for clusters, and the crossbow ammunition
  NOT filter now match EE2's category logic.

## 1.0.79 highlights (2026-12-23)

- **Greentusk multi-line presence stat:** a final `— Unscalable Value` suffix
  no longer blocks the greedy multi-line matcher. The three-line Greentusk
  unique modifier resolves as one official presence filter
  (`explicit.stat_1811098987`) with no numeric minimum or maximum and no
  unmatched lines.
- **Plural wording parity:** the official-stat matcher now tries simple
  singular/plural forms one word at a time. Printed "Parried lasts for an
  additional +2 seconds" resolves to `implicit.stat_2427429583` against the
  official singular "second" template, even without a cached unique layout.
- **Refreshed trade-stat coverage:** five more newly published PoE2 Allocates
  options were imported live. Coverage is now PoE2 **9,477/9,477** and PoE1
  **18,459/18,459**, zero missing/stale.

## 1.0.78 highlights (2026-12-23)

- **Multi-line Price Check recognition:** an independent, data-driven greedy
  matcher resolves consecutive printed lines against the official trade-stat
  index (wrapped modifiers, Timeless Jewel tribute blocks, wrapped runes and
  other multi-line templates). Unmatched lines stay visible and in order.
- **Strict clipboard families:** annotations like `(desecrated)`, `(implicit)`
  and `(rune)` stay authoritative inside joined spans. Exact optionized IDs
  retain numeric value bounds, including all Undying Hate and Heroic Tragedy
  variants, Heart of the Well five-mod copies and wrapped PoE1/PoE2 stats.
- **Fresh trade-stat coverage:** live dictionary audit is zero-gap for PoE2
  (9,472/9,472) and PoE1 (18,459/18,459); the four newly published PoE2
  Allocates options are present in the local matrix.

## Unreleased after 1.0.32

- **Rapid Buy highlight regex:** the stash search now follows PoE's real
  semantics — each word is quoted separately and joined with unquoted spaces
  (logical AND, per tooltip line). Long implicit/explicit mods that wrap onto
  another line, and copied roll ranges such as `25(21-37)%` / `5(4-6)`, now
  match the item the button was generated for. Magic item names in Rapid Buy
  and Builds use the game's blue (`--poe-rarity-magic`) instead of purple.
  A travel attempt that returns sold/expired marks that whole Rapid Buy row
  dark matte red and disables its travel button; the handler also rejects that
  row, so a sold listing cannot be retried or spammed.
- **Builds Skill Gems:** 4-column PoB-style group cards with gem icons,
  attribute colours and main-group ★ DPS; hover/focus opens a full gem panel
  (description, tags, level/quality, uncut tier). Support rows and the panel
  name the **Uncut Support Gem** level needed. Right-click Trade / Copy stays.
- **Builds passive tree:** a lightweight SVG dot map (small/notable/keystone/
  mastery/jewel/ascendancy) placed with GGG/PoB's official orbit radii and
  exact non-uniform 16/40-node angle tables, with true same-orbit arc
  connectors and gold allocated paths. Wheel / − + zoom (50–800%), drag pan,
  Reset; dots and edges scale with the zoom. Hover name + effect, node search
  and a persistent **Highlight similar on hover** tickbox. No tree artwork or
  full game data is shipped for this view.
- **Builds rail icon:** the Companion rail's Builds button now sits directly
  under Companion (before Regex) and uses a distinct node-tree glyph
  (top/centre/bottom nodes) instead of the document outline it previously
  shared with Notes.
- **Companion rail Settings:** the settings button now shows a standard gear
  cog instead of the old two-slider controls glyph used elsewhere for filters.
- **Builds trade + art fixes:** right-click Trade now classifies PoB items
  from shipped compact base-class maps even when the full development game
  snapshots are absent from the installer. Accented unique names prefer the
  high-resolution art manifest (for example Mjölner's 212px WebP), and the
  contrast-optimised image scaling hint was removed.

## 1.0.32 highlights (2026-12-22)

- **Builds, rebuilt around your saved builds:** auto-detects the local build
  library and makes the one-line build picker the title (with Refresh, Locate
  PoB and Import build beside it; previously imported codes/links still
  appear in the picker). The in-game equipment layout now has weapon-set tabs
  I/II and a III tab only for Master at Arms, sharp high-resolution item art,
  hover tooltips, unlabeled flask/jewel rows and cached stats in the left
  rail. The web-source action is labelled **Import from web**. Details:
  [BUILDS.md](BUILDS.md).
- **Trade Search Rapid Buy:** a compact 20-row, name-only window with
  icon-only Travel to Hideout, Highlight, Refresh, Open in Trade and Close.
  Travel turns grey but stays clickable; Refresh reruns the same search; each
  Highlight pastes a stash regex generated from the search stats used for
  that listing. Stat filters never auto-hide in the stacked layout.
  Details: [RAPID-BUY.md](RAPID-BUY.md).
- **War Atlas map:** castle numbers now sit inside the circles; each node has
  a relative-strength progress ring. Dragging the timeline updates the map
  during the drag, with background prefetch/caching of hourly snapshots.
- **Quick Search navigation:** Back and Reset on both pages; New search on
  Price Check / Add item results to return to a fresh, compact Quick Search.
- **Price Check reliability:** explicit fractured-suffix stat mode, Doedre's
  Tenure-style cast-time mod and exact level/high-roll minimum preservation.

## 1.0.31 highlights (2026-12-21)

- **Readable zoom:** War Atlas castle labels keep a fixed screen size, avoid
  overlapping nodes and each other, and reveal progressively as you zoom in.
  Nodes and labels no longer simply scale with the map; the map tells you how
  many labels are hidden until you zoom.
- **Moving links:** rival links flow with a slow dashed animation; links into an
  under-attack castle run a faster attack animation and attacked castles pulse.
- **7-day hourly history:** the timeline now shows one point per hour for the
  last seven days, built from the stored five-minute readings. The latest hour
  updates as the live feed refreshes.
- **Live window:** a Live/Stale indicator and a five-minute auto-refresh while the
  window is open and visible. There are still no background alerts or watchlists.
- **Your account:** type an account name (with or without `#discriminator`) or
  let War Atlas pick it up from the Trade/Services login. A tickbox turns
  auto-detection off; the manual name is kept. Your castles get the gold ring
  and a **Mine** filter appears.
- **More API-derived numbers:** the summary now shows unclaimed castles, average
  strength and total commanders; faction cards show average strength. "Not
  reported" is now "unclaimed", matching the missing castle indices.
- Everything in 1.0.30 remains.

## 1.0.30 highlights (2026-12-20)

- **Price Check header:** the item name moved into the window header where **Price
  Check** used to be, and the card header no longer repeats it. Currency and unique item
  names also live in the header instead of the card title.
- **Rarity checkbox:** for normal, magic and rare items the card header shows the
  item's own rarity with the same check-button style as ilvl. It is checked by default
  and uses that rarity; unchecking it searches **any** rarity, and clicking it immediately
  reruns the search. It only represents the item's own rarity, not a picker among
  rarities. Unique, Gem and Currency show their rarity as a plain muted label without a
  checkbox. Paths without a supported trade rarity (warrants, cluster jewels and
  Wombgifts) use the same plain label.
- **Max item level:** a custom **max ilvl** checkbox and input follow the rarity. It
  starts unchecked, shows the item's item level as its value, and sends an upper
  item-level bound even when no minimum is set. The setting survives Stats/Base mode
  switches.
- **Exceptional bases:** Exceptional base-mode pricing still defaults to Normal rarity
  (now through the item's own rarity checkbox) and keeps the underlying trade base plus
  the exceptional quality/socket filter.
- **Header alignment follow-up:** the rarity check-button and plain rarity labels now
  reserve a fixed 70px checkbox column, so the max-ilvl control no longer jumps when an
  item has no rarity checkbox; the plain labels line up with the ilvl row. The subtitle
  is a dot-free flex row of fixed control slots, so max ilvl and sockets share a column;
  there are no separator dots anywhere in the card header.
- **High-roll minimums:** a rolled modifier within 10% of its band maximum now starts
  with its exact printed roll as the minimum instead of the usual 5%/3% headroom when
  it is **T1-or-better**, across normal, magic and rare items of every class. Unique
  items have no affix tiers and count as T1. Lower non-unique tiers keep the old
  margins, as do pseudo totals, rune rows and stun rows; user minimums still win.
- **War Atlas (live in 1.0.30):** a Path of Exile 2 **Conquerors of Wraeclast**
  window opened from the Companion rail between Market and Services. It has all four
  variants in a proper League dropdown, a clean node-link castle map,
  layer/filter/search controls, a five-minute
  reading timeline and Owners/Factions/Castles/Activity rankings. The Worker stores a
  five-minute history; the client only fetches on open or manual actions and has no
  background alerts. See [WAR-ATLAS.md](WAR-ATLAS.md).
- Everything in 1.0.29 remains.

## 1.0.29 highlights (2026-12-20)

- **Exact item-stat filters:** Filter by Item Stats now uses each fetched listing's exact
  GGG modifier stat id, so duplicate-label stats such as weapon Critical Hit Chance match
  the clicked listing. Local weapon/armour stats are still chosen where appropriate.
- **Editable stat rows:** every added stat row is clickable and turns into its own stat
  search field. Type to filter the same grouped stat picker, then choose a replacement;
  its min/max/weight values stay with the row. Escape or clicking away cancels safely.
- **Saved-search folders:** the saved pane opens at the top level with folders and root
  categories. Create new folders and categories, create categories inside a folder,
  move categories between folders, rename or delete a folder, and use the Back button
  while a folder is open. Only that folder's categories are shown inside it. The
  folder/category column is edge-to-edge rather than carrying the old side padding.
- **Trade Search layout:** a single **Layout** button after the league selector switches
  the stat filter block between the right side and below the side filters. The chosen
  layout is persisted. When the stat block is at the bottom of the filter column, its
  stat picker opens upward so it stays visible.
- **Rapid Buy:** a **Rapid Buy** button in the Listings row opens a compact
  icon-only window (max 20 rows, listing name only) instead of the large
  Trade Search window. Each row has **Highlight** and **Travel to Hideout**
  icons; a successful travel greys the icon but leaves it clickable, and the
  compact window stays open. Header icons are **Refresh** (reruns the same
  search for fresh listings), **Open in Trade Search**, and **Close**. The
  Highlight icon copies/pastes a generated stash regex from the search stats
  used for that listing (explicit click only; never automatic on arrival).
  Full details: [RAPID-BUY.md](RAPID-BUY.md).
- **Stat-filter auto-collapse:** when stat filters are in the stacked layout
  (below the other side filters), a successful search never auto-hides them.
  Only the split layout's top stat block auto-collapses after results fit.
- **Hotkeys:** capturing a combination that another Nyxih action already uses now asks
  for confirmation. Confirming moves the shortcut and leaves the previous action
  **Not set**; cancelling changes nothing. Home, End, PageUp, PageDown, Insert, Delete and
  arrow keys are accepted without a modifier.
- **Update and startup notices:** the Windows installer shows its progress instead of
  installing silently. After an installed update the relaunched app shows
  **Starting Nyxih / Nyxih will start shortly**. On every launch, not only after an
  update, a small centered Fontin SmallCaps **Nyxih is ready** toast appears at the
  bottom of the game monitor once the game has focus. It is armed again when the game
  exits and starts while Nyxih stays open; simple focus loss/recovery does not repeat
  it. After an update the toast also shows the new version.
- **PoE2 Exceptional bases:** **Exceptional** is a Normal-item state, not a separate
  trade base: the trade listings use base type `Knight Armour` and display `Exceptional
  Knight Armour` as their title. Exceptional adds quality over 20% or one extra augment
  socket (the base's normal rune sockets are separate). Base mode now automatically
  enables Normal rarity and the item's exceptional quality or socket filter, and the
  exact-base row reads `Exceptional Knight Armour`. `Superior` quality prefixes are
  still stripped for lookup, recognition, queries and icons. Real currency names such
  as `Exceptional Verisium` remain untouched.

## 1.0.28 highlights (2026-12-20)

- **Saved Searches:** the saved pane is 20% wider. New and inline-edited categories
  use icon-only confirm/cancel buttons. Each saved search row has the existing
  run icon plus a vertical-ellipsis menu: **Update** saves the current filters
  into that search, **Rename**, **Add Note** / **Open Note**, and **Delete**.
  Add/Open Note uses the floating Note window without a title field, is bound to
  the saved search, and notes show inline. Saved searches can be dragged to
  reorder within a category or moved into another category.
- **Stat groups:** the default first AND group is implicit like the GGG trade
  site — it has no AND label, and its edit/remove controls sit in the Stat
  Filters header. Additional groups keep their type labels. Adding a stat from
  the search field no longer displays an AND category for the default group.
- **Listing actions:** each listing's **Filter by Item Stats** button now sits in
  the bottom-left corner of the item-art column, under the item image.
  Item-stat filters prefer local weapon/armour trade twins where GGG has them
  (for example local Accuracy Rating on weapons), go into the default group, and
  leave the filter panel open so they can be edited.
- **Automatic close after travel:** when **Travel to Hideout** succeeds, Trade
  Search closes after the request is accepted and returns focus to the game.
  Failed, sold, or logged-out travel attempts leave the window open.

## 1.0.27 highlights (2026-12-20)

- **Trade Search dragging:** the whole top-bar background now drags, including
  the empty stretch between the filters and the account button; only the search
  input, dropdowns, account button and window buttons are non-drag.
- **Market Info dragging:** the title-bar background, empty stretch and league
  label drag; Refresh, Trader and the window close button stay clickable.
- **Trap Rearm filter:** `Trap Rearm time is 4 seconds` now resolves to the
  singular `Trap Rearm time is # second` implicit trade stat, so it is a normal
  filter row rather than "read but not filterable". The runtime/window guards
  investigated for 1.0.27 are documented in
  [RENDERING-SMOOTHNESS.md](RENDERING-SMOOTHNESS.md), but they did not resolve
  the game-composition frame-pacing issue.

## 1.0.26 highlights (2026-12-20)

- **Armour defaults:** local defence rolls (flat or increased Armour/Evasion/
  Energy Shield/Ward/Block, including defence runes) are no longer ticked by
  default when the printed defence property row is present. They stay in the
  list for manual selection. See
  [armour-defaults.md](armour-defaults.md).
- **Life source handling:** source-specific PoE2 life rolls (desecrated,
  crafted, fractured) use pseudo total Life for price comparison; a single
  ordinary explicit life stays plain, and multiple life rolls still aggregate.
- **Desecrated styling:** desecrated mod rows use the normal explicit mod text
  colour with a subtle green edge fade, matching the GGG item tooltip.

## 1.0.25 highlights (2026-12-19)

- **Sign-in windows no longer trap other apps:** GGG/provider popups are normal
  taskbar windows with a Nyxih banner and Close button; they are no longer
  always-on-top, hidden from the taskbar, or parented to the login window.
  Custom protocol handoffs from sign-in pages are blocked. This fixes the
  provider popup that could sit over Steam like a stuck Steam window.

## 1.0.24 highlights (2026-12-19)

- **PoE2 weapon DPS fixed:** the imported physical range is final; it was being
  multiplied by local physical damage a second time. The property is now
  normalized to the trade site's 20%-quality convention (the same rule as
  Exiled Exchange 2), so Dusk Horn reports
  481.95 / 346.95 / 135.00 (Total / Physical / Elemental), matching GGG trade2.
- **Source-specific mods:** crafted, desecrated and fractured PoE2 modifiers
  now search their own stat families (e.g. `crafted.stat_2375316951`,
  `desecrated.stat_299996`) instead of a plain explicit stat.
- **Weapon default filters:** rare/magic weapons now tick their basic DPS,
  attack speed and crit rows instead of every useful affix. `+levels` and
  additional projectiles stay selected, caster weapons tick Spell Damage/Cast
  Speed/spell crit, and per-game weapon families keep PoE1/PoE2 data separate.
  Full policy: [weapon-defaults.md](weapon-defaults.md).

## 1.0.23 highlights (2026-12-19)

- **Additional-arrow rune:** the singular worded "Bow Attacks fire an additional
  Arrow" line now maps to GGG's `# additional Arrows` rune stat with value 1.

## 1.0.22 highlights (2026-12-19)

- **All 21 remaining PoE2 fixed-layout names are local:** 17 layouts from
  identified GGG listings and four from public game/wiki data. Seven
  variable-option uniques stay item-driven; no current unique uses a live
  unique-layout lookup. PoE1 was already complete.

## 1.0.21 highlights (2026-12-19)

- **Unique data and rate limits:** PoE1 uniques are fully backed by local mod
  data. PoE2 reuses same-name data for base variants, and live layout misses are
  cached for six hours. See [UNIQUE-DATA.md](UNIQUE-DATA.md).

## 1.0.20 highlights (2026-12-19)

- **Instant first-time unique checks:** Price Check no longer waits for a live
  GGG search+fetch when a unique is seen for the first time. It uses the copied
  advanced tooltip headers and the bundled unique mod database; the live lookup
  remains a fallback when neither covers the item.

## 1.0.19 highlights (2026-12-19)

- **Trade Search sort reliability:** a new search now carries the active sort,
  including Physical DPS. Sort clicks during an in-flight search are queued
  and superseded cleanly rather than silently dropped. Level and price caps
  are preserved in sorted re-queries.

## 1.0.18 highlights (2026-12-19)

- **Item details trimmed:** family and main-item wiki panels show only
  **What it is** and **Effect**. How to use, Where to find it, Mechanics,
  drop-level text and the long disclaimer are hidden; a compact wiki source
  link remains for CC BY-NC-SA attribution.

## 1.0.17 highlights (2026-12-19)

- **No Search flash:** an explicit Search/widen re-run keeps the full visible
  Price Check result on screen; the intermediate item-only re-parse no longer
  replaces it and jumps the window height for a frame.

## 1.0.16 highlights (2026-12-19)

- **Price listing order:** mixed-currency listings now sort by poe.ninja's
  current chaos conversion instead of the raw numeric price. `1 Divine`
  correctly ranks above `3–5 Chaos` (1 Divine ≈ 19 Chaos), rather than being
  treated as 1 Chaos.

## 1.0.15 highlights (2026-12-19)

- **Fixed-value mods:** clipboard roll counts with fixed trade wording now
  resolve to the correct presence stat. The Ritual Tablet “of Prayers” suffix
  (`3(1-3) additional times`) maps to the trade stat “an additional time”
  instead of appearing under “Read but not filterable”.

## 1.0.14 highlights (2026-12-19)

- **Tier markers:** prefix/suffix tier labels use the same normal font and
  baseline as the adjacent stat text, so `P13`/`S9` no longer look larger or
  raised. They remain normal weight.

## 1.0.13 highlights (2026-12-19)

- **Tier markers:** prefix/suffix tier labels in the Price Check filter list
  (`P13`, `S9`, etc.) use normal weight; the tier numbers are unchanged.

## 1.0.12 highlights (2026-12-19)

- **Trade Search is more direct.** Trade buttons sit above the Listings count,
  Enter starts a search from filter fields and autocomplete selections, and
  per-item **Filter by Item Stats** adds all modifiers to a new AND stat group.
- **Mod sorting is local.** Clicking a modifier reorders the loaded results
  without sending an invalid stat key to GGG, fixing the "Unknown short key"
  error.
- **Readable type:** currency names use Fontin SmallCaps; the rest of the UI
  keeps the existing app font. Compact Price Check listing prices use a 14px
  number and 13px currency label with full currency names, the smallest body
  labels are at least 13px
  (listing metadata stays 12px), the Price Check heading is 17px in the normal
  title colour, and item titles are 17px. Corrupted listings use a small red
  **C** before the ilvl/time tail. The GGG sign-in window shows an orange
  banner that it closes itself.
- **Memory cleanup:** hidden panels release their renderer after 5–20 minutes
  idle; stale hidden sign-in windows after 2 minutes. Live-search and login
  windows are protected.
- **Tray menu cleanup:** the redundant **Open Nyxih** entry is removed from the
  tray context menu; left-clicking the tray icon still opens Companion.

## 1.0.11 highlights (2026-12-19)

- **PoE 2 login and characters fixed.** After the OAuth callback, the visible
  login window loads the account characters page, with overview fallback (GGG populates
  `common.characters-pcache`); hidden readers never load that route. Login
  waits up to 20 seconds for the character list, then closes. The DPoP
  character API is retained as a refresh/fallback and keeps the existing cache
  when a just-created session returns 403. Identity verification is unchanged.

## 1.0.10 highlights (2026-12-19)

- **Compact Price Check prices use GGG-style text.** Listing rows now render
  the short currency wording from the GGG preview (`5 Divine`, `125 Chaos`,
  `2 Exalted`) at the Services card's 17px number size instead of 16px coin
  icons. The wider GGG detail card prices and bulk value keep their coin icons.
  Currency text still uses the in-game currency tone.
- **The floating N lens can be hidden.** **Settings → Companion** adds
  **Show the floating N icon**. The existing Companion hotkey is relabelled
  **Open / hide Companion** and still opens the panel when the lens is hidden.
- **More hotkey combinations work.** F1–F24 are allowed alone (for example F5)
  and Shift+letter combinations such as Shift+D are no longer blocked or
  migrated to Control+Shift+letter.
- **Live Search popup is interactive.** Its compact window is focusable when
  clicked, the whole header drags it, and the close/stop/sound/Trade buttons
  respond.
- **GGG login is identity-verified.** The authenticated profile endpoint decides
  who signed in; Nyxih matches that account and the character rows to the
  session before marking logged in. A cookie, anonymous `POESESSID` or redirect
  cannot complete a login. Both PoE 1 and PoE 2 require their real session data
  (PoE 2 needs the legacy trade session plus the new-site character session).
  HTTPS provider redirects and tracked auth popups cover Steam/Epic and other
  GGG sign-in routes, with retry/backoff for rate limits or server errors. See
  `docs/GGG-LOGIN-VERIFICATION.md`.

## 1.0.9 highlights (2026-12-18)

- **Buyer Send request dialog simplified.** The popup no longer shows the raw
  whisper line, request code, one-click explanation or a **Copy whisper**
  button. It keeps only the seller/item summary, **Send request** and
  **Cancel** (with the existing error states). Direct send still performs one
  whisper, with the automatic clipboard fallback when direct send fails.
- **Companion GGG identity in matte green.** A logged-in
  `GGG: <account>` top-bar button now uses the green status colour and border,
  matching the Trade Search account label.
- **Service actions use semantics:** Request, Send request, Accept, Invite,
  Mark done, buyer completion and review submission are matte green; Decline,
  Cancel request, Delete, Unlink and Log out are matte red; generic operations
  keep the theme's button colour.
- **Currency and rarity colours match the game.** Currency amounts and labels
  use the in-game currency tone (`#a99c80`) in Price Check, Services,
  Trade/Live Search and Market Info; Price Check compact listing prices use
  the Services card size (17px number / 16px coin). Dark themes and fixed trade
  cards use the in-game rarity palette
  (magic `#7996fc`, rare `#fcdf54`, unique `#ee6815`), and currency item names
  use the currency colour.
- **Nyxih Blue palette:** matte blue buttons, in-game currency-toned highlights,
  matte orange warnings/AFK, matte green positive/acceptance actions and matte
  red decline/delete/negative actions. Other themes keep their own button and
  highlight colours; the saved theme id (`blue`) is unchanged.

## 1.0.8 highlights (2026-12-18)

- **Quality counts in Price Check.** A `Qlt.` checkbox + editable minimum appears
  in the item header (like ilvl). When ticked, the trade query includes that
  minimum using **PoE 2 `type_filters.quality`** or **PoE 1
  `misc_filters.quality`**. It is opt-in, so you choose whether quality narrows
  the result; useful for flasks and quality-sensitive gear at league start.
- **PoE 2 unique jewels, including Pale Sovereign's Demand.** The full jewel
  list resolves to its actual bases and unique names. OCR is tolerant of
  dropped/curly apostrophes (`Pale Sovereigns Demand` → `Pale Sovereign's
  Demand`), and names are repaired against the bundled catalog before querying.
  Runtime-only jewels (Pale, Against the Darkness, Flesh Crucible, From
  Nothing, Heart of the Well, Megalomaniac, Prism of Belief) no longer trigger
  an extra live search/fetch for a unique layout, so they don't waste rate
  budget. Pale's affinity lines are forced to unique explicit filters instead
  of falling through PoE 2's implicit-to-rune fallback, and the OCR rebuild
  preserves Corrupted/Twice Corrupted/Mirrored/Split/Unidentified flags so
  corrupted uniques search the corrupted market (this was why the 17–65 chaos
  rows appeared next to official 125 chaos corrupted listings).
- **Pale corruption default:** Pale Sovereign's Demand searches both corrupted
  and uncorrupted copies by default (the corrupted state does not affect its
  affinity value); the non-corrupted checkbox remains available to narrow.
- **Rate-limit note:** the 3-search/5-second account cooldown is waited out
  without a "Budget full" warning; only a real 429/405 block or a wait over ten
  seconds shows it. GGG's actual limits are still respected.
- **Alt+S single-flight:** only one screen-snip capture runs at a time; repeat
  hotkey presses while the snipping overlay is pending are ignored instead of
  queueing captures. One selection now starts exactly one price check.

## 1.0.7 highlights (2026-12-18)

- **Instant travel is back.** GGG now needs two web sessions: the legacy
  `pathofexile.com` session for trade/hideout tokens and the new-site session
  for characters. One credential entry at the legacy page continues through the
  new-site redirect, so listings again include `hideout_token` and show the green
  **Travel to Hideout** button.
- **Account view loads characters reliably.** The PoE 2 site only fills
  `common.characters-pcache` on its account overview page, not the home page;
  Nyxih now reads from that page. Account details and the session persist
  locally across restarts and are removed together on logout.
- **Travel feedback where you look.** "Traveling…" and "Travel request sent."
  appear directly under the listing's buttons for five seconds. A sold item
  (404 / "Item no longer available") turns its travel button grey/disabled and
  shows "Item is already sold." inline.
- **Simpler Services identity.** Display name, Character/Level and Show-level
  fields are removed. Services follows the character selected in the Companion
  GGG account view, shows the GGG account and exact character/level/class, and
  always shows level/class. The **Change character** button opens Companion.
- **Faster travel and auth checks:** a travel click no longer makes a separate
  profile request first; character status also avoids that extra call.
- **Better presence:** a stale `AFK mode is now ON` line is cleared when the game
  window regains focus, so Services doesn't stay AFK while you play. Trade
  Search's logged-in character now uses the same green as Services.

## 1.0.6 highlights (2026-12-18)

- **One GGG button on top + a real GGG account view.** The Companion top bar shows
  `GGG Login` when logged out and `GGG: <character>` when logged in. It opens the new
  GGG account view with **Refresh characters**, **Log out**, an Auto/manual character
  dropdown, and a separate **Locate Client.txt…** control (campaign/presence only).
- **GGG's page asks for the password, every time.** Login opens GGG's own secure
  page (PoE 2 uses `/login?redir=/` so it actually reaches GGG); Nyxih never sees or
  stores the password. Before every login it clears GGG cookies, storage, cached
  pages and saved characters, so an old account/session cannot be reused.
- **Trade Search and Services just show the account.** Their headers show the
  current character name, or **Login** (which opens the Companion account view) when
  logged out. Neither window has its own login/logout controls.
- **GGG-only character lists.** Character dropdowns load only alive characters from
  the live GGG account in the running game's current league. Old Client.txt history
  and manual entries no longer masquerade as the account list.
- **Login detection matches the signed-in site.** The GGG website stores an
  internal-scope token and its character cache (`common.characters-pcache`).
  Nyxih reads that cache in a same-origin Electron window (or the live login
  window), so a successful login closes the GGG window and loads the real current
  characters even while GGG's internal API is behind a Cloudflare check. The
  public `api.pathofexile.com` character API needs a separate public OAuth app
  and is not used by this desktop login.
- **Better Client.txt discovery.** Non-Steam installs are found through Epic
  manifests, App Paths, every fixed drive and a bounded background disk search
  for custom folders; the account view can also locate it manually.
- **Services / Price Check polish.** Services identity no longer shows the
  backend host or the Contact IGN field, and **Login with GGG account** brings
  the Companion account view to the front. Trade Search keeps the auth label
  visible and caps the search field. Price Check preserves the listings scroll
  when opening a detail, and Cloudflare challenge pages during a GGG outage are
  no longer reported as rate limits.

## 1.0.5 highlights (2026-12-18)

- **Cleaner Link identity window.** Removed the duplicate Services Log in /
  Switch GGG account buttons and their cramped wrapping row; Services shows the
  GGG status, a **Refresh characters** button, and points to the central GGG
  Login in the Companion. Client.txt fallback entries are labelled
  `· Client.txt` (GGG entries `· GGG`), so the source of the list is clear.
- **Account switch actually resets GGG.** Log in / Switch GGG account now clears
  **all** GGG cookies, storage (including IndexedDB/service workers), and saved
  characters before opening GGG login, so shared pathofexile.com SSO no longer
  silently re-authenticates the previous account. The login window asks for
  credentials again; Trade Search full logout does the same reset.
- **Roster reset on full logout/switch:** saved/fallback character entries are
  cleared; the Client.txt reader repopulates the current character, and a fresh
  GGG login loads the current account list.

## 1.0.4 highlights (2026-12-18)

- **Central GGG login.** The Companion top bar has one **GGG Login** button
  (shows the PoE 1 account when known; click to switch account for the current
  game). Trade Search, Live Search and Services use the same GGG session, and
  login/logout/switch refreshes them.
- **Reliable login refresh + Switch GGG account.** The identity modal always
  re-checks GGG when opened; the login poll keeps running even if the modal is
  closed; **Switch GGG account** appears whenever a GGG status exists, including
  before a login is loaded (clicking it clears that game's old session and opens
  a fresh login). **Refresh characters** remains available.
- **Fresh character list only.** When a realm is logged in, old manual/fallback
  roster entries for that realm are dropped and only the freshly fetched GGG
  characters are shown; GGG rows marked deleted/removed are filtered out.
- **Services login scope/copy:** the running game's realm still controls the
  identity list and Post new follows its Game select; full Trade Search logout
  still clears both realms.

## 1.0.3 highlights (2026-12-18)

- **Services character lists follow the running game.** The Link identity and
  Post new character dropdowns show only the selected game's characters: while
  Path of Exile 2 is running, only Path of Exile 2 characters appear (and PoE 1
  only when PoE 1 is selected). A default character is chosen only from the
  running game's GGG list, and Client.txt/manual fallback no longer mixes into a
  realm that already has a GGG list.
- **Fresh GGG login + Switch GGG account.** Clicking Log in clears that game's
  previous GGG session and opens a fresh login, so a stale account's list cannot
  be reused. When a list is already loaded, **Switch GGG account** clears the
  session and reopens the login for that game; its old characters disappear
  immediately. Other game realms and existing manual entries are preserved.
- **Clearer Auto option.** The Post new character picker labels Auto as the
  newest character (from the selected game's GGG list or Client.txt fallback)
  instead of implying Client.txt always wins.

## 1.0.2 highlights (2026-12-17)

- **Services identity uses GGG account characters + a Character dropdown.**
  Logging in with the normal trade-site login loads the account's characters
  (PoE1 character-window, PoE2 pathofexile2.com account API) into a Character
  dropdown with name · class · level · realm; missing sessions show Log in
  buttons. Recognised characters are saved to a local roster, and **Post new →
  Character shown to buyers** switches which saved character Nyxih uses (Auto
  follows the newest GGG character). **Link identity** works once a valid
  character is selected and never sends missing/invalid/stale values. Fallbacks:
  latest Client.txt level-up anywhere in the recent log (up to 128 MB; area
  changes alone write no character/level), **Refresh from Client.txt**, a
  first-time manual Character + Level entry saved to the roster, and **Locate
  Client.txt…**. Non-Steam installs are found through standalone GGG folders,
  other drives, Windows uninstall entries and the running game's own folder.

## 1.0.1 highlights (2026-12-17)

- **Price Check first page = 20 listings, no Load more.** The first check
  fetches 20 listings up front in two parallel ten-listing batches
  (Awakened-style). The fixed ten-row listings area scrolls through all 20;
  there is no Load more button or reserved row. Preview and final window heights
  still match (38px shorter than 1.0.0).
- **Trade Search cards use fixed GGG colours and per-zone translucency.**
  Listing cards keep the dark-tooltip palette (text, PoE mod/rarity colours,
  borders, actions) in dark and light app themes. The middle item column is
  30% see-through (`rgba(0, 0, 0, 0.70)`); the art and price/buttons columns are
  50% see-through (`rgba(0, 0, 0, 0.50)`). The right-side price, seller and
  “listed …” text use the old Negotiable Price brown; that label is a slightly
  weaker brown, and the fee stays a brighter gold.
- **New request Invite is green:** the Services popup’s Invite button now uses
  the green positive-action tokens; Decline stays red and Close keeps gold.

## 1.0.0 highlights (2026-12-17)

- **First stable release.** Nyxih 1.0 covers the campaign companion, overlay,
  Price Check, Trade Search, Regex tools and the Services listing board.
- **Trade Search listings: black background.** `.result-card.ggg-card` and all
  rarity-frame variants use a solid black fill instead of the glass /
  rarity-tinted gradients. Rarity borders, title/subtitle colours, item art,
  sockets, stats and the trade panel are unchanged.
- **Services Post new:** simple per-type forms, left-sidebar preselection, Trial/
  Boss target-as-title, Details with loot default **Carry keeps loot**, Extra
  info and price, matte-green Publish under the live preview (see 0.110.10).
- **Price Check Load more:** appends the next 10 rows in place without a redraw,
  spinner or window resize (see 0.110.10).
- **Licence, privacy, security and release docs:** GPL-3.0-only `LICENSE`,
  `NOTICE.md` (third-party software/data, Fontin, GGG disclaimer), `PRIVACY.md`,
  `SECURITY.md` and `docs/1.0.0.md`; the packaged app now includes these files.

## 0.110.10 highlights (2026-12-17)

- **Services Post new form simplified:** “Post a service” → **Post new**
  everywhere; Post new opens the left-selected category/subtype (fresh draft on
  type change, same type keeps the draft). Trial/Boss have no Listing block —
  the dropdown target is the title, **Details** holds target, Loot rule
  (default **Carry keeps loot**), open spots, optional **Extra info** and Price
  + Currency. Leveling/Map/Challenges/Other have Title + Details (target, open
  spots, Challenge count where relevant, optional Extra info) + Price, no
  Description/Loot rule. Crafting keeps its fields; Bulk keeps its details and
  adds Price + Currency, with optional Title/Description (Bulk item / Listing
  notes / friendly-line fallbacks). Game & League are a separate card; Publish
  is a large matte-green button under the live preview; Reset stays in the
  form. Sidebar shows just “Services online”; empty-state plus icons match text.
- **Seamless Price Check Load more:** appends the next 10 rows in place and
  scrolls the inner list to the new rows; no full redraw, spinner, window
  resize or lost expanded rows. Button label is **Load more** (centered).

## 0.110.9 highlights (2026-12-17)

- **Fixed lower height for listings:** normal item results reserve 10 collapsed
  listing rows plus the Load 10 more row (and the icon + buyable-count slots),
  so the popup opens at its final height before prices arrive. 0–9 listings
  show their rows at the top with blank space below inside the LISTINGS card;
  empty results keep the same height; clicking Load 10 more scrolls extra rows
  inside the fixed list without resizing the window. Manual/bulk/currency and
  other popups stay auto-height.

## 0.110.8 highlights (2026-12-17)

- **Preview delivery fixed:** the IPC price-check handler declared `_event` but
  the preview callback used `event.sender`, so the early item/stats previews
  were never sent to the window (the error was swallowed). The window therefore
  waited for prices or the loading timeout. Renaming the handler parameter to
  `event` fixes delivery: a real normal-path check opened the window **286 ms**
  after `price-begin` with the item/stats preview and `readyByTimer: false`, no
  loading card; prices then filled in. Carries the magic-dagger base, bleeding
  implicit and local Crit Chance fix from 0.110.7.

## 0.110.7 highlights (2026-12-17)

- **Magic weapon base and implicit resolution:** a magic item whose copied
  text has no separate base line (`Wicked Obsidian Dagger of Menace`) resolves
  its base from GGG's item list before implicits and stat twins are classified.
  Obsidian Dagger's bleeding implicit becomes a base-implicit row (pins the
  exact base, no "read but not filterable"), and the weapon's 15% increased
  Critical Hit Chance uses the local weapon crit stat rather than the
  identical global twin. Live check: 10 listings, 360 total, no unmatched.
- **No first-press loading card:** hidden-window wake-up overlaps the copy,
  readiness is capped at 40 ms instead of waiting for a deferred animation
  frame, fit does not block showing, and the loading fallback is 1500 ms.

## 0.110.6 highlights (2026-12-17)

- **No "reading clipboard…" loading flash:** removed the 140 ms fallback that
  showed the full-height loading card before the item preview was ready. The
  price window now opens on the painted and fitted item + stats preview, with
  prices filling in after; the copy itself was already fast (95–191 ms in real
  logs). The loading label now says "reading the item" when copying has already
  happened.

## 0.110.5 highlights (2026-12-17)

- **Immediate item and stats; prices load after:** the price window opens on
  the parsed item as soon as the copy is read locally. The item card and its
  raw copied stats render at once with a loading row; the interactive stat
  filters replace them as soon as local mapping finishes, Search shows
  **Searching…**, and the Listings card shows **Fetching live listings…** until
  the trade site answers. No fixed wait for prices or the search budget blocks
  the window. Background chaos-rate exchange calls now use their own request
  lane, so they can no longer queue ahead of the next search.

## 0.110.4 highlights (2026-12-17)

- **Faster Price Check display:** the popup now opens on the painted parsed
  preview or first result instead of a fixed 150 ms readiness wait. The hidden
  price window is pre-warmed after startup warm-up, native ownership starts
  alongside the copy step, the first result resizes immediately, and unrelated
  state broadcasts no longer trigger full redraws. Smoke display time fell from
  164 ms to 56 ms on a reopen and from 301 ms to ~220 ms on first open; the real
  first check also avoids creating/loading the window on the hotkey.

## 0.110.3 highlights (2026-12-17)

- **One clean window edge:** removed the native window-region shaping (it drew
  a dark border around shaped windows on Windows). Opaque panels now use
  square outer edges (`border-radius: 0`) on the outer shell — Companion,
  Price Check, timer, Search, Services, Market, Regex Builder/Palette,
  Favourites — so there is no second corner, no backing halo and no dark
  border. Transparent windows (Compare, tasks, lens, live popup, incoming
  request) keep rounded shells. Appearance stays collapsed by default and the
  divider/customiser behaviour from 0.110.1/0.110.2 is unchanged.

## 0.110.2 highlights (2026-12-17)

- **Appearance collapsed by default:** Settings → Appearance is now one closed
  row showing the current theme ("15 premade matte themes · optional colour
  controls"). Clicking it opens the full 15-theme menu; the **Customise
  colours** part inside remains its own collapsible section. Selecting a theme
  keeps Appearance open, and reopening Settings starts collapsed again.

## 0.110.1 highlights (2026-12-17)

- **Brand divider on every theme:** removed the light-theme divider filter so
  the original blue→green Nyxih `div.png` rule appears unchanged in all 15
  themes (Companion topbar, Search, Services, Market, Compare, Note, Regex
  Builder, incoming popup).
- **Collapsible colour customiser:** Settings → Appearance keeps the four-role
  palette + intensity controls behind a **Customise colours** disclosure. It
  is collapsed by default when no role overrides are stored, opens
  automatically when saved overrides exist, and **Reset all** collapses it
  again; the summary updates with the number of custom roles. The 15-theme
  menu remains visible either way. See [THEMES.md](THEMES.md).
- **Window corners (superseded in 0.110.3):** opaque rounded windows were
  briefly shaped to their CSS shell with a native rounded region; 0.110.3
  removed that after it drew dark borders and switched opaque panels to square
  outer edges.

## 0.110.0 highlights (2026-12-17)

- **15 premade matte themes + matte role customisation:** Settings → Appearance
  replaces the old custom colour wheel with 15 themes — five light (Samaritan,
  Paper & Ink, Porcelain, Sage, Frost) and ten dark (Nyxih Blue default,
  Graphite, Noir, Warm Brass, Wraeclast, Amethyst, Ember, Forest, Copper, Wine).
  Samaritan is the white / charcoal / signal-red reference theme. Every window,
  popup and the overlay follows the theme live. Four roles — Titles & headings,
  Body text, Buttons, Highlights — each get a 16-colour premade matte palette
  plus an Intensity slider blending toward the theme default, with per-role
  Reset, Reset all and automatic readable button ink. Old custom → Nyxih Blue,
  old light/ivory → Samaritan; the arbitrary colour picker and `customColor`
  are gone. Semantic tokens and a light/dark PoE colour family (`--poe-*`) keep
  Campaign, Price Check, Trade Search, Services, Compare, Regex Builder, Notes,
  modals and game mod/tier colours readable on paper. Details:
  [THEMES.md](THEMES.md). Screenshots:
  [Samaritan](../Documentation/media/theme-samaritan.png) ·
  [Appearance](../Documentation/media/theme-settings.png) ·
  [15-theme gallery](../Documentation/media/theme-gallery.png).

## 0.109.0 highlights (2026-12-17)

- **Saved regex → Regex Builder round-trip:** saved Regex rows now have an
  **Open in Builder** action (plus an Edit-dialog button). The Builder recognises
  the saved string and loads category, base, rarity, thresholds, tier/revives,
  tablet/logbook options, flags, sockets, wanted/avoided modifiers and custom
  text; it infers PoE 1 vs PoE 2 from the regex. Editing shows an editing bar
  and **Update regex**, which rewrites the same file (renaming/moving when
  needed) instead of creating a copy; **Start new** resets. Unknown terms are
  preserved unchanged. All 37 presets and the reported *Waystones Maps · Juicy
  rare maps* example rebuild byte-for-byte. Details in
  [REGEX-BUILDER-ROUNDTRIP.md](REGEX-BUILDER-ROUNDTRIP.md); smoke check
  `regexEditOk`.

## 0.108.10 highlights (2026-12-17)

- **1.0 guide reward audit:** removed all 24 stale “league mechanic” rows from
  Acts 1–4 (0.5 Runes of Aldur values). Vastiri Outskirts no longer claims a
  level 5 Uncut Spirit Gem; Zarka now carries the level 5 skill gem + 200 gold,
  and the guide describes 1.0 Conquerors of Wraeclast in Clearfell, the
  Mausoleum, Vastiri Outskirts, Ziggurat Encampment and Kingsmarch. Also
  corrected Zarka’s branch turn-ins, Kabala’s skill gem, Rattlecage, Deshar’s
  Final Letter, Isle of Kin (Blind Beast = Blank Greater Rune; Beast Pen =
  level 4 support + level 12 skill gem), Harano, Navali’s Rest, Shrouded Falls,
  Egg Cave and Clawcrunch. `dataVersion` is `1.0-guide-nyxih-7`; details in
  [POE2-GUIDE-AUDIT-2026-12-17.md](POE2-GUIDE-AUDIT-2026-12-17.md).
- **Alt+S PoE 2 weapon OCR:** advanced-tooltip class headers, base→class
  fallback, Lightning Damage, Critical Hit Chance and split property lines are
  parsed, so rare weapons price under the right trade category with correct
  Total/Phys/Ele DPS and Crit. Chance. A bottom-roll OCR pass recovers the
  Critical Damage Bonus line and merges it without duplicates. Verified on the
  reported *Soul Razor*: 81.93 Total DPS, 69.6 Phys. DPS, 12.33 Ele. DPS,
  1.45 APS, 5.00% Crit., +10(10–11)% Critical Damage Bonus.

## 0.108.9 highlights (2026-12-17)

- **Leveling tips are general advice again:** the 1.0.0c patch-notes/endgame
  group was removed from the PoE2 leveling card, and the new PoE1 bullets were
  rewritten as evergreen tips (no “3.30 vendor/currency changes” framing). The
  card is back to general reminders; version changes, hotfixes and item
  rebalances live in release notes, area-guide boss tips, docs and CHANGELOG.
  PoE2: 6 groups; PoE1: 7 groups.
- **Manual “Search any item” focus fixed:** typing in the fallback mini Price
  Check lost focus/caret after the first letter because every state broadcast
  (game focus/presence/campaign updates) redrew the popup and replaced the
  input. `onState` now keeps the DOM while an input/textarea/select is focused,
  and the result repaint/refit no longer steals focus. Search input focus is
  asserted in smoke (`manualInputFocusOk`).
- **Alt+S screen OCR works in PoE2:** OCR rebuilt item text with the PoE1
  catalog even while PoE2 was running, so a readable PoE2 tooltip could not
  resolve its base and fell back to the empty manual search. The active game is
  now passed through (`readSnipItemText(game)` → `readImageItemTexts(..., {
  game })` → the matching trade-items catalog), and the fallback shows the OCR
  error instead of opening silently. Verified on the saved user snippet:
  PoE2 now parses `Dragon Scratch / Engraved Knife` as a Rare item, while the
  old PoE1-catalog path reproduces the exact “No item tooltip found” failure.

Screenshots: [PoE2 general leveling tips](../Documentation/media/guide-tips-poe2.png) ·
[PoE1 general leveling tips (7 groups)](../Documentation/media/guide-tips-poe1.png).

## 0.108.8 highlights (2026-12-17)

- **1.0.0c endgame guide and maps:** the 10 new endgame maps (Cabaret, Cloister,
  Colony, Domicile, Ghetto, Mausoleum, Mezzanine, Plaza, Septic, Wharf; all with
  Endgame Act 5 bosses), Estate/Farmlands/Prison hideouts, Conquerors gold/
  troop/supply changes, Sanguar renames and Blood Marked 30% are documented in
  the area guide, research docs and release notes. **Runeforging** is described
  as it actually is: 1.0.0c's notes do not list the promised outcomes for
  reworked/new uniques. (This material was briefly a 7th leveling-tips group in
  0.108.8; 0.108.9 moved it out of the tips card again.) The area index is
  rebuilt from 1.0.0c (`world_areas`): 18 map names changed (10 new maps +
  renames such as Kingdom's Edge→Deserted and Academy→Epitaph); counts stay
  557 classified / 199 maps; map detection adds the new names. See
  [POE2-1.0.0c-RESEARCH.md](POE2-1.0.0c-RESEARCH.md).
- **PoE1 leveling tips:** expanded from 4 to **7 groups** for parity with PoE2
  — *Weapons, flasks & links*, *Crafting, vendors & loot* and *Act rewards to
  grab* added. Audited against PoE **3.30.0f** + hotfix: safe-zone XP formula
  (`floor(3 + level/16)` levels of difference), Blood Aqueduct Act 9 area level
  61 / full XP to 68, socket caps 4/5/6 at ilvl 25/35/50, Kitava −30% includes
  chaos, Izaro mechanics/Darkshrines, exactly 20 respec points, and 3.30's
  Wisdom 15 gold / Transmutation for Augmentation / 1-Scouring all-white bench
  sockets / Item Tiers 2–5 from Act 6 / Act 7 Wildwood / Act 9 Mirage.
- **Unique layouts and 1.0.0c item text:** 10 of 11 missing expected uniques now
  have local layouts; **Pale Sovereign's Demand** stays runtime-only because
  its printed lines are random Lesser/Moderate/Greater Affinity grants.
  Atsak's Sight (Pre 0.1.1 + Current + Runemastered) and Igniferis now carry
  “Ambushing Hits inflict Poison” / “Recover 4 Life for every 0.5 Life Recovery
  per second from Regeneration”; stale Thunderstep (1.0 rework: Studded Boots +
  legacy Steeltoe Boots), Agnar, Solerai's Radiance and Grip of Kulemak layouts
  were repaired. The general modifier table and trade mapping now carry Atsak,
  Igniferis and the new Blood Marked 30% leech
  (`explicit.stat_2352969338`), via `mod-overrides-1.0c.json`. DB: 12,989
  modifiers, 4,218 unique mod rows, 499/528 names with local layouts, 67/67
  expected uniques (66 local), 38,279 trade mappings. See
  [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md).

Screenshots: [PoE2 general leveling tips](../Documentation/media/guide-tips-poe2.png) ·
[PoE1 general leveling tips (7 groups)](../Documentation/media/guide-tips-poe1.png).

## 0.108.7 highlights (2026-12-17)

- **GGG budget warning fixed:** it now appears only when the **search** budget
  is full or searches are paused. GGG’s Account limits (`search 3/5 s`,
  `exchange 3/5 s`, `fetch 6/4 s`) made the old “one request or fewer across
  search/fetch/exchange” rule fire after two searches — or after the first
  search when two chaos-rate exchange calls ran — so normal use looked like a
  permanent warning. The “almost full” state is gone; background fetch/exchange
  lookups cannot trigger it. See
  [PRICE-CHECK-REFUSALS.md](PRICE-CHECK-REFUSALS.md#quiet-budget-warning-01072-refined-01087).
- **Exact base no longer auto-pins traps/shared grants:** all 22 Trap bases
  grant `Grants Skill: Shrapnel Trap`, so Basket Trap now searches the **Trap**
  category by default — Medallion Trap and other bases with the same skill are
  included — and `Exact base only` is an explicit opt-in. The same shared-grant
  rule covers shields (Raise Shield/Parry), spears (Spear Throw), Parry weapons
  and charm-slot belts. Base-specific grants (Wands/Staves/Sceptres/Amulets,
  Parrying Dagger, two-hand Parry swords), Vaal/experimental bases, endgame
  classes and white/blue jewellery keep their pins. See
  [BASE-AUTO-PIN.md](BASE-AUTO-PIN.md).
- **Icons follow GGG’s image path:** cached icons now record the source image
  path from GGG’s item data; when GGG replaces an item’s art (the 1.0.0c
  Sanguar currencies) the cached PNG is treated as stale and refreshed, while
  unchanged icons stay cached/offline. Legacy entries without an image path
  refresh once. See [ICON-CACHE.md](ICON-CACHE.md).

Screenshots: [Basket Trap with Exact base unticked + other trap bases](../Documentation/media/price-trap-base.png) ·
[full/paused budget warning](../Documentation/media/price-budget-warning.png) ·
[Sanguar bulk card with refreshed icons](../Documentation/media/price-bulk-sanguar-resin.png).

## 0.108.6 highlights (2026-12-17)

- **PoE2 1.0.0c refresh + Sanguar renames:** the Conquerors of Wraeclast
  Reforging currencies are now **Sanguar Resin** (was Crimson Copper),
  **Sanguar Thread** (was Crimson Leather) and **Sanguar Oil** (was Crimson
  Silver); Crimson Iron is unchanged. Game data was re-exported from the
  installed **1.0.0c** client (Steam build 27434897) with the 17 Dec trade
  cache: 5,921 base rows, 18,698 mods, 30,151 stats, 517 unique identities,
  124 classes. DB rebuilt: 5,062 bases, 12,988 modifiers, 2,476 gems, 830
  unique rows / 528 names, 38,278 trade mappings, 9,447 trade-stat rows,
  67/67 expected uniques.
- **Names end to end:** DB bases/trade items/static cache, bulk family
  fallback, wiki details, smoke fixtures/captures, tests, audit and current
  docs all use Sanguar names. Internal IDs stay `crimson-copper/leather/silver`
  (GGG static IDs and poe.ninja's current labels are unchanged); the app maps
  them to the new display names and refreshes a stale static cache immediately.
  See [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md).

Screenshots: [Sanguar Resin bulk card](../Documentation/media/price-bulk-sanguar-resin.png) ·
[Sanguar Thread bulk card](../Documentation/media/price-bulk-sanguar-thread.png) ·
[Sanguar Thread wiki details](../Documentation/media/price-bulk-sanguar-resin-info.png).

## 0.108.5 highlights (2026-12-17)

- **Price Check clarity:** the GGG request-budget warning is now one small
  centered alarm line **under the Search button** (no progress bar, no box,
  no numbers; 0.108.7 removed the near trigger so it only shows when the
  search budget is full/paused). Extra skill-level rows default their
  **minimum** to the printed level, leave **max empty**, and are fully
  editable; user edits are honoured through widening/fallbacks. Weapon
  DPS/Atk Speed/Crit defaults start ~7% below the printed roll
  (`117.9→110`, `1.8→1.7`, `10→9.3`); defences get the rare 5% margin on
  normal uniques too. Corrupted uniques keep exact minimums and get smart
  caps from the printed band (`+92(100)` → `92–100`; overrolls up to the 122%
  Vaal ceiling, e.g. `+119(100)` → `119–122`). `ilvl`/`sockets`/`Links`
  checkboxes are back; granted skills are a small muted info line; bulk
  `Value ≈ [coin]` is larger; the first Price Check open is centered on the
  active display (remembered once moved).
- **Trade Search & Market Info:** the right-hand price/seller/listed/actions
  panel has a little more vertical air, granted-skill rows are quieter, and
  exchange pair ratios are shown from:to (`1 Divine = 250 Exalted` → `1:250`,
  `1 Exalted = 0.0333 Divine` → `30:1`).
- **Regex palette:** can be narrowed to **140px**; below 280px the category
  rail stacks above the regex list instead of squeezing both panes.
- **Services privacy:** region is no longer collected, sent, filtered or
  displayed anywhere in Services (legacy backend values are stripped); the
  **Your identity** card drops the Account, Character and Contact rows,
  keeping the name/level/class line, linked chip, Source and controls.

Screenshots: [budget text under Search](../Documentation/media/price-budget-warning.png) ·
[smart Vaal caps + editable rows](../Documentation/media/price-corrupted-unique.png) ·
[narrow Regex palette, stacked rail](../Documentation/media/regex-palette-narrow.png) ·
[trimmed identity card, region-free](../Documentation/media/services-identity.png).

## 0.108.4 highlights (2026-12-17)

*(Historical: 0.108.5 supersedes the +level read-only fields, budget strip,
market ratio and region handling described below.)*

- **Themes & rail community links:** six dark themes — blue, brass, wraeclast,
  amethyst, graphite, custom colour — applied live to every window (Companion,
  Trade Search, Services, Compare, Note, Regex builder/palette, timer, tasks,
  Market, popups); ivory/light retired. Discord + official Ko-fi cup moved to
  the **rail footer** below Settings; topbar is close-only with a neutral hover
  (no red). Services contact is IGN-only; legacy empty `contactDiscord` is
  still accepted by the backend.
- **Trade Search:** AND / NOT / IF / COUNT / WEIGHTED SUM stat groups (plus
  PoE1 Crucible and Mercenary domains), stat picker and weighted values; Price
  Check **Open in Trade** imports the query into the visible editor; GGG-style
  card redesign (art left, tooltip middle, trade panel right; hover
  tier/range/name; rarity gradients; small caps; natural art sizing; long
  currency wrapping); option stats use full `|N` ids.
- **Regex:** categories with a hidden manifest, Companion category manager
  (add/rename/two-click delete; regexes move to Uncategorized), Builder
  "Save to category", two-pane mini palette with remembered category and
  independent scrolling, and theme-aware custom dropdown menus (Companion
  category, Builder category, PoE1 socket-links) with keyboard/scroll/viewport
  handling.
- **Price Check:** PoE2 same-stat explicit mods combine into one summed
  pseudo-style row/query filter (e.g. 67% + hybrid 18% inc phys = 85%); unique
  row keys prevent duplicate-stat input bleed; rare/magic/map/weapon defaults
  now tick only useful Tier 1–2 explicit affixes, all non-explicit families
  and the always-on pseudo totals; lower tiers stay unticked but editable;
  mana/stun/attributes/low accuracy/local-defence exclusions remain;
  rare jewellery stops pinning exact base by default; option-stat layouts
  (Prism of Belief) are not collapsed; advanced headers without an Item Level
  line keep their mods; rate-limited preview toggles no longer clear defaults.
- **Guide + PoE2 data:** 24 Weapon Set point ledger with Act 2 sources, Weapon
  Set mechanics, Finn/Vagrant's Brew + charm, Candlemass, Sacrificial Heart and
  Venom Crypts corrections, Ancient Vows, Kaom's/Rakiata's stats, Embrace the
  Night and Lumerius notes; DB rebuilt from 1.0.0b (build 27404403) + 16 Dec
  trade cache, removing 29 INCOMPLETE placeholders and 177 PoE1 Cluster mods,
  fixing 38 inverted ranges, with stronger audits. Open gaps:
  [POE2-DATA-AUDIT-2026-12-16.md](POE2-DATA-AUDIT-2026-12-16.md).
- **Services backend private:** Worker/D1 source, migrations, deployment
  runbook and online smoke moved to the private `Kyro-Sohlen/nyxih-services`
  repo; public client/contract unchanged. Old public commits still contain the
  pre-split backend. See [SERVICES-ARCHITECTURE.md](SERVICES-ARCHITECTURE.md).

Screenshots: [rail footer + GGG account + close topbar](../Documentation/media/companion-topbar.png) ·
[GGG account view](../Documentation/media/companion-account.png) ·
[Amethyst theme](../Documentation/media/theme-amethyst.png) ·
[15-theme gallery](../Documentation/media/theme-gallery.png) ·
[Compare theme](../Documentation/media/compare-amethyst.png) ·
[Trade Search cards](../Documentation/media/search-card.png) ·
[card layout mix / long currency names](../Documentation/media/search-card-mix.png) ·
[Regex categories](../Documentation/media/regex-categories.png) ·
[hybrid Price Check defaults](../Documentation/media/price-hybrid.png).

---

## 1. The two product surfaces

### Campaign companion

- Reads the game's `Client.txt` on **Refresh** / the refresh hotkey, never game memory or game files.
- **Running-game detection:** the active game comes from the running client's
  install path/command line, window title and Client.txt markers (`[SCENE] Set
  Source` / PoE2 area IDs vs `You have entered` / PoE1 area IDs). Shared
  executable names are never guessed as PoE1. Settings offers **Automatic**
  (follow the running game) and manual **Path of Exile 1 / 2**; a manual choice
  persists and is never overwritten across restarts. New profiles with only a
  PoE2 log start on PoE2. See [GAME-DETECTION.md](GAME-DETECTION.md).
- **Startup:** the lens, Helper and hotkeys appear without waiting for the
  update check; updates still check and install automatically in the
  background. Windows launched with the cursor on a secondary monitor are
  placed relative to that monitor instead of off-screen.
- Shows the current **area**, **act**, **town/hideout/map** state, and the next area.
- **PoE1:** campaign objectives, quest guidance, per-character progress.
- **PoE2:** all six 1.0 acts and 106 zones have guide steps (Acts 1–3 previous
  content + verified Act 4–6 corrections incl. The Ziggurat Refuge epilogue).
- Town areas show a generic vendors/stash/waypoint message instead of quest guidance.
- Area guide is **informational, not a completion tracker**.
- **Nyxih Helper** is the pinned guide window. It shows only when the current
  area has info (campaign guide steps, hideout *Home sweet home*, town note);
  maps, unknown areas and areas without info show no Helper panel. It is
  independent of the Stopwatch and never hides because a timer is running.
- **Helper toggle (0.107.0):** the standalone round **i** button under the lens
  was removed — it cluttered the lens and duplicated the Companion switch.
  Toggle Helper from the Companion **Nyxih Helper** switch or the **Toggle
  Helper / area guide** hotkey (`Ctrl+Shift+G` default). The Helper is hidden
  when off.
- The **N** lens follows the cursor while dragged (the game-aware mouse hook
  keeps the drag; the DOM fallback only takes over if the hook missed the
  press) and is not pushed away by the Helper overlap check mid-drag.
- **N lens after alt-tab (0.103.6):** the first click after tabbing back into
  the game now opens the menu immediately. When the 800 ms focus watcher still
  reports `focused: false`, the press is verified with the real window under
  the cursor (`WindowFromPoint`): only a click that actually lands on the lens
  toggles, so a covered lens still cannot be clicked through Chrome. Drags and
  fast releases during the check finish cleanly, and the DOM fallback's clicks
  are de-duplicated. See [LENS-ALT-TAB.md](LENS-ALT-TAB.md).
- **Stopwatch** is a separate Companion page. **Create** a timer (name +
  category); it appears directly below the Create block as a persistent card
  with Play/Pause, Stop, a **Show in panel** switch and remove. Multiple timers
  are supported and every change is autosaved. **Stop** autosaves the run to
  Saved timers and resets the card to `00:00:00`; removing a timer with elapsed
  time saves the run first. Saved runs are unlimited. Only one timer is shown in
  the overlay Stopwatch panel at a time; its × hides the panel and turns the
  switch off. There is no map auto-start — map entry is not reliably detectable
  from Client.txt in both games, so timers are manual.
- **Timer hotkeys (0.107.0):** **Start instant timer** (`Alt+T` default) — or
  the **Instant** button on the Stopwatch page — creates and starts a timer in
  the current/default category and shows it in the overlay panel immediately.
  **Open in-progress timers** (`Ctrl+Shift+T` default) opens Companion on the
  Stopwatch page with every existing timer, including the paused ones, so they
  can be resumed or shown in the panel. The startup check snapshots and restores
  the user's timers/guide state, so verification never loses or pauses an
  existing timer.
- **Area recognition:** the `Generating` area ID is paired with the entry line
  and looked up in `data/area-index/<game>.json`, resolving campaign/map/hideout
  name collisions without level or name-suffix heuristics.

### Trade Search

- Full Path of Exile 1 & 2 market search in its own window, opened from the
  tray or **Open in Trade** / a price-check query.
- **Stat groups (0.108.4):** build **AND / NOT / IF / COUNT / WEIGHTED SUM**
  groups (plus PoE1 Crucible and Mercenary domain groups), add/remove groups
  and stats, set COUNT/IF thresholds or per-stat weights, and save/load them
  with a search. Weighted searches sort by `statgroup.0`; legacy flat stats
  still load as one AND group. Option stats use the full `|N` stat id.
- **Imported Price Check query (0.108.4):** **Open in Trade** fills the visible
  Trade Search editor — top filters, selected stats, AND/NOT/IF/COUNT/WEIGHTED
  groups and weights, option ids, status and labels — instead of running an
  invisible query behind an empty sidebar.
- Path of Exile-style listing cards: natural-size item art with rune sockets,
  title/base, properties, item level/requirements, tiered mods with hover
  ranges and names, granted skills, buyout, price/fee/seller/listed age, and
  travel / whisper / ignore actions.
- **GGG-style card redesign (0.108.4):** icon/frame left, item tooltip middle
  (tier column, hover range column, hover mod-name column), trade panel right;
  per-class art sizing, rarity gradients, small-caps typography, clean wrapping
  for long currency names, compact responsive breakpoints and the active theme.
  0.108.5 adds a little more vertical air to the right-side panel and makes
  granted-skill rows quieter.
- Instant Buyout default, saved searches with folders, stat filters and a saved
  two-state **Layout** button (stat filters on the right or below the side filters),
  server-side sorting,
  hide filters, open on site and load more. **Working feedback:** Search,
  Price Check imports, server sorting, Load more and initial filter loading
  show a spinner with elapsed time on the button, Listings chip, activity
  strip and results loading card; failures show a dismissible red strip and
  restore the previous results.
- **Live Search** for both games: press **Live** to watch the current search.
  New listings arrive with a NEW badge pinned at the top, and a compact overlay
  popup appears at the top of the primary screen (default
  ~69% across, 8 px down, draggable and remembered). It keeps the latest
  **200** hits for the watch and shows the newest **3** compactly (420 px wide,
  80–152 px tall), each **item name — price — Open in trade**. Click the compact
  panel or its chevron to expand into a scrollable list of every stored hit (up
  to 10 visible, 440 px max) with **Back to top** and **Show less**; new hits
  arriving while scrolled are inserted above without moving the row being read
  (0.103.7). Text, icons and buttons were enlarged. The header has sound on/off,
  **Trade**, expand/collapse, Stop and Hide; the Trade Search live bar has
  **Sound** and **Pop-up** toggles (both remembered). Hiding the popup keeps live running;
  closing Trade Search leaves live and the popup alive. **Open in trade** opens
  Trade Search on that listing and highlights it. The live bar shows connection
  state, league and new-hit count with Stop / Retry live / Log in. See
  [LIVE-SEARCH-POPUP.md](LIVE-SEARCH-POPUP.md).
  PoE2 uses the new `pathofexile2.com` site session (one-time Login); PoE1 uses
  the existing pathofexile.com session. One live search runs at a time (hard cap
  of two), auth/rate-limit failures stop instead of looping, and starting a new
  search or stopping closes the socket.
- The maximize button toggles between the remembered windowed size and a large
  view without losing the windowed bounds.

### Price checker

Triggered by **Alt+Q** (default), or by the price-check button. It sends the game's own copy shortcut once, reads the clipboard, parses the item text, and searches the official trade API.

- **PoE1 and PoE2** are separate profiles, leagues and databases.
- **Temporary GGG refusals (0.107.1):** GGG's trade edge sometimes answers with
  a plain openresty **405** (or 403) when an IP/account has spent its trade
  budget across the app, trade site and in-game trade. That is now treated as a
  temporary refusal, not a retryable failure: all trade policies pause for
  180 s, the unique fallback ladder stops immediately, a superseded or closed
  check stops at its next progress point, and the popup shows the parsed item
  with **GGG is temporarily refusing trade requests. Wait a few minutes and try
  again.** instead of a spinner. Search pacing also keeps a conservative
  **5/10 s, 15/60 s, 30/300 s, 600/6 h** safety window on top of GGG's headers
  (the account rule still applies). See
  [PRICE-CHECK-REFUSALS.md](PRICE-CHECK-REFUSALS.md).
- **Quiet request-budget warning (0.107.2; refined 0.108.7):** Price Check stays
  clean while searches can run. Only when the **search** budget is full or
  searches are paused does one small centered alarm line appear under the
  Search button — no progress bar, no box and **no numeric values** (no
  percentages, counts or seconds). The old “one request or fewer” state was
  removed in 0.108.7, so background fetch/exchange calls never trigger it. The
  state is computed from the search policy's adopted `Ip`/`Account` limits, the
  local safety window and refusals, and polls locally only while the popup is
  visible. See
  [PRICE-CHECK-REFUSALS.md](PRICE-CHECK-REFUSALS.md#quiet-budget-warning-01072).
- Automatically picks the current challenge league; remembers a league per game.
- Parses rare/magic/normal/unique items, maps, gems, currency, fragments, runes, soul cores, essences, omens and similar tradeable items.
- Auto-selects useful stat filters, respects tiers and roll ranges, and lets every row be toggled or edited.
- **Hybrid stats + user-requested default ticks (0.108.4; 1.0.1260):** PoE2 explicit mods that resolve
  to the same stat id are summed into one pseudo-style row and one summed trade
  filter (pure + hybrid increased Physical Damage = 85%, searched as one
  filter the trade site sums itself); hybrid accuracy stays separate. Each
  row has a unique key so duplicate stat ids cannot overwrite each other's
  input. Default ticks start from Exiled Exchange 2’s pseudo/exact behavior
  (pseudo totals and option/property rows), plus the user-requested override:
  valuable explicit rolls at **Tier 5 or better (T5–T0)** tick for critical
  chance, critical multiplier/bonus, increased elemental/all damage,
  damage-over-time families, attack speed including gloves, added damage any
  type including gloves, mana regeneration/on-kill/recoup, rarity,
  life/resistances, energy shield/defences and Spirit. Lower-tier explicit
  rolls stay visible and editable but unticked. Exact +skill/+spell levels and
  all flask modifiers tick as described below. The PoE2 exact preset also
  keeps its normal Tier 1–2/map rules.
  The only visibility difference: raw added Fire/Cold/Lightning damage rows
  are never consumed by the DPS summary, so all elemental damage types remain
  visible and selectable individually; they follow the T5–T0 cutoff rather
  than being force-ticked. Physical added damage, weapon speed/crit and other
  EE2-consumed non-elemental stats stay hidden by their properties. Secondary
  per-element resistance pseudos stay hidden to avoid duplicates. A lone 67%
  inc-phys roll stays a normal
  explicit row; PoE1 uses its real total-inc-phys pseudo. Rate-limited preview
  toggles preserve the other defaults. Rare jewellery no longer pins exact
  base unless requested; option-stat layouts such as Prism of Belief are not
  collapsed to one option; advanced headers without an Item Level line keep
  their mods.
- **Pseudo total Elemental Resistance** is checked by default for any elemental
  resistance roll (including a single implicit); chaos stays separate.
- **Exact base only** checkbox and a grey, clickable base implicit row pin or
  unpin the base together with the selected mods. Since 0.108.7 a base-granted
  skill (or Charm Slot) shared by most of the class no longer pins the base:
  all Trap bases grant Shrapnel Trap, so Basket Trap searches the Trap
  category by default; the same applies to shields, spears, Parry weapons and
  rare belts. Base-specific grants (Wands/Staves/Sceptres/Amulets, Parrying
  Dagger, two-hand Parry swords), Vaal/experimental bases and endgame classes
  still pin. See [BASE-AUTO-PIN.md](BASE-AUTO-PIN.md).
- **Exact +level rolls:** any modifier that grants `+# to Level of …`, socketed
  gem levels, granted/triggered/support skill levels defaults its **min** to the
  exact printed value (`+3` starts at 3, never lowered automatically), leaves
  **max empty**, and keeps both fields editable. Rows are always ticked by
  default; user min/max edits win and survive widening/unique fallbacks
  ([details](level-roll-exactness.md)).
- **Exact Tier 1 minimums and unique high rolls:** every T1/T0 explicit roll
  (not pseudo/rune) uses its exact printed number as the default constraint,
  regardless of where it sits in its band. For PoE2 uniques, a roll within 10%
  of the best end of its band also auto-ticks at the exact number. Direction
  uses EE2 `better` on canonical signed rolls: PositiveRoll near maximum
  constrains **min**; NegativeRoll near minimum constrains **max**; inverted
  stats flip the sign and threshold side. Other tiers/stats keep the normal
  ranges, user edits win, and the exact default survives widen passes.
  - **Smarter defaults and corrupted uniques (0.108.5):**
  - Weapon summary stats get headroom: Total/Phys/Ele DPS `round(roll×0.93)`
    (`117.9→110`, `223.04→207`), Atk Speed and Crit Chance
    `round(roll×0.93×10)/10` (`1.8→1.7`, `10→9.3`); max stays blank. Normal
    uniques use the same property margins (defences 5%, clamp to inferred band
    floor, never above the roll).
  - Corrupted unique rows keep exact minimums and get smart caps from the
    original printed band: roll ≤ normal max → `max = normal max`; roll >
    normal max → `max = max(roll, ceil(normal max×1.22))`; no finite band → no
    auto max. Sign-safe; user edits win; caps survive widening/fallbacks (see
    [CORRUPTED-UNIQUE-ROLLS.md](CORRUPTED-UNIQUE-ROLLS.md)).
  - `ilvl`, `sockets` and `Links` carry proper small checkboxes again; the
    granted skill is a small muted info line (base-specific grants still pin
    Exact base; class-wide grants search the category); bulk `Value ≈ [coin]`
    is larger; the first Price Check open
    centers on the active display, then remembers position after a move.
- **One-click Search + faster first price (0.103.5):** editing a min/max value
  no longer replaces the Search button under the mouse — the first click runs
  the search. Filter toggles (sockets, ilvl, exact base, links,
  corrupted, non-corrupted, stats/base mode) mark the search dirty and wait for
  one Search click instead of silently firing requests. The popup fetches the
  first **10** listings in one request (Load 10 more on demand), reuses listing
  payloads across changed filters, does not wait up to 900 ms for bulk-exchange
  rates, and overlaps icons/card extras/ordering. See
  [PRICE-CHECK-PERFORMANCE.md](PRICE-CHECK-PERFORMANCE.md).
- **Bulk item values and families (0.103.8, both games 0.103.9):** all 19 PoE1
  and all 15 PoE2 poe.ninja exchange families (Currency, Fragments, Astrolabe,
  Forgemarks & Bloodmarks, SoulCores, Runes, Essences, Omens/Ritual, Idols,
  Abyss, Expedition, Delirium, Breach, Verisium, Thread, Tattoo, Runegraft,
  Allflame Ember, etc.) use poe.ninja's family average as the primary value,
  with volume, 7-day change, a **7-day trend sparkline**, and the rest of the
  **same family** listed underneath. The siblings come from the same one
  overview response — no extra request per sibling; small families show all
  others, large families show the **16 nearest** (with `nearest 16 of N` in the
  header). PoE2 is shown in **Exalted** below 1 divine and **Divine** above it,
  with volume in the chosen unit; PoE1 uses chaos/divine. If poe.ninja has no
  line, Nyxih falls back to the **median** of GGG's exchange offers (one-offer
  books flagged sparse/indicative). Bulk checks **never render website listings
  or individual offers**; `Value ≈` marks the poe.ninja average. Gem-class
  items (uncut/lineage support gems) keep the gem price path. See
  [BULK-PRICING.md](BULK-PRICING.md).
- **Bulk item details (0.104.0):** every family row (and the checked bulk item
  itself) has a hover summary and a click-to-expand details panel with **what it
  is**, its effect, how to use it, **known drop locations**, drop level /
  restricted flag, and mechanics, with a source link to the PoE Wiki / PoE 2
  Wiki. Details are fetched on demand in one batched wiki request per family
  (after the price card renders, so pricing never waits), cached for 7 days, and
  shown with attribution; no wiki text is bundled. Items with no wiki page get
  a search link, and wiki failures never block the price card. See
  [BULK-ITEM-INFO.md](BULK-ITEM-INFO.md).
- **PoE2 Enhancement allocations (0.104.1):** `{ Enhancement }` modifiers
  ("Allocates Delayed Danger", "Allocates Killer Instinct", …) are classified in
  the Enchant trade family and stay filterable instead of landing under "Read
  but not filterable". Normal bases with Enhancements tick those allocations by
  default; normal/magic jewellery and base-specific enhancement bases pin
  their exact base (rare jewellery and rare belts search the category); negative rolls such
  as `-1 Prefix Modifier allowed` keep their sign; when a two-allocation pair
  has no listings the check falls back to one allocation and shows an
  **allocation relaxed** chip. See [ENHANCEMENT-FILTERS.md](ENHANCEMENT-FILTERS.md).
- **Slim Discord + Ko-fi buttons (0.108.3):**
  - **Companion topbar:** 34px icon-only buttons — Discord mark, then the
    official Ko-fi cup symbol (white tile filling the button) — with a divider
    and wider gap before the close X so misclicks are unlikely. Tooltips/aria
    “Join the Nyxih Discord” / “Tip Nyxih on Ko-fi”.
  - **Settings → About:** official dark **“Support me on Ko-fi”** banner button,
    plus **Join the Discord** and **Repository** text links and the “free and
    GPL-3.0-only; tips optional, unlock nothing” note.
  - **Services:** deliberately no Ko-fi and no sidebar block — only one quiet
    “Need help or feedback? Join the Nyxih Discord” text link in the Services
    menu footer. Services stays a listing utility, not a support funnel.
  - **Tray:** Join the Nyxih Discord / Tip Nyxih on Ko-fi.
  - No links in the New request/live-search popups, Helper, timer, Price Check,
    Trade Search, Notes, Regex, Market, Compare, lens, request/identity modals
    or startup; click-only https URLs, no auto-open.
- **Discord + Tip buttons (0.108.2; layout refined in 0.108.3):**
  - Icon-only **Discord** and **Tip (Ko-fi)** buttons in the Companion topbar
    next to the close control; tooltips “Join the Nyxih Discord” / “Tip Nyxih on
    Ko-fi”; no visible text, no auto-open, no nagging.
  - Full links in **Settings → About** (Join the Discord, Tip Nyxih on Ko-fi,
    Repository) with “Nyxih is free and GPL-3.0-only. Tips are optional and unlock
    nothing.”
  - Both links in the **Services** menu footer and the Services window sidebar
    (Community & support, below Stay safe), kept separate from requests/prices.
  - **Tray** entries: Join the Nyxih Discord, Tip Nyxih on Ko-fi.
  - Deliberately absent from the New request popup, live-search popup, Helper,
    timer, price popup, request/identity modals and startup. External links use
    the existing https-only open path; URLs:
    `https://discord.gg/CnsBF6vJnN` and `https://ko-fi.com/nyxih`.
- **Services identity from Client.txt (0.108.1):**
  - **Character + Level are required and read-only**, auto-read from the
    Client.txt/campaign profile; **Display name is optional** (blank defaults
    to the character; clearing it resets to the character). Auto-refresh +
    **Refresh from Client.txt**, inline missing-field gating, character-change
    auto-sync (custom display names preserved) and the Contact IGN rename.
    (The region hint added here was removed again in 0.108.5 for privacy.)
  - Backend 0.1.2 requires `poeCharacter` on `POST /auth/link` and allows a
    blank display name; 0.108.0 clients that send a character still work.
  - Window, menu, focus and hotkey behaviour is **unchanged from 0.108.0**;
    the non-activating-window experiment is not part of this release.
  - Backend architecture and the private-repo split:
    [SERVICES-ARCHITECTURE.md](SERVICES-ARCHITECTURE.md).
- **Services is online (0.108.0):**
  - Backend live at **https://services.nyxih.com**
    (fallback `nyxih-services.kyro-sohlen.workers.dev`); backend source and
    deployment ops are private (`Kyro-Sohlen/nyxih-services`); services 0.1.1 with
    seller pause/resume, code-free initial whispers and reply-code parsing.
  - Live main-process bridge: encrypted service token (Electron safeStorage),
    link/update/unlink/delete identity, presence heartbeat + auto-AFK + manual
    modes + party/open-spot sync, board, listing create/pause/resume/bump/
    delete/spots, request prepare/send/actions/reviews/reports, incoming popup
    via Client.txt whisper matching + 5 s poll, one game action per user click
    with clipboard fallback and no retries. Token never reaches a renderer.
  - Services window/menu/popup fully live: browse unlinked, link identity in
    window, live board/posting/requests/My listings/reviews/reports, offline/
    retry/loading states; all sample data, preview labels and demo buttons
    removed. Incoming requests open the standalone bottom-centre popup even
    with Services closed.
  - Online two-identity check (link, presence, listing, board, pause/resume,
    request → accept → invite → done → complete, review, report, cleanup)
    lives in the private backend repo.
  - Details: [SERVICES-ONLINE.md](SERVICES-ONLINE.md),
    [SERVICES-ARCHITECTURE.md](SERVICES-ARCHITECTURE.md),
    [SERVICES-UI.md](SERVICES-UI.md).
- **Quiet GGG request-budget warning (0.107.2; refined 0.108.7):**
  - No permanent bar and no numeric values. A small centered alarm line under
    Search appears only when the **search** budget is full or searches are
    paused; since 0.108.7 there is no “almost full” state and background
    fetch/exchange activity never triggers it.
  - Full/paused: red text `Budget full — wait a moment before new requests.`
    It clears as the sliding search window drains or a refusal pause ends.
  - Top-level state is computed from the **search** policy (GGG's adopted
    `Ip`/`Account` limits, the local safety window and any 405/429 pause);
    fetch/exchange remain diagnostics in `policies`; the renderer polls locally
    while visible and never sends a request for the bar.
- **Price Check survives GGG temporary refusals (0.107.1):**
  - GGG's trade edge can return a plain **405** (or 403) when the IP/account
    trade budget is spent. It is now a clear temporary refusal with a 180 s
    local pause across all trade policies; the unique fallback ladder stops
    instead of retrying, and the popup shows the parsed item + **Not priced**
    message rather than hanging on a spinner.
  - A newer check or closing the popup supersedes an older one at its next
    progress point, so overlapping Alt+Q presses can no longer keep spending
    requests in the background.
  - Added a conservative search safety window (5/10 s, 15/60 s, 30/300 s,
    600/6 h) on top of GGG's headers, with the account limit still applied.
  - See [PRICE-CHECK-REFUSALS.md](PRICE-CHECK-REFUSALS.md).
- **Cleaner lens + Helper/Stopwatch hotkeys (0.107.0):**
  - Removed the standalone round **i** guide toggle under the lens. Helper is
    toggled from the Companion switch or **Ctrl+Shift+G**; Helper and Stopwatch
    stay separate (no map-timer coupling).
  - **Alt+T** starts a new timer in the default category and opens the overlay
    Stopwatch panel immediately; the Stopwatch page also has an **Instant**
    button.
  - **Ctrl+Shift+T** opens Companion → Stopwatch with all existing/paused
    in-progress timers.
  - Startup smoke snapshots/restores `mini.json` state so running or paused
    timers are never lost or paused by verification, and no longer looks for
    the removed i window.
  - 0.106.3 also corrected the expanded-preview **CORRUPTED** label to in-game
    red (`#d20000`) instead of rune blue.
- **Corrupted unique rolls (0.106.2):**
  - PoE2 Vaal rerolls on uniques can push values outside the printed ranges,
    including fixed-value mods such as `+100` Spirit → `+119`. Corrupted rows
    keep the printed `110/119/19` as **editable minimums** (no max), never
    clamped to `100/18`; the **+119(100) Spirit** row now has a numeric input.
  - Normal ranges stay visible for context (`!` + "Corrupted roll outside the
    normal range"); a widened fallback keeps the values in the boxes and shows
    a note to edit minimums / untick rows and Search again.
  - Post-fetch listing-range adaptation and property-range adaptation are
    skipped for corrupted uniques; presence fallback no longer blanks numeric
    rows. See [CORRUPTED-UNIQUE-ROLLS.md](CORRUPTED-UNIQUE-ROLLS.md).
- **PoE2 trade profile/Trade Search follow-up (0.106.1):**
  - **Trade Search follows the active game profile live** and labels its header
    (`Path of Exile 1` / `Path of Exile 2`); PoE2 uses `/api/trade2/...` and
    `pathofexile2.com/trade` with the PoE2 league. Switching profile while the
    window is open clears the old game's results and reloads the new game's
    filters/leagues/items.
  - Autocomplete that has no match in the active game now checks the other game
    and says e.g. *No match in Path of Exile 1. Found in Path of Exile 2:
    Rain of Blades*; switch profile in Settings to search it.
  - **Price Check explains game mismatches** (PoE2 item in the PoE1 profile)
    instead of "no trade market", and **all 42 Uncut Skill/Spirit/Support Gem
    levels price under PoE2** through the poe.ninja UncutGems family.
  - Startup smoke now restores the user's real game profile/auto setting and
    no longer leaves the app locked to PoE1. See
    [TRADE-SEARCH-GAME-PROFILE.md](TRADE-SEARCH-GAME-PROFILE.md).
- **Standalone New request popup, gem tooltips, PoE1 edge-case pass (0.106.0):**
  - The Services incoming request is now a **standalone bottom-centre window**
    (not a modal inside Services) that opens even while the big Services window
    is closed. It shows only **New request**, the Nyxih divider, one line
    `@From Astra: Requested to join "<service>" for "<price>"`, and
    **Invite / Decline**; Invite accepts + queues one `/invite`, Decline queues
    `/w Buyer Your request for "…" was declined.`. The request desk keeps
    Accept, Copy, Mark done and party sync. See [SERVICES-UI.md](SERVICES-UI.md).
  - Trade Search and Price Check listing details now show gem **sockets**,
    **keyword tags**, Level/Cost/Cooldown/Requires and the cleaned **skill
    description**, without the bogus `Item Level: 0`. See
    [GEM-TOOLTIP.md](GEM-TOOLTIP.md).
  - **PoE1 edge cases:** logbook area/faction/Underground identity + area level
    + Chest Marker plural fix; Blueprint/Contract area level + default-ticked
    jobs; rolled Tincture/Heist/Graft/Relic implicits default-tick; Sanctum
    Research pinned; new chart display names resolve to trade types; currency/
    legacy ledger corrected. PoE1 **62/80** supported (18 legacy/unverified;
    Charms missing from local data, one stale chart type). Details:
    [ENDGAME-ITEM-SUPPORT.md](ENDGAME-ITEM-SUPPORT.md).
- **Endgame item classes + Tablets (0.105.0):**
  - **PoE2 Tablets** pin their exact base, read `N uses remaining` into an
    editable default-ticked **Uses remaining** filter, and expose unique tablet
    modifiers; the two implicit lines are no longer unmatched.
  - **Mapped endgame classes:** Waystones (tier pinned), Expedition Logbooks,
    Breachstones, Trial Coins/Baryas, Inscribed Ultimatum, Pinnacle Keys,
    Relics/Sanctified Relics, Wombgifts, Coin, Uncut Skill/Spirit/Support Gems,
    Meta Skill Gem, plus PoE1 Breachstones, Logbooks, Relics, Charts, Enshrouded
    Items, Blueprints, Contracts, Heist equipment, Grafts, Idols, Corpses,
    Leaguestones, Fishing Rods and Pieces.
  - Every explicit endgame modifier is ticked by default; magic items default-
    tick their valuable mods; PoE2 endgame random implicits default-tick when
    trade indexes them.
  - Unknown/untradeable classes now say so clearly (`unsupported-class`) instead
    of running a category-less fallback search. See
    [ENDGAME-ITEM-SUPPORT.md](ENDGAME-ITEM-SUPPORT.md) for the full class audit
    (96 PoE2 classes: 69 supported, 27 legacy/untradeable; 80 PoE1 classes: 62
    supported, 18 legacy/untradeable; PoE1 pass completed in 0.106.0).
- **Roll source → search family:** normal rolls — natural explicit, crafted,
  fractured, desecrated, essence and sanctified — search the normal explicit
  stat (GGG's explicit family already includes crafted, fractured and
  desecrated rolls). Runes/soul cores/augments use the Rune family, enchantments
  use Enchant, and true implicits stay Implicit. Price Check still shows the
  source badge (P/S/D/C/F/R/I/…) and tier. See
  [docs/search-source-mapping.md](search-source-mapping.md).
- Compact body with a Path of Exile item description when a listing is clicked;
  rune rows are light blue and no stat row shifts on hover.
- Prices are shown as a summary plus the cheapest listings, with:
  - price and currency icon
  - corrupted state
  - item level and listing age
  - load-more listings
  - listing detail with modifiers
- **Open in Trade** (in-app Trade Search) and **Open in browser**
- **Corrupted search rule:**
  - corrupted item → corrupted listings
  - uncorrupted item → Any
  - **non-corrupted** checkbox → uncorrupted listings only
- **Unique support:** name-first search, unique layouts where stored, Foulborn/Vestigial variants, unique icon fallback.
- **PoE1 extras:** links and item-level inline filters.
- **PoE2 extras:** rune/soul-core stat handling and socket-aware parsing.
- **Manual picker/builder** is a first-class fallback when OCR/copy fails:
  - search any unique, base, gem, currency or mechanic item
  - build an item with class-aware base stats
  - add modifiers and corrupted implicits
  - set gem level/quality, item level, quality
  - price the assembled item

---

## Services

- **Services is online (0.108.1):** open from the Companion rail or tray.
  Presence-aware listing board for in-game services: boss/trial/map/leveling
  carries, crafting services and bulk exchange, with reviews, reports and
  moderation. The backend is live at `https://services.nyxih.com` (fallback
  `nyxih-services.kyro-sohlen.workers.dev`; source/ops private in
  `Kyro-Sohlen/nyxih-services`);
  the desktop main process talks to it, stores the service token encrypted on
  this PC and never exposes it to a renderer. See
  [SERVICES-ONLINE.md](SERVICES-ONLINE.md) and
  [SERVICES-ARCHITECTURE.md](SERVICES-ARCHITECTURE.md).
  - **Browse without linking:** anyone can open the board; linking an identity
    is needed to post, set presence, send/accept requests or report.
    **Character and level are required and auto-read from Client.txt**
    (read-only, with Refresh from Client.txt); **display name is optional**
    (defaults to the character; clearing it resets to the character). Switching
    characters auto-syncs the stored character while a custom display name is
    kept. No region is collected, sent, filtered or displayed anywhere in
    Services (0.108.5 removed it; legacy backend values are stripped), and the
    identity card no longer lists Account/Character/Contact rows. Contact IGN
    is optional (IGN-only since 0.108.4; the old Discord contact input was
    removed). This is
    a **linked** identity, not GGG OAuth verification (OAuth registration is
    closed); PoE 1 account name is attached when the local trade login has one.
    Unlink or delete all Services data from the identity dialog.
  - **Presence:** Available / AFK / Offline, with AFK/return auto-sync from
    Client.txt and a 60 s heartbeat while in game; final offline on game exit,
    manual offline or unlink. Available now requires a fresh in-game heartbeat,
    accepting, not AFK and matching game/league. Listings stay listed for
    offline sellers (with last-seen/AFK state) under All.
  - **Live board + listings:** 25 s refresh while the window is visible plus a
    Refresh button; loading/empty/offline-retry states. Post with the fixed
    category tree and structured fields; up to 5 active listings, category
    lifetimes (carries 1 h, crafting/bulk 24 h), refresh cooldowns,
    pause/resume, edit the 0–5 spot allowance, delete. The poster's allowance
    is the base: only accepted/invited buyers actually joining or leaving the
    **party** change open spots from Client.txt (area moves and disconnects are
    ignored). At zero a carry auto-hides as Full and never expires; after a
    party leave the same listing becomes Ready to repost. Repost reuses the
    original listing for a fresh hour without the 30-minute refresh cooldown.
  - **Requests:** buyer **Send request** prepares a server request and sends one
    whisper `/w Character requests: <summary>` (no code in the first whisper).
    The seller's Nyxih matches it from Client.txt (buyer character + summary)
    and/or the 5 s incoming poll, marks it seen and opens the standalone
    **New request** popup (works with Services closed). **Invite** accepts +
    sends one `/invite`; **Decline** sends one decline whisper. The desk keeps
    Accept (one reply whisper), Invite, Decline, Copy, Mark done, party/open-spot
    sync; the buyer confirms **I got the service**, then can leave one
    Good/Bad + optional ≤200-char review. One user click = at most one game
    action; clipboard copy is always the fallback; there are no retries or
    timed/auto game inputs. Request codes stay in replies (`Nyxih #NX-…`) and
    are parsed for buyer reply matching.
  - **Safety/limits:** listing board only — no payments, escrow, chat, account
    access or real-money trading; banned services (account sharing, piloting,
    RMT, botting) are reportable/moderatable. Server enforces validation, text
    limits, plain text/no links, per-token quotas, one active request per
    buyer/listing, 5-min pending expiry, 24 h completion window, request-bound
    reviews and report/admin routes (admin token kept outside the repo).
    Client.txt parsing and polling only update UI/server state; game input only
    happens on an explicit user click.
- **Preview history (0.103.3–0.106.0):** the preview menu/window established the
  listing board with presence (Available / AFK / Offline), the fixed category
  tree (Carries: Boss, Trial, Leveling, Map, Challenges, Other; Crafting
  services; Bulk exchange), structured post form with live card preview,
  request desk (minimal New request popup with Invite / Decline; detailed
  Accept / Copy / Mark done controls and outgoing confirmation + review
  prompt), My listings, reviews, reports and safety rules.
  - **0.103.4:** readable type scale; request whisper is
    `/w Character requests: …` with a **Send request** button; title required;
    boss/trial targets use proper dropdowns (plus Other fallback); open spots
    can be edited anytime and follow accepted buyers joining/leaving your area
    via Client.txt; AFK/return comes from the game's own Client.txt lines; bulk
    items and prices show real item/currency icons from the cached trade
    catalog, with a searchable icon picker.
  - **0.103.7:** PoE1 boss dropdown adds **The Black Barya (Saresh, of the
    Weeping Black)** and **Zorath, Vile Assembled**. PoE1 bulk exchange now
    includes all **51 Bestiary Beasts** from GGG's trade static data: a
    **Beasts** bulk type (PoE1 only), a `Beast` search that returns all 51, a
    **Show Beasts (51)** shortcut, a shared Bestiary icon, and automatic
    Beasts type when one is picked. See [SERVICES-BEASTS-BOSSES.md](SERVICES-BEASTS-BOSSES.md).
  - **0.106.0:** the seller popup is now a **standalone bottom-centre
    window** (not a Services modal) and opens even while the big Services
    window is closed — **New request**, Nyxih divider, one line
    `@From Astra: Requested to join "<service>" for "<price>"`, and
    **Invite / Decline**. Invite accepts + queues one `/invite`; Decline queues
    `/w Buyer Your request for "…" was declined.` The request desk keeps
    Accept, Copy, Mark done and party sync.
    See [SERVICES-UI.md](SERVICES-UI.md).
  - Those sample-data screens were replaced by the live wiring in 0.108.0. See
    [docs/SERVICES-UI.md](SERVICES-UI.md) and
    [docs/SERVICES-CLIENT-LOG.md](SERVICES-CLIENT-LOG.md).

## War Atlas

- **Live since 1.0.30 (2026-12-20):** a standalone PoE 2 window for the
  **Conquerors of Wraeclast** endgame map. Worker 0.2.0 and D1 migration `0002`
  are deployed; the five-minute cron collects all four variants. The installed
  1.0.31.0 build adds the map, history, live and account polish below.
- **Variants:** Softcore, Hardcore, SSF and HC SSF, all collected by a
  five-minute Worker cron and selected from a proper League dropdown.
- **Map:** a clean Nyxih-style node-link tactical map (not game art), with
  faction cards, summary counts, search, quick filters, five map layers
  (Control, Strength, Commanders, Contested, Capture age), label toggle, pan/zoom
  and a frontline report. Castle numbers sit inside the node circles at a fixed
  screen size (the Labels toggle hides them), and a ring around each node shows
  its relative strength with a softer full-circle track. Rival and attacked
  links animate, and attacked castles pulse.
- **Rankings:** Owners, Factions, Castles and Activity tabs; owner ranking is
  by current holdings then commanders. Captures and flag changes feed the
  activity history and "captures seen" counts.
- **History:** a 7-day hourly timeline built from the stored five-minute
  readings, plus previous-reading comparisons, flag events and older-activity
  loading. The latest hour updates with the live feed. The backend keeps all
  raw readings during the league; the league-end compact summary/purge policy is
  still to be chosen. Dragging the range input updates the map live rather than
  waiting for release. Hourly snapshots are cached in the window; missing ones
  near the selected hour are prefetched in the background, with at most four
  requests in flight. A non-cached drag target is fetched without disabling
  the slider.
- **Refresh policy:** the client fetches on window open, manual Refresh,
  timeline moves, older activity, and a five-minute live refresh while the
  window is open and visible. The top bar shows Live/Stale; there is still no
  watchlist, push or background alert.
- **Account:** type an account name (discriminator optional) or auto-detect it
  from the Trade/Services login with a persistent tickbox. Owned castles get the
  gold ring, with a Mine filter and a count; the manual name is kept when
  auto-detection is off.
- **Details:** [WAR-ATLAS.md](WAR-ATLAS.md).

## Builds (Path of Building & SolvedExile viewer)

- **Window:** the book icon on the Companion rail beside War Atlas opens a
  1180×800 window (min 920×620) that remembers position/size. It is local and
  read-only; closing it hides it, and reopening refreshes the saved PoB library.
- **Saved PoB library:** on open Nyxih scans `Documents\Path of Building\Builds`
  and `Documents\Path of Building (PoE2)\Builds` (plus `Settings.xml`
  `<Misc buildPath>` overrides, portable `Builds` folders beside an `.exe`, the
  usual `%APPDATA%\Path of Building Community...` install paths, a running
  PoB, and a remembered Locate selection). The one-line **build picker**
  dropdown is the title and groups all `.xml` files by source (subfolders
  shown as `Folder/Build`); picking one
  reads the file directly. The same row contains **Refresh**, **Locate PoB**
  and **Import build**; there is no separate big build heading or
  source/path line. A compact meta row keeps game/class/level/date and a
  web-source action is labelled **Import from web**. The old saved-build rail
  is removed; locally imported codes/links remain available under
  "Imported into Nyxih" in that dropdown.
- **Import:** Path of Building share codes (base64url + zlib), raw XML,
  `https://pobb.in/<id>`, SolvedExile `/preview#b=<handle>/<slug>`,
  `/u/<handle>/<slug>` and `/b/<shortSlug>` links, or a raw SolvedExile
  `SEJ1:` code. `PathOfBuilding2` roots are treated as PoE2; classic
  `PathOfBuilding` roots as PoE1. SolvedExile links resolve through
  `auth.solvedexile.com`'s public share RPC and decode their gzip-JSON
  `SEJ1:` code locally. Up to 30 builds are stored locally in the window's
  storage, with optional import names (default: share title, then class +
  main skill). Re-import to refresh after editing in the exporter.
- **Presets:** all item sets, tree specs and skill sets are read. When the
  three categories share titles (for example Leveling, Early mapping, Endgame,
  Ubers), a Preset dropdown chooses the matching combination. The individual
  Items, Tree and Skills dropdowns remain for custom mixes.
- **Build view:** the in-game equipment layout with the game's slot
  proportions: 2×4 weapon columns left/right, 2×2 Helmet top-centre, Amulet to
  its lower right, 2×3 Body Armour under the helmet, Rings flanking the body,
  2×2 Gloves/Boots below the rings, and 2×1 Belt below the body. Empty
  equipment frames remain. Flasks/charms and tree-socketed jewels are centered
  in unlabeled rows underneath. Hover/keyboard-focus shows a PoB-style item
  tooltip; right-click opens item Trade Search / copy.
- **Weapon-set tabs:** I/II tabs above both weapon columns switch between
  `Weapon 1/2` and `Weapon 1 Swap/Weapon 2 Swap`; set III
  (`Weapon 1/2 Set 3`) appears only for PoE2's Master at Arms ascendancy
  (Manifold Master) and is hidden for every other build. The exported active
  set is selected initially; PoE1 never shows III.
- **Skills / tree / notes:** skill groups and gems (level, quality,
  support/corrupted/disabled state, main group), PoB notes with inline colour
  codes stripped (SolvedExile shares do not include notes), and a passive
  tree summary (allocated node count, mastery count, tree version, class).
  Art comes from the high-resolution PoE2 visual-identity manifest
  (`data/poe2/highres-icons.json`, 212px-class PoE2DB WebPs; 5,016 bases +
  509 uniques) or the bundled PoE1 visual-identity map
  (`data/poe1/base-icons.json`, original CDN art; 4,513 bases + 1,393
  uniques), then old local/cache fallbacks and a bounded GGG trade lookup
  cached in `cache/build-icon-cache.json`. The Builds CSP allows
  `cdn.poe2db.tw` for the sharper PoE2 art.
- **Stats:** cached `<PlayerStat>` values from a PoB export and the
  cached `summary` from a SolvedExile share (Life, Energy Shield, Mana,
  Spirit, DPS, resistances, Effective HP, Armour, Evasion where supplied).
  These now fill the left rail (Defences / Damage / Resistances) instead of
  taking a row above the doll. They are shown only for the item/tree/skill
  combination that was active when the build was saved. Selecting a different
  preset replaces them with a rail note rather than pretending to recalculate.
- **Trade bridge:** right-click an item or gem (or press its Trade button) for
  *Search … on Trade* and *Copy … text*. PoB item blocks get their missing
  `Item Class:` inferred from bundled base data and mapped to the trade class;
  gems become clipboard-shaped gem items and use PoE2 level/quality/support
  categories. Nyxih runs its normal price/trade query with the build's game
  and then opens Trade Search with that query. Gems use non-corrupted search
  unless the PoB gem is corrupted. SolvedExile item annotations such as
  `{tags}{mod}` and exporter-only metadata lines are stripped from the query
  text; the item card name/base comes from the cleaned block.
- **Not yet:** full passive-tree drawing, DPS recalculation for other presets,
  editing/saving the build or writing to PoB's folders. See
  [BUILDS.md](BUILDS.md).

## 2. Windows and interaction

- **Lens (S icon):** always-available entry point; remembers position.
- **Companion:** remembers position and size.
- **Nyxih Helper:** remembers position; appears only for areas with info.
- **Stopwatch:** Companion page for persistent timers, the overlay panel and
  saved runs (no map auto-start).
- **Price popup:** first open is centered on the active display’s work area; once moved, the remembered position wins.
- **Regex palette:** two-pane always-on-top palette — category rail (All, your categories, Uncategorized) and saved regex names; both scroll independently, the category selection is remembered, and click a name to paste it into the game search field. 440×440 default, min 140×220; at ≤280px the category rail stacks above the regex list so it stays usable when narrow.
- **War Atlas:** 1280×860 default (min 980×700), opened from the Companion rail between Market and Services; remembers position/size. Castle numbers are inside their nodes, each node has a relative-strength progress ring, and the history timeline updates the map while dragging. It auto-refreshes every five minutes while open and does not poll while closed.
- **Builds:** 1180×800 default (min 920×620), opened from the Companion rail directly under Companion (node-tree icon), or the configurable **Alt+B** hotkey; remembers position/size. Auto-detects the local Path of Building saved-build library (short themed picker/Refresh/Locate), with imports still available for codes/links. Compact in-game paper-doll with real PoE1/PoE2 art, larger in-game-proportioned flasks, GGG-style item tooltips, left-rail cached stats, multi-preset gear/gem/tree/notes views and right-click Trade Search. Both games have the real GGG-art passive tree canvas from exact PoB tree data (PoE2 graph/coordinates/stats come from the official GGG `poe2-skilltree-export` data.json: 5,421 named nodes after excluding 172 unnamed placeholders, 5,657 connectors, official orbitX/orbitY centres; visuals use installed current PoB2 1_0 DDS art: 127 thick frame overlays, 621 icons, 68 mastery patterns, 10 class portraits; all 60 PoB2 LineConnector/Orbit1..9 Normal/Active connector textures are quads mapped like PoB; only allocated nodes/lines are full brightness, unallocated stay visible but faded; PoE1 2,808 nodes/32 ascendancy medallions, class illustration, class-start art and full node frames); the static tree is cached offscreen for hover/search and drag-pan/wheel uses a fast cached-bitmap preview then crisp redraw, so moving the tree is smooth. all Builds dropdowns are themed popups. The top pane is pinned and only the content area scrolls; Items & Gems share one tab with gems below the paper doll. PoE1 flask strips are composited into real 78×156 bottle icons. Builds Trade keeps every resolved stat ticked and switches an already-open Trade Search to the imported game. No background polling; PoB folders are scanned only when the window opens/refreshes, and SolvedExile links are fetched only when Import is clicked.
- **Note editor:** remembers position and size.
- **Click-through mode:** clicks pass to the game; default hotkey `Ctrl+Shift+Space`.
- **Show/hide overlay:** `Ctrl+Shift+H`.
- **Refresh campaign:** `Ctrl+Shift+R`.
- **Toggle Helper / area guide:** `Ctrl+Shift+G`.
- **Start instant timer (default category):** `Alt+T`.
- **Open in-progress timers (paused too):** `Ctrl+Shift+T`.
- **Open / hide Builds:** `Alt+B` (default; configurable in Settings).
- **Regex palette:** press `Alt+G` (default) for the two-pane category/regex palette. Click a name to copy it and paste it once into the game's focused search field.
- **Screen check (OCR):** `Alt+S`.
- Nyxih hides its windows while the Windows snipping overlay is active, so the S lens and companion do not block screenshots.
- Companion can close on click-away (setting); Esc hides the current panel.

---

## 3. Notes and regex library

- **Notes:** free-form notes in the companion; autosaves.
- **Regex:** reusable regex snippets.
- **Regex categories (0.108.4):** create/rename/two-click-delete categories in
  the Companion Regex view; move regexes when adding/editing; grouped list
  with counts and Uncategorized; the Builder has **Save to category**; the
  mini palette shows categories on the left with independent scrolling and a
  remembered selection. Categories live in a hidden
  `Regex/.nyxih-categories.json` manifest; deleting a category moves its
  regexes to Uncategorized and never deletes files. Category, Builder and
  PoE1 socket-links dropdowns use theme-aware custom menus (arrow/Home/End/
  Enter/Space/Esc/Tab, scroll, above/below placement) instead of the native
  OS-light popup.
- **Regex Builder (0.103.7):** the long Modifiers area is split horizontally
  into **Available** (left, searchable Want/Avoid list) and **Added** (right,
  wanted first then avoided, each with a badge and remove button) with
  **Clear all**. Search/filter only affects the left list; selected modifiers
  stay visible on the right. Columns scroll independently and stack below
  900 px. See [REGEX-BUILDER-SPLIT.md](REGEX-BUILDER-SPLIT.md).
- Default folder: `Documents\Nyxih\Notes` and `Documents\Nyxih\Regex`.
- Library root is configurable in Settings.
- Legacy `%APPDATA%\Nyxih` notes/regex are copied into the new default without deleting originals.

---

## 4. Settings

- PoE1 / PoE2 game profile.
- Game `Client.txt` path.
- Hotkey bindings (confirm reassignment; Home/End/PageUp/PageDown/Insert/Delete and
  arrow keys can be used without a modifier).
- Trade league.
- Click-through/visibility/refresh/price/screen-check/Helper/timer/Builds hotkeys.
- Companion click-away behavior.
- Hide price popup on blur.
- Notes & regex save folder.
- **Themes (0.110.0):** 15 premade matte themes — five light (Samaritan, Paper &
  Ink, Porcelain, Sage, Frost) and ten dark (Nyxih Blue default, Graphite, Noir,
  Warm Brass, Wraeclast, Amethyst, Ember, Forest, Copper, Wine). Four roles
  (Titles & headings, Body text, Buttons, Highlights) can be tuned from a
  16-colour mode-specific matte palette with an Intensity slider and reset
  (inside the collapsible Customise colours panel since 0.110.1; the whole
  Appearance section is collapsed by default since 0.110.2);
  switching themes clears role overrides. Every window, popup and the overlay
  follows the theme live. Legacy custom/light selections migrate; the old
  custom colour picker is removed. See [THEMES.md](THEMES.md).
- Version and data status.
- Visible GGG disclaimer: Nyxih is not affiliated with or endorsed by Grinding Gear Games.

---

## 5. Data and provenance

- **Separate PoE1 and PoE2 SQLite matrices.**
- PoE1 data comes from the local GGG/PoB-derived matrix and GGG item data. **PoE1
  unique layouts are POB-sourced** (`data/poe1/pob/Uniques/`), not from the GGG
  client, because the client has no unique→base/mod relation.
- PoE2 data was rebuilt from the installed **1.0.0c** client (Steam build
  `27434897`) and the **2026-12-17 02:46 UTC** trade cache; 0.108.8 adds the
  1.0.0c unique/mod pass: **5,062** bases, **12,989** mods, **2,476** gems,
  **830** unique rows / **528** names, **4,218** unique mod rows, **38,279**
  trade mappings, **9,447** trade-stat rows, **67/67** expected 1.0 uniques
  (**66** with local layouts; Pale Sovereign's Demand runtime-only), **499/528**
  names with local layouts. 1.0.0c adds 1 mod and 2 stats over 1.0.0b, one
  unknown-owner unique-generation mod (`UniqueColdDamageOnWeapon1`), and
  renames the three Conquerors Reforging currencies to Sanguar Resin/Thread/Oil.
  0.108.8 also repairs the stale Thunderstep/Agnar/Solerai/Grip layouts and
  updates Atsak's Sight, Igniferis and Blood Marked 30% in the general modifier
  table. Open gaps (Pale Sovereign's Demand's random affinities, 28 non-expected
  names without local layouts, 6 untraded 1.0 uniques not in the DB, 2,782
  unmapped modifiers, pending Runeforging outcomes) are documented in
  [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md) and
  [POE2-1.0.0c-RESEARCH.md](POE2-1.0.0c-RESEARCH.md); nothing is fabricated to
  fill them.
- PoE2 guide additions (0.108.4): 24 Weapon Set points and their Act 2
  sources, Weapon Set mechanics/III, Finn/Vagrant's Brew and charm rewards,
  Candlemass, Sacrificial Heart drop/dagger, Venom Crypts values, Ancient Vows,
  Kaom's/Rakiata's Lesson stats, Embrace the Night and Lumerius/Cannon-Fire
  notes; research and sources in
  [GUIDE-RESEARCH-2026-12-16.md](GUIDE-RESEARCH-2026-12-16.md).
- No fabricated prices, campaign objectives or item layouts. Missing data stays missing.
- The official trade API and live-search WebSockets are used for price and live search only; Nyxih does not scrape the trade website or mass-crawl it.
- No game memory, game process reading, or automatic item copying.

---

## 6. What Nyxih is NOT

- Not a build planner or DPS calculator. The **Builds** window is a read-only
  Path of Building viewer; it shows cached stats only for PoB's exported active
  combination and does not calculate another preset.
- Not an ascendancy/passive-tree planner or a full passive-tree renderer yet.
- Not a “recommended supports” or gem-build tool.
- Not an item inspector or mod-pool browser.
- Not an auto-trader, auto-whisperer, sniper or trade-site scraper.
- Not a completion tracker that guesses whether an objective is done.
- Not a bot: one manual hotkey press triggers one copy/search.

---

## 7. Known gaps (current)

- **PoE2 unique layouts:** 499/528 names have local layouts; 67/67 expected 1.0
  uniques are base-mapped and **66** have local layouts. **Pale Sovereign's
  Demand** is deliberately runtime-only (random affinity grants; a fixed layout
  would pin one roll or fake a generic line); 28 non-expected names (including
  `Prism of Belief`, `Loreweave`, `Tabula Rasa`, 10 unique tablets and 6 unique
  relics) have no local layout and use live listings/parsed mods. Six untraded
  1.0 uniques (`Echo of Kalandra`, `Gatecrasher`, `Graveturn Bell`, `Requiem`,
  `Silver Wolves Heirloom`, `Zalatl's Ire`) are not in the DB; bases are not
  guessed.
- **1.0.0c still-pending content:** Runeforging outcomes for reworked/new
  uniques are not in the 1.0.0c notes or client export (PoE2DB shows Shiversting
  only); Enriched Crimson/Bloodstone Amulets, Bat Idol, Scattered Fragments and
  Toxic Residue are not live; `UniqueColdDamageOnWeapon1` has no known owner.
  Pale Sovereign's Demand's 1.0.0c affinity-sign fixes are in the affinity pool
  (not a fixed layout).
- **PoE1 data version:** the PoE1 game/item database and campaign steps remain
  **3.27.0**, while the live game and the guide/tips are verified against
  **3.30.0f**. A PoE1 item/mod data refresh is a separate pass.
- **PoE2 guide:** Acts 1–6 and the leveling tips are verified through 1.0.0c +
  Hotfix/Hotfix 2; boss tactics remain community-sourced (`[C]`), not
  client-verified. PoE1 Labyrinth readiness numbers are likewise `[C]`.
- **War Atlas:** GGG added the upstream Endgame Castles endpoint to its API
  Reference on 2026-12-18; fetch/schema handling remains defensive because API
  availability and payloads can change. The league-end raw-history purge and
  compact-summary policy is not implemented yet. Hourly history starts from the
  first stored reading, so a full 7-day window fills as readings accumulate.
- **Other:** live **Soul Core** pricing still needs verification; 2,782
  modifiers are unmapped; `npm run validate:data` reports pre-existing PoE1
  campaign JSON shape warnings (`act9`/`act10`).

---

## 8. Where to continue

- Project instructions: `AGENTS.md`
- Architecture: `Documentation/ARCHITECTURE.md`
- Data audit: `docs/poe2-data-audit-1.0.md`, `docs/poe2-1.0-client-recheck.md`
- Handoff: `Memory/HANDOFF.md`
- Release history: `Development/CHANGELOG.md`
