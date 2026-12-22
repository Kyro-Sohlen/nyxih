# Builds — Path of Building and SolvedExile viewer

The **Builds** window (connected-node tree icon on the Companion rail, directly under Companion) is a
local, read-only Path of Building / SolvedExile viewer. It is a build *importer
and trade bridge*, not a second PoB calculator: Nyxih reads the build data and
the exporter's cached stats, and never pretends to recalculate a different
preset's DPS.

## Import

- **Saved Path of Building builds come first.** On open Nyxih finds PoB's
  library itself: installed PoE1/PoE2 `Documents\Path of Building\Builds` and
  `Documents\Path of Building (PoE2)\Builds` folders, the usual
  `%APPDATA%\Path of Building Community...` executables, a currently running
  PoB, a previously located `.exe`, and portable/relocated libraries
  (`Settings.xml` `<Misc buildPath="...">` or a `Builds` folder beside the
  `.exe`). **Refresh** rescans, **Locate PoB** selects `Path of Building.exe`
  and remembers it. The build-picker (a short themed popup) lists every `.xml`
  under those roots grouped by source (subfolders become `Folder/Build`).
  Selecting one reads that saved file directly; nothing is written to PoB's
  files or uploaded. If no library is found the Import flow below still works.
- Previously imported codes/links are still remembered locally (up to 30) and
  appear in the same picker under **Imported into Nyxih**, but the old
  saved-build rail is gone.
- Paste a Path of Building share code, raw PoB XML, or a `https://pobb.in/<id>`
  link into **Import build**.
- Codes are base64url + zlib XML. `PathOfBuilding2` files are treated as PoE2
  builds and `PathOfBuilding` files as PoE1 builds.
- **SolvedExile links** are accepted too: `/preview#b=<handle>/<slug>`,
  `/u/<handle>/<slug>` and `/b/<shortSlug>` on `app.solvedexile.com`. The main
  process resolves the link through SolvedExile's public share RPC
  (`auth.solvedexile.com`), then decodes its `SEJ1:` gzip-JSON code locally; a
  raw `SEJ1:` code can be pasted directly. SolvedExile uses a public
  publishable key embedded in its web bundle for those read-only RPCs.
- SolvedExile item set, tree spec and skill set order/titles are read as
  exported. Its item blocks include extra metadata and `{tags}{mod}`
  annotations; Nyxih strips only that SolvedExile bookkeeping before display
  and Trade Search. SolvedExile shares do not include notes.
- A pobb.in link is fetched by the Electron main process from
  `https://pobb.in/pob/<id>`; the share code is decoded locally. Nothing is
  uploaded to Nyxih.
- Re-import the same build to refresh it after editing in PoB.

## What the window shows

- **One-line picker toolbar:** the build dropdown is the title — there is no
  separate big build heading, no PoB source heading and no folder-path line.
  The same row contains **Refresh**, **Locate PoB** and **Import build**.
- **Compact meta row:** game, class/ascendancy, level and saved/import date;
  imported link/code sources can copy their link/code from there. A web source
  button is labelled **Import from web** (not an export/share action).
- **Cached stats rail:** PoB `<PlayerStat>` values present in the export
  (Life, Energy Shield, Mana, Spirit, Total/Full/Combined DPS and resistances),
  plus Effective HP / Armour / Evasion where supplied. SolvedExile link shares
  supply their cached `summary` (Life, ES, DPS, resistances, eHP, armour,
  evasion, etc.). These are displayed only when the item set, tree spec and
  skill set match the combination that was active when the exporter saved the
  share. They now fill the left rail (Defences / Damage / Resistances) instead
  of taking a row above the paper doll. Switching any of them shows a rail note
  instead of mismatched numbers — no fake recalculation.
- **Presets:** PoB item sets, tree specs and skill sets are read separately.
  When all three share titles (for example `Leveling`, `Maps`, `Endgame`), a
  **Preset** dropdown selects the matching combination. The **Items**, **Tree**
  and **Skills** dropdowns remain available for independent mixing. The top
  pane (source bar, build header, presets and tabs) is pinned; only
  `#pb-main-scroll` scrolls the content area.
