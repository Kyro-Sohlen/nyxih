'use strict';

/**
 * Nyxih — campaign companion & price lens for Path of Exile 1 & 2.
 *
 * Three windows: a small always-visible lens (icon), the companion panel it
 * opens, and a price popup that only exists while the price-check hotkey is in
 * use. All state lives here; renderers get snapshots.
 */

const { app, Menu, globalShortcut, BrowserWindow, clipboard, ipcMain, net, protocol, screen, session } = require('electron');
const snip = require('./snip');
const { focusGame, warmFocus, stopFocus } = require('./focus');
const { loadStats } = require('./trade/stats');
const { loadItems } = require('./trade/items-data');
const { initUpdater, autoUpdateOnStartup } = require('./updater');
const { startGameWatch } = require('./game-watch');
const { inferGameFromLogs } = require('./game/identity');
const { nextProfileTracking, manualProfileForSession } = require('./game/profile-policy');
const { createTray, updateTray, destroyTray } = require('./tray');
const overlay = require('./overlay');
const clickthrough = require('./clickthrough');

// The one-DOM host is a transparent fullscreen window; keep GPU composition on.

// Some Windows/driver combinations still reset the GPU when transparent
// always-on-top windows go through DirectComposition. Opt-in compatibility mode
// removes that path entirely.
const COMPAT = process.argv.includes('--compat') || process.env.NYXIH_COMPAT === '1';
if (COMPAT) {
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-gpu-compositing');
  app.commandLine.appendSwitch('disable-direct-composition');
  app.commandLine.appendSwitch('disable-features', 'DirectComposition');
  console.log('[nyxih] compatibility mode: GPU/DirectComposition disabled');
}

// Custom scheme for locally cached item icons (see trade/icon-store.js). It must be
// registered before the app is ready, and only the icon cache directory is served.
protocol.registerSchemesAsPrivileged([
  { scheme: 'nyxih-icon', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

const settingsStore = require('./settings');
const mini = require('./mini');
const library = require('./library');
const tradeHttp = require('./trade/http');
const liveSearch = require('./trade/live-search');
const {
  copyHoveredItem,
  readClipboardText,
  sendCtrlF,
  sendCtrlV,
  sendChatCommand,
  stop: stopInput,
  available: inputAvailable,
  prepare: prepareInput,
  onMouseDown,
  onMouseUp,
  onMouseMove,
  onKeyDown,
  acceleratorFromUiohook
} = require('./input');
const {
  initOverlay,
  attachOverlay,
  findOverlayTitle,
  createCompanionWindow,
  createIconWindow,
  createTasksWindow,
  createTimerWindow,
  createNoteWindow,
  createSearchWindow,
  createLivePopupWindow,
  createMarketWindow,
  createServicesWindow,
  createIncomingRequestWindow,
  createMarketFavoritesWindow,
  createRegexBuilderWindow,  createPriceWindow,
  createCompareWindow,
  createRegexPaletteWindow,
  positionNearCursor,
  fitPriceWindow,
  placeOnDisplay,
  revealWindow,
  ICON_SIZE,
  livePopupHeight
} = require('./window');
const {
  STORE_MAX: LIVE_POPUP_STORE_MAX,
  pickLatestHits,
  popupRow
} = require('./live-popup-data');
const { toggleSearchWindow } = require('./search-window-bounds');
const { registerIpc } = require('./ipc');
const searchService = require('./trade/search-service');
const { warmPriceData } = require('./trade/client');
const { parseItem } = require('./trade/item-parser');
const { getMarketData } = require('./market');
const fs = require('node:fs');
const path = require('node:path');
const { createCampaignService } = require('./game/service');
const { createServicesLogBridge } = require('./services/log-bridge');
const {
  BOSS_GROUPS,
  TRIAL_GROUPS,
  CURRENCY_DEFS,
  currencyId
} = require('./services/catalog');
const { mergeBeastBulkItems } = require('./services/bulk-beasts');
const { loadStaticData, loadCurrencyIcons } = require('./trade/items-data');

const SMOKE = process.argv.includes('--smoke');

// Inside a packaged app the code lives in a read-only asar, so smoke output has
// to go somewhere writable. Keeping this working means the shipped binary can be
// smoke-tested exactly like the dev tree.
const SMOKE_DIR = (() => {
  try {
    const dir = path.join(app.getAppPath(), '.smoke');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return path.join(app.getPath('temp'), 'nyxih-smoke');
  }
})();

const PRELOAD = path.join(__dirname, '..', 'preload', 'preload.js');

function readPoe2MatrixManifest() {
  const candidates = [
    path.join(__dirname, '..', '..', 'data', 'poe2', 'db', 'build-manifest.json'),
    path.join(app.getAppPath(), 'data', 'poe2', 'db', 'build-manifest.json')
  ].flatMap((file) => [file, file.replace('app.asar', 'app.asar.unpacked')]);
  for (const file of candidates) {
    try {
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {
        dataEra: manifest.dataEra || 'unknown',
        builtAt: manifest.builtAt || null,
        sourceDate: manifest.source?.commitDate || null,
        counts: manifest.counts || null
      };
    } catch {
      /* try the next packaged location */
    }
  }
  return null;
}

const POE2_MATRIX = readPoe2MatrixManifest();

let companionWindow = null;
let iconWindow = null;
let gameRunning = SMOKE;
let gameFocused = SMOKE;
let lastDetectedGame = '';
let lastWatchStatus = null;
let lastWatchSignature = '';
let wasGameRunning = false;
let manualProfileGame = null;
let stopGameWatch = null;
let campaignService = null;
let tasksWindow = null;
let tasksClickThroughApplied = null;
let timerWindow = null;
let searchWindow = null;
let searchWindowExpanded = false;
let searchWindowRestore = null;
let tradeLoginWindow = null;
let tradeLoginPoll = null;
let tradeLoginGame = 'poe1';
let livePopupWindow = null;
let livePopupWatch = null;
let livePopupRecent = [];
let livePopupDrag = null;
let livePopupShowPending = false;
let livePopupExpanded = false;
let marketWindow = null;
let servicesWindow = null;
let servicesLogBridge = null;
let servicesMetaCache = null;
let incomingRequestWindow = null;
let incomingRequestState = null;
let priceCheckCallCount = 0;
let marketFavoritesWindow = null;
let regexBuilderWindow = null;
let compareWindow = null;
let noteWindow = null;
let tasksPinned = false;
let smokeForceHelper = false;
let lastTasksStateJson = null;
let externalFocusHold = 0;
let priceWindow = null;
let regexPaletteWindow = null;

let nativeGameOwnerHwnd = '';
let nativeOwnershipTimer = null;
let nativeOwnershipPaused = false;
let overlayHostEnabled = false;
const nativeOwnerWarnings = new Set();
let keeperWindow = null;

function windowHwndString(win) {
  try {
    return win.getNativeWindowHandle().readBigUInt64LE(0).toString();
  } catch {
    return '';
  }
}

/**
 * Stable UI = normal native windows owned by the game window. They stay above
 * the game while it is visible (even when unfocused), but normal windows cover
 * them, and minimizing the game hides them with their owner. No global topmost.
 */
function applyNativeGameOwnership() {
  if (nativeOwnershipPaused) return;
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.__nyxihGameWindow || win.isDestroyed()) continue;
    if (win === tradeLoginWindow) continue;
    const hwnd = windowHwndString(win);
    // Once owning has failed, keep the visibility fallback; retry ownership but
    // do not flip topmost on every watchdog tick.
    if (!nativeOwnerWarnings.has(hwnd)) {
      try {
        win.setAlwaysOnTop(false);
      } catch {
        /* closing */
      }
    }
    if (!nativeGameOwnerHwnd) continue;
    if (!hwnd) continue;
    if (win.__nyxihOwnerHwnd === nativeGameOwnerHwnd && !nativeOwnerWarnings.has(hwnd)) {
      continue;
    }
    clickthrough
      .setOwner(hwnd, nativeGameOwnerHwnd)
      .then((ok) => {
        if (ok) {
          nativeOwnerWarnings.delete(hwnd);
          win.__nyxihOwnerHwnd = nativeGameOwnerHwnd;
          try {
            win.setAlwaysOnTop(false);
          } catch {
            /* closing */
          }
          return;
        }
        // If owning failed, do not leave a game panel invisible behind the
        // game. Topmost is a visibility fallback while retries continue.
        try {
          if (win.isVisible()) win.setAlwaysOnTop(true, 'screen-saver');
        } catch {
          /* closing */
        }
        if (!nativeOwnerWarnings.has(hwnd)) {
          nativeOwnerWarnings.add(hwnd);
          writeHotkeyDebug({ event: 'native-owner-failed', hwnd, game: nativeGameOwnerHwnd });
        }
      })
      .catch(() => {});
  }
}

/** Await ownership before first show so a new window cannot flash in the taskbar. */
async function ensureNativeOwnership(win) {
  if (!win || win.isDestroyed() || !win.__nyxihGameWindow || !nativeGameOwnerHwnd) return false;
  if (win.__nyxihOwnerHwnd === nativeGameOwnerHwnd) return true;
  const hwnd = windowHwndString(win);
  if (!hwnd) return false;
  const ok = await clickthrough.setOwner(hwnd, nativeGameOwnerHwnd).catch(() => false);
  if (ok) {
    win.__nyxihOwnerHwnd = nativeGameOwnerHwnd;
    try {
      win.setAlwaysOnTop(false);
    } catch {
      /* closing */
    }
  }
  return Boolean(ok);
}

/** Game panels must be owned and skipTaskbar before their first visible frame. */
async function showNativeGameWindow(win) {
  if (!win || win.isDestroyed()) return;
  try {
    win.setSkipTaskbar(true);
  } catch {
    /* closing */
  }
  await Promise.race([
    ensureNativeOwnership(win),
    new Promise((resolve) => setTimeout(resolve, 250))
  ]);
  if (!win.isDestroyed()) revealWindow(win, { focus: false });
}

function startNativeOwnershipWatch() {
  if (nativeOwnershipTimer) return;
  nativeOwnershipTimer = setInterval(applyNativeGameOwnership, 500);
  nativeOwnershipTimer.unref?.();
}

const NATIVE_THEME_BACKGROUNDS = {
  blue: '#0b0e13',
  brass: '#0b0a08',
  wraeclast: '#0c0906',
  light: '#ece8e2',
  graphite: '#111315'
};

/** Opaque native panels need their window backing colour to follow the theme. */
function applyNativeThemeBackgrounds() {
  const theme = settingsStore.get().ui?.theme || 'blue';
  const background = NATIVE_THEME_BACKGROUNDS[theme] || NATIVE_THEME_BACKGROUNDS.blue;
  const windows = [
    companionWindow, searchWindow, marketWindow, servicesWindow, marketFavoritesWindow,
    regexBuilderWindow, compareWindow, noteWindow, priceWindow,
    regexPaletteWindow, timerWindow
  ];
  for (const win of windows) {
    if (!win || win.isDestroyed()) continue;
    try {
      win.setBackgroundColor(background);
    } catch {
      /* closing */
    }
  }
}

// Re-own promptly after a native window is created/shown, instead of waiting for
// the 500 ms watchdog (which would briefly leave it behind the game).
app.on('browser-window-created', () => {
  setTimeout(() => {
    applyNativeGameOwnership();
    applyNativeThemeBackgrounds();
  }, 0).unref?.();
});

let clickThrough = false;
let lensDrag = null;
let iconDomDrag = null;
let lastCompanionToggleAt = 0;
let surfaceDrag = null;
let lastButtonProbeAt = 0;
let hotkeyFailures = [];
let lastHotkeySignature = null;
let hotkeyRetryPending = false;
let hotkeyCaptureActive = false;
let hotkeyCaptureTimer = null;
let cursorPollTimer = null;
let overlayDebugTimer = null;
let lastPollHit = null;
let guidePassthroughActive = false;
const rendererErrors = [];

/* ---------------- state ---------------- */

function snapshot() {
  return {
    version: app.getVersion(),
    electron: process.versions.electron,
    clickThrough,
    companionOpen: Boolean(companionWindow && !companionWindow.isDestroyed() && companionWindow.isVisible()),
    hotkeyFailures,
    inputAvailable: inputAvailable(),
    mini: mini.state(),
    overlayHost: overlayHostEnabled,
    platform: process.platform,
    poe2Matrix: POE2_MATRIX,
    gameWatch: {
      running: gameRunning,
      detected: lastDetectedGame || '',
      auto: settingsStore.get().gameProfileAuto !== false
    },
    settings: settingsStore.get()
  };
}

function liveWindows() {
  return [
    companionWindow, iconWindow, priceWindow, tasksWindow, timerWindow,
    noteWindow, searchWindow, marketWindow, servicesWindow, marketFavoritesWindow,
    regexBuilderWindow, compareWindow, regexPaletteWindow
  ].filter((win) => win && !win.isDestroyed());
}

function broadcast() {
  const state = snapshot();
  // In overlay mode every surface shares one host webContents. Sending once is
  // enough and avoids five identical state renders per change.
  if (overlay.isAttached()) {
    const first = liveWindows()[0];
    if (first) first.webContents.send('nyxih:state', state);
    return;
  }
  for (const win of liveWindows()) {
    win.webContents.send('nyxih:state', state);
  }
}

/**
 * The running game owns the profile. Switching clears the other game's league,
 * reloads its campaign and Client.txt, and closes any price result from the old
 * game so the two cannot visually mix.
 */
function adoptDetectedGame(game) {
  if (game !== 'poe1' && game !== 'poe2') return;
  if (settingsStore.get().gameProfile === game) return;
  settingsStore.update({ gameProfile: game });
  registerHotkeys();
  campaignService?.restartIfNeeded();
  servicesLogBridge?.restartIfNeeded();
  if (priceWindow && !priceWindow.isDestroyed() && priceWindow.isVisible()) closePrice();
  broadcast();
  writeHotkeyDebug({ event: 'game-profile-auto', game });
}

/**
 * The running game's own install folder is the authoritative Client.txt
 * location. Probing known paths can tail a stale log from a second install;
 * when the process path is available, prefer its logs/Client.txt.
 */
function ensureGameLogPath(game, gamePath) {
  let candidate = '';
  if (gamePath) {
    try {
      const beside = path.join(path.dirname(String(gamePath)), 'logs', 'Client.txt');
      if (fs.existsSync(beside)) candidate = beside;
    } catch {
      /* fall through to the known-location probe */
    }
  }
  if (!candidate) {
    // The process path can be unreadable under some launch methods/elevated
    // clients. Probe the standard install folders instead of leaving the old
    // game's log wired up.
    try {
      candidate = settingsStore.probeLogPaths(game) || '';
    } catch {
      candidate = '';
    }
  }
  if (!candidate) {
    try {
      const current = settingsStore.get();
      const belongs = settingsStore.gameOfPath(current.clientLogPath);
      if (current.gameProfile === game && belongs && belongs !== game) {
        settingsStore.update({ clientLogPath: '' });
        campaignService?.restartIfNeeded();
        servicesLogBridge?.restartIfNeeded();
      }
    } catch {
      /* best effort */
    }
    return false;
  }
  const current = settingsStore.get();
  if (current.gameProfile !== game) return false;
  if (current.clientLogPath && path.resolve(current.clientLogPath).toLowerCase() === path.resolve(candidate).toLowerCase()) {
    return false;
  }
  settingsStore.update({ clientLogPath: candidate });
  campaignService?.restartIfNeeded();
  servicesLogBridge?.restartIfNeeded();
  writeHotkeyDebug({ event: 'game-log-auto', game, path: candidate });
  return true;
}

function exePathFromCommandLine(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const quoted = /^"([^"]+?\.exe)"/i.exec(text);
  if (quoted) return quoted[1];
  const bare = /^(\S+?\.exe)\b/i.exec(text);
  return bare ? bare[1] : '';
}

/**
 * When the process name/path/title is inconclusive (shared PathOfExileSteam.exe
 * and PathOfExile.exe names, unreadable install path), Client.txt is the other
 * reliable oracle. Prefer Client.txt beside the running process, then the usual
 * install probes for both games.
 */
function inferGameFromRunningLogs(status = {}) {
  const paths = [];
  for (const candidate of status.candidates || []) {
    const exe = candidate.path || exePathFromCommandLine(candidate.commandLine);
    if (!exe) continue;
    try {
      paths.push(path.join(path.dirname(exe), 'logs', 'Client.txt'));
    } catch {
      /* ignore malformed path */
    }
  }
  for (const game of ['poe1', 'poe2']) {
    try {
      const found = settingsStore.probeLogPaths(game);
      if (found) paths.push(found);
    } catch {
      /* probing is best effort */
    }
  }
  try {
    const current = settingsStore.get().clientLogPath;
    if (current) paths.push(current);
  } catch {
    /* settings may not be readable */
  }
  return inferGameFromLogs({ paths: [...new Set(paths)] });
}

function reportRendererError(payload) {
  const entry = { at: new Date().toISOString(), ...payload };
  rendererErrors.push(entry);
  if (rendererErrors.length > 100) rendererErrors.splice(0, rendererErrors.length - 100);
  console.error('[nyxih] renderer error:', JSON.stringify(entry));
  try {
    const file = path.join(app.getPath('userData'), 'renderer-errors.log');
    fs.appendFileSync(file, `${JSON.stringify(entry)}\n`, 'utf8');
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    if (lines.length > 200) fs.writeFileSync(file, `${lines.slice(-200).join('\n')}\n`, 'utf8');
  } catch {
    /* diagnostics must never break the app */
  }
}

/* ---------------- companion ---------------- */

/** Small append-only diagnostic for the auto-copy path. No clipboard contents. */
function writeCopyDebug(entry) {
  if (SMOKE) return;
  try {
    const file = path.join(app.getPath('userData'), 'copy-debug.log');
    fs.appendFileSync(file, `${JSON.stringify(entry)}\n`, 'utf8');
    // Keep the file short.
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    if (lines.length > 40) fs.writeFileSync(file, `${lines.slice(-40).join('\n')}\n`, 'utf8');
  } catch {
    /* diagnostics must never break the app */
  }
}

/**
 * Display reconfiguration log. A monitor blanking for a second is either a driver
 * reset (visible in Event Viewer) or the OS re-arranging displays — this records
 * the second case, with timestamps to compare against what the user saw.
 */
function writeDisplayDebug(entry) {
  if (SMOKE) return;
  try {
    const file = path.join(app.getPath('userData'), 'display-debug.log');
    fs.appendFileSync(file, `${JSON.stringify(entry)}\n`, 'utf8');
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    if (lines.length > 200) fs.writeFileSync(file, `${lines.slice(-200).join('\n')}\n`, 'utf8');
  } catch {
    /* diagnostics must never break the app */
  }
}

function watchDisplays() {
  const snapshot = () =>
    screen.getAllDisplays().map((display) => ({
      id: display.id,
      bounds: display.bounds,
      scale: display.scaleFactor,
      refresh: display.displayFrequency || null
    }));

  writeDisplayDebug({ at: new Date().toISOString(), event: 'start', displays: snapshot() });

  screen.on('display-metrics-changed', (_event, display, changedMetrics) => {
    writeDisplayDebug({
      at: new Date().toISOString(),
      event: 'metrics-changed',
      display: display.id,
      changed: changedMetrics,
      displays: snapshot()
    });
  });
  screen.on('display-added', (_event, display) => {
    writeDisplayDebug({ at: new Date().toISOString(), event: 'display-added', display: display.id });
  });
  screen.on('display-removed', (_event, display) => {
    writeDisplayDebug({ at: new Date().toISOString(), event: 'display-removed', display: display.id });
  });
}

function setClickThrough(value, { focus = true } = {}) {
  clickThrough = Boolean(value);
  if (overlay.isAttached()) {
    if (clickThrough) overlay.setPassive();
  }
  if (!companionWindow || companionWindow.isDestroyed()) return clickThrough;

  // forward:true keeps mouse move events flowing while click-through is on.
  companionWindow.setIgnoreMouseEvents(clickThrough, { forward: true });
  if (!clickThrough && focus) {
    presentCompanion();
  // Opening S always lands on the Companion, never a panel the user left open.
  if (companionWindow && !companionWindow.isDestroyed()) {
    companionWindow.webContents.send('nyxih:companion:home');
  }
    companionWindow.focus();
  }
  broadcast();
  return clickThrough;
}

/**
 * Return keyboard focus to the game. In the native-window path there is no
 * overlay host to release, so use the same focus helper as hotkeys. Several
 * close/paste paths previously called overlay.releaseToGame() — a no-op in
 * native mode — and then assumed the game had focus.
 */
async function returnFocusToGame() {
  if (overlay.isAttached()) {
    overlay.releaseToGame();
    gameFocused = true;
    return;
  }
  if (!gameRunning) return;
  try {
    await focusGame(settingsStore.get().gameProfile);
    gameFocused = true;
  } catch {
    /* focus is best effort */
  }
}

/**
 * Bring the panel on screen without activating it. showInactive() alone can fail to
 * resurrect a hidden always-on-top window on Windows (the same quirk that lost the
 * lens). The fallback shows the window with focusable temporarily off: a window that
 * cannot be focused cannot steal the game's foreground.
 */
function beginExternalFocus() {
  // A browser/file picker now owns the foreground. Keep this latched until Nyxih
  // or the game is deliberately activated, so closing Nyxih cannot reclaim focus.
  externalFocusHold = 1;
  // The full-screen overlay host must never stay mouse-interactive while another
  // app owns the foreground, or it blocks the desktop with an invisible sheet.
  overlay.setPassive();
}

function endExternalFocus() {
  // Intentionally persistent; cleared by showCompanion/openPriceCheck/openRegex
  // or when the game focus watcher reports the game active again.
}

function presentCompanion() {
  if (!companionWindow || companionWindow.isDestroyed()) return;
  if (!companionWindow.isVisible()) {
    revealWindow(companionWindow, { focus: false });
  }
  // The window is created screen-saver-top; do not moveTop() again here. That
  // extra native call makes Windows replay the show transition.
}

function overlayVisible() {
  return [companionWindow, tasksWindow, priceWindow, noteWindow, regexPaletteWindow, timerWindow,
    searchWindow, compareWindow, marketWindow, servicesWindow, marketFavoritesWindow,
    regexBuilderWindow].some(
    (win) => win && !win.isDestroyed() && win.isVisible()
  );
}

function nyxihPanelsOpen() {
  return [companionWindow, priceWindow, noteWindow, regexPaletteWindow, timerWindow, searchWindow,
    compareWindow, marketWindow, servicesWindow, marketFavoritesWindow, regexBuilderWindow, tasksWindow].some(
    (win) => win && !win.isDestroyed() && win.isVisible()
  );
}

function pointInWindow(win, event, pad = 0) {
  if (!win || win.isDestroyed() || !win.isVisible()) return false;
  const [x, y] = win.getPosition();
  const [width, height] = win.getSize();
  return (
    event.x >= x - pad &&
    event.x <= x + width + pad &&
    event.y >= y - pad &&
    event.y <= y + height + pad
  );
}

/**
 * Use the coordinates from the low-level hook event itself. Querying the live
 * cursor inside the handler can run after a fast flick has already left the
 * lens/panel, so the click is classified against the wrong pixel.
 */
function hookPointer(event) {
  if (event && Number.isFinite(event.x) && Number.isFinite(event.y)) {
    try {
      return screen.screenToDipPoint({ x: event.x, y: event.y });
    } catch {
      return { x: event.x, y: event.y };
    }
  }
  return screen.getCursorScreenPoint();
}

/**
 * The lens/i are game-owned windows: when another app is foreground they can be
 * covered, so a rectangle test alone would toggle Nyxih through Chrome.
 */
function lensInputAllowed() {
  return gameFocused || Boolean(BrowserWindow.getFocusedWindow());
}

/**
 * The focus watcher is a poll, so its cached `gameFocused` can still be false
 * right after alt-tabbing back while the lens is already the window under the
 * cursor. Before the poll catches up, verify the press against the real window
 * under the cursor (`WindowFromPoint`): the lens may take the click only if it
 * is actually on top at that point. This keeps the old safety guarantee (a
 * covered lens must not toggle Nyxih through Chrome) without making the first
 * N click after alt-tab depend on the next 800 ms focus sample.
 */
function lensHitPoint(event, cursor) {
  if (event && Number.isFinite(event.x) && Number.isFinite(event.y)) {
    return { x: event.x, y: event.y };
  }
  try {
    return screen.dipToScreenPoint({ x: Math.round(cursor.x), y: Math.round(cursor.y) });
  } catch {
    return { x: Math.round(cursor.x), y: Math.round(cursor.y) };
  }
}

function beginLensGesture(cursor, event, { pending = false } = {}) {
  if (!iconWindow || iconWindow.isDestroyed()) return null;
  writeHotkeyDebug({
    event: pending ? 'lens-down-pending' : 'lens-down',
    cursor,
    attached: overlay.isAttached()
  });
  const [winX, winY] = iconWindow.getPosition();
  // The global hook is the reliable owner. If the DOM fallback already started
  // for this press, take over (and ignore its later moves) rather than running
  // two drag loops or blocking a real drag on stale DOM state.
  iconDomDrag = null;
  const press = {
    startX: cursor.x,
    startY: cursor.y,
    winX,
    winY,
    moved: false,
    verifying: pending,
    allowed: !pending,
    released: false,
    pressAt: Date.now(),
    lastCursor: cursor,
    hitPoint: lensHitPoint(event, cursor)
  };
  lensDrag = press;
  if (!pending) {
    const iconTarget = surfaceDragTargetAt(cursor);
    if (iconTarget) {
      surfaceDrag = {
        name: iconTarget.surface.name,
        mode: 'move',
        edge: '',
        bounds: iconTarget.bounds,
        startX: cursor.x,
        startY: cursor.y,
        moved: false
      };
      overlay.setShapeSuppressed(true);
    }
  }
  return press;
}

function updateLensGesture(press, cursor) {
  if (!press || press !== lensDrag) return;
  press.lastCursor = cursor;
  const dx = cursor.x - press.startX;
  const dy = cursor.y - press.startY;
  if (!press.moved && Math.hypot(dx, dy) < 12) return;
  press.moved = true;
  // A pending press must not drag anything until WindowFromPoint confirms the
  // lens is the window under the cursor.
  if (press.verifying && !press.allowed) return;
  moveIcon({ x: Math.round(press.winX + dx), y: Math.round(press.winY + dy) });
}

async function verifyLensPress(press) {
  if (!press || press !== lensDrag) return;
  let hit = null;
  try {
    hit = await clickthrough.hitTest(press.hitPoint.x, press.hitPoint.y);
  } catch {
    hit = null;
  }
  if (press !== lensDrag) return;
  const iconHwnd = windowHwndString(iconWindow);
  const allowed = clickthrough.hitAllowsLens(hit, iconHwnd);
  writeHotkeyDebug({
    event: allowed ? 'lens-hit-allowed' : 'lens-hit-blocked',
    hit,
    iconHwnd,
    foreground: hit?.foreground || null
  });
  if (!allowed) {
    lensDrag = null;
    surfaceDrag = null;
    overlay.setShapeSuppressed(false);
    return;
  }
  press.verifying = false;
  press.allowed = true;
  iconDomDrag = null;
  // The pointer may have moved or been released while the native check was in
  // flight. Finish that gesture now rather than losing the click.
  if (press.moved) {
    const target = press.lastCursor;
    moveIcon({
      x: Math.round(press.winX + target.x - press.startX),
      y: Math.round(press.winY + target.y - press.startY)
    });
  }
  if (press.released) {
    const moved = press.moved;
    lensDrag = null;
    if (!moved) {
      // The renderer's DOM fallback may already have handled this same press.
      if (lastCompanionToggleAt < press.pressAt) toggleCompanion();
    } else {
      resolveLensGuideOverlap();
    }
    return;
  }
  const iconTarget = surfaceDragTargetAt(press.lastCursor);
  if (iconTarget) {
    surfaceDrag = {
      name: iconTarget.surface.name,
      mode: 'move',
      edge: '',
      bounds: iconTarget.bounds,
      startX: press.startX,
      startY: press.startY,
      moved: false
    };
    overlay.setShapeSuppressed(true);
  }
}

function setGuidePassthrough(value) {
  if (value === guidePassthroughActive) return;
  guidePassthroughActive = Boolean(value);
  overlay.setMousePassthrough(guidePassthroughActive);
}

function guideClickThroughAt(cursor, hit = null) {
  if (!mini.state().tasksClickThrough) return false;
  if (pointInWindow(iconWindow, cursor)) return false;
  const surface = hit || overlay.surfaceAtPoint(cursor.x, cursor.y, true);
  if (surface) return surface.name === 'tasks';
  // Shaped hit-testing can briefly miss while the pointer is still inside the
  // guide rectangle. Fall back to its window bounds so a click never leaks
  // through to the host during that gap.
  if (tasksWindow && !tasksWindow.isDestroyed() && tasksWindow.isVisible()) {
    return pointInWindow(tasksWindow, cursor);
  }
  return false;
}

/**
 * Find a main-process drag target for overlay surfaces. Moving is allowed from
 * the top strip (the visual header), resizing from the outer 8px edges/corners.
 * This bypasses DOM mouse capture entirely.
 */
function surfaceDragTargetAt(cursor) {
  if (!overlay.isAttached()) return null;
  const surface = overlay.surfaceAtPoint(cursor.x, cursor.y, true);
  if (!surface) return null;
  const bounds = surface.getBounds();
  // The lens is draggable as a whole; the same surfaceDrag path also gives it
  // the 40ms cursor-poll fallback when the low-level mouse hook misses moves.
  if (surface.name === 'icon') return { surface, bounds, mode: 'move', edge: '' };
  const edge = 8;
  const nearLeft = cursor.x <= bounds.x + edge;
  const nearRight = cursor.x >= bounds.x + bounds.width - edge;
  const nearTop = cursor.y <= bounds.y + edge;
  const nearBottom = cursor.y >= bounds.y + bounds.height - edge;
  if (nearTop || nearBottom || nearLeft || nearRight) {
    let direction = '';
    if (nearTop) direction += 't';
    if (nearBottom) direction += 'b';
    if (nearLeft) direction += 'l';
    if (nearRight) direction += 'r';
    return { surface, bounds, mode: 'resize', edge: direction || 'r' };
  }
  // The whole top strip is the drag handle. Buttons still receive their click
  // because a drag only starts after the pointer moves more than 4 pixels.
  if (cursor.y <= bounds.y + 36) {
    return { surface, bounds, mode: 'move', edge: '' };
  }
  return null;
}

function updateSurfaceDrag(cursor) {
  if (!surfaceDrag) return false;
  const dx = cursor.x - surfaceDrag.startX;
  const dy = cursor.y - surfaceDrag.startY;
  if (!surfaceDrag.moved && Math.hypot(dx, dy) < 12) return false;
  surfaceDrag.moved = true;
  const bounds = surfaceDrag.bounds;
  if (surfaceDrag.mode === 'move') {
    try {
      if (surfaceDrag.name === 'icon') {
        moveIcon({ x: bounds.x + dx, y: bounds.y + dy });
      } else {
        overlay.setSurfaceScreenBounds(surfaceDrag.name, {
          x: bounds.x + dx,
          y: bounds.y + dy,
          width: bounds.width,
          height: bounds.height
        });
      }
    } catch (error) {
      writeOverlayDebug({ event: 'surface-drag-error', message: error.message });
    }
  } else {
    const edge = surfaceDrag.edge;
    let x = bounds.x;
    let y = bounds.y;
    let width = bounds.width;
    let height = bounds.height;
    if (edge.includes('r')) width = Math.max(160, bounds.width + dx);
    if (edge.includes('l')) {
      width = Math.max(160, bounds.width - dx);
      x = bounds.x + (bounds.width - width);
    }
    if (edge.includes('b')) height = Math.max(120, bounds.height + dy);
    if (edge.includes('t')) {
      height = Math.max(120, bounds.height - dy);
      y = bounds.y + (bounds.height - height);
    }
    overlay.setSurfaceScreenBounds(surfaceDrag.name, { x, y, width, height });
  }
  return true;
}

let lensHideTimer = null;
let gameBlurTimer = null;

function nyxihWindowFocused() {
  return (
    overlay.isInteractive() ||
    overlay.isOverlayFocused() ||
    [companionWindow, tasksWindow, priceWindow, noteWindow, regexPaletteWindow, timerWindow, compareWindow, marketWindow, servicesWindow, regexBuilderWindow].some(
      (win) => win && !win.isDestroyed() && win.isFocused()
    )
  );
}

function clearGameBlurTimer() {
  if (!gameBlurTimer) return;
  clearTimeout(gameBlurTimer);
  gameBlurTimer = null;
}

function hideSurfacesForGameBlur() {
  // Keep the host mouse-interactive while a Nyxih panel is open. Otherwise the
  // game-blur event makes the whole DOM overlay click-through for a moment and
  // Nyxih appears to ignore clicks.
  if (!overlay.isKeyboardActive() && !nyxihPanelsOpen()) overlay.setPassive();
  // Another application owns the foreground: drop the always-on-top host so it
  // does not sit over the browser/desktop. Surface visibility is preserved, so
  // the existing game-focus path can showHost() again without rebuilding panels.
  // Keep it while the user is actively using a Nyxih surface.
  if (!overlay.isAttached()) return;
  if (overlay.isKeyboardActive() || nyxihPanelsOpen() || nyxihWindowFocused()) return;
  setGuidePassthrough(false);
  // The host is owned by the game window in normal (non-topmost) z-order, so
  // other apps already cover it when appropriate. Nothing to hide here.
}

function scheduleGameBlurHide() {
  clearGameBlurTimer();
  gameBlurTimer = setTimeout(() => {
    gameBlurTimer = null;
    hideSurfacesForGameBlur();
  }, 350);
}

function hideLensNow() {
  if (lensHideTimer) {
    clearTimeout(lensHideTimer);
    lensHideTimer = null;
  }
  if (iconWindow && !iconWindow.isDestroyed() && iconWindow.isVisible()) iconWindow.hide();
}

