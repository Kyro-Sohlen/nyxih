'use strict';

/**
 * Attached DOM overlay host.
 *
 * Awakened-style model: exactly one transparent BrowserWindow is attached to the
 * game. Every Nyxih screen is a same-document iframe inside that one window, not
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
const clickthrough = require('./clickthrough');

let host = null;
let hostReady = null;
let hostPageReady = false;
let attachedTitle = null;
let attached = false;
let interactive = false;
let hostIgnoringMouse = true;
let keyboardActive = false;
let gameOwnerHwnd = '';
let mousePassthrough = false;
let shapeSuppressed = false;
let focusRestore = null;
let suppressFocusRestore = false;
let eventsWired = false;
const surfaces = new Set();
let activationClickArmed = false;
let domMouseCount = 0;

function armActivationClick() {
  activationClickArmed = true;
}

function consumeActivationClick() {
  if (!activationClickArmed) return false;
  activationClickArmed = false;
  return true;
}
let zCounter = 10;
let domDragging = false;
let textFocusActive = false;
let dragShapeTimer = null;
let captureGuard = false;

function hostHwndString() {
  if (!host || host.isDestroyed()) return '';
  try {
    return host.getNativeWindowHandle().readBigUInt64LE(0).toString();
  } catch {
    return '';
  }
}

function applyNativeIgnore(ignore) {
  const hwnd = hostHwndString();
  if (hwnd) clickthrough.setIgnore(hwnd, ignore).catch(() => {});
}

function applyNativeToolWindow() {
  const hwnd = hostHwndString();
  if (hwnd) clickthrough.setToolWindow(hwnd).catch(() => {});
}

function applyGameOwner() {
  if (!host || host.isDestroyed() || !gameOwnerHwnd) return;
  const hwnd = hostHwndString();
  if (!hwnd) return;
  try {
    // Normal window layer, owned by the game: above the game, below other apps.
    host.setAlwaysOnTop(false);
  } catch {
    /* host closing */
  }
  clickthrough.setOwner(hwnd, gameOwnerHwnd).catch(() => {});
}

function setGameOwner(hwnd) {
  const value = String(hwnd || '');
  if (!value || value === gameOwnerHwnd) return;
  gameOwnerHwnd = value;
  applyGameOwner();
}

function reassertGameOwner() {
  applyGameOwner();
}

/**
 * Native window shape = only visible Nyxih surfaces are part of the window.
 * This is the hard guarantee that the game keeps every pixel outside a panel,
 * independent of WS_EX_TRANSPARENT quirks after focus transitions.
 */
function applyHostShape() {
  if (!host || host.isDestroyed()) return;
  // Rewriting the native window region on every drag frame is expensive and
  // makes dragging visibly lag. Keep the previous region until the gesture ends.
  if (shapeSuppressed) return;
  // Do not change the shape during a drag/resize. Changing the native window
  // region mid-gesture drops Chromium's mouse capture; the panel then follows
  // the pointer for one frame and stops. Normal mouse capture already keeps
  // delivering move events while the pointer leaves the shaped area.
  const visible = [...surfaces].filter((surface) => surface.visible && !surface.closed);
  if (!visible.length) {
    try {
      host.hide();
    } catch {
      /* host closing */
    }
    return;
  }
  const rects = visible.map((surface) => {
    const bounds = toLocal(surface.screenBounds);
    return {
      x: Math.max(0, Math.round(bounds.x)),
      y: Math.max(0, Math.round(bounds.y)),
      width: Math.max(1, Math.round(bounds.width)),
      height: Math.max(1, Math.round(bounds.height))
    };
  });
  try {
    host.setShape(rects);
    // The shape is the hit-test boundary. Keep the host interactive inside it;
    // do not toggle click-through per hover/focus transition.
    hostIgnoringMouse = false;
    if (mousePassthrough) {
      host.setIgnoreMouseEvents(true);
      applyNativeIgnore(true);
    } else {
      host.setIgnoreMouseEvents(false);
      applyNativeIgnore(false);
    }
    if (!host.isVisible()) host.showInactive();
  } catch {
    /* shape is a safety net; transparent hit-test remains the fallback */
  }
}

