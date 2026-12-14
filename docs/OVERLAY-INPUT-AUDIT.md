# Overlay input architecture audit

Audit loop comparing Nyxih with the proven overlay models in Awakened PoE Trade
and PoE Overlay. Each round: research the external implementation, audit Nyxih
against it, fix concrete findings, re-run the mechanical audit.

## External reference models

### Awakened PoE Trade

- One transparent, frameless BrowserWindow attached to the game client rect.
- Whole-window `setIgnoreMouseEvents` toggle; no per-region native
  `WS_EX_TRANSPARENT` tricks.
- Click-through while the game has focus. A global `uiohook-napi` observer sees
  the press, then the app explicitly enters an **active/interactable** state:
  mouse input enabled + window focused. Escape/close hands foreground back to
  the game.
- No `{ forward: true }`.
- Window hides whenever the game is not foreground.
- No global hook in the click path after activation.

### PoE Overlay (Electron community fork)

- One full-desktop transparent frameless BrowserWindow, `focusable:false`,
  permanently click-through with forwarded mouse moves.
- Per-element hit testing: `html { pointer-events:none }` plus explicit
  `.clickable/.interactable` elements; forwarded `mousemove` +
  `elementFromPoint()` flips `setIgnoreMouseEvents`.
- Dialogs explicitly call `enableInput(focusable)` / `disableInput()`; closing a
  dialog focuses the game.
- Topmost only while the game is active; hidden otherwise.
- Global hook only for wheel hotkeys, not normal clicks.

## Findings and fixes

### Round 1 — host input state

| Finding | Fix |
| --- | --- |
| Every forwarded mousemove re-applied game-window ownership and native ignore styles through the PowerShell helper. Hundreds of native style writes per second raced click hit-testing. | `hoverInteractive()` is transition-gated and no longer re-applies ownership. |
| Forwarded hover only re-activated when the surface **changed**. After a focus transition passivated the host with the cursor already inside the panel, the panel stayed click-dead. | `overlay-host.js` reasserts `overlayHover()` on every forwarded move (throttled to 40 ms). |
| Game-focus watcher passivated the host even while a panel was open. | `nyxihPanelsOpen()` gates the watcher; added missing `marketWindow` and `regexBuilderWindow`. |
| Hook gestures classified with the live cursor instead of the event's own coordinates; fast move-to-S clicks were evaluated after the pointer had already left the lens. | Added `hookPointer(event)` using `uiohook` event coordinates converted to DIP. |
| `targetBounds`/`syncHostBounds` mixed the library's physical-pixel target rect with DIP surface coordinates. | Convert with `screen.screenToDipRect()` exactly like electron-overlay-window. |
| Guide click-through override survived `setPassive()`, leaving the whole host click-through. | `setPassive()` clears `mousePassthrough`. |
| The `i` toggle could be clamped on top of the S and was checked before the lens. | Lens is checked first; `i` flips above the lens when there is no room below. |
| Stale gestures after a dropped mouse-up ate the next click. | Poll watchdog reads the real left-button state through the native helper and clears stale lens/surface/i gestures; outside clicks clear them too. |

### Round 2 — Companion/DOM responsiveness

| Finding | Fix |
| --- | --- |
| Mini view rebuilt the whole panel once per second while the timer ran; buttons under the pointer detached before mouseup. | Structural signature comparison + direct `.mini-clock` text patch; no DOM rebuild on clock ticks. |
| Re-clicking the active nav tab re-rendered the entire view (including duplicate/replayed clicks). | `setView()` is idempotent for the current tab. |
| Boot awaited `getCampaign()` + `campaignState()` before binding the nav. | Navigation binds and paints first; campaign/tracker load asynchronously. |
| Library tabs re-rendered unconditionally after an IPC listing refresh. | Only re-render when the listing actually changed. |
| Dialogs never entered a real interactive state; Nyxih relied on synthetic clicks into an unfocused window. | Companion opens with `activateHost()` (focus + foreground-lock helper), and returns foreground to the game on close. |

## Audit rounds

### Round 3 — live PoE Overlay II inspection

The installed `PoE Overlay II Standalone` `app.asar` was unpacked and its live
windows inspected. Its UIs are **separate declared windows**: `ingame-guide`,
`ingame-market`, `ingame-trade`, `ingame-evaluate`, `ingame-inspect`, etc. Each
has its own transparent/click-through/keyboard-focus configuration and is mixed
into the game by Overwolf's overlay runtime. It is not one full-screen DOM host.

Consequence for Nyxih: the stable path is one frameless native BrowserWindow per
panel (Companion, lens, area guide, timer, trade, market, notes), exactly what
Nyxih already had before the single-DOM experiment. `initOverlay()` now only
creates the DOM host when `--one-dom` is passed explicitly; the native window
path is the default.

### Round 4 — game-owned native windows

The live PoE Overlay II guide shows the required lifetime: visible over the game
even after alt-tabbing, never over the desktop, independent of game foreground.

Nyxih now applies that to every native panel:

- each Nyxih window's Win32 owner is the Path of Exile HWND;
- `WS_EX_TOPMOST` is cleared (normal z-order: above the game, below normal apps);
- minimizing the game hides its owned windows with it;
- the S lens and area guide stay attached to the game surface, not the desktop;
- the mini guide defaults to a fully interactive, transparent window with no X
  close button, matching PoE Overlay. An optional "Click-through guide" setting
  applies one stable whole-window toggle; the earlier per-element
  `setIgnoreMouseEvents` versions were wrong because they flipped the cursor.
- the S lens window is transparent again, so the circular button has no opaque
  rectangular frame around it.

### Round 5 — game-exit lifetime (checked against PoE Overlay II)

PoE Overlay II's packaged main process registers `app.on("window-all-closed", () => {})`
(explicitly does not quit) and listens for its overlay runtime's `game-exit`
event, dispatching `onTerminated()` without destroying its window map. Its
in-game windows are managed by the Overwolf overlay runtime, so game exit does
not destroy them.

Nyxih's native windows are real Win32 windows owned by the game HWND; Windows
destroys owned windows when the owner is destroyed. To match the reference
lifetime, Nyxih now has an unowned keeper window (so all game-owned panels closing
does not quit the app) and recreates the lens/guide/Companion when the game
launches again. This is the native-Electron equivalent of PoE Overlay's empty
`window-all-closed` handler plus runtime-managed panels.

## Repeatable audit

```powershell
npm run audit:overlay
node scripts/audit-source-health.cjs
npm run test:matrix
npm run smoke
```

Current status:

- `npm run audit:overlay` — 17/17 checks pass.
- Source health — pass.
- Unit suite — 98/98 pass.
- Smoke — `SMOKE_OK`, no renderer errors.

## Known remaining limitations

- Game ownership is reapplied on a 500 ms watchdog for newly shown panels; this
  is intentionally lightweight and only touches visible native windows.
- The single-DOM host code remains for `--one-dom` experiments and is covered by
  the overlay input audit, but it is not the shipped UI path.
