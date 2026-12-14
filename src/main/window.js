'use strict';

/**
 * Window factories.
 *
 * Three separate windows, on purpose:
 *   icon      always visible, 56×56, never takes focus from the game
 *   companion the 420×780 panel, hidden until asked for, remembers where it was
 *   price     appears at the cursor on the price-check hotkey, closes on blur/Esc
 *
 * Mouse behaviour (click-through) belongs to main.js; this module only builds
 * and positions windows.
 */

const { BrowserWindow, screen } = require('electron');
const path = require('node:path');
const { disableWindowAnimations } = require('./dwm');
const overlay = require('./overlay');

let overlayEnabled = false;
let overlayAttached = false;

/**
 * Every stable-UI panel is a normal native window. Mark them so the main
 * process can keep the whole set game-owned (above the game, below other apps)
 * instead of globally topmost.
 */
function nativeWindow(options) {
  // Game ownership, not WS_EX_TOPMOST, keeps native panels above the game.
  const win = new BrowserWindow({ ...options, alwaysOnTop: false });
  win.__sarnGameWindow = true;
  return win;
}

function initOverlay(preloadPath) {
  // Stable UI path: one normal frameless window per panel, directly hit-tested
  // by Windows (same model as PoE Overlay II's declared ingame-* windows). The
  // single full-screen DOM host is retained only as an explicit experiment.
  if (process.argv.includes('--smoke') || process.argv.includes('--no-overlay')) return false;
  if (!process.argv.includes('--one-dom')) return false;
  overlayEnabled = true;
  overlay.createHost(preloadPath);
  return true;
}

function attachOverlay(title) {
  if (!overlayEnabled || overlayAttached || !title) return false;
  overlayAttached = overlay.attachToTitle(title);
  return overlayAttached;
}

function findOverlayTitle(game) {
  return overlay.findTargetTitle(game);
}

function surface(html, preloadPath, bounds, name, interactive = true) {
  return overlay.createSurface({ html, preloadPath, bounds, name, interactive });
}

const COMPANION = { width: 420, height: 780, minWidth: 360, minHeight: 460 };
const ICON_SIZE = 56;
const GUIDE_TOGGLE_SIZE = 26;
// First-run mini layout: guide sits bottom-left above the PoE chat, lens above it.
const MINI_DEFAULT = { guideHeight: 310, chatReserve: 200, gap: 12, x: 12 };
const PRICE = { width: 520, height: 840, minWidth: 380, minHeight: 560 };
const REGEX_PALETTE = { width: 300, height: 390, minWidth: 210, minHeight: 150 };
const COMPARE = { width: 940, height: 760, minWidth: 760, minHeight: 560 };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function webPreferences(preloadPath) {
  return {
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    spellcheck: false,
    backgroundThrottling: false
  };
}

/**
 * Keep a window on the display it belongs to. With no stored position, use the
 * primary display's work area.
 */
function placeOnDisplay({ x, y, width, height, fallback }) {
  const cursorDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    const { workArea } = cursorDisplay;
    return {
      x: Math.round(workArea.x + (fallback ? fallback(workArea).x : 24)),
      y: Math.round(workArea.y + (fallback ? fallback(workArea).y : 48))
    };
  }

  const savedDisplay = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) });
  if (savedDisplay.id !== cursorDisplay.id) {
    // Old coordinates from another monitor must not throw the panel across the
    // desktop. Treat them as a hint only; the Sarn window follows the game/cursor.
    const area = cursorDisplay.workArea;
    return {
      x: Math.round(area.x + (fallback ? fallback(area).x : (area.width - width) / 2)),
      y: Math.round(area.y + (fallback ? fallback(area).y : (area.height - height) / 2))
    };
  }
  const { workArea } = cursorDisplay;
  return {
    x: clamp(Math.round(x), workArea.x, workArea.x + workArea.width - width),
    y: clamp(Math.round(y), workArea.y, workArea.y + workArea.height - height)
  };
}

function rememberPosition(win, onChange, delay = 600) {
  let timer = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (win.isDestroyed()) return;
      const bounds = win.getBounds();
      onChange({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height });
    }, delay);
  };
  // 'moved' is only emitted on macOS; Windows reports continuous 'move' events, so
  // the position was never persisted there. Debounce both.
  win.on('move', schedule);
  win.on('moved', schedule);
  win.on('resized', schedule);
}

/* ---------------- companion ---------------- */

