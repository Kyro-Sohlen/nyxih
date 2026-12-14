'use strict';

/**
 * Native hit-test authority for the overlay host.
 *
 * Electron's setIgnoreMouseEvents() can report success while the HWND still has
 * WS_EX_TRANSPARENT set after focus transitions. This helper sets the style
 * directly and returns after Windows has applied it. Keep it deliberately
 * one-shot: a periodic watchdog that flips this bit can wedge Windows input.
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

function run(command) {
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
    }, 2000).unref?.();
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

function leftButtonDown() {
  return run('lbutton 0 0');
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

module.exports = { setIgnore, setToolWindow, setOwner, leftButtonDown, stop };