- **Items:** the **in-game inventory layout**, using the game's slot proportions
  instead of a custom grid: tall 2×4 weapon columns on the far left/right,
  2×2 Helmet top-centre, 1×1 Amulet below the helmet on the right, 2×3 Body
  Armour under the helmet, 1×1 Rings flanking the body, 2×2 Gloves under the
  left ring and Boots under the right ring, and a 2×1 Belt below the body.
  Unfilled equipment slots keep their empty frames so the layout stays stable.
  A compact row of flasks/charms and a row of tree-socketed jewels (PoB
  `<Sockets><Socket>` and SolvedExile `sockets`) sit underneath **without**
  "Flasks & charms"/"Jewels" labels. Each equipped tile shows its real
  rarity-bordered item art. Hover or keyboard-focus shows the PoB-style item
  tooltip (slot, rarity-coloured name/base and stat lines); **right-click**
  opens *Search item on Trade* / *Copy item text*. Rare/magic gear uses its
  base art, uniques use their own art, and missing art falls back to a labelled
  slot glyph rather than inventing an image.
- **Weapon-set tabs:** every build shows **I / II** above both weapon columns
  (they switch the same active set). Set II uses PoB's `Weapon 1 Swap` /
  `Weapon 2 Swap` slots; set III uses `Weapon 1 Set 3` / `Weapon 2 Set 3`.
  The **III** tab appears only for the PoE2 **Master at Arms** ascendancy
  (the Manifold Master / "Gain an additional Weapon Set" ascendancy); ordinary
  ascendancies always stay at I/II even if imported data happens to contain
  set-3 slots. The export's saved active set is selected initially. PoE1
  respects `useSecondWeaponSet` and never shows III.
