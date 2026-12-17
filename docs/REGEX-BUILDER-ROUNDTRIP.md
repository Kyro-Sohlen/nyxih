# Regex Builder: reopen a saved regex with its settings loaded

**Date:** 2026-12-17  
**Scope:** Regex library → Regex Builder (0.109.0)

## Request

> “once i create a regex i can only manually change the text... it would be nice
> if the regex could be opened in the regex builder which recognises whats
> written there and loads those setting so we can easily modify it”

The Regex library already had **Edit** for raw text and **Builder** for making a
new regex, but no bridge back from a saved string to builder fields.

## What changed

- **Open in Builder** is now available in two places in the Regex view:
  - the row action (the regex icon) opens the saved regex straight in the
    Builder;
  - the Edit dialog has an **Open in Builder** button (shown once there is a
    body), which hands the current name, regex, category and file id over.
- The Builder receives the saved item and **recognises its quoted terms**:
  base, rarity, tier/revives, tablet uses/type, logbook factions, flags,
  threshold fields, linked sockets, wanted/avoided modifiers, custom text, and
  ignored/extra terms.
- It selects the matching category and game profile from the regex content
  (for example, `"Waystone" …` → PoE 2 Waystones / Maps; `"Map \(Tier" …` →
  PoE 1 Maps), so a saved PoE 1 regex can still be edited while the app profile
  is PoE 2. The Builder header shows which profile it recognised; **Start new**
  returns to the active game profile.
- Reopened regexes show **Editing saved regex · <name> — updates save over this
  file**, and the save button becomes **Update regex**. Updating writes the
  same regex file (renaming it if the name changed, and moving it if the
  category changed) instead of creating a duplicate. **Start new** clears the
  edit state and returns to normal **Save regex**.
- The builder preview is the rebuilt string. For every builder preset and the
  user's saved example, the rebuilt string is byte-for-byte the saved regex.

### Example: the reported regex

`Waystones Maps · Juicy rare maps` (library category `Tablets`) was saved as:

```text
"Waystone" "y: r" "m rar.*([6-9][0-9]|5[1-9]|50|[1-9][0-9]{2,})%" "k s.*([3-9][0-9]|2[1-9]|20|[1-9][0-9]{2,})%"
```

Opening it in the Builder now loads:

- category **Waystones / Maps**, base **Waystone** required;
- Rarity **Rare**;
- **Item rarity min 50**, **Pack size min 20**;
- saved name, library category `Tablets`, and the preview above.

Change 50 to 60, press **Update regex**, and the same file is rewritten with the
new threshold instead of a second copy appearing.

## Recognition and preservation

The inverse parser lives in `src/renderer/js/regex-core.js`
(`parseSavedRegex` / `parseRegexForCategory`). It parses top-level quoted
segments and maps each one back to builder state:

- **Exact inverse where possible:** minimum-roll fields use the same
  `minNumberPattern` map (0–999); tier/revive ranges are enumerated; tablet
  types, logbook factions, flags and linked-socket permutations are matched
  against their generated patterns.
- **Unknown text is never dropped:** unrecognised quoted terms or raw text are
  kept as-is and shown under *Extra text* / a *Kept unchanged* note, then
  appended to the rebuilt regex. A single unknown quoted term is placed in the
  editable **Extra text** field.
- **Non-exact manual regexes:** if a manual string cannot be rebuilt exactly,
  the Builder shows a notice; recognised settings still load, and unknown
  pieces remain appended. The raw editor is still available for arbitrary
  regex work.
- **Single custom terms stay editable:** a lone unmatched quoted term is loaded
  into the **Extra text** field; two or more unmatched/raw pieces stay in the
  read-only kept-terms list so nothing is lost or duplicated.

## Related files

- `src/renderer/js/regex-core.js` — inverse parser, category/profile scoring,
  `extraRaw` support in `buildRegex`.
- `src/renderer/js/regex-builder-window.js` — load/apply saved regex, editing
  banner, **Update regex**, **Start new**, extra-term note, profile override.
- `src/renderer/js/views/library.js` — row **Open in Builder** action and Edit
  dialog button.
- `src/preload/preload.js`, `src/main/ipc.js`, `src/main/main.js` — hand the
  saved regex to the Builder (new window initial payload or event for an
  already-open window).
- `src/renderer/styles/regex-builder.css` — editing bar, notice and kept-terms
  note.
- `test/regex-roundtrip.test.mjs` — user example, all 37 presets, modifiers/
  avoids/custom/sockets/types/flags, category/profile inference and
  unknown-term preservation.
- `test/regex-categories.test.mjs` — updating by file id, rename without
  duplication.
- `src/main/main.js` smoke — opens the saved sample in the Builder, verifies
  every loaded field and the Update label, loads a second regex into the open
  window, then checks **Start new**.

## Verification

- `node --test test/regex*.test.mjs` — 23 pass (including 5 new round-trip tests
  and the update-by-id test).
- Source smoke: `regexEditOk: true` (both initial payload and existing-window
  load), `regexSplitOk: true`, `regexClearOk: true`; screenshot
  `Documentation/media/regex-builder-edit.png`.