// Windows' snipping overlay must own the mouse. While a capture front end is
// foreground, suspend every Nyxih surface so neither the lens nor the companion
// can eat the click that starts the snip.
let captureSuspended = null;
let captureFrontActive = false;
let printScreenResumeTimer = null;

function suspendForCapture() {
  if (captureSuspended) return;
  captureSuspended = {};
  overlay.setCaptureMode(true);
  // A screenshot must contain Nyxih exactly as it looks. Do not hide, reshape,
  // fade or re-order any window here. Only global input handling is gated.
}

function resumeAfterCapture() {
  if (!captureSuspended) return;
  captureSuspended = null;
  overlay.setCaptureMode(false);
  // Do not show/reveal anything here. Nyxih was never hidden or reshaped for
  // capture mode; forcing a show/repaint here is what looked like a reload on
  // every Print Screen press and release.
}

/**
 * The lens lives while the game is focused or while a Nyxih panel is open. It must
 * never disappear simply because opening the companion took focus from the game.
 */
function keepLensOnTop() {
  if (captureSuspended) return;
  if (!iconWindow || iconWindow.isDestroyed() || !iconWindow.isVisible()) return;
  // Owner ordering is authoritative. Do not reassert topmost or moveTop here:
  // moveTop could put the lens above Chrome, and topmost breaks game attachment.
}

/** Transparent always-on-top windows can lose their first frame after show/focus. */
function repaintLens() {
  if (!iconWindow || iconWindow.isDestroyed()) return;
  try {
    iconWindow.webContents.invalidate();
  } catch {
    /* not fatal */
  }
}

const LENS_GUIDE_GAP = 8;

function rectsOverlap(a, b, pad = 0) {
  return (
    a.x < b.x + b.width + pad &&
    a.x + a.width + pad > b.x &&
    a.y < b.y + b.height + pad &&
    a.y + a.height + pad > b.y
  );
}

/**
 * The mini Helper guide and the S are both user-movable. Never let them cover
 * each other: when the Helper overlaps the lens, move the lens to the nearest
 * free edge (or nudge the Helper if there is no room).
 */
function resolveLensGuideOverlapInner({ allowMoveLens = true } = {}) {
  if (!iconWindow || iconWindow.isDestroyed() || !iconWindow.isVisible()) return;
  if (!tasksWindow || tasksWindow.isDestroyed() || !tasksWindow.isVisible()) return;
  const guide = tasksWindow.getBounds();
  const icon = iconWindow.getBounds();
  if (!rectsOverlap(icon, guide, 6)) return;
  // While the user is actively dragging the lens, never yank it away from the
  // cursor because it crossed the Helper: let the drag track the pointer and
  // settle on release. Moving it mid-drag looked like the lens was lagging or
  // fighting the mouse.
  if (!allowMoveLens) return;
  const area = screen.getDisplayMatching(guide).workArea;
  const clamp = (x, y) => ({
    x: Math.max(area.x, Math.min(Math.round(x), area.x + area.width - ICON_SIZE)),
    y: Math.max(area.y, Math.min(Math.round(y), area.y + area.height - ICON_SIZE))
  });
  const candidates = [
    clamp(icon.x, guide.y - ICON_SIZE - LENS_GUIDE_GAP),
    clamp(icon.x, guide.y + guide.height + LENS_GUIDE_GAP),
    clamp(guide.x - ICON_SIZE - LENS_GUIDE_GAP, icon.y),
    clamp(guide.x + guide.width + LENS_GUIDE_GAP, icon.y)
  ];
  const free = candidates.filter(
    (candidate) =>
      !rectsOverlap({ ...candidate, width: ICON_SIZE, height: ICON_SIZE }, guide, 4)
  );
  if (free.length) {
    free.sort(
      (a, b) => Math.hypot(a.x - icon.x, a.y - icon.y) - Math.hypot(b.x - icon.x, b.y - icon.y)
    );
    iconWindow.setPosition(free[0].x, free[0].y);
  } else {
    // No free spot around the lens: nudge the guide away instead.
    const guideCandidates = [
      { x: icon.x, y: icon.y - guide.height - LENS_GUIDE_GAP },
      { x: icon.x, y: icon.y + ICON_SIZE + LENS_GUIDE_GAP },
      { x: icon.x - guide.width - LENS_GUIDE_GAP, y: icon.y },
      { x: icon.x + ICON_SIZE + LENS_GUIDE_GAP, y: icon.y }
    ].map((candidate) => ({
      x: Math.max(area.x, Math.min(candidate.x, area.x + area.width - guide.width)),
      y: Math.max(area.y, Math.min(candidate.y, area.y + area.height - guide.height))
    }));
    const guideFree = guideCandidates.filter(
      (candidate) =>
        !rectsOverlap({ ...candidate, width: guide.width, height: guide.height }, icon, 4)
    );
    if (guideFree.length) {
      guideFree.sort(
        (a, b) =>
          Math.hypot(a.x - guide.x, a.y - guide.y) - Math.hypot(b.x - guide.x, b.y - guide.y)
      );
      tasksWindow.setBounds({ ...guide, x: guideFree[0].x, y: guideFree[0].y });
    }
  }
}

let resolvingLensOverlap = false;
function resolveLensGuideOverlap(options = {}) {
  if (resolvingLensOverlap) return;
  resolvingLensOverlap = true;
  try {
    resolveLensGuideOverlapInner(options);
  } finally {
    resolvingLensOverlap = false;
  }
}

function toggleMiniGuide() {
  // Helper and Stopwatch are separate: the guide hotkey only controls the
  // Helper's enabled state; map visibility is decided by area information.
  mini.setGuide(!mini.state().guideOn);
  applyMiniSurfaces();
}

function revealLens(force = false) {
  if (captureSuspended) return;
  ensureIconWindow();
  if (!force && (!gameRunning || !gameFocused) && !overlayVisible()) return;
  if (!overlay.debugState().hostVisible) overlay.showHost();
  if (!iconWindow || iconWindow.isDestroyed()) return;
  if (lensHideTimer) {
    clearTimeout(lensHideTimer);
    lensHideTimer = null;
  }
  // Companion open/close and game-focus changes call this repeatedly. Repainting
  // an already-visible lens makes it visibly vibrate for one frame.
  if (iconWindow.isVisible()) return;
  iconWindow.showInactive();
  // Force a fresh frame after showInactive; Windows can otherwise present the
  // transparent lens as an empty white circle until the next paint.
  repaintLens();
  // The game's mouse capture can swallow Chromium's pointer events; the global
  // hook owns lens clicks, but the window itself must still accept hit testing.
  try {
    iconWindow.setIgnoreMouseEvents(false);
  } catch {
    /* not fatal */
  }
  keepLensOnTop();
  resolveLensGuideOverlap();
}

/**
 * Hide only when the game is not active and no Nyxih surface is open. The short
 * delay absorbs stash/loading focus blips without leaving the S on the desktop.
 */
function syncLensVisibility({ delayHide = 0 } = {}) {
  if (captureSuspended) {
    return;
  }
  if (lensHideTimer) {
    clearTimeout(lensHideTimer);
    lensHideTimer = null;
  }
  // While a game session is running the lens is the persistent way back in.
  // Closing a panel moves focus to Nyxih for a moment; that must never hide the
  // lens (and with it the shaped host) just because the game is not foreground.
  if (gameRunning || overlayVisible()) {
    revealLens();
    return;
  }
  if (delayHide > 0) {
    lensHideTimer = setTimeout(() => {
      lensHideTimer = null;
      if (!gameRunning && !overlayVisible()) hideLensNow();
    }, delayHide);
  } else {
    hideLensNow();
  }
}

function showCompanion() {
  ensureCompanionWindow();
  if (!companionWindow || companionWindow.isDestroyed()) return;
  // Opening the panel on purpose must hand the mouse back, but it must NOT take the
  // foreground: activating a window over the game makes Windows drop out of the
  // game's fullscreen state and reveal the taskbar/Start menu. showInactive() draws
  // the panel; the first real click inside it focuses it as usual.
  if (clickThrough) setClickThrough(false, { focus: false });
  externalFocusHold = 0;
  presentCompanion();
  // Enter the real interactive state for the dialog. Keeping the host
  // non-focused makes Windows deliver clicks to the game, which is exactly the
  // delay/swallowed-click class of bugs.
  overlay.activateHost();
  if (companionWindow && !companionWindow.isDestroyed()) {
    writeHotkeyDebug({
      event: 'companion-show',
      visible: companionWindow.isVisible(),
      focused: companionWindow.isFocused(),
      gameFocused,
      bounds: companionWindow.getBounds()
    });
  }
  // The lens stays as the way back in while the panel is open, even though the
  // panel now owns focus and gameFocused is false.
  syncLensVisibility();
  applyMiniSurfaces();
  broadcast();
}

/** Open Companion directly on the Stopwatch view (the in-progress timer list). */
function openStopwatchView() {
  showCompanion();
  if (companionWindow && !companionWindow.isDestroyed()) {
    sendWhenReady(companionWindow, 'nyxih:mini:open');
  }
}

/** Show the lens if something hid it; never destroys the only way back in. */
function hideCompanion({ refocusGame = true } = {}) {
  if (!companionWindow || companionWindow.isDestroyed()) return;
  if (hotkeyCaptureActive) setHotkeyCapture(false);
  // The game-focus watcher may have queued a hide when the companion took focus.
  // That timer must not fire after we deliberately close the panel.
  clearGameBlurTimer();
  companionWindow.hide();
  overlay.setPassive();
  // Mini surfaces are applied at the end of this function.
  // Closing the panel returns you to the game; the S must not vanish while
  // Windows is still handing focus back. The blur watcher will hide it only if
  // focus actually goes to another app.
  if (gameRunning) {
    revealLens(true);
  } else {
    syncLensVisibility({ delayHide: 900 });
  }
  // Closing the panel always hands focus back to the game when it is running.
  // Click-away used to pass refocusGame:false, but the click can be consumed before
  // Windows gives the game focus, leaving an invisible Nyxih window as foreground
  // and the lens hidden forever.
  if (refocusGame && !SMOKE && gameRunning) {
    void returnFocusToGame();
    syncLensVisibility();
  }
  applyMiniSurfaces();
  broadcast();
}

function openNoteWindow(payload = {}) {
  const note = {
    id: typeof payload.id === 'string' ? payload.id : null,
    name: typeof payload.name === 'string' ? payload.name : '',
    body: typeof payload.body === 'string' ? payload.body : ''
  };

  if (noteWindow && !noteWindow.isDestroyed()) {
    if (noteWindow.isMinimized()) noteWindow.restore();
    noteWindow.webContents.send('nyxih:note:data', note);
    revealWindow(noteWindow, { focus: false });
    externalFocusHold = 0;
    overlay.reactivate();
    return noteWindow;
  }

  noteWindow = createNoteWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    onBoundsChange: (bounds) => settingsStore.update({ note: bounds })
  });
  // The first click must open visibly, not wait for a later ready-to-show tick.
  revealWindow(noteWindow, { focus: false });
  overlay.reactivate();
  watchRenderer(noteWindow, 'note');
  // The companion is intentionally screen-saver-top above the game. While a
  // note is focused, temporarily demote it so the note (and its resize edge)
  // can sit above the companion.
  noteWindow.on('focus', () => {
    applyNativeGameOwnership();
  });
  noteWindow.on('blur', () => {
    applyNativeGameOwnership();
  });
  noteWindow.once('ready-to-show', () => {
    if (!noteWindow || noteWindow.isDestroyed()) return;
    revealWindow(noteWindow, { focus: false });
    overlay.reactivate();
  });
  noteWindow.webContents.once('did-finish-load', () => {
    if (noteWindow && !noteWindow.isDestroyed()) noteWindow.webContents.send('nyxih:note:data', note);
  });
  noteWindow.on('closed', () => {
    noteWindow = null;
    applyNativeGameOwnership();
  });
  return noteWindow;
}

function ensureCompanionWindow() {
  if (companionWindow && !companionWindow.isDestroyed()) return companionWindow;
  companionWindow = createCompanionWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    onBoundsChange: (bounds) => settingsStore.update({ window: bounds })
  });
  watchRenderer(companionWindow, 'companion');
  for (const event of ['move', 'focus', 'show']) companionWindow.on(event, keepLensOnTop);
  companionWindow.setIgnoreMouseEvents(clickThrough, { forward: true });
  companionWindow.on('focus', () => applyNativeGameOwnership());
  companionWindow.on('show', revealLens);
  companionWindow.on('hide', revealLens);
  companionWindow.on('closed', () => {
    companionWindow = null;
  });
  return companionWindow;
}

function ensureIconWindow() {
  if (iconWindow && !iconWindow.isDestroyed()) return iconWindow;
  iconWindow = createIconWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    autoShow: false,
    onBoundsChange: (position) => settingsStore.update({ icon: position })
  });
  watchRenderer(iconWindow, 'icon');
  iconWindow.on('show', repaintLens);
  iconWindow.once('ready-to-show', () => {
    if (gameRunning) revealLens(true);
  });
  iconWindow.on('closed', () => {
    iconWindow = null;
  });
  return iconWindow;
}

/**
 * One-time placement migration: the old default put the lens over the mana/clock
 * corner. Move it to the middle-left edge once; later drags are kept.
 */
function ensureLensPlacementMigration() {
  const settings = settingsStore.get();
  if (Number(settings.ui?.lensPlacement || 1) >= 2) return;
  const stored = settings.icon || {};
  // Move it on the monitor where the lens was already placed (usually the game).
  const display =
    Number.isFinite(stored.x) && Number.isFinite(stored.y)
      ? screen.getDisplayNearestPoint({ x: stored.x + ICON_SIZE / 2, y: stored.y + ICON_SIZE / 2 })
      : screen.getPrimaryDisplay();
  const area = display.workArea;
  const x = area.x + 16;
  const y = area.y + Math.round((area.height - ICON_SIZE) / 2);
  settingsStore.update({ ui: { lensPlacement: 2 }, icon: { x, y } });
  writeHotkeyDebug({ event: 'lens-placement-migrated', x, y });
}

function ensureCoreWindows() {
  ensureCompanionWindow();
  ensureIconWindow();
  applyNativeThemeBackgrounds();
}

let priceWarmupScheduled = false;

/**
 * Warm the price-check data in the background once the app is idle. The very
 * first hotkey after launch used to pay for SQLite matrix setup and any stale
 * trade stats/items download, which made it take several seconds.
 */
function schedulePriceWarmup(delay = 2500) {
  if (SMOKE || priceWarmupScheduled) return;
  priceWarmupScheduled = true;
  const timer = setTimeout(() => {
    const game = settingsStore.get().gameProfile || 'poe2';
    const cacheDir = path.join(app.getPath('userData'), 'cache');
    const started = Date.now();
    // Metadata only: pre-creating the price window here competed with the first
    // Companion paint on cold launches, making the UI look unloaded for seconds.
    Promise.allSettled([
      warmPriceData({ game, cacheDir }),
      searchService.loadMeta(game),
      searchService.leagues(game)
    ]).then((results) => {
      writeHotkeyDebug({
        event: 'price-warmup',
        ms: Date.now() - started,
        price: results[0].status,
        meta: results[1].status,
        leagues: results[2].status
      });
    });
  }, delay);
  timer.unref?.();
}

function ensureTasksWindow() {  if (tasksWindow && !tasksWindow.isDestroyed()) return tasksWindow;
  tasksWindow = createTasksWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    onBoundsChange: (bounds) => settingsStore.update({ tasks: bounds }),
    anchor: iconWindow && !iconWindow.isDestroyed() ? iconWindow.getBounds() : null
  });
  watchRenderer(tasksWindow, 'tasks');
  for (const event of ['move', 'focus', 'show']) tasksWindow.on(event, keepLensOnTop);
  tasksWindow.on('move', resolveLensGuideOverlap);
  tasksWindow.on('resize', resolveLensGuideOverlap);
  tasksWindow.on('show', resolveLensGuideOverlap);
  tasksWindow.on('closed', () => {
    tasksWindow = null;
    tasksClickThroughApplied = null;
    lastTasksStateJson = null;
  });
  applyTasksClickThrough(mini.state().tasksClickThrough);
  return tasksWindow;
}

function applyTasksClickThrough(value) {
  if (!tasksWindow || tasksWindow.isDestroyed()) {
    tasksClickThroughApplied = null;
    return;
  }
  const desired = Boolean(value);
  if (tasksClickThroughApplied === desired) return;
  tasksClickThroughApplied = desired;
  writeHotkeyDebug({ event: 'guide-clickthrough', value: desired });
  // No forwarding: forwarded moves make Chromium re-evaluate the cursor over a
  // click-through native window, which causes the game/desktop cursor flicker.
  tasksWindow.setIgnoreMouseEvents(desired);
}

function ensureCompareWindow() {
  if (compareWindow && !compareWindow.isDestroyed()) return compareWindow;
  compareWindow = createCompareWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    onBoundsChange: (bounds) => settingsStore.update({ compare: bounds })
  });
  watchRenderer(compareWindow, 'compare');
  compareWindow.on('closed', () => {
    compareWindow = null;
  });
  return compareWindow;
}

function closeCompareWindow() {
  if (!compareWindow || compareWindow.isDestroyed()) return;
  // Drop the captured items while hidden: no need to keep two parsed items and
  // their DOM cards resident between comparisons.
  try {
    compareWindow.webContents.send('nyxih:compare:reset');
  } catch {
    /* surface */
  }
  compareWindow.hide();
  overlay.setPassive();
  syncLensVisibility();
}

async function captureCompareItem({ forceGameFocus = true } = {}) {
  const game = settingsStore.get().gameProfile || 'poe1';
  try {
    let text = '';
    if (gameRunning) {
      // The compare window is focused when the button is clicked. Hand the game
      // focus back before synthesising Ctrl+C or nothing gets copied.
      if (forceGameFocus || !gameFocused) {
        await focusGame(game).catch(() => {});
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      const copied = await copyHoveredItem({
        restore: true,
        timeoutMs: 750,
        attempts: 2,
        settleMs: 60
      });
      if (!copied.ok) {
        return {
          ok: false,
          message:
            copied.reason === 'no-input'
              ? 'Input hook unavailable.'
              : 'Hover an item in game and try again.'
        };
      }
      text = copied.text;
    } else {
      text = await readClipboardText();
    }
    const parsed = parseItem(text, { game });
    if (!parsed.ok) {
      return {
        ok: false,
        message:
          parsed.reason === 'no-mods'
            ? 'That item has no mods.'
            : 'Clipboard is not an item.'
      };
    }
    return { ok: true, item: parsed.item };
  } catch (error) {
    return { ok: false, message: error.message };
  }
}

/**
 * Alt+E: first press opens compare and captures A, second press captures B.
 * The window is shown inactive, so the game keeps hover/focus.
 */
let compareCaptureInFlight = false;

async function openCompareAndCapture() {
  if (compareCaptureInFlight) {
    const busy = compareWindow && !compareWindow.isDestroyed() ? compareWindow : ensureCompareWindow();
    busy?.webContents.send('nyxih:compare:error', {
      message: 'Still capturing the previous item…'
    });
    return;
  }
  compareCaptureInFlight = true;
  try {
    const wasVisible = Boolean(
      compareWindow && !compareWindow.isDestroyed() && compareWindow.isVisible()
    );
    const win = ensureCompareWindow();
    if (!win || win.isDestroyed()) return;
    if (!overlay.isAttached() && typeof win.webContents.isLoading === 'function' && win.webContents.isLoading()) {
      // Standalone windows load compare.js asynchronously; wait before sending
      // the reset/item events or the first Alt+E can be lost.
      await new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
    }
    if (!wasVisible) {
      win.webContents.send('nyxih:compare:reset');
      revealWindow(win, { focus: false });
      overlay.reactivate();
    }
    const result = await captureCompareItem({ forceGameFocus: true });
    win.webContents.send(
      result.ok ? 'nyxih:compare:item' : 'nyxih:compare:error',
      result.ok ? { item: result.item } : { message: result.message }
    );
  } finally {
    compareCaptureInFlight = false;
  }
}

function pushTasksState() {
  if (!tasksWindow || tasksWindow.isDestroyed()) return;
  const state = campaignService ? campaignService.state() : null;
  if (state) {
    state.reviewUnlocked = Boolean(state.endgameSeen);
  }
  const serialized = JSON.stringify(state);
  // Focus transitions call applyMiniSurfaces() repeatedly. Pushing identical
  // campaign state re-rendered the guide (and refit the window) on every
  // alt-tab/second-monitor click, which looked like a refresh flash.
  if (serialized === lastTasksStateJson) return;
  lastTasksStateJson = serialized;
  tasksWindow.webContents.send('nyxih:campaign:changed', state);
}

function showTasks() {
  if (!gameRunning && !SMOKE) return;
  const win = ensureTasksWindow();
  if (!win || win.isDestroyed()) return;
  pushTasksState();
  // Already pinned: only refresh the content. Re-revealing/reactivating on
  // every focus blip made the guide look like it reloaded when clicking away.
  if (win.isVisible()) return;
  // Force a fresh frame before the first visible show; a hidden transparent
  // window can otherwise present an empty frame for a moment (a flash).
  try {
    win.webContents.invalidate();
  } catch {
    /* paint invalidation is best effort */
  }
  revealWindow(win, { focus: false });
  overlay.reactivate();
}

function hideTasks() {
  if (tasksWindow && !tasksWindow.isDestroyed()) tasksWindow.hide();
  clearGameBlurTimer();
  syncLensVisibility({ delayHide: 260 });
}

function showTimer() {
  if (!gameRunning && !SMOKE) return;
  if (!timerWindow || timerWindow.isDestroyed()) {
    timerWindow = createTimerWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ miniTimer: bounds }),
      anchor: iconWindow && !iconWindow.isDestroyed() ? iconWindow.getBounds() : null
    });
    watchRenderer(timerWindow, 'timer');
    timerWindow.on('closed', () => {
      timerWindow = null;
    });
  }
  try {
    timerWindow.webContents.send('nyxih:mini:state', mini.state());
  } catch {
    /* surface */
  }
  if (timerWindow.isVisible()) return;
  revealWindow(timerWindow, { focus: false });
  overlay.reactivate();
}

function hideTimer() {
  if (timerWindow && !timerWindow.isDestroyed()) timerWindow.hide();
}

/** Hotkey / Instant button: new timer in the default category, started, shown in the panel. */
function startInstantTimer() {
  const result = mini.command({ action: 'instant-timer' });
  if (!result || result.ok === false) return result;
  const state = mini.state();
  writeHotkeyDebug({
    event: 'timer-instant',
    timerId: result.timerId,
    presetId: state.activePresetId
  });
  // In game the mini window opens through applyMiniSurfaces(); outside the game
  // show the Stopwatch list so the new running timer is still visible.
  if (!gameRunning) openStopwatchView();
  return result;
}

function miniPanelActive() {
  return [companionWindow, priceWindow, noteWindow, regexPaletteWindow, compareWindow].some(
    (win) => win && !win.isDestroyed() && win.isVisible()
  );
}

/** Apply the two independent surfaces without touching the lens. */
function applyMiniSurfaces() {
  const state = mini.state();
  const active = gameRunning;
  const review = campaignService?.state?.();
  const reviewPending = Boolean(
    review?.ok &&
      review.endgameSeen &&
      !review.reminderDismissed &&
      Array.isArray(review.permanentMisses) &&
      review.permanentMisses.length
  );
  // Helper is a guide: it appears only when the current area has information
  // (campaign steps, hideout/town state) or a campaign review is pending.
  // Maps and unknown areas with no guide info show no Helper panel.
  const helperInfo = Boolean(review?.ok && review.hasInfo) || (SMOKE && smokeForceHelper);
  if (state.guideOn && active && (helperInfo || reviewPending)) showTasks();
  else hideTasks();
  // Default: normal interactive window, matching PoE Overlay's guide. Optional
  // setting: one cached window-level click-through toggle.
  applyTasksClickThrough(state.tasksClickThrough);
  // Stopwatch panel is its own user-controlled surface, independent of Helper.
  if (state.timerOn && active) showTimer();
  else hideTimer();
  pushMiniState();
}

function pushMiniState() {
  const state = mini.state();
  for (const win of [companionWindow, timerWindow, tasksWindow]) {
    if (!win || win.isDestroyed()) continue;
    try {
      win.webContents.send('nyxih:mini:state', state);
    } catch {
      /* surface */
    }
  }
}

function setTasksPinned(value) {
  // The old Mini button now controls the always-on area guide switch.
  mini.setGuide(Boolean(value));
  applyMiniSurfaces();
  broadcast();
  return snapshot();
}

function fitTasksWindow(height) {
  if (!tasksWindow || tasksWindow.isDestroyed()) return;
  const value = Math.round(Number(height));
  if (!Number.isFinite(value)) return;
  const [width] = tasksWindow.getSize();
  const [x, y] = tasksWindow.getPosition();
  const next = Math.max(140, Math.min(640, value));
  const bounds = tasksWindow.getBounds();
  if (bounds.height === next) return;
  tasksWindow.setBounds({ x, y, width, height: next });
}

/** Move the lens to a screen position, clamped to the display under the pointer. */
function moveIcon(position) {
  if (!iconWindow || iconWindow.isDestroyed() || !position) return;
  const x = Math.round(Number(position.x));
  const y = Math.round(Number(position.y));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const display = screen.getDisplayNearestPoint({ x: x + ICON_SIZE / 2, y: y + ICON_SIZE / 2 });
  const area = display.workArea;
  const nextX = Math.max(area.x, Math.min(x, area.x + area.width - ICON_SIZE));
  const nextY = Math.max(area.y, Math.min(y, area.y + area.height - ICON_SIZE));
  iconWindow.setPosition(nextX, nextY);
  // Keep the i toggle with the lens, but do not push the lens away from the
  // Helper while a drag is in progress.
  const dragging = Boolean(lensDrag || iconDomDrag || surfaceDrag);
  resolveLensGuideOverlap({ allowMoveLens: !dragging });
}

function toggleCompanion() {
  const now = Date.now();
  if (now - lastCompanionToggleAt < 300) return;
  lastCompanionToggleAt = now;
  if (!companionWindow || companionWindow.isDestroyed()) return;
  // A note/search/price panel can be focused while the Companion is still
  // technically visible underneath it. In that case the lens must bring the
  // Companion forward, not toggle it hidden (the "N does nothing after
  // opening a note" bug).
  const focused = BrowserWindow.getFocusedWindow();
  const otherPanelFocused =
    Boolean(focused) && focused !== companionWindow && focused !== iconWindow;
  if (companionWindow.isVisible() && !otherPanelFocused) {
    hideCompanion();
    return;
  }
  showCompanion();
  if (otherPanelFocused && companionWindow.isVisible() && !companionWindow.isFocused()) {
    companionWindow.focus();
  }
  writeHotkeyDebug({
    event: 'lens-toggle',
    otherPanelFocused,
    visible: companionWindow.isVisible(),
    focused: companionWindow.isFocused()
  });
}

/* ---------------- price popup ---------------- */

function ensurePriceWindow() {
  if (priceWindow && !priceWindow.isDestroyed()) return Promise.resolve(priceWindow);

  priceWindow = createPriceWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    onBoundsChange: (bounds) => settingsStore.update({ price: bounds })
  });
  watchRenderer(priceWindow, 'price');
  for (const event of ['move', 'focus', 'show']) priceWindow.on(event, keepLensOnTop);

  priceWindow.on('blur', () => {
    // Price popups stay pinned until their own X. Clicking the game/desktop
    // must not destroy a price the user is still reading.
  });
  priceWindow.on('closed', () => {
    priceWindow = null;
  });

  const loaded = new Promise((resolve) => {
    priceWindow.webContents.once('did-finish-load', () => resolve(priceWindow));
  });
  return loaded;
}

async function openPriceCheck(options = {}) {
  const win = await ensurePriceWindow();
  if (!win || win.isDestroyed()) return;
  // Drop the previous item immediately, before the clipboard/keyboard work.
  // Otherwise the old card stays on screen for the whole copy delay.
  if (win.isVisible()) win.hide();

  const settings = settingsStore.get();
  const fromScreen = Boolean(options.fromScreen);
  let itemText = typeof options.itemText === 'string' && options.itemText ? options.itemText : null;
  let copyFailed = false;

  // Copy first, show second. Showing the popup before the copy — even with
  // showInactive — can pull focus off the game, and the synthetic Ctrl+C then
  // lands nowhere. The screen path never touches the clipboard.
  const focused = BrowserWindow.getFocusedWindow();
  const ownWindow =
    focused && [iconWindow, companionWindow, tasksWindow, priceWindow].includes(focused);
  if (!fromScreen && !itemText && settings.trade && !SMOKE) {
    // On the normal Alt+D path the game is already foreground; calling the Win32
    // focus helper anyway costs ~100ms. Only focus when the watcher says the game
    // is not focused (or a Nyxih window is active, e.g. after Alt+S).
    let restored = { ok: false, skipped: false };
    try {
      restored =
        gameFocused && !ownWindow
          ? { ok: true, skipped: true }
          : await focusGame(settings.gameProfile);
    } catch (error) {
      restored = { ok: false, skipped: false, error: error.message };
    }
    writeHotkeyDebug({ event: 'focus-game', restored: restored.ok, skipped: Boolean(restored.skipped) });

    if (ownWindow) {
      // A Nyxih window was focused; blur it before sending Ctrl+C.
      focused.blur();
      await new Promise((resolve) => setTimeout(resolve, 120));
    }

    const started = Date.now();
    // Fast path: a real item copy lands in ~150 ms. Waiting 4 s + retry made a
    // no-item press feel hung. One or two short attempts is enough; if there is
    // no item, the window opens on the manual screen immediately afterwards.
    let captured = { ok: false, reason: 'copy-error', attempts: 0 };
    try {
      captured = await Promise.race([
        copyHoveredItem({
          restore: settings.trade.restoreClipboard !== false,
          timeoutMs: 350,
          attempts: 2,
          settleMs: 40
        }),
        // Must exceed copyHoveredItem's worst case: Alt-release wait + settle +
        // two copy attempts + retry wait. Otherwise the manual popup opens while
        // the copy is still running and later rewrites the clipboard.
        new Promise((resolve) => setTimeout(() => resolve({ ok: false, reason: 'timeout', attempts: 0 }), 2600))
      ]);
    } catch (error) {
      captured = { ok: false, reason: error.message || 'copy-error', attempts: 0 };
    }
    if (captured.ok) itemText = captured.text;
    else {
      copyFailed = true;
      if (!restored.ok) {
        options.errorText =
          options.errorText ||
          'Nyxih could not bring the game to the foreground. Click the game window, hover the item, and press the hotkey again.';
      }
    }
    writeCopyDebug({
      at: new Date().toISOString(),
      ok: captured.ok,
      reason: captured.reason || null,
      attempts: captured.attempts || 0,
      method: captured.method === undefined ? null : captured.method,
      elapsedMs: Date.now() - started,
      itemChars: captured.text ? captured.text.length : 0
    });
  }

  // Alt+D stays the exact clipboard path. Screen OCR is a deliberate Alt+S action.
  fitPriceWindow(win, copyFailed);
  const savedPrice = settingsStore.get().price || {};
  if (Number.isFinite(savedPrice.x) && Number.isFinite(savedPrice.y)) {
    const [width, height] = win.getSize();
    const restored = placeOnDisplay({ x: savedPrice.x, y: savedPrice.y, width, height });
    win.setPosition(restored.x, restored.y);
  } else {
    positionNearCursor(win);
  }

  // Send the item first and show only after the renderer has painted it, so the
  // window never appears empty and then re-draws (that read as "opening twice").
  const painted = new Promise((resolve) => {
    const done = () => {
      ipcMain.removeListener('nyxih:price-ready', done);
      resolve();
    };
    ipcMain.once('nyxih:price-ready', done);
    setTimeout(done, 600);
  });

  // A visible popup still shows the previous item until the renderer paints the
  // new one. It was hidden at the top of the hotkey; handing over the new item
  // now keeps the copy/search path unblocked.
  // Ownership and the first paint are independent waits; run them together so
  // the popup is not held back by another ~250 ms after painting finishes.
  const ownershipReady = Promise.race([
    ensureNativeOwnership(win),
    new Promise((resolve) => setTimeout(resolve, 250))
  ]);
  win.webContents.send('nyxih:price-begin', {
    itemText,
    copyFailed: copyFailed || (fromScreen && !itemText),
    errorText: options.errorText || null,
    fromScreen
  });
  writeHotkeyDebug({ event: 'begin-sent', itemChars: itemText ? itemText.length : 0, copyFailed });
  await Promise.all([painted, ownershipReady]);
  // Make sure the native owner is applied (and taskbar suppressed) before the
  // first visible frame; otherwise Windows can flash a taskbar entry for a frame.
  try {
    win.setSkipTaskbar(true);
  } catch {
    /* closing */
  }
  // Awakened/EE2 price widget opens inactive; the track area activates it when
  // the pointer enters. Taking focus here causes the game/overlay flicker.
  revealWindow(win, { focus: false });
  revealLens();
  externalFocusHold = 0;
  overlay.reactivate();
  // Do not call moveTop() here: on Windows it can activate the popup and take focus
  // from the game, which makes a second Alt+D fail to copy. alwaysOnTop already
  // keeps it above the game.
  writeHotkeyDebug({
    event: 'shown',
    visible: win.isVisible(),
    focused: win.isFocused(),
    top: win.isAlwaysOnTop(),
    bounds: win.getBounds()
  });
}

async function openSnipCheck() {
  writeHotkeyDebug({ event: 'fired', action: 'screenCheck' });
  let itemText = null;
  let errorText = null;
  try {
    // Alt+S is strictly the selected-area path. Never fall back to a full-screen
    // capture: that would read chat/UI outside the user's selection.
    itemText = await snip.readSnipItemText();
    writeHotkeyDebug({ event: 'snip-selected', chars: itemText ? itemText.length : 0 });
  } catch (snipError) {
    writeHotkeyDebug({ event: 'snip-error', error: snipError.message });
    errorText =
      `Selected area could not be read: ${snipError.message}. ` +
      'Select the item name, base type and modifiers together.';
  }
  await focusGame(settingsStore.get().gameProfile).catch(() => {});
  await openPriceCheck({ itemText: itemText || '', errorText, fromScreen: true });
}

