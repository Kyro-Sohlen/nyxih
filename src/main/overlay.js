'use strict';

/**
 * Attached DOM overlay host.
 *
 * Awakened-style model: exactly one transparent BrowserWindow is attached to the
 * game. Every Sarn screen is a same-document iframe inside that one window, not
 * a child native window or WebContentsView. Focus/activation belongs to the one
 * host; hover enters a surface -> activate, hover leaves -> focus the game.
 */

const { BrowserWindow, ipcMain, screen } = require('electron');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { OverlayController, OVERLAY_WINDOW_OPTS } = require('electron-overlay-window');
const { EventEmitter } = require('node:events');
const { disableWindowAnimations } = require('./dwm');
const { focusOverlay } = require('./focus');

let host = null;
let hostReady = null;
let hostPageReady = false;
let attachedTitle = null;
let attached = false;
let interactive = false;
let hostIgnoringMouse = true;
let focusRestore = null;
let suppressFocusRestore = false;
let eventsWired = false;
const surfaces = new Set();
let zCounter = 10;
let domDragging = false;

const TITLE_SCRIPT = `[Console]::OutputEncoding=[Text.Encoding]::UTF8
$procs = @(Get-Process -Name 'PathOfExile*' -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -notmatch 'Launcher|CrashHandler' })
$target = $procs | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
if ($target) { Write-Output $target.MainWindowTitle }`;

function findTargetTitle(game) {
  if (process.platform !== 'win32') return '';
  try {
    const result = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', TITLE_SCRIPT],
      { windowsHide: true, encoding: 'utf8', timeout: 1600 }
    );
    const title = String(result.stdout || '').trim();
    if (!title) return '';
    if (game === 'poe2' && !/Exile\s*2/i.test(title)) return '';
    if (game === 'poe1' && /Exile\s*2/i.test(title)) return '';
    return title;
  } catch {
    return '';
  }
}

function targetBounds() {
  const bounds = OverlayController.targetBounds;
  if (bounds && bounds.width > 0 && bounds.height > 0) return bounds;
  return screen.getPrimaryDisplay().bounds;
}

function toLocal(bounds) {
  const target = targetBounds();
  return {
    x: Math.round(bounds.x - target.x),
    y: Math.round(bounds.y - target.y),
    width: Math.round(bounds.width),
    height: Math.round(bounds.height)
  };
}

function clampToTarget(bounds) {
  const target = targetBounds();
  const width = Math.min(Math.max(1, Math.round(bounds.width)), target.width);
  const height = Math.min(Math.max(1, Math.round(bounds.height)), target.height);
  return {
    x: Math.round(Math.max(target.x, Math.min(bounds.x, target.x + target.width - width))),
    y: Math.round(Math.max(target.y, Math.min(bounds.y, target.y + target.height - height))),
    width,
    height
  };
}

function sendAll(channel, ...args) {
  if (!host || host.isDestroyed()) return;
  try {
    host.webContents.send(channel, ...args);
  } catch {
    /* host is going away */
  }
  const frames = host.webContents.mainFrame?.frames || [];
  for (const frame of frames) {
    try {
      host.webContents.sendToFrame(frame.routingId, channel, ...args);
    } catch {
      /* frame not alive */
    }
  }
}

function flushSurfaces() {
  if (!hostPageReady || !host) return;
  for (const surface of surfaces) surface.send();
}

function createHost(preloadPath) {
  if (host) return hostReady;
  hostReady = new Promise((resolve) => {
    host = new BrowserWindow({
      ...OVERLAY_WINDOW_OPTS,
      show: false,
      // Never become the OS foreground; PoE drops to 30 FPS when it loses
      // foreground. Mouse interaction still works; explicit close returns game.
      focusable: false,
      width: 1280,
      height: 720,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false
      }
    });
    host.setSkipTaskbar(true);
    disableWindowAnimations(host.getNativeWindowHandle());
    host.on('closed', () => {
      host = null;
      attached = false;
      hostPageReady = false;
    });
    host.webContents.on('did-finish-load', () => resolve(host));
    host.loadFile(path.join(__dirname, '..', 'renderer', 'overlay-host.html'));
  });
  return hostReady;
}

