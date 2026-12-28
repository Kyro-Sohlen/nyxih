# Nyxih

<p align="center">
  <img src="Documentation/media/nyxih-banner.png" width="560" alt="Nyxih">
</p>

**Campaign companion & price lens for Path of Exile 1 & 2.** A frameless overlay pinned
above the game in normal window order — so it stays visible on the game monitor without
covering your browser or other apps.

**Repo:** https://github.com/Kyro-Sohlen/nyxih · **Licence:** [GPL-3.0-only](LICENSE) · **Credits & notices:** [NOTICE.md](NOTICE.md) · **Privacy:** [PRIVACY.md](PRIVACY.md) · **Security:** [SECURITY.md](SECURITY.md)

**Community:** [Discord](https://discord.gg/CnsBF6vJnN) · **Support Nyxih:** [Ko-fi](https://ko-fi.com/nyxih) — tips are optional and unlock nothing.

> Nyxih was called **Sarn** through 0.96.x. Releases up to v0.96.9 remain in the repo history under the old name.

**Feature specification:** [docs/FEATURES.md](docs/FEATURES.md) · [War Atlas](docs/WAR-ATLAS.md) · [Builds](docs/BUILDS.md) · [Rapid Buy](docs/RAPID-BUY.md) · [Unique item data](docs/UNIQUE-DATA.md) · [GGG login verification](docs/GGG-LOGIN-VERIFICATION.md) · [Themes & matte colours](docs/THEMES.md) · [Stat-handling audit](docs/STAT-HANDLING-AUDIT.md) · [PoE1 audit](docs/POE1-OVERLAY-AUDIT.md) · [Guide research](docs/GUIDE-RESEARCH.md) · [Guide research 2026-12-16](docs/GUIDE-RESEARCH-2026-12-16.md) · [PoE2 1.0.0c research](docs/POE2-1.0.0c-RESEARCH.md) · [PoE2 data audit 2026-12-17](docs/POE2-DATA-AUDIT-2026-12-17.md) · [PoE2 data audit 2026-12-16](docs/POE2-DATA-AUDIT-2026-12-16.md) · [PoE2 data refresh](docs/POE2-DATA-REFRESH-2026-12-14.md) · [Area classification](docs/AREA-CLASSIFICATION-AUDIT.md) · [Game detection](docs/GAME-DETECTION.md) · [Regex builder parity](docs/REGEX-BUILDER-PARITY.md) · [Exact-base pinning rules](docs/BASE-AUTO-PIN.md) · [Icon cache](docs/ICON-CACHE.md) · [Services UI](docs/SERVICES-UI.md) · [Services online](docs/SERVICES-ONLINE.md) · [Services architecture & private split](docs/SERVICES-ARCHITECTURE.md) · [Services Client.txt sync](docs/SERVICES-CLIENT-LOG.md) · [Services bosses & Beasts](docs/SERVICES-BEASTS-BOSSES.md) · [Bulk item pricing](docs/BULK-PRICING.md) · [Bulk item details](docs/BULK-ITEM-INFO.md) · [Gem tooltips](docs/GEM-TOOLTIP.md) · [Trade Search game profile](docs/TRADE-SEARCH-GAME-PROFILE.md) · [Corrupted unique rolls](docs/CORRUPTED-UNIQUE-ROLLS.md) · [Endgame item support](docs/ENDGAME-ITEM-SUPPORT.md) · [Enhancement filters](docs/ENHANCEMENT-FILTERS.md) · [Price Check performance](docs/PRICE-CHECK-PERFORMANCE.md) · [Price Check refusals](docs/PRICE-CHECK-REFUSALS.md) · [Lens after alt-tab](docs/LENS-ALT-TAB.md) · [Live Search popup](docs/LIVE-SEARCH-POPUP.md) · [Regex Builder split](docs/REGEX-BUILDER-SPLIT.md) · [Exact +level rolls](docs/level-roll-exactness.md) — the authoritative list of what Nyxih does and does not do.

**Maintainers / local models (Bionic/Qwen):** [Operations handbook](docs/QWEN-OPERATIONS-HANDBOOK.md) · [Current handoff](Memory/HANDOFF.md) · [Maintenance log](Memory/LOCAL_MODEL_LOG.md) · [Project instructions](AGENTS.md) — read these before editing, verifying, releasing or touching Cloudflare.

## Install on Windows

Nyxih is unsigned — no code-signing certificate yet — so Windows SmartScreen will
show **“Windows protected your PC”** on every release. Click **More info**, then
**Run anyway**. This is expected for a new unsigned app.

Download the latest `Nyxih-x.y.z-setup.exe` from
[GitHub Releases](https://github.com/Kyro-Sohlen/nyxih/releases/latest).
## The windows

| Window | When | Size | Behaviour |
| --- | --- | --- | --- |
| **Lens** | while Path of Exile is focused | 56×56 | Shown while the game is focused unless **Show the floating N icon** is off in **Settings → Companion**. Press and drag the N mark to move it anywhere (position is remembered); a click without movement opens the companion. Alt-tab away and the lens hides; the tray icon remains. The **Open / hide Companion** hotkey (`Ctrl+Shift+H` default) still opens Companion while the lens is hidden. |
| **Tray** | always | — | Clicking the tray icon opens Companion. Its menu has **Services**, **Join the Nyxih Discord**, **Tip Nyxih on Ko-fi** and **Exit Nyxih**; tooltip distinguishes focused / running / not running. |
| **Companion** | on demand | 443×682 | Opens on **Nyxih Helper** (area guide options) or **Stopwatch** (panel, timers, categories, saved runs); the campaign feed, notes, regex and settings share the same panel. The **rail footer** below Settings holds the icon-only **Discord** and official **Ko-fi cup** links; the topbar keeps only a neutral close X. The full support links live in **Settings → About**; the Services menu has a single quiet Discord help link. Hidden until you click the lens or press the **Open / hide Companion** hotkey (`Ctrl+Shift+H` default, even when the N lens is hidden). Remembers its position. |
| **Nyxih Helper** | while the current area has guide information | fits content | Compact per-area checklist pinned over the game. Move it from its header/grip. It appears only when the area has guide information (campaign zones, hideouts, towns) and stays hidden in maps or areas with no info. Click-through is controlled from Nyxih Helper. |
| **Price check** | on `Alt+Q` | 520 wide, fits content | First open is centered on the active display’s work area; once you move it, the remembered position wins. Shows filters and listings. Closes when you click away or press `Esc`. |
| **Services** | from the Companion rail or tray | 1180×820 | Live online listing board for in-game services (boss/trial/map/leveling carries, crafting services, bulk exchange): browse without linking, then link a lightweight identity to post listings, set presence, send requests and receive the standalone New request popup. Character and level come from the selected GGG character (with Client.txt/manual fallback) and are required; display name is optional and defaults to the character. The hosted backend is at `https://services.nyxih.com` (source/ops private in `Kyro-Sohlen/nyxih-services`); AFK/return and accepted-buyer area join/leave are read passively from your Client.txt and update presence/open spots. No payments, escrow, chat or account access; one user click = at most one game action. |
| **War Atlas** | from the Companion rail between Market and Services (folded-map icon) | 1280×860 (min 980×700) | Path of Exile 2 **Conquerors of Wraeclast** map. Choose Softcore, Hardcore, SSF or HC SSF from the League dropdown, then use the clean node-link castle map with castle numbers inside the circles and a relative-strength ring around each node, moving rival/attack links, layer/filter/search controls, a **7-day hourly** reading timeline that updates while dragging and Owners/Factions/Castles/Activity rankings. The window refreshes live every five minutes while open and has no background alerts. Your account can be typed or auto-detected from Trade/Services, with a toggle. Details: [docs/WAR-ATLAS.md](docs/WAR-ATLAS.md). |
| **Builds** | from the Companion rail directly under Companion (node-tree icon), or the configurable `Alt+B` hotkey | 1180×800 (min 920×620) | Local read-only **Path of Building / SolvedExile** viewer. Auto-detects installed/running Path of Building folders and picks saved `.xml` builds from a short themed picker (Locate/Refresh included); PoB codes, raw XML, `pobb.in` links, SolvedExile links (`/preview#b=…`, `/u/…`, `/b/…`) and `SEJ1:` codes still import; switch matching item/tree/skill presets (or mix them independently) through themed popups; see the pinned top pane with a single internal content scroller, compact in-game paper-doll with sharp high-resolution PoE1/PoE2 art, GGG-style item tooltips, real composed PoE1 flask bottles, merged Items & Gems page (skill-gem cards below items), notes, a **real GGG-art passive trees for both games** (PoE2 exact PoB2 1_0 layout with full node/frames/mastery and all-class ascendancy portraits; PoE1 exact PoB 3_27 layout with class illustration, node frames, class-start art and 32 ascendancy medallions, on a zoomable/pannable canvas with hover/search/similar highlights), and cached stats in the left rail for the active export/share only. Right-click an item or gem to send it to Nyxih's Trade Search. PoE2 and PoE1 builds are accepted; no DPS recalculation. Details: [docs/BUILDS.md](docs/BUILDS.md). |
  | **Trade Search** | from the tray or **Open in Trade** on a price check | 1400×900 default, resizable | Full Path of Exile 1 & 2 market search with GGG-style listing cards (item art left, tooltip middle, trade panel right; hover tiers/ranges/names; rarity tinting; airier price/seller panel; quiet granted-skill rows), saved searches **with folders** (create folders and categories inside or outside them, move categories between folders, and browse a folder with a Back button), Instant Buyout, travel/whisper and server sorting. A single **Layout** button switches Stat Filters between the right side and below the side filters; suggestions open upward when the stat block is at the bottom. **Stat groups** support AND / NOT / IF / COUNT / WEIGHTED SUM (plus PoE1 Crucible and Mercenary domains), and added stat rows can be clicked and replaced inline. A Price Check **Open in Trade** imports its filters, selected stats, groups and weights into the visible editor. **Rapid Buy** opens a compact 20-row icon-only list (Travel to Hideout stays grey but clickable, per-row Highlight regex, Refresh reruns the same search, Open in Trade, Close). All windows follow the selected theme. The maximize button toggles between the last windowed size and a large view, and remembers the windowed size. |
| **Screen check** | on `Alt+S` | same popup | Opens the Windows snipping overlay; drag a box around a tooltip the game will not copy (glass cases, previews) and only that image is OCR'd. |
| **Regex palette** | on `Alt+G` | 440×440 default (min 140×220) | Two-pane palette: category rail on the left (All, your categories, Uncategorized) and saved regex names on the right; both scroll independently, the selected category is remembered, and both refresh when regexes/categories change. At 280px or narrower the category rail stacks above the regex list so it stays usable when narrow. Click a name to copy it and paste it into the game's focused search field. |

Every window position is stored per user in `%APPDATA%\Nyxih\settings.json`.

## Updates

Installed builds check the GitHub releases feed on startup in the background, so the lens
and hotkeys appear immediately. When a newer release exists, Nyxih downloads it, shows a
short **Updating Nyxih** window, then shows the Windows installer progress while it
replaces the old build and relaunches. The updated app briefly shows **Starting Nyxih**
while it finishes startup. On every launch, once the game has focus, a small centered
**Nyxih is ready** toast appears at the bottom of the game monitor; after an update it
also shows the new version. The toast is armed again when the game exits and starts
again while Nyxih is running, but it does not repeat on every alt-tab. If there is no
update, or the check/install fails, the current build starts normally. **Settings →
Updates** also lets you check and install manually at any time.

## Verifying release builds

Every release built by GitHub Actions is covered by GitHub artifact attestations
(Sigstore-backed SLSA build provenance). After downloading a release asset, you can
check that its digest matches the attestation issued by this repository's release
workflow using the [GitHub CLI](https://cli.github.com/):

```powershell
gh attestation verify .\Nyxih-1.0.1304-setup.exe --repo Kyro-Sohlen/nyxih
gh attestation verify .\Nyxih-1.0.1304-portable.exe --repo Kyro-Sohlen/nyxih
```

The attestation covers the installer, portable executable, installer blockmap and
`latest.yml`. Authentic GitHub provenance is independent of code signing: the
installers remain unsigned until a code-signing certificate is added.

## Current architecture

- **Two completely separate databases:** `data/poe1/db/nyxih-poe1.sqlite` and
  `data/poe2/db/nyxih-poe2.sqlite`, each with its own engine key, caches and catalogs.
- **One shared UI and layout** for both games. The visual modifier palette follows PoE2:
  explicit/implicit/unique blue, rune/corruption cyan, crafted/enchant violet, fractured
  brown, corrupted labels red.
- GGG game data is authoritative for bases, modifiers, gems and stats. Unique identity
  also comes from the client. PoE2 unique layouts are audited local definitions (499 of
  528 names; 66 of 67 expected 1.0 uniques) with the live trade listing as the authority
  for random/option layouts such as Pale Sovereign's Demand's affinity grants. PoE1
  unique layouts, ordinary modifiers and unique definitions are the remaining
  transitional POB imports. Game IDs are preserved.
- Game-specific mechanics are gated: PoE1 socket counts never imply corruption, PoE1
  corruption implicits resolve as implicits, PoE2 corruption enhancements as enchants.
- Full contract: [docs/game-data.md](docs/game-data.md),
  [docs/item-coverage.md](docs/item-coverage.md), [docs/matrix-database.md](docs/matrix-database.md).

## Status: 1.0.1304

Released 2026-12-28.

- **Release artifacts are now attested by GitHub.** The tag-triggered release workflow runs `actions/attest@v4` after building and before publishing the GitHub Release. This creates Sigstore-backed SLSA build-provenance attestations for the setup, portable executable, installer blockmap and `latest.yml`.
- You can verify a downloaded release with GitHub CLI, for example `gh attestation verify .\Nyxih-1.0.1304-setup.exe --repo Kyro-Sohlen/nyxih`.
- Code signing remains deferred; Windows SmartScreen warnings are unchanged.

## Status: 1.0.1303

Released 2026-12-28.

- **Open in Trade from a found listing fixed:** worded numeric modifiers such as **“Bow Attacks fire an additional Arrow”** now use their real resolved value **1** instead of a missing value being converted to **0**. The imported Trade Search query therefore includes the clicked listing again instead of returning zero results.
- Trade Search roll comparisons also ignore missing numeric values rather than treating them as zero.
- All **1.0.1302** improvements remain: Atlas Delete stays deleted, and every rolled stat on a PoE2 unique starts ticked at its exact value.

## Status: 1.0.1302

Released 2026-12-28.

- **Atlas planner Delete fixed:** deleting the active strategy now removes it for good and loads another saved strategy. Pending edits can no longer save the deleted strategy back into the list right after it is removed.
- **PoE2 unique defaults:** every numeric unique modifier and rolled base property now starts **ticked at the item’s exact value**—attack speed, critical chance, lower DPS rolls, implicits, socketed runes and added damage all included, because unique roll differences matter.
- The **1.0.1301** fix remains: unticking a socketed rune immediately recalculates DPS as if that socket were empty and reruns the search.

## Status: 1.0.1301

Released 2026-12-28.

- Price Check socketed rune and soul-core rows now start **ticked**, including on rare weapons. Their modifiers are part of the printed weapon and defence values.
- Unticking a rune immediately recalculates the affected properties as if that socket were empty and runs the refreshed search. Agnar’s Perfect Glacial Rune shows **Total DPS 60 / Ele. DPS 30** when ticked; unticked it shows **Total DPS 30 / Ele. DPS 0** and no longer sends the rune stat or its old DPS minimum.
- The right-hand Atlas tree column (Abyss, Expedition, Incursion) is now vertically aligned with the matching left-hand row and the wheel artwork, so both side columns line up.

## Status: 1.0.1300

Released 2026-12-28.

- Atlas farming strategies now use a saved-strategy dropdown with **+ New**, **Save**, and an editable **Strategy name** field; selecting a saved strategy loads it immediately, while Duplicate and Delete remain available.
- **Tablet mods** now matches the Waystone mods heading style, and the **+ Add**, **Trade**, and **Regex** setup actions have visible button shapes.
- Price Check no longer shows the redundant “no matching listings — not priced” header chip. Socketed runes and soul cores are listed as named, checkable filter rows while their damage still contributes to Total DPS.

## Status: 1.0.1299

Released 2026-12-27.

- Built-in shortcuts and custom chat-command hotkeys now share a dedicated **Custom hotkeys** view in Companion.
- Settings has one clear **Change hotkeys** button instead of embedding the hotkey list or editor. The rail icon opens the same view, and the Settings rail button returns normally.
- Custom hotkeys keep add, edit, remove and capture, toasts, saved bindings and the 20-command limit.

## Status: 1.0.1298

Released 2026-12-27.

- Fixed planner Trade Search invalid base type: Waystone now sends category map + rarity nonunique + map_tier; Tablet sends category map.tablet. No query.type.
- Renamed to Waystone mods and Tablet mods. Brass headings share one line with tiny white + Add / Trade / Regex actions. Add stays enabled when list empty.

## Status: 1.0.1297

Released 2026-12-27.

- Planning: top title “Builds & Farming plans”; hero “Farming plans”, card “Build”, Quick Viewer retained; removed Separate plans information tile and duplicate wording.
- Trade Search, Market and Regex Builder now use Note header hierarchy: gold uppercase eyebrow above white 13px title, 22px round badge with16px logo.

## Status: 1.0.1296

Released 2026-12-27.

- Fixed CI overlay audit after Services top-bar title became its descriptive page title. Same application changes as 1.0.1295; 1.0.1295 CI failed before building.

## Status: 1.0.1295

Released 2026-12-27.

- Moved Trade/Regex from individual modifier chips to whole-build actions: Trade waystone, Save waystone regex, Trade tablet, Save tablet regex. Tablet combines mandatory + optional selections. Waystone and Tablet setup separated by a brass section rule. Picker heading uses Nyxih display font.
- Companion duplicate titles removed on Planning, Services, Market and Custom Hotkeys; their descriptive titles now live in the top bar only, while the explanatory paragraphs remain.

## Status: 1.0.1294

Released 2026-12-27.

- Slim title chrome is limited to real tool windows. Helper guide, Timer, Live Search, Regex Palette and Price Check overlays keep their original functional headers and compact/transparent surfaces. This fixes the accidental boxed Nyxih Helper title added in 1.0.1292.

## Status: 1.0.1293

Released 2026-12-27.

- Price Check excluded from slim window chrome: its functional item-name header stays exactly as before (no shared title bar, no popup-head override).

## Status: 1.0.1292

Released 2026-12-27.

- Extended shared slim chrome to Services, Price Check, Live Search, Timer, Tasks, Market Favourites and Regex Palette, retaining compact overlay heights and controls.

## Status: 1.0.1291

Released 2026-12-27.

- Added shared slim-window title bar styling to Atlas, Builds, Compare, Market, Rapid Buy, Regex Builder, Trade Search and War Atlas: 44px quiet strip, compact title/eyebrow and round 22px logo while preserving controls and drag regions. Compact utility popups still need migration.

## Status: 1.0.1290

Released 2026-12-27.

- Slightly reduced Note title bar height and brand badge size. The shared slim title bar for other secondary windows remains pending.

## Status: 1.0.1289

Released 2026-12-27.

- Choice-node hover previews show only numbered options and which is selected. Removed title/type panel, base effect text, footer hint and excess spacing for a compact card.
- Centered chosen-bonus numerals are larger, brighter cream-gold, heavier, with stronger dark contour and dark/light glow for visibility over detailed artwork.

## Status: 1.0.1288

Released 2026-12-27.

- Replaced stale Maxroll Master catalog with current Atlas Master data: correct names, 4×3 order by row, current icons (36), blue mechanical effects and original flavour text in hover cards. Visible names now appear beneath every icon. Saved legacy passive names migrate.
- Planning landing shares Services layout: concise heading, Atlas hero card, Builds/Quick Viewer two-column tiles and wide guidance tile.
- Waystone/Tablet modifier chips have Trade and Regex actions. Trade opens Nyxih Trade Search preloaded with the modifier stat and Waystone tier; Regex saves that modifier regex into the Regex library Atlas category. Modifiers without a GGG stat/custom text show disabled actions.
- Quick Viewer fits the complete Atlas symmetrically instead of fitting only allocated nodes, fixing right-side sag.

## Status: 1.0.1287

Released 2026-12-27.

- Restored the requested Magic rule: both Open Prefixes and Open Suffixes checkboxes start ticked for every Magic item, even when the actual prefilled count is 0. Rare counters start unticked. Positive counts are sent; checked zero counts are informational and not sent as restrictive min-0 filters.
- Verified the exact grouped-header clipboard: one prefix + one suffix used. Attempting to force a count of 2 on this Magic item produced 0 live trade listings; the game-valid 0 counts return 76 Magic listings.

## Status: 1.0.1286

Released 2026-12-27.

- Open Prefix/Suffix labels use concise automatic counts again: `Open Prefixes (2)` / `Open Suffixes (2)`, with the same value prefilled in each adjacent numeric field.
- Positive Magic open slots auto-tick; full Magic items and Rare items show their actual counts with boxes unticked. Positive checked counts are sent to GGG.
- Note: a Magic item with one hybrid prefix and one suffix has no open slots (0). The two stat lines of one hybrid affix are not two prefixes.

## Status: 1.0.1285

Released 2026-12-27.

- **Open Prefix/Suffix counters now show their automatic counts explicitly**, e.g. `Open Prefixes (0 free · 1 of 1 used)` and the numeric field is prefilled with the free count. A Magic item with an actual free suffix (1) starts with that box ticked; a full Magic item with zero free slots does not show a pointless tick. Rare counters stay unticked but show their real counts.
- The supplied Magic helmet is full: its two P1 stat lines are one hybrid prefix, plus one suffix. Magic allows 1 + 1, so both open counts really are zero.

## Status: 1.0.1284

Released 2026-12-27.

- **Rarity checkbox semantics fixed end-to-end:** the initial price search now uses the item’s own rarity before the preview seeds checkbox state. Ticked Magic searches only Magic; unticked sends an explicit any-rarity query.
- **Open Prefixes / Open Suffixes** counters show their actual numbers. They start checked for Magic items and unchecked for Rares. Checked zero-count slots stay informational and do not send a restrictive min-0 trade stat; positive counts/user-entered minimums apply.
- Live initial UI-equivalent helmet query: `rarityQuery=magic`, total 76, listing rarities only `magic`.

## Status: 1.0.1283

Released 2026-12-27.

- **Price-check hotfix:** Magic-selected searches keep the Magic rarity on the final result and return Magic listings only.
- Hybrid explicit defence modifiers such as “increased Evasion and Energy Shield” stay as their real trade stat and are ticked alongside total Life for Magic and Rare items, rather than being hidden by defence-property calculation.
- **Open Prefixes / Open Suffixes** counter rows are restored above search results, unchecked by default and ready to apply. Advanced hybrid stat lines now count as one affix slot instead of several.

## Status: 1.0.1282

Released 2026-12-27.

- Master passive picker is now a compact three-column graphical board using original normal/active icons for all three Masters; selected tiles glow orange and show a check. Hover/focus shows passive name and original flavour/lore text. Still capped at 4/4 and names shown beneath Master.
- Chosen-bonus numbers are thin light-weight glyphs centred optically over the original node artwork; no dark fill hides the icon/frame.

## Status: 1.0.1281

Released 2026-12-27.

- Master passives enforce the in-game maximum 4/4; chosen passives are listed in blue beneath the Master picker.
- Waystone/tablet modifier chooser is a compact searchable window; removed redundant name/farming/description fields and added explicit New, Load and Save buttons beside the strategy heading.
- Node search moved into a small overlay at the top of the tree; typing highlights every matching node.
- Chosen bonus numbers are now large and centred inside the node, replacing its artwork.

## Status: 1.0.1280

Released 2026-12-27.

- **Import shared Atlas strategies:** paste a Cloudflare share link into Import; validates kind/patch, downloads allocation, selected bonuses and setup, then creates a new editable local copy. Plan codes still work. The dialog explains both input types.
- **Bonus badges:** allocated choice nodes show a clear numbered circular badge for the selected option in both editor and Quick Viewer.
- Verified real Electron create→share→Import: new copy got nodes6, selected Rarity index2, editable local plan without creator token. Live test row removed.

## Status: 1.0.1279

Released 2026-12-27.

- Atlas: ornate current node frames, larger major nodes; rich hover shows selected bonus and every option; modifiers use Nyxih blue. Removed redundant Change button—click allocated choice to reopen.
- Farming setup: custom themed pickers for Atlas Master, master passives (catalog per master), tablet type; searchable waystone/tablet modifier picker with add/remove blue chips and typed fallback. Side panel horizontally resizable220–600 and persists.
- Cloudflare Share button creates/updates public Atlas strategy link (same backend snapshot mechanism as trade shares).

## Status: 1.0.1278

Released 2026-12-27.

- **Atlas presentation:** bundled the current seven Atlas/subtree background paintings from ExileDB; all node icons now render in colour from the overview zoom (no grayscale wash or empty rings). No names drawn on the canvas.
- **Bonus picker:** choosing a node with multiple options opens a centred dark modal with numbered choices and every option’s full effect text. Allocated choice nodes reopen the picker for reallocation rather than refunding; a clear selected-bonus card and button replace the unreadable native dropdown.
- **Companion Planning:** now uses the actual Services menu components and spacing: eyebrow/headline, brass accent card rows, neutral note and help text. No separate promotional styling.
- Verified in real Electron with artwork screenshot and Essence Dowsing showing all eight full option descriptions. 927/927 tests, audit129, validate/build pass; current assets/icons bundled.

## Status: 1.0.1277

Released 2026-12-27.

- Atlas icons now repaint when their bundled WebP finishes loading; previously the first view showed only rings until an interaction.
- Survived source verification: 1.0.1.2.2 descriptions, Gift of the Cleansed options, saved waystone/tablet setup, per-tree counters.

## Status: 1.0.1276

Released 2026-12-27.

- **Atlas data corrected:** replaced the prototype feed with ExileDB’s game-file-verified patch1.0.1.2.2 payload. Exact game wording/order is preserved (including multi-line descriptions); **49 choose-one nodes have complete option lists (159 options)**, including Gift of the Cleansed, History of the Precursors and Heart of Corruption. 88 current icons are bundled.
- **Farming set-up per strategy:** Atlas Master + passives, waystone tier/minimum modifiers/corruption/rolls, tablet type/count, mandatory and optional tablet modifiers. Saved locally and included in `NYXATLAS1.` plan codes. Undo/redo also restores setup.
- **Honest point counters:** no invented shared budget. Shows points spent overall and for each of Atlas, Ritual, Breach, Delirium, Abyss, Incursion and Expedition; GGG files do not state per-tree caps.
- **Cleaner tree/Planning:** node names removed from canvas (hover tooltip/selected panel only); actual current node icons restored; Planning cards restyled to match Services instead of a separate promotional design.

## Status: 1.0.1275

Released 2026-12-27.

- **Planning hub:** the second Companion rail icon now opens a Companion view with separate **Builds** and **Atlas Tree** cards. Builds remains the full Path of Building window and now also has an Atlas Tree button.
- **Interactive Atlas Tree editor:** real 281-node / 300-connection PvE Atlas graph for patch **1.0.1.2.2**, with all seven trees (Core, Breach, Ritual, Delirium, Abyss, Incursion, Expedition). Pan, zoom, drag, click-to-allocate point-cost paths, refund with cascade, hover/node details, live point budget, search and tree filter. Icons use the current extracted atlas geometry with an original Nyxih-themed renderer. Includes selectable bonus pickers for 44 known choice masters.
- **Saved farming strategies:** local named Atlas plans, description and farming tag, duplicate, delete, undo/redo, reset, editable point budget, versioned `NYXATLAS1.` export/import codes. Plans live independently in `atlas-plans.json`, never inside character build data.
- **Quick Atlas Viewer:** hotkey **Alt+Shift+A** (or Quick Viewer button) opens a compact always-on-top read-only window framing the active saved strategy; choose another saved strategy from its selector. Editor hotkey **Alt+A**. Both hotkeys are configurable in Settings.
- **Provenance:** current ExileData patch-pinned graph + MIT poe2-build-converter icon/choice reference. See `NOTICE.md`; rebuild data with `node scripts/build-atlas-dataset.mjs`.

## Status: 1.0.1274

Released 2026-12-27.

- **Folder and category notes now use the proper note window:** the same dedicated resizable note editor as saved-search notes, with `Folder note` / `Category note` headings, names, save status and Ctrl+S. Saving updates the folder/category state and shared snapshots immediately. The interim inline note dialog is removed.
- **No note preview paragraphs:** a saved search, folder or category that has a note now shows a small **Open Note** chip/button instead of printing the note beneath its name. Clicking it reopens the dedicated note window in the right mode (saved search, folder or category). Saved search rows remain draggable/clickable, with keyboard activation.
- **Right-click saved-searches column:** context menu anywhere in the full saved pane offers **Add new Category**, **Add new folder**, and, when over/in a folder, **Add note to this folder** or **Open folder note** if one already exists. Right-clicking a category also offers **Add note to category** / **Open category note**. Actions use the existing inline new-category/new-folder forms and dedicated note window.
- **Smoke maintenance:** Builds reopen-size assertion made resolution-adaptive (16M+ px full cache on1920×1080; old8M cap still rejected) after active-game secondary display made the previous>20M threshold fail without a regression.

## Status: 1.0.1273

Released 2026-12-27.

- **Charm Slots are always exact.** Any PoE2 item with a `+N Charm Slots` / `Has +N Charm Slots` / `N Charm Slot (Global)` modifier keeps that stat enabled and pinned to the item’s current value (`min = N`, `max = N`), regardless of item class, modifier source, default-filter limits, explicit overrides or widening/fallback steps. Example: Pragmatism with `+2(1-3) Charm Slots` searches **Charm Slots = 2 exactly**.
- **Saved searches: folders are the main grouping.** The Save Search dialog now has a Folder selector and filters its Category choices to that folder. A search can be saved directly to a folder without a category. Later, use **Move to folder…** in the saved-search menu or drag/drop a search onto a closed folder row or inside a folder’s category.
- **Notes at every level.** Folders and categories now have notes alongside saved-search notes. Notes are shown in the saved tree and travel with shared folders.
- **Share folders by Cloudflare link (PoB-link style).** Open a folder → Share. The folder name, categories, searches, icons/colours and all notes are stored as a public read-only snapshot on Nyxih Services (`services.nyxih.com`) and a short link is returned. **Add shared folder** lets anyone paste that link; they receive a normal, editable local copy. No account, permission or sync relationship is required. The link can be copied from the share dialog.
- **Creator update + recipient resync.** The creator’s folder remembers its link/edit key. **Update shared link** publishes their latest changes to the same link. An imported folder’s **Update from link** (also in a shared search’s menu) downloads the latest snapshot and replaces that folder’s local structure, searches and notes after confirmation. Copies remain fully editable between updates.
- **Rapid Buy:** removed the static `Search: <league>` label. That strip is now a reserved live status line for Ready/searching/refreshing/sold/travel warnings/highlight results, with stable height. Added a small **Home** button immediately before Refresh: one click hides Rapid Buy and sends the game’s `/hideout` chat command once through the existing explicit custom-command flow. The compact header hides only its decorative lightning icon at narrow widths so the count and four buttons do not overlap.
- **Backend:** Nyxih Services Worker **0.3.0**, migration `0003_trade_shares.sql` (`trade_shares` table), endpoints `POST /trade-shares`, `GET /s/:id` (or `/trade-shares/:id`), `PUT /trade-shares/:id` with creator edit token (stored hashed) and a 512 KB snapshot cap. Free Cloudflare Worker + D1.

## Status: 1.0.1272

Released 2026-12-27.

- **GGG trade listing formatting fixed:** newer trade fetches put stat lines in `properties` as templates such as `Recovers {0} Mana every {1} Seconds` with typed values. We were showing the raw `{0}` / `{1}` text plus an appended `: 43, 2`; now each placeholder is replaced inline with its real value (preserving GGG's blue augmented-value styling), so the card reads `Recovers 41 Mana every 2 Seconds`, `Consumes 10 of 75 Charges on use`, `Currently has 0 Charges`.
- **Matches the official listing layout:** removed the incorrect “Right click to drink…” usage hint from listings, added the unique-item flavour text in its GGG gold italic style, and moved `Corrupted` below the modifiers (before flavour/buyout) as on the official trade site. Applied to both Trade Search cards and expanded Price Check listing details. Gem skill descriptions are unchanged.
- **Tested with a real captured GGG item:** added the fetched Lavianga's Spirits / Gargantuan Mana Flask fixture and tests for template evaluation, new-format `[Quality]` rows, no remaining placeholders, flavour lines, and semantic order (mods → Corrupted → flavour → buyout). Source smoke renders the real-shaped listing in Trade Search and captures `search-card-templated-flask` with all checks true.

## Status: 1.0.1271

Released 2026-12-27.

- **Unidentified unique chooser is illustrated now:** when an unidentified Diamond jewel can be any of several uniques, the Price Check picker shows a 3-column card grid with each unique’s actual item artwork, name and base type — instead of text-only buttons. The eight Diamond possibilities (Controlled Metamorphosis, Flesh Crucible, From Nothing, Heart of the Well, Megalomaniac, Pale Sovereign's Demand, Prism of Belief, The Adorned) each have distinct bundled art. Pale Sovereign's Demand was missing from the local icon manifest and is now included.
- **Click a card to search:** clicking anywhere on the image/name card sets that exact unique name and immediately re-runs Price Check with `exactSelection`, searching unidentified copies of that unique on the Diamond base. Backend `uniqueCandidateCards` carries `{name, base, icon}`; the existing `uniqueCandidates` string list stays compatible.
- **Verified:** new unit/integration coverage for all eight candidate names/icons and chooser markup; real source smoke renders eight loaded local images in a 3-column grid, captures `price-unidentified-diamond`, clicks Pale Sovereign's Demand and confirms its exact follow-up search. Stable 1.0.1267 window/hotkey behaviour from the 1.0.1270 rollback is unchanged.

## Status: 1.0.1270

Released 2026-12-27.

- **Rollback of aggressive hidden-window unloading:** the 1.0.1268–1.0.1269 memory experiments broke the normal Companion workflow — a hidden Companion was reaped and the configured hotkey (e.g. F4) stopped opening it. We reverted the app code to the stable **1.0.1267** behaviour rather than layering more fixes on an unstable lifecycle.
- **What is restored:** the Companion and lens windows stay available in the normal way (the hotkey toggles the existing Companion window); the hidden-window reaper returns to its previous 5/20 minute timings and protections; the background GGG-account status check and price warmup are back; the blank keeper window is restored.
- **What is kept:** 1.0.1267 Builds fixes (destroy its window on close and release its inactive tab caches), 1.0.1266 tree rendering/memory-speed work and subtle weapon-set colours, plus all earlier price/default/weapon-set fixes. There is no hotkey patch built on the unstable lifecycle.
- **Tradeoff:** idle memory is higher again, as it was in 1.0.1267. Stability and a working Companion hotkey take priority.

## Status: 1.0.1267

Released 2026-12-26.

- **Builds unloads what it isn’t using:** switching away from the passive-tree tab immediately clears its full-tree raster, viewport snapshot and visible canvas (shrinking them to1×1), plus decoded tree artwork and parsed tree maps once pending loads finish. Returning to Tree reloads them on demand.
- **Leaving Items/Gems unloads their caches:** item icon URLs and gem metadata caches are cleared when that tab is inactive, with the same in-flight-load guard.
- **Closing Builds releases the renderer itself:** Builds used to be hidden for fast reopening, so its hidden renderer kept holding the large canvases and page state — this is why memory stayed high with “nothing open”. `closeBuildsWindow` now destroys the window, and reopening creates a fresh one. Smoke measured private memory across the app drop from1688 MB to1519 MB (**169 MB released**) after closing Builds while many other smoke windows were open; Builds reopened and rebuilt the tree successfully. Source smoke also verified the window was destroyed and that clearing/reloading the tree works;0 renderer errors.

## Status: 1.0.1266

Released 2026-12-26.

- **Sharper zoomed-out Builds tree:** the full-tree bitmap budget increased from 8M to 32M pixels (about 128 MB on a maximized 2560-wide window). The old cache was only ~1.3× world resolution, so the ordinary 335% view enlarged a low-res bitmap. A normal zoomed-out view now uses that bitmap only when it is at least as sharp as the viewport; beyond that it renders the crisp viewport from the original art. The cache retains only the active build so these larger rasters do not multiply.
- **Smooth zoomed-in panning without reloading the visible slice:** during any drag or wheel zoom the renderer draws the cached full-tree bitmap at every zoom (previously only up to4×), with the last crisp viewport overlaid where it overlaps. Newly revealed areas are filled from the full-tree cache instead of leaving blank patches. Viewport redraws are debounced—24 drag moves at4.22× produced24 previews and **zero** static viewport rebuilds; pointer-up produced one crisp frame. No mid-drag renderer; no blank-load stutter.
- **Weapon-set style fixed:** removed the thick neon glow rings entirely. Weapon-set nodes now recolour their actual active frame sprite (red/green/blue), so adjacent nodes no longer produce huge overlapping donuts. Connector paths are much thinner/subtler (world line0.46 vs1.05, glow1.15 vs3.4). Legend and tooltip labels unchanged.

## Status: 1.0.1265

Released 2026-12-26.

- **Builds weapon-set passives are now visible and colour-coded:** ordinary allocated passives remain gold; **Weapon Set I is red**, **Weapon Set II green**, and **Weapon Set III blue**, matching Path of Building 2’s `WEAPONSET1/2/3` colours. Both the official-art canvas renderer and the SVG dot fallback draw set-coloured node rings/fills and connectors. The tree legend names each weapon set present, and hovering a set-only passive says e.g. **“Weapon Set II only”** instead of just “Allocated”.
- **All build sources now preserve the separate allocations:** Path of Building 2 `WeaponSet1/2/3` child nodes; Maxroll passive history `{id,set:1}` / `set:2` (including add/remove replay); Mobalytics `passive.weapon_set` (with a normal duplicate overriding the set tag); and SolvedExile `trees.specs[].weaponSets`. PoB share codes/raw XML and Saved Builds use the same parser, so they get the same colours.
- The tree cache key includes weapon-set membership so switching/re-importing builds cannot reuse a stale all-gold render. Normal allocations, combined node counts, ascendancy filtering, art loading and search/hover behave as before.

## Status: 1.0.1264

Released 2026-12-26.

- **Stats/base mode switch now searches immediately:** clicking the inactive **stats** or **base** option saves/restores the appropriate selection, sets exact-base/fractured behavior, and starts a forced exact-selection price check right away. No second click on Search is needed. Clicking the already-active mode is a no-op, and an in-flight older check is superseded.
- This composes with the existing behavior: Base mode pins the exact base and selects every fractured modifier in the fractured family; Stats restores the saved normal roll selection. All prior 1.0.1263 socket-control, 1.0.1262 reservation/base/pseudo, 1.0.1261 unique properties and 1.0.1260 default fixes remain.

## Status: 1.0.1263

Released 2026-12-26.

- **Only one Rune Sockets control:** the price window already has the compact socket-count checkbox/input in the item header. The backend `socket.count` row is now filtered out of the lower property grid for **every PoE2 item** (weapons, armour, jewellery, rares, uniques); it is never rendered as a large “Rune Sockets” stat row.
- **Header socket filter kept functional:** the header checkbox reflects the active `socket.count` row, and clicking it adds/removes `socket.count` from `enabledIds` (instead of only flipping an independent flag). The backend still receives the row for default-on corrupted/over-cap cases and the header minimum input continues to send the typed count. This preserves the old default where socketed/corrupted uniques started with the socket filter active.

## Status: 1.0.1262

Released 2026-12-26.

- **Reservation modifiers always tick:** any eligible explicit/fractured reservation modifier (`#% increased Reservation Efficiency of Skills`, Spirit/Meta/Companion variants, etc.) is ticked by default at every tier, including the F1 6(5–10)% Topaz Ring row. `DEFAULT_ALWAYS_VALUE_ROLL_WORDS` matches `reserv(ation|e|es)` separately from the T5 valuable-rule cutoff. Basic rune/enchant/crafted exclusions still apply.
- **Base mode identifies fractured mods correctly:** the switch now sends an explicit `baseMode` signal through the renderer → IPC → priceCheck. In Base mode the query pins the exact base (`query.type = <base>`) and selects every fractured modifier using its `fractured.stat_…` trade ID (e.g. `fractured.stat_587431675`), never the ordinary `explicit.stat_…` family. This remains true on the very first Search after switching from stats, where the old stats-mode tick keys are still in UI state.
- **Exact base-only in Stats mode stays separate:** toggling the checkbox without the Base switch keeps ordinary explicit-family queries; Stats mode still maps fractures to explicit IDs for comparing ordinary rolls. PoE1 behavior is unchanged.
- **“pseudo” shown only when it really is an aggregate:** single printed modifiers that merely use a pseudo trade ID keep their original text, source colour and tier badge (e.g. `+10 to Dexterity`, `10% increased maximum Energy Shield`, `+8 to maximum Energy Shield`, `+21 to Strength`). A row gets the small trailing grey `pseudo` word only when it combines multiple contributing modifiers, such as cold + fire resistance → `+52% total Elemental Resistance pseudo` or pure + hybrid increased Physical Damage. Trade queries still use the pseudo stat IDs.

## Status: 1.0.1261

Released 2026-12-26.

- **Unique base-stat fields restored:** identified PoE2 uniques no longer skip `poe2PropertyFilterRows`. Unique weapons now show the same normal property rows as other items: Phys./Ele. DPS when applicable, Atk. Speed and Crit. Chance; unique armour/jewellery shows its Armour/Evasion/Energy Shield (and any Spirit) rows. Values use the same quality/headroom calculation as non-unique items.
- **Why it was missing:** upstream Exiled Exchange clears weapon fields on identified uniques in its parser, so Nyxih’s EE2-parity early return left only socket rows for this unique bow. That filter is removed. Nyxih continues to parse the printed values and now displays them.
- **No lost modifiers:** property-consumption filtering is skipped for uniques, so newly added Phys. DPS/Atk. Speed/Crit. Chance rows do not consume the unique’s visible “Adds Physical Damage”, crit chance, leech, rune or other modifier rows. Their T5/default and unique-high-roll ticking is unchanged.

## Status: 1.0.1260

Released 2026-12-26.

- **Requested auto-check rule reinstated:** valuable explicit rolls default-tick at **Tier 5 or better (T5–T0)** for critical chance, critical multiplier/bonus, increased elemental damage, damage-over-time families, attack speed (including gloves), added damage of any type, mana regeneration/on-kill/recoup, rarity, life/resistances, energy shield/defences and Spirit. +Skill/+Spell level modifiers are always checked at the exact printed value regardless of tier. Flasks tick all modifiers.
- **Still all visible for elemental damage:** the separate added Fire, Cold and Lightning weapon-damage rows remain visible and individually selectable beside the Total/Ele DPS summary. Added damage follows the same T5-or-better cutoff as the other valuable families. Physical added damage, weapon attack speed/crit and other property-consumed non-elemental stats keep the restored Exiled Exchange layout.
- **Exact Tier 1 defaults:** every Tier 1 (or better) explicit roll uses its exact printed value even at the low end of its affix range. A T1 `81(80–100)%` roll searches from 81, not from a rounded-down range floor. Reverse/lower-is-better rolls use EE2’s `better` direction and constrain the maximum side at their exact value; inverted stats flip the sign and side correctly. User-edited values still win and Relax remains manually editable.
- **Unique high rolls:** a PoE2 unique roll within 10% of the best end of its band now auto-ticks with its exact printed number, even beside more than three visible rows. Positive rolls near the maximum use an exact minimum; reverse `NegativeRoll` stats near the minimum use an exact maximum; inverted reverse stats flip side/sign using EE2 semantics.
- **Not the 1.0.1258 behavior:** this is selective. Low-tier rolls stay visible but unticked; duplicate per-element resistance pseudos stay hidden; the 1.0.1258 broad unhide/all-tick experiment remains reverted. One-decimal fields and Rapid Buy drag remain.

## Status: 1.0.1259

Released 2026-12-26.

- **Restored Exiled Exchange 2 behavior:** checked upstream Exiled Exchange 2 source at commit `a025aebee21c7cda8076186806df482bba791204`. Its `defaultAllSelected` is `false`; the PoE 2 pseudo preset auto-ticks only its enabled pseudo totals/option rows, and the exact preset auto-ticks explicit rows only at Tier 1–2. The invented “all valuable Tier 5-or-better” auto-check from 1.0.1257 was removed. 1.0.1258’s tick-everything and hidden-filter removals are reverted.
- **Only intentional difference from Exiled Exchange 2:** individual added elemental damage rows are not consumed by the DPS property rows. Separate Fire, Cold and Lightning damage lines remain visible and selectable beside the DPS summary. They are not force-ticked; normal Exiled Exchange defaults apply. Non-elemental weapon stats (physical added damage, attack speed, crit) remain property-consumed as upstream.
- **Restored deduplication and source styling:** secondary per-element resistance pseudos no longer duplicate the total Elemental Resistance row, and Unique fixed modifiers/rune rows, waystone mods, local defence and Spirit collisions, low-level granted skills and allocates follow the restored upstream parity rules. The existing ingame-colour source styling (including Desecrated) is unchanged. One-decimal fields and Rapid Buy drag fix remain.

## Status: 1.0.1257

Released 2026-12-26.

- **PoE 2 Price Check defaults fixed on the real path:** the active pseudo preset previously ticked only pseudo totals. It now ticks valuable explicit rolls at **Tier 5 or better (T1–T5)**: damage, critical chance/bonus, resistances, life, attack/cast speed, mana regeneration/on-kill, rarity, maximum Energy Shield/defences and spirit.
- **Always included:** all skill and spell `+# to Level` rolls are ticked at every tier with the exact printed minimum; **Relax −10%**, widening and fallback never lower them. Flat added damage (fire/cold/lightning/physical) is always ticked because the damage type matters, including on gloves/rings. Flasks tick **every** modifier, enchantments included.
- **One-decimal numbers throughout Price Check:** all computed property roll labels and default number fields use at most one decimal: 19.81 becomes **19.8**, and labels such as Total DPS (461.47) become **461.5**. Crit Chance’s field step is 0.1. Underlying precise roll and search values are retained. User-entered values are not reformatted.
- **Rapid Buy dragging:** its header was missing `user-select: none`, so clicking the title selected text instead of moving the window. The title now behaves as a drag handle; window buttons remain no-drag.

## Status: 1.0.1256

Released 2026-12-26.

- **Price Check roll labels:** computed weapon property values no longer expose floating-point tails. `Total DPS (353.1041379310345)` now displays as **353.1**, `Phys. DPS (67.92413793103448)` as **67.92**, and similar speed/crit values are trimmed the same way. Underlying numeric values and search bounds are unchanged.

## Status: 1.0.1255

Released 2026-12-26.

- **Maxroll modifier units fixed:** Maxroll stores some values as fixed-point numbers. Belmund's Bane's `local_critical_strike_chance: 739` now renders as **+7.39% to Critical Hit Chance**, not +739%. Local mana leech permyriad values are scaled to percentages the same way.
- **Value-aware modifier templating:** fixed and ranged numeric parts now map to the correct stats (e.g. `Adds 1 to 30 Lightning damage to Attacks`, not `1 to 1`), and negative reduced-stat values render as positive “X% reduced …” text. All current Maxroll items now produce zero leftover `(min-max)` placeholders. Since formatting affects stored descriptions, metadata version increments so saved builds automatically refresh through a full re-import.

## Status: 1.0.1254

Released 2026-12-26.

- **Refresh is a real source re-import:** the Refresh button now re-imports the selected build from its original source (tree, skills, items and item metadata) instead of only rescanning folders or patching cached metadata. Local PoB files still reload from disk. Existing saved Maxroll/Mobalytics builds with old metadata are also re-imported in full once when their Items tab opens.
- **Saved-build metadata refresh:** 1.0.1253 fixed Maxroll's recovered implicit/explicit modifiers, but already-saved builds still held the previous item metadata and hydration skipped the refresh. Item metadata is now versioned (`itemMetadataVersion: 2`); older unversioned cached metadata triggers the full re-import once and is then saved. Rage Spiral now displays its implicit **+11% to Chaos Resistance** in existing saved Maxroll builds as well as new imports.

## Status: 1.0.1253

Released 2026-12-26.

- **Maxroll unresolved modifiers restored:** some planner items contain unresolved entries such as `__missing_explicit__1419__` with real stat values. Rage Spiral's `+11% to Chaos Resistance` was stored that way despite being the Amethyst Ring's implicit. Builds now recovers it as the implicit using the supplied item base's implicit definition and resolves other missing modifier text from Maxroll's bundled stat definitions instead of dropping it. Hypnotic Essence's `3% increased Damage with Ambushing Skills` is restored the same way.
- **Raw item imports improved too:** Maxroll raw item text now includes these recovered lines, and the shipped Maxroll metadata records each base's implicit modifier ids.

## Status: 1.0.1252

Released 2026-12-26.

- **Maxroll item previews restored with real defenses:** Maxroll planner items contain structured base `properties` and local modifier values. Builds now calculates final Evasion/Energy Shield/Armour using Path of Building 2's exact local-defence formula (quality is multiplicative; local flat/increased mods and runes included). Doom Skin resolves to Evasion Rating **1058** / Energy Shield **324**; the same formula reproduces Mobalytics' 1433/435 exactly. Existing saved Maxroll planner builds fetch this metadata once automatically.
- **PoB, poe.ninja and SolvedExile item text parsing fixed:** advanced PoB copy tags such as `{tags:…}{crafted}{range:…}` are no longer mistaken for commentary (previously dropped real crafted modifiers). Defense labels are canonicalized (`Evasion` → `Evasion Rating`, `Ward` → `Runic Ward`) so all supported sources use the same trade-style terminology. Literal supplied values stay literal; nothing is fabricated.

## Status: 1.0.1251

Released 2026-12-26.

- **Strict source-only item previews:** Builds shows only data provided by the imported source. For Mobalytics native builds that is the `equipment` payload (final properties, item level, requirements, actual rolled modifier descriptions and their supplied tags); otherwise it is only text literally present in the item block. Nothing is estimated or calculated — removed calculated DPS/PDPS/EDPS, base-data type labels and implicit-text fallback, along with the base-details data and its IPC.
- **Missing stays missing:** if the source does not supply a field, the preview omits it. Trust over completeness.

## Status: 1.0.1250

Released 2026-12-26.

- **Builds item panels now use Mobalytics’ real item values:** the native planner’s equipment data supplies final Evasion/Energy Shield/damage rolls, quality, item level, requirements and actual modifier descriptions. The reported Reckoner Jacket now shows Evasion Rating **1433** and Energy Shield **435** — not the incorrect 998/307 produced by 1.0.1249’s base-data estimates.
- **No invented stats:** removed the 1.0.1249 base-data estimation entirely. Existing saved Mobalytics planner builds fetch this authoritative equipment data automatically when their Items tab is opened; newly imported or refreshed Mobalytics builds include it from the start. Items without this metadata show only the properties/requirements actually present in their item text.

## Status: 1.0.1249

Released 2026-12-26.

- **Builds item previews now use the complete Trade/Price Check item format:** item-class tag, properties and base stats, requirements, item level when present, implicit and explicit modifiers, and DPS stats. Missing structural fields in Mobalytics imports are filled from shipped base-item metadata — e.g. Plate Piercer becomes a Dagger with Physical Damage, Crit, Attacks per Second, requirements and DPS instead of just a title and mod list.
- **Guide commentary is discarded:** long build comments in a PoB item block are not item information and no longer appear in the tooltip. Only real item properties and modifiers are shown.

## Status: 1.0.1248

Released 2026-12-26.

- **Builds item previews match Trade/Price Check:** gear hover cards now use the same shared GGG item-detail renderer and stylesheet (dark framed card, rarity header, item-blue modifiers, properties/requirements/description). Path of Building markup such as `<b>`, `<rgb(...)>` and `{...}` is stripped into readable text; the final guide paragraphs become the description instead of fake modifiers. Long drawn-out mod lists now break into clean actual-mod and note blocks.

## Status: 1.0.1247

Released 2026-12-25.

- **Mobalytics profile build links fixed:** URLs of the form `/poe-2/profile/<author>/builds/<slug>` (and the PoE 1 counterpart) now use Mobalytics’ author-aware `userGeneratedDocumentBySlugifiedName` lookup instead of the featured-build slug query. This fixes the false “could not open that build” message for profile guides and imports their native build variants.

## Status: 1.0.1246

Released 2026-12-25.

- **Filters are always visible:** removed the Hide filters/Show filters button and its collapse state because all filters now live together in the left column. **Search** and **Clear** moved to a centered row at the bottom of that filter column. The right header now starts with Save search + Listings count on the left, with Live and Rapid Buy on the right.

## Status: 1.0.1245

Released 2026-12-25.

- **Trade Search layout fixed:** the Stat Filters block now lives in the left filter column with the other filter groups. Only the compact results header and Listings occupy the right column. All controls stay as in 1.0.1244: Search, Clear, Hide filters, Save search and Listings/count left; Live and Rapid Buy right.

## Status: 1.0.1244

Released 2026-12-25.

- **Simpler Trade Search header:** removed the Layout, Price and Open on site buttons and the league suffix from the listings count. Search, Clear, Hide filters, Save search and Listings/count now sit left-aligned in one line; Live and Rapid Buy stay right-aligned. Only the top-stat filters collapse after a search.
- **Smaller Companion close X:** the top-right hide button is 24px instead of 34px, with the topbar clearance reduced to match.
- **Ancient Vows relic sources:** the Valley of the Titans row now names **Kabala Clan Relic** (random drop from serpent enemies in Keth or The Lost City) and **Sun Clan Relic** (random drop from Sun Clan/hyena enemies in The Bone Pits). Keth, Bone Pits and Lost City steps also state their sources.

## Status: 1.0.1243

Released 2026-12-25.

- **Ogham Manor directions:** the Count Geonor step now says to keep descending to the lowest floor; the direction says to follow the stairs down all three floors and take the Arena lift at the bottom. Candlemass now reads: use the Psalm of Madness at the Grotesque Altar, kill Candlemass, then right-click her Essence for the permanent +20 maximum Life.
- **Permanent stat rewards are mandatory:** maximum Life/Mana/Energy Shield, percentage resistances, Charm Slots, threshold/regeneration choices, tattoo choices and flask-recovery/Kaom-or-Rakiata choices no longer show OPTIONAL. Uncut gems and ordinary gear still do.

## Status: 1.0.1242

Released 2026-12-25.

- **Spirit and point rewards are mandatory:** guide rows with Spirit, passive/Weapon Set/Ascendancy/respec points or point books no longer show OPTIONAL. Point rewards are gold; Spirit stays blue; Uncut Spirit Gems remain neutral optional rewards. Applied in both the Helper and Companion guide, with matching optional-objective handling.

## Status: 1.0.1241

Released 2026-12-25. A batched guide-research update for both games:

- **PoE 1 quest fixes:** The Reliquary now names **The Teardrop**; Safe Passage moves to **The Cathedral Rooftop** and lists the flask reward; The Silver Locket moves to **The Broken Bridge**; duplicate Fetid Pool/Dread Thicket directions removed; Kitava’s penalty includes chaos; Garukhan’s rescue objective is stated.
- **PoE 1 additions:** hidden Chemist’s Strongbox, Reliquary Vault Hoard, Grand Promenade Twilight’s End, Karui Fortress tattoo pack, Vastiri Desert Offering statues, Refinery Tunnels crafting recipe, Ossuary Facetor’s Lens + Elixir of Allure. Tips now cover free Identify, gold respecs, 3.29 socket colours, Covens and Faustus; after-campaign checklist covers Divine Vessel.
- **PoE 2 corrections and specifics:** final Book of Specialisation comes from **Doryani**; Rafe’s Stash gives a level 13 Uncut Spirit Gem; Ring of Statues steps, Cassius loot, Estate hidden-room trigger and Well of Souls Abyss crafting explained. New tips cover Act 1 item-level cap, checkpoint travel/reset and Ctrl-click identify; checklist covers Atlas point sources, Expedition boons and the Martyr point.
- **Finn quick-tip correction:** the Act 1 quick tip now says charm-only, matching the zone guide and live 1.0 result (no Vagrant’s Brew / +10 Life).

## Status: 1.0.1240

Released 2026-12-25.

- **Corrected the Freythorn/Finn reward:** after the King in the Mists, Finn in Clearfell Encampment gives **a choice of Ruby, Sapphire or Topaz Charm only**. Removed the old Vagrant’s Brew / +10 maximum Life claim from the guide and the Act 1 tips card. Guide data version `1.0-guide-nyxih-9`.

## Status: 1.0.1239

Released 2026-12-25.

- **Clarified “Forged in Blood” optional guide step:** it now says exactly what the extra enemy is, where the encounter is and how to open it — pull the pillar switch just outside the sealed room marked **Rite of Blood** in the Mausoleum, use the **Blood Basin**, defeat the **Sanguar Acolyte** for the **Reforging Hammer**, then turn it in to Varric in Clearfell Encampment and use the Crimson Copper at his Reforging Bench. Guide data version `1.0-guide-nyxih-8`.

## Status: 1.0.1238

Released 2026-12-25.

- **Return travel steps fixed:** `Head back…` guide lines can no longer be marked from an earlier visit to the destination. The guide’s source area must have been visited first. Cleared the three premature ticks on Kyro_V (`Head back to town` from Red Vale, and both `Head back to Cemetery` steps from Mausoleum and Tomb).

## Status: 1.0.1237

Released 2026-12-25.

- **Rapid Buy:** names get the full remaining row width instead of being cut early; the default width is now 500 px, measured from the two action buttons (a 3×2 button block). Consecutive rows from the same seller get one subtle shared frame — item-name colors still follow rarity. The window has no fixed size limit and becomes an action-button-only strip at very narrow widths.
- **Tracker catch-up:** after startup, the latest logged area is applied even when the last level-up happened after entering it. Your Grelwood → The Grim Tangle step is now marked automatically.

## Status: 1.0.1236

Released 2026-12-25.

- **Clearer Helper step states:** not-done guide text now uses a lighter brass tint like the Nyxih Helper heading; completed lines stay muted and crossed out. Optional not-done steps get a slightly softer tint.

## Status: 1.0.1235

Released 2026-12-25.

- **Collapse Helper, not vanish:** the minimize button now collapses the existing Helper to just its “Nyxih Helper” header. Click the header to reopen it at the same spot.
- **Manual guide ticks:** click any visible guide row to mark it done (crossed out) or click it again to undo. Automatic evidence (travel and exact Weapon Set point rewards) still applies; clicking does not require waiting for a log event.

## Status: 1.0.1234

Released 2026-12-25.

- **Rename or remove imported builds:** the selected local build now has Rename and Remove buttons in the Builds header. Rename is inline (Enter saves, Escape cancels); Remove asks for confirmation. Source-folder PoB builds are not edited.
- **Build library protection:** the smoke harness now saves and restores the build picker/local-library state, so its repeated `Shadow · Cluster Trap` fixtures no longer accumulate in the real library. The 29 existing fixtures on this install were backed up and removed, keeping `asd`.

## Status: 1.0.1233

Released 2026-12-25.

- **Campaign guide progress:** the existing minipanel guide keeps its layout. Steps proven by observed travel or exact Weapon Set reward lines are marked done with a crossed-out text line. Nothing is inferred from reaching a later area, so an untracked boss objective stays open rather than being guessed.
- **Campaign Review fix:** the review is now only shown outside known campaign zones, so a new character no longer sees the old character's endgame reminder while at The Riverbank.

## Status: 1.0.1232

Released 2026-12-25.

- **Maxroll import packaging fix:** Maxroll planner conversion now uses a compact shipped lookup (`data/poe2/maxroll-game-meta.json`) for base item names, mod text, unique names and gem names instead of the dev-only `data/poe2/game` snapshots. The installed app no longer fails with ENOENT on `base_items.min.json`.
- **Maxroll profiles & guide notes remain:** all profiles import with trees/items/gems, and Mobalytics/Maxroll guide text appears in Notes.

## Status: 1.0.1231

Released 2026-12-25.

- **Maxroll planner imports:** the `https://maxroll.gg/poe2/planner/<id>` share link now imports all its profiles (e.g. leveling phases, live setup, final form) as Tree/Items/Skills presets. Passive histories, equipment stats, runes/charms, skills, supports and guide notes are read from the embedded planner state.
- **Written guide notes:** Mobalytics import now also pulls the authored guide text into the Notes tab (rich-text sections, variant descriptions, equipment/skills/passive notes); Maxroll planner notes (overview and per-profile notes) are included the same way.

## Status: 1.0.1230

Released 2026-12-25.

- **Mobalytics guides without PoB codes:** if a PoE2 Mobalytics guide only exposes native Build Planner variants, Nyxih now fetches those variants and converts their passive trees, equipment text and skill/support gems into the normal build viewer. This fixes the Screamheart Whirling Viper guide — six progress variants, each with its own tree, items and gems. Native planner exports have no calculated stats, and Nyxih says so in the sidebar.

## Status: 1.0.1229

Released 2026-12-25.

- **Listing price clickable:** the displayed price on each listing is now a button that sorts the whole filtered search by price, cheapest first on first click, then toggles descending. It shows the sort arrow/active border. All other sort behavior is unchanged.

## Status: 1.0.1228

Released 2026-12-24.

- **Tree 4 / cross-version rendering fixed:** in-place switching now updates the frame’s aspect ratio for the target tree version and preserves the view’s relative screen centre. Previously the frame kept the old tree’s height, stretching the next version; this is why the 4th tree looked badly distorted.
- **First progress switch is in-place too:** all unique tree versions are prefetched after opening the tree. Switching to a version that is still loading keeps the current canvas (no page rebuild); when it arrives, the tree swaps in place. Removed the last `renderMain` flash from normal tree-progress switches.
- **Updated sidebar label/tab count/legend/aria** in the same in-place pass.

## Status: 1.0.1227

Released 2026-12-24.

- **Smooth progress-tree switching:** changing the Tree preset now keeps the Builds view and tree canvas in place. It swaps to the cached scene for that tree spec and updates only the allocation-dependent view; the previous full `renderMain` rebuild on every tree switch is gone. Warm switches measured 16–40 ms (was ~0.25–0.5 s).

## Status: 1.0.1226

Released 2026-12-24.

- **Older build versions:** tree data is now bundled per version — PoE2 `0_1`–`1_0` and PoE1 `3_25`–`3_30` — so switching between a build's old/current tree specs uses the exact nodes and connectors for that version.
- **Stats stay visible:** switching to a non-active tree/preset keeps the cached stats in the sidebar and labels them as belonging to the builder's active preset.
- **Faster tree switching:** rendered whole-tree bitmaps are cached across switches (within a bounded memory budget), cutting the measured switch time to roughly 0.2–0.5 s.

## Status: 1.0.1225

Released 2026-12-24.

- **Mobalytics import:** paste a public Mobalytics build guide link (featured `/poe-2/builds/…`, `/poe/builds/…`, or profile `/poe-2/profile/…/builds/…`, `/poe/profile/…/builds/…`) and Nyxih reads its bundled Path of Building export for the correct game.
- **Compact Builds header:** the large game tabs are replaced by a small inline PoE 1 / PoE 2 switch. The selected game defaults from Settings; imported builds still auto-select their own game. Remove the tree summary strip; move search next to the selectors and rename Update to `Update build from Source`.
- **Price Checker defaults:** valuable rolls are ticked regardless of tier — spell/damage, +levels, critical chance/multiplier, maximum life, resistances, attack speed, DoT, and added damage on armour.

## Status: 1.0.1224

Released 2026-12-24.

- **Socketed jewel details:** hovering a jewel socket now shows the jewel's name, base type, rarity and modifiers below the socket's allocation state. Verified all 8 socketed jewels in Hexblast dot.
- **Tree summary cleanup:** the mastery count and tree version are plain text separated by a dot; the pill outlines around them are removed.

## Status: 1.0.1223

Released 2026-12-24.

- **PoE1 ascendancy medallions:** use PoB's `DrawAsset` 1.33× scale, fixing the too-small portrait with allocated points outside it. All ascendancy medallions and their nodes render again, with the imported build's chosen ascendancy bright and the others dimmed.
- **Cluster jewels:** PoE1 now builds cluster-jewel subgraphs (small passives, notables, nested sockets and mastery) from the item definitions. The Hexblast dot build's 15 previously missing allocated nodes and 4 cluster sockets now render.

## Status: 1.0.1222

Released 2026-12-24.

- **PoE1 socketed-jewel visuals:** allocated sockets now show their jewel color overlays (red/green/blue/prismatic/cluster), and jeweled sockets with an area effect draw PoB's blue radius rings. Impossible Escape renders its ring at the affected keystone; Thread of Hope's variable ring maps to its named ring size.
- **Builds libraries separated:** dedicated Path of Exile 1 and Path of Exile 2 tabs filter both the saved PoB picker and imported builds by game.
- **Build picker fix:** scrolling the popup no longer closes it, so long file lists can be scrolled and clicked normally.

## Status: 1.0.1221

Released 2026-12-24.

- **PoE1 long connector gaps fixed:** long straight connections now tile the finite connector texture into `ceil(endS)` segments — the same fix already used by the PoE2 tree renderer. This closes the remaining gaps circled on 1.0.1220.

## Status: 1.0.1220

Released 2026-12-24.

- **PoE1 connector art fixed properly:** switched to PoB's actual connector images — the individual single-arc legacy PNGs (`Orbit1..6` + `LineConnector`). The 3_29 `line-3.png` atlas contains a different multi-arc design that PoB does not use and was never going to align.

## Status: 1.0.1219

Released 2026-12-24.

- **PoE1 connector hotfix:** 1.0.1218's projective remap was wrong and made the arcs worse. Reverted to PoB's actual two-triangle affine mapping and restored the legacy connector dimensions that PoB uses (the 3_29 atlas rects are downsampled, shifting arc endpoints away from nodes).

## Status: 1.0.1218

Released 2026-12-24.

- **PoE1 connector art fixed:** the official line/orbit atlas is now mapped with correct projective tessellation, so the tree renders PoB’s gold curved connectors instead of the simplified vector stand-in.

## Status: 1.0.1217

Released 2026-12-24.

- **PoE1 tree art corrected:** mastery nodes now use the official active/inactive mastery icons instead of legacy placeholders, and connectors are constrained to the selected ascendancy with connected orbit-derived curves.

## Status: 1.0.1216

Released 2026-12-24.

- **PoE1 passive tree repaired:** rebuilt from the current Path of Building 3_29 tree data, fixing disconnected/stale nodes, and capped the oversized canvas cache that caused zoom lag. The tree summary bar is now compact.
- **Builds folder selection:** **Locate folder** now chooses a Builds folder; **Auto-detect** rescans the default/community locations; the usual default paths are shown inline. The tree header is reduced to a normal-height strip.
- **Weathered Stone lifted slightly:** neutral charcoal/stone-grey surfaces are a little lighter; no brown cast, with the same muted old-gold accents.

## Status: 1.0.1215

Released 2026-12-24.

- **Weathered Stone now truly neutral:** cool charcoal backgrounds, stone-grey text and small muted old-gold accents. The warm tint was removed from panels, text, glows and button fills; gold stays on headings and small accent borders, with the beveled gradient buttons kept.

## Status: 1.0.1214

Released 2026-12-24.

- **Weathered Stone palette corrected:** near-black neutral charcoal and light stone greys with restrained old-gold accents. The brown wash is gone; the beveled, gold-edged buttons and gradients stay.

## Status: 1.0.1213

Released 2026-12-24.

- **Weathered Stone, retuned from the in-game market:** soot-black and warm brown surfaces, parchment text, gold-edged beveled buttons and bronze highlights, with matching gradients.
- **Trade Search sorting:** sort all results by price from cheapest or most expensive first, and click a modifier to sort the whole search by that stat instead of only the loaded page.

## Status: 1.0.1212

Released 2026-12-24.

- **New official default theme — Weathered Stone:** charcoal stone surfaces with warm grey text, stone-grey buttons and restrained bronze accents. Nyxih Blue remains available in Settings → Appearance.

## Status: 1.0.1211

Released 2026-12-24.

- **Vaal-modified unique stats:** Vaal-adjusted ranges now keep decimal values such as Leech 5.75% or Onslaught 3.4 seconds, including stats whose base value is 1. Truly fixed stats stay hidden.

## Status: 1.0.1210

Released 2026-12-24.

- **Vaal-modified unique stats:** Price Check now shows numeric stats that a Vaal Orb has changed on corrupted uniques. Truly fixed stats stay hidden; some uncommon cases may still be discovered later.

## Status: 1.0.1209

Released 2026-12-24.

- **Price Check improvements:** most items are now recognised correctly with more consistent filters and ranges. Some uncommon items or modifiers may still be discovered and fixed in later updates.

## Status: 1.0.1208

Released 2026-12-24.

- **Signed-stat Relax fix:** negative/discrete thresholds now relax in the permissive direction and floor to the next step. Guarded 42 polarity aliases against double negation. Tests 822/822.

## Status: 1.0.1207

Released 2026-12-24.

- **Signed modifier hotfix:** `Require 3 fewer enemies to be Surrounded` becomes `-3` with bounds `-4…-2` and default `min:-3, max:null`; clearing any automatic max now persists. Tests 821/821.

## Status: 1.0.1206

Released 2026-12-24.

- **Parser hotfix:** an unmet-requirement warning line is no longer parsed as an item’s name; Constricting Command now prices correctly. Tests 820/820.

## Status: 1.0.1205

Released 2026-12-24.

- **PoE2 roll defaults:** EE2 2% exact non-unique floors, 10% pseudo ranges for every PoE2 item class, and 10% range-width non-corrupted unique defaults. Tests 819/819.

## Status: 1.0.1204

Released 2026-12-24.

- **APT unique preset:** fixedStats-aware explicit defaults for PoE1 uniques, metadata-less explicit-row behavior and updated Zana’s Ingenuity regression. Tests 818/818.

## Status: 1.0.1203

Released 2026-12-24.

- **Reliability batch:** APT select contexts, all 11 percent-merges and 5 flag-merges, fixed-value and broad matcher wording aliases, optionized collisions, and PoE1 dictionary audit to 12,881/12,881 concrete matchers. PoE2 dictionary 9528/9528.
- See `Development/CHANGELOG.md`.

## Status: 1.0.1202

Released 2026-12-24.

- **Parity batch:** all 5,483 matcher strings with a trade target now resolve; PoE2 rare/magic defaults use the active pseudo preset; movement-speed pseudo, quality, veiled, caster DPS and physical-DPS defaults were aligned. See `Development/CHANGELOG.md`.
- **Dictionary:** PoE2 **9528/9528**, PoE1 **18459/18459**.

## Status: 1.0.1201

Released 2026-12-24.

- **Resistance pseudos:** added per-element Fire/Cold/Lightning totals as unticked secondary rows and the all-element minimum pseudo (all-res contribution plus lowest individual element total).
- **Wording aliases:** Facebreaker Fire→Physical, Gemini Surge singular wording, and Runic Ward Guard wording (seconds only). Matcher probe now 24 unresolved (8 no trade IDs; 16 optionized/multi-placeholder).
- **Dictionary refreshed:** PoE2 **9525/9525**, PoE1 **18459/18459**.

## Status: 1.0.1200

Released 2026-12-24.

- **APT PoE1 parity batch:** initial rolls use 10% of the roll (10% of range width for uniques, perfect uniques exact); ordinary rare/magic defaults use the pseudo preset; single-source pseudo replacement now applies to PoE1; PoE2 attack-speed/increased-Physical-Damage pseudo rules removed. Details in `Development/CHANGELOG.md`.
- **Version line:** the project returns to 1.0.x patch numbering. The updater allows the one-time semver downgrade from 1.1.19 to this 1.0.1200 release.
- **Dictionary refreshed:** PoE2 **9522/9522**, PoE1 **18459/18459**.

## Status: 1.1.19

Released 2026-12-24.

- **APT PoE1 chaos-resistance parity:** a single explicit, implicit or hybrid Chaos Resistance roll now becomes `pseudo.pseudo_total_chaos_resistance` (never elemental). The rare default selector ticks it for PoE1 except when it comes solely from one crafted modifier.
- **Dictionary refreshed:** PoE2 **9521/9521**, PoE1 **18459/18459**.

## Status: 1.1.18

Released 2026-12-24.

- **Single-source pseudo parity:** a single explicit maximum-Life roll (or mana/ES/attributes/movement/resistance) now becomes the appropriate EE2 pseudo total instead of a raw stat. Attack Speed and Physical Damage remain multi-source because EE2 leaves those rules disabled. A 79 Life rare now previews as `+79 total maximum Life` (min 76).
- **Dictionary refreshed:** PoE2 **9520/9520**, PoE1 **18459/18459**, zero gaps.

## Status: 1.1.17

Released 2026-12-24.

- **Classless Meta Skill Gems:** a `Rarity: Gem` clipboard without `Item Class` is now treated as `Meta Skill Gems`. Its `Level:` is parsed (fixture: 14), its trade category is `gem.metagem`, and descriptive paragraphs no longer become modifiers.

## Status: 1.1.16

Released 2026-12-24.

- **PoE2 current property labels:** `Spirit:`, `Block chance:`, `Runic Ward:` and `Reload Time:` now parse. A printed Spirit total creates a default-enabled Spirit property filter (152 → min 144) and suppresses the redundant `#% increased Spirit` stat row. Block feeds `item.block`, Runic Ward feeds `ward`, and Reload Time is an optional maximum-bounded property.

## Status: 1.1.15

Released 2026-12-24.

- **Tablet roll correction:** tablet modifiers now clamp only the better side — a positive roll sends min = printed roll and no maximum, so better rolls still match (a 26% sample accepts 27–35%). Negative rolls clamp the maximum only. The earlier two-sided clamp was removed.
- **Grants Skill filters:** headerless `Grants Skill:` lines in advanced item text now become enabled skill filters (e.g. Chaos Bolt level 20 → `skill.chaosbolt`). Added regression.
- **Wording:** the flask charge-use line is now aliased; matcher probe is **27 unresolved**, 19 with trade targets.
- **Parser/filter diff documented:** the new audit findings are recorded in `docs/EE2_PARITY_AUDIT.md`.

## Status: 1.1.14

Released 2026-12-24.

- **Final wording-alias batch:** added wind-ground, Opening Blows, flask no-charge and damaged-enemy luck wordings. The matcher probe is down to **28 unresolved** (8 have no trade stat at all; 20 remain). Tablet widening validated live: exact roll sample 0 listings, widen level 1 returns 21.

## Status: 1.1.13

Released 2026-12-24.

- **More wording coverage:** 33 additional one-placeholder templates and 7 fixed-value aliases (No Physical Damage, No Strength Requirement, curse magnitude, Bleeding, Instilled Modifier, additional Curses). Matcher probe unresolved wordings: **77 → 37**.
- **Dictionary refreshed again:** live coverage is now PoE2 **9517/9517** and PoE1 **18459/18459**.

## Status: 1.1.12

Released 2026-12-24.

- **Tablet coverage fixed:** Tablet-class items now select the tablet-specific Gold/Rarity/Experience stat twins (not ordinary-map twins). Tablet modifiers default to the exact printed roll as both min and max, matching the reference exact-roll behavior; widening still lowers the floor. Expanded wording aliases resolve 113 more map/tablet and item modifier lines (matcher misses 190 → 77).

## Status: 1.1.11

Released 2026-12-24.

- **Choice flags corrected and badge removed:** patch-history variants such as `Current` and `Pre 2.x` no longer mark their fixed modifiers as random choices (Twyzel's Physical Damage, projectile and area modifiers are no longer mislabeled). Genuine random option pools remain internally flagged, and the yellow `choice` badge is no longer shown in the price view.

## Status: 1.1.10

Released 2026-12-24.

- **Twyzel local Physical Damage fix:** a matrix trade-id hint for a weapon no longer bypasses the local-aware resolver. Twyzel's `Adds 7 to 15 Physical Damage` now queries `explicit.stat_1940865751` (the local stat) instead of the global `explicit.stat_960081730`, which returned no listings.
- **Dictionary refreshed again:** live coverage is now PoE2 **9515/9515** and PoE1 **18459/18459**.

## Status: 1.1.9

Released 2026-12-23.

- **Reference map defaults:** rare maps start with no explicit or pseudo mod ticked; Item Quantity, Item Rarity, Pack Size and other map-bonus properties are shown unticked and are only sent when ticked. The old automatic map-bonus floors are gone; Builds Trade still imports all rows.
- **Dictionary refreshed again:** live coverage is now PoE2 **9508/9508** and PoE1 **18459/18459**.

## Status: 1.1.8

Released 2026-12-23.

- **Flask quality default:** flasks above 20% quality start with the minimum-quality filter enabled; exactly 20% stays shown but unticked, and explicit caller quality values always win.
- **Dictionary refreshed again:** live coverage is now PoE2 **9505/9505** and PoE1 **18459/18459**.

## Status: 1.1.7

Released 2026-12-23.

- **Mageblood legacy/duplicate preset:** preview shows a `Duplicates` row seeded from the selected legacy lines, and the query uses the reference-style count constraints for duplicate legacy rolls.
- **Dictionary refreshed again:** live coverage is now PoE2 **9504/9504** and PoE1 **18459/18459**.

## Status: 1.1.6

Released 2026-12-23.

- **All EE2 negate matchers resolve:** added the remaining numberless luck/unlucky wordings as presence stats and the Abyssal area-mod wording with its `up to 100%` suffix. The 733-matcher probe now has zero exact misses.
- **Dictionary refreshed again:** live coverage is now PoE2 **9497/9497** and PoE1 **18459/18459**, absorbing 13 additional official PoE2 IDs.

## Status: 1.1.5

Released 2026-12-23.

- **Expanded negated wording coverage:** 49 more area-mod alternate wordings now resolve to their official stats with negated rolls. EE2 negate matcher misses are down from 55 to 6 (the remaining six are binary lucky/unlucky or suffix-only wordings).
- **Dictionary refreshed:** live coverage is now PoE2 **9484/9484** and PoE1 **18459/18459**, absorbing three newly published PoE2 stat IDs.

## Status: 1.1.4

Released 2026-12-23.

- **Second stat-handling audit:** fixes PoE2 class-qualified Flask/Charm durations, Overseer Strongbox/Azmeri and Tower Augmentation selectors, seven negated alternate wordings, and PoE1 all-resistance/attribute hybrid/life-mana pseudo conversions.

## Status: 1.1.3

Released 2026-12-23.

- **Stat-handling re-audit:** every cached official template was round-tripped through the exact resolver for both games. Duplicate alternatives now OR-merge canonical-equal templates (case/optional-plus variants), and the socketed-support resolver respects the item's source family. PoE1 real stat templates all resolve to themselves or an OR-equivalent twin.

## Status: 1.1.2

Released 2026-12-23.

- **Attribute-to-life/mana pseudo totals:** in PoE2, Strength (and its attribute combinations/all Attributes) contributes 2 Life per point to the total Life pseudo, and Intelligence contributes 2 Mana per point to total Mana, whenever the corresponding life/mana stat is present.

## Status: 1.1.1

Released 2026-12-23.

- **Reference property-row defaults:** Block and Runic Ward stay unticked by default; weapon Attack Speed and Critical Chance stay unticked; physical DPS defaults only at 67%+ of total DPS and elemental DPS at 15%+; attack-weapon Total DPS remains ticked.

## Status: 1.1.0

Released 2026-12-23.

- **Reference unique default selection:** uniques with three or fewer resolved groups still enable every row; larger uniques now use the same exact rules as rare items — Tier 1–2 explicit affixes, non-explicit families and always-on pseudo totals. Their remaining rows stay visible and editable.

## Status: 1.0.99

Released 2026-12-23.

- **Clean-state filters:** parsed clean items now send explicit false state filters — `corrupted` for non-map items, `mirrored` and PoE2 `sanctified` for normal/magic/rare items, and `fractured_item` when the item is not fractured. Existing cheap-market and map exceptions remain.

## Status: 1.0.98

Released 2026-12-23.

- **New reference-style default selection:** fresh Price Checks for rare, magic, map and non-unique weapon items now tick only **Tier 1–2 explicit affixes**, all non-explicit stat families, and the always-on pseudo totals (total elemental resistance, total life, remaining uses). Lower-tier explicit rows remain visible but unticked by default. Unique defaults and `defaultAllSelected` are unchanged.

## Status: 1.0.97

Released 2026-12-23.

- **Cluster jewel passive brackets:** passive-count filters now use the established optimal-count ranges: 4 accepts 4–5, 5 is exact, 8/9/2 are exact, and 3/6/10/11/12 are minimum-only brackets.

## Status: 1.0.96

Released 2026-12-23.

- **Flask enchant defaults:** enchant rows on flasks are no longer ticked by default unless the flask has the `Gains no Charges during Effect` enchant. Other flask defaults are unchanged.

## Status: 1.0.95

Released 2026-12-23.

- **Conditional Deflection wording:** the rune wording `…if you haven't Deflected a Hit Recently` now maps to the official conditional Prevent stat and inverts its sign correctly.

## Status: 1.0.94

Released 2026-12-23.

- **Idol of Uldurn:** the Amulet's `increased Spirit` now uses the correct non-Sceptre official stat. A conflicting unique-data stat hint can no longer override a known context selector.
- **The Biting Gale:** `-10% to amount of Damage Prevented by Deflection` is now recognized as the official `Prevent #% of Damage from Deflected Hits` stat, with the negative roll preserved.

## Status: 1.0.93

Released 2026-12-23.

- **Normal Charm defaults:** a normal (white) PoE2 Charm now selects all resolved implicit filters by default, so its effect is part of the initial search instead of being unticked.

## Status: 1.0.92

Released 2026-12-23.

- **Grants Skill context selectors:** Lightning Bolt on Amulets, Blink on Body Armour, and Decompose on Boots now select EE2's exact `skill.*` stat rather than its generic twin.

## Status: 1.0.91

Released 2026-12-23.

- **Non-stacking Rarity context:** the two-line `Rarity of Items found` wording now uses the Body Armour/Gloves official stat twin for those classes and the general twin elsewhere.

## Status: 1.0.90

Released 2026-12-23.

- **Completed the EE2 100%-chance worded aliases:** added the remaining common fixed-value wordings for trigger/charge effects, mana-cost conversion, Infusion interactions, map Breach/Abyss variants, monster charge theft and related stats.

## Status: 1.0.89

Released 2026-12-23.

- **Mana on Kill context:** `Recover #% of maximum Mana on Kill` uses the Shield stat for shields and the Jewel-suffixed official stat for all other item classes.

## Status: 1.0.88

Released 2026-12-23.

- **Charm Slot context:** `Has # Charm Slot(s)` now selects the Belt-specific stat for Belts and the general stat for other items.

## Status: 1.0.87

Released 2026-12-23.

- **More worded fixed-value aliases:** Maim on Hit, Projectiles Fork, Exposure, charge-gain wording, Armour/Evasion damage-reduction wording, Breach/Abyss map chance lines and other EE2 100%-chance wordings now resolve to the official numeric stat.

## Status: 1.0.86

Released 2026-12-23.

- **More context-exact stat twins:** weapon vs non-weapon Attack Speed, Critical Hit Chance, Accuracy and all Attributes; armour vs other defence rolls; Flask/Charm Duration; Overseer Tablet vs general additional Essence/Shrine.

## Status: 1.0.85

Released 2026-12-23.

- **Advanced option text:** a trailing parenthesised option name such as `Amanamu(Amanamu-Ulaman)` is stripped only after exact lookup fails, selecting the official optionized stat instead of a similar option.

## Status: 1.0.84

Released 2026-12-23.

- **Item state flags:** PoE2 items carrying a `Sanctified` line parse the flag and send `misc_filters.filters.sanctified: { option: "true" }`; `Mirrored` items send the matching `mirrored` true filter.

## Status: 1.0.83

Released 2026-12-23.

- **Expanded pseudo aggregation:** Strength, Dexterity, Intelligence, all Attributes, increased maximum Energy Shield, increased Movement Speed and Fire/Cold/Lightning-with-Chaos resistance combinations now map to EE2's pseudo stat ids when multiple sources aggregate.

## Status: 1.0.82

Released 2026-12-23.

- **Context-exact duplicate stat selection:** `#% increased Spirit` now distinguishes Sceptres from other items, `Dazes on Hit` distinguishes weapons from other gear, Body Armour rune `# to Spirit` uses its item-specific rune stat, the random Shrine buff distinguishes Two Hand Maces, and Blinded Presence uses the correct unique-specific stat where EE2 does.
- Remaining same-text official duplicates still fall back to an OR group rather than choosing one arbitrarily.

## Status: 1.0.81

Released 2026-12-23.

- **No more arbitrary duplicate-stat pick:** when several official stat IDs share the exact same text, Price Check OR-merges them in a count group instead of taking whichever ID appears first. This covers context-split twins such as Spirit, Dazes on Hit and Mana on Kill.
- **Worded fixed values:** lines such as `Always Poison on Hit`, `Blind Enemies on Hit`, `Avoid Cold Damage from Hits` and `Gain a Power Charge on Critical Hit` resolve to their official 100% chance stats.
- **Opt-in select-all:** Settings → Price Check now has `Select all stats by default` (`defaultAllSelected`, off by default), wired through to every price check.

## Status: 1.0.80

Released 2026-12-23.

- **EE2-aligned stat matching:** literal numbers in official templates are no longer collapsed into placeholders, so `per 20 Dexterity`/`for 10 seconds`/`100% Arcane Might` resolve to the exact stat instead of another roll with the same shape. Polarity opposites (`increased`/`reduced`, `more`/`less`, etc.) now send the correct negative query bounds.
- **Source-family fixes from the EE2 audit:** veiled prefix/suffix placeholders are recognized as veiled instead of fake Desecrated mods; headerless `(enchant)`/`(added rune)` lines survive advanced headers; Relic explicit mods use the Sanctum family; PoE1 Memories and Sanctified Relics are mapped.
- **Correct category queries:** PoE2 Tower Shields, Crest Shields and Targes use their exact shield categories; cluster jewels search `jewel.cluster`; PoE2 crossbows exclude the Trarthan Cannon ammunition implicit with the EE2-style NOT group.

## Status: 1.0.79

Released 2026-12-23.

- **Greentusk's three-line modifier is now searched:** `— Unscalable Value` is treated as a presence-only roll property, not as a reason to skip matching. The three Parried lines resolve to their single official filter with no numeric threshold and no unmatched rows.
- **Plural game wording matches the official stat:** printed units such as `seconds`, `modifiers`, `metres` and `uses` now try simple singular/plural forms against the official trade dictionary, so items resolve even without a cached unique layout.
- **Fresh official trade-stat coverage:** live audit now shows PoE2 **9477/9477** and PoE1 **18459/18459**, with zero missing or stale IDs.

## Status: 1.0.78

Released 2026-12-23.

- **Price Check reads multi-line items properly:** a data-driven greedy matcher now resolves wrapped modifiers, Timeless Jewel tribute blocks, wrapped runes and other multi-line text against GGG's official stat table. Exact optionized IDs keep their numeric roll bounds, and unmatched text remains visible.
- **Clipboard families stay authoritative:** `(desecrated)`, `(implicit)`, `(rune)` and other annotations resolve only in their family, including across a wrapped stat. A five-mod Heart of the Well and Corrupted Timeless Jewel regression cover the tricky cases.
- **Fresh official trade-stat coverage:** the live dictionaries are fully represented for both games, including four newly published PoE2 Allocates options.

## Status: 1.0.77

Released 2026-12-22.

- **PoE2 passive tree rebuilt from official GGG data + PoB2/GGG art:** official `poe2-skilltree-export` coordinates/connections/orbitX-Y, DDS icons/frames/mastery/backgrounds, textured connector quads, corrected connector orbit indexing and long-line texture tiling, 19 campaign stat nodes around the centre, only the imported build's ascendancy shown/centred with correct Acolyte art, readable allocated-path focus, drag-time crisp refresh, much dimmer unused nodes and inactive mastery glows.
- **Builds & Trade:** SolvedExile gear modifiers restored, flasks sorted before charms, Update button refreshes URL/local builds, Trade stat active/inactive toggles (disabled:true to GGG), Trade opens in front of Builds.
- **Price Check:** T1–T6 attributes and all life/mana leech default-ticked (both games).

### Earlier 1.0.33 changes

- **Rapid Buy highlight fix:** the generated stash search now quotes each word
  separately (PoE ANDs them across lines), handles wrapped tooltip lines, and
  accepts copied roll ranges like `25(21-37)%` and `5(4-6)`. Magic item names
  use the game's blue rather than purple. A sold/expired travel response turns
  that whole Rapid Buy row dark matte red and disables its travel button so it
  cannot be retried or spammed.
- **Builds Skill Gems:** PoB-style 4-column cards with gem icons, attribute
  colours, main-group ★ DPS, and a hover panel with description/tags plus the
  **Uncut Support Gem** level required for supports. Right-click Trade / Copy
  still works.
- **Builds passive tree:** a lightweight dot map with node-kind sizes, gold
  allocated paths, official GGG/PoB orbit positions (including the
  non-uniform 16/40-node orbits) and true same-orbit arc connectors. Wheel or
  − / + zoom from 50–800% (dots and edges shrink/grow with the zoom), drag to
  pan, Reset. Hover name/effect, node search, and a persistent **Highlight
  similar on hover** toggle. No tree artwork is loaded.
- **Builds rail icon:** the Companion rail button now sits directly under
  Companion and shows a compact connected-node tree instead of the Notes-like
  document outline.
- **Companion Settings rail icon:** now a standard gear cog, not slider
  controls.
- **Builds fixes:** right-click Trade classifies PoB items from shipped compact
  base-class maps (the full development game snapshots are not installed);
  accented unique art such as Mjölner now resolves to high-resolution PoE2
  WebP art, and the rough contrast-optimised image scaling hint is gone.

## Status: 1.0.32

Released 2026-12-22.

- **Builds (new window):** auto-detects your installed Path of Building
  library (including PoE1/PoE2 Documents builds, running/installed PoB and a
  remembered Locate choice) and loads saved `.xml` builds from a dropdown.
  The dropdown is the title; Refresh, Locate PoB and Import build share its
  one-line toolbar, with no separate build heading or source/path line. Web
  imports use the neutral **Import from web** label.
  Cached stats fill the left rail; the Items tab uses the compact in-game
  inventory paper-doll with sharp high-resolution PoE1/PoE2 art, hover tooltips, in-game weapon-set
  tabs (I/II, plus III only for Master at Arms) and unlabeled jewel/flask
  rows. PoB codes, raw XML, `pobb.in` and **SolvedExile** links/`SEJ1:` codes
  still import from the book icon on the Companion rail. Right-click any item
  or gem to open Nyxih's Trade Search. See
  [docs/BUILDS.md](docs/BUILDS.md).
- **Trade Search Rapid Buy:** a **Rapid Buy** launcher opens a compact window
  (max 20 rows, item name only) with icon-only controls. Travel to Hideout
  keeps the window open and greys the button while leaving it clickable;
  **Refresh** reruns the same search for fresh listings; each row's Highlight
  icon pastes an automatically generated stash regex from the stats actually
  used for the search (numeric wildcards; pseudo/property fallbacks). Open in
  Trade Search and Close are icon buttons too. See
  [docs/RAPID-BUY.md](docs/RAPID-BUY.md).
- **Trade filter layout:** when Stat Filters are in the stacked (below the
  side filters) layout, a search never auto-hides them; they stay open over
  the listings' left column.
- **War Atlas:** castle numbers now sit inside their circles and each circle
  carries a ring showing its relative strength. Dragging the history slider
  updates the map while dragging, not only when released; nearby hourly
  snapshots are prefetched and cached.
- **Quick Search navigation:** Quick Search has **Back** and **Reset** on both
  pages. Price Check and Add item results have **New search**, which returns to
  the small, fresh Quick Search after clearing filters and results.
- **Price Check fixes:** fractured suffixes now search as explicit stats in Stat
  mode (Base mode keeps the fractured family), unique modifiers such as
  `Spells have +0.1 seconds to Total Cast Time` resolve correctly, and exact
  level/high-roll minimums are no longer lowered after fetching listings.

## Status: 1.0.31

- **War Atlas map polish:** labels stay a readable fixed size, avoid overlapping
  castle nodes and one another, and reveal more as you zoom. Nodes and labels no
  longer just scale up with the map; the map note tells you how many labels are
  hidden until you zoom in.
- **Moving links:** rival links flow, links into an under-attack castle get a
  faster attack animation, and attacked castles pulse.
- **7-day hourly history:** War Atlas builds a one-week hourly timeline from the
  stored five-minute readings. The latest hour updates with the live feed.
- **Live:** a Live/Stale indicator plus a five-minute auto-refresh while the
  window is open and visible.
- **Your account:** type `Name#1234` (or just the name) or let War Atlas pick up
  the account from your Trade/Services login. The tickbox turns auto-detection
  off; your manual name is kept. Your castles get the gold ring and a **Mine**
  filter appears.
- **More API-derived stats:** the summary now shows unclaimed castles, average
  strength and total commanders; faction cards show their average strength.
- **“Not reported” is now “unclaimed”**, matching the missing castle indices.
- Everything in 1.0.30 remains.

## Status: 1.0.30

- **Price Check header:** the item name now sits in the window header where **Price
  Check** used to be. The card header shows the item's own rarity with the same
  check-button style as ilvl; it is checked by default, unchecking it searches any
  rarity, and clicking it immediately reruns the search.
- **Max item level:** a **max ilvl** checkbox and field follow the rarity. It starts
  unchecked, uses the item's item level as its starting upper bound, and can be combined
  with the existing min ilvl.
- **Other rarities:** **Unique**, **Gem** and **Currency** show their rarity as plain
  labels (no checkbox) in the card header; their item name stays in the top bar.
- **War Atlas:** new Path of Exile 2 **Conquerors of Wraeclast** window from the
  Companion rail between Market and Services, with a League dropdown for all four
  variants, the node-link map and rankings. The
  client only refreshes on open or manual action; the five-minute history comes
  from the backend Worker. See [docs/WAR-ATLAS.md](docs/WAR-ATLAS.md).
- **Header alignment follow-up:** the rarity and ilvl checkboxes now sit in a
  fixed column, so Unique/Gem/plain labels no longer shift when there is no
  checkbox; max ilvl and sockets share a second column and there are no dot
  separators left in the card header.
- **High-roll minimums:** a rolled modifier within 10% of its maximum starts
  with the exact printed roll as its minimum when it is T1-or-better, across
  every rarity and item class; uniques count as T1. Lower non-unique tiers keep
  the old headroom, as do pseudo totals, rune rows and stun rows.
- Everything in 1.0.29 remains.

## Status: 1.0.29

- **Filter by Item Stats:** uses each listing's exact modifier stat, so duplicate-label
  stats (for example weapon Critical Hit Chance) match the clicked item; local
  weapon/armour stats are still selected where appropriate.
- **Editable stat rows:** click any selected stat to turn that row into its own search
  field. Type to filter the stat list and choose a replacement; range values stay with
  the row. Click away or press Escape to cancel.
- **Saved-search folders:** the saved pane now opens on folders and root categories.
  Create folders and categories at the top level or inside a folder, move categories
  between folders from the category actions menu, and open a folder to see only its
  categories with a Back button. The folder/category column uses its full width.
- **Trade Search layout:** a single **Layout** button after the league selector switches
  Stat Filters between the right side and below the side filters. The choice is saved.
- **Hotkeys:** keys already used by another Nyxih action ask for confirmation before
  reassigning; the previous action becomes **Not set**. Home, End, PageUp, PageDown,
  Insert, Delete and arrow keys can be set on their own.
- **Update and startup notices:** the update installer now shows progress, the relaunched
  app shows **Starting Nyxih / Nyxih will start shortly**, and a centered Fontin SmallCaps
  **Nyxih is ready** toast appears at the bottom of the game monitor when the game has
  focus.
- **PoE2 Exceptional bases:** the trade index lists **Exceptional Knight Armour** under
  base type **Knight Armour**. Exceptional is a Normal-item state with quality over 20%
  or one extra augment socket. Base mode now adds Normal rarity and the item's
  quality/socket filter automatically and labels the exact base as **Exceptional
  Knight Armour**, so it prices the exceptional market instead of every Knight Armour.
  Currency names such as **Exceptional Verisium** remain unchanged.
- Everything in 1.0.28 remains.

## Status: 1.0.28

- **Saved Searches:** the pane is 20% wider, category confirm/cancel controls
  are icon-only, saved searches have an overflow menu with **Update**, **Rename**,
  **Add Note** / **Open Note** and **Delete**, notes show inline, and saved
  searches can be dragged to reorder or moved between categories. Add/Open Note
  uses the floating Note window (no title field) and saves directly to the
  saved search.
- **Stat filters:** the default AND group is implicit like GGG — no AND label;
  its edit and remove controls sit in the Stat Filters header. Extra groups keep
  their type labels.
- **Listing cards:** each listing's **Filter by Item Stats** button sits in the
  bottom-left corner of its item-art column.
- **Item-stat filters:** local weapon/armour stat twins are preferred where GGG
  has them (for example local Accuracy Rating on weapons), and the generated
  filters now go into the default group and leave the filter panel open for
  editing.
- **Travel to Hideout:** after the hideout request is accepted, Trade Search
  closes automatically and returns focus to the game.
- Everything in 1.0.27 remains.

## Status: 1.0.27

- **Trade Search dragging:** the full top-bar background now drags, including
  the empty stretch between the filters and account button; the input,
  dropdowns and buttons remain clickable.
- **Market Info dragging:** the top-bar background and league label drag; the
  Refresh, Trader and window buttons remain clickable.
- **Trap Rearm filter:** PoE2 trap bases print `Trap Rearm time is 4 seconds`
  while the trade template is singular; it now resolves as a normal implicit
  filter instead of landing in "read but not filterable".
- Everything in 1.0.26 remains.

## Status: 1.0.26

- **Armour defaults:** local flat/increased Armour, Evasion, Energy Shield,
  Ward and Block rolls no longer auto-tick when the printed defence property
  already covers them. They remain available to select manually.
- **Life source handling:** a single source-specific PoE2 life roll (desecrated,
  crafted, fractured) searches pseudo total Life so it compares with ordinary
  life items; a single explicit life stays plain, and multiple life rolls still
  aggregate.
- **Desecrated look:** desecrated mods use normal mod text colour with a subtle
  green edge fade like the in-game tooltip instead of a strong green outline.
- Everything in 1.0.25 remains.

## Status: 1.0.25

- **Sign-in window hardening:** GGG/provider sign-in popups are now normal
  closable taskbar windows with a Nyxih banner and Close button, instead of
  always-on-top hidden windows. Sign-in pages are also blocked from handing off
  to external apps through custom protocols. Nyxih does not touch the Steam
  client or its credentials.
- Everything in 1.0.24 remains.

## Status: 1.0.24

- **PoE2 rare weapon DPS:** Total, Physical, and Elemental DPS now match GGG's
  trade values. The previous calculation double-applied local physical damage
  and did not normalize the physical property to the trade site's 20% quality
  convention.
- **Modifier sources:** crafted, desecrated and fractured PoE2 mods keep their
  own trade stat families instead of being converted to plain explicit stats.
- **Weapon defaults:** rare/magic weapons now default to their basic DPS/attack
  speed/crit rows plus `+levels` and additional-projectile mods; caster weapons
  and Foci default to spell damage, cast speed and spell crit. Per-game weapon
  families classify PoE1 and PoE2 separately.
- Everything in 1.0.23 remains.

## Status: 1.0.23

- **Additional-arrow rune fix:** `Bow Attacks fire an additional Arrow` now
  resolves to the rune stat `Bow Attacks fire # additional Arrows` (value 1)
  instead of appearing as read-but-not-filterable.
- Everything in 1.0.22 remains.

## Status: 1.0.22

- **All fixed-layout uniques local:** the 21 PoE2 names that previously had no
  local layout now have bundled data. Seven variable-option uniques remain
  item-driven and never use the live lookup; Tabula Rasa has no mods. Advanced
  copies still use their copied headers.
- Everything in 1.0.21 remains.

## Status: 1.0.21

- **Unique data audit:** PoE1 unique modifiers are complete in the local
  database. PoE2 now reuses same-name mod data for newer base variants and
  caches failed layout lookups for six hours, so rare uniques do not repeatedly
  spend GGG search/fetch budget.
- Everything in 1.0.20 remains.

## Status: 1.0.20

- **First-time Price Check for uniques:** the bundled unique modifier database
  and copied advanced tooltip headers are used immediately; the live GGG
  unique-layout lookup is now only a fallback.
- Everything in 1.0.19 remains.

## Status: 1.0.19

- **Trade Search sorting:** new searches keep the active sort, including
  Physical DPS; sort clicks made while a search is loading now queue instead of
  being silently dropped. Level and price filters are preserved.
- Everything in 1.0.18 remains.

## Status: 1.0.18

- **Leaner item details:** the add-on panels now show only **What it is** and
  **Effect**. How to use, Where to find it, Mechanics and the long wiki
  disclaimer are gone; the small wiki source link stays for attribution.
- Everything in 1.0.17 remains.

## Status: 1.0.17

- **Search flicker:** pressing **Search** no longer flashes a bare item-only
  card or jumps the popup height. The current item, filters and listings stay
  visible until the refreshed preview/result arrives.
- Everything in 1.0.16 remains.

## Status: 1.0.16

- **Listing order:** mixed-currency Price Check listings are now ordered by
  poe.ninja's current market rates instead of the raw number in the listing.
  A 1 Divine listing is valued at ~19 Chaos, so 3–5 Chaos listings correctly
  appear before it.
- Everything in 1.0.15 remains.

## Status: 1.0.15

- **Fixed-value mods:** trade stats whose clipboard text includes a roll count
  but whose trade wording is fixed (for example Ritual Tablet's “allow
  rerolling Favours 3 additional times” vs the trade stat “an additional
  time”) now resolve as presence filters instead of “Read but not filterable”.
- Everything in 1.0.14 remains.

## Status: 1.0.14

- **Tier markers:** Price Check prefix/suffix tier labels now use the same
  normal font and baseline as the stat text after them. The `P13`/`S9` markers
  no longer look larger or raised, and remain normal weight.
- Everything in 1.0.13 remains.

## Status: 1.0.13

- **Tier markers:** the prefix/suffix tier labels in the Price Check filter
  list (`P13`, `S9`, etc.) use normal letter weight instead of bold. The tier
  numbers themselves are unchanged.
- Everything in 1.0.12 remains.

## Status: 1.0.12

- **Trade Search controls and stats:** the Trade Search buttons now sit above
  the Listings count, Enter runs the search from filter inputs and
  autocomplete selections, clicking a modifier sorts locally (no more
  "Unknown short key" from server sorting), and a per-item **Filter by Item
  Stats** button fills every item modifier into a new AND group.
- **Readability:** currency names use Fontin SmallCaps; GGG item cards and the
  compact Price Check number keep their Fontin styling, while the rest of the
  UI keeps the existing app font. Compact Price Check listing prices use a
  14px number and 13px currency label with full currency names, the smallest
  body labels are at least 13px (Regex
  Builder included; compact listing metadata stays 12px), the Price Check
  heading is 17px in the normal title colour, and item titles are 17px.
  Corrupted listings use a small red **C** before a tightened ilvl/time tail.
  The GGG
  sign-in window now shows an orange reminder that Nyxih closes it
  automatically after login.
- **Memory:** hidden panels now release their renderer processes after 5–20
  minutes of disuse, and stale hidden sign-in windows after 2 minutes. Active
  login windows, the incoming-request popup and windows with a live search are
  never reaped.
- **Tray menu:** the redundant **Open Nyxih** entry is gone; clicking the tray
  icon still opens Companion.
- Everything from 1.0.11 remains: verified PoE 1/PoE 2 login, the visible
  character-page/overview flow, and the prior Compact Price Check, lens,
  hotkey and Live Search improvements.

## Status: 1.0.11

- **PoE 2 login/character fix.** After the OAuth callback, the visible login
  window loads the account characters page (overview fallback) and lets GGG populate its character cache;
  the hidden reader never loads the overview. Login waits for the character
  list (with a 20-second grace period) before closing, so the account view no
  longer stays on "Waiting for GGG login..." or shows a logged-in account with
  no characters. The site's DPoP character API remains as a refresh/fallback
  and preserves an existing cache on 403. Legacy profile verification and
  account/session identity matching remain in place.
- Everything from 1.0.10 remains: compact text prices, hideable N lens, F1–F24
  and Shift+letter hotkeys, Live Search popup controls and identity-verified
  GGG login.

## Status: 1.0.10

- **Compact Price Check prices are text now.** Price Check listing rows show
  the GGG-style short currency text from the preview (`5 Divine`, `125 Chaos`,
  `2 Exalted`) instead of tiny coin icons, at the Services card's number size
  (17px). The wider GGG detail cards and bulk header keep their coin icons.
- **The N lens is hideable.** **Settings → Companion** has **Show the floating
  N icon**. The **Open / hide Companion** hotkey still opens Companion when the
  lens is hidden, and its label makes that job clear.
- **Hotkeys accept more keys.** F1–F24 can be set on their own (for example F5)
  and Shift+letter bindings such as Shift+D are accepted instead of being
  converted to Control+Shift+letter.
- **Live Search popup controls work.** The compact live window now takes focus
  when clicked, its whole header drags it, and its buttons (including close)
  respond.
- **GGG login is identity-verified for fresh accounts and providers.** A cookie
  or redirect is no longer proof: Nyxih checks the authenticated profile
  endpoint, matches that account (and every character row) to the session, and
  only then marks the account logged in. The legacy login page's anonymous
  `POESESSID` no longer skips the real legacy sign-in. Steam/Epic HTTPS
  redirects and tracked auth popups are allowed, and the window closes when both
  required sessions are verified. See
  [docs/GGG-LOGIN-VERIFICATION.md](docs/GGG-LOGIN-VERIFICATION.md).
- Everything from 1.0.9 remains: clean Send request dialog, green Companion GGG
  button, Nyxih Blue blue buttons with currency-tone highlights and semantic
  action colours, in-game currency/rarity colours and the prior fixes.

## Status: 1.0.9

- **Cleaner buyer request dialog.** Clicking **Request** now opens a compact Send
  request dialog with only the seller/item details, **Send request** and
  **Cancel**. The raw whisper, request code, one-click explanation and **Copy
  whisper** button are gone; sending still performs the same single whisper, and
  the automatic clipboard fallback remains only for a failed direct send.
- **GGG account is green in the Companion.** The logged-in `GGG: <account>`
  top-bar button now uses the matte green status colour instead of brass.
- **Actions read at a glance.** Services positive/acceptance actions (Request,
  Send request, Accept, Invite, Mark done, I got the service, Post review) use
  matte green; Decline, Cancel request, Delete and Unlink use matte red; generic
  buttons keep the theme colour.
- **Currency and rarity colours match the game.** Currency amounts and labels
  everywhere use the in-game currency tan (`#a99c80`) — Price Check, Services,
  Trade/Live Search and Market Info — and Price Check's compact listing prices
  now use the same 17px number / 16px coin size as Services listing cards.
  Dark themes and the fixed trade cards use the
  in-game rarity palette (magic `#7996fc`, rare `#fcdf54`, unique `#ee6815`),
  and currency item names use the currency tan.
- **Nyxih Blue:** matte blue buttons, in-game currency-toned highlights, matte
  orange warnings/AFK, matte green positive/acceptance actions and matte red
  decline/delete/negative actions. Other themes keep their own button and
  highlight colours, and the saved theme id is unchanged.
- Everything from 1.0.8 remains: checkable Price Check quality, PoE 2 unique
  jewel handling, Pale OCR/affinity fixes, preserved corrupted flags and
  single-flight Alt+S screen checks.

## Status: 1.0.8

- **Price Check quality filter (1.0.8).** Quality now has its own checkable
  control next to ilvl (`Qlt.` + editable minimum). It is sent in the correct
  trade filter group — PoE 2 `type_filters.quality`, PoE 1
  `misc_filters.quality` — so it actually narrows the search. This matters most
  for flasks and other quality-sensitive items at league start.
- **PoE 2 unique jewels handled reliably.** The unique-jewel list resolves to
  the correct Jewel bases, including Pale Sovereign's Demand, Against the
  Darkness, Flesh Crucible, From Nothing, Heart of the Well, Megalomaniac,
  Prism of Belief, Grand Spectrum, Heroic Tragedy, Split Personality, The
  Adorned, Undying Hate and Voices. OCR names that drop or curly-change
  apostrophes are repaired to the official name, and runtime-only jewels no
  longer spend an extra live search/fetch to build a layout (so they do not
  burn trade rate budget). Pale's affinity grants are treated as unique explicit
  mods (not runes), and OCR now preserves the Corrupted flag — previously a
  corrupted Pale was priced against uncorrupted listings. Pale itself defaults
  to both corrupted and uncorrupted copies because the affinities, not the
  corruption, set its value.
- **Calmer rate-limit feedback:** GGG's short 3-searches-per-5-seconds account
  throttle is waited out silently instead of showing "Budget full"; only a real
  GGG block or a long wait shows the warning.
- **One screen snip, one search:** Alt+S screen checks are single-flight. A
  queued selection can no longer launch several price checks at once (which had
  consumed the short GGG search throttle in under a second).
- Everything from 1.0.7 remains: instant travel, reliable account characters,
  local session persistence/cleanup, Companion-driven Services identity, inline
  travel/sold feedback, green Trade account label and focus-aware AFK clearing.

## Status: 1.0.7

- **1.0.7 — reliable login, instant travel, and a cleaner Services identity.**
  GGG login now establishes the legacy trade session and the new-site character
  session in one flow, so **Travel to Hideout** appears on listings again. The
  account view loads characters from the GGG account overview page (its
  reliable character source) and remembers the account/session locally; logout
  clears both realms' cookies, storage and the cached account record.
- **Travel feedback:** travel status appears directly under each listing's
  action buttons. Items already sold mark the travel button grey and show
  "Item is already sold." for five seconds.
- **Services identity** now follows the character selected in the Companion GGG
  account view, displays the GGG account name and that character's exact
  level/class, and no longer has Display name or Show-level fields.
- **Presence and colour polish:** Services clears a stale Client.txt AFK state
  when the game window regains focus, and the logged-in Trade Search character
  uses the same green as Services.
- 1.0.6's earlier fixes remain: GGG website-session character loading, central
  GGG account view, no backend host or Contact IGN in Services, shorter Trade
  Search header with a visible account label, Price Check scroll/outage fixes,
  deeper Client.txt discovery, and no manual/Client.txt character fallbacks.

## Status: 1.0.6

- **One GGG login, a real GGG account view and GGG-only character lists (1.0.6).**
  The Companion top bar has one **GGG** button: it reads `GGG Login` when logged out
  and `GGG: <character>` when logged in. Clicking it opens the new **GGG account**
  view with **Refresh characters**, **Log out**, an Auto/manual character dropdown,
  and a separate **Locate Client.txt…** control (Client.txt stays for the campaign
  guide and presence only). Logging in opens GGG's own secure login window; before
  every login Nyxih clears GGG cookies, storage, cached pages and saved characters,
  so GGG always asks for credentials and an old account cannot be reused. The PoE 2
  login now uses the site's `/login?redir=/` flow that actually reaches GGG's login
  page. Trade Search and Services show the current character name in their headers
  (or a **Login** button that opens this Companion view) and have no login/logout
  controls of their own. Character pickers come only from the live GGG account list,
  limited to alive characters in the running game's current league — the 7-vs-4
  problem was old Client.txt history masquerading as the account list, and that
  fallback is gone from the pickers. Login completion is read from the GGG
  website's own signed-in session/character cache, so it works even while GGG's
  internal API is behind a Cloudflare challenge. Client.txt discovery for
  non-Steam installs checks Epic manifests, App Paths, every fixed drive and a
  bounded background search for custom folders.
- **1.0.6 polish:** Services identity no longer shows the backend host or asks for
  Contact IGN, and its **Login with GGG account** button brings the Companion
  account view to the front. Trade Search's auth label is no longer cut and its
  search field is capped. Price Check keeps the listings scroll position when a
  listing detail opens, and Cloudflare challenge pages during a GGG outage are no
  longer misreported as a rate limit.

## Status: 1.0.5

- **Link identity view cleanup + real GGG account switch (1.0.5).** The Services
  Link identity window no longer has its own Log in / Switch buttons — GGG
  login is handled from the Companion. The cramped GGG row is now readable, and
  Client.txt fallback characters are labelled `· Client.txt`. **Log in / Switch
  GGG account** now clears **all** GGG sessions and saved characters first, so
  GGG's shared login can't silently re-authenticate the previous account; the
  login window asks for credentials again.

## Status: 1.0.4

- **One GGG login in the Companion top bar; fresher character lists;
  old/removed characters cleared (1.0.4).** The Companion header now has a
  single **GGG Login** button that shows the logged-in GGG account (on PoE 1)
  and logs in or switches account for the current game; Trade Search, Live
  Search and Services all use that same login. Opening Link identity now always
  re-checks GGG, the login poll continues even if the modal was closed, and
  **Switch GGG account** is shown whenever a GGG status exists. Services keeps
  only the current, freshly fetched GGG characters for a logged-in realm —
  old manual/fallback characters are dropped — and GGG rows marked deleted or
  removed are filtered out.

## Status: 1.0.3

- **Services character list follows the running game; fresh GGG login + Switch
  GGG account (1.0.3).** With Path of Exile 2 running, the Link identity and
  Post new character dropdowns now show **only PoE 2 characters** (and only
  PoE 1 characters when PoE 1 is selected). Logging in for GGG characters always
  starts a fresh GGG login for that game, so an old account's list can no longer
  be shown; **Switch GGG account** replaces a stale session and clears the old
  characters immediately. The newest default is chosen from the running game's
  list, and Client.txt/manual fallback no longer mixes into a realm with a GGG
  list. Everything from 1.0.2 (GGG character dropdown, saved roster, manual and
  Client.txt fallbacks, Locate Client.txt) remains.

## Status: 1.0.2

- **Services identity: GGG account characters + Character dropdown (1.0.2).**
  The identity window loads the characters on the logged-in GGG account and
  shows them in a **Character dropdown** (name, class, level, realm from GGG's
  account APIs: PoE1 `character-window`, PoE2 `pathofexile2.com` account API),
  with **Log in to Path of Exile / Path of Exile 2** buttons when a session is
  missing. Every recognised character is saved to a local roster, and **Post
  new → Character shown to buyers** lets you pick which saved character Nyxih
  uses (or leave it on Auto for the newest one). **Link identity** works in one
  click once a valid character is selected; it never sends missing/invalid
  values. Fallbacks remain: the latest Client.txt level-up anywhere in the
  recent log (scanning beyond the campaign tail; changing areas alone writes no
  character or level), a first-time manual Character + Level entry saved to the
  roster, **Refresh from Client.txt**, and **Locate Client.txt…**. Non-Steam
  installs are also found via standalone GGG folders, other drives, Windows
  uninstall entries and the running game's own folder.

## Status: 1.0.1

- **Price Check: 20 listings up front, no Load more (1.0.1).** The first check
  now fetches **20 listings** in two parallel ten-listing batches — the familiar
  Awakened-style first page. There is no Load more button: the fixed ten-row
  listings area scrolls through all 20, and short results still keep blank
  space. The popup opens at the same height with or without prices (38px shorter
  now that the Load more row is gone).
- **Trade Search: fixed card colours + per-zone translucency (1.0.1).** Listing
  cards keep their GGG dark-tooltip palette (white text, PoE blue/gold/prefix/
  suffix/rune/rarity colours, fixed borders and actions) in **every app theme**;
  light themes no longer darken the card text. The middle item-tooltip column
  is 30% see-through (`rgba(0, 0, 0, 0.70)`) and the item-art and
  price/buttons columns are 50% see-through (`rgba(0, 0, 0, 0.50)`), so the
  Trade Search panel behind tints each zone. On the right, the price, seller and
  “listed …” text now use the old “Negotiable Price” brown, with the label in a
  slightly weaker brown; the fee stays a brighter gold.
- **Services New request popup:** the **Invite** button is now green instead of
  the Services gold; Decline stays red.

## Status: 1.0.0

- **Nyxih 1.0.0 — first stable release (2026-12-17).** The campaign companion,
  overlay, Price Check, Trade Search, Regex tools and the Services listing
  board are out of the 0.x line. 1.0 includes the recent polish: simpler
  **Post new** Services forms, seamless in-place Price Check **Load more**, and
  **black Trade Search listing cards**. See [docs/1.0.0.md](docs/1.0.0.md) for
  the 1.0 documentation, [NOTICE.md](NOTICE.md) for licence/credits,
  [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).

## Status: 0.110.10

- **Services Post new form simplified (0.110.10).** “Post a service” is now
  **Post new** everywhere, and opening it uses the category/subtype selected on
  the left (Trial carry, Bulk exchange, etc.; switching type starts a clean
  draft). **Trial/Boss** drop the Listing block: the boss/trial dropdown value
  is the card title, **Details** holds the target, **Loot rule** (default
  **Carry keeps loot**), Open spots, optional **Extra info** and Price +
  Currency; blank Extra info shows “Message the seller for details.” **Leveling /
  Map / Challenges / Other** keep Title + Details (target, open spots, optional
  Extra info) + Price, with no Description or Loot rule. **Crafting** keeps its
  fields; **Bulk** keeps Bulk exchange details plus Price + Currency, with
  optional Title/Description (blank title falls back to the Bulk item, blank
  description to Listing notes or the friendly line). Game & League are a
  separate card; **Publish listing** is now a large matte-green button under
  the live preview card. The sidebar’s online row is just “Services online”,
  and the empty-state `+` icons now match their button text.
- **Price Check Load more is seamless (0.110.10).** Clicking **Load more** now
  appends the next 10 rows directly into the fixed listings area (scrolling to
  show the new rows), keeps the window height and existing rows/expanded rows
  untouched, and does not redraw the popup, show the header spinner or refit the
  window. The label is just “Load more”, centered in the button.

## Status: 0.110.9

- **Price listings keep their default height (0.110.9).** Normal item results
  now reserve the full lower area — **10 collapsed listing rows + the Load 10
  more row** — from the first stats preview onward. The window opens at that
  height, short/empty results keep blank space inside the LISTINGS card below
  their rows, and prices arriving no longer shrink or grow it (the item icon
  slot and the "X buyable now" commerce row are reserved too). Clicking **Load
  10 more** keeps the same window height: bonus rows scroll inside the fixed
  list while the button stays below it. Manual builder, bulk/currency cards,
  Compare and other popups keep auto-height.

## Status: 0.110.8

- **The item/stats preview now actually reaches the window (0.110.8).** The
  price-check IPC handler was declared as `async (_event, payload)` while its
  preview callback used `event.sender`; the resulting `ReferenceError` was
  swallowed by the client's preview try/catch, so **no preview event was ever
  delivered** to the real price window. That is why the window kept showing
  "reading the item…" until prices arrived (or the loading timeout) despite the
  timing changes. The handler now takes `event`, so the item-only and full
  previews arrive: in a real normal-path check the window was ready **286 ms**
  after `price-begin` (`readyByTimer: false`) with the item/stats preview, no
  loading card. With the ~150 ms copy that's ~0.45 s from hotkey to window,
  before the trade fetch finishes. Includes the 0.110.7 magic-dagger
  base/implicit/local-crit fix.

## Status: 0.110.7

- **Magic weapon base, implicit and crit-twin fix (0.110.7).** Magic items
  copied without a separate base line (e.g. `Wicked Obsidian Dagger of Menace`)
  now resolve their base (`Obsidian Dagger`) before base implicits and stat
  twins are classified. The Obsidian Dagger bleeding implicit is recognised as
  a **base implicit** (pins the exact base; no longer listed as "read but not
  filterable"), and the `15% increased Critical Hit Chance` suffix uses GGG's
  **local weapon** crit stat (`explicit.stat_2375316951`) instead of the
  identical global twin. A live check of the user's dagger now returns 10
  listings / 360 total with no unmatched mods.
- **First-press loading flash fixed (0.110.7).** The hidden price renderer is
  woken while the clipboard copy runs, the readiness wait is capped at 40 ms
  instead of waiting on a hidden-window animation frame, and the window no
  longer waits for the fit round-trip before showing. The fallback loading
  reveal moved from 600 ms to 1500 ms (last resort only), so the full-height
  "reading the item…" card no longer appears before the item and stats.

## Status: 0.110.6

- **No loading flash before the item (0.110.6).** The 140 ms readiness fallback
  was revealing the full-height Price Check window with "reading clipboard…"
  before the item preview had finished fitting. That loading card was the
  slowness the user saw — the clipboard copy itself is 95–191 ms. The short
  fallback is removed; the window now appears only once the item and its stats
  (raw copied stats first, then filters) are painted and fitted. Main's 600 ms
  timeout remains only as a last-resort safety net, and the loading label no
  longer says "reading clipboard" for a hotkey copy that has already finished.
  Prices still fill in when the trade site answers.

## Status: 0.110.5

- **Item + stats first, prices fill in (0.110.5).** Price Check now opens on the
  **parsed item itself** as soon as it is copied and read locally: the window,
  item card and its raw copied stats appear immediately, with a clear loading
  row for filters/prices. When the local filter preview is ready the stat rows
  replace the raw list, Search shows **Searching…**, and listings show
  **Fetching live listings…** until the trade site answers. Local preview no
  longer waits for the search-budget cooldown, and background chaos-rate
  exchange lookups run on their own request lane so they cannot sit in front of
  a search. Prices are still GGG round-trips — search + fetch took 2–4 s in the
  real logs — but they no longer hold up the window, the item, or its stats.
  Earlier 0.110.4 measurements covered popup appearance with a mocked result,
  not the loaded listings; 0.110.5 fixes the experience the user was seeing.

## Status: 0.110.4

- **Price Check display is snappier (0.110.4).** The popup opens as soon as the
  painted item preview (or first result/manual card) is fitted, instead of
  waiting on a fixed 150 ms readiness timer. The hidden price window is
  pre-warmed after startup warm-up, window ownership now runs alongside the
  copy step, result resizing is immediate, and unrelated state broadcasts no
  longer rebuild the open popup. In the smoke harness (mocked result, no copy
  or network) the second open dropped from **164 ms to 56 ms** and the first
  open from **301 ms to ~220 ms**; on a real launch the first check also skips
  the hidden window's boot. Search/network behaviour and rate limits are
  unchanged. That measurement covered popup appearance, not loaded listings;
  see 0.110.5 for the immediate item/stats first paint while prices load.

## Status: 0.110.3

- **One clean window edge, no duplicates (0.110.3).** Opaque panels —
  Companion, Price Check, timer, Search, Services, Market, Regex
  Builder/Palette and Favourites — now use square outer edges instead of
  rounded CSS shells over rectangular windows. The native window-region
  experiment from 0.110.1/0.110.2 is removed (it drew dark borders on
  Windows); square outer edges give one consistent edge with no duplicate
  corner and no backing halo. Transparent panels (Compare, tasks, lens, live
  popup, incoming request) keep their rounded shells. Appearance stays
  collapsed by default (0.110.2), and the original divider + collapsible colour
  controls (0.110.1) remain.

## Status: 0.110.2

- **Appearance is one closed row until you open it (0.110.2).** Settings →
  Appearance now collapses the whole theme menu and colour controls into a
  single compact row that still shows the current theme. Click it to open the
  15 themes and the optional **Customise colours** part inside. Picking a theme
  keeps Appearance open; leaving and reopening Settings starts collapsed again.
  The original divider and nested collapsible colour controls from 0.110.1
  stay; window edges were simplified to square outer edges in 0.110.3.

## Status: 0.110.1

- **Divider kept on every theme; colour controls tuck away (0.110.1).** All 15
  themes now keep the original blue→green Nyxih `div.png` brand divider
  unchanged — the light-theme grey filter is removed. **Settings → Appearance**
  now keeps the four-role colour customiser behind a collapsible
  **Customise colours** panel: closed by default when no custom role colours
  are stored, so the 15-theme menu stays compact; it opens automatically when
  saved overrides exist, and **Reset all** clears the colours and collapses it
  again. Click the row to open or close it any time. Opaque windows initially
  got a native rounded window region here; 0.110.3 replaced that with square
  outer edges after the shaped region drew dark borders on Windows.

## Status: 0.110.0

- **15 premade matte themes + role colour controls (0.110.0).** The old custom
  colour wheel is gone. **Settings → Appearance** now offers 15 hand-built
  themes: five light (**Samaritan**, **Paper & Ink**, **Porcelain**, **Sage**,
  **Frost**) and ten dark (**Nyxih Blue** default, **Graphite**, **Noir**,
  **Warm Brass**, **Wraeclast**, **Amethyst**, **Ember**, **Forest**, **Copper**,
  **Wine**). **Samaritan** is the white / charcoal / signal-red reference theme:
  paper surfaces, ink panels, matte red accents and a dark rail. Every window,
  popup and the overlay follows the selected theme live. Each theme can be
  tuned through four roles — **Titles & headings**, **Body text**, **Buttons**
  and **Highlights** — with a 16-colour premade matte palette and an
  **Intensity** slider that blends the picked colour toward the theme default.
  Button labels flip to readable ink automatically; highlights drive accent
  labels, links, focus, active rail icons, selection and glow. Reset one role or
  all; switching themes clears role overrides. Old **Custom colour** selections
  migrate to Nyxih Blue and old light/ivory selections to Samaritan. All
  surfaces plus the game colour family (item mods, rarity, tiers, elements) are
  tokenised so light themes stay readable in Price Check, Trade Search,
  Services, Compare, Regex Builder, Notes, the campaign guide and modals.
  Full theme table, controls and migration:
  [docs/THEMES.md](docs/THEMES.md).
  Screenshots: [Samaritan](Documentation/media/theme-samaritan.png) ·
  [Appearance](Documentation/media/theme-settings.png) ·
  [15-theme gallery](Documentation/media/theme-gallery.png).

## Status: 0.109.0

- **Saved regexes reopen in the Regex Builder (0.109.0).** Click the regex icon
  on a saved Regex row (or **Edit → Open in Builder**) and the Builder loads
  the settings it recognises from the saved string: category, base, rarity,
  tier/revives, thresholds, tablet/logbook options, flags, sockets,
  wanted/avoided modifiers and custom text. It infers the game profile too, so
  a PoE 1 map regex opens correctly while the app is on PoE 2. While editing,
  the header shows **Editing saved regex** and **Update regex** rewrites the
  same file (renaming/moving it when name/category change); **Start new**
  resets to the normal Save flow. Unrecognised terms are kept unchanged rather
  than dropped. Example: *Waystones Maps · Juicy rare maps* opens as Waystone /
  Rare / rarity 50 / pack 20 and rebuilds byte-for-byte. See
  [REGEX-BUILDER-ROUNDTRIP.md](docs/REGEX-BUILDER-ROUNDTRIP.md).

## Status: 0.108.10

- **1.0 guide reward audit (0.108.10).** Removed all 24 stale “league
  mechanic” rows inherited from the 0.5 Runes of Aldur era in Acts 1–4,
  including Vastiri Outskirts’ bogus “Uncut spirit gem (level 5)”. In 1.0 the
  campaign league is Conquerors of Wraeclast (guarded supplies, recruits and
  Varric’s battles — no fixed gem rewards). Vastiri now credits **Zarka** for
  the level 5 skill gem + 200 gold, and the guide adds real 1.0 Conquerors
  guidance in Clearfell, the Mausoleum, Vastiri Outskirts, Ziggurat Encampment
  and Kingsmarch. Also fixed: Zarka’s branch-quest turn-ins, Kabala’s level 6–7
  skill gem, Rattlecage’s spirit gem, Deshar’s Final Letter turn-in, Isle of
  Kin’s Blind Beast/Beast Pen rewards, Harano, Navali’s Rest, Shrouded Falls,
  Egg Cave and Clawcrunch. `dataVersion` is `1.0-guide-nyxih-7`; see
  [POE2-GUIDE-AUDIT-2026-12-17.md](docs/POE2-GUIDE-AUDIT-2026-12-17.md).
- **Alt+S OCR for PoE 2 weapon tooltips (0.108.10).** PoE 2 advanced tooltips
  (`ONE HAND SWORD: ITEM LEVEL 11`) now resolve their item class from the
  header or base lookup, so rare weapons no longer end in “NOT PRICED —
  unsupported-class”. Lightning Damage, Critical Hit Chance and split
  label/value property lines are read as weapon properties, so Total DPS
  includes all damage types and Crit. Chance is a real filter. The
  bottom-tooltip Critical Damage Bonus line is recovered by a supplementary
  OCR crop and merged without duplicates. On the reported *Soul Razor*:
  81.93 Total DPS / 69.6 Phys. DPS / 12.33 Ele. DPS / 1.45 APS / 5.00% Crit.,
  with `+10(10–11)% to Critical Damage Bonus`.

## Status: 0.108.9

- **Leveling tips are general advice again (0.108.9).** Removed the 1.0.0c
  patch-notes/endgame-changes group from the PoE2 tips card and rewrote the new
  PoE1 bullets as evergreen tips, so the PoE2 card is back to its **6 general
  groups** (the PoE1 card has 7 after 0.108.8's parity expansion). Version
  changes, hotfixes and item rebalances stay in the release notes, area-guide
  boss tips, docs and CHANGELOG instead of the tips card.
- **Mini Price Check manual search focus fix:** opening the fallback "Search any
  item" card and typing no longer loses focus/caret after the first letter. A
  background state update (game-focus/presence/campaign poll) used to redraw
  the popup and replace the input; the popup now keeps its DOM while a field is
  being edited, and results repaints do not steal focus. Search input focus is
  now verified in smoke (`manualInputFocusOk`).
- **Alt+S screen OCR now uses the running game's catalog:** the OCR path loaded
  the PoE 1 item catalog even in PoE 2, so a perfectly readable PoE 2 tooltip
  (e.g. *Dragon Scratch, Engraved Knife*) could not resolve its base and fell
  back to the empty manual search. PoE 2 now loads the PoE 2 base/unique catalog
  (`readSnipItemText(game)`), and the manual fallback shows the OCR error instead
  of silently opening an empty search card. Verified by re-running OCR on the
  saved user snippet: PoE 2 parses `Dragon Scratch / Engraved Knife` as a Rare
  item; the old PoE 1-catalog path still reproduces the original failure.

Screenshots: [PoE2 general leveling tips](Documentation/media/guide-tips-poe2.png) ·
[PoE1 general leveling tips (7 groups)](Documentation/media/guide-tips-poe1.png).

## Status: 0.108.8

- **1.0.0c guide, maps and unique layouts (0.108.8).**
  - **Guide:** the 1.0.0c endgame map/hideout/Runeforging/Conquerors and boss
    changes were added to the area-guide boss tips, docs and release notes;
    maps such as Cabaret, Cloister, Colony, Domicile, Ghetto, Mausoleum,
    Mezzanine, Plaza, Septic and Wharf and the Estate/Farmlands/Prison hideouts
    are documented in [POE2-1.0.0c-RESEARCH.md](docs/POE2-1.0.0c-RESEARCH.md).
    (0.108.8 briefly put a patch-notes group in the leveling card; 0.108.9
    moved that material out again.) **PoE1 tips** were expanded from 4 to 7
    general groups (weapons/flasks/links, crafting/vendors/loot, act rewards)
    and corrected against 3.30.0f: safe-zone XP rule, Blood Aqueduct Act 9 area
    level 61, socket caps, Kitava chaos resistance, Izaro, 20 respec points,
    vendor basics and Item Tiers 2–5. Boss tips updated for the 1.0.0c +
    Hotfix/Hotfix 2 changes (Lumerius, The Beast, Odyg, The Vermin Lord).
  - **Maps and area index:** rebuilt from the installed **1.0.0c** client
    (`world_areas`, build 27434897): 18 map names changed, including the 10
    newly enabled maps, and hideouts Estate/Farmlands/Prison. Counts stay 557
    classified / 199 maps; map recognition now uses the 1.0.0c names and the
    fallback map-name list adds Cabaret…Wharf, Necropolis and Vaal City.
  - **Unique layouts:** 10 of the 11 missing expected uniques now have local
    layouts (Belmund's Bane, Belmund's Bandolier, Reins of the Lord, Cradle of
    Blood, Penance, Sable Edge, Makoto, Greentusk, The Watcher in the Dark,
    Vile Communion). **Pale Sovereign's Demand** stays on the live listing
    layout because its printed lines are random affinity grants. Atsak's Sight
    (Pre 0.1.1 + Current + Runemastered) and Igniferis now carry the 1.0.0c
    text; stale Thunderstep, Agnar, Solerai's Radiance and Grip of Kulemak
    layouts were also repaired. The general modifier table and trade mapping
    pick up Atsak, Igniferis and Blood Marked 30%.
  - **Numbers:** 5,062 bases, 12,989 modifiers, 2,476 gems, 830 unique rows /
    528 names, 4,218 unique mod rows, 499 names with local layouts, 67/67
    expected uniques (66 local + Pale runtime-only), 38,279 trade mappings.
    `audit:poe2`, `compare:poe2-game`, `audit:uniques`, `audit:overlay` and the
    full test suite pass.

Screenshots: [PoE2 general leveling tips](Documentation/media/guide-tips-poe2.png) ·
[PoE1 general leveling tips (7 groups)](Documentation/media/guide-tips-poe1.png).

## Status: 0.108.7

- **Trap/base auto-pin + GGG budget warning + icons (0.108.7).**
  - **Budget warning:** now only appears when the **search** budget is genuinely
    full or searches are paused. The old “one request or fewer” rule fired after
    two searches — or after the first search when background chaos-rate lookups
    used two exchange slots — under GGG’s tight Account limits (search/exchange
    `3 per 5 s`, fetch `6 per 4 s`). Background fetch/exchange activity can no
    longer trigger it; the “almost full” state is gone.
  - **Exact base no longer auto-pinned for traps/shared grants:** all 22 Trap
    bases grant Shrapnel Trap, so Basket Trap now searches the **Trap** category
    by default (Medallion Trap and other bases included) with the granted skill
    still shown; `Exact base only` remains an explicit opt-in. The same rule
    applies to shields (Raise Shield/Parry), spears (Spear Throw), Parry
    weapons and charm-slot belts. Base-specific grants (Wands/Staves/Sceptres/
    Amulets, Parrying Dagger, two-hand Parry swords), Vaal/experimental bases
    and endgame classes still pin. See [docs/BASE-AUTO-PIN.md](docs/BASE-AUTO-PIN.md).
  - **Icons follow GGG’s image path:** the local icon manifest remembers the
    source image; when GGG renames/reworks an item and changes the art (the
    Sanguar currencies), the cached PNG refreshes automatically. Unchanged
    icons stay local/offline; legacy cache entries refresh once. See
    [docs/ICON-CACHE.md](docs/ICON-CACHE.md).

Screenshots: [Basket Trap with Exact base unticked + other trap bases](Documentation/media/price-trap-base.png) ·
[full/paused budget warning](Documentation/media/price-budget-warning.png) ·
[Sanguar bulk card with the refreshed icons](Documentation/media/price-bulk-sanguar-resin.png).

## Status: 0.108.6

- **PoE2 1.0.0c refresh + Sanguar currency renames (0.108.6).** The
  Conquerors of Wraeclast Reforging currencies are now **Sanguar Resin**
  (was Crimson Copper), **Sanguar Thread** (was Crimson Leather) and
  **Sanguar Oil** (was Crimson Silver); Crimson Iron is unchanged. Game data
  was re-exported from the installed **1.0.0c** client (Steam build 27434897)
  with the 17 Dec trade cache: 5,921 base rows, 18,698 mods (+1), 30,151 stats
  (+2), 517 unique identities, 124 classes. The rebuilt DB is 5,062 bases,
  12,988 modifiers, 2,476 gems, 830 unique rows / 528 names, 38,278 trade
  mappings, 9,447 trade-stat rows, 67/67 expected uniques. Trade/item/static
  caches, wiki details, fixtures, smoke, tests and docs all use the new names;
  the old trade IDs stay `crimson-*` (GGG IDs and poe.ninja's current labels are
  unchanged) and a stale static cache now refreshes immediately. See
  [docs/POE2-DATA-AUDIT-2026-12-17.md](docs/POE2-DATA-AUDIT-2026-12-17.md).

Screenshots: [Sanguar Resin bulk card](Documentation/media/price-bulk-sanguar-resin.png) ·
[Sanguar Thread bulk card](Documentation/media/price-bulk-sanguar-thread.png) ·
[Sanguar Thread wiki details](Documentation/media/price-bulk-sanguar-resin-info.png).

## Status: 0.108.5

- **Price Check clarity + smarter defaults (0.108.5).** The GGG budget warning
  is now one small centered alarm line under the Search button (no bar; since
  0.108.7 only when the search budget is full/paused). Extra skill-level rows
  default **min** to the printed level, leave
  **max blank** and stay editable (edits survive widening). Weapon
  DPS/Atk Speed/Crit defaults start ~7% below the printed roll
  (`117.9→110`, `1.8→1.7`, `10→9.3`), and normal uniques get the same property
  margin (defences 5%). Corrupted uniques keep exact minimums and get smart
  caps from the printed band (`+92(100)` → `92–100`; overrolls up to 122%,
  e.g. `+119(100)` → `119–122`). `ilvl`/`sockets`/`Links` checkboxes are back,
  granted skills are a small muted line, bulk `Value ≈ [coin]` is larger, and
  the first popup open is centered. See
  [docs/CORRUPTED-UNIQUE-ROLLS.md](docs/CORRUPTED-UNIQUE-ROLLS.md) and
  [docs/level-roll-exactness.md](docs/level-roll-exactness.md).
- **Trade Search / Market Info / Regex (0.108.5).** Airier Trade Search right
  panel and quieter granted-skill rows; exchange ratios now read from:to
  (`1:250`, `30:1`); the Regex palette narrows to 140px and stacks its rail
  above the list at ≤280px.
- **Services privacy (0.108.5).** No region is collected, sent, filtered or
  displayed anywhere; the **Your identity** card drops Account, Character and
  Contact rows (Source remains), and legacy backend region values are stripped.

Screenshots: [budget text under Search](Documentation/media/price-budget-warning.png) ·
[smart Vaal caps + editable rows](Documentation/media/price-corrupted-unique.png) ·
[narrow Regex palette with stacked rail](Documentation/media/regex-palette-narrow.png) ·
[trimmed identity card, region-free](Documentation/media/services-identity.png).

## Status: 0.108.4

- **Themes, rail community links and a neutral close (0.108.4).** Settings now
  offers six dark themes — Nyxih blue, Warm brass, Wraeclast, Amethyst,
  Graphite and a **Custom colour** picker — and every window follows them live
  (Companion, Trade Search, Services, Compare, Note, Regex builder/palette,
  timer, tasks, Market and popups). The old ivory/light theme was retired (a
  stored selection migrates to blue). Discord and the official Ko-fi cup moved
  to the **rail footer** below Settings; the topbar keeps only the close X,
  now grid-centred with a neutral hover (no red). The Services contact field is
  IGN-only; the old Discord contact input was removed.
- **Trade Search — stat groups, imported Price Check queries and GGG-style
  cards (0.108.4).** Build AND / NOT / IF / COUNT / WEIGHTED SUM groups (plus
  PoE1 Crucible and Mercenary domains), with a stat picker, per-group
  thresholds/weights and saved-search round-trips. **Open in Trade** from Price
  Check now imports its filters, selected stats, groups, weights, options and
  labels into the visible editor instead of running an invisible query. Listing
  cards were rebuilt in the GGG style: item art left, tooltip middle, trade
  panel right, hover tier/range/name columns, rarity gradients, small-caps
  typography, natural per-class art sizing, and clean wrapping for long
  currency names. Option stats use the full option-qualified stat id
  (`…|N`) end-to-end.
- **Regex categories + themed dropdowns (0.108.4).** Organise saved regexes
  into categories (create/rename/delete in the Companion Regex view; a hidden
  category manifest in the Regex folder; deleting a category moves its regexes
  to Uncategorized without deleting files). The Builder has a "Save to
  category" row, the mini palette is now a two-pane category rail + regex list
  with independent scrolling and a remembered selection, and category /
  PoE1 socket-links dropdowns use theme-aware menus (keyboard, scroll,
  viewport-aware placement) instead of the OS-light native popup.
- **Smarter Price Check — hybrid stats and default ticks (0.108.4).** PoE2
  explicit mods that share a stat id are combined into one summed row and one
  summed trade filter (e.g. pure 67% + hybrid 18% increased Physical Damage =
  `pseudo 85(80-103)%`, searched as one filter the trade site sums itself);
  row keys stop duplicate-stat inputs bleeding into each other, while hybrid
  accuracy stays separate. Defaults now tick only useful Tier 1–2 explicit
  stats and the always-on pseudo totals, keep non-explicit stat families
  selected, and leave lower-tier explicit rows unticked but editable. The
  existing exclusions for generic mana, stun, low accuracy and local defence
  remain. Rare jewellery no longer pins its
  exact base unless asked; option-stat layouts such as Prism of Belief are not
  collapsed to one skill; copied/OCR mods without an Item Level line keep
  their advanced headers. The first checkbox toggle in a rate-limited preview
  no longer clears the other defaults.
- **Guide and PoE2 1.0.0b data refresh (0.108.4).** The guide adds the full
  24 Weapon Set point ledger (including the two missing Act 2 sources), Weapon
  Set mechanics, Finn/Vagrant's Brew and charm rewards, Candlemass, the
  Sacrificial Heart drop/dagger correction, Venom Crypts values, Ancient Vows,
  Kaom's/Rakiata's Lesson stats, Embrace the Night and Lumerius/Cannon-Fire
  notes. The PoE2 data was rebuilt from the live 1.0.0b client (build 27404403)
  and the 16 Dec trade cache (updated to 1.0.0c / build 27434897 in 0.108.6):
  29 `INCOMPLETE` trade placeholders and 177
  PoE1 Cluster Jewel modifiers were removed from the PoE2 DB, 38 inverted
  unique ranges were fixed, and the audit now gates those classes of defect.
  Remaining gaps at that time (11 expected uniques without local layouts,
  unmapped modifiers) are documented in
  [docs/POE2-DATA-AUDIT-2026-12-16.md](docs/POE2-DATA-AUDIT-2026-12-16.md);
  the 10 fixed layouts and current remaining gaps are in 0.108.8 above and
  [docs/POE2-DATA-AUDIT-2026-12-17.md](docs/POE2-DATA-AUDIT-2026-12-17.md).
- **Services backend now private (0.108.4).** The Cloudflare Worker + D1
  source, migrations, deployment runbook and online smoke moved to the private
  `Kyro-Sohlen/nyxih-services` repo; the public repo keeps the desktop bridge,
  client tests and public API contract. The live service and client contract
  are unchanged. Old public commits still contain the pre-split backend.

Screenshots: [Companion rail + neutral close](Documentation/media/companion-topbar.png) ·
[Amethyst theme](Documentation/media/theme-amethyst.png) ·
[15-theme gallery](Documentation/media/theme-gallery.png) ·
[Compare inherits the theme](Documentation/media/compare-amethyst.png) ·
[GGG-style Trade Search cards](Documentation/media/search-card.png) ·
[card layout mix / long currency names](Documentation/media/search-card-mix.png) ·
[Regex categories](Documentation/media/regex-categories.png) ·
[hybrid Price Check defaults](Documentation/media/price-hybrid.png).

- **Slim Discord + Ko-fi buttons (0.108.3).** Refines 0.108.2 after feedback
  that repeating the official Ko-fi button across Services was too intrusive:
  - **Companion topbar:** 34px icon-only buttons — Discord mark then the
    **official Ko-fi cup symbol** (white tile, fills the button) — separated
    from the close X by a divider and a wider gap to avoid misclicks.
  - **Settings → About:** the **official dark “Support me on Ko-fi” banner**
    button, plus **Join the Discord** and **Repository** text links and the
    “free and GPL-3.0-only; tips optional and unlock nothing” note.
  - **Services:** no Ko-fi button and no sidebar block — only one quiet
    “Need help or feedback? Join the Nyxih Discord” text link in the Services
    menu footer. Services stays a utility, not a support funnel.
  - **Tray:** Join the Nyxih Discord · Tip Nyxih on Ko-fi (unchanged).
  - Minimal overlays, popups, request/identity modals and startup remain
    link-free; links are click-only through the https-only external-open path.

- **Discord + Tip buttons (0.108.2).** Community and optional support links, with
  no change to window/menu behaviour or the Services flow (layout refined in
  0.108.3 to the slim placement above):
  - **Companion topbar:** icon-only **Discord** and **Tip** buttons next to the
    close control (tooltips “Join the Nyxih Discord” / “Tip Nyxih on Ko-fi”);
    no visible text, no auto-open.
  - **Settings → About:** full links — **Join the Discord**, **Tip Nyxih on
    Ko-fi**, **Repository** — plus “Nyxih is free and GPL-3.0-only. Tips are optional
    and unlock nothing.”
  - **Services:** both links in a **Community & support** block in the Services
    menu footer and the Services window sidebar (below Stay safe), kept clearly
    separate from requests and prices.
  - **Tray:** Join the Nyxih Discord · Tip Nyxih on Ko-fi.
  - Deliberately **not** in the New request popup, live-search popup, Helper,
    timer, price popup, request/identity modals or startup — those stay clean.
  - Links use the existing https-only external-open path and exact URLs
    (`https://discord.gg/CnsBF6vJnN`, `https://ko-fi.com/nyxih`).

- **Services identity from Client.txt (0.108.1).** Window, menu, focus and
  hotkey behaviour is **unchanged from 0.108.0** — this release re-applies only
  the Services identity update after the short-lived window-focus experiment
  was rolled back.
  - **Character and Level are required and auto-read from Client.txt**
    (read-only; auto-refresh while the dialog is open; **Refresh from
    Client.txt**; missing fields show an inline message and disable Link/Save,
    while Unlink/Delete/Close stay available).
  - **Display name is optional** — blank defaults to the character; clearing it
    on update resets to the character. Switching characters auto-syncs the
    stored character; a custom display name is preserved.
  - No region is collected, sent, filtered or displayed anywhere in Services
    (0.108.5 removed the field and stripped legacy backend values). The
    **"Your identity"** card shows the character line, linked chip, Source and
    controls only — no Account/Character/Contact rows. The separate contact
    field is **Contact IGN** (`optional · shown to buyers`).
  - Backend **0.1.2** requires a character on link and accepts an optional
    display name; old 0.108.0 clients that send a character still work.
  - Cloudflare setup, auth/limits and open-vs-closed backend options:
    [docs/SERVICES-ARCHITECTURE.md](docs/SERVICES-ARCHITECTURE.md).

- **Services is online (0.108.0).** The in-game services board is now a live
  online product, not a preview:
  - **Backend:** live at **https://services.nyxih.com** (fallback
    `nyxih-services.kyro-sohlen.workers.dev`); source, migrations and
    deployment ops are private in `Kyro-Sohlen/nyxih-services`, verified with a
    two-identity online check.
  - **Desktop bridge:** secure linked identity (token encrypted on this PC, never
    in renderers), presence heartbeat with Available/AFK/Offline + auto-AFK and
    party/open-spot updates, live board, listing posting/pause/resume/bump/
    delete/spots, request prepare/send/actions, reviews and reports. Incoming
    requests are matched from Client.txt and a 5 s poll, shown in the
    standalone **New request** popup even when Services is closed.
  - **One action per click:** initial request whisper is
    `/w Character requests: <summary>` (no code); Invite sends one `/invite`,
    Decline one whisper. Copy fallback is always available; no retries, timers
    or automatic game input. Request codes stay in replies.
  - **Live Services window:** browse without linking, then link/update/unlink/
    delete identity in the window; real board, posting, requests, My listings,
    reviews/reports with loading/offline/retry states. All sample data, preview
    labels and demo controls are gone.
  - Details: [docs/SERVICES-ONLINE.md](docs/SERVICES-ONLINE.md),
    [docs/SERVICES-ARCHITECTURE.md](docs/SERVICES-ARCHITECTURE.md),
    [docs/SERVICES-UI.md](docs/SERVICES-UI.md).

- **Quiet GGG request-budget warning (0.107.2; refined 0.108.7).**
  - Price Check has no permanent rate bar and shows no numeric values. A small
    centered warning line under Search appears **only when the search budget is
    full/paused**; since 0.108.7 there is no “almost full” state and background
    fetch/exchange lookups never trigger it. Otherwise the popup is left alone.
  - Full/paused shows red text `Budget full — wait a moment before new
    requests.` It clears as the search window drains or a refusal pause ends.
  - Top-level state comes from the **search** policy only (GGG's adopted
    IP/account limits, local safety window and 405/403 pause); fetch/exchange
    remain diagnostics in `policies`; polled locally while the popup is
    visible. See
    [docs/PRICE-CHECK-REFUSALS.md](docs/PRICE-CHECK-REFUSALS.md#quiet-budget-warning-01072).

- **Price Check: GGG temporary refusals (0.107.1).**
  - If GGG's trade edge refuses requests with a plain **405** (or 403), Price
    Check now stops immediately instead of walking its unique fallback ladder,
    pauses trade requests locally for 180 s, and shows the parsed item with
    **GGG is temporarily refusing trade requests. Wait a few minutes and try
    again.** — no infinite "reading clipboard…" spinner.
  - A newer **Alt+Q** check or closing the popup supersedes an older one at its
    next progress point, so repeated presses can't keep spending requests.
  - Search pacing now keeps a conservative **5/10 s, 15/60 s, 30/300 s, 600/6 h**
    safety window on top of GGG's headers (account limit still applies).
  - See [docs/PRICE-CHECK-REFUSALS.md](docs/PRICE-CHECK-REFUSALS.md).

- **Cleaner lens + Helper / timer hotkeys (0.107.0).**
  - The small round **i** button under the lens is gone — it cluttered the lens
    and duplicated the Companion switch. Toggle Helper from Companion or the
    new **Toggle Helper / area guide** hotkey (`Ctrl+Shift+G` default).
  - **Start instant timer** (`Alt+T` default) creates and starts a timer in the
    current/default category and opens the overlay Stopwatch panel at once; the
    Stopwatch page also has an **Instant** button.
  - **Open in-progress timers** (`Ctrl+Shift+T` default) opens Companion →
    Stopwatch with all existing timers, including paused ones.
  - The startup check now snapshots/restores the user's timer/guide state so
    running or paused timers survive verification untouched.
  - 0.106.3 also fixed the expanded-preview **CORRUPTED** label to in-game red
    instead of blue.

- **Corrupted unique rolls (0.106.2).**
  - PoE2 Vaal corruption can reroll unique values above/below normal ranges,
    including fixed values (`+100` Spirit → `+119`). Price Check now keeps the
    printed corrupted rolls as **editable minimums** (`110`, `119`, `19`) with
    no max instead of clamping them to `100/18`; the Spirit row is editable.
  - Normal ranges stay visible with a "Corrupted roll outside the normal
    range" marker; a widened fallback keeps the values in the boxes and
    explains how to edit/untick and Search again.
  - See [docs/CORRUPTED-UNIQUE-ROLLS.md](docs/CORRUPTED-UNIQUE-ROLLS.md).

- **PoE2 trade profile + Trade Search follow-up (0.106.1).**
  - Trade Search now follows the active game profile live, labels the window
    `Path of Exile 1` / `Path of Exile 2`, and uses PoE2's `trade2` API and
    `pathofexile2.com/trade` when PoE2 is active. Searching `rain of blades` in
    a PoE2 profile finds the gem; in a PoE1 profile the dropdown now says
    *No match in Path of Exile 1. Found in Path of Exile 2* instead of a dead
    end.
  - Price Check explains a game/profile mismatch instead of "no trade market".
    Under PoE2, all **42** uncut Skill/Spirit/Support Gem levels price through
    poe.ninja's UncutGems family.
  - The startup check no longer leaves the app locked to a different game
    profile: it snapshots and restores `gameProfile`, `gameProfileAuto` and
    trade preferences.
  - Details: [docs/TRADE-SEARCH-GAME-PROFILE.md](docs/TRADE-SEARCH-GAME-PROFILE.md).

- **Standalone request popup + gem tooltips + PoE1 edge-case pass (0.106.0).**
  - **New request popup** is its own small bottom-centre window: title, Nyxih
    divider, one line `@From Astra: Requested to join "…" for "…"`, and
    **Invite / Decline**. It opens even while the big Services window is closed;
    Invite accepts + invites, Decline queues a “your request was declined”
    whisper. The request desk keeps Accept, Copy, Mark done and party sync.
    See [docs/SERVICES-UI.md](docs/SERVICES-UI.md).
  - **Gem trade tooltips** now show gem sockets, keyword tags, Level/Cost/
    Cooldown/Requires and the skill description, without the bogus
    `Item Level: 0`. See [docs/GEM-TOOLTIP.md](docs/GEM-TOOLTIP.md).
  - **PoE1 edge cases:** logbook area/faction/Underground + area level + Chest
    Marker fix; Blueprint/Contract area level + jobs; rolled Tincture/Heist/
    Graft/Relic implicits; Sanctum Research base pin; new chart type
    resolution; corrected **62/80** supported class ledger (Charms absent from
    local data, legacy classes listed). See
    [docs/ENDGAME-ITEM-SUPPORT.md](docs/ENDGAME-ITEM-SUPPORT.md).

- **Tablets + endgame class coverage (0.105.0).**
  - **PoE2 Tablets** now pin their base, read `10 uses remaining` into an
    editable, default-ticked **Uses remaining** filter, and show unique tablet
    modifiers. Delirium Tablet live check: **5,056** listings, 10 fetched.
    No more "Read but not filterable" for the mechanic/uses lines.
  - **Mapped endgame classes:** Waystones (tier pinned), Expedition Logbooks,
    Breachstones, Trial Coins/Baryas, Inscribed Ultimatum, Pinnacle Keys,
    Relics/Sanctified Relics, Wombgifts, Coin, Uncut Skill/Spirit/Support Gems,
    Meta Skill Gem; PoE1 Breachstones, Logbooks, Relics, Charts, Enshrouded
    Items, Blueprints, Contracts, Heist gear, Grafts, Idols, Corpses,
    Leaguestones, Fishing Rods, Pieces.
  - Every explicit endgame mod defaults ticked; magic and rare items default-tick
    only their Tier 1–2 explicit affixes; PoE2 endgame implicits default-tick
    when trade indexes them.
  - Full audit: PoE2 **69/96** classes supported (27 legacy/untradeable); PoE1
    **62/80** (18 legacy/untradeable). Unknown classes now fail with a clear
    message instead of a broad fallback search.
  - See [docs/ENDGAME-ITEM-SUPPORT.md](docs/ENDGAME-ITEM-SUPPORT.md).

- **Double-Enhancement amulets priceable (0.104.1).**
  - `{ Enhancement }` allocations (`Allocates Delayed Danger`, `Allocates Killer
    Instinct`, …) now map to the Enchant trade family, are filterable, and are
    ticked by default on normal bases — no more “Read but not filterable”.
  - PoE2 **Twisted/Distorted Amulet** and other jewellery now pin their exact
    base; negative rolls (`-1 Prefix Modifier allowed`) keep their sign.
  - When the exact double-allocation pair has **0** listings, the check relaxes
    one allocation automatically and labels the result **allocation relaxed**
    (21 Delayed Danger listings at the time of testing); ticks stay unchanged,
    and **Search wider** also steps through single-allocation/base-only markets.
  - See [docs/ENHANCEMENT-FILTERS.md](docs/ENHANCEMENT-FILTERS.md).

- **Bulk item details: hover + click-to-expand wiki info (0.104.0).**
  - Every family row and the checked bulk item now expand into **what it is**,
    **effect**, **how to use**, **known drop info** (plus drop level / restricted
    flag), **mechanics**, and a source link to **PoE Wiki** / **PoE 2 Wiki**.
  - Hovering a row shows the effect + drop summary as a tooltip once details
    load; clicking shows the full panel, like price-check listing cards.
  - Data is fetched on demand from the wikis with attribution — poe.ninja/GGG
    price data has no descriptions or drop locations. One batched request per
    family (≤17 items), fetched after the price card appears so pricing never
    waits, reused for 7 days; no wiki text is bundled.
  - Missing pages get a wiki search link; wiki failures leave the price card
    untouched. See [docs/BULK-ITEM-INFO.md](docs/BULK-ITEM-INFO.md).

- **Every bulk family, both games (0.103.9).**
  - The sibling family list now works for **all PoE1 and PoE2 bulk-exchange
    families**, not just astrolabes: **Forgemarks & Bloodmarks** (Crimson
  Sanguar Resin, Sanguar Thread, …), **SoulCores**, **Runes**, **Essences**,
    **Omens/Ritual**, **Idols**, **Abyss**, **Expedition**, **Delirium**,
    **Breach**, **Verisium**, **Currency**, **Fragments**, and every PoE1
    family (Omen, Tattoo, Thread, Runegraft, Allflame Ember, …).
  - **No extra API call for the sibling list:** one poe.ninja family overview
    supplies the value, 7-day trend, volume and every sibling. It is reused for
    15 minutes on PoE1 and 60 minutes on PoE2; later items in the family need no
    network request. First-fetch payloads are 5–58 KB and take roughly 30–100 ms
    on our connection. For PoE2 this replaces raw GGG exchange calls.
  - Small families show everything (Sanguar Resin: all 16 other Forgemarks);
    large families show the **16 nearest values** (`Other soul cores · nearest
    16 of 52`, `Other runes · nearest 16 of 146`).
  - PoE2 values display in **Exalted** below 1 divine and **Divine** above it,
    with volume converted to the same unit: Sanguar Resin **2.80 exalted**
    (+272.3% 7d), Sanguar Thread **0.60 exalted**, Soul Core of Tacati
    **40.74 exalted** (+523.4% 7d). PoE1 stays chaos/divine.
  - Still no raw exchange listings/offers for bulk items; GGG is only a
    median/sparse fallback. See [docs/BULK-PRICING.md](docs/BULK-PRICING.md).

- **Bulk item pricing fixed — poe.ninja values, 7-day trend, no website listings
  (0.103.8).**
  - **Runic Astrolabe** was showing **1 Divine** because poe.ninja keeps
    astrolabes in their own `Astrolabe` category (the lookup only tried
    Currency/Fragment), then GGG's exchange had no chaos offers and one stale
    1:1 divine offer. Nyxih now looks up the right poe.ninja category:
    **4.37 chaos**, **+78.23% 7d**, 26 chaos traded/hour, with a **7-day trend
    graph** and other astrolabe prices.
  - Bulk values use the poe.ninja average first, with the **median** of GGG
    exchange offers as fallback (one-offer books flagged sparse/indicative).
    Bulk cards no longer render website listings/offers, and divination cards
    no longer show exchange listings.
  - The same category fix covers Runegraft, Allflame Ember, Thread, Omen,
    Delirium Orb, Enshrouding Crystal, Artifact, Ducat and the existing bulk
    categories. See [docs/BULK-PRICING.md](docs/BULK-PRICING.md).

- **Services bosses + Beasts, expandable Live Search popup, Regex Builder split
  (0.103.7).**
  - Services PoE1 bosses now include **The Black Barya (Saresh, of the Weeping
    Black)** and **Zorath, Vile Assembled**; PoE1 bulk exchange includes all
    **51 Bestiary Beasts** (search `beast`, **Show Beasts (51)**, or pick the
    **Beasts** bulk type), with a shared Bestiary icon and automatic type.
  - The Live Search minipanel is larger (420 px, 36 px rows, bigger text and
    buttons), stores 200 hits and expands on click/chevron into a scrollable
    list with **Back to top** and **Show less**. New hits arriving while you are
    scrolled no longer jump the list to the top.
  - Regex Builder modifiers are split into **Available** and **Added** columns
    with per-item remove and a **Clear all** button; selected modifiers stay
    listed regardless of the left search.
  - See [docs/LIVE-SEARCH-POPUP.md](docs/LIVE-SEARCH-POPUP.md),
    [docs/REGEX-BUILDER-SPLIT.md](docs/REGEX-BUILDER-SPLIT.md) and
    [docs/SERVICES-BEASTS-BOSSES.md](docs/SERVICES-BEASTS-BOSSES.md).

- **N menu works on the first click after alt-tab (0.103.6).** The lens no
  longer waits for the 800 ms game-focus poll: a press made while the watcher
  still says “unfocused” is checked against the real window under the cursor
  (`WindowFromPoint`). If the geometry is the lens, the menu opens/drags/ends
  normally; if another app or the game covers the lens, the press is ignored, so
  the old safety guarantee remains. Startup smoke now exercises both the native
  hit test and a stale-focus press. See
  [docs/LENS-ALT-TAB.md](docs/LENS-ALT-TAB.md).

- **Price Check: one-click Search + faster prices (0.103.5).** Editing any
  min/max/roll value no longer tears down the Search button under the mouse, so
  the first Search click works. Filter toggles wait for one explicit Search
  instead of firing hidden requests. The popup now fetches the first **10**
  listings in one request (Load 10 more on demand), reuses already-fetched
  listings when a changed filter returns the same top ids, drops the old 900 ms
  bulk-rate wait, and overlaps icon/card/ordering work. A controlled first
  check returned in **0.8 s** (one search + one fetch) and a follow-up changed
  query in **85 ms**; a 2.3 s worst case in the old logs is gone. See
  [docs/PRICE-CHECK-PERFORMANCE.md](docs/PRICE-CHECK-PERFORMANCE.md).

- **Services round 2 (0.103.4).** Readable type scale across the Services window
  and menu; request whisper now reads `/w Character requests: …` (no product
  name) with a **Send request** button; required title; boss/trial target
  dropdowns; open spots editable anytime and auto-updated when an accepted
  buyer joins/leaves your area via Client.txt; AFK/return auto-presence from
  Client.txt; bulk item + price currency icons from the cached trade catalog
  with a searchable icon picker; fixed price-field typing (`100` no longer
  becomes `001`). See [docs/SERVICES-CLIENT-LOG.md](docs/SERVICES-CLIENT-LOG.md)
  and [docs/SERVICES-UI.md](docs/SERVICES-UI.md).

- **Exact +level rolls (0.103.3).** Any modifier that grants levels to gems or
  skills is now searched at its exact printed value: `+3 to Level of all Melee
  Skills` defaults its **min** to 3 (never auto-lowered to 2), with **max left
  empty** and both fields editable since 0.108.5; user edits win, and widening,
  unique fallbacks and complexity reduction keep them. Covers `+# to Level of …`, socketed
  gem levels, granted/triggered/support skill levels for PoE 1 and PoE 2.
  See [docs/level-roll-exactness.md](docs/level-roll-exactness.md).

- **Services menu + preview window (0.103.3).** The Companion rail and tray now
  open a Services menu and full preview window: Board (Available/AFK/Offline
  presence, categories, search, sample sellers), Post a service (structured
  form + live card preview), Requests (minimal New request popup with
  Invite / Decline; detailed request desk with Accept/Copy/Mark done, buyer
  confirmation and review prompt), My
  listings, reviews, reports and safety rules. It is a clearly marked
  sample-data preview; the local backend is built, cloud wiring/deploy is next.
  See [docs/SERVICES-UI.md](docs/SERVICES-UI.md) and the screenshots in
  [Documentation/media](Documentation/media/services-board.png).

- **Roll-source search audit (0.103.2).** A normal roll now searches the normal
  explicit stat no matter how it was made: natural roll, crafted, fractured,
  desecrated, essence or sanctified. Desecrated `+106 to maximum Life` keeps its
  green D3 badge but searches explicit `# to maximum Life` (no longer
  `IMPLICIT`), and the old desecrated OR filter is gone. Runes, soul cores,
  augments and bonded runes search the separate Rune family; true implicits and
  enchantments stay in their own families. Local source collisions (desecrated/
  crafted/fractured → corrupted implicit, desecrated Accuracy → rune Accuracy)
  were fixed. See [docs/search-source-mapping.md](docs/search-source-mapping.md).

- **Influence-like affix names fixed (0.103.1).** Normal prefixes/suffixes such
  as `Hunter's` (+237 Accuracy), `Shaper's`, `Elder's`, `Crusader's`,
  `Redeemer's` and `Warlord's` were being read as influence implicits because
  the quoted affix name was matched as a source tag. Price Check now shows them
  as normal prefixes/suffixes and Trade Search queries the explicit stat; real
  influence implicits keep their labels.

- **Trade Search working feedback (0.103.0).** Search, Price Check imports,
  server sorts, Load more and the initial filter download now show a spinner
  plus an elapsed timer on the button, the Listings chip, a status strip and a
  results loading card. Failures show a red strip (with dismiss ×) and restore
  the previous results; Load more keeps existing listings visible while it
  loads. One main operation runs at a time.

- **Banner, Stopwatch rebuild and no map auto-start (0.102.0).** About now uses
  the new **NYXIH** gradient banner, centered; the README banner is the same
  image. Stopwatch was rebuilt around persistent timer cards: **Create** replaces
  *Start new*, the create block no longer shows a placeholder timer, and each
  created timer appears below it with Play/Pause, Stop, **Show in panel** and a
  remove button. Stop autosaves the run to Saved timers and resets the card
  (removing a timer with time also saves it); saved runs are unlimited. Only one
  timer can be shown in the overlay Stopwatch panel at a time. **Map auto-start
  was removed** for both PoE 1 and PoE 2: map entry can't be identified reliably
  enough from Client.txt area names/IDs (new/unknown maps, subareas and name
  collisions), so timers are manual only; area detection still drives the guide
  and Helper display.

- **Compact Live Search popup (0.101.0).** Clicking Live opens a tiny
  non-activating overlay at the top of the primary screen (default at the user's
  marked spot, around 69% across, 8 px down), draggable with its position
  remembered. It shows the latest 3 new listings, newest first — item name,
  price, **Open in trade** — and grows from one to three rows (360 px wide,
  64–120 px tall). The header has sound on/off, Trade, Stop and Hide. Trade
  Search's live bar gains **Sound** and **Pop-up** toggles, both persisted;
  hiding the popup keeps live search running, and closing Trade Search leaves
  the popup and live socket alive. Open in trade brings Trade Search forward
  and highlights that listing card. The popup replaces the Windows toasts from
  0.100.0.

- **Live Search (0.100.0).** Trade Search can watch a search for new listings,
  for Path of Exile 1 and for the new `pathofexile2.com` PoE2 trade site. New
  hits get a NEW badge and are pinned at the top, with a chime and desktop
  notification when Trade Search is not focused. A live bar shows connection
  state and new-hit count with Stop / Retry / Log in. One live search runs at a
  time (hard cap of two); disconnects and rate limits stop cleanly instead of
  looping; starting a new search or closing Trade Search closes the socket.
  PoE2 uses the new-site Login once; PoE1 uses the existing login.

- **i button cursor (0.99.7).** Hovering the round i under the N shows the normal
  hand pointer instead of a text I-beam; the click behaviour is unchanged.

- **Smoother N lens dragging (0.99.6).** Once the game-aware mouse hook starts
  a lens drag it now keeps ownership; the DOM pointer fallback only runs when
  the hook missed the press. Overlap resolution no longer pushes the lens away
  from the cursor while dragging across Nyxih Helper (the i toggle still
  follows; the lens settles on release).

- **Helper button + startup + multi-monitor (0.99.5).** The round **i** button
  under the lens now has a single click owner in the default native-window
  mode, so clicking it closes the Helper instead of toggling twice and
  reloading it; toggling Nyxih Helper in Companion hides/shows it once. The
  startup path no longer waits for the GitHub update check or clears renderer
  styles on every launch (only once after a version change), price metadata
  warms up sooner, and the price popup's ownership wait runs alongside its
  first paint — the lens appears in roughly a second instead of 2–3 s on this
  machine. Window fallbacks are now relative to the active screen, so
  launching with the cursor on a left-side second monitor no longer places the
  lens, Helper or Companion off-screen.
- **Note:** after alt-tabbing back to the game, the **N** lens still requires
  the game to be focused (one click in the game first). That focus gate is
  deliberate; it is what prevents lens clicks from leaking to the desktop or
  another app.

- **Trade Search (0.99.4).** A full in-app market search for Path of Exile 1 and
  Path of Exile 2 with Path of Exile-style listing cards: item art drawn at its
  natural size (small icons stay crisp), rune sockets, properties, tiered mods
  with hover ranges and names, granted skills, rarity colours, green Abyssal
  modifiers, DPS footer, price box, fee, seller, listed age and
  travel/whisper/ignore actions. Instant Buyout is the default; sorting, saved
  searches, hide filters, open on site and **Open in Trade** from a price check
  all work. The maximize button now toggles back to the remembered windowed
  size on every screen, and the item art column matches the natural 47px-wide
  icons.
- **Price check refinements (0.99.4).** Pseudo total Elemental Resistance is
  automatic and checked by default for any elemental resistance roll (including
  a single implicit, e.g. Sapphire Ring's cold resistance); chaos stays
  separate. The **Exact base only** checkbox pairs with a grey, clickable base
  implicit row to pin or unpin the base alongside selected mods. Desecrated
  modifiers search both the desecrated and normal versions of the same stat.
  Rune rows are light blue with no perfect-roll `!`, hover no longer shifts
  rows, and the body stays compact while an expanded listing shows the full
  Path of Exile item description.
- **Automatic updates (0.99.4).** Installed builds check for a newer release on
  startup, download it in the background, show a short **Updating Nyxih**
  splash (~5s minimum), then install and relaunch; no update or a failed
  check/install falls back to starting normally.
- **Companion + guide cleanup (0.99.4).** The rail now has a single Companion
  page containing Nyxih Helper, the Stopwatch entry and a collapsible Campaign
  guide bar (which expands to the area guide, leveling tips and checklist).
  Helper remains guide-only; Stopwatch keeps timers/categories/saved runs.

- **Running-game detection + Automatic/manual profile (0.99.2–0.99.3).** PoE2
  Steam and standalone share executable names with PoE1
  (`PathOfExileSteam.exe`, `PathOfExile.exe`), so the old detector fell back to
  PoE1 when the process path was unreadable or the folder was renamed, and
  focus events kept overriding a manual Settings switch. Nyxih now reads the
  running process's install directory (`QueryFullProcessImageName`/WMI/command
  line), then the window title, then Client.txt (`[SCENE] Set Source` / `G2_6`
  vs `You have entered` / `1_1_2`). Settings has **Automatic**, **Path of Exile
  1** and **Path of Exile 2**: choosing PoE 1/PoE 2 switches to manual and is
  never overwritten, even across restarts; **Automatic** follows the running
  game again. `Client.txt` is only a fallback — install folder and title work
  immediately, including in hideouts. New profiles with only a PoE2 log start
  on PoE2. See [docs/GAME-DETECTION.md](docs/GAME-DETECTION.md).
- **Nyxih Helper and Stopwatch are separate features.** Nyxih Helper is the
  guide only: campaign areas show their guide steps, hideouts show *Home sweet
  home*, and towns show their in-town note. It appears only when the current
  area has information and stays hidden in maps or areas with no guide info.
  Stopwatch is its own Companion page: **Create** timers, Play/Pause/Stop them,
  choose one to **Show in panel**, and browse Categories / Saved timers. Neither
  feature hides or switches the other.
- **No map auto-start (0.102.0).** Map entry cannot be told reliably enough in
  both games from Client.txt alone — new/unknown map IDs, map side areas and
  boss arenas, and campaign-map name collisions all break an automatic start —
  so Stopwatch timers are manual only. The area ID + area index are still used
  for guide/Helper display (maps show no Helper panel).
- **Area recognition by area ID:** the internal area ID from the client's
  `Generating level N area "<ID>"` line is paired with the entry line and looked
  up in a generated per-game area index. This resolves name collisions (The
  Molten Vault vs Molten Vault, Twilight Watchtower, hideouts) and no longer
  guesses maps from name suffixes, level thresholds or character level.
- **Path of Exile 2 guide and data:** Acts 4–6 corrected from the 2026-12-14
  research (Matiki in Volcanic Warrens, Act 5 Den of Pleasure branch and all 18
  zones guided, −40% elemental resistances throughout Act 5, Beast in Nexus of
  Nightmare, Doryani as first Waystone source, The Ziggurat Refuge added as the
  Act 6 epilogue hub — 106 zones total). PoE2 data refreshed to 1.0.0c
  (build 27434897) with the 17 Dec trade cache: 5,062 base items, 12,988
  modifiers, 2,476 gems, 830 unique rows / 528 names, 67/67 expected uniques,
  with Prospero's Coins, base implicit skills and the 1.0 gem changes (0.108.8
  adds the 1.0.0c guide/map/unique-layout pass: 12,989 modifiers, 4,218 unique
  mod rows, 499 names with local layouts). See
  `docs/POE2-DATA-AUDIT-2026-12-17.md`,
  `docs/POE2-DATA-REFRESH-2026-12-14.md`,
  `docs/POE2-ACT4-5-RESEARCH.md` and `docs/POE2-PATCH-2026-12-14.md`.
- **Path of Exile 2 1.0 support:** the item/modifier/unique pool and pricing
  rules remain separate from PoE1; see `docs/POE2-DATA-AUDIT.md`,
  `docs/POE2-PRICE-AUDIT.md` and `docs/POE2-DATA-REFRESH-2026-12-14.md`.
- **Two separate games, two separate pools:** PoE1 and PoE2 databases never
  share a profile; the active pool comes only from the running game (or the
  Settings profile), never from an item's base or mod text.
- **Price fixes:** duplicate `#% more Spell Damage` stats resolve to the right
  wand/staff/focus filter; unique fallback keeps properties and no longer forces
  Twice Corrupted when a corruption implicit was dropped; the yellow widen note
  and per-row "not applied" badges are gone.
- Nyxih Helper and Stopwatch are the first two Companion pages; Helper is the default
  view. Stopwatch keeps the panel, categories and saved timers independent of the guide.
- The overlay is **owned by the game window in normal z-order**, not globally topmost:
  it stays visible over the game on its monitor, while browsers and other apps cover it
  normally.
- Nyxih Helper has a persistent **click-through** setting; when enabled the whole guide,
  including its title and header, passes clicks to the game.
- Campaign guide text is larger and readable in motion, with optional steps, gold passive
  rewards and blue spirit rewards called out.
- Item compare, market watch, regex builder and the search window are integrated into the
  same overlay.

- Lens, companion and price popup as separate overlay surfaces, positions persisted
  per display. **The lens only shows while a PoE client is running**; drag the N mark itself to
  move it (position remembered), click it to open the panel, opacity slider in Settings.
  The tray icon opens Companion on click and provides **Exit Nyxih** when the
  lens is hidden.
- Companion: zone progress from `Client.txt` (passive local log tail; updates while you play), quest checklist,
  build notes, settings. Opens **without taking focus** from the game; clicking in the
  game closes it again unless *Close when clicking away* is switched off.
- Price check: hover an item, press `Alt+Q`. Nyxih sends the game's own copy shortcut, reads
  the clipboard once, searches, and returns the cheapest listings as expandable item cards
  with per-mod deltas against your item.
- Screen check: press `Alt+S` and drag a box around a tooltip that cannot be copied
  (glass-case previews). Only the selected image is OCR'd; `Alt+Q` stays the exact path.
- **The popup opens with one general search, then charges nothing for fine-tuning.** Stat
  rows are ticked immediately; the `Search` button (or `Enter`) runs the single query that
  matches your selection. Rapid clicking cannot spend requests — a burst becomes one
  search, and the remaining budget is checked before sending.
- Default ticks follow the base: weapons tick damage, attack speed and crit (or spell
  damage, cast speed and gem levels for caster bases), armour life/res/suppression/
  movement speed, quivers attack speed/added physical/res, jewels crit multi/life,
  flasks effect/charge recovery. `Damage over Time Multiplier` is included on bases
  that can roll it (weapons, quivers, jewellery, jewels). You can override any of them
  before searching.
- Every stat has **min/max** fields. Property range sliders were removed for a cleaner
  window; mercenary warrants list their **skills and support gems** as selectable presence
  filters, grouped by skill.
- **Viscera** are matched by slot (head/arm/body/leg), with the implicit roll ticked by
  default; **gems** are priced by name, exact level, quality and corruption; **maps** by category,
  tier, blight flags and name/type; **blueprints** by revealed wings/escape routes/reward rooms and
  job requirements; **cluster jewels** with a dedicated pipeline (passive count archetypes,
  small-passive option enchant, notables, iLvl 84 effect bases, Voices count); **currency, oils,
  fossils, essences, catalysts and cards** by poe.ninja's trade-weighted average (live bulk
  offers as fallback).
- **League dropdown** in the header: switch the search to any PC league in one click; the
  choice is remembered. The list is de-duplicated across GGG's platform realms.
- Normal, magic and rare items default to a rarity filter **matching the item**. The
  Price Check rarity checkbox can turn that off to search any rarity, and the max ilvl
  control adds an upper item-level bound. Unique, Gem and Currency show their rarity as
  plain labels. Items without a trade rarity (for example warrants) do not get the
  rarity checkbox; uniques still search by name with `unique`.
- Unique cards show the **Kingsmarch disenchant (Thaumaturgic Dust)** estimate using the
  PoEDB value table and formula. Item level 84 is assumed when the tooltip does not print one;
  the card says so.
- **Manual fallback** when nothing is copied: one compact search for uniques,
  equipment bases, gems and currency, growing with its content. Gem choices come
  from game data, including Vaal and transfigured names; maps/tablets still use
  their dedicated path.
- **Cluster jewels** use `enchant.stat_3086156145` for passives, the exact option ID for the
  small-passive grant, `explicit.stat_*` for each notable, and `iLvl >= 84` for 12/6/3-passive
  effect bases. Cluster passives are exact: Large 8 = 8..8, 9 = 9..9, 12 = 12..12;
  Medium 4/5 = 4..5; Small 2 = 2..2; Voices pins its “grant nothing” count.
- **Overlay troubleshooting:** Path of Exile must run in **Windowed** or **Windowed Fullscreen**.
  An exclusive-fullscreen game can cover Nyxih's windows and flash the displays black when focus
  changes; Nyxih cannot draw over that mode.
- **Affix filters** use numeric **min** and **MAX** boxes (Awakened-style). Min is
  prefilled with a relaxed floor, MAX is empty by default and means unlimited, so
  better/higher-tier items are never hidden by a default ceiling.
- **Open in browser** lands on the exact search on the official trade site.
- Item and currency icons are **downloaded once** into `%APPDATA%\Nyxih\cache\icons` and
  served locally, so the UI does not depend on the CDN (refreshed monthly).
- Requests are paced by a sliding-window limiter that tracks GGG's published buckets
  (5/10s, 15/60s, 30/300s for search; 12/4s for fetch) and remembers a 429 block across
  restarts, so the tool does not get you rate limited. `npm run rate:test` proves it.
- **Optional trade login**: Settings → Login opens an in-app login window for
  `pathofexile.com` (PoE 2: `pathofexile2.com`). Electron's local session stores the
  site cookies; trade and live-search requests attach them only to the matching GGG
  host, and Logout clears them. **Not required** — normal use fits inside the shared
  IP limits; the limiter and a 5-minute result cache keep you out of trouble.
- Search and fetch results are cached for 5 minutes, so re-checking the same item makes no
  requests at all (second check: 58 ms, `cached: true`).
- `npm run smoke` boots the real app, drives all three windows, captures screenshots, and
  exits non-zero on a blank window or renderer error.

Not there yet: PoE2 maps/tablets as price checks, unidentified unique pricing, and
bulk exchange outside currency-type items. Full current list:
[docs/item-coverage.md](docs/item-coverage.md).

## Run it

```powershell
npm install
npm start              # lens appears, companion hidden
npm run smoke          # verification run, writes .smoke/*.png
npm run validate:data  # campaign JSON shape
npm run build:installer # closes Nyxih, packages NSIS, retries a Windows file lock
npm run dist           # portable + NSIS installer into dist/
```

Requires Node 22+ on Windows 10/11. Overlaying the game needs **Windowed Fullscreen**;
exclusive fullscreen draws above everything and no external app can change that.

## Data

The price-check matrices and their update pipeline are documented in
[docs/game-data.md](docs/game-data.md). Campaign files (`data/poe1-campaign.json`,
`data/poe2-campaign.json`) remain external, versioned and validated; PoE2 campaign
guide coverage is still incomplete.

## Updates

`version.json` at the repo root is the release manifest (latest app version and download
URLs). Campaign guide files are shipped with each release; an optional override in
`%APPDATA%\Nyxih\data\` wins if present. Installed builds check for a newer release on
startup and may download, install and relaunch automatically (with an “Updating Nyxih”
splash); an hourly check only reports availability, and Settings → Updates has manual
check/download/install controls. See [Documentation/UPDATES.md](Documentation/UPDATES.md).

## Licence, credits & safety

Nyxih is free and open source under **[GPL-3.0-only](LICENSE)**. The source and
the corresponding source for release binaries live in this repository
(release tags such as `v1.0.5`, `v1.0.4`, `v1.0.3`, `v1.0.2`, `v1.0.1` and `v1.0.0`). There is no warranty; see `LICENSE`.

- **[NOTICE.md](NOTICE.md)** — third-party software, fonts, data sources and
  trademarks, including the Fontin font (by Jos Buivenga / exljbris, used under
  its own free-font EULA and **not** covered by Nyxih's GPL licence), Electron
  and Chromium, the MIT-licensed npm dependencies, and the Path of Exile
  material that remains Grinding Gear Games' property.
- **[PRIVACY.md](PRIVACY.md)** — what Nyxih reads locally (passive local
  `Client.txt` tail for area/character/Services presence, clipboard on the
  price-check hotkey, a user-selected screen region for OCR), which third-party
  services it contacts (GGG websites and trade data, including War Atlas
  Conquerors castle data, poe.ninja, PoE Wiki / PoE 2 Wiki, GitHub updates,
  `services.nyxih.com` when you use Services or War Atlas), and how to delete your
  local/Services data.
- **[SECURITY.md](SECURITY.md)** — how to report a vulnerability privately.
- **[docs/1.0.0.md](docs/1.0.0.md)** — Nyxih 1.0 release documentation and
  verification summary.
- **[Documentation/TOS-NOTES.md](Documentation/TOS-NOTES.md)** — how Nyxih maps
  to GGG's third-party policy: local `Client.txt` tailing and on-demand
  clipboard/screen reads are disclosed in the app; game input is limited to
  explicit user actions (copy hotkey, custom chat commands, Trade Search
  travel/whisper, Services request/invite/decline commands, Regex Ctrl+F/Ctrl+V)
  and no loops or scheduled input; no game memory access or game-file
  modification. It also lists the undocumented GGG website character,
  trade and War Atlas castle endpoints used by some features, and flags those as
  an unresolved policy question.

Nyxih is an unofficial fan project and is not affiliated with or endorsed by
Grinding Gear Games. Path of Exile, its item data, icons and trademarks remain
the property of Grinding Gear Games and their respective owners. Support via
Ko-fi is optional and unlocks nothing.

## Community & support

Join the **[Nyxih Discord](https://discord.gg/CnsBF6vJnN)** for help, feedback
and updates. Nyxih is free and GPL-3.0-only; tips are optional and unlock nothing.

<a href="https://ko-fi.com/nyxih"><img src="Documentation/media/kofi-badge-dark.png" height="72" alt="Support me on Ko-fi"></a>

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
