# Builds — Path of Building and SolvedExile viewer

The **Builds** window (book icon on the Companion rail, beside War Atlas) is a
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
  and remembers it. The build-picker dropdown lists every `.xml`
  under those roots grouped by source (subfolders become `Folder/Build`).
  Selecting one reads that saved file directly; nothing is written to PoB's
  files or uploaded. If no library is found the Import flow below still works.
- Previously imported codes/links are still remembered locally (up to 30) and
  appear in the same dropdown under **Imported into Nyxih**, but the old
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
  and **Skills** dropdowns remain available for independent mixing.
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
  The image CSS uses contrast-optimized scaling and no drop-shadow filter.
  Accent-folded names (for example `Doppelgänger`/`Doppelganger`) are matched.
- **Skill Gems:** every skill group and gem with level, quality, support /
  corrupted / disabled state and main-skill marking. **Right-click** a gem for
  *Search gem on Trade* and *Copy gem text*; a compact **Trade** button is also
  shown. Support gems are detected from PoB's gem id.
- **Passive Tree:** the selected spec's allocated-node count, mastery count,
  tree version, class and a reminder that the full node drawing is not included
  yet. The build code/link can be copied to edit the tree in Path of Building.
- **Notes:** the build's PoB notes with `^7` / `^xRRGGBB` colour codes stripped.

## Trade bridge

Trade actions reuse Nyxih's existing price/trade pipeline:

1. PoB item blocks omit the clipboard's `Item Class:` header. The item class is
   resolved from Nyxih's bundled base-item data and mapped to the trade class
   (for example `TrapTool → Traps`, `Warstaff → Quarterstaves`,
   `UtilityFlask → Charms`). PoB-only `Implicits: N` bookkeeping lines are
   removed for the query; the raw item text on screen is untouched.
2. Gems are converted to a small clipboard-shaped gem item (`Item Class: Skill
   Gems` or `Support Gems`, name, level, quality, corruption). PoE2 gem pricing
   uses level and quality; support gems use the `Support Gems` category.
3. The main process runs a normal price/trade query with the build's game and
   that game's saved league, then opens Nyxih's Trade Search window with the
   resulting query. A gem search is non-corrupted unless the PoB gem is
   corrupted.

The right-click menu is custom so it stays inside the window; `Escape` closes
it. The search itself still hits GGG when clicked, like any Trade Search.

## Limits / next step

- **No DPS recalculation.** PoB only stores sidebar stats for its active
  combination. A different preset is shown accurately from its gear/gems/tree
  data, but its numbers are not computed by Nyxih.
- **No full tree drawing yet.** The imported tree spec and point count are
  shown; the actual passive-tree layout and node drawing are the planned next
  step. This is a viewer, not a planner.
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
