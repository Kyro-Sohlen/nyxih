# Window Focus Policy — non-activating panels

Status: implemented for 0.109.0 (task-7). Code: `src/main/window-focus.js`,
`src/main/window.js`, `src/main/main.js`, `src/main/ipc.js`,
`src/preload/preload.js`. Tests: `test/window-focus.test.mjs`.

## Why

When another window takes the Windows foreground from Path of Exile, the game
drops out of its foreground/fullscreen state: it renders at ~30 fps and mutes
audio until the player clicks back into the game. Nyxih used to call
`showInactive()` on open for most panels, but any click on their buttons (or the
window manager activating a focusable window) pulled focus away from the game.

The rule for 0.109.0: **read/click panels never activate just because they were
opened or clicked. Only real typing focus (text-like controls and hotkey capture)
activates a window, and focus returns to the game when typing ends.**

## Policy table

| Window | Kind (`__nyxihWindowKind`) | Policy | Notes |
| --- | --- | --- | --- |
| Companion | `companion` | **non-activating** | buttons, checkboxes, drag header, navigation |
| Services | `services` | **non-activating** | forms/typing arm on demand; selects release after change |
| Incoming request popup | `incomingRequest` | **non-activating** | Invite / Decline / close stay clickable |
| Price check | `price` | **non-activating** | buttons, search, drag header; manual text input arms on demand |
| Market | `market` | **non-activating** | filters/inputs arm on demand |
| Compare | `compare` | **non-activating** | inputs arm on demand; drag header |
| Market Favourites | `marketFavorites` | **non-activating** | |
| Regex palette | `regexPalette` | **non-activating** | drag header; text input arms on demand |
| Helper / Tasks | `tasks` | **non-activating** | clickable checkboxes/buttons; drag header |
| Timer | `timer` | **non-activating** | pause/stop/save buttons and drag header |
| Lens (`icon`) | `icon` | **non-activating** | already `focusable:false` before this change |
| Live Search popup | `livePopup` | **non-activating** | already `focusable:false` before this change |
| Trade Search | `search` | activating | typing-first editor; opens `showInactive()` as before, click/`.focus()` activates |
| Note | `note` | activating | typing-first editor; opens `showInactive()`, `.focus()` activates |
| Regex Builder | `regexBuilder` | activating | typing-first editor; opens `showInactive()`, `.focus()` activates |
| Trade Login | `tradeLogin` | activating | embedded web login (`alwaysOnTop`); must accept typing |

"Activating" here means **focusable/normal window**, not "auto-focused on open":
Search, Note, Regex Builder and Trade Login keep their previous open behaviour
(`showInactive()` / explicit show for login). They can take focus when clicked or
when `.focus()` is called; passive windows cannot be focused programmatically
except through the controller's `activate` path.

Windows not listed in the policy fall back to the historical activating
behaviour (`focusPolicyFor('unknown')`); add new windows to
`NON_ACTIVATING_KINDS` or `ACTIVATING_KINDS` in `src/main/window-focus.js`.

## How it works

### Creation (`window.js`)

`nativeWindow(options, kind)` applies the policy to every factory:

- Non-activating: `BrowserWindow({ focusable: false })` (Windows `WS_EX_NOACTIVATE`),
  `webPreferences.additionalArguments += '--nyxih-non-activating'`, metadata
  `__nyxihWindowKind`, `__nyxihFocusPolicy`, `__nyxihNonActivating`.
- Activating: `focusable: true`, no extra argument.
- Every native window is handed to the focus controller at creation via
  `setWindowFocusRegistrar`; `tradeLoginWindow` (created directly in main.js) is
  attached explicitly.
- `revealWindow(win, { focus: true })` refuses to `show()`/`focus()` a
  non-activating window (`canActivate = !win.__nyxihNonActivating`), so an
  accidental `focus: true` caller can never activate a passive panel.
- No `alwaysOnTop`, `moveTop`, `setBounds` or z-order calls are made by the
  focus controller; it only flips `setFocusable` and calls `focus()` from
  `activate`. Windows keep their existing game-ownership/`showInactive` rules.

### Controller (`window-focus.js`)

`createWindowFocusController({ getWindowFromWebContents, getGameRunning,
returnFocusToGame, log, now })` tracks one state per window:

