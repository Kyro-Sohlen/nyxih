# Windows rendering smoothness (1.0.27)

This pass targets frame pacing and window-move stutter without changing focus,
click-through, ownership, hotkeys, transparency or GPU composition.

## What was changed

- **Chromium native window-occlusion tracking disabled on Windows.** Chromium's
  tracker reacts to global window move/resize and layered-window events. With a
  fullscreen game, an always-visible lens, owned panels and several separate
  windows, it can become app-wide stutter. VS Code opts out of the same feature
  with `CalculateNativeWinOcclusion`. Nyxih merges this into any existing
  `--disable-features` list. The opt-in `--compat` mode still adds
  `DirectComposition` as before.
- **No repeated topmost clears.** The 500 ms native-ownership watchdog now only
  calls `setAlwaysOnTop(false)` when the window is actually topmost. The owner
  target and game-owned panel behavior are unchanged.
- **Global mouse moves are cheaper.** The uiohook move callback now returns
  before coordinate conversion and overlay hit-testing when no lens drag,
  surface drag or one-DOM host is active. Lens dragging, click handling and
  one-DOM mode keep their existing paths.
- **Price Check and Helper position saves are debounced.** These two windows
  were synchronously rewriting settings on every move event. They now use the
  same debounced position helper as the other panels: the position is saved
  once the drag settles.

The lens remains transparent and shapable, windows remain game-owned, and the
global keyboard/mouse hook still handles lens dragging and price-check copy.

## Trade Search title-bar drag surface

The top bar already had a drag region, but `.search-fields` was a single
`no-drag` wrapper covering the whole middle stretch. That is why only the brand
and a few gaps dragged and the empty space before the account button did not.

The wrapper is now drag, with only its interactive children marked no-drag:
the search input wrapper, the two `.nyxih-select` dropdown wrappers and their
menus, and the window buttons. The bar background, flex gaps, brand and the
long empty stretch before the account button are draggable. Other windows'
title bars are unchanged in this pass.

The visible dropdowns are custom wrappers around hidden native `<select>`
elements; marking only the hidden selects `no-drag` left the visible triggers
inside the drag region, so clicks never reached them. The wrappers and their
fixed menus are now no-drag too.

## Market Info title-bar drag surface

`.market-head-fields` was a single `no-drag` wrapper with `flex: 1`, so it
swallowed the empty space in the Market Info title bar even though the bar
itself was drag. The wrapper is now drag; only its Refresh/Trader buttons and
the window close button are marked no-drag. The wrapper background, the empty
stretch, the league label and the brand area now drag. The market body controls
are outside the title bar and are unchanged.

## Rollback

- Git tag **`restore-1.0.26`** points at the 1.0.26 record commit.
- Source rollback: `git checkout restore-1.0.26`.
- Installer rollback copy:
  `.smoke/restore/1.0.26/Nyxih-1.0.26-setup.exe` (release asset also available).

## If movement is still uneven

Test the same Trade Search window with Path of Exile closed/minimised. If it
becomes smooth out of game, the remaining factor is game/display contention
rather than the Electron renderer. With the game open, compare Settings (small
window) and Notepad/Chrome; if every window is uneven, check hardware
acceleration, the AMD driver, HDR/VRR and the mixed 144 Hz / 59 Hz display
configuration before adding more app-side effects.

### Measured follow-up

After the 1.0.27 test build, frame pacing was sampled directly. The installed
app reports hardware GPU compositing enabled. A Nyxih Search window and a plain
Electron test window both measured about **100 fps (10 ms p50)** while Path of
Exile 2 was running, and **125–144 fps** with the game minimised. PoE2's
`poe2_production_Config.ini` has `framerate_limit=100` and
`background_framerate_limit=30` enabled, borderless windowed fullscreen, and
Adaptive vsync.

That points to the fullscreen game's presentation pacing limiting the desktop
overlay compositor, rather than a Nyxih list or CSS problem. Test raising or
disabling PoE2's foreground/background FPS limits (or switching display mode)
before adding more app-side effects. Native-frame and DirectComposition
variants were tested and did not improve the cadence.
