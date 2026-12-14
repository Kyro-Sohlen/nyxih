# Running-game detection and profile switching

**Fixed in:** 0.99.2, refined with Automatic/manual profile modes in 0.99.3 (2026-12-14)

## The report

New PoE2 players saw Nyxih fixed on **Path of Exile 1**:

- the profile bounced back to PoE 1 after they chose PoE 2 in Settings;
- the price checker then used the PoE 1 pool/endpoint and could not price PoE 2 items.

## What changed in the recent patches

The process-detection rules themselves were **not** changed in 0.98.7–0.99.1
(`src/main/game-watch.js` dates from 0.98.0). The regression that exposed the
problem was the removal of item-text game routing in **0.98.7**:

- **0.98.6** added `detectItemGame()`: when a price check was started, the item's
  text could switch the profile to PoE 2 even if the running-game profile was
  still stuck on PoE 1. That masked a broken running-game detection for PoE 2
  players.
- **0.98.7** removed item-text auto-switching (correctly: the pool must come from
  the running game or Settings, never item text). After that, a wrong
  running-game profile meant PoE 2 price checks used the PoE 1 database.
- 0.98.8/0.98.9 restored guide behaviour; 0.99.0 split Helper/Stopwatch; 0.99.1
  fixed titles. None of these touched game detection.

The underlying detection flaw was older:

1. **Shared executable names.** PoE2 Steam also ships
   `PathOfExileSteam.exe` (and `PathOfExile_x64Steam.exe`) and standalone PoE2
   ships `PathOfExile.exe`. The detector recognised PoE 2 only by a
   `PathOfExile2*` process name or a path containing `Path of Exile 2`; anything
   else starting with `PathOfExile` fell back to **PoE 1**. When the process path
   was unreadable (elevated game/Steam, restricted token) or the folder was
   renamed, a PoE 2 process was classified as PoE 1. The PowerShell helper also
   never used the window title, although the JS test claimed title support.
2. **Re-adoption on every event.** `adoptDetectedGame()` ran on every
   game-watch status event. Every focus/hwnd change re-applied the wrong PoE 1
   guess, so a manual Settings switch to PoE 2 was immediately overwritten.
3. **PoE 1 default.** A brand-new profile defaulted to `poe1` even when only
   PoE 2 was installed or its Client.txt was the only recent log.

## Detection order (0.99.2–0.99.3)

1. **Install path / command line** — `Path of Exile 2` / `PathOfExile2` means
   PoE 2; the spaced `Path of Exile` folder (not followed by `2`) means PoE 1.
   Path is read from `.Path`, then `Win32_Process.ExecutablePath` (CIM) if
   `.Path` is unavailable; CommandLine is read when the path is unavailable.
2. **Window title** — only for an actual Path of Exile client process:
   `Path of Exile 2` → PoE 2; otherwise `Path of Exile` → PoE 1. The title is
   read from `MainWindowTitle`, falling back to enumerating visible windows for
   the PID. A browser tab mentioning the trade site never matches because its
   process name/path is not a PoE client.
3. **Unambiguous executable name** — `PathOfExile2*.exe` → PoE 2.
   `PathOfExile.exe`, `PathOfExileSteam.exe` and `PathOfExile_x64*` are
   **ambiguous** and never default to PoE 1.
4. **Client.txt fallback** — when the process is still ambiguous, inspect the
   newest Client.txt beside the running process / usual install paths:
   - PoE 2 writes `[SCENE] Set Source [...]` and area IDs such as `G2_6`;
   - PoE 1 writes `You have entered ...` and area IDs such as `1_1_2`.
   Content decides the game; the most recently modified log wins; a near tie
   stays unknown instead of guessing.
5. **Profile policy — Automatic vs manual:**
   - **Automatic** (default) follows the running game and auto-adopts on game
     start or detected-game change. Focus/hwnd changes re-reporting the same
     game never re-adopt it.
   - Choosing **Path of Exile 1** or **Path of Exile 2** in Settings switches to
     manual. That choice is persisted (`gameProfileAuto: false`) and is **never
     overwritten**, not on focus changes and not on later launches while the
     game is running. This is the recommended mode when detection is unwanted.
   - Choosing **Automatic** clears the override and immediately adopts the
     currently detected game (or the next launch's detected game). The Settings
     page shows the current running-game detection and whether auto is on.
6. **First launch** — if only a PoE 2 Client.txt exists, the new profile starts
   on PoE 2 instead of PoE 1.

The PowerShell helper now emits raw facts as JSON; classification happens in
`src/main/game/identity.js` and is unit-tested. It reads the running process's
install directory through `.Path`, Win32 API `QueryFullProcessImageName`, then
WMI `ExecutablePath`/`CommandLine`, and falls back to the window title and
existing Client.txt. None of those require entering a new area: the install
folder, window title and the log written on game start/login are available
immediately, including in a hideout. `Client.txt` is only the fallback when the
process path and title are both unavailable. `src/main/game/profile-policy.js`
holds the auto-adopt/manual-override rules. Steam's install root is also read
from the registry so libraries outside `C:` are found.

## Diagnostics

`%APPDATA%\Nyxih\hotkey-debug.log` records each status change:

```json
{"event":"game-focus","running":true,"focused":true,"game":"poe2","detectedBy":"process","manualProfile":null,"profile":"poe2"}
{"event":"game-profile-auto","game":"poe2"}
{"event":"game-profile-manual","game":"poe2","running":true}
```

If detection is still wrong on a machine, switch the profile manually in
Settings (it will stay), and run this in PowerShell to diagnose why:

```powershell
Get-Process -Name 'PathOfExile*' | Select-Object Id, ProcessName, Path, MainWindowTitle | Format-List
Get-Content "$env:APPDATA\Nyxih\hotkey-debug.log" -Tail 20
```

The hotkey-debug entries show whether the process path/title or the Client.txt
fallback was used and whether a manual profile override was active.

## Sources for executable names

- [SteamDB depot 2694492 (Path of Exile 2) — PathOfExileSteam.exe / PathOfExile_x64Steam.exe](https://steamdb.info/depot/2694492/)
- [Path of Exile 2 crash reports showing `...\Path of Exile 2\PathOfExileSteam.exe`](https://www.pathofexile.com/forum/view-thread/3594471/page/26)
- [Path of Exile 2 standalone folder (`Path of Exile 2\PathOfExile.exe`)](https://www.pathofexile.com/forum/view-thread/3592782/page/4)

## Tests

- `test/game-watch.test.mjs` — shared names stay ambiguous; path/command
  line/title for Steam and standalone PoE 2/PoE 1; browser-title rejection;
  focus/no-focus/ambiguity/capture samples.
- `test/game-identity.test.mjs` — Client.txt markers, log recency, folder
  fallback, first-launch default, auto-adopt and persistent manual mode.
- `test/poe2.test.mjs` — updated detection matrix.
- `npm run test:matrix` 194/194; `npm run audit:overlay` 81/81.