`{ kind, policy, nonActivating, focusable, armed, keyboardActive, focused, visible, destroyed }`

API (also used by IPC):

- `attach(win, kind)` — registers listeners and forces `focusable:false` on
  passive windows at creation. Listens for `blur`, `hide`, `closed`.
- `arm(winOrEvent)` — passive + visible only: `setFocusable(true)`, **no**
  `focus()`, no show/z-order change. Idempotent (no per-hover native churn).
- `activate(winOrEvent)` — passive + visible only: `setFocusable(true)` +
  `win.focus()`. Only called from the preload's trusted-input path or the
  explicit smoke/typing hook — never on open.
- `release(winOrEvent)` — `setFocusable(false)`; returns focus to the game only
  if the window was still focused at the start of release **and** the game is
  running; focuses the game at most once (`returningFocus` guard). Reads the
  live native `isFocusable()` so a desynced window is always restored.
- `blur` (user moved to the game/another app) — clears armed/keyboard state and
  makes the window non-focusable; **never** pulls focus back.
- `hide` — resets state/`focusable:false`; returns focus to the game if the
  window was focused (e.g. closing a popup while typing).
- `closed` — drops state.
- `reset` — defensive reset without focus return unless asked.
- `policyFor(event)`, `debugState(winOrKind)`, `stateOf`, `detach`.

`returnFocusToGame` in `main.js` calls the existing `focusGame()` path; in
`--smoke` it only mirrors `gameFocused = true` (never sends real focus/input).
"Game running" is `gameRunning`, the same state used by the rest of main.

### Preload shim (`preload.js`)

Sandboxed preloads cannot require local modules, so the selector mirrors
`FOCUSABLE_CONTROL_SELECTOR` in `window-focus.js` (a test asserts the tokens):

```
input:not([type=button|checkbox|radio|file|range|submit|reset|color|hidden|image])
textarea
select
[contenteditable]:not([contenteditable="false"])
[data-nyxih-keyboard]
```

The shim is enabled only for passive windows: synchronously from
`--nyxih-non-activating` and confirmed via `ipcRenderer.invoke('nyxih:window:focus-policy')`
(sandboxed preloads do not always receive `additionalArguments`). Activating
windows never auto-arm/activate.

Flow (all pointer events require `isTrusted`):

1. **Hover / pointerdown on a text control** → `nyxih:window:arm-input`
   (`setFocusable(true)`, no activation). Leaving the control before clicking
   releases the arm immediately (so the next click on a button stays
   non-activating).
2. **Trusted pointerdown on a text control** → `nyxih:window:activate-input`
   immediately. This is what makes typing work: Windows can defer DOM `focusin`
   while a `WS_EX_NOACTIVATE` window is still inactive, so waiting for `focusin`
   alone left the first click unable to activate (found by the physical probe
   and fixed). `focusin` immediately after the same pointerdown is debounced
   (500 ms, only while the page has focus) so it does not double-activate.
3. **Button-to-text / keyboard targets**: a trusted `pointerdown` records the
   time; a `focusin` on a control within 900 ms activates the window. Plain
   button clicks never activate. Programmatic autofocus (no pointerdown, not
   armed) is ignored — opening a panel never activates it.
4. **Buttons / checkboxes / radios / plain links / drag regions** never arm or
   activate; they receive clicks in a non-focusable window.
5. **Release**:
   - `focusout` from a control when focus is no longer on a control (`setTimeout 0`);
   - `<select>` `change` after 160 ms (a native select keeps focus after
     choosing; the panel goes back to non-activating unless another field took
     focus);
   - explicit `window.nyxih.releaseWindowInputFocus()` (hotkey capture end, etc.);
   - main-side `blur` / `hide` / `close` resets.
6. Renderer hooks exposed in `window.nyxih`:
   - `armWindowInputFocus()` — smoke/diagnostics; normally automatic.
   - `activateWindowInputFocus()` — smoke/diagnostics; invokes activate.
   - `releaseWindowInputFocus()` — optional explicit release (safe to call
     after capture; duplicates are idempotent).
   - `windowFocusState(winOrKind?)` is a **main-process** function (not on
     `window.nyxih`) for smoke/audit: no args → `{policy, selector, windows,
     lastEvent}`; with a window or kind string → the matching entry or `null`.
     Entries are JSON-safe (`{kind, policy, nonActivating, focusable, armed,
     keyboardActive, focused, visible, destroyed}`).