- **Item art sources (sharp, not stretched thumbnails):** for PoE2, the
  212px-class original WebP art from `cdn.poe2db.tw/image/Art/...webp` first,
  mapped by `data/poe2/highres-icons.json` (5,016 base + 509 unique visual
  identities, generated by `scripts/build-poe2-highres-art-manifest.cjs` from
  the bundled PoE2 game export); the old 32px PNGs under
  `data/poe2/base-icons/` remain the offline/missing-item fallback. For PoE1,
  the bundled `data/poe1/base-icons.json` visual-identity map (4,513 base +
  1,393 unique names, generated by `scripts/build-poe1-icon-manifest.cjs` from
  the repo's RePoE-derived `base_items.json`/`uniques.json`) gives the original
  legacy `web.poecdn.com/image/Art/...png` URLs immediately. Both then use the
  existing trade price-check base-icon cache; a genuinely unseen base/unique
  gets a bounded, rate-limited GGG trade search/fetch (cached in
  `cache/build-icon-cache.json`). Icon URLs use `nyxih-icon://`,
  `web.poecdn.com` or `cdn.poe2db.tw`; the Builds window CSP allows all three.
  The image CSS uses normal smooth browser scaling and no drop-shadow filter.
  Accent-folded names (for example `Doppelgänger`/`Doppelganger`) are resolved
  to the high-resolution manifest key before the legacy key, so accented
  uniques such as Mjölner no longer fall back to a tiny PNG.
- **Skill Gems:** up to four in-game-style group card columns (fewer on
  narrower panes) with gem icons, attribute-coloured names (red Strength / green
  Dexterity / blue Intelligence / ivory white), a ★ DPS line for the main
  group and disabled-state fading. Hovering/focusing a gem opens a proper
  panel with its type/tier, tags, description, level/quality and corruption.
  Support gems state the **Uncut Support Gem** tier directly on the row and as
  “Cut from Uncut Support Gem · Level N or higher” in the panel. **Right-click**
  a gem for *Search gem on Trade* and *Copy gem text*. Gem metadata is shipped
  as `data/<game>/gem-info.json` (generated by
  `scripts/build-gem-info-manifest.mjs`), so no game export or network is
  needed for the hover panel.
  Items and gems are **one page** now: the *Items & Gems* tab shows the paper
  doll first and the Skill Gems groups directly below it (`.pb-gems-inline`);
  there is no separate Skill Gems tab.
- **Passive Tree (PoE2 — official GGG data + PoB2/GGG DDS art + PoB2 connector textures):** the layout/graph source of truth is GGG's maintained public export [`grindinggear/poe2-skilltree-export`](https://github.com/grindinggear/poe2-skilltree-export) `data.json` (fetched by `scripts/fetch-poe2-ggg-export.mjs`; adapter `scripts/build-poe2-official-tree-data.mjs`). The current official export has 12 classes, 5,593 node records including 172 unnamed unreleased-placeholder records (excluded); Nyxih renders **5,440 rendered nodes (5,421 official named + 19 restored PoB2 campaign stat/quest reward nodes) / 5,657 connectors / 2,046 groups** (3,239 small, 1,325 notable, 38 keystone, 434 mastery OnlyImage, 67 jewel sockets, 26 ascendancy starts, 305 attribute, 6 class starts). Campaign nodes are restored around the centre with their bonus icons/frames from `data/poe2/campaign-nodes.json` and highlight as allocated/collected vs faded/missing. Nodes use the official `x`/`y` directly; stats are official GGG strings with keyword markup cleaned for tooltips; curved rows carry official precomputed `orbitX`/`orbitY` arc centres. **Important:** official `connections[].orbit` is zero-based; the adapter maps official orbit+1 to PoB OrbitN textures/radii (official 0→Orbit1 when a centre exists), official orbit0 without centre→straight LineConnector sentinel, and rows without a `connections` entry→orbit0 same-orbit/straight fallback. Official `out` edges are filtered with PoB's connector eligibility (no OnlyImage/ClassStart/self/different-ascendancy edges). Visual fields the export does not include (`nodeOverlay` frame names, ascendancy display names, `connectionArt`) are decorated by skill id from the compact `data/poe2/pob2-art-reference.json` (PoB2 1_0); official icon `.png` → DDS atlas paths and activeEffectImage/mastery patterns all resolve. Legacy PoB-only tattoo/boon centre nodes are **not** injected into the official graph.
  Art: all DDS-derived atlases under `src/renderer/assets/tree-poe2/` (619 icon sprites incl. restored campaign icons, 127 thick official frame names, 63 mastery patterns, 10 class background sheets, BGTree) at PoB2's real target sizes (normal 37/54, ascendancy normal 37/80, ascendancy notable 54/100, notable 54/80, keystone 82/120, socket 76, OnlyImage 380, ascendancy-start 50). All **5,657 connectors use PoB2 `BuildConnector`/`BuildArc` quads texture-mapped with the 60 official `LineConnector`/`Orbit1..9` Normal/Active PNGs** (not hand-drawn strokes). Sockets use overlay art as base, ascendancy starts draw only AscendancyMiddle, class starts draw the class illustration.
  **Allocation highlight like game/PoB:** allocated nodes and allocated connector quads draw full brightness/gold; every unallocated node stays visible but faded (icon alpha 0.30, frame 0.45, mastery pattern 0.24; normal connectors 0.32). **Only the imported build's chosen ascendancy is shown** — visible entries are filtered before hit-testing/groups/edges to the shared main tree plus nodes matching `ascendClassName` (or inferred from allocated ascendancy nodes); PoE2 shows only the chosen ascendancy art as the centre class portrait (no extra right-side copy); its ascendancy nodes and connector quads are shifted so the old ascendancy-portrait anchor sits at world origin — i.e. inside/around the middle portrait like in-game. PoE1 shows only the chosen ascendancy medallion. All other classes/ascendancies are hidden. The chosen portrait is full; nodes/edges from other classes never render. Search/similar/hover rings remain on top.
  **Smooth movement:** static scene cache keyed by canvas size + zoom + pan makes hover/search blit the cache plus rings only. During drag-pan/wheel zoom, the previous crisp frame is GPU-composited with a quick transform (`drawTreeArtPreview`) with no 10k node/quad redraw per pointer event; a crisp redraw is scheduled after wheel idle / on pointer-up. Preview/test shows pan view changing with no page errors. On first load a build with allocations opens focused on the allocated path at a readable zoom (fixture 335%, clamped 2.6–6.5×; no-allocation builds open full-tree); Reset remains full-tree fit at 100%. Ascendancy sprite indices are 1-based per ascendancy (Monk base Class0; Martial Artist Class1; Invoker Class2; Acolyte of Chayula Class3); Acolyte of Chayula uses its own purple Breach art, not Invoker. PoE1 uses the same scene cache, faded unallocated opacity (icons 0.50/frames 0.60/mastery 0.40/portraits 0.35) and preview behavior with its exact 3_27 data/art.
- **PoE1 full GGG/PoB tree design (exact PoB 3_27 data):** PoE1 no longer uses
  the dot fallback. It renders from PoB Community's TreeData **3_27** art
  copied into `src/renderer/assets/tree-poe1/` (10.39 MiB): active and
  inactive GGG skill sheets (2,769 node icons), 311 mastery icons, frames,
  class-start/group background sheets, six large class illustrations
  (`BackgroundStr/Dex/Int/...`) and the normal + 13 bloodline ascendancy
  portrait sheets. The view shows the large class illustration and class
  start emblem in the middle and **all 32 ascendancy medallions in the outer
  ring**; the selected ascendancy (for example Occultist) is bright and the
  others are half-faded as in PoB. `data/poe1/tree-art.json` (180 KiB) is
  generated by `scripts/build-poe1-tree-art-manifest.mjs`.
  `data/poe1/passive-tree-dots.json` is generated directly from PoB's
  `TreeData/3_27/tree.lua` by `scripts/build-poe1-pob-tree-data.mjs`: **2,808
  visible nodes / 2,748 connectors / 754 groups**, including 311 masteries,
  32 ascendancy starts and 7 class starts (PassiveSpec's exact visible-node
  filter). This replaces the old RePoE 3.27 positions, which placed 495 nodes
  in the wrong groups (the bottom-left pile of overlapping ascendancy
  medallions) and added class-start/mastery/cross-ascendancy connectors
  (including 15,000-unit "random" lines). Active/inactive node art, frames,
  class-start centre art, search/hover/similar and zoom/pan all use the same
  canvas pipeline as PoE2.
- **Item panels:** hover an item for a GGG-style panel — centred gold-rimmed
  nameplate, hairline sections, Requires/Quality/Sockets properties, implicit
  and explicit mods, crafted/enchant/fractured/rune colours, coloured socket
  letters, corruption flags and an Item Level footer. PoB `Unique ID`
  bookkeeping isn't shown. Flask/charm slots are 52×100 px (44×84 in short
  windows). PoE1 flask source images from GGG are 234×156 three-panel strips
  (overlay + glass + liquid); `scripts/build-poe1-flask-icons.py` composites
  them once into 96 single 78×156 bottle PNGs (58 base + 45 unique names,
  shared files deduplicated) under `data/poe1/flask-icons/`, served through
  `nyxih-icon://base/poe1-flask-*`. That fixes the tiny multi-object "flask"
  look; the real bottle renders 42×90 inside its 52×100 slot.