function setShapeSuppressed(value) {
  const next = Boolean(value);
  if (shapeSuppressed === next) return;
  shapeSuppressed = next;
  if (!shapeSuppressed) applyHostShape();
}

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
  if (bounds && bounds.width > 0 && bounds.height > 0) {
    // electron-overlay-window exposes this as physical pixels on Windows.
    // Convert to DIP so DOM surface coordinates and Electron's cursor point
    // share one coordinate space (critical on scaled/secondary monitors).
    try {
      if (host && !host.isDestroyed()) return screen.screenToDipRect(host, bounds);
    } catch {
      /* fall through to raw bounds */
    }
    return bounds;
  }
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
      skipTaskbar: true,
      // Dialogs need a real interactive state (like Awakened/PoE Overlay) or
      // Windows keeps routing clicks through the game's mouse capture.
      focusable: true,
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
    // electron-overlay-window hides the host on game blur. During Windows
    // screenshot mode that is exactly a visible reload; suppress only that hide.
    const nativeHide = host.hide.bind(host);
    host.hide = () => {
      if (captureGuard) return;
      nativeHide();
    };
    disableWindowAnimations(host.getNativeWindowHandle());
    host.on('closed', () => {
      host = null;
      attached = false;
      hostPageReady = false;
      mousePassthrough = false;
    });
    host.webContents.on('did-finish-load', () => resolve(host));
    host.loadFile(path.join(__dirname, '..', 'renderer', 'overlay-host.html'));
  });
  return hostReady;
}

ipcMain.on('nyxih:overlay:host-ready', () => {
  hostPageReady = true;
  host.setSkipTaskbar(true);
  flushSurfaces();
  // The first iframe/parent script can still be settling when the host-ready
  // IPC lands. Replaying surface state is idempotent.
  setTimeout(flushSurfaces, 350);
});

ipcMain.handle('nyxih:overlay:debug', () => ({
  target: OverlayController.targetBounds,
  host: host && !host.isDestroyed() ? host.getBounds() : null,
  visible: Boolean(host && !host.isDestroyed() && host.isVisible()),
  focused: Boolean(host && !host.isDestroyed() && host.isFocused()),
  attached
}));

ipcMain.on('nyxih:overlay:surface-bounds', (_event, payload) => {
  if (!payload || !payload.name || !payload.bounds) return;
  const target = [...surfaces].find((surface) => surface.name === payload.name);
  if (!target) return;
  target.setBounds(payload.bounds);
});

ipcMain.on('nyxih:overlay:dragging', (_event, active) => {
  domDragging = Boolean(active);
  if (dragShapeTimer) clearTimeout(dragShapeTimer);
  dragShapeTimer = null;
  if (domDragging) {
    // Safety: a missed mouse-up must not leave the full-screen shape active.
    dragShapeTimer = setTimeout(() => {
      domDragging = false;
      dragShapeTimer = null;
      applyHostShape();
    }, 10_000);
    dragShapeTimer.unref?.();
  }
  applyHostShape();
});

ipcMain.on('nyxih:overlay:text-focus', () => {
  textFocusActive = true;
  focusHostForText();
});
ipcMain.on('nyxih:overlay:text-blur', () => releaseHostFocus());
ipcMain.on('nyxih:overlay:hover', () => hoverInteractive(true));
ipcMain.on('nyxih:overlay:dom-mouse', () => {
  domMouseCount += 1;
});

function isDomDragging() {
  return domDragging;
}

function endDomDrag() {
  if (!domDragging) return;
  domDragging = false;
  if (dragShapeTimer) clearTimeout(dragShapeTimer);
  dragShapeTimer = null;
  applyHostShape();
}

