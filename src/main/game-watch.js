'use strict';

const { spawn } = require('node:child_process');
const readline = require('node:readline');

const SCRIPT = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class NyxihForeground {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
}
"@
function NyxihGame($proc) {
  if (-not $proc) { return '' }
  $name = [string]$proc.ProcessName
  if ($name -match 'Launcher|CrashHandler') { return '' }
  $path = ''
  try { $path = [string]$proc.Path } catch { }
  $title = [string]$proc.MainWindowTitle
  # Titles are not enough: a browser tab saying "PoE2 Trade - Path of Exile"
  # used to be mistaken for the game. Require the executable/process identity.
  if ($name -match '^PathOfExile2' -or $path -match 'Path of Exile 2') { return 'poe2' }
  if ($name -match '^PathOfExile' -or $path -match 'Path of Exile') { return 'poe1' }
  return ''
}
function NyxihCapture($proc) {
  if (-not $proc) { return 0 }
  $name = [string]$proc.ProcessName
  $title = [string]$proc.MainWindowTitle
  if ($name -match 'SnippingTool|ScreenClipping|ScreenSketch|ScreenClippingHost|GameBar') { return 1 }
  if ($title -match 'Snipping Tool|Screen Snip|Snip & Sketch') { return 1 }
  return 0
}
while ($true) {
  $handle = [NyxihForeground]::GetForegroundWindow()
  $procId = [uint32]0
  [void][NyxihForeground]::GetWindowThreadProcessId($handle, [ref]$procId)
  $focusProc = $null
  try { $focusProc = Get-Process -Id $procId -ErrorAction Stop } catch {}
  $procs = @(Get-Process -Name 'PathOfExile*' -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -notmatch 'Launcher|CrashHandler' })
  $running = $procs.Count -gt 0
  $focusGame = NyxihGame $focusProc
  $focused = $running -and [bool]$focusGame
  $runningGames = @($procs | ForEach-Object { NyxihGame $_ } | Where-Object { $_ } | Select-Object -Unique)
  $game = if ($running) { $focusGame } else { '' }
  if (-not $game -and $runningGames.Count -eq 1) { $game = $runningGames[0] }
  $capture = NyxihCapture $focusProc
  $gameHandle = 0
  $gamePath = ''
  if ($focusGame) {
    $gameHandle = $handle.ToInt64()
    try { $gamePath = [string]$focusProc.Path } catch { }
  } elseif ($running) {
    $windowProc = $procs | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if ($windowProc) {
      $gameHandle = $windowProc.MainWindowHandle.ToInt64()
      try { $gamePath = [string]$windowProc.Path } catch { }
    }
  }
  Write-Output ("{0}|{1}|{2}|{3}|{4}|{5}" -f [int]$running, [int]$focused, $game, [int]$capture, $gameHandle, $gamePath)
  Start-Sleep -Milliseconds 800
}
`;

/**
 * Which game a process belongs to. Kept in JS so the detection rules are
 * testable; the PowerShell watcher mirrors them.
 */
function gameForProcess(processName, { path = '', title = '' } = {}) {
  const name = String(processName || '');
  if (/Launcher|CrashHandler/i.test(name)) return '';
  if (/^PathOfExile2/i.test(name) || /Path of Exile 2/i.test(path)) {
    return 'poe2';
  }
  if (/^PathOfExile/i.test(name) || /Path of Exile/i.test(path)) {
    return 'poe1';
  }
  return '';
}

/** Windows screen-capture front ends whose overlay must own the mouse. */
function captureForProcess(processName, title = '') {
  const name = String(processName || '');
  if (/SnippingTool|ScreenClipping|ScreenSketch|ScreenClippingHost|GameBar/i.test(name)) return true;
  return /Snipping Tool|Screen Snip|Snip & Sketch/i.test(String(title || ''));
}

/**
 * Persistent foreground watcher: emits { running, focused, game } when any
 * changes. The game is whichever client has focus, or the only running client
 * when Nyxih itself has focus. Returns a stop function.
 */
function startGameWatch(onChange) {
  let stopped = false;
  let last = '';
  let child = null;
  let lines = null;
  let restartTimer = null;

  const launch = () => {
    if (stopped) return;
    last = '';
    try {
      child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
      );
    } catch {
      onChange({ running: false, focused: false, game: '' });
      return;
    }

    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      const match = /^([01])\|([01])\|(poe1|poe2)?\|([01])\|(\d*)\|?(.*)$/.exec(line.trim());
      if (!match) return;
      const state = {
        running: match[1] === '1',
        focused: match[2] === '1',
        game: match[3] || '',
        capture: match[4] === '1',
        hwnd: match[5] || '',
        gamePath: match[6] || ''
      };
      const key = `${Number(state.running)}${Number(state.focused)}${state.game}${Number(state.capture)}${state.hwnd}${state.gamePath}`;
      if (key === last) return;
      last = key;
      onChange(state);
    });

    child.on('error', () => {
      if (!stopped) onChange({ running: false, focused: false, game: '', capture: false });
    });
    child.on('exit', () => {
      if (stopped) return;
      // The helper should not take the overlay down with it; restart after a beat.
      lines?.close();
      onChange({ running: false, focused: false, game: '', capture: false });
      restartTimer = setTimeout(launch, 1500);
    });
  };

  launch();

  return () => {
    stopped = true;
    if (restartTimer) clearTimeout(restartTimer);
    lines?.close();
    if (child && !child.killed) child.kill();
  };
}

module.exports = { startGameWatch, gameForProcess, captureForProcess };
