# Nyxih UI requirements (user-authored, treat as source of truth)

Reference implementation: the live **PoE Overlay II Standalone** windows.

## Window model

- One native window per panel; no single full-screen DOM host in normal use.
- Panels stay attached to the Path of Exile window:
  - visible above the game even after alt-tab,
  - never visible over the desktop/other apps,
  - hidden when the game is minimized/closed.
- The S lens is always attached to the game and never disappears while the game
  is visible. It is not a desktop window.
- S dragging must work in the lens renderer itself (pointer capture + IPC), not
  depend on the game/hook delivering mouse-move events.

## Mini campaign guide

- Default: **not click-through**. It is a normal interactive window, matching
  the PoE Overlay guide.
- Must support an optional **"Click-through guide" setting**. Apply it as one
  stable whole-window toggle, never per element or per hover (that caused the
  cursor to flip between the game cursor and the Windows cursor).
- Transparent window background; the rounded panel is the only visible surface.
- **No X close button on the mini guide.** (User explicitly does not want one.)
- Header/title drag and minimize stay available. No separate drag-grip button:
  it is redundant with title dragging and cannot be used while click-through is
  on.
- Click-through must not be re-applied per mousemove and must not use forwarded
  mouse events; the cursor must not flip between game and desktop cursors.

## Companion / price / trade panels

- Same lifetime model as the guide: attached to the game, never on the desktop.
- Direct native mouse input and dragging; no delayed synthetic click repair for
  normal UI interaction.

## Other notes

- "Trade window remains on top" is a bug: game-attached panels must not stay
  above Chrome or other normal apps.
- S logo must be a clean circular transparent lens, not an opaque square.