function syncHostBounds() {
  if (!host || host.isDestroyed()) return;
  const physical = OverlayController.targetBounds;
  if (!physical || physical.width <= 0 || physical.height <= 0) return;
  try {
    // Match the overlay library: convert player-rect physical pixels to DIP, and
    // do it a second time because focus can move the host to a different DPI.
    let dip = screen.screenToDipRect(host, physical);
    host.setBounds({
      x: Math.round(dip.x),
      y: Math.round(dip.y),
      width: Math.round(dip.width),
      height: Math.round(dip.height)
    });
    dip = screen.screenToDipRect(host, physical);
    host.setBounds({
      x: Math.round(dip.x),
      y: Math.round(dip.y),
      width: Math.round(dip.width),
      height: Math.round(dip.height)
    });
  } catch {
    /* host closing */
  }
  applyHostShape();
}

function wireEvents() {
  if (eventsWired) return;
  eventsWired = true;
  OverlayController.events.on('attach', () => {
    if (!host) return;
    interactive = false;
    syncHostBounds();
    host.setSkipTaskbar(true);
    host.setIgnoreMouseEvents(true);
    host.showInactive();
    flushSurfaces();
    applyGameOwner();
    setTimeout(applyGameOwner, 120);
  });
  OverlayController.events.on('focus', () => {
    interactive = false;
    setHostIgnoreMouse(true);
    // The library re-applies topmost when the game gains focus. Return the host
    // to normal owned z-order so other apps can cover it again.
    applyGameOwner();
    setTimeout(applyGameOwner, 120);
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
    // electron-overlay-window hides the whole overlay window on the game's blur
    // event. That makes every Nyxih surface disappear/reappear whenever the user
    // clicks another monitor or app. Keep the library's focus bookkeeping but
    // drop its hide handler: Nyxih surfaces stay pinned until their own X.
    OverlayController.events.removeAllListeners('blur');
    OverlayController.events.on('blur', () => {
      OverlayController.targetHasFocus = false;
    });
    // The library hides the whole host when focus leaves. Nyxih windows must stay
    // open until an outside click, so replace that handler with a passive state.
    host.removeAllListeners('blur');
    host.on('blur', () => {
      interactive = false;
      setHostIgnoreMouse(true);
      // Text focus state must not survive the host losing foreground, otherwise
      // the "outside click" fallback can mistake an Alt-Tab to Explorer for a
      // swallowed game click and steal focus back to the game.
      setTimeout(() => {
        if (host && !host.isDestroyed() && !host.isFocused()) {
          keyboardActive = false;
        }
      }, 80);
    });
    attachedTitle = title;
    attached = true;
    host.setSkipTaskbar(true);
    applyGameOwner();
    return true;
  } catch (error) {
    console.error('[nyxih] overlay attach failed:', error.message);
    return false;
  }
}

function isAttached() {
  return attached;
}

function isInteractive() {
  return interactive;
}

function isKeyboardActive() {
  return keyboardActive;
}

function isTextFocusActive() {
  return textFocusActive;
}

function debugState() {
  return {
    attached,
    surfaces: [...surfaces]
      .filter((surface) => !surface.closed)
      .map((surface) => ({
        name: surface.name,
        visible: surface.visible,
        bounds: surface.getBounds()
      })),
    interactive,
    hostIgnoringMouse,
    keyboardActive,
    hostFocusable: Boolean(host && !host.isDestroyed() && host.isFocusable()),
    hostFocused: Boolean(host && !host.isDestroyed() && host.isFocused()),
    hostVisible: Boolean(host && !host.isDestroyed() && host.isVisible())
  };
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
  if (mousePassthrough) {
    host.setIgnoreMouseEvents(true);
    applyNativeIgnore(true);
    return;
  }
  // Shape is the authority: inside a visible panel rectangle the host always
  // accepts the mouse; outside the shape the OS routes to the game.
  hostIgnoringMouse = false;
  try {
    host.setIgnoreMouseEvents(false);
  } catch {
    /* host closing */
  }
  applyNativeIgnore(false);
}

/**
 * True OS-level mouse passthrough, used only for a panel's click-through body.
 * Normal mode keeps the shaped host interactive; this override lets the game
 * receive clicks under the panel. The cursor poll restores it when the pointer
 * leaves the click-through region.
 */
function setMousePassthrough(value) {
  if (!host || host.isDestroyed()) return;
  mousePassthrough = Boolean(value);
  try {
    // forward:false is important: forward:true keeps mouse messages flowing to
    // Chromium and can swallow the click instead of sending it to the game.
    host.setIgnoreMouseEvents(Boolean(value));
    applyNativeIgnore(Boolean(value));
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
  // Do not activate the overlay here. Mouse interactivity works while the host
  // stays inactive; calling activateOverlay() steals foreground from PoE.
  // Keyboard focus is requested separately via focusHostForText().
}

function hoverInteractive(force = false) {
  if (!attached || !host || host.isDestroyed()) return;
  // Called from every forwarded mousemove. Once the host is interactive there
  // is nothing to re-apply; doing native style/owner writes here queued hundreds
  // of PowerShell commands per second and made clicks race with hit-test changes.
  if (!force && interactive && host.isVisible() && !mousePassthrough) return;
  // The library can hide the host on a focus transition. Showing it while the
  // cursor is over a real surface makes the first hover restore the UI instead
  // of leaving invisible-but-present surfaces behind.
  if (!host.isVisible()) host.showInactive();
  interactive = true;
  setHostIgnoreMouse(false, force);
}

/**
 * Explicitly make the overlay interactive and foreground for a dialog. This is
 * the proven Awakened/PoE Overlay model: while a dialog is open the game is in
 * the background and normal DOM mouse events work; closing the dialog returns
 * foreground to the game.
 */
function activateHost() {
  if (!attached || !host || host.isDestroyed()) return;
  try {
    host.setFocusable(true);
    host.setSkipTaskbar(true);
    host.show();
    OverlayController.activateOverlay();
    const hwnd = hostHwndString();
    // BrowserWindow.focus() from a background process is rejected by the
    // Windows foreground lock; use the AttachThreadInput helper as well.
    if (hwnd) focusOverlay(hwnd).catch(() => {});
  } catch {
    /* target/game closing */
  }
  interactive = true;
  setHostIgnoreMouse(false, true);
  try {
    host.webContents.focus();
  } catch {
    /* host closing */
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
  keyboardActive = true;
  host.setFocusable(true);
  host.setSkipTaskbar(true);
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
  // Returning foreground to the game is enough. Do NOT clear the focusable
  // window style here: toggling WS_EX_NOACTIVATE immediately after Nyxih was
  // foreground is what wedged mouse input and required a reboot. Keeping the
  // host focusable while the game is foreground does not cost idle FPS.
  if (attached) OverlayController.focusTarget();
}

function releaseHostFocus() {
  if (!host || host.isDestroyed()) return;
  const hostHadFocus = host.isFocused();
  const wasKeyboard = keyboardActive;
  textFocusActive = false;
  keyboardActive = false;
  interactive = false;
  setHostIgnoreMouse(true);
  // A text field made the host focusable and took foreground. When that field
  // blurs, give foreground back to the game — but only if Nyxih still owns it.
  // If the user clicked another app, hostHadFocus is false and we leave it alone.
  if (wasKeyboard && hostHadFocus && attached) {
    try {
      OverlayController.focusTarget();
    } catch {
      /* target closing */
    }
  }
}

function setPassive({ focusGame = false } = {}) {
  if (!attached) return;
  textFocusActive = false;
  const hostHadFocus = host && !host.isDestroyed() && host.isFocused();
  keyboardActive = false;
  interactive = false;
  activationClickArmed = true;
  // An outside click must also cancel a guide click-through override; otherwise
  // the next click can still fall through the host.
  mousePassthrough = false;
  setHostIgnoreMouse(false);
  if (focusGame || hostHadFocus) OverlayController.focusTarget();
}

function releaseToGame() {
  if (!attached) return;
  keyboardActive = false;
  interactive = false;
  setHostIgnoreMouse(false);
  // This is Awakened's assertGameActive(). Calling Nyxih's separate Win32 focus
  // helper here causes the overlay library to treat the host blur as a hide.
  OverlayController.focusTarget();
  restoreHostFocusability();
}

/**
 * A click that landed while the host was click-through belongs to the game, not
 * the DOM. Once a global-hook click proves it was inside Nyxih, replay that click
 * into the host so the first press actually hits the panel button/field.
 */
function replayClickAtScreen(screenX, screenY) {
  if (!host || host.isDestroyed()) return false;
  try {
    const bounds = host.getContentBounds();
    const x = Math.round(screenX - bounds.x);
    const y = Math.round(screenY - bounds.y);
    if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) return false;
    host.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    host.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    return true;
  } catch {
    return false;
  }
}

function reactivate() {
  if (!attached) return;
  activateInteractive(true);
}

function hideHost() {
  if (host && !host.isDestroyed()) host.hide();
}

function setCaptureMode(active) {
  if (!host || host.isDestroyed()) return;
  captureGuard = Boolean(active);
}

function showHost() {
  if (!host || host.isDestroyed()) return;
  host.showInactive();
  // Shape after showing: applying it while hidden and then showing again could
  // restore the full-screen window for a frame.
  applyHostShape();
  host.setSkipTaskbar(true);
  applyNativeToolWindow();
  applyGameOwner();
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

function isLeftButtonDown() {
  if (typeof clickthrough.leftButtonDown !== 'function') return Promise.resolve(false);
  return clickthrough.leftButtonDown();
}

function surfaceByName(name) {
  return [...surfaces].find((surface) => surface.name === name) || null;
}

function setSurfaceScreenBounds(name, bounds) {
  const surface = surfaceByName(name);
  if (!surface || surface.closed) return null;
  surface.setBounds(bounds);
  return surface.getBounds();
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
      host.webContents.send('nyxih:overlay:surface', {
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
    applyHostShape();
    this.emit('move');
  }

  setSize(width, height) {
    const next = clampToTarget({ ...this.screenBounds, width, height });
    this.screenBounds.width = next.width;
    this.screenBounds.height = next.height;
    this.send();
    applyHostShape();
    this.emit('resized');
  }

  setBounds(bounds) {
    this.screenBounds = clampToTarget({ ...this.screenBounds, ...bounds });
    this.send();
    applyHostShape();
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
    applyHostShape();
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
    applyHostShape();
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
        host.webContents.send('nyxih:overlay:surface', { name: this.name, visible: false });
      } catch {
        /* host gone */
      }
    }
    applyHostShape();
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
  endDomDrag,
  findTargetTitle,
  isAttached,
  isInteractive,
  isKeyboardActive,
  isTextFocusActive,
  debugState,
  isOverlayFocused,
  setPassive,
  setMousePassthrough,
  releaseToGame,
  replayClickAtScreen,
  reactivate,
  hoverInteractive,
  activateHost,
  hideHost,
  showHost,
  setGameOwner,
  reassertGameOwner,
  setShapeSuppressed,
  setCaptureMode,
  stopNativeHitTest: () => clickthrough.stop(),
  setFocusRestore,
  setSuppressFocusRestore,
  armActivationClick,
  consumeActivationClick,
  domMouseCount: () => domMouseCount,
  isLeftButtonDown,
  createSurface,
  surfaceAtPoint,
  surfaceByName,
  setSurfaceScreenBounds,
  targetBounds
};
