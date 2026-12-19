# Live Search minipanel: bigger, expandable, scroll-stable

**Date:** 2026-12-15  
**Scope:** Trade Search Live Search popup (0.103.7)

## Request

- Let players click the compact live hit popup to expand it into a scrollable
  list of every hit we have for the current live search.
- Do not let the list jump back to the top when a new hit arrives while they
  are scrolling down.
- Add a **Back to top** button.
- Make the minipanel slightly bigger overall — everything was too small.

## What changed

### Bigger, more readable panel

| Property | Before | After |
| --- | --- | --- |
| Width | 360 px | **420 px** |
| Compact rows | 3 × 28 px | **3 × 36 px** |
| Header/chrome | 36 px | **44 px** |
| Expanded visible rows | — | up to **10** (up to 440 px tall, then scrolls) |
| Row name / price | 11.5 / 10.5 px | **13 / 12 px** |
| Header label / buttons | 10.5 / 10 px | **12 / 11 px** |
| Header icon buttons | 22 px | **26 px** |
| Coin icon | 13 px | **15 px** |
| Row action button | 21 px / 9.5 px | **24 px / 10.5 px** |

The popup still grows from one row to its compact three-row height while
waiting, keeps its top-of-screen default position fraction and drag handle, and
clamps to the display work area when expanded.

### Compact → expanded

- Store up to **200 hits** for the current live search (the same cap as the
  Trade Search live feed) instead of only three.
- Compact view still shows the latest **3**. The chevron in the header (and a
  click anywhere on the compact panel that is not a button or the drag handle)
  expands it.
- Expanded view renders all stored hits newest-first in a scrollable list;
  the window height shows up to 10 rows and the rest scrolls. A footer shows
  `N hits · newest first`, **Back to top** and **Show less**; the chevron also
  toggles expanded/collapsed.
- The expand affordance only appears when there are more than three hits.
  Expanded rows keep their **Open in trade** buttons, and any stored hit can be
  opened (not only the newest three).
- Starting a different live search, stopping, hiding the popup or switching the
  popup off resets it to the compact view.

### No scroll jump while new hits arrive

The popup now renders incrementally instead of replacing the whole list:

1. When the user is at the top (`scrollTop <= 4 px`), new hits prepend above and
   the list stays at the top so the newest item is visible.
2. When the user has scrolled down, the renderer records the first visible row
   and its offset from the top of the list. New hits are inserted with
   `insertAdjacentHTML('afterbegin', …)`; the scroll position is adjusted by
   exactly the inserted rows' height so the row being read stays at the same
   offset. The same anchor logic repairs the position if a full rebuild is ever
   needed (for example when the 200-hit cap drops old tail rows).
3. Status/sound updates that do not change the row IDs never touch the row DOM,
   so they cannot interrupt a wheel scroll.
4. CSS sets `overflow-anchor: none` on the list so Chromium's automatic scroll
   anchoring does not double-adjust our explicit anchor.
5. The newest row still gets the mint "new hit" glow; older rows do not
   re-glow, and expanding after several compact updates does not mark already
   seen hits as new.

### Back to top

The expanded footer has **Back to top**, which sets the row list's scroll
position to 0 and shows the newest hits. **Show less** (or the header chevron)
returns to the compact three-row view.

## Implementation map

- `src/main/live-popup-data.js`: `STORE_MAX = 200`, `EXPANDED_MAX_ROWS = 10`,
  new width/row/chrome/footer constants, `popupHeight(count, expanded)`,
  `canExpand(count)`.
- `src/main/main.js`: keeps up to 200 hits (`LIVE_POPUP_STORE_MAX`), tracks
  `livePopupExpanded`, includes `expanded` in the popup snapshot, sizes the
  window with `livePopupHeight(count, expanded)`, and exposes
  `setLivePopupExpanded`. New watch/stopped/hidden reset expanded.
- `src/main/ipc.js` + `src/preload/preload.js`: `nyxih:live-popup:set-expanded`
  / `livePopupSetExpanded`.
- `src/renderer/live-popup.html` + `live-popup.js` + `live-popup.css`: chevron,
  footer, Back to top / Show less, click-to-expand, incremental row insertion,
  scroll anchor, larger type/controls.

The Trade Search live bar and its 200-hit feed are unchanged; the popup keeps
its sound/Trade/stop/hide controls and game-owned window model. It is still
shown inactive so live hits do not pull focus from the game, but the window is
focusable when clicked (1.0.10) so its buttons and header drag actually work.

### 1.0.10 controls fix

The original window was `focusable: false`, which made its close/stop/sound
buttons and the tiny drag handle unreliable (the timer window had the same
problem). It is now focusable but still revealed with `showInactive()`. The
whole header except its buttons is the custom drag surface, with a grab cursor.
The close X still hides the popup, and the smoke now clicks it to verify
both the hidden window and the saved `liveSearch.popup: false` preference.

## Verification

- `test/live-search.test.mjs`:
  - new geometry (`WIDTH 420`, rows 36, chrome 44, footer 36, expanded max 10);
  - `popupHeight` compact/expanded values and `canExpand`;
  - 200-hit store cap;
  - source contract for expand IPC, chevron/footer, `Back to top`,
    `Show less`, incremental prepend, scroll-anchor helpers, and
    `overflow-anchor: none`.
- Startup smoke (real Electron window, 12 fake hits then a 13th arriving while
  scrolled to 88 px):
  - compact = 3 rows / 152 px / footer hidden;
  - clicking the compact panel expands to 12 rows / 440 px, scrollable, footer
    with `12 hits`, Back to top visible;
  - adding a 13th hit prepends it while the scrolled-to row keeps the same
    identity and offset (±1.5 px) and the scroll position increases instead of
    resetting to 0;
  - Back to top returns to 0 and shows the new hit; Show less returns to 3 rows
    / 152 px.
  - Report fields: `livePopupExpandOk`, `livePopupScrollStableOk`,
    `livePopupBackToTopOk`, `livePopupControlsOk`; screenshot
    `nyxih-live-popup-expanded.png`.
- Full matrix/audit counts are recorded in the 0.103.7 changelog/release notes.

## Limits

- The expanded list displays the latest 200 hits for the current watch; older
  hits beyond that cap are not kept (same limit as the Trade Search live feed).
- Scrolling uses the standard Chromium overflow container. The popup is shown
  inactive so live hits never pull focus from the game, but it is focusable when
  clicked so its controls work.