The shim only listens to `pointerover`, `pointerdown`, `pointerout`, `focusin`,
`focusout`, `change` and window `blur`; there are no `mousemove` handlers and no
game-input calls. The native move loop / `setPosition` is not used by focus
code.

### Renderer markers and release points (task-6)

- `data-nyxih-keyboard="1"` marks keyboard-capture buttons that are not text
  inputs: Settings hotkey `Change` buttons and custom-hotkey capture buttons.
- `window.nyxih.releaseWindowInputFocus?.()` is called when capture ends
  (`stopCapture`, `stopCustomCapture`, keydown success, `onHotkeyCaptured`) and
  on Services `<select>` changes.
- Text inputs / textareas / contenteditable / selects need no marker.

### IPC channels

| Channel | Direction | Purpose |
| --- | --- | --- |
| `nyxih:window:focus-policy` | invoke | preload asks if its window is non-activating |
| `nyxih:window:arm-input` | send | trusted hover/pointerdown on a text control |
| `nyxih:window:activate-input` | invoke | user-driven activation; returns `{ok, kind, focusable, focused}` |
| `nyxih:window:release-input` | send | focus left controls / explicit release |

Handlers live in `src/main/ipc.js` and delegate to the controller through the
`registerIpc` context (`windowFocusPolicy/Arm/Activate/Release`).

## Verified behaviour

### Automated tests

- `node --test test/window-focus.test.mjs` — 20 tests: policy table; attach/arm/
  activate/release/blur/hide/close; focus-return gating (focused + game running,
  never after blur, never for activating windows, once only); live-native-state
  reconciliation; policy lookup/debug shape; no z-order/show/move calls; preload
  shim loaded in a VM (trusted vs untrusted events, hover arm/release,
  pointerdown activation, deferred-focusin debounce, programmatic autofocus
  ignored, button-to-text, `[data-nyxih-keyboard]`, select change, explicit
  release, activating windows disabled, policy fallback); source wiring for
  window.js/main.js/ipc.js/preload.js; sandbox-safe preload (only `electron`
  required).
- `node --test test/services-bridge.test.mjs` — identity bridge + static wiring
  (including `refresh-profile`).
- Related suites (`services-log`, `services-catalog`, `services-ui`,
  `window-placement`, `search-window`, `hotkeys-timers`, `live-search`,
  `rate-limit`) all pass alongside. Full suite on 16 Dec 2026: **466/466 pass**
  (all `test/*.test.mjs` + `services/test/services.test.mjs`).

### Smoke suite (task-8)

`npm run smoke` (16 Dec 2026, 72 report flags): **SMOKE_OK**, zero failed flags,
`rendererErrors: []`, `windowFocusFailures: []`.
`windowFocusPolicyOk`, `windowFocusInactiveOk`, `windowFocusTypingOk`,
`windowFocusArmOk`, `windowFocusPopupOk` all `true`;
`windowFocusObserved` shows all ten non-activating panels opened with
`policy: 'non-activating'`, `focusable: false`, `focused: false`; Note, Search
and Regex Builder are `activating`, `focusable: true`, and can take focus;
arm → activate → release on the Companion reports the expected
`focusable`/`armed`/`keyboardActive` transitions and `focused: true` only while
activated; the incoming popup stayed non-activating while Invite/Decline kept
working. Services identity flows also pass in the same run (`servicesLinkOk`
etc.).

### Physical input probe (Windows, real Win32 mouse/keyboard)

A standalone probe (not part of the app; `/tmp`/`%TEMP%\nyxih-focus-probe`)
loaded the real preload + `window-focus.js` controller in a topmost,
`focusable:false` panel above a running **Path of Exile** window, and drove real
`SetCursorPos`/`mouse_event`/`SendKeys` input. Before each physical click/drag,
`WindowFromPoint` was checked to belong to the probe process, so no input was
sent unless the panel was actually on top; typing was only sent after the panel
was verified focused.

Results (all verified against the live foreground process):