function createCompanionWindow({ preloadPath, settings, onBoundsChange }) {
  const stored = settings.window || {};
  const width = clamp(Math.round(stored.width || COMPANION.width), COMPANION.minWidth, 1600);
  const height = clamp(Math.round(stored.height || COMPANION.height), COMPANION.minHeight, 1600);
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    // Bottom-left corner: never sits under the S lens.
    fallback: (area) => ({
      x: area.x + 24,
      y: area.y + area.height - height - 24
    })
  });
  if (overlayEnabled) {
    const win = surface('index.html', preloadPath, { ...position, width, height }, 'companion');
    rememberPosition(win, onBoundsChange);
    return win;
  }

  const win = nativeWindow({
    ...position,
    width,
    height,
    minWidth: COMPANION.minWidth,
    minHeight: COMPANION.minHeight,
    frame: false,
    // An opaque window cannot flash while being shown. The panel itself has a
    // solid glass background; only the rounded outer corners lose transparency.
    transparent: false,
    backgroundColor: '#0b0e13',
    hasShadow: false,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    show: false,
    title: 'Sarn — Companion',
    webPreferences: webPreferences(preloadPath)
  });
  disableWindowAnimations(win.getNativeWindowHandle());

  // 'screen-saver' level keeps the panel above a borderless-fullscreen game; the
  // default 'floating' level loses that fight as soon as focus changes.
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  rememberPosition(win, onBoundsChange);

  return win;
}

/* ---------------- icon ---------------- */

/**
 * A true circular window region. On some Windows/driver combinations a transparent
 * frameless window paints its corners as an opaque rounded square, so the lens gets a
 * real shape instead of relying on alpha: the rectangle cannot appear if the window
 * does not have one.
 */
function lensShape(size) {
  const rects = [];
  const radius = (size - 10) / 2 + 1;
  const center = size / 2;
  for (let y = 0; y < size; y += 1) {
    const dy = y + 0.5 - center;
    const half = Math.sqrt(Math.max(0, radius * radius - dy * dy));
    if (half < 0.5) continue;
    const x = Math.max(0, Math.floor(center - half));
    const width = Math.min(size, Math.ceil(center + half)) - x;
    if (width > 0) rects.push({ x, y, width, height: 1 });
  }
  return rects;
}

function createIconWindow({ preloadPath, settings, onBoundsChange, autoShow = true }) {
  const stored = settings.icon || {};
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width: ICON_SIZE,
    height: ICON_SIZE,
    // Default lens position: bottom-right, above the in-game clock.
    fallback: (area) => ({
      x: area.x + area.width - ICON_SIZE - 72,
      y: area.y + area.height - ICON_SIZE - 172
    })
  });
  if (overlayEnabled) {
    const win = surface('icon.html', preloadPath, { ...position, width: ICON_SIZE, height: ICON_SIZE }, 'icon', false);
    rememberPosition(win, (bounds) => onBoundsChange({ x: bounds.x, y: bounds.y }));
    return win;
  }

  const win = nativeWindow({
    ...position,
    width: ICON_SIZE,
    height: ICON_SIZE,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    roundedCorners: false,
    hasShadow: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    // WS_EX_NOACTIVATE: clicking the lens must not pull focus away from the game.
    focusable: false,
    show: false,
    title: 'Sarn',
    webPreferences: webPreferences(preloadPath)
  });
  disableWindowAnimations(win.getNativeWindowHandle());

  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'icon.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  rememberPosition(win, (bounds) => onBoundsChange({ x: bounds.x, y: bounds.y }));

  const applyLensShape = () => {
    if (win.isDestroyed()) return;
    try {
      win.setShape(lensShape(ICON_SIZE));
    } catch {
      /* transparent corners already make it circular */
    }
  };

  // The lens appears by itself only when it should (a game is running, or smoke).
  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    applyLensShape();
    if (autoShow) win.showInactive();
  });
  setTimeout(() => {
    if (autoShow && !win.isDestroyed() && !win.isVisible()) win.showInactive();
  }, 1500).unref?.();

  return win;
}

function createGuideToggleWindow({ preloadPath, bounds }) {
  if (overlayEnabled) {
    return surface(
      'guide-toggle.html',
      preloadPath,
      { x: bounds.x, y: bounds.y, width: GUIDE_TOGGLE_SIZE, height: GUIDE_TOGGLE_SIZE },
      'guide-toggle',
      false
    );
  }
  const win = nativeWindow({
    x: bounds.x,
    y: bounds.y,
    width: GUIDE_TOGGLE_SIZE,
    height: GUIDE_TOGGLE_SIZE,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    focusable: false,
    show: false,
    title: 'Sarn Guide Toggle',
    webPreferences: webPreferences(preloadPath)
  });
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'guide-toggle.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  return win;
}

