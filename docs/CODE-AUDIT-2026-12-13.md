# Nyxih source audit — 2026-12-13

Scope: `resources/app` main process, preload/IPC, renderer JS/HTML/CSS, data
manifests/schema, build scripts, packaging and docs. Read-only audits were run in
parallel; confirmed fixes were then applied and verified.

Verification after fixes:

- `node scripts/audit-source-health.cjs` passes.
- `--smoke` exits 0 with `SMOKE_OK`, `rendererErrors: []`.
- Live overlay: panel open/close no longer steals focus from Path of Exile 2.
- Native hit-test helper is required for real overlay clickability; it is kept
  without the old periodic watchdog.

## Fixed

### Focus / overlay
- Removed `OverlayController.activateOverlay()` from mouse-only activation.
  Opening a panel no longer pulls foreground off PoE. Keyboard focus is still
  requested only when a text field is focused.
- Restored the native `WS_EX_TRANSPARENT` helper after verifying Electron alone
  left the overlay host non-clickable. The watchdog that could wedge Windows
  input remains removed.
- Serialized native ignore-mouse transitions; removed the forced-transition
  skip and dead click-through state.

### Theme / layout
- Replaced generated full-rule brass overrides with CSS-variable palette swaps.
  Brass can no longer override flex/grid/height rules.
- Deleted `brass-theme.css` and its generator; overlay bundle is ~705 KiB again.
- Fixed invalid CSS (`font` shorthand, missing font tokens, orphan declaration).
- Removed the duplicate `.switch` component that fought the Settings/Mini switch.
- Overlay bundle now rewrites `position:fixed` to `absolute` and arbitrary
  `vh/vw` units to `%`, so dialogs/toasts/notes stay inside their surface.

### Windows / IPC / settings
- Added missing `sanitize()` branches for `miniTimer`, `searchWindow`,
  `marketWindow`, `marketFavorites`, `regexBuilder`; their bounds now persist.
- Fixed `ui.lastView` allowlist (was rejecting most actual views).
- Folder picker no longer passes a DomSurface to `dialog.showOpenDialog`.
- Fallback Search/Market/Favourites/Regex Builder windows now get the preload and
  proper window flags; initial IPC is sent after `did-finish-load`.
- Standalone market DB path now falls back to `app.asar.unpacked`.
- Trade-login window restricts navigation/popups to PoE/Cloudflare and denies
  permission requests.
- Broadcast state once to the shared overlay host instead of once per surface.

### Copy / focus
- Ctrl+C now waits for Alt release after the Alt+Q hotkey.
- Clipboard is restored even when it was empty before the copy.
- Copy race timeout now covers the real worst case, so a timed-out copy cannot
  run later and rewrite the clipboard.
- `focusGame()` now filters by PoE 1/2 profile instead of grabbing the first
  `PathOfExile*` process.

### Renderer
- Price Enter/Escape now binds to the scoped document, not the shared overlay
  window.
- Manual builder result delegation binds once instead of once per redraw.
- Duplicate favourites reload listener removed.
- Search columns fit the allowed minimum window width; tasks list can scroll.
- Restored missing docs and added the new tables to `schema.sql`; corrected the
  PoE1 manifest SHA-256.

## Remaining (not changed in this pass)

High / packaging:
- `package.json` has no devDependencies/scripts/lockfile and the tree cannot be
  built without borrowing `esbuild` from `Nyxih-clean`. Restore a reproducible
  `start` / `smoke` / `build:overlay` / `dist` pipeline or stop shipping source.
- PoE2 data claims pre-1.0 while docs claim 1.0; `modifier_trade_stats` and
  `trade_stat_texts` are empty, and manifest/dataset/table counts disagree.
  Needs a data rebuild and an integrity test.
- Raw POB sources (~22 MB) duplicate the prebuilt `data/poe1/pob/db` mirror and
  can be removed from the runtime payload.

Medium:
- Manual price builder still uses a native `<select>` for unique variants; that
  cannot open reliably in the non-activating overlay. Use the custom dropdown.
- Note window Maximize is still a no-op in overlay mode (IPC rejects host URL).
- Alt+S snip cancel still waits up to 25 s on the clipboard.
- Duplicate CSS type-scale passes and several unused/dead CSS/JS blocks remain
  (see audit notes); they are cleanup, not active bugs.
- Price fit logic is duplicated between `window.js` and `ipc.js` with different
  constants.
- Version/package metadata and docs version headers are stale versus the binary.

Low:
- Dead app.js bindings/actions and removed campaign UI plumbing remain.
- `openMarketFavorites` and several preload APIs are exposed but never invoked.
- Debug logs are bounded but still written on every price search/heartbeat.
