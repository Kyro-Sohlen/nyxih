'use strict';

/**
 * Native hit-test authority for the overlay host and click-time lens gating.
 *
 * Electron's setIgnoreMouseEvents() can report success while the HWND still has
 * WS_EX_TRANSPARENT set after focus transitions. This helper sets the style
 * directly and returns after Windows has applied it. Keep it deliberately
 * one-shot: a periodic watchdog that flips this bit can wedge Windows input.
 *
 * The same helper answers WindowFromPoint for lens clicks. The game-focus
 * watcher is a poll (up to 800 ms per sample), so after alt-tabbing back its
 * cached `gameFocused` can still be false while the lens is already the window
 * under the cursor. A click-time root-HWND check lets that real click through
 * without toggling Nyxih through whatever app covers the lens.
 */

const { spawn } = require('node:child_process');
const readline = require('node:readline');

const SCRIPT = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class NyxihHitTest {
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll", EntryPoint="SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT point);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hWnd, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  public struct POINT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  public static string Hit(int x, int y) {
    POINT point;
    point.X = x;
    point.Y = y;
    IntPtr child = WindowFromPoint(point);
    IntPtr root = child == IntPtr.Zero ? IntPtr.Zero : GetAncestor(child, 2);
    IntPtr foreground = GetForegroundWindow();
    return child.ToInt64() + " " + root.ToInt64() + " " + foreground.ToInt64();
  }
  public static string Rect(IntPtr hWnd) {
    RECT rect;
    if (!GetWindowRect(hWnd, out rect)) return "";
    return rect.Left + " " + rect.Top + " " + rect.Right + " " + rect.Bottom;
  }
}
"@
$TRANSPARENT = 0x20
$TOOLWINDOW = 0x80
$APPWINDOW = 0x40000
$SWP = 0x0001 -bor 0x0002 -bor 0x0004 -bor 0x0010 -bor 0x0020
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line -or $line -eq 'exit') { break }
  $parts = $line.Split(' ')
  if ($parts.Count -lt 3) { continue }
  $result = 'ok'
  if ($parts[0] -eq 'lbutton') {
    $down = ([NyxihHitTest]::GetAsyncKeyState(0x01) -band 0x8000) -ne 0
    Write-Output ("state " + $(if ($down) { '1' } else { '0' }))
    continue
  }
  if ($parts[0] -eq 'hit') {
    Write-Output ("hit " + [NyxihHitTest]::Hit([int]$parts[1], [int]$parts[2]))
    continue
  }
  if ($parts[0] -eq 'rect') {
    $hwnd = [IntPtr]([long]$parts[1])
    $rect = [NyxihHitTest]::Rect($hwnd)
    if ($rect) { Write-Output ("rect " + $rect) } else { Write-Output 'rect-fail' }
    continue
  }
  if ($parts[0] -eq 'cursor') {
    [void][NyxihHitTest]::SetCursorPos([int]$parts[1], [int]$parts[2])
    Write-Output ("cursor " + $parts[1] + " " + $parts[2])
    continue
  }
  $hwnd = [IntPtr]([long]$parts[1])
  $ex = [NyxihHitTest]::GetWindowLong($hwnd, -20)
  if ($parts[0] -eq 'ignore') {
    if ($parts[2] -eq '1') { $ex = $ex -bor $TRANSPARENT } else { $ex = $ex -band (-bnot $TRANSPARENT) }
  } elseif ($parts[0] -eq 'tool') {
    $ex = ($ex -bor $TOOLWINDOW) -band (-bnot $APPWINDOW)
  } elseif ($parts[0] -eq 'owner') {
    $owner = [IntPtr]([long]$parts[2])
    [void][NyxihHitTest]::SetWindowLongPtr($hwnd, -8, $owner)
    # HWND_NOTOPMOST: owned window above the game, below other apps.
    [void][NyxihHitTest]::SetWindowPos($hwnd, [IntPtr](-2), 0, 0, 0, 0, 0x13)
    $actual = [NyxihHitTest]::GetWindowLongPtr($hwnd, -8)
    if ($actual -eq $owner) { $result = 'owner-ok' } else { $result = 'owner-fail' }
  }
  [void][NyxihHitTest]::SetWindowLong($hwnd, -20, $ex)
  [void][NyxihHitTest]::SetWindowPos($hwnd, [IntPtr]::Zero, 0, 0, 0, 0, $SWP)
  $result
}
`;

let child = null;
let starting = false;
let pending = [];

function finish(value) {
  const next = pending.shift();
  if (next) next(value);
}

function ensureStarted() {
  if (child && !child.killed) return true;
  if (starting) return false;
  starting = true;
  try {
    child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }
    );
  } catch {
    starting = false;
    child = null;
    return false;
  }
  const lines = readline.createInterface({ input: child.stdout });
  lines.on('line', (line) => {
    const value = line.trim();
    if (value === 'ok') finish(true);
    else if (value === 'owner-ok') finish(true);
    else if (value === 'owner-fail') finish(false);
    else if (value.startsWith('state ')) finish(value === 'state 1');
    else if (value.startsWith('hit ')) finish(value);
    else if (value.startsWith('rect ')) finish(value);
    else if (value === 'rect-fail') finish(null);
  });
  child.on('error', () => {
    starting = false;
    child = null;
    while (pending.length) finish(false);
  });
  child.on('exit', () => {
    starting = false;
    child = null;
    while (pending.length) finish(false);
  });
  starting = false;
  return true;
}

function run(command, timeoutMs = 2000) {
  return new Promise((resolve) => {
    if (!ensureStarted() || !child) {
      resolve(false);
      return;
    }
    pending.push(resolve);
    try {
      child.stdin.write(`${command}\n`);
    } catch {
      pending.pop();
      resolve(false);
      return;
    }
    setTimeout(() => {
      const index = pending.indexOf(resolve);
      if (index !== -1) {
        pending.splice(index, 1);
        resolve(false);
      }
    }, timeoutMs).unref?.();
  });
}

function setIgnore(hwnd, ignore) {
  if (!hwnd) return Promise.resolve(false);
  return run(`ignore ${hwnd} ${ignore ? 1 : 0}`);
}

function setToolWindow(hwnd) {
  if (!hwnd) return Promise.resolve(false);
  return run(`tool ${hwnd} 1`);
}

function setOwner(hwnd, ownerHwnd) {
  if (!hwnd || !ownerHwnd) return Promise.resolve(false);
  return run(`owner ${hwnd} ${ownerHwnd}`);
}

/**
 * Root HWND under a physical screen point. Used only when the focus poll says
 * the game isn't focused yet; the answer decides whether this click actually
 * landed on the lens or on an app covering it.
 */
function hitTest(x, y) {
  const px = Math.round(Number(x));
  const py = Math.round(Number(y));
  if (!Number.isFinite(px) || !Number.isFinite(py)) return Promise.resolve(null);
  // The helper is warmed at startup; allow extra time for a very early click
  // while its PowerShell/Add-Type startup is still finishing.
  return run(`hit ${px} ${py}`, 4000).then((value) => {
    if (typeof value !== 'string' || !value.startsWith('hit ')) return null;
    const parts = value.slice(4).trim().split(' ');
    if (parts.length < 3) return null;
    const [child, root, foreground] = parts;
    if (!/^\d+$/.test(child) || !/^\d+$/.test(root) || !/^\d+$/.test(foreground)) return null;
    return { child, root, foreground };
  });
}

/** Game-window bounds in physical pixels, for placing the ready toast on the
 * monitor the game is actually using. */
function windowRect(hwnd) {
  if (!hwnd) return Promise.resolve(null);
  return run(`rect ${hwnd} 0`, 2500).then((value) => {
    if (typeof value !== 'string' || !value.startsWith('rect ')) return null;
    const parts = value.slice(5).trim().split(' ').map(Number);
    if (
      parts.length !== 4 ||
      parts.some((part) => !Number.isFinite(part)) ||
      parts[2] <= parts[0] ||
      parts[3] <= parts[1]
    ) {
      return null;
    }
    return { x: parts[0], y: parts[1], width: parts[2] - parts[0], height: parts[3] - parts[1] };
  });
}

/** Pure decision used by the lens press gate and its tests. */
function hitAllowsLens(hit, iconHwnd) {
  if (!hit || !iconHwnd) return false;
  const root = String(hit.root || '');
  return root !== '' && root !== '0' && root === String(iconHwnd);
}

function leftButtonDown() {
  return run('lbutton 0 0');
}

/** Smoke-only: position the real cursor so synthetic lens presses mirror a real click. */
function setCursor(x, y) {
  return run(`cursor ${Math.round(Number(x))} ${Math.round(Number(y))}`, 1500).then(
    (value) => typeof value === 'string' && value.startsWith('cursor ')
  );
}

function prepare() {
  return ensureStarted();
}

function stop() {
  try {
    if (child && !child.killed) child.stdin.write('exit\n');
  } catch {
    /* already gone */
  }
  try {
    child?.kill();
  } catch {
    /* already gone */
  }
  child = null;
  while (pending.length) finish(false);
}

module.exports = {
  setIgnore,
  setToolWindow,
  setOwner,
  hitTest,
  windowRect,
  hitAllowsLens,
  leftButtonDown,
  setCursor,
  prepare,
  stop
};