function closePrice() {
  if (!priceWindow || priceWindow.isDestroyed()) return;
  clearGameBlurTimer();
  try {
    priceWindow.webContents.send('nyxih:price:reset');
  } catch {
    /* surface */
  }
  priceWindow.hide();
  overlay.setPassive();
  if (gameRunning && !gameFocused && externalFocusHold === 0) {
    void returnFocusToGame();
  }
  syncLensVisibility({ delayHide: 260 });
  applyMiniSurfaces();
}

/* ---------------- regex palette ---------------- */

function ensureRegexPalette() {
  if (regexPaletteWindow && !regexPaletteWindow.isDestroyed()) return regexPaletteWindow;
  regexPaletteWindow = createRegexPaletteWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    onBoundsChange: (bounds) => settingsStore.update({ regexPalette: bounds })
  });
  watchRenderer(regexPaletteWindow, 'regex-palette');
  for (const event of ['move', 'focus', 'show']) regexPaletteWindow.on(event, keepLensOnTop);
  regexPaletteWindow.on('closed', () => {
    regexPaletteWindow = null;
  });
  return regexPaletteWindow;
}

function closeRegexPalette() {
  if (!regexPaletteWindow || regexPaletteWindow.isDestroyed()) return;
  clearGameBlurTimer();
  regexPaletteWindow.hide();
  overlay.setPassive();
  // Explicit close returns to the game; outside clicks never reach this path.
  if (gameRunning && !gameFocused) {
    void returnFocusToGame();
  }
  syncLensVisibility({ delayHide: 220 });
  applyMiniSurfaces();
  broadcast();
}

function openRegexPalette() {
  if (!gameRunning) return;
  if (regexPaletteWindow && !regexPaletteWindow.isDestroyed() && regexPaletteWindow.isVisible()) {
    closeRegexPalette();
    return;
  }
  const win = ensureRegexPalette();
  const stored = settingsStore.get().regexPalette || {};
  if (!Number.isFinite(stored.x) || !Number.isFinite(stored.y)) positionNearCursor(win, 14);
  // Size for the actual library; long lists scroll inside the palette.
  const regexCount = library.list('regex').length;
  win.setBounds({ height: Math.min(720, Math.max(360, 90 + regexCount * 38)) });
  revealWindow(win, { focus: false });
  externalFocusHold = 0;
  overlay.reactivate();
  win.webContents.send('nyxih:regex:refresh');
  writeHotkeyDebug({ event: 'regex-palette' });
}

async function pasteRegex(id) {
  const entry = library.list('regex').find((item) => item.id === id);
  if (!entry) return { ok: false, reason: 'not-found' };
  const written = clipboard.writeText(entry.body);
  if (written && typeof written.then === 'function') await written;
  // Clicking the palette made it focused. Use OverlayController's focusTarget
  // path, exactly like Awakened's assertGameActive(); the Win32 focusGame helper
  // bypasses the overlay library and causes the host to hide, then re-show with
  // a DWM animation on the next click.
  await returnFocusToGame();
  await new Promise((resolve) => setTimeout(resolve, 70));
  sendCtrlF();
  await new Promise((resolve) => setTimeout(resolve, 55));
  const sent = sendCtrlV();
  writeHotkeyDebug({ event: 'regex-paste', name: entry.name, sent });
  // Paste needs the game foreground; restore only mouse interactivity afterwards.
  // The host stays non-activating, so PoE keeps 120 FPS.
  setTimeout(() => overlay.reactivate(), 140).unref?.();
  return { ok: sent, name: entry.name };
}

/* ---------------- native trade search ---------------- */

async function hasPoesessid() {
  try {
    return (await searchService.loginProfile()).loggedIn;
  } catch {
    return false;
  }
}

async function logoutTradeAccount() {
  try {
    const cookies = await session.defaultSession.cookies.get({});
    for (const cookie of cookies) {
      const domain = String(cookie.domain || '');
      if (!/(?:^|\.)pathofexile2?\.com$/i.test(domain)) continue;
      const url = `https://${String(cookie.domain || 'www.pathofexile.com').replace(/^\./, '')}${cookie.path || '/'}`;
      await session.defaultSession.cookies.remove(url, cookie.name);
    }
    for (const origin of ['https://www.pathofexile.com', 'https://pathofexile2.com']) {
      await session.defaultSession.clearStorageData({
        origin,
        storages: ['cookies', 'localstorage', 'sessionstorage', 'cachestorage']
      });
    }
  } catch {
    /* logout is best effort */
  }
  liveSearch.stopAll();
  return { loggedIn: false, account: '' };
}

function closeTradeLogin() {
  if (tradeLoginPoll) {
    clearInterval(tradeLoginPoll);
    tradeLoginPoll = null;
  }
  if (tradeLoginWindow && !tradeLoginWindow.isDestroyed()) tradeLoginWindow.close();
  tradeLoginWindow = null;
}

function restoreAfterTradeLogin() {
  overlay.showHost();
  if (gameRunning) {
    void returnFocusToGame();
  }
  if (searchWindow && !searchWindow.isDestroyed() && searchWindow.isVisible()) {
    searchWindow.showInactive();
  }
  syncLensVisibility();
  applyMiniSurfaces();
}

async function tradeLoginSucceeded(game = tradeLoginGame) {
  if (game === 'poe2') {
    try {
      return (await liveSearch.newSiteProfile()).loggedIn;
    } catch {
      return false;
    }
  }
  return hasPoesessid();
}

function openTradeLogin(game = 'poe1') {
  const target = game === 'poe2' ? 'poe2' : 'poe1';
  if (tradeLoginWindow && !tradeLoginWindow.isDestroyed()) {
    if (tradeLoginGame !== target) {
      tradeLoginGame = target;
      tradeLoginWindow.setTitle(target === 'poe2' ? 'Nyxih — Path of Exile 2 login' : 'Nyxih — Path of Exile login');
      tradeLoginWindow.loadURL(target === 'poe2' ? 'https://pathofexile2.com/login' : 'https://www.pathofexile.com/login');
      tradeLoginWindow.show();
      tradeLoginWindow.focus();
      return;
    } else {
      tradeLoginWindow.show();
      tradeLoginWindow.focus();
      return;
    }
  }
  tradeLoginGame = target;
  const isPoe2 = target === 'poe2';
  tradeLoginWindow = new BrowserWindow({
    width: 980,
    height: 760,
    minWidth: 700,
    minHeight: 500,
    alwaysOnTop: true,
    skipTaskbar: true,
    title: isPoe2 ? 'Nyxih — Path of Exile 2 login' : 'Nyxih — Path of Exile login',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });
  tradeLoginWindow.setAlwaysOnTop(true, 'screen-saver');
  const loginHostAllowed = (url) => {
    try {
      const host = new URL(url).hostname;
      return host === 'pathofexile.com' || host.endsWith('.pathofexile.com')
        || host === 'pathofexile2.com' || host.endsWith('.pathofexile2.com')
        || host === 'cloudflare.com' || host.endsWith('.cloudflare.com');
    } catch {
      return false;
    }
  };
  tradeLoginWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  tradeLoginWindow.webContents.on('will-navigate', (event, url) => {
    if (!loginHostAllowed(url)) event.preventDefault();
  });
  tradeLoginWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  // Do NOT replace Electron's stock user agent here. Cloudflare Turnstile
  // rejects a plain-Chrome UA that ships no matching client hints.
  tradeLoginWindow.loadURL(isPoe2 ? 'https://pathofexile2.com/login' : 'https://www.pathofexile.com/login');
  tradeLoginWindow.webContents.on('did-navigate', async (_event, url) => {
    writeHotkeyDebug({ event: 'login-navigate', url: String(url).slice(0, 160) });
    if (isPoe2) {
      let host = '';
      try { host = new URL(url).hostname; } catch { /* ignore */ }
      if (!host.endsWith('pathofexile2.com') || /\/login/i.test(url)) return;
    } else if (!/pathofexile\.com\/(?:account\/view-profile|my-account)/i.test(url)) {
      return;
    }
    if (await tradeLoginSucceeded(target)) {
      noteTradeLogin(target);
      closeTradeLogin();
    }
  });
  tradeLoginWindow.once('ready-to-show', () => {
    if (!tradeLoginWindow || tradeLoginWindow.isDestroyed()) return;
    tradeLoginWindow.show();
    tradeLoginWindow.focus();
  });
  tradeLoginWindow.on('closed', () => {
    const closedGame = tradeLoginGame;
    if (tradeLoginPoll) clearInterval(tradeLoginPoll);
    tradeLoginPoll = null;
    tradeLoginWindow = null;
    tradeLoginGame = 'poe1';
    restoreAfterTradeLogin();
    // If the user closed the window right after finishing login, make sure the
    // Trade Search header still learns about it.
    void tradeLoginSucceeded(closedGame).then((ok) => {
      if (ok) noteTradeLogin(closedGame);
    });
  });
  tradeLoginPoll = setInterval(async () => {
    if (!tradeLoginWindow || tradeLoginWindow.isDestroyed()) return;
    if (!(await tradeLoginSucceeded(tradeLoginGame))) return;
    try {
      await session.defaultSession.cookies.flushStore();
    } catch {
      /* persistence is best effort */
    }
    closeTradeLogin();
    noteTradeLogin(tradeLoginGame);
  }, 2000);
  tradeLoginPoll.unref?.();
}

function noteTradeLogin(game = 'poe1') {
  if (searchWindow && !searchWindow.isDestroyed() && searchWindow.isVisible()) {
    searchWindow.webContents.send('nyxih:trade-search:login-ok', { game });
  }
}

function getLiveSettings() {
  const stored = settingsStore.get().liveSearch || {};
  return {
    sound: stored.sound !== false,
    popup: stored.popup !== false
  };
}

function broadcastLiveSettings(settings = getLiveSettings()) {
  if (!searchWindow || searchWindow.isDestroyed()) return;
  try {
    searchWindow.webContents.send('nyxih:trade-search:live-settings', settings);
  } catch {
    /* window is going away */
  }
}

function livePopupSnapshot() {
  return {
    watch: livePopupWatch ? { ...livePopupWatch } : null,
    recent: livePopupRecent.map(popupRow),
    expanded: livePopupExpanded,
    settings: getLiveSettings()
  };
}

function sendLivePopupState() {
  if (!livePopupWindow || livePopupWindow.isDestroyed()) return;
  try {
    livePopupWindow.webContents.send('nyxih:live-popup:state', livePopupSnapshot());
  } catch {
    /* popup may be reloading/closing */
  }
}

function ensureLivePopupWindow() {
  if (livePopupWindow && !livePopupWindow.isDestroyed()) return livePopupWindow;
  livePopupWindow = createLivePopupWindow({
    preloadPath: PRELOAD,
    settings: settingsStore.get(),
    onBoundsChange: (bounds) => settingsStore.update({ livePopup: { x: bounds.x, y: bounds.y } })
  });
  livePopupWindow.on('closed', () => {
    livePopupWindow = null;
    livePopupShowPending = false;
    livePopupDrag = null;
    livePopupExpanded = false;
  });
  return livePopupWindow;
}

function resizeLivePopup() {
  if (!livePopupWindow || livePopupWindow.isDestroyed()) return;
  const bounds = livePopupWindow.getBounds();
  const display = screen.getDisplayNearestPoint({ x: bounds.x + 10, y: bounds.y + 10 });
  const height = Math.min(
    livePopupHeight(livePopupRecent.length, livePopupExpanded),
    display.workArea.height
  );
  const x = Math.max(display.workArea.x, Math.min(bounds.x, display.workArea.x + display.workArea.width - bounds.width));
  const y = Math.max(display.workArea.y, Math.min(bounds.y, display.workArea.y + display.workArea.height - height));
  if (bounds.height !== height || bounds.x !== x || bounds.y !== y) {
    livePopupWindow.setBounds({ x: Math.round(x), y: Math.round(y), width: bounds.width, height });
  }
}

function revealLivePopupWindow() {
  if (!livePopupWindow || livePopupWindow.isDestroyed()) return;
  resizeLivePopup();
  sendLivePopupState();
  void showNativeGameWindow(livePopupWindow);
}

function showLivePopup() {
  if (!getLiveSettings().popup) return;
  if (!livePopupWatch || livePopupWatch.status === 'stopped') return;
  const win = ensureLivePopupWindow();
  resizeLivePopup();
  if (win.webContents.isLoadingMainFrame?.()) {
    if (!livePopupShowPending) {
      livePopupShowPending = true;
      win.webContents.once('did-finish-load', () => {
        livePopupShowPending = false;
        if (livePopupWindow === win && !win.isDestroyed()) revealLivePopupWindow();
      });
    }
    return;
  }
  if (!win.isVisible()) {
    void showNativeGameWindow(win);
  }
  sendLivePopupState();
}

function hideLivePopup() {
  if (livePopupWindow && !livePopupWindow.isDestroyed() && livePopupWindow.isVisible()) {
    livePopupWindow.hide();
  }
}

function setLiveSetting(key, value) {
  if (key !== 'sound' && key !== 'popup') return getLiveSettings();
  const next = { ...getLiveSettings(), [key]: Boolean(value) };
  settingsStore.update({ liveSearch: next });
  broadcastLiveSettings(next);
  if (key === 'popup') {
    if (next.popup) showLivePopup();
    else {
      livePopupExpanded = false;
      hideLivePopup();
    }
  }
  sendLivePopupState();
  return next;
}

function setLivePopupExpanded(value) {
  livePopupExpanded = Boolean(value);
  if (livePopupWindow && !livePopupWindow.isDestroyed()) resizeLivePopup();
  sendLivePopupState();
  return { expanded: livePopupExpanded };
}

function sendLiveEvent(payload) {
  if (!payload) return;
  const watch = payload.watch || null;
  let watchChanged = false;
  if (watch) {
    if (watch.id !== livePopupWatch?.id) {
      livePopupRecent = [];
      livePopupExpanded = false;
      watchChanged = true;
    }
    if (payload.type === 'listings') {
      livePopupRecent = pickLatestHits(
        livePopupRecent,
        payload.listings || [],
        LIVE_POPUP_STORE_MAX
      );
    }
    livePopupWatch = watch;
    if (watch.status === 'stopped') {
      livePopupRecent = [];
      livePopupExpanded = false;
    }
  }
  if (searchWindow && !searchWindow.isDestroyed()) {
    try {
      searchWindow.webContents.send('nyxih:trade-search:live', payload);
    } catch {
      /* window is going away */
    }
  }
  if (!watch) return;
  if (watch.status === 'stopped') {
    hideLivePopup();
    sendLivePopupState();
    return;
  }
  if (payload.type === 'listings' || watchChanged) resizeLivePopup();
  if (getLiveSettings().popup) showLivePopup();
  else hideLivePopup();
  sendLivePopupState();
}

async function revealLiveListingInTrade(payload = {}) {
  const listingId = String(payload.listingId || '');
  const listing = livePopupRecent.find((entry) => String(entry.id) === listingId);
  if (!listing) return { ok: false, message: 'That live listing is no longer available.' };
  await openSearchWindow({
    liveListing: listing,
    liveWatch: livePopupWatch
      ? {
          id: livePopupWatch.id,
          game: livePopupWatch.game,
          league: livePopupWatch.league,
          searchId: livePopupWatch.searchId,
          label: livePopupWatch.label
        }
      : null
  });
  return { ok: true };
}

function handleLivePopupDrag(payload = {}) {
  if (!livePopupWindow || livePopupWindow.isDestroyed()) return;
  const phase = String(payload.phase || '');
  const point = { x: Number(payload.x), y: Number(payload.y) };
  const hasPoint = Number.isFinite(point.x) && Number.isFinite(point.y);
  if (phase === 'start') {
    const bounds = livePopupWindow.getBounds();
    const cursor = screen.getCursorScreenPoint();
    livePopupDrag = {
      winX: bounds.x,
      winY: bounds.y,
      startX: hasPoint ? point.x : cursor.x,
      startY: hasPoint ? point.y : cursor.y
    };
    return;
  }
  if (!livePopupDrag || (phase !== 'move' && phase !== 'end')) return;
  const cursor = hasPoint ? point : screen.getCursorScreenPoint();
  const bounds = livePopupWindow.getBounds();
  const targetX = livePopupDrag.winX + (cursor.x - livePopupDrag.startX);
  const targetY = livePopupDrag.winY + (cursor.y - livePopupDrag.startY);
  const display = screen.getDisplayNearestPoint({ x: targetX + bounds.width / 2, y: targetY + bounds.height / 2 });
  const area = display.workArea;
  const x = Math.max(area.x, Math.min(targetX, area.x + area.width - bounds.width));
  const y = Math.max(area.y, Math.min(targetY, area.y + area.height - bounds.height));
  livePopupWindow.setBounds({ x: Math.round(x), y: Math.round(y), width: bounds.width, height: bounds.height });
  if (phase === 'end') {
    const finalBounds = livePopupWindow.getBounds();
    settingsStore.update({ livePopup: { x: finalBounds.x, y: finalBounds.y } });
    livePopupDrag = null;
  }
}

function sendWhenReady(win, channel, payload) {
  if (!win || win.isDestroyed()) return;
  const send = () => {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  };
  if (typeof win.webContents.isLoadingMainFrame === 'function' && win.webContents.isLoadingMainFrame()) {
    win.webContents.once('did-finish-load', send);
  } else {
    send();
  }
}

async function openSearchWindow(payload = null) {
  if (!searchWindow || searchWindow.isDestroyed()) {
    searchWindowExpanded = false;
    searchWindowRestore = null;
    searchWindow = createSearchWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      // Keep the last normal size persisted; the expanded bounds are transient.
      onBoundsChange: (bounds) => {
        if (!searchWindowExpanded) settingsStore.update({ searchWindow: bounds });
      }
    });
    searchWindow.on('closed', () => {
      searchWindow = null;
      searchWindowExpanded = false;
      searchWindowRestore = null;
      liveSearch.stopAll();
    });
  }
  // Trade search is an in-game panel too; own it before the first visible frame
  // so Windows cannot flash a taskbar entry.
  await showNativeGameWindow(searchWindow);
  // Ask the surface to initialize only when it is first shown.
  sendWhenReady(searchWindow, 'nyxih:trade-search:open', payload);
}

async function openMarketWindow() {
  if (!marketWindow || marketWindow.isDestroyed()) {
    marketWindow = createMarketWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ marketWindow: bounds })
    });
    marketWindow.on('closed', () => {
      marketWindow = null;
    });
  }
  await showNativeGameWindow(marketWindow);
  sendWhenReady(marketWindow, 'nyxih:market:open');
  overlay.armActivationClick();
}

function servicesLogStatusSnapshot() {
  return servicesLogBridge
    ? servicesLogBridge.status()
    : { watching: false, path: null, error: null, afk: false };
}

/**
 * Services posting metadata: boss/trial option lists plus icon catalogs from
 * the cached trade static data. Icons resolve through nyxih-icon:// so the
 * standalone Services window can show real currency/bulk item art without
 * reaching the network from the renderer. Catalog data is cached per session;
 * the log status is always live.
 */
async function buildServicesMeta() {
  const log = servicesLogStatusSnapshot();
  if (servicesMetaCache) return { ...servicesMetaCache, log };
  const cacheDir = path.join(app.getPath('userData'), 'cache');
  const meta = {
    bosses: BOSS_GROUPS,
    trials: TRIAL_GROUPS,
    currencies: { poe2: [], poe1: [] },
    bulkItems: { poe2: [], poe1: [] }
  };
  for (const game of ['poe2', 'poe1']) {
    try {
      const [resolvedIcons, staticData] = await Promise.all([
        loadCurrencyIcons({ cacheDir, game, cacheOnly: true }).catch(() => null),
        loadStaticData({ cacheDir, game }).catch(() => null)
      ]);
      if (!resolvedIcons || !staticData) continue;
      const currencies = [];
      for (const def of CURRENCY_DEFS) {
        if (def.code === 'free') {
          currencies.push({ code: def.code, label: def.label, icon: null });
          continue;
        }
        const id = currencyId(def, staticData.ids || {});
        const icon = id ? resolvedIcons[id] || null : null;
        if (icon) currencies.push({ code: def.code, label: def.label, icon });
      }
      meta.currencies[game] = currencies;
      const bulkItems = [];
      for (const [id, name] of Object.entries(staticData.names || {})) {
        const icon = resolvedIcons[id];
        if (icon) bulkItems.push({ id, name, icon });
      }
      bulkItems.sort((a, b) => a.name.localeCompare(b.name));
      meta.bulkItems[game] = mergeBeastBulkItems(game, bulkItems);
    } catch {
      /* missing cache/network leaves text-only fallbacks */
    }
  }
  servicesMetaCache = meta;
  return { ...meta, log };
}

/* ---------- incoming request popup (standalone, works with Services closed) ---------- */

const INCOMING_POPUP_MARGIN = 18;

function demoIncomingRequestState() {
  return {
    id: 'req-in-1',
    code: 'NX-7K3F2A',
    buyerAccount: 'AstraVale',
    buyerCharacter: 'Astra',
    buyerClass: 'Deadeye',
    buyerLevel: 88,
    listingId: 'l-own',
    listingTitle: 'T16 Waystone carry — 5 runs',
    displayPrice: '30 Chaos',
    summary: 'Map carry — T16 Waystones (5 runs) — 30 Chaos',
    priceAmount: 30,
    priceCurrency: 'chaos',
    game: 'poe2',
    message: 'Ready when you are — I can join right now.',
    status: 'pending',
    sellerDone: false,
    declineMessage: '',
    createdAtLabel: 'just now'
  };
}

if (!incomingRequestState) incomingRequestState = demoIncomingRequestState();

function incomingDeclineWhisper(state = incomingRequestState) {
  return `/w ${state.buyerCharacter} Your request for "${state.listingTitle}" was declined.`;
}

/** Full preview state for the Services request desk. */
function incomingStateForServices(state = incomingRequestState) {
  return {
    id: state.id,
    code: state.code,
    buyerAccount: state.buyerAccount,
    buyerCharacter: state.buyerCharacter,
    buyerClass: state.buyerClass,
    buyerLevel: state.buyerLevel,
    listingId: state.listingId,
    summary: state.summary,
    priceAmount: state.priceAmount,
    priceCurrency: state.priceCurrency,
    game: state.game,
    message: state.message,
    status: state.status,
    sellerDone: Boolean(state.sellerDone),
    declineMessage: state.declineMessage || '',
    createdAtLabel: state.createdAtLabel
  };
}

/** Minimal data rendered by the standalone bottom-centre popup window. */
function incomingPopupData(state = incomingRequestState) {
  return {
    buyerCharacter: state.buyerCharacter,
    listingTitle: state.listingTitle,
    displayPrice: state.displayPrice,
    declineMessage: state.declineMessage || incomingDeclineWhisper(state),
    code: state.code
  };
}

function sendIncomingStateToServices() {
  if (!servicesWindow || servicesWindow.isDestroyed()) return;
  try {
    servicesWindow.webContents.send('nyxih:services:incoming-state', incomingStateForServices());
  } catch {
    /* window is closing */
  }
}

function hideIncomingRequestWindow() {
  if (!incomingRequestWindow || incomingRequestWindow.isDestroyed()) return;
  try {
    incomingRequestWindow.hide();
  } catch {
    /* closing */
  }
}

function repositionIncomingRequestWindow() {
  if (!incomingRequestWindow || incomingRequestWindow.isDestroyed()) return;
  try {
    const bounds = incomingRequestWindow.getBounds();
    const area = screen.getPrimaryDisplay().workArea;
    incomingRequestWindow.setBounds({
      x: Math.round(area.x + (area.width - bounds.width) / 2),
      y: Math.round(area.y + area.height - bounds.height - INCOMING_POPUP_MARGIN),
      width: bounds.width,
      height: bounds.height
    });
  } catch {
    /* display query unavailable */
  }
}

async function openIncomingRequestWindow({ reset = false } = {}) {
  if (reset || !['pending', 'seen'].includes(incomingRequestState.status)) {
    incomingRequestState = demoIncomingRequestState();
    sendIncomingStateToServices();
  }
  if (!incomingRequestWindow || incomingRequestWindow.isDestroyed()) {
    incomingRequestWindow = createIncomingRequestWindow({ preloadPath: PRELOAD });
    incomingRequestWindow.on('closed', () => {
      incomingRequestWindow = null;
    });
  }
  repositionIncomingRequestWindow();
  const sendData = () => {
    if (!incomingRequestWindow || incomingRequestWindow.isDestroyed()) return;
    incomingRequestWindow.webContents.send('nyxih:incoming-request:data', incomingPopupData());
  };
  if (incomingRequestWindow.webContents.isLoading()) {
    incomingRequestWindow.webContents.once('did-finish-load', sendData);
  } else {
    sendData();
  }
  await showNativeGameWindow(incomingRequestWindow);
  return incomingRequestWindow;
}

function handleIncomingRequestAction(payload = {}) {
  const action = String(payload.action || '');
  if (action !== 'invite' && action !== 'decline') {
    hideIncomingRequestWindow();
    return true;
  }
  if (!['pending', 'seen'].includes(incomingRequestState.status)) {
    hideIncomingRequestWindow();
    return true;
  }
  let message = '';
  if (action === 'invite') {
    message = `/invite ${incomingRequestState.buyerCharacter}`;
    incomingRequestState = {
      ...incomingRequestState,
      status: 'invited',
      sellerDone: false,
      declineMessage: ''
    };
  } else {
    message = incomingDeclineWhisper();
    incomingRequestState = {
      ...incomingRequestState,
      status: 'declined',
      sellerDone: false,
      declineMessage: message
    };
  }
  hideIncomingRequestWindow();
  if (servicesWindow && !servicesWindow.isDestroyed()) {
    try {
      servicesWindow.webContents.send('nyxih:services:incoming-action', {
        action,
        message,
        state: incomingStateForServices()
      });
    } catch {
      /* window is closing; state stays in main for the next open */
    }
  }
  return true;
}

/** Full request-desk buttons keep the standalone popup and main state in sync. */
function syncIncomingFromServices(patch = {}) {
  if (!patch || typeof patch !== 'object') return;
  const allowed = [
    'id',
    'code',
    'buyerAccount',
    'buyerCharacter',
    'buyerClass',
    'buyerLevel',
    'listingId',
    'summary',
    'priceAmount',
    'priceCurrency',
    'game',
    'message',
    'status',
    'sellerDone',
    'declineMessage',
    'createdAtLabel'
  ];
  const next = { ...incomingRequestState };
  for (const key of allowed) {
    if (key in patch) next[key] = patch[key];
  }
  if (!next.declineMessage && next.status === 'declined') {
    next.declineMessage = incomingDeclineWhisper(next);
  }
  incomingRequestState = next;
  hideIncomingRequestWindow();
}

async function openServicesWindow(payload = {}) {
  servicesLogBridge?.restartIfNeeded();
  if (!servicesWindow || servicesWindow.isDestroyed()) {
    servicesWindow = createServicesWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ servicesWindow: bounds })
    });
    servicesWindow.on('closed', () => {
      servicesWindow = null;
    });
  }
  await showNativeGameWindow(servicesWindow);
  sendWhenReady(servicesWindow, 'nyxih:services:open', payload || {});
  overlay.armActivationClick();
}

function closeServicesWindow() {
  if (!servicesWindow || servicesWindow.isDestroyed()) return;
  servicesWindow.hide();
  overlay.releaseHostFocus();
  if (gameRunning) {
    void returnFocusToGame();
  }
  syncLensVisibility();
}

function closeMarketWindow() {
  if (!marketWindow || marketWindow.isDestroyed()) return;
  marketWindow.hide();
  overlay.releaseHostFocus();
  if (gameRunning) {
    void returnFocusToGame();
  }
  syncLensVisibility();
}

async function openMarketFavorites() {
  if (!marketFavoritesWindow || marketFavoritesWindow.isDestroyed()) {
    marketFavoritesWindow = createMarketFavoritesWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ marketFavorites: bounds })
    });
    marketFavoritesWindow.on('closed', () => {
      marketFavoritesWindow = null;
    });
  }
  await showNativeGameWindow(marketFavoritesWindow);
  sendWhenReady(marketFavoritesWindow, 'nyxih:market:favorites-open');
}

function closeMarketFavorites() {
  if (marketFavoritesWindow && !marketFavoritesWindow.isDestroyed()) marketFavoritesWindow.hide();
}

async function openRegexBuilderWindow() {
  if (!regexBuilderWindow || regexBuilderWindow.isDestroyed()) {
    regexBuilderWindow = createRegexBuilderWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ regexBuilder: bounds })
    });
    regexBuilderWindow.on('closed', () => {
      regexBuilderWindow = null;
    });
  }
  await showNativeGameWindow(regexBuilderWindow);
}

function closeRegexBuilderWindow() {
  if (regexBuilderWindow && !regexBuilderWindow.isDestroyed()) regexBuilderWindow.hide();
}

function closeSearchWindow({ focusGame = true } = {}) {  if (!searchWindow || searchWindow.isDestroyed()) return;
  // A login window is a deliberate external foreground window. Do not pull
  // focus back to the game while the user is logging in.
  if (tradeLoginWindow && !tradeLoginWindow.isDestroyed()) focusGame = false;
  searchWindowExpanded = false;
  searchWindowRestore = null;
  searchWindow.hide();
  overlay.releaseHostFocus();
  if (focusGame && gameRunning) {
    void returnFocusToGame();
  }
  syncLensVisibility();
  applyMiniSurfaces();
}

function windowControl(action) {
  if (searchWindow && !searchWindow.isDestroyed() && searchWindow.isVisible()) {
    if (action === 'close' || action === 'minimize') {
      closeSearchWindow();
      return true;
    }
    if (action === 'maximize') {
      const current = searchWindow.getBounds();
      const area = screen.getDisplayNearestPoint({
        x: current.x + Math.round(current.width / 2),
        y: current.y + Math.round(current.height / 2)
      }).workArea;
      const next = toggleSearchWindow({
        current,
        stored: settingsStore.get().searchWindow || null,
        area,
        restore: searchWindowRestore,
        expanded: searchWindowExpanded
      });
      searchWindowExpanded = next.expanded;
      searchWindowRestore = next.restore;
      searchWindow.setBounds(next.bounds);
      return true;
    }
  }
  const win = BrowserWindow.getFocusedWindow() || null;
  if (!win || win.isDestroyed()) return false;
  if (action === 'minimize') win.minimize();
  else if (action === 'maximize') {
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  } else if (action === 'close') {
    win.hide();
  }
  return true;
}

/* ---------------- hotkeys ---------------- */

/**
 * Hotkey trace. "Alt+D does nothing" has three very different causes — the shortcut
 * never registered, it fired but the window failed, or it fired and the window opened
 * without being visible — and this file tells them apart.
 */
function writeOverlayDebug(entry) {
  if (SMOKE) return;
  try {
    const cursor = screen.getCursorScreenPoint();
    const hit = overlay.isAttached() ? overlay.surfaceAtPoint(cursor.x, cursor.y, true) : null;
    const file = path.join(app.getPath('userData'), 'overlay-debug.log');
    fs.appendFileSync(
      file,
      `${JSON.stringify({
        at: new Date().toISOString(),
        gameRunning,
        gameFocused,
        cursor,
        hit: hit ? hit.name : null,
        ...overlay.debugState(),
        ...entry
      })}\n`,
      'utf8'
    );
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    if (lines.length > 400) fs.writeFileSync(file, `${lines.slice(-400).join('\n')}\n`, 'utf8');
  } catch {
    /* diagnostics must never break the app */
  }
}

function writeHotkeyDebug(entry) {  if (SMOKE) return;
  try {
    const file = path.join(app.getPath('userData'), 'hotkey-debug.log');
    fs.appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, 'utf8');
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    if (lines.length > 300) fs.writeFileSync(file, `${lines.slice(-300).join('\n')}\n`, 'utf8');
  } catch {
    /* diagnostics must never break the app */
  }
}

function unsafeShiftHotkey(accelerator) {
  const parts = String(accelerator || '').split('+');
  const key = parts[parts.length - 1] || '';
  const strong = parts.some((part) => part === 'Control' || part === 'Alt' || part === 'Super');
  return !strong && parts.includes('Shift') && (key.length === 1 || key === 'Space');
}

/** Shift + letter/number is a typing combination; migrate it instead of firing globally. */
function migrateUnsafeHotkeys() {
  const hotkeys = { ...(settingsStore.get().hotkeys || {}) };
  let changed = false;
  for (const [action, accelerator] of Object.entries(hotkeys)) {
    if (!unsafeShiftHotkey(accelerator)) continue;
    const candidate = `Control+${accelerator}`;
    if (Object.entries(hotkeys).some(([name, value]) => name !== action && value === candidate)) continue;
    hotkeys[action] = candidate;
    changed = true;
  }
  if (changed) {
    settingsStore.update({ hotkeys });
    writeHotkeyDebug({ event: 'hotkey-migrated', hotkeys });
  }
  return changed;
}

async function runCustomHotkey(entry) {
  if (!entry || !entry.command) return;
  writeHotkeyDebug({ event: 'custom-hotkey', name: entry.name, chars: entry.command.length });
  try {
    const settings = settingsStore.get();
    const restored = await focusGame(settings.gameProfile).catch(() => ({ ok: false }));
    writeHotkeyDebug({ event: 'custom-focus', name: entry.name, restored: Boolean(restored?.ok) });
    // Let the game settle after focus before opening chat.
    await new Promise((resolve) => setTimeout(resolve, 140));
    const result = await sendChatCommand(entry.command);
    writeHotkeyDebug({
      event: 'custom-sent',
      name: entry.name,
      ok: Boolean(result?.ok),
      reason: result?.reason || null
    });
  } catch (error) {
    writeHotkeyDebug({ event: 'custom-error', name: entry.name, error: error.message });
  }
}

