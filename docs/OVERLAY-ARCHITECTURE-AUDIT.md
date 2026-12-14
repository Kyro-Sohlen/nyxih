# Overlay architecture comparison — Nyxih vs Awakened vs PoE Overlay

Date: 2026-12-13. Sources inspected directly from upstream repositories.

## Awakened PoE Trade

Relevant files:

- [`main/src/windowing/OverlayWindow.ts`](https://github.com/SnosMe/awakened-poe-trade/blob/master/main/src/windowing/OverlayWindow.ts)
- [`main/src/windowing/OverlayVisibility.ts`](https://github.com/SnosMe/awakened-poe-trade/blob/master/main/src/windowing/OverlayVisibility.ts)
- [`main/src/windowing/GameWindow.ts`](https://github.com/SnosMe/awakened-poe-trade/blob/master/main/src/windowing/GameWindow.ts)
- [`main/src/shortcuts/Shortcuts.ts`](https://github.com/SnosMe/awakened-poe-trade/blob/master/main/src/shortcuts/Shortcuts.ts)

Architecture:

- One `BrowserWindow` created with `electron-overlay-window`'s `OVERLAY_WINDOW_OPTS`.
- One explicit `isInteractable` state.
  - `assertOverlayActive()` calls `OverlayController.activateOverlay()` and marks the game inactive.
  - `assertGameActive()` calls `OverlayController.focusTarget()` and marks the game active.
- Overlay key (`Shift+Space` by default) deliberately toggles between those two states.
- The overlay is hidden on Alt (`OverlayVisibility`), not kept fully interactive.
- Global shortcuts are registered only while the game window is active and unregistered while the overlay/another app is active.
- Price-check copies the item, then sends the result and returns focus to the game.
- No per-panel top-level windows; widgets live inside the single overlay document.

Why it does not block the game: while the overlay is not interactable, it is not the active UI; the library owns game/overlay activation, and Nyxih-style continuous hit-test toggling does not exist.

## PoE Overlay Community Fork

Relevant files:

- [`main.ts`](https://github.com/PoE-Overlay-Community/PoE-Overlay-Community-Fork/blob/master/main.ts)
- [`electron/game.ts`](https://github.com/PoE-Overlay-Community/PoE-Overlay-Community-Fork/blob/master/electron/game.ts)
- [`electron/window.ts`](https://github.com/PoE-Overlay-Community/PoE-Overlay-Community-Fork/blob/master/electron/window.ts)

Architecture:

- One full-screen `BrowserWindow`:
  - `transparent: true`
  - `frame: false`
  - `resizable: false`
  - `movable: false`
  - `focusable: false`
  - `skipTaskbar: true`
  - `setIgnoreMouseEvents(true, { forward: true })`
  - always-on-top at `pop-up-menu` level
- Angular renders the overlay routes inside that one window.
- Child `BrowserWindow`s are only for settings/browser routes — not one window per overlay panel.
- Game focus is detected by polling the active Windows process (`electron/game.ts`, 500ms) and then adjusting always-on-top/visibility of the single overlay window.
- `setIgnoreMouseEvents` is the single hit-test authority; no native style poking per frame.

Why it does not block the game: the overlay is non-focusable and click-through by default; only explicit child/settings windows can take focus.

## Nyxih (current)

Nyxih had drifted from both:

- Started as one overlay host, but added per-surface focus, native transparency toggles and activation reasserts.
- Then was switched to one native window per panel. That gave every panel its own compositor surface and made every window independently transparent/focusable — the flicker regression.
- Saved panel coordinates from another monitor were restored literally, so a panel could open on monitor 2 even though the DOM/surface host belongs to the game on monitor 1.

Current correction:

- Default is again **one overlay host** (Awakened/PoE Overlay model).
- Mouse authority remains a single shaped host; only visible panel/lens rectangles are part of the window.
- No per-panel native windows in overlay mode.
- Overlay must not activate for mouse-only interaction; keyboard focus is requested only for text fields.
- Animations/transitions and backdrop-filter are disabled for native-window fallback.
- Fallback windows follow the cursor/game monitor instead of restoring coordinates from another display.
- A native-window fallback remains available with `--no-overlay` for diagnostics.