- **Pinned layout:** `.pb-main` is a flex column with hidden overflow;
  `.pb-main-top` stays fixed and `#pb-main-scroll` is the only vertical
  scroller for the tab content. The sidebar keeps its own independent scroll.
- **Menus:** the Build picker, Preset, Items, Tree and Skills dropdowns are
  custom themed popups (330 px wide max, scrollable), not the wide white
  native Windows list. The native `<select>` remains underneath for the
  existing change handlers and accessibility/tests.
- **Notes:** the build's PoB notes with `^7` / `^xRRGGBB` colour codes stripped.

## Trade bridge

Trade actions reuse Nyxih's existing price/trade pipeline:

1. PoB item blocks omit the clipboard's `Item Class:` header. The item class is
   resolved from the shipped compact `data/poe1/base-classes.json` /
   `data/poe2/base-classes.json` maps (the full game exports are development
   snapshots and are not packaged) and mapped to the trade class
   (for example `TrapTool → Traps`, `Warstaff → Quarterstaves`,
   `UtilityFlask → Charms`). PoB writes no clipboard `--------` dividers, so
   preparation rebuilds the header / metadata / modifier sections, removes
   `Implicits: N` and normalises `Quality: 0` to a percentage. Without that
   every rare reached the parser with zero mods (`no-mods`); uniques only
   worked through the name/layout fallback. The raw item text on screen is
   untouched.
