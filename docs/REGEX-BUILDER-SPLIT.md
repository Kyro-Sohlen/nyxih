# Regex Builder: available list + added list side by side

**Date:** 2026-12-15  
**Scope:** Regex Builder modifier picker (0.103.7)

**Current update (1.0.1319–1.0.1320):** grouped recipes extend this layout without changing its equal two-column split. Wanted rows can now sit under `.rb-rule-group` headings (`required` / `any one matches`) produced by `wantedAffixGroups`; all separately required rows are aggregated under one Required heading. Clear all also clears `state.affixGroups`, and choosing a flat All/Any mode clears grouping and refreshes the Added headings. In grouped editing the mode row also has Required and Any one matches targets; Available rows then show one Add button instead of Want/Avoid, and any-one headings have Add here target buttons. `generateAffixRegex` is group-aware (one quoted OR term per required group); normal flat selections still produce the same regex as before. Tablet subcategory tabs and recipe cards live above the Modifiers block only while the compact title-row **Templates** picker is open; it is closed by default since1.0.1322 so every category opens as a blank new regex. Opening Tablets defaults to the small Universal group and choosing a recipe closes the picker again. Since1.0.1321 built-in recipes are read-only: selecting one omits remove/Add/target controls and disables editable fields. Choose Edit a copy to unlock a new unsaved copy, or Save copy to store an unchanged user-owned copy and continue editing that saved copy.

## Request

> "when somewhere we have these long lists, we can divide that area horizontally
> into two, left side this list, right side what we already added to the list,
> plus a clear button which clears all"

The long list in the screenshot is the Regex Builder **Modifiers** section.

## What changed

The Modifiers block is now split horizontally into two independently scrollable
columns:

- **Left — Available:** the existing searchable modifier list with Want/Avoid,
  tier/T17 tags and regex code. The search box, quick-avoid presets, Match
  wanted All/Any, and Hide T17-only controls stay above the split.
- **Right — Added:** every modifier currently selected for the category:
  wanted first (in selection order), then avoided. Each row shows a
  `Wanted`/`Avoided` badge, the modifier name, its regex, and a **×** remove
  button. The header shows `N wanted · M avoided` and a **Clear all** button.
- An empty state explains how to add modifiers when nothing is selected.

Both lists use the same max height (300 px) and scroll independently. At narrow
window widths (viewport ≤ 900 px) the columns stack vertically; the default
980 px and wider layouts keep the horizontal split.

## Behaviour

- **Want / Avoid** toggles keep their existing semantics and regex output; they
  now also refresh the Added column and counts immediately without re-rendering
  the whole main area, so search focus/caret and list scroll stay put.
- **Remove (×)** deletes only that modifier from the wanted/avoided maps, clears
  its left-row state, refreshes counts and the search-string preview.
- **Clear all** removes all wanted and avoided modifiers for the current
  category, clears the left rows' active states, empties the Added column,
  updates counts and the preview, and disables itself. It does **not** clear
  core filters, search text, custom extra text or the regex name.
- The Added column is independent of the left search/filter: a selected
  modifier stays visible on the right even when the current search or
  Hide T17-only hides it on the left.
- Presets, quick-avoid buttons, Hide T17-only, category switches and game
  switches still re-render the main view and now rebuild the Added column,
  counts and Clear-all state from the current maps.
- `buildRegex`/`regex-core.js` were not changed; generated search strings are
  identical for the same selections.

## DOM contract / implementation

- `src/renderer/js/regex-builder-window.js`:
  - `selectedAffixEntries()`, `selectedAffixHtml()`, `selectedListHtml()`,
    `renderSelectedList()` (near the top of the render helpers);
  - split markup in `renderMain()` with `#rb-affix-list` on the left and
    `#rb-selected-list` on the right;
  - `#rb-affix-count` moved into the right-column header; `#rb-clear-all`;
  - selected rows: `.rb-selected.is-want` / `.is-avoid`,
    `data-selected-affix`, `data-selected-kind`;
  - remove buttons: `data-remove-affix` (and `data-remove-kind`);
  - event handlers for remove and Clear all in `bindMain()`.
- `src/renderer/styles/regex-builder.css`:
  - `.rb-affix-split` equal two-column grid (`minmax(0,1fr) minmax(0,1fr)`, 10px gap);
  - right panel styling, selected badges/remove buttons, Clear-all states;
  - shared left/right scroll rules and the ≤900 px stacked fallback.

## Verification

- New `test/regex-builder-ui.test.mjs` (8 tests): extracts the selected-list
  helpers and handlers and checks wanted/avoided ordering, counts, Clear-all
  disabled state, remove/toggle effects, search isolation, scroll/grid CSS,
  and readable font sizes (no new label below 10 px). Existing regex parity and
  PoE1 regex tests also pass (30/30 combined).
- Startup smoke: opens Regex Builder, checks two columns, clicks Want on one
  row and Avoid on another, verifies the Added column/counts/left states,
  captures `nyxih-regex-builder-split.png`, removes the wanted entry, then
  clicks Clear all and verifies zero selections, zero left active rows,
  `0 wanted · 0 avoided`, disabled Clear all, empty state, and a changed
  preview. Report fields: `regexSplitOk`, `regexClearOk`.