/**
 * One shared action map for global hotkeys and the startup smoke check.
 * Keeping it in one place means the smoke exercises the same handler as the
 * real accelerator.
 */
const HOTKEY_ACTIONS = {
  toggleClickThrough: () => setClickThrough(!clickThrough),
  toggleVisibility: toggleCompanion,
  refresh: () => companionWindow?.webContents.send('nyxih:refresh'),
  priceCheck: () => {
    writeHotkeyDebug({ event: 'fired', action: 'priceCheck' });
    openPriceCheck().catch((error) => writeHotkeyDebug({ event: 'fired-error', error: error.message }));
  },
  compareItems: () => {
    writeHotkeyDebug({ event: 'fired', action: 'compareItems' });
    openCompareAndCapture().catch((error) =>
      writeHotkeyDebug({ event: 'fired-error', error: error.message })
    );
  },
  screenCheck: () => {
    openSnipCheck().catch((error) => writeHotkeyDebug({ event: 'fired-error', error: error.message }));
  },
  tradeSearch: () => {
    if (searchWindow && !searchWindow.isDestroyed() && searchWindow.isVisible()) closeSearchWindow();
    else openSearchWindow();
  },
  regexSearch: () => openRegexPalette(),
  toggleGuide: () => {
    writeHotkeyDebug({ event: 'fired', action: 'toggleGuide' });
    toggleMiniGuide();
  },
  timerInstant: () => {
    writeHotkeyDebug({ event: 'fired', action: 'timerInstant' });
    startInstantTimer();
  },
  timerOpen: () => {
    writeHotkeyDebug({ event: 'fired', action: 'timerOpen' });
    openStopwatchView();
  }
};
function runHotkeyAction(action) {
  const run = HOTKEY_ACTIONS[action];
  if (typeof run !== 'function') return false;
  run();
  return true;
}

function registerHotkeys() {
  if (hotkeyCaptureActive) {
    // The renderer is recording a new combination. Do not let existing global
    // shortcuts swallow that keypress or fire their actions.
    lastHotkeySignature = null;
    return;
  }
  const settings = settingsStore.get();
  const hotkeys = settings.hotkeys;
  const customHotkeys = Array.isArray(settings.customHotkeys) ? settings.customHotkeys : [];
  const signature = JSON.stringify({ hotkeys, customHotkeys });

  if (signature === lastHotkeySignature && hotkeyFailures.length === 0) {
    broadcast();
    return;
  }
  lastHotkeySignature = signature;

  globalShortcut.unregisterAll();
  hotkeyFailures = [];

  const actions = HOTKEY_ACTIONS;

  for (const [action, accelerator] of Object.entries(hotkeys)) {
    const run = actions[action];
    if (!run || !accelerator) continue;
    if (unsafeShiftHotkey(accelerator)) {
      hotkeyFailures.push({ action, accelerator, error: 'Shift + letter is a typing shortcut' });
      writeHotkeyDebug({ event: 'register', action, accelerator, ok: false, error: 'typing shortcut' });
      continue;
    }
    try {
      const ok = globalShortcut.register(accelerator, run);
      writeHotkeyDebug({ event: 'register', action, accelerator, ok });
      if (!ok) {
        hotkeyFailures.push({ action, accelerator, error: 'already in use' });
      }
    } catch (error) {
      writeHotkeyDebug({ event: 'register', action, accelerator, ok: false, error: error.message });
      hotkeyFailures.push({ action, accelerator, error: error.message });
    }
  }

  for (const entry of customHotkeys) {
    if (!entry?.accelerator || !entry?.command) continue;
    const action = `custom:${entry.id}`;
    try {
      const ok = globalShortcut.register(entry.accelerator, () => {
        runCustomHotkey(entry).catch(() => {});
      });
      writeHotkeyDebug({
        event: 'register',
        action,
        accelerator: entry.accelerator,
        ok,
        custom: true
      });
      if (!ok) {
        hotkeyFailures.push({ action, accelerator: entry.accelerator, error: 'already in use' });
      }
    } catch (error) {
      writeHotkeyDebug({
        event: 'register',
        action,
        accelerator: entry.accelerator,
        ok: false,
        custom: true,
        error: error.message
      });
      hotkeyFailures.push({ action, accelerator: entry.accelerator, error: error.message });
    }
  }

  if (hotkeyFailures.length) console.warn('[nyxih] hotkey conflicts:', hotkeyFailures);
  if (hotkeyFailures.length && !hotkeyRetryPending) {
    // A previous Nyxih instance can still own the OS registration for a moment
    // during restart. Retry once after it has exited.
    hotkeyRetryPending = true;
    setTimeout(() => {
      hotkeyRetryPending = false;
      if (!hotkeyFailures.length) return;
      lastHotkeySignature = null;
      registerHotkeys();
    }, 1800).unref?.();
  }
  broadcast();
}

let hotkeyCaptureTarget = null;
let hotkeyCaptureUnsubscribe = null;

function emitHotkeyCapture(result) {
  try {
    companionWindow?.webContents.send('nyxih:hotkeys:captured', result);
  } catch {
    /* renderer gone */
  }
}

function endHotkeyCapture(result = null) {
  if (!hotkeyCaptureActive) return;
  hotkeyCaptureActive = false;
  hotkeyCaptureTarget = null;
  if (hotkeyCaptureTimer) clearTimeout(hotkeyCaptureTimer);
  hotkeyCaptureTimer = null;
  if (hotkeyCaptureUnsubscribe) hotkeyCaptureUnsubscribe();
  hotkeyCaptureUnsubscribe = null;
  lastHotkeySignature = null;
  registerHotkeys();
  if (result) emitHotkeyCapture(result);
}

function handleCapturedKey(event) {
  if (!hotkeyCaptureActive || !hotkeyCaptureTarget) return;
  const { UiohookKey } = require('uiohook-napi');
  if (event.keycode === UiohookKey.Escape && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
    endHotkeyCapture({ ok: false, canceled: true, target: hotkeyCaptureTarget });
    return;
  }
  const accelerator = acceleratorFromUiohook(event);
  if (!accelerator) return;
  if (!event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
    emitHotkeyCapture({ ok: false, message: 'Use at least one modifier key.', target: hotkeyCaptureTarget });
    return;
  }

  const settings = settingsStore.get();
  const target = hotkeyCaptureTarget;
  const builtIns = settings.hotkeys || {};
  const custom = Array.isArray(settings.customHotkeys) ? settings.customHotkeys : [];
  let conflict = null;
  if (target.kind === 'builtin') {
    conflict = Object.entries(builtIns).find(([action, value]) => action !== target.action && value === accelerator);
    if (!conflict) {
      const hit = custom.find((entry) => entry.accelerator === accelerator);
      if (hit) conflict = [hit.name, accelerator];
    }
  } else {
    conflict = Object.entries(builtIns).find(([, value]) => value === accelerator);
    if (!conflict) {
      const hit = custom.find((entry) => entry.id !== target.id && entry.accelerator === accelerator);
      if (hit) conflict = [hit.name, accelerator];
    }
  }
  if (conflict) {
    endHotkeyCapture({
      ok: false,
      message: `${accelerator} is already used by ${conflict[0]}.`,
      target
    });
    return;
  }

  try {
    if (target.kind === 'builtin') {
      settingsStore.update({ hotkeys: { [target.action]: accelerator } });
    } else {
      const next = custom.map((entry) =>
        entry.id === target.id ? { ...entry, accelerator } : entry
      );
      settingsStore.update({ customHotkeys: next });
    }
  } catch (error) {
    endHotkeyCapture({ ok: false, message: error.message, target });
    return;
  }
  // Keep capture active through the settings update so registerHotkeys() does
  // not fire on the old combination; endHotkeyCapture re-registers the new one.
  endHotkeyCapture({ ok: true, accelerator, target });
}

function setHotkeyCapture(active, target = null) {
  if (active) {
    if (!target || (target.kind !== 'builtin' && target.kind !== 'custom')) return;
    hotkeyCaptureTarget = target;
    hotkeyCaptureActive = true;
    globalShortcut.unregisterAll();
    if (!hotkeyCaptureUnsubscribe) hotkeyCaptureUnsubscribe = onKeyDown(handleCapturedKey);
    if (hotkeyCaptureTimer) clearTimeout(hotkeyCaptureTimer);
    hotkeyCaptureTimer = setTimeout(() => {
      hotkeyCaptureTimer = null;
      endHotkeyCapture({ ok: false, canceled: true, target });
    }, 30_000);
    hotkeyCaptureTimer.unref?.();
  } else if (hotkeyCaptureActive) {
    endHotkeyCapture({ ok: false, canceled: true, target: hotkeyCaptureTarget });
  }
}

ipcMain.on('nyxih:hotkeys:capture', (_event, payload) => {
  if (payload && typeof payload === 'object' && payload.active) {
    setHotkeyCapture(true, payload.target);
  } else {
    setHotkeyCapture(false);
  }
});

/* ---------------- boot ---------------- */

function watchRenderer(win, label) {
  win.webContents.on('preload-error', (_event, preloadPath, error) => {
    reportRendererError({ type: 'preload', label, preloadPath, message: error.message, stack: error.stack });
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    reportRendererError({ type: 'render-process-gone', label, ...details });
  });
  win.webContents.on('did-fail-load', (_event, code, description) => {
    reportRendererError({ type: 'did-fail-load', label, code, description });
  });
  win.webContents.on('console-message', (...args) => {
    const [event, level, message] = args;
    const text = typeof message === 'string' ? message : event?.message;
    const severity = typeof level === 'number' ? level : event?.level;
    if (severity === 'error' || severity === 3 || severity >= 2) {
      console.error(`[renderer:${label}]`, text);
      reportRendererError({ type: 'console', label, message: text });
    }
  });
}

let shuttingDown = false;

function shutdownCleanly() {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    liveSearch.stopAll();
  } catch {
    /* live sockets */
  }
  try {
    if (cursorPollTimer) clearInterval(cursorPollTimer);
    if (overlayDebugTimer) clearInterval(overlayDebugTimer);
    cursorPollTimer = null;
    overlayDebugTimer = null;
  } catch {
    /* timers */
  }
  try {
    overlay.stopNativeHitTest();
  } catch {
    /* hit-test bridge */
  }
  try {
    mini.shutdown();
  } catch {
    /* stopwatch */
  }
  try {
    if (tasksWindow && !tasksWindow.isDestroyed()) tasksWindow.destroy();
  } catch {
    /* closing is best effort */
  }
  try {
    if (timerWindow && !timerWindow.isDestroyed()) timerWindow.destroy();
  } catch {
    /* closing is best effort */
  }
  try {
    campaignService?.stop();
  } catch {
    /* stopping is best effort */
  }
  try {
    servicesLogBridge?.stop();
  } catch {
    /* stopping is best effort */
  }
  try {
    protocol.unhandle('nyxih-icon');
  } catch {
    /* not registered */
  }
  try {
    require('./trade/icon-store').flushManifests();
  } catch {
    /* best effort */
  }
}

let quitRequested = false;

/** Tray/menu Exit: shutdown may race with game-owned windows; force exit as a fallback. */
function quitNyxih(reason = 'tray', exitCode = 0) {
  if (quitRequested) return;
  quitRequested = true;
  writeHotkeyDebug({ event: 'quit-requested', reason });
  try {
    shutdownCleanly();
  } catch (error) {
    writeHotkeyDebug({ event: 'quit-shutdown-error', error: error.message || String(error) });
  }
  try {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.close();
    }
  } catch {
    /* closing is best effort */
  }
  try {
    app.quit();
  } catch {
    /* forced below */
  }
  // A game-owned window or a stuck native helper must never keep Nyxih alive
  // after the user chose Exit.
  const timer = setTimeout(() => {
    writeHotkeyDebug({ event: 'quit-force-exit' });
    app.exit(exitCode);
  }, 900);
  timer.unref?.();
}

function registerIconProtocol() {  const { iconsDir } = require('./trade/icon-store');
  protocol.handle('nyxih-icon', async (request) => {
    try {
      const parsed = new URL(request.url);
      const name = path.basename(decodeURIComponent(parsed.pathname));
      if (!/^[a-z0-9._-]+\.png$/i.test(name)) return new Response('bad request', { status: 400 });
      const target =
        parsed.hostname === 'base'
          ? path.join(app.getAppPath(), 'data', 'poe2', 'base-icons', name)
          : path.join(iconsDir(path.join(app.getPath('userData'), 'cache')), name);
      const data = await fs.promises.readFile(target);
      return new Response(data, {
        headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' }
      });
    } catch (error) {
      console.error('[nyxih-icon] failed', request.url, error.message);
      return new Response('not found', { status: 404 });
    }
  });
}

app.on('before-quit', shutdownCleanly);

function startCursorPoll() {
  if (cursorPollTimer) return;
  // Windows can silently drop low-level mouse-hook events while a fullscreen
  // game is rendering. This is the independent fallback that keeps the DOM
  // surface hit-testing alive: poll the real cursor and reassert the correct
  // click-through state even if the global hook goes stale.
  cursorPollTimer = setInterval(() => {
    // Low-level mouse-up events can be dropped while a fullscreen game renders.
    // A stale gesture then eats the next click or keeps dragging a surface.
    if ((lensDrag || surfaceDrag) && Date.now() - lastButtonProbeAt > 200) {
      lastButtonProbeAt = Date.now();
      overlay.isLeftButtonDown().then((down) => {
        if (down) return;
        const pendingLens = lensDrag && lensDrag.verifying && !lensDrag.allowed ? lensDrag : null;
        const lensClick = Boolean(lensDrag && !lensDrag.moved && !pendingLens);
        const lensMoved = Boolean(lensDrag && lensDrag.moved && !pendingLens);
        if (pendingLens) {
          // Wait for the click-time hit test; it decides on release.
          pendingLens.released = true;
          pendingLens.lastCursor = screen.getCursorScreenPoint();
          writeHotkeyDebug({ event: 'lens-up-pending', moved: pendingLens.moved, via: 'poll' });
        } else {
          lensDrag = null;
          if (lensClick) toggleCompanion();
          if (lensMoved) resolveLensGuideOverlap();
        }
        surfaceDrag = null;
        overlay.setShapeSuppressed(false);
      }).catch(() => {});
    }
    if (lensDrag && !surfaceDrag) {
      const cursor = screen.getCursorScreenPoint();
      const dx = cursor.x - lensDrag.startX;
      const dy = cursor.y - lensDrag.startY;
      lensDrag.lastCursor = cursor;
      if (lensDrag.moved || Math.hypot(dx, dy) >= 12) {
        lensDrag.moved = true;
        if (!lensDrag.verifying || lensDrag.allowed) {
          moveIcon({ x: Math.round(lensDrag.winX + dx), y: Math.round(lensDrag.winY + dy) });
        }
      }
    }
    if (!overlay.isAttached() || overlay.isDomDragging()) return;
    if (captureSuspended || captureFrontActive) return;
    if (surfaceDrag) {
      updateSurfaceDrag(screen.getCursorScreenPoint());
      return;
    }
    // Another app / file picker owns the foreground. Keep the host transparent;
    // do not let a stale interactive state block the desktop.
    if (externalFocusHold > 0) {
      overlay.setPassive();
      return;
    }
    const cursor = screen.getCursorScreenPoint();
    const hit = overlay.surfaceAtPoint(cursor.x, cursor.y, true);
    // Arm body passthrough before any focus self-heal returns, otherwise a
    // focused overlay can leave the guide interactive indefinitely.
    if (guideClickThroughAt(cursor, hit)) {
      setGuidePassthrough(true);
      if (overlay.isOverlayFocused() && !overlay.isTextFocusActive()) {
        overlay.setPassive({ focusGame: true });
      }
      return;
    }
    // Last-resort focus self-heal: the host must only own foreground while a
    // text field is being edited. If focus is left behind after a blur/missed
    // IPC, release it and give the game foreground back.
    if (overlay.isOverlayFocused() && !overlay.isTextFocusActive() && !nyxihPanelsOpen()) {
      overlay.setPassive({ focusGame: true });
      return;
    }
    if (!gameRunning && !overlayVisible()) return;
    // Self-heal a host that Windows/library focus transitions hid while the
    // game is in fact foreground. Without this the S and every panel can stay
    // invisible until some unrelated event happens to reveal them.
    if (gameFocused && !overlay.debugState().hostVisible) overlay.showHost();
    setGuidePassthrough(false);
    if (hit) overlay.hoverInteractive();
    else if (overlay.isInteractive()) overlay.setPassive();
    const hitName = hit ? hit.name : null;
    if (hitName !== lastPollHit) {
      lastPollHit = hitName;
      writeOverlayDebug({ event: 'poll-transition', hit: hitName });
    }
  }, 40);
  cursorPollTimer.unref?.();
  overlayDebugTimer = setInterval(() => {
    if (overlay.isAttached() && (gameRunning || overlayVisible())) {
      writeOverlayDebug({ event: 'heartbeat' });
    }
  }, 2000);
  overlayDebugTimer.unref?.();
}

