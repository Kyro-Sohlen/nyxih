# Nyxih — current handoff (for the next session)

**Current release — Nyxih 1.0.1335 (2027-01-02):** version-only verification release after **1.0.1334 restored silent automatic startup updates**. Root cause confirmed from friend report: commit `8c2ab88b` changed both `updater.quitAndInstall(true,true)` calls to `false`; NSIS config has oneClick:false, so startup downloaded update then exited Nyxih into interactive "Nyxih Setup — Choose Installation Options — Next> / Cancel" waiting forever. Fixed `5358af23` calls true for both `installUpdate()` and `autoUpdateOnStartup()`; electron-updater then passes `/S`. Old affected installs older than1334 still run buggy updater code and need **one manual install of1334 or newer**; cannot self-fix. Verified fixed path end-to-end: manually installed1334, published1335, launched1334 normally14:37:08 → downloaded1335 → `Install: isSilent:true`, `args: --updated,/S,--force-run` → no setup prompt → relaunched processes14:37:48 → installed1.0.1335.0/file1.0.1335,8 Nyxih procs,0 setup, marker consumed. Release1334 commit **`9e310a41aec9ee860cf36d5a6de0cb073baca026`**, tag `v1.0.1334` object `c45bb0688466358c5d5eadef0a0ef925a5f146e6`, CI **53302828166**, published **2027-01-02T13:24:40Z**, setup201,762,455, portable184,103,878, block210,736, latest348. Release1335 commit **`a33fe6d8550b11a6218c56277f56920580ad8f2f`**, tag `v1.0.1335` object `2a05009c8fe48c2585e8d4c33072b230147c654e`, CI **53303983255**, published **2027-01-02T13:36:01Z**, setup201,762,411 SHA512 `kvwqUVWSuErBYCHV813qufUbcFrhK5YfpDlVtUNRUOzy43sqk/JVGvMzHXVSf/SQgaux0CQBJw+7On4gdiQSoQ==`, portable184,103,976, block210,843, latest348. Public1024/1024 on1334 code, overlay130, validate2/31, audit0, source smokeSMOKE_OK; four attestations each; packaged compare627/627 for1335. Also shipped unreleased e9cd7a0c click-away Price Check fix (only relevant to Price Check→PoE focus; ordinary-app focus bouncing still unexplained/currently not occurring, hotkey theory retracted). Actual pre-test state restored hash-exact from `.smoke/state-backup-autoupdate-test`: appdata **4,913 files /230,423,767 / `be0a9632150d157dc680ea1fb3d13e0c9f57720f0f0006ef65610a459f12b8c6`**, docs **61/5,881 / af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579**; installed1335 relaunched7 procs. Evidence `.smoke/autoupdate-test-1.out/.err` broken, `.smoke/autoupdate-fixed-1334-to-1335.out/.err` fixed, `.smoke/full-test-1.0.1334-pre-tag-final.log`, `.smoke/source-smoke-1.0.1334-1.log`, `.smoke/packaged-compare-1.0.1335.log`. No backend change; Services0.6.4 live. Record commit follows.

**Previous release — Nyxih 1.0.1333 (2027-01-02):** attack-weapon offensive property defaults + Companion first-frame repaint. Rare Engraved Knife screenshot had `Phys. DPS`, `Atk. Speed`, `Crit. Chance` unchecked: PoE2 allowed only category allow-list (omitted daggers) for Phys DPS and hardcoded aps/crit false; PoE1 also hardcoded false. Both property builders now identify `attackWeapon` and default every existing offensive property on (Total/Phys/Ele DPS, Atk. Speed, Crit. Chance); casters remain selective. PoE2 contributors now include crit/local affixes when their summary is checked. User also showed Companion menu clipped right slice. No UI files changed in 1.0.1332; forced relaunch exposed the existing transparent-window stale first-frame issue. Added `repaintCompanion()` invalidate before hidden show and at40/160/420ms after `showInactive`, no focus/moveTop. Installed1.0.1333 first open at450ms showed full530px window (sha256 e43a6846…). Public**1023/1023**, overlay130, validate2/31, audit0; source smoke SMOKE_OK; installed smoke SMOKE_OK128 captures0rendererErrors first try; packaged compare627/627. Release commit **`7e26f8a536f9a2c80f27d96fee1ff51779a7b48e`**, annotated tag **`v1.0.1333`** object **`95550fe41cb683b6da8601a53c53b3f7566e67ae`**; CI **53297666702** success; published **2027-01-02T12:36:18Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1333>. Setup201,762,275 SHA-512 nZDVgC2l9YHppm4u+esbUEnRrjHlPKe2X2r7+wuqWmW78w6opHfl6bRfCjokNjU56Vnf3V85faAc2aP6kLn/0w== matches latest.yml; portable184,100,077; blockmap210,729; latest.yml348; four strict attestations; notes live/body-matched; URLs200. Installed1.0.1333.0/file1.0.1333; state restored hash-exact from `.smoke/state-backup-1.0.1333-pre-release`: appdata **4,903 files /229,430,216 bytes / `be9853f5c93b477b36b8891a4cf1dc67deeb54cb88179911581c2cb5d514e3fa`**, docs **61/5,881 / af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`**; installed1.0.1333 relaunched and companion shown correct. Implementation commit5317a195. No backend change; Services0.6.4 live. Evidence `.smoke/full-test-1.0.1333-pre-tag.log`, `.smoke/source-smoke-1.0.1333-1.log`, `.smoke/installed-smoke-1.0.1333-1.out/.err`, `.smoke/packaged-compare-1.0.1333.log`, `.smoke/report.json`.

**Previous release — Nyxih 1.0.1332 (2027-01-02):** Price Check action correctness + all-rarity Unrevealed. Per-listing preview buttons now send `displayMods` and corrupted: granted skills keep GGG `skill.*` statId, exact visible rolls use source statIds, veiled rows become exact unrevealed prefix/suffix counts, and any veiled row adds `misc.veiled=true`. Live per-listing query for Lich level20/74%/2+2 sent all four constraints + Unrevealed+corruptedfalse, GGG returned31 and inspected rows matched. Both bound preview-button handlers tested. Main footer Open in Trade/browser now call shared `priceCheckSelectionPayload(ctx,…)` + `previewOnly` queryBody to rebuild visible filters fresh; footer buttons disabled while busy; stale `ctx.trade.url`/`ctx.trade.queryBody` no longer used. User follow-up: **any** unrevealed item, all rarities and ordinary/Desecrated wording, must send Unrevealed. `poe2UnrevealedModifierGroups` now all rarities; count rows default-ticked for normal/magic/rare too; `buildQuery` sends `misc.veiled=true` whenever `item.isVeiled`, both games and even when counts unticked; parser supports `Desecrated|Unrevealed|Veiled Prefix/Suffix` and bare `Prefix/Suffix Modifier`; listing query count ids guarded by game stat table but still sends Unrevealed. Public **1021/1021**, overlay130, validate2/31, npm audit0. Source smoke **SMOKE_OK,0 renderer errors**; installed smoke clean retry **SMOKE_OK,128 captures,0 renderer errors** priceAgnarRunesOk/atlasStrategiesUiOk/buildsSmokeOk true (attempt1 known N-lens focus flake only). Packaged compare627/627,0 diffs. Release commit **`18dad7064d6afbfba8967a835409f798eb217a6c`**, annotated tag **`v1.0.1332`** object **`4100f39a95f34bd7e2b89e54499d5beaaf2125ee`**; CI **53294089898** success; published **2027-01-02T12:03:23Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1332>. Setup **201,761,989 bytes** SHA-512 `TGoEMRADCJhKMkUzRTPhRNWCvc815mQT7urtrSSiGvlThh03x2P8oIakdEfdYAPgF9528H9muaxz7gbXnrib7w==` matches latest.yml; portable **184,103,212**; blockmap **210,670**; latest.yml **348**; four strict attestations pass; notes live/body-matched; URLs200. Installed **1.0.1332.0** / file1.0.1332; state restored hash-exact from `.smoke/state-backup-1.0.1332-pre-release`: appdata **4,896 /228,497,136 / `b0ca0a950307ffe420240b0ea673a4bd7ca4824a4babd45fc3f7f731db41c62d`**, docs **61/5,881 / `af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`**; installed1.0.1332 relaunched. No backend change; Services0.6.4 live. Implementation commits `657e1978`, `cfede174`; changelog has full release record. Evidence `.smoke/full-test-1.0.1332-all-rarities.log`, `.smoke/source-smoke-1.0.1332-1.log`, `.smoke/installed-smoke-1.0.1332-2.out/.err`, `.smoke/report.json`, `.smoke/packaged-compare-1.0.1332.log`, `.smoke/unborn-action-live-verification.json`.

**Previous release — Nyxih 1.0.1331 (2027-01-02):** corrects 1.0.1330 unrevealed Abyss handling. Numeric `Unscalable Value` range now stays editable numeric (The Unborn Lich magnitude min70, uniqueExact, presencefalse, stays pinned after search); unrevealed count rows default exact `min=max=2` prefix and suffix; official `misc_filters.veiled=true` (**Unrevealed: Yes**) accompanies them only while a visible count row is enabled; fetched listing previews render all four GGG `veiledMods` as Abyss rows (`Unrevealed Prefix Modifier` ×2 / `Unrevealed Suffix Modifier: of the Veil` ×2) in Price Check and shared Trade Search. Release commit **`bf6c1f1403679eb8ca6a4d1d68e769e5d6148d96`**, annotated tag **`v1.0.1331`** object **`b6dbdab89c276a8708c9c0a549b0bddfe05e74cb`**; CI **53289183426** success; published **2027-01-02T11:16:45Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1331>. Assets: setup **201,760,092 bytes**, SHA-512 `cykKDRfAJ8RgINrFgQ6k3wDkNRq8ufoa3HIfVUPQ7P5lRGVLl1L5HXCiYpzeAUlx+ImIRLDLFJ2ZuUU9ORaXhA==` matches latest.yml; portable **184,100,095** (MZ); blockmap **210,795**; latest.yml **348**; four strict attestations passed; custom notes live/body-matched; URLs200. Installed **1.0.1331.0** / file `1.0.1331`; packaged compare **627/627**,0 diffs. Final shipped-code live check sent exact min/max2 counts plus `misc_filters.veiled=true`, kept magnitude min70/uniqueExact, returned2298 and preview had all four unrevealed rows. Pre-tag gates: public **1014/1014**, overlay **130**, validate **2 valid/31 warnings**, npm audit **0**. Post-bump source smoke **SMOKE_OK,0 renderer errors**; installed smoke retry **SMOKE_OK,128 captures,0 renderer errors**, priceAgnarRunesOk/atlasStrategiesUiOk/buildsSmokeOk true (attempt1 known N-lens focus flake), stderr300. Real state restored hash-exact from `.smoke/state-backup-1.0.1331-pre-release`: appdata **4,886 files / 227,502,216 bytes / `77a7cb6b5fe9e37dbb15f644fa44232e82f567cd4909fb6e85bf6f7875ff3ee2`**, docs **61 / 5,881 / `af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`**; installed **1.0.1331.0** relaunched (7 processes). Implementation commits **`41bcddf4`** (preview/parser/exact count) and **`9572c09f`** (conditionally restore official Unrevealed property); record `c395dd4d` before final release. **No backend change; Services 0.6.4 live.** Evidence top of `Memory/LOCAL_MODEL_LOG.md` + `Development/CHANGELOG.md` Release 1.0.1331.

**Superseded pre-release note — unrevealed-modifier search & previews (now released as 1.0.1331):** intermediate implementation commit **`41bcddf42bf488310080ec8d99667d3610cce51a`**. Follow-up to user complaint on The Unborn Lich: (1) numeric `70(60-80)% increased Desecrated Modifier magnitudes — Unscalable Value` was marked presence-only so its editable min/max were hidden and post-fetch bounds widened to 67–80; parser now keeps value/bounds when a real printed range exists, while Raven-Touched/Fear Incarnate-style numberless lines stay presence-only. Row is now numerical, `uniqueExact:true`, stays min70 after live search. (2) Unrevealed rows now default exact `min=max=2` prefix and suffix; removed PoE2 generic `misc.veiled` flag so only visible rows constrain search and unticking works. (3) GGG raw listings expose four unrevealed mods only in `item.veiledMods`; `mapSearchMods` now appends them as `veiled` rows and Price Check + shared Trade Search previews render `Unrevealed Prefix Modifier` ×2 / `Unrevealed Suffix Modifier: of the Veil` ×2 in Abyss colour. Live recheck sent exact counts, kept magnitude min70, returned total2292/20 listings; preview HTML shows all 4 unrevealed rows. Verified **1014/1014**, overlay **130**, validate **2 valid/31 warnings**, diff clean; source smoke clean retry **SMOKE_OK, 0 renderer errors**, priceAgnarRunesOk/buildsSmokeOk/atlasChoiceIconOk true (attempt1 unrelated Builds hover pointer timing miss). User state backup `.smoke/state-backup-unrevealed-fix-pre-smoke`: appdata **4,887 / 227,496,909 / `17b7c6fb9dcc62f2226c1f6b62863cd9cc9b2867a85049e2833d2fb9a995a8a9`**, docs **61 / 5,881 / `af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`**, restored hash-exact and installed 1.0.1330 relaunched. No backend change. This intermediate record is superseded by the 1.0.1331 release above.

**Previous release — Nyxih 1.0.1330 (2027-01-02):** update EPIPE dialog fix (guarded stdout/stderr error listeners), all resolved unique modifiers shown and ticked by default in both games (Horror’s Flight: Raven-Touched + Fear Incarnate present and enabled; Grip: implicit enabled), and visible editable unrevealed Abyss prefix/suffix count filters (`2 Unrevealed Prefix Modifiers` / `2 Unrevealed Suffix Modifiers` on The Unborn Lich, sent with `misc.veiled=true`); misleading unique-pool warning chips removed. Release commit **`7a223be00a10b033fb0e695e04d803600b49ed62`**, annotated tag **`v1.0.1330`** object **`e515c5a7fa04f2a9ac1266da3a570b5b125fb3b2`**; CI **53281534603** success; published **2027-01-02T10:04:00Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1330>. Assets: setup **201,759,395 bytes**, SHA-512 `AEVcRz/YCqUXZXQWul0pVrs9XhXTCGzvOXK08FiXuev8ANTc9K4BOI2mVbJqvhsKEgnGxK7jLTs1LftZVVb13g==` matches latest.yml; portable **184,100,375** (MZ); blockmap **210,811**; latest.yml **348**; four strict attestations passed; custom notes published and body-matched; all release/tag URLs 200. Installed downloaded CI setup silently (exit0): product **1.0.1330.0** / file **1.0.1330**; packaged source + Atlas + changed passive files **627/627**, 0 diffs. Post-bump source smoke **SMOKE_OK, 0 renderer errors**; installed smoke exit0 **SMOKE_OK, 128 captures, 0 renderer errors**, priceAgnarRunesOk/atlasStrategiesUiOk/buildsSmokeOk true, stderr 300 expected notices. Both smokes used the known-good 1.0.1328 pre-release Atlas baseline because the real active plan allocates node30270 and trips the unrelated harness `Allocate path` assertion; real state restored hash-exact from `.smoke/state-backup-1.0.1330-pre-release`: appdata **4,920 files / 232,889,943 bytes / `3e53f5265bfafac94f43d4165ae5f2e23fa758a16391f2b18464409ef2ebcec9`**, documents **61 / 5,881 / `af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`**; installed **1.0.1330.0** relaunched (7 processes). Pre-tag gates: public **1013/1013**, overlay **130**, validate **2 valid/31 warnings**, npm audit **0**. **No backend change; Services 0.6.4 remains live.** Implementation commits `6b633cfc`, record `2fd420df` (pushed main before release). Evidence top `Memory/LOCAL_MODEL_LOG.md` + `Development/CHANGELOG.md` Release 1.0.1330.

**Superseded pre-release note — EPIPE update dialog + unique/all-modifier Price Check (released as 1.0.1330):** implementation commit **`6b633cfc7822a8c08a1286d07de4da532bf80ce1`**. (1) **Update crash:** `src/main/stdio.js` guards stdout/stderr `error` listeners and `main.js` installs it at startup; reproduced unguarded closed-pipe exit1 EPIPE vs guarded exit0. (2) **Unique modifiers:** every resolved modifier row starts ticked for uniques in both games, including fixed/implicit/presence/granted-skill rows; user can still untick. Supplied Horror's Flight: Raven-Touched + Fear Incarnate presence rows enabled/sent; Grip: implicit enabled. Removed misleading unique-pool warning chips; skill/veiled placeholder lines no longer counted unknown. (3) **Unrevealed Abyss modifiers:** visible editable rows `2 Unrevealed Prefix Modifiers` / `2 Unrevealed Suffix Modifiers` (real `pseudo.pseudo_number_of_unrevealed_*` ids), sent with `misc.veiled=true`; no hidden count injection and unticking works. Verified **1013/1013**, overlay **130**, validate **2 valid/31 warnings**, diff clean; source smoke clean retry **SMOKE_OK, 0 renderer errors, priceAgnarRunesOk true** (attempt1 one unrelated Sanguar bulk toast timing flake). User state backup `.smoke/state-backup-unique-modifiers-pre-smoke` (appdata 4918 / 232,866,298 / `102c74702ad8c09bba14dd4d5795767cd91a62440caafbf9d42144c6c972d3e2`; docs 61 / 5,881 / `af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`) restored hash-exact, installed 1.0.1329 relaunched. No backend change. This pre-release record is superseded by the current 1.0.1330 release above.

**Previous release — Nyxih 1.0.1329 (2026-12-30):** PoE2 passive-tree names, effect text and icons now match each class and ascendancy, including Shadow's **Weak Points**, chosen attribute nodes and selected variants; refreshed official 1.0.1 layout (5,458 nodes / 5,677 edges / 2,054 groups) and rebuilt option icons/overlays. Release commit **`a4868936c01c4546bae945169469e67ef4d13277`**, annotated tag **`v1.0.1329`** object **`3948249716569d9a59093b9a6577a14d4dd1ed6d`**; CI **52784994549** success; published **2026-12-30T15:56:58Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1329>. Assets: setup **201,759,239 bytes**, SHA-512 `vb7szxLFyd2sUsUd6ztY2HI/LmujTKcpWfGgNzDZL6igPA9A2iObhVQHHXgAPNvqj/M9Y9kvi9yJ8B9m3scAqQ==` matches latest.yml; portable **184,099,137** (MZ); blockmap **210,702**; latest.yml **348**; four strict attestations passed; custom player notes published and body matched; all release/tag URLs 200. Installed downloaded CI setup silently (exit0): product **1.0.1329.0** / file **1.0.1329**; packaged source + Atlas + changed passive files **626/626**, 0 diffs. Post-bump source smoke `--skip-lens-focus`: **SMOKE_OK, 0 renderer errors**; installed smoke exit0 **SMOKE_OK, 128 captures, 0 renderer errors**, atlasStrategiesUiOk/atlasChoiceIconOk true, stderr 300 expected notices. Both smokes used the known-good 1.0.1328 pre-release Atlas baseline because the real active plan allocates node30270 and trips the unrelated harness `Allocate path` assertion; restored real state hash-exact from `.smoke/state-backup-1.0.1329-pre-release`: appdata **4,909 files / 232,486,597 bytes / `e6a0f2247600a7cecdfd8bedc4770ca6df302f6df65c13a1e59ea2fb0c44fc15`**, documents **61 / 5,881 / `af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`**; installed **1.0.1329.0** relaunched (7 processes). Pre-tag gates: public **1009/1009**, overlay **130**, validate **2 valid/31 warnings**, npm audit **0**. **No backend change; Services 0.6.4 remains live.** Evidence in top `Memory/LOCAL_MODEL_LOG.md` + `Development/CHANGELOG.md` Release 1.0.1329.

**Superseded pre-release note — PoE2 passive-tree class options (now released as 1.0.1329):** user reported many wrong names/nodes/icons, e.g. Shadow's **Weak Points** showing **Essence of the Storm** and Storm Weaver art. Root cause: the tree was built from GGG's public export only, which lacks PoB2's 175 class/ascendancy-switchable options (plus 21 player variants and 305 attribute choices). Implementation commit **`860c68c6914a6ab06a96124fbdd5c065bede9b20`**: refreshed official export to 1.0.1 (**5,458 named nodes / 5,677 edges / 2,054 groups**), builder uses installed PoB2 0.23.1 names/icons/overlays/ascendancy, new `data/poe2/passive-tree-node-options.json`, new `src/renderer/js/passive-tree-options.js`, PoB XML Overrides parsing, rebuilt icon/overlay atlas; cleaned GGG markup (`[Jewel] Socket`, `<underline>`). Shadow sample resolves 36479 → Weak Points with screenshot-matching stats/icon and 9 more class nodes; local Ranger's 39 attribute picks resolve. All-class audit: **10 classes + 27 ascendancies**, **37 contexts**, 0 resolver mismatches, 0 missing replacement icons; switchable keys belong to Huntress/Warrior/Duelist/Druid/Witch/Shadow plus Abyssal Lich (the other four classes have no class-key entries in PoB2's table). **1009/1009 tests** including every-selector regression, overlay **130**, validate **2 valid/31 warnings**, diff clean. Source smoke passed **SMOKE_OK / 0 renderer errors** only after temporarily installing the known-good pre-release Atlas baseline because the real active Atlas plan has node 30270 already allocated and trips the unrelated `Allocate path` harness assertion; real state restored hash-exact (appdata 4912 / 232,430,166 / `c6086e83d40f7b3c52f434be0310d110d2df3c2685dc737fc78f72cea7415995`; docs 61 / 5,881 / `af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`) from `.smoke/state-backup-poe2-tree-pre-smoke`. This pre-release record is superseded by the current 1.0.1329 release above. No backend change.

**New-chat starting point:** read **`Memory/NEXT_CHAT_PROMPT.md`**. It is the complete self-contained brief for the paused Farming Plans / PoE1 Atlas work, including current Git/release state, completed vs pending items and exact next steps.

**Previous release — Nyxih 1.0.1328 (2026-12-30):** matte P/S affix markers in Farming Plans and Regex Builder (only where type metadata exists), safe Bold/Italic/Underline formatting in the shared note window and Atlas description editors/Public rendering (Build notes stay read-only), local Path of Building-folder Remove (hides in Nyxih only; original XML untouched), Mobalytics native-tree parser repair kept behind the permission gate, and **automatic Mobalytics/Maxroll/poe.ninja imports disabled pending permission** with brand wording removed from UI. Direct Path of Building code/XML, SolvedExile links/codes and pobb.in via its owner-documented `/raw` API remain enabled. Release commit **`54d4567f3cfa5c9dc9112cab58256cb833c9bc8f`**, annotated tag **v1.0.1328** object **`31ea0395408d4473655c67f2d21b2a8ef8f763ca`**; CI **52723570551** success, published 2026-12-30T09:48:24Z at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1328>. Assets: setup **201,598,370 bytes** SHA-512 `pn/fpEQ1r4EoUtqAitJpiootMlQSyJiPqRukQqk8G9BnZViwqv+yZVh6hx76QOjnibhBk5gmVlcmh9huhwtZ/A==` matches latest.yml, portable **183,944,198** MZ, blockmap **210,596**, latest.yml **348**; four strict attestations; notes live; URLs 200. Installed **1.0.1328.0**/file **1.0.1328**; packaged compare **622/622**,0 diffs; installed smoke exit0 **SMOKE_OK,128 captures,0 renderer errors**, stderr300 expected registry notices; public **1004/1004**, overlay **130**, data 2 valid/31 warnings, npm audit0; post-bump source smoke **SMOKE_OK128/0**. Backup `.smoke/state-backup-1.0.1328-pre-release`: appdata4,894/228,094,475 bytes/hash`eb7c815d298f6b70480cf7e72a401e1118a5781b11f4f69d710948fe987adb06`, docs61/5,881/`af3ea80b83e52bd87a9112647694e712fad3a198f6bbbf6612390aec69c95579`; restored hash-exact after source and installed smoke; installed1.0.1328.0 relaunched8 processes. **No backend changes; Services 0.6.4 remains live.** Full details in `Development/CHANGELOG.md` Release1.0.1328 and top `Memory/LOCAL_MODEL_LOG.md`.

**Previous release — Nyxih 1.0.1327 (2026-12-30):** Public Plans fixes (bottom Atlas league picker menu, real server league/range/liked filtering in the Services bridge, own public listing **Update public listing** in detail+Share without removing) and **Services 0.6.4**: carry base allowance 0–5, real joined-member set from accepted/invited buyer **party** joins/leaves only (area/offline ignored), accept/invite never reserve, auto-hide full carries, reusable same-listing Repost with fresh hour/no30min cooldown. Worker **`cf6e3574-6218-4437-9392-a1d4db7f22c9`**, migration `0010_carry_party_spots_repost.sql`, backup223,868,387 bytes SHA-256`C5D525FF11A2C0195753F78F4A77E392B0F88979114C51A59BADA627A909FFA9`; `/health`+`/meta`0.6.4; backend28/28, online20/20, focused 5-identity live carry smoke passed and cleaned (6 listings/0 joined/3 public remain). Public release commit **`d79ef372fefe0e8f7b49abdedb27b69d122c1edc`**, annotated tag v1.0.1327 object `275909d674f5a060d8b11b97e434f9e2693ac1e7`, CI **52700711471** success, published2026-12-30T07:16:01Z at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1327>. Assets: setup201,592,180 bytes SHA-512`bu1Sp5VWpIIVBPmS1+Jv4kkEjNig/F5qxZAG/snZmIz45LFOXJhtapobo9kw3+NYFEPUBebkMnZY5S6i1YKenw==` matches latest.yml, portable183,938,540 MZ, blockmap210,697, latest.yml348; 4 strict attestations; notes live; URLs200. Installed **1.0.1327.0**/file1.0.1327; packaged compare **621/621**,0diffs; installed smoke exit0 **SMOKE_OK,128 captures,0 renderer errors**, all Atlas/Services flags true; public995/995, overlay130, data2valid/31warnings, audit0; post-bump source smoke128/0. Backup `.smoke/state-backup-1.0.1327-pre-release`: appdata4,886/227,795,539 bytes/hash`32e0dd57788a12f089229f8c7f9e7947142af4533ca53326e69fa960cb4f68e7`, docs61/5,881/`e295bbc835524f2584e015477d07167ce4fe2e57070d187b827042a50ea2a333`; restored hash-exact and installed1.0.1327 relaunched (7 processes). Full details in `Development/CHANGELOG.md` Release1.0.1327 and top `Memory/LOCAL_MODEL_LOG.md`.

**Previous release — Nyxih 1.0.1326 (2026-12-30):** Public Plans redesign (two-line read-only `Liked N` list, description-first detail, like only after a linked local copy, Most Liked 7/14/28-day ranges + league filter, update copy in place), 1200-char description editor and league selectors, Nyxih-blue confirmation dialogs, assisted installer folder prompt, Nyxih-blue update splash/header/sidebar, and **Nyxih Companion** header subtitle. **Services 0.6.3 is deployed** (Worker `d2baa75b-7b53-4e6d-bb3c-358795a5ca06`, migrations `0008_public_plan_likes.sql` + `0009_public_plan_league_backfill.sql`, backup218,587,830 bytes). Migration0009 backfills the three pre-selector public plans to `Conquerors of Wraeclast`; default league-filtered feed now returns3. Release commit **`52f59b37ff3d8f7695c82569d2c09b6e98115b8a`**, annotated tag **v1.0.1326** object `30454199d8f116b2cc80d2a66384fe5071a201c2`, CI **52658981723** success, published **2026-12-30T02:04:14Z** at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1326>. Assets: setup **201,588,561** bytes SHA-512 `3NuN78i+CRSsM3yzySwi0N24rELZVsKhbVpHIm6e6gyMrhY0M8uCd9jv0vfWNxGvUtP0i0ijpdhRcPRyAJrX6Q==` matches latest.yml; portable **183,933,047** MZ; blockmap **210,634**; latest.yml **348**; four strict attestations, custom notes published, URLs200. Installed **1.0.1326.0** (product1.0.1326.0/file1.0.1326); **621/621** normalized packaged source+Atlas data files matched, 0 diffs; installed smoke first attempt **SMOKE_OK, 127 captures, 0 renderer errors**, Price254/67ms, stderr300 expected notices, all Atlas flags plus searchFolderShare/warAtlas true. Final pre-tag gates **995/995** public + **27/27** backend, overlay130, data2valid/31warnings, npm audit0, notes/diff clean; post-bump source smoke **SMOKE_OK 127/0**. Fresh backup `.smoke/state-backup-1.0.1326-pre-release`: appdata4,839 files/221,558,799 bytes/`73eacadac202c96570d90006db9f7308fa704a0850be722881039c022682a0a1`, docs61/5,881/`56a327f757a3c504387a7d57f8b9da0bafcb7fea6088efc436b884cf29d36b07`; restored hash-exact after source and installed smoke; installed **1.0.1326.0** relaunched (8 processes). Full records in `Development/CHANGELOG.md` Release1.0.1326 and top `Memory/LOCAL_MODEL_LOG.md`.

**Previous release — Nyxih 1.0.1325 (2026-12-30):** official **PoE 1 3.30 Atlas** support + corrected **PoE 2 Atlas artwork**; release commit **5a6d7a8368aa4f4e3f70dde6cbfff29f7fec5d82**, tag v1.0.1325, CI52644868810, published00:26:04UTC. See lower historical paragraph and CHANGELOG.

**Pre-release snapshot (superseded by the current 1.0.1326 paragraph above):** The selector, per-game plans, PoE 1 3.30 official tree/art, 150-point budget, public/code/share handling, root start-art fix and the 48-node/155-option chosen-icon correction were built and verified before the 1.0.1325 release; see `Development/CHANGELOG.md` for its installed result and evidence.

**Superseded pre-release note — Public Plans redesign (later deployed/released as 1.0.1326; see top paragraph):** public commits **99ab49ca6692a2fc55fcff6c764e8698eb22b050** and **2b405efe5836a134c0528ce58fb2344b54c61b15**; private backend **9523c58b07e8c2c2900340506c7b9dd4dbb84373** (0.6.3). All those changes are now in the installed 1.0.1326.0 and live Services 0.6.3 above; this paragraph is retained only for the earlier review state.

**Earlier 2026-12-30 snapshot — PoE 1 Atlas + root artwork (superseded by the paragraph above for counts and extra artwork fixes):** Farming Plans now has an in-panel `Path of Exile 1` / `Path of Exile 2` selector. PoE 1 uses the pinned official GGG 3.30.0c export (1,118 nodes / 1,052 edges, root 29045, 149 non-allocatable mastery markers, **150-point budget enforced**) with `data/poe1/atlas/normalized.json`, localized official sprite sheets under `src/renderer/assets/atlas-art-poe1/`, and its own per-game plans/active selection; existing plans migrate to PoE 2. Public plan/code/share flows pick the matching graph by game/patch, PoE 2-only Master/Waystones/Tablets setup is hidden in PoE 1, and no PoE 2 wheel names are invented for PoE 1. The PoE 2 wrong/repeated subtree-start art was fixed: all seven roots now use their distinct official `subtrees[].icon` images (previous generic `masteryblank` + passive frame removed); rebuilding from live ExileDB 1.0.1.2.2 changed only those seven node icons and added `art.startIcons`. Verification: **991/991**, overlay **130**, data **2 valid/31 warnings**, audit **0**, diff clean; source smoke **SMOKE_OK, 123 captures, 0 renderer errors**, `atlasPoe1Ok/atlasStrategiesUiOk/atlasDeleteOk/atlasPlansRestoredOk` all true using supported `--skip-lens-focus` after a non-skip run hit only known `lensRestored` flake. State backup `.smoke/state-backup-20261230-poe1atlas-presmoke` (appdata 4,825 files / 220,036,514 bytes / `49ddde1604ce5f8eaf3fd815c5e67a6e849dae2e1c1bdf78fd9b4d95e523d61b`; documents 61 / 5,881 / `add455f7a6605f867f071ec118ac9c582812921a98c70365a6c0d46c8578e298`) restored exact after both smoke runs and installed 1.0.1324.0 relaunched (7 processes). Implementation commit **e57afbff22d0fd8499d7d7da702788daebaa8c33** (unreleased/pushed main). **No version bump, release, tag or install of the new work; user approval still required before releasing.** The older paragraphs below are prior state.

**In progress — Farming Plans tablet affix budgets (2026-12-29, unreleased):** user requested rare-tablet 2-prefix/2-suffix enforcement with P/S badges in mandatory/picker, optional renamed extra and treated as any-one-matches only where a free slot type remains, plus Trade above Farming Plans. Implemented `atlas-farming-core.js` and wired atlas UI/query/regex. Catalog now classifies all97 tablet tokens (13 prefix,84 suffix; 73 observed from live GGG P/S tiers, remaining24 suffix-specific tokens classified suffix). Mandatory AND, optional `count min1`; picker filtering and disabled add at full budget; invalid stored optional chips marked no-slot/not searched. Trade raise now re-lifts at180/550/1100ms and releases2200ms. Tests atlas/currency-style25/25; full984 shows983 pass with only unrelated live price-rarity test blocked by GGG rate-limit cooldown following probe. No release. **Still to do:** PoE1 farming/Atlas tree with its own data; correct wrong/repeated Atlas background images. This paragraph supersedes older top release for in-progress work.
**PoE1 Atlas data findings (round5):** local `.tools/poe1-data-current/passive_skill_trees/Atlas.json` and sibling AtlasCurrentLeague are game export **3.27.0**, stale; do not wire. Current candidate downloaded to ignored `.smoke/poe1-atlas-3.30-candidate.json` (+README) from https://github.com/trigun0x2/atlast-tree-3.30. Validated1116 nodes,1050 symmetric undirected edges via each node's `c`,968 reachable incl start id29045,149 unallocatable mastery region markers. Types normal731,notable213,keystone18,mastery149,wormhole4,start1. Compact node schema `{n,t,x,y,g,o,s,R,i,c,...}`; `sheets` skills/mastery/frame/groupBg and assets need convert/provenance. Not integrated; need converter+art manifest+UI support then background art audit.

**Last updated:** 2026-12-29 23:39 Europe/Budapest
**Current release:** **Nyxih 1.0.1324** — removed the unsolicited Price Check roll-comparison UI and fixed exact unique minimums being overwritten after listings load. **Services backend 0.6.2 remains deployed; no backend change.** User objected to the grey “Roll comparison — actual / possible” block and listing roll-direction labels, and to Rite of Passage reverting from exact12 to11 after fetch. Approved this corrective release/install.
**Roll comparison removed:** Price Check now renders only actual modifier filters/listings again. Removed renderer roll-summary block, per-listing “printed rolls higher/lower/mixed” labels, CSS, `comparable-rolls.js`, `result.comparableRolls`, `listing.rollComparison`, and unique-pool roll-rating arrays/summary. Regression asserts no such UI or result data remains; `docs/VALUATION_ENGINE.md` updated. Price Check’s real features and data mapping are unchanged.
**Exact unique minimum fixed:** preview had exact unique roll12, but post-fetch `augmentUniqueBounds()` overwrote it with band default11 and max20. `keepRollDefault` now also includes `filter.uniqueExact === true`; bounds remain internal facts, final minimum stays12 and max stays blank. Direct regression drives Rite through augmentation with fetched bounds{min10,max20}. Implementation commit **2bc6a4dc**.
**Verification/release record:** full **978/978**, overlay130, data2valid31warn, npm0, notes/diff. Source smoke **SMOKE_OK121 captures0 errors**, Price224/56ms using supported skip-lens. Installed **1.0.1324.0**; normalized packaged client/intelligence/views-price/views-css match source/package1324 and removed comparable file absent. Installed smoke final **SMOKE_OK121/0**, stderr300, Price245/48ms using skip-lens after lens-only flakes and one transient Atlas check (fourth attempt clean); price trap/Agnar/unique/recipe/Atlas flags true. Fresh backup `.smoke/state-backup-1.0.1324-pre-release`: appdata4824/220,020,271 bytes aggregate `fc700a685837cf36c078e77c1efe1a146e7809e96440a652755ab60c620f3567`; docs61/5881 aggregate `52d27ef61384da141a84b93b56f8ff714b56478d5d7e32ac5d596a6dd6ce53ff`; restored exact after source smoke/every installed attempt/final, installed1.0.1324.0 relaunched8 processes. Release commit **a020fe40c4c7c8add21a44f6b9e54e90f4e7a20f**, annotated tag **v1.0.1324** (`5d5a0b32fd897f80d20fda039e7d7b6e5b3f4a1a`), CI **52625882303** success, published2026-12-29T22:23:35Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1324>. Assets setup193,822,299 SHA512 `DlRcyKG350+pPCE4wa9tbSzQTOJBvnEZrjmW3dUJHIFXFLQSItHmn54MbN/hDRcXsufnsIS/mrBkAxlSOXblOQ==` matches latest.yml, portable176,298,304, blockmap203,347, latest348; four strict attestations, notes match. Evidence `.smoke/full-test-1.0.1324.log`, `.smoke/source-smoke-1.0.1324.log`, `.smoke/installed-smoke-1.0.1324-report.json`, `.smoke/installed-smoke-1.0.1324-report.err.log`, `.smoke/release-1.0.1324/`, `.smoke/release-view-1.0.1324-final.json`, `.smoke/ci-run-1.0.1324.json`. Open items: no new known defects; prior code-signing/GGG and Expedition wording notes remain.
**Previous release record (1.0.1323):**
**Last updated:** 2026-12-29 23:08 Europe/Budapest
**Current release:** **Nyxih 1.0.1323** — Rite of Passage recognition and rare roll defaults. **Services backend 0.6.2 remains deployed; no backend change.** User reported Rite of Passage showed false “not recognised” pool warnings and requested a 5%-below rare default with T1 exact; clarified relative/rounded-down for both games' ordinary rare gear, actual unique modifiers only, fixed rows visible/unticked and variable or multi-outcome rows ticked. Approved release/install.
**Rite of Passage / unique rows:** copied Golden Charm resolves its actual fixed base implicit `Used when you kill a Rare or Unique enemy` to `implicit.stat_4010341289` and the selected `Possessed by Spirit Of The Serpent for 12(10-20) seconds on use` to `explicit.stat_3181677174`; both are searchable rows, implicit unticked by default, Serpent ticked with exact unique roll 12. Unused alternate Spirit outcomes are neither listed nor warned about. Unique-pool validation ignores implicits and uses the actual matched outcome's mappings for completeness, removing both false warning chips. PoE2 fixed actual implicit/explicit/presence rows stay visible but unticked; variable numeric/choice/optionized outcomes and Vaal-altered numeric rows tick.
**Rare defaults:** ordinary rare gear in both games uses relative 5% below the roll rounded down (`floor(roll×0.95)` at normal precision; 92→87,17→16,12→11), including pseudo totals, rune/enchantment rows and numeric DPS/defence properties, not clamped to the tier band. T1 exact; uniques/Magic keep existing rules; maps/waystones/tablets/relics/gems excluded. Renderer level tooltip now explains T1/unique exact vs lower rare 5% floor.
**Verification/release record:** public **980/980** incl Rite and rare-default regressions, overlay130, data2valid31warn, npm0, notes/diff. Source smoke **SMOKE_OK121 captures0 errors**, stderr300, Price216/46ms via supported `--skip-lens-focus` after three lens-only flakes. Installed **1.0.1323.0**, normalized packaged `client.js`/`intelligence.js`/`views/price.js` match source/package version1323. Installed smoke **SMOKE_OK121/0**, stderr300, Price244/53ms via supported skip-lens after lens flakes and external hotkey-conflict retries; price trap/Agnar/unique/recipe/Atlas flags green. Fresh backup `.smoke/state-backup-1.0.1323-pre-install`: appdata4823 files/221,270,317 bytes aggregate `bdcbde29430ceae467d5eef58033678be6f046b4af6af04af78dd799045a415a`; docs61/5,881 aggregate `52d27ef61384da141a84b93b56f8ff714b56478d5d7e32ac5d596a6dd6ce53ff`; restored exact after each attempt and final, installed1.0.1323.0 relaunched8 processes. Release commit **702778452aa599831f40aefd03aed3c8108d2a67**, annotated tag **v1.0.1323** (`eb4c589e658bcc9c1194e350bcfabb050bb9e24f`), CI **52619359452** success, published2026-12-29T21:43:41Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1323>. Assets setup193,824,218 SHA512 `sVoNUPGyC/wP4Xi4/r5buCAhHFYR7TPd5Gmc//8026wnLAdjgMvidFJNLmYbJ09byTxnu1jFTVcRnsXilkKBIw==` matches latest.yml, portable176,301,602, blockmap203,317, latest348; four strict host/workflow/tag attestations, notes match. Evidence `.smoke/full-test-1.0.1323.log`, `.smoke/source-smoke-1.0.1323-final.log`, `.smoke/installed-smoke-1.0.1323-report.json`, `.smoke/installed-smoke-1.0.1323-report.err.log`, `.smoke/release-1.0.1323/`, `.smoke/release-view-1.0.1323-final.json`, `.smoke/ci-run-1.0.1323.json`.
**Open items:** none new. Earlier known code-signing/GGG-compliance notes and missing Expedition wording remain. Preserve pre-install backup; user state restored exact and current installed app is1.0.1323.0.

**Superseded pre-release note (2026-12-29):** Rite of Passage Price Check fix plus rare roll defaults, commit **`4009a9b68ea3b2223a739e4fe06a0659fb04e762`** pushed. Rite now lists its actual fixed base implicit as a searchable unticked row and its selected Serpent outcome ticked exact at 12; unique-pool checks ignore base implicits and evaluate only outcomes on this item, removing both false warning chips. Fixed actual PoE2 unique modifiers are visible unticked; variable numeric and choice/optionized rows tick. Ordinary rare gear in both games now defaults each numeric row to floor(roll×0.95), including pseudo/rune rows and numeric properties; T1 exact, uniques/Magic/endgame items otherwise unchanged. Tests **980/980**, overlay130, data2valid31warn, audit0, source smoke **SMOKE_OK 121 captures 0 errors** with `--skip-lens-focus` after three lens-only flakes. Fresh backup `.smoke/state-backup-pre-rite-rare5` restored hash-exact (appdata4824 files /221,312,320 bytes aggregate `94c3aedee67e5e0ab3e70b77574c6e3739a064a1eec6a50bdc1bae57ef1dd6f3`; docs61 /5,881 aggregate `52d27ef61384da141a84b93b56f8ff714b56478d5d7e32ac5d596a6dd6ce53ff`), installed1.0.1322 relaunched. **No version bump or release build yet; needs user approval to cut/install.**

**Last updated:** 2026-12-29 22:20 Europe/Budapest
**Current release:** **Nyxih 1.0.1322** — Regex Builder categories open as a clean blank new regex; Templates hidden behind a compact title-row picker. **Services backend 0.6.2 remains deployed; no backend change.** User found the19-card read-only Tablet page overwhelming and requested all categories start empty as new; approved release/install.
**Clean default/picker:** state.showPresets default false and reset false on category/start-new/loaded saved regex/game switches. renderMain emits presetsHtml only when showPresets true. All categories share this. Existing blank state logic stays. Title row adds right-aligned pill `#rb-template-toggle` with `Templates <count>` and aria-expanded only when active.presets.length; sits before help. Click toggles state and renderMain. state.presetGroup now defaults/resets to `'Universal'` (first named group) instead of all: open Tablets shows tabs + only2 Universal cards; All recipes tab intentionally19. Other category preset lists remain under same picker (legacy presets editable). Clicking any preset sets showPresets=false; chosen template fills page cleanly and locked/read-only or legacy behavior continues. presetGroup persists while toggling, reset on lifecycle. `.rb-template-toggle` theme-token pill; b count inherits color weight600.
**Verification/release record:** public **975/975**, overlay130, data2valid31warn,npm0,notes/diff. Source smoke final clean retry after known lens focus flake **SMOKE_OK**, **121 captures**, **0 renderer errors**, regexRecipeOk true. New `regex-builder-category-default` capture shows Tablets default0 cards/tabs/no lock, Save regex,97 Want+97 Avoid, enabled fields, exact `"Tablet"`8/250; title button Templates19 aria-expandedfalse. Toggle→Universal active2 cards, All→19, Ritual→4 read-only cards; choosing Jackpot+support closes picker aria-expandedfalse/cards0. Previous locked/Edit copy/manual Add/Save copy checks all still green. Installed CI **1.0.1322.0**, normalized packaged regex-builder-window/CSS/main match source. Source first run recipe/default true but unrelated lens focus-poll flake then retry pass. Installed smoke attempt1 checks passed stderr23,763 transient external hotkey conflicts; attempt2 clean exit0 **SMOKE_OK121/0**, regexRecipeOk/atlasStrategiesUiOk/atlasPlansRestoredOk true, stderr300. Fresh backup `.smoke/state-backup-1.0.1322-pre-smoke`4879 files/219,351,638 bytes; appdata4818 manifest`ed9655b973dc56d37a56e699bdff157b4ed73ef523968effb704bffee9a67c94`, docs61 manifest`122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`; restored exact and installed1.0.1322.0 relaunched8 processes. Release commit **2301bd5e38ac807aa44b71378f6d74b2145f9394**, annotated tag **v1.0.1322** (`33e26f94bb04cffcf0cbf6dcb7307d86bb7915b3`), CI **52594835339** success, published2026-12-29T19:23:36Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1322>. Assets setup193,822,904 SHA512`lVIEn6dbBAVGutXbtLtz+Andk6TcgfnEsISco+Jzr9MxQikei0qypsKqfEZBiZEZLX7yJIp5ZA3tE8y1umt01w==` matches latest.yml, portable176,299,963, blockmap203,437, latest348; four strict attest, notes published. Evidence `.smoke/full-test-1.0.1322.log`, `.smoke/source-smoke-1.0.1322-final.log`, `.smoke/installed-smoke-1.0.1322-report.json`, `.smoke/release-1.0.1322/`, `.smoke/release-view-1.0.1322.json`, `.smoke/ci-watch-1.0.1322.log`, `.smoke/nyxih-regex-builder-category-default.png`.
**Open items:** user asked clean empty default, not further template UI changes. Built-in immutable model and group Add targets remain. Manual group rename/reorder/delete-group still absent; earlier code-signing/GGG and missing Expedition wording notes remain.

**Last updated:** 2026-12-29 19:48 Europe/Budapest
**Current release:** **Nyxih 1.0.1321** — built-in Tablet recipes are immutable; Save copy / Edit a copy create user-owned editable copies. **Services backend 0.6.2 remains deployed; no backend change.** User requested that defaults never be edited by mistake, only saved, with Edit creating a separate editable copy; approved release/install.
**Immutable template model:** `templatePreset(preset)` = built-in `wantGroups` recipe. `presetHtml` marks all19 as `is-template` with `.rb-preset-lock` `Read-only template`, tooltip and data-preset unchanged. Preset click sets `state.templateLocked=true`, `copySource=''`, clears `editingId/editingName/name` for built-ins so Save can't overwrite an old saved regex. Locked top banner (`rb-template-lock-bar`) says original never changes, offers Save copy / Edit a copy. All model controls disabled: `input[data-core], #rb-base, #rb-name, [data-type], [data-affix-mode], [data-quick-avoid], [data-socket], #rb-custom`; Clear all disabled; available rows render `.rb-affix-lock` Locked text and no Add/Want/Avoid; selected rows omit ×, any target buttons and group-target buttons. Search/Hide T17 view remain; Copy works. State resets on category/start-new/loaded saved regex/game switch and ordinary presets. `templateLocked`/`copySource` added state.
**Save/Edit copy:** `editTemplateCopy()` only when locked: name `state.name.trim() || autoName()` plus ` (copy)` max80, sets `templateLocked=false`, `copySource=preset.label`, clears `preset`/`editingId`, renders, notes original unchanged. Copy banner says new copy of template, original unchanged, Save keeps copy. Save handler sets `savingTemplateCopy = templateLocked || Boolean(copySource)`; when true (direct Save copy or first save of edited copy) it omits payload.id, saves via existing library, then sets editingId to result.id, name/editingName, clears lock/copySource/preset, renderAll and notes “Saved an editable copy…”. Subsequent saves are normal Update regex of that user copy. Built-in source never written. Direct Save copy smoke creates new regex file exact original59-char body and switches to editing saved regex.
**Tests/release record:** public **975/975** incl new UI test locked markup vs old presets, editTemplateCopy naming/unlock/no double click, static lock controls/save binding. Overlay130, validate data2valid31warn,npm0, notes/diff pass. Source smoke final **SMOKE_OK**, **120 captures**, **0 renderer errors**, `regexRecipeOk:true`: locked state verified lock banner,4 filtered/4 read-only labels,97 locked rows, no Add/Remove/targets, core/type/mode disabled and name disabled,59-char preview. Edit a copy verified copy banner, `Tablets · Jackpot + support (copy)`, no active preset,97 Add buttons/5 disabled,5 remove buttons,1 OR target, enabled core/types/modes; manual OR Add then Required Add flow remains green. Reload template lock reset; Save copy created new file and UI Editing saved regex/Update regex with canonical name,97 Add/5 disabled. New `.smoke/nyxih-regex-builder-tablet-template-locked.png` and refreshed `.smoke/nyxih-regex-builder-tablet-recipes.png`, `.smoke/...-recipe-edited.png`, inspected. Installed CI **1.0.1321.0**; packaged regex-builder-window/CSS/main normalized match. Installed smoke attempt1 clean exit0 **SMOKE_OK120/0**, recipe/atlas/plans true, stderr300. Fresh backup `.smoke/state-backup-1.0.1321-pre-smoke`4877 files/219,320,288 bytes; appdata4816 manifest`66582faedad45e5d364ec8b1904c3df2a6f48c1b1766beda47e8650cbaac76e0`, docs61 manifest`122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`; restored exact, installed1.0.1321.0 relaunched8 processes. Release commit **dbfb970ff038df6c47079de6e6b6b00c018fde76**, annotated tag **v1.0.1321** (`874f437b37a62f6c82a7a9f2b7f503082aa1939b`), CI **52586833225** success, published2026-12-29T18:39:10Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1321>. Assets setup193,822,400 SHA512`YwfhLTf2UBCHnjYXvrXee7nWBAGLaG6K4Vq/7GtY/W/9WI09wbhX7uCnnW0ie0e+ltFxAO4namdpti7pCrDzZA==` matches latest.yml, portable176,298,922, blockmap203,364, latest348; four strict attest, notes published. Evidence `.smoke/full-test-1.0.1321.log`, `.smoke/source-smoke-1.0.1321-final.log`, `.smoke/installed-smoke-1.0.1321-report.json`, `.smoke/release-1.0.1321/`, `.smoke/release-view-1.0.1321.json`, `.smoke/ci-watch-1.0.1321.log`.
**Open items:** Built-in immutability is UI/model locking, not a cryptographic or filesystem guarantee against external tampering; built-ins live in source presets and cannot be overwritten by Save/Edit actions. Manual group rename/reorder/delete-whole-group still absent. Earlier code-signing/GGG items and missing Expedition Verisium Remnant wording remain.

**Last updated:** 2026-12-29 19:05 Europe/Budapest
**Current release:** **Nyxih 1.0.1320** — four-mode regex grouping with manually editable Required / Any-one-matches buckets. **Services backend 0.6.2 remains deployed; no backend change.** User proposed adding Required and Any one matches beside All/Any and replacing grouped-mode Want/Avoid with Add; implemented and released with approval.
**Four modes + group roles:** `state.groupTarget` (`required`/`anyone`/empty flat), `state.anyGroupIndex`, each `affixGroups` entry `role:'required'|'any'`. `beginGroupEditing` freezes existing flat selection without changing regex: flat all→required singletons, flat any→one any group. Required/Any-one modes only choose where new Adds go; Required never rewrites existing OR group, Any-one keeps required groups. Flat All/Any still intentionally clears grouping. `addGroupedAffix(id)` in Required pushes a new singleton AND group; in Any-one appends to active OR group or creates first group. It ignores duplicates, removes Avoid for moved item. Click handler captures/restores `.rb-scroll` scrollTop around renderMain. Only grouped editing shows single `data-add-affix` button per Available row (`Add`, disabled `Added` when selected), no Want/Avoid; switching All/Any restores flat buttons. Quick avoid still above list.
**Added panel/role UI:** `wantedAffixGroups` now returns role/raw index; parser reconstructed groups set role any for joined terms, required for singleton terms. Any-one group stays any role even if reduced to one alternative. Renderer aggregates all required entries under one **Required** heading (`required`), keeps each OR group named with `any one matches`. Any-one headings include `.rb-group-target` button (`Add here` / active `Adding here`, data-target-affix-group); click sets Any-one target and index without changing regex, with scroll preserved. Recipe load defaults to first any group target (usually Any one matches active) else Required. Remove/X/Want/Avoid/quick avoid prune ids from group arrays; Clear all/category/start/game resets clear target/index. Grouped note/hint explain all required must match, any one under an OR heading suffices. CSS tokens for `.rb-seg-add`, `.rb-group-target`.
**Tests/release record:** public **974/974** (expanded UI tests four-mode target/freezing, addGroupedAffix required vs OR/no duplicates/first OR creation; core role stability, roundtrip). Overlay130, validate data2 valid31warn,npm0, notes/diff pass. Source smoke final **SMOKE_OK**, **119 captures**, **0 renderer errors**, `regexRecipeOk:true`: real DOM recipe shows Required + Omens/Tribute, Any one matches active/Adding here,97 Add buttons5 disabled, no Want/Avoid. Added token941003 into OR →6 wanted preview `"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri|to ga"`; switched Required target cleared; added token941115 →7 wanted separate Required row and preview `"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri|to ga" "effectiven"`78/250. Screenshots `.smoke/nyxih-regex-builder-tablet-recipes.png`, `.smoke/nyxih-regex-builder-tablet-recipe-edited.png`, visually inspected. Installed CI **1.0.1320.0**, normalized packaged core/window/CSS/main match source; installed smoke attempt1 exit0 **SMOKE_OK119/0**, recipe/atlas/plans restored true, stderr300. Fresh backup `.smoke/state-backup-1.0.1320-pre-smoke`4878 files/219,348,040 bytes; appdata4817 manifest`a8907b79eae111885a58dba105837fa9a8760f9db25e5476dbd5faeb2de2654`, docs61 manifest`122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`; restored exact after late cache/rate-limit flush; installed1.0.1320.0 relaunched8 processes. Release commit **6d51ccac2b457d9d13a70598ccee1adc305ecdf1**, annotated tag **v1.0.1320** (`327855e7b443fa66a5b876b1652ba59038b50f0a`), CI **52579809787** success, published2026-12-29T18:00:15Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1320>. Assets setup193,821,114 SHA512`Jp16NWSBDpgxhD00t/mKi9R5IL3gVH7y5/vYOvDVorMFfZWogglt9uphLBblw0br+ISMpAshYBKPGCZM8oBtew==`, portable176,296,743, blockmap203,308, latest348; four strict attest, notes published. Evidence `.smoke/full-test-1.0.1320.log`, `.smoke/source-smoke-1.0.1320-final.log`, `.smoke/installed-smoke-1.0.1320-report.json`, `.smoke/release-1.0.1320/`, `.smoke/release-view-1.0.1320.json`, `.smoke/ci-watch-1.0.1320.log`.
**Open items:** Manual group **renaming**, reordering, deleting a whole group, or drag/drop are not implemented. Users can add required singles and OR alternatives, choose among multiple OR groups, and remove individual modifiers; an emptied “Any one matches” group is removed visually but its empty target slot can be reused. If all items are removed the target mode may remain; Clear all resets. Earlier code-signing/GGG items and1.0.1319 notes about missing Expedition Verisium Remnant bundle wording remain.

**Last updated:** 2026-12-29 18:25 Europe/Budapest
**Current release:** **Nyxih 1.0.1319** — group-aware Regex Builder and 19 default Tablet recipes. **Services backend 0.6.2 remains deployed; no backend change.** User approved release after seeing the implemented grouped model.
**Regex generator/model:** `src/renderer/js/regex-core.js` exports `wantedAffixGroups(state)`. Explicit `state.affixGroups:[{label,ids}]` is an AND-of-OR rule set: `generateAffixRegex` emits one quoted alternation per group (members ORed), joined as normal AND terms; e.g. Ritual jackpot+support is `"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri"`. Legacy flat `mode:'any'` remains one OR group; `'all'` remains one required term per modifier. Manual wanted picks outside explicit groups append as `Also required` singleton groups; duplicate ids only count in the first group; nonexistent ids ignored. `parseSavedRegex`/`parseAffixTerm` records ids per wanted term and reconstructs explicit groups when multiple wanted quoted terms contain OR alternatives; one-OR-group and all-singletons still round-trip as flat Any/All. `wantedAffixGroups` metadata has `explicit` and labels for UI.
**19 default Tablet recipes:** replaced three old Rare shortcut presets in `POE2_CATEGORIES.tablet.presets` with grouped `wantGroups` data: Universal2, Ritual4, Delirium2, Breach3, Temple2, Abyss3, Expedition3. IDs are stable numeric modifiers from the bundled 97 Tablet token list (test asserts all exist). Highlights include Ritual Jackpot + any Omens/Tribute support, Ritual Omens+Tribute, Delirium reward+support, Breach jackpot+support, Hiveblood+Wombgifts pair, Temple Crystal+support, Abyss Rare Monsters+Monster Rarity and expanded rare package, Expedition Runic Remnants+support and Encased Boss+Rare Modifier. The user guide's Expedition “Surpassing Chance … Additional Verisium Remnant” wording is **not present** in the bundled current catalog; no nonexistent token/recipe was invented. Current verified “Surpassing chance to Duplicate Runic Monsters” is included as the alternative in Expedition strong/Runic recipes. Quantity presets do not claim high-roll filtering. Recipes set their Tablet type and do not force Rare.
**Recipe UI:** `regex-builder-window.js` imports `wantedAffixGroups`, keeps `state.affixGroups` + `state.presetGroup`; new `presetsHtml`, `presetHtml` active state/aria, `presetTokenGroups`, grouped `selectedAffixEntries` metadata, `selectedListHtml` `.rb-rule-group` headings with `required`/`any one matches`. Added pill tabs `data-preset-group` (All recipes + seven groups) filter the19 cards. Grouped mode shows `.rb-group-mode-note`, neither flat All/Any active. Clicking flat All/Any intentionally clears `affixGroups`, removes note and refreshes headings. Clear all resets groups; category/start-new/apply-loaded/game switches initialize/restore grouped state (saved regex labels become generic Required modifier/Any of these). CSS adds theme-token tabs, active card, rule headings/note. Existing two-column split/Any/All flat behavior preserved.
**Verification/release record:** public suite **973/973**; new `test/regex-tablet-recipes.test.mjs`4 tests plus expanded renderer UI/roundtrip tests; overlay130, validate data2valid31warn, npm audit0, notes/diff pass. Source smoke **SMOKE_OK118 captures0 renderer errors**, `regexRecipeOk:true`; captures `.smoke/nyxih-regex-builder-tablet-recipes.png` and `...-groups.png`, showing Ritual tab/four cards/active Jackpot+support, two headings, five editable wanted rows,59-char preview. Smoke needed transient game-profile switch to PoE2 because fixture appProfile was PoE1 and restored after; one unrelated lens hit-test flake passed retry. Installed CI setup **1.0.1319.0**, normalized packaged regex-core/window/CSS/main/atlas/rapid-buy-regex match source; installed smoke attempt1 clean exit0 **SMOKE_OK118/0**, regexRecipeOk/atlasStrategiesUiOk/atlasPlansRestoredOk/servicesMyListingsOk/servicesPostPublishOk true, stderr300. Fresh current-state backup `.smoke/state-backup-1.0.1319-release-pre-smoke`4880 files/219,617,818 bytes; appdata4819 manifest`4b660ca3f42924434bf9bdc2a719101e8f4d409b834ddb465f2a36ece7a7501b`, docs61 manifest`122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`; restored exact after waiting/correcting Electron cache flush, installed1.0.1319.0 relaunched (7 processes observed). Release commit **`c5bbb30a05fbf050d5c6ce4f4130a03a639adc52`**, annotated tag **v1.0.1319** (`5a18287bc929652ba4048107d4b7d6bdd17a96ad`), CI **52572538172** success, published2026-12-29T17:21:49Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1319>. Assets setup193,819,258 SHA512`qOmr/xExue1HJdF9ipND7gs3q4+vdgH/37ot2jxKWkhOtiTPlxeUrise6lwXIOD3ywSOI5GVgOltnWyrNcxddg==` matches latest.yml, portable176,295,148, blockmap203,363, latest348; four strict attest, notes published. Evidence `.smoke/full-test-1.0.1319.log`, `.smoke/source-smoke-1.0.1319-final.log`, `.smoke/installed-smoke-1.0.1319-report.json`, `.smoke/release-1.0.1319/`, `.smoke/release-view-1.0.1319.json`, `.smoke/ci-watch-1.0.1319.log`.
**Open items:** Expedition guide wording absent from current bundled data as above; numeric high-roll thresholds and “at least 2 of N” are not part of this boolean-group change. Earlier code-signing/GGG-compliance items remain.

**Last updated:** 2026-12-29 16:45 Europe/Budapest
**Current release:** **Nyxih 1.0.1318** — Share Farming Plan link/description/creator identity redesign, plus Rapid Buy Endgame Filter coverage in highlight regex. **Services backend 0.6.2 is deployed** (private repo commit `21efc19`; no migration). User approved both backend deploy and release.
**Share dialog:** `#atlas-share-link-row` is a flex row containing readonly single-line `#atlas-share-link` and inline `#atlas-share-copy` (`Copy link`); share mode hides `#atlas-code-text`/bottom `#atlas-code-apply`, while export/import still use them. Below are `#atlas-share-description` maxlength400, `#atlas-share-identity` sentence, and `#atlas-share-name-choice` checkbox `#atlas-share-ggg-name` whose line is `Use my GGG account name (<account>)`. Default identity sentence uses viewer's current GGG character; checked switches sentence to GGG account. Eligibility fetch consumes authenticated-only `viewer.character/gggAccount/displayName`. The chosen mode persists beside edit key as `share.useGggAccountName`; `atlas-store.normalizePlan` whitelist updated. Description is bound to `current.description`, persisted and synced to share payload via450ms debounce, on change/blur and before publish; captured pending timer still targets its original plan. Toggling name while already public calls `publishCurrentPlan({quiet:true})`, preserving publication timestamp and backend votes. `currentSharePayload()` shared by create/update/publish; description capped400. Source smoke includes new `atlas-share-dialog` capture and verifies same-line layout, input vs hidden textarea, max400, default sentence, checkbox account, local+shared description, GGG publish authorName, switch back while public, close.
**Services0.6.2 contract:** publish accepts optional boolean `useGggAccountName`; default author is `poe_character` then display name (custom display name no longer preferred); true uses exact stored `poe_account`, missing account409 `ggg_account_name_unavailable`; returns `authorNameMode:'character'|'ggg_account'`. Republish own still-public plan may update `author_name` without votes reset. Public list byline/search reads saved `author_name` snapshot; rename displayName no longer silently replaces chosen byline. `viewer` adds character/gggAccount/displayName only for authenticated optional user (empty anonymous). Bridge/main pass flag; smoke stub returns deterministic chosen names. Docs/tests private backend updated; live temp smoke verified default character, GGG switch, description update, viewer names, cleanup.
**Rapid Buy regex:** `openRapidBuy` forwards exact applied filters from `source.payload.filters` (normal/manual/saved) or `source.queryBody.query.filters` (imported Atlas/PriceCheck) as `filters`; main `rapidBuyState.filters`, renderer payload, and `state.filters` carry it; `highlightFor` passes it to `buildHighlightRegex`. Helper accepts flat `map_filters|key` entries and nested `map_filters.filters`, only active bounds/options. Adds listing-specific tooltip lines: tier from typeLine; Pack Size→Monster Pack Size; Monster Effectiveness; Waystone IIR→Item Rarity; Monster Rarity; Waystone Revives→`Revives.*n`; Waystone Drop Chance; `ultimatum_hint` option only when text contains it. Values escaped from listing preview property values, raw `[Key|Display]` names cleaned, missing/inactive skipped, filter terms prioritized within250 chars; returns `matchedFilters`; existing stats/fallback unchanged. Unit tests include all filtered Waystone copied tooltip regex match, wrong-roll rejection, nested/inactive, runtime propagation.
**Verification/release record:** public suite **966/966**, overlay **130**, validate:data2 valid31 warnings, npm audit0, notes/diff pass. Source smoke final **SMOKE_OK116 captures0 renderer errors**, `atlasStrategiesUiOk:true`; installed CI setup **1.0.1318.0**, normalized packaged main/live-bridge/search/rapid-buy/regex/atlas/html/css/atlas-store/preload/ipc all match source. Installed smoke attempts1/2 passed checks but stderr transient external hotkey conflicts3,629 then GitHub update-feed HTTP/2 refusal23,381; clean attempt3 exit0 **SMOKE_OK116/0**, atlasStrategiesUiOk/atlasPlansRestoredOk/servicesMyListingsOk/servicesPostPublishOk true, stderr300. Current state restored exact from `.smoke/state-backup-1.0.1318-pre-smoke`:4,905 files/224,574,003 bytes; appdata4,844 manifest`783e3383484d6d18b423c6f846b8888be4e2b69ffff90ee3546127d908fc261f`, docs61 manifest`122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`; installed1.0.1318.0 relaunched8 processes. Release commit **`9e5c9db1cbd5703966e3fd68d7f3933cb0dc3df8`**, annotated tag **v1.0.1318** (`3e03cea0be21dd9ddaf69ff430e241a91c29b3f4`), CI **52550648946** success, published2026-12-29T15:25:18Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1318>. Assets setup193,815,944 SHA512`f2ufwh130BmSmKzny5f040v4EcFuM+KkOlGlFYoBaqQjzkJ1KqK2Es2zbpKL0cVZmorGs2cSaBViA78xQ25u8A==` matches latest.yml; portable176,292,712; blockmap203,293; latest348; four strict attestations with tag/commit/workflow. Notes customized/published. Evidence `.smoke/full-test-1.0.1318.log`, `.smoke/source-smoke-1.0.1318-final.log`, `.smoke/installed-smoke-1.0.1318-report.json`, `.smoke/release-1.0.1318/`, `.smoke/release-view-1.0.1318.json`, `.smoke/ci-watch-1.0.1318.log`, `.smoke/nyxih-atlas-share-dialog.png`, `.smoke/services-test-0.6.2.log`, `.smoke/live-public-plan-byline.log`.
**Open items:** Earlier known code-signing/GGG-compliance items remain. Public byline snapshot now intentionally does not follow later display-name edits; toggle/republish with the chosen mode updates it. Existing older public rows retain their stored old author_name until republished with character or GGG choice. No other known follow-ups.

**Last updated:** 2026-12-29 03:25 Europe/Budapest
**Current release:** **Nyxih 1.0.1317** — urgent legacy GGG identity classification/backfill fix + Farming Plans Trade front ordering. **Services backend 0.6.1 is deployed** (private backend deployment details stay in its repo; no migration). Diagnosis: every pre-0.4 Services user row has `poe_account=NULL` but valid GGG-derived `poe_character`; 1.0.1316/backend0.6.0 gate only accepted `poe_account`, falsely showing existing linked users (including current `Kyro_V` row) as not GGG-linked. 0.6.1 `hasGggLinkedIdentity(user)` accepts trimmed account OR character; `optionalUser` selects both; viewer.gggLinked/publish/report use helper. Truly unlinked both-null still403. New `PATCH /me {poeAccount}` only fills blank, validates account, rejects active account-name ban, different later value409 `ggg_account_locked`. Live bridge `syncGggAccount()` uses `resolvePoeAccount()` once, PATCHes, updates safeUser; called after ensureIdentity when account blank, during profile change, and before publicPlans if cached user lacks account. Single in-flight, no resend once populated. Smoke transport test helper `clearPoeAccountForTest`, PATCH supports poeAccount.
**Verified fix:** backend tests26/26, desktop bridge45/45 incl legacy startup auto-backfills once/no overwrite; full public suite964/964; overlay130/data2valid31warn/npm audit0. Services0.6.1 health/meta verified; live temp legacy character-only identity returned `{linked:true,gggLinked:true}`, PATCH account backfilled, different account409, temp deleted. Installed1.0.1317 over real current state auto-backfilled the actual legacy row fromNULL to signed-in GGG account on launch (D1 read confirmed, don't commit account name). Source+installed smoke **SMOKE_OK,115 captures,0 renderer errors**, installed stderr300. Backup `.smoke/state-backup-1.0.1317-pre-smoke`4,898files/224,584,100bytes; appdata4,837 manifest`735643938c051ea09f1709868c9b1973aaaf87045dddfe944015b902fe61ca80`, docs61 unchanged`122b...`; restored exact before launching1.0.1317.0. Evidence `.smoke/full-test-1.0.1317.log`, `.smoke/services-test-0.6.1.log`, `.smoke/services-bridge-0.6.1.log`, `.smoke/source-smoke-1.0.1317-final.log`, `.smoke/installed-smoke-1.0.1317-report.json`, `.smoke/d1-kyro-backfill-after.log`.
**Trade in front fix:** renamed `raiseTradeAboveBuilds`→`raiseTradeAboveNyxihPanels`, blockers `[buildsWindow, atlasWindow]` visible. Called by `tradeSearchOpenImported` after `openSearchWindow`, sets topmost screen-saver, show/focus/moveTop, releases topmost700ms; so Waystone/Tablet Trade opens above visible Farming Plans. Static regression in `test/search-card.test.mjs`; public suite964 includes it. Note actual live-click smoke wasn't added; helper follows existing proven Builds pattern.
**Release record (1.0.1317):** public release commit `7c4ce8ac875b62e07605a7d8c9571726eece2872`, annotated tag `2a082913b7583037519e447431931c060336199d`, CI**52431345942** success,published2026-12-29T02:18:39Z <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1317>. Assets setup193,812,441 bytes SHA512`RDCEx27HMr6acpW6DaHvN0nbu0sLJIQAW6qGaX9Jg2O8/wJloOcJoIdKYXvi3/HiJHqnY+mWAo4Ixu/wKJYBgQ==` matches latest.yml; portable176,290,706;blockmap203,274;latest348; four strict attest. Installer1.0.1317.0 packaged main/live-bridge/smoke-transport/atlas/preload/ipc normalized match. Installed1.0.1317 relaunched8 processes. Release record commit follows this one.

**Last updated:** 2026-12-29 03:00 Europe/Budapest
**Previous release note (1.0.1316):** **Nyxih 1.0.1316** — public-plan reports + GGG-linked publishing, Farming Plans/Tablet layout polish, Services listing lifetimes. **Services backend 0.6.0 is already deployed** (migrations0006 public-plan moderation columns and0007 listing-lifetime clamp applied; D1 backup `.smoke/services-d1-pre-public-plan-moderation-20261229.sql`,193,676,757 bytes). Do not ask to deploy again.
- **Atlas/UI:** Tt now sits below Add guide note in `.atlas-stage-brand`; removed from top actions. Waystone group header is `.atlas-setup-group-head` with title+Trade/Regex on one line; Waystone mods actions are `+ Add` and `Avoid` (only one `data-atlas-add-mod="waystoneAvoid"`; no button on Avoid·NOT list). `normalizeTablets({})=[]`; new plans start0 tabs, empty state `.atlas-tablet-empty` hidden class `.is-tablet-empty`; add creates first/second; remove last allowed; guard `activeTablet()` null, `tabletModList`[], `saveActiveTablet`, `openTabletTypePicker`, buttons disabled when none. Legacy count-based tablets and saved old arrays preserved. Public plan detail now has Report button/dialog (`#atlas-report-dialog`, reason includes `rmt`, note max500); `atlasPublicPlanReport` IPC → Services `/reports targetType:'public_plan'`. `viewer.gggLinked` from list gates public-plan voting/report hints and Share dialog. `sharePlan` resets `shareEligibility`, calls `refreshShareEligibility` via `atlasPublicPlans({limit:1})`; Share publicly only visible if `shareEligibility.known && gggLinked`, otherwise Open Services login. `publishCurrentPlan` handles ggg_login_required. Window focus refreshes share/public eligibility. Backend enforces same on publish/report.
- **Services0.6.0:** `/public/plans` filters `public_removed_at IS NULL`, returns viewer `{linked,gggLinked}`; publish needs nonempty GGG `poe_account` (403 ggg_login_required); report accepts public_plan+rmt, snapshots creator/description/guide/annotations, self409/hidden404. Moderator `removed` sets public_hidden/removed/by/reason, clears votes, audit `public_plan`; republish403 public_plan_removed, private `/s/:id` kept. Existing ban/warn uses report target creator and normalized GGG account propagation. Private moderator app0.1.1 commit `e0181861bae432ff85595af4f8b24e290550f75f` adds TARGETS public_plan/REASONS rmt/dialog copy; rebuilt portable `dist/Nyxih-Moderator-0.1.1-portable.exe` and running unpacked `dist/win-unpacked/Nyxih Moderator.exe` (4 processes). Portable wrapper exited immediately in this session even for old0.1.0, so the running unpacked0.1.1 build is the usable one; investigate wrapper only if needed.
- **Listing lifetimes:** domain exports LISTING_TTL=86400, CARRY_LISTING_TTL=3600, LISTING_TTL_BY_CATEGORY, listingTtlSeconds(category), CARRY_REFRESH_COOLDOWN=1800, listingBumpCooldown(category). handleCreate uses category TTL; PATCH category switch recalculates expiry; handleBump cooldown carries30m others1h, resets expiry to category TTL. meta.ttl listing=86400 + listingByCategory. Migration0007 clamped existing open/paused listings to last bumped/created+category TTL (3 active carries became3600). Desktop `services-window` preview/copy labels: carry button Refresh, refresh toast/fallback errors, expired lifetime note, 1h/24h preview; bulk/craft Bump hourly/24h. Smoke transport mirrors TTL by category and reason rmt. Main smoke expectations updated for new layout, two-add tablet flow, new messages.
- **Verification (public):** suite **963/963**, overlay **130**, validate:data2 valid31 warnings, npm audit0, release-notes/diff pass, source smoke **SMOKE_OK 115 captures 0 renderer errors** (`atlasStrategiesUiOk:true`, `servicesMyListingsOk:true`, `servicesPostPublishOk:true`). Installed CI setup **1.0.1316.0**, normalized packaged atlas-setup/atlas.js/atlas.css/atlas.html/main/ipc/preload/services-window/smoke-transport match source. Installed smoke attempt1 checks passed but stderr3629 transient external hotkey conflicts; retry exit0 **SMOKE_OK 115 captures 0 errors**, stderr300 expected notices. Backup `.smoke/state-backup-1.0.1316-pre-smoke`4,896 files/224,282,091 bytes; appdata4,835 manifest`604be378d8c2cf642d1a5ff8c368648eda4aee05e29ad966f06600fb09b0d392`, Documents61 manifest`122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`, both exact restored. Installed1.0.1316.0 relaunched8 processes; moderator0.1.1 running4. Evidence `.smoke/full-test-1.0.1316.log`, `.smoke/source-smoke-1.0.1316-final.log`, `.smoke/installed-smoke-1.0.1316-report.json`, `.smoke/nyxih-atlas-setup-headings.png`, `.smoke/nyxih-atlas-public-report.png`, `.smoke/nyxih-services-my-listings.png`. Backend suite **26/26**; live health/meta0.6.0; online-check20/20; live public-plan report→remove→permanent republish block→private kept→cleanup passed `.smoke/live-public-plan-moderation.log`; temporary rows cleaned total0.
- **Release record (1.0.1316):** public release commit **`ccabc78eb69df164024dce53bd1822fd7caf987a`**, annotated tag **v1.0.1316** (`a81c95a828ca5f0c77467dff442bb6fd1de00f8d`), CI **52427495975** success, published2026-12-29 01:49:47UTC <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1316>. Assets setup193,812,043 bytes SHA512`d8AorRnY5dYOsYMUARn8IcGldvJi7prlAi+JN6gK5RpCynOrQCXpo5z8A7SHcbi9YCyffQLU+9vFki169jyOZw==` matches latest.yml; portable176,290,111; blockmap203,222; latest348; four strict attest. Notes published. `.smoke/release-1.0.1316/`, `.smoke/release-view-1.0.1316.json`.
**Open items (current):** Earlier known code-signing/GGG-compliance items remain. Smokes occasionally hit unrelated lensStaleFocusClickOk or external hotkey-conflict stderr; clean retry passed. Moderator portable self-extractor exits immediately in this session (old wrapper too); unpacked0.1.1 launched/running. GGG verification is the existing name-based Services link, not OAuth.

**Last updated:** 2026-12-28 (Europe/Budapest)
**Previous release note (1.0.1315):** **Nyxih 1.0.1315** — Farming Plans Tt text annotations. Added top-toolbar `#atlas-annotate` Tt toggle; when active stage `.is-annotating` changes cursor to text and canvas click places an inline input at world x/y. New `#atlas-annotations` overlay renders labels as themed colored text chips (gold/red/blue/green from guide-passive/danger/info/good), moves with pan/zoom via `positionAnnotations()` called from draw, and is read-only in Quick Viewer. Selecting label shows `#atlas-annotation-toolbar` above it (flips below if no room): four swatches, A−/A+ 2px steps clamp12–40 default16, delete. Click/double-click/Enter edits text, Enter/change/blur commits (trim collapse max160), Esc cancels/leaves mode, Delete removes. `atlas-setup.js` adds normalizeAnnotations, ANNOTATION_* constants; sanitized entries in `setup.annotations` (id,x,y rounded.1,text,color,size; max100; invalid/empty dropped). Existing setup save/Duplicate/code shareEncode/shareDecode and backend setup passthrough carry them; no backend deploy. Public plan detail lists Tree annotations; Quick Viewer displays read-only labels. Tests in atlas.test cover normalize/store/share/UI. No allocation changes. (Tt was moved below Add guide note in1.0.1316.)
**Verification (1.0.1315):** full suite **963/963**, overlay audit **130**, validate:data **2 valid /31 warnings**, npm audit0, release-notes/diffchecks. Final source smoke **SMOKE_OK**,**114 captures**,**0 renderer errors**, `atlasStrategiesUiOk:true` incl annotation smoke: Tt active cursor text → synthetic tree click opens input/four swatches → type `Start here` → commit persisted gold16 → click blue/A+ → persisted color blue,size18, UI font18px, toolbar above text, one active swatch; capture `nyxih-atlas-annotation-toolbar.png` → QuickViewer opened, read-only annotation visible, toolbar hidden, capture `nyxih-atlas-viewer-annotation.png`. Initial annotation smoke failed only because `input.blur()` didn't commit when synthetic input unfocused; added delegated change handling in addition to focusout and smoke dispatches change then blur; retry passed. Backend `validateTradeSharePayload` directly checked and preserved annotation array inside plan.setup. Installed CI setup1.0.1315.0: packaged atlas-setup.js/atlas.js/atlas.css/atlas.html/main.js normalized match source; installed smoke first attempt checks passed but stderr13925 had transient external hotkey conflicts; clean rerun **SMOKE_OK**,**114 captures**,**0 renderer errors**,two annotation captures,stderr300 expected registry notices. Backup `.smoke/state-backup-1.0.1315-pre-smoke`4,849 files/217,936,073 bytes; appdata4,788 manifest `3c7d09e720f2ddf443c31a8dcef2d7123b5287b61e1c9a793fcbb70e0f456cfd`, Documents61 manifest`122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`, both exact after smoke. Installed1.0.1315.0 relaunched8 processes. Evidence `.smoke/full-test-1.0.1315.log`, `.smoke/source-smoke-1.0.1315-final.log`, `.smoke/installed-smoke-1.0.1315-report.json`, `.smoke/nyxih-atlas-annotation-toolbar.png`, `.smoke/nyxih-atlas-viewer-annotation.png`, `.smoke/release-view-1.0.1315.json`.
**Release record (1.0.1315):** public release commit **`e23e108330be7a15683422f012a6dfe37fa099ab`**, tag **v1.0.1315** (annotated `eceaaacac3456e791c4ea23747a3a1ad203c9d4c`), CI **52413854724** success, published2026-12-29 00:11:09UTC <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1315>. Assets setup193,809,019 bytes SHA512`OGb4ZJfy2twitEPX24A105bcGGEBphnxxhgSTwi4WCPbI5jGDMKrUFJR01PkggZIAA3Q7fsoLzVyiiAIv8Ot8Q==` matches latest.yml, portable176,286,617,blockmap203,293,latest348; four strict attest. Notes published. No backend change.
**Open items (current):** Earlier known code-signing/GGG-compliance items remain. Smokes occasionally hit unrelated lensStaleFocusClickOk or external hotkey conflict stderr; immediate clean retry passed. Slider deferred by user: Tt annotations alone chosen.
**Previous release (1.0.1314):** — Price Check Breath of the Mountains fix. Root cause: `ee2Poe2ExactThresholdAt` returned canonical signed trade threshold `{max:-11}` for the negated printed wording `11(15-10)% reduced Charges per use`, then `buildQuery` negated it again to `{min:11}`. The helper now converts signed exact thresholds to the positive-magnitude convention used by negated-wording filter rows (`min=-signedMax`, `max=-signedMin`) once. Result row is checked at `min:11,max:null,negated:true`; generated query is correct `explicit.stat_388617051 value:{max:-11}`. Shared metadata-driven fix for opposite-wording better/inverted exact roll paths, no hardcoded stat id/default change. Added `test/price-negated-rolls.test.mjs` with exact supplied clipboard. Live paced check returned **7,439 listings** in0.75s, relaxed:false, widenLevel:0, query value max -11; evidence `.smoke/live-breath-of-the-mountains.json`. No backend change.
**Verification (1.0.1314):** full suite **962/962**, overlay audit **130**, validate:data **2 valid /31 warnings**, npm audit0, release-notes/diff checks. Source smoke final **SMOKE_OK**, **112 captures**, **0 renderer errors** (`atlasStrategiesUiOk:true`), first attempt known lensStaleFocusClickOk flake then retry passed. Installed published CI setup **1.0.1314.0**, normalized packaged `client.js` matches source; installed smoke attempt1 **SMOKE_OK**,112 captures,0 errors,stderr300 expected notices. Current backup `.smoke/state-backup-1.0.1314-pre-smoke`4,850 files/217,968,134 bytes; appdata4,789 manifest `fe277d19d82ef8628499d7e36ffe78049b0cd091044b72b5a11a43b8711b6af9`, Documents61 manifest `122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`, both exact after smoke. Installed1.0.1314.0 relaunched (8 processes). Evidence `.smoke/full-test-1.0.1314.log`, `.smoke/source-smoke-1.0.1314-final.log`, `.smoke/installed-smoke-1.0.1314-report.json`, `.smoke/live-breath-of-the-mountains.json`, `.smoke/release-view-1.0.1314.json`.
**Release record (1.0.1314):** public release commit **`c273c6d33f2b309a98fe72bdf3ffd6264cbcb5cf`**, tag **v1.0.1314** (annotated57fe0ed88497362f7400736b0587d8bdfe9a89b5), CI **52409826716** success, published2026-12-28 23:42:10UTC <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1314>. Assets setup193,804,935 bytes SHA-512 `R0lHPs6Cb1c+Pg5bZ1gND2LA/r6/LWAbyTPYq6Fv4Btxe361b4L5yNDziHMB105/SsD+dnsvzr9avGapZpW/Gw==` matches latest.yml; portable176,285,426 MZ; blockmap203,264; latest.yml348; four strict attest. Notes published. No new known functional issues.
**Previous release (1.0.1313):** — Farming Plans theme support and sidebar visual polish. Root cause: `liveWindows()` and `applyNativeThemeBackgrounds()` omitted `atlasWindow` and `atlasViewerWindow`, so open Farming Plans and its Quick Viewer never received live `nyxih:state` theme broadcasts/native background updates. Both now included; `broadcast()` deduplicates by webContents.id so overlay-hosted surfaces still receive state once while native windows get theme too; Atlas renderer listens to state and schedules a redraw. `atlas.css` now derives local `--atlas-*` roles from the active `--surface-*` / `--stroke-*` / `--brass-*` / status tokens; all fixed dark colors removed except explicit-stat fallback. Canvas draw reads `atlasCanvasTheme()` computed vars for background gradient, rings, edges, node fallback, hover/search rings and lowers art opacity for light themes; redraws on theme change. Sidebar redesigned only visually, same layout/workflow/IDs: softer layered cards, accent heading rules/dashes, even 3-col stat tiles, rounded inset fields/chips/pills, Save/QuickViewer use real theme button colors, New/Public accent wash; 13px minimum typography preserved. No backend change; Worker remains0.5.0 commitfc2bce7.
**Verification (1.0.1313):** full suite **961/961**; overlay audit **130**; validate:data **2 valid /31 warnings**; npm audit **0**; release-notes/diff checks. Source smoke final **SMOKE_OK**, **112 captures**, **0 renderer errors**, `atlasStrategiesUiOk:true` incl new live-theme test and both new captures. Test changes original theme → Samaritan light inside open editor, checks computed sidebar/header colors, waits for repaint, captures `nyxih-atlas-theme-samaritan.png` / `-setup.png`, restores original blue dark and compares computed styles. Inspected dark-blue and Samaritan light top/setup screenshots: readable, no wrap regressions in setup labels/actions, themed canvas. Installed published CI setup **1.0.1313.0**, normalized packaged main.js/atlas.js/atlas.css match source; installed smoke first attempt **SMOKE_OK**, **112 captures**, **0 renderer errors**, stderr300 expected registry notices, atlasStrategiesUiOk/atlasPlansRestoredOk/guideTipsPoe2Ok true. Source/installed used preserved earlier smoke fixture because current live game campaign progress hides unrelated PoE2 tips card; current pre-smoke state restored exact. Backup `.smoke/state-backup-1.0.1313-pre-smoke` 4,850 files /219,319,132 bytes total; appdata4,789 manifest `e4a81c5b247d1707f514099f9866defaa75986c7d76f4beeb3f18b8d6aa01d74`, Documents61 manifest `122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`. Installed1.0.1313.0 relaunched (8 processes). Evidence: `.smoke/full-test-1.0.1313.log`, `.smoke/source-smoke-1.0.1313-final.log`, `.smoke/installed-smoke-1.0.1313-report.json`, `.smoke/release-view-1.0.1313.json`.
**Release record (1.0.1313):** public release commit **`5e92b65d3a128374b13d56083934c68719888224`**, tag **v1.0.1313** (annotated object `f1bec58d30a31fe1abc26df567b20f1c3668883b`); CI **52400367149** success, published 2026-12-28 22:40:47 UTC at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1313>. Assets setup **193,804,738** bytes SHA-512 `tDTJ2p6pVrW3DsqhLc9wLend7pPSoTvMhvJtYaXdrbsydW7bhUdibEWwSpD1EvzdskLDFQALBTuvk4NKgKnwZA==` matches latest.yml, portable **176,283,696** (MZ), blockmap **203,371**, latest.yml **348**; all four strict-attested. Release notes published.
**Open items (current):** code-signing deferred; GGG compliance/endpoint questions unresolved; occasional lens focus smoke flake (`lensStaleFocusClickOk`) and live-campaign progress hides unrelated guide-tips smoke card. Smoke-state note: use preserved earlier fixture for full smoke when needed and always restore current state afterwards. No new functional issues known for Atlas theming; dark/light tested, other theme variants share same token path.
**Previous release (1.0.1312):** — Price Check visibility and Farming Plan polish. (1) Removed the last two residual property-consumption passes: local defence rolls and `#% increased Spirit` stay visible as individual rows beside their totals. The reported Stoic Sceptre shows all four explicit rolls incl `explicit.stat_3984865854` 53(51-55)% increased Spirit; existing default-selection logic is untouched (valuable rolls and contributing DPS rolls still auto-tick; players can edit any visible row). (2) `skill.*` filter rows remain in the backend/default query but are excluded from the visible stat list; the top header says Grants Skill: Level 19 Discipline. (3) `group.runeInfo` only attaches to genuine rune groups, so an explicit all-ele-res suffix no longer shows Ox Idol or gets rune toggle semantics. (4) Manually enabled sockets with empty parsed Sockets now produce the header-owned socket.count row; `sockets:2` sends `equipment_filters.filters.rune_sockets:{min:2}`. No default logic changed. (5) Farming Set-up split into Master/Waystones/Tablets blocks; Min/Max placeholder-only bounds; active tablet tabs use type names (Expedition/Delirium) in stash-tab styling; Add/Open guide note button replaces patch text, opens dedicated resizable note window with plan name, stores sanitized `setup.guide` via `nyxih:atlas:guide-note:save`, persists and is included in share/public details. No backend/Worker change; Worker remains 0.5.0 commit fc2bce7.
**Verification (1.0.1312):** full suite **960/960**, overlay audit **130**, validate:data **2 valid /31 warnings**, npm audit **0**, release-notes/diff checks. Final source smoke **SMOKE_OK**, **110 captures**, **0 renderer errors**, `atlasStrategiesUiOk: true` (grouping, Endgame placeholders, Expedition type-name tab and guide-note save/UI), `atlasPlansRestoredOk`/`atlasDeleteOk`/`guideTipsPoe2Ok` true. Source/installed smoke used the preserved `.smoke/state-backup-1.0.1311-pre-smoke` fixture because current live campaign progress hides the unrelated PoE2 tips card; your current state was restored exactly afterwards. Installed published CI setup **1.0.1312.0**; attempt1 hit known `lensStaleFocusClickOk`, attempt2 **SMOKE_OK**, **110 captures**, **0 renderer errors**, stderr300 expected notices. Current backup `.smoke/state-backup-1.0.1312-pre-smoke`: 4,838 files /217,723,015 bytes total; appdata 4,777 manifest `5437c810981026698ec57ca9ddc39c0a19e12c82cf125fb852aba32ba7b48856`, Documents 61 manifest `122b086950078fb6d42ee01d5cc05651158825a8c905cdde5c41c1c8e72058b9`, both exact. Installed 1.0.1312.0 relaunched (9 processes). Evidence: `.smoke/full-test-1.0.1312.log`, `.smoke/source-smoke-1.0.1312-final.log`, `.smoke/installed-smoke-1.0.1312-report.json`, `.smoke/release-view-1.0.1312.json`.
**Release record (1.0.1312):** public release commit **`064de0a04141d3fecba8643637ec383cb7524f78`**, tag **v1.0.1312** (annotated object `905eebe670a3dded3e710a07803981023f99fa1d`), CI **52388045569** success, published 2026-12-28 21:25:38 UTC at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1312>. Assets setup **193,803,783** bytes SHA-512 `VzL8+Y+WlJ8O/ax/UHRxnulRdWQLTu31ZS91ycLp+vcHbP2wECVrmS0YPzXv0fseeJjPiWQJz6RclVPOMfETVQ==` matches latest.yml, portable **176,282,279** (MZ), blockmap **203,268**, latest.yml **348**; all four strict-attested; installed files normalized match source; release notes published.
**Open items (1.0.1312):** Existing known open items remain: code-signing deferred; GGG compliance/endpoint questions unresolved; Worker unchanged; occasional lens focus smoke flake (`lensStaleFocusClickOk`) and live-campaign progress can hide unrelated guide-tips smoke card. Smoke backup caveat above: use preserved fixture for full smoke when game progress hides tips card and always restore current state.
**Previous release (1.0.1311):** — Price Check, Farming Plans and Atlas search fixes. (1) Unidentified unique listing rows now carry the chosen unique name + unidentified flag into Open in Trade / Open in browser, so Pale Sovereign's Demand is no longer reduced to every Diamond. (2) Removed the PoE2 property-consumption filter that hid actual affixes behind DPS totals: every printed roll stays visible and individually selectable beside Phys./Ele./Total DPS; when a default DPS total is enabled, its contributing explicit rolls are also ticked. The reported Flaring Tyrant Blade of Legend sends weapon.pdps min213 + explicit.stat_1940865751 min61. (3) Farming Plans supports up to four separate Tablet tabs each with its own type and mandatory/optional lists; legacy count-based plans migrate. Waystone picker rebuilt from 100 live listings and 47 targeted retired-id probes: only the 34 current explicit modifiers remain; 48 old explicit entries returned zero live results. New Endgame Filters (+Add) expose Packsize, Monster Effectiveness, IIR, Monster Rarity, Revives and Drop Chance with min/max map_filters; +Add NOT stores waystoneAvoid and emits a GGG not group. Query category map.waystone, corrupted checkbox and tier applied; signed max:-1 rolls handled. Tablet catalog re-audited with 150 live listings + 53 live id probes: 97 current unique modifiers (8 new, 20 old entries removed) with corrected current wording/numeric/presence/signed semantics. (4) Atlas node search matches every multi-choice option name and effect (Renowned Weapons -> Legendary Duels, shows matched option) and supports hidden/unlock text (none present in bundled 281-node snapshot). No backend/Worker change; Worker remains 0.5.0 commit fc2bce7.
**Verification (1.0.1311):** full suite **958/958**, overlay audit **130**, validate:data **2 valid /31 warnings**, npm audit **0**, release-notes/diff checks. Source smoke **SMOKE_OK**, **109 captures**, **0 renderer errors**, all relevant flags true incl atlasStrategiesUiOk, multiTablet, Endgame/NOT UI; installed CI setup **1.0.1311.0** smoke **SMOKE_OK**, **109 captures**, **0 renderer errors**, stderr300 expected registry notices (first installed attempt had only known lensStaleFocusClickOk flake; rerun passed). State backup 4,848 files /217,684,106 bytes restored hash-identical after smoke; installed 1.0.1311 running. Live GGG evidence .smoke/live-atlas-trade-final.json (16 entries): 14 paced positive searches returned positive totals (GGG 10000 display cap) for current numeric/presence/negative Waystone rolls, AND+NOT, all six Endgame Filters, corrupted+roll, newly mapped Tablet Effectiveness, numeric Rare Chests and negative Delirium; two impossible Endgame thresholds returned 0 proving map_filters applied. Catalog evidence: live-waystones-100/high, live-tablets-50/types, probe-waystone-all.log, probe-tablet-unobserved*.log.
**Release record (1.0.1311):** public release commit **c6c3c098039c5e98e5d8f7771d9ed6392d7e26fd**, tag v1.0.1311, CI **52373236476** success, published 2026-12-28 20:00:10 UTC at <https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1311>. Assets setup **193,802,375** bytes SHA-512 `ZA4JVzxEaSSJw9Ba4CjMzhCEE4/r84Bgx29NTzA5S1OK5meOGBaJNgI5ktREv9iMX6zh2nM0HN/0Oxck9sjLrw==` matches latest.yml, portable **176,280,960**, blockmap **203,299**, latest.yml **348**; all four strict-attested. Evidence: .smoke/full-test-1.0.1311.log, .smoke/source-smoke-1.0.1311-final.log, .smoke/installed-smoke-1.0.1311-report.json, .smoke/release-view-1.0.1311.json, .smoke/release-1.0.1311/latest.yml, .smoke/live-atlas-trade-final.json.
**Open items:** code-signing certificate remains explicitly deferred by user; builds and moderator exe unsigned. GGG compliance for website-session character/trade endpoints remains external/unresolved. Moderation is manual (no Discord webhook/mod screen); account-name bans best-effort; Public Plans has no comments/pins/report UI. From-1.0.1310 known edge: synthetic From Nothing clipboard with no advanced header and uncorrupted not parsed as modifier (reported real copy includes header and works). Waystone/Tablet GGG stats can age after game patches; recatalogue using live listings rather than GGG's stale stat index. Existing duplicate Atlas plans remain. Lens checks remain occasionally flaky; --skip-lens-focus only skips some of them.

**Historical notes below** (older entries are retained for history; current truth is Git, code, tests and this top block).
**Current backend:** `C:\AI\Projects\nyxih-services` commit **`96838f9`** pushed; Worker **0.3.0** version `9b9d652d-3d3f-472b-97b4-fd39a9e27c0a`; D1 migration **`0003_trade_shares.sql`** applied remote. Endpoints POST `/trade-shares`, GET `/s/:id` or `/trade-shares/:id`, PUT `/trade-shares/:id` with creator edit token; table trade_shares; private tests16/16; live verified and temp row cleaned. **Atlas sharing update:** commit `a7714fa` pushed; Worker deployed version `d75ab957-70ad-4aed-92b6-ace8d41041c7`; same D1 endpoints accept kind `nyxih.atlas.plan` v1; backend17/17 tests; live create/fetch/update with temporary row deleted.

**In 1.0.1275:** User “lets do it” approved research roadmap. Added current patch1.0.1.2.2 ExileData Atlas graph data/poe2/atlas/tree.json via scripts/build-atlas-dataset.mjs:281 nodes,300 edges,7 roots,44 choice nodes. July reference data stale573; live extract ref CDN bundle fetch failed; ExileData current authoritative. PoB orbit geometry + MIT icon sprite/choice labels. atlas-core.js allocation: root-free, cost1 normal/free0, Dijkstra point-cost path, cascade refund, budget reject, choices attached allocated, search, NYXATLAS1 share code. New atlas.html/css/js Nyxih-themed after user feedback: tokens/fonts/charcoal/brass, dots for small passives at overview, muted icon major nodes; radii below half min spacing eliminates overlap; no stray viewer controls. atlas-store local userData atlas-plans.json independent builds. CRUD/rename/description/farming/duplicate/delete/undo-redo/reset/import-export. Companion rail→planning view cards Builds/Atlas; Builds pb-open-atlas. Main createAtlasWindow editor1360x850 & viewer430x560 alwaysOnTop; IPC/preload; hotkeys Alt+A and Alt+Shift+A; settings labels. Live source CDP real click allocate, details, persist, rename, duplicate, refund undo redo, viewer screenshots verified. 925 tests; full source smoke all flags true only lens flake; CI success; installed smoke flags true, assets recorded. No backend changes.
**In 1.0.1274:** User: folder/category notes must use proper note window like saved-search notes; no preview text below saved-search names, tiny Open Note button instead; add right-click menu across saved column (Add new Category/folder/folder note if absent). Root cause note window normalized any mode except search to note in main openNoteWindow; now preserves search-folder/search-category. note-window labels/titles/placeholder/status and sends kind. IPC/preload tradeSearchContainerNoteOpen. Main note save for folder/category invokes renderer window.nyxihApplyContainerNote to update state/localStorage. Removed inline dialog refs. Saved items now div role=button (keyboard) so nested real Open Note buttons valid; folder/category/search chips reopen proper windows. No preview CSS. Right-click context on .saved-pane with contextual folder/category derivation/actions. Smoke trace debug left inside SMOKE block writes .smoke/smoke-note-trace.log. Initial smoke failures diagnosed normalization and missing folder chip listener, fixed. Builds reopen threshold made resolution-adaptive width>4000/pixels>15m because active game moved to1920 display yielding valid16.58m vs old >20m check. Full920 tests,audit129; source100shots0err flags all true price210/42 release422; installed same flags100shots0err price255/52 release374; only known lens flake. Release9076afe1 tag1.0.1274 CI52134551107 success; setup192,509,495 SHA5124lL... matches latest,portable175,020,117 block202,133.
**In 1.0.1273:** User authorized collected batch. (1) Charm Slots: subagent added isCharmSlotText/isExactPinned etc, all default paths include, priceCheck pins enabled/exact, groupMin/Max force value, widen/unique fallback/complexity preserve, canonical IDs implicit/rune/fractured/Has belt-nonbelt/plain global. tests/charm-slots-exact. Audit updated intentional exact exception. (2) Saved searches: existing partial folders extended: Save dialog folder filter, folderId direct placement, notes folder/category localStorage, move dialog + drag to folder/group, 28x28 centered run icon. (3) Shared folders: backend migration0003+trade-shares validation/routes, deployed0.3.0; public share client shares.js host restricted, IPC/preload import/create/fetch/update; renderer snapshot includes notes, import editable copy, creator Update shared link PUT same URL, recipient Update from link fetch+confirm+atomic replace; creator editToken local only. (4) Rapid Buy: status strip role=status with text Ready etc, remove Search label; Home before Refresh hides + runCustomHotkey /hideout once; compact header at<=320 hides bolt/tightens after screenshot overlap; smoke headerFits. Full918 tests audit129 backend16; source smoke100shots0err flags all true,price214/38,release293MB; installed same100shots0err flags,price239/51,release56MB; known lens flake. Releaseac641f3f tag1.0.1273 CI52128491742 success; setup192,506,436 SHA512mJG... matches latest, portable175,021,194 block202,049. Backend96838f9 pushed.
**In 1.0.1272:** User: official GGG listing clean, Nyxih Trade Search raw {0}/{1} placeholders, appended `:43,2`, wrong usage hint, missing flavour/corruption order. Live fetch shows GGG now sends templated properties. buildPreview evaluates {n} using typed values -> name inline:true segments; style1 augmented blue; preserves legacy exact shapes. description=secDescrText only; helpText=descrText hidden; flavourText cleaned added. Both price.js and search.js render segments, gold italic .ggg-flavour, move corrupt after mods before flavour/buyout. CSS prop-line/val-aug/flavour. Added real fixture trade2-templated-lavianga-item.json and trade-templated-properties tests4. Smoke fixture mapped live through mapFetchedListings, renderResults, checks rows/blue41/no hint/no placeholders/corrupt→flavour→buyout, waits350 then captures search-card-templated-flask. Full897 tests audit129. Source smoke99shots0err price203/49 release334; installed same flags99shots0err price241/47 release196; known lens flake. Release062ee274 tag1.0.1272 CI52055282291 success; setup192,491,527 SHA5122XPF... matches latest,portable175,008,404 block201,995.
**In 1.0.1271:** User: unidentified Diamond unique price check text-only, PoE Overlay2 shows images and click searches. Added unidentifiedUniqueCandidateCards helper to client: uniqueCandidateCards[{name,base,icon}] from bundled local unique icons; kept uniqueCandidates names. Added missing pale-sovereigns-demand.png (downloaded cdn.poe2db.tw highres108px converted32px RGBA; manifest entry). price.js uniqueChooserHtml now3-col cards icon48/name/base and existing pick-unique click→pickUnique→runCheck exactSelection. CSS13px readability. Tests + smoke fixture price-result-unidentified-diamond.json with mock ack only when exactSelection+uniqueName; smoke priceUniqueChooserOk true8 loaded images, click Pale follow-up chooser disappears. Full893 tests. Source smoke final true flags0err98shots price202/34 release263MB. Installed1.0.1271 smoke after temporary internet outage retry: true flags0err98shots price201/32 release332MB. Known overall lens flake. Release0cc40ab1 tag1.0.1271 CI52047043907 success; setup192,487,719 SHA512jPRF... matches latest, portable175,007,237 block202,078.
**In 1.0.1270 (ROLLBACK):** User reported F4 Companion hotkey broken after1.0.1269; said revert, do not want unstable, worked fine before. Discarded uncommitted1270 hotkey-on-reaped patch. Restored src/main/main.js, src/renderer/js/app.js and lifecycle/price tests + audit script to9f4e2562(1.0.1267); built overlay. Kept1.0.1267 Builds fixes. New version1270 shipped rollback so installed1269 updates. Restores warmup, keeper, auto GGG refresh, old reaper timings/protected companion/icon, original toggle. Full890 tests; source+installed smoke flags true0err. Release1a6d09bd CI52029353218 success; setup192,481,779 SHA512s4gD... matches latest, portable174,997,588 block201,919.
**In 1.0.1269:** User corrected that lens is off;1.0.1268 still unconditionally ensureIconWindow/ensureCompanion then reaped after1s. Removed both unconditional calls from start except if(SMOKE) fixture. ensureCoreWindows only ensureIconWindow when ui.showLens!==false and never Companion. showCompanion/revealLens remain lazy creation paths. With lens off cold source12s4procs WS464.2/private313.5, no reaper events; installed WS475.2/private323.4. Full891 tests audit129. Release d5d21fd6 tag1.0.1269 CI52027474767 success; setup192,482,217 SHA512 pb01... matches latest, portable174,999,016 block201,832.
**In 1.0.1268:** Idle memory still~600MB on launch explained by eager auxiliary renderers, not Builds cache. Removed keeperWindow and window-all-closed quit dependency; deleted schedulePriceWarmup/Window + warmPriceData import; removed boot refreshGggAccount; track fetchGggAccountCharacters reads and close hidden gggSession windows750ms after done; closeTradeLogin schedules close. Fast reaper delays5/20/2min→1/1.5/3s interval1s; added hidden companion/icon as reaper candidates (show recreates). Cold launch source after20s9proc582MBprivate/1.07GBWS→4proc325MB/501MB. Installed normal cold4proc320.4MB/506.1MB. Only visible Helper tasks.html renderer remains. Installed smoke flags all true0 errors; overall known lens flake. Full891 tests audit129. Release303f8651 tag1.0.1268 CI52024086617; setup192,481,630 SHA512 MQrh... portable174,999,360 block201,910.
**In 1.0.1267:** Memory after Builds closed remained high because closeBuildsWindow only hid window. Now destroys buildsWindow so renderer/GPU freed; reopening creates fresh. Tab-scoped releaseTreeArtMemory shrinks world/scene/visible canvases to1×1, clears worlds/runtimes/timers/observer; when loaders idle clears treeImageCache/Promises, manifests, treeData, readyKey. Called when leaving Tree and hydration finally if left. Item icon/gem caches clear when Items inactive with pending guards. Smoke added note-tree reopen after release and destroy flags. Source memory1688→1519 (−169MB), installed1659→1465 (−194MB); all Builds booleans true,0 errors. Full890. Release9159068e CI52021067170; setup192,481,404 SHA512 XRuEX... matches latest, portable174,998,323 block201,948. Electron/main/GPU/other still-open windows baseline remains nonzero; broader hidden-window destroy policy not yet applied to non-Builds windows.
**In 1.0.1266:** Builds tree blur/perf and ugly rings. World bitmap budget8M→32M (~128MB), LRU8→1. Static draw uses world only if treeView.k<=world.k+0.001 else crisp viewport. Preview always uses world bitmap any zoom plus previous crisp scene overlay if cached.k>=world.k. Refresh debounce clears timer each move so no static redraw during drag; pointerup crisp once. Perf smoke: world6003×5330/31,995,990px build400.7ms source/340.9ms installed; drag zoom4.22×24moves preview5→29/static2→2, after3. Removed drawTreeWeaponSetRings; tintTreeArtSprite recolors actual active frame sprites via alpha silhouette cache, no rings. Connector width1.05→0.46 glow3.4→1.15. Tests added builds-tree-cache4;889 pass. Release3f447f88 CI52017590031; setup192,479,659 SHA5125vqq... portable174,999,902 block201,917.
**In 1.0.1265:** Builds weapon-set passives were all shown gold / ignored by every source. PoB XML now parses WeaponSet1/2/3 children; Maxroll decodeHistoryState keeps plain/set1/set2/set3 via add/remove; Mobalytics reads passive.weapon_set (normal duplicate wins); SolvedExile reads spec.weaponSets. Renderer uses PoB2 palette setI#DD0022 red,II#33FF77 green,III#40A0FF blue; normal stays gold. SVG set fills/edge paths; art canvas colored node rings baked in static caches + colored connector paths over faint active art; legends/tooltips set-aware; cacheKey includes sets. Smoke fixture sets2/2/1 nodes,16 edges, tooltip check and screenshot. Real public Maxroll sample114 nodes=66/24/24; Mobalytics100=74normal/13/13; Solved public shows sets1/2/3; Poison PoB sets20/13. Release9e5d977f CI52012544939; setup192,477,015 SHA512nzO1...; portable174,994,721; block201,856.
**In 1.0.1264:** Stats/base buttons now auto-search immediately. switchToBase/switchToStats return early when already active, prepare state, then void runCheck({exactSelection:true,force:true}) instead of markDirty. Tests dynamically execute extracted switches with fake ctx/runCheck for immediate call, base fract selection/exactBase, saved stats restore, active no-op. 880 tests,129 audit (expected forced call count updated3→5), source246/73, installed288/89, zero errors. Releaseeb4feb16 CI52007298305.
**In 1.0.1263:** User screenshots Runeforged Buckled Wraps and Silvertongue show duplicate Rune Sockets lower row vs compact header. Globally removed socket.count from renderer propertyFilters for ALL PoE2 items (weapons/armour/jewelry/rares/uniques); backend row retained for default/query. Made header single owner: runCheck sync ctx.socketEnabled from socket.count enabled; header displays on when ctx.socketEnabled or enabledIds includes socket.count; toggleSocketFilter adds/removes socket.count in enabledIds and updates both. Regression across 6 item classes using corrupt Greentusk; 879 tests,129 audit, source219/46, installed269/52, zero errors. Release f241df8c CI51989955600.
**In 1.0.1262:** User screenshots: F1 reservation Efficiency unticked; base switch still general explicit stat. Added DEFAULT_ALWAYS reservation regex + fractured mod acceptance; added explicit baseMode ctx.mode==='base' through renderer/IPC/client (normalSearchMod keyed on baseMode not exactBase; skip PoE2 pseudo→explicit remap only in baseMode; defaultIds all nonpseudo fractured; properties off). Tests: HorrorLocket base query type exact Bloodstone Amulet with only fractured.stat_587431675 enabled; Stats still explicit. Then user: single-source pseudo conversions shouldn't show pseudo word; only true aggregates, label moved trailing grey. Added display-preserving pseudoAggregated flag/distinct pseudoCount, original display/label/tier for single-source conversions while query id remains pseudo.*. Renderer suffix `.stat-tier-badge.tier-pseudo.stat-pseudo-suffix` grey --muted after text; removed lavender row text. Tests Jade singles original text/no pseudo word, two-res total52 count2 trailing pseudo. 878 tests,129 audit, source228/44, installed260/59, zero errors. Release011eaa16 CI51986909159 success.
**In 1.0.1261:** Unique screenshot showed no base stats. Root: EE2 Parser clears unique weapon fields and our poe2PropertyFilterRows skipped `item.rarity===unique`; our parser retains fields. Removed gate for uniques (exact-preset non-unique still returns). Added Armour/ES/DPS/APS/Crit property rows to uniques. Skip post-property consumption for uniques so raw modifiers remain visible; property additions are additive. Added SilverTongue-style regression; updated Enfolding/BlackDoubt/Greentusk expected property rows. 875 tests,129 audit, source233/35, installed236/40, zero errors. Release3dfca3ff CI51982784862.
**In 1.0.1260:** User reasserted desired defaults: T5–T0 valuable families auto-tick (crit chance/multi, increased ele/all damage, DoT, attack speed incl gloves, added damage any type, mana regen/on-kill/recoup, rarity, life/res, ES/defence, Spirit); added damage tier-gated not always; +skill/spell levels always ticked exact; flasks all. Added exact Tier1 min across games. Added PoE2 unique high rolls within10% best band auto-tick exact using EE2 better/inverted metadata for signed direction; reverse stats constrain max, inverted flip side. Updated range/unique expectations and regressions. 874 tests,129 audit, source231/36, installed226/42 after retries, zero errors. Release f6ce2ec2 CI51978502169.
**In 1.0.1259:** Reverted bad 1.0.1258 all-stats via f9f6ecce. Checked Kvan7/Exiled-Exchange-2 commit a025aebe: Config defaultAllSelected=false; pseudo preset initUiModFilters enables only its pseudo defaults/option rows/props; exact enables explicit tier<=2. Removed invented tier5 heuristics. Only deviation: after EE2 property-consumption filter, delete fireFlat/coldFlat/lightningFlat from consumed so individual Fire/Cold/Lightning damage rows remain visible; physical/speed/crit stay consumed. Restored duplicate pseudo suppression/colors. 871 tests, audit129, source260/61, installed242/58. Release2430c3be CI51973980710.

**In 1.0.1209:** broad PoE2 price-check parity pass: two consecutive combined EE2 differential audits clean (12,064 cases, 11,835 compared/clean, 229 explained skips, zero mismatches), 826 tests, overlay 129, validate 2/31. Added `ee2-poe2-oracle` + wording/stat differential harnesses, EE2 `uniqueFixedStats` variant tagging, active-preset/range/source-family/empty-modifier/property fixes, and Relax max-only widening. Public notes are intentionally short and player-facing.

**In 1.0.1210:** Vaal Orb-modified corrupted unique numeric stats (e.g. The Biting Gale `-8%` Deflection line) now appear in Price Check with an editable Vaal range; unchanged fixed rows stay hidden. This corrects EE2's stale `hide_const_roll` gap while keeping the normal copy behaviour. Release notes stay minimal and player-facing.

**In 1.0.1211:** Vaal ranges now keep decimal precision (Leech `5.75%`, Onslaught `3.4s`); 1.0.1210's integer-rounded derived bounds were corrected to unrounded 0.78–1.22× ranges, so a base value of 1 can show its `0.78..1.22` bounds too.

**In 1.0.1212:** **Weathered Stone** is the official default theme (16th premade theme): charcoal stone chrome, warm grey text, stone-grey buttons, restrained bronze accents, matching stone-family gradients, base/strong borders `#2d3033`/`#454648`, stone button `#686b6d` with near-ivory text. Nyxih Blue stays optional; existing explicit theme choices remain. No editor/item/mod colours changed. `.smoke/nyxih-theme-weathered.png` is the visual capture.

**In 1.0.1213:** Weathered Stone retuned from the in-game market view: soot `#0a0a0a` background, brown panels `#15120e`/`#231c12`, parchment `#d5c8a7`/`#ecdbb5`, muted `#a59a80`, accent `#c58a3f`, borders `#3c2d19`/`#ad5e1c`, leather-brown button `#3b2a17` with `#f2e2bd` text, gold border tokens and `--button-image`/`--button-shadow` sheen/bevel. Trade Search now server-sorts by **Price** (asc/desc) and by clicked modifier using trade2's `stat.<domain-qualified id>` column; local sort is only fallback when a listing has no stat id. Live API probe confirmed the stat sort format. 828 tests; overlay 129.

**In 1.0.1214:** Replaced 1.0.1213's over-brown palette with neutral near-black soot `#070909`, charcoal panels `#0e0e0e`/`#1c1c1b`, stone-grey text `#a9a597`, muted old-gold headings `#d1c59b` / accent `#b4a56c`, borders `#2b2b2a`/`#6c6654`, and dark stone buttons `#25231d` with `#d6c8a0` labels. The same bevel/gradient tokens remain. Smoke's topbar close-color check now compares the resolved `--muted` token instead of hard-coded colors.

**In 1.0.1215:** Removed the remaining warm cast. Neutral cool palette: bg `#07090a`, panels `#0e0f10`/`#181a1c`, text `#a9acad`, muted `#878b8d`, faint `#666a6c`, title `#cfc6a5` (muted gold only for headings/accents), accent `#b4a56c`, borders `#292c2e`/`#4e5355`, button `#232628` text `#d1c8a8`, lines `#474b4d`/`#8d7c52`; optional `glow1` token now neutral `#788387` and `glow2 #454b4d` so shell glows no longer tint the whole app gold. 828 tests, overlay 129. **Lesson:** the smoke harness leaves the saved theme on Nyxih Blue at its end; always restore the pre-smoke backup before showing the app (it was briefly left blue after installed smoke, then immediately restored to weathered).

**In 1.0.1216:** PoE1 tree data rebuilt from PoB 3_29 (2,915 nodes / 2,856 connectors; replaces stale 3_27 with 107 missing/61 moved nodes); added version-aware loading plus generated `passive-tree-dots-3_30.json` (2,909/2,856; 3_29 art reused). World-cache capped at 16M pixels to stop PoE1 zoom lag. Builds: **Locate folder** directory picker + remembered `buildPaths`, **Auto-detect**, inline default path hint; tree summary compact to 36px. Theme lifted to bg `#0b0d0e`, panel `#151718`, elevated `#222527`, text `#b4b7b8`, muted `#919596`, title `#d4caa7`, accent `#b6a76d`, button `#2c3032`.

**In 1.0.1217:** Fixed PoE1 missing mastery images: added `inactiveIcon`/`activeIcon` fields to 3_29 and 3_30 node data and the renderer now draws official `masteryInactive`/`masteryActiveSelected` sprites (315/315 resolve in both). Bundled official mastery/jewel/tattoo/line/jewel-radius sheets; filtered edges/connectors to active ascendancy; kept exact group/orbit-derived vector arcs (textured PoB1 line quads were inaccurate in Canvas2D and were disabled). 829 tests, overlay 129.

**In 1.0.1218:** Re-enabled the official PoE1 line/orbit connector atlas with proper **projective** texture mapping: `unitSquareHomography` + 4×4 tessellation (`drawTreeArtProjectiveQuad`). Affine-only 2-triangle mapping had distorted/split the arcs; the projective version draws PoB's official gold curved connectors connected to nodes. 829 tests, overlay 129.

**In 1.0.1219 (connector hotfix):** 1.0.1218's homography was wrong and visibly worsened PoE1 connectors. Verified in PoB's `SimpleGraphic` source that `DrawImageQuad` uses two affine triangles `{0,1,2,0,2,3}`. Real mismatch: PoB's `BuildArc/BuildConnector` uses the legacy connector PNG dimensions from `self.assets` (Orbit1 34 → Orbit6 327; LineConnector 736×16), not the downsampled 3_29 atlas sprite rects (130 → 322; 368×13). Reverted PoE1 connectors to affine quads but pass those legacy sizes for geometry; official 3_29 atlas supplies texture. Source capture with node-center markers (`poe1-legacy-node-markers.png`) showed arcs meet nodes. 829 tests; source/installed smoke pass.

**In 1.0.1220 (actual connector fix):** 1219 was still wrong because the 3_29 `line-3.png` atlas uses **three concentric arcs per Orbit3 tile**, while PoB uses legacy **single-arc** connector PNGs (`TreeData/Orbit*.png`, `LineConnector*.png`; 21 files). Manifest builder now copies/records those files and exact dimensions under `legacyConnectors`; `treeArtFilesFor` loads them; `buildPoe1TexturedConnectors` uses those per-file PNGs + PoB affine math. Source capture `poe1-tree-pob-legacy-png.png` confirms the correct single-line connector look; installed 1.0.1220 running after release.

**In 1.0.1221 (remaining long-line gaps):** PoE1 straight connector texture is finite (736px) and `endS = dist/(736*1.33) > 1` for 82 of 1,298 straight connectors (max 2.45). Canvas2D doesn't wrap UVs, so lines stopped short — the gaps user circled on 1.0.1220. Applied the same `ceil(endS)` seamless tiling already used by `buildPoe2TexturedConnectors` (post-1.0.32 round 3j) to `buildPoe1TexturedConnectors`, via along-edge interpolation and full 0..1 textures. Before/after canvas diff (`poe1-tree-pob-legacy-png.png` vs `poe1-tree-tiled-longlines.png`) showed 8,364 changed pixels only at long links and crop confirmed mid-air line ends reaching nodes. Added regression assertion.

**In 1.0.1222:** PoE1 socketed jewels now draw colored jewel overlays (4 in Hexblast dot) and PoB's blue `Shaded*Ring` jewel-radius rings (3): `_16` radii Small 960 → Massive 2880, Variable inner/outer pairs; Thread of Hope Massive maps index 9, Impossible Escape renders at Iron Reflexes (inner 150), others at socket. Manifest copies 4 `jewelRings` from PoB Assets. Builds UI now has dedicated Path of Exile 1/Path of Exile 2 tabs; `renderSourceBar` filters POB and local builds by `buildGameOf`, per-game selection remembered in `nyxih.pobBuilds.lastByGame` + `nyxih.pobBuilds.game`; boot uses last POB selection or populated library. Dropdown scroll fix: global capture scroll now ignores events from `#pb-menu`, so long pickers don't vanish mid-scroll. Smoke setup clears the new keys and fallback picks populated library; 829 tests, overlay 129, source/installed smoke pass.

**In 1.0.1223:** PoE1 ascendancy medallions now use PoB `DrawAsset` 1.33× scale (`scale * 1.33`) instead of `scale` — fixes too-small art with points outside it; selected 1.0, others 0.5. Removed PoE1 active-asc filter so all 37 medallions + all ascend nodes render (matches PoB; user screenshot had 3 Witch medallions; previously only 1). Added PoE1 cluster-jewel graph support: new `data/poe1/cluster-jewels.json` (3 size templates, 300 notables, 42 expansion sockets, orbit offsets), `scripts/build-poe1-cluster-jewels.mjs`, `src/renderer/js/poe1-cluster-jewels.js` (PoB BuildSubgraph port: notable/small index rules, orbit translation, nested socket recursion, mastery node, ring+parent links). `pob-data.passiveTree` attaches clusterJewels; wireTreeArt applies for PoE1. Hexblast dot now 2936 nodes (was 2368), 130 allocated (all present; 15 previously missing), 114 allocated edges, 8 jewel overlays (was 4), 37 ascendancy portraits (1 selected), 3 radius rings. 830 tests.

**In 1.0.1224:** Socket hover tooltips now include the socketed jewel's rarity, name, base type and meaningful raw item lines via `treeJewelTooltipHtml(raw)`; `entry.jewelRaw` set for all spec jewels. Live hover verified all 8 Hexblast dot sockets (Watcher's Eye, Thread of Hope, Impossible Escape, Light of Meaning, Blight Joy, Empyrean Solace, Soul Wound, Chimeric Wound). Removed `.pb-pill` boxes from tree summary `5 mastery selections` and `Tree 3_29`; plain text separated with `·`. Fixed test to 13px minimum label.

**In 1.0.1225:** Added both-game Mobalytics import in `src/main/pob.js` (`parseMobalyticsUrl` + `fetchMobalyticsPob`): public GraphQL for `/api/poe-2` and `/api/poe`, compact document query by `id` or `slug`, reads `pobCode`, decodes and returns title+game. Live verified supplied PoE2 profile UUID and PoE1 Fubgun guide; PoE2 featured slug works, no-code guides show clear message. Unified Builds UI: compact inline `.pb-game-switch` before picker, no big tabs; boot pulls `getState().settings.gameProfile` as default (manual switch still filters); new labels Locate PoB 1/2 Folder and Import from website; remove tree summary strip; move tree search into preset row and put Update build from Source right before it; import dialog copy updated. Price-check defaults: valuable explicit rolls ticked regardless of tier (`isValuableDefaultRoll`), incl damage, DoT, +levels, crit, max life, resistances, attack speed/cast speed; armour added damage; crafted/rune/etc excluded. Tests updated 832, overlay 129. Smoke harness updated for new UI labels/fields. Release 1.0.1225 installed.

**In 1.0.1226:** Mobalytics PoB2 export includes 4 specs at treeVersions 0_3,0_4,0_5,1_0; only 1_0 dots were bundled → old specs got wrong current geometry, travel routes missing. Added per-version datasets from installed PoB TreeData: PoE2 0_1–0_5 (6 files total with1_0), PoE1 3_25–3_28 (now3_25–3_30 total). Both generators now take version arg and write `passive-tree-dots-<version>.json` for non-default. `renderStatsSidebar` no longer hides all cached stats when off active preset; it shows Off preset note + stats. Added global `treeWorldCaches` LRU8 reused across rerenders, keyed by build id/importedAt/spec/treeVersion/game+canvas size; lowered world bitmap cap 16M→8M. Measured PoE2 four-tree switches 0.33–0.48s, PoE1 seven-tree 0.17–0.27s; old bad versions stat rows0 now25, edges100/111/108/132. 833 tests. Release f279d5e9.

**In 1.0.1227:** tree progress switching is in-place. New `applyTreeSpecInPlace(build,nextSpec)` (before renderTreeArtView) honors data-tree-spec change when target treeVersion is already cached: sets state.treeSpecId, clones only canvas to drop old listeners, calls wireTreeArt against the cached target version scene, updates renderStatsSidebar / custom select label / tree tab count, returns true; handler only falls back to renderMain otherwise. No full host.innerHTML or full tree DOM reload. Measured PoE2 cold-first-version loads (after reload) 347/253/306/203ms then warm 30/36/40/28ms and 27–34ms; PoE1 guide first pass 86–114ms, second 16–27ms. 833 tests, overlay129. Release 06683ce7.

**In 1.0.1228:** fixed 1.0.1227 in-place regression where tree 4 (1_0) rendered stretched because `.pb-tree-frame` kept previous version's aspect ratio. `applyTreeSpecInPlace` now sets target aspect ratio from target bounds before wiring and shifts `treeView.ty` by (targetHeight-oldHeight)/2 to preserve relative centre. HydrateTreeData now takes version, prefetches every unique treeSpec version when tree opens, and its finally uses in-place apply if tree canvas exists (no renderMain/full page flash for first visit). Also updates legend/aria. Verified 4 PoE2 versions: domKept true, ratios 1000/1036, 1000/1038, 1000/1030, 1000/888; cold 297/221/407/243ms, warm22–31ms. Installed1.0.1228.

**In 1.0.1229:** listing `.ggg-price` was plain div; now button with data-sort-key="price", arrow hover/active states. Generic sort handler starts price ascending then toggles; CSS button reset/hover added. **Scope correction:** briefly added Spirit/pseudo total sort + bracket parsing, then user said official trade doesn't do that; all Spirit-related changes reverted (search-sort helper, search.js import/serverIndexed/mod override, search-service bracket parse/export). Final only changes 5 files + new price test. 834 tests.

**In 1.0.1230:** Mobalytics guides with no PoB code now import via native Build Planner `exportToGame` variants. New `src/main/mobalytics-native.js` builds PoB-shaped XML from ascendancy code, passives stringIds, inventory slots, skills and GraphQL gem names; new metadata file `data/poe2/mobalytics-native-meta.json` (5459 passive→hash, 27 ascendancy codes) from generator script. `fetchMobalyticsPob` falls back for poe2 when `pobCode` null. Screamheart Whirling Viper guide verified live: six presets, node counts156/38/62/84/123/156 all mapped, items17/13/14/15/15/17, skills10/6/5/5/6/12; zero stats (native planner has none). 836 tests, overlay129.

**In 1.0.1231:** Maxroll PoE2 planner share links now import via `parseMaxrollPlannerUrl` + `fetchMaxrollPlanner` (fetch HTML, parse Remix context loaderData['poe2-planner-by-id'].profile, convertMaxrollPlanner in new `src/main/maxroll-native.js`). Profiles → shared Title sets: s66a8402 has 5 (1. LVL60-78 97 nodes, 2. LVL79+127, 3. LVL90+146 active, live setup149, Final Form132); items15/15/16/19/10; skillgroups9/8/10/9/8; Shadow/Assassin/level95; notes5060 chars. Item text from bundled game min data; no stats. Written guide notes: `rich-text-notes.js` flatten Slate; Mobalytics full document query file `mobalytics-document.graphql` + `extractMobalyticsGuideNotes` (Screamheart guide 18406 chars, Poison guide390) and Maxroll globalNotes/widgetNotes. Decoder returns guideNotes; import/update merge into data.notes. 838 tests; overlay129.

**In 1.0.1232:** fixed installed Maxroll import ENOENT on dev-only `data/poe2/game/base_items.min.json`. New `scripts/build-poe2-maxroll-game-meta.mjs` generates shipped `data/poe2/maxroll-game-meta.json` (5500 bases, 14897 mod text/stat-id entries, 514 uniques, 1492 gem names/types, 3.24MB); `maxroll-native.js` now reads that. Installed package directly verified converter works. 838 tests.

**In 1.0.1233:** campaign guide minipanel auto progression first pass. `buildZoneIndex` adds guide step IDs, `provenBy` for travel-only titles resolved to a known destination (longest match in destination clause; town fallback) and `pointReward` for Weapon Set points. `#applyProofs` scans guide entries; parseLogLine now parses "Weapon Set Passive Skill Points"; `#applyGuidePoints` completes exact zone+kind+amount with auto flag. No boss kill inference from zone entry. `state.guide` returned with done/auto; tasks.js renders done items line-through (`.is-done`) instead of dropping `here`; items get data-task-id. Campaign review gating: `reviewUnlocked = endgameSeen && !zoneEntry` and main.js respects it; fixes Kyro_V screenshot where old active Kyro_P showed review on new char. New `test/campaign-guide-progress.test.mjs`; 841 tests.

**In 1.0.1234:** user saw 29 `Shadow · Cluster Trap` xml smoke fixtures in real library (30 cap) plus their `asd` Maxroll build. Root cause: smoke removed localStorage and imported fixture each run without restore; failed source runs wiped/replaced. Cleaned 29 (backed up to `.smoke/user-builds-before-cleanup-1234.json`), kept `asd`. Added local-build Rename/Remove header buttons (`data-rename-build`, `data-save-build-name`, `data-cancel-build-rename`, `data-remove-build`), inline input, `renameBuild`, CSS; source/installed smoke now captures pre-clear 5 localStorage keys from Companion, then clears/reloads Builds window storage, and restores both windows after checks. Debug logs `SMOKE_BUILDS_LIBRARY saved/restored...` remain in smoke output. Added test/build-library-actions.test.mjs; 843 tests. Live CDP tested rename/back/delete/restore/reload.

**In 1.0.1235:** Helper panel minimize now collapses in place: tasks.js local `collapsed`/`justExpandedAt`; `.is-collapsed` CSS hides zone/act/tools/list, keeps `Nyxih Helper` header, header becomes clickable no-drag, fitTasksWindow allows 48px min, click header reopens. Old minimize unpin removed. Every guide/objective row with id now clickable toggles manual done via `campaignToggle` then refetches `campaignState` and renders; done remains visible crossed out. Added test/helper-interactions.test.mjs; 845 tests. Auto tracking still only 1.0.1233 travel + Weapon Set points; boss kills without log signal manual. Live CDP: 379→61→379; Defeat Beira click done true line-through then undo false.

**In 1.0.1236:** user's Grelwood screenshot showed optional not-done and done rows both `--muted`. tasks.css now not-done `.tasks-text` brass-tinted `color-mix(72% --brass-bright, --title)`, optional not-done 64%, done remains `--muted`+line-through. Live computed: active `Head to The Grim Tangle` color(srgb .783,.739,.565), done rows rgb(145,149,150). Helper state visuals only. 846 tests. Release6575d804.

**In 1.0.1237:** Rapid Buy name cut/default/group/resize and tracker catch-up. `window.js` default width derives from two 24px action buttons (6-button/3×2 line =159px, ×3 +23 =500), minWidth/minHeight 1 and upper clamps removed; settings default width 500. Same-account consecutive visible listing runs≥2 wrapped in `.rb-seller-group` subtle brass frame; no group color so rarity name colors remain (verified). CSS media ≤190 name/price hidden, actions centered; ≤130 title hidden; ≤76 header refresh/open hidden. Tracker: prime only replayed zones after last level-up, leaving store at older Grelwood when latest zone (Grim Tangle) was before latest level7; now prime records latest zone/hint/id and calls #visit when no after-level zone. Live after restart caught up to Cemetery of Eternals, done12/auto6. Added rapid group/resize tests + prime regression; 849 tests.

**In 1.0.1238:** user in Tomb saw `Head back to Cemetery of the Eternals` auto-strruck. Root: #applyProofs matched any earlier destination visit. Fix: guide entries carry guideSource; #applyProofs requires source zone in character.visits before destination proof marks. Clears Red Vale Head back to town and both Mausoleum/Tomb return false ticks. Cleaned Kyro_V done/auto IDs guide:act1:5:2, 8:2, 9:2 (12→9 done, 5→3 auto; backup `.smoke/kyro-v-done-before-return-fix-1238.json`); other manual Grelwood ticks kept. Added regression; 850 tests. Live after install/relaunch: Kyro_V level9 Mausoleum, done9 auto3 false absent.

**In 1.0.1239:** user called out vague optional step “defeat the extra enemy” in Mausoleum. Replaced title with Rite of Blood room + Blood Basin; direction now gives pillar switch just outside sealed Rite of Blood room → Blood Basin → Sanguar Acolyte (rare) → Reforging Hammer → Varric in Clearfell Encampment → rare weapon from Weapon Cache → Crimson Copper at Reforging Bench; rewardText Reforging Bench · rare weapon. Sources Game8/OutputLag/Gamer.org, verified 1.0. dataVersion 7→8. Audit: 54 other vague/short optional rows flagged for future verified content pass. 850 tests.

**In 1.0.1240:** live 1.0 play proved Finn after Freythorn gives only the Ruby/Sapphire/Topaz Charm choice — no Vagrant's Brew/+10 maximum Life. Stale RaidDex/wiki entries contradicted; current Game8 1.0 side-quest list and Playermanual 1.0 checklist show charm only. Changed Freythorn Finn title/direction/rewardText, guide-tips Act1, notes correction; dataVersion 8→9, updated 2026-12-25. Tests assert absence of Vagrant/claim. 850 tests.

**In 1.0.1241:** batched two-game research patch after the user asked for a broad source sweep. PoE1 corrected Reliquary→Teardrop, Safe Passage→Cathedral Rooftop/flask choices, Silver Locket→Broken Bridge, Fetid/Dread duplicate directions, Kitava chaos penalty, Garukhan rescue; added seven hidden/optional extras (Upper Prison, Act5 Reliquary, Grand Promenade, Karui Fortress, Vastiri Desert, Refinery, Ossuary Facetor’s Lens+Elixir) and refreshed tips for 3.27 free Identify/gold respec, 3.29 socket colours, 3.30 Covens/Faustus, Divine Vessel checklist. PoE2 corrected final Book of Specialisation to Doryani at Ziggurat Refuge; added Rafe’s Stash L13 Spirit Gem, Ring of Statues solution, Cassius marker bug, Estate hidden room trigger, Well of Souls Abyss crafting; tips for item-level-15 vendor cap, checkpoint resets, Ctrl-click identify, Atlas point sources, Expedition boons and Martyr point. Deferred unresolved PoE2 claims (chaos book, fishing point, Runestones). Source reports in docs/GUIDE-RESEARCH-2026-12-25-POE1.md / -POE2.md. 852 tests; data v3.30-campaign.8 / v1.0-guide-nyxih-10. The earlier unpublished 1.0.1241 quick-tip hotfix attempt was cancelled before tag/push; its fix is folded into this release.

**In 1.0.1242:** hotfix for user-visible guide semantics. Spirit and point rewards no longer show OPTIONAL or muted state; point reward text uses gold (plus passive, Weapon Set, Ascendancy and respec points/book rewards); actual Spirit stays blue, while Uncut Spirit Gems are excluded and remain optional/neutral. Applied in Helper (`tasks.js`) and Companion (`feed.js`), plus optional type objective flags; source data flags unchanged. New guide-reward-semantics tests; total855. Source smoke OK 260/64, installed smoke OK312/93, both 96 shots/0 errors; installed bundle contains classifier. Release c0d427da, CI51831802370; setup192,447,714 sha y1MF... portable174,973,453 blockmap201,973.

**In 1.0.1243:** Ogham Manor now says Candlemass: Psalm of Madness → kill her → right-click her Essence for permanent +20 maximum Life; Count Geonor: descend through all three floors to the Arena lift on the lowest floor. Permanent stat rewards (max Life/Mana/ES, numeric resistance %, Charm Slot, thresholds/regen, Tattoo choices, Kaom/Rakiata, flask recovery) no longer show OPTIONAL; ordinary loot stays optional. 855 tests, overlay129, source retry SMOKE_OK after one known N-lens stale-focus fail; installed SMOKE_OK; installed data v11. Release8d911722 CI51834484779.


**In 1.0.1244:** one-line Trade Search header (left Search/Clear/Hide filters/Save search/Listings+count; right Live/Rapid Buy), removed Layout/Price/Open on site buttons and league suffix. Companion close X 34→24px, topbar right padding 52→42. Ancient Vows sources: Kabala Clan Relic from serpent enemies in Keth or The Lost City, Sun Clan Relic from Sun Clan (hyena) enemies in The Bone Pits; Keth/Bone Pits/Lost City guide rows updated. Source smoke and installed smoke passed on retry after known transient lens flakes. Release b47c6527 tag1.0.1244 CI51845207286; setup192,448,038 sha oh/A... portable174,976,688 blockmap201,973.

**In 1.0.1245:** user corrected that stat filters must sit with the other filters in the left column, not above Listings. Moved #stat-filter-block into #filters-pane after #filters-groups; right stats-pane has only results header + listings. Kept one-line header, 24px X, removed buttons. Source smoke SMOKE_OK 260/63 with screenshot confirming left column; installed SMOKE_OK357/80; installed HTML containment verified. Release09360aec tag1.0.1245 CI51847142582; setup192,448,020 sha h0lj... portable174,974,998 blockmap201,862. Snapshot restored.

**In 1.0.1246:** filters stay visible. Removed Hide/Show filters button, setFiltersCollapsed/filters-collapsed state and keepFiltersOpen. Moved Search/Clear into .filters-actions centered at bottom of left filter column; results header now left = Save search + Listings/count, right = Live/Rapid Buy. Tests855, overlay129, source smoke259/84 screenshot confirmed, installed smoke289/88; installed HTML checked; snapshot restored. Release50804a77 tag1.0.1246 CI51854111590.

**In 1.0.1247:** user Mobalytics profile build URL `/poe-2/profile/787prada/builds/1-0-the-infinite-eclipse-reapers-touch-assassin-end-game-build-guide` failed with “could not open”. Root: treated profile slug as featured `/builds/<slug>` and queried userGeneratedDocumentBySlug → live NOT_FOUND. Added kind profileSlug with author; lookup now uses userGeneratedDocumentBySlugifiedName(input: NgfUserGeneratedDocumentInputBySlugifiedName!{slugifiedName,authorProfileName}); response path uses same field and existing pobCode/native fallback. Live returned native build id3f5e14c9…, 23,787-byte XML, guideNotes15000, name Infinite Eclipse; regression test in pob-import. 856 tests. Release91afd5b4 CI51858920752; setup192,448,100 shaqY2W... portable174,973,879 blockmap201,977. Snapshot restored.

**In 1.0.1248:** Builds gear hover previews now use Price Check’s exported gggListingDetailHtml via new build-item-preview.js; loads search-card.js + search-ggg.css and uses pb-ggg-tip framed panel. Raw Path of Building markup stripped; real mods separated from guide-note description; properties/LevelReq/item level preserved. Screenshot confirmed Mjölner in GGG card. Gem/tree tooltips unchanged. 859 tests. Release2d9e79a5 CI51863474747.

**In 1.0.1249:** fixed 1.0.1248 Builds preview regression: remove all guide commentary; enrich Mobalytics raw items with shipped base-details (poe1 973 bases 153,702B; poe2 2,507 bases 358,832B) via new nyxih:pob:item-details IPC/preload; Builds hydrates art details and passes to pobItemPreviewListing(entry,baseDetail). Panel now complete format: class tag, properties, requirements, real mods, derived DPS stats; raw values preferred, no seller price/tier labels. Plate Piercer derives Dagger/78-153 Phys/40-62 Cold/22.05crit/2.21aps/L75,94Dex,74Int/DPS368; Reckoner Evasion998/ES307. 861 tests, source/installed smoke passed. Release23a43d20 CI51867561073.

**In 1.0.1250:** removed 1.0.1249 fabricated base-derived Builds stats. Found Mobalytics planner GraphQL equipment commonItem.stats/requirements/explicitDescriptions; integrated fetchMobalyticsEquipment + normalizeMobalyticsEquipment + itemMetadata variants on native import; old saved native Mobalytics builds auto-hydrate via nyxih:pob:mobalytics-equipment guarded by native notes. Preview now shows real Reckoner 1433 evasion/435 ES (not998/307), Quality20/ilvl82 and actual 194/58/139/28/50 mods; PlatePiercer real 119-213 phys/49-77 cold/23.25crit/2.23aps/ilvl77/DPS510.7. Mobalytics runes are slug/icon only (no effect text), price/tier badges unavailable. 862 tests. Release200a711c CI51879802051.

**In 1.0.1251:** user trust rule: no made-up/inferred data, only fields from supplied link. Removed remaining derivations from1.0.1250: statsFromProperties DPS/PDPS/EDPS, base-detail class label and implicit fallback, pobItemDetails IPC/preload/cache, base-details data files, generator changes. Converter only uses authoritative metadata (Mobalytics payload) or literal item text. Omitted: calculated DPS, inferred implicit Tailwind, rune effects, price/tiers. 862 tests. Release bdd567c3 CI51881788660.

**In 1.0.1252:** fixed Maxroll missing armor: maxroll-native.js now exports maxrollDefenceStats/maxrollItemMetadata using PoB2 exact formula round((base+flat)*(1+inc/100)*(1+quality/100)) from each Maxroll item's supplied properties/stats. Doom Skin 1058/324; cross-check Mobalytics case1433/435 exact. convertMaxrollPlanner & fetchMaxrollPlanner pass itemMetadata; hydrateMaxrollItems + nyxih:pob:maxroll-items IPC/preload backfill saved Maxroll build. Also fixed PoB advanced-copy metadata prefixes wrongly dropped as commentary; canonical Evasion→Evasion Rating, Ward→Runic Ward. Real SolvedExile decoded build verified 876/256 etc. All source previews use only supplied fields; still omit source-missing tiers/price/DPS. 865 tests. Releasef032146f CI51886036728.

**In 1.0.1253:** RageSpiral Amethyst Ring looked like no implicit. Maxroll item50 has stats.implicit{} plus __missing_explicit__1419__:base_chaos_damage_resistance_%11; base FourRing6 implicit RingImplicitChaosResistance1 range7-13 so recoverBaseImplicit shows +11% Chaos Resistance implicit. Builder now stores base implicits (5500); maxroll-native modTextMatchesValues/unresolvedStatText/recoverBaseImplicit recover unknown stat text (Hypnotic Essence: 3% increased Damage with Ambushing Skills); dummy skipped. itemText includes recovered lines. 866 tests; source253/70; installed305/92; zero errors. Release0b02b246 CI51890433723.

**In 1.0.1254:** RageSpiral implicit still missing because old saved Maxroll metadata (from1.0.1252) had no recovered lines and hydration skipped when any metadata existed. User directed Refresh must do real reimport. Added ITEM_METADATA_VERSION=2 + data.itemMetadataVersion; hydrateMobalyticsEquipment/hydrateMaxrollItems now call full updateBuildFromSource(null,{silent:true}) once pending/tried for stale metadata, rather than partial metadata IPC. Top Refresh button invokes updateBuildFromSource for selected remote or PoB local file, folder rescan only fallback. Removed nyxih:pob:mobalytics-equipment and nyxih:pob:maxroll-items IPC/preload endpoints (main fetch helpers remain). Existing caches get full source reimport. All sources rule unchanged. Release218e5580 CI51892539076.

**In 1.0.1255:** fixed Maxroll numeric formatting (crit739 units, added damage fixed min+ranged max, negative reduced values). Replaced positional modText with numberTokens/replacementForToken/renderModTemplate mapping stats by values and fixed-point scale; all86 live items zero leftover ranges. ITEM_METADATA_VERSION=3 triggers full reimport of old v2 descriptions. Release5f62c35c CI51902491952.

**In 1.0.1256:** Price Check DPS roll labels showed float tails (353.1041379310345). Added concisePropertyRoll(max2 decimals trim zeros) used for rollText in PoE2 EE2 and PoE1 propertyFilterRows; underlying roll/min/max unchanged. Test reproduces104.3999→104.4 and86.3999→86.4. Releasea5c371c7 CI51952735058.

**In 1.0.1257:** user screenshots showed PoE2 Price Check still sparse. Actual path selectPoe2PseudoDefaultIds never applied valuable explicit rules (tests called selectRareDefaultIds); fixed + aggregated explicit bypass. Tier5-or-better valuable families; always flat added damage and exact levels; mana regen/on-kill, rarity, defense/ES/spirit/deflection added. Flasks all mods. groupMin exact check moved before EE2 branch. User follow-up: all Price Check number fields/labels max1 decimal: concisePropertyRoll uses1 decimal; renderer oneDecimalDisplay formats default inputs; crit step0.1/min floored19.8. Rapid Buy .rb-head user-select none fixed title drag. 871 tests, audit129, source206/34, installed214/40, zero errors. Release57f209b0 CI51965393475.

**Shipped in 1.0.1202 (previous pending notes, now released):** `8ebfb07e` resolves the last 16 targetable matcher strings — 12 jewel-color wordings → `explicit.stat_853326030`, 4 Wind chance variants → `explicit.stat_1555892157`; probe now 8 unresolved of 5,491, all 8 have no trade IDs. Suite **800/800**. `wordedValueStat` is now exported for tests.
`4a8d354e` APT unique implicit hiding: non-corrupted PoE1 uniques leave ordinary implicit-only groups unticked (Zana 5/6 enabled); corrupted uniques and unique jewels keep implicits. Variant/fixedStats classification remains open. Suite 800.
`309dd209` local-twin pseudo matching: strip trailing `(Local)` in pseudoFor/secondary contributions; local +ES twin feeds total ES. Regression added; suite **801**.
`9e92e2cd` tablet guard: exclude per-element/all-element secondary resistance pseudos from endgame all-mods default; generic total stays enabled, Cold-specific unticked on a tablet test. Suite **802**.
`fd67a85d` PoE2 total Chaos Resistance pseudo now ticked by default like PoE1; PoE1 sole-crafted and PoE2 sole-augment exceptions. Tests stay **802** (extended existing default regression). Docs label cleanup included.
`7e470581` crafted/desecrated-only groups no longer default-tick in rare selection; Tier-2 explicit still ticks. Added regression. Suite **803**. Still not applied/validated: ordinary PoE2 implicit default, quality row.
`f795c5cc` PoE2 elemental caster weapons (Wands/Sceptres/Staves) tick Total DPS and Edps at >=15%; Pdps/APS/crit stay unticked. Updated caster default test. Suite 803.
`3bd95224` non-flask quality defaults: >20 for non-rare weapons/armour and all flasks, charms >=10, rare weapons/armour off; renderer mirrors thresholds. Regression added. Suite 804.
`15f02aae` live DB refresh: one new stat 9526/9526; tradeItems 824→853, uniques 831→862. New generic data classes Accessories/Armour/Weapons added to PoE2 unsupported set (supported classes now 70); four new no-mod unique names added to runtime-only layout list. Tests 804.
`588b216b` movement-speed pseudo now defaults on unless sole implicit; explicit/mixed sources tick. Tests 805. Docs note a newly discovered corrected reference reading: EE2 active rare/magic default is initUiModFilters pseudo preset (even Tier 1–2 raw explicit off), Nyxih still uses exact-style selection for PoE2 only; PoE2 switch to pseudo preset remains open.
`4908e689` granted skill default gate: only level>=19 skill rows tick; lower-level stays visible unticked. Extended Grants Skill regression. Tests 805. Tried broad PoE2 pseudo-preset switch again (10 tests conflict) and reverted; documented open.
`78beb48d` physical DPS default allow-list: daggers/claws/talismans keep pdps unticked; PoE1 attack staves allowed via warstaff tag. Twyzel test updated. Tests 805.
`42a8ec94` veiled defaults: PoE2 rare/magic veiled gets `misc.ilvl` = printed ilvl by default (helper defaultVeiledItemLevelMins), no veiled flag; unique keeps veiled flag. Added tests; actual Standard query showed 19 results with ilvl78 no veiled. Then `526328e8` added the unrevealed-mod count pseudo. Suite 805.
`526328e8` unique veiled PoE2 now sends `pseudo.pseudo_number_of_unrevealed_mods` min=count of `item.veiledMods` (fixture 5) alongside veiled flag; nonunique no count. Regression added. Suite 805.
`c9d46da7` major correction: PoE2 ordinary rare/magic defaults now use the EE2 active `initUiModFilters` pseudo preset for both games. Raw explicit T1–2, ordinary implicits, crafted/desecrated, normal rune/soul-core rows stay unticked; optionized (`tradeId|N`) and granted skills >=19 remain selected. Updated ~8 old regression expectations. Uniques still previous visible-window rule. Suite 805.
`d0c48562` adds a direct pseudo-preset regression covering pseudo life, optionized allocates, max-level skill vs low-level skill, raw explicit tier2 disabled. Suite **806**.
**Pending batch snapshot (round 34):** 32 commits ahead of `origin/main`; 16 code/data/fix commits plus 16 note commits; suite **806**. Next version is still **1.0.1202**. Do not release yet — continue batching; a premature version bump was reverted in round 33 (tree clean at `46367f07`).

## 2026-12-24 — Release 1.0.1201: resistance pseudos and multi-placeholder wordings

- Released batch: `dcadaf2d` per-element Fire/Cold/Lightning resistance secondary pseudos; `1fd327e3` three multi-placeholder wording aliases; `318aace9` all-element minimum pseudo (formula all-res + lowest individual element). Matcher probe 27→**24** unresolved (8 no trade IDs, 16 targets = 12 jewel colours + 4 wind chances). Suite **799/799**.
- Live gate picked up 3 new PoE2 stats (9522→**9525**), rebuilt DB; coverage 9525/9525 PoE2 + 18459/18459 PoE1.
- First fresh-profile smoke failed with known N-lens stale focus flake; second fresh profile passed SMOKE_OK / 0 `rendererErrors: []` / Price 222/44, state restored.
- **Verified:** audit129/129, validate2/31, notes/diff clean; CI 51492607298 success; setup 183,150,849 SHA matches latest.yml; portable166,666,795 blockmap192,616; local183,135,871 installed1.0.1201.0; packaged client/pseudo/stats/DB match.

**Batching policy update (2026-12-24):** 1.0.1201 was still too early for the user. Do **not** cut/push another release until roughly **50 small fixes** are accumulated (or there is a genuinely major change). Continue accumulating local commits; keep the published version at 1.0.1201 until then.

## 2026-12-24 — Release 1.0.1200: APT PoE1 parity batch and version-line return

- Batch includes the local commits `4178b914`, `0961a872`, `42c82b9e`, `1a7ae2a6` (pushed together with release commit `24a97bf0`).
- APT PoE1 10% roll defaults; PoE1 pseudo preset; PoE1 single-source pseudos; PoE2 extra attack-speed/physical pseudo rules gated to PoE1; future releases stay on 1.0.x.
- Updater `allowDowngrade=true` lets installed 1.1.x clients accept this lower-semver 1.0.1200 batch. Suites: **796/796**.
- Live gate picked up one new PoE2 stat (9521→**9522**), rebuilt DB; live coverage 9522/9522 PoE2 + 18459/18459 PoE1.
- **Verified:** audit 129/129, validate 2/31 warnings, notes/diff clean; CI 51490025344 success; setup 183,148,694 SHA matches latest.yml; portable 166,666,885, blockmap 192,544; local install 183,133,761 → installed 1.0.1200.0; packaged client/pseudo/updater/DB match; smoke first try `SMOKE_OK`, Price 270/58 ms; state restored.

## 2026-12-24 — Release 1.1.19: APT PoE1 total Chaos Resistance parity

- PoE1 `alwaysAggregate` for total chaos pseudo (any source: explicit/implicit/hybrid). Previously only hybrid fire/cold/lightning + chaos aggregated. Never feeds elemental.
- `selectRareDefaultIds`: for item.game==='poe1' total chaos pseudo ticked unless its sole source type is crafted (APT hide rule). Updated old test expecting specific; added default selection across explicit/sole crafted/crafted+explicit. Tests 792.
- Live dict refreshed 9520→9521 (+1 official), rebuilt.
- **Verified:** 792/792 tests, audit129, validate2/31, live 9521/9521 + 18459/18459 zero gaps; CI51486804598; setup183,147,692 SHA matches latest.yml; local183,132,742 installed1.1.19.0; packaged client/DB match; smoke first try SMOKE_OK Price270/49.

## 2026-12-24 — Release 1.1.18: single-source pseudo replacement, APT audit

- PoE2 `groupFilters` now always replaces single matching sources for EE2 pseudo list (life/mana/ES/strength/dex/int/all attr/inc ES/movement/total ele res/total chaos res). Attack speed and phys remain multi-source. Updated existing Life regression (single explicit +37 => pseudo total life37, pseudo true); full suite stays 791.
- Live dict bumped 9517→9520 (+3 official), rebuilt PoE2 DB. Docs current count 9520/9520.
- **APT PoE1 read-only audit (no code fixes yet)** recorded in docs/EE2_PARITY_AUDIT.md: rare default should use pseudo preset not T1–2 exact; total Chaos pseudo default (except single crafted); APT 10% roll vs Nyxih 5%; unique formula 10% range width; merged stat-wording OR/div_by_100 etc; unique preset Variant/hiding. All reproduced offline except #6 source-traced. Need reconcile EE2 vs APT policies.
- **Verified:** 791/791 tests, audit 129/129, validate 2/31, live 9520/9520 + 18459/18459; CI 51484861251; setup 183,146,469 SHA matches latest.yml; local 183,131,520 installed 1.1.18.0; packaged client/DB match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored.

## 2026-12-24 — Release 1.1.17: classless Meta Skill Gem parsing

- Parser: `Rarity: Gem` with no Item Class is inferred as `Meta Skill Gems` (including classless detection), parsed as gem so `Level:` becomes gemLevel; mod parsing skipped for classless gem so instruction paragraphs don't become mods. This makes price category gem.metagem. Fixture regression added.
- Limits: old EE2 Mirage Archer fixture no longer exists in current matrix/trade data; parse regression only, live price query not validated.
- **Verified:** 791/791 tests, audit 129/129, validate 2/31 warnings, live 9517/9517 + 18459/18459 zero gaps; CI 51482542899 success; setup 183,145,558 hash matches latest.yml; local 183,130,597 installed 1.1.17.0; packaged item-parser match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored.

## 2026-12-24 — Release 1.1.16: PoE2 property labels

- Parser now recognises `Spirit:`, `Block chance:`, `Runic Ward:` and `Reload Time:`. `Spirit` stored in item.defences.spirit; adds default-enabled property row `armour.spirit` (sample 152 min144) sent to `equipment_filters.filters.spirit`; removes local `#% increased Spirit` stat row while property present. Block chance maps block, Runic Ward maps ward; reload is optional disabled row `weapon.reload_time` default max 0.61 for 0.60.
- Added parser/preview/query regression. Property-label open finding marked resolved; classless Meta Skill Gems and pseudo/optionized/roll-default findings still open.
- **Verified:** 790/790 tests, audit 129/129, validate 2/31 warnings, live 9517/9517 + 18459/18459 zero gaps; CI 51480388375 success; setup 183,145,288 hash matches latest.yml; local 183,130,369 installed 1.1.16.0; packaged client/item-parser match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored.

## 2026-12-24 — Release 1.1.15: tablet clamp correction, Grants Skill filters

- **Critical correction:** 1.1.12's two-sided tablet roll clamp was wrong. EE2 searchInRange=0 sets value=value default, then filterFillMinMax keeps only the better side. Nyxih positive tablet modifiers now send min=printed roll, max=null; negative roll max clamp only. Test expects 26/18 min and null max. Allows better rolls to match (26 sample accepts 27–35).
- **Grants Skill restored:** item-parser.js previously skipped headerless Grants Skill lines when advanced; now keeps them as type 'skill'. Real advanced wand sample maps `Grants Skill: Level 20 Chaos Bolt` to enabled `skill.chaosbolt` min20; new test. This may make other advanced items include grant filters.
- Added final charge-use alias → matcher probe 27 unresolved (8 no trade ids, 19 targets).
- **Round-3 filter/parser diff findings recorded in docs/EE2_PARITY_AUDIT.md**: open single-source pseudo aggregation (EE2 replaces single source too), Nyxih extra attack speed/phys pseudo rules EE2 has commented out, missing per-element resistance pseudos, same-text optionized OR-merge vs EE2 parsed option, rare/magic 5%/exact high-roll defaults vs EE2 2% band rule, unrecognized PoE2 Spirit/Block chance/Runic Ward/Reload Time property labels, classless Meta Skill Gem loses level/category.
- **Verified:** 789/789 tests, audit 129/129, validate 2/31 warnings, live 9517/9517 + 18459/18459 zero gaps; CI 51478305567 success; setup 183,144,928 hash matches latest.yml; local 183,129,956 installed 1.1.15.0; packaged client/item-parser/aliases match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored.

## 2026-12-24 — Release 1.1.14: wording follow-up and tablet widening check

- Added 9 exact wording aliases (6 wind-ground, Opening Blows actual text with suffix, flask no-charge actual two-line text, damage-of-enemies luck). Positive alias table now 155 entries. EE2 matcher probe 37→28 unresolved; 8 no trade ids; 20 with trade targets remain (12 jewel-color options, 4 multi-placeholder wind chance lines, 4 exotic local/unique lines).
- Live tablet check: individual rare ritual roll filters 3k–10k results; exact combined roll 0 at widen0, widen1 returns 21; confirms widening fallback.
- **Verified:** 788/788 tests, audit 129/129, validate 2/31 warnings, live 9517/9517 + 18459/18459 zero gaps; CI 51475358959 success; setup 183,144,635 hash matches latest.yml; local 183,129,640 installed 1.1.14.0; packaged aliases match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored.

## 2026-12-24 — Release 1.1.13: second wording alias batch

- Extended positive wording aliases 113→146 (33 one-placeholder→presence templates) and added 7 fixed-value mappings (No Physical Damage -100, No Strength Requirement -100, curse magnitudes zero -100, cannot inflict Bleeding 0, second Instilled Modifier 1, additional/fewer Curses +1/-1). EE2 matcher probe 77→37 unresolved of 5,491.
- Live gate absorbed two more official PoE2 IDs 9515→9517; rebuilt DB.
- **Verified:** 788/788 tests, audit 129/129, validate 2/31 warnings, live 9517/9517 + 18459/18459 zero gaps; CI 51473399706 success; setup 183,144,368 hash matches latest.yml; local 183,129,394 installed 1.1.13.0; packaged stats/alias JSON/DB match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored.

## 2026-12-24 — Release 1.1.12: wording aliases and tablet roll coverage

- **Wording aliases:** added `positive-wording-aliases.json` with 113 templates from residual EE2 matchers (82 same-arity map/general + 31 remaining map fixed-worded). `stats.js` compiles positive patterns; 0-arity entries use value 1. EE2 matcher probe unresolved 190 → **77**.
- **Tablets (user emphasis):** fixed `towerAugmentation` context regex to also match clipboard `Tablet`/`Tablets`; tablet class now selects stats 1276056105 Gold, 2306002879 Rarity, 57434274 Experience (general map twins for Waystones remained unchanged). Added `exactTabletRoll` default for both UI filter list and groupSpecsFor: non-presence tablet modifier rows default min=max=printed roll; widening steps still drop to band floors. RITUAL_TABLET test now asserts 26/26 Gold and 18/18 Experience.
- **Verified:** 787/787 tests, audit 129/129, validate 2/31 warnings, live dictionary 9515/9515 + 18459/18459 zero gaps; CI 51471220940 success; setup size/SHA matches latest.yml; local NSIS 183,129,514 installed 1.1.12.0; packaged stats/client/aliases match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored. Live rare tablet sample: individual filters 3k–10k results; exact combined combination returned 0 naturally.

## 2026-12-24 — Release 1.1.11: choice classification and badge cleanup

- User screenshot: Twyzel current mods had yellow `choice` badges (136% increased Physical Damage, extra projectile, area-of-effect) though they are fixed current mods. Root cause: `uniqueDetails` computed `choice = variantCount > 1 && !appearsInAll`; patch-history variants (Pre 2.x/Current) were treated as random choices.
- Fix: `versionVariantIds` detects Current/Pre/version labels; rows from those variants get `choice:false`, `appearsInAll:true` (so `alwaysFixed = !variable`). Genuine option pools (e.g. Zana's Ingenuity 18, Tombfist 8) stay choice. Removed `stat-tier-choice` badge from price.js entirely; internal flag remains for relaxation. Updated overlay audit check/contract. Added engine/Twyzel regression (Twyzel 0 choice rows) and render regression with forced `choice:true` asserting no badge.
- **Verified:** 786/786 tests, audit 129/129, live coverage 9515/9515 PoE2 + 18459/18459 PoE1 zero gaps; CI 51467321002 success; setup 183,141,698 hash matches latest.yml; local 183,126,766 installed 1.1.11.0; packaged engine/price match; second smoke `SMOKE_OK`, 0 renderer errors.

## 2026-12-24 — Release 1.1.10: Twyzel local Physical Damage fix

- User report: Twyzel `Adds 7 to 15 Physical Damage` filter found nothing. Root cause: unique-layout matrix hint `tradeStatId=explicit.stat_960081730` (global twin) bypassed local-aware resolver, so weapon local added damage searched the global stat (no listings). Fix in `client.js`: matrixEntry bypass is skipped when `preferLocal` and matrixEntry text lacks `(Local)`; resolver then returns `explicit.stat_1940865751` local, min 11. Applies to weapon local damage/speed/accuracy/leech.
- Live check (Standard, fixture): only-added filter before 0 → after **849**; all default filters before 0 → after **40**. Added `test/fixtures/twyzel-physical.txt` + regression in `poe1-pricing.test.mjs`. Live gate absorbed 7 new PoE2 IDs (9508 → 9515) and rebuilt DB.
- **Verified:** 785/785 tests, audit 129/129, validate 2/31 warnings, live 9515/9515 + 18459/18459 zero gaps; CI 51462902061 success; setup 183,141,452 hash matches latest.yml; local 183,126,507 installed 1.1.10.0; packaged client/DB match; smoke second try `SMOKE_OK`, 0 renderer errors; state restored.

## 2026-12-23 — Release 1.1.9: reference map default rules

- Rare map preview now starts with **no explicit/pseudo stat ticked** (Builds `allStats` still all). `propertyFilterRows` exposes map-bonus rows (map_iiq, map_iir, map_packsize, map_bonus, map_magic_monsters, map_rare_monsters) disabled by default. Price Check sets `mapBonuses:false`; only ticked `map.*` property specs go into `query.filters.map_filters`; map bonus relaxation removes only ticked map specs. New `test/map-defaults.test.mjs`.
- Live gate absorbed 3 more official PoE2 IDs 9505 → **9508**; rebuilt DB.
- **Verified:** 784/784 tests, audit 129/129, validate 2/31 warnings, live 9508/9508 + 18459/18459 zero gaps; CI 51457490484 success; setup 183,142,123 hash matches latest.yml; local 183,127,238 installed 1.1.9.0; packaged client/query/DB match; smoke first try `SMOKE_OK`, 0 renderer errors; state restored.
- **Remaining:** none on the tracked map/flask-default list or Mageblood preset. Overall no full-EE2-parity claim (see audit for broader unported matcher areas). Release notes neutral.

## 2026-12-23 — Release 1.1.8: flask quality default

- Added `defaultFlaskQualityMins`: flasks >20 quality start with `misc.quality` enabled at printed quality; exactly 20 left off; explicit caller values (incl 0) win. Renderer syncs default into mins after result. Test + source assertions in price-quality-jewels.
- Live gate absorbed another official PoE2 ID 9504 → 9505; rebuilt DB.
- **Verified:** 782/782 tests, audit 129/129, validate 2/31 warnings, live 9505/9505 + 18459/18459 zero gaps; CI 51454755881 success; setup 183,139,507 hash matches latest.yml; local 183,124,616 installed 1.1.8.0; packaged client/price-window/DB match; smoke second try `SMOKE_OK`, 0 renderer errors; state restored.
- **Remaining:** map default rules (Nyxih auto-applies map bonuses rather than showing disabled property rows; map explicit mods default selection differs from EE2). Release notes neutral.

## 2026-12-23 — Release 1.1.7: Mageblood legacy/duplicate preset

- Added `Duplicates` property row for Mageblood seeded 4 − selected legacy lines (0–3), including `meta.mageblood_duplicates` meta state (never sent as stat). Query.js now removes legacy lines from normal AND and builds reference count constraints: 4 known plain; 3 known+1 dup count min7 over 9 value states; 2+2 count min4 over 6; 1+3 legacy min4; hard partial cases over 14 legacy ids (min2 for dup1, min1 for dup2). Invalid counts clamp.
- Added `test/mageblood-preset.test.mjs` + `test/fixtures/mageblood-legacy.txt`.
- Live gate caught official PoE2 dictionary growth 9497 → 9504 (7 new IDs) and rebuilt DB; PoE1 unchanged 18459.
- **Verified:** 781/781 tests, audit 129/129, validate 2/31 warnings, live 9504/9504 + 18459/18459 zero gaps; CI 51452065095 success; setup 183,140,771 hash matches latest.yml; local 183,125,875 installed 1.1.7.0; packaged client/query/DB match; second smoke `SMOKE_OK`, 0 renderer errors; state restored.
- **Remaining:** map default rules and flask defaults beyond enchant gating. Release notes neutral.

## 2026-12-23 — Release 1.1.6: remaining negate wordings closed

- Added numberless luck/unlucky presence mappings (5) and the Abyssal `up to 100%` suffix alias. EE2 negate probe: **733/733 exact-resolve**, zero misses. Extended parity test.
- Live gate caught another official PoE2 dictionary growth 9484 → 9497 (13 extra IDs); rebuilt PoE2 DB again. Coverage **9497/9497** PoE2, **18459/18459** PoE1, zero gaps.
- **Verified:** 779/779 tests, audit 129/129, validate 2/31 warnings, live 9497/9497 + 18459/18459 zero gaps; CI 51448273839 success; setup 183,136,023 hash matches latest.yml; local 183,121,191 installed 1.1.6.0; packaged stats/DB match; smoke retry `SMOKE_OK`, 0 renderer errors; state restored.
- **Remaining:** Mageblood preset and some map/flask default details. Release notes neutral.

## 2026-12-23 — Release 1.1.5: expanded negated wording aliases

- Added curated `negated-wording-aliases.json` with 49 area-mod wording templates → official opposite-wording templates; `wordedValueStat` compiles patterns and returns negative roll. EE2 negate unresolved exact misses 55 → 6 (five binary lucky/unlucky + one suffix-only).
- Release gate found official PoE2 stats grew 9481 → 9484 (new explicit+fractured Rage regen, skill.kinetic_overload); rebuilt `data/poe2/db/nyxih-poe2.sqlite` + manifest via `build-poe2-matrix-db.mjs`. Coverage now **9484/9484**, PoE1 **18459/18459** zero gaps.
- **Verified:** 778/778 tests, audit 129/129, validate 2/31 warnings, live 9484/9484 + 18459/18459 zero gaps; CI 51445022062 success; setup 183,138,905 hash matches latest.yml; local 183,124,098 installed 1.1.5.0; packaged stats/aliases/DB match; third smoke `SMOKE_OK`, 0 renderer errors; state restored.
- **Remaining:** 6 EE2 negate exact misses, Mageblood preset, remaining map/flask defaults. Release notes neutral.

## 2026-12-23 — Release 1.1.4: second stat-handling audit

- Fixed subagent-confirmed PoE2 gaps: Flask/Charm `(Flask)`/`(Charm)` Duration qualifiers and context; **Overseer Tablet** Strongbox and Azmeri Spirit vs ordinary bulk-count; Tower Augmentation Gold/Rarity/Experience selectors; 7 negated wordings (lose life/mana on block, life on kill, treat resistance higher, removes life per enemy hit, fewer enemies to surround, shorter timing window) with negative rolls.
- Fixed PoE1 pseudo gaps: All Resistances (3× elemental, 1× chaos), fire/cold/lightning+chaos dual contributions, All Attributes/Strength+Dexterity+Intelligence hybrids feeding individual totals, and PoE1 0.5× Life/Mana per Strength/Intelligence (PoE2 keeps 2×).
- **Verified:** 778/778 tests, audit 129/129, validate 2/31 warnings, live 9481/9481 + 18459/18459 zero gaps; CI 51441785954 success; setup 183,133,972 matches latest.yml; local 183,119,046 installed 1.1.4.0; smoke rerun `SMOKE_OK`, 0 renderer errors; state restored.
- **Remaining known:** 55 EE2 negate matchers (mostly map-mod alternate wordings) still exact-miss and stay unmatched, not mis-signed; Mageblood preset/map-flask defaults remain. Release notes neutral.

## 2026-12-23 — Release 1.1.3: stat-handling double-check

- Official-template round-trip audit both games; canonical-equal OR alternatives widened; socketed-support special resolver now obeys source family and adds same-family OR alternatives; added `sanctum` preference. New tests (2). Docs: dictionary check section.
- **Verified:** 775/775 tests, audit 129/129, validate 2/31 warnings, live 9481/9481 + 18459/18459 zero gaps; CI 51438653309 success; setup 183,132,523 matches latest.yml; local 183,117,793 installed 1.1.3.0; smoke `SMOKE_OK`, 0 renderer errors; state restored.
- **New audit findings after release (to fix next):** PoE2 Flask/Charm duration qualifier & context wrong; missing Overseer Strongbox/Azmeri selectors; Tower Augment selectors; several negate wording gaps. PoE1: missing All Resistances/fire-chaos dual contributions, attribute hybrid totals, PoE1 attribute→life/mana conversion at 0.5. See subagent reports in session.

## 2026-12-23 — Release 1.1.2: PoE2 attribute-to-life/mana composite pseudo totals

- `pseudo.js attributePseudoContributions` + `groupFilters` now add Strength (including Strength hybrids/all Attributes) at 2 Life per point to total Life and Intelligence (including hybrids/all Attributes) at 2 Mana per point to total Mana when the required `# to maximum Life`/`# to maximum Mana` pseudo group exists. Primary attribute rows remain.
- Added synthetic composite pseudo test (life 50 + strength 20*2 = 90; mana 30 + intelligence 10*2 = 50). **Verified:** 773/773 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51434005691 success; setup 183,132,273 hash matches latest.yml; local NSIS 183,117,539 installed 1.1.2.0; packaged client.js/pseudo.js match; rerun smoke `SMOKE_OK`, 0 renderer errors; state restored.
- **Remaining:** Mageblood preset, remaining map/flask default details. Release notes neutral.

## 2026-12-23 — Release 1.1.1: reference-style property-row default gates

- Property rows now follow reference gates: Block and Runic Ward off by default; weapon Attack Speed/Crit off; physical DPS on only at >=67% of total and elemental DPS at >=15%; attack-weapon Total DPS stays on. Updated weapon-default and magic-weapon test expectations.
- **Verified:** 772/772 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51431391927 success; setup 183,131,767 hash matches latest.yml; local NSIS 183,116,970 installed 1.1.1.0; smoke contains `SMOKE_OK` and no `SMOKE_FAIL`, 0 renderer errors; state restored Regex/settings identical.
- **Remaining:** composite pseudo (attribute→life/mana), Mageblood preset, remaining map/flask default details. Release notes neutral.

## 2026-12-23 — Release 1.1.0: reference-style unique default selection

- Unique defaults now use the reference visible-window rule: <=3 resolved groups enable every row; larger uniques use the same exact rules as rares (`selectUniqueDefaultIds`, including non-base implicits for small windows). Updated corrupted-unique test to explicitly include all explicit rows when verifying ranges; overlay audit contract updated. Docs/audit updated.
- **Verified:** 772/772 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51428848855 success; setup 183,131,634 hash matches latest.yml; local NSIS 183,116,882 installed 1.1.0.0; smoke stdout contains `SMOKE_OK` and stderr has no `SMOKE_FAIL`, 0 renderer errors; state restored Regex/settings identical.
- **Remaining:** property-row enable gates, composite pseudo (attribute→life/mana), Mageblood preset. Release notes neutral.

## 2026-12-23 — Release 1.0.99: reference-style clean-state filters

- Parsed clean items now send false state filters by default: `corrupted` for non-map items (unless user/sanctified overrides), `mirrored` and PoE2 `sanctified` for normal/magic/rare, and `fractured_item` when not fractured. Explicit true flags and toggles unchanged.
- Updated `poe1-pricing` Zana's Ingenuity expectation and added a clean parsed-item state regression. **Verified:** 772/772 tests, audit 129/129, validate 2/31 warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51426249709 success; setup 183,131,513 hash matches latest.yml; local NSIS 183,116,746 installed 1.0.99.0; smoke `SMOKE_OK` verified in stdout and no SMOKE_FAIL in stderr; state restored.
- **Remaining:** property-row enable gates, composite pseudo (attribute→life/mana), Mageblood preset. Unique default all-on remains intentional. Release notes neutral.

## 2026-12-23 — Release 1.0.98: reference-style default selection

- Replaced the wide rare/magic default heuristic with reference-style exact defaults: only Tier 1–2 explicit affixes, all non-explicit stat families (excluding base implicits, which are handled by the existing random/corrupted implicit passes), and always-on pseudo totals (`total elemental resistance`, `total life`, remaining uses). Existing generic-mana/stun/low-accuracy/basic-rune/local-defence exclusions retained.
- Non-unique weapons now use the same selector (curated weapon affix defaults retired from priceCheck; weapon summary property rows unchanged). Maps use the T1–T2 rule. Unique all-on defaults and `defaultAllSelected` remain.
- Updated `price-defaults.test.mjs` and overlay audit expectations to the new policy; added docs updates. **Verified:** 771/771 tests, audit 129/129, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51423233685 success; setup 183,131,114 hash matches latest.yml; local NSIS 183,116,336 installed 1.0.98.0; packaged client.js matches. First smoke flaked on the N-lens focus timing check; fresh-profile rerun passed with 0 renderer errors. State restored, Regex/settings identical.
- **Release notes:** neutral.

## 2026-12-23 — Release 1.0.97: cluster-jewel passive-count brackets aligned

- `cluster.js passiveRule` now follows optimal-count bracket semantics: Large 8/9 exact, 10/11/12 min-only; Medium 4→[4,5], 5 exact, 6 min-only; Small 2 exact, 3 min-only. Existing high-base ilvl pin retained. Added bracket regression coverage.
- **Verified:** 771/771 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51419323112 success; setup 183,131,319 hash matches latest.yml; local NSIS 183,116,532 installed 1.0.97.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 272/45 ms; state restored Regex/settings identical.
- **Release notes:** neutral.

## 2026-12-23 — Release 1.0.96: flask enchant default gating

- `selectRareDefaultIds` now disables flask enchant rows unless the flask has Enkindling-style `Gains no Charges during Effect` (`enchant.stat_4123533923`). Added unit regression with/without Enkindling.
- **Verified:** 770/770 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51417086301 success; setup 183,131,224 hash matches latest.yml; local NSIS 183,116,441 installed 1.0.96.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 341/54 ms; state restored Regex/settings identical.
- **Release notes:** neutral; no other app names.

## 2026-12-23 — Release 1.0.95: conditional Deflection wording alias

- Added `#% to amount of Damage Prevented by Deflection if you haven't Deflected a Hit Recently` → official rune stat `rune.stat_967155385` with sign inversion for the inverse wording. Synthetic sign-inversion regression added.
- **Verified:** 769/769 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51414532207 success; setup 183,131,039 hash matches latest.yml; local NSIS 183,116,270 installed 1.0.95.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 273/47 ms; state restored Regex/settings identical.
- **Release notes:** neutral.

## 2026-12-23 — Release 1.0.94: Idol of Uldurn Spirit context + The Biting Gale Deflection wording

- **Idol of Uldurn**: unique-data `matrix.tradeStatId` (Sceptre twin `explicit.stat_3984865854`) overrode context selection for Amulet `13% increased Spirit`. `resolveModEntry` now ignores a matrix hint that conflicts with `contextualStatHash`; Spirit resolves the non-Sceptre `explicit.stat_1416406066` (EE2 select group).
- **The Biting Gale**: `-10% to amount of Damage Prevented by Deflection` now aliases official `Prevent #% of Damage from Deflected Hits` (`explicit.stat_3552135623`) preserving signed roll; filter min/roll -10, no unmatched.
- Added reported texts as fixtures `idol-of-uldurn.txt`, `the-biting-gale.txt` and preview regressions. Live audit refreshed: PoE2 9481/9481, PoE1 18459/18459, zero gaps.
- **Verified:** 768/768 tests, audit 129/129, validate 2/31 known warnings; CI 51411811355 success; setup 183,130,855 hash matches latest.yml; local NSIS 183,116,080 installed 1.0.94.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 306/53 ms; state restored Regex/settings identical.
- **Release notes:** neutral; no other app names. No full parity claim.

## 2026-12-23 — Release 1.0.93: normal Charm implicit filters default-enabled

- PoE2 normal (white) Charms now enable every resolved implicit filter by default (`isCharm` block after endgame defaults). Added a real-cache Thawing Charm preview regression.
- **Verified:** 766/766 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51409288068 success; setup 183,129,534 hash matches latest.yml; local NSIS 183,114,654 installed 1.0.93.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 292/54 ms; state restored Regex/settings identical.
- **Release note policy:** 1.0.93 notes are neutral (no other app names).

## 2026-12-23 — Release 1.0.92: Grants Skill context-exact selectors

- Added EE2 select-group context for Grants Skill: Amulet Lightning Bolt → `skill.unique_breach_lightning_bolt` vs `skill.lightning_bolt`; Body Armour Blink → `skill.blink` vs `skill.blink_reservation`; Boots Decompose → `skill.corpse_cloud_triggered` vs `skill.corpse_cloud`. Context selection allows same-family skill candidates when all candidates in the bucket are that type.
- Verified with synthetic tests and a real-cache Amulet preview (`skill.unique_breach_lightning_bolt`, enabled, no unmatched).
- **Verified:** 765/765 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9481/9481 and 18459/18459 zero gaps; CI 51406713544 success; setup 183,129,424 hash matches latest.yml; local NSIS 183,114,539 installed 1.0.92.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 303/56 ms; state restored Regex/settings identical.
- **Post-release note per user request:** GitHub release bodies for v1.0.81, 1.0.83, 1.0.86, 1.0.88, 1.0.89, 1.0.91 and 1.0.92 were scrubbed of external application names via `gh release edit`; `.smoke` note files updated. Do not mention EE2/APT/other apps in GitHub release notes. Current `version.json` updater note scrubbed too.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.91: Rarity non-stacking context selector + refreshed PoE2 dictionary

- `contextualStatHash` now selects `explicit.stat_2261942307` for Body Armour/Gloves and `explicit.stat_1602191394` otherwise for the two-line non-stacking Rarity of Items found stat (EE2 select group). Synthetic multi-line regression added.
- Live audit during release gates found 4 new PoE2 Allocates IDs: `Strike True` and `Sanguine Rite` (explicit + crafted). Rebuilt PoE2 matrix DB; coverage is now **PoE2 9481/9481**, PoE1 18459/18459, zero missing/stale.
- **Verified:** 764/764 tests, audit 129/129, validate 2/31 known warnings, notes/diff clean; CI 51404440364 success; setup 183,129,176 hash matches latest.yml; local NSIS 183,114,404 installed 1.0.91.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 262/49 ms; packaged stats.js and PoE2 DB match source; state restored Regex/settings identical.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.90: completed EE2 100%-chance worded aliases

- Added remaining EE2 English 100%-chance worded rules: Glory retention, trigger refund, Key upgrade, Shocked Ground, Aggravated Bleeding, Affliction avoidance, Elemental Infusion, doubled Frenzy benefit, Breach/Abyss variants, monster charge theft, projectile volleys, corrupted-gem mana cost conversion. Added trigger-refund synthetic regression.
- **Verified:** 763/763 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51401796571 success; setup 183,130,935 hash matches latest.yml; local NSIS 183,116,102 installed 1.0.90.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 298/46 ms; state restored Regex/settings identical.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.89: Mana on Kill Shield vs Jewel context selector

- `Recover #% of maximum Mana on Kill` chooses Shield `explicit.stat_1030153674` for shields and the Jewel-suffixed `explicit.stat_1604736568` for all other classes, resolving through the `(Jewel)` official key.
- **Verified:** 763/763 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51398873173 success; setup 183,130,543 hash matches latest.yml; local NSIS 183,115,608 installed 1.0.89.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 24/46 ms; state restored Regex/settings identical.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, remaining advanced matcher coverage, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.88: Belt vs non-Belt Charm Slot context selector

- `Has # Charm Slot(s)` now chooses `explicit.stat_2582079000` for Belts and `explicit.stat_1416292992` for other classes (EE2 select group).
- **Verified:** 762/762 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51396473608 success; setup 183,130,225 hash matches latest.yml; local NSIS 183,115,353 installed 1.0.88.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 275/51 ms; state restored Regex/settings identical.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, remaining worded/advanced aliases, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.87: expanded EE2 worded fixed-value aliases

- `wordedValueStat` expanded with EE2 100%-chance wordings: Maim, Fork, Exposure, Arcane Surge, Intimidate, charge-gain variants, ES/Evasion damage reduction, attack/rune Bleeding, Breach/Abyss map lines and other common stems.
- **Verified:** 762/762 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51394156314 success; setup 183,130,131 hash matches latest.yml; local NSIS 183,115,256 installed 1.0.87.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 264/56 ms; state restored Regex/settings identical.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, remaining worded/advanced aliases, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.86: broader EE2 context-select stat twins

- Added context selection for weapon vs non-weapon Attack Speed, Critical Hit Chance, Accuracy and all Attributes; armour vs other Armour/Evasion/Energy Shield/Block; Flask/Charm Duration; Overseer Tablet vs general additional Essence/Shrine.
- Context selection now requires candidate type === requested type, preserving authoritative crafted/desecrated source families (regression surfaced and fixed before release).
- **Verified:** 762/762 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51391825662 success; setup 183,129,229 hash matches latest.yml; local NSIS 183,114,362 installed 1.0.86.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 270/67 ms; state restored Regex/settings identical.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, more worded/advanced aliases, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.85: advanced option-parenthesis stat fallback

- After exact official lookup fails, `stats.js` strips a trailing parenthesised advanced option label (e.g. Timeless `Amanamu(Amanamu-Ulaman)`) and tries the exact stem/first option name, selecting `explicit.stat_3418580811|24` instead of a fuzzy neighbouring option.
- Added a synthetic optionized-stat regression.
- **Verified:** 761/761 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51389229513 success; setup 183,128,766 hash matches latest.yml; local NSIS 183,113,888 installed 1.0.85.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 237/47 ms; state restored Regex/settings identical.
- **Remaining:** full preset/default policy, composite pseudo conversion, category details, more worded/advanced aliases, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.84: Sanctified and Mirrored item-state flags

- Parser now records a standalone `Sanctified` line into `item.sanctified`; query builder sends `misc_filters.filters.sanctified: { option: "true" }` for PoE2. Parsed `Mirrored` items now send `misc_filters.filters.mirrored: { option: "true" }` in both games.
- **Verified:** 760/760 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51386807683 success; setup 183,128,414 hash matches latest.yml; local NSIS 183,113,591 installed 1.0.84.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 240/50 ms; state restored Regex/settings identical.
- **Remaining:** preset/default policy (maps/flasks/rare/unique/anointment/complete state flags), fuller pseudo conversion, category detail rules, remaining worded aliases, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.83: expanded EE2-aligned pseudo aggregation

- `src/main/trade/pseudo.js` adds pseudo rules for Strength, Dexterity, Intelligence, all Attributes, increased maximum Energy Shield, increased Movement Speed, and Fire/Cold/Lightning-and-Chaos resistance combinations using official EE2 pseudo ids. Added parity regression.
- **Verified:** 758/758 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51384180561 success; setup 183,128,095 hash matches latest.yml; local NSIS 183,113,224 installed 1.0.83.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 231/45 ms; state restored Regex/settings identical.
- **Remaining:** preset/default policy (maps/flasks/rare/unique/anointment/state flags), fuller pseudo (attribute→life/mana, multi-pseudo sources), category detail rules, remaining worded aliases, Mageblood. No full parity claim.

## 2026-12-23 — Release 1.0.82: EE2 context-exact duplicate stat selectors

- Added context selection rules to `stats.js`: `#% increased Spirit` (Sceptre 3984865854 vs other 1416406066), `Dazes on Hit` (weapon 2933846633 vs other 3146310524), rune `# to Spirit` on Body Armour 2704225257 vs other rune 3981240776, random Shrine buff on Two Hand Maces 2879778895 vs other 2625554454, and Blinded Presence by unique name (Sandstorm Visage 1464727508, Vestige of Darkness 2080373320).
- Remaining same-text twins keep the 1.0.81 OR-count fallback. Added parity tests for these selectors.
- **Verified:** 757/757 tests, audit 129/129, validate 2/31 known warnings, live dictionaries 9477/9477 and 18459/18459 zero gaps; CI 51381564919 success; setup 183,127,995 hash matches latest.yml; local NSIS 183,113,012 installed 1.0.82.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 240/51 ms; state restored Regex/settings identical.
- **Remaining:** full preset/default policy (maps/flasks/rare/unique/anointment/state flags), full pseudo/category detail rules, complete worded aliases, Mageblood preset, remaining ambiguous context ids. See `docs/EE2_PARITY_AUDIT.md`; no full parity claim.

## 2026-12-23 — Release 1.0.81: duplicate-stat OR groups, worded values, defaultAllSelected

- Same-text same-family duplicate official stat ids now carry an `alternatives` list; `groupFilters` attaches them as `orIds`, and `buildQuery` already OR-groups them through GGG count groups instead of silently choosing the first cache id. Regressed with duplicate Spirit-style synthetic stat.
- Added small worded fixed-value rules (`Always Poison on Hit`, poisoned-with-Attacks/this-weapon, `Blind Enemies on Hit`, `Avoid <element> Damage from Hits`, `Gain a Power Charge on Critical Hit`) resolving to official 100% chance stats with value 100.
- Added false-by-default Settings → Price Check `defaultAllSelected` switch (`trade.defaultAllSelected`), wired through main IPC to `priceCheck(..., allStats)`, so users can opt into selecting every resolved stat without changing existing defaults when off.
- **Verified:** full suite **756/756**, overlay audit **129/129**, validate 2 valid/31 known warnings, notes/diff check clean; live dict audit PoE2 **9477/9477** / PoE1 **18459/18459**, zero missing/stale. CI 51378778312 success; setup 183,127,557 hash matches latest.yml; portable 166,650,122; local NSIS 183,112,665 installed 1.0.81.0; installed smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 249/50 ms; state restored Regex/settings identical.
- **Open:** context-exact selection remains (currently OR-merged), complete worded aliases, preset/default policies (map/flask/rare/unique/anointment/state flags), pseudo/category detail rules and Mageblood preset. See `docs/EE2_PARITY_AUDIT.md`; no full parity claim.

## 2026-12-23 — Release 1.0.80: EE2-aligned stat recognition, modifier families and category queries

- User asked to audit EE2 category-by-category and for modifier positions (prefix/suffix/implicit/corrupted/desecrated/influenced). Read-only audits of EE2 parser/filters and Nyxih found the highest-impact mismatches fixed here.
- **Literal constants:** `stats.js` now attaches a literal-preserving index to the existing by-text Map and tries masked-number keys (preferring most literal digits) before the old all-`#` key; fixes `per 10/20/25 Dexterity`, `4s/10s`, level 3/4/5 Jobs, `100%/150% Arcane Might`, Crucible tiers. Adds `(Global)` suffix and plural forms (`5 Charm Slots`).
- **Polarity:** word variants now include `more/less`, `faster/slower`, `gain/lose` in addition to `increased/reduced`; `groupFilters` marks opposite wording negated in both directions and queries send the signed bound.
- **Parser/families:** veiled placeholder lines under `Prefix/Suffix Modifier "Veiled"` are stored as `veiled` placeholders + counts (not fake Desecrated stats), excluded from stat resolution and sent via `misc_filters.veiled`; headerless `(enchant)` lines survive advanced headers; `(added rune)` maps to rune; Relic explicit rolls map to `sanctified`/`sanctum` family (both games), matrix lookup only accepts sanctum for that type.
- **Categories:** PoE2 Tower/Crest Shields/Targes use dedicated `armour.towershield|crestshield|targe`; PoE1 `Memories`→`memoryline`, `Sanctified Relics`→`sanctum.relic`; cluster query uses `jewel.cluster`; PoE2 non-Trarthan crossbows get the NOT group for `implicit.stat_3663551379`.
- **Verified:** full suite **753/753**, overlay audit **129/129**, validate 2/31 known warnings, release notes checker/diff check clean; live audit PoE2 **9477/9477**, PoE1 **18459/18459**, zero missing/stale. CI 51372510624 success; setup 183,126,570 SHA-512 matches latest.yml; installed 1.0.80.0; smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 239/43 ms; packaged files/DB match; installed module preview checks pass; state restored Regex/settings identical.
- **Open:** default selection/preset policy differences (`defaultAllSelected`, unique/rare/map/enchant defaults, state flags), category/rarity context disambiguation for ambiguous same-text stats, advanced option text, worded fixed values, pseudo/category detail rules (cluster brackets, flask gates, property defaults, Mageblood). See `docs/EE2_PARITY_AUDIT.md`; no full parity claim, no backend change.

## 2026-12-23 — Release 1.0.79: Greentusk `Unscalable Value` three-line stat + plural wording

- User screenshot of Greentusk showed its three-line unique Parried modifier as NOT SEARCHED. Root cause: `— Unscalable Value` was treated as a matcher blocker even though it is a property of the completed roll; the parser already strips the suffix. `sequenceFamily`/`ambiguousUnannotatedFamily` now allow unscalable lines, and `joinSequence` propagates `unscalable` to the joined span.
- Greentusk now resolves all three lines against `explicit.stat_1811098987`, enabled presence-only filter (min/max null, no `value` sent), no unmatched lines. Added `test/fixtures/items/greentusk.txt` and permanent test.
- Added generic singular/plural one-word variants to `stats.signVariants` (e.g. `seconds`/`second`, `modifiers`/`modifier`, `metres`/`metre`, `uses`/`use`); Greentusk's implicit `Parried lasts for an additional +2 seconds` resolves to `implicit.stat_2427429583` against the official singular template without a cached layout.
- Live dictionary refresh at 15:11 UTC found 5 more PoE2 Allocates option IDs (Heart of the Brave, Torturer's Thrill, Hail); rebuilt PoE2 DB. Coverage **PoE2 9477/9477, PoE1 18459/18459**, zero missing/stale.
- **Verified:** full tests **743/743**, overlay audit **129/129**, validate:data 2 valid/31 known warnings, notes checker and diff check clean; packaged module preview for Greentusk has no unmatched lines and includes both correct filters. CI 51365736092 success; assets/hash verified; local NSIS 183,109,200 installed 1.0.79.0; installed smoke fresh profile `SMOKE_OK`, 0 renderer errors, Price 234/44 ms; state restored, Regex byte-identical.
- **Open:** EE2 parity gaps remain (configurable `defaultAllSelected`, category-specific rules, Mageblood-style presets, full parser/filter diff). No backend change.

## 2026-12-23 — Release 1.0.78: independent greedy multi-line official-stat matcher

- New `src/main/trade/stat-sequence.js`: tries an exact single printed line, then cumulative next-line spans (up to the official 8-line maximum) against the official trade-stat index, consuming the earliest exact match as one stat; unmatched lines remain visible and ordered. Exact spans use official ids/types only; annotated families stay strict (including joined implicit/rune/desecrated spans). Only an exact official match may bridge parser-guessed mixed unannotated explicit/implicit lines (e.g. Corrupted Timeless Jewel after a partial layout guess).
- Removed Timeless-specific regexes in `stats.js`, Timeless parser merge and the generic parser continuation heuristic in `item-parser.js`; added `boundsFromLayout` guard so layout-only bands do not leak across spans; annotated span label is retained.
- Added `test/stat-sequence.test.mjs` and a permanent five-mod Heart of the Well fixture; tests now **742/742**, overlay audit **129/129**, validate:data 2 valid/31 known warnings, release notes checker ok, `git diff --check` clean.
- Live 2026-12-23 trade-stat audit found 4 new PoE2 Allocates option IDs (PoE2 9472 vs 9468 local); rebuilt PoE2 DB: now PoE2 **9472/9472**, PoE1 **18459/18459**, zero missing/stale. Live query checks: Heroic Tragedy Olroth 6,179 -> exact `explicit.stat_3418580811|23` + value.min 6179, 45 listings; Undying Hate Kulemak 23,566 -> exact `|25` + value.min 23566, 8 current listings.
- Release/CI/assets/install evidence recorded in `Development/CHANGELOG.md`. No backend change. Remaining EE2 parity gaps (defaultAllSelected setting, category-specific rules, unique presets, full parser/filter diff) are listed in `docs/EE2_PARITY_AUDIT.md`; no full-parity claim.

**Read first next time:** `AGENTS.md` → `Memory/LOCAL_MODEL_LOG.md` (newest entries) → this file. The release checklist in `docs/QWEN-OPERATIONS-HANDBOOK.md` is still useful but the file name is historical; Qwen is retired.

> Old files in `Memory/` (`PROJECT_MEMORY.md`, `KNOWN_ISSUES.md`, `SESSION_LOG.md`, `DECISIONS.md`) and `Development/TASKS.md` / `Documentation/ARCHITECTURE.md` are historical (Nov–Dec 14) and carry historical banners. Use this handoff and the handbook instead.

## Post-1.0.32 feedback round 3k/3l — Update build from source, live scene refresh during drag, T1–T6 attributes + all life/mana leech price defaults (local `b4595633`) — 2026-12-22

- **Update button** in Builds header for URL-imported builds and saved local PoB files. Web: `updateBuildFromSource` calls pobDecode(build.rawInput), re-parses solved/pob, replaces state.builds entry in place (keeps id/name, updates importedAt), persists/resetPresetState/renderAll; failure leaves saved build and restores button. Local: `refreshPobSources({reloadCurrent:true})`.
- **Drag live loading:** scheduleTreeArtRefresh throttle (if timer return) no longer skips treeDrag; every~110ms during pan/wheel full crisp draw at current camera refreshes cache; preview moves between. Newly exposed tree appears during drag, not only on release.
- **Price Check defaults in src/main/trade/client.js:** helpers isAttributeStatGroup/isLifeManaLeechGroup/attributeTierIsUseful. defaultStatExcluded now returns false for life/mana leech always; attributes allowed only T1–T6 (better than T7); generic mana/stun still excluded. selectRareDefaultIds adds leechIds always to selected and bypass exclusion. Shared for PoE1/PoE2. Tests updated (T2 strength ticked, T7 dex skipped; new leech test T1/T7/T8 + generic mana false). test count701. Audit option check/price test-title invariant updated →129.
- **poe.ninja/Maxroll research:** poe.ninja /poe2/builds returns Cloudflare challenge 403; Maxroll planner s66a8402 200 and embeds remixContext poe2-planner-by-id.profile.data JSON string (profiles class Shadow1, passives variants/history/masteries/jewels, skills gem ids, equipment variants + global structured items map with stat/mod ids, not PoB raw) — adapters NOT implemented yet.
- **Verified:** tests701/701, audit129; source smoke round3k OK95/0 price229/38; final NSIS **182,789,641 bytes**, installed1.0.32.0; packaged builds.js/overlay-bundles/client.js/main match. Installed smoke first run hit N-lens focus flake; fresh profile `installed-smoke-round3l2.out` exit0 SMOKE_OK95/0 price210/35. Isolated profiles.
- **Commit:** local `b4595633`; not pushed/tagged; public old1.0.32. Need relaunch.
- **Open:** implement poe.ninja/Maxroll adapters (blocked/challenging), broader spec roadmap. Price auto-check visual UI not specifically smoke-tested but unit logic proven.

## Post-1.0.32 feedback round 3j — tile long connector textures, restore SolvedExile gear mods, sort flasks before charms, raise Trade above Builds (local `4d9fa081`) — 2026-12-22

- **Connector gap root cause fixed:** straight LineConnector texture finite (CharacterLineConnectorNormal 1435×29). PoB2 repeats when dist>width (endS>1); Canvas2D affine quad didn't wrap UV → texture stopped short, leaving gold gap. `buildPoe2TexturedConnectors` now splits long straight connectors into ceil(endS) tiled quads mapped full texture0..1 (along helper interpolation). Short/curved unchanged. This fixes screenshot gap between allocated + nodes.
- **SolvedExile gear details:** cleanSolvedItemText dropped Implicits header; artTooltipHtml requires it to split metadata/mods; tooltip showed only properties. Removed Implicits from DROP_META_LINE, preserves header; explicit mods/rune lines show. Test updated. Verified live current share `captainlance9/chayula-chaos-dagger-master-of-shades` via RPC (row code SEJ1 length40367): parser already yields5 sets/CI Endgame17 slots incl Brimstone Knuckle; clean now keeps `Implicits: 2` and `+32 to maximum Energy Shield`.
- **Flask/charm order:** SolvedExile slots list Charm1..3 before Flask1..2; renderItems sorts flasksAndCharms by kind(flask0/charm1) then number → Flask1,Flask2,Charm1..N. Also PoB imports.
- **Trade above Builds:** Build-triggered `tradeSearchOpenImported` now calls `raiseTradeAboveBuilds()` after openSearchWindow: if Builds visible, searchWindow.setAlwaysOnTop(true,'screen-saver'), show/focus/moveTop, then 700ms later setAlwaysOnTop(false). Normal game-owned panel afterward.
- **Verified:** tests700/700, audit129; source smoke round3j OK95/0 price220/32; NSIS182,788,604 bytes installed1.0.32.0; packaged builds/overlay/solvedexile-parser/main match; installed smoke round3j OK95/0 price255/44. Isolated profiles. Commit4d9fa081 local not pushed; public old1.0.32.
- **Open:** z-order topmost timing not visually smoke-tested headless; long connector tiling logic verified, math tiled. Acolyte selected build still not directly previewed (fixture none). Broader spec roadmap remains.

## Post-1.0.32 feedback round 3i — restore campaign stat ring around centre, move chosen ascendancy nodes inside central portrait, remove extra right-side portrait (local `92d4bd1e`) — 2026-12-22

- **User:** some connections still gap; extra Acolyte image on right; ascendancy points outside randomly; campaign-collected stat nodes around middle portrait missing (red circles in in-game screenshot).
- **Campaign stat nodes restored:** GGG export lacks 19 isQuestReward campaign nodes around origin (Uhtred's Boon, Tattoo of Ngamahu, Eye of Hinekora, Gemrot Skull...). Extracted from old PoB2 1_0 data (a0cf767b) into `data/poe2/campaign-nodes.json` (19 nodes,8903 bytes; 0 connectionRows because old data has no tree links). Generator merges them after official 5421 named → **5440 rendered nodes**, kinds small3239. Asset manifest regenerated: 619 icons,127 overlay names,63 mastery patterns; all resolve0 missing. They are main-tree-style always visible around origin; allocated ones bright, missing faded, quest disc below icon.
- **Chosen ascendancy centred:** official ascend node coords still at far old export wheel position; classGroups/anchor from old PoB2 reference gives anchor offset portrait−start per ascendancy (Acolyte [-1155,663], varied wheel-position offsets; stored `ascendancyAnchors` in pob2-art-reference.json, generator outputs). Renderer shifts selected ascendancy entries and their connector quads so start+anchor maps to origin (center class/asc portrait). No extra selected ascend portrait drawn for PoE2 (`ascendPortraits=[]`; selected asc art is central Class3 etc). PoE1 unchanged.
- **Connector gaps:** all official filtered 5657 edges remain; fixture allocated graph main component77 edges81 connected plus expected isolated selectable attribute/jewel/mastery nodes with no allocated neighbor. Campaign nodes have no official links (no fabricated lines). If a gold gap remains it's a missing source edge; not resolved by inventing.
- **Audit fix:** overlay-input-audit option-stat source check now accepts `return { id: rawId, disabled, hide: false }` (honored disabled) → audit129 passes.
- **Verified:** tests700/700; preview campaign log nodes4934/icons4494/no errors; source smoke round3i SMOKE_OK95/0 price212/42; NSIS **182,787,736 bytes**, install0 version1.0.32.0; packaged builds.js/overlay/passive-tree-dots/campaign-nodes/tree-art match; installed smoke round3i SMOKE_OK95/0 price248/41 all flags true. Isolated profiles.
- **Commit:** local `92d4bd1e`, not pushed/tagged; public remains old1.0.32. Need relaunch final app.
- **Open:** visually verify an Acolyte build (fixture ascendClassNone only exercises main+campaign); possible gap source remains; broader spec roadmap.

## Post-1.0.32 feedback round 3h — Acolyte ascendancy art index fix, only imported build's ascendancy shown, focus camera, inactive mastery glows, Trade stat toggles (local `459c75b4`) — 2026-12-22

- **Acolyte art wrong root cause:** `build-poe2-pob-dds-assets.mjs` cell role used Class${ascList.length+1} but classGroups asc sprite used Class${ascList.length}: every ascendancy portrait was shifted one cell (Monk base Class0 used first asc art; Invoker used Martial Artist; Acolyte of Chayula used Invoker). Fixed sprite index to +1; regenerated: monk `Martial Artist Class1`, `Invoker Class2`, **Acolyte of Chayula Class3**, base Class0; extracted cell is correct purple Breach meditating Acolyte. Asset generator now uses only current official-tree art: 602 icons, 124 frame names, 63 mastery patterns; all current nodes/masteries/frames resolve0 missing; manifest class background cells already right. Tests assert Acolyte Class3/Class0 base.
- **Only imported build ascendancy like in-game:** active entries filtered in active wireTreeArt branch: main tree ascendName empty + nodes matching build `ascendClassName`; if missing/renamed infer from allocated ascend nodes; if none show main only. Visible entries reindexed (`entry.index`) after filter; preserve `sourceIndex` for PoE1 Path2D edges; connectorRenders filtered by visible hashes. Critical hover bug fixed (without reindex, Avatar hover showed Minion Offence Mastery tooltip). PoE2 ascendPortraits only selected asc; PoE1 medallion loop only selected group. Fixture ascendClassNone → 4,915 visible nodes/4,475 icons (main only). Full data remains 5,421/5,657.
- **Focus camera:** initial build view frames allocated-node bbox at readable zoom (k clamps2.6..6.5, 1.45× pad, center bbox; fixture335%); no-allocation builds full-tree; Reset remains100% fit. Fix applied in active wireTreeArt (initial mistake hit legacy wireTree, reverted). `canvas.dataset.view`/zoom label updated immediately. Smoke coordinate helper dynamic view; main smoke reset before Avatar hover + visible thresholds nodes>4900 icons>4300; search→reset→Avatar hover fixed.
- **Inactive mastery glows:** unallocated PoE2 mastery OnlyImage patterns drawn `ctx.filter='grayscale(0.95) brightness(0.58)'` alpha0.28; allocated masteries full colour alpha1. So red/orange/blue background effects only light when the proper mastery is selected/used.
- **Trade stat active/inactive toggle:** `search.js` stat rows got checkbox-style `data-stat-toggle` button/aria-pressed; toggles `stat.disabled`, re-renders/dirty; inactive row `.is-inactive` opacity .42 but stays in group/editable; remove× still removes. `src/main/trade/search-service.js` `statFilter` now honors stat.disabled true for numeric/weighted/option stats and sends disabled:true to GGG (previously hardcoded false). Added test inactive numeric + option filters; tests now 700.
- **Verified:** full tests **700/700**, audit **129**; preview debug: `search→reset→Avatar` hover returns Avatar of Fire, no pageErrors; nodes4915/icons4475. Source smoke `source-smoke-round3h5.out` exit0 SMOKE_OK 95/0 errors price204/43ms, builds/rapidBuy/quickSearch/warAtlas true hotkeys0. NSIS **182,720,148 bytes**, installed1.0.32.0 exit0; packaged builds.js/overlay-bundles/search.js/search.css/search-service.js/art manifest byte-match. Installed smoke `installed-smoke-round3h.out` exit0 SMOKE_OK 95/0 errors price276/48ms, all flags true hotkeys0. Isolated profiles.
- **Commit:** local `459c75b4`; not pushed/tagged; public remains old1.0.32. No backend.
- **Open/next:** broader ChatGPT spec roadmap remains (click select/center, data update manager, PoE1 versioning, profiling); Trade toggle UI not specifically smoke-clicked, payload test passes. Need relaunch installed.

## Post-1.0.32 feedback round 3g — fix official connector orbit indexing (zero-based → PoB OrbitN), remove stray arcs/specks, much dimmer unused nodes (local `1e4e99f1`) — 2026-12-22

- **User screenshots:** connectors still all over the place; unused things should be much dimmer; many points around tree lacked art/clue.
- **Root cause found:** GGG official `connections[].orbit` is **zero-based (0..8)** while PoB2 texture/radius is **one-based Orbit1..9**. Node16→41619 official orbit6 (radius official centre250; old PoB orbit7) was drawn with `CharacterOrbit6Normal` width853 → 3.4× radius arcs across unrelated nodes and stray textured speckles all over canvas. Also official `orbit:0` rows with finite orbitX/Y (4 rows, old ±1) were mapped to huge sentinel/missing asset; official orbit0 without centre is straight LineConnector (old sentinel2147483647).
- **Fix:** in `scripts/build-poe2-official-tree-data.mjs`, curved official row with finite orbitX/Y → PoB orbit = officialOrbit+1 (0→Orbit1, 6→Orbit7, 8→Orbit9); official connection row without centre →2147483647 straight; rows without a `connections` entry stay orbit0 same-orbit/straight fallback. Regenerated data orbit histogram: 0:3446,1:4,2:328,3:304,4:328,5:257,6:216,7:338,8:98,9:120,sentinel:218. Validation all 1993 curved rows: both endpoints lie on official centre (avg radius mismatch 0.009); radius/OrbitN texture width median0.974 range0.901..0.990 (bug was ~0.29). Tests added: row16→41619 orbit===7; all curved rows orbit1..9.
- **Dimmer unused:** allocated nodes/connectors full bright/gold; selected ascend portrait full. PoE2 unallocated: icons0.30 (was0.52), frames0.45 (0.78), mastery0.24 (0.42), normal connectors0.32 (0.62), other ascend portraits0.28 (0.50), fallback dots0.32. PoE1 unallocated: icons0.50, frames0.60, mastery0.40, portraits0.35.
- **Verification:** full tests 699/699, audit129; preview orbitfix log 5421 nodes/4955 icons/434 mastery/82 allocated/81 edges no page errors; brightened inspection crop confirms all icons/patterns present and arcs connect adjacent nodes (stray oversized arcs/specks gone; remaining tiny dots at full fit are actual nodes/asc clusters at subpixel scale). Source smoke `source-smoke-round3g.out` exit0 SMOKE_OK 95/0 errors price212/43ms; NSIS **182,832,317 bytes**, installed1.0.32.0 exit0; packaged builds/overlay/data byte-match. Installed smoke `installed-smoke-round3g.out` exit0 SMOKE_OK 95/0 errors price270/50ms, all flags true, hotkeys0. Isolated profiles.
- **Commit:** local `1e4e99f1`; not pushed/tagged; public remains old1.0.32. No backend.
- **Next:** user pasted comprehensive ChatGPT spec for full faithful PoE1+PoE2 shared renderer (official GGG repos, adapters, GPU/canvas, camera smooth, click select, search centering, update mechanism, validation). Need respond with gap analysis/plan; existing app is vanilla JS Canvas2D, not React/TS/Pixi; don't blindly rewrite. PoE1 currently pinned3_27 build version; official master feed newer → need version matching or explicit incompatibility. Remaining meaningful gaps: click-select/center camera/search jump, reliable data updater/version tracking, profiling, full screenshot comparison.
## Post-1.0.32 feedback round 3f — official GGG data.json graph + PoB2 DDS/connector art, allocation-only highlight + faded rest, smooth pan/zoom preview (local `b258a05e`) — 2026-12-22

- **User requirement:** proper/correct/up-to-date/full/reliable passive representation; mix official data/art if needed; highlight only allocated/used, make all other nodes faded but visible like game/PoB; not laggy to move.
- **Source switched to official GGG feed:** `scripts/fetch-poe2-ggg-export.mjs` pulls `https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/data.json` to `.tools/official-poe2-export/data.json` (ignored); new `scripts/build-poe2-official-tree-data.mjs` builds renderer data from it. Official export 12 classes, 5,593 node records; **172 unnamed placeholder records filtered** → **5,421 named nodes / 5,657 connectors / 5,657 directed rows / 2,046 groups**. Kinds: small3220/notable1325/keystone38/mastery434/jewel67/ascend-start26/attr305/class-start6. Uses official x/y (node16 `[16325.8,6899.92]`, node59 `[4242.59,-17325.2]`, node74 `[18232.4,-5305.15]`, node2211 `[10100.9,-2641.72]`, node770 `[-616.425,-18129.5]`), official `out` edges filtered with PoB eligibility, official stats with `[keyword]`/`[Display|Replacement]` markup cleaned, official curved-edge **orbitX/orbitY** centres in edge/row tuples `[from,to,orbit[,orbitX,orbitY]]`. Handles new schema (`ascendancyId` strings e.g. Ranger3/Monk3, `isMastery`, `isGenericAttribute`, `classStartIndex`, `activeEffectImage`, `flavourText`, groups object keyed by id, nodes object keyed by string id). Legacy PoB-only tattoo/boon centre nodes are NOT injected (official export lacks them; removed 22 old nodes incl 19 bonus/tattoo). Added node65523 Life on Kill.
- **Visual mix:** new `data/poe2/pob2-art-reference.json` (169,430 bytes, 763 nodes) maps skill id→PoB2 ascendancy display name / explicit nodeOverlay frame / connectionArt only. Existing DDS atlases + 60 connector PNGs remain. Official icon `.png`→`.dds` paths: 5,385 icon paths cover all non-mastery named nodes; 434/434 mastery activeEffectImage patterns resolve; 434 mastery OnlyImage nodes intentionally draw patterns not base icons. All 127 frame names/defaults resolve; 705 explicit overlays via ref.
- **Connectors:** official orbitX/Y accepted by `buildPoe2TexturedConnectors` (new `hasOfficialCentre` branch) while old radius fallback remains; states Normal/Active selected by both endpoints allocated. Connector renders now store `state`; draw alpha Active1/Normal0.62 with PoB2 textured quads.
- **Highlight/fade:** allocated nodes/connectors full brightness/gold. Unallocated: icon alpha0.52 (PoE1 0.6), frame0.78, mastery pattern0.42 (PoE1 0.55), fallback dots0.5; selected ascendancy portrait full, others0.5. Search/similar/hover rings unchanged. This makes only used path pop, rest visible dim like game/PoB.
- **Smooth pan/zoom:** hover/search static scene cache unchanged. New `drawTreeArtPreview()` GPU-composites previous crisp scene bitmap using affine transform during drag/wheel; `scheduleTreeArtRefresh(110ms)` renders crisp frame after wheel idle; pointer-up clears timer + redraws once. `applyTreeView(fastPreview=false)`, `zoomTreeAt(...,fastPreview=false)`; canvas wheel/pointermove pass true; treeDrag has moved flag. Legacy SVG path unaffected (legacy wheel got harmless true). Scene cache now stores width/height/cw/ch/k/tx/ty metadata. No 10k node/quad redraw per pointer/wheel event.
- **Verification:** full tests **699/699**, audit **129**; preview `builds-impact-preview-official.log`: nodes5421, iconSprites4955, mastery434, allocated82, allocatedEdges81, no pageErrors; panTest viewMoved `1.0000,75.27,48.40`, afterReset `1.0000,0.00,0.00` (restored flag false likely because hover state/transient hash; check if strict later). Source smoke first round3f hit N-lens focus flake; fresh-profile `source-smoke-round3f2.out` exit0 SMOKE_OK 95 shots/0 errors price205/35ms, builds/rapidBuy/quickSearch/warAtlas true. Final NSIS `dist\Nyxih-1.0.32-setup.exe` **182,831,531 bytes**, installed1.0.32.0 exit0; packaged builds.js144159 bytes/overlay/data1493526/ref169430/connector PNG byte-match. Installed smoke `installed-smoke-round3f.out` exit0 SMOKE_OK 95 shots/0 errors price250/47ms, builds/rapidBuy/quickSearch/warAtlas true, hotkey failures0. Isolated profiles.
- **Commit/push:** local `b258a05e` (after `a0cf767b` connectors, `4fc3858e` docs); NOT pushed/tagged; public release remains old1.0.32. No backend.
- **Open/next:** verify wheel fast preview visually in real UI; maybe panTest restored flag; official export also has 12 classes incl blank Marauder/Templar placeholders and art lacks their portraits/asc frames (only existing 10 classes shown); PoE1 official export newer than build3_27 not adopted; bump/publish with approval.
## Post-1.0.32 feedback round 3e — installed current PoB2 DDS tree art/target sizes (round nodes, centre boon/stat icons) + scene cache for hover performance (local `b56184ac`) — 2026-12-22

- **User feedback/screenshots:** nodes still looked like rectangular images, not
  round medallions; the area around the central class/ascendancy portrait
  showed empty rings instead of stat/boon icons like game/PoB2; Nyxih tree
  laggy while PoB is smooth. User asked us to use the real full PoB data/art.
- **Found the real updated source:** installed
  `%APPDATA%\Path of Building Community (PoE2)\TreeData\1_0` (updated 21 Dec
  2026) differs from old `.tools/poe2-pob-v0.26.0`: **10 classes incl Druid**,
  5,443 nodes, and DDS texture arrays (`skills_64/128/168/172/176`,
  `group-background_*` thick round frames, `mastery-active-effect_784_776`,
  `ascendancy-background_1500/4008`). Old `.tools` webp frame rings were too
  thin; old generic kind frames/icons were the wrong size → square corners
  protruded or icons were clipped. New PoB2 draws at `GetNodeTargetSize`:
  normal base37/overlay54; ascend normal37/80; ascend notable54/100;
  notable54/80; keystone82/120; socket76; OnlyImage380; ascend start overlay50;
  quest reward72/80.
- **Data source:** `scripts/build-poe2-pob-tree-data.mjs` now reads installed
  current `TreeData/1_0/tree.lua` directly (not `.tools`, not `tree.json` —
  the installed tree.json groups array is off-by-one vs node groups and
  creates 33k garbage connectors). Output `data/poe2/passive-tree-dots.json`:
  **5,442 nodes / 5,657 edges / 2,036 groups** (3,241 small, 1,326 notable,
  38 keystone, 434 mastery OnlyImage, 66 jewels, 26 ascend starts, 305 attr,
  6 class starts); 727 explicit per-class `nodeOverlay` rows; 19
  `isQuestReward` flags row[15]; max edge 2,256.
- **New DDS→WebP assets** via `scripts/build-poe2-pob-dds-assets.mjs` +
  `scripts/pob2_dds_to_webp.py` (decompresses zstd DDS arrays via Node,
  Pillow slices layers/compresses): `pob2-icons.webp` 621 unique icons;
  `pob2-frames.webp` 127 overlay names/27 thick official layers incl
  class-specific Pathfinder/Lich/etc frames; `pob2-mastery.webp` 68 new
  patterns; `pob2-class-<10 classes>.webp` 37 backgrounds/asc portraits;
  `pob2-bgtree.webp`. `data/poe2/tree-art.json` updated (~68 KiB). Old webp
  files untouched but unused.
- **Renderer:** generic manifest sheet loading; supports sprites with logical
  draw dims (backgrounds logical1500, mastery logical380); new
  `drawTreeArtSized()` draws icons/frames at PoB2 target sizes; all 621 icons
  resolve (only 399 mastery OnlyImage nodes lack `node[11]` icon and use
  activeEffect patterns); all 127 frame names + defaults resolve. **Quest
  reward discs now drawn below icons** (PoB2 order) — this restored the
  boon/tattoo icons visible around the centre class portrait (previously the
  solid disc overlay covered them, leaving empty rings). All class portraits
  still around wheel, center swaps to selected ascendancy.
- **Lag fix:** `runtime.sceneCache` offscreen canvas keyed by canvas size + zoom
  + pan; static background/portraits/edges/all nodes painted once, hover/search
  only blits cache + draws highlight rings. Zoom/pan/resize/build invalidate.
  No more 10k+ drawImage calls per pointer move.
- **Exact connector lines (follow-up to "why are lines different?"):** previously
  we ported only connection topology and drew our own Path2D strokes. Added
  `tree.connectionRows` (5,657 directed rows) + node `connectionArt` row[16].
  Ported PoB2 `PassiveTree:BuildConnector`/`BuildArc` to JS
  (`buildPoe2TexturedConnectors`) — straight lines, orbit arcs, >90° split
  mirrored quads, same-group orbit fallback, Normal/Active chosen by both
  endpoints allocated. Copied all 60 official PoB2 connector PNGs
  (`Character`/`CharacterAscendancy`/`CharacterPlanned` × `LineConnector`/
  `Orbit1..9` × `Normal`/`Active`) into
  `src/renderer/assets/tree-poe2/connectors/`; manifest `connectorAssets` maps
  them with PNG dimensions. `drawTreeArtTexturedQuad` maps texture coords to
  PoB2 quads via two expanded affine-clipped triangles (Canvas2D has no
  native textured quad). Lines now visibly use PoB2's own tapered/beaded
  metallic strand textures + Active gold instead of custom arcs; static
  cache keeps this initial draw one-time. File/data grew: tree data
  1,463,383 bytes, manifest 76,936 bytes, 60 connector files.
- **Connector-texture verification:** 699/699 tests, audit129; preview
  no page errors. Source smoke `source-smoke-round3e3.out` exit0 SMOKE_OK
  95 shots/0 errors price193/37ms (round3e2 source run hit same unrelated
  N-lens focus flake). NSIS **182,810,435 bytes**, installed1.0.32.0 exit0;
  packaged builds.js/overlay-bundles/data/manifest/connector PNGs byte-match.
  Installed smoke `installed-smoke-round3e-connectors.out` exit0 SMOKE_OK
  95 shots/0 errors price262/34ms, builds/rapidBuy/quickSearch/warAtlas true,
  hotkey failures0.
- **Official GGG GitHub export research (user supplied links):** pulled
  `grindinggear/poe2-skilltree-export` main `data.json` (5,332,408 bytes) into
  `.tools/official-poe2-export/data.json` and PoE1 master data into
  `.tools/official-poe1-export/data.json` (both ignored). PoE2 official feed
  is newer/different: 12 classes (Marauder/Templar present but ascendancies
  empty), 5,593 node records incl **172 unnamed blank placeholder nodes**
  (most new ascendancy IDs; 5,421 named real nodes), explicit node `x/y`,
  `connections[].{to,orbit,orbitX,orbitY}`, schema now `ascendancyId`
  (`Ranger3`/`Monk3`), `isMastery` (435), `isGenericAttribute` (305),
  `classStartIndex` array (6), `isAscendancyStart` 36, `isJewelSocket`67,
  no `nodeOverlay`, no `isQuestReward`, no `connectionArt`; it **drops 21/22
  legacy tattoo/boon centre nodes** that installed PoB2 still has (e.g.
  Uhtred's Boon) and has 1 new nonblank node. Official repo `assets/*.json`
  + webp sheets exist (old webp set; 10 class backgrounds, no
  Marauder/Templar art) but its schema/layout is not a drop-in for our DDS
  art metadata; icons `.png`→`.dds` coverage 4,986; only 5,420 IDs overlap.
  PoE1 official master data has 3,462 nodes and a newer/different tree than
  the exact 3_27 build data currently shipped. **Not yet adopted in code** —
  recommend official `data.json` as canonical graph/positions source via a
  schema-adapter generator + retain DDS art/connector layer from installed
  PoB2, with explicit placeholder filtering; need user agree on dropping
  legacy centre nodes vs current installed data and version pinning for PoE1.
- **Verification:** unit tests **699/699** after updating counts/assertions to
  installed data: 5,442/5,657/10 classes/434 masteries/621 icons/127 frames/68
  patterns/.dds paths/class-specific overlay names/quest flag; audit **129**.
  Preview: 5,442 nodes, 4,976 icon sprites, 434 mastery art, 82 allocated, 81
  allocated edges, no page errors; zoom screenshot shows round nodes and
  populated boon/tattoo rings around centre. Source smoke
  `source-smoke-round3e.out`: exit0 SMOKE_OK 95 shots/0 errors, price214/43ms,
  builds etc true. Local NSIS **170,434,774 bytes** installed 1.0.32.0 exit0;
  builds.js/overlay/poe2 data/manifest/new atlas files byte-match. Installed
  smoke first run had unrelated "N lens ignored real click / focus poll stale"
  timing flake; fresh-profile rerun `installed-smoke-round3e2.out` exit0
  SMOKE_OK 95 shots/0 errors, price208/33ms, builds/rapidBuy/quickSearch/
  warAtlas true, hotkey failures0. Isolated profiles only.
- **Commit/push:** local `b56184ac`, then connector commit `a0cf767b`; not pushed/tagged; public release remains
  1.0.32. No backend work. Open/next: optional 1.0.33 bump/publish with
  approval; relaunch installed app.

## Post-1.0.32 feedback round 3d — PoE2 per-node official overlay frames, full-brightness small nodes, ascendancy clusters visible (local `2089fa93`) — 2026-12-22

- **User feedback/screenshots:** PoE2 small node images looked clipped/out
  of their borders; small nodes around ascendancies still looked missing
  (reference game shows bright ornate node circles around the ascendancy
  portrait art).
- **Root cause:** PoE2 renderer ignored `nodeOverlay` per-node frames from
  `tree.lua` (705 nodes: `AscendancyFrameNormal` 80×80, `AscendancyFrameNotable`
  103×102, `OracleFrame`, `BlightedNotableFrame`, `JewelSocketAlt` ...) and
  used the generic kind frame. Ascendancy icons (68×69 or larger) were drawn
  inside 51×51 `PSSkillFrame`, so they clipped; unallocated icons/frames were
  also at only 68%/84% alpha (mastery .78). Ascendancy clusters looked absent.
  Class starts and ascend starts also drew wrong generic art (class starts
  should draw nothing; ascend starts only `AscendancyMiddle`); sockets were
  icon+generic JewelFrame instead of using their overlay sprite as base.
- **Fix:** `build-poe2-pob-tree-data.mjs` parses each explicit
  `nodeOverlay={alloc,path,unalloc}` into row[13] (705 nodes; null for default
  nodes) and `socketArt` (67) into row[14]. All 15 referenced overlay sprite
  names exist in the frame atlas. Renderer now uses real per-node overlay
  frames (alloc when allocated, unalloc otherwise) or kind defaults; sockets
  use overlay sprite as base; ascend starts only `AscendancyMiddle`; class
  starts skipped; `suppressFallback` also prevents extra fallback dots on
  ascendancy starts in PoE1. PoE2 icons/frames/mastery art now **alpha 1**
  (was .68/.84/.78), matching bright reference clusters.
- **Verification:** unit tests **699/699** (node16 ascendancy normal overlay,
  node59 notable overlay, socket55190 socketArt assertions); audit **129**;
  diff/syntax clean. PoE2 preview 5,421 nodes / iconSprites 4,954 /
  masteryArt 435 / 82 allocated / 81 allocated edges, no page errors; full
  screenshot and zoom show complete bright frames and nodes visible on every
  ascendancy-medallion portrait. Source smoke `source-smoke-round3d.out`:
  exit0 `SMOKE_OK` 95 shots/0 renderer errors, price 198/35ms, builds etc true,
  hotkey failures0. Local NSIS **165,558,187 bytes** installed 1.0.32.0 exit0;
  builds.js/overlay-bundles/PoE2 tree data byte-match source. Installed smoke
  `installed-smoke-round3d.out`: exit0 `SMOKE_OK` 95 shots/0 errors, price
  25/50ms, builds/rapidBuy/quickSearch/warAtlas true, hotkey failures0.
  Isolated profiles only.
- **Commit / push:** local `2089fa93`; **not pushed/tagged**; public release
  remains older `v1.0.32`. No backend work.
- **Open / next:** optional 1.0.33 bump/publish with approval; relaunch app.

## Post-1.0.32 feedback round 3c — PoE2 orbit parser fix (central rings/attribute points restored) + larger similar-node rings (local `9ee2752e`) — 2026-12-22

- **User feedback/screenshots:** PoE2 still missing points around the middle
  and extra stat points around ascendancies; connectors still all over the
  place. They clarified "extra markers" = Highlight similar on hover and
  asked for big, always clearly visible circles around those nodes too.
- **PoE2 root cause:** our generator's `scalar()` used `/\n\s*orbit=/`; `\s*`
  crosses newlines, so for any node with `connections={...orbit=N}` the
  nested connection orbit overwrote the node's own direct `orbit` field.
  Example node 16 (`Life Flask Charges`) got orbit 7 (radius 251) instead of
  orbit 0 (center); **3,282 of 5,421 nodes** had wrong coordinates (up to
  2,160 units off), hiding central rings/attribute hubs behind art and
  sending connectors from wrong points. Fixed to match exactly three tabs
  `\n\t\t\t${key}=` (direct node fields only); regenerated
  `data/poe2/passive-tree-dots.json`. Verified **0 mismatches across all
  5,421 nodes** vs PoB2's own groups/orbitIndex geometry (previous 3,282);
  node 16 now (15805.431,4953.216) orbit0, node 74 Acolyte of Chayula now
  (16747.362,-2258.248) orbit9, node 770 now (-9517.519,-13197.509).
  Max connector now **2,256** units (was 3,130; 0 over 3,000).
- **Highlight similar nodes:** `builds.js` now draws two-pass rings for every
  similar node (allocated or not, any art): dark halo radius 1.40×, width
  1.6, alpha .95; bright `#ffc15c` ring radius **1.34×**, width 1.05, alpha1,
  shadow blur6. Old ring was thin 1.08×. Larger clearly visible orange
  circles around all similar nodes, not just hovered.
- **Verification:** unit tests **699/699** (added exact node 16/74/770
  regressions + static large-ring assertions); audit **129**; diff check
  clean. Source preview PoE2 5,421 nodes/4,985 icons/435 mastery art, 82
  allocated/81 allocated edges, canvas 930×953, zoom 596% shows dense
  portrait + correctly joined arcs, pageErrors none. Source smoke
  `source-smoke-round3c.out`: exit0 `SMOKE_OK` 95 shots/0 errors, price
  206/35ms, hotkey/features all true. Local rebuild NSIS
  **165,554,119 bytes** installed 1.0.32.0 (exit0); builds.js/overlay/
  poe2 tree data byte-match. Installed smoke `installed-smoke-round3c.out`:
  exit0 `SMOKE_OK` 95 shots/0 errors, price 261/44ms, builds/rapidBuy/
  quickSearch/warAtlas true, hotkey failures0. Isolated smoke profiles.
- **Commit / push:** local `9ee2752e`; **not pushed/tagged**; public release
  remains older `v1.0.32`. No backend work.
- **Open / next:** optional 1.0.33 bump/publish with approval; relaunch app.

## Post-1.0.32 feedback round 3b — exact PoB tree layout for both games (local `704eb0f7`) — 2026-12-22

- **User complaint/screenshot after round 3:** the tree was still not like PoB —
  a pile of overlapping ascendancy medallions at bottom-left plus many long
  "random" lines crossing the tree; asked for 100% identical layout.
- **PoE1 root cause:** round-3 shipped `data/poe1/passive-tree-dots.json`
  from RePoE 3.27, whose group assignment disagrees with PoB 3_27 for 495 of
  2,880 shared nodes (up to 19,941 units off). All alternate ascendancies
  were clustered bottom-left; RePoE edges also included class-start, mastery
  and cross-ascendancy connectors that PoB filters out (lines up to 15k).
  **Fix:** new `scripts/build-poe1-pob-tree-data.mjs` reads installed PoB
  Community `TreeData/3_27/tree.lua` directly and mirrors `PassiveSpec:Init`
  + `PassiveTree:BuildConnector` eligibility. Result **2,808 visible nodes /
  2,748 connectors / 754 groups** (1,713 small, 675 notable, 46 keystone, 311
  mastery, 24 jewel, 32 ascendancy starts, 7 class-start nodes with
  `classStartIndex`). `Path of Shadow` now group 66 at (-7431.08, 6825)
  instead of RePoE group 99. PoE1 art was also regenerated from matching 3_27
  (`tree-art.json` 180 KiB; assets 10.39 MiB, 14 files): all 2,808 nodes have
  icons; 32 medallions. Renderer changes: class-start kind 7 draws real
  `centerwitch` etc or `PSStartNodeBackgroundInactive`; ascendancy start draws
  only `AscendancyMiddle` overlay (no extra icon); non-selected ascendancy
  portraits use 50% fade and nodes stay at full brightness like PoB.
- **PoE2 had the same hidden defect** (found while checking "both games"):
  RePoE-based data mismatched 2,243/4,835 placed nodes vs PoB2 1_0 and edges
  included OnlyImage/mastery/class-start links up to 22,613 units. **Fix:**
  new `scripts/build-poe2-pob-tree-data.mjs` reads
  `.tools/poe2-pob-v0.26.0/src/TreeData/1_0/tree.lua` -> **5,421 visible
  nodes / 5,655 edges / 2,046 groups** (3,219 small, 1,326 notable, 38
  keystone, 435 mastery only-image, 66 jewel sockets, 26 ascendancy starts,
  305 attribute, 6 class starts). Uses PoB2 radii `[0,82,162,335,493,662,846,
  251,1080,1322]`, per-orbit `[1,12,24,24,72,72,72,24,72,144]` and
  `connection.orbit` (971 negative arcs). Longest connector now **3,130**
  (was 22,613); only 1 edge >3,000. Renderer now loads **all 9 class
  background sheets** and draws **all ascendancy portraits across all
  classes** around the wheel (50% fade non-selected, active ascendancy
  bright); centre uses selected ascendancy portrait or Class0. This places
  the detached ascendancy subgraphs under their real portraits as PoB2 does.
- `scripts/build-passive-tree-map.mjs` (RePoE generator) is now marked
  legacy and refuses to overwrite exact data unless `--legacy-repoe` passed.
  `scripts/build-poe1-tree-art-manifest.mjs` uses TreeData 3_27 (was 3_29).
- **Verification:** unit tests **699/699** (updated count bounds + new exact
  regression checks: PoE1 53992 at [-7431.08,6825], 56722 at
  [-7939.146,6693.01], 2,748 edges/no cross-tree long edges; PoE2 2211 at
  [10101.624,-2642.424] group1887, 5,655 edges, max edge<3500, negative
  orbit values preserved); audit **129**; diff check clean. PoE1 actual-build
  preview **2,808 nodes/49 allocated/2,769 icon sprites/311 masteries/32
  portraits/1 selected/no SVG**, pinned header still good; no bottom-left
  pile. PoE2 preview **5,421 nodes/4,985 icons/435 mastery art**, 82
  allocated/81 allocated edges, all-class ascendancy ring, no page errors.
  Source smoke `source-smoke-round3b.out`: exit0 `SMOKE_OK` 95 shots/0 errors,
  price 243/49ms, builds/rapidBuy/quickSearch/warAtlas true, hotkey true.
  Local NSIS `dist\Nyxih-1.0.32-setup.exe` **165,540,176 bytes** installed
  1.0.32.0 (exit0), packaged resources byte-match. Installed smoke
  `installed-smoke-round3b.out`: exit0 `SMOKE_OK` 95 shots/0 errors, price
  337/57ms, builds/rapidBuy/quickSearch/warAtlas true, hotkey failures0.
- **Commit / push:** local `704eb0f7`; **not pushed/tagged**; public release
  remains older `v1.0.32`. No backend work. Isolated smoke profiles only.
- **Open / next:** optionally bump to 1.0.33 and publish with user approval;
  relaunch installed app for testing.

## Post-1.0.32 feedback round 3 — full PoE1 GGG tree, PoE2 ascendancy portraits, pinned header, merged Items & Gems, flask composites, all Trade stats, Trade icons, game-safe import (local `31054b0a`) — 2026-12-22

- **User feedback:** PoE1 still showed dots with no proper class/ascendancy
  design (asked for full PoB 1 + 2 tree design for both games); upper Builds
  pane scrolled away; Items and Skill Gems should share one page; PoE1 flasks
  still looked like tiny multi-parts; Builds Trade dropped Endurance Charges
  and other stats; Trade listing rings/amulets/jewels were too small; Search
  showed **Invalid query** after a PoE1 import into an already-open PoE2 Trade
  Search.
- **Full PoE1 GGG/PoB art** (`src/renderer/js/builds.js`,
  `scripts/build-poe1-tree-art-manifest.mjs`, `data/poe1/tree-art.json`,
  `src/renderer/assets/tree-poe1/` 8.87 MiB): official PoB Community TreeData
  3_29 sheets copied locally (active+inactive skills, frames, mastery,
  group/start sheet, ascendancy + 13 bloodline sheets, six class
  illustrations). Real PoE1 view renders class illustration in the middle,
  **37 ascendancy portraits in the ring / 1 selected (Occultist)**,
  selected bright/others dim, 3,032 node icons, 315 mastery icons, group
  backgrounds and real frames. **PoE2** art manifest now also stores class/
  ascendancy portrait positions; selected ascendancy swaps the centre
  portrait and current-class ascendancy medallions are drawn around the tree.
  Renderer has per-game manifest/image caches; PoE1 no longer falls back to
  dots. PoE1 actual build preview: 3,059 nodes/49 allocated/3,032 icon sprites/
  315 masteries/37 portraits/1 selected/no SVG.
- **Pinned top pane + merged tabs:** `.pb-main` is a flex column with
  hidden overflow; `.pb-main-top` (source bar, build header, presets, tabs)
  is fixed and only `#pb-main-scroll` scrolls. Tabs are now `Items & Gems`
  (items + gems count), `Passive Tree`, `Notes` (3 tabs); gem cards render
  below the paper doll in `.pb-gems-inline`; old `gems` tab maps to `items`.
  PoE1 preview: header top 65px before and after scroll, window scrollY 0,
  main overflow hidden.
- **PoE1 flask root cause/fix** (`scripts/build-poe1-flask-icons.py`,
  `data/poe1/flask-icons.json`, `data/poe1/flask-icons/` 1.87 MiB): PoE1 CDN
  flask files are 234×156 three-panel strips `[overlay][glass][liquid]`, not
  bottles. Script downloads 58 base + 45 unique URLs and composites **96
  single 78×156 PNG bottles**; `build-icons.js` resolves to
  `nyxih-icon://base/poe1-flask-*`; protocol serves local folder. Actual PoE1
  build preview: five flasks all natural 78×156, rendered 42×90 in 52×100
  slots.
- **All Builds Trade stats** (`src/main/trade/client.js`, `src/main/ipc.js`):
  Builds item trades pass `allStats:true`, ticking all resolved stat groups
  (Strength, minimum/charge-on-kill Endurance Charges, etc). If exact query
  returns 0, rare fallback relaxes numeric minima to presence **while keeping
  all stat rows**. Blood Loop probe: 7 listings, 6 applied stats including
  both Endurance rows. Regular Price Check defaults unchanged.
- **Trade listing icon sizes** (`search-ggg.css`): ring 22–25→44–52px,
  amulet 24–30→46–54, jewel 22–28→42–50, belt 40–48→46–54 (≈in-game 48px
  inventory cell). Updated card-size tests and overlay audit strings.
- **Invalid query fix** (`search.js`, `main.js`, preload): old window kept
  PoE2 state/meta while a PoE1 Builds import only swapped league to Covens;
  next Search hit PoE2 with PoE1 league. `tradeSearchMeta`/`leagues` accept
  explicit game; `initializeSearch(payload)` respects imported game; new
  `adoptImportedSearchGame(next, preferredLeague)` rebuilds open window's
  meta/leagues/header/state before import, without changing global Settings
  profile. Source smoke added stubbed cross-game Builds import check (open
  PoE2 Search receives PoE1/Covens query → header/title PoE1, league Covens,
  category accessory.ring selected, backend game poe1): passed.
- **Verification:** unit tests **699/699** (new
  `test/builds-round3.test.mjs`); overlay audit **129**; `git diff --check`
  clean; source previews PoE1 + PoE2 no page errors; source smoke
  `source-smoke-round3.out` exit0 **SMOKE_OK / 95 shots / 0 renderer errors**,
  price 207/56ms; local rebuild NSIS **163,945,573 bytes**; install exit0,
  installed ProductVersion 1.0.32.0, resource byte-match; installed smoke
  `installed-smoke-round3b.out` exit0 **SMOKE_OK / 95 shots / 0 renderer
  errors**, price 256/45ms, buildsSmokeOk/rapidBuy/quickSearch/warAtlas true,
  hotkey opened+hidden true. Source/installed smoke used isolated profiles.
- **Commit / push:** local commit `31054b0a`; **not pushed**, public GitHub
  release/tag remains older `v1.0.32`; no new version/tag created. Memory
  docs follow in a record commit.
- **Open / next:** optionally bump to 1.0.33 and publish when user approves;
  installed local app can be relaunched for user testing; no backend work.

## Post-1.0.32 feedback round 2 — real GGG art tree, rare Trade, dropdowns, tooltips, flasks, Builds hotkey (local `03de16f4`) — 2026-12-22

- **User feedback after the dot-tree rebuild:** the dot tree was "brutal" /
  not GGG-like; show the actual GGG screenshot art. Every dropdown was the
  white native Windows list and the build picker was huge. PoE1 skill
  right-click should have a real Trade option (no uncut gems in PoE1).
  Flasks looked buggy/tiny and should be in-game proportioned. Every rare
  Trade attempt returned "The Trade query for this item could not be
  prepared" (only uniques worked). Wanted GGG-style item stat panels and a
  Builds hotkey.
- **GGG art tree (`src/renderer/js/builds.js`, `builds.css`, new
  `scripts/build-tree-art-manifest.mjs`, `data/poe2/tree-art.json`,
  `src/renderer/assets/tree-poe2/`, `data/poe2/passive-tree-dots.json`):**
  replaced PoE2 SVG dots with a DPR-aware canvas using official GGG/PoB
  TreeData 1_0 art (6.3 MiB): 663-icon skills sheet, 40 frame sprites, 63
  mastery pattern sprites, group ring + all 10 class portrait sheets. Current
  tree draws 4,763 icon sprites, 351 mastery patterns, class portrait, 82
  allocated nodes and 88 golden allocated connectors; 17 masteries without a
  sheet entry fall back to a styled circle. Node rows carry icon +
  activeEffectImage paths. Edges now carry PoB `connection.orbit` (including
  negative direction; zero/MAX straight per PoB) added by
  `scripts/build-passive-tree-map.mjs`; canvas draws true arcs using official
  orbit radius and perpendicular centre. Hover/ tooltip / search / similar
  toggle / zoom 50-800 / drag pan / Reset all work on canvas. PoE1 remains
  lightweight dot SVG.
- **Themed short dropdowns:** every Builds select (build picker, Preset,
  Items, Tree, Skills) now has a custom themed trigger + existing themed
  popup (330 px wide, 420 px scroll), with hidden native select kept for
  change handlers/tests. Removed the huge white native lists.
- **All rares Trade fixed (`src/main/pob.js`, `test/builds-trade.test.mjs`):**
  PoB flat blocks had no clipboard `--------` sections; parser saw no mods
  (`no-mods`) for every rare, uniques only passed through layout fallback.
  `preparePobItemText` now rebuilds header / metadata / mods sections and
  normalises `Quality: 0`→`+0%`. Exact user Storm Clasp belt preview maps to
  `accessory.belt` with 4 filters (total max Life, Strength, max Energy
  Shield, total Elemental Resistance); 1 implicit + 4 explicits parsed.
- **PoE1 gems:** no uncut callout; preview PoE1 Brutality Support Lv20 Q20
  shows 0 uncut elements, right-click actions trade/copy and Trade payload
  `kind:gem, game:poe1`, prepared `Item Class: Support Gems`.
- **GGG item panel (`artTooltipHtml` + `.pb-item-tooltip`):** centred
  gold-rimmed nameplate, hairline sections, Requires/Quality/Sockets,
  implicit/explicit/crafted/enchant/fractured/rune colors, colored sockets,
  flags + Item Level footer; hides PoB Unique ID. Preview Storm Clasp tip:
  5 mods (1 implicit, 1 crafted), requires level 44, footer Item Level 56.
- **Flasks (`builds.css`):** flask/charm slots 46×50 → **52×100** (short
  window 44×84); fixture flask art renders 42×90, proper 1:2 bottle.
- **Builds hotkey (`settings.js`, `main.js`, Settings/Companion labels):**
  configurable default **Alt+B** opens / hides Builds via shared
  `HOTKEY_ACTIONS`; labels added; existing settings merge gets default.
  `test/builds-hotkey.test.mjs`.
- **Verified:** full **695/695**, audit **129**, diff check clean; preview
  (`builds-impact-preview-latest.log`) all GGG art counts above, zoom
  156/596/50%, pan (75.27,48.40), hover 2→0→2, search 2, dropdown 330 px and
  preset switch, item tip/flask 52×100, PoE1 gem Trade + rare Storm Clasp
  tooltip, 0 page errors. Final source smoke
  `source-smoke-ggg-art-final.out`: exit 0 `SMOKE_OK`, **95 shots**, **0
  renderer errors**, price 240/55 ms, builds/rapidBuy/quickSearch/warAtlas
  all true, `buildsHotkeyOpened/Hidden` true, Builds tree counts 5152 / 4763 /
  351 / 88 / background 1 / hasSvg false; stderr 300 bytes registry messages.
  Local NSIS `dist\Nyxih-1.0.32-setup.exe` **152,764,573 bytes**, installed
  1.0.32.0, packaged files byte-match. **Final installed smoke: exit 0,
  `SMOKE_OK`, 95 shots, 0 renderer errors, price 254/57 ms, all
  builds/rapidBuy/quickSearch/warAtlas flags true, tree 5,152 / 4,763 / 351 /
  88 / background 1 / hasSvg false, hotkey opened+hidden true, stderr 300
  bytes registry messages.** Installed app relaunched normally and running
  1.0.32.0; real `ui.showLens` remains false. No push/tag/release.
- **Not done:** no push/tag/new GitHub release; published 1.0.32 assets are
  old (no GGG art etc). Next: inspect installed smoke, relaunch app; if user
  wants it public cut 1.0.33.

## Post-1.0.32 feedback fixes (unreleased; local commit `cc490915`) — 2026-12-22

- **User feedback after trying 1.0.32:** highlight regex hid the target dagger;
  magic items were purple not blue; Builds skills should look like PoB cards
  with proper hover panels and say which Uncut Support Gem gives a support;
  Builds right-click Trade errored "item base is not in the local item
  database"; art still blurry; passive tree must match GGG geometry exactly
  (not approximate), with hover name/effect, search, optional similar-on-hover
  highlight, zoom where dots scale with zoom. Then: sold-out travel must mark
  the whole Rapid Buy row dark matte red **and disable retry/spam**.
- **Changed (`cc490915`):**
  - Rapid Buy regex: per-word double-quoted tokens joined by unquoted spaces
    (PoE logical AND across per-line matches), numeric wildcard
    `[0-9.()-]+` accepts roll ranges (25(21-37)%, 5(4-6)); exact dagger
    regression test; first concrete line per stat.
  - Magic colour now `var(--poe-rarity-magic)` (#7996fc) in Rapid Buy and
    Builds. Sold travel: `.rb-row.is-sold` dark matte red gradient
    (#351a1e→#28191c), muted red name/actions; travel button disabled and
    handler rejects sold key (no extra request on retry). Successful travel
    remains grey-but-clickable.
  - Builds Skill Gems cards + icons/attribute colors/main DPS, hover gem panel
    with description/tags/level/quality/colour, `Cut from Uncut Support Gem ·
    Level N or higher`, row `Uncut Support Gem · Lv N+`; right-click Trade/Copy
    kept. New tracked `data/<game>/gem-info.json` ~357/610KB built from local
    PoB/game snapshots by `scripts/build-gem-info-manifest.mjs` — no network at
    runtime.
  - Passive tree: new `passive-tree-orbit.js` exact GGG/PoB `CalcOrbitAngles`
    tables for 16 and 40-node orbits; `passive-tree-dots.json` now includes
    exact group/orbit/position metadata and 3-decimal coords; renderer uses
    uniform scale, official radii, SVG arcs for same-group/orbit edges.
    Smaller dots; wheel/buttons zoom 50–800% around cursor, drag pan, reset;
    one SVG viewport transform scales dots/edges/hit areas (no fixed stroke).
    Search, hover tooltip and toggle-similar kept. Tests prove PoE1 special
    orbits use 30°/50° etc instead of uniform 22.5°/54°.
  - Right-click Trade: shipped `data/<game>/base-classes.json` (4,513 PoE1,
    5,016 PoE2 names) generated by `scripts/build-base-class-map.mjs`;
    `baseClassMap` loads the compact maps first, no dependence on excluded
    `data/*/game` snapshots. `Bloodletting Dagger`→Daggers, `Mjölner`→One Hand
    Maces verified.
  - Art: `build-icons.js` checks folded name before legacy diacritic key, so
    `Mjölner` resolves to `.../Mjolner.webp` (212×316) instead of legacy
    `mj-lner.png`; removed `-webkit-optimize-contrast`. Preview: all six
    fixture art URLs are `cdn.poe2db.tw`, all loaded.
  - Companion rail: `i-build` is now a connected-node tree icon and the Builds
    button sits directly under Companion (before Regex), no longer resembling
    the Notes document. `i-settings` is now a standard gear/cog instead of the
    two-slider symbol. Commits `716e0933`, `fd349454`; screenshot
    `.smoke/nyxih-companion-topbar.png` shows Builds second in the rail.
  - Tests added: `builds-data.test.mjs` (base classes, gem metadata, dot maps,
    official orbit angles), extra icon/regex/UI assertions. Docs
    BUILDS/FEATURES/RAPID-BUY/README/CHANGELOG updated. Smoke fixture tree nodes
    now real Avatar-of-Fire cluster hashes (82 connected nodes).
- **Verified:** full **688/688**, audit **129**, diff check clean; preview
  (`builds-impact-preview-main.js`) item Trade `One Hand Maces`, six 212-class
  WebP images including Mjölner, 4 gem rows/2 supports/4 icons/2 cards, gem
  panel text; tree 5,152 nodes/0 image tags, keystone tooltip both effects,
  search 2 matches, similar count 2→0→2 with toggle, zoom width ratio 1.5625
  at 156% and 0.64 at 64%, drag pan (53.78,32.27), reset. Rapid Buy preview:
  20 rows, generated regex; after first travel grey/clickable, second travel
  sends again, token-2 sold response `.is-sold`, dark matte red gradient,
  disabled true, extra click sends **no** travel (count stays 3), refresh
  preserves sold row. Source smoke final: exit 0, `SMOKE_OK`, 95 shots, 0
  renderer errors, price 220/56 ms, builds/rapidBuy/quickSearch/warAtlas all
  true. Local NSIS installer built and installed over installed 1.0.32
  (ProductVersion 1.0.32.0; 9 key source/data files byte-match). Installed
  smoke for local rebuild: earlier local installer smoke **`SMOKE_OK`** / 95
  shots / 0 renderer errors, price 247/57 ms, stderr 300 bytes (registry
  messages); **final build installed smoke exit 0 `SMOKE_OK` / 95 shots / 0
  renderer errors, price 258/92 ms, stderr 300 bytes (registry messages),
  builds/rapidBuy/quickSearch/warAtlas true**.
- **State:** backup `.smoke/local-preview/backup-before-builds-impact-smoke`;
  source smoke used isolated profile; installed smoke used isolated
  `full-profile-20261221-allf`. Real state/docs not intentionally changed.
- **Not done:** no GitHub push/tag/new release for `cc490915`; published
  1.0.32 assets are still the older build. Likely next step: verify local
  installed build, then cut 1.0.33 if user wants it published.

## Nyxih 1.0.32 release (2026-12-22)

- **Published:** tag `v1.0.32` → `3cbd9af4`, CI run **50934942448** success
  (5m02s), release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.32,
  published 2026-12-22 00:31:11 UTC. Custom notes published via
  `.smoke/release-notes-1.0.32.md`; setup/portable/README/version URLs 200.
- **Assets:** setup **145,830,838** bytes, SHA-512 base64
  `2XrshsK0KEPG/l30TLUcnHZgBgI/yLwfaIy6eMwQELHThhlRwosnZKKc86Q8vZ1q6YRQYh5kg4Y4g+SYgFzlqQ==`;
  portable **130,112,476** bytes (`MZ`); blockmap **152,281**; latest.yml
  **342**. latest.yml setup size/hash match; downloaded assets in
  `.smoke/release-assets-1.0.32/`.
- **Gates:** 681/681 tests, audit 129, validate:data ok (31 known warnings),
  release notes check ok, diff check clean, source smoke `SMOKE_OK` 92 shots /
  0 renderer errors, builds/rapidBuy/quickSearch/warAtlas true.
- **Installed verification:** published CI setup installed silently (exit 0),
  ProductVersion **1.0.32.0**, bundled renderer files match source after
  newline normalization. Installed smoke first run with the user's real
  profile failed only the lens check because real `ui.showLens` is `false`;
  reran the installed binary on the isolated `showLens:true` smoke profile:
  exit 0, `SMOKE_OK`, 92 shots, 0 renderer errors, price 204/50 ms,
  builds/rapidBuy/quickSearch/warAtlas/lens flags true. Stderr 402 bytes =
  known harmless `get-state` + four registry messages.
- **State:** backup `.smoke/local-preview/backup-before-release-1.0.32-install`;
  restored real state files (3 differed after smoke), real `showLens:false`,
  Documents/backup identical, root Regex 2 files, installed 1.0.32 running
  again. Note: Documents\Nyxih already contained nested backup copies before
  this release; left byte-identical to backup and did not touch them.
- **Next session:** release is done. Use `git log -1` for the record commit
  hash; next feature candidates remain poe.ninja snapshot import, full passive
  tree, Rapid Buy polish. No backend deploy.

## Builds picker cleanup + Trade Rapid Buy + stacked-filter preservation (now shipped in 1.0.32) — 2026-12-22

- **Requested:** let the Builds dropdown be the title; remove the separate big
  title, source heading and path; put dropdown/Refresh/Locate PoB/Import build
  on one line; remove the top-right Import build button; rename "Open on
  SolvedExile" to **Import from web** for future poe.ninja snapshots. Add a
  **Rapid Buy** panel for Trade: compact icon-only list (max 20 rows/name only;
  Travel to Hideout grey but clickable, Highlight regex per row, Refresh reruns
  the same search, Open in Trade, Close). Also never auto-hide Stat Filters in
  the stacked/below layout after a search.
- **Changed (`5313e66c`):** Builds toolbar now one line (dropdown styled as
  title + Refresh + Locate PoB + Import build); meta row keeps
  game/class/level/date and copy/Import from web. New Rapid Buy files:
  `rapid-buy.html`, `styles/rapid-buy.css`, `js/rapid-buy.js`,
  `js/rapid-buy-regex.js`, docs/RAPID-BUY.md; new window factory/preload/IPC/
  main handlers (`rapidBuyOpen/State/Refresh/Close/OpenTrade/FocusGame/
  Highlight`), reset of saved search snapshot on clear/save/game switch.
  Refresh uses `searchService.search` with saved normal filter payload or
  imported query and `batch:20`; Highlight builds quoted AND regex under 250
  chars from used `state.stats` matched by GGG stat id to listing mods, with
  numeric wildcards/pseudo fallbacks and explicit click only via Ctrl+F/Ctrl+V.
  Stacked layout never auto-collapses after search and expands on switching to
  stacked. docs/FEATURES/README/tests updated; source smoke includes Rapid Buy
  window open/readiness check.
- **Verified:** full **681/681**, overlay audit **129**, `git diff --check`
  clean. Source smoke **`SMOKE_OK`**, **92 shots**, **0 renderer errors**,
  `quickSearchOk`/`warAtlasOk`/`buildsSmokeOk`/`rapidBuySmokeOk` true. Builds
  smoke: dropdown selected title, no big title, single-line toolbar with
  Refresh/Locate PoB/Import build, saved tabs/tooltip intact. Rapid Buy smoke:
  3 rows, 6 row icon buttons, header labels Refresh listings/Open in Trade
  Search/Close Rapid Buy, no visible button text, regex present, 1 disabled
  travel row. Rapid Buy preview 20 rows: regex built, highlight call, travel
  grey visited `disabled:false` and second travel sent, refresh changed first
  row to Refreshed and count to 20 of 1,241. Real PoB preview: 7 saved, 25/25
  art, `586/586` at 920×640 after toolbar cleanup. No release/push; installed
  1.0.31 remains old binary.

## Builds sharp high-resolution item art (unreleased, after 1.0.31) — 2026-12-22

- **Requested:** the paper-doll item art was very/extremely blurry.
- **Cause / changed (`3fe7fc72`):** PoE2 paper-doll was stretching bundled
  32px-class PNG thumbnails (data/poe2/base-icons) into 96px slots and the img
  had a drop-shadow filter. New `data/poe2/highres-icons.json` (5,016 base +
  509 unique visual identities) maps game `visual_identity.dds_file` to PoE2DB
  original high-res WebPs at `https://cdn.poe2db.tw/image/Art/...webp`
  (212×212 helms, 212×108 belts, 108×316 daggers etc), generated by
  `scripts/build-poe2-highres-art-manifest.cjs`. `build-icons.js` now merges
  high-res manifest over the local 32px fallback (offline/missing entries);
  `safeArtUrl` and builds.html CSP allow `cdn.poe2db.tw`. Removed `.pb-art-img`
  drop-shadow and set `image-rendering: -webkit-optimize-contrast`. PoE1 keeps
  original legacy web.poecdn.com art. NOTICE/BUILDS/FEATURES/README + tests
  updated.
- **Verified:** full **676/676**, audit **129**, `git diff --check` clean; source
  smoke **`SMOKE_OK`**, **91 shots**, **0 renderer errors**, Price **268/54 ms**,
  quickSearch/warAtlas/builds true; Builds 6/6 art, tabs/tooltip still pass.
  SolvedExile Chayula PoE2 build: all **24/24 descriptor URLs high-res and HTTP
  200**, preview loaded **22/22 visible** images; native-pixel screenshot now
  sharp. Real PoE1 PoB preview regression: 25/25 art, 586/586 at 920×640.
- **Notes:** PoE2DB is an external public CDN; the window loads its WebP URLs
  and reports fallback to local 32px if unavailable. No image data from PoE2DB
  was rehosted in the repo — only URL mapping. Commits local only; no release
  or push; installed 1.0.31 remains old binary.

## Builds in-game layout correction + weapon-set tabs (unreleased, after 1.0.31) — 2026-12-22

- **Requested:** user rejected the first in-game pass: layout still wrong, no
  weapon swap tabs, must support **up to three** sets because the new
  ascendancy allows three but show the third only when the correct ascendancy
  has it, and remove the "Flasks & charms"/"Jewels" row text labels.
- **Changed (`ec80fef0`):** `builds.js`/`builds.css` now use the real in-game
  equipment geometry (5 columns × 6 unit rows): 2×4 weapon columns left/right
  with I/II tabs above both; 2×2 Helmet top-centre; 1×1 Amulet lower-right;
  2×3 Body Armour; 1×1 Rings flanking; 2×2 Gloves/Boots below the rings; 2×1
  Belt below. Empty equipment slots keep quiet dashed frames; old swap boxes
  below weapons are gone. Tabs switch the visible weapon slots (`Weapon 1/2`,
  `Weapon 1/2 Swap`, `Weapon 1/2 Set 3`). New
  `src/renderer/js/weapon-sets.js` gates the **III** tab to **PoE2 + ascendancy
  Master at Arms** (Manifold Master / AdditionalWeaponSet); PoE1 and other
  ascendancies always show only I/II. Exported active set is selected initially;
  `pob-parser.js` now keeps `useSecondWeaponSet`. Bottom rows still show
  flasks/charms and tree jewels but without text labels. Source smoke now
  generates an ordinary + Master at Arms fixture and tests II→III→back.
- **Verified:** full suite **676/676**; overlay audit **129**; `git diff
  --check` clean. Source smoke **`SMOKE_OK`**, **91 shots**, **0 renderer
  errors**, Price **209/52 ms**, `quickSearchOk`/`warAtlasOk`/`buildsSmokeOk`
  true. Smoke ordinary saved build = 2 tabs/column (4 buttons); Master at Arms
  saved build = 3 tabs/column (6 buttons), clicking III displayed
  `Weapon 1 Set 3 · Example Trap` in both weapon columns, switching back hid
  III (4 buttons). Preview PoE2 swap build switched I Example Trap → II Weapon
  1 Swap Crone Knife with image; real saved preview 7 builds, 25/25 art,
  504×318 grid, 2 tabs each side; 920×640 main pane 586/586 no scroll.
- **Notes:** no release built/pushed; installed 1.0.31 is still old binary.
  Preview mock/tab-switch harness is in `.smoke` (ignored).

## Built-in PoB saved-build library + stats rail + in-game layout (unreleased, after 1.0.31) — 2026-12-22

- **Requested:** the saved-build left rail wasted space (users load one build from PoB);
  Nyxih should find PoB and its saved builds, offer them in a dropdown, show stats
  in the reclaimed rail, tighten the chrome for small monitors, use the in-game
  inventory layout, and keep the gem/jewel etc. rows below.
- **Changed (`26fe6417`):** new `src/main/pob-library.js` scans PoB libraries
  read-only (Documents PoE1/PoE2, `%APPDATA%` installs incl. PoE2 exe,
  running PoB, portable exe folders, `Settings.xml <Misc buildPath>` override,
  remembered Locate choice). New `pobSources`/`pobRead`/`pobLocate` preload+IPC.
  The old saved-build rail is replaced by cached stats grouped Defences/Damage/
  Resistances; top stat chips removed. PoB sources bar sits above the title with
  one Saved build dropdown (grouped by source; local imports under "Imported into
  Nyxih"), Refresh and Locate PoB. Last PoB selection is remembered. Reopening
  rescans the folder read-only.
- **Layout / art:** compact in-game inventory paper-doll (weapons left/right,
  helmet+amulet top-centre, body centre, rings flanking, gloves/boots below,
  belt below, swaps under weapons), smaller chrome; fits 920×640 with no main
  scroll (`586/586 px`). Added bundled PoE1 visual identity icon map
  `data/poe1/base-icons.json` (4,513 base + 1,393 unique, generated by
  `scripts/build-poe1-icon-manifest.cjs` from existing RePoE-derived data),
  per-game manifest lookup in `build-icons.js`, accent-folded names, and fixed
  explicit-base magic resolution. Docs/tests updated for the new flow.
- **Verified:** full tests **672/672**; overlay audit **129**; source smoke
  **`SMOKE_OK`**, **91 shots**, **0 renderer errors**, Price **216/53 ms**,
  `quickSearchOk`/`warAtlasOk`/`buildsSmokeOk` true. Smoke auto-loaded 2 saved
  PoB fixture builds, switched to Leveling Plan and back, 6/6 art, 6 stats,
  Mjölner tooltip. Real machine read-only: 2 Documents sources, **7 saved PoE1
  builds** parsed; active art 100% across all seven (after accent fix); real
  preview loaded **25/25** art, showed 7 options + 13 stats rows and fit
  **920×640** with no scroll. No release/push. Installed 1.0.31 is still the old
  binary; source `npm start` has the new UI.
- **Notes:** `NYXIH_POB_DOCUMENTS_DIR` is a smoke isolation hook (skips real
  Documents and PowerShell process scan). `.smoke/pob-preview-library.json` is
  preview-only (ignored). Installed-app relaunch does not carry source changes
  until an installer is built (do not publish without a new request).

## Builds paper-doll visual pass (unreleased, after 1.0.31) — 2026-12-21

- **Requested:** the user shared the PoE Overlay screenshot and said the
  Builds Items-tab card grid wasted the window; wanted the proper paper-doll
  layout, real item images, a hover popup and jewels/flasks below.
- **Changed (`cd35d88f`):** `src/renderer/js/builds.js` + `styles/builds.css`
  replace the Items card grid with a 7-column paper doll: Weapon 1/1 Swap
  left, Weapon 2/2 Swap right, Helmet top-centre, Body Armour centre,
  Gloves/Boots/Rings/Amulet around, Belt below; Flasks & charms and Jewels
  rows beneath. Jewels come from tree sockets (new `jewels` in PoB/Solved
  parsers). New `src/main/build-icons.js` gives real rarity-bordered art from
  bundled PoE2 base/unique icons → existing price-check base-icon cache →
  bounded GGG trade search/fetch (cached in `cache/build-icon-cache.json`),
  exposed through `pobIcons` preload/IPC. Builds CSP now allows `nyxih-icon:`
  and `web.poecdn.com`. Tiles show a PoB-style hover/focus tooltip; right-click
  Trade/Copy works for jewels too; broken images fall back to a labelled glyph.
  Docs (`BUILDS`, `FEATURES`, README, CHANGELOG) updated.
- **Verified:** full suite **667/667**, overlay audit **129**, `git diff
  --check` clean. Source smoke: **`SMOKE_OK`**, **91 shots**, **0 renderer
  errors**, Price **207/56 ms**, `quickSearchOk`/`warAtlasOk`/`buildsSmokeOk`
  true; Builds smoke loaded **6/6 art images**, had `pb-paper-doll` and the
  Mjölner hover tooltip. Supplied SolvedExile link preview: **24/24 art images
  loaded** (17 items + 7 jewels), 7-jewel row, visible item tooltip and clean
  trade text. Installed 1.0.31 relaunched; Documents/Regex unchanged.
- **Open / next:** no bundled PoE1 icon manifest yet (missing PoE1 bases use
  price-check cache or bounded trade lookup). No release/push. Full tree
  drawing and per-preset DPS calculation remain future work.

## SolvedExile follow-up (unreleased, after 1.0.31) — 2026-12-21

- **Requested:** the user supplied
  `https://app.solvedexile.com/preview#b=captainlance9%2Fchayula-chaos-dagger-master-of-shades`
  and asked to support this popular online PoB-style planner too.
- **Changed (`b9ab0575`):** `src/main/pob.js` now accepts SolvedExile
  `/preview#b=<handle>/<slug>`, `/u/<handle>/<slug>` and `/b/<shortSlug>` links
  plus raw `SEJ1:` codes. Public share links use SolvedExile's
  `get_shared_build_by_handle` / `get_shared_build` RPC on
  `auth.solvedexile.com` with its browser-distributed publishable key; `SEJ1:`
  is base64url + gzip JSON. New `src/renderer/js/solvedexile-parser.js` maps
  that JSON into the Builds view model (5 presets on the supplied link, items,
  gem groups, tree nodes/masteries, cached share `summary` stats), strips
  `{tags}{mod}` and exporter metadata for display/trade, and records that
  SolvedExile shares have no notes. Builds UI now labels SolvedExile imports,
  adds **Open on SolvedExile**, copies the share link, and shows Effective HP
  / Armour / Evasion. README, FEATURES, BUILDS, NOTICE and CHANGELOG updated.
- **Verified:** full suite **665/665**, overlay audit **129**, `git diff
  --check` clean. Source smoke after integration: **`SMOKE_OK`**, **91 shots**,
  **0 renderer errors**, Price **209/50 ms**, all of `quickSearchOk`,
  `warAtlasOk`, `buildsSmokeOk` true. The supplied real link decoded in ~413 ms
  and rendered in an isolated Builds preview: Chayula Chaos Dagger Master of
  Shades, Monk / Acolyte of Chayula, level 88, 5 presets (CI Endgame active),
  17 active-set items, 16 groups / 60 gems / 44 supports, 155 allocated nodes
  / 1 mastery, cached stats (ES 7,335; eHP 27,327; Total DPS 233,130; Evasion
  4,171; resists 95/126/106/-2). A rare weapon produced 9 trade filters with
  no unmatched lines. Installed 1.0.31 relaunched; Documents/Regex unchanged.
- **Open / next:** SolvedExile v1 only (`SEJ1:`). Its third-party RPC, public
  key or model may change; a standard PoB code remains the portable fallback.
  No notes in SolvedExile shares; stats are its cached share summary, not
  recalculated here. Not pushed, no release built/published.

## Unreleased after 1.0.31 — Builds / PoB viewer, Quick Search, War Atlas, Price Check fixes (2026-12-21)

- **Requested:** Price Check fractured-suffix search in Stat mode, Doedre's Tenure
  cast-time modifier, and exact level/high-roll minimum preservation; Quick Search
  Back + Reset on both pages and New search on Price Check / Add item results;
  War Atlas map updates while dragging the timeline plus castle numbers inside
  circles and strength progress rings; a Path of Building build viewer/trade
  bridge with multi-preset builds, gear, gems, notes, passive-tree view and
  right-click item/gem Trade Search. `services.nyxih.com` stays unchanged.
- **Changed (feature commit `5e9ca2bd`, local only):**
  - Price Check fixes in `src/main/trade/client.js` and `stats.js`:
    fractured → explicit in Stat mode (fractured in Base mode),
    `augmentUniqueBounds` no longer lowers exact/high-roll defaults, and
    `Spells have +0.1 seconds to Total Cast Time` resolves to
    `explicit.stat_2624631072`.
  - Quick Search: new Back/Reset header on initial and item pages; price and
    Add item results add Back to builder + New search. New search clears state,
    cancels checks, restores compact Quick Search (smoke 948 → 265 px).
  - War Atlas: in-circle node numbers, per-node relative-strength arc + track,
    live `input` timeline updates with an LRU snapshot cache, background
    prefetch (4 concurrent), stale-result protection; old zoom-collision labels
    removed. Old map note no longer says labels are hidden.
  - **Builds** (book icon on Companion rail, beside War Atlas): new `builds.html`
    + `styles/builds.css` + `js/builds.js` + `js/pob-parser.js`; main `pob.js`
    decodes PoB base64url+zlib share codes/raw XML and fetches
    `https://pobb.in/pob/<id>`; IPC `nyxih:pob:decode`, `nyxih:pob:trade-item`,
    window IPC and overlay bundle. Supports PoE2 `PathOfBuilding2` and PoE1
    `PathOfBuilding` roots, item/tree/skill presets (matching shared-title
    Preset + independent selects), gear cards, skill groups/gems, notes,
    tree-point summary and cached `<PlayerStat>` values for the active export
    only. Up to 30 builds save locally in the window's storage.
  - Trade bridge: right-click item/gem or the Trade button runs Nyxih's normal
    price/trade query with the build's game and opens Trade Search. PoB items
    infer their missing `Item Class:` from bundled base data and drop PoB-only
    `Implicits: N` lines for the query; gems synthesize clipboard-shaped
    `Skill Gems` / `Support Gems` inputs with level/quality/corruption.
  - Docs: `docs/BUILDS.md`; updated README, FEATURES, WAR-ATLAS, NOTICE and
    CHANGELOG. PoB Community (MIT) attribution retained.
- **Verified:** public suite **659/659**; overlay input audit **129 checks**;
  data validation **2 valid / 31 warnings**; `git diff --check` clean. Source
  smoke on isolated full profile copy: **`SMOKE_OK`**, **91 shots**,
  **0 renderer errors**, Price open **210/49 ms**, with `quickSearchOk`,
  `warAtlasOk`, `buildsSmokeOk` all true. Builds smoke imported a real-shape
  six-preset PoB2 fixture through the real preload/IPC path and showed items,
  4 gems, 2 tree masteries, notes, cached stats and a gem context menu. Real
  settings and `Documents\Nyxih` were verified unchanged by isolated smoke;
  installed **1.0.31.0** was relaunched and is running.
- **Open / next:** no release/publish was requested or done; feature commit is
  local, not pushed. Builds v1 has no full passive-tree drawing, no DPS
  recalculation for non-active presets, no editing/upload. `services.nyxih.com`
  is still the backend. For the next release, bump version/changelog and build.
- **Smoke note:** the current real profile has `ui.showLens: false`, so the
  `lens disappeared` smoke check fails unless the **isolated copy** sets
  `ui.showLens: true`. Do not change the real setting for smoke. After the
  installed app was relaunched, its `campaign-progress-poe2.json` and
  `rate-limit.json` were legitimately rewritten; don't restore those from the
  older 22:40 backup.

## 1.0.31 — released 2026-12-21 (War Atlas zoom, live history and account detection)

- **Requested:** the user found War Atlas labels overlapping nodes and zoom
  looking static, asked whether the API had more, asked for 1-week history in
  hourly steps, a live 5-minute refresh, and the moving dashed links from the
  reference webpage. They also asked for manual account entry and automatic
  recognition from Trade/Services with a tickbox.
- **Changed:** labels and nodes keep a fixed screen size, collisions hide
  labels progressively, and zooming reveals more (89 → 99 labels on live
  Softcore). Rival links animate; under-attack links animate faster and attacked
  nodes pulse. History is 7 days at hourly steps, built client-side from the
  stored five-minute readings. The header has Live/Stale and a 5-minute
  auto-refresh while visible. Account entry keeps the manual name and can
  auto-fill from Services `poeAccount` or the Trade login with a persistent
  tickbox; `Name` also matches `Name#discriminator`; Mine filter added. Summary
  adds hourly readings, unclaimed, average strength and commanders.
- **API / data answer:** the app screenshot was Hardcore (96 castles, 40/29/27,
  4 unclaimed) while the third-party page was Softcore (99, 33/49/17). The raw
  public castle feed only has index, x/y, captured, faction, account, strength,
  commanders, neighbours and flags; hourly history and the extra stats are
  derived by Nyxih. The moving links are an animation, not an API motion field.
- **Verified:** public suite **642/642**; overlay audit **129**; data validation
  **2 files valid / 31 warnings**. Source smoke (isolated full profile copy,
  87 shots, 0 renderer errors, Price 255/59 ms) **`SMOKE_OK`**; fixture checks
  pass for Live, auto account, 7 hourly readings, 1 under-attack node, 2 attack
  edges and 0 label overlaps. Installed **1.0.31.0** smoke (87 shots, Price
  258/58 ms, 0 renderer errors) **`SMOKE_OK`**; packaged War Atlas files, main,
  preload and overlay bundle match source by SHA-256. Live Softcore production run: 99 nodes /
  198 links, 89 labels at fit (10 hidden) → all 99 at zoom with 0 overlaps,
  animated rival links, 2 hourly readings, 1 unclaimed, 84% average strength,
  23,791 commanders; manual account highlighted 2 castles. Real profile and
  Documents/Regex were left untouched.
- **Published installer:** CI `Nyxih-1.0.31-setup.exe` **145,634,660 bytes**
  (blockmap **152,233**) with SHA-512
  `6OjYGnLKndPKvaROuO84P2bnv3Kt5ldziklvgU+o0MkvPYPflDmD8LBdPfylDu8He3aMEn60k+qVNCP983g5lQ==`
  matching `latest.yml`; portable **129,959,768 bytes** (`MZ`). The local candidate
  installer was 145,621,071 bytes (blockmap 152,316) and is what is installed;
  its smoke evidence above covers the same app code. The CI build includes the
  corrected GGG policy docs and the working repo is clean.
- **Commits / CI:** release **`afb81b10`**, tag **`v1.0.31`**, CI run
  **`50701856376`** succeeded in 5m45s. Policy docs were committed in
  `4160447f` and recorded in `428df5c3`; all are pushed.
- **Open / next:** 1.0.31 is live. The user approved publishing as-is with the
  backend domain unchanged; do not move `services.nyxih.com` without a new
  request. The GGG forum-permission email is the next step. History is 7 days
  only as readings accumulate; the league-end archive/purge policy is still
  open. The installed app is the pre-doc local build, so its bundled docs
  precede the policy correction; the GitHub release/assets have the corrected
  docs.

## 1.0.30 — released 2026-12-20

> The installer and first-build evidence below are historical 1.0.30 candidates.
> The installed 1.0.30.0 build was rebuilt from the final source; the War Atlas
> backend is deployed and live.

### Latest follow-up (2026-12-20 evening): War Atlas, price header, high-roll minimums

- **Requested:** the user asked that rarity/max-ilvl controls stay in fixed
  positions even when a rarity has no checkbox, and that the dot before the
  sockets control be removed. They then asked for a **War Atlas**: a clean
  node-link tactical map (not custom game-art backgrounds) for all four
  Conquerors of Wraeclast variants (Softcore, Hardcore, SSF, HC SSF), with
  ranking, five-minute history and a backend cron. They explicitly ruled out
  client auto-refresh/polling and background alerts/watchlists because those are
  too costly. They then asked for every small dot separator in the price card
  header to go, for the rarity/ilvl and max-ilvl/sockets/quality controls to line
  up, and for the War Atlas icon to sit between Market and Services. They also
  asked that rolls within 10% of max use the exact printed roll for all item
  rarities/types; they confirmed minimum-only on actual rolled mods (pseudo
  totals, rune rows and stun rows stay excluded). They then corrected the tier
  scope: T1-or-better only for non-uniques, with uniques counted as T1. They
  asked for the War Atlas league selector to be a proper dropdown and then
  approved deploying the backend and publishing 1.0.30.
- **Changed:** Price Check rarity line is a fixed two-column grid with a
  checkbox-sized ghost slot for plain labels. The subtitle is a flex row of
  fixed slots (70px ilvl slot matching the rarity column), with no dot separators;
  max ilvl and sockets share the second column. The War Atlas folded-map rail
  button sits between Market and Services. A rolled mod within 10% of its band
  maximum now defaults its min to the exact printed roll when it is T1-or-better
  (normal/magic/rare items of every class; uniques count as T1). Lower non-unique
  tiers keep the old headroom; user edits win; exact survives widening; pseudo
  totals, rune rows and stun rows stay excluded. New public War Atlas window
  (`war-atlas.html/js/core/css`), main client/window/IPC/preload/settings wiring,
  Companion rail button, overlay bundle entry and smoke fixture/checks. Private
  backend candidate 0.2.0 adds
  `war-atlas.js`, migration `0002_war_atlas.sql` (`war_snapshots`, `war_events`),
  public read routes, an `ADMIN_TOKEN` refresh route and a five-minute cron.
  The League selector is now a native `<select>`; New docs:
  `docs/WAR-ATLAS.md`; README/FEATURES/CHANGELOG/HANDOFF updated. D1 migration
  `0002` was applied and Worker 0.2.0 deployed on 2026-12-20.
- **Map/ranking decisions:** clean dark tactical grid with red Ezomyte shields,
  gold Maraketh diamonds and teal Karui circles; all four variants; search,
  quick filters, five layers, labels, pan/zoom, faction cards/frontline report,
  timeline and account highlight. Ranking tabs: Owners, Factions, Castles,
  Activity. Owner ranking is by current holdings then commanders.
- **Refresh policy:** client fetches only on window open, manual Refresh,
  timeline movement, or older-history/activity loads. Five-minute Worker cron
  ingests all four variants. No client timer, polling, watchlist, push or alerts.
- **Verified:** public suite **640/640**; overlay audit **129**; `validate:data`
  2 files valid / 31 warnings. Final source smoke **`SMOKE_OK`**, 86 shots, 0
  renderer errors, `warAtlasOk: true`, all price/lens flags true; it opened the
  War Atlas through the real Companion rail. A normal-mode app run against a
  local D1 copy with real-shaped data rendered 99 castles / 198 links and 71
  owner rows, all four variants, 0 renderer errors
  (`.smoke/war-atlas-native-map.png`, `.smoke/war-atlas-native.png`). The
  private backend suite passed **12/12**; the main-process client read all four
  variants and snapshot/history/events. Worker 0.2.0 and migration `0002` are
  deployed; `/health` and `/meta` report 0.2.0; live reads return SC 99 / HC 96 /
  SSF 99 / HC SSF 49; the five-minute cron was observed adding a second reading
  at 20:50 UTC. A normal-mode source app run loaded the live War Atlas through
  the League dropdown (99 castles / 198 links, 71 owner rows).
  Final installer `dist/Nyxih-1.0.30-setup.exe` **145,612,720 bytes** (blockmap
  **152,280**); installed **1.0.30.0**; packaged `client.js`, `price.js`,
  `views.css`, `index.html`, overlay bundle and `war-atlas.js` match source by
  SHA-256. Installed smoke **`SMOKE_OK`**, 86 shots, 0 renderer errors,
  `warAtlasOk: true`, Price open 289/75 ms, stderr 300 bytes (four benign
  registry probes). An earlier 1.0.30 candidate hit the known N-lens focus-poll
  flake; the clean retry passed.
- **Release:** tag `v1.0.30`, release commit `d0358ee5`, published 2026-12-20
  21:01 UTC; CI run `50678892504` succeeded. Release URLs returned 200; the
  custom release notes were published; assets are verified. Backend repo main
  is pushed through `e526f7f`.
- **Commits:** public `f9e69e7c` (T1/unique high-roll and rail/header follow-up)
  and `d0358ee5` (1.0.30 release), plus the release-record commit; private
  backend `e526f7f` (War Atlas Worker 0.2.0 deployment record). Pushed.
- **Open / next:** no blocking work. Decide the league-end compact summary and
  when raw snapshots/events are purged (currently retained). Watch the Free-plan
  cron CPU if the four-variant ingest becomes tight.
- **State:** source smoke used the temporary lens-on/blue/no-role baseline. User
  state was restored afterwards from
  `.smoke/backup-before-release-1.0.30-20261220-214252`; Regex 2 files
  byte-identical; original settings (lens off, highlighted role) restored; the
  released 1.0.30.0 app was relaunched and is running.
- **Notes:** the agent shell may have `ELECTRON_RUN_AS_NODE=1`; clear it before
  launching Electron/apps or they can exit as Node instead of opening the GUI.

- **Requested:** the user said item rarity (white/Normal, Magic or Rare) matters when
  price checking. After the first rarity-filter candidate they revised the layout:
  - Move the item name to the window header where **Price Check** was.
  - In the old name slot show only the item's own rarity with the same custom
    check-button style as ilvl (not colored, not a native white checkbox); unchecking
    searches **any** rarity, and clicking it searches immediately.
  - Put a **max ilvl** check-button and value right after the rarity, unchecked by
    default, using the item's item level as the starting maximum.
  - Show Unique, Gem and Currency as plain rarity labels, no checkbox.
- **Changed:** the price window header now shows the current item name (rarity-colored)
  and no longer shows "Price Check"; the card header no longer repeats the item name.
  The earlier multi-checkbox Normal/Magic/Rare row and its combined-search UI were
  removed. For normal/magic/rare items on the general trade search, the card header has
  the item's own rarity with an ilvl-style check button: checked by default, unchecked
  sends no rarity filter (Any), and clicking immediately reruns the search. Unique,
  Gem, Currency and paths without a supported rarity filter (warrants, cluster jewels,
  Wombgifts) use a plain muted rarity label. A custom max ilvl check-button/input follows
  it; it starts unchecked, shows the item's item level, sends an upper ilvl bound even
  with no minimum, and survives Stats/Base mode switches. The min ilvl control remains.
  Currency cards now show the plain **Currency** rarity label instead of repeating the
  currency name. The query pipeline supports explicit Any and max-only item-level
  filters. Overlay bundles regenerated; version-coupled docs, manifests, fixtures and
  licensing tests remain at 1.0.30.
- **Verified:** 625/625 tests; overlay audit 129 checks; validate:data 2 files / 31
  warnings. Live GGG check: normal Knight Armour default returned 312 listings with
  query rarity `normal`; explicit Any returned 10,000 (no rarity option); max-ilvl-only
  returned 7 listings with `type_filters.ilvl: { max: 45 }` and rarity `normal`. Source
  smoke final retry `SMOKE_OK` (0 renderer errors, 84 shots, all price/lens flags true);
  the first run hit the known intermittent N-lens WindowFromPoint check. The temporary
  lens-on/blue/no-role baseline was used and restored. Screenshots show the top-bar item
  name, the custom Rarity check control and max ilvl control, the unique and currency
  plain label style and the Currency card's label (gem's plain label is covered by tests).
- **Installed verification:** local `dist/Nyxih-1.0.30-setup.exe` 145,568,204 bytes
  (blockmap 152,206); installed **1.0.30.0**; packaged code files matched the source at
  that point; installed
  smoke `SMOKE_OK` (0 renderer errors, 84 shots, Price open 243/65 ms; stderr 2,205 bytes:
  repeated existing F5 custom-hideout hotkey-conflict logs plus four benign
  missing-registry messages). User state restored after both smoke runs; Regex 2 files
  byte-identical; the installed 1.0.30.0 app was relaunched and is running with the
  original settings (lens off, highlighted role).
- **Status:** **local 1.0.30 test candidate only — not pushed or published.** Public
  stable is still 1.0.29. `version.json` and its download links are already bumped to
  1.0.30 for the future release, so do not push this tree to `main` until the release is
  actually being cut. Ask the user to test; do not tag/publish 1.0.30 without confirmation.
- **Backups:** `.smoke/backup-before-rarity-layout-smoke-20261220-192113`;
  `.smoke/backup-before-rarity-layout-install-20261220-192830`. The installed app is
  running; the local 1.0.30 installer and its app-dir smoke captures are under ignored
  build/app paths.

## 1.0.29 — released 2026-12-20

- **Requested:** the user reported that Filter by Item Stats still returned 0 for a
  rare Mail Breaker ("Miracle Edge") and asked that added stat rows be individually
  changeable by clicking them and using a search field.
- **Investigation:** the clicked item had duplicate-text stat IDs for Critical Hit
  Chance (`explicit.stat_2375316951` actual; `explicit.stat_587431675` chosen by text);
  the fetched mod row already carried the exact hash. A direct GGG query with the five
  exact item stats returned 11 listings including the clicked listing.
- **Changed:** `mapSearchMods` preserves each mod's exact GGG stat hash and
  `statFiltersForMods` uses it before text/local fallback. Clicking a selected stat
  label now turns that row into an inline stat search field with the same grouped
  suggestions; choosing a replacement keeps min/max (and weight where applicable),
  while Escape/click-away cancels. `#stat-row-suggestions` is a fixed popup outside the
  scrolling stat pane. Version-coupled docs/tests bumped to 1.0.29.
- **Verified:** 607/607 tests; audit 129; validate:data 2/31; runtime source UI check
  (inline input opened, 40 suggestions, replacement preserved min/max, Escape restored
  focus, top field still added, exact hashes generated); direct GGG query 11 listings
  including target. Final source smoke `SMOKE_OK` (0 errors, 84 shots, Price 280/70 ms)
  and installed 1.0.29.0 smoke `SMOKE_OK` (0 errors, 84 shots, Price 266/73 ms, stderr
  300 bytes). Both smoke runs initially hit the timing-sensitive profile-switch check
  and passed on retry. Local installer `dist-158/Nyxih-1.0.29-setup.exe` 145,555,725
  bytes (blockmap 152,192); runtime files match source; Regex 2 files byte-identical;
  user state restored; installed 1.0.29.0 running. Smoke used a temporary lens-on,
  blue-theme, no-role baseline because of the user's saved settings.
- **Status:** **Released as 1.0.29** on 2026-12-20; the first-batch changes are included
  in the release record below.
- **Backups:** `.smoke/local-preview/backup-before-1.0.29-source-smoke-20261220-144832`;
  `.smoke/local-preview/backup-before-1.0.29-statedit-test-20261220-144034`;
  `.smoke/backup-1.0.29-install-20261220-145717`; `.smoke/backup-1.0.29-install-20261220-145250`.

### 1.0.29 follow-up batch (included in the release)

- **Requested:** after the first batch, the user asked for: better post-update/startup
  notice and a small calm ready popup when the game has focus; the ready toast centred
  with Fontin SmallCaps; Trade Search saved-search folders with root/folder views, Back,
  category moves and full width; hotkey conflict confirmation with the old action left
  **Not set**, plus standalone navigation keys; a persisted two-state Trade Search
  Layout button after the league selector; and price-check handling for all PoE2
  Exceptional bases (example: Exceptional Knight Armour).
- **Changed:** created folder storage/UI and a folder-scoped category view; added a
  persisted `trade.layout` mode and upward stat suggestions in stacked layout; added
  empty built-in hotkey persistence, conflict detection/reassignment, a native confirm
  dialog and standalone Home/End/PageUp/PageDown/Insert/Delete/arrow capture; changed
  update/restart feedback to marker-based startup splash, non-silent NSIS progress and a
  once-per-launch themed ready toast; handled generated Exceptional/Superior quality
  prefixes for PoE2 base lookup/query/icons without touching real currency names such
  as Exceptional Verisium.
- **Exceptional-base correction (after a local test):** the user reported that base
  mode still returned ordinary/magic Knight Armours (10,000+ buyable) and showed
  **Exact base only: Knight Armour**, and believed exceptional bases have two extra
  sockets. Knight Armour's base data has `max_quality: 20` and `socket_limit: 2`: the
  item's two sockets are the normal base sockets, and its 22% quality is the
  exceptional bonus. Exceptional adds quality over 20% or **one** extra augment socket.
  Fetched trade listings use `baseType: Knight Armour` while their displayed typeLine
  is `Exceptional Knight Armour`. Root cause: base mode had kept only type + ilvl, so
  the exceptional quality/socket and Normal rarity filters were missing. Price Check
  now records above-max quality or extra sockets from base data and automatically
  enables the matching filter in base mode, adds Normal rarity for exceptional Normal
  items, and labels the exact base `Exceptional Knight Armour`.
- **Ready-toast every start:** normal starts already armed the toast once the app was
  ready and the game had focus. Verified with no update marker in the final packaged
  profile: the toast appeared ~2.0 s after launch with title `Nyxih is ready` and the
  update subtitle hidden while Path of Exile 2 stayed foreground. Added re-arming when
  a running game exits, so restarting the game while Nyxih stays open shows it again;
  focus flaps alone do not re-arm it.
- **Verified:** 617/617 tests; audit 129; validate:data 2/31; release-notes checker okay.
  Source runtime UI checks covered folders, move/back/delete, full-width pane, layout
  persistence and upward suggestions. The corrected base-mode Price Check showed
  `Exact base only: Exceptional Knight Armour`, Quality 22 enabled, sockets 2 off, 24
  buyable, and **Exceptional Knight Armour** as the first listing (+23% quality);
  screenshot `.smoke/exceptional-base-mode-result.png`. Direct queries: Normal + quality
  21+ + ilvl 75+ = 24, no rarity = 78, Normal + sockets 3+ = 26. Visual checks captured
  the centred Fontin ready toast and packaged startup splash. Source smoke after the
  base-mode fix `SMOKE_OK` (0 errors, 84 shots, Price 205/48 ms; navigation and conflict
  hotkey checks true). Local installer `dist-161/Nyxih-1.0.29-setup.exe` 145,565,709
  bytes (blockmap 152,145); installed 1.0.29.0 smoke final retry `SMOKE_OK` (0 errors,
  84 shots, Price 221/49 ms; the first run hit the timing-sensitive Delirium Tablet
  check, retry passed). Normal-start toast check on the final build passed as above.
  Startup-splash/ready-toast screenshots: `.smoke/installed-startup-splash.png`,
  `.smoke/ready-toast-ready.png`, `.smoke/ready-toast-updated.png`. Packaged code files
  match source.
- **Status:** **Released as 1.0.29** on 2026-12-20. Both batches, the exceptional
  base-mode correction and the every-start ready-toast re-arm are included.
- **Release:** tag **`v1.0.29`**, release commit **`8c2ab88b`**, CI run
  **`50650632883`** succeeded; published 2026-12-20 16:34 UTC (17:34 CET):
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.29. CI assets verified:
  setup **145,578,400 bytes** (SHA-512
  `42k19rytXdDl0cvF4UQKsE9NAU7I4kDFItPi5XpK5GooxQ5YA0T4bFo3u62RieBD94spVS0OnJN6vidcVORfnw==`
  matching `latest.yml`); portable **129,919,095 bytes** (`MZ`); blockmap
  **152,089 bytes**; `latest.yml` **342 bytes**. Custom release notes published;
  setup, portable and README URLs returned HTTP 200.
- **Restore:** user AppData and Documents restored from
  `.smoke/backup-before-ready-toast-install-20261220-171909`; Regex 2 files
  byte-identical; installed 1.0.29.0 relaunched and running; no pending-update marker;
  renderer cache marker 1.0.29.
- **Backups:** `.smoke/backup-before-ready-toast-install-20261220-171909`;
  `.smoke/backup-before-ready-toast-test-20261220-171613`;
  `.smoke/backup-before-exceptional-install-20261220-170631`;
  `.smoke/backup-before-exceptional-ui-20261220-165353`;
  `.smoke/backup-before-exceptional-source-smoke-20261220-170153`;
  `.smoke/backup-1.0.29-final-install-20261220-162713`; the earlier 1.0.29 backups
  above.

## 1.0.28 — released 2026-12-20

- **Requested:** Saved Searches UI work (20% wider pane, icon-only category
  confirm/cancel for new and inline edits, a vertical-ellipsis menu with
  Update/Rename/Add Note/Delete, Update from current filters, drag/drop reorder
  and category moves); a GGG-style implicit default stat group; moving each
  listing's **Filter by Item Stats** button to the item-art column's bottom-left;
  and closing Trade Search after a successful **Travel to Hideout**. Follow-up
  after testing: Add Note should open a movable/resizable Note window with no
  title field, bound to the saved search and labelled Open Note once saved; Filter
  by Item Stats should find its source item, allow edits, and not send normal
  stats into an AND block. Second follow-up: a Parrying Dagger listing ("Foe
  Scalpel") still returned 0 after Filter by Item Stats, because its generated
  accuracy/attack-speed rows used global stats.
- **Changed:** saved-search pane widths now 262/266/240/216px; new icon-only
  category buttons; saved rows have run + overflow menu, notes persisted/displayed;
  `nyxih:trade-search:update` and `:arrange` IPC/preload/service methods; drag
  reorder/category moves; default first AND stat group renders without a head
  and with edit/remove in the Stat Filters header; extra groups keep labels;
  item-stat filter button in the art column with space reserved under it; travel
  success closes Trade Search after 500 ms and returns game focus.
  Follow-up: saved-search notes now open the existing floating Note window in
  search mode (title/name fields hidden), save through new
  `tradeSearchNoteOpen`/`tradeSearchNoteSave` IPC/preload paths directly into the
  saved search, and notify the Search window so inline preview/menu updates to
  Add Note/Open Note. Item-stat mapping accepts item class/game and prefers local
  trade twins where GGG exposes them; generated filters append to the default AND
  group, become active, and keep the stat panel open for editing.
  Second follow-up root cause/fix: PoE2 trade fetch items can omit both
  `itemClass` and `extended.text`; their class is only a single bracketed
  property tag (`[Dagger]`, `[Tower Shield]`). `buildPreview` now retains that
  tag as `preview.itemClass`, `statFiltersForMods` accepts preview-tag class
  fallbacks, and stat normalization ignores a leading `+` before a roll
  placeholder (`+# to Accuracy Rating`). Weapon/armour tag sets gained singular
  and generic forms (e.g. `Tower Shield`, `sword`, `mace`). The Parrying Dagger
  now generates local `explicit.stat_691932474` Accuracy and local Attack Speed
  instead of global stats.
- **Verified:** 604/604 tests; overlay input audit 129; validate:data 2 valid / 31
  warnings; release-notes checker ok. A regression test feeds a real PoE2
  fetch-shaped dagger (bracketed `[Dagger]` class, no `itemClass`/clipboard
  text, `+# to Accuracy Rating`) through `mapFetchedListings` and
  `statFiltersForMods`; it asserts local Accuracy and Attack Speed. A direct GGG
  trade2 query with all five generated stat ids in `Conquerors of Wraeclast`
  returned 169 listings. Source runtime UI check on the earlier follow-up
  verified local Accuracy `explicit.stat_691932474`, one default AND group with no
  head, header pencil, editable MIN/MAX, normal stat added from the search field
  into the same default group, Add Note opening the floating window with title/name
  display `none`, Save persisting the note, menu becoming Open Note, and reopening
  restoring the saved text. Local installer `dist-157/Nyxih-1.0.28-setup.exe`
  145,554,107 bytes (blockmap 152,183). Installed 1.0.28.0 smoke `SMOKE_OK`, 0
  renderer errors, 84 shots, Price 246/74 ms, stderr 300 bytes (four harmless
  registry probes). Packaged changed files match source; Regex 2 files
  byte-identical to pre-smoke backup; user state restored; installed 1.0.28.0
  running. Final source smoke on the release tree: `SMOKE_OK`, 0 renderer errors,
  84 shots, Price 261/62 ms. The user's saved settings have the lens off and a
  custom matte role, which smoke does not accept; the pass used a temporary
  lens-on, blue-theme, no-role, 420x780 baseline and then restored the user's
  settings. Final tests: 604/604; audit 129; validate:data 2/31.
- **Status:** **published 1.0.28** on 2026-12-20 12:55 UTC. Tag **`v1.0.28`**,
  release commit **`e4612376`**, CI run **`50627413746`** succeeded. CI assets
  verified (setup 145,566,709 bytes and SHA-512 matches `latest.yml`; portable
  129,913,817 bytes MZ; blockmap 152,116; `latest.yml` 342); custom player notes
  published; setup/portable/README URLs 200. The user confirmed the Filter by
  Item Stats fix and asked to publish. No open 1.0.28 blockers.
- **Backups:** `.smoke/backup-1.0.28-itemclass-20261220-054420` (pre-itemclass
  install; Cookies were missed by a hot copy and repaired from the final2 backup);
  `.smoke/local-preview/backup-before-release-1.0.28-source-smoke-20261220-134649`
  (pre-final source smoke, full state restored);
  `.smoke/backup-1.0.28-final2-20261220-052400` (pre-final2-smoke);
  `.smoke/backup-followup-1.0.28-20261220-052039` (pre-follow-up source runtime
  test); older `.smoke/backup-1.0.28-frozen-20261220-044958` and
  `.smoke/backup-ui-test-1.0.28-20261220-045735` retained.

## 1.0.27 — released 2026-12-20

- **Reported:** scrolling lists and dragging Nyxih windows felt like 15fps.
  Screenshot showed an opaque Trade Search window; GPU composition is active.
- **Changes here:** Windows `CalculateNativeWinOcclusion` opt-out (merged into
  any existing `--disable-features`; `--compat` still adds DirectComposition);
  `applyNativeGameOwnership` clears topmost only when a window is topmost;
  global mouse-move early-out when no drag/one-DOM host is active; Price Check
  and Helper bounds persist after the drag settles via `rememberPosition`.
  Trade Search title bar: `.search-fields` is drag again and only
  `.live-search`, its two `.nyxih-select` dropdown wrappers/menus and the
  window buttons are no-drag; the empty stretch and gaps now drag. Other title
  bars unchanged except Market Info, where `.market-head-fields` is drag and
  only its buttons plus the close button are no-drag.
- **Trap Rearm filter:** PoE2 trap bases print `Trap Rearm time is 4 seconds`
  while GGG's implicit template is singular; `resolveMod` aliases that line so
  it no longer lands in "read but not filterable". The Lead Trap shows both
  trap implicits as normal filter rows.
- **Deliberately unchanged:** focus, click-through, ownership targets,
  game-owned panels, transparent lens, GPU composition, hotkeys, DWM
  transition flags, animations and all 1.0.26 filter/style behavior.
- **Verified:** 597/597 tests; audit 129; validate:data 2/31; notes checker.
  Final source smoke `SMOKE_OK`, 0 errors, 84 shots, Price 272/82 ms; occlusion
  flag present in GPU/utility/renderer args. Final installed smoke on
  1.0.27.0 `SMOKE_OK`, 0 errors, 84 shots, Price 246/61 ms, stderr 300 bytes
  (four harmless registry probes); the first pass hit the known lens
  focus-poll flake once. Packaged main/window/stats/CSS/overlay bundle match
  source; Regex 2 files byte-identical; state restored; final 1.0.27.0
  running. The first custom dropdown drag pass missed the `.nyxih-select`
  wrappers and broke the dropdowns; wrappers/menus are now no-drag.
- **User feedback:** the initial smoothness change was barely noticeable; the
  title-bar drag passes were requested next and the user confirmed the
  Trade Search dropdown fix and Market Info drag. A Lead Trap item exposed
  `Trap Rearm time is 4 seconds` under "read but not filterable"; fixed.
- **Follow-up frame-pacing investigation (dropped by user):** actual app reports
  GPU compositing enabled. Both the Nyxih Search window and a plain Electron
  window measured ~100 fps (p50 10 ms) while PoE2 was running, and ~125–144 fps
  when PoE2 was minimised. PoE2 `poe2_production_Config.ini` currently has
  `framerate_limit=100` (enabled), `background_framerate_limit=30` (enabled),
  `borderless_windowed_fullscreen=true`, `vsync=Adaptive`. Native frame,
  `disable-direct-composition`, `disable-features=DirectComposition` and
  frame-rate-limit/vsync variants did not improve it (several made it worse).
  Software rendering felt the same and caused white flicker, so it was
  reverted. Stopping the global input hook also changed nothing. A synthetic
  scroll in the real Search window measured about 109 fps (p95 9.8 ms), so list
  rendering is not the 15 fps bottleneck. The user asked to drop this
  investigation; 1.0.27 ships the drag, Trap Rearm and runtime-guard changes.
- **Restore / release:** tag `restore-1.0.26` at the 1.0.26 record commit
  (`8ce1ccc5`); installer copy `.smoke/restore/1.0.26/Nyxih-1.0.26-setup.exe`;
  source rollback `git checkout restore-1.0.26`. Release **v1.0.27**, release
  commit **`a304907b`**, CI **`50574781225`**, published at
  https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.27. CI setup
  145,559,705 bytes (SHA-512 matches latest.yml); portable 129,907,295 bytes;
  blockmap 152,075; latest.yml 342. Player-facing notes published.

## 1.0.26 — released 2026-12-20

- **Reported:** Ancestral Tiara price checks auto-ticked local increased
  Armour/Evasion/Energy Shield affixes and a defence rune even though the
  Energy Shield property already covered them. Desecrated +37 life was searched
  as a desecrated-family stat instead of ordinary life. Desecrated rows were
  still too strongly green.
- **Armour defaults:** local flat/increased defence groups are excluded from
  fresh defaults when the item has the corresponding Armour/Evasion/Energy
  Shield/Ward/Block property row (`defaultStatExcluded`/`isLocalDefenceGroup`).
  They remain visible and manually selectable. Global increased-defence rolls
  on items without a defence property (jewellery) stay default-eligible.
- **Life:** PoE2 source-specific single life rolls (desecrated, crafted,
  fractured, implicit) now group as `pseudo.pseudo_total_life`; a single
  ordinary explicit life stays plain; multiple life rolls still aggregate. Live
  check confirms pseudo total life matches desecrated-only life listings; the
  reported helmet's filters broaden from the desecrated-only 23 to 141 buyable
  Ancestral Tiaras.
- **Styling:** desecrated filter rows and listing mod rows now use explicit-blue
  mod text with a 20%/18% edge fade; the tier badge remains green. Trade Search
  stat labels keep their green desecrated family labels. Docs:
  `docs/armour-defaults.md`.
- **Verification:** 596/596 tests; audit 126; validate:data 2/31; notes checker.
  Source smoke clean `SMOKE_OK` (0 errors, Price 243/59 ms, 84 shots); installed
  1.0.26 smoke `SMOKE_OK` (0 errors, Price 291/71 ms, stderr 402 bytes). Preview
  shows only Energy Shield, pseudo life, Chaos Resistance and pseudo elemental
  resistance enabled for the reported helmet. Packaged files match source;
  Regex 2 files byte-identical; installed 1.0.26 running.
- **Release:** tag `v1.0.26`, commit `0d5ae161`, CI `50557182822` success,
  published 2026-12-20 00:08 UTC. CI assets: setup 145,558,994 bytes / SHA-512
  `DYzKb+aOCLJeaJ8untPkASwSUVIu8RiybYXMY5GGHJ12lKP23amJneS+gtFcv5p9h7tXsu3zvp0F/CVnIvL0ow==`
  (matches latest.yml); portable 129,907,489 (`MZ`); blockmap 152,108;
  latest.yml 342. Notes/URLs 200.

## 1.0.25 — released 2026-12-19

- **Reported (critical):** a friend signed in to Nyxih through Steam and was left
  with a Steam/provider window that appeared stuck over Steam; Steam could not
  be closed, including from its tray Exit, requiring a PC restart and Steam
  re-login.
- **Cause:** GGG login and provider popups ran in Nyxih's sandboxed Electron
  window. Provider popups were created always-on-top at screen-saver level,
  hidden from the taskbar and parent-owned by the login window; the main login
  window was screen-saver-topmost too. Popup pages had no Nyxih banner/Close
  affordance, and protocol guards covered main-frame navigations only, so a
  provider iframe could attempt a custom-scheme handoff. Nyxih does not call,
  read, launch or modify the Steam client or its credentials; the provider page
  is just GGG's web sign-in.
- **Fix:** auth windows are ordinary taskbar windows (no alwaysOnTop,
  skipTaskbar, parent or screen-saver), popups get a Nyxih title and the
  sign-in banner with a Close button, and `window.close()` is verified to close
  them. Custom schemes are blocked in all frames during sign-in (HTTPS/HTTP,
  about/data/blob roots allowed). Provider popups remain tracked and close on
  success/logout/parent close. Tests cover the options and guards.
- **Verification:** 594/594 tests; audit 126; validate:data 2/31; notes checker.
  Source smoke and installed 1.0.25 smoke each hit the known lens focus-poll
  flake on the first run; clean retries both **`SMOKE_OK`**, 0 renderer errors,
  84 shots (source Price 251/59 ms; installed Price 238/65 ms, stderr 402 bytes).
  Installed `main.js` matches source; Regex 2 files byte-identical; installed
  1.0.25 relaunched. First-run smoke flake is a pre-existing lens focus-poll
  timing issue, unrelated to login; do not ignore a repeated SMOKE_FAIL.
- **Unverified:** the friend's own Steam client behavior after this update.
  Ask him to retry Steam sign-in and report if the authentic Steam client still
  hangs; collect `%APPDATA%\Nyxih\hotkey-debug.log` if it does.
- **Release:** tag `v1.0.25`, commit `54501e86`, CI `50551329852` success,
  published 2026-12-19 23:07 UTC. CI assets: setup 145,558,588 bytes / SHA-512
  `WcbXc8RexofNrL3aNwGnWCjPTZDe4NQXqAj0J8weiEEAINogbQHqcmfc++JFBv5tqxwlFGzpQ6Fgume904DThw==`
  (matches latest.yml); portable 129,904,838 (`MZ`); blockmap 152,211;
  latest.yml 342. Notes/URLs 200.

## 1.0.24 — released 2026-12-19

- **Reported:** the Dusk Horn Warmonger Bow showed 584.55 / 449.55 / 135
  (Total / Physical / Elemental) while GGG showed 481.95 / 346.95 / 135; crafted
  and desecrated mods searched as plain explicit mods; weapon defaults ticked
  too many affixes instead of the basic stats the user wanted.
- **DPS fix:** removed the second local physical-damage application. GGG's
  trade2 values use 20% quality for modifiable items (`propAt20Quality`, checked
  against Exiled Exchange 2's `calc-q20.ts`/`item-property.ts`). The parser keeps
  the current-quality average; `applyPoe2TradeQualityDps` reconstructs Q20
  physical from the base roll + local physical mods for rare/magic, with a
  quality-ratio fallback. Dusk Horn now reports 481.95 / 346.95 / 135; a
  quality-20 Hate Siege validated 168.6 / 35.4 / 204. Only Exiled's formula was
  used, not its checkbox defaults.
- **Source families:** `normalSearchMod` keeps crafted/desecrated/fractured/
  sanctified/essence families for PoE2; `listingQueryFilters` does too. This
  fixes the companion attack speed and crafted crit search IDs.
- **Weapon defaults:** `src/main/trade/weapon-types.js` classifies per-game
  weapon families from the active game's base tags, with separate PoE1/PoE2
  class fallbacks. PoE2 caster: Wands/Sceptres/Staves plus Foci off-hand;
  non-caster includes Bows, Crossbows, Claws, Daggers, Flails, Maces, Axes,
  Swords, Quarterstaves, Spears, Traps, Talismans, plus Quivers off-hand. PoE1
  caster: Wand/Sceptre/caster Staff; attack staves use `warstaff`/`attack_staff`
  tags. Non-unique attack weapons default to all five basic weapon rows, plus
  `+levels` and extra projectile/arrow. Quivers get added damage/attack speed/
  crit/increased damage. Caster weapons/Foci get Spell Damage, added spell
  damage, Cast Speed, spell crit, levels and extra projectiles, with attack rows
  off. Other mods stay unchecked. Uniques keep full unique-mod defaults.
  Policy doc: `docs/weapon-defaults.md`.
- **Verification:** 593/593 tests; audit 126; validate:data 2 valid / 31 warnings;
  notes checker. Source smoke `SMOKE_OK` (0 errors, Price 257/63 ms, 84 shots).
  Installed 1.0.24 smoke `SMOKE_OK` (0 errors, Price 281/80 ms, stderr 402 bytes:
  get-state notice + four registry probes); packaged changed files match source;
  Regex 2 files byte-identical; installed app relaunched. Real search finds the
  Dusk Horn; with new defaults it returns 17 listings with only the five basic
  rows + `+3 to Level of all Projectile Skills` enabled.
- **Release:** tag `v1.0.24`, commit `a2f9e90b`, CI `50548228942` success,
  published 2026-12-19 22:35 UTC. CI assets: setup 145,558,195 bytes / SHA-512
  `jSpvntaHDl0no95Bw/sZg3HEwzpH8RyJ/UAFIhNP+pU80uNBYZlS64Z2zpvz3q3LpnJpqjnqpIBIegEX/vPqcw==`
  (matches latest.yml); portable 129,906,644 (`MZ`); blockmap 152,267;
  latest.yml 342. Notes published; URLs 200.

## 1.0.23 — released 2026-12-19

- **Reported:** a Warmonger Bow rune line, "Bow Attacks fire an additional
  Arrow", appeared as READ BUT NOT FILTERABLE.
- **Cause:** game prints the fixed line in singular/worded form with no number;
  GGG's trade stat is `Bow Attacks fire # additional Arrows` (`rune.stat_3885405204`).
  The old resolver had no numeric anchor and no exact text match.
- **Fix:** `resolveMod` special-case sets value 1 and resolves through the rune
  type preference. Regression test added. Preview of the reported item now has
  no unmatched mods and includes the arrow filter.
- **Verification:** 581/581 tests; audit 126; validate 2/31; notes checker.
  Source smoke `SMOKE_OK` 35/78; installed dist-150 `SMOKE_OK` 316/76, 0 errors,
  stderr 300. Regex 2 files byte-identical.
- **Release:** tag `v1.0.23`, commit `9f67e30a`, CI `50542626785` success,
  published 2026-12-19 21:39 UTC. CI assets: setup 145,555,902 bytes / SHA-512
  `Q1DrKrA2LBw9dNvsJ5Mpqbx1+djUnLk1rikk+Uwt4savGY0QnJIi6Qjq/fhE6fCgiBDEVJJYkSsg6kOZF4Oi+w==`;
  portable 129,902,294 (`MZ`); blockmap 152,107; latest.yml 342. 1.0.23 is
  latest published.

## 1.0.22 — released 2026-12-19

- **Request:** "yes we want all locally" after the 1.0.21 unique-coverage audit.
- **Fetched:** 17 of the 21 missing PoE 2 names got identified GGG listing layouts
  (using the shared limiter; repeated search/fetch windows caused multi-minute
  waits). The four no-listing names — Demigod's Virtue (race reward), Forgotten
  By Time, The Dancing Dervish and The Remembered Tales (drop-disabled) — were
  filled from public game data / trade stats / poe2wiki.
- **Added:** `data/poe2/unique-layouts-seed.json` (17 layouts) and
  `data/poe2/unique-layouts-manual.json` (4 manual overrides); loader checks
  cache → seed → manual → local DB → fallback. Live GGG layout fallback is now
  gated off for any name in the bundled unique list. `npm run
  data:poe2:unique-seed` refreshes the seed; the manual file is preserved.
- **Result:** all 21 non-runtime names without SQLite mods have bundled local
  layouts. Seven runtime-only variable uniques remain item-driven and never use
  the live fallback; Tabula Rasa has no mods. No current unique name reaches the
  live unique-layout path.
- **Verification:** 580/580 tests; audit 126; validate:data 2/31; notes checker.
  Source smoke `SMOKE_OK` 251/78. Installed dist-149 first smoke hit the existing
  lens focus-poll flake; clean rerun `SMOKE_OK` 254/67, 0 errors, stderr 300.
  Regex 2 files byte-identical.
- **Release:** tag `v1.0.22`, commit `c5405a5b`, CI `50539871596` success,
  published 2026-12-19 21:12 UTC. CI assets: setup 145,555,582 bytes / SHA-512
  `qRbKCJqpzoAdQofRgsTxboIswSVSGraZg3wZZ7xJ/oQY/vZzFa01hOFeh39lN4YapWk3Wg9rcXsaRMnrKocygQ==`;
  portable 129,903,652 (`MZ`); blockmap 152,219; latest.yml 342. 1.0.22 is
  latest published.

## 1.0.21 — released 2026-12-19

- **Request:** audit unique/rare-item database coverage for both games with GGG
  rate limits in mind.
- **Audit:** PoE1 1,326 rows / 1,319 names / 2,743 variants / 18,761 mods / 8,539
  signatures, only Tabula Rasa has no mods; local matrix classification, no live
  unique-layout search. PoE2 830 rows / 528 names / 582 variants / 4,218 mods /
  2,803 signatures, 499 names with local mods and 29 without; 295 base rows can
  reuse same-name mods; 7 names are intentionally runtime-only. PoE2 game data
  has 6 unreleased/untraded names not in DB.
- **Changed:** `uniqueDetailsByName`; PoE2 local fallback now reuses the
  best-populated same-name row for base/runemastered variants, validation by at
  least one mod template; runtime-only names stay excluded; six-hour negative
  cache for failed GGG layout lookups; tests and `docs/UNIQUE-DATA.md`.
- **Rate limits:** PoE1 never performs unique-layout searches; advanced PoE2
  copies skip; local data handles base variants; only plain/OCR copies of the
  21 non-local, non-runtime names can reach GGG, and misses are cached 6h.
- **Verification:** 578/578 tests; audit 126; validate:data 2/31; notes checker.
  Empty-cache instrumented checks made 0 `getUniqueLayout` calls for advanced
  and plain Surefooted Sigil and Alpha's Howl (including Runemastered base).
  Source smoke `SMOKE_OK` (209/55 ms); installed dist-148 smoke `SMOKE_OK`
  (306/112 ms, 0 errors, stderr 300 bytes). Regex 2 files byte-identical.
- **Local build:** `dist-148/Nyxih-1.0.21-setup.exe` (145,537,259 bytes; SHA-256
  `BD7C4C0D7A79AC3148BFA31E5E6933AC70CCC76174663DF0061A56A023D05C33`).
- **Release:** tag `v1.0.21`, commit `8834a53b`, CI `50533953463` success,
  published 2026-12-19 20:14 UTC. CI assets: setup 145,549,861 bytes / SHA-512
  `LtfIeOLmsgOopoH09w7rKz//z1xkHhV9GwhzFVzy34rlRPqYQvpM+GXeuAZFVWwdiRNQOGMi+Yd9TREpzVULRQ==`;
  portable 129,898,315 (`MZ`); blockmap 152,190; latest.yml 342. 1.0.21 is
  latest published.

## 1.0.20 — released 2026-12-19

- **Symptom:** first Price Check of Surefooted Sigil sat on "Reading stats and
  fetching prices..." for ~4s; user expects uniques to use built-in data.
- **Audit:** price-debug showed `parsed` 19:29:09.719 → `stats` 19:29:13.927
  (4.2s unique-layout search+fetch); the second check reached stats in 50ms.
  Alt+Q clipboard was 594 chars and carried advanced headers/ranges. The SQLite
  unique matrix already had 504 uniques' modifier domains/ranges but was unused
  for layouts.
- **Changed:** parser records `advanced`; `hasReliableAdvancedMods` skips the
  remote layout for fully headed copies; `layoutFromMatrix` builds a local
  layout from bundled unique rows (used for plain/OCR copies when at least one
  mod matches); GGG layout fetch is now only a fallback.
- **Verification:** 575/575 tests; audit 126; validate:data 2/31; notes checker.
  Instrumented empty-cache audit: 0 `getUniqueLayout` calls for both advanced
  and plain Surefooted copies. Source smoke `SMOKE_OK` (254/80 ms); installed
  dist-147 smoke `SMOKE_OK` (297/76 ms, 0 errors, stderr 300 bytes). Regex 2
  files restored byte-identical.
- **Local build:** `dist-147/Nyxih-1.0.20-setup.exe` (145,536,871 bytes; SHA-256
  `16C21DABD27FA54A3225795F2349186E5A0243ADE04412A16F9181B102548B33`).
- **Release:** tag `v1.0.20`, commit `4ab27926`, CI `50531536576` success,
  published 2026-12-19 19:49 UTC. CI assets: setup 145,549,488 bytes / SHA-512
  `tXMB5WSB/wyc4AqYgMBADga7GZYb/0/N5rUkKL5b8bI2xHHdw2U5RY3TZvg5HrbGUfXxBN1Z5wFNujgOcKaXlA==`;
  portable 129,895,876 (`MZ`); blockmap 152,210; latest.yml 342. 1.0.20 is
  latest published.

## 1.0.19 — released 2026-12-19

- **Symptom:** max level 42 + max 1 chaos + Physical DPS sort sometimes reordered
  and sometimes did not.
- **Audit:** GGG's server `pdps` sort is valid and preserved filters in direct
  `/api/trade2` tests. The app had two client-side gaps: new searches always
  sent the default price sort while only local-sorting the returned page, and
  sort clicks during an in-flight search/import/sort were silently dropped.
- **Changed:** `runSearch` now sends the active server sort via
  `serverSortPayload`; sort clicks wait for active operations and are coalesced
  by `sortRequestSeq`; stale sort responses are ignored; local-only sort clicks
  invalidate queued sorts. Added tests for the sort payload, filter preservation
  (`req_filters.lvl`/`trade_filters.price`) and queue guard.
- **Verification:** 572/572 tests; audit 126; validate:data 2/31; notes checker
  ok. Source smoke `SMOKE_OK` (84 captures, 0 renderer errors, Price 240/51 ms);
  installed dist-146 smoke: exit 0, `SMOKE_OK`, 0 renderer errors, Price
  282/61 ms; stderr 300 bytes. Top-level Regex 2 files restored byte-identical.
  The smoke readiness loop now allows 30s for official filter metadata after
  one flaky cold-init failure.
- **Local build:** `dist-146/Nyxih-1.0.19-setup.exe` (145,535,803 bytes;
  SHA-256 `FF1DA293A8F0F157ECD1C6368E6D4EAA6B0D002F175F95F8E9AEBA46978C3960`).
- **Next:** none. 1.0.19 is latest published.

## 1.0.18 — released 2026-12-19

- **Requested:** the wiki item-details panels showed How to use, Where to find it,
  Mechanics and a long wiki disclaimer; the user wants only What it is and
  Effect.
- **Changed:** family/main detail panels now show only What it is + Effect.
  Help/drop/mechanics/drop-level text and the long source note are gone from
  the panels and hover tooltip; the compact wiki source link remains for
  CC BY-NC-SA attribution. The "Item details" hint now reads "what it is ·
  effect". Smoke, item-info tests, audit and `docs/BULK-ITEM-INFO.md` updated.
- **Verification:** 571/571 tests; audit 126; validate:data 2/31; notes checker
  ok. Source smoke `SMOKE_OK` (84 captures, 0 renderer errors, Price 240/51 ms);
  installed smoke dist-145: exit 0, `SMOKE_OK`, 0 renderer errors, Price
  232/56 ms; stderr 300 bytes with the four benign registry probes. Top-level
  Regex 2 files restored byte-identical.
- **Smoke note:** run installed smoke with no other Nyxih instance alive (kill
  it first). A running instance produced hotkey conflicts and a focus-related
  PoE1 search-hint failure; the clean run passed. `src/main/main.js` smoke now
  focuses the search window before the search-hint check.
- **Local build:** `dist-145/Nyxih-1.0.18-setup.exe` (145,534,956 bytes;
  SHA-256 `3161B215A3BBFC6B0E9519137BAA39BB798E527A0188BDC9E7CAE7D97655504A`).
- **Next:** none. 1.0.18 is latest published.

## 1.0.17 — released 2026-12-19

- **Requested:** pressing Search in Price Check briefly flashed a bare item-only
  card and jumped the popup height before the full filters/listings returned.
- **Changed:** `onPriceParsed` now ignores the item-only intermediate when a
  complete result is already on screen (`ctx.trade?.ok && !ctx.trade.itemOnly`);
  Search/widen re-runs keep the full view until the refreshed preview/result.
  First opens and new clipboard items still use the item-only fast preview.
- **Verification:** 571/571 tests; audit 126; validate:data 2/31; notes checker
  ok. Source smoke `SMOKE_OK` (84 captures, 0 renderer errors, Price 217/51 ms);
  installed smoke dist-144: exit 0, `SMOKE_OK`, 0 renderer errors, Price
  208/48 ms; stderr 300 bytes with the four benign registry probes. Top-level
  Regex 2 files restored byte-identical. Source and installed smoke each needed
  one retry after the intermittent PoE1 search-hint check.
- **Local build:** `dist-144/Nyxih-1.0.17-setup.exe` (145,534,916 bytes;
  SHA-256 `649E80F4A2E693E11722A5E8A341D235DD2B6C3A646E3F7D7D1B445D6F0FAF8F`).
- **Next:** none. 1.0.17 is latest published.

## 1.0.16 — released 2026-12-19

- **Requested:** a `1 Divine Orb` listing appeared before `3–5 Chaos Orb` listings
  even though 1 Divine ≈ 19–20 Chaos. The chaos-value order had cached
  `divine: 1` from the GGG live-exchange fallback.
- **Changed:** listing conversion now prefers poe.ninja's Currency overview
  (current example 1 Divine = 19.33 Chaos, 1 Exalted = 0.07 Chaos); GGG's
  live bulk exchange remains the fallback for currencies ninja lacks. The old
  unversioned chaos-rate cache is ignored (`version: 2`). Added pure rate
  derivation and cache-only reading; regression test covers 3–5 Chaos before
  1 Divine.
- **Verification:** 571/571 tests; audit 126; validate:data 2/31; notes checker
  ok. Source smoke `SMOKE_OK` (84 captures, 0 renderer errors, Price 213/43 ms);
  installed smoke dist-143: exit 0, `SMOKE_OK`, 0 renderer errors, Price
  205/51 ms; stderr 300 bytes with the four benign registry probes. Top-level
  Regex 2 files restored byte-identical. Both smoke runs needed one retry after
  the intermittent search-hint check.
- **Local build:** `dist-143/Nyxih-1.0.16-setup.exe` (145,534,790 bytes;
  SHA-256 `4BBFA8C58C10A1EBCDDC92A276B1253D2C16FA1439CFA50F616F54C734C394F7`).
- **Next:** none. 1.0.16 is latest published.

## 1.0.15 — released 2026-12-19

- **Requested:** a Ritual Tablet "of Prayers" suffix (`3(1-3) additional times`)
  appeared under **Read but not filterable** even though GGG has the stat. The
  trade wording is "an additional time" (no roll placeholder).
- **Changed:** `stats.signVariants` maps numeric `additional time(s)` wording to
  the trade-site "an additional time" form. `client.js` marks trade stats with
  no `#` as presence filters and sends no numeric value for them.
- **Verification:** 569/569 tests; overlay input audit 126; validate:data 2/31;
  notes checker ok. End-to-end Ritual Tablet preview has no unmatched lines and
  sends `explicit.stat_120737942` as a presence filter. Source smoke
  `SMOKE_OK` (84 captures, 0 renderer errors, Price 259/74 ms, normalized test
  profile); installed smoke on dist-142: exit 0, `SMOKE_OK`, 0 renderer errors,
  Price 347/61 ms. User state restored; top-level Regex 2 files byte-identical.
- **Local build:** `dist-142/Nyxih-1.0.15-setup.exe` (145,533,829 bytes;
  SHA-256 `9312B48A66C484E5157F86B35AE886BD6F2A83A66B9AF7602A150B9A2F7166F2`).
- **Next:** none. 1.0.15 is latest published.

## 1.0.14 — released 2026-12-19

- **Requested:** after the normal-weight change, P/S tier markers still looked
  larger and higher than the stat text after them. Make them the same size and
  style and align them with that text.
- **Changed:** `.stat-tier-badge` final rule now uses `font-family: var(--font)`,
  13px, line-height 1.4 and weight 400. Tier labels, colors and P13 numbering
  are unchanged.
- **Verification:** 568/568 tests; overlay input audit 126; validate:data 2/31;
  notes checker ok. Source smoke `SMOKE_OK` (84 captures, 0 renderer errors,
  Price 231/51 ms, normalized test profile). Installed smoke on dist-141
  (1.0.14.0): exit 0, `SMOKE_OK`, 0 renderer errors, Price 265/67 ms; stderr has
  four benign registry-key probes. User state restored; top-level Regex 2 files
  byte-identical. The inspected `nyxih-price.png` capture shows the tier labels
  matching the following text.
- **Local build:** `dist-141/Nyxih-1.0.14-setup.exe` (145,533,496 bytes;
  SHA-256 `B4EF0C124EB6DD336B53E59452DC6F5E9195C3A7156F495235BC9EBBD6AB65E6`).
- **Next:** none. 1.0.14 is latest published.

## 1.0.13 — released 2026-12-19

- **Requested:** prefix/suffix tier markers (`P13`, `S9`) felt thick/bold.
  The user confirmed P13 is the correct tier; only the weight should change.
- **Changed:** `.stat-tier-badge` final rule uses `font-weight: 400` instead of
  `700`. Tier mapping, colors and labels are unchanged.
- **Verification:** 568/568 tests; overlay input audit 126; validate:data 2/31;
  notes checker ok. Source smoke `SMOKE_OK`, 84 captures, 0 renderer errors,
  Price 231/52 ms (normalized test profile; state restored). Installed smoke
  on `dist-140` (1.0.13.0): exit 0, `SMOKE_OK`, 0 renderer errors, Price
  271/63 ms; stderr has four benign registry-key probes. Top-level
  `Documents\Nyxih\Regex` (2 files) restored byte-identical.
- **Local build:** `dist-140/Nyxih-1.0.13-setup.exe` (145,533,395 bytes;
  SHA-256 `D24276C63E2FE94847B789D4E7A9341A8A6BA0594DC6D94CA1927571416CEA49`).
- **Next:** release **1.0.14** for normal-font, baseline-aligned P/S tier
  markers. 1.0.13 remains latest published until then.

## 1.0.12 — released 2026-12-19

- **Requested:** sign-in wait banner; Fontin SmallCaps for currencies and Fontin
  Regular elsewhere; raise the smallest labels (Regex Builder felt too small);
  Enter-to-search and trade buttons above the Listings count; fix the
  `Unknown short key` mod-sort error; add Filter by Item Stats; investigate
  18 Nyxih/Electron processes and 1.3 GB RAM.
- **Trade Search:** toolbar (Live/Search/Clear/Hide filters/Save/Open on site)
  moved above Listings; Enter submits from fields/suggestions/select choices;
  mod clicks sort locally (server stat-ID sort removed); each result has a
  GGG-style Filter by Item Stats button that maps all item mods into a new AND
  group (presence filters) and runs the search. Unit/source tests cover the
  mapping.
- **Typography:** Fontin faces moved from `search-ggg.css` to `tokens.css` so
  all windows can load them, but `--font`/`--font-display` were reverted to the
  original Segoe UI fonts (the user's "Fontin Regular everywhere?" was a
  question, not a request). `--font-currency` is Fontin SmallCaps and is used
  by compact Price Check labels, GGG-card currencies, Services price notes,
  Live Search prices, Market pairs, legacy result currency, currency values and
  bulk currency names. Compact Price Check numbers use Fontin Regular at 14px
  and the SmallCaps currency label at 13px on the same baseline; price labels are written in full
  (`Orb of Transmutation`, `Orb of Augmentation`, etc.) in compact rows and
  GGG buyout lines. The Price Check listing-header
  `LISTINGS` and `CORRUPTED` metadata labels are 12px. Every CSS/HTML font
  declaration of 12/12.5px was raised to 13px (568 CSS + 14 HTML occurrences);
  tests enforce the 13px floor except those two listing labels. The Price Check
  header eyebrow and item titles are 17px; the header uses `--title` instead of
  13px brass. Corrupted rows use a red `C` before the item level, with the
  ilvl/age tail tightened. The optional full-item-name expansion was skipped at the user's
  request because the clipboard only carries `Greentusk`.
- **Memory:** hidden secondary windows now release their renderer after 5 min
  (fast panels) or 20 min (form/state panels); stale hidden pathofexile sign-in
  windows after 2 min when no login is active. Core windows, incoming-request,
  active login and live-search windows are protected; show/hide events reset
  the idle clock. The screenshot's 18-process group included visible smoke/probe
  processes; a fresh normal launch of this build measured 9 Nyxih processes
  (~956 MB working set, ~469 MB private) with Price Check hidden.
- **Tray menu:** removed the redundant `Open Nyxih` item; left-click and
  double-click on the tray icon still open Companion, and Services, Discord,
  Ko-fi and Exit remain in the menu.
- **Verification:** 568/568 tests; overlay input audit 126; validate:data 2/31;
  notes checker ok. Source smoke passed (`SMOKE_OK`, 84 captures, 0 renderer
  errors, Price 227/57 ms) with a normalized test profile (`showLens: true`,
  empty `themeRoles`, Companion 420×780); installed smoke passed on dist-139
  (`exit 0`, `SMOKE_OK`, 0 renderer errors, Price 278/69 ms, stderr has four
  benign registry-key probes). User state is restored; top-level Regex 2 files
  are byte-identical.
  `dist-139/Nyxih-1.0.12-setup.exe` (145,533,274 bytes;
  SHA-256 `B110CB726A0280050ACA184FDE63E418BDD1B03A2AD8E05784FDA15E8AB63300`)
  installed as 1.0.12.0. Computed-style probe confirms Segoe UI for the app,
  17px `--title` Price Check heading, 17px item title, 12px `LISTINGS` and
  red-C marker, 14px Fontin amount + 13px Fontin SmallCaps currency with full
  names, a shared baseline and a 56px/84px ilvl/age tail. A prior live Services-menu capture
  confirmed Fontin rendering in the shipped CSS.
- **Next:** release **1.0.13** for the normal-weight prefix/suffix tier
  badges. 1.0.12 remains the latest published release until then.

## 1.0.11 — released 2026-12-19

- **PoE 2 login stuck fix:** fresh login reached the signed-in
  `pathofexile2.com` home page while Companion stayed on "Waiting for GGG
  login...". The same Electron session had `POESESSID` for both hosts, so
  session isolation was not the cause. `ggg-session` was falling back to a
  hidden `/my-account/overview` reader because `common.characters-pcache` was
  empty; that route now redirects into `/oauth/authorize` + Cloudflare and
  loses the token.
- **Interim test finding:** a DPoP-only build (dist-126) made login complete,
  but the account view then showed `poe2-characters-403` and no characters.
  The site returned 403 (`error.code: 6`) for a freshly issued DPoP token;
  loading the account overview in a visible window works and writes
  `common.characters-pcache`, while the hidden reader gets Cloudflare-challenged.
- **Fix:** after the OAuth callback, `loadPoe2OverviewForLogin` in `main.js`
  waits for the site token then loads the user-provided
  `/my-account/characters` page in the visible login window (overview fallback).
  The final PoE 2 verification waits for `charactersKnown`
  (re-checking the visible overview for up to 20 s, then allowing the
  authenticated account without characters so login cannot stick). Hidden
  readers load home only. `ggg-session` keeps the DPoP character API as a
  refresh/fallback and preserves the cache on 403. Account/session identity
  validation from 1.0.10 stays in force.
- **Version/docs:** bumped to 1.0.11; CHANGELOG 1.0.11, README/FEATURES status,
  version/NOTICE, licensing tests, GGG login verification doc and 1.0.11 notes
  updated. 1.0.10 release history remains intact.
- **Verification:** 563/563 tests; audit 126; validate:data 2/31; notes checker
  ok. Source smoke 99 flags (after a known lens-flake retry). Final
  `dist-128/Nyxih-1.0.11-setup.exe` (145,527,827 bytes; SHA-256
  `5C4BB480FFBF8A1992687EC7FD20E59267154C74C4DEF6F586932D9B3C49F130`)
  installed as 1.0.11.0; installed smoke `SMOKE_OK`, Price 266/63 ms, 0 renderer
  errors, 99 flags.
- **User confirmation:** the user's fresh PoE 2 login on this build completed and
  populated characters ("it worked now :)"); they are testing 1.0.11 with
  users/streamer.
- **Release:** CI run `50433732379` success; release published with setup
  145,540,484 bytes SHA-256 `95de06034d0c4af2141ebf9709b235327de75464d87f1852f80fd04dfb458bcc`,
  portable 129,887,206 bytes SHA-256
  `4289d88473f42ea175c9a60b04800fda6b66b9266cb55832ea0c7ce145156747`,
  blockmap 152,198 bytes, latest.yml 342. Custom release notes published.
- State backups: `.smoke/backup-111-20261219-0250` (before earlier smoke) and
  `.smoke/backup-login-110b-20261219-0305` (user's logged-in 403 state,
  restored). Regex 2 custom files intact.
- **Next / requested after release:** login-window wait banner; Fontin/equal-size
  compact currency text; raise smallest text sizes; Enter-to-search and move
  Trade Search buttons above the Listings count; fix "Unknown short key" when
  sorting by a mod; add per-item "Filter by Item Stats". These are queued for
  1.0.12.

## 1.0.10 — released 2026-12-19 (latest public release)

- **Compact Price Check prices use GGG-style text:** `priceHtml` now renders
  `amount + gggCurrencyShort` (e.g. `5 Divine`, `125 Chaos`, `2 Exalted`) in
  the compact listing rows, using the 17px display font from Services and no
  coin icon. The wider GGG detail cards, bulk header and sibling prices keep
  their existing icons/sizes. Currency text colour remains `#a99c80`.
- **N lens hide + Companion hotkey:** Settings → Companion has **Show the
  floating N icon** (`ui.showLens`, default true); `revealLens` and
  `syncLensVisibility` respect it. The existing `toggleVisibility` action still
  toggles Companion, relabelled **Open / hide Companion** (default
  `Control+Shift+H`), and works with the lens hidden.
- **Hotkeys:** F1–F24 can be set alone (e.g. F5) and Shift+letter bindings
  (e.g. Shift+D) are accepted. Removed the old Shift+letter guard and startup
  migration. Electron probe confirmed `F1`, `F5` and `Shift+D` all register.
- **Live Search popup:** window is focusable (shown inactive) and set to accept
  mouse events; the whole header except buttons is the drag surface. Smoke
  `livePopupControlsOk` verifies the popup is focusable/movable and the close
  button hides it and clears the popup preference.
- **GGG login is identity-verified:** new `src/main/trade/login-verification.js`
  classifies `/api/profile` responses and matches profile account, session
  account and every character row. The login window fetches `/api/profile` in
  its browser context (cookies + Cloudflare clearance); fallbacks use
  `session.fetch`/`searchService.loginProfile`. Cookies, `POESESSID`,
  `__POESESSION`, redirects and popups are never proof by themselves. PoE 2
  verifies the legacy profile before advancing to the new-site OAuth step, then
  matches the recorded endpoint-verified account against the new-site
  session/character cache. PoE 1 verifies both profile and character data.
  401/403, 429, 5xx, HTML and malformed responses are classified; retryable
  failures back off. The UI is gated until final identity verification
  (`tradeSearchLoginStatus`, auth broadcasts and `loadServicesCharacters`).
  HTTPS provider redirects are allowed; `window.open` auth popups are tracked
  sandboxed children closed with the login. Diagnostic probes confirmed the
  fresh anonymous profile 401 and authenticated profile/PoE1 endpoints.
- **Version/docs:** bumped to 1.0.10 (package, lock, version.json, NOTICE,
  README/FEATURES/THEMES/LIVE-SEARCH-POPUP/GGG-LOGIN-VERIFICATION, licensing
  tests, 1.0.10 notes).
  1.0.9 published docs restored intact; 1.0.9 release notes re-fetched.
- **Verification:** 563/563 tests; 126 audit checks; validate:data 2/31;
  release-notes checker ok. Source smoke `SMOKE_OK`, 84 captures, 0 renderer
  errors, 99 true flags, Price 220/58 ms; inspected `nyxih-price.png`
  (`3 Divine`/`1 Divine`, no coin icons) and `livePopupControlsOk: true`.
  Local `dist-125/Nyxih-1.0.10-setup.exe` (145,525,530 bytes; SHA-256
  `E5E9215DCF92C129B18ADD2FCFE0F819F0E60A28D988DE585B77BAF312BF3ECF`) installed
  as 1.0.10.0. Installed smoke `SMOKE_OK`, Price 289/67 ms, 0 renderer errors.
- State backed up before smoke (`.smoke/backup-110d-20261219-0210`) and restored;
  Regex 2 files byte-identical; custom Highlight role and user settings
  preserved; 1.0.10.0 relaunched. Smoke runs temporarily use default theme roles
  and show the lens because the harness expects them.
- **Published:** tagged `v1.0.10` at `4b63d9ad`; CI run
  [50424670380](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50424670380)
  succeeded in 4m53s. Assets: setup 145,538,180 bytes (SHA-256
  `82a21af330aa725e941dc88e714c6aa7517a528343c085424dffc6f1dda19ca1`);
  portable 129,889,343 bytes (SHA-256
  `8095f78c7ab2a07a1d0552491f4168630f510483fe9e9a167f2083282bd7cd67`);
  blockmap 152,135 bytes (SHA-256
  `685c5e2a3af305208c34335bbdb4e154dc4cba68478fc0cca5309834bb60cdc7`);
  latest.yml 342 bytes (SHA-256
  `04e310c5abee46b94ac93588c7e22c883472e4f6790b26ff060ffdf2235a3511`;
  version 1.0.10, installer size 145,538,180; installer SHA-512 verified).
  Custom notes published; release page HTTP 200.
- **Rollout:** the user asked to publish for real-world feedback and will have
  the streamer test a fresh GGG login (email and Steam). If it still fails, use
  `hotkey-debug.log` login events and `docs/GGG-LOGIN-VERIFICATION.md` to build
  a 1.0.11 fix rather than reverting to inference.

## 1.0.9 — released 2026-12-18 (superseded by 1.0.10)

- **Request dialog simplified:** the buyer Send request modal now shows only the
  seller/item/price, Send request and Cancel (plus errors). Raw whisper, request
  code, one-click copy and Copy whisper button are removed; direct-send
  clipboard fallback remains.
- **Colour semantics:** Companion logged-in GGG button is matte green.
  Nyxih Blue has matte blue buttons (`#476c90`), in-game currency-toned
  highlights (`#a99c80`), matte orange warnings/AFK (`#c9855a`), green
  positives and red negatives. Other themes keep their own button/highlight
  colours. Services Request/Send request/Accept/Invite/Mark done/complete/review
  are green; decline/cancel/delete/unlink and Companion Log out are red.
- **Currency + rarity match the game:** `--currency-text`/`--poe-rarity-currency`
  = `#a99c80` used for currency amounts/labels throughout (Price Check, GGG
  cards, Services, Trade/Live Search, Market Info); Price Check price numbers
  match the Services card style (listing 17px number / 16px coin); GGG 20px,
  narrow 14px, bulk/sibling 21/16px.
  Dark themes/fixed GGG cards use sampled in-game rarity colours: magic
  `#7996fc`, rare `#fcdf54`, unique `#ee6815`; `.rarity-currency` colours
  currency item names.
- **Verification:** 556/556 tests; 126 audit checks; validate:data 2/31;
  release-notes checker ok. Source smoke `SMOKE_OK`, 84 captures, 0 renderer
  errors, Price 199/57 ms; Services modal/send/fallback, Appearance, theme UI,
  Search card and light-card flags true. Smoke harness expects no saved role
  overrides, so the user's existing custom Highlight role was temporarily
  cleared for smoke and restored. Local
  `dist-121/Nyxih-1.0.9-setup.exe` (145,520,810 bytes; SHA-256
  `E861E30C459AA5DAFADB70E741CA9AEB9AFD73C4933934D84DA3CB43C433305C`)
  installed as 1.0.9.0. Installed smoke `SMOKE_OK`, Price 266/61 ms,
  0 renderer errors, registry-key/get-state stderr only. State restored from
  `.smoke/backup-109c-20261218-2345`; Regex 2 files byte-identical; user's
  custom Highlight role preserved; 1.0.9.0 relaunched. Updated
  `Documentation/media/services-request.png`.
- **Published:** tagged `v1.0.9` at `10befd23`; CI run
  [50405189940](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50405189940)
  succeeded in 4m12s. Assets: setup 145,533,502 bytes (SHA-256
  `36ddc45f2ce20432c1f02b66795555edd9e2933f4884d492c672355648cb4f6b`);
  portable 129,884,007 bytes (SHA-256
  `5894941c4b97dcc4ee0733b680aa6dfef40729ac379bbcb7ba10dd9e81643197`);
  blockmap 152,122 bytes (SHA-256
  `e0a2da536eddaa9897b1f89b0ad78e13327a26c9b2a1c8e1c304eea8b85621b0`);
  latest.yml 339 bytes (SHA-256
  `ce07f1d40a53ef0f9d46ef61b41794bfdda68c93fb64c58c81cbfa26c73480f2`;
  version 1.0.9, installer size 145,533,502; installer SHA-512 verified).
  Custom release notes published; release page HTTP 200.

## 1.0.8 — released 2026-12-18 (superseded by 1.0.9)

- **Price Check quality:** `Qlt.` checkbox + editable minimum on items with
  quality (not gems, which keep their own row). Opt-in; PoE 2 sends it in
  `type_filters`, PoE 1 in `misc_filters`.
- **PoE 2 unique jewels:** every listed jewel resolves to its base; Pale and
  other runtime-only jewels skip the extra live layout search/fetch. OCR names
  with dropped/curly apostrophes are repaired (`Pale Sovereigns Demand` →
  `Pale Sovereign's Demand`); manual search is punctuation-insensitive.
- **Pale affinities:** forced to unique explicit filters (previously the
  implicit→rune fallback labeled them as runes). OCR now preserves Corrupted /
  Twice Corrupted / Mirrored / Split / Unidentified flags instead of dropping
  them. Pale searches corrupted + clean copies by default; other corrupted
  uniques keep their corrupted-market default.
- **Screen snips:** Alt+S is single-flight. The hotkey log showed overlapping
  captures queueing from earlier presses and one selection waking four at once,
  which launched four price checks/three searches in under a second. Extra
  presses are now ignored (`snip-busy`). The short 3-per-5-seconds GGG account
  cooldown no longer shows "Budget full"; only a real block or >10 s wait does.
- **Verification:** 554/554 tests; 126 audit checks; validate:data 2 valid/31
  warnings. Source smoke `SMOKE_OK`, 84 captures, 0 renderer errors, Price
  235/76 ms, all functional flags true. Local `dist-117` build installed as
  **1.0.8.0** (setup 145,515,058 bytes; SHA-256
  `E2CDB7BB9ACD58F3E0C26D59D2C2300C6EFC0610E87C3EA9FC150A6AB15B6E06`);
  installed smoke `SMOKE_OK`, Price 229/64 ms, 0 renderer errors (four benign
  registry-key stderr lines). State backed up before smoke and restored
  (`.smoke/backup-108-20261218-213654`); Regex 2 files byte-identical; installed
  1.0.8 relaunched. User confirmed the fixes and asked to publish.
- **Published:** tag `v1.0.8` at `b9e13960`; CI run
  [50384480317](https://github.com/Kyro-Sohlen/nyxih/actions/runs/50384480317)
  success in 5m5s. Assets: setup 145,527,667 (SHA-256
  `7b0980e74478a384ae8287b81baaa5a84abe3384bd67e703fa3f5bc1bde6ddac`);
  portable 129,879,558 (SHA-256
  `a2643e658f22df6dd6943043796a4c79d1999f9517d631fa679d7d2acdeef8d0`);
  blockmap 152,202; latest.yml 339 (version 1.0.8, installer size 145,527,667;
  installer SHA-512 matches). Custom notes published.

## 1.0.7 — released 2026-12-18 (superseded by 1.0.8)

- **Trade/instant travel restored:** PoE 2's trade API needs the legacy
  www.pathofexile.com POESESSID for `hideout_token`; the new site session only
  covers characters. Login starts at the legacy GGG page and continues through
  pathofexile2.com's login redirect in one window, so both sessions exist.
- **Reliable characters:** `ggg-session.js` loads
  `pathofexile2.com/my-account/overview` (the page that actually populates
  `common.characters-pcache`) and waits for the cache. Real-session probe: 4
  characters, normal and refresh.
- **Local state:** account page/session writes are flushed (cookies + DOM
  storage); `userData/ggg-account-cache.json` stores only account/chars as a
  fallback (no token); logout closes readers, clears both realms'
  cookies/storage/caches, deletes that file and the GGG roster.
- **Services identity:** follows the Companion Auto/character selection; Display
  name, Character/Level and Show-level fields removed; shows account name +
  character level/class; signed-in-but-empty is distinct from logged-out.
  `Change character` opens Companion. It sends blank `displayName` + `showLevel:true`.
- **Travel UX:** travel handler no longer calls the profile API per click; inline
  status under actions for 5 s; sold (404/"Item no longer available") greys out
  the travel button and shows "Item is already sold."; sold tokens persist in
  `state.soldTravelTokens`.
- **AFK:** `[WINDOW] Gained focus` clears stale `AFK mode is now ON` in Client.txt;
  prime uses the newest AFK or focus-gained line.
- **Colour:** Trade Search logged-in auth label now uses the same green as Services.
- **Verification:** 546/546 tests; audit 126; validate:data 2 valid/31 warnings;
  release-notes checker ok; local `dist-113` installed 1.0.7.0 (145,512,384 bytes;
  SHA-256 `cc5351caf0a8bb537472aa2eec4249129234e352ce7f4afd2b9b551b89df2f8f`);
  user confirmed live behavior and asked to publish. Final smoke runs passed all
  functional flags; two runs hit the pre-existing lens cursor/focus timing flake
  while the user's game was running, but the earlier 1.0.7 final-source smoke had
  `SMOKE_OK` with all Services identity checks and 0 renderer errors.
- **Published:** tag `v1.0.7` at `cb4df9a6`; CI run 50364623892 success. Release
  assets: setup 145,525,013 (SHA-256 `5a90b39f...b116`); portable 129,878,189
  (SHA-256 `132c9701...c63`); blockmap 152,175; latest.yml 339 (version 1.0.7,
  installer size 145,525,013). 1.0.6 release notes now point to 1.0.7 as the
  superseding release.

## 1.0.6 — superseded by 1.0.7 (2026-12-18)

- **One GGG button in the Companion top bar** (`#ggg-account-btn`): `GGG Login` when
  out, `GGG: <character>` when in. It opens the new **GGG account** view
  (`src/renderer/js/views/account.js`): Refresh characters, Log out, Auto/manual
  character dropdown, and a separate Locate Client.txt control.
- **Login:** clears both realms' GGG cookies/storage/caches/roster before opening
  GGG's own secure page; PoE 2 uses the working `/login?redir=/` flow. Main
  validates by reading the signed-in GGG website's own localStorage token +
  profile + `common.characters-pcache` through a same-origin Electron window
  (`src/main/trade/ggg-session.js`), because the website token is internal-scope
  (public `api.pathofexile.com/character` returns 401) and its internal API is
  Cloudflare-challenged from main. This fixes the "logged in on the GGG page but
  Nyxih still says waiting" bug. No password form; Nyxih never sees the password.
- **Trade Search / Services:** headers show the current character name or a Login
  button that opens the Companion account view. No login/logout buttons in either.
- **GGG-only character lists:** Services identity and Post new list only alive GGG
  characters for the running game's current league (league of newest/latest
  character). Manual/Client.txt character fallbacks removed from pickers; Client.txt
  remains for campaign/presence and Locate. `selectCurrentLeagueCharacters` +
  deleted-row filtering; roster preserves `latest`.
- **Services identity:** removed `services.nyxih.com` from the linked rows;
  removed the Contact IGN input; renamed the login prompt/button to **Login with
  GGG account** (the logged-in row links as **GGG account**); opening it now
  focuses/moves the Companion account view above Trade/Services. Smoke covers the
  Services -> account-view path.
- **Trade Search header:** auth button width fixed (no more `Lo…`), search field
  capped at 560 px, buttons pinned right.
- **Price Check:** listing-list scroll preserved when opening a detail; Cloudflare
  challenge responses (e.g. during GGG outages) are no longer treated as a 180 s
  rate refusal. User still must confirm the false rate-limit report is gone in
  real use.
- **Client.txt:** still used only for campaign/presence; discovery now also does
  a bounded background disk search for custom `Path of Exile*` folders or
  `logs/Client.txt` beside a game exe; identity scanning continues backward in
  chunks beyond the initial 128 MB tail until it finds the last level-up.
- **Verification:** full suite **542/542**; overlay audit **126**; release-notes
  checker ok; `validate:data` 2 valid/31 warnings; **source smoke SMOKE_OK** with
  updated captures (`companion-account`, Services identity, search header, price
  listing scroll check), Services open-account path, search checks and 0 renderer
  errors. Smoke's Trade Search normalizes to PoE1 first and polls suggestions, so
  it no longer depends on the saved profile/network timing. **Final local build:**
  `dist-110/Nyxih-1.0.6-setup.exe` (145,509,464 bytes; SHA-256
  `7b10a957ac67ae3c05990d09a5129c02464a18b1ed2739aa6384e7d1fd406de8`, built with
  `.tools/electron-dist-106`), installed, launched as **1.0.6.0** (running).
  User state restored from `backup-after-login-20261218-181525` (`settings.json`
  and `rate-limit.json` identical). Probes on the user's real session confirmed
  token + **4** alive characters/current league + `validatedLoginStatus`
  logged-in, and `readGggSiteSession` works with the site up/down.
- **Implementation commits:** `98283411`, `dc809fef`, `01b08609` on `main`
  (pushed); feedback fixes are committed. **NOT YET:** user visible
  login/logout + price-check test, tag/release assets/notes/record.
  Official latest remains 1.0.5.

## What 1.0.4 contains (latest; 2026-12-18)

> **1.0.5 supersedes the login parts of 1.0.4:** Link identity no longer has GGG Log in/Switch buttons (GGG status + Refresh only; central GGG Login in Companion topbar, still topbar — rail icon + full central popup is next/Qwen task brief `docs/QWEN-TASK-CENTRAL-GGG-LOGIN.md`). Log in/Switch clears all GGG sessions, storage (incl. IndexedDB/service workers) and saved roster first; tested UI shows clean GGG row and `· Client.txt` labels. Source smoke 1.0.5 hit unrelated GGG rate-limit at PoE1 "Rain of Blades" check after identity screenshots were captured/inspected; tests 537 + audit 126 pass.
>
> **Latest evidence (post-1.0.5, 2026-12-18) — still broken, next fix 1.0.6:** Companion topbar still says `GGG · Logged in` (cookie-only), while the Services modal says “Log in…” (validated PoE 2 session rejected). User's PoE 2 account has **4 characters**, but the dropdown shows **7**, all labelled `· Client.txt` — Client.txt fallback history, not the GGG list; the actual GGG list never loaded. `Link identity` is expected while Services is unlinked and independent of GGG. Trade Search's `Logged in` / `Log out` buttons remain. The full central rail icon/popup, validated auth, GGG character loading, fallback separation, current-league/deleted filtering, and Client.txt discovery are specified in `docs/QWEN-TASK-CENTRAL-GGG-LOGIN.md`; do not spend more on small button patches before that.

- **Central GGG login in the Companion top bar:** `#ggg-login` shows `GGG Login` or `GGG · <account>` (PoE 1 account when available; PoE 2 shows `GGG · Logged in`), logs in for the running game, switches account (clears that realm first) when already logged in, and refreshes on `login-ok`. Trade Search, Live Search and Services share the same GGG session.
- **Services refresh/login fixes:** identity modal re-checks GGG on every open; login polling continues if the modal closes; **Switch GGG account** shows whenever a GGG status exists (including logged out, where it clears the old session and opens fresh login). **Log in** still clears target realm before opening.
- **Fresh character list:** for each realm reported logged in, old GGG/manual/Client.txt entries (and legacy no-game entries once any GGG list loads) are dropped; only the fresh GGG list remains. Manual/Client fallback only for realms without a GGG list. GGG rows with explicit deleted/removed markers are filtered.
- **Tests:** 537 pass; audit 126; source smoke `SMOKE_OK` 85 captures, 0 errors, Price 218/38 ms, topbar 420/360 screenshots show GGG Login + Close without overlap; published CI setup installed (1.0.4 running). Installed smoke not repeated (budget). CI run `50193093736` passed; assets verified (setup 145,506,831 bytes, SHA-512 matches latest.yml; portable 129,864,954 MZ).
- **Still unresolved:** friend seeing the user's character list. Character data remains local-only (GGG session + that PC's settings). 1.0.4 exposes the logged-in account and clears stale targets, but if the friend is remote and still sees the user's list, the remaining causes are a shared GGG account/session or copied app profile/Windows user; verify that before further code changes. Old deleted characters should now disappear when GGG loads; verify with a real login. `src/main/trade/http.js` User-Agent still `Nyxih/1.0.0`.

## What 1.0.3 contains

This release fixes the wrong Services character list and keeps the 1.0.2/1.0.1 features.

- **Character list follows the running game.**
  - With **PoE 2 running/selected**, the Link identity Character dropdown and Post new Character picker show **only PoE 2 characters**; with PoE 1 running/selected, only PoE 1 characters.
  - Post new follows its own **Game** select, so changing the post to PoE 1 shows that realm's characters (hidden PoE 2 entries do not appear).
  - The default/Auto character is the newest GGG character **for the running game** only; Client.txt/manual fallback no longer mixes into a realm that already has a GGG list; `activeCharacter` matching is realm-scoped.
- **Fresh GGG login + Switch GGG account.**
  - Clicking **Log in** clears that game's previous GGG session first (cookies/storage, saved GGG characters for that realm, any old login window), then opens the normal GGG login. The login window can no longer silently reuse another account's session; closing it cannot resurrect the old list.
  - When the target realm is already logged in, the identity modal shows **Switch GGG account**, which does the same clear + fresh login; old characters vanish immediately. The other realm and manual entries are preserved.
  - Full Trade Search logout still clears both realms. The login row and GGG status text are scoped to the running game; Auto is labelled **newest character**.
- **GGG list is authoritative on fetch.** Fresh GGG characters replace previous GGG/client entries (manual entries kept); stale entries from an old account or the other realm are dropped. The running game's newest GGG character becomes the default when no valid selection exists (and for unlinked users with a stale selection).
- **Still includes 1.0.2/1.0.1:**
  - 1.0.2: GGG account characters as primary identity source, saved roster, Character dropdown, Post new picker, manual first-link fallback, latest Client.txt level-up scanner (128 MB + incremental), non-Steam path discovery, Locate Client.txt.
  - 1.0.1: Price Check 20 listings up front/no Load more; fixed-colour Trade Search cards with per-zone transparency and brown right-side text; green Invite button.
- **Backend unchanged** (v0.1.2). GGG character fetching is local; cookies stay in Electron's session and are never sent to Services.
- **Docs/version:** README/FEATURES/NOTICE/version.json/test/licensing/CHANGELOG signed at 1.0.3; Services docs updated; release notes on GitHub.

## Verification evidence (at handoff)

- **Full tests:** `node --test test/*.test.mjs` → **535 pass / 0 fail** (74 test files; Services UI now 41).
- **Overlay audit:** `node scripts/overlay-input-audit.cjs` → **126 checks pass**.
- **Data validation:** `npm run validate:data` → `2 file(s) valid, 31 warning(s)` (expected duplicate-zone warnings; exit 0).
- **Release-notes checker:** `.smoke/release-notes-1.0.3.md: ok`.
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors, `SMOKE_PRICE_OPEN` first **216 ms** / reopen **56 ms**, `servicesLinkOk: true`, `servicesIsolationOk: true`, dark+light search cards OK.
- **Local build/install:** `dist\Nyxih-1.0.3-setup.exe` built (145,492,982 bytes locally), installed silently (exit 0); installed `Nyxih.exe` 1.0.3; packaged `main.js` and `services-window.js` hashes match source. **Installed smoke:** exit 0, `SMOKE_OK`, **stderr empty**, first **279 ms** / reopen **65 ms**.
- **User state:** restored after source and installed smoke; `Documents\Nyxih\Regex` byte-identical (2 files); installed 1.0.3 relaunched.
- **CI:** run `50184437669` passed for tag `v1.0.3`. Release assets verified: setup 145,505,565 bytes / SHA-512 `vuqzVOK3JLj9018OTVD4R0q0fOZAZXMn6mD5yU2plP/5bBPDV8uAVz3g7kFGFGZuxkFyPjmafzqPkn0JTNvNxA==` matches `latest.yml`; portable 129,862,300 bytes `MZ`; blockmap 152,138; latest.yml 339; setup/portable/version.json URLs 200. Release notes published; record commit follows.
- **Live GGG checks:** PoE 1 live-verified during 1.0.2; user confirmed PoE 2 live fetch works (2026-12-18). Both realms confirmed.
- Details: `Development/CHANGELOG.md` 1.0.3, handbook §9, `Memory/LOCAL_MODEL_LOG.md`.

## Open items / next session

1. **Small stale metadata:** `src/main/trade/http.js` User-Agent still `Nyxih/1.0.0` while the app is 1.0.3; bump to app version on the next release (don't break tests/licensing). Everything in `version.json` is current.
2. **Older docs remain historical:** `Memory/KNOWN_ISSUES.md`, `Memory/PROJECT_MEMORY.md`, `Memory/SESSION_LOG.md`, `Memory/DECISIONS.md` (old entries), `Development/TASKS.md`, `Documentation/ARCHITECTURE.md`, `Documentation/UPDATES.md`, `Documentation/DATA-SCHEMA.md`. They have historical banners; do not "fix" current code to match them.
3. `release-notes-0.80.74.md` at repo root is an old leftover — ignore it. 1.0.1–1.0.3 release notes live on GitHub + CHANGELOG; `docs/1.0.0.md` is historical and the only packaged release doc.
4. Old price-result fixtures may still contain `listingLimit:10`/`canLoadMore:true`; Price Check no longer uses Load more and tests don't depend on those fields. Don't edit fixtures blindly.
5. Cloudflare backend IDs/rollback targets live only in private `C:\AI\Projects\nyxih-services\docs\SERVICES-DEPLOYMENT.md`; no backend deploy is pending.
6. If a friend still sees a wrong character list: confirm they are on 1.0.3, the running game matches what they expect, and use **Switch GGG account** (clears that realm's session); the list should then load from the account logged in inside Nyxih's GGG window. If it persists, capture whether the game is PoE 1 or 2 and whether Client.txt fallback is shown (no GGG login) before changing code.

## Next session — safe start

```powershell
Set-Location 'C:\AI\Projects\Nyxih'
$env:ELECTRON_RUN_AS_NODE = $null
git status --short
git log -5 --oneline
node --test test/*.test.mjs
node scripts/overlay-input-audit.cjs
```

Then read the handbook for the task area. Next release would be **1.0.4+**; follow handbook §6. Backend/Cloudflare work only when explicitly asked (handbook §7).

## Decisions / constraints to preserve

- GPL-3.0-only; fonts/attributions settled — don't revisit licence/font changes unless asked.
- No game memory/game files; Client.txt is read passively (documented); game input only on explicit user action; no automation.
- Services character list is **realm-scoped** to the running game (and Post new's selected game); GGG list is authoritative for a realm when available; login/switch clears that realm's old session first.
- Trade Search GGG cards stay fixed-colour + per-zone transparency; Price Check first page is 20 listings, no Load more.
- User preferences: casual/direct; dislikes loading flashes/flicker and black-edge artifacts; wants real verification and screenshots; likes being asked when a choice changes outcome; watch API usage budget.