ipcMain.on('sarn:overlay:host-ready', () => {
  hostPageReady = true;
  flushSurfaces();
  // The first iframe/parent script can still be settling when the host-ready
  // IPC lands. Replaying surface state is idempotent.
  setTimeout(flushSurfaces, 350);
});

ipcMain.handle('sarn:overlay:debug', () => ({
  target: OverlayController.targetBounds,
  host: host && !host.isDestroyed() ? host.getBounds() : null,
  visible: Boolean(host && !host.isDestroyed() && host.isVisible()),
  focused: Boolean(host && !host.isDestroyed() && host.isFocused()),
  attached
}));

ipcMain.on('sarn:overlay:surface-bounds', (_event, payload) => {
  if (!payload || !payload.name || !payload.bounds) return;
  const target = [...surfaces].find((surface) => surface.name === payload.name);
  if (!target) return;
  target.setBounds(payload.bounds);
});

ipcMain.on('sarn:overlay:dragging', (_event, active) => {
  domDragging = Boolean(active);
});

ipcMain.on('sarn:overlay:text-focus', () => focusHostForText());
ipcMain.on('sarn:overlay:text-blur', () => releaseHostFocus());

function isDomDragging() {
  return domDragging;
}

function syncHostBounds() {
  if (!host || host.isDestroyed()) return;
  const bounds = OverlayController.targetBounds;
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;
  try {
    host.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height)
    });
  } catch {
    /* host closing */
  }
}

function wireEvents() {
  if (eventsWired) return;
  eventsWired = true;
  OverlayController.events.on('attach', () => {
    if (!host) return;
    syncHostBounds();
    host.setSkipTaskbar(true);
    host.setIgnoreMouseEvents(true);
    host.showInactive();
    flushSurfaces();
  });
  OverlayController.events.on('focus', () => {
    interactive = false;
    setHostIgnoreMouse(true);
    // Focusing the game demotes a topmost tool window on Windows. The overlay
    // must remain above the game, otherwise its DOM is visible but painted
    // behind the game (the "disappears until I click game" bug).
  });
  OverlayController.events.on('moveresize', () => {
    syncHostBounds();
    for (const surface of surfaces) surface.send();
  });
}

function attachToTitle(title) {
  if (!host || attached || !title) return false;
  eventsWired = false;
  wireEvents();
  try {
    OverlayController.attachByTitle(host, title);
    // The library hides the whole host when focus leaves. Sarn windows must stay
    // open until an outside click, so replace that handler with a passive state.
    host.removeAllListeners('blur');
    host.on('blur', () => {
      interactive = false;
      setHostIgnoreMouse(true);
    });
    attachedTitle = title;
    attached = true;
    host.setSkipTaskbar(true);
    return true;
  } catch (error) {
    console.error('[sarn] overlay attach failed:', error.message);
    return false;
  }
}

function isAttached() {
  return attached;
}

function isInteractive() {
  return interactive;
}

function isOverlayFocused() {
  return Boolean(host && !host.isDestroyed() && host.isFocused());
}

function repaintHost(delay = 30) {
  if (!host || host.isDestroyed()) return;
  setTimeout(() => {
    if (!host || host.isDestroyed()) return;
    try {
      host.webContents.invalidate();
      // A static alpha background is still culled by DWM on the first show.
      // Mutating the background forces a new composited layer.
      host.webContents
        .executeJavaScript(
          "document.body.style.background='rgba(0,0,0,0.02)';" +
            "requestAnimationFrame(()=>{document.body.style.background='rgba(0,0,0,0.01)'});",
          true
        )
        .catch(() => {});
    } catch {
      /* host closing */
    }
  }, delay).unref?.();
}

function setHostIgnoreMouse(ignore, force = false) {
  if (!host || host.isDestroyed()) return;
  if (!force && hostIgnoringMouse === ignore) return;
  hostIgnoringMouse = ignore;
  try {
    host.setIgnoreMouseEvents(ignore);
  } catch {
    /* host closing */
  }
}

function activateInteractive(force = false) {
  if (!attached) return;
  // The overlay library changes the native ignore-mouse state on game/target
  // focus events, so our cache can disagree with Windows. A forced activation
  // from a real click/panel open always re-asserts mouse input.
  interactive = true;
  setHostIgnoreMouse(false, force);
  // Awakened/EE2: assertOverlayActive does work only on the transition. Doing
  // moveTop/repaint on every mousemove made the regex palette visibly flicker.
  if (host && !host.isDestroyed() && !host.isFocused()) {
    OverlayController.activateOverlay();
  }
}