/* ---------------- price popup ---------------- */

const TASKS = { width: 376, height: 240 };

/**
 * The pinned task panel: a small, always-on-top window that survives click-away and
 * shows the current area's checklist. Position is remembered like the lens.
 */
function roundedRectShape(width, height, radius) {
  const rects = [];
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const r = Math.max(0, Math.min(radius, Math.floor(Math.min(w, h) / 2)));
  for (let y = 0; y < h; y += 1) {
    let inset = 0;
    if (y < r) {
      const dy = r - y - 0.5;
      inset = r - Math.sqrt(Math.max(0, r * r - dy * dy));
    } else if (y >= h - r) {
      const dy = y - (h - r) + 0.5;
      inset = r - Math.sqrt(Math.max(0, r * r - dy * dy));
    }
    const x = Math.floor(inset);
    const rowWidth = w - x * 2;
    if (rowWidth > 0) rects.push({ x, y, width: rowWidth, height: 1 });
  }
  return rects;
}

function createTasksWindow({ preloadPath, settings, onBoundsChange, anchor }) {
  const stored = settings.tasks || {};
  const { width, height } = TASKS;
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    // Area guide default: left edge, upper-middle of the screen.
    fallback: (area) => ({
      x: area.x + 12,
      y: area.y + Math.round(area.height * 0.22)
    })
  });

  const panelPosition = position;
  if (overlayEnabled) {
    const win = surface('tasks.html', preloadPath, { ...panelPosition, width, height }, 'tasks');
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }

  const panel = nativeWindow({
    ...panelPosition,
    width,
    height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    roundedCorners: false,
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    focusable: true,
    show: false,
    title: 'Sarn — Tasks',
    webPreferences: webPreferences(preloadPath)
  });
  disableWindowAnimations(panel.getNativeWindowHandle());

  panel.setAlwaysOnTop(false);
  panel.loadFile(path.join(__dirname, '..', 'renderer', 'tasks.html'));
  panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  panel.webContents.on('will-navigate', (event) => event.preventDefault());
  panel.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});

  if (onBoundsChange) {
    const remember = () => {
      const [x, y] = panel.getPosition();
      onBoundsChange({ x, y });
    };
    panel.on('move', remember);
    panel.on('moved', remember);
  }

  return panel;
}

/* ---------------- Sarn Mini timer ---------------- */

const MINI_TIMER = { width: 238, height: 132 };

function createTimerWindow({ preloadPath, settings, onBoundsChange, anchor }) {
  const stored = settings.miniTimer || {};
  const { width, height } = MINI_TIMER;
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    fallback: (area) => {
      if (anchor) {
        return {
          x: Math.max(area.x + 8, Math.min(anchor.x + 68, area.x + area.width - width - 8)),
          y: Math.max(area.y + 8, Math.min(anchor.y + 68, area.y + area.height - height - 8))
        };
      }
      return { x: area.x + 24, y: area.y + 24 };
    }
  });
  if (overlayEnabled) {
    const win = surface('timer.html', preloadPath, { ...position, width, height }, 'timer');
    rememberPosition(win, onBoundsChange);
    return win;
  }
  const win = nativeWindow({
    ...position,
    width,
    height,
    frame: false,
    transparent: false,
    backgroundColor: '#0b0e13',
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    focusable: false,
    show: false,
    title: 'Sarn — Timer',
    webPreferences: webPreferences(preloadPath)
  });
  disableWindowAnimations(win.getNativeWindowHandle());
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'timer.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  if (onBoundsChange) rememberPosition(win, onBoundsChange);
  return win;
}

/* ---------------- note editor ---------------- */

const NOTE = { width: 680, height: 620, minWidth: 420, minHeight: 320 };

