'use strict';

const { spawn } = require('node:child_process');
const readline = require('node:readline');
const { gameForProcess } = require('./game/identity');

/**
 * The PowerShell helper only collects raw facts (process name/path, command
 * line when needed, window title, foreground process). Game classification is
 * done in JS by gameForProcess(), so it is unit-tested and identical wherever
 * it is used.
 *
 * Path/title collection is deliberately redundant:
 *  - .Path can be empty when the game runs elevated or under another token.
 *  - Win32_Process (CIM) can still return ExecutablePath/CommandLine.
 *  - MainWindowTitle can be empty; EnumWindows finds the visible game window.
 */
const SCRIPT = `
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class NyxihForeground {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder buffer, ref int size);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  public static string ImagePath(uint pid) {
    IntPtr h = OpenProcess(0x1000, false, pid);
    if (h == IntPtr.Zero) return "";
    try {
      var sb = new StringBuilder(1024);
      int size = sb.Capacity;
      return QueryFullProcessImageName(h, 0, sb, ref size) ? sb.ToString() : "";
    } finally {
      CloseHandle(h);
    }
  }
  public static string TitleForPid(uint target) {
    string best = "";
    EnumWindows((h, l) => {
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      if (pid != target || !IsWindowVisible(h)) return true;
      var sb = new StringBuilder(512);
      GetWindowText(h, sb, 512);
      var title = sb.ToString();
      if (title.Length > best.Length) best = title;
      return true;
    }, IntPtr.Zero);
    return best;
  }
}
"@
$script:pathCache = @{}
function NyxihPath($proc) {
  $pidValue = [int]$proc.Id
  if ($script:pathCache.ContainsKey($pidValue)) { return $script:pathCache[$pidValue] }
  $path = ''
  try { $path = [string]$proc.Path } catch { }
  if (-not $path) {
    try { $path = [NyxihForeground]::ImagePath([uint32]$pidValue) } catch { }
  }
  if (-not $path) {
    try {
      $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$pidValue" -ErrorAction Stop
      if ($cim) { $path = [string]$cim.ExecutablePath }
    } catch { }
  }
  $script:pathCache[$pidValue] = $path
  return $path
}
function NyxihCommandLine($proc) {
  try {
    $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$proc.Id)" -ErrorAction Stop
    if ($cim) { return [string]$cim.CommandLine }
  } catch { }
  return ''
}
function NyxihTitle($proc) {
  $title = ''
  try { $title = [string]$proc.MainWindowTitle } catch { }
  if (-not $title) {
    try { $title = [NyxihForeground]::TitleForPid([uint32]$proc.Id) } catch { }
  }
  return $title
}
while ($true) {
  $handle = [NyxihForeground]::GetForegroundWindow()
  $focusPid = [uint32]0
  [void][NyxihForeground]::GetWindowThreadProcessId($handle, [ref]$focusPid)
  $focusProc = $null
  try { $focusProc = Get-Process -Id $focusPid -ErrorAction Stop } catch {}
  $procs = @(Get-Process -Name 'PathOfExile*' -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -notmatch 'Launcher|CrashHandler' })
  $list = @()
  foreach ($p in $procs) {
    $path = NyxihPath $p
    $commandLine = ''
    if (-not $path) { $commandLine = NyxihCommandLine $p }
    $title = NyxihTitle $p
    $hwnd = '0'
    try { $hwnd = [string]$p.MainWindowHandle.ToInt64() } catch { }
    $list += [pscustomobject]@{
      pid = [int]$p.Id
      name = [string]$p.ProcessName
      path = $path
      commandLine = $commandLine
      title = $title
      hwnd = $hwnd
    }
  }
  $focusName = ''
  $focusTitle = ''
  $focusHwnd = '0'
  if ($focusProc) {
    $focusName = [string]$focusProc.ProcessName
    $focusTitle = NyxihTitle $focusProc
    try { $focusHwnd = [string]$handle.ToInt64() } catch { }
  }
  $out = [pscustomobject]@{
    running = ($procs.Count -gt 0)
    focusPid = [int]$focusPid
    focusName = $focusName
    focusTitle = $focusTitle
    focusHwnd = $focusHwnd
    processes = $list
  }
  Write-Output ($out | ConvertTo-Json -Compress -Depth 5)
  Start-Sleep -Milliseconds 800
}
`;