function hoverInteractive() {
  if (!attached) return;
  if (!interactive) {
    interactive = true;
    setHostIgnoreMouse(false);
  }
}

function releaseInteractive() {
  if (!attached) return;
  if (![...surfaces].some((surface) => surface.isVisible() && surface.interactive)) {
    interactive = false;
  }
}

function setFocusRestore(handler) {
  focusRestore = typeof handler === 'function' ? handler : null;
}

function setSuppressFocusRestore(value) {
  suppressFocusRestore = Boolean(value);
}

function focusHostForText() {
  if (!host || host.isDestroyed()) return;
  host.setFocusable(true);
  host.show();
  host.moveTop();
  OverlayController.activateOverlay();
  interactive = true;
  setHostIgnoreMouse(false);
  try {
    const hwnd = host.getNativeWindowHandle().readBigUInt64LE(0).toString();
    focusOverlay(hwnd);
  } catch {
    /* native focus is best effort */
  }
  host.webContents.focus();
}

function restoreHostFocusability() {
  if (!host || host.isDestroyed() || !host.isFocusable()) return;
  // Never clear focusability while Sarn is still the foreground window. Windows
  // can otherwise leave the session with no valid keyboard focus, which needs a
  // reboot. Hand foreground back to the game first, then make the host passive.
  if (attached) OverlayController.focusTarget();
  setTimeout(() => {
    try {
      if (host && !host.isDestroyed() && !host.isFocused()) host.setFocusable(false);
    } catch {
      /* window is shutting down */
    }
  }, 250).unref?.();
}

function releaseHostFocus() {
  if (!host || host.isDestroyed()) return;
  interactive = false;
  setHostIgnoreMouse(true);
  restoreHostFocusability();
}

function setPassive({ focusGame = false } = {}) {
  if (!attached) return;
  interactive = false;
  setHostIgnoreMouse(true);
  restoreHostFocusability();
  if (focusGame) OverlayController.focusTarget();
}

function releaseToGame() {
  if (!attached) return;
  interactive = false;
  setHostIgnoreMouse(true);
  // This is Awakened's assertGameActive(). Calling Sarn's separate Win32 focus
  // helper here causes the overlay library to treat the host blur as a hide.
  OverlayController.focusTarget();
  restoreHostFocusability();
}

function reactivate() {
  if (!attached) return;
  activateInteractive(true);
}

function hideHost() {
  if (host && !host.isDestroyed()) host.hide();
}

function showHost() {
  if (!host || host.isDestroyed()) return;
  host.showInactive();
  host.setSkipTaskbar(true);
  setHostIgnoreMouse(true);
  hostIgnoringMouse = true;
  repaintHost(20);
  repaintHost(180);
}

function surfaceAtPoint(x, y, includeIcon = false) {
  let found = null;
  for (const surface of surfaces) {
    if (!surface.isVisible()) continue;
    if (!includeIcon && surface.name === 'icon') continue;
    const bounds = surface.getBounds();
    if (
      x >= bounds.x &&
      x <= bounds.x + bounds.width &&
      y >= bounds.y &&
      y <= bounds.y + bounds.height
    ) {
      found = surface;
    }
  }
  return found;
}

function hostWebContentsProxy() {
  const wc = new EventEmitter();
  wc.send = (channel, ...args) => sendAll(channel, ...args);
  wc.once = wc.once.bind(wc);
  wc.on = wc.on.bind(wc);
  wc.removeListener = wc.removeListener.bind(wc);
  wc.executeJavaScript = async () => null;
  wc.capturePage = async () => null;
  wc.invalidate = () => {};
  wc.setWindowOpenHandler = () => {};
  wc.on('will-navigate', () => {});
  wc.focus = () => host?.focus();
  wc.isDestroyed = () => !host || host.isDestroyed();
  wc.on('render-process-gone', () => {});
  // Emit load/ready hooks after the one host page (and its iframes) is ready.
  hostReady.then(() => {
    setTimeout(() => {
      wc.emit('did-finish-load');
      wc.emit('ready-to-show');
    }, 250);
  });
  return wc;
}