function createNoteWindow({ preloadPath, settings = {}, onBoundsChange = null }) {
  const stored = settings.note || {};
  const width = clamp(Math.round(stored.width || NOTE.width), NOTE.minWidth, 1800);
  const height = clamp(Math.round(stored.height || NOTE.height), NOTE.minHeight, 1600);
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    fallback: (area) => ({ x: area.x + 80, y: area.y + 80 })
  });
  if (overlayEnabled) {
    const win = surface('note.html', preloadPath, { ...position, width, height }, 'note');
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }

  const win = nativeWindow({
    ...NOTE,
    ...position,
    width,
    height,
    frame: false,
    transparent: false,
    backgroundColor: '#0d0f14',
    resizable: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: false,
    show: false,
    title: 'Sarn — Note',
    webPreferences: webPreferences(preloadPath)
  });
  disableWindowAnimations(win.getNativeWindowHandle());

  win.loadFile(path.join(__dirname, '..', 'renderer', 'note.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  if (onBoundsChange) rememberPosition(win, onBoundsChange);
  return win;
}

function createPriceWindow({ preloadPath, settings = {}, onBoundsChange = null }) {
  const stored = settings.price || {};
  const width = clamp(Math.round(stored.width || PRICE.width), PRICE.minWidth, 1400);
  const height = clamp(Math.round(stored.height || PRICE.height), PRICE.minHeight, 1600);
  const position =
    Number.isFinite(stored.x) && Number.isFinite(stored.y)
      ? placeOnDisplay({
          x: stored.x,
          y: stored.y,
          width,
          height
        })
      : {};
  if (overlayEnabled) {
    const win = surface(
      'price.html',
      preloadPath,
      { x: 0, y: 0, ...position, width, height },
      'price'
    );
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }
  const win = nativeWindow({
    width,
    height,
    minWidth: PRICE.minWidth,
    minHeight: PRICE.minHeight,
    ...position,
    frame: false,
    transparent: false,
    backgroundColor: '#0b0e13',
    hasShadow: false,
    resizable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    show: false,
    title: 'Sarn — Price check',
    webPreferences: webPreferences(preloadPath)
  });
  disableWindowAnimations(win.getNativeWindowHandle());

  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'price.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  win.__priceUserSized = Number.isFinite(stored.width) && Number.isFinite(stored.height);
  if (onBoundsChange) {
    const remember = () => {
      const bounds = win.getBounds();
      const next = { x: bounds.x, y: bounds.y };
      if (win.__priceUserSized) {
        next.width = bounds.width;
        next.height = bounds.height;
      }
      onBoundsChange(next);
    };
    win.on('move', remember);
    win.on('moved', remember);
    win.on('will-resize', () => {
      win.__priceUserSized = true;
    });
    win.on('resize', remember);
    win.on('resized', remember);
  }

  return win;
}

function createRegexPaletteWindow({ preloadPath, settings = {}, onBoundsChange = null }) {
  const stored = settings.regexPalette || {};
  const width = clamp(Math.round(stored.width || REGEX_PALETTE.width), REGEX_PALETTE.minWidth, 1200);
  const height = clamp(Math.round(stored.height || REGEX_PALETTE.height), REGEX_PALETTE.minHeight, 1200);
  const position =
    Number.isFinite(stored.x) && Number.isFinite(stored.y)
      ? placeOnDisplay({
          x: stored.x,
          y: stored.y,
          width,
          height
        })
      : {};
  if (overlayEnabled) {
    const win = surface(
      'regex-palette.html',
      preloadPath,
      { x: 0, y: 0, ...position, width, height },
      'regex',
      true,
      true
    );
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }
  const win = nativeWindow({
    width,
    height,
    ...position,
    frame: false,
    transparent: false,
    backgroundColor: '#0b0e13',
    hasShadow: true,
    resizable: true,
    minWidth: REGEX_PALETTE.minWidth,
    minHeight: REGEX_PALETTE.minHeight,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    show: false,
    title: 'Sarn — Regex',
    webPreferences: webPreferences(preloadPath)
  });
  disableWindowAnimations(win.getNativeWindowHandle());

  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'regex-palette.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  if (onBoundsChange) rememberPosition(win, onBoundsChange);
  return win;
}

/**
 * Show a window as one direct visual step. No opacity animation: the content is
 * already loaded, so invalidate first and let Windows show the real frame.
 */
function revealWindow(win, { focus = false } = {}) {
  if (!win || win.isDestroyed()) return;
  if (!win.isVisible()) {
    if (focus) win.show();
    // One show transition. Toggling focusable around showInactive makes a
    // transparent window flash on Windows.
    else win.showInactive();
  } else if (focus) {
    win.focus();
  }
}

/** Put the popup beside the cursor, flipped if it would leave the screen. */
function positionNearCursor(win, margin = 24) {
  const point = screen.getCursorScreenPoint();
  const { workArea } = screen.getDisplayNearestPoint(point);
  const [winWidth, winHeight] = win.getSize();
  const width = Math.min(winWidth, Math.max(320, workArea.width - 16));
  const height = Math.min(winHeight, Math.max(320, workArea.height - 16));
  if (width !== winWidth || height !== winHeight) win.setSize(width, height);

  let x = point.x + margin;
  let y = point.y + margin;

  if (x + width > workArea.x + workArea.width) x = point.x - width - margin;
  if (y + height > workArea.y + workArea.height) y = workArea.y + workArea.height - height;

  const maxX = Math.max(workArea.x, workArea.x + workArea.width - width);
  const maxY = Math.max(workArea.y, workArea.y + workArea.height - height);
  x = clamp(x, workArea.x, maxX);
  y = clamp(y, workArea.y, maxY);

  win.setPosition(Math.round(x), Math.round(y));
}

/**
 * Size the popup to the display under the cursor: tall enough for the item, its
 * affixes and a screenful of listings, never taller than the screen allows.
 * Electron sizes are DIPs, so this is already DPI-independent; the only failure
 * mode is a work area smaller than our preferred minimums.
 */
function fitPriceWindow(win, compact = false) {
  if (win.__priceUserSized) return;
  const point = screen.getCursorScreenPoint();
  const { workArea } = screen.getDisplayNearestPoint(point);
  const available = Math.max(320, workArea.height - 72);
  // The manual fallback starts as a small card and grows with its content. A
  // normal price result still opens at the full working height.
  const minHeight = compact ? Math.min(240, available) : Math.min(PRICE.minHeight, available);
  const preferred = compact ? minHeight : PRICE.height;
  const height = Math.round(Math.max(minHeight, Math.min(preferred, available)));
  const width = Math.round(Math.min(PRICE.width, Math.max(320, workArea.width - 24)));
  const [currentWidth, currentHeight] = win.getSize();
  // Only resize when it actually changes: a setSize on every hotkey forces the
  // compositor to rebuild the window surface.
  if (currentWidth !== width || currentHeight !== height) win.setSize(width, height);
}

/* ---------------- native trade search ---------------- */
const SEARCH = { width: 1400, height: 900, minWidth: 1000, minHeight: 650 };

function createSearchWindow({ preloadPath, settings = {}, onBoundsChange = null }) {
  const stored = settings.searchWindow || {};
  const width = clamp(Math.round(stored.width || SEARCH.width), SEARCH.minWidth, 2600);
  const height = clamp(Math.round(stored.height || SEARCH.height), SEARCH.minHeight, 1700);
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    fallback: (area) => ({
      x: Math.round(area.x + (area.width - width) / 2),
      y: Math.round(area.y + (area.height - height) / 2)
    })
  });
  if (overlayEnabled) {
    const win = surface('search.html', preloadPath, { ...position, width, height }, 'search');
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }
  const win = nativeWindow({
    ...position,
    width,
    height,
    minWidth: SEARCH.minWidth,
    minHeight: SEARCH.minHeight,
    frame: false,
    fullscreenable: false,
    alwaysOnTop: false,
    backgroundColor: '#090b0e',
    show: false,
    skipTaskbar: true,
    resizable: true,
    title: 'Sarn — Trade Search',
    webPreferences: webPreferences(preloadPath)
  });
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'search.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  if (onBoundsChange) rememberPosition(win, onBoundsChange);
  return win;
}