| Scenario | Result |
| --- | --- |
| Panel opens | visible, not focused, `focusable:false`; foreground stays `PathOfExileSteam` |
| Click a button | click registered (`btn=1`), panel stays unfocused, foreground stays `PathOfExileSteam` |
| Click a checkbox | checked, panel stays unfocused, foreground stays `PathOfExileSteam` |
| Click a text input | panel activates (`isFocused()===true`, `document.hasFocus()===true`, active element = input, foreground = panel) |
| Type `abc` | input value becomes `abc` |
| Click a button to leave the input | button click still registers (`btn=2`), panel goes `focusable:false`/unfocused, `returnFocusToGame` called |
| Click `[data-nyxih-keyboard]` capture button | panel activates, physical key `q` arrives (`keydowns=1`); `releaseWindowInputFocus()` returns focus |
| Click a select, choose with Down+Enter | panel activates on click; value changes `a→b`; `change` releases panel (`focusable:false`, unfocused) |
| Drag/click a drag-region header while passive | does not focus/activate the panel (`focused:false`, `focusable:false`, foreground unchanged) |
| `-webkit-app-region` recognition | Chromium computed style reports `drag`; physical click on the header produces **no** `pointerdown`/`mousedown` in the page and behaves as a caption click (probe 6) — i.e. the native drag region is hit-tested |

Two issues were found by the physical probe and fixed before finalising:

1. **First click into a text input did not activate.** DOM `focusin` can be
   deferred while the `WS_EX_NOACTIVATE` window is inactive, so the original
   "wait for focusin then activate" flow never fired and the window stayed
   inactive while `activeElement` was already the input. Fixed by activating on
   the trusted `pointerdown` itself (kept `focusin` for button-to-text/keyboard
   flows), with a 500 ms page-focused debounce to avoid double activation.
2. **Release could miss native focusability** if the native state changed
   outside the controller. `setFocusable` now compares against live
   `win.isFocusable()` instead of only the cached flag.

### Known verification gap: app-region drag movement

Physical drag automation was **inconclusive on this machine**: the same
synthetic drag (`mouse_event` down + `SetCursorPos` steps) failed to move even a
standard framed window by its normal Windows title bar (probe 5, `dx=0, dy=0`),
while clicks/typing/select all worked. So the `dx=0` seen when dragging passive
headers cannot be attributed to `focusable:false`.

What *is* established: the drag region is recognised by Chromium
(`app-region: drag` computed, no page pointer events on the header, caption
click semantics), and dragging/clicking the header of a passive window did not
activate it. `-webkit-app-region` is handled by the native window procedure
(`HTCAPTION`), which does not depend on `WS_EX_NOACTIVATE`; the expected
behaviour is that passive panels drag without activating.

**Manual check required before release** (see checklist below): drag the
Companion, Services, Price, Market, Compare, Helper/Tasks and Timer windows by
their headers while the game is running; the window should move and the game
must stay in the foreground. If a window's drag region does **not** move while
passive, pick one of these mitigations and record it in the release notes:

1. **Fallback A — custom drag** (like the lens/live-popup drag): report pointer
   movement from the renderer/preload and call `setPosition` in main while the
   pointer is down (not implemented in 0.109.0; needs renderer/pointer IPC and
   must not be combined with native app-region drag, which consumes
   `pointerdown` anyway).
2. **Fallback B — keep that window activating** with a documented reason: add
   the kind to `ACTIVATING_KINDS` (or remove it from `NON_ACTIVATING_KINDS`) in
   `src/main/window-focus.js`, and update this table + `test/window-focus.test.mjs`.
   The window then behaves as before (focusable, drag works, game may drop
   foreground when clicked).
3. **Fallback C — custom titlebar drag in the renderer** using the existing
   `windowControl`/window API (out of scope for task-7; renderer is owned by
   task-6).

Do **not** leave a broken drag region silent: the manual checklist is the gate.

## Known limitations / risks

- **Keyboard shortcuts in passive windows**: `Esc`/`Enter`/`Ctrl+…` handlers
  only receive keys while the window is focused. A passive window is not focused
  until a text-like control (or marker) is clicked, so e.g. pressing `Esc` while
  hovering an incoming popup or price popup will not close it; use the close
  button or arm/focus a control. Activating editors (Search/Note/Regex
  Builder/Trade Login) keep full keyboard behaviour.
