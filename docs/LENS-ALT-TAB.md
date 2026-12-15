# N lens after alt-tab: first click works again

**Date:** 2026-12-15  
**Scope:** N lens click handling after tabbing out of the game and back (0.103.6)

## What was reported

After tabbing out of the game and back in, clicking the **N** lens did nothing
until the player clicked somewhere inside the game first. After that in-game
click, the next N click worked (sometimes on the first try, sometimes the
second). Without the in-game click, N stayed dead.

This was a known limitation left in 0.99.5: the lens required `gameFocused` to
be true, and the game focus watcher polls every 800 ms. The old note called a
fix unsafe because a plain rectangle test could toggle Nyxih through another
app covering the lens.

## Why the first click was lost

1. The lens is a native game-owned window. In Path of Exile the game holds the
   mouse, so Chromium can see hover but often never receives the click. The
   global mouse hook is therefore the reliable owner of lens clicks.
2. The hook only accepted a press inside the lens rectangle when
   `lensInputAllowed()` was true:
   `gameFocused || BrowserWindow.getFocusedWindow()`.
3. `gameFocused` comes from `GameWatch`, a PowerShell helper that polls
   `GetForegroundWindow()` every 800 ms. After alt-tabbing back, the poll can
   still hold `focused: false` for one or more samples, and some fullscreen
   setups only settle Windows foreground on the next click.
4. There is a DOM click fallback in `icon.js`. When the game is not holding the
   mouse it can open the menu even with a stale `gameFocused` (which is why the
   previous behaviour sometimes worked on the first click). When the game does
   hold the mouse, that fallback is swallowed and the focus-gated hook is the
   only path — so the click was simply lost until the focus poll caught up.

The old safety concern was real: the lens can be covered by Chrome. A plain
rectangle check would then toggle Nyxih through Chrome when the user clicked
Chrome at those coordinates. The fix must use the **actual window under the
cursor**, not the cached focus flag.

## Fix: click-time WindowFromPoint verification

When the fast gate is true (`gameFocused` or a focused Nyxih window), a lens
press takes the same immediate path as before. When the fast gate is false, the
press becomes **pending** and is verified against Windows:

- The existing persistent native helper (`src/main/clickthrough.js`) gained a
  `hit x y` command using `WindowFromPoint` and `GetAncestor(..., GA_ROOT)`. It
  returns the child, root and foreground HWNDs.
- `hitAllowsLens(hit, iconHwnd)` allows the click only when the window under the
  cursor has the **lens root HWND**. A browser, the desktop, or the game covering
  the lens returns a different root and the press is dropped (fail closed; a
  null/zero/helper-failure result never toggles).
- A press that cannot be decided immediately is tracked as a pending gesture.
  It remembers the press point, position, drag distance and whether the mouse
  was released while the check was in flight:
  - released before the answer → toggle once when the answer is “lens”;
  - moved/released → move to the final pointer position and resolve the Helper
    overlap instead of toggling;
  - blocked → clear the gesture; nothing moves or toggles;
  - a new press elsewhere cancels the pending check.
- The DOM fallback is unchanged. If both the hook and the DOM handle the same
  press, `lastCompanionToggleAt >= pressAt` suppresses the second toggle.
- Physical coordinates from the low-level hook are used for `WindowFromPoint`;
  the DIP→physical conversion is used for the smoke/test start point.
- The helper is warmed at startup alongside the input hook, so the first stale
  focus click does not pay PowerShell/Add-Type startup inside the click. A
  cold hit check is allowed extra time.

This removes the dependency on the 800 ms focus sample for N clicks while
preserving the old safety guarantee: a click on a covering app never reaches
the lens.

## What was not changed

- The normal focused fast path and the DOM fallback are intact.
- The lens is still a game-owned, non-topmost window; no z-order or topmost
  behaviour changed.
- `GameWatch` still polls every 800 ms for other focus-dependent features.
- The small **i** Helper toggle still uses its DOM click in native mode; only
  the N lens got the pending hit-test path in this change.
- If the lens is genuinely covered by another window (or the game does not show
  it on top), the click goes to that window by design.

## Verification

- New `test/lens-hit.test.mjs`:
  - `hitAllowsLens` accepts only the lens root HWND and rejects other roots,
    null, and zero;
  - source checks lock in the WindowFromPoint helper, the pending press path,
    release handling, duplicate suppression and helper warm-up.
- Startup smoke (in the real Electron app):
  - temporarily makes the lens topmost (pausing the ownership watchdog), calls
    the native helper at the lens centre and asserts the root is the lens;
  - sets `gameFocused = false`, builds a pending press, releases it and runs
    the verification; the Companion must open (`lensHitTestOk`,
    `lensStaleFocusClickOk`).
- Real OS helper check on this machine: `WindowFromPoint` at the lens centre
  returned the lens root (`20318816` / `18221678` depending on launch) with the
  game as foreground; game and companion points returned their own roots. Warm
  hit checks answered in 0–17 ms.
- Full matrix **296/296**; overlay input audit **100 checks**; startup smoke
  green (no live GGG requests needed for this fix).

## Next if needed

- If the i toggle ever shows the same stale-focus issue, give it the same
  pending hit-test/de-dupe treatment.
- Making `GameWatch` event-driven (WinEvent foreground hook) would shorten the
  lag for focus-dependent UI, but the N click no longer waits on it.