/** Windows screen-capture front ends whose overlay must own the mouse. */
function captureForProcess(processName, title = '') {
  const name = String(processName || '');
  if (/SnippingTool|ScreenClipping|ScreenSketch|ScreenClippingHost|GameBar/i.test(name)) return true;
  return /Snipping Tool|Screen Snip|Snip & Sketch/i.test(String(title || ''));
}

/**
 * Turn the raw PowerShell sample into the status shape the rest of main uses.
 * Pure and exported so focus/ambiguity/capture cases are testable.
 */
function classifyWatchStatus(raw = {}) {
  const list = Array.isArray(raw.processes) ? raw.processes : [];
  const focusPid = Number(raw.focusPid) || 0;
  const candidates = list.map((item) => {
    const name = String(item?.name || '');
    const path = String(item?.path || '');
    const commandLine = String(item?.commandLine || '');
    const title = String(item?.title || '');
    return {
      pid: Number(item?.pid) || 0,
      name,
      path,
      commandLine,
      title,
      hwnd: String(item?.hwnd || ''),
      game: gameForProcess(name, { path, title, commandLine })
    };
  });
  const running = candidates.length > 0 || Boolean(raw.running);
  const focusCandidate = candidates.find((candidate) => candidate.pid === focusPid) || null;
  const focusGame = focusCandidate ? focusCandidate.game : '';
  const runningGames = [...new Set(candidates.map((candidate) => candidate.game).filter(Boolean))];
  const game = focusGame || (runningGames.length === 1 ? runningGames[0] : '');
  const focusIsGame = Boolean(running && focusCandidate);
  const focused = focusIsGame;
  const chosen =
    (focusIsGame && focusCandidate) ||
    candidates.find((candidate) => candidate.game === game) ||
    candidates.find((candidate) => candidate.hwnd && candidate.hwnd !== '0') ||
    null;
  const focusHwnd = String(raw.focusHwnd || '');
  const hwnd = focusIsGame
    ? String(focusCandidate.hwnd || focusHwnd || '')
    : String(chosen?.hwnd || focusHwnd || '');
  return {
    running,
    focused,
    game,
    capture: captureForProcess(String(raw.focusName || ''), String(raw.focusTitle || '')),
    hwnd,
    gamePath: chosen ? chosen.path : '',
    candidates,
    focus: focusCandidate
      ? { pid: focusCandidate.pid, name: focusCandidate.name, title: focusCandidate.title, game: focusCandidate.game }
      : null
  };
}

/**
 * Persistent foreground watcher: emits { running, focused, game, ... } when
 * any relevant field changes. The game is whichever client has focus, or the
 * only recognised running client when Nyxih itself has focus. An ambiguous
 * shared executable name is reported as game:'' instead of guessing PoE1.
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
      onChange({ running: false, focused: false, game: '', capture: false, hwnd: '', gamePath: '', candidates: [] });
      return;
    }

    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      const text = String(line || '').trim();
      if (!text.startsWith('{')) return;
      let raw;
      try {
        raw = JSON.parse(text);
      } catch {
        return;
      }
      const state = classifyWatchStatus(raw);
      const key = [
        Number(state.running),
        Number(state.focused),
        state.game,
        Number(state.capture),
        state.hwnd,
        state.gamePath
      ].join('|');
      if (key === last) return;
      last = key;
      onChange(state);
    });

    child.on('error', () => {
      if (!stopped) {
        onChange({ running: false, focused: false, game: '', capture: false, hwnd: '', gamePath: '', candidates: [] });
      }
    });
    child.on('exit', () => {
      if (stopped) return;
      // The helper should not take the overlay down with it; restart after a beat.
      lines?.close();
      onChange({ running: false, focused: false, game: '', capture: false, hwnd: '', gamePath: '', candidates: [] });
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

module.exports = { startGameWatch, gameForProcess, captureForProcess, classifyWatchStatus, SCRIPT };