- **Hovering a text control temporarily makes the window focusable** (by
  design). It is not focused until a click; moving away releases it. If the
  cursor happens to rest over a text control when a panel opens, the window may
  report `focusable:true` while still `focused:false` and the game keeps
  foreground.
- **Clicking the drag header does not blur a focused input** (same as normal
  windows); focus is released when focus moves to a non-control (e.g. a button),
  on select change, on window blur/hide/close, or via
  `releaseWindowInputFocus()`. Clicking back into the game is a window blur and
  always resets to non-focusable.
- **Return focus is best-effort**: `focusGame()` only runs when the game is
  running and the passive window was still focused; in `--smoke` it only
  mirrors state. If the game exited or another app was focused, no focus is
  pulled away.
- **Overlay/one-DOM experimental path** (`initOverlay`/`surface`): surfaces are
  not native windows and are not covered by this policy; it is off by default.
- **Overlay-host preload stderr**: when the experimental overlay host loads the
  preload before `registerIpc`, the focus-policy lookup (like the pre-existing
  `nyxih:get-state` lookup) logs `No handler registered for
  'nyxih:window:focus-policy'` on stderr. The preload catches the rejection, the
  shim still enables from `--nyxih-non-activating`/the policy lookup for every
  native window created after IPC registration, and there is no functional
  effect; it is a known non-blocking log artifact.
- **Non-Windows platforms**: the preload shim and controller are platform
  neutral, but `focusable`/drag/`WS_EX_NOACTIVATE` behaviour was verified on
  Windows only.
- **Trade Login** intentionally keeps `alwaysOnTop` + focusable; it is not part
  of the passive set.
- **Services identity popup / app-region** interplay: `data-nyxih-keyboard`
  markers only exist on renderer controls listed above; new keyboard-only
  controls must add the attribute or a text-like control.
- **Drag movement** — manual verification required (see above).

## Manual verification checklist (Windows, with the game running)

1. Start Nyxih, start Path of Exile, join an area (so Client.txt has a
   character/level) and confirm the game is foreground.
2. Open the Companion (`S` lens/hotkey). Click buttons, tabs, checkboxes and
   navigation: everything must respond while the game keeps foreground/full
   frame rate (no 30 fps drop/mute on each click).
3. Click a text input in the Companion (search/settings fields, or the Services
   modal fields): the panel should focus and accept typing. Click a button or
   back into the game: the game should become foreground again.
4. **Drag test**: drag Companion, Services, Price, Market, Compare, Helper and
   Timer by their headers. Each should move; the game must stay foreground.
   Record any window that does not move (apply fallback A/B/C).
5. Open incoming request popup while the game is running: Invite/Decline/close
   must work without the game losing foreground.
6. Settings hotkey capture: click a `Change` button, press a key combination
   (it should be captured), and confirm the game returns to foreground after
   capture ends. Same for custom hotkey rows.
7. Price check: open it, use buttons/inputs, close it; game foreground should
   remain/return.
8. Timer: pause/stop/save and drag while the game runs.
9. Verify Search, Note, Regex Builder still accept typing immediately and can be
   focused normally; Trade Login still works.
10. Exit and restart Nyxih: settings/positions should persist; no regressions in
    the existing smoke suite.

## Rollback

- Revert `src/main/window-focus.js` (new), `src/main/window.js`,
  `src/main/main.js`, `src/main/ipc.js`, `src/preload/preload.js`,
  `test/window-focus.test.mjs`, this document, and the identity-bridge changes
  in `src/main/services/live-bridge.js`/`test/services-bridge.test.mjs`.
- Per-window rollback without code changes: move a kind from
  `NON_ACTIVATING_KINDS` to `ACTIVATING_KINDS` (or remove it from the policy) and
  update this table + tests. `nativeWindow` will then create it focusable and
  drop `--nyxih-non-activating`; the preload shim stays off for it.

## Related

- `docs/SERVICES.md`, `docs/SERVICES-UI.md` — Services identity contract
  (auto character/level from Client.txt, refresh, link/update).
- `docs/LENS-ALT-TAB.md` — lens/window focus notes.
- `test/window-focus.test.mjs`, `test/services-bridge.test.mjs`.
