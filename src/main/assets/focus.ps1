param([string]$Name = 'PathOfExile*')

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class NyxihFocus {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);
  [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
}
"@

$p = Get-Process -Name $Name -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowHandle -ne 0 } |
  Select-Object -First 1

if (-not $p) {
  'no'
  exit 0
}

$handle = $p.MainWindowHandle
[void][NyxihFocus]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
[void][NyxihFocus]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
[void][NyxihFocus]::ShowWindow($handle, 9)

$foreground = [NyxihFocus]::GetForegroundWindow()
$foregroundPid = [uint32]0
$foregroundThread = [NyxihFocus]::GetWindowThreadProcessId($foreground, [ref]$foregroundPid)
$currentThread = [NyxihFocus]::GetCurrentThreadId()
[void][NyxihFocus]::AttachThreadInput($currentThread, $foregroundThread, $true)
[void][NyxihFocus]::SetForegroundWindow($handle)
[void][NyxihFocus]::AttachThreadInput($currentThread, $foregroundThread, $false)

Start-Sleep -Milliseconds 180
if ([NyxihFocus]::GetForegroundWindow() -eq $handle) {
  'ok'
} else {
  'no'
}