class DomSurface extends EventEmitter {
  constructor({ html, bounds, name, interactive: isInteractiveSurface = true, passive = false }) {
    super();
    this.name = name;
    this.html = html;
    this.passive = passive;
    this.interactive = isInteractiveSurface;
    this.visible = false;
    this.closed = false;
    this.z = ++zCounter;
    this.screenBounds = clampToTarget(bounds);
    this.webContents = hostWebContentsProxy();
  }

  send() {
    if (!host || host.isDestroyed() || !this.visible) return;
    const bounds = toLocal(this.screenBounds);
    try {
      host.webContents.send('sarn:overlay:surface', {
        name: this.name,
        visible: true,
        z: this.z,
        bounds
      });
    } catch {
      /* host gone */
    }
  }

  syncBounds() {
    if (!this.closed) this.send();
  }

  getBounds() {
    return { ...this.screenBounds };
  }

  getPosition() {
    return [this.screenBounds.x, this.screenBounds.y];
  }

  getSize() {
    return [this.screenBounds.width, this.screenBounds.height];
  }

  setPosition(x, y) {
    const next = clampToTarget({ ...this.screenBounds, x, y });
    this.screenBounds.x = next.x;
    this.screenBounds.y = next.y;
    this.send();
    this.emit('move');
  }

  setSize(width, height) {
    const next = clampToTarget({ ...this.screenBounds, width, height });
    this.screenBounds.width = next.width;
    this.screenBounds.height = next.height;
    this.send();
    this.emit('resized');
  }

  setBounds(bounds) {
    this.screenBounds = clampToTarget({ ...this.screenBounds, ...bounds });
    this.send();
    this.emit('move');
    this.emit('resized');
  }

  isVisible() {
    return this.visible;
  }

  show() {
    this.visible = true;
    this.z = ++zCounter;
    this.send();
    // The host page can still be wiring its listener when the first surface is
    // shown. Replaying visibility is idempotent and prevents a populated iframe
    // from staying display:none.
    setTimeout(() => {
      if (this.visible && !this.closed) this.send();
    }, 120).unref?.();
    if (this.passive) {
      if (!interactive) host?.setIgnoreMouseEvents(true);
    } else if (this.interactive) {
      activateInteractive();
    }
    this.emit('show');
  }

  showInactive() {
    this.visible = true;
    this.z = ++zCounter;
    this.send();
    setTimeout(() => {
      if (this.visible && !this.closed) this.send();
    }, 120).unref?.();
    // Showing a widget must not take foreground: PoE drops to its background
    // FPS mode as soon as the overlay becomes the active window. Activation
    // happens on an actual mousedown.
    if (this.passive && !interactive) host?.setIgnoreMouseEvents(true);
    this.emit('show');
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    if (host && !host.isDestroyed()) {
      try {
        host.webContents.send('sarn:overlay:surface', { name: this.name, visible: false });
      } catch {
        /* host gone */
      }
    }
    releaseInteractive();
    this.emit('hide');
  }

  focus() {
    activateInteractive();
  }

  blur() {
    host?.blur();
  }

  isFocused() {
    return Boolean(host && host.isFocused());
  }

  isDestroyed() {
    return this.closed;
  }

  isMinimized() {
    return false;
  }

  restore() {}

  isAlwaysOnTop() {
    return true;
  }

  setAlwaysOnTop() {}

  moveTop() {}

  setIgnoreMouseEvents(ignore) {
    if (ignore) setHostIgnoreMouse(true);
    else if (this.interactive) activateInteractive();
  }

  setFocusable() {}

  setShape() {}

  destroy() {
    this.closed = true;
    this.hide();
    surfaces.delete(this);
    this.emit('closed');
  }

  close() {
    this.hide();
  }
}

function createSurface(options) {
  const surface = new DomSurface(options);
  surfaces.add(surface);
  return surface;
}

module.exports = {
  createHost,
  attachToTitle,
  focusHostForText,
  releaseHostFocus,
  isDomDragging,
  findTargetTitle,
  isAttached,
  isInteractive,
  isOverlayFocused,
  setPassive,
  releaseToGame,
  reactivate,
  hideHost,
  showHost,
  setFocusRestore,
  setSuppressFocusRestore,
  createSurface,
  surfaceAtPoint,
  targetBounds
};