2. Gems are converted to a small clipboard-shaped gem item (`Item Class: Skill
   Gems` or `Support Gems`, name, level, quality, corruption). PoE2 gem pricing
   uses level and quality; support gems use the `Support Gems` category.
3. The main process runs a normal price/trade query with the build's game and
   that game's saved league, then opens Nyxih's Trade Search window with the
   resulting query. Builds item trades pass `allStats:true`: **every resolved
   stat** (including Strength, Minimum Endurance Charges and charge-on-kill)
   starts ticked; if the exact roll combination has zero listings, numeric
   minima are relaxed to presence while all stat rows remain in the query.
   Every Trade stat row now has a checkbox-style active/inactive toggle: an
   inactive stat stays saved/editable in its group (values and weight kept)
   but is sent to GGG with `disabled: true`, so it does not restrict the
   search; toggle it back on instead of removing/re-adding. Remove × still
   deletes the row. Designers: active icon ✓/inactive ○, dimmed `.is-inactive`.
   A gem search is non-corrupted unless the PoB gem is corrupted. PoE1 gems
   are ordinary tradeable gems: their panel carries no Uncut support/tier
   callout, and right-click Trade sends a `Support Gems`/`Skill Gems` query in
   PoE1.
4. Trade Search is per-window game-aware. Importing a Builds query from the
   other game calls `adoptImportedSearchGame`, which replaces the window's
   `state.meta`, game label/title, league list, filters and result state before
   importing (without changing the global Settings profile). This prevents a
   PoE2 Search window from keeping PoE2 while showing PoE1's `Covens` league —
   pressing Search then produced GGG `Invalid query`.
5. Trade listing art uses real in-game footprints: ring 44–52 px, amulet
   46–54 px, jewel 42–50 px, belt 46–54 px (~48 px inventory cell) instead of
   the old half-size 22–30 px icons.

The right-click menu is custom so it stays inside the window; `Escape` closes
it. The search itself still hits GGG when clicked, like any Trade Search.

## Limits / next step

- **No DPS recalculation.** PoB only stores sidebar stats for its active
  combination. A different preset is shown accurately from its gear/gems/tree
  data, but its numbers are not computed by Nyxih.
- **The tree is a viewer, not a planner.** It never
  allocates, edits or recalculates nodes; the build code/link still opens in
  Path of Building for editing.
- **No edits to the saved build and no writes to PoB's folders.** Edit in PoB,
  save, then Refresh/reopen the Builds window to reload the file. Links/codes
  still use Import. Nothing is uploaded.
- PvP, custom legacy PoB forks and undocumented tags are best-effort. A build
  with malformed XML or no item/skill/tree sections is rejected with a readable
  status message.
- **SolvedExile version 1 only:** the `SEJ1:` JSON model is parsed
  best-effort; a future `SEJ2:` / model change is rejected with a readable
  message. SolvedExile shares do not include notes.
- `pobb.in` and SolvedExile availability/response formats are third-party
  concerns; a plain PoB share code always works without either service.

## Attribution

Path of Building Community and its PoE2 fork are MIT-licensed community
projects. Nyxih reads their XML/share-code format for interoperability; the
builds, notes and data inside an imported build remain their authors' and
Grinding Gear Games' material. No PoB calculation engine is bundled. See
[NOTICE.md](../NOTICE.md).

SolvedExile is a separate third-party Path of Exile build planner. Nyxih reads
only its public shared-build links/codes for interoperability, on explicit
import, and does not bundle its application code, calculation engine or game
data. Its names and marks remain their owners'; no affiliation or endorsement
is implied.