/* ---------------- market windows ---------------- */

function createMarketWindow({ preloadPath, settings = {}, onBoundsChange = null }) {
  const stored = settings.marketWindow || {};
  const width = clamp(Math.round(stored.width || 1060), 800, 2200);
  const height = clamp(Math.round(stored.height || 760), 520, 1500);
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    fallback: (area) => ({
      x: Math.round(area.x + (area.width - width) / 2),
      y: Math.round(area.y + (area.height - height) / 2)
    })
  });
  if (overlayEnabled) {
    const win = surface('market.html', preloadPath, { ...position, width, height }, 'market');
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }
  const win = nativeWindow({
    ...position,
    width,
    height,
    frame: false,
    show: false,
    alwaysOnTop: false,
    skipTaskbar: true,
    fullscreenable: false,
    backgroundColor: '#0b0f14',
    title: 'Sarn — Market',
    webPreferences: webPreferences(preloadPath)
  });
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'market.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  if (onBoundsChange) rememberPosition(win, onBoundsChange);
  return win;
}

function createMarketFavoritesWindow({ preloadPath, settings = {}, onBoundsChange = null }) {  const stored = settings.marketFavorites || {};
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width: stored.width || 250,
    height: stored.height || 260,
    fallback: (area) => ({ x: area.x + area.width - 280, y: area.y + 80 })
  });
  if (overlayEnabled) {
    const win = surface(
      'market-favorites.html',
      preloadPath,
      { ...position, width: stored.width || 250, height: stored.height || 260 },
      'market-favorites'
    );
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }
  const width = clamp(Math.round(stored.width || 250), 200, 500);
  const height = clamp(Math.round(stored.height || 260), 180, 700);
  const win = nativeWindow({
    ...position,
    width,
    height,
    frame: false,
    show: false,
    alwaysOnTop: false,
    skipTaskbar: true,
    fullscreenable: false,
    backgroundColor: '#0b0f14',
    title: 'Sarn — Favourites',
    webPreferences: webPreferences(preloadPath)
  });
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'market-favorites.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  if (onBoundsChange) rememberPosition(win, onBoundsChange);
  return win;
}