async function start() {
  app.setAppUserModelId('net.nyxih.overlay');
  mini.on('change', () => {
    applyMiniSurfaces();
    broadcast();
  });
  mini.on('tick', () => pushMiniState());
  mini.init(app.getPath('userData'));
  // The host renderer must know nyxih-icon:// before its first navigation.
  registerIconProtocol();
  // One DOM host must exist before the game title is available.
  overlayHostEnabled = initOverlay(PRELOAD);
  // Electron keeps file:// CSS/JS in its disk cache across updates. Clear it
  // once after the app version changes, not on every launch: an unconditional
  // clearCache() delayed the lens/hotkeys by a noticeable chunk of startup.
  try {
    const cacheMarker = path.join(app.getPath('userData'), 'renderer-cache-version');
    let cachedVersion = '';
    try {
      cachedVersion = fs.readFileSync(cacheMarker, 'utf8').trim();
    } catch {
      /* first run */
    }
    if (cachedVersion !== app.getVersion()) {
      await session.defaultSession.clearCache();
      fs.writeFileSync(cacheMarker, app.getVersion(), 'utf8');
    }
  } catch {
    /* cache cleanup is best effort */
  }
  Menu.setApplicationMenu(null);
  initUpdater();
  // Automatic update on startup runs in the background. A slow GitHub response
  // (or the 5 s check timeout) must never delay the lens, Helper or hotkeys;
  // if a newer build exists the "Updating Nyxih" window still appears, downloads
  // and installs exactly as before.
  void autoUpdateOnStartup();
  warmFocus();

  // Parse the 2 MB stat index and item catalog once, off the hotkey path. The
  // first Alt+D used to pay this cost while the player was waiting.
  const warmCache = path.join(app.getPath('userData'), 'cache');
  Promise.all([loadStats({ cacheDir: warmCache }), loadItems({ cacheDir: warmCache })]).catch(() => {
    /* warm-up is best effort; the real request retries */
  });

  // A GGG rate-limit block is per IP and outlives the process; remember it.
  tradeHttp.configure({ stateFile: path.join(app.getPath('userData'), 'rate-limit.json') });
  try {
    fs.rmSync(path.join(app.getPath('userData'), 'trade-session.bin'), { force: true });
  } catch {
    /* no stored session */
  }

  // Start the input hook now, not inside the hotkey handler: the first
  // synthetic keystroke is lost while the hook thread spins up. Warm the native
  // helper early as well so a stale-focus lens click does not wait for it.
  writeHotkeyDebug({ event: 'input-init', ready: prepareInput() });
  clickthrough.prepare();

  // Print Screen can open the Windows snipping front end without a detectable
  // process in time. Suspend Nyxih immediately; the watcher extends the suspension
  // while the snipping UI is actually foreground.
  onKeyDown((event) => {
    try {
      const { UiohookKey } = require('uiohook-napi');
      if (event.keycode !== UiohookKey.PrintScreen) return;
      suspendForCapture();
      if (printScreenResumeTimer) clearTimeout(printScreenResumeTimer);
      printScreenResumeTimer = setTimeout(() => {
        printScreenResumeTimer = null;
        if (!captureFrontActive) resumeAfterCapture();
      }, 2500);
      printScreenResumeTimer.unref?.();
    } catch {
      /* input hook unavailable */
    }
  });

  // Record display reconfigurations so a "monitors blink" report has evidence.
  watchDisplays();

  // The popup is shown without focus (so the game keeps keyboard focus), which
  // means it never receives a blur. Watch the global mouse instead: any click
  // outside its bounds dismisses it, exactly like clicking away from a tooltip.
  onMouseDown((event) => {
    if (SMOKE) return;
    // Windows snipping/recording UI owns the screen and mouse. Any Nyxih
    // click-away logic here would cancel the capture.
    if (captureSuspended || captureFrontActive) return;
    // The game can hold the mouse capture while focused, so Chromium sees hover
    // but never a click. Drive the lens from the global hook instead. Use the
    // Electron cursor point so hit testing stays in DIPs on scaled displays.
    const cursor = hookPointer(event);
    if ((event.button === 0 || event.button === 1) && pointInWindow(iconWindow, cursor)) {
      if (lensInputAllowed()) {
        beginLensGesture(cursor, event, { pending: false });
      } else {
        // Focus poll may lag after alt-tab. Let WindowFromPoint decide whether
        // this press really landed on the lens before arming the gesture.
        const press = beginLensGesture(cursor, event, { pending: true });
        if (press) void verifyLensPress(press);
      }
      return;
    }
    // Any new press outside the lens invalidates an unresolved click-time check.
    if (lensDrag && lensDrag.verifying) lensDrag = null;
    if (guideClickThroughAt(cursor)) {
      setGuidePassthrough(true);
      return;
    }
    if (event.button === 0 || event.button === 1) {
      const target = surfaceDragTargetAt(cursor);
      if (target) {
        surfaceDrag = {
          name: target.surface.name,
          mode: target.mode,
          edge: target.edge,
          bounds: target.bounds,
          startX: cursor.x,
          startY: cursor.y,
          moved: false
        };
        overlay.setShapeSuppressed(true);
      }
    }
    const insideWindow = (win, pad = 0) => pointInWindow(win, cursor, pad);

    // Any click inside a Nyxih window activates it; clicks on the S lens are
    // handled by the drag/up path. A click outside every main window closes the
    // active windows without focusing the game. Regex mini and mini guide are
    // exempt: they stay until their own X.
    const insideNyxih =
      insideWindow(companionWindow, 2) ||
      insideWindow(priceWindow, 2) ||
      insideWindow(noteWindow, 2) ||
      insideWindow(regexPaletteWindow, 2) ||
      insideWindow(tasksWindow, 2) ||
      insideWindow(timerWindow, 2) ||
      insideWindow(compareWindow, 2) ||
      insideWindow(searchWindow, 2) ||
      insideWindow(marketWindow, 2) ||
      insideWindow(servicesWindow, 2) ||
      insideWindow(regexBuilderWindow, 2) ||
      insideWindow(iconWindow, 2);
    if (insideNyxih) {
      const wasInteractive = overlay.isInteractive();
      const wasFocused = overlay.isOverlayFocused();
      const isLeftClick = event.button === 0 || event.button === 1;
      writeOverlayDebug({ event: 'mousedown-inside', wasInteractive, wasFocused, button: event.button });
      externalFocusHold = 0;
      // A dialog is visible: make Nyxih the real interactive window before this
      // click is dispatched. Otherwise every click starts a game-focus round-trip.
      if (nyxihPanelsOpen() && !overlay.isOverlayFocused()) overlay.activateHost();
      // Hover normally already makes the host mouse-interactive. Assert it
      // without activating the overlay, because activateOverlay can steal the
      // game's foreground.
      if (!wasInteractive) overlay.hoverInteractive(true);
      if (isLeftClick) {
        // Never guess whether the click was swallowed: wait one beat and ask
        // the DOM whether it actually saw a mousedown. Replay only if it did
        // not. This repairs missed activation clicks without double-clicking.
        const before = overlay.domMouseCount();
        setTimeout(() => {
          if (surfaceDrag && surfaceDrag.moved) return;
          if (overlay.domMouseCount() !== before) return;
          const replayed = overlay.replayClickAtScreen(cursor.x, cursor.y);
          writeOverlayDebug({ event: 'click-replay', replayed, reason: 'dom-missed-click' });
        }, 110);
      }
      return;
    }
    if (event.button === 0 || event.button === 1) writeOverlayDebug({ event: 'mousedown-outside' });
    // A missed mouse-up from a previous gesture must not eat this click.
    lensDrag = null;
    surfaceDrag = null;
    overlay.setShapeSuppressed(false);
    // A click outside every Nyxih surface must immediately make the full-screen
    // host click-through, even if no window is currently marked visible. This is
    // the last line of defence against an invisible overlay blocking the desktop.
    overlay.setPassive();
    // Outside clicks never close Nyxih windows. Panels stay where the user put
    // them until their own X is pressed; the click is still handed to whatever
    // is underneath (game/desktop) by making the shaped host passive.
    const nyxihOwnedMouse = overlay.isOverlayFocused() || overlay.isKeyboardActive();
    if (nyxihOwnedMouse && externalFocusHold === 0) {
      setTimeout(() => {
        if (overlay.isOverlayFocused() || overlay.isKeyboardActive()) {
          overlay.releaseHostFocus();
          overlay.releaseToGame();
          gameFocused = gameRunning;
          syncLensVisibility();
        }
      }, 120);
    }
    // Click-away settings were dead in the native path (they lived after this
    // return in the old host code).
    if (priceWindow && !priceWindow.isDestroyed() && priceWindow.isVisible()) {
      const { hideOnBlur } = settingsStore.get().trade || {};
      if (hideOnBlur !== false) closePrice();
    }
    if (
      companionWindow &&
      !companionWindow.isDestroyed() &&
      companionWindow.isVisible() &&
      settingsStore.get().companion?.closeOnClickAway !== false &&
      !insideWindow(iconWindow, 2) &&
      !insideWindow(noteWindow)
    ) {
      hideCompanion({ refocusGame: false });
    }
    return;
  });

  onMouseMove((event) => {
    if (captureSuspended || captureFrontActive) return;
    if (surfaceDrag) {
      const cursor = hookPointer(event);
      updateSurfaceDrag(cursor);
      return;
    }
    const cursor = hookPointer(event);
    if (overlay.isDomDragging()) return;
    // Chrome, a folder picker or another external dialog owns the foreground.
    // Do not yank focus back to the game while the user is interacting there.
    if (externalFocusHold > 0) return;
    if (overlay.isAttached()) {
      const hit = overlay.surfaceAtPoint(cursor.x, cursor.y, true);
      if (guideClickThroughAt(cursor, hit)) {
        setGuidePassthrough(true);
      } else {
        setGuidePassthrough(false);
        if (hit) overlay.hoverInteractive();
        else if (overlay.isInteractive()) overlay.setPassive();
      }
    }
    updateLensGesture(lensDrag, cursor);
  });

  onMouseUp((event) => {
    if (captureSuspended || captureFrontActive) return;
    if (surfaceDrag) {
      const wasMoved = surfaceDrag.moved;
      surfaceDrag = null;
      overlay.setShapeSuppressed(false);
      if (wasMoved) {
        lensDrag = null;
        resolveLensGuideOverlap();
        return;
      }
    }
    // The renderer normally sends this too, but a drag can end over the game
    // after the shaped host moved; restore the surface-only shape regardless.
    if (event.button === 0 || event.button === 1) overlay.endDomDrag();
    if (!lensDrag) return;
    if (event.button !== 0 && event.button !== 1) return;
    lensDrag.lastCursor = hookPointer(event);
    if (lensDrag.verifying) {
      lensDrag.released = true;
      writeHotkeyDebug({ event: 'lens-up-pending', moved: lensDrag.moved, via: 'up' });
      return;
    }
    const moved = lensDrag.moved;
    lensDrag = null;
    writeHotkeyDebug({ event: 'lens-up', moved });
    if (!moved) toggleCompanion();
    else resolveLensGuideOverlap();
  });

  registerIpc({
    settings: settingsStore,
    getState: snapshot,
    broadcast,
    quitApp: () => quitNyxih('ipc'),
    getWindow: () => companionWindow,
    getPriceWindow: () => priceWindow,
    setClickThrough,
    toggleCompanion,
    hideCompanion,
    openNote: openNoteWindow,
    closeNote: () => {
      if (noteWindow && !noteWindow.isDestroyed()) noteWindow.hide();
      overlay.setPassive();
    },
    moveIcon,
    iconDrag: (payload) => {
      if (!iconWindow || iconWindow.isDestroyed()) return;
      const x = Number(payload.x);
      const y = Number(payload.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (payload.phase === 'start') {
        // The global mouse hook already owns this gesture (normal in-game
        // drag). Keep it: pointermove can be sparse while the window moves or
        // the game holds the mouse, which made dragging follow the cursor
        // slowly. DOM drag is only a fallback when the hook missed the press.
        if (lensDrag) {
          iconDomDrag = null;
          return;
        }
        const bounds = iconWindow.getBounds();
        iconDomDrag = { startX: x, startY: y, winX: bounds.x, winY: bounds.y };
        return;
      }
      if (!iconDomDrag) return;
      if (payload.phase === 'end') {
        iconDomDrag = null;
        resolveLensGuideOverlap();
        return;
      }
      if (payload.phase !== 'move') return;
      moveIcon({
        x: Math.round(iconDomDrag.winX + x - iconDomDrag.startX),
        y: Math.round(iconDomDrag.winY + y - iconDomDrag.startY)
      });
    },
    closePrice,
    campaign: () => campaignService,
    beginExternalFocus,
    endExternalFocus,
    passiveOverlay: () => overlay.setPassive(),
    tasksPin: setTasksPinned,
    tasksRefresh: () => {
      campaignService?.refresh();
      pushTasksState();
      return campaignService ? campaignService.state() : null;
    },
    tasksExpand: () => {
      showCompanion();
    },
    tasksUnpin: () => setTasksPinned(false),
    afterCampaignReminder: () => {
      applyMiniSurfaces();
      broadcast();
    },
    fitTasks: fitTasksWindow,
    closeCompare: closeCompareWindow,
    miniState: () => mini.state(),
    miniCommand: (payload) => {
      const result = mini.command(payload);
      if (payload?.action === 'tasks-click-through') {
        // Clicking the header gave the overlay host focus. Release it so the
        // cursor poll can arm body passthrough on the next move.
        setImmediate(() => overlay.setPassive());
      }
      return result && typeof result === 'object' ? { ...result, state: mini.state() } : result;
    },
    openMini: () => openStopwatchView(),
    tradeSearchMeta: async () => {
      const game = settingsStore.get().gameProfile || 'poe2';
      const meta = await searchService.loadMeta(game);
      return { ...meta, league: settingsStore.get().trade?.league || 'Standard' };
    },
    tradeSearchLeagues: async () => searchService.leagues(settingsStore.get().gameProfile || 'poe2'),
    tradeSearchTravel: async ({ token }) => {
      try {
        if (!(await hasPoesessid())) {
          return { ok: false, login: true, message: 'Log in to pathofexile.com first.' };
        }
        const result = await searchService.travel({
          game: settingsStore.get().gameProfile || 'poe2',
          token
        });
        return result;
      } catch (error) {
        return { ok: false, message: error.message };
      }
    },
    tradeSearchLogin: (payload = {}) => openTradeLogin(payload?.game || settingsStore.get().gameProfile || 'poe2'),
    tradeSearchLogout: () => logoutTradeAccount(),
    tradeSearchLoginStatus: (payload = {}) => liveSearch.liveLoginStatus(payload?.game || settingsStore.get().gameProfile || 'poe2'),
    tradeSearchLiveStart: (payload = {}) => liveSearch.start({
      ...payload,
      cacheDir: path.join(app.getPath('userData'), 'cache'),
      onEvent: sendLiveEvent
    }),
    tradeSearchLiveStop: (payload = {}) => liveSearch.stop(payload?.id),
    tradeSearchLiveStatus: () => liveSearch.getState(),
    tradeSearchLiveSettings: () => getLiveSettings(),
    tradeSearchLiveSetSetting: (payload = {}) => setLiveSetting(payload.key, payload.value),
    livePopupState: () => livePopupSnapshot(),
    livePopupSetSetting: (key, value) => setLiveSetting(key, value),
    livePopupSetExpanded: (value) => setLivePopupExpanded(value),
    livePopupOpenTrade: async () => {
      await openSearchWindow();
      return { ok: true };
    },
    livePopupOpenListing: (payload = {}) => revealLiveListingInTrade(payload),
    livePopupStop: () => {
      liveSearch.stopAll();
      return { ok: true };
    },
    livePopupHide: () => {
      setLiveSetting('popup', false);
      return { ok: true };
    },
    livePopupDrag: (payload = {}) => handleLivePopupDrag(payload),
    marketData: (payload = {}) => getMarketData(app, {
      game: settingsStore.get().gameProfile || 'poe2',
      league: settingsStore.get().trade?.league || '',
      range: payload.range || '12h'
    }),
    openMarket: () => openMarketWindow(),
    openServices: (payload) => openServicesWindow(payload || {}),
    closeServices: () => closeServicesWindow(),
    servicesMeta: () => buildServicesMeta(),
    openIncomingRequest: (payload = {}) => openIncomingRequestWindow(payload || {}),
    incomingRequestAction: (payload = {}) => handleIncomingRequestAction(payload || {}),
    incomingRequestState: () => incomingPopupData(),
    servicesIncomingState: () => incomingStateForServices(),
    servicesIncomingSync: (state = {}) => syncIncomingFromServices(state || {}),
    openMarketFavorites: () => openMarketFavorites(),
    closeMarket: () => closeMarketWindow(),
    closeMarketFavorites: () => closeMarketFavorites(),
    openRegexBuilder: () => openRegexBuilderWindow(),
    closeRegexBuilder: () => closeRegexBuilderWindow(),
    openTrader: () => openSearchWindow(),
    tradeSearchRun: async (payload = {}) => {
      try {
        const game = payload.game || settingsStore.get().gameProfile || 'poe2';
        const selectedLeague = payload.league || settingsStore.get().trade?.league || 'Standard';
        // Remember the league the user searched with, so the next launch does not
        // silently fall back to Standard while they are playing the challenge league.
        try {
          const currentSettings = settingsStore.get();
          const leagues = currentSettings.trade?.leagues || {};
          if (
            currentSettings.trade?.league !== selectedLeague ||
            currentSettings.trade?.game !== game ||
            leagues[game] !== selectedLeague
          ) {
            settingsStore.update({
              trade: {
                ...(currentSettings.trade || {}),
                league: selectedLeague,
                game,
                leagues: { ...leagues, [game]: selectedLeague }
              }
            });
          }
        } catch {
          /* remembering the league must never block a search */
        }
        const meta = await searchService.loadMeta(game);
        const body = searchService.buildBody(payload, meta);
        const result = await searchService.search({
          game,
          league: selectedLeague,
          body,
          batch: payload.batch,
          fetch: payload.fetch,
          cacheDir: path.join(app.getPath('userData'), 'cache')
        });
        if (payload.rawFilters || payload.weightStats) {
          try {
            fs.appendFileSync(
              path.join(process.env.APPDATA || '', 'Nyxih', 'trade-deep-debug.log'),
              `${JSON.stringify({
                at: new Date().toISOString(),
                game,
                rawFilters: payload.rawFilters || null,
                weightStats: payload.weightStats || null,
                ok: true,
                total: result.total,
                listings: result.listings.length
              })}\n`,
              'utf8'
            );
          } catch {
            /* diagnostics only */
          }
        }
        return { ok: true, ...result };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    },
    tradeSearchMore: (payload = {}) => searchService.searchMore({
      ...payload,
      game: payload.game || settingsStore.get().gameProfile || 'poe2',
      league: payload.league || settingsStore.get().trade?.league || 'Standard',
      cacheDir: path.join(app.getPath('userData'), 'cache')
    }),
    tradeSearchRunImported: async (payload = {}) => {
      try {
        const raw = payload.queryBody || null;
        const body =
          raw && raw.query
            ? raw
            : payload.query
              ? { query: payload.query, sort: payload.sort || { price: 'asc' } }
              : null;
        if (!body || typeof body.query !== 'object') {
          return { ok: false, message: 'Nothing to search.' };
        }
        const game = payload.game || settingsStore.get().gameProfile || 'poe2';
        const league = payload.league || settingsStore.get().trade?.league || 'Standard';
        const result = await searchService.search({
          game,
          league,
          body: { query: body.query, sort: body.sort || { price: 'asc' } },
          cacheDir: path.join(app.getPath('userData'), 'cache')
        });
        return { ok: true, ...result, imported: true };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    },
    tradeSearchOpenImported: async (payload = {}) => {
      await openSearchWindow(payload);
      return { ok: true };
    },
    tradeSearchSaved: () => searchService.listSaved(app.getPath('userData')),
    tradeSearchSave: (payload) => searchService.saveSearch(app.getPath('userData'), payload),
    tradeSearchDelete: (id) => searchService.deleteSearch(app.getPath('userData'), id),
    tradeSearchSetCategory: (payload) => searchService.setCategory(app.getPath('userData'), payload),
    tradeSearchClose: () => closeSearchWindow(),
    tradeSearchSuggest: (term, game) => searchService.suggestItems({
      game: game === 'poe1' || game === 'poe2' ? game : settingsStore.get().gameProfile || 'poe2',
      userDataDir: app.getPath('userData'),
      cacheDir: path.join(app.getPath('userData'), 'cache'),
      term
    }),
    tradeSearchIcons: () => searchService.iconChoices({
      game: settingsStore.get().gameProfile || 'poe2',
      cacheDir: path.join(app.getPath('userData'), 'cache')
    }),
    windowControl,
    regexPaste: (id) => pasteRegex(String(id || '')),
    regexHide: () => closeRegexPalette(),
    onSettingsChanged: (patch = {}) => {
      const object = patch && typeof patch === 'object';
      const autoPatch = object && Object.prototype.hasOwnProperty.call(patch, 'gameProfileAuto');
      const profilePatch = object && Object.prototype.hasOwnProperty.call(patch, 'gameProfile');
      if (autoPatch || profilePatch) {
        const auto = settingsStore.get().gameProfileAuto !== false;
        if (autoPatch && auto) {
          // Automatic mode: adopt the currently detected game right away.
          manualProfileGame = null;
          const target = gameRunning
            ? lastDetectedGame || (lastWatchStatus ? inferGameFromRunningLogs(lastWatchStatus) : '')
            : '';
          if (target) adoptDetectedGame(target);
        } else {
          // A deliberate profile choice disables automatic switching (renderer
          // sends gameProfileAuto:false) or, for a bare profile patch, holds for
          // this game session.
          manualProfileGame = settingsStore.get().gameProfile;
        }
        const selected = settingsStore.get().gameProfile;
        try {
          const logPath = settingsStore.probeLogPaths(selected);
          if (logPath && settingsStore.get().clientLogPath !== logPath) {
            settingsStore.update({ clientLogPath: logPath });
            campaignService?.restartIfNeeded();
            servicesLogBridge?.restartIfNeeded();
          }
        } catch {
          /* log discovery is best effort */
        }
        writeHotkeyDebug({
          event: auto ? 'game-profile-auto-mode' : 'game-profile-manual',
          game: selected,
          auto,
          running: gameRunning
        });
        lastWatchSignature = '';
        broadcast();
      }
      registerHotkeys();
      campaignService?.restartIfNeeded();
      servicesLogBridge?.restartIfNeeded();
      applyNativeThemeBackgrounds();
    },
    onRendererError: reportRendererError,
    onPriceCheck: () => {
      priceCheckCallCount += 1;
    },
    mockPrice: SMOKE && !process.argv.includes('--live')
  });

  // Unowned keeper window: game-owned panels can be destroyed with the game
  // window; this keeps Nyxih's tray/hotkeys alive so the UI can be recreated on
  // the next game launch.
  keeperWindow = new BrowserWindow({
    show: false,
    width: 1,
    height: 1,
    skipTaskbar: true,
    focusable: false,
    webPreferences: { sandbox: true, contextIsolation: true }
  });
  keeperWindow.loadURL('about:blank').catch(() => {});
  ensureCompanionWindow();

  // Campaign tracking: Client.txt is watched for area/level lines, progress is per
  // character. Smoke runs do not tail the real log so screenshots stay deterministic.
  campaignService = createCampaignService({
    settings: settingsStore,
    userDataDir: app.getPath('userData'),
    tail: !SMOKE,
    onChanged: (state) => {
      if (companionWindow && !companionWindow.isDestroyed()) {
        companionWindow.webContents.send('nyxih:campaign:changed', state);
      }
      pushTasksState();
    }
  });
  campaignService.start();
  // Services presence + party sync: Client.txt is passive input only. It feeds
  // the Services preview (and future heartbeat) so AFK/return and accepted
  // buyers joining/leaving the area update open spots without extra clicks.
  servicesLogBridge = createServicesLogBridge({
    enabled: !SMOKE,
    getPath: () => settingsStore.get().clientLogPath || '',
    onEvent: (event) => sendWhenReady(servicesWindow, 'nyxih:services:log-event', event),
    onStatus: (status) => sendWhenReady(servicesWindow, 'nyxih:services:log-event', { type: 'status', status })
  });
  servicesLogBridge.start();
  ensureLensPlacementMigration();
  ensureIconWindow();
  // Start the metadata/league warm-up soon after the first paint so a price
  // check or Trade Search opened shortly after launch does not wait for it.
  schedulePriceWarmup(600);
  if (gameRunning && iconWindow && iconWindow.isVisible()) resolveLensGuideOverlap();

  if (!SMOKE) {
    stopGameWatch = startGameWatch((status) => {
      gameRunning = status.running;
      gameFocused = status.focused;
      captureFrontActive = Boolean(status.capture);
      if (status.running) ensureCoreWindows();
      if (status.hwnd) {
        nativeGameOwnerHwnd = String(status.hwnd);
        overlay.setGameOwner(status.hwnd);
        applyNativeGameOwnership();
      } else if (!status.running) {
        nativeGameOwnerHwnd = '';
        nativeOwnerWarnings.clear();
      }
      if (status.focused) overlay.reassertGameOwner();
      // A screenshot/snipping front end deliberately owns the foreground. Do
      // not treat that as leaving the game and close the search.
      if (status.capture) {
        suspendForCapture();
        return;
      }
      if (captureSuspended) resumeAfterCapture();
      // A search window is pinned: alt-tabbing, clicking the desktop or the game
      // must not destroy the query/results the user is working with. Close it
      // with its own X or the trade-search hotkey.
      if (status.focused) externalFocusHold = 0;
      if (status.focused && !overlay.debugState().hostVisible) overlay.showHost();
      // Another app owns the foreground: immediately stop the fullscreen host
      // from intercepting desktop/taskbar clicks. Text editing is the one time
      // Nyxih intentionally needs focus.
      if (!status.focused && !overlay.isKeyboardActive() && !nyxihPanelsOpen()) {
        overlay.setPassive();
      }
      applyMiniSurfaces();
      lastWatchStatus = status;
      const logInferredGame =
        !status.game && status.running ? inferGameFromRunningLogs(status) : '';
      const detectedGame = status.game || logInferredGame;
      const manualProfile = manualProfileForSession({
        gameProfileAuto: settingsStore.get().gameProfileAuto,
        gameProfile: settingsStore.get().gameProfile,
        sessionManual: manualProfileGame
      });
      const tracking = nextProfileTracking({
        running: status.running,
        detectedGame,
        lastDetectedGame,
        wasRunning: wasGameRunning,
        manualProfile
      });
      if (tracking.adopt && detectedGame) adoptDetectedGame(detectedGame);
      if (detectedGame) ensureGameLogPath(detectedGame, status.gamePath);
      lastDetectedGame = tracking.lastDetectedGame;
      wasGameRunning = tracking.wasRunning;
      manualProfileGame = tracking.manualProfile;
      const watchSignature = [
        Number(status.running),
        detectedGame,
        settingsStore.get().gameProfile,
        String(settingsStore.get().gameProfileAuto !== false)
      ].join('|');
      if (watchSignature !== lastWatchSignature) {
        lastWatchSignature = watchSignature;
        broadcast();
      }
      if (overlayHostEnabled && !overlay.isAttached()) {
        const title = findOverlayTitle(detectedGame);
        if (title) attachOverlay(title);
      }
      writeHotkeyDebug({
        event: 'game-focus',
        running: gameRunning,
        focused: gameFocused,
        game: detectedGame || null,
        detectedBy: status.game ? 'process' : logInferredGame ? 'log' : null,
        capture: Boolean(status.capture),
        profile: settingsStore.get().gameProfile,
        manualProfile: manualProfileGame || null
      });
      updateTray(status, {
        onOpen: showCompanion,
        onExit: () => quitNyxih('tray'),
        onServices: () => {
          void openServicesWindow();
        }
      });

      if (gameRunning && !gameFocused) {
        scheduleGameBlurHide();
      } else {
        clearGameBlurTimer();
      }

      if (!gameRunning) {
        // When the game exits entirely, hide every native panel. Missing one
        // leaves a game-owned window floating with no owner.
        if (compareWindow && !compareWindow.isDestroyed() && compareWindow.isVisible()) {
          try {
            compareWindow.webContents.send('nyxih:compare:reset');
          } catch {
            /* surface */
          }
        }
        for (const win of BrowserWindow.getAllWindows()) {
          if (!win.__nyxihGameWindow || win.isDestroyed() || !win.isVisible()) continue;
          try {
            win.hide();
          } catch {
            /* closing */
          }
        }
        hideLensNow();
      } else {
        // Stash/loading focus blips should not make the S flicker.
        syncLensVisibility({ delayHide: 420 });
      }
    });
    createTray({
      onOpen: showCompanion,
      onExit: () => quitNyxih('tray'),
      onServices: () => {
        void openServicesWindow();
      },
      getStatus: () => ({ running: gameRunning, focused: gameFocused })
    });
  }

  migrateUnsafeHotkeys();
  startCursorPoll();
  startNativeOwnershipWatch();
  registerHotkeys();

  if (SMOKE) {
    companionWindow.webContents.once('did-finish-load', () => runSmoke());
  }
}

/* ---------------- smoke harness ---------------- */

async function runSmoke() {
  const shots = [];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // Running the startup check must never leave the user locked to a different
  // game profile than the one they had. The profile switches below are part of
  // the check (PoE2 then PoE1), so remember the real profile + trade choice and
  // put them back at the end (and on failure).
  const profileBackup = {
    gameProfile: settingsStore.get().gameProfile === 'poe2' ? 'poe2' : 'poe1',
    gameProfileAuto: settingsStore.get().gameProfileAuto !== false,
    trade: JSON.parse(JSON.stringify(settingsStore.get().trade || {}))
  };
  let smokeProfileRestored = false;
  const restoreSmokeProfile = () => {
    if (smokeProfileRestored) return true;
    try {
      const auto = profileBackup.gameProfileAuto;
      const detected =
        lastDetectedGame === 'poe1' || lastDetectedGame === 'poe2' ? lastDetectedGame : '';
      const target = auto && gameRunning && detected ? detected : profileBackup.gameProfile;
      settingsStore.update({ gameProfileAuto: auto, gameProfile: target });
      if (profileBackup.trade && Object.keys(profileBackup.trade).length) {
        settingsStore.update({ trade: profileBackup.trade });
      }
      manualProfileGame = auto ? null : target;
      registerHotkeys();
      campaignService?.restartIfNeeded();
      servicesLogBridge?.restartIfNeeded();
      broadcast();
      writeHotkeyDebug({ event: 'smoke-restore-profile', game: target, auto });
      smokeProfileRestored =
        (settingsStore.get().gameProfileAuto !== false) === auto &&
        (auto ||
          settingsStore.get().gameProfile === profileBackup.gameProfile);
      return smokeProfileRestored;
    } catch {
      return false;
    }
  };
  // Timers/guide state are user data too: the hotkey checks create a temporary
  // timer and toggle the Helper, then this snapshot is put back verbatim (so an
  // existing running/paused timer is not lost or paused by a smoke run).
  const miniBackup = mini.snapshot();
  let smokeMiniRestored = false;
  const restoreSmokeMini = () => {
    if (smokeMiniRestored) return true;
    try {
      mini.restore(miniBackup);
      smokeMiniRestored = true;
      return true;
    } catch {
      return false;
    }
  };
  let priceListings = false;
  let rateBudgetOk = false;
  let homeReady = false;
  let companionLayoutOk = false;
  let guideToggleWorks = false;
  let guideHotkeyOk = false;
  let timerHotkeyOk = false;
  let timerOpenHotkeyOk = false;
  let hotkeyRegistrationOk = false;
  let helperPageOk = false;
  let stopwatchPageOk = false;
  let tasksShown = false;
  let taskToggleWorks = false;
  let guideLensOverlapResolved = false;
  let regexShown = false;
  let manualClickWorks = false;
  let themeWiringOk = false;
  let compareThemeOk = false;
  let themeVariantsOk = true;
  let priceLocked = false;
  let noteLensOk = false;
  let brandLogosOk = false;
  let dividerOk = false;
  let compareRuleOk = false;
  let searchSortOk = false;
  let searchCardOk = false;
  let searchGemCardOk = false;
  let searchHoverOk = false;
  let searchOtherHintOk = false;
  let searchProfileSwitchOk = false;
  let searchFeedbackOk = false;
  let servicesLogoOk = false;
  let servicesBoardOk = false;
  let servicesIncomingOk = false;
  let servicesActionsOk = false;
  let servicesReviewOk = false;
  let servicesPostOk = false;
  let servicesMenuOk = false;
  let servicesReviewSubmitOk = false;
  let servicesPostPublishOk = false;
  let servicesReportOk = false;
  let servicesRequestModalOk = false;
  let servicesMenuOpenOk = false;
  let servicesAutoOk = false;
  let servicesSpotSyncOk = false;
  let servicesTitleRequiredOk = false;
  let servicesPriceTypingOk = false;
  let servicesBulkIconsOk = false;
  let servicesBeastsOk = false;
  let servicesPoe1BossesOk = false;
  let servicesEditSpotsOk = false;
  let servicesPopupStandaloneOk = false;
  let priceFirstClickOk = false;
  let priceToggleDeferredOk = false;
  let priceBulkOk = false;
  let priceBulkPoe2Ok = false;
  let priceInfoOk = false;
  let priceEnhancementOk = false;
  let priceTabletOk = false;
  let priceCorruptedOk = false;
  let lensHitTestOk = false;
  let lensStaleFocusClickOk = false;
  let livePopupExpandOk = false;
  let livePopupScrollStableOk = false;
  let livePopupBackToTopOk = false;
  let regexSplitOk = false;
  let regexClearOk = false;

  const capture = async (win, name) => {
    const image = await win.webContents.capturePage();
    const size = image.getSize();
    const bitmap = image.toBitmap();
    let opaquePixels = 0;
    for (let i = 3; i < bitmap.length; i += 4) {
      if (bitmap[i] > 8) opaquePixels += 1;
    }
    fs.mkdirSync(SMOKE_DIR, { recursive: true });
    const file = path.join(SMOKE_DIR, `nyxih-${name}.png`);
    fs.writeFileSync(file, image.toPNG());
    const shot = { name, file, size, opaquePixels };
    shots.push(shot);
    return shot;
  };

  const click = async (win, selector) => {
    const clicked = await win.webContents.executeJavaScript(
      `(() => { const el = document.querySelector('${selector}'); if (!el) return false; el.click(); return true; })()`
    );
    if (!clicked) throw new Error(`selector not found: ${selector}`);
  };

  // Real mouse click through Chromium (not el.click()) so focus/blur/change and
  // hit-testing behave like the player's click. Coordinates are CSS px, which
  // match Electron's DIP input coordinates.
  const realClick = async (win, selector) => {
    win.focus();
    await wait(180);
    const pos = await win.webContents.executeJavaScript(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`
    );
    if (!pos) throw new Error(`selector not found for real click: ${selector}`);
    win.webContents.sendInputEvent({ type: 'mouseMove', x: pos.x, y: pos.y });
    win.webContents.sendInputEvent({ type: 'mouseDown', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseUp', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
    return true;
  };

  // Each Price Check IPC call increments a main-process counter (including the
  // smoke mock), proving how many checks a click actually issued.
  const priceStartCount = () => priceCheckCallCount;

  try {
    await wait(1200);
    await capture(iconWindow, 'icon');

    showCompanion();
    await wait(600);
    const companionRuleOk = await companionWindow.webContents.executeJavaScript(
      "(() => { const r = document.querySelector('.topbar-rule'); const h = document.querySelector('.topbar'); return !!r && !!h && r.complete && Math.abs(r.getBoundingClientRect().width - h.getBoundingClientRect().width) < 3; })()"
    );

    // Companion is the first/default view: Helper, Stopwatch entry and a
    // collapsed campaign-guide bar. Stopwatch and the old Companion rail entry
    // no longer exist as separate rail buttons.
    companionLayoutOk = await companionWindow.webContents.executeJavaScript(
      "(() => { const rail = [...document.querySelectorAll('.rail-btn[data-view]')].map((b) => b.dataset.view); return document.querySelector('[data-view=\"mini\"]')?.getAttribute('title') === 'Companion' && !rail.includes('stopwatch') && !rail.includes('feed') && !!document.querySelector('#view-mini #companion-guide-toggle') && !document.querySelector('#view-mini .guide-area-card'); })()"
    );
    await capture(companionWindow, 'companion');
    await click(companionWindow, '#companion-guide-toggle');
    await wait(250);
    guideToggleWorks = await companionWindow.webContents.executeJavaScript(
      "!!document.querySelector('#view-mini #companion-guide-toggle[aria-expanded=\"true\"]') && !!document.querySelector('#view-mini .guide-area-card')"
    );
    await capture(companionWindow, 'feed');
    homeReady = await companionWindow.webContents.executeJavaScript(
      "!!document.querySelector('#view-mini .guide-area-card')"
    );

    // Helper controls and the Stopwatch entry; Stopwatch opens inside Companion.
    helperPageOk = await companionWindow.webContents.executeJavaScript(
      "!!document.querySelector('#view-mini #mini-guide-toggle') && !!document.querySelector('#view-mini #mini-click-through') && !!document.querySelector('#view-mini #mini-open-stopwatch') && !!document.querySelector('#view-mini #companion-guide-toggle') && !document.querySelector('#view-mini #mini-create')"
    );
    await click(companionWindow, '#mini-open-stopwatch');
    await wait(250);
    stopwatchPageOk = await companionWindow.webContents.executeJavaScript(
      "!!document.querySelector('#view-stopwatch #mini-create') && !document.querySelector('#view-stopwatch #mini-map-timer-auto') && !document.querySelector('#view-stopwatch #mini-timer-panel') && !!document.querySelector('#view-stopwatch #mini-categories-open') && !!document.querySelector('#view-stopwatch #mini-runs-open') && !!document.querySelector('#view-stopwatch #stopwatch-back') && !!document.querySelector('.rail-btn.is-active[data-view=\"mini\"]') && !document.querySelector('.rail-btn[data-view=\"stopwatch\"]') && !document.querySelector('#view-stopwatch #mini-guide-toggle')"
    );
    if (stopwatchPageOk) await capture(companionWindow, 'stopwatch');
    await click(companionWindow, '#stopwatch-back');
    await wait(150);

    // New hotkeys replace the removed i button:
    //  - toggleGuide controls the Helper (same as the Companion switch);
    //  - timerInstant creates+starts a timer in the default category and shows
    //    the panel;
    //  - timerOpen opens Stopwatch with existing/paused timers.
    // Re-assert registration after the Companion navigation so a transient
    // startup conflict gets the normal retry treatment before checking.
    registerHotkeys();
    await wait(220);
    hotkeyRegistrationOk = ['toggleGuide', 'timerInstant', 'timerOpen'].every((action) => {
      const accelerator = settingsStore.get().hotkeys?.[action];
      return Boolean(accelerator) && globalShortcut.isRegistered(accelerator);
    });
    if (!hotkeyRegistrationOk) {
      console.log(
        'SMOKE_HOTKEY_REG ' +
          JSON.stringify(
            {
              hotkeys: settingsStore.get().hotkeys,
              failures: hotkeyFailures,
              states: Object.fromEntries(
                ['toggleGuide', 'timerInstant', 'timerOpen'].map((action) => [
                  action,
                  globalShortcut.isRegistered(settingsStore.get().hotkeys?.[action] || '')
                ])
              )
            },
            null,
            2
          )
      );
    }
    const guideBefore = mini.state().guideOn;
    runHotkeyAction('toggleGuide');
    await wait(320);
    const guideAfter = mini.state().guideOn;
    const guideSwitchUi = await companionWindow.webContents.executeJavaScript(
      "Boolean(document.querySelector('#view-mini #mini-guide-toggle')?.checked)"
    );
    guideHotkeyOk = guideAfter === !guideBefore && guideSwitchUi === guideAfter;
    runHotkeyAction('toggleGuide');
    await wait(250);
    guideHotkeyOk = Boolean(guideHotkeyOk && mini.state().guideOn === guideBefore);

    const timersBefore = mini.state().timers.length;
    const presetBefore = mini.state().activePresetId;
    runHotkeyAction('timerInstant');
    await wait(750);
    const instantState = mini.state();
    const instantTimer = instantState.timers.find((timer) => timer.id === instantState.panelTimerId);
    const timerPanelShown = Boolean(
      timerWindow && !timerWindow.isDestroyed() && timerWindow.isVisible()
    );
    const instantPanel = timerPanelShown
      ? await timerWindow.webContents.executeJavaScript(`(() => ({
          status: document.getElementById('timer-status')?.textContent || '',
          run: document.getElementById('timer-run')?.textContent || '',
          preset: document.getElementById('timer-preset')?.textContent || ''
        }))()`)
      : null;
    timerHotkeyOk = Boolean(
      instantTimer &&
        instantState.timers.length === timersBefore + 1 &&
        instantTimer.status === 'running' &&
        instantTimer.showInPanel === true &&
        instantTimer.presetId === presetBefore &&
        timerPanelShown &&
        instantPanel &&
        instantPanel.status === 'Running' &&
        instantPanel.run === instantTimer.name &&
        instantPanel.preset === instantTimer.presetName
    );
    if (timerPanelShown) await capture(timerWindow, 'timer-instant');
    if (instantTimer) {
      mini.command({ action: 'pause', id: instantTimer.id });
      await wait(300);
    }
    runHotkeyAction('timerOpen');
    await wait(750);
    const openTimersState = await companionWindow.webContents.executeJavaScript(`(() => ({
      visible: true,
      stopwatch: !!document.querySelector('#view-stopwatch #mini-create'),
      back: !!document.querySelector('#view-stopwatch #stopwatch-back'),
      cards: [...document.querySelectorAll('#view-stopwatch .mini-timer-card')].map((card) => card.innerText),
      instantButton: !!document.querySelector('#view-stopwatch #mini-instant')
    }))()`);
    const companionShown = Boolean(
      companionWindow && !companionWindow.isDestroyed() && companionWindow.isVisible()
    );
    timerOpenHotkeyOk = Boolean(
      companionShown &&
        openTimersState.stopwatch &&
        openTimersState.back &&
        openTimersState.instantButton &&
        instantTimer &&
        openTimersState.cards.some(
          (text) => text.includes(instantTimer.name) && text.includes('Paused')
        )
    );
    if (openTimersState.stopwatch) await capture(companionWindow, 'timers-open');
    if (!timerHotkeyOk || !timerOpenHotkeyOk) {
      console.log(
        'SMOKE_TIMER_HOTKEYS ' +
          JSON.stringify({ instantTimer, instantPanel, timerPanelShown, openTimersState, companionShown }, null, 2)
      );
    }
    // Put the user's real timers/guide state back before the remaining checks.
    restoreSmokeMini();
    await click(companionWindow, '#stopwatch-back');
    await wait(300);

    // Manual tick path: IPC toggle must round-trip and persist, then be undone.
    taskToggleWorks = await companionWindow.webContents.executeJavaScript(`(async () => {
      const before = await window.nyxih.campaignState();
      const target = (before.here || []).find((objective) => !objective.done) || before.next;
      if (!target) return true;
      const after = await window.nyxih.campaignToggle({ objectiveId: target.id, done: true });
      const worked = Boolean(after.character && after.character.done > before.character.done);
      await window.nyxih.campaignToggle({ objectiveId: target.id, done: false });
      return worked;
    })()`);

    // Pinned mini task panel: opens, renders, and unpins again.
    // Force helper info for the check: the user's current area may be a map with
    // no campaign helper rows, which would otherwise make this environment-
    // dependent instead of testing the panel itself.
    smokeForceHelper = true;
    setTasksPinned(true);
    await wait(700);
    tasksShown = Boolean(tasksWindow && !tasksWindow.isDestroyed() && tasksWindow.isVisible());
    if (tasksShown) await capture(tasksWindow, 'tasks');
    if (tasksShown && iconWindow && !iconWindow.isDestroyed()) {
      const guide = tasksWindow.getBounds();
      const icon = iconWindow.getBounds();
      tasksWindow.setBounds({ x: icon.x - 20, y: icon.y - 20, width: guide.width, height: guide.height });
      await wait(400);
      const movedGuide = tasksWindow.getBounds();
      const movedIcon = iconWindow.getBounds();
      guideLensOverlapResolved = !rectsOverlap(movedIcon, movedGuide, 0);
      tasksWindow.setBounds(guide);
      await wait(250);
    }
    setTasksPinned(false);
    smokeForceHelper = false;
    await wait(250);

    openRegexPalette();
    await wait(500);
    regexShown = Boolean(
      regexPaletteWindow && !regexPaletteWindow.isDestroyed() && regexPaletteWindow.isVisible()
    );
    if (regexShown) await capture(regexPaletteWindow, 'regex');
    closeRegexPalette();
    await wait(150);

    await companionWindow.webContents.executeJavaScript('window.nyxih.inspectLog()');
    await wait(900);
    await capture(companionWindow, 'refreshed');

    await companionWindow.webContents.executeJavaScript('window.nyxih.setClickThrough(true)');
    await wait(350);
    await capture(companionWindow, 'clickthrough');
    await companionWindow.webContents.executeJavaScript('window.nyxih.setClickThrough(false)');
    await wait(250);

    await click(companionWindow, '[data-view="settings"]');
    await wait(300);
    await capture(companionWindow, 'settings');

    // A rebind must replace the live global shortcut, not only the saved text.
    const originalHotkey = settingsStore.get().hotkeys.refresh;
    await click(companionWindow, '[data-rebind="refresh"]');
    await wait(250);
    // Inject through the same global-hook capture handler the real keyboard uses;
    // a synthetic DOM KeyboardEvent never reaches the uiohook capture path.
    const { UiohookKey } = require('uiohook-napi');
    handleCapturedKey({
      keycode: UiohookKey.F9,
      ctrlKey: true,
      shiftKey: true,
      altKey: false,
      metaKey: false
    });
    await wait(500);
    const hotkeyStored = settingsStore.get().hotkeys.refresh === 'Control+Shift+F9';
    const hotkeyRegistered = globalShortcut.isRegistered('Control+Shift+F9');
    settingsStore.update({ hotkeys: { refresh: originalHotkey } });
    registerHotkeys();
    await wait(150);

    await click(companionWindow, '[data-game="poe2"]');
    await wait(700);
    await click(companionWindow, '[data-view="mini"]');
    await wait(300);
    await companionWindow.webContents.executeJavaScript('window.nyxih.inspectLog()');
    await wait(900);
    await capture(companionWindow, 'poe2');
    await click(companionWindow, '[data-view="settings"]');
    await wait(250);
    await click(companionWindow, '[data-game="poe1"]');
    await wait(600);

    // Price popup: same code path as the hotkey, mock response in smoke mode.
    await openPriceCheck();
    const priceWin = priceWindow;

    // Wait for the check to settle instead of guessing a delay: a live run may
    // need to download the 2 MB stat list first. Note: do NOT poll the renderer
    // with executeJavaScript while its priceCheck invoke is pending — that can
    // starve the reply and look exactly like a hung network request.
    await wait(6000);
    await capture(priceWin, 'price');
    priceLocked = !priceWin.isResizable();
    // Ambient budget warning is hidden while comfortable; verify the thin bar,
    // its IPC data and the no-numeric-values rule without triggering a refusal.
    const budgetState = await priceWin.webContents.executeJavaScript(`(async () => {
      const row = document.getElementById('rate-budget-row');
      const bar = document.getElementById('rate-budget');
      const fill = document.getElementById('rate-budget-fill');
      const note = document.getElementById('rate-budget-note');
      const api = await window.nyxih.tradeBudget();
      return {
        exists: Boolean(row && bar && fill && note),
        hidden: row ? row.hidden : null,
        state: row ? row.dataset.state : '',
        role: bar ? bar.getAttribute('role') : '',
        label: bar ? bar.getAttribute('aria-label') : '',
        height: bar ? getComputedStyle(bar).height : '',
        note: note ? note.textContent.trim() : '',
        visibleText: row ? row.innerText.trim() : '',
        tooltip: row ? row.title : '',
        used: api ? api.used : null,
        near: api ? api.near : null,
        policies: api && api.policies ? Object.keys(api.policies) : []
      };
    })()`);
    rateBudgetOk = Boolean(
      budgetState.exists &&
        budgetState.role === 'progressbar' &&
        budgetState.label === 'GGG trade request budget' &&
        budgetState.height === '2px' &&
        budgetState.policies.includes('search') &&
        Number.isFinite(budgetState.used) &&
        budgetState.used >= 0 &&
        budgetState.used <= 1 &&
        ['ok', 'near', 'full'].includes(budgetState.state) &&
        /budget/i.test(budgetState.tooltip) &&
        /^\D*$/.test(budgetState.visibleText) &&
        (budgetState.hidden ? budgetState.note === '' : budgetState.note.length > 0)
    );
    if (!rateBudgetOk) console.log('SMOKE_RATE_BUDGET ' + JSON.stringify(budgetState, null, 2));

    // Search click after editing a stat: the old blur/change handler redrew the
    // whole form while the Search button was under the mouse, so the click never
    // reached it and a second click was needed. Keep the button node alive and
    // prove one real click issues exactly one check.
    const priceSeed = await priceWin.webContents.executeJavaScript(`(() => {
      const el = document.querySelector('[data-min]:not([readonly]):not([disabled])');
      const btn = document.querySelector('[data-action="search"]');
      if (!el || !btn) return null;
      el.focus();
      el.select();
      return { value: el.value };
    })()`);
    if (priceSeed) {
      await wait(160);
      for (const keyCode of ['2', '1']) {
        priceWin.webContents.sendInputEvent({ type: 'char', keyCode });
      }
      await wait(180);
      const edited = await priceWin.webContents.executeJavaScript(`(() => {
        const el = document.querySelector('[data-min]:not([readonly]):not([disabled])');
        if (!el) return { value: '', identity: false, dirty: false };
        if (el.value === ${JSON.stringify(priceSeed.value)}) {
          el.value = '21';
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
        window.__priceSearchBtn = document.querySelector('[data-action="search"]');
        el.dispatchEvent(new Event('change', { bubbles: true }));
        const btn = document.querySelector('[data-action="search"]');
        return {
          value: el.value,
          identity: window.__priceSearchBtn === btn,
          dirty: !!btn && btn.classList.contains('is-dirty')
        };
      })()`);
      await wait(120);
      const startsBefore = priceStartCount();
      await realClick(priceWin, '[data-action="search"]');
      await wait(1100);
      const after = await priceWin.webContents.executeJavaScript(`(() => {
        const btn = document.querySelector('[data-action="search"]');
        return {
          dirty: !!btn && btn.classList.contains('is-dirty'),
          listings: document.querySelectorAll('[data-listing-toggle]').length
        };
      })()`);
      priceFirstClickOk = Boolean(
        edited.value !== priceSeed.value &&
        edited.identity &&
        edited.dirty &&
        priceStartCount() === startsBefore + 1 &&
        !after.dirty &&
        after.listings >= 1
      );
    }

    // Filter toggles now only mark the search dirty (same as stat checkboxes):
    // no hidden auto-request, one click on Search runs exactly one check.
    const toggleSetup = await priceWin.webContents.executeJavaScript(`(() => {
      const toggle = document.querySelector('[data-action="exact-base"]');
      if (!toggle) return null;
      const starts = ${JSON.stringify(priceStartCount())};
      toggle.click();
      return { starts };
    })()`);
    if (toggleSetup) {
      await wait(450);
      const afterToggle = await priceWin.webContents.executeJavaScript(`(() => {
        const btn = document.querySelector('[data-action="search"]');
        return {
          starts: ${JSON.stringify(priceStartCount())},
          dirty: !!btn && btn.classList.contains('is-dirty')
        };
      })()`);
      await realClick(priceWin, '[data-action="search"]');
      await wait(1100);
      const afterSearch = await priceWin.webContents.executeJavaScript(`(() => {
        const btn = document.querySelector('[data-action="search"]');
        return {
          starts: ${JSON.stringify(priceStartCount())},
          dirty: !!btn && btn.classList.contains('is-dirty')
        };
      })()`);
      priceToggleDeferredOk = Boolean(
        afterToggle.dirty &&
        afterToggle.starts === toggleSetup.starts &&
        afterSearch.starts === afterToggle.starts + 1 &&
        !afterSearch.dirty
      );
    }

    // Manual picker: async result repaint must keep its click handlers. A dead
    // list here looks like an unresponsive popup to the player.
    await click(priceWin, '#btn-manual');
    await wait(300);
    await priceWin.webContents.executeJavaScript(`(() => {
      const input = document.querySelector('[data-manual-query]');
      if (!input) return false;
      input.value = 'head';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await wait(900);
    const manualResult = await priceWin.webContents.executeJavaScript(
      "Boolean(document.querySelector('.manual-result'))"
    );
    if (manualResult) {
      await click(priceWin, '.manual-result');
      await wait(500);
      manualClickWorks = await priceWin.webContents.executeJavaScript(
        "Boolean(document.querySelector('.manual-item-head'))"
      );
      if (manualClickWorks) await capture(priceWin, 'manual-edit');
      await priceWin.webContents.executeJavaScript(
        "document.querySelector('[data-manual-back]')?.click(); true"
      );
      await wait(250);
    }

    // Local icon cache: only assert when the file exists on this machine, so a fresh
    // checkout does not fail the smoke run.
    const chaosIconFile = path.join(app.getPath('userData'), 'cache', 'icons', 'chaos.png');
    if (fs.existsSync(chaosIconFile)) {
      const served = await priceWin.webContents.executeJavaScript(
        "new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img.naturalWidth > 0); img.onerror = () => resolve(false); img.src = 'nyxih-icon://icons/chaos.png'; })"
      );
      if (!served) throw new Error('nyxih-icon protocol did not serve chaos.png');
    }


    // The league switcher is a real dropdown; capture it open so the menu and its
    // animation are covered by the screenshot check too.
    await click(priceWin, '#league-chip');
    await wait(300);
    const leagueMenuState = await priceWin.webContents.executeJavaScript(
      "(() => { const m = document.getElementById('league-menu'); const r = m.getBoundingClientRect(); return { hidden: m.hidden, open: m.classList.contains('is-open'), items: m.children.length, width: r.width, height: r.height }; })()"
    );
    await capture(priceWin, 'league-menu');
    await priceWin.webContents.executeJavaScript(
      "document.getElementById('league-chip').click(); true"
    );
    await wait(250);
    if (leagueMenuState.items < 1) throw new Error('league menu did not populate');
    if (!leagueMenuState.open || leagueMenuState.width < 80) throw new Error('league menu did not open');

    await priceWin.webContents.executeJavaScript(
      "document.getElementById('league-chip').click(); true"
    );
    await wait(250);
    if (leagueMenuState.items < 1) throw new Error('league menu did not populate');

    // A live market may have zero listings for a given item; that is a valid
    // result, not a harness failure.
    const hasListing = await priceWin.webContents.executeJavaScript(
      "Boolean(document.querySelector('[data-listing-toggle]'))"
    );
    priceListings = hasListing;
    if (hasListing) {
      await click(priceWin, '[data-listing-toggle]');
      await wait(300);
      await capture(priceWin, 'price-expanded');
    }

    // Bulk price check: Runic Astrolabe must show poe.ninja's average value and
    // 7-day trend, not the single stale 1-divine GGG exchange offer, and no raw
    // exchange listings/offers. The mock branch in ipc.js picks this fixture
    // from the printed item name.
    closePrice();
    await wait(250);
    await openPriceCheck({
      itemText: [
        'Item Class: Currency Item',
        'Rarity: Currency',
        'Runic Astrolabe',
        '--------',
        'Stack Size: 1/10',
        '--------',
        'Adds an Empowered Shaped Region containing an Expedition Encounter',
        'SMOKE_FIXTURE=price-result-runic-astrolabe.json'
      ].join('\n')
    });
    await wait(1200);
    const bulkPriceState = await priceWin.webContents.executeJavaScript(
      `(() => {
        const text = document.body.innerText;
        const spark = document.querySelector('svg.currency-spark');
        return {
          title: document.querySelector('.currency-name')?.textContent?.trim() || '',
          value: document.querySelector('.item-price strong')?.textContent?.trim() || '',
          coin: document.querySelector('.item-price img.coin')?.getAttribute('title') || '',
          source: text.includes('poe.ninja'),
          volume: text.includes('26 chaos traded/hour'),
          change: text.includes('+78.23% 7d'),
          spark: Boolean(spark),
          sparkUp: Boolean(spark && spark.classList.contains('is-up')),
          siblings: document.querySelectorAll('.sibling').length,
          siblingTimeless: [...document.querySelectorAll('.sibling-name')].some((el) =>
            el.textContent.includes('Timeless Astrolabe')
          ),
          valueLabel: text.includes('Value ≈'),
          listingCards: document.querySelectorAll('.listing, [data-listing-toggle]').length,
          exchangeListings: text.includes('Exchange listings'),
          liveOffers: text.includes('Live offers'),
          offerRows: document.querySelectorAll('.currency-offers').length,
          buyableToast: text.includes('buyable now')
        };
      })()`
    );
    priceBulkOk = Boolean(
      bulkPriceState.title === 'Runic Astrolabe' &&
        bulkPriceState.value === '4.37' &&
        bulkPriceState.coin === 'Chaos Orb' &&
        bulkPriceState.source &&
        bulkPriceState.volume &&
        bulkPriceState.change &&
        bulkPriceState.spark &&
        bulkPriceState.sparkUp &&
        bulkPriceState.siblings >= 5 &&
        bulkPriceState.siblingTimeless &&
        bulkPriceState.valueLabel &&
        bulkPriceState.listingCards === 0 &&
        !bulkPriceState.exchangeListings &&
        !bulkPriceState.liveOffers &&
        bulkPriceState.offerRows === 0 &&
        !bulkPriceState.buyableToast
    );
    await capture(priceWin, 'price-bulk-runic');
    closePrice();
    await wait(250);

    // PoE2 bulk family cards: Forgemark (Crimson Copper / Crimson Leather) and
    // Soul Core of Tacati. Each family comes from one poe.ninja overview; the
    // small Forgemark family shows all 16 siblings, SoulCores shows the 16
    // nearest out of 52. Values below 1 divine display in Exalted.
    const poe2BulkCases = [
      {
        label: 'Crimson Copper',
        capture: 'price-bulk-crimson-copper',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Crimson Copper',
          '--------',
          'Stack Size: 3/20',
          'Maximum Item Level: 35',
          '--------',
          'Apply an Upgrading Forgemark to a modifier of your choice on a Weapon or Quiver, allowing you to upgrade the tier of the modifier at the Reforging Bench',
          '--------',
          'Right click this item then left click a weapon or quiver to apply it.',
          'Shift click to unstack.',
          'SMOKE_FIXTURE=price-result-crimson-copper.json'
        ].join('\n'),
        value: '2.80',
        volume: '5,125 exalted traded/hour',
        change: '+272.3% 7d',
        header: 'Other forgemarks',
        sibling: 'Crimson Leather'
      },
      {
        label: 'Crimson Leather',
        capture: 'price-bulk-crimson-leather',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Crimson Leather',
          '--------',
          'Stack Size: 5/20',
          'Maximum Item Level: 35',
          '--------',
          'Apply an Upgrading Forgemark to a modifier of your choice on an Armour or Belt, allowing you to upgrade the tier of the modifier at the Reforging Bench',
          '--------',
          'Right click this item then left click an armour or belt to apply it.',
          'Shift click to unstack.',
          'SMOKE_FIXTURE=price-result-crimson-leather.json'
        ].join('\n'),
        value: '0.60',
        volume: '777 exalted traded/hour',
        change: '+44.13% 7d',
        header: 'Other forgemarks',
        sibling: 'Crimson Copper'
      },
      {
        label: 'Soul Core of Tacati',
        capture: 'price-bulk-soul-core',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Soul Core of Tacati',
          '--------',
          'Stack Size: 1/1',
          '--------',
          'Right click this item then left click a socketed item to apply it.',
          'SMOKE_FIXTURE=price-result-soul-core-of-tacati.json'
        ].join('\n'),
        value: '40.74',
        volume: '52,219 exalted traded/hour',
        change: '+523.4% 7d',
        header: 'Other soul cores · nearest 16 of 52',
        sibling: 'Soul Core of Puhuarte'
      }
    ];
    const poe2BulkResults = [];
    for (const poe2Case of poe2BulkCases) {
      closePrice();
      await wait(250);
      await openPriceCheck({ itemText: poe2Case.text });
      await wait(1200);
      const poe2Bulk = await priceWin.webContents.executeJavaScript(
        `(() => {
          const text = document.body.innerText;
          const spark = document.querySelector('svg.currency-spark');
          return {
            title: document.querySelector('.currency-name')?.textContent?.trim() || '',
            value: document.querySelector('.item-price strong')?.textContent?.trim() || '',
            coin: document.querySelector('.item-price img.coin')?.getAttribute('title') || '',
            source: text.includes('poe.ninja'),
            volume: text.includes(${JSON.stringify(poe2Case.volume)}),
            change: text.includes(${JSON.stringify(poe2Case.change)}),
            spark: Boolean(spark),
            sparkUp: Boolean(spark && spark.classList.contains('is-up')),
            header: document.querySelector('.sibling-head')?.textContent?.trim() || '',
            siblings: document.querySelectorAll('.sibling').length,
            siblingFound: [...document.querySelectorAll('.sibling-name')].some(
              (el) => el.textContent === ${JSON.stringify(poe2Case.sibling)}
            ),
            valueLabel: text.includes('Value ≈'),
            buyableToast: text.includes('buyable now'),
            listingCards: document.querySelectorAll('.listing, [data-listing-toggle]').length,
            exchangeListings: text.includes('Exchange listings'),
            liveOffers: text.includes('Live offers'),
            offerRows: document.querySelectorAll('.currency-offers').length
          };
        })()`
      );
      await capture(priceWin, poe2Case.capture);
      const passed = Boolean(
        poe2Bulk.title === poe2Case.label &&
          poe2Bulk.value === poe2Case.value &&
          poe2Bulk.coin === 'Exalted Orb' &&
          poe2Bulk.source &&
          poe2Bulk.volume &&
          poe2Bulk.change &&
          poe2Bulk.spark &&
          poe2Bulk.sparkUp &&
          poe2Bulk.header === poe2Case.header &&
          poe2Bulk.siblings === 16 &&
          poe2Bulk.siblingFound &&
          poe2Bulk.valueLabel &&
          !poe2Bulk.buyableToast &&
          poe2Bulk.listingCards === 0 &&
          !poe2Bulk.exchangeListings &&
          !poe2Bulk.liveOffers &&
          poe2Bulk.offerRows === 0
      );
      poe2BulkResults.push({ label: poe2Case.label, passed, state: poe2Bulk });
    }
    priceBulkPoe2Ok = poe2BulkResults.every((entry) => entry.passed);
    if (!priceBulkPoe2Ok) console.log('SMOKE_POE2_BULK ' + JSON.stringify(poe2BulkResults, null, 2));
    closePrice();
    await wait(250);

    // Bulk item details (community wiki, mocked in smoke): clicking the main
    // "Item details" toggle or a family row expands what it is + known drop
    // info, and the hover title carries the summary; source link points at the
    // matching wiki page.
    const infoCases = [
      {
        label: 'Runic Astrolabe',
        capture: 'price-bulk-runic-info',
        open: 'main',
        text: [
          'Item Class: Currency Item',
          'Rarity: Currency',
          'Runic Astrolabe',
          '--------',
          'Stack Size: 1/10',
          '--------',
          'Adds an Empowered Shaped Region containing an Expedition Encounter',
          'SMOKE_FIXTURE=price-result-runic-astrolabe.json'
        ].join('\n'),
        expects: ['Runic Astrolabe is an astrolabe', 'Expedition', 'Originator Voidstone', 'PoE Wiki'],
        titleNeedle: 'Expedition',
        wikiUrl: 'https://www.poewiki.net/wiki/Runic_Astrolabe'
      },
      {
        label: 'Crimson Copper',
        capture: 'price-bulk-crimson-copper-info',
        open: 'sibling',
        sibling: 'Crimson Leather',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Crimson Copper',
          '--------',
          'Stack Size: 3/20',
          'Maximum Item Level: 35',
          '--------',
          'Apply an Upgrading Forgemark to a modifier of your choice on a Weapon or Quiver, allowing you to upgrade the tier of the modifier at the Reforging Bench',
          '--------',
          'Right click this item then left click a weapon or quiver to apply it.',
          'Shift click to unstack.',
          'SMOKE_FIXTURE=price-result-crimson-copper.json'
        ].join('\n'),
        expects: ['Upgrading Forgemark', 'Reforging Bench', 'Conquerors of Wraeclast', 'PoE 2 Wiki'],
        titleNeedle: 'Upgrading Forgemark',
        wikiUrl: 'https://www.poe2wiki.net/wiki/Crimson_Leather'
      },
      {
        label: 'Soul Core of Tacati',
        capture: 'price-bulk-soul-core-info',
        open: 'main',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Soul Core of Tacati',
          '--------',
          'Stack Size: 1/1',
          '--------',
          'Right click this item then left click a socketed item to apply it.',
          'SMOKE_FIXTURE=price-result-soul-core-of-tacati.json'
        ].join('\n'),
        expects: ['Magnitude of Poison', 'Augment Socket', 'Trial of Chaos', 'PoE 2 Wiki'],
        titleNeedle: 'Trial of Chaos',
        wikiUrl: 'https://www.poe2wiki.net/wiki/Soul_Core_of_Tacati'
      }
    ];
    const infoResults = [];
    for (const infoCase of infoCases) {
      closePrice();
      await wait(250);
      await openPriceCheck({ itemText: infoCase.text });
      await wait(1200);
      const hostExpr = infoCase.open === 'sibling'
        ? `[...document.querySelectorAll('.sibling')].find((li) => li.dataset.infoName === ${JSON.stringify(infoCase.sibling)})`
        : "document.querySelector('.bulk-info')";
      // Wait for the mocked wiki prefetch to fill the hover title, so the row is
      // in its settled state before clicking. A late render can still reset an
      // open panel; the retry below reopens it if that race happens.
      let titleReady = false;
      for (let attempt = 0; attempt < 12 && !titleReady; attempt += 1) {
        await wait(150);
        titleReady = await priceWin.webContents.executeJavaScript(
          `(() => {
            const host = ${hostExpr};
            const button = host?.querySelector('[data-info-toggle]');
            return Boolean(button && button.title && button.title !== 'Click for item details');
          })()`
        );
      }
      const openInfo = () => priceWin.webContents.executeJavaScript(
        `(() => {
          const host = ${hostExpr};
          const button = host?.querySelector('[data-info-toggle]');
          if (!button) return false;
          button.click();
          return true;
        })()`
      );
      let clicked = await openInfo();
      await wait(350);
      const panelOpen = await priceWin.webContents.executeJavaScript(
        `(() => {
          const host = ${hostExpr};
          const panel = host?.querySelector('[data-info-panel]');
          return Boolean(panel && !panel.hidden);
        })()`
      );
      if (!panelOpen) {
        await wait(250);
        clicked = (await openInfo()) || clicked;
        await wait(350);
      }
      const infoState = await priceWin.webContents.executeJavaScript(
        `(() => {
          const host = ${hostExpr};
          const panel = host?.querySelector('[data-info-panel]');
          const button = host?.querySelector('[data-info-toggle]');
          return {
            hidden: !panel || panel.hidden,
            text: panel?.innerText || '',
            title: button?.title || '',
            source: [...(panel?.querySelectorAll('[data-wiki-url]') || [])].map((el) =>
              el.getAttribute('data-wiki-url')
            )
          };
        })()`
      );
      await capture(priceWin, infoCase.capture);
      infoResults.push({
        label: infoCase.label,
        passed: Boolean(
          clicked &&
            !infoState.hidden &&
            infoCase.expects.every((needle) => infoState.text.includes(needle)) &&
            infoState.title.includes(infoCase.titleNeedle) &&
            infoState.source.includes(infoCase.wikiUrl)
        ),
        state: infoState
      });
    }
    priceInfoOk = infoResults.every((entry) => entry.passed);
    if (!priceInfoOk) console.log('SMOKE_INFO ' + JSON.stringify(infoResults, null, 2));
    closePrice();
    await wait(250);

    // PoE2 Enhancement allocations (Twisted Amulet): both "Allocates ..." lines
    // must be filterable and ticked by default (not "Read but not filterable"),
    // the base must be pinned, and the exact-pair fallback shows the relaxed
    // allocation chip instead of failing silently.
    closePrice();
    await wait(250);
    await openPriceCheck({
      itemText: [
        'Item Class: Amulets',
        'Rarity: Normal',
        'Twisted Amulet',
        '--------',
        'Item Level: 72',
        '--------',
        '{ Enhancement }',
        'Allocates Delayed Danger',
        '{ Enhancement }',
        'Allocates Killer Instinct',
        '--------',
        '{ Implicit Modifier }',
        '-1 Prefix Modifier allowed',
        'SMOKE_FIXTURE=price-result-twisted-amulet.json'
      ].join('\n')
    });
    await wait(1400);
    const enhancementState = await priceWin.webContents.executeJavaScript(
      `(() => {
        const text = document.body.innerText;
        const rows = [...document.querySelectorAll('.stat-row')].map((row) => ({
          text: row.querySelector('.stat-text')?.textContent?.trim() || '',
          badge: row.querySelector('.stat-tier-badge')?.textContent?.trim() || '',
          pressed: row.querySelector('.check')?.getAttribute('aria-pressed') || ''
        }));
        return {
          rows,
          unmatched: document.querySelectorAll('.unmatched-block').length,
          unmatchedText: text.includes('Read but not filterable'),
          relaxedChip: text.includes('allocation relaxed'),
          listingCards: document.querySelectorAll('.listing, [data-listing-toggle]').length,
          exactBase: text.includes('Exact base only: Twisted Amulet')
        };
      })()`
    );
    const allocationRows = enhancementState.rows.filter((row) =>
      /^Allocates /.test(row.text)
    );
    priceEnhancementOk = Boolean(
      allocationRows.length === 2 &&
        allocationRows.every((row) => row.pressed === 'true' && row.badge === 'E') &&
        enhancementState.rows.some(
          (row) => row.text === '-1 Prefix Modifier allowed' && row.pressed === 'false'
        ) &&
        enhancementState.unmatched === 0 &&
        !enhancementState.unmatchedText &&
        enhancementState.relaxedChip &&
        enhancementState.listingCards >= 1 &&
        enhancementState.exactBase
    );
    if (!priceEnhancementOk) {
      console.log('SMOKE_ENHANCEMENT ' + JSON.stringify(enhancementState, null, 2));
    }
    await capture(priceWin, 'price-enhancement-amulet');
    closePrice();
    await wait(250);

    // PoE2 Delirium Tablet: base pinned, mechanic implicit recognised, and
    // "10 uses remaining" becomes an editable default-ticked Uses remaining row.
    await openPriceCheck({
      itemText: [
        'Item Class: Tablet',
        'Rarity: Normal',
        'Delirium Tablet',
        '--------',
        'Item Level: 1',
        '--------',
        '{ Implicit Modifier }',
        'Adds a Mirror of Delirium to a Map',
        '10 uses remaining',
        '--------',
        'Can be used in a personal Map Device to add modifiers to a Map.',
        'SMOKE_FIXTURE=price-result-delirium-tablet.json'
      ].join('\n')
    });
    await wait(1400);
    const tabletState = await priceWin.webContents.executeJavaScript(
      `(() => {
        const text = document.body.innerText;
        const rows = [...document.querySelectorAll('.stat-row')].map((row) => ({
          text: row.querySelector('.stat-text')?.textContent?.trim() || '',
          pressed: row.querySelector('.check')?.getAttribute('aria-pressed') || '',
          min: row.querySelector('.stat-number')?.value ?? ''
        }));
        return {
          rows,
          unmatched: document.querySelectorAll('.unmatched-block').length,
          unmatchedText: text.includes('Read but not filterable'),
          exactBase: text.includes('Exact base only: Delirium Tablet'),
          listingCards: document.querySelectorAll('.listing, [data-listing-toggle]').length,
          hasMechanicRow: text.includes('Adds a Mirror of Delirium to a Map')
        };
      })()`
    );
    const usesRow = tabletState.rows.find((row) => row.text === 'Uses remaining');
    priceTabletOk = Boolean(
      usesRow &&
        usesRow.pressed === 'true' &&
        usesRow.min === '10' &&
        tabletState.unmatched === 0 &&
        !tabletState.unmatchedText &&
        tabletState.exactBase &&
        tabletState.listingCards >= 1 &&
        !tabletState.hasMechanicRow
    );
    if (!priceTabletOk) {
      console.log('SMOKE_TABLET ' + JSON.stringify(tabletState, null, 2));
    }
    await capture(priceWin, 'price-delirium-tablet');
    closePrice();
    await wait(250);

    // PoE2 corrupted unique: Vaal rolls can exceed the printed normal ranges
    // (110 on 50-100, fixed +100 Spirit becoming +119). They must stay as
    // editable minimums, never clamped back to 100/18 or hidden.
    await openPriceCheck({
      itemText: [
        'Item Class: Body Armours',
        'Rarity: Unique',
        'Enfolding Dawn',
        'Pilgrim Vestments',
        '--------',
        'Armour: 52 (augmented)',
        'Energy Shield: 34 (augmented)',
        '--------',
        'Sockets: S S ',
        '--------',
        'Item Level: 8',
        '--------',
        '{ Unique Modifier — Armour, Energy Shield }',
        '110(50-100)% increased Armour and Energy Shield',
        '{ Unique Modifier }',
        '+119(100) to Spirit',
        '{ Unique Modifier — Elemental, Fire, Cold, Lightning, Resistance }',
        '+19(10-20)% to all Elemental Resistances',
        '{ Unique Modifier — Mana }',
        'Gain no inherent bonus from Intelligence — Unscalable Value',
        '--------',
        'Corrupted',
        'SMOKE_FIXTURE=price-result-corrupted-unique.json'
      ].join('\n')
    });
    await wait(1400);
    const corruptedState = await priceWin.webContents.executeJavaScript(`(() => {
      const rows = [...document.querySelectorAll('.stat-row')].map((row) => {
        const minInput = row.querySelector('[data-min]');
        const maxInput = row.querySelector('[data-max]');
        return {
          text: row.querySelector('.stat-text')?.textContent?.trim() || '',
          min: minInput ? minInput.value : null,
          max: maxInput ? maxInput.value : null,
          disabled: minInput ? minInput.disabled : null,
          title: minInput?.title || ''
        };
      });
      return {
        rows,
        listingCards: document.querySelectorAll('.listing, [data-listing-toggle]').length,
        relaxed: document.body.innerText.includes('stats relaxed'),
        hint: Boolean(document.querySelector('.corrupted-roll-hint'))
      };
    })()`);
    const corruptArmour = corruptedState.rows.find(
      (row) => row.text === '110(50-100)% increased Armour and Energy Shield'
    );
    const corruptSpirit = corruptedState.rows.find((row) => row.text === '+119(100) to Spirit');
    const corruptRes = corruptedState.rows.find(
      (row) => row.text === '+19(10-20)% to all Elemental Resistances'
    );
    // Expand the listing into the GGG item preview and check the CORRUPTED
    // line uses the in-game red, not the rune blue.
    await priceWin.webContents.executeJavaScript(
      "document.querySelector('[data-listing-toggle]')?.click()"
    );
    await wait(350);
    const corruptedPreview = await priceWin.webContents.executeJavaScript(`(() => {
      const el = document.querySelector('.ggg-corrupt');
      return {
        text: (el?.textContent || '').trim(),
        color: el ? getComputedStyle(el).color : ''
      };
    })()`);
    priceCorruptedOk = Boolean(
      corruptArmour &&
        corruptArmour.min === '110' &&
        corruptArmour.max === '' &&
        corruptArmour.disabled === false &&
        corruptSpirit &&
        corruptSpirit.min === '119' &&
        corruptSpirit.max === '' &&
        corruptSpirit.disabled === false &&
        corruptSpirit.title.includes('Corrupted roll outside the normal range') &&
        corruptRes &&
        corruptRes.min === '19' &&
        corruptRes.max === '' &&
        corruptRes.disabled === false &&
        corruptedState.listingCards >= 1 &&
        !corruptedState.relaxed &&
        corruptedPreview.text === 'Corrupted' &&
        corruptedPreview.color === 'rgb(210, 0, 0)'
    );
    if (!priceCorruptedOk) {
      console.log(
        'SMOKE_CORRUPTED ' + JSON.stringify({ ...corruptedState, preview: corruptedPreview }, null, 2)
      );
    }
    await capture(priceWin, 'price-corrupted-unique');
    closePrice();
    await wait(250);

    // The lens must disappear with the panel and come back when the panel closes,
    // whichever path closed it.
    // Real path: the rail's "Hide overlay" button, then reopening from the lens.
    hideCompanion();
    await wait(250);
    showCompanion();
    await wait(300);
    await click(companionWindow, '#btn-close-companion');
    await wait(350);
    const panelHiddenByButton = !companionWindow.isVisible();
    showCompanion();
    await wait(350);
    const panelReopened = companionWindow.isVisible();
    const panelTopmost = companionWindow.isAlwaysOnTop();
    const panelOwnershipModelOk = !panelTopmost;
    const lensVisibleWithPanel = iconWindow.isVisible();
    const panelStaysInactive = !companionWindow.isFocused();
    hideCompanion();
    await wait(300);
    const lensRestored = iconWindow.isVisible();

    // Position memory: Windows only reports 'move', so this regressed silently before.
    // The drag path from the renderer ends in moveIcon(); exercise it directly too.
    const moveBase = iconWindow.getPosition();
    moveIcon({ x: moveBase[0] + 37, y: moveBase[1] + 19 });
    const movedPos = iconWindow.getPosition();
    const moveIconWorks = movedPos[0] === moveBase[0] + 37 && movedPos[1] === moveBase[1] + 19;
    iconWindow.setPosition(moveBase[0], moveBase[1]);
    await wait(900);

    const startPos = iconWindow.getPosition();
    iconWindow.setPosition(startPos[0] + 24, startPos[1] + 24);
    await wait(900);
    const storedIcon = settingsStore.get().icon || {};
    const iconMovedPersisted = storedIcon.x === startPos[0] + 24 && storedIcon.y === startPos[1] + 24;
    iconWindow.setPosition(startPos[0], startPos[1]);
    await wait(900);

    // N lens after alt-tab: GameWatch polls focus, so its cached gameFocused can
    // still be false when the lens is already clickable. The press must be
    // verified against the real window under the cursor and open the Companion.
    nativeOwnershipPaused = true;
    closePrice();
    hideCompanion();
    await wait(300);
    if (nativeOwnershipTimer) {
      clearInterval(nativeOwnershipTimer);
      nativeOwnershipTimer = null;
    }
    const lensWasTopmost = iconWindow.isAlwaysOnTop();
    const lensStoredPos = iconWindow.getPosition();
    // Run the hit test somewhere free of the Helper/Guide. If those windows
    // change size while the pending click is being verified, the overlap
    // resolver can move the lens between the probe and the click, which looks
    // like a missed lens click in the harness.
    const lensWorkArea = screen.getPrimaryDisplay().workArea;
    const lensTestPos = {
      x: lensWorkArea.x + Math.round(lensWorkArea.width * 0.55),
      y: lensWorkArea.y + Math.round(lensWorkArea.height * 0.55)
    };
    iconWindow.setPosition(lensTestPos.x, lensTestPos.y);
    iconWindow.setAlwaysOnTop(true, 'screen-saver');
    iconWindow.showInactive();
    await wait(250);
    const hitLensPos = iconWindow.getPosition();
    const hitLensDip = { x: hitLensPos[0] + 28, y: hitLensPos[1] + 28 };
    const hitLensPhysical = lensHitPoint(null, hitLensDip);
    // The real cursor must be at the lens for this synthetic press: the cursor
    // poll treats a distant pointer as a drag, which would skip the pending
    // click toggle even though the hit test itself succeeds.
    const cursorBeforeLens = screen.getCursorScreenPoint();
    let cursorBeforeLensPhysical = cursorBeforeLens;
    try {
      cursorBeforeLensPhysical = screen.dipToScreenPoint(cursorBeforeLens) || cursorBeforeLens;
    } catch {
      /* keep DIP as a fallback */
    }
    await clickthrough.setCursor(hitLensPhysical.x, hitLensPhysical.y).catch(() => false);
    await wait(120);
    const hitLensResult = await clickthrough.hitTest(hitLensPhysical.x, hitLensPhysical.y);
    const hitLensHwnd = windowHwndString(iconWindow);
    lensHitTestOk = clickthrough.hitAllowsLens(hitLensResult, hitLensHwnd);
    const focusedBeforeStaleTest = gameFocused;
    gameFocused = false;
    await wait(350);
    const staleLensPress = beginLensGesture(hitLensDip, null, { pending: true });
    if (staleLensPress) {
      staleLensPress.released = true;
      await verifyLensPress(staleLensPress);
      await wait(300);
      lensStaleFocusClickOk = Boolean(
        companionWindow && !companionWindow.isDestroyed() && companionWindow.isVisible()
      );
    }
    gameFocused = focusedBeforeStaleTest;
    hideCompanion();
    await wait(250);
    iconWindow.setPosition(lensStoredPos[0], lensStoredPos[1]);
    await wait(300);
    await clickthrough
      .setCursor(cursorBeforeLensPhysical.x, cursorBeforeLensPhysical.y)
      .catch(() => false);
    await wait(120);
    iconWindow.setAlwaysOnTop(lensWasTopmost);
    nativeOwnershipPaused = false;
    startNativeOwnershipWatch();

    // Opening the panel while click-through is on must hand the mouse back, or the
    // panel cannot be closed and the lens stays hidden — the "S disappeared" bug.
    setClickThrough(true);
    showCompanion();
    await wait(200);
    const clickThroughRecovered = !clickThrough && companionWindow.isVisible();
    hideCompanion();
    await wait(200);

    // Theme wiring: settings must reach every window live, including Compare,
    // the campaign guide and the regex palette.
    setTasksPinned(true);
    openRegexPalette();
    await wait(700);
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'light' } })"
    );
    showCompanion();
    await wait(600);
    themeWiringOk = await companionWindow.webContents.executeJavaScript(
      "document.body.classList.contains('theme-light') && getComputedStyle(document.body).getPropertyValue('--bg').trim() === '#e9e5df'"
    );
    await capture(companionWindow, 'theme-ivory');
    compareWindow = ensureCompareWindow();
    compareWindow.showInactive();
    if (compareWindow.webContents.isLoading()) {
      await new Promise((resolve) => compareWindow.webContents.once('did-finish-load', resolve));
    }
    await wait(800);
    const compareThemeState = await compareWindow.webContents.executeJavaScript(
      "(async () => { const shell = document.querySelector('.compare-shell'); let stateTheme = null; let stateError = null; try { stateTheme = (await window.nyxih.getState()).settings.ui.theme; } catch (error) { stateError = error.message; } return { cls: document.body.className, theme: document.documentElement.dataset.theme, stateTheme, stateError, bg: shell ? getComputedStyle(shell).backgroundColor : null, vars: getComputedStyle(document.body).getPropertyValue('--glass').trim() }; })()"
    );
    console.log('COMPARE_THEME_STATE ' + JSON.stringify(compareThemeState));
    compareThemeOk = String(compareThemeState.bg || '').includes('249');
    compareRuleOk = await compareWindow.webContents.executeJavaScript(
      "(() => { const r = document.querySelector('.brand-rule'); const s = document.querySelector('.compare-shell'); return !!r && !!s && Math.abs(r.getBoundingClientRect().width - (s.getBoundingClientRect().width - 2)) < 4; })()"
    );
    await capture(compareWindow, 'compare-ivory');
    compareWindow.hide();
    for (const theme of ['wraeclast', 'graphite', 'brass']) {
      await companionWindow.webContents.executeJavaScript(
        `window.nyxih.updateSettings({ ui: { theme: '${theme}' } })`
      );
      showCompanion();
      await wait(450);
      const applied = await companionWindow.webContents.executeJavaScript(
        `document.body.classList.contains('theme-${theme}')`
      );
      const taskApplied = tasksWindow && !tasksWindow.isDestroyed()
        ? await tasksWindow.webContents.executeJavaScript(
            `document.body.classList.contains('theme-${theme}')`
          )
        : false;
      const regexApplied = regexPaletteWindow && !regexPaletteWindow.isDestroyed()
        ? await regexPaletteWindow.webContents.executeJavaScript(
            `document.body.classList.contains('theme-${theme}')`
          )
        : false;
      themeVariantsOk = themeVariantsOk && Boolean(applied) && Boolean(taskApplied) && Boolean(regexApplied);
      await capture(companionWindow, `theme-${theme}`);
    }
    hideCompanion();
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'blue' } })"
    );
    closeRegexPalette();
    setTasksPinned(false);
    await wait(300);

    // Brand marks in every secondary window must be the N logo, and a focused
    // note must not make the lens toggle the Companion off behind it.
    const noteWin = openNoteWindow({ name: 'Smoke note', body: 'Smoke note body' });
    await wait(650);
    const noteLogoOk = await noteWin.webContents.executeJavaScript(
      "(() => { const i = document.querySelector('.note-brand img'); return !!i && i.complete && i.naturalWidth > 0; })()"
    );
    const noteRuleOk = await noteWin.webContents.executeJavaScript(
      "(() => { const r = document.querySelector('.brand-rule'); const h = document.querySelector('.note-head'); return !!r && !!h && Math.abs(r.getBoundingClientRect().width - h.getBoundingClientRect().width) < 3; })()"
    );
    await capture(noteWin, 'note-brand');
    noteWin.focus();
    await wait(400);
    const noteWasFocused = noteWin.isFocused();
    showCompanion();
    await wait(350);
    toggleCompanion();
    await wait(450);
    noteLensOk = Boolean(noteWasFocused) && companionWindow.isVisible() && companionWindow.isFocused();
    noteWin.hide();
    hideCompanion();
    await wait(250);

    await openSearchWindow();
    await wait(900);
    const searchLogoOk = await searchWindow.webContents.executeJavaScript(
      "(() => { const i = document.querySelector('.search-brand-mark img'); return !!i && i.complete && i.naturalWidth > 0; })()"
    );
    const searchRuleOk = await searchWindow.webContents.executeJavaScript(
      "(() => { const r = document.querySelector('.brand-rule'); const h = document.querySelector('.search-top'); return !!r && !!h && Math.abs(r.getBoundingClientRect().width - h.getBoundingClientRect().width) < 3; })()"
    );
    searchSortOk = await searchWindow.webContents.executeJavaScript(`(() => {
      const S = window.NyxihSearchSort;
      if (!S || typeof S.sortListings !== 'function' || typeof S.findStatIdForModKey !== 'function') return false;
      const key = '#% increased Physical Damage';
      const sorted = S.sortListings(
        [
          { id: 'a', mods: [{ key, text: '10% increased Physical Damage' }] },
          { id: 'b', mods: [{ key, text: '20% increased Physical Damage' }] }
        ],
        { sortKey: 'mod', sortModKey: key, sortDir: -1 }
      );
      const statId = S.findStatIdForModKey(
        { stats: [{ entries: [{ id: 'explicit.stat_test', text: key }] }] },
        key
      );
      return sorted[0]?.id === 'b' && statId === 'explicit.stat_test';
    })()`);
    searchCardOk = await searchWindow.webContents.executeJavaScript(`(async () => {
      window.serverSortByKey = async () => false;
      window.serverSortByModifier = async () => false;
      const listed = new Date(Date.now() - 28 * 60000).toISOString();
      const make = (id, name, ilvl, amount, dps, phys) => ({
        id,
        account: 'Montecarla90#8926',
        price: { amount, currency: 'chaos', icon: null },
        indexed: listed,
        goldFee: 1805,
        rarity: 'rare',
        name,
        typeLine: 'Skinning Knife',
        baseType: 'Skinning Knife',
        icon: null,
        ilvl,
        corrupted: false,
        quality: null,
        sockets: null,
        whisper: 'whisper-' + id,
        hideoutToken: 'token-' + id,
        stats: { dps, pdps: dps * 0.8, edps: dps * 0.2, aps: 1.5, crit: 10 },
        preview: {
          itemClass: 'Daggers',
          properties: [{ name: 'Physical Damage', values: ['10-20'], key: 'physical-damage', value: phys }],
          requirements: [{ name: 'Level', values: ['20'] }, { name: 'Dex', values: ['25'] }, { name: 'Int', values: ['19'] }]
        },
        runes: [{ typeLine: 'Lesser Storm Rune', kind: 'rune', icon: '' }],
        mods: [
          { text: 'Gain 10 Life per enemy killed', key: 'Gain # Life per enemy killed', label: 'implicit', type: 'implicit', affixes: [] },
          { text: 'Adds 1 to 10 Lightning Damage', key: 'Adds # to # Lightning Damage', label: 'rune', type: 'rune', affixes: [] },
          { text: 'Bonded: 30% increased Ignite Magnitude', key: 'Bonded: #% increased Ignite Magnitude', label: 'rune', type: 'rune', bonded: true, affixes: [] },
          { text: '+15% to Chaos Resistance', key: '+#% to Chaos Resistance', label: 'desecrated', type: 'desecrated', affixes: [] },
          { text: '+50 to maximum Life', key: '+# to maximum Life', label: 'fractured', type: 'fractured', affixes: [] },
          { text: 'Grants Skill: Level 18 Impaling Blade', key: 'Grants Skill: Level # Impaling Blade', label: 'grant', type: 'grant', icon: '', affixes: [] },
          {
            text: phys + '% increased Physical Damage',
            key: '#% increased Physical Damage',
            label: 'explicit',
            type: 'explicit',
            affixes: [{ name: 'Heavy', tier: 'P8', level: 8, magnitudes: [{ min: '15', max: '19' }] }]
          },
          {
            text: 'Adds 5 to 7 Physical Damage',
            key: 'Adds # to # Physical Damage',
            label: 'explicit',
            type: 'explicit',
            affixes: [{ name: 'Burnished', tier: 'P8', level: 8, magnitudes: [{ min: '4', max: '6' }, { min: '7', max: '11' }] }]
          },
          {
            text: '+34 to Accuracy Rating',
            key: '+# to Accuracy Rating',
            label: 'explicit',
            type: 'explicit',
            affixes: [
              { name: 'of Shining', tier: 'S3', level: 8, magnitudes: [{ min: '10', max: '20' }] },
              { name: "Squire's", tier: 'P8', level: 8, magnitudes: [{ min: '16', max: '20' }] }
            ]
          }
        ]
      });
      renderResults({
        id: 'test',
        total: 2,
        url: 'https://example.test',
        travelReady: 1,
        listings: [make('a', 'Dread Skewer', 70, 1, 100, 10), make('b', 'Kraken Song', 80, 2, 150, 20)]
      });
      const order = () => [...document.querySelectorAll('.ggg-card .ggg-title')].map((el) => el.textContent.toLowerCase()).join(',');
      const modRow = (key) => [...document.querySelectorAll('[data-mod-key]')].find((button) => button.dataset.modKey === key);
      const before = order();
      modRow('#% increased Physical Damage').click();
      await new Promise((resolve) => setTimeout(resolve, 80));
      const modDesc = order();
      modRow('#% increased Physical Damage').click();
      await new Promise((resolve) => setTimeout(resolve, 80));
      const modAsc = order();
      document.querySelector('[data-sort-key="dps"]').click();
      await new Promise((resolve) => setTimeout(resolve, 80));
      const dpsDesc = order();
      const card = document.querySelector('.ggg-card');
      const layout = card ? getComputedStyle(card.querySelector('.ggg-layout')).gridTemplateColumns : '';
      const physicsRow = card?.querySelector('[data-mod-key="Adds # to # Physical Damage"]');
      const accuracyRow = card?.querySelector('[data-mod-key="+# to Accuracy Rating"]');
      return before === 'dread skewer,kraken song' &&
        modDesc === 'kraken song,dread skewer' &&
        modAsc === 'dread skewer,kraken song' &&
        dpsDesc === 'kraken song,dread skewer' &&
        document.getElementById('query-status').value === 'securable' &&
        layout.split(' ').length === 3 &&
        !!card.querySelector('.ggg-item .result-icon-frame') &&
        !!card.querySelector('.ggg-side .ggg-price') &&
        !!card.querySelector('.ggg-item .ggg-sockets .ggg-socket') &&
        (card.querySelector('.ggg-sockets .ggg-socket')?.getAttribute('title') || '').includes('Lesser Storm Rune') &&
        !card.querySelector('.ggg-runes') &&
        Math.abs(
          (() => { const f = card.querySelector('.ggg-item .result-icon-frame').getBoundingClientRect(); const s = card.querySelector('.ggg-item .ggg-socket').getBoundingClientRect(); return (s.x + s.width / 2) - (f.x + f.width / 2); })()
        ) < 4 &&
        Math.abs(
          (() => { const f = card.querySelector('.ggg-item .result-icon-frame').getBoundingClientRect(); const s = card.querySelector('.ggg-item .ggg-socket').getBoundingClientRect(); return (s.y + s.height / 2) - (f.y + f.height / 2); })()
        ) < 4 &&
        card.querySelector('[data-mod-key="Adds # to # Lightning Damage"] .ggg-mod-text')?.style.color === 'rgb(176, 216, 232)' &&
        card.querySelector('[data-mod-key="Bonded: #% increased Ignite Magnitude"] .ggg-mod-text')?.style.color === 'rgb(176, 216, 232)' &&
        card.querySelector('[data-mod-key="+#% to Chaos Resistance"] .ggg-mod-text')?.style.color === 'rgb(134, 201, 140)' &&
        card.querySelector('[data-mod-key="+# to maximum Life"] .ggg-mod-text')?.style.color === 'rgb(200, 168, 106)' &&
        !!card.querySelector('.ggg-grant .ggg-grant-icon') &&
        (card.querySelector('.ggg-grant')?.textContent || '').includes('Impaling Blade') &&
        getComputedStyle(card.querySelector('.ggg-grant .ggg-mod-text')).color === 'rgb(128, 128, 255)' &&
        card.classList.contains('rarity-frame-rare') &&
        getComputedStyle(card.querySelector('.ggg-title')).color === 'rgb(240, 216, 120)' &&
        card.querySelector('[data-mod-key="Gain # Life per enemy killed"] .ggg-mod-text')?.style.color === 'rgb(128, 128, 255)' &&
        getComputedStyle(card).backgroundImage.includes('linear-gradient') &&
        getComputedStyle(card.querySelector('.ggg-head')).backgroundColor === 'rgba(0, 0, 0, 0)' &&
        getComputedStyle(card.querySelector('.ggg-title')).fontFamily.toLowerCase().includes('fontin smallcaps') &&
        card.querySelector('.ggg-mod .ggg-tier-base')?.textContent === '' &&
        physicsRow?.querySelector('.ggg-tier-hover')?.textContent === 'P8[4-6 to 7-11]' &&
        physicsRow?.querySelector('.ggg-name-hover')?.textContent === 'Burnished(<=8)' &&
        accuracyRow?.querySelector('.ggg-tier-base')?.textContent === 'S3+P8' &&
        accuracyRow?.querySelector('.ggg-tier-hover')?.textContent === 'S3[10-20]+P8[16-20]' &&
        accuracyRow?.querySelector('.ggg-name-hover')?.textContent === "of Shining(<=8)+Squire's(<=8)" &&
        card.querySelector('.ggg-listed')?.textContent === 'listed 28 minutes ago';
    })()`);
    if (searchCardOk) await capture(searchWindow, 'search-card');
    if (searchCardOk) {
      const beforeHover = await searchWindow.webContents.executeJavaScript(`(() => {
        const card = document.querySelector('.ggg-card');
        const row = document.querySelector('[data-mod-key="Adds # to # Physical Damage"]');
        return [card.getBoundingClientRect().height, row.getBoundingClientRect().height];
      })()`);
      await searchWindow.webContents.executeJavaScript(`(() => {
        const row = document.querySelector('[data-mod-key="Adds # to # Physical Damage"]');
        if (row) row.classList.add('is-demo-hover');
      })()`);
      await wait(250);
      searchHoverOk = await searchWindow.webContents.executeJavaScript(`(() => {
        const card = document.querySelector('.ggg-card');
        const row = document.querySelector('[data-mod-key="Adds # to # Physical Damage"]');
        if (!card || !row) return false;
        const tierBase = row.querySelector('.ggg-tier-base');
        const tierHover = row.querySelector('.ggg-tier-hover');
        const nameHover = row.querySelector('.ggg-name-hover');
        return Math.abs(card.getBoundingClientRect().height - ${JSON.stringify(beforeHover[0])}) < 0.5 &&
          Math.abs(row.getBoundingClientRect().height - ${JSON.stringify(beforeHover[1])}) < 0.5 &&
          getComputedStyle(tierBase).display === 'none' &&
          getComputedStyle(tierHover).display !== 'none' &&
          getComputedStyle(nameHover).display !== 'none';
      })()`);
      await capture(searchWindow, 'search-card-hover');
      await searchWindow.webContents.executeJavaScript(`(() => {
        document.querySelectorAll('.is-demo-hover').forEach((el) => el.classList.remove('is-demo-hover'));
      })()`);
    }
    // Let the initial filter/leagues load finish before driving the busy UI.
    for (let attempt = 0; attempt < 30; attempt++) {
      const ready = await searchWindow.webContents.executeJavaScript(
        "document.getElementById('search-activity').hidden && !document.querySelector('.search-loading') && !document.getElementById('run-search').disabled"
      );
      if (ready) break;
      await wait(100);
    }
    searchFeedbackOk = await searchWindow.webContents.executeJavaScript(`(() => {
      const S = window.NyxihSearchActivity;
      if (!S) return false;
      clearSearchError();
      renderSearchActivity();
      startSearchActivity('search', S.label('search').text);
      renderSearchLoading('search');
      const strip = document.getElementById('search-activity');
      const button = document.getElementById('run-search');
      const spinner = document.querySelector('.search-loading .search-spinner');
      const loading = document.querySelector('.search-loading');
      const busyOk = !strip.hidden &&
        strip.getAttribute('aria-busy') === 'true' &&
        button.disabled &&
        button.classList.contains('is-busy') &&
        button.textContent.includes('Searching') &&
        !!loading &&
        loading.textContent.includes('Searching the trade site') &&
        !!spinner &&
        getComputedStyle(spinner).animationName === 'search-spin' &&
        document.getElementById('results-count').textContent === 'Searching…';
      stopSearchActivity('search');
      renderEmptyResults();
      updateDirtyIndicator();
      const idleOk = strip.hidden && !button.disabled && !button.classList.contains('is-busy') && button.textContent === 'Search';
      showSearchError('Simulated slow trade site');
      const errorOk = !strip.hidden &&
        strip.classList.contains('is-error') &&
        document.getElementById('search-activity-text').textContent.includes('Simulated slow trade site') &&
        !loading.isConnected;
      clearSearchError();
      renderSearchActivity();
      return busyOk && idleOk && errorOk && strip.hidden;
    })()`);
    await capture(searchWindow, 'search-brand');
    // PoE1-mode autocomplete: Rain of Blades is a PoE2 gem, so the PoE1 item
    // list has no entry. Instead of a bare "No item match.", the dropdown names
    // the other game and tells the user to switch profile.
    searchOtherHintOk = await searchWindow.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const input = document.getElementById('query-name');
      input.focus();
      input.value = 'rain of blades';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(900);
      const box = document.getElementById('item-suggestions');
      const text = box?.textContent || '';
      const ok = !box.hidden &&
        text.includes('No match in Path of Exile 1') &&
        text.includes('Found in Path of Exile 2') &&
        text.includes('Rain of Blades');
      return ok;
    })()`);
    if (!searchOtherHintOk) console.log('SMOKE_SEARCH_OTHER_HINT failed');
    if (searchOtherHintOk) await capture(searchWindow, 'search-other-game');
    // Switch the profile while Trade Search is open: the header, league, item
    // list and suggestions must follow to Path of Exile 2 (this is the user's
    // exact failure: PoE2 gems not found because the window stayed on PoE1).
    searchProfileSwitchOk = await searchWindow.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const label = () => document.getElementById('search-game-label')?.textContent || '';
      await window.nyxih.updateSettings({ gameProfile: 'poe2', gameProfileAuto: false });
      for (let i = 0; i < 50 && label() !== 'Path of Exile 2'; i += 1) await wait(120);
      await wait(1800);
      const input = document.getElementById('query-name');
      input.focus();
      input.value = 'rain of blades';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(900);
      const box = document.getElementById('item-suggestions');
      const names = [...(box?.querySelectorAll('[data-item-name]') || [])].map((button) => button.dataset.itemName);
      const league = document.getElementById('query-league');
      const uncutItems = await window.nyxih.tradeSearchSuggest('uncut spirit gem');
      const uncutOk = (uncutItems || []).some((item) => item.name === 'Uncut Spirit Gem (Level 4)');
      const ok = label() === 'Path of Exile 2' &&
        names.includes('Rain of Blades') &&
        uncutOk &&
        !(box?.textContent || '').includes('Found in Path of Exile 1') &&
        Boolean(league && league.options.length > 0);
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (box) box.hidden = true;
      return ok;
    })()`);
    // Gem listings: sockets, keyword tags and the skill description; no bogus
    // "Item Level: 0" line. Matches the in-game PoE2 trade tooltip for Rain of
    // Blades; rendered here while the profile is Path of Exile 2.
    searchGemCardOk = await searchWindow.webContents.executeJavaScript(`(() => {
      renderResults({
        id: 'gem-test',
        total: 1,
        url: 'https://example.test',
        travelReady: 1,
        listings: [{
          id: 'gem-1',
          account: 'GemSeller#1234',
          price: { amount: 1, currency: 'exalted', icon: null },
          indexed: new Date().toISOString(),
          goldFee: null,
          rarity: 'gem',
          gem: true,
          name: '',
          typeLine: 'Rain of Blades',
          baseType: 'Rain of Blades',
          itemClass: 'Skill Gems',
          icon: null,
          ilvl: 0,
          corrupted: false,
          quality: null,
          sockets: 2,
          whisper: 'whisper-gem',
          hideoutToken: 'token-gem',
          stats: {},
          preview: {
            itemClass: 'Gem',
            gem: true,
            gemSockets: ['W', 'W'],
            tags: ['Attack', 'Buff', 'Trigger', 'AoE', 'Duration'],
            description: 'Pour your Runic Ward into conjuring blades. For the duration of the Buff, these blades fall on enemies Hit by your Projectile Attacks.',
            helpText: 'Skills can be managed in the Skills Panel.',
            properties: [
              { name: 'Level', values: ['20 (Max)'], key: 'level', value: 20 },
              { name: 'Cost', values: ['59 Ward'], key: 'cost', value: 59 },
              { name: 'Cooldown Time', values: ['10.00s'], key: 'cooldown-time', value: 10 }
            ],
            requirements: [{ name: 'Level', values: ['90'] }]
          },
          runes: [],
          mods: []
        }]
      });
      const card = document.querySelector('.ggg-card');
      if (!card) return false;
      return card.querySelectorAll('.ggg-gem-socket').length === 2 &&
        [...card.querySelectorAll('.ggg-tag')].map((el) => el.textContent.trim()).join('|') === 'Attack|Buff|Trigger|AoE|Duration' &&
        (card.querySelector('.ggg-description')?.textContent || '').includes('Pour your Runic Ward into conjuring blades') &&
        card.querySelector('.ggg-title')?.textContent.includes('Rain of Blades') &&
        !card.textContent.includes('Item Level:') &&
        card.textContent.includes('20 (Max)') &&
        card.textContent.includes('59 Ward') &&
        card.textContent.includes('10.00s') &&
        card.textContent.includes('Requires:') &&
        card.textContent.includes('Level: 90');
    })()`);
    if (searchGemCardOk) {
      await wait(250);
      await capture(searchWindow, 'search-gem-card');
    } else {
      console.log('SMOKE_SEARCH_GEM failed');
    }
    // Return the profile to PoE1 for the remaining checks; the smoke harness
    // restores the user's actual profile (and auto setting) before it exits.
    const switchedBack = await searchWindow.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const label = () => document.getElementById('search-game-label')?.textContent || '';
      await window.nyxih.updateSettings({ gameProfile: 'poe1', gameProfileAuto: false });
      for (let i = 0; i < 50 && label() !== 'Path of Exile 1'; i += 1) await wait(120);
      await wait(1200);
      return label() === 'Path of Exile 1';
    })()`);
    searchProfileSwitchOk = Boolean(searchProfileSwitchOk && switchedBack);
    if (!searchProfileSwitchOk) console.log('SMOKE_SEARCH_PROFILE failed');
    closeSearchWindow({ focusGame: false });
    await wait(350);

    await openMarketWindow();
    await wait(900);
    const marketLogoOk = await marketWindow.webContents.executeJavaScript(
      "(() => { const i = document.querySelector('.market-brand-mark img'); return !!i && i.complete && i.naturalWidth > 0; })()"
    );
    const marketRuleOk = await marketWindow.webContents.executeJavaScript(
      "(() => { const r = document.querySelector('.brand-rule'); const h = document.querySelector('.market-top'); return !!r && !!h && Math.abs(r.getBoundingClientRect().width - h.getBoundingClientRect().width) < 3; })()"
    );
    await capture(marketWindow, 'market-brand');
    closeMarketWindow();
    await wait(350);

    await openServicesWindow({ tab: 'board' });
    await wait(1500);
    servicesLogoOk = await servicesWindow.webContents.executeJavaScript(
      "(() => { const i = document.querySelector('.services-brand-mark img'); return !!i && i.complete && i.naturalWidth > 0; })()"
    );
    servicesBoardOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const cards = document.querySelectorAll('.svc-card').length;
      const tabs = document.querySelectorAll('.services-tab').length;
      const cats = document.querySelectorAll('.services-cat-row').length;
      const preview = document.querySelector('.services-preview-strip')?.textContent.includes('Preview mode');
      const sample = [...document.querySelectorAll('.svc-card')].some((card) => card.textContent.includes('The Arbiter'));
      const bulkCard = document.querySelector('.svc-card-bulk');
      const bulkIcons = bulkCard ? bulkCard.querySelectorAll('img.svc-coin, img.svc-item-icon').length : 0;
      return cards >= 4 && tabs === 4 && cats >= 4 && preview && sample && bulkIcons >= 2;
    })()`);
    await capture(servicesWindow, 'services-board');
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.svc-card-bulk')?.scrollIntoView({ block: 'center' })");
    await wait(300);
    await capture(servicesWindow, 'services-board-bulk');
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.services-content')?.scrollTo(0, 0)");
    await wait(220);

    // Preview Client.txt AFK / return: presence chip and Available-now visibility.
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"demo-afk\"]')?.click()");
    await wait(380);
    const afkOn = await servicesWindow.webContents.executeJavaScript(`(() => {
      return !!document.querySelector('.services-auto-chip') &&
        document.querySelector('.services-presence-pill')?.textContent.includes('AFK · auto') &&
        !document.querySelector('.svc-card-own');
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"demo-return\"]')?.click()");
    await wait(380);
    const afkOff = await servicesWindow.webContents.executeJavaScript(`(() => {
      return !document.querySelector('.services-auto-chip') &&
        document.querySelector('.services-presence-pill')?.textContent.includes('Available') &&
        !!document.querySelector('.svc-card-own');
    })()`);
    servicesAutoOk = Boolean(afkOn && afkOff);
    // Let the AFK/return toast clear before capturing the minimal New request popup.
    await wait(2500);

    await servicesWindow.webContents.executeJavaScript("document.querySelector('.services-icon-btn[data-action=\"open-incoming\"]')?.click()");
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible()) break;
      await wait(150);
    }
    await wait(350);
    const popupIndependent = Boolean(
      incomingRequestWindow &&
        !incomingRequestWindow.isDestroyed() &&
        incomingRequestWindow !== servicesWindow &&
        incomingRequestWindow.isVisible()
    );
    const popupBounds = popupIndependent ? incomingRequestWindow.getBounds() : null;
    const popupArea = screen.getPrimaryDisplay().workArea;
    const incomingState = popupIndependent
      ? await incomingRequestWindow.webContents.executeJavaScript(`(() => {
          const popup = document.querySelector('.incoming-popup');
          if (!popup) return null;
          const rule = popup.querySelector('img.brand-rule');
          return {
            title: popup.querySelector('.incoming-title')?.textContent.trim() || '',
            ruleLoaded: !!rule && rule.complete && rule.naturalWidth > 0,
            text: popup.querySelector('.incoming-line')?.textContent.trim() || '',
            buttons: [...popup.querySelectorAll('.incoming-actions .svc-btn')].map((b) => b.textContent.trim()),
            width: Math.round(popup.getBoundingClientRect().width),
            body: popup.innerText
          };
        })()`)
      : null;
    const servicesModalOpen = await servicesWindow.webContents.executeJavaScript(
      "Boolean(document.querySelector('.svc-modal-mini, .svc-modal-incoming'))"
    );
    servicesIncomingOk = Boolean(
      popupIndependent &&
        incomingState &&
        incomingState.title === 'New request' &&
        incomingState.ruleLoaded &&
        incomingState.text === '@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"' &&
        incomingState.buttons.length === 2 &&
        incomingState.buttons[0] === 'Invite' &&
        incomingState.buttons[1] === 'Decline' &&
        incomingState.width <= 460 &&
        !/Accept|One action per click|Copy reply|NX-7K3F2A|Ready when you are/.test(incomingState.body) &&
        !servicesModalOpen &&
        popupBounds &&
        Math.abs(popupBounds.x + popupBounds.width / 2 - (popupArea.x + popupArea.width / 2)) <= 2 &&
        Math.abs(popupBounds.y + popupBounds.height - (popupArea.y + popupArea.height - 18)) <= 2
    );
    if (!servicesIncomingOk) {
      console.log(
        'SMOKE_INCOMING ' +
          JSON.stringify(
            { incomingState, popupBounds, popupArea, popupIndependent, servicesModalOpen },
            null,
            2
          )
      );
    }
    await capture(incomingRequestWindow, 'services-incoming');

    // Decline: closes the popup, queues the "your request was declined" whisper.
    await incomingRequestWindow.webContents.executeJavaScript(
      "document.querySelector('.incoming-actions [data-action=\"decline\"]')?.click()"
    );
    await wait(450);
    const popupHiddenAfterDecline = Boolean(
      !incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible()
    );
    const declineToast = await servicesWindow.webContents.executeJavaScript(
      "document.querySelector('.svc-toast')?.textContent || ''"
    );
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.services-tab[data-tab=\"requests\"]')?.click()");
    await wait(350);
    const declineMessage = await servicesWindow.webContents.executeJavaScript(`(() => {
      const card = document.querySelector('.svc-req-card');
      return { text: card?.innerText || '', message: card?.querySelector('code')?.textContent || '' };
    })()`);
    const declineOk = Boolean(
      popupHiddenAfterDecline &&
        declineToast.includes('Declined — message queued') &&
        declineMessage.message === '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.'
    );

    // Fresh sample request -> standalone popup; Invite accepts + invites in one click.
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"new-incoming\"]')?.click()");
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible()) break;
      await wait(150);
    }
    await wait(300);
    await incomingRequestWindow.webContents.executeJavaScript(
      "document.querySelector('.incoming-actions [data-action=\"invite\"]')?.click()"
    );
    await wait(450);
    const popupHiddenAfterInvite = Boolean(
      !incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible()
    );
    const invitedState = await servicesWindow.webContents.executeJavaScript(`(() => {
      const toast = document.querySelector('.svc-toast')?.textContent || '';
      const card = document.querySelector('.svc-req-card');
      return { toast, cardText: card?.innerText || '' };
    })()`);
    const invited = Boolean(
      popupHiddenAfterInvite &&
        invitedState.toast.includes('Invite queued: /invite Astra') &&
        invitedState.cardText.includes('Invited')
    );

    // Party/area sync on the request desk card: buyer joins -> one open spot held; leaves -> back.
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.svc-req-card [data-action=\"demo-party-join\"]')?.click()");
    await wait(420);
    const joined = await servicesWindow.webContents.executeJavaScript(`(() => {
      const card = document.querySelector('.svc-req-card');
      const sync = card?.querySelector('.svc-party-sync');
      return !!sync && sync.classList.contains('is-joined') && card.innerText.includes('1 open left') &&
        !card.querySelector('[data-action="demo-party-leave"]')?.disabled;
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.svc-req-card [data-action=\"demo-party-leave\"]')?.click()");
    await wait(420);
    const partyLeft = await servicesWindow.webContents.executeJavaScript(`(() => {
      const card = document.querySelector('.svc-req-card');
      const sync = card?.querySelector('.svc-party-sync');
      return !!sync && !sync.classList.contains('is-joined') &&
        !card.querySelector('[data-action="demo-party-join"]')?.disabled;
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.svc-req-card [data-action=\"demo-party-join\"]')?.click()");
    await wait(420);
    const partyRejoined = await servicesWindow.webContents.executeJavaScript(`(() => {
      return !!document.querySelector('.svc-req-card .svc-party-sync.is-joined');
    })()`);
    servicesSpotSyncOk = Boolean(joined && partyLeft && partyRejoined);

    const requestsReady = await servicesWindow.webContents.executeJavaScript(`(() => {
      return document.querySelectorAll('.svc-req-card').length >= 2 && !!document.querySelector('[data-action="buyer-complete"]');
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"buyer-complete\"]')?.click()");
    await wait(350);
    servicesReviewOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const review = document.querySelector('.svc-review');
      return !!review && review.textContent.includes('How was your service with CraftyMira') && !!document.querySelector('[data-action="review-submit"]');
    })()`);
    await capture(servicesWindow, 'services-requests');
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"review-up\"]')?.click()");
    await wait(180);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"review-submit\"]')?.click()");
    await wait(320);
    servicesReviewSubmitOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const done = document.querySelector('.svc-review-done');
      return !!done && done.textContent.includes('Good') && document.querySelector('.svc-review')?.textContent.includes('Review posted');
    })()`);
    servicesActionsOk = Boolean(invited && declineOk && requestsReady);

    await servicesWindow.webContents.executeJavaScript("document.querySelector('.services-tab[data-tab=\"post\"]')?.click()");
    await wait(450);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"publish-listing\"]')?.click()");
    await wait(250);
    servicesTitleRequiredOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const error = document.querySelector('.svc-form-error');
      return !!error && /title/i.test(error.textContent);
    })()`);
    const bossOptionsOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const select = document.getElementById('post-target');
      return !!select && select.options.length > 20 && select.querySelectorAll('optgroup').length >= 2;
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"post-subtype\"][data-subtype=\"trial\"]')?.click()");
    await wait(280);
    const trialOptionsOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const select = document.getElementById('post-target');
      if (!select) return false;
      const text = [...select.options].map((option) => option.textContent).join('|');
      return text.includes('Trial of the Sekhemas — all 8 points') &&
        text.includes('3rd & 4th points') &&
        text.includes('Trial of Chaos');
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"post-category\"][data-category=\"carries\"]')?.click()");
    await wait(400);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"post-subtype\"][data-subtype=\"boss\"]')?.click()");
    await wait(280);
    servicesPostOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      return !!document.getElementById('post-title') && document.querySelectorAll('.svc-type-card').length === 3 && !!document.querySelector('.svc-preview-pane .svc-card');
    })()`) && bossOptionsOk && trialOptionsOk;

    // Price field regression: typing 100 must not become 001 (no re-render of
    // the form while typing; preview updates separately).
    await servicesWindow.webContents.executeJavaScript("(() => { const el = document.getElementById('post-priceAmount'); window.__svcPriceEl = el; el.focus(); el.value = ''; return true; })()");
    for (const keyCode of ['1', '0', '0']) {
      await servicesWindow.webContents.sendInputEvent({ type: 'char', keyCode });
    }
    await wait(300);
    servicesPriceTypingOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const el = document.getElementById('post-priceAmount');
      return window.__svcPriceEl === el && el.value === '100';
    })()`);
    await capture(servicesWindow, 'services-post');
    const setServiceField = async (id, value) => {
      await servicesWindow.webContents.executeJavaScript(`(() => {
        const el = document.getElementById(${JSON.stringify(id)});
        if (!el) return false;
        el.value = ${JSON.stringify(value)};
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await wait(90);
    };
    await setServiceField('post-title', 'Uber Arbiter carry — loot yours');
    await setServiceField('post-description', 'Fast boss carry for the preview publish flow.');
    await servicesWindow.webContents.executeJavaScript(`(() => {
      const el = document.getElementById('post-target');
      const option = [...el.options].find((entry) => entry.value === 'Arbiter of Divinity');
      if (!option) return false;
      el.value = option.value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await wait(300);
    await setServiceField('post-priceAmount', '2');
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"publish-listing\"]')?.click()");
    await wait(500);
    servicesPostPublishOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      return document.querySelector('.services-tab.is-active')?.dataset.tab === 'my' &&
        document.querySelector('.svc-my-list')?.textContent.includes('Uber Arbiter carry');
    })()`);
    await capture(servicesWindow, 'services-my-listings');

    // Spots can be edited by the advertiser at any time.
    await servicesWindow.webContents.executeJavaScript(`(() => {
      const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('Uber Arbiter carry'));
      row?.querySelector('[data-action="edit-spots"]')?.click();
    })()`);
    await wait(350);
    const spotsModalOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      return !!document.getElementById('spots-value') && document.querySelector('.svc-modal')?.textContent.includes('Edit open spots');
    })()`);
    await servicesWindow.webContents.executeJavaScript("(() => { const el = document.getElementById('spots-value'); if (!el) return; el.value = '4'; el.dispatchEvent(new Event('change', { bubbles: true })); })()");
    await wait(160);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"save-spots\"]')?.click()");
    await wait(420);
    servicesEditSpotsOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('Uber Arbiter carry'));
      return !!row && row.textContent.includes('4 open spots') && !document.querySelector('.svc-modal');
    })()`) && spotsModalOk;

    // Bulk exchange: icon catalog, search, pick, preview item icon + price coin.
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.services-tab[data-tab=\"post\"]')?.click()");
    await wait(400);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"post-category\"][data-category=\"bulk\"]')?.click()");
    await wait(400);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"toggle-bulk-picker\"]')?.click()");
    await wait(600);
    const bulkListOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const items = document.querySelectorAll('.svc-bulk-item');
      const loaded = [...items].filter((item) => {
        const img = item.querySelector('img');
        return !!img && img.complete && img.naturalWidth > 0;
      }).length;
      return items.length >= 20 && loaded >= 5 && !!document.getElementById('post-bulk-search');
    })()`);
    await servicesWindow.webContents.executeJavaScript("(() => { const el = document.getElementById('post-bulk-search'); if (!el) return; el.focus(); el.value = 'Exalted'; el.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await wait(350);
    const bulkSearchOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const grid = document.getElementById('post-bulk-grid');
      return !!grid && grid.textContent.includes('Exalted Orb') && grid.querySelectorAll('.svc-bulk-item img').length >= 2;
    })()`);
    await servicesWindow.webContents.executeJavaScript("(() => { const item = [...document.querySelectorAll('.svc-bulk-item')].find((entry) => entry.textContent.includes('Exalted Orb')); item?.click(); })()");
    await wait(350);
    await setServiceField('post-priceAmount', '12');
    await servicesWindow.webContents.executeJavaScript("(() => { const el = document.getElementById('post-priceCurrency'); if (!el) return; el.value = 'divine'; el.dispatchEvent(new Event('change', { bubbles: true })); })()");
    await wait(350);
    const bulkPickOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const selected = document.querySelector('.svc-bulk-selected');
      const card = document.querySelector('.svc-preview-pane .svc-card');
      return !!selected && selected.textContent.includes('Exalted Orb') &&
        !!card?.querySelector('img.svc-item-icon') && !!card?.querySelector('img.svc-coin');
    })()`);
    await capture(servicesWindow, 'services-post-bulk');
    servicesBulkIconsOk = Boolean(bulkListOk && bulkSearchOk && bulkPickOk);

    // PoE1 bulk exchange: all 51 Bestiary beasts are reachable via the quick
    // link / search, use the generic beast icon, and picking one selects the
    // Beasts bulk type. PoE1 bosses include The Black Barya and Zorath.
    await servicesWindow.webContents.executeJavaScript(`(() => {
      const game = document.getElementById('post-game');
      if (!game) return false;
      game.value = 'poe1';
      game.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await wait(450);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"toggle-bulk-picker\"]')?.click()");
    await wait(500);
    const beastsShortcutOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const shortcut = document.querySelector('[data-action="bulk-show-beasts"]');
      return !!shortcut && shortcut.textContent.includes('Show Beasts (51)');
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"bulk-show-beasts\"]')?.click()");
    await wait(600);
    const beastsAllOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const items = [...document.querySelectorAll('.svc-bulk-item')];
      const loaded = items
        .map((item) => item.querySelector('img'))
        .filter((img) => img && img.complete && img.naturalWidth > 0).length;
      const search = document.getElementById('post-bulk-search');
      const counts = document.getElementById('post-bulk-count')?.textContent || '';
      return {
        items: items.length,
        beasts: items.filter((item) => item.dataset.itemKind === 'beast' && item.dataset.itemGroup === 'Beasts').length,
        loaded,
        search: search?.value || '',
        counts,
        allGeneric: items.length > 0 && items.every((item) => (item.querySelector('img')?.getAttribute('src') || '') === './assets/beast.svg')
      };
    })()`);
    await capture(servicesWindow, 'services-bulk-beasts');
    await servicesWindow.webContents.executeJavaScript("(() => { const item = [...document.querySelectorAll('.svc-bulk-item')].find((entry) => entry.textContent.includes('Black Mórrigan')); item?.click(); })()");
    await wait(550);
    const beastsPickOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const selected = document.querySelector('.svc-bulk-selected');
      const type = document.getElementById('post-bulkType');
      const card = document.querySelector('.svc-preview-pane .svc-card');
      const icon = document.querySelector('.svc-bulk-selected img');
      return {
        selected: selected?.textContent || '',
        type: type?.value || '',
        card: card?.textContent || '',
        icon: icon?.getAttribute('src') || ''
      };
    })()`);
    servicesBeastsOk = Boolean(
      beastsShortcutOk &&
        beastsAllOk.items === 51 &&
        beastsAllOk.beasts === 51 &&
        beastsAllOk.loaded >= 4 &&
        beastsAllOk.search === 'beasts' &&
        beastsAllOk.counts.includes('51 of 51 shown') &&
        beastsAllOk.counts.includes('51 beasts') &&
        beastsAllOk.allGeneric &&
        beastsPickOk.selected.includes('Black Mórrigan') &&
        beastsPickOk.selected.includes('Bestiary beast') &&
        beastsPickOk.type === 'beasts' &&
        beastsPickOk.card.includes('Black Mórrigan') &&
        beastsPickOk.icon === './assets/beast.svg'
    );
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"post-category\"][data-category=\"carries\"]')?.click()");
    await wait(400);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"post-subtype\"][data-subtype=\"boss\"]')?.click()");
    await wait(350);
    const poe1BossOptions = await servicesWindow.webContents.executeJavaScript(`(() => {
      const select = document.getElementById('post-target');
      const text = select ? [...select.options].map((option) => option.textContent).join('|') : '';
      return {
        barya: text.includes('The Black Barya (Saresh, of the Weeping Black)'),
        zorath: text.includes('Zorath, Vile Assembled')
      };
    })()`);
    servicesPoe1BossesOk = Boolean(poe1BossOptions.barya && poe1BossOptions.zorath);

    await servicesWindow.webContents.executeJavaScript("document.querySelector('.services-tab[data-tab=\"board\"]')?.click()");
    await wait(350);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.svc-report-btn')?.click()");
    await wait(280);
    servicesReportOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const modal = document.querySelector('.svc-modal');
      return !!modal && modal.textContent.includes('Report listing') && !!modal.querySelector('[data-action="submit-report"]');
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"close-modal\"]')?.click()");
    await wait(220);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.svc-rating-btn')?.click()");
    await wait(280);
    const servicesReviewsModalOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const modal = document.querySelector('.svc-modal');
      return !!modal && modal.textContent.includes('Seller reviews') && modal.textContent.includes('completed Nyxih requests');
    })()`);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"close-modal\"]')?.click()");
    await wait(220);
    await servicesWindow.webContents.executeJavaScript("document.querySelector('.svc-card [data-action=\"request\"]:not([disabled])')?.click()");
    await wait(300);
    servicesRequestModalOk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const modal = document.querySelector('.svc-modal');
      return !!modal && modal.textContent.includes('Send request') && modal.textContent.includes('requests:') && !modal.textContent.includes('Nyxih request');
    })()`);
    await capture(servicesWindow, 'services-request');
    await servicesWindow.webContents.executeJavaScript("document.querySelector('[data-action=\"close-modal\"]')?.click()");
    await wait(220);
    servicesActionsOk = Boolean(servicesActionsOk && servicesReviewsModalOk);
    closeServicesWindow();
    await wait(300);

    if (companionWindow && !companionWindow.isDestroyed()) {
      await companionWindow.webContents.executeJavaScript("document.querySelector('.rail-btn[data-view=\"services\"]')?.click()");
      await wait(450);
      servicesMenuOk = await companionWindow.webContents.executeJavaScript(`(() => {
        return !!document.getElementById('services-open-board') && document.querySelectorAll('.services-menu-card').length >= 3 && !!document.querySelector('.services-preview-chip');
      })()`);
      await capture(companionWindow, 'services-menu');
      await companionWindow.webContents.executeJavaScript("document.getElementById('services-open-board')?.click()");
      await wait(1200);
      servicesMenuOpenOk = Boolean(servicesWindow && !servicesWindow.isDestroyed() && servicesWindow.isVisible());
      closeServicesWindow();
      await wait(250);
      await companionWindow.webContents.executeJavaScript("document.querySelector('.rail-btn[data-view=\"mini\"]')?.click()");
      await wait(350);
    }

    // Standalone New request popup: works with the big Services window closed,
    // sits bottom-centre, and Decline queues the message; reopening Services
    // shows the declined request in the desk.
    if (servicesWindow && !servicesWindow.isDestroyed()) closeServicesWindow();
    await wait(300);
    await openIncomingRequestWindow({ reset: true });
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible()) break;
      await wait(150);
    }
    await wait(350);
    const standaloneVisible = Boolean(
      incomingRequestWindow &&
        !incomingRequestWindow.isDestroyed() &&
        incomingRequestWindow.isVisible() &&
        (!servicesWindow || servicesWindow.isDestroyed() || !servicesWindow.isVisible())
    );
    const standalonePopup = standaloneVisible
      ? await incomingRequestWindow.webContents.executeJavaScript(`(() => {
          const popup = document.querySelector('.incoming-popup');
          if (!popup) return null;
          const rule = popup.querySelector('img.brand-rule');
          return {
            title: popup.querySelector('.incoming-title')?.textContent.trim() || '',
            ruleLoaded: !!rule && rule.complete && rule.naturalWidth > 0,
            text: popup.querySelector('.incoming-line')?.textContent.trim() || '',
            buttons: [...popup.querySelectorAll('.incoming-actions .svc-btn')].map((b) => b.textContent.trim())
          };
        })()`)
      : null;
    await capture(incomingRequestWindow, 'services-incoming-standalone');
    await incomingRequestWindow.webContents.executeJavaScript(
      "document.querySelector('.incoming-actions [data-action=\"decline\"]')?.click()"
    );
    await wait(450);
    const standaloneHidden = Boolean(
      !incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible()
    );
    await openServicesWindow({ tab: 'requests' });
    await wait(1200);
    const standaloneDesk = await servicesWindow.webContents.executeJavaScript(`(() => {
      const card = document.querySelector('.svc-req-card');
      return {
        text: card?.innerText || '',
        message: card?.querySelector('code')?.textContent || '',
        modal: Boolean(document.querySelector('.svc-modal-mini, .svc-modal-incoming'))
      };
    })()`);
    servicesPopupStandaloneOk = Boolean(
      standaloneVisible &&
        standalonePopup &&
        standalonePopup.title === 'New request' &&
        standalonePopup.ruleLoaded &&
        standalonePopup.text === '@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"' &&
        standalonePopup.buttons.join('|') === 'Invite|Decline' &&
        standaloneHidden &&
        standaloneDesk.text.includes('Request declined') &&
        standaloneDesk.message === '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.' &&
        !standaloneDesk.modal
    );
    if (!servicesPopupStandaloneOk) {
      console.log(
        'SMOKE_STANDALONE ' +
          JSON.stringify({ standaloneVisible, standalonePopup, standaloneHidden, standaloneDesk }, null, 2)
      );
    }
    closeServicesWindow();
    await wait(250);
    hideIncomingRequestWindow();

    await openRegexBuilderWindow();
    await wait(900);
    const regexLogoOk = await regexBuilderWindow.webContents.executeJavaScript(
      "(() => { const i = document.querySelector('.rb-brand-mark img'); return !!i && i.complete && i.naturalWidth > 0; })()"
    );
    const regexRuleOk = await regexBuilderWindow.webContents.executeJavaScript(
      "(() => { const r = document.querySelector('.brand-rule'); const h = document.querySelector('.rb-top'); return !!r && !!h && Math.abs(r.getBoundingClientRect().width - h.getBoundingClientRect().width) < 3; })()"
    );
    await capture(regexBuilderWindow, 'regex-builder-brand');
    const regexSplitState = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      const split = document.querySelector('.rb-affix-split');
      const cols = split ? [...split.children].map((el) => el.getBoundingClientRect().width) : [];
      const wants = document.querySelectorAll('#rb-affix-list [data-affix]');
      const avoids = document.querySelectorAll('#rb-affix-list [data-avoid]');
      wants[0]?.click();
      avoids[1]?.click();
      const selected = [...document.querySelectorAll('#rb-selected-list [data-selected-affix]')];
      return {
        display: split ? getComputedStyle(split).display : '',
        columns: cols,
        viewportWidth: innerWidth,
        selected: selected.length,
        wanted: selected.filter((el) => el.dataset.selectedKind === 'want').length,
        avoided: selected.filter((el) => el.dataset.selectedKind === 'avoid').length,
        countText: document.getElementById('rb-affix-count')?.textContent || '',
        clearDisabled: Boolean(document.getElementById('rb-clear-all')?.disabled),
        leftWanted: document.querySelectorAll('#rb-affix-list .rb-affix.is-on').length,
        leftAvoided: document.querySelectorAll('#rb-affix-list .rb-affix.is-avoid').length,
        canRemove: Boolean(document.querySelector('#rb-selected-list [data-remove-affix]')),
        preview: document.getElementById('rb-preview')?.textContent || ''
      };
    })()`);
    await wait(200);
    await regexBuilderWindow.webContents.executeJavaScript(
      "document.querySelector('.rb-affix-split')?.scrollIntoView({ block: 'start' }); true"
    );
    await wait(250);
    await capture(regexBuilderWindow, 'regex-builder-split');
    const regexAfterRemove = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      document.querySelector('#rb-selected-list [data-selected-kind="want"] [data-remove-affix]')?.click();
      const selected = [...document.querySelectorAll('#rb-selected-list [data-selected-affix]')];
      return {
        selected: selected.length,
        avoided: selected.filter((el) => el.dataset.selectedKind === 'avoid').length,
        leftWanted: document.querySelectorAll('#rb-affix-list .rb-affix.is-on').length,
        countText: document.getElementById('rb-affix-count')?.textContent || ''
      };
    })()`);
    const regexAfterClear = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      document.getElementById('rb-clear-all')?.click();
      return {
        selected: document.querySelectorAll('#rb-selected-list [data-selected-affix]').length,
        leftActive: document.querySelectorAll('#rb-affix-list .rb-affix.is-on, #rb-affix-list .rb-affix.is-avoid').length,
        countText: document.getElementById('rb-affix-count')?.textContent || '',
        clearDisabled: Boolean(document.getElementById('rb-clear-all')?.disabled),
        emptyText: document.querySelector('#rb-selected-list .rb-selected-empty')?.textContent || '',
        preview: document.getElementById('rb-preview')?.textContent || ''
      };
    })()`);
    regexSplitOk = Boolean(
      regexSplitState.display === 'grid' &&
        regexSplitState.columns.length === 2 &&
        regexSplitState.columns[0] > 180 &&
        regexSplitState.columns[1] > 180 &&
        (regexSplitState.viewportWidth < 900 || regexSplitState.columns[0] > regexSplitState.columns[1]) &&
        regexSplitState.selected === 2 &&
        regexSplitState.wanted === 1 &&
        regexSplitState.avoided === 1 &&
        regexSplitState.countText.includes('1 wanted') &&
        regexSplitState.countText.includes('1 avoided') &&
        regexSplitState.clearDisabled === false &&
        regexSplitState.leftWanted === 1 &&
        regexSplitState.leftAvoided === 1 &&
        regexSplitState.canRemove
    );
    regexClearOk = Boolean(
      regexAfterRemove.selected === 1 &&
        regexAfterRemove.avoided === 1 &&
        regexAfterRemove.leftWanted === 0 &&
        regexAfterRemove.countText.includes('0 wanted') &&
        regexAfterRemove.countText.includes('1 avoided') &&
        regexAfterClear.selected === 0 &&
        regexAfterClear.leftActive === 0 &&
        regexAfterClear.countText.includes('0 wanted') &&
        regexAfterClear.countText.includes('0 avoided') &&
        regexAfterClear.clearDisabled === true &&
        regexAfterClear.emptyText &&
        regexAfterClear.preview !== regexSplitState.preview
    );
    closeRegexBuilderWindow();
    await wait(250);
    brandLogosOk = Boolean(noteLogoOk && searchLogoOk && marketLogoOk && regexLogoOk);
    dividerOk = Boolean(
      companionRuleOk && noteRuleOk && searchRuleOk && marketRuleOk && regexRuleOk && compareRuleOk
    );

    // Live Search minipanel: compact 3 rows → click to expand → all stored hits
    // in a scrollable list; a new hit inserted above while scrolled must keep
    // the reading position; Back to top / Show less finish the flow.
    const smokeLiveBase = Array.from({ length: 12 }, (_, index) => ({
      id: `smoke-live-${String(index + 1).padStart(2, '0')}`,
      name: `Smoke Hit ${String(index + 1).padStart(2, '0')}`,
      typeLine: index % 2 ? 'Expert Vaal Regalia' : 'Two-Toned Boots',
      price: { amount: index + 1, currency: index % 3 === 0 ? 'divine' : 'chaos' }
    }));
    livePopupRecent = smokeLiveBase;
    livePopupWatch = {
      id: 'smoke-live-watch',
      game: 'poe2',
      league: 'Standard',
      searchId: 'smoke',
      label: 'Smoke live',
      status: 'searching',
      message: ''
    };
    livePopupExpanded = false;
    const liveSmokeWin = ensureLivePopupWindow();
    if (liveSmokeWin.webContents.isLoadingMainFrame?.()) {
      await new Promise((resolve) => liveSmokeWin.webContents.once('did-finish-load', resolve));
    }
    resizeLivePopup();
    sendLivePopupState();
    await showNativeGameWindow(liveSmokeWin);
    await wait(700);
    const compactLive = await liveSmokeWin.webContents.executeJavaScript(`(() => {
      const rows = [...document.querySelectorAll('[data-row-id]')];
      const expand = document.getElementById('lp-expand');
      return {
        rows: rows.length,
        first: rows[0]?.dataset.rowId || '',
        expandHidden: Boolean(expand?.hidden),
        footHidden: Boolean(document.getElementById('lp-foot')?.hidden),
        height: innerHeight
      };
    })()`);
    await liveSmokeWin.webContents.executeJavaScript("document.querySelector('.live-popup').click(); true");
    await wait(650);
    const expandedLive = await liveSmokeWin.webContents.executeJavaScript(`(() => {
      const rows = [...document.querySelectorAll('[data-row-id]')];
      const list = document.getElementById('lp-rows');
      const foot = document.getElementById('lp-foot');
      const backtop = document.getElementById('lp-backtop');
      return {
        rows: rows.length,
        first: rows[0]?.dataset.rowId || '',
        footHidden: Boolean(foot?.hidden),
        expandExpanded: document.getElementById('lp-expand')?.getAttribute('aria-expanded'),
        overflowY: getComputedStyle(list).overflowY,
        scrollable: list.scrollHeight > list.clientHeight + 2,
        count: document.getElementById('lp-count')?.textContent || '',
        backtopText: backtop?.textContent.trim() || '',
        height: innerHeight
      };
    })()`);
    livePopupExpandOk = Boolean(
      compactLive.rows === 3 &&
        compactLive.expandHidden === false &&
        compactLive.footHidden === true &&
        compactLive.height === livePopupHeight(12, false) &&
        expandedLive.rows === 12 &&
        expandedLive.footHidden === false &&
        expandedLive.expandExpanded === 'true' &&
        expandedLive.overflowY === 'auto' &&
        expandedLive.scrollable &&
        expandedLive.count.includes('12 hits') &&
        expandedLive.backtopText === 'Back to top' &&
        expandedLive.height === livePopupHeight(12, true)
    );
    await capture(liveSmokeWin, 'live-popup-expanded');
    const scrollBefore = await liveSmokeWin.webContents.executeJavaScript(`(() => {
      const list = document.getElementById('lp-rows');
      const rows = [...document.querySelectorAll('[data-row-id]')];
      list.scrollTop = 88;
      const rect = list.getBoundingClientRect();
      const first = rows.find((row) => row.getBoundingClientRect().bottom > rect.top + 1);
      return {
        anchor: first?.dataset.rowId || '',
        offset: first ? first.getBoundingClientRect().top - rect.top : 0,
        scrollTop: list.scrollTop
      };
    })()`);
    const newLiveHit = {
      id: 'smoke-live-new',
      name: 'Smoke Hit NEW',
      typeLine: 'Two-Toned Boots',
      price: { amount: 7, currency: 'divine' }
    };
    livePopupRecent = pickLatestHits(livePopupRecent, [newLiveHit], LIVE_POPUP_STORE_MAX);
    resizeLivePopup();
    sendLivePopupState();
    await wait(500);
    const scrollAfter = await liveSmokeWin.webContents.executeJavaScript(`(() => {
      const list = document.getElementById('lp-rows');
      const rows = [...document.querySelectorAll('[data-row-id]')];
      const rect = list.getBoundingClientRect();
      const first = rows.find((row) => row.getBoundingClientRect().bottom > rect.top + 1);
      return {
        rows: rows.length,
        firstRow: rows[0]?.dataset.rowId || '',
        anchor: first?.dataset.rowId || '',
        offset: first ? first.getBoundingClientRect().top - rect.top : 0,
        scrollTop: list.scrollTop
      };
    })()`);
    livePopupScrollStableOk = Boolean(
      scrollAfter.rows === 13 &&
        scrollAfter.firstRow === 'smoke-live-new' &&
        scrollAfter.anchor === scrollBefore.anchor &&
        Math.abs(scrollAfter.offset - scrollBefore.offset) <= 1.5 &&
        scrollAfter.scrollTop > scrollBefore.scrollTop
    );
    await liveSmokeWin.webContents.executeJavaScript("document.getElementById('lp-backtop').click(); true");
    await wait(250);
    const afterBackTop = await liveSmokeWin.webContents.executeJavaScript(`(() => {
      const list = document.getElementById('lp-rows');
      const first = document.querySelector('[data-row-id]');
      return {
        scrollTop: list.scrollTop,
        first: first?.dataset.rowId || '',
        count: document.getElementById('lp-count')?.textContent || ''
      };
    })()`);
    await liveSmokeWin.webContents.executeJavaScript("document.getElementById('lp-collapse').click(); true");
    await wait(650);
    const collapsedLive = await liveSmokeWin.webContents.executeJavaScript(`(() => {
      const rows = [...document.querySelectorAll('[data-row-id]')];
      return {
        rows: rows.length,
        first: rows[0]?.dataset.rowId || '',
        footHidden: Boolean(document.getElementById('lp-foot')?.hidden),
        height: innerHeight
      };
    })()`);
    livePopupBackToTopOk = Boolean(
      afterBackTop.scrollTop === 0 &&
        afterBackTop.first === 'smoke-live-new' &&
        afterBackTop.count.includes('13 hits') &&
        collapsedLive.rows === 3 &&
        collapsedLive.first === 'smoke-live-new' &&
        collapsedLive.footHidden === true &&
        collapsedLive.height === livePopupHeight(13, false)
    );
    livePopupWatch = null;
    livePopupRecent = [];
    livePopupExpanded = false;
    hideLivePopup();
    await wait(250);
    sendLivePopupState();

    const miniRestoredOk = restoreSmokeMini();
    const profileRestoredOk = restoreSmokeProfile();
    const report = {
      shots,
      profileRestoredOk,
      miniRestoredOk,
      priceListings,
      rateBudgetOk,
      lensVisibleWithPanel,
      panelHiddenByButton,
      panelReopened,
      panelTopmost,
      panelOwnershipModelOk,
      panelStaysInactive,
      homeReady,
      companionLayoutOk,
      guideToggleWorks,
      guideHotkeyOk,
      timerHotkeyOk,
      timerOpenHotkeyOk,
      hotkeyRegistrationOk,
      helperPageOk,
      stopwatchPageOk,
      tasksShown,
      taskToggleWorks,
      guideLensOverlapResolved,
      regexShown,
      manualClickWorks,
      themeWiringOk,
      compareThemeOk,
      themeVariantsOk,
      priceLocked,
      priceFirstClickOk,
      priceToggleDeferredOk,
      priceBulkOk,
      priceBulkPoe2Ok,
      priceInfoOk,
      priceEnhancementOk,
      priceTabletOk,
      priceCorruptedOk,
      lensHitTestOk,
      lensStaleFocusClickOk,
      livePopupExpandOk,
      livePopupScrollStableOk,
      livePopupBackToTopOk,
      regexSplitOk,
      regexClearOk,
      noteLensOk,
      brandLogosOk,
      dividerOk,
      searchSortOk,
      searchCardOk,
      searchGemCardOk,
      searchHoverOk,
      searchOtherHintOk,
      searchProfileSwitchOk,
      searchFeedbackOk,
      servicesLogoOk,
      servicesBoardOk,
      servicesIncomingOk,
      servicesActionsOk,
      servicesReviewOk,
      servicesPostOk,
      servicesMenuOk,
      servicesReviewSubmitOk,
      servicesPostPublishOk,
      servicesReportOk,
      servicesRequestModalOk,
      servicesMenuOpenOk,
      servicesAutoOk,
      servicesSpotSyncOk,
      servicesTitleRequiredOk,
      servicesPriceTypingOk,
      servicesBulkIconsOk,
      servicesBeastsOk,
      servicesPoe1BossesOk,
      servicesEditSpotsOk,
      servicesPopupStandaloneOk,
      lensRestored,
      iconMovedPersisted,
      moveIconWorks,
      hotkeyStored,
      hotkeyRegistered,
      clickThroughRecovered,
      inputAvailable: inputAvailable(),
      clickThrough,
      hotkeyFailures,
      rendererErrors
    };
    fs.writeFileSync(path.join(SMOKE_DIR, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
    console.log('SMOKE_CAPTURE ' + JSON.stringify(report, null, 2));

    for (const shot of shots) {
      if (shot.size.width < 40 || shot.size.height < 40) {
        throw new Error(`${shot.name}: captured too small (${shot.size.width}x${shot.size.height})`);
      }
      if (shot.opaquePixels < 500) throw new Error(`${shot.name}: window appears blank`);
    }
    if (rendererErrors.length) throw new Error(`renderer reported ${rendererErrors.length} error(s)`);
    if (!profileRestoredOk) throw new Error('smoke did not restore the original game profile');
    if (!miniRestoredOk) throw new Error('smoke did not restore the user timer/guide state');
    if (!lensVisibleWithPanel) throw new Error('lens disappeared when the panel opened');
    if (!panelStaysInactive) throw new Error('opening the panel stole focus from the game');
    if (!panelHiddenByButton) throw new Error('hide button did not hide the panel');
    if (!panelReopened) throw new Error('panel did not reopen after Hide overlay');
    if (!panelOwnershipModelOk) throw new Error('native panel is still globally topmost');
    if (!homeReady) throw new Error('companion home did not render');
    if (!companionLayoutOk) throw new Error('Companion layout is missing the merged rail/guide bar');
    if (!guideToggleWorks) throw new Error('Companion campaign guide did not expand');
    if (!guideHotkeyOk) throw new Error('Helper/guide hotkey did not toggle the Helper and Companion switch');
    if (!timerHotkeyOk) throw new Error('instant timer hotkey did not create/start the timer in the default category and show the panel');
    if (!timerOpenHotkeyOk) throw new Error('open-timers hotkey did not open Stopwatch with the paused in-progress timer');
    if (!hotkeyRegistrationOk) throw new Error('new guide/timer hotkeys were not registered');
    if (!stopwatchPageOk) throw new Error('Stopwatch sub-view inside Companion did not render');
    if (!searchSortOk) throw new Error('trade search sorting helpers failed to load');
    if (!searchCardOk) throw new Error('trade search listing cards did not render in the GGG-style layout');
    if (!searchGemCardOk) throw new Error('gem listing card did not show sockets, tags, description and proper stats');
    if (!searchOtherHintOk) throw new Error('PoE1 item search did not point out that Rain of Blades exists in PoE2');
    if (!searchProfileSwitchOk) throw new Error('Trade Search did not follow the game profile switch to PoE2 and back');
    if (!searchHoverOk) throw new Error('trade search mod hover changed the card layout');
    if (!searchFeedbackOk) throw new Error('trade search activity feedback did not render');
    if (!servicesLogoOk) throw new Error('Services brand logo did not load');
    if (!servicesBoardOk) throw new Error('Services board did not render sample listings and navigation');
    if (!servicesIncomingOk) throw new Error('Services New request was not the standalone bottom-centre minimal popup');
    if (!servicesActionsOk) throw new Error('Services popup Invite / Decline or the requests desk did not behave');
    if (!servicesReviewOk) throw new Error('Services buyer completion did not unlock the review prompt');
    if (!servicesReviewSubmitOk) throw new Error('Services review did not submit');
    if (!servicesPostOk) throw new Error('Services post form and live preview did not render');
    if (!servicesPostPublishOk) throw new Error('Services post did not publish into My listings');
    if (!servicesTitleRequiredOk) throw new Error('Services posting did not require a title');
    if (!servicesEditSpotsOk) throw new Error('Services advertiser could not edit open spots');
    if (!servicesReportOk) throw new Error('Services report modal did not open');
    if (!servicesRequestModalOk) throw new Error('Services request modal did not render');
    if (!servicesPriceTypingOk) throw new Error('Services price typing regression (100 became 001)');
    if (!servicesBulkIconsOk) throw new Error('Services bulk item icons or price icons did not render');
    if (!servicesBeastsOk) throw new Error('Services bulk picker did not offer all 51 PoE1 Beasts');
    if (!servicesPoe1BossesOk) throw new Error('Services PoE1 boss list is missing The Black Barya or Zorath');
    if (!servicesAutoOk) throw new Error('Services AFK auto-presence preview did not update');
    if (!servicesSpotSyncOk) throw new Error('Services party/area sync did not update open spots');
    if (!servicesPopupStandaloneOk) throw new Error('Standalone New request popup did not work with Services closed or did not sync its Decline');
    if (!priceFirstClickOk) throw new Error('Price Check first Search click after an edit was ignored');
    if (!priceToggleDeferredOk) throw new Error('Price Check filter toggle auto-searched or lost the Search click');
    if (!priceBulkOk) throw new Error('PoE1 bulk Runic Astrolabe check did not show poe.ninja value/trend without listings');
    if (!priceBulkPoe2Ok) throw new Error('PoE2 bulk family cards did not show poe.ninja values and nearest siblings without listings');
    if (!priceInfoOk) throw new Error('Bulk item details dropdown did not show wiki description/drop info and source link');
    if (!priceEnhancementOk) throw new Error('Twisted Amulet Enhancement allocations were not filterable/ticked with a relaxed-pair fallback');
    if (!priceTabletOk) throw new Error('Delirium Tablet did not pin its base and expose the Uses remaining filter');
    if (!priceCorruptedOk) throw new Error('Corrupted unique Vaal rolls were clamped or the +119(100) Spirit row was not editable');
    if (!rateBudgetOk) throw new Error('Price Check request-budget warning strip is missing or showing while comfortable');
    if (!lensHitTestOk) throw new Error('N lens WindowFromPoint did not resolve to the lens');
    if (!lensStaleFocusClickOk) throw new Error('N lens ignored a real click while the focus poll was stale');
    if (!livePopupExpandOk) throw new Error('Live Search minipanel did not expand into a scrollable hit list');
    if (!livePopupScrollStableOk) throw new Error('Live Search minipanel jumped while scrolled and a new hit arrived');
    if (!livePopupBackToTopOk) throw new Error('Live Search minipanel Back to top / collapse did not return to newest hits');
    if (!regexSplitOk) throw new Error('Regex Builder modifiers did not split into available + added columns');
    if (!regexClearOk) throw new Error('Regex Builder remove / Clear all did not update added modifiers and preview');
    if (!servicesMenuOk) throw new Error('Companion Services menu did not render');
    if (!servicesMenuOpenOk) throw new Error('Companion Services menu did not open Services');
    if (!tasksShown) throw new Error('pinned task panel did not show');
    if (!taskToggleWorks) throw new Error('manual task toggle did not round-trip');
    if (!guideLensOverlapResolved) throw new Error('mini guide and S overlap');
    if (!regexShown) throw new Error('regex palette did not show');
    if (!manualClickWorks) throw new Error('manual result click did not open the editor');
    if (!iconMovedPersisted) throw new Error('lens position was not persisted');
    if (!moveIconWorks) throw new Error('moveIcon did not move the lens');
    if (!themeWiringOk) throw new Error('theme setting did not reach the Companion');
    if (!compareThemeOk) throw new Error('Compare window did not inherit the theme');
    if (!themeVariantsOk) throw new Error('theme variant did not apply');
    if (!priceLocked) throw new Error('price window should be fixed-size again');
    if (!noteLensOk) throw new Error('lens did not raise the Companion while a note had focus');
    if (!brandLogosOk) throw new Error('a secondary window still shows a missing/wrong brand logo');
    if (!dividerOk) throw new Error('brand divider is not full-width in one of the window headers');
    if (!hotkeyStored || !hotkeyRegistered) throw new Error('hotkey rebind did not apply');
    if (!lensRestored) throw new Error('lens did not come back after the panel closed');
    if (!clickThroughRecovered) throw new Error('opening the panel left click-through on');

    console.log('SMOKE_OK');
    quitNyxih('smoke');
  } catch (error) {
    try {
      restoreSmokeProfile();
    } catch {
      /* restore is best effort on failure */
    }
    try {
      restoreSmokeMini();
    } catch {
      /* restore is best effort on failure */
    }
    console.error('SMOKE_FAIL ' + error.message);
    console.error(error.stack);
    quitRequested = false;
    quitNyxih('smoke-failure', 1);
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!companionWindow) return;
    setClickThrough(false);
    showCompanion();
  });

  app.on('window-all-closed', () => {
    // Game-owned panels are destroyed with the game window. The keeper window
    // keeps the tray/hotkeys alive so they can be recreated on the next launch.
    if (keeperWindow && !keeperWindow.isDestroyed()) return;
    app.quit();
  });
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    stopInput();
    stopFocus();
    if (stopGameWatch) stopGameWatch();
    destroyTray();
  });

  app.whenReady().then(start).catch((error) => {
    try {
      fs.appendFileSync(
        path.join(app.getPath('userData'), 'startup-error.log'),
        `${new Date().toISOString()} ${error?.stack || error}\n`
      );
    } catch {
      /* best effort */
    }
    console.error('[nyxih] fatal startup error:', error);
    app.exit(1);
  });
}
