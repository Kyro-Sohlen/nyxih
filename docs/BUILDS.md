# Builds — Path of Building and SolvedExile viewer

The **Builds** window (book icon on the Companion rail, beside War Atlas) is a
local, read-only Path of Building / SolvedExile viewer. It is a build *importer
and trade bridge*, not a second PoB calculator: Nyxih reads the build data and
the exporter's cached stats, and never pretends to recalculate a different
preset's DPS.

## Import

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
- Up to 30 builds are kept in the window's local storage under
  `nyxih.pobBuilds.v1`; the last selected build is remembered separately. The
  **Remove** X in the saved list deletes one after confirmation.
- Re-import the same build to refresh it after editing in PoB.

## What the window shows

- **Build header:** name (optional import name, otherwise class + main skill),
  game, class/ascendancy, level and import date. A code or link source can be
  copied from the header.
- **Cached sidebar stats:** PoB `<PlayerStat>` values present in the export
  (Life, Energy Shield, Mana, Spirit, Total/Full/Combined DPS and resistances),
  plus Effective HP / Armour / Evasion where supplied. SolvedExile link shares
  supply their cached `summary` (Life, ES, DPS, resistances, eHP, armour,
  evasion, etc.). These are displayed only when the item set, tree spec and
  skill set match the combination that was active when the exporter saved the
  share. Switching any of them hides the cached stats and says so — no fake
  recalculation.
- **Presets:** PoB item sets, tree specs and skill sets are read separately.
  When all three share titles (for example `Leveling`, `Maps`, `Endgame`), a
  **Preset** dropdown selects the matching combination. The **Items**, **Tree**
  and **Skills** dropdowns remain available for independent mixing.
- **Items:** a gear grid for the selected item set with slot, rarity-coloured
  name, base type and a **Trade** button. **Right-click** an item for *Search
  item on Trade* and *Copy item text*.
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
- **No edits to the saved build** and no upload. Edit in PoB and re-import.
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