/* ---------------- regex builder ---------------- */

function createRegexBuilderWindow({ preloadPath, settings = {}, onBoundsChange = null }) {  const stored = settings.regexBuilder || {};
  const width = clamp(Math.round(stored.width || 980), 820, 1600);
  const height = clamp(Math.round(stored.height || 700), 560, 1200);
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    fallback: (area) => ({
      x: Math.round(area.x + (area.width - width) / 2),
      y: Math.round(area.y + (area.height - height) / 2)
    })
  });
  if (overlayEnabled) {
    const win = surface('regex-builder.html', preloadPath, { ...position, width, height }, 'regex-builder');
    if (onBoundsChange) rememberPosition(win, onBoundsChange);
    return win;
  }
  const win = nativeWindow({
    ...position,
    width,
    height,
    frame: false,
    show: false,
    alwaysOnTop: false,
    skipTaskbar: true,
    fullscreenable: false,
    backgroundColor: '#0b0f14',
    title: 'Sarn — Regex Builder',
    webPreferences: webPreferences(preloadPath)
  });
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'regex-builder.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  if (onBoundsChange) rememberPosition(win, onBoundsChange);
  return win;
}

function createCompareWindow({ preloadPath, settings = {}, onBoundsChange = null }) {
  const stored = settings.compare || {};
  const width = clamp(Math.round(stored.width || COMPARE.width), COMPARE.minWidth, 1600);
  const height = clamp(Math.round(stored.height || COMPARE.height), COMPARE.minHeight, 1200);
  const position = placeOnDisplay({
    x: stored.x,
    y: stored.y,
    width,
    height,
    fallback: (area) => ({
      x: Math.round((area.width - width) / 2),
      y: Math.round((area.height - height) / 2)
    })
  });
  if (overlayEnabled) {
    const win = surface('compare.html', preloadPath, { ...position, width, height }, 'compare');
    if (onBoundsChange) {
      onBoundsChange({ ...position, width, height });
      rememberPosition(win, onBoundsChange);
    }
    return win;
  }
  const win = nativeWindow({
    ...position,
    width,
    height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    roundedCorners: false,
    show: false,
    alwaysOnTop: false,
    skipTaskbar: true,
    fullscreenable: false,
    title: 'Sarn — Compare',
    webPreferences: webPreferences(preloadPath)
  });
  win.setAlwaysOnTop(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'compare.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  if (onBoundsChange) {
    onBoundsChange({ ...position, width, height });
    rememberPosition(win, onBoundsChange);
  }
  return win;
}

module.exports = {
  initOverlay,
  attachOverlay,
  findOverlayTitle,
  createCompanionWindow,
  createIconWindow,
  createGuideToggleWindow,
  createTimerWindow,
  createNoteWindow,
  createSearchWindow,
  createMarketWindow,
  createMarketFavoritesWindow,
  createRegexBuilderWindow,
  createCompareWindow,
  createPriceWindow,
  createRegexPaletteWindow,
  createTasksWindow,
  positionNearCursor,
  fitPriceWindow,
  placeOnDisplay,
  revealWindow,
  COMPANION,
  PRICE,
  ICON_SIZE
};
