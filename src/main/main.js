'use strict';

const { guardProcessOutput } = require('./stdio');
// A closed diagnostic pipe (especially across an update restart) must never
// surface as a main-process exception dialog.
guardProcessOutput();

/**
 * Nyxih — campaign companion & price lens for Path of Exile 1 & 2.
 *
 * Three windows: a small always-visible lens (icon), the companion panel it
 * opens, and a price popup that only exists while the price-check hotkey is in
 * use. All state lives here; renderers get snapshots.
 */

const { app, Menu, globalShortcut, BrowserWindow, clipboard, dialog, ipcMain, net, protocol, safeStorage, screen, session } = require('electron');
const snip = require('./snip');
const { focusGame, warmFocus, stopFocus } = require('./focus');
const { loadStats } = require('./trade/stats');
const { loadItems } = require('./trade/items-data');
const {
  initUpdater,
  autoUpdateOnStartup,
  showStartupSplashIfNeeded,
  closeStartupSplash
} = require('./updater');
const { startGameWatch } = require('./game-watch');
const { inferGameFromLogs } = require('./game/identity');
const { discoverClientLogPaths } = require('./game/log-discovery');
const { nextProfileTracking, manualProfileForSession } = require('./game/profile-policy');
const { createTray, updateTray, destroyTray } = require('./tray');
const overlay = require('./overlay');
const clickthrough = require('./clickthrough');

// The one-DOM host is a transparent fullscreen window; keep GPU composition on.

// Some Windows/driver combinations still reset the GPU when transparent
// always-on-top windows go through DirectComposition. Opt-in compatibility mode
// removes that path entirely.
const COMPAT = process.argv.includes('--compat') || process.env.NYXIH_COMPAT === '1';
// Chromium's native occlusion tracker walks global window events on Windows.
// With several always-on/owned/transparent overlay windows that work is a known
// source of whole-app input and window-move stutter (VS Code opts out of the
// same feature). It is independent of GPU composition and does not touch focus.
const disabledFeatures = [];
if (process.platform === 'win32') disabledFeatures.push('CalculateNativeWinOcclusion');
if (COMPAT) disabledFeatures.push('DirectComposition');
if (disabledFeatures.length) {
  const existing = app.commandLine.getSwitchValue('disable-features');
  const merged = [...new Set([
    ...String(existing || '').split(',').map((value) => value.trim()).filter(Boolean),
    ...disabledFeatures
  ])];
  app.commandLine.appendSwitch('disable-features', merged.join(','));
}
if (COMPAT) {
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-gpu-compositing');
  app.commandLine.appendSwitch('disable-direct-composition');
  console.log('[nyxih] compatibility mode: GPU/DirectComposition disabled');
}

// Custom scheme for locally cached item icons (see trade/icon-store.js). It must be
// registered before the app is ready, and only the icon cache directory is served.
protocol.registerSchemesAsPrivileged([
  { scheme: 'nyxih-icon', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

const settingsStore = require('./settings');
const ThemeKit = require('../shared/themes.js');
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
  createReadyToastWindow,
  positionReadyToast,
  createMarketWindow,
  createServicesWindow,
  createWarAtlasWindow,
  createBuildsWindow,
  createAtlasWindow,
  createIncomingRequestWindow,
  createMarketFavoritesWindow,
  createRegexBuilderWindow,  createPriceWindow,
  createCompareWindow,
  createRegexPaletteWindow,
  createRapidBuyWindow,
  positionNearCursor,
  centerOnDisplay,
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
const { createWarAtlasClient } = require('./war-atlas');
const searchService = require('./trade/search-service');
const atlasStore = require('./atlas-store');
const tradeShares = require('./trade/shares');
const { warmPriceData, getLeagues, resolveLeague } = require('./trade/client');
const {
  fetchAccountCharacters,
  mapSiteCacheCharacters,
  selectCurrentLeagueCharacters
} = require('./trade/account-characters');
const gggSession = require('./trade/ggg-session');
const { classifyProfileCheck, identityCheck } = require('./trade/login-verification');
const { parseItem } = require('./trade/item-parser');
const { getMarketData } = require('./market');
const fs = require('node:fs');
const path = require('node:path');
const { createCampaignService } = require('./game/service');
const { CHARACTER_RE, createClientLogIdentityReader, pickIdentity } = require('./game/log-identity');
const {
  cleanLevel,
  manualCharacterEntry,
  mergeCharacterRoster,
  mergeManualCharacter,
  normalizeCharacterEntry,
  sameCharacterName
} = require('./game/character-roster');
const { createServicesLogBridge } = require('./services/log-bridge');
const { createLiveBridge } = require('./services/live-bridge');
const { createTokenStore: createServicesTokenStore } = require('./services/token-store');
const {
  createSmokeTransport,
  createSmokeGameAdapter
} = require('./services/smoke-transport');
const {
  BOSS_GROUPS,
  TRIAL_GROUPS,
  CURRENCY_DEFS,
  currencyId
} = require('./services/catalog');
const { mergeBeastBulkItems } = require('./services/bulk-beasts');
const { loadStaticData, loadCurrencyIcons } = require('./trade/items-data');

const SMOKE = process.argv.includes('--smoke');
// Active desktop input/game focus can hide the lens and suppress its overlap
// resolution while the smoke is running. This opt-in switch skips only those
// lens-dependent assertions; every other check (including the dedicated
// hotkeys UI) still has to pass.
const SMOKE_SKIP_LENS_CHECKS = SMOKE && process.argv.includes('--skip-lens-focus');
// Smoke never contacts Cloudflare for saved-folder sharing: these in-memory
// records exercise create → link paste → update exactly through the renderer.
const smokeTradeShares = new Map();
let smokeTradeShareSequence = 0;
const smokeAtlasPublicPlans = new Map();
const smokeAtlasPublicReports = [];
let smokeAtlasPublicSeeded = false;
function smokeAtlasPublicApi(action, arg, value) {
  if (!smokeAtlasPublicSeeded) {
    smokeAtlasPublicSeeded = true;
    const state = atlasStore.read(app.getPath('userData'));
    const source = state.plans.find((plan) => plan.id === state.activePlanId) || state.plans[0];
    const seedLeague = savedTradeLeague(settingsStore.get(), source?.game === 'poe1' ? 'poe1' : 'poe2') || 'Conquerors of Wraeclast';
    for (const [index, name, author, likes] of [[1, 'Community Breach Farm', 'CommunityTester', 7], [2, 'Community Delirium Rush', 'AtlasNerd', 3]]) {
      const id = `ts_${'e'.repeat(22)}0${index}`;
      const stamp = `2026-12-27T18:3${index}:00.000Z`;
      smokeAtlasPublicPlans.set(id, {
        id, authorName: author, createdAt: stamp, updatedAt: stamp, publishedAt: stamp,
        likes, rangeLikes: likes, viewerLiked: false,
        votes: { up: likes, down: 0, score: likes, total: likes }, viewerVote: 0, isOwn: false,
        league: seedLeague,
        plan: { ...JSON.parse(JSON.stringify(source)), name, description: `${name} shared by ${author}.`, league: seedLeague, farming: 'Delirium' }
      });
    }
  }
  if (action === 'list') {
    const input = arg && typeof arg === 'object' ? arg : {};
    const sort = input.sort === 'new' ? 'new' : 'liked';
    const range = ['7', '14', '28'].includes(String(input.range || '')) ? String(input.range) : 'all';
    const league = String(input.league || '').trim().toLowerCase();
    const q = String(input.q || '').trim().toLowerCase();
    let plans = [...smokeAtlasPublicPlans.values()].filter((plan) => (!q || `${plan.plan.name} ${plan.authorName}`.toLowerCase().includes(q)) && (!league || String(plan.league || '').toLowerCase() === league));
    plans.sort((a, b) => sort === 'liked'
      ? (range === 'all' ? b.likes - a.likes : b.rangeLikes - a.rangeLikes) || b.likes - a.likes || String(b.publishedAt).localeCompare(String(a.publishedAt))
      : String(b.publishedAt).localeCompare(String(a.publishedAt)));
    const limit = Math.max(1, Math.min(50, Number(input.limit) || 20)), offset = Math.max(0, Number(input.offset) || 0);
    return { ok: true, plans: JSON.parse(JSON.stringify(plans.slice(offset, offset + limit))), total: plans.length, limit, offset, sort, range, league: String(input.league || ''), viewer: { linked: true, gggLinked: true, character: 'SmokeCharacter', gggAccount: 'SmokeAccount#1234', displayName: 'SmokeDisplay' } };
  }
  if (action === 'vote') {
    const item = smokeAtlasPublicPlans.get(String(arg || ''));
    if (!item) return { ok: false, error: { code: 'not_found', message: 'Public plan was not found.' } };
    const next = Number(value);
    if (![0, 1].includes(next)) return { ok: false, error: { code: 'invalid_vote', message: 'Like must be 1 or 0.' } };
    const wasLiked = Boolean(item.viewerLiked);
    item.likes = Math.max(0, item.likes + ((next === 1 ? 1 : 0) - (wasLiked ? 1 : 0)));
    item.rangeLikes = item.likes;
    item.viewerLiked = next === 1;
    item.viewerVote = next;
    item.votes = { up: item.likes, down: 0, score: item.likes, total: item.likes };
    return { ok: true, liked: item.viewerLiked, viewerLiked: item.viewerLiked, likes: item.likes, viewerVote: item.viewerVote, votes: JSON.parse(JSON.stringify(item.votes)) };
  }
  if (action === 'publish') {
    const options = value && typeof value === 'object' ? value : {};
    const id = String(arg || '');
    const state = atlasStore.read(app.getPath('userData'));
    const active = state.plans.find((plan) => plan.id === state.activePlanId) || state.plans[0];
    const authorName = options.useGggAccountName ? 'SmokeAccount#1234' : 'SmokeCharacter';
    const stamp = new Date().toISOString();
    const existing = smokeAtlasPublicPlans.get(id);
    if (active) {
      const plan = JSON.parse(JSON.stringify(active));
      delete plan.share;
      if (existing) {
        existing.authorName = authorName;
        existing.updatedAt = stamp;
        existing.plan = plan;
        existing.league = String(plan.league || '');
      } else {
        smokeAtlasPublicPlans.set(id, {
          id,
          authorName,
          createdAt: stamp,
          updatedAt: stamp,
          // Keep the fixture's own listing behind the two seeded community
          // plans for deterministic "new" ordering in the existing smoke flow.
          publishedAt: '2026-12-27T18:20:00.000Z',
          likes: 0,
          rangeLikes: 0,
          viewerLiked: false,
          votes: { up: 0, down: 0, score: 0, total: 0 },
          viewerVote: 0,
          isOwn: true,
          league: String(plan.league || ''),
          plan
        });
      }
    }
    return {
      ok: true,
      authorName,
      authorNameMode: options.useGggAccountName ? 'ggg_account' : 'character',
      publishedAt: existing?.publishedAt || stamp
    };
  }
  if (action === 'unpublish') {
    smokeAtlasPublicPlans.delete(String(arg || ''));
    return { ok: true };
  }
  if (action === 'report') {
    const input = arg && typeof arg === 'object' ? arg : {};
    const item = smokeAtlasPublicPlans.get(String(input.targetId || ''));
    if (!item) return { ok: false, error: { code: 'not_found', message: 'Public plan was not found.' } };
    if (!['rmt', 'banned_service', 'scam', 'abusive', 'spam', 'other'].includes(input.reason)) {
      return { ok: false, error: { code: 'validation_error', message: 'Choose a report reason first.' } };
    }
    const id = `rpt_smoke_${smokeAtlasPublicReports.length + 1}`;
    smokeAtlasPublicReports.push({ id, targetType: 'public_plan', targetId: item.id, reason: input.reason, note: String(input.note || '').slice(0, 500) });
    return { ok: true, id };
  }
  return { ok: false, error: { message: 'Unsupported public plan action in smoke.' } };
}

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
let clientLogIdentityReader = null;
let tasksWindow = null;
let tasksClickThroughApplied = null;
let timerWindow = null;
let searchWindow = null;
let searchWindowExpanded = false;
let searchWindowRestore = null;
let tradeLoginWindow = null;
let tradeLoginPoll = null;
let tradeLoginGame = 'poe1';
let tradeLoginPhase = 'single'; // poe2: 'legacy' (trade session) -> 'oauth' (new-site character session)
let tradeLoginChecking = false;
let suppressTradeLoginCloseCheck = false;
let tradeLoginAdvancing = false;
let legacyProfileProbeAt = 0;
let tradeLoginLegacyAccount = '';
let legacyProfileBackoffUntil = 0;
let tradeLoginVerified = false;
let tradeLoginVerificationRequired = false;
let tradeLoginOverviewRequested = false;
let tradeLoginCharactersWaitStartedAt = 0;
const tradeLoginPopups = new Set();
let livePopupWindow = null;
let livePopupWatch = null;
let livePopupRecent = [];
let livePopupDrag = null;
let livePopupShowPending = false;
let livePopupExpanded = false;
let readyToastWindow = null;
let readyToastTimer = null;
let readyToastPending = false;
let readyToastShown = false;
let appReadyForToast = false;
let startupUpdateVersion = '';
let marketWindow = null;
let servicesWindow = null;
let warAtlasWindow = null;
let buildsWindow = null;
let atlasWindow = null;
let atlasViewerWindow = null;
let warAtlasClient = null;
let servicesLogBridge = null;
let servicesMetaCache = null;
let servicesBridge = null;
let servicesSmoke = null;
let servicesLeagueCache = { key: '', at: 0, league: '' };
let incomingPopupShowPromise = Promise.resolve(false);
let incomingRequestWindow = null;
let incomingRequestState = null;
let priceCheckCallCount = 0;
let marketFavoritesWindow = null;
let regexBuilderWindow = null;
let regexBuilderInitial = null;
let compareWindow = null;
let noteWindow = null;
let tasksPinned = false;
let smokeForceHelper = false;
let lastTasksStateJson = null;
let externalFocusHold = 0;
let priceWindow = null;
let regexPaletteWindow = null;
let rapidBuyWindow = null;
let rapidBuyState = null;
let rapidBuyHomePending = false;
let rapidBuyHomeSmokeAttempts = 0;

// Hidden secondary windows keep a full Chromium renderer alive. Most panels
// are hidden (not destroyed) when closed so they can reopen quickly; reap them
// after a quiet period so a long-running session does not accumulate renderers.
const hiddenWindowSince = new WeakMap();
const hiddenWindowHooked = new WeakSet();
const HIDDEN_REAP_FAST_MS = 5 * 60 * 1000;
const HIDDEN_REAP_FORM_MS = 20 * 60 * 1000;
const HIDDEN_REAP_AUTH_MS = 2 * 60 * 1000;
let hiddenWindowReaper = null;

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
  if (!nativeOwnerWarnings.has(hwnd) && win.isAlwaysOnTop()) {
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

function closeReadyToast() {
  if (readyToastTimer) {
    clearTimeout(readyToastTimer);
    readyToastTimer = null;
  }
  const win = readyToastWindow;
  readyToastWindow = null;
  if (win && !win.isDestroyed()) {
    try {
      win.close();
    } catch {
      /* already closing */
    }
  }
}

function showReadyToast() {
  if (SMOKE || readyToastWindow) return;
  const win = createReadyToastWindow();
  readyToastWindow = win;
  const message = startupUpdateVersion ? `Updated to ${startupUpdateVersion}` : '';
  const positionToGame = (async () => {
    if (!nativeGameOwnerHwnd) return;
    try {
      const physical = await clickthrough.windowRect(nativeGameOwnerHwnd);
      if (!physical || win.isDestroyed()) return;
      const dip = screen.screenToDipRect(win, physical);
      if (dip) positionReadyToast(win, screen.getDisplayMatching(dip));
    } catch {
      /* fall back to the cursor's display */
    }
  })();
  win.on('closed', () => {
    if (readyToastWindow === win) readyToastWindow = null;
    if (readyToastTimer) {
      clearTimeout(readyToastTimer);
      readyToastTimer = null;
    }
  });
  win.webContents.once('did-finish-load', () => {
    if (win.isDestroyed() || readyToastWindow !== win) return;
    void positionToGame
      .then(() => {
        if (win.isDestroyed() || readyToastWindow !== win) return null;
        if (!appReadyForToast || !gameRunning || !gameFocused) {
          closeReadyToast();
          return null;
        }
        return win.webContents.executeJavaScript(
          `(() => {
            const sub = document.getElementById('ready-toast-sub');
            if (!sub) return;
            sub.textContent = ${JSON.stringify(message)};
            sub.hidden = !${JSON.stringify(Boolean(message))};
          })()`
        );
      })
      .catch(() => {})
      .finally(async () => {
        if (win.isDestroyed() || readyToastWindow !== win) return;
        if (!appReadyForToast || !gameRunning || !gameFocused) {
          closeReadyToast();
          return;
        }
        await showNativeGameWindow(win);
        if (win.isDestroyed() || readyToastWindow !== win) return;
        readyToastShown = true;
        readyToastTimer = setTimeout(() => {
          readyToastTimer = null;
          if (readyToastWindow === win) closeReadyToast();
        }, 3400);
        readyToastTimer.unref?.();
      });
  });
}

function maybeShowReadyToast() {
  if (
    SMOKE ||
    !appReadyForToast ||
    readyToastShown ||
    readyToastPending ||
    readyToastWindow ||
    !gameRunning ||
    !gameFocused
  ) {
    return;
  }
  readyToastPending = true;
  setTimeout(() => {
    readyToastPending = false;
    if (!appReadyForToast || !gameRunning || !gameFocused || readyToastShown || readyToastWindow) return;
    showReadyToast();
  }, 250).unref?.();
}

function startNativeOwnershipWatch() {
  if (nativeOwnershipTimer) return;
  nativeOwnershipTimer = setInterval(applyNativeGameOwnership, 500);
  nativeOwnershipTimer.unref?.();
}

/** Opaque native panels need their window backing colour to follow the theme. */
function applyNativeThemeBackgrounds() {
  const ui = settingsStore.get().ui || {};
  const background = ThemeKit.resolveTheme(ui.theme, ui.themeRoles).vars['--bg'] || '#0b0e13';
  const windows = [
    companionWindow, searchWindow, marketWindow, servicesWindow, warAtlasWindow, buildsWindow, marketFavoritesWindow,
    regexBuilderWindow, compareWindow, noteWindow, priceWindow, atlasWindow, atlasViewerWindow,
    regexPaletteWindow, rapidBuyWindow, timerWindow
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
    theme: (() => {
      const ui = settingsStore.get().ui || {};
      return ThemeKit.resolveTheme(ui.theme, ui.themeRoles);
    })(),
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
    noteWindow, searchWindow, marketWindow, servicesWindow, warAtlasWindow, buildsWindow, marketFavoritesWindow,
    regexBuilderWindow, compareWindow, regexPaletteWindow, rapidBuyWindow,
    atlasWindow, atlasViewerWindow
  ].filter((win) => win && !win.isDestroyed());
}

function broadcast() {
  const state = snapshot();
  // In overlay mode several surfaces can share one host webContents. Send once
  // per document so those surfaces do not rerender repeatedly, while native
  // windows such as Farming Plans and its Quick Viewer still receive the same
  // state (notably the live theme palette).
  const sent = new Set();
  for (const win of liveWindows()) {
    if (sent.has(win.webContents.id)) continue;
    sent.add(win.webContents.id);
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
    // Running standalone installs may be outside every default folder; their
    // own exe path still points at the matching logs/Client.txt.
    try {
      for (const entry of lastWatchStatus?.candidates || []) {
        const exe = entry.path || exePathFromCommandLine(entry.commandLine || '');
        if (!exe) continue;
        const beside = path.join(path.dirname(String(exe)), 'logs', 'Client.txt');
        if (fs.existsSync(beside)) {
          candidate = beside;
          break;
        }
      }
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
    void discoverClientLogInBackground('game-start');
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
 * Let the user point Nyxih at Client.txt directly (non-Steam installs, unusual
 * folders, or a moved game). The chosen file becomes the watched log for
 * campaign/Services and the identity reader, then the Services profile is
 * refreshed immediately.
 */
async function chooseClientLogPath() {
  const current = settingsStore.get().clientLogPath || '';
  const win = servicesWindow && !servicesWindow.isDestroyed() ? servicesWindow : undefined;
  let result;
  try {
    result = await dialog.showOpenDialog(win, {
      title: 'Locate Client.txt',
      defaultPath: current || path.join(app.getPath('documents'), 'Path of Exile 2', 'logs'),
      properties: ['openFile'],
      filters: [
        { name: 'Client.txt', extensions: ['txt'] },
        { name: 'All files', extensions: ['*'] }
      ]
    });
  } catch {
    return { ok: false, canceled: true, message: 'Could not open the file picker.' };
  }
  if (!result || result.canceled || !Array.isArray(result.filePaths) || !result.filePaths[0]) {
    return { ok: false, canceled: true };
  }
  const chosen = String(result.filePaths[0]);
  settingsStore.update({ clientLogPath: chosen });
  clientLogIdentityReader = null;
  campaignService?.restartIfNeeded();
  servicesLogBridge?.restartIfNeeded();
  try {
    if (servicesBridge && typeof servicesBridge.handleProfileChange === 'function') {
      await servicesBridge.handleProfileChange();
    }
  } catch {
    /* best effort */
  }
  try {
    resolveClientLogIdentity({ force: true });
  } catch {
    /* best effort */
  }
  const status = await servicesBridgeCall('getStatus');
  return { ok: true, path: chosen, status };
}

let clientLogDiscoveryPromise = null;

/**
 * Bounded, asynchronous disk search used only when the known locations and the
 * running process have not yielded a Client.txt. This covers custom/non-Steam
 * installs that no registry/App Paths/Steam/Epic entry points to. It runs at
 * startup (and after a game launch misses) without blocking the UI.
 */
function discoverClientLogInBackground(reason = 'startup') {
  if (SMOKE) return Promise.resolve(null);
  if (clientLogDiscoveryPromise) return clientLogDiscoveryPromise;
  clientLogDiscoveryPromise = (async () => {
    try {
      const before = settingsStore.get();
      const current = String(before.clientLogPath || '');
      const currentExists = Boolean(current && fs.existsSync(current));
      const currentGame = settingsStore.gameOfPath(current);
      if (currentExists && currentGame === before.gameProfile) return null;
      const home = process.env.USERPROFILE || '';
      const extraRoots = [
        home,
        home && path.join(home, 'Desktop'),
        home && path.join(home, 'Downloads'),
        home && path.join(home, 'Documents'),
        home && path.join(home, 'Games'),
        process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
        process.env.LOCALAPPDATA
      ].filter(Boolean);
      const found = await discoverClientLogPaths({
        games: ['poe1', 'poe2'],
        extraRoots,
        maxDepth: 5,
        maxDirsPerRoot: 4500,
        timeBudgetMs: 4500
      });
      if (!found.length) return null;
      const profileGame = before.gameProfile === 'poe1' ? 'poe1' : 'poe2';
      const preferred =
        found.find((entry) => entry.game === profileGame) ||
        found[0];
      if (!preferred || !preferred.path) return null;
      const after = settingsStore.get();
      const stillCurrent = String(after.clientLogPath || '');
      const stillExists = Boolean(stillCurrent && fs.existsSync(stillCurrent));
      // Never overwrite a path the user chose/located while discovery was
      // running, or a different valid game path unless the profile demands it.
      if (stillCurrent !== current) return null;
      if (stillExists && settingsStore.gameOfPath(stillCurrent) === after.gameProfile) return null;
      if (stillExists && settingsStore.gameOfPath(stillCurrent) === profileGame) return null;
      settingsStore.update({ clientLogPath: preferred.path });
      clientLogIdentityReader = null;
      campaignService?.restartIfNeeded();
      servicesLogBridge?.restartIfNeeded();
      try { resolveClientLogIdentity({ force: true }); } catch { /* best effort */ }
      broadcast();
      writeHotkeyDebug({ event: 'client-log-discovered', reason, game: preferred.game });
      return preferred.path;
    } catch {
      return null;
    } finally {
      clientLogDiscoveryPromise = null;
    }
  })();
  return clientLogDiscoveryPromise;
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

/** Hidden transparent windows can present a stale partial first frame on Windows. */
function repaintCompanion() {
  if (!companionWindow || companionWindow.isDestroyed()) return;
  try {
    companionWindow.webContents.invalidate();
  } catch {
    /* paint invalidation is best effort */
  }
}

function presentCompanion() {
  if (!companionWindow || companionWindow.isDestroyed()) return;
  if (!companionWindow.isVisible()) {
    // Repaint the hidden surface before and just after its show transition.
    // Without this a first open can show only a narrow right-hand slice of the
    // Companion (the old 528px window painting a stale 355px frame) until
    // something else happens to repaint it. This is the same transparent-window
    // first-frame issue already handled by repaintLens()/showTasks().
    repaintCompanion();
    revealWindow(companionWindow, { focus: false });
    for (const delay of [40, 160, 420]) setTimeout(repaintCompanion, delay);
  }
  // The window is created screen-saver-top; do not moveTop() again here. That
  // extra native call makes Windows replay the show transition.
}

function overlayVisible() {
  return [companionWindow, tasksWindow, priceWindow, noteWindow, regexPaletteWindow, timerWindow,
    searchWindow, compareWindow, marketWindow, servicesWindow, warAtlasWindow, buildsWindow, marketFavoritesWindow,
    regexBuilderWindow, rapidBuyWindow].some(
    (win) => win && !win.isDestroyed() && win.isVisible()
  );
}

function nyxihPanelsOpen() {
  return [companionWindow, priceWindow, noteWindow, regexPaletteWindow, timerWindow, searchWindow,
    compareWindow, marketWindow, servicesWindow, warAtlasWindow, buildsWindow, marketFavoritesWindow, regexBuilderWindow, tasksWindow, rapidBuyWindow].some(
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
    [companionWindow, tasksWindow, priceWindow, noteWindow, regexPaletteWindow, timerWindow, compareWindow, marketWindow, servicesWindow, warAtlasWindow, buildsWindow, regexBuilderWindow].some(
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
  if (settingsStore.get().ui?.showLens === false) {
    hideLensNow();
    return;
  }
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
  if (settingsStore.get().ui?.showLens === false) {
    hideLensNow();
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

/** Open the Companion GGG account view from Trade Search or Services. */
function openGggAccountView() {
  showCompanion();
  if (companionWindow && !companionWindow.isDestroyed()) {
    // Opened from Trade Search/Services on an explicit click: bring the
    // Companion (and its account view) above those windows instead of leaving
    // it behind them.
    companionWindow.show();
    companionWindow.focus();
    companionWindow.moveTop();
    sendWhenReady(companionWindow, 'nyxih:companion:view', { view: 'account' });
  }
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
  const savedModes = ['search', 'search-folder', 'search-category', 'atlas-guide'];
  const savedMode = savedModes.includes(payload.mode);
  const searchMode = ['search', 'search-folder', 'search-category'].includes(payload.mode);
  const mode = savedMode ? payload.mode : 'note';
  const note = {
    mode,
    id: mode === 'note' && typeof payload.id === 'string' ? payload.id : null,
    planId: mode === 'atlas-guide' && typeof payload.id === 'string' ? payload.id : null,
    searchId: searchMode && typeof payload.searchId === 'string' ? payload.searchId : null,
    name: typeof payload.name === 'string' ? payload.name : '',
    body: typeof payload.body === 'string' ? payload.body : ''
  };
  const focus = payload.focus === true;

  if (noteWindow && !noteWindow.isDestroyed()) {
    if (noteWindow.isMinimized()) noteWindow.restore();
    noteWindow.webContents.send('nyxih:note:data', note);
    revealWindow(noteWindow, { focus });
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
  revealWindow(noteWindow, { focus });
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
    revealWindow(noteWindow, { focus });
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
      // Create the hidden price window after data warm-up and first paint have
      // settled. The first Alt+D then opens an already-loaded renderer instead
      // of paying window creation + HTML/JS boot; scheduling it here (rather
      // than during the initial 600 ms warm-up) keeps cold Companion paint clear.
      schedulePriceWindowWarmup(4000);
    });
  }, delay);
  timer.unref?.();
}

let priceWindowWarmupScheduled = false;

function schedulePriceWindowWarmup(delay = 4000) {
  if (SMOKE || priceWindowWarmupScheduled) return;
  if (priceWindow && !priceWindow.isDestroyed()) return;
  priceWindowWarmupScheduled = true;
  const timer = setTimeout(() => {
    if (priceWindow && !priceWindow.isDestroyed()) return;
    void ensurePriceWindow()
      .then(() => ensureNativeOwnership(priceWindow).catch(() => false))
      .catch(() => {});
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
    state.reviewUnlocked = Boolean(state.endgameSeen && state.reviewUnlocked);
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
  const next = Math.max(48, Math.min(640, value));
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

/**
 * Hidden panels are kept warm for fast reopening, but each one is a separate
 * Chromium renderer. Reap the non-essential ones after an idle period; core
 * windows, active logins, the incoming-request popup and windows with a live
 * search guard are never touched.
 */
function reapHiddenWindow(win, name, now, delay) {
  if (!win || win.isDestroyed()) return;
  if (win.isVisible() || win.isMinimized()) {
    hiddenWindowSince.delete(win);
    return;
  }
  const since = hiddenWindowSince.get(win) || now;
  if (!hiddenWindowSince.has(win)) hiddenWindowSince.set(win, now);
  if (now - since < delay) return;
  hiddenWindowSince.delete(win);
  writeOverlayDebug({ event: 'hidden-window-reaped', name });
  try {
    win.destroy();
  } catch {
    /* already closing */
  }
}

function hookHiddenWindow(win) {
  if (!win || win.isDestroyed() || hiddenWindowHooked.has(win)) return;
  hiddenWindowHooked.add(win);
  win.on('show', () => hiddenWindowSince.delete(win));
  win.on('hide', () => hiddenWindowSince.set(win, Date.now()));
}

function sweepHiddenWindows() {
  if (SMOKE) return;
  const now = Date.now();
  const liveActive = liveSearch.getState().length > 0;
  const candidates = [
    ['price', priceWindow, HIDDEN_REAP_FAST_MS, null],
    ['search', searchWindow, HIDDEN_REAP_FORM_MS, () => !liveActive],
    ['market', marketWindow, HIDDEN_REAP_FAST_MS, null],
    ['compare', compareWindow, HIDDEN_REAP_FAST_MS, null],
    ['regex-palette', regexPaletteWindow, HIDDEN_REAP_FAST_MS, null],
    ['live-popup', livePopupWindow, HIDDEN_REAP_FAST_MS, () => !liveActive],
    ['tasks', tasksWindow, HIDDEN_REAP_FORM_MS, null],
    ['timer', timerWindow, HIDDEN_REAP_FORM_MS, null],
    ['regex-builder', regexBuilderWindow, HIDDEN_REAP_FORM_MS, null],
    ['services', servicesWindow, HIDDEN_REAP_FORM_MS, null],
    ['war-atlas', warAtlasWindow, HIDDEN_REAP_FORM_MS, null],
    ['builds', buildsWindow, HIDDEN_REAP_FORM_MS, null],
    ['market-favorites', marketFavoritesWindow, HIDDEN_REAP_FORM_MS, null],
    ['note', noteWindow, HIDDEN_REAP_FORM_MS, null]
  ];
  const known = new Set();
  for (const [name, win, delay, guard] of candidates) {
    if (!win || win.isDestroyed()) continue;
    known.add(win);
    hookHiddenWindow(win);
    if (guard && !guard()) {
      hiddenWindowSince.delete(win);
      continue;
    }
    reapHiddenWindow(win, name, now, delay);
  }
  for (const win of [keeperWindow, companionWindow, iconWindow, incomingRequestWindow, tradeLoginWindow]) {
    if (win) known.add(win);
  }
  // Normal sign-in windows are closed when the login settles; a hidden
  // pathofexile window with no active sign-in attempt is a stale popup.
  if (!tradeLoginWindow || tradeLoginWindow.isDestroyed()) {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win || win.isDestroyed() || known.has(win) || win.isVisible() || win.isMinimized()) continue;
      let url = '';
      try {
        url = win.webContents.getURL();
      } catch {
        url = '';
      }
      if (!/^https?:\/\/(?:www\.)?pathofexile(?:2)?\.com(?:\/|$)/i.test(url)) continue;
      hookHiddenWindow(win);
      reapHiddenWindow(win, 'stale-auth-window', now, HIDDEN_REAP_AUTH_MS);
    }
  }
}

function startHiddenWindowReaper() {
  if (SMOKE || hiddenWindowReaper) return;
  hiddenWindowReaper = setInterval(sweepHiddenWindows, 60_000);
  hiddenWindowReaper.unref?.();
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
  const startedAt = Date.now();
  const ensureStartedAt = Date.now();
  const win = await ensurePriceWindow();
  const ensureMs = Date.now() - ensureStartedAt;
  if (!win || win.isDestroyed()) return;
  // Drop the previous item immediately, before the clipboard/keyboard work.
  // Otherwise the old card stays on screen for the whole copy delay.
  if (win.isVisible()) win.hide();
  // Wake the hidden renderer while the copy runs. A long-hidden price window can
  // take a few hundred ms to process its first IPC; pre-drawing the loading state
  // here means the item/stats preview is not stuck behind that wake-up.
  try {
    win.webContents.send('nyxih:price-begin', { pending: true });
  } catch {
    /* window closing */
  }

  // Ownership is independent of copying, parsing and painting. Start it now so
  // the first visible frame does not wait for another up-to-250 ms ownership
  // round-trip after the renderer is ready.
  const ownershipStartedAt = Date.now();
  let ownershipMs = null;
  const ownershipReady = Promise.race([
    ensureNativeOwnership(win),
    new Promise((resolve) => setTimeout(resolve, 250))
  ]).then((result) => {
    ownershipMs = Date.now() - ownershipStartedAt;
    return result;
  });
  let copyMs = null;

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
    copyMs = Date.now() - started;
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
    centerOnDisplay(win);
  }

  // Send the item first and show only after the renderer has painted it, so the
  // window never appears empty and then re-draws (that read as "opening twice").
  let readyAt = 0;
  let beginAt = 0;
  let paintedInfo = null;
  const painted = new Promise((resolve) => {
    let readyByTimer = false;
    let timeoutId = null;
    const done = () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (!readyAt) readyAt = Date.now();
      ipcMain.removeListener('nyxih:price-ready', done);
      resolve();
    };
    ipcMain.once('nyxih:price-ready', done);
    // Last-resort reveal if no painted preview/result arrives. Kept generous so
    // a slow first render never flashes the full-height loading card.
    timeoutId = setTimeout(() => {
      readyByTimer = true;
      done();
    }, 1500);
    paintedInfo = () => ({ readyByTimer });
  });

  // A visible popup still shows the previous item until the renderer paints the
  // new one. It was hidden at the top of the hotkey; handing over the new item
  // now keeps the copy/search path unblocked.
  beginAt = Date.now();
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
  writeHotkeyDebug({
    event: 'price-timing',
    ensureMs,
    copyMs,
    readyAfterBeginMs: readyAt ? readyAt - beginAt : null,
    readyByTimer: paintedInfo ? paintedInfo().readyByTimer : null,
    ownershipMs,
    showMs: Date.now() - startedAt
  });
}

// Alt+S waits on Windows' snipping overlay. Pressing the hotkey again while a
// capture is already pending used to open overlapping captures; one selection
// then woke every waiting capture and launched several price checks at once.
// Keep one screen-snip capture in flight at a time.
let snipCheckInFlight = false;

async function openSnipCheck() {
  writeHotkeyDebug({ event: 'fired', action: 'screenCheck' });
  if (snipCheckInFlight) {
    writeHotkeyDebug({ event: 'snip-busy' });
    return;
  }
  snipCheckInFlight = true;
  const game = settingsStore.get().gameProfile === 'poe2' ? 'poe2' : 'poe1';
  let itemText = null;
  let errorText = null;
  try {
    try {
      // Alt+S is strictly the selected-area path. Never fall back to a full-screen
      // capture: that would read chat/UI outside the user's selection.
      itemText = await snip.readSnipItemText(game);
      writeHotkeyDebug({ event: 'snip-selected', chars: itemText ? itemText.length : 0 });
    } catch (snipError) {
      writeHotkeyDebug({ event: 'snip-error', error: snipError.message });
      errorText =
        `Selected area could not be read: ${snipError.message}. ` +
        'Select the item name, base type and modifiers together.';
    }
    await focusGame(game).catch(() => {});
    await openPriceCheck({ itemText: itemText || '', errorText, fromScreen: true });
  } finally {
    snipCheckInFlight = false;
  }
}

function closePrice({ refocusGame = true } = {}) {
  if (!priceWindow || priceWindow.isDestroyed()) return;
  clearGameBlurTimer();
  try {
    priceWindow.webContents.send('nyxih:price:reset');
  } catch {
    /* surface */
  }
  priceWindow.hide();
  overlay.setPassive();
  // Only an explicit Close/Esc from the popup should return keyboard focus to
  // the game. Click-away runs from the global mousedown hook *before* Windows
  // delivers the click that is meant to activate the other app; refocusing the
  // game there steals that click's foreground switch.
  if (refocusGame && gameRunning && !gameFocused && externalFocusHold === 0) {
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
  // Size for the actual library and its category rail; long lists scroll
  // inside the palette instead of stretching it past the screen.
  const regexCount = library.list('regex').length;
  const categoryCount = library.regexCategories().length;
  const rows = Math.max(regexCount, categoryCount + 2);
  win.setBounds({ height: Math.min(720, Math.max(360, 90 + rows * 38)) });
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

/** Paste an explicit generated stash regex (Rapid Buy Highlight button). */
async function pasteRegexText(text, name = '') {
  const regex = String(text || '').trim().slice(0, 250);
  if (!regex) return { ok: false, message: 'No highlight regex is available for this listing.' };
  const written = clipboard.writeText(regex);
  if (written && typeof written.then === 'function') await written;
  await returnFocusToGame();
  await new Promise((resolve) => setTimeout(resolve, 70));
  sendCtrlF();
  await new Promise((resolve) => setTimeout(resolve, 55));
  const sent = sendCtrlV();
  writeHotkeyDebug({ event: 'rapid-buy-highlight', name, sent });
  setTimeout(() => overlay.reactivate(), 140).unref?.();
  return sent
    ? { ok: true, regex }
    : { ok: false, message: 'The game did not accept the highlight paste. Focus the game and try again.' };
}

/* ---------------- native trade search ---------------- */

async function hasPoesessid() {
  try {
    return (await searchService.loginProfile()).loggedIn;
  } catch {
    return false;
  }
}

async function logoutTradeAccount(game = '') {
  // One GGG account powers Trade, Live Search and Services; a logout/switch
  // always resets both realms so no stale cookie/session can leak through.
  const target = '';
  const domainMatches = (domain) => {
    if (!/(?:^|\.)pathofexile2?\.com$/i.test(domain)) return false;
    if (!target) return true;
    return target === 'poe1'
      ? /(?:^|\.)pathofexile\.com$/i.test(domain)
      : /(?:^|\.)pathofexile2\.com$/i.test(domain);
  };
  const origins =
    target === 'poe1'
      ? ['https://www.pathofexile.com']
      : target === 'poe2'
        ? ['https://pathofexile2.com']
        : [
            'https://pathofexile.com',
            'https://www.pathofexile.com',
            'https://pathofexile2.com',
            'https://www.pathofexile2.com'
          ];
  // Close the login window and any hidden GGG reader before clearing storage,
  // otherwise a still-running page could write its in-memory session back.
  // Suppress the close handler's "user finished login" probe for this reset.
  suppressTradeLoginCloseCheck = Boolean(tradeLoginWindow && !tradeLoginWindow.isDestroyed());
  tradeLoginLegacyAccount = '';
  legacyProfileBackoffUntil = 0;
  tradeLoginVerified = false;
  tradeLoginVerificationRequired = false;
  tradeLoginOverviewRequested = false;
  tradeLoginCharactersWaitStartedAt = 0;
  closeTradeLogin();
  gggSession.closeGggSessionWindows();
  try {
    const cookies = await session.defaultSession.cookies.get({});
    for (const cookie of cookies) {
      const domain = String(cookie.domain || '');
      if (!domainMatches(domain)) continue;
      const url = `https://${String(cookie.domain || 'www.pathofexile.com').replace(/^\./, '')}${cookie.path || '/'}`;
      await session.defaultSession.cookies.remove(url, cookie.name);
    }
    for (const origin of origins) {
      await session.defaultSession.clearStorageData({
        origin,
        storages: ['cookies', 'localstorage', 'sessionstorage', 'cachestorage', 'indexdb', 'serviceworkers']
      });
    }
    try {
      await session.defaultSession.clearCache();
      await session.defaultSession.clearAuthCache();
    } catch {
      /* cache cleanup is best effort */
    }
    await flushGggSession();
  } catch {
    /* logout is best effort */
  }
  clearGggAccountCache();
  // Drop saved GGG characters for the logged-out realm(s) so a later status
  // poll can never resurrect the previous account's list from settings.
  try {
    const roster = Array.isArray(settingsStore.get().services?.characters)
      ? settingsStore.get().services.characters
      : [];
    if (roster.length || String(settingsStore.get().services?.activeCharacter || '')) {
      settingsStore.update({ services: { characters: [], activeCharacter: '' } });
    }
  } catch {
    /* roster cleanup is best effort */
  }
  liveSearch.stopAll();
  return { loggedIn: false, account: '', game: target };
}

function closeTradeLogin() {
  closeTradeLoginPopups();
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

/**
 * Keep a small, non-secret account/character record locally so the account
 * view and Services still show the last known characters if the GGG page is
 * slow to populate its own cache. The actual session (cookies + website
 * localStorage) stays in Electron's normal persistent session storage; no token
 * is copied into this file. Logout deletes it with the GGG session.
 */
function gggAccountCacheFile() {
  try {
    return path.join(app.getPath('userData'), 'ggg-account-cache.json');
  } catch {
    return '';
  }
}

function readGggAccountCache() {
  const file = gggAccountCacheFile();
  if (!file) return { version: 1, games: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      return {
        version: 1,
        games: parsed.games && typeof parsed.games === 'object' ? parsed.games : {}
      };
    }
  } catch {
    /* no cache yet */
  }
  return { version: 1, games: {} };
}

function writeGggAccountCache(game, { account = '', characters = [] } = {}) {
  const file = gggAccountCacheFile();
  if (!file) return;
  try {
    const cache = readGggAccountCache();
    cache.games[game] = {
      account: String(account || ''),
      characters: (Array.isArray(characters) ? characters : []).map((entry) => ({
        id: entry.id != null ? String(entry.id) : '',
        name: entry.name,
        level: entry.level,
        className: entry.className || null,
        league: entry.league || null,
        game: entry.game || game,
        realm: entry.realm || '',
        latest: Boolean(entry.latest)
      })),
      updatedAt: Date.now()
    };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(cache, null, 2), 'utf8');
  } catch {
    /* local cache is best effort */
  }
}

function clearGggAccountCache() {
  const file = gggAccountCacheFile();
  if (!file) return;
  try {
    fs.rmSync(file, { force: true });
  } catch {
    /* best effort */
  }
}

async function flushGggSession() {
  try {
    await session.defaultSession.cookies.flushStore();
  } catch {
    /* persistence is best effort */
  }
  try {
    await session.defaultSession.flushStorageData();
  } catch {
    /* persistence is best effort */
  }
}

/**
 * Read the GGG website's signed-in session/cache (via ggg-session.js) for one
 * or both games. This is the account source for login polling, Services,
 * Account view refresh and Trade Search auth; it does not use Client.txt.
 */
async function fetchGggAccountCharacters({ games = ['poe1', 'poe2'], refresh = false } = {}) {
  const unique = [...new Set((Array.isArray(games) ? games : [games]).map((game) => (game === 'poe1' ? 'poe1' : 'poe2')))];
  const results = [];
  for (const game of unique) {
    let preferred = null;
    if (tradeLoginWindow && !tradeLoginWindow.isDestroyed() && tradeLoginGame === game) {
      preferred = tradeLoginWindow;
    }
    const site = await gggSession.readGggSiteSession(game, { window: preferred, refresh });
    if (site.error) {
      writeHotkeyDebug({
        event: 'ggg-session-error',
        game,
        error: site.error,
        hasSessionToken: Boolean(site.hasSessionToken),
        hasCharactersCache: Boolean(site.hasCharactersCache)
      });
    }
    let loggedIn = Boolean(site.hasSessionToken);
    let characterListKnown = Boolean(site.hasSessionToken && site.hasCharactersCache);
    let characters = loggedIn
      ? mapSiteCacheCharacters({
          characters: site.characters,
          latestId: site.latestId,
          game,
          account: site.profileName
        })
      : [];
    let account = site.profileName || '';
    let error = site.error || null;
    // PoE 2's authenticated trade API (hideout tokens / instant travel) is
    // still the legacy www session. Only report logged-in once that session
    // exists too, otherwise Trade shows no travel buttons.
    if (game === 'poe2' && loggedIn) {
      let legacyOk = false;
      try {
        legacyOk = await hasLegacyPoeSession();
      } catch {
        legacyOk = false;
      }
      if (!legacyOk) {
        loggedIn = false;
        characters = [];
        account = '';
      }
    }
    // PoE 1 still uses the legacy cookie session for /api/profile and
    // character-window; the new-site localStorage cache may not exist there.
    if (!loggedIn && game === 'poe1' && (await hasLegacyPoeSession())) {
      try {
        const direct = await fetchAccountCharacters({ games: ['poe1'] });
        const login = direct.login?.poe1 || {};
        if (login.loggedIn) {
          loggedIn = true;
          characterListKnown = true;
          characters = (direct.characters || []).filter((entry) => entry.game === 'poe1');
          account = direct.account || account;
          error = null;
        } else {
          error = login.error || direct.errors?.[0]?.error || error;
        }
      } catch (fallbackError) {
        error = error || String(fallbackError?.message || fallbackError || 'poe1-profile-failed');
      }
    }
    try {
      const cached = readGggAccountCache().games[game] || null;
      if (loggedIn) {
        if (!account && cached?.account) account = cached.account;
        if (!characters.length && !characterListKnown && Array.isArray(cached?.characters) && cached.characters.length) {
          characters = cached.characters;
        }
        if (characters.length || characterListKnown) {
          writeGggAccountCache(game, { account, characters });
        }
      }
    } catch {
      /* the account list still renders without the local fallback */
    }
    results.push({
      game,
      loggedIn,
      loginRequired: !loggedIn && !error,
      charactersKnown: Boolean(characterListKnown),
      characters,
      account,
      error
    });
  }
  if (results.some((result) => result.loggedIn)) void flushGggSession();
  const login = {};
  for (const result of results) {
    login[result.game] = {
      loggedIn: Boolean(result.loggedIn),
      loginRequired: Boolean(result.loginRequired),
      charactersKnown: Boolean(result.charactersKnown),
      error: result.error || null
    };
  }
  return {
    ok: true,
    games: unique,
    characters: results.flatMap((result) => result.characters || []),
    login,
    account: results.map((result) => result.account).find(Boolean) || '',
    errors: results.filter((result) => result.error).map((result) => ({ game: result.game, error: result.error })),
    source: 'ggg-site-session'
  };
}

async function tradeLoginSucceeded(game = tradeLoginGame) {
  const target = game === 'poe2' ? 'poe2' : 'poe1';
  try {
    // The site session/character cache must be live first. Then the legacy
    // profile endpoint must prove identity. A cookie or redirect alone never
    // marks the account logged in.
    const status = await liveSearch.validatedLoginStatus(target);
    if (!status?.loggedIn) return false;
    if (target === 'poe2' && status.charactersKnown !== true) {
      if (!tradeLoginCharactersWaitStartedAt) {
        tradeLoginCharactersWaitStartedAt = Date.now();
      }
      const waitedMs = Date.now() - tradeLoginCharactersWaitStartedAt;
      if (waitedMs < 20_000) {
        writeHotkeyDebug({ event: 'login-characters-pending', game: target, waitedMs });
        const win = tradeLoginWindow;
        if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
          let url = '';
          try { url = win.webContents.getURL(); } catch { /* ignore */ }
          if (/^https:\/\/pathofexile2\.com\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/)?$/i.test(url)) {
            void loadPoe2OverviewForLogin();
          }
        }
        return false;
      }
      writeHotkeyDebug({ event: 'login-characters-timeout', game: target, waitedMs });
    }
    let profileAccount = tradeLoginLegacyAccount;
    // PoE 2 has already verified the profile before entering the site OAuth
    // step; reuse that endpoint-verified identity for the final identity match
    // so a second legacy request cannot make a good login fragile. PoE 1 and
    // the no-recorded-account case still verify now.
    if (target === 'poe1' || !profileAccount) {
      const profile = await resolveLegacyProfile();
      if (profile.ok) {
        profileAccount = profile.account;
      } else if (!(profile.retryable && profileAccount)) {
        writeHotkeyDebug({
          event: 'login-profile-failed',
          game: target,
          reason: profile.reason || 'unknown'
        });
        return false;
      }
    }
    if (!profileAccount) {
      writeHotkeyDebug({
        event: 'login-profile-required',
        game: target,
        reason: profile.reason || 'missing'
      });
      return false;
    }
    const identity = identityCheck({
      profileAccount,
      sessionAccount: status.account,
      characters: status.characters
    });
    if (!identity.ok) {
      writeHotkeyDebug({
        event: 'login-identity-failed',
        game: target,
        reason: identity.reason || 'unknown'
      });
      return false;
    }
    writeHotkeyDebug({
      event: 'login-verified',
      game: target,
      characters: Array.isArray(status.characters) ? status.characters.length : 0
    });
    tradeLoginVerified = true;
    tradeLoginVerificationRequired = false;
    return true;
  } catch {
    return false;
  }
}

function loginVerificationPending() {
  if (tradeLoginVerified) return false;
  return Boolean(tradeLoginVerificationRequired || (tradeLoginWindow && !tradeLoginWindow.isDestroyed()));
}

async function checkTradeLoginSucceeded(game = tradeLoginGame) {
  if (tradeLoginChecking) return false;
  tradeLoginChecking = true;
  try {
    return await tradeLoginSucceeded(game);
  } finally {
    tradeLoginChecking = false;
  }
}

function tradeLoginUrl(game = 'poe1') {
  // pathofexile2.com/login without ?redir=/ answers 403/ERR_FAILED; the site's
  // own Sign In link uses /login?redir=/ which redirects through the GGG OAuth
  // authorize page (www.pathofexile.com/oauth/authorize?...). PoE 1 uses the
  // canonical www login page.
  return game === 'poe2'
    ? 'https://pathofexile2.com/login?redir=/'
    : 'https://www.pathofexile.com/login';
}

/**
 * The legacy www.pathofexile.com login creates the POESESSID session the trade
 * API needs to return hideout tokens (instant travel). The new PoE 2 site uses
 * its own OAuth/session for characters. One credential entry is enough: log in
 * on the legacy page first, then the same window follows pathofexile2.com's
 * login redirect, which can reuse the just-created GGG web session.
 */
function tradeLoginStartUrl(game = 'poe1') {
  return 'https://www.pathofexile.com/login';
}

async function hasLegacyPoeSession() {
  try {
    for (const url of ['https://www.pathofexile.com', 'https://pathofexile.com']) {
      const cookies = await session.defaultSession.cookies.get({ url });
      if (cookies.some((cookie) => cookie.name === 'POESESSID' && cookie.value)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

const LEGACY_PROFILE_FETCH = `(async () => {
  try {
    const response = await fetch('/api/profile', {
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const contentType = response.headers.get('content-type') || '';
    let account = '';
    let html = false;
    if (contentType.toLowerCase().includes('json')) {
      try {
        const json = await response.json();
        account = String((json && (json.name || (json.account && json.account.name))) || '').trim();
      } catch { /* invalid JSON is classified as unexpected */ }
    } else {
      const body = await response.text().catch(() => '');
      html = /<html|<!doctype/i.test(body);
    }
    return { status: response.status, contentType, account, html };
  } catch (error) {
    return { status: 0, error: String((error && error.message) || error) };
  }
})()`;

function rememberLegacyProfile(result) {
  if (result && result.ok && result.account) {
    tradeLoginLegacyAccount = result.account;
    legacyProfileBackoffUntil = 0;
    legacyProfileProbeAt = Date.now();
  } else if (result && result.retryable) {
    legacyProfileBackoffUntil = Date.now() + (result.reason === 'rate-limited' ? 5000 : 1500);
  }
  return result;
}

/**
 * Ask the legacy site's authenticated profile endpoint from the live login
 * window. The login window has the browser cookies and Cloudflare clearance,
 * so this is the identity check; POESESSID/__POESESSION presence alone is not.
 */
async function checkLegacyProfileInLoginWindow() {
  if (!tradeLoginWindow || tradeLoginWindow.isDestroyed()) return null;
  let parsed;
  try {
    parsed = new URL(tradeLoginWindow.webContents.getURL());
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'pathofexile.com' && !host.endsWith('.pathofexile.com')) return null;
  try {
    const raw = await tradeLoginWindow.webContents.executeJavaScript(LEGACY_PROFILE_FETCH);
    return classifyProfileCheck(raw || {});
  } catch (error) {
    return classifyProfileCheck({
      status: 0,
      error: String((error && error.message) || error)
    });
  }
}

/**
 * Independent profile verification used when the login window is on the new
 * site, a provider page or closed. `session.fetch`/the profile endpoint decides
 * identity; no cookie or navigation event is accepted on its own.
 */
async function checkLegacyProfileViaSession() {
  let direct = null;
  try {
    direct = await fetchAccountCharacters({ games: ['poe1'], timeoutMs: 6000 });
  } catch {
    direct = null;
  }
  if (direct) {
    const login = direct.login?.poe1 || {};
    if (login.loggedIn && direct.account) {
      return classifyProfileCheck({ status: 200, account: direct.account, contentType: 'application/json' });
    }
    const errorText = String(login.error || direct.errors?.[0]?.error || '');
    const http = /(?:profile-http-|http-)(\d{3})/i.exec(errorText);
    if (http) {
      return classifyProfileCheck({ status: Number(http[1]), error: errorText });
    }
    if (login.loginRequired && !errorText) {
      return classifyProfileCheck({ status: 401 });
    }
  }
  try {
    const profile = await searchService.loginProfile();
    if (profile?.loggedIn && profile.account) {
      return classifyProfileCheck({ status: 200, account: profile.account, contentType: 'application/json' });
    }
    return classifyProfileCheck({
      status: profile?.loggedIn ? 200 : 401,
      error: profile?.loggedIn ? 'profile-account-missing' : ''
    });
  } catch (error) {
    return classifyProfileCheck({
      status: Number(error?.status) || 0,
      error: String((error && error.message) || error)
    });
  }
}

/**
 * Resolve the signed-in legacy account through the real profile endpoint.
 * A cookie, site token or redirect is only a hint to check; it is never the
 * login result.
 */
async function resolveLegacyProfile() {
  if (Date.now() < legacyProfileBackoffUntil) {
    return {
      ok: false,
      authenticated: false,
      account: '',
      status: 0,
      reason: 'backoff',
      retryable: true,
      error: 'profile-backoff'
    };
  }
  let result = await checkLegacyProfileInLoginWindow();
  if (!result) result = await checkLegacyProfileViaSession();
  return rememberLegacyProfile(result);
}

async function legacyLoginAuthenticated() {
  if (!(await hasLegacyPoeSession())) return false;
  const profile = await resolveLegacyProfile();
  return Boolean(profile?.ok);
}

async function advancePoe2LoginToOAuth() {
  if (
    tradeLoginGame !== 'poe2' ||
    tradeLoginPhase !== 'legacy' ||
    !tradeLoginWindow ||
    tradeLoginWindow.isDestroyed() ||
    tradeLoginAdvancing
  ) {
    return false;
  }
  tradeLoginAdvancing = true;
  try {
    if (!(await legacyLoginAuthenticated())) return false;
    if (
      tradeLoginGame !== 'poe2' ||
      tradeLoginPhase !== 'legacy' ||
      !tradeLoginWindow ||
      tradeLoginWindow.isDestroyed()
    ) {
      return false;
    }
    void flushGggSession();
    tradeLoginPhase = 'oauth';
    legacyProfileProbeAt = 0;
    writeHotkeyDebug({ event: 'login-legacy-ready', game: 'poe2' });
    tradeLoginWindow.loadURL(tradeLoginUrl('poe2'));
    return true;
  } finally {
    tradeLoginAdvancing = false;
  }
}

function loginNavigationAllowed(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.href === 'about:blank';
  } catch {
    return false;
  }
}

function loginFrameNavigationAllowed(url) {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'about:' ||
      parsed.protocol === 'data:' ||
      parsed.protocol === 'blob:'
    );
  } catch {
    return false;
  }
}

function closeTradeLoginPopups() {
  const popups = [...tradeLoginPopups];
  tradeLoginPopups.clear();
  for (const popup of popups) {
    try {
      if (popup && !popup.isDestroyed()) popup.close();
    } catch {
      /* closing */
    }
  }
}

/**
 * Secure auth windows: GGG and identity providers may open popup windows
 * during Steam/Epic/other sign-in. Keep them sandboxed on the same session,
 * track them, and verify the resulting session independently of their
 * navigation. Child windows can open further provider popups.
 */
function configureTradeLoginContents(contents) {
  if (!contents) return;
  contents.setWindowOpenHandler(({ url }) => {
    if (!loginNavigationAllowed(url)) return { action: 'deny' };
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 860,
        height: 720,
        minWidth: 520,
        minHeight: 480,
        autoHideMenuBar: true,
        webPreferences: {
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          session: session.defaultSession
        }
      }
    };
  });
  const guard = (event, url) => {
    if (!loginNavigationAllowed(url)) event.preventDefault();
  };
  contents.on('will-navigate', guard);
  contents.on('will-redirect', guard);
  // Custom schemes (steam://, epic://, file:, …) must not leave the embedded
  // sign-in and launch another desktop app. This also covers provider iframes.
  contents.on('will-frame-navigate', (details) => {
    if (!details?.isSameDocument && !loginFrameNavigationAllowed(details?.url)) {
      details.preventDefault();
    }
  });
  contents.on('dom-ready', () => {
    if (!contents.isDestroyed()) showLoginWaitBanner(contents);
  });
  contents.on('did-create-window', (child) => {
    tradeLoginPopups.add(child);
    try {
      child.setTitle('Nyxih — sign in');
    } catch {
      /* window created under a closing parent */
    }
    child.on('page-title-updated', (event) => {
      event.preventDefault();
      try {
        child.setTitle('Nyxih — sign in');
      } catch {
        /* closing */
      }
    });
    configureTradeLoginContents(child?.webContents);
    child?.on('closed', () => tradeLoginPopups.delete(child));
  });
}

/**
 * After the PoE 2 OAuth callback lands on the home page, wait for the site to
 * finish persisting its session token, then load the account characters page
 * in this visible window (falling back to overview). The site's own pages
 * handle the internal permission and character fetch correctly; a hidden
 * reader is Cloudflare-challenged.
 */
async function loadPoe2OverviewForLogin() {
  if (tradeLoginOverviewRequested) return;
  const targetWindow = tradeLoginWindow;
  if (!targetWindow || targetWindow.isDestroyed()) return;
  tradeLoginOverviewRequested = true;
  try {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (!tradeLoginWindow || tradeLoginWindow !== targetWindow || targetWindow.isDestroyed()) return;
      let hasToken = false;
      try {
        hasToken = await targetWindow.webContents.executeJavaScript(
          "Boolean(localStorage.getItem('__POESESSION'))"
        );
      } catch {
        hasToken = false;
      }
      if (!hasToken) continue;
      writeHotkeyDebug({ event: 'login-characters-load', game: 'poe2' });
      try {
        await targetWindow.loadURL('https://pathofexile2.com/my-account/characters');
      } catch {
        tradeLoginOverviewRequested = false;
        return;
      }
      // The characters page is the direct source. If it did not populate the
      // shared cache (route/layout changes), the overview page is the fallback.
      for (let waitAttempt = 0; waitAttempt < 12; waitAttempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        if (!tradeLoginWindow || tradeLoginWindow !== targetWindow || targetWindow.isDestroyed()) return;
        let hasCharacters = false;
        try {
          hasCharacters = await targetWindow.webContents.executeJavaScript(
            "Boolean(localStorage.getItem('common.characters-pcache'))"
          );
        } catch {
          hasCharacters = false;
        }
        if (hasCharacters) return;
      }
      writeHotkeyDebug({ event: 'login-overview-load', game: 'poe2' });
      try {
        await targetWindow.loadURL('https://pathofexile2.com/my-account/overview');
      } catch {
        tradeLoginOverviewRequested = false;
      }
      return;
    }
    tradeLoginOverviewRequested = false;
  } catch {
    tradeLoginOverviewRequested = false;
  }
}

/**
 * Show a persistent orange reminder on the sign-in window and its provider
 * popups. Nyxih closes them after login, but every window has an explicit
 * Close affordance so a provider page can never trap the user above another
 * application.
 */
function showLoginWaitBanner(contents) {
  if (!contents || contents.isDestroyed()) return;
  try {
    void contents
      .executeJavaScript(
        `(() => {
          const id = 'nyxih-login-wait-banner';
          let el = document.getElementById(id);
          if (!el) {
            el = document.createElement('div');
            el.id = id;
            el.setAttribute('role', 'status');
            el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:9px 14px;background:linear-gradient(90deg,#f59e0b,#d97706);color:#211406;font:600 14px/1.35 system-ui,"Segoe UI",sans-serif;text-align:center;box-shadow:0 2px 12px rgba(0,0,0,.45);pointer-events:none;';
            const text = document.createElement('span');
            text.textContent = 'Nyxih sign-in — complete sign-in normally. This window closes automatically; close it to cancel.';
            el.appendChild(text);
            const close = document.createElement('button');
            close.type = 'button';
            close.textContent = 'Close';
            close.style.cssText = 'pointer-events:auto;margin-left:10px;padding:1px 8px;border:1px solid rgba(33,20,6,.55);border-radius:3px;background:rgba(255,255,255,.28);color:#211406;font:700 12px system-ui,"Segoe UI",sans-serif;cursor:pointer;';
            close.addEventListener('click', () => window.close());
            el.appendChild(close);
            document.documentElement.appendChild(el);
          }
          return true;
        })()`,
        true
      )
      .catch(() => {});
  } catch {
    /* the login page may be navigating; dom-ready will try again */
  }
}

function openTradeLogin(game = 'poe1') {
  const target = game === 'poe2' ? 'poe2' : 'poe1';
  tradeLoginChecking = false;
  tradeLoginAdvancing = false;
  legacyProfileProbeAt = 0;
  tradeLoginLegacyAccount = '';
  legacyProfileBackoffUntil = 0;
  tradeLoginVerified = false;
  tradeLoginVerificationRequired = true;
  tradeLoginOverviewRequested = false;
  tradeLoginCharactersWaitStartedAt = 0;
  if (tradeLoginWindow && !tradeLoginWindow.isDestroyed()) {
    if (tradeLoginGame !== target) {
      tradeLoginGame = target;
      tradeLoginPhase = target === 'poe2' ? 'legacy' : 'single';
      tradeLoginWindow.setTitle(target === 'poe2' ? 'Nyxih — Path of Exile 2 login' : 'Nyxih — Path of Exile login');
      tradeLoginWindow.loadURL(tradeLoginStartUrl(target));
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
  tradeLoginPhase = target === 'poe2' ? 'legacy' : 'single';
  const isPoe2 = target === 'poe2';
  tradeLoginWindow = new BrowserWindow({
    width: 980,
    height: 760,
    minWidth: 700,
    minHeight: 500,
    title: isPoe2 ? 'Nyxih — Path of Exile 2 login' : 'Nyxih — Path of Exile login',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });
  const loginWindow = tradeLoginWindow;
  suppressTradeLoginCloseCheck = false;
  // GGG's sign-in page redirects through Steam, Epic and other HTTPS identity
  // providers. Blocking non-GGG hosts prevented Steam sign-in as soon as the
  // provider page submitted. This is a dedicated, sandboxed login window, so
  // allow HTTPS navigations and block only unsafe schemes.
  configureTradeLoginContents(tradeLoginWindow.webContents);
  tradeLoginWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  // Do NOT replace Electron's stock user agent here. Cloudflare Turnstile
  // rejects a plain-Chrome UA that ships no matching client hints.
  tradeLoginWindow.loadURL(tradeLoginStartUrl(target));
  tradeLoginWindow.webContents.on('did-navigate', async (_event, url) => {
    writeHotkeyDebug({ event: 'login-navigate', url: String(url).slice(0, 160) });
    const activeTarget = tradeLoginGame === 'poe2' ? 'poe2' : 'poe1';
    if (activeTarget === 'poe2') {
      let host = '';
      try { host = new URL(url).hostname; } catch { /* ignore */ }
      if (tradeLoginPhase === 'legacy') {
        void advancePoe2LoginToOAuth();
        return;
      }
      if (tradeLoginPhase !== 'oauth' || !host.endsWith('pathofexile2.com') || /\/login/i.test(url)) return;
      if (tradeLoginWindow && !tradeLoginWindow.isDestroyed() && !tradeLoginOverviewRequested) {
        let parsed = null;
        try {
          parsed = new URL(url);
        } catch {
          parsed = null;
        }
        const path = parsed?.pathname || '';
        const home = path === '/' || /^\/[a-z]{2}(?:[-_][a-z]{2})?\/?$/i.test(path);
        if (parsed && home && !parsed.searchParams.has('code')) {
          // Give the site a moment to persist its token, then load the account
          // overview in this visible window so the site's own character fetch
          // can populate common.characters-pcache.
          void loadPoe2OverviewForLogin();
          return;
        }
      }
    } else if (!/pathofexile\.com\/(?:account\/view-profile|my-account)/i.test(url)) {
      return;
    }
    if (await checkTradeLoginSucceeded(activeTarget)) {
      await flushGggSession();
      noteTradeLogin(activeTarget);
      closeTradeLogin();
    }
  });
  tradeLoginWindow.once('ready-to-show', () => {
    if (!tradeLoginWindow || tradeLoginWindow.isDestroyed()) return;
    tradeLoginWindow.show();
    tradeLoginWindow.focus();
  });
  loginWindow.on('closed', () => {
    // A replacement login window may already exist; the old window must not
    // wipe its state or its poll timer when its close event arrives late.
    if (tradeLoginWindow && tradeLoginWindow !== loginWindow) return;
    const closedGame = target;
    const skipValidation = suppressTradeLoginCloseCheck;
    suppressTradeLoginCloseCheck = false;
    if (tradeLoginPoll) clearInterval(tradeLoginPoll);
    tradeLoginPoll = null;
    if (tradeLoginWindow === loginWindow) tradeLoginWindow = null;
    closeTradeLoginPopups();
    tradeLoginGame = 'poe1';
    tradeLoginPhase = 'single';
    tradeLoginChecking = false;
    tradeLoginAdvancing = false;
    legacyProfileProbeAt = 0;
    legacyProfileBackoffUntil = 0;
    tradeLoginOverviewRequested = false;
    tradeLoginCharactersWaitStartedAt = 0;
    restoreAfterTradeLogin();
    if (skipValidation) return;
    // If the user closed the window right after finishing login, make sure the
    // Trade Search header still learns about it.
    void tradeLoginSucceeded(closedGame).then(async (ok) => {
      if (!ok) return;
      await flushGggSession();
      noteTradeLogin(closedGame);
    });
  });
  tradeLoginPoll = setInterval(async () => {
    if (!tradeLoginWindow || tradeLoginWindow.isDestroyed()) return;
    if (tradeLoginGame === 'poe2' && tradeLoginPhase === 'legacy') {
      await advancePoe2LoginToOAuth();
      return;
    }
    if (!(await checkTradeLoginSucceeded(tradeLoginGame))) return;
    await flushGggSession();
    closeTradeLogin();
    noteTradeLogin(tradeLoginGame);
  }, 2000);
  tradeLoginPoll.unref?.();
}

function noteTradeLogin(game = 'poe1') {
  // Broadcast validated auth state to all companion windows.
  liveSearch.clearValidatedCache();
  void broadcastAuthStatus(game);
  if (searchWindow && !searchWindow.isDestroyed() && searchWindow.isVisible()) {
    searchWindow.webContents.send('nyxih:trade-search:login-ok', { game });
  }
  if (servicesWindow && !servicesWindow.isDestroyed()) {
    servicesWindow.webContents.send('nyxih:trade-search:login-ok', { game });
  }
}

/**
 * Broadcast the current GGG auth status to all open companion windows.
 * This is the single broadcast point so every window always agrees.
 */
function withActiveCharacter(status) {
  if (!status || typeof status !== 'object') return status;
  const requested = String(settingsStore.get().services?.activeCharacter || '').trim();
  let character = status.character || '';
  let active = '';
  if (status.loggedIn && requested && Array.isArray(status.characters)) {
    const chosen = status.characters.find(
      (entry) => String(entry.name || '').toLowerCase() === requested.toLowerCase()
    );
    if (chosen) {
      character = chosen.name;
      active = chosen.name;
    }
  }
  return { ...status, character, active };
}

async function broadcastAuthStatus(game = 'poe2') {
  const validated = await liveSearch.validatedLoginStatus(game === 'poe2' ? 'poe2' : 'poe1');
  const status = withActiveCharacter(
    loginVerificationPending()
      ? { ...validated, loggedIn: false, loginRequired: true, account: '', character: '', league: '', characters: [] }
      : validated
  );
  const payload = { game: status.game || game, auth: status };
  // Send to all open windows.
  for (const win of [companionWindow, searchWindow, servicesWindow, warAtlasWindow, buildsWindow]) {
    if (win && !win.isDestroyed()) {
      try { win.webContents.send('nyxih:auth-changed', payload); } catch { /* closing */ }
    }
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

function raiseTradeAboveNyxihPanels() {
  if (!searchWindow || searchWindow.isDestroyed()) return;
  const blockers = [buildsWindow, atlasWindow].filter((win) => win && !win.isDestroyed() && win.isVisible());
  if (!blockers.length) return;
  const win = searchWindow;
  try {
    // Builds and Farming Plans are native-game-owned panels; a plain
    // showInactive Trade Search can be created behind either one. Raise Trade
    // explicitly above the visible panel and focus it, then release topmost so
    // it still behaves as an in-game panel.
    for (const timer of raiseTradeAboveNyxihPanels.timers || []) clearTimeout(timer);
    const lift = () => {
      if (!win || win.isDestroyed()) return;
      try {
        win.setAlwaysOnTop(true, 'screen-saver');
        if (!win.isVisible()) win.show();
        win.moveTop();
      } catch { /* closing */ }
    };
    // The first renderer load and native owner changes can finish after the
    // initial raise. Keep Trade above the Farming Plans/Companion window until
    // its content has settled, then return it to a normal in-game panel.
    lift();
    win.focus();
    raiseTradeAboveNyxihPanels.timers = [180, 550, 1100].map((delay) => setTimeout(lift, delay));
    raiseTradeAboveNyxihPanels.timers.push(setTimeout(() => {
      if (win && !win.isDestroyed()) {
        try { win.setAlwaysOnTop(false); } catch { /* closing */ }
      }
    }, 2200));
  } catch {
    /* window/closing */
  }
}

function rapidBuyWindowHeight(rowCount) {
  return Math.min(760, Math.max(190, 94 + Math.max(1, Math.min(20, Number(rowCount) || 0)) * 31));
}

function rapidBuyRendererPayload() {
  const current = rapidBuyState;
  if (!current) return null;
  return {
    ok: true,
    listings: Array.isArray(current.listings) ? current.listings.slice(0, 20) : [],
    stats: Array.isArray(current.stats) ? current.stats : [],
    filters: current.filters && typeof current.filters === 'object' ? current.filters : {},
    label: String(current.label || ''),
    total: Number(current.total) || 0,
    ignoredAccounts: Array.isArray(current.ignoredAccounts) ? current.ignoredAccounts : [],
    game: String(current.game || ''),
    league: String(current.league || ''),
    url: String(current.url || '')
  };
}

function closeRapidBuyWindow({ focusGame = true } = {}) {
  if (rapidBuyWindow && !rapidBuyWindow.isDestroyed()) rapidBuyWindow.hide();
  if (focusGame) {
    void returnFocusToGame();
    syncLensVisibility();
    applyMiniSurfaces();
  }
}

/**
 * Rapid Buy's Home button: dismiss the popup and send the game's built-in
 * /hideout chat command once. runCustomHotkey owns the exact same
 * focus -> settle -> single sendChatCommand sequence as the custom Hideout
 * hotkey; focusGame:false avoids a second focus restore before that command.
 * The pending guard and visibility check keep extra clicks/IPC calls from
 * queueing another command until the popup is shown again.
 */
async function goHomeFromRapidBuy() {
  if (rapidBuyHomePending) {
    return { ok: false, reason: 'busy', message: 'Already returning home. Try again in a moment.' };
  }
  if (!rapidBuyWindow || rapidBuyWindow.isDestroyed() || !rapidBuyWindow.isVisible()) {
    return { ok: false, message: 'Rapid Buy is not open.' };
  }
  rapidBuyHomePending = true;
  try {
    closeRapidBuyWindow({ focusGame: false });
    syncLensVisibility();
    applyMiniSurfaces();
    if (SMOKE) {
      // The source smoke clicks the real button and preload path, but must not
      // send focus keystrokes or a real /hideout chat command.
      rapidBuyHomeSmokeAttempts += 1;
      return { ok: true, sent: false, smoke: true };
    }
    await runCustomHotkey({ name: 'Rapid Buy Home', command: '/hideout' });
    return { ok: true, sent: true, command: '/hideout' };
  } catch (error) {
    return { ok: false, message: error?.message || 'Could not return home.' };
  } finally {
    rapidBuyHomePending = false;
  }
}

// Registered here (not in ipc.js) because it uses the Rapid Buy window/state
// above; the channel accepts no renderer payload and is exposed only through
// the narrow preload allowlist.
ipcMain.handle('nyxih:rapid-buy:home', () => goHomeFromRapidBuy());

async function openRapidBuyWindow(payload = {}) {
  const listings = Array.isArray(payload.listings) ? payload.listings.slice(0, 20) : [];
  const stats = Array.isArray(payload.stats) ? payload.stats.slice(0, 100) : [];
  const filters = payload.filters && typeof payload.filters === 'object' && !Array.isArray(payload.filters)
    ? JSON.parse(JSON.stringify(payload.filters))
    : {};
  const source = payload.source && typeof payload.source === 'object' ? payload.source : null;
  rapidBuyState = {
    listings,
    stats,
    filters,
    label: String(payload.label || '').slice(0, 200),
    total: Number(payload.total) || 0,
    ignoredAccounts: Array.isArray(payload.ignoredAccounts)
      ? payload.ignoredAccounts.filter((entry) => typeof entry === 'string').slice(0, 100)
      : [],
    game: String(payload.game || settingsStore.get().gameProfile || 'poe2'),
    league: String(payload.league || settingsStore.get().trade?.league || 'Standard'),
    url: String(payload.url || ''),
    source
  };
  const height = rapidBuyWindowHeight(listings.length);
  if (!rapidBuyWindow || rapidBuyWindow.isDestroyed()) {
    rapidBuyWindow = createRapidBuyWindow({
      preloadPath: PRELOAD,
      height,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ rapidBuy: bounds })
    });
    rapidBuyWindow.on('closed', () => {
      rapidBuyWindow = null;
      rapidBuyState = null;
    });
  }
  await showNativeGameWindow(rapidBuyWindow);
  sendWhenReady(rapidBuyWindow, 'nyxih:rapid-buy:show', rapidBuyRendererPayload());
  closeSearchWindow({ focusGame: false });
  try {
    rapidBuyWindow.focus();
  } catch {
    /* user can click the visible window if the OS declined focus */
  }
  return { ok: true };
}

async function refreshRapidBuyWindow() {
  const current = rapidBuyState;
  if (!current) return { ok: false, message: 'No Rapid Buy search is loaded.' };
  try {
    const source = current.source || {};
    const cacheDir = path.join(app.getPath('userData'), 'cache');
    let result;
    if (source.type === 'imported' && source.queryBody?.query) {
      const body = {
        query: source.queryBody.query,
        sort: source.queryBody.sort || { price: 'asc' }
      };
      result = await searchService.search({
        game: source.game || current.game || 'poe2',
        league: source.league || current.league || 'Standard',
        body,
        batch: 20,
        cacheDir
      });
    } else {
      const payload = source.payload && typeof source.payload === 'object' ? source.payload : null;
      if (!payload) return { ok: false, message: 'Run the search again in Trade Search first.' };
      const game = payload.game || current.game || settingsStore.get().gameProfile || 'poe2';
      const league = payload.league || current.league || settingsStore.get().trade?.league || 'Standard';
      const meta = await searchService.loadMeta(game);
      const body = searchService.buildBody(payload, meta);
      result = await searchService.search({ game, league, body, batch: 20, cacheDir });
    }
    if (!result) return { ok: false, message: 'The search returned no result.' };
    current.listings = Array.isArray(result.listings) ? result.listings.slice(0, 20) : [];
    current.total = Number(result.total) || 0;
    current.url = result.url || current.url || '';
    current.game = result.game || current.game || '';
    current.league = result.league || current.league || '';
    return rapidBuyRendererPayload();
  } catch (error) {
    return { ok: false, message: error?.message || 'Could not refresh the search.' };
  }
}

async function openTradeFromRapidBuy() {
  if (rapidBuyWindow && !rapidBuyWindow.isDestroyed()) rapidBuyWindow.hide();
  await openSearchWindow();
  try {
    searchWindow?.focus?.();
  } catch {
    /* best effort */
  }
  return { ok: true };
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

/** The saved trade league for one game (never the other game's league). */
function savedTradeLeague(settings, game) {
  const perGame = settings.trade?.leagues?.[game];
  if (typeof perGame === 'string' && perGame) return perGame;
  return settings.trade?.game === game && typeof settings.trade?.league === 'string'
    ? settings.trade.league
    : '';
}

/** Display-only base URL when the bridge has not been created yet. */
function servicesBaseUrlPreview() {
  const envBase =
    typeof process.env.NYXIH_SERVICES_BASE_URL === 'string'
      ? process.env.NYXIH_SERVICES_BASE_URL.trim().replace(/\/+$/, '')
      : '';
  if (envBase) return envBase;
  const fromSettings = String(settingsStore.get().services?.baseUrl || '')
    .trim()
    .replace(/\/+$/, '');
  if (fromSettings) return fromSettings;
  return 'https://services.nyxih.com';
}

function fallbackServicesLeagues(game) {
  const saved = savedTradeLeague(settingsStore.get(), game);
  const base =
    game === 'poe2'
      ? ['Standard', 'Hardcore']
      : ['Standard', 'Hardcore', 'Ruthless', 'Hardcore Ruthless'];
  const ids = [];
  if (saved) ids.push(saved);
  for (const id of base) if (!ids.includes(id)) ids.push(id);
  return ids.map((id) => ({ id, text: id }));
}

/** Live league lists for the Services posting/identity forms; static fallback. */
async function resolveServicesLeagues() {
  const result = {};
  // SMOKE stays fully offline: no trade/GGG league lookups, static fallback only.
  if (SMOKE) {
    return { poe1: fallbackServicesLeagues('poe1'), poe2: fallbackServicesLeagues('poe2') };
  }
  for (const game of ['poe1', 'poe2']) {
    let timer = null;
    try {
      // Never let a slow GGG data endpoint stall the Services window; fall back
      // to the static lists after a short bound.
      const list = await Promise.race([
        getLeagues(game),
        new Promise((resolve) => {
          timer = setTimeout(() => resolve(null), 2500);
        })
      ]);
      const entries = (Array.isArray(list) ? list : [])
        .filter((entry) => entry && entry.id)
        .map((entry) => ({ id: entry.id, text: entry.text || entry.id }));
      result[game] = entries.length ? entries : fallbackServicesLeagues(game);
    } catch {
      result[game] = fallbackServicesLeagues(game);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return result;
}

/**
 * League for the presence heartbeat: resolved trade league for the active game,
 * falling back to the saved/current league. Never blocks a heartbeat for long.
 */
async function resolveServicesPresenceLeague(game, settings) {
  const preferred = savedTradeLeague(settings, game);
  // Never touch the network for an unlinked installation: startup stays offline
  // and uses the saved league (or a previously resolved one) for display only.
  if (!servicesBridge?.isLinked?.()) {
    if (preferred) return preferred;
    return servicesLeagueCache.key.startsWith(`${game}|`) ? servicesLeagueCache.league || '' : '';
  }
  const key = `${game}|${preferred}`;
  if (
    servicesLeagueCache.key === key &&
    servicesLeagueCache.league &&
    Date.now() - servicesLeagueCache.at < 5 * 60 * 1000
  ) {
    return servicesLeagueCache.league;
  }
  let league = preferred;
  let timer = null;
  try {
    const resolved = await Promise.race([
      resolveLeague(preferred, game),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(preferred || ''), 2500);
      })
    ]);
    if (typeof resolved === 'string' && resolved) league = resolved;
  } catch {
    league = preferred || '';
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (league) servicesLeagueCache = { key, at: Date.now(), league };
  return league || '';
}

/**
 * Latest own-character level-up and all characters found in Client.txt.
 * The reader scans back beyond the campaign watcher's 256 KB prime and then
 * follows appends incrementally, so characters who have not levelled in the
 * last few minutes are still available. Changing areas alone does not write a
 * character name or level to Client.txt.
 */
function resolveClientLogSnapshot({ force = false } = {}) {
  try {
    if (!clientLogIdentityReader) clientLogIdentityReader = createClientLogIdentityReader();
    const logPath = settingsStore.get().clientLogPath || '';
    if (!logPath) return { identity: null, characters: [] };
    const identity = clientLogIdentityReader.read(logPath, { force });
    return { identity, characters: clientLogIdentityReader.roster() };
  } catch {
    return { identity: null, characters: [] };
  }
}

function resolveClientLogIdentity({ force = false } = {}) {
  return resolveClientLogSnapshot({ force }).identity;
}

/**
 * Build the Services character roster from saved entries and everything newly
 * recognised in Client.txt (plus the campaign tracker / saved profile as
 * fallbacks). Returns the auto identity (latest Client.txt level-up), the
 * saved list and the active selection (manual override, else empty for Auto).
 */
function characterRosterStatus() {
  const settings = settingsStore.get();
  const game = settings.gameProfile === 'poe2' ? 'poe2' : 'poe1';
  const services = settings.services || {};
  const storedProfile = services.profile || {};
  const storedRoster = Array.isArray(services.characters) ? services.characters : [];
  const log = resolveClientLogSnapshot();
  const tracker = campaignService?.state?.() || {};
  const active = tracker.character || null;
  // A verified GGG list for the running game is authoritative: never mix in
  // Client.txt/profile fallback or the other realm's saved entries. Fallback
  // entries are only added when GGG has no usable list for this game.
  const gggForGame = storedRoster.filter((entry) => entry.source === 'ggg' && entry.game === game);
  const detected = [];
  if (!gggForGame.length) {
    // Fallback shows the character being played now, not the whole Client.txt
    // history (old/deleted characters from past sessions).
    const currentLog = log.identity && log.identity.name
      ? [log.identity]
      : (log.characters || []).slice(0, 1);
    detected.push(...currentLog.map((entry) => ({ ...entry, game })));
    if (active && active.name) {
      detected.push({
        name: active.name,
        level: active.level,
        className: active.className,
        source: 'client',
        game
      });
    }
    if (storedProfile.poeCharacter) {
      detected.push({
        name: storedProfile.poeCharacter,
        level: storedProfile.level,
        className: null,
        source: 'client',
        game
      });
    }
  }
  const roster = mergeCharacterRoster(storedRoster, detected);
  if (JSON.stringify(roster) !== JSON.stringify(storedRoster)) {
    try {
      settingsStore.update({ services: { characters: roster } });
    } catch {
      /* roster persistence is best effort */
    }
  }
  const gggAuto = gggForGame.find((entry) => entry.latest) || gggForGame[0] || null;
  const auto = gggAuto
    ? { character: gggAuto.name, className: gggAuto.className || null, level: gggAuto.level }
    : pickIdentity({ logIdentity: log.identity, active, stored: storedProfile });
  const requested = String(services.activeCharacter || '').trim();
  const activeEntry = requested
    ? roster.find(
        (entry) =>
          sameCharacterName(entry.name, requested) && (!entry.game || entry.game === game)
      ) || null
    : null;
  const resolved = activeEntry
    ? { character: activeEntry.name, className: activeEntry.className, level: activeEntry.level }
    : auto;
  return { game, auto, roster, active: activeEntry ? activeEntry.name : '', activeEntry, resolved };
}

/**
 * Save a manually entered character + level (first-time linking or an explicit
 * manual override) and make it the active Services identity. The bridge then
 * reads it through the normal profile resolver, so no extra server path is
 * needed.
 */
function rememberManualCharacter({ name, level, className } = {}) {
  const cleanName = String(name ?? '').trim();
  const numericLevel = cleanLevel(level);
  if (!CHARACTER_RE.test(cleanName)) {
    const message = 'Enter the character name as shown in game (2–32 letters, numbers, spaces, or _ \' . -).';
    return { ok: false, error: { code: 'character_invalid', field: 'poeCharacter', message }, message };
  }
  if (numericLevel == null) {
    const message = 'Enter a character level from 1 to 100.';
    return { ok: false, error: { code: 'level_invalid', field: 'level', message }, message };
  }
  const services = settingsStore.get().services || {};
  const existing = (Array.isArray(services.characters) ? services.characters : []).find((item) =>
    sameCharacterName(item.name, cleanName)
  );
  // Selecting an existing GGG/client roster character keeps its metadata and
  // source; a brand-new manually typed character is tagged manual.
  const game = settingsStore.get().gameProfile === 'poe2' ? 'poe2' : 'poe1';
  const entry = existing
    ? normalizeCharacterEntry({
        ...existing,
        name: cleanName,
        level: numericLevel,
        className: className || existing.className,
        source: existing.source || 'manual'
      })
    : manualCharacterEntry({ name: cleanName, level: numericLevel, className, game });
  if (!entry) {
    const message = 'Enter a valid character name and level (1–100).';
    return { ok: false, error: { code: 'character_invalid', field: 'poeCharacter', message }, message };
  }
  const characters = mergeManualCharacter(services.characters || [], entry);
  settingsStore.update({ services: { characters, activeCharacter: entry.name } });
  return { ok: true, entry };
}

/**
 * Pick a saved character (or Auto) as the Services identity. Changing the
 * selection forces a profile refresh, which syncs the linked account/presence
 * through the normal bridge path, and returns the fresh status.
 */
async function selectServicesCharacter(payload = {}) {
  const requested = String(payload && payload.name != null ? payload.name : '').trim();
  let target = '';
  if (requested && requested.toLowerCase() !== 'auto') {
    const roster = characterRosterStatus().roster.filter((item) => item.source === 'ggg');
    const entry = roster.find((item) => sameCharacterName(item.name, requested));
    if (!entry) {
      const message = 'That character is not in your current GGG list. Refresh characters and try again.';
      return { ok: false, error: { code: 'character_unknown', message }, message };
    }
    target = entry.name;
  }
  settingsStore.update({ services: { activeCharacter: target } });
  try {
    if (servicesBridge && typeof servicesBridge.handleProfileChange === 'function') {
      await servicesBridge.handleProfileChange();
    }
  } catch {
    /* best effort: status below still reflects the local selection */
  }
  await broadcastAuthStatus(settingsStore.get().gameProfile === 'poe2' ? 'poe2' : 'poe1');
  const status = await servicesBridgeCall('getStatus');
  return { ok: true, status };
}

/**
 * Load the GGG account's characters for the Services dropdown. Uses the trade
 * login session (PoE1 profile + character-window; PoE2 pathofexile2.com account
 * API). Characters are saved into the roster; when the user has not chosen or
 * linked a character yet, the newest GGG character becomes the active pick.
 */
async function loadServicesCharacters(options = {}) {
  if (SMOKE) {
    // SMOKE uses a deterministic in-process GGG list (no network, no real
    // settings scan) so the GGG-only identity/post pickers are exercised.
    const game = settingsStore.get().gameProfile === 'poe2' ? 'poe2' : 'poe1';
    // Both realms so the Services identity follows whichever game profile is
    // active at this point in the smoke run (search switches PoE2 -> back).
    const roster = ['poe1', 'poe2'].map((realm) => ({
      name: 'SmokeChar',
      level: 42,
      className: 'Warden',
      source: 'ggg',
      game: realm,
      league: 'Smoke League',
      latest: true
    }));
    return {
      ok: true,
      skipped: false,
      characters: {
        game,
        auto: { character: 'SmokeChar', className: 'Warden', level: 42 },
        active: 'SmokeChar',
        roster,
        resolved: { character: 'SmokeChar', className: 'Warden', level: 42 }
      },
      login: {
        poe1: { loggedIn: true, loginRequired: false },
        poe2: { loggedIn: true, loginRequired: false }
      },
      account: 'SmokeAccount',
      errors: []
    };
  }
  if (loginVerificationPending()) {
    // A login window is open but its profile/session identity has not been
    // verified yet. Do not let a manual Account/Services refresh turn green
    // from a cookie or site token before step 6 completes.
    return {
      ok: true,
      characters: characterRosterStatus(),
      login: {
        poe1: { loggedIn: false, loginRequired: true, error: null },
        poe2: { loggedIn: false, loginRequired: true, error: null }
      },
      account: '',
      errors: []
    };
  }
  liveSearch.clearValidatedCache();
  let result;
  try {
    result = await fetchGggAccountCharacters({
      games: ['poe1', 'poe2'],
      refresh: Boolean(options && options.refresh)
    });
  } catch (error) {
    return {
      ok: false,
      characters: characterRosterStatus(),
      login: null,
      account: '',
      errors: [{ game: 'all', error: String(error?.message || error || 'fetch-failed') }],
      message: 'Could not load GGG characters.'
    };
  }
  const game = settingsStore.get().gameProfile === 'poe2' ? 'poe2' : 'poe1';
  const fetched = Array.isArray(result.characters) ? result.characters : [];
  // Only alive characters in the running league of each logged-in game. The
  // newest/latest GGG character defines the current league; old Standard
  // characters and deleted rows never reach the pickers.
  const eligible = [];
  for (const gameId of ['poe1', 'poe2']) {
    if (!result.login?.[gameId]?.loggedIn) continue;
    eligible.push(...selectCurrentLeagueCharacters(fetched.filter((entry) => entry.game === gameId)));
  }
  const gggEntries = eligible.map((entry) => ({
    name: entry.name,
    level: entry.level,
    className: entry.className,
    source: 'ggg',
    game: entry.game,
    league: entry.league
  }));
  const services = settingsStore.get().services || {};
  const storedRoster = Array.isArray(services.characters) ? services.characters : [];
  // GGG is the only character source. Every refresh replaces the saved roster
  // with the fresh alive/current-league list; old manual, Client.txt and
  // previous-account entries are intentionally dropped.
  const merged = mergeCharacterRoster([], gggEntries);
  if (JSON.stringify(merged) !== JSON.stringify(storedRoster)) {
    settingsStore.update({ services: { characters: merged } });
  }
  // Default to the newest character for the running game only; a PoE 1
  // character must never become the default while PoE 2 is selected.
  const gameFetched = eligible.filter((entry) => entry.game === game);
  const latest = gameFetched.find((entry) => entry.latest) || gameFetched[0] || null;
  const activeRequested = String(settingsStore.get().services?.activeCharacter || '').trim();
  const activeValid =
    activeRequested &&
    merged.some(
      (entry) =>
        sameCharacterName(entry.name, activeRequested) && entry.game === game
    );
  let activeChanged = false;
  if (latest && !activeValid) {
    settingsStore.update({ services: { activeCharacter: latest.name } });
    activeChanged = true;
  }
  if (activeChanged) {
    try {
      if (servicesBridge && typeof servicesBridge.handleProfileChange === 'function') {
        await servicesBridge.handleProfileChange();
      }
    } catch {
      /* best effort: status below still reflects the active selection */
    }
  }
  await broadcastAuthStatus(game);
  const status = await servicesBridgeCall('getStatus');
  return {
    ok: true,
    characters: characterRosterStatus(),
    login: result.login || null,
    account: result.account || '',
    errors: result.errors || [],
    status
  };
}

/**
 * Local presence profile: the user's saved character selection first, then the
 * latest Client.txt level-up line, then the campaign tracker's active
 * character, then the saved profile.
 */
async function resolveServicesPresenceProfile() {
  const settings = settingsStore.get();
  const game = settings.gameProfile === 'poe2' ? 'poe2' : 'poe1';
  const { resolved } = characterRosterStatus();
  const league = await resolveServicesPresenceLeague(game, settings);
  return {
    game,
    league,
    character: resolved.character,
    className: resolved.className,
    level: resolved.level
  };
}

/**
 * Services posting metadata: boss/trial option lists plus icon catalogs from
 * the cached trade static data. Icons resolve through nyxih-icon:// so the
 * standalone Services window can show real currency/bulk item art without
 * reaching the network from the renderer. Catalog data is cached per session;
 * the log status, league lists and working base URL are always live.
 */
async function buildServicesMeta() {
  const log = servicesLogStatusSnapshot();
  const baseUrl = servicesBridge?.baseUrl?.() || servicesBaseUrlPreview();
  const leagues = await resolveServicesLeagues();
  if (servicesMetaCache) return { ...servicesMetaCache, log, leagues, baseUrl };
  const cacheDir = path.join(app.getPath('userData'), 'cache');
  const meta = {
    bosses: BOSS_GROUPS,
    trials: TRIAL_GROUPS,
    currencies: { poe2: [], poe1: [] },
    bulkItems: { poe2: [], poe1: [] }
  };
  // SMOKE must not fetch GGG static data: catalogs stay text-only (renderer has
  // built-in currency labels and a custom bulk-item fallback).
  for (const game of SMOKE ? [] : ['poe2', 'poe1']) {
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
  return { ...meta, log, leagues, baseUrl };
}

/* ---------- incoming request popup (standalone, works with Services closed) ---------- */

const INCOMING_POPUP_MARGIN = 18;

/**
 * The live bridge owns incoming request state; these helpers only move it
 * between the main-owned popup and the Services window. There is no demo or
 * fabricated request: null means "no active incoming request".
 */
function incomingStateForServices() {
  return servicesBridge ? servicesBridge.getIncomingState() : incomingRequestState || null;
}

/** Minimal data rendered by the standalone bottom-centre popup window, or null. */
function incomingPopupData() {
  return servicesBridge ? servicesBridge.getPopupState() : null;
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

async function showIncomingPopupWindow(popupData) {
  if (!popupData || typeof popupData !== 'object') return false;
  if (!incomingRequestWindow || incomingRequestWindow.isDestroyed()) {
    incomingRequestWindow = createIncomingRequestWindow({ preloadPath: PRELOAD });
    incomingRequestWindow.on('closed', () => {
      incomingRequestWindow = null;
    });
  }
  repositionIncomingRequestWindow();
  const sendData = () => {
    if (!incomingRequestWindow || incomingRequestWindow.isDestroyed()) return;
    incomingRequestWindow.webContents.send('nyxih:incoming-request:data', popupData);
  };
  if (incomingRequestWindow.webContents.isLoading()) {
    incomingRequestWindow.webContents.once('did-finish-load', sendData);
  } else {
    sendData();
  }
  await showNativeGameWindow(incomingRequestWindow);
  return true;
}

/** Track the async popup show so an IPC open call can await the window. */
function onShowIncomingPopup(popupData) {
  incomingPopupShowPromise = showIncomingPopupWindow(popupData).catch(() => false);
  return incomingPopupShowPromise;
}

/**
 * Open the standalone popup only for a live pending/seen request. The old
 * `{reset:true}` payload is accepted for compatibility but never fabricates a
 * request; when nothing is live this returns `{ok:false, reason:'none'}`.
 */
async function openIncomingRequestWindow() {
  if (!servicesBridge) return { ok: false, reason: 'none', opened: false };
  const result = await servicesBridge.openIncomingRequest();
  if (!result || !result.ok) {
    hideIncomingRequestWindow();
    return { ok: false, reason: 'none', opened: false };
  }
  await incomingPopupShowPromise.catch(() => false);
  return { ok: true, opened: true };
}

/** Live incoming state callback from the bridge (whisper match, poll, action). */
function applyLiveIncomingState(state) {
  incomingRequestState = state || null;
  sendIncomingStateToServices();
  if (incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible()) {
    const popup = incomingPopupData();
    if (popup) {
      try {
        incomingRequestWindow.webContents.send('nyxih:incoming-request:data', popup);
      } catch {
        /* window is closing */
      }
    } else if (!state || ['declined', 'cancelled', 'completed', 'expired'].includes(state.status)) {
      // Accepted/invited keeps the popup open for a retry only until the action
      // handler decides; terminal states always close it.
      hideIncomingRequestWindow();
    }
  }
}

async function handleIncomingRequestAction(payload = {}) {
  const action = String(payload.action || '');
  if (!servicesBridge) {
    return { ok: false, action, error: { code: 'unavailable', message: 'Services is not ready.' } };
  }
  if (action !== 'invite' && action !== 'decline' && action !== 'close') {
    hideIncomingRequestWindow();
    return {
      ok: false,
      action,
      error: { code: 'invalid_action', message: 'Unknown incoming request action.' }
    };
  }
  const result = await servicesBridge.handleIncomingAction(action);
  if (action === 'close' || result.ok) hideIncomingRequestWindow();
  if (action !== 'close' && servicesWindow && !servicesWindow.isDestroyed()) {
    const state = result.state || incomingStateForServices();
    try {
      servicesWindow.webContents.send('nyxih:services:incoming-action', {
        action,
        state: state || null,
        ...(result.notice ? { notice: result.notice } : {}),
        ...(result.message ? { message: result.message } : {}),
        ...(result.gameAction ? { gameAction: result.gameAction } : {}),
        ...(result.error ? { error: result.error } : {})
      });
    } catch {
      /* window is closing; the live state is kept in main for the next open */
    }
  }
  return result;
}

/**
 * Legacy request-desk sync channel. The server is the source of truth for
 * request state, so the bridge only re-publishes the live state here; it never
 * applies local-only status changes.
 */
function syncIncomingFromServices(patch = {}) {
  if (!servicesBridge || !patch || typeof patch !== 'object') return;
  const current = incomingStateForServices();
  if (!current || (patch.id && patch.id !== current.id)) return;
  sendIncomingStateToServices();
  if (incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible()) {
    const popup = incomingPopupData();
    if (popup) {
      try {
        incomingRequestWindow.webContents.send('nyxih:incoming-request:data', popup);
      } catch {
        /* window is closing */
      }
    }
  }
}

/* ---------- Services runtime (live bridge + deterministic SMOKE transport) ---------- */

function servicesUnavailableStatus() {
  const settings = settingsStore.get();
  const game = settings.gameProfile === 'poe2' ? 'poe2' : 'poe1';
  const stored = settings.services?.profile || {};
  const baseUrl = servicesBaseUrlPreview();
  return {
    ok: true,
    linked: false,
    online: false,
    backend: { ok: false, baseUrl, version: null, error: null },
    baseUrl,
    user: null,
    presence: null,
    profile: {
      game,
      league: null,
      character: stored.poeCharacter || stored.displayName || null,
      className: null,
      level: stored.level == null ? null : stored.level
    },
    log: servicesLogStatusSnapshot(),
    lastError: null
  };
}

/** Call one bridge method from IPC; never throws across the boundary. */
function servicesBridgeCall(method, ...args) {
  if (!servicesBridge || typeof servicesBridge[method] !== 'function') {
    return Promise.resolve({
      ok: false,
      error: { code: 'unavailable', message: 'Services is not ready. Try again in a moment.' },
      message: 'Services is not ready. Try again in a moment.'
    });
  }
  try {
    return Promise.resolve(servicesBridge[method](...args));
  } catch (error) {
    const message = error && error.message ? error.message : 'Services request failed.';
    return Promise.resolve({ ok: false, error: { code: 'error', message }, message });
  }
}

/** Broadcast the full servicesStatus() payload to every Nyxih window. */
function broadcastServicesStatus(status) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win || win.isDestroyed()) continue;
    try {
      win.webContents.send('nyxih:services:status', status);
    } catch {
      /* window is closing */
    }
  }
}

function sendServicesEvent(channel, payload) {
  if (!servicesWindow || servicesWindow.isDestroyed()) return;
  try {
    servicesWindow.webContents.send(channel, payload);
  } catch {
    /* window is closing */
  }
}

/** Fire-and-forget bridge work from callbacks without unhandled rejections. */
function runServicesTask(task) {
  if (task && typeof task.catch === 'function') task.catch(() => {});
  return task;
}

async function resolvePoeAccountForLink() {
  try {
    const game = settingsStore.get().gameProfile === 'poe2' ? 'poe2' : 'poe1';
    if (game === 'poe1') {
      const profile = await searchService.loginProfile();
      if (profile && profile.loggedIn && profile.account) return String(profile.account);
    }
    // The site session exposes the signed-in account name for both games.
    // Only the name leaves this function; cookies never leave Electron session.
    const site = await gggSession.readGggSiteSession(game, { refresh: false });
    if (site && site.profileName) return String(site.profileName).trim().slice(0, 40);
    const status = await fetchGggAccountCharacters({ games: [game], refresh: false });
    return status?.account ? String(status.account).trim().slice(0, 40) : '';
  } catch {
    return '';
  }
}

/**
 * Build one Services runtime. Everything is injectable so tests/SMOKE can swap
 * the transport, token, profile, game state and game sender without touching
 * Electron or the network.
 *
 * In SMOKE the defaults are the in-process fake transport + recorded game
 * sender + memory-only token store + no-op settings writes, so a smoke run can
 * never hit the real API, type into the game, or touch the real Services token.
 */
function createServicesRuntime(overrides = {}) {
  const smoke = overrides.smoke !== undefined ? Boolean(overrides.smoke) : SMOKE;
  let transport = overrides.transport || null;
  let smokeGame = overrides.game || null;
  if (smoke && !overrides.fetchImpl && !overrides.api) {
    if (!transport) transport = createSmokeTransport();
    if (!smokeGame) smokeGame = createSmokeGameAdapter();
  }
  if (smoke) servicesSmoke = { transport: transport || null, game: smokeGame || null };

  const env = overrides.env || (smoke ? {} : process.env);
  const userDataDir = overrides.userDataDir || app.getPath('userData');
  const tokenStore =
    overrides.tokenStore ||
    createServicesTokenStore({
      safeStorage: smoke ? null : safeStorage,
      userDataDir: smoke ? '' : userDataDir,
      env,
      memoryOnly: smoke
    });
  if (overrides.token) tokenStore.setMemoryToken(overrides.token);
  else if (smoke && transport && !overrides.tokenStore && !overrides.noSmokeToken) {
    tokenStore.setMemoryToken(transport.token);
  }

  const settingsForBridge =
    overrides.settings ||
    (smoke
      ? {
          get: () => {
            const current = settingsStore.get();
            return {
              ...current,
              services: { baseUrl: '', profile: {} }
            };
          },
          update: () => ({})
        }
      : settingsStore);

  const getProfile =
    overrides.getProfile ||
    (transport
      ? () => transport.profile
      : () => resolveServicesPresenceProfile());
  const getGameState =
    overrides.getGameState || (() => ({ running: gameRunning, focused: gameFocused }));
  const getLogStatus = overrides.getLogStatus || (() => servicesLogStatusSnapshot());
  const getCharacters = overrides.getCharacters || (transport ? null : () => characterRosterStatus());

  const game =
    smokeGame ||
    overrides.game ||
    (smoke
      ? {
          focus: async () => ({ ok: true }),
          send: async () => ({ ok: false, reason: 'no-input' }),
          copy: () => false
        }
      : {
          focus: async () => {
            try {
              await focusGame(settingsStore.get().gameProfile === 'poe1' ? 'poe1' : 'poe2');
              return { ok: true };
            } catch {
              return { ok: false };
            }
          },
          send: async (text) => sendChatCommand(text),
          copy: (text) => {
            try {
              clipboard.writeText(String(text || ''));
              return true;
            } catch {
              return false;
            }
          }
        });

  const bridge = createLiveBridge({
    settings: settingsForBridge,
    tokenStore,
    env,
    ...(transport ? { fetchImpl: transport.fetchImpl } : {}),
    ...(overrides.fetchImpl ? { fetchImpl: overrides.fetchImpl } : {}),
    ...(overrides.primaryBaseUrl ? { primaryBaseUrl: overrides.primaryBaseUrl } : {}),
    ...(overrides.fallbackBaseUrl ? { fallbackBaseUrl: overrides.fallbackBaseUrl } : {}),
    ...(overrides.heartbeatMs !== undefined ? { heartbeatMs: overrides.heartbeatMs } : {}),
    ...(overrides.incomingPollMs !== undefined ? { incomingPollMs: overrides.incomingPollMs } : {}),
    ...(overrides.focusDelayMs !== undefined
      ? { focusDelayMs: overrides.focusDelayMs }
      : smoke
        ? { focusDelayMs: 0 }
        : {}),
    ...(overrides.requestTimeoutMs !== undefined ? { requestTimeoutMs: overrides.requestTimeoutMs } : {}),
    ...(overrides.healthTimeoutMs !== undefined ? { healthTimeoutMs: overrides.healthTimeoutMs } : {}),
    ...(overrides.identityTimeoutMs !== undefined ? { identityTimeoutMs: overrides.identityTimeoutMs } : {}),
    ...(overrides.shutdownTimeoutMs !== undefined ? { shutdownTimeoutMs: overrides.shutdownTimeoutMs } : {}),
    getProfile,
    getCharacters,
    getGameState,
    getLogStatus,
    getPoeAccount: overrides.getPoeAccount || (smoke ? null : resolvePoeAccountForLink),
    game,
    onStatus: overrides.onStatus || ((status) => broadcastServicesStatus(status)),
    onIncoming: overrides.onIncoming || ((state) => applyLiveIncomingState(state)),
    onShowPopup: overrides.onShowPopup || ((popup) => onShowIncomingPopup(popup)),
    onBuyerReply:
      overrides.onBuyerReply ||
      ((info) => sendServicesEvent('nyxih:services:request-update', info)),
    onListingsChanged:
      overrides.onListingsChanged ||
      ((info) => sendServicesEvent('nyxih:services:listings-changed', info)),
    log: overrides.log || ((entry) => writeHotkeyDebug({ event: 'services', ...entry }))
  });
  return { bridge, transport, game, tokenStore };
}

/** Stop the current runtime without a final network heartbeat (SMOKE/tests). */
function stopServicesRuntime() {
  if (servicesBridge) {
    try {
      servicesBridge.stop();
    } catch {
      /* best effort */
    }
    servicesBridge = null;
  }
  incomingRequestState = null;
  hideIncomingRequestWindow();
}

/**
 * Build and start a fresh runtime, replacing the current one. SMOKE/tests call
 * this to reset the deterministic transport/game sender or inject overrides.
 */
async function installServicesRuntime(overrides = {}) {
  stopServicesRuntime();
  const runtime = createServicesRuntime(overrides);
  servicesBridge = runtime.bridge;
  servicesBridge.start();
  return runtime;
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

function warAtlasApi() {
  if (!warAtlasClient) {
    if (SMOKE) {
      const { createWarAtlasSmokeApi } = require('./war-atlas-smoke');
      warAtlasClient = createWarAtlasSmokeApi();
    } else {
      warAtlasClient = createWarAtlasClient({
        getSettings: () => settingsStore.get(),
        env: process.env
      });
    }
  }
  return warAtlasClient;
}

async function openWarAtlasWindow() {
  if (!warAtlasWindow || warAtlasWindow.isDestroyed()) {
    warAtlasWindow = createWarAtlasWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ warAtlasWindow: bounds })
    });
    warAtlasWindow.on('closed', () => {
      warAtlasWindow = null;
    });
  }
  await showNativeGameWindow(warAtlasWindow);
  // Opening is explicit user intent; the window fetches on open, manual
  // Refresh, and its visible 5-minute live refresh. It has no background alerts.
  sendWhenReady(warAtlasWindow, 'nyxih:war-atlas:open');
  overlay.armActivationClick();
}

function closeWarAtlasWindow() {
  if (!warAtlasWindow || warAtlasWindow.isDestroyed()) return;
  warAtlasWindow.hide();
  overlay.releaseHostFocus();
  if (gameRunning) {
    void returnFocusToGame();
  }
  syncLensVisibility();
}

async function openBuildsWindow() {
  if (!buildsWindow || buildsWindow.isDestroyed()) {
    buildsWindow = createBuildsWindow({
      preloadPath: PRELOAD,
      settings: settingsStore.get(),
      onBoundsChange: (bounds) => settingsStore.update({ buildsWindow: bounds })
    });
    buildsWindow.on('closed', () => {
      buildsWindow = null;
    });
  }
  await showNativeGameWindow(buildsWindow);
  sendWhenReady(buildsWindow, 'nyxih:builds:open');
  overlay.armActivationClick();
}

function closeBuildsWindow() {
  if (!buildsWindow || buildsWindow.isDestroyed()) return;
  // Builds owns large canvas/page caches and is only needed while visible.
  // Destroy it on close (instead of hiding it) so its renderer and GPU
  // resources are actually released; reopening creates a fresh window.
  buildsWindow.destroy();
  overlay.releaseHostFocus();
  if (gameRunning) {
    void returnFocusToGame();
  }
  syncLensVisibility();
}

function atlasStateNow() {
  const state = atlasStore.read(app.getPath('userData'));
  return { ok: true, ...state, patch: atlasStore.tree.patch };
}
function broadcastAtlasState(state = atlasStateNow()) {
  for (const win of [atlasWindow, atlasViewerWindow]) {
    if (win && !win.isDestroyed()) win.webContents.send('nyxih:atlas:changed', state);
  }
}
async function openAtlasWindow() {
  if (!atlasWindow || atlasWindow.isDestroyed()) {
    atlasWindow = createAtlasWindow({ preloadPath: PRELOAD, settings: settingsStore.get(), onBoundsChange: (bounds) => settingsStore.update({ atlasWindow: bounds }) });
    watchRenderer(atlasWindow, 'atlas');
    atlasWindow.on('closed', () => { atlasWindow = null; });
  }
  await showNativeGameWindow(atlasWindow);
  sendWhenReady(atlasWindow, 'nyxih:atlas:open');
  overlay.armActivationClick();
}
function closeAtlasWindow() {
  if (!atlasWindow || atlasWindow.isDestroyed()) return;
  atlasWindow.hide(); overlay.releaseHostFocus(); if (gameRunning) void returnFocusToGame(); syncLensVisibility();
}
async function openAtlasViewerWindow() {
  if (!atlasViewerWindow || atlasViewerWindow.isDestroyed()) {
    atlasViewerWindow = createAtlasWindow({ preloadPath: PRELOAD, settings: settingsStore.get(), viewer: true, onBoundsChange: (bounds) => settingsStore.update({ atlasViewerWindow: bounds }) });
    watchRenderer(atlasViewerWindow, 'atlas-viewer');
    atlasViewerWindow.on('closed', () => { atlasViewerWindow = null; });
  }
  await showNativeGameWindow(atlasViewerWindow);
  overlay.armActivationClick();
}
function closeAtlasViewerWindow() {
  if (!atlasViewerWindow || atlasViewerWindow.isDestroyed()) return;
  atlasViewerWindow.hide(); overlay.releaseHostFocus(); if (gameRunning) void returnFocusToGame(); syncLensVisibility();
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

async function openRegexBuilderWindow(payload = null) {
  const isNew = !regexBuilderWindow || regexBuilderWindow.isDestroyed();
  if (isNew) {
    regexBuilderInitial = payload || null;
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
  if (!isNew && payload) sendWhenReady(regexBuilderWindow, 'nyxih:regex-builder:load', payload);
}

function takeRegexBuilderInitial() {
  const payload = regexBuilderInitial;
  regexBuilderInitial = null;
  return payload;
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
    if (lines.length > 1000) fs.writeFileSync(file, `${lines.slice(-1000).join('\n')}\n`, 'utf8');
  } catch {
    /* diagnostics must never break the app */
  }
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
  openBuilds: () => {
    writeHotkeyDebug({ event: 'fired', action: 'openBuilds' });
    if (buildsWindow && !buildsWindow.isDestroyed() && buildsWindow.isVisible()) closeBuildsWindow();
    else openBuildsWindow().catch((error) => writeHotkeyDebug({ event: 'fired-error', error: error.message }));
  },
  openAtlas: () => { openAtlasWindow().catch((error) => writeHotkeyDebug({ event: 'fired-error', action: 'openAtlas', error: error.message })); },
  atlasViewer: () => {
    if (atlasViewerWindow && !atlasViewerWindow.isDestroyed() && atlasViewerWindow.isVisible()) closeAtlasViewerWindow();
    else openAtlasViewerWindow().catch((error) => writeHotkeyDebug({ event: 'fired-error', action: 'atlasViewer', error: error.message }));
  },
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

const HOTKEY_LABELS = {
  toggleClickThrough: 'Toggle click-through',
  toggleVisibility: 'Open / hide Companion',
  refresh: 'Refresh log',
  priceCheck: 'Price check item',
  compareItems: 'Compare two items',
  screenCheck: 'Screen check (select area)',
  regexSearch: 'Regex palette',
  tradeSearch: 'Trade search',
  openBuilds: 'Open / hide Builds',
  toggleGuide: 'Toggle Helper / area guide',
  timerInstant: 'Start instant timer (default category)',
  timerOpen: 'Open in-progress timers (paused too)'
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

function hotkeyActionLabel(action) {
  return HOTKEY_LABELS[action] || action;
}

function hotkeyTargetLabel(settings, target) {
  if (target.kind === 'builtin') return hotkeyActionLabel(target.action);
  const entry = (settings.customHotkeys || []).find((item) => item.id === target.id);
  return entry?.name || 'Custom hotkey';
}

function findHotkeyConflicts(settings, target, accelerator) {
  const conflicts = [];
  for (const [action, value] of Object.entries(settings.hotkeys || {})) {
    if (!value || value !== accelerator) continue;
    if (target.kind === 'builtin' && action === target.action) continue;
    conflicts.push({ kind: 'builtin', action, label: hotkeyActionLabel(action) });
  }
  for (const entry of settings.customHotkeys || []) {
    if (!entry?.accelerator || entry.accelerator !== accelerator) continue;
    if (target.kind === 'custom' && entry.id === target.id) continue;
    conflicts.push({ kind: 'custom', id: entry.id, label: entry.name || 'Custom hotkey' });
  }
  return conflicts;
}

function applyHotkeyAssignment(target, accelerator) {
  const settings = settingsStore.get();
  const conflicts = findHotkeyConflicts(settings, target, accelerator);
  const hotkeys = { ...(settings.hotkeys || {}) };
  const customHotkeys = (settings.customHotkeys || []).map((entry) => ({ ...entry }));
  for (const conflict of conflicts) {
    if (conflict.kind === 'builtin') {
      hotkeys[conflict.action] = '';
    } else {
      const entry = customHotkeys.find((item) => item.id === conflict.id);
      if (entry) entry.accelerator = '';
    }
  }
  if (target.kind === 'builtin') {
    hotkeys[target.action] = accelerator;
  } else {
    const entry = customHotkeys.find((item) => item.id === target.id);
    if (!entry) throw new Error('Custom hotkey not found.');
    entry.accelerator = accelerator;
  }
  settingsStore.update({ hotkeys, customHotkeys });
  return conflicts.map((conflict) => conflict.label);
}

async function confirmHotkeyReassign(target, accelerator) {
  const settings = settingsStore.get();
  const conflicts = findHotkeyConflicts(settings, target, accelerator);
  if (!conflicts.length) {
    try {
      const reassigned = applyHotkeyAssignment(target, accelerator);
      emitHotkeyCapture({ ok: true, accelerator, target, reassigned });
    } catch (error) {
      emitHotkeyCapture({ ok: false, message: error.message, target });
    }
    return;
  }
  const names = conflicts.map((conflict) => conflict.label).join(', ');
  const targetLabel = hotkeyTargetLabel(settings, target);
  const options = {
    type: 'warning',
    buttons: ['Reassign', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: 'Hotkey already in use',
    message: `${accelerator} is already used by ${names}.`,
    detail: `Reassign it to ${targetLabel}? ${targetLabel} takes the shortcut; ${names} will be left without a hotkey.`
  };
  let response = 1;
  try {
    const result =
      companionWindow && !companionWindow.isDestroyed()
        ? await dialog.showMessageBox(companionWindow, options)
        : await dialog.showMessageBox(options);
    response = result.response;
  } catch {
    response = 1;
  }
  if (response !== 0) {
    emitHotkeyCapture({ ok: false, canceled: true, target });
    return;
  }
  try {
    const reassigned = applyHotkeyAssignment(target, accelerator);
    emitHotkeyCapture({ ok: true, accelerator, target, reassigned });
  } catch (error) {
    emitHotkeyCapture({ ok: false, message: error.message, target });
  }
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
  const modifierPressed = event.ctrlKey || event.altKey || event.shiftKey || event.metaKey;
  // F1-F24 and the navigation cluster are safe as global shortcuts on their
  // own. Letters, numbers and space still need a modifier so typing into the
  // game cannot trigger actions.
  const standaloneKey = /^(?:F\d+|Home|End|PageUp|PageDown|Insert|Delete|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(accelerator);
  if (!modifierPressed && !standaloneKey) {
    emitHotkeyCapture({
      ok: false,
      message: 'Use a modifier key, or F1–F24, Home, End, PageUp, PageDown, Insert, Delete, or arrow keys on their own.',
      target: hotkeyCaptureTarget
    });
    return;
  }

  const settings = settingsStore.get();
  const target = hotkeyCaptureTarget;
  const conflicts = findHotkeyConflicts(settings, target, accelerator);
  if (conflicts.length) {
    endHotkeyCapture();
    void confirmHotkeyReassign(target, accelerator);
    return;
  }

  try {
    const reassigned = applyHotkeyAssignment(target, accelerator);
    // Keep capture active through the settings update so registerHotkeys() does
    // not fire on the old combination; endHotkeyCapture re-registers the new one.
    endHotkeyCapture({ ok: true, accelerator, target, reassigned });
  } catch (error) {
    endHotkeyCapture({ ok: false, message: error.message, target });
  }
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
  // Send one final inGame:false heartbeat before the app goes away; bounded and
  // best effort so a dead network never delays quitting.
  try {
    runServicesTask(servicesBridge?.shutdown?.());
  } catch {
    /* best effort */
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
          ? name.startsWith('poe1-flask-')
            ? path.join(app.getAppPath(), 'data', 'poe1', 'flask-icons', name)
            : path.join(app.getAppPath(), 'data', 'poe2', 'base-icons', name)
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
  const startupUpdate = showStartupSplashIfNeeded();
  if (startupUpdate?.version) startupUpdateVersion = startupUpdate.version;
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
  void discoverClientLogInBackground('startup');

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
      insideWindow(warAtlasWindow, 2) ||
      insideWindow(buildsWindow, 2) ||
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
      if (hideOnBlur !== false) closePrice({ refocusGame: false });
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
    // Native windows do not use the global mouse path unless a drag is active.
    // Skip the coordinate conversion and overlay hit-test work for the 99% of
    // mouse moves that are just the cursor crossing the desktop/game.
    if (!surfaceDrag && !lensDrag && !overlayHostEnabled) return;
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
    tradeSearchMeta: async (payload = {}) => {
      const current = settingsStore.get();
      const game =
        payload?.game === 'poe1' || payload?.game === 'poe2'
          ? payload.game
          : current.gameProfile || 'poe2';
      const meta = await searchService.loadMeta(game);
      return {
        ...meta,
        game,
        league:
          current.trade?.leagues?.[game] ||
          (current.trade?.game === game ? current.trade?.league : '') ||
          'Standard'
      };
    },
    tradeSearchLeagues: async (payload = {}) =>
      searchService.leagues(
        payload?.game === 'poe1' || payload?.game === 'poe2'
          ? payload.game
          : settingsStore.get().gameProfile || 'poe2'
      ),
  tradeSearchTravel: async ({ token }) => {
    try {
      if (!(await hasLegacyPoeSession())) {
        return { ok: false, login: true, message: 'Log in to pathofexile.com first.' };
        }
        const result = await searchService.travel({
          game: settingsStore.get().gameProfile || 'poe2',
          token
        });
        return result;
    } catch (error) {
      return { ok: false, status: error.status || 0, message: error.message };
    }
  },
    tradeSearchLogin: async (payload = {}) => {
      const game = payload?.game || settingsStore.get().gameProfile || 'poe2';
      // Always start from a completely clean GGG state: no old cookies, cached
      // pages, saved characters or active selection can leak into the new login.
      liveSearch.clearValidatedCache();
      await logoutTradeAccount('');
      openTradeLogin(game);
      return { ok: true };
    },
    tradeSearchLogout: async (payload = {}) => {
      liveSearch.clearValidatedCache();
      await logoutTradeAccount('');
      await broadcastAuthStatus(settingsStore.get().gameProfile || 'poe2');
      return { ok: true };
    },
    tradeSearchLoginStatus: async (payload = {}) => {
      const game = payload?.game || settingsStore.get().gameProfile || 'poe2';
      if (SMOKE) {
        const smokeGame = game === 'poe2' ? 'poe2' : 'poe1';
        return {
          game: smokeGame,
          loggedIn: true,
          loginRequired: false,
          error: null,
          account: 'SmokeAccount',
          league: 'Smoke League',
          character: 'SmokeChar',
          active: '',
          characters: [
            {
              name: 'SmokeChar',
              level: 42,
              className: 'Warden',
              source: 'ggg',
              game: smokeGame,
              league: 'Smoke League',
              latest: true
            }
          ]
        };
      }
      const validated = await liveSearch.validatedLoginStatus(game === 'poe2' ? 'poe2' : 'poe1');
      return withActiveCharacter(
        loginVerificationPending()
          ? { ...validated, loggedIn: false, loginRequired: true, account: '', character: '', league: '', characters: [] }
          : validated
      );
    },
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
    openGggAccount: () => openGggAccountView(),
    closeServices: () => closeServicesWindow(),
    openWarAtlas: () => openWarAtlasWindow(),
    closeWarAtlas: () => closeWarAtlasWindow(),
  openBuilds: () => openBuildsWindow(),
  openAtlas: () => openAtlasWindow(),
  closeAtlas: () => closeAtlasWindow(),
  atlasViewerOpen: () => openAtlasViewerWindow(),
  closeAtlasViewer: () => closeAtlasViewerWindow(),
  atlasTree: (game) => atlasStore.treeFor(game),
  atlasMasters: (game) => atlasStore.mastersFor(game),
  atlasLeagues: async () => {
    const settings = settingsStore.get();
    return {
      ok: true,
      selected: {
        poe1: savedTradeLeague(settings, 'poe1'),
        poe2: savedTradeLeague(settings, 'poe2')
      },
      lists: await resolveServicesLeagues()
    };
  },
  atlasState: () => atlasStateNow(),
  atlasEnsurePlan: (game) => { const state = atlasStore.ensure(app.getPath('userData'), game); broadcastAtlasState({ ok: true, ...state }); return { ok: true, ...state }; },
  atlasSavePlan: (payload) => { const result = atlasStore.save(app.getPath('userData'), payload); if (result.ok) broadcastAtlasState({ ...result.state, ok: true }); return { ok: true, plan: result.plan }; },
  atlasGuideNoteSave: (payload = {}) => {
    const userData = app.getPath('userData');
    const state = atlasStore.read(userData);
    const id = String(payload.id || '').slice(0, 90);
    const existing = state.plans.find((plan) => plan.id === id);
    if (!existing) return { ok: false, reason: 'missing' };
    const guide = String(payload.note ?? '').replace(/\u0000/g, '').slice(0, 20000);
    const result = atlasStore.save(userData, { ...existing, setup: { ...(existing.setup || {}), guide } });
    if (result.ok) broadcastAtlasState({ ...result.state, ok: true });
    return result.ok
      ? { ok: true, note: result.plan.setup?.guide || '', plan: result.plan }
      : { ok: false, reason: result.reason || 'Could not save the guide note.' };
  },
  atlasDeletePlan: (id) => { const result = atlasStore.remove(app.getPath('userData'), String(id || '')); if (result.ok) broadcastAtlasState({ ok: true, ...result }); return result; },
  atlasSetActive: (id) => { const next = atlasStore.setActive(app.getPath('userData'), String(id || '')); broadcastAtlasState({ ok: true, ...next }); return { ok: true }; },
  atlasShareCreate: async (payload) => {
    if (SMOKE) {
      smokeTradeShareSequence += 1;
      const id = `ts_${smokeTradeShareSequence.toString(16).padStart(24, '0')}`;
      const editToken = (`${smokeTradeShareSequence.toString(16)}` + 'e'.repeat(64)).slice(0, 64);
      const updatedAt = new Date().toISOString();
      const url = `https://services.nyxih.com/s/${id}`;
      smokeTradeShares.set(id, { payload: JSON.parse(JSON.stringify(payload)), editToken, updatedAt, url });
      return { ok: true, id, url, editToken, updatedAt };
    }
    try { return await tradeShares.createShare(payload, { baseUrlValue: servicesBaseUrlPreview() }); } catch (error) { return { ok: false, error: { code: error?.code || 'share_failed', message: error?.message || 'Could not create the Atlas share link.' } }; }
  },
  atlasShareFetch: async (link) => {
    if (SMOKE) return { ok: false, error: { message: 'Atlas share fetch is unavailable in smoke.' } };
    try { return await tradeShares.fetchShare(link); } catch (error) { return { ok: false, error: { code: error?.code || 'share_fetch_failed', message: error?.message || 'Could not download that Atlas strategy.' } }; }
  },
  atlasShareUpdate: async (payload) => {
    if (SMOKE) {
      const match = /ts_[a-f0-9]{24}/.exec(String(payload?.link || ''));
      const id = match?.[0] || '';
      const stored = smokeTradeShares.get(id);
      if (!stored) return { ok: false, error: { code: 'not_found', message: 'Shared plan was not found.' } };
      if (String(payload?.editToken || '') !== stored.editToken) {
        return { ok: false, error: { code: 'forbidden', message: 'Only the creator can update this shared plan.' } };
      }
      stored.payload = JSON.parse(JSON.stringify(payload.payload));
      stored.updatedAt = new Date().toISOString();
      const publicItem = smokeAtlasPublicPlans.get(id);
      if (publicItem && stored.payload?.plan) {
        publicItem.plan = JSON.parse(JSON.stringify(stored.payload.plan));
        publicItem.updatedAt = stored.updatedAt;
        publicItem.league = String(stored.payload.plan.league || '');
      }
      return { ok: true, id, url: stored.url, updatedAt: stored.updatedAt };
    }
    try { return await tradeShares.updateShare(payload); } catch (error) { return { ok: false, error: { code: error?.code || 'share_update_failed', message: error?.message || 'Could not update the shared Atlas strategy.' } }; }
  },
  atlasPublicPlans: async (query) => {
    if (SMOKE) return smokeAtlasPublicApi('list', query);
    const res = await servicesBridgeCall('publicPlans', query || {});
    return res.ok ? { ok: true, ...(res.data || {}) } : res;
  },
  atlasPublicPlanVote: async (id, value) => {
    if (SMOKE) return smokeAtlasPublicApi('vote', id, value);
    const res = await servicesBridgeCall('votePublicPlan', id, value);
    return res.ok ? { ok: true, ...(res.data || {}) } : res;
  },
  atlasPublicPlanPublish: async (payload) => {
    const input = payload && typeof payload === 'object' ? payload : {};
    const id = tradeShares.shareIdFromLink(String(input.link || ''));
    if (!id) return { ok: false, error: { code: 'invalid_link', message: 'The share link is not valid.' } };
    if (SMOKE) return smokeAtlasPublicApi('publish', id, { useGggAccountName: input.useGggAccountName === true });
    const res = await servicesBridgeCall('publishPublicPlan', id, input.editToken || '', {
      useGggAccountName: input.useGggAccountName === true
    });
    return res.ok ? { ok: true, ...(res.data || {}) } : res;
  },
  atlasPublicPlanUnpublish: async (payload) => {
    const input = payload && typeof payload === 'object' ? payload : {};
    const id = tradeShares.shareIdFromLink(String(input.link || ''));
    if (!id) return { ok: false, error: { code: 'invalid_link', message: 'The share link is not valid.' } };
    if (SMOKE) return smokeAtlasPublicApi('unpublish', id);
    const res = await servicesBridgeCall('unpublishPublicPlan', id, input.editToken || '');
    return res.ok ? { ok: true, ...(res.data || {}) } : res;
  },
  atlasPublicPlanReport: async (payload) => {
    const input = payload && typeof payload === 'object' ? payload : {};
    const targetId = String(input.targetId || '');
    if (!/^ts_[a-f0-9]{24}$/.test(targetId)) return { ok: false, error: { code: 'invalid_target', message: 'That public plan is not valid.' } };
    if (SMOKE) return smokeAtlasPublicApi('report', { targetId, reason: String(input.reason || ''), note: String(input.note || '').slice(0, 500) });
    const res = await servicesBridgeCall('report', {
      targetType: 'public_plan',
      targetId,
      reason: String(input.reason || ''),
      note: String(input.note || '').slice(0, 500)
    });
    return res.ok ? { ok: true } : res;
  },
    closeBuilds: () => closeBuildsWindow(),
    warAtlasLeagues: () => warAtlasApi().leagues(),
    warAtlasView: (payload = {}) => warAtlasApi().view(payload.variant, payload),
    warAtlasSnapshot: (payload = {}) => warAtlasApi().snapshot(payload.variant, payload),
    warAtlasHistory: (payload = {}) => warAtlasApi().history(payload.variant, payload),
    warAtlasEvents: (payload = {}) => warAtlasApi().events(payload.variant, payload),
    servicesMeta: () => buildServicesMeta(),
    servicesStatus: () => (servicesBridge ? servicesBridgeCall('getStatus') : Promise.resolve(servicesUnavailableStatus())),
    servicesLink: (payload) => {
      const input = payload && typeof payload === 'object' ? payload : {};
      if (input.manual) {
        const saved = rememberManualCharacter({
          name: input.poeCharacter,
          level: input.level,
          className: input.className
        });
        if (!saved.ok) return Promise.resolve(saved);
      }
      return servicesBridgeCall('link', input);
    },
    servicesUpdateProfile: (payload) => {
      const input = payload && typeof payload === 'object' ? payload : {};
      if (input.manual) {
        const saved = rememberManualCharacter({
          name: input.poeCharacter,
          level: input.level,
          className: input.className
        });
        if (!saved.ok) return Promise.resolve(saved);
      }
      return servicesBridgeCall('updateProfile', input);
    },
    servicesSelectCharacter: (payload) => selectServicesCharacter(payload || {}),
    servicesCharacters: (payload) => loadServicesCharacters(payload || {}),
    chooseClientLogPath: () => chooseClientLogPath(),
    servicesUnlink: (payload) => servicesBridgeCall('unlink', payload || {}),
    servicesSetPresence: (payload) => servicesBridgeCall('setPresence', payload || {}),
    servicesRefreshProfile: () => {
      // Refresh from Client.txt always forces a fresh scan of the log's latest
      // level-up line, not just the bridge's short profile cache.
      resolveClientLogIdentity({ force: true });
      return servicesBridgeCall('refreshProfile');
    },
    servicesBoard: (query) => servicesBridgeCall('board', query || {}),
    servicesMyListings: () => servicesBridgeCall('myListings'),
    servicesCreateListing: (payload) => servicesBridgeCall('createListing', payload || {}),
    servicesUpdateListing: (id, payload) => servicesBridgeCall('updateListing', id, payload || {}),
    servicesDeleteListing: (id) => servicesBridgeCall('deleteListing', id),
    servicesBumpListing: (id) => servicesBridgeCall('bumpListing', id),
    servicesRepostListing: (id) => servicesBridgeCall('repostListing', id),
    servicesPauseListing: (id, paused) => servicesBridgeCall('pauseListing', id, paused),
    servicesSetListingSpots: (id, spots) => servicesBridgeCall('setListingSpots', id, spots),
    servicesRequests: () => servicesBridgeCall('requests'),
    servicesPrepareRequest: (listingId) => servicesBridgeCall('prepareRequest', listingId),
    servicesSendRequest: (id) => servicesBridgeCall('sendRequest', id),
    servicesRequestAction: (payload) => servicesBridgeCall('requestAction', payload || {}),
    servicesReviews: (sellerId) => servicesBridgeCall('reviews', sellerId),
    servicesReport: (payload) => servicesBridgeCall('report', payload || {}),
    servicesAckWarning: (id) => servicesBridgeCall('ackWarning', String(id || '')),
    openIncomingRequest: (payload = {}) => openIncomingRequestWindow(payload || {}),
    incomingRequestAction: (payload = {}) => handleIncomingRequestAction(payload || {}),
    incomingRequestState: () => incomingPopupData(),
    servicesIncomingState: () => incomingStateForServices(),
    servicesIncomingSync: (state = {}) => syncIncomingFromServices(state || {}),
    openMarketFavorites: () => openMarketFavorites(),
    closeMarket: () => closeMarketWindow(),
    closeMarketFavorites: () => closeMarketFavorites(),
    openRegexBuilder: (payload = null) => openRegexBuilderWindow(payload),
    regexBuilderInitial: () => takeRegexBuilderInitial(),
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
      raiseTradeAboveNyxihPanels();
      return { ok: true };
    },
  tradeSearchSaved: () => searchService.listSaved(app.getPath('userData')),
  tradeSearchSave: (payload) => searchService.saveSearch(app.getPath('userData'), payload),
  tradeSearchDelete: (id) => searchService.deleteSearch(app.getPath('userData'), id),
  tradeSearchUpdate: (payload) => searchService.updateSearch(app.getPath('userData'), payload),
  tradeSearchArrange: (payload) => searchService.arrangeSaved(app.getPath('userData'), payload),
  tradeSearchImportShared: (payload) => searchService.importSharedSearches(app.getPath('userData'), payload),
  tradeSearchShareCreate: async (payload) => {
    if (SMOKE) {
      smokeTradeShareSequence += 1;
      const id = `ts_${smokeTradeShareSequence.toString(16).padStart(24, '0')}`;
      const editToken = (`${smokeTradeShareSequence.toString(16)}` + 'e'.repeat(64)).slice(0, 64);
      const updatedAt = new Date().toISOString();
      const stored = JSON.parse(JSON.stringify(payload));
      const url = `https://services.nyxih.com/s/${id}`;
      smokeTradeShares.set(id, { payload: stored, editToken, updatedAt, url });
      return { ok: true, id, url, editToken, updatedAt };
    }
    try {
      return await tradeShares.createShare(payload, { baseUrlValue: servicesBaseUrlPreview() });
    } catch (error) {
      return { ok: false, error: { code: error?.code || 'share_failed', message: error?.message || 'Could not create the share link.' } };
    }
  },
  tradeSearchShareFetch: async (link) => {
    if (SMOKE) {
      const match = /ts_[a-f0-9]{24}/.exec(String(link || ''));
      const stored = match ? smokeTradeShares.get(match[0]) : null;
      if (!stored) return { ok: false, error: { code: 'not_found', message: 'Shared folder was not found.' } };
      return { ok: true, id: match[0], payload: JSON.parse(JSON.stringify(stored.payload)), updatedAt: stored.updatedAt };
    }
    try {
      return await tradeShares.fetchShare(link);
    } catch (error) {
      return { ok: false, error: { code: error?.code || 'share_fetch_failed', message: error?.message || 'Could not download that shared folder.' } };
    }
  },
  tradeSearchShareUpdate: async (payload = {}) => {
    if (SMOKE) {
      const match = /ts_[a-f0-9]{24}/.exec(String(payload.link || ''));
      const id = match?.[0] || '';
      const stored = smokeTradeShares.get(id);
      if (!stored) return { ok: false, error: { code: 'not_found', message: 'Shared folder was not found.' } };
      if (String(payload.editToken || '') !== stored.editToken) {
        return { ok: false, error: { code: 'forbidden', message: 'Only the creator can update this shared folder.' } };
      }
      stored.payload = JSON.parse(JSON.stringify(payload.payload));
      stored.updatedAt = new Date().toISOString();
      return { ok: true, id, url: stored.url, updatedAt: stored.updatedAt };
    }
    try {
      return await tradeShares.updateShare(payload);
    } catch (error) {
      return { ok: false, error: { code: error?.code || 'share_update_failed', message: error?.message || 'Could not update the shared link.' } };
    }
  },
  tradeSearchNoteOpen: (id) => {
    const item = searchService.listSaved(app.getPath('userData')).find((entry) => entry.id === String(id || ''));
    if (!item) return { ok: false, reason: 'missing' };
    openNoteWindow({
      mode: 'search',
      searchId: item.id,
      name: item.name,
      body: item.note || '',
      focus: true
    });
    return { ok: true };
  },
  tradeSearchContainerNoteOpen: (payload = {}) => {
    const kind = payload.kind === 'folder' ? 'folder' : payload.kind === 'category' ? 'category' : '';
    const id = String(payload.id || '').trim();
    if (!kind || !id) return { ok: false, reason: 'id' };
    openNoteWindow({
      mode: kind === 'folder' ? 'search-folder' : 'search-category',
      searchId: id,
      name: String(payload.name || '').trim().slice(0, 100) || id,
      body: String(payload.note || '').trim().slice(0, 1000),
      focus: true
    });
    return { ok: true };
  },
  tradeSearchNoteSave: async (payload = {}) => {
    const id = String(payload.id || '');
    if (!id) return { ok: false, reason: 'id' };
    if (payload.kind === 'folder' || payload.kind === 'category') {
      if (!searchWindow || searchWindow.isDestroyed()) return { ok: false, reason: 'missing' };
      try {
        const saved = await searchWindow.webContents.executeJavaScript(
          `window.nyxihApplyContainerNote && window.nyxihApplyContainerNote(${JSON.stringify(payload.kind)}, ${JSON.stringify(id)}, ${JSON.stringify(String(payload.note ?? '').slice(0, 1000))})`
        );
        return saved || { ok: false, reason: 'missing' };
      } catch {
        return { ok: false, reason: 'missing' };
      }
    }
    const result = await searchService.updateSearch(app.getPath('userData'), { id, note: payload.note });
    if (result?.ok && searchWindow && !searchWindow.isDestroyed()) {
      searchWindow.webContents.send('nyxih:trade-search:note-saved', {
        id: result.item.id,
        note: result.item.note
      });
    }
    return result;
  },
  tradeSearchSetCategory: (payload) => searchService.setCategory(app.getPath('userData'), payload),
    tradeSearchClose: () => closeSearchWindow(),
    rapidBuyOpen: (payload = {}) => openRapidBuyWindow(payload),
    rapidBuyState: () => rapidBuyRendererPayload(),
    rapidBuyRefresh: () => refreshRapidBuyWindow(),
    rapidBuyClose: () => {
      closeRapidBuyWindow();
      return { ok: true };
    },
    rapidBuyOpenTrade: () => openTradeFromRapidBuy(),
    rapidBuyFocusGame: async () => {
      await returnFocusToGame();
      return { ok: true };
    },
    rapidBuyHighlight: (payload = {}) =>
      pasteRegexText(payload.regex, String(payload.name || 'rapid-buy')),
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
      if (object && patch.ui && Object.prototype.hasOwnProperty.call(patch.ui, 'showLens')) {
        syncLensVisibility();
      }
      campaignService?.restartIfNeeded();
      servicesLogBridge?.restartIfNeeded();
      // A game-profile / league change can change the presence profile.
      runServicesTask(servicesBridge?.handleProfileChange?.());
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
      // Character / level changes are immediate presence events.
      runServicesTask(servicesBridge?.handleProfileChange?.());
    }
  });
  campaignService.start();
  // Services presence + party sync: Client.txt is passive input only. It feeds
  // the live bridge (AFK/return, whisper matching, accepted-buyer party sync)
  // and the Services window log status. Nothing here sends game input.
  servicesLogBridge = createServicesLogBridge({
    enabled: !SMOKE,
    getPath: () => settingsStore.get().clientLogPath || '',
    onEvent: (event) => {
      sendWhenReady(servicesWindow, 'nyxih:services:log-event', event);
      runServicesTask(servicesBridge?.handleLogEvent?.(event));
    },
    onStatus: (status) => {
      sendWhenReady(servicesWindow, 'nyxih:services:log-event', { type: 'status', status });
      runServicesTask(servicesBridge?.handleLogStatus?.(status));
    }
  });
  // Services live bridge. Unlinked startup makes no network calls; SMOKE uses
  // the deterministic in-process transport and a recorded game sender (no real
  // token, no real userData write, no game input).
  const servicesRuntime = createServicesRuntime({});
  servicesBridge = servicesRuntime.bridge;
  servicesBridge.start();
  servicesLogBridge.start();
  ensureLensPlacementMigration();
  ensureIconWindow();
  startHiddenWindowReaper();
  // Start the metadata/league warm-up soon after the first paint so a price
  // check or Trade Search opened shortly after launch does not wait for it.
  schedulePriceWarmup(600);
  if (gameRunning && iconWindow && iconWindow.isVisible()) resolveLensGuideOverlap();

  if (!SMOKE) {
    stopGameWatch = startGameWatch((status) => {
      const wasRunning = gameRunning;
      gameRunning = status.running;
      gameFocused = status.focused;
      captureFrontActive = Boolean(status.capture);
      // The ready toast is once per launch, but a fresh game run is a fresh
      // "Nyxih is ready" moment too (for example when the game restarts while
      // Nyxih stays in the tray). Focus flaps alone never re-arm it.
      if (wasRunning && !gameRunning) readyToastShown = false;
      if ((!gameFocused || !gameRunning) && readyToastWindow) closeReadyToast();
      runServicesTask(
        servicesBridge?.handleGameStateChange?.({
          running: gameRunning,
          focused: gameFocused
        })
      );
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
      maybeShowReadyToast();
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

  startCursorPoll();
  startNativeOwnershipWatch();
  registerHotkeys();
  closeStartupSplash();
  appReadyForToast = true;
  maybeShowReadyToast();

  if (SMOKE) {
    companionWindow.webContents.once('did-finish-load', () => runSmoke());
  }
}

/* ---------------- smoke harness ---------------- */

async function runSmoke() {
  const shots = [];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const captureGuideTips = async (name, expandLabel = '') => {
    const state = await companionWindow.webContents.executeJavaScript(`((label) => {
      const card = document.querySelector('#view-mini .guide-tips-card');
      if (!card) return { ok: false, text: '' };
      const groups = [...card.querySelectorAll('details.guide-tip-group')];
      const target = label
        ? groups.find((group) => group.querySelector('summary')?.textContent.trim() === label)
        : null;
      if (target) {
        target.open = true;
        target.scrollIntoView({ block: 'start' });
      } else {
        card.scrollIntoView({ block: 'start' });
      }
      return { ok: true, text: card.innerText, fullText: card.textContent };
    })(${JSON.stringify(expandLabel)})`);
    await wait(400);
    if (state.ok) await capture(companionWindow, name);
    return state;
  };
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
  let guideTipsPoe2Ok = false;
  let guideTipsPoe1Ok = false;
  let guideTipsDetails = null;
  let companionLayoutOk = false;
  let guideToggleWorks = false;
  let guideHotkeyOk = false;
  let timerHotkeyOk = false;
  let timerOpenHotkeyOk = false;
  let hotkeyRegistrationOk = false;
  let hotkeyNavKeyOk = false;
  let hotkeyReassignOk = false;
  let hotkeysViewOk = false;
  let customHotkeysUiOk = false;
  let customHotkeysRestoredOk = false;
  let hotkeyExternalConflicts = [];
  let helperPageOk = false;
  let stopwatchPageOk = false;
  let tasksShown = false;
  let taskToggleWorks = false;
  let guideLensOverlapResolved = false;
let regexShown = false;
let regexNarrowOk = false;
  let manualClickWorks = false;
  let manualInputFocusOk = false;
  let quickSearchOk = false;
  let themeWiringOk = false;
  let compareThemeOk = false;
  let themeVariantsOk = true;
  let themeRoleOk = false;
  let appearanceUiOk = false;
  let themeUiClickOk = false;
  let priceLocked = false;
  let noteLensOk = false;
  let brandLogosOk = false;
  let dividerOk = false;
  let compareRuleOk = false;
  let searchSortOk = false;
  let searchSavedFoldersOk = false;
  let searchSavedNoteWindowOk = false;
  let searchSavedFoldersShareOk = false;
let searchCardOk = false;
let searchTemplatedCardOk = false;
let searchCardLightOk = false;
  let searchGemCardOk = false;
  let searchHoverOk = false;
  let searchOtherHintOk = false;
    let searchProfileSwitchOk = false;
    let searchBuildsGameImportOk = false;
  let searchFeedbackOk = false;
  let accountViewOk = false;
let warAtlasOk = false;
    let buildsSmokeOk = false;
    let atlasStrategiesUiOk = false;
    let atlasPlansRestoredOk = false;
    let atlasDeleteOk = false;
    let atlasPoe1Ok = false;
    let atlasChoiceIconOk = false;
    let buildsTreeReopenOk = false;
    let buildsTreeReleaseOk = false;
    let buildsHotkeyOpened = false;
    let buildsHotkeyHidden = false;
let rapidBuySmokeOk = false;
  let servicesLogoOk = false;
  let servicesUnlinkedOk = false;
  let servicesLinkOk = false;
  let servicesBoardOk = false;
  let servicesRequestModalOk = false;
  let servicesSendRequestOk = false;
  let servicesSendFallbackOk = false;
  let servicesIncomingOk = false;
  let servicesInviteOk = false;
  let servicesDeclineOk = false;
  let servicesActionsOk = false;
  let servicesReviewOk = false;
  let servicesReviewSubmitOk = false;
  let servicesReportOk = false;
  let servicesPostOk = false;
  let servicesPostPublishOk = false;
  let servicesMenuOk = false;
  let servicesMenuOpenOk = false;
  let servicesAutoOk = false;
  let servicesSpotSyncOk = false;
  let servicesPriceTypingOk = false;
  let servicesPoe1BossesOk = false;
  let servicesMyListingsOk = false;
  let servicesEditSpotsOk = false;
  let servicesOfflineOk = false;
  let servicesIsolationOk = false;
  let servicesNoDemoOk = true;
  let priceFirstClickOk = false;
  let priceToggleDeferredOk = false;
  let priceBulkOk = false;
  let priceBulkPoe2Ok = false;
  let priceInfoOk = false;
  let priceEnhancementOk = false;
let priceTabletOk = false;
let priceCorruptedOk = false;
let priceTrapOk = false;
  let priceAgnarRunesOk = false;
  let priceUniqueChooserOk = false;
  let lensHitTestOk = false;
  let lensStaleFocusClickOk = false;
  let livePopupExpandOk = false;
  let livePopupScrollStableOk = false;
  let livePopupBackToTopOk = false;
  let livePopupControlsOk = false;
  let regexSplitOk = false;
  let regexClearOk = false;
  let regexEditOk = false;
  let regexRecipeOk = false;
  let communityLinksOk = false;
  let communityLinksDetails = {};
  let communityLinkFailures = [];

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

  // ---- community & support links (SLIM, 0.108.3) ----
  // Never launch a browser in smoke: stub main-process shell.openExternal and
  // record the exact URLs clicked through the real renderer -> preload -> IPC ->
  // https-only handler chain. Also asserts icon-only DOM, placements and that
  // minimal overlays/modals carry no community links.
  const COMMUNITY_DISCORD_URL = 'https://discord.gg/CnsBF6vJnN';
  const COMMUNITY_KOFI_URL = 'https://ko-fi.com/nyxih';
  const COMMUNITY_REPO_URL = 'https://github.com/Kyro-Sohlen/nyxih';
  const communityOpened = [];
  const electronShell = require('electron').shell;
  const originalShellOpenExternal = electronShell.openExternal;
  let shellExternalStubbed = false;
  try {
    electronShell.openExternal = (url) => {
      communityOpened.push(String(url));
      return Promise.resolve();
    };
    shellExternalStubbed = electronShell.openExternal !== originalShellOpenExternal;
  } catch {
    shellExternalStubbed = false;
  }
  const restoreShellOpenExternal = () => {
    if (!shellExternalStubbed) return;
    try {
      electronShell.openExternal = originalShellOpenExternal;
    } catch {
      /* best effort */
    }
    shellExternalStubbed = false;
  };
  const community = {
    topbar: false,
    topbarCompact: false,
    topbarClicks: false,
    topbarTamper: false,
    about: false,
    aboutClicks: false,
    menu: false,
    menuClicks: false,
    services: false,
    httpsOnly: false,
    noAutoOpen: false,
    minimal: true
  };
  const communityClick = async (label, win, selectors, expected) => {
    const start = communityOpened.length;
    for (const selector of selectors) {
      const clicked = await win.webContents.executeJavaScript(
        `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`
      );
      if (!clicked) {
        communityLinkFailures.push({ label, selector, reason: 'missing' });
        return false;
      }
      await wait(300);
    }
    const got = communityOpened.slice(start);
    if (got.join('|') !== expected.join('|')) {
      communityLinkFailures.push({ label, expected, got });
      return false;
    }
    return true;
  };
  const tamperCommunityLink = async (label, win, { selector, attribute, value, restoreTo }) => {
    const start = communityOpened.length;
    const original = await win.webContents.executeJavaScript(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const old = el.getAttribute(${JSON.stringify(attribute)}); el.setAttribute(${JSON.stringify(attribute)}, ${JSON.stringify(value)}); el.click(); el.setAttribute(${JSON.stringify(attribute)}, old); return old; })()`
    );
    await wait(340);
    const recorded = communityOpened.slice(start);
    if (original !== restoreTo || recorded.length !== 0) {
      communityLinkFailures.push({ label, original, expectedOriginal: restoreTo, recorded });
      return false;
    }
    return true;
  };
  const checkNoCommunityLinks = async (label, win, scope = '') => {
    const selectors = [
      `${scope}[data-open-url]`,
      `${scope}[data-action="open-url"]`,
      `${scope}a[href^="http"]`,
      `${scope}.about-community`,
      `${scope}.services-menu-help`
    ].join(',');
    try {
      const count = await win.webContents.executeJavaScript(
        `document.querySelectorAll(${JSON.stringify(selectors)}).length`
      );
      if (count !== 0) {
        community.minimal = false;
        communityLinkFailures.push({ label, reason: 'community controls found', count });
        return false;
      }
      return true;
    } catch {
      community.minimal = false;
      communityLinkFailures.push({ label, reason: 'query failed' });
      return false;
    }
  };

  try {
    await wait(1200);
    await capture(iconWindow, 'icon');

    // Rail community links (0.108.4): Discord + official Ko-fi cup live in the
    // rail footer; the topbar keeps only the 34px close button with a neutral
    // hover. Both social buttons are icon-only, exact title/aria/URLs, and never
    // open without a click.
    const readTopbarState = () =>
      companionWindow.webContents.executeJavaScript(`(() => {
        const topbar = document.querySelector('.topbar');
        const actions = document.querySelector('.topbar-actions');
        const meta = document.querySelector('.topbar-meta');
        const rail = document.querySelector('.rail');
        const railFoot = document.querySelector('.rail-foot');
        const close = actions ? actions.querySelector('#btn-close-companion') : null;
        const settingsButton = railFoot ? railFoot.querySelector('[data-view="settings"]') : null;
        const discord = railFoot ? railFoot.querySelector('#rail-discord') : null;
        const kofi = railFoot ? railFoot.querySelector('#rail-kofi') : null;
        const separator = railFoot ? railFoot.querySelector('.rail-sep') : null;
        const communityButtons = railFoot ? [...railFoot.querySelectorAll('[data-open-url]')] : [];
        const railChildren = railFoot ? [...railFoot.children] : [];
        const round = (value) => Math.round(value * 10) / 10;
        const rect = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: round(r.left), right: round(r.right), top: round(r.top), bottom: round(r.bottom), width: round(r.width), height: round(r.height), cx: round(r.left + r.width / 2), cy: round(r.top + r.height / 2) };
        };
        const desc = (button) => {
          const img = button.querySelector('img');
          const svg = button.querySelector('svg');
          return {
            id: button.id,
            tag: button.tagName,
            type: button.getAttribute('type') || '',
            url: button.getAttribute('data-open-url') || '',
            title: button.getAttribute('title') || '',
            aria: button.getAttribute('aria-label') || '',
            visibleText: (button.textContent || '').trim(),
            innerText: (button.innerText || '').trim(),
            hasImg: !!img,
            imgSrc: img ? img.getAttribute('src') || '' : '',
            imgAlt: img ? img.getAttribute('alt') : null,
            imgComplete: img ? Boolean(img.complete && img.naturalWidth > 0) : false,
            imgNatural: img ? { w: img.naturalWidth, h: img.naturalHeight } : null,
            imgPointerEvents: img ? getComputedStyle(img).pointerEvents : '',
            hasSvg: !!svg,
            iconCount: button.querySelectorAll('svg, img').length,
            rect: rect(button),
            iconRect: rect(svg || img),
            autofocus: button.hasAttribute('autofocus'),
            inAnchor: button.closest('a') !== null
          };
        };
        const closeGlyph = (() => {
          if (!close) return null;
          const textNode = [...close.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && String(node.textContent || '').trim());
          if (!textNode) return null;
          const range = document.createRange();
          range.selectNodeContents(textNode);
          const r = range.getBoundingClientRect();
          return { left: round(r.left), right: round(r.right), top: round(r.top), bottom: round(r.bottom), width: round(r.width), height: round(r.height), cx: round(r.left + r.width / 2), cy: round(r.top + r.height / 2) };
        })();
        const closeStyle = close ? getComputedStyle(close) : null;
        const mutedProbe = document.createElement('span');
        mutedProbe.style.color = 'var(--muted)';
        document.body.appendChild(mutedProbe);
        const themeMutedColor = getComputedStyle(mutedProbe).color;
        mutedProbe.remove();
        const hitAt = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const button = hit ? hit.closest('button, a') : null;
          return button ? (button.id || button.dataset.view || 'button') : (hit ? hit.tagName : null);
        };
        const overlap = (a, b) => Boolean(a && b && a.right > b.left + 0.5 && a.left < b.right - 0.5 && a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5);
        const gap = (a, b) => (a && b ? round(b.top - a.bottom) : null);
        const within = (r) => Boolean(r && r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5);
        const settingsRect = rect(settingsButton);
        const separatorRect = rect(separator);
        const discordRect = rect(discord);
        const kofiRect = rect(kofi);
        const closeRect = rect(close);
        const actionsRect = rect(actions);
        const metaRect = rect(meta);
        const railRect = rect(rail);
        const railFootRect = rect(railFoot);
        return {
          hasTopbar: !!topbar,
          hasActions: !!actions,
          hasRailFoot: !!railFoot,
          topbarButtons: actions ? actions.querySelectorAll('button').length : -1,
          topbarCommunityButtons: actions ? actions.querySelectorAll('[data-open-url]').length : -1,
          topbarGgg: Boolean(actions?.querySelector('#ggg-account-btn')),
          railFootOrder: railChildren.map((el) => el.id || (el === settingsButton ? 'settings' : el.classList.contains('rail-sep') ? 'rail-sep' : el.tagName.toLowerCase())),
          buttons: communityButtons.map(desc),
          anchors: railFoot ? railFoot.querySelectorAll('a[data-open-url]').length : -1,
          sprites: { discord: Boolean(document.getElementById('i-discord')), heart: Boolean(document.getElementById('i-heart')) },
          rects: { discord: discordRect, kofi: kofiRect, separator: separatorRect, settings: settingsRect, close: closeRect, actions: actionsRect, topbar: rect(topbar), meta: metaRect, rail: railRect, railFoot: railFootRect },
          close: close ? {
            id: close.id,
            title: close.getAttribute('title') || '',
            aria: close.getAttribute('aria-label') || '',
            inActions: close.parentElement === actions,
            display: closeStyle.display,
            placeItems: closeStyle.placeItems,
            color: closeStyle.color,
            background: closeStyle.backgroundColor,
            border: closeStyle.borderColor,
            glyph: closeGlyph
          } : null,
          themeMutedColor,
          gaps: {
            settingsToSeparator: gap(settingsRect, separatorRect),
            separatorToDiscord: gap(separatorRect, discordRect),
            discordToKofi: gap(discordRect, kofiRect)
          },
          overlaps: {
            settingsDiscord: overlap(settingsRect, discordRect),
            settingsKofi: overlap(settingsRect, kofiRect),
            discordKofi: overlap(discordRect, kofiRect)
          },
          centerHits: { settings: hitAt(settingsButton), discord: hitAt(discord), kofi: hitAt(kofi), close: hitAt(close) },
          topbarPaddingRight: topbar ? getComputedStyle(topbar).paddingRight : '',
          titleGap: metaRect && closeRect ? round(closeRect.left - metaRect.right) : null,
          metaOverlapActions: overlap(metaRect, actionsRect),
          closeInViewport: within(closeRect),
          railInViewport: within(railFootRect) && within(railRect),
          railButtonsInViewport: [settingsButton, discord, kofi].every((el) => within(rect(el))),
          viewport: { width: innerWidth, height: innerHeight }
        };
      })()`);
    const topbarContentOk = (state) => {
      const [discord, kofi] = state.buttons;
      return Boolean(
        state.hasTopbar &&
          state.hasActions &&
          state.hasRailFoot &&
        state.topbarButtons === 2 &&
          state.topbarGgg &&
          state.topbarCommunityButtons === 0 &&
          state.close &&
          state.close.id === 'btn-close-companion' &&
          state.close.title === 'Hide Nyxih' &&
          state.close.aria === 'Hide Nyxih' &&
          state.close.inActions &&
          state.railFootOrder.join('|') === 'settings|rail-sep|rail-discord|rail-kofi' &&
          state.buttons.length === 2 &&
          discord &&
          discord.id === 'rail-discord' &&
          discord.tag === 'BUTTON' &&
          discord.type === 'button' &&
          discord.url === COMMUNITY_DISCORD_URL &&
          discord.title === 'Join the Nyxih Discord' &&
          discord.aria === 'Join the Nyxih Discord' &&
          discord.visibleText === '' &&
          discord.innerText === '' &&
          discord.hasSvg &&
          discord.hasImg === false &&
          discord.iconCount === 1 &&
          discord.inAnchor === false &&
          discord.autofocus === false &&
          kofi &&
          kofi.id === 'rail-kofi' &&
          kofi.tag === 'BUTTON' &&
          kofi.type === 'button' &&
          kofi.url === COMMUNITY_KOFI_URL &&
          kofi.title === 'Tip Nyxih on Ko-fi' &&
          kofi.aria === 'Tip Nyxih on Ko-fi' &&
          kofi.visibleText === '' &&
          kofi.innerText === '' &&
          kofi.hasImg &&
          kofi.imgSrc === './assets/kofi-cup-white.png' &&
          kofi.imgAlt === '' &&
          kofi.imgComplete &&
          kofi.imgNatural.w === 287 &&
          kofi.imgNatural.h === 224 &&
          kofi.hasSvg === false &&
          kofi.iconCount === 1 &&
          kofi.inAnchor === false &&
          kofi.autofocus === false &&
          state.anchors === 0 &&
          state.sprites.discord === true &&
          state.sprites.heart === false
      );
    };
    const topbarLayoutOk = (state) => {
      const [discord, kofi] = state.buttons;
      const separator = state.rects.separator;
      const close = state.rects.close;
      const isSize = (r, expected) => Boolean(r && Math.abs(r.width - expected) <= 1 && Math.abs(r.height - expected) <= 1);
      const centered = (icon, button, tolerance = 2) =>
        Boolean(icon && button && Math.abs(icon.cx - button.cx) <= tolerance && Math.abs(icon.cy - button.cy) <= tolerance);
      const discordIcon = discord ? discord.iconRect : null;
      const kofiIcon = kofi ? kofi.iconRect : null;
      const kofiButton = kofi ? kofi.rect : null;
      return Boolean(
        state.close &&
          state.close.display === 'grid' &&
          state.close.placeItems === 'center' &&
          state.close.glyph &&
          close &&
          close.width >= 23.5 &&
          close.width <= 24.5 &&
          close.height >= 23.5 &&
          close.height <= 24.5 &&
          Math.abs(close.cx - state.close.glyph.cx) <= 1 &&
          Math.abs(close.cy - state.close.glyph.cy) <= 1 &&
          state.close.color === state.themeMutedColor &&
          state.close.background === 'rgba(0, 0, 0, 0)' &&
          state.close.border === 'rgba(0, 0, 0, 0)' &&
          state.topbarPaddingRight === '42px' &&
          state.titleGap !== null &&
          state.titleGap >= 4 &&
          state.metaOverlapActions === false &&
          state.closeInViewport &&
          state.railInViewport &&
          state.railButtonsInViewport &&
          isSize(discord ? discord.rect : null, 36) &&
          isSize(kofiButton, 36) &&
          isSize(state.rects.settings, 36) &&
          discordIcon &&
          Math.abs(discordIcon.width - 22) <= 1 &&
          Math.abs(discordIcon.height - 22) <= 1 &&
          centered(discordIcon, discord.rect) &&
          kofiIcon &&
          Math.abs(kofiIcon.height - 22) <= 1 &&
          kofiIcon.width >= 24 &&
          kofiIcon.width <= 32 &&
          centered(kofiIcon, kofiButton, 2.5) &&
          separator &&
          Math.abs(separator.width - 20) <= 1 &&
          Math.abs(separator.height - 1) <= 0.6 &&
          state.gaps.settingsToSeparator !== null &&
          state.gaps.settingsToSeparator >= 2 &&
          state.gaps.separatorToDiscord !== null &&
          state.gaps.separatorToDiscord >= 2 &&
          state.gaps.discordToKofi !== null &&
          state.gaps.discordToKofi >= 2 &&
          state.gaps.discordToKofi <= 10 &&
          state.overlaps.settingsDiscord === false &&
          state.overlaps.settingsKofi === false &&
          state.overlaps.discordKofi === false &&
          state.centerHits.settings === 'settings' &&
          state.centerHits.discord === 'rail-discord' &&
          state.centerHits.kofi === 'rail-kofi' &&
          state.centerHits.close === 'btn-close-companion'
      );
    };
    const topbar420 = await readTopbarState();
    const topbarOk = Boolean(topbarContentOk(topbar420) && topbarLayoutOk(topbar420));
    community.topbar = topbarContentOk(topbar420);
    const noAutoOpenAtStartup = communityOpened.length === 0;
    community.noAutoOpen = noAutoOpenAtStartup;
    if (topbarOk) await capture(companionWindow, 'companion-topbar');
    const companionBoundsBeforeTopbar = companionWindow.getBounds();
    let topbarCompactOk = false;
    let topbar360 = null;
    let topbarClicksOk = false;
    let topbarTamperOk = false;
    let blockedOk = false;
    let blockedIpc = null;
    if (topbarOk && shellExternalStubbed) {
      if (companionBoundsBeforeTopbar.width !== 360) {
        companionWindow.setBounds({ ...companionBoundsBeforeTopbar, width: 360 });
        await wait(450);
        topbar360 = await readTopbarState();
        await capture(companionWindow, 'companion-topbar-360');
        topbarCompactOk = Boolean(topbarContentOk(topbar360) && topbarLayoutOk(topbar360));
        companionWindow.setBounds(companionBoundsBeforeTopbar);
        await wait(400);
      } else {
        topbarCompactOk = true;
      }
      topbarClicksOk = await communityClick('rail', companionWindow, ['#rail-discord', '#rail-kofi'], [
        COMMUNITY_DISCORD_URL,
        COMMUNITY_KOFI_URL
      ]);
      topbarTamperOk = await tamperCommunityLink('rail tamper', companionWindow, {
        selector: '#rail-kofi',
        attribute: 'data-open-url',
        value: 'http://example.com/tampered',
        restoreTo: COMMUNITY_KOFI_URL
      });
      blockedIpc = await companionWindow.webContents.executeJavaScript(`(async () => ({
        http: await window.nyxih.openExternal('http://example.com/not-https'),
        javascript: await window.nyxih.openExternal('javascript:alert(1)'),
        file: await window.nyxih.openExternal('file:///C:/Windows/win.ini')
      }))()`);
      blockedOk = Boolean(
        blockedIpc.http?.ok === false &&
          blockedIpc.http?.reason === 'blocked' &&
          blockedIpc.javascript?.ok === false &&
          blockedIpc.javascript?.reason === 'blocked' &&
          blockedIpc.file?.ok === false &&
          blockedIpc.file?.reason === 'blocked' &&
          communityOpened.length === 2
      );
    }
    community.topbarCompact = topbarCompactOk;
    community.topbarClicks = topbarClicksOk;
    community.topbarTamper = topbarTamperOk;
    community.httpsOnly = blockedOk;
    if (!topbarOk || !topbarCompactOk || !topbarClicksOk || !topbarTamperOk || !blockedOk || !noAutoOpenAtStartup) {
      communityLinkFailures.push({
        label: 'rail/https',
        topbar420,
        topbar360,
        contentOk: topbarContentOk(topbar420),
        layoutOk: topbarLayoutOk(topbar420),
        topbarCompactOk,
        topbarClicksOk,
        topbarTamperOk,
        blockedIpc,
        opened: communityOpened.slice(),
        noAutoOpenAtStartup,
        shellExternalStubbed
      });
    }

    // One top-bar GGG button opens the Companion account view: character name
    // in the top bar, Refresh/Log out, the GGG-only character dropdown and the
    // separate Locate Client.txt control.
    let accountView = null;
    accountView = await companionWindow.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const gggButton = document.getElementById('ggg-account-btn');
      const topbarLabel = gggButton?.textContent.trim() || '';
      gggButton?.click();
      let view = null;
      for (let i = 0; i < 40; i += 1) {
        await wait(100);
        view = document.querySelector('.account-view');
        if (view && document.querySelector('#account-character')) break;
      }
      const select = document.querySelector('#account-character');
      return {
        topbarLabel,
        activePanel: !document.getElementById('view-account')?.hidden,
        view: !!view,
        heading: view?.querySelector('.account-intro h2')?.textContent.trim() || '',
        options: select ? [...select.options].map((option) => option.textContent.trim()) : [],
        buttons: [...(view?.querySelectorAll('button') || [])].map((button) => button.textContent.trim()),
        status: view?.querySelector('.account-status-line')?.textContent.trim() || '',
        log: view?.querySelector('.account-log-path')?.textContent.trim() || ''
      };
    })()`);
    accountViewOk = Boolean(
      accountView &&
        accountView.topbarLabel === 'GGG: SmokeChar' &&
        accountView.activePanel &&
        accountView.view &&
        accountView.options.some((label) => label.includes('SmokeChar')) &&
        accountView.buttons.includes('Refresh characters') &&
        accountView.buttons.includes('Log out') &&
        accountView.buttons.includes('Locate Client.txt…')
    );
    if (accountViewOk) await capture(companionWindow, 'companion-account');
    if (!accountViewOk) console.log('SMOKE_ACCOUNT_VIEW ' + JSON.stringify(accountView, null, 2));
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('.rail-btn[data-view=\"mini\"]')?.click(); true"
    );
    await wait(250);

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
    // Another running app can legitimately own a default accelerator (for example
    // Control+Shift+G or Alt+R). That is environmental, not a wiring failure:
    // record the conflict in hotkeyFailures, still exercise the actions directly
    // below, and only fail when an action has no accelerator or fails to register
    // for a reason other than "already in use".
    hotkeyExternalConflicts = [];
    hotkeyRegistrationOk = ['toggleGuide', 'timerInstant', 'timerOpen'].every((action) => {
      const accelerator = settingsStore.get().hotkeys?.[action];
      if (!accelerator) return false;
      if (globalShortcut.isRegistered(accelerator)) return true;
      const conflict = hotkeyFailures.find(
        (entry) =>
          entry.action === action &&
          entry.accelerator === accelerator &&
          /already in use/i.test(String(entry.error || ''))
      );
      if (conflict) {
        hotkeyExternalConflicts.push({ action, accelerator });
        return true;
      }
      return false;
    });
    if (hotkeyExternalConflicts.length) {
      console.warn('SMOKE_HOTKEY_EXTERNAL ' + JSON.stringify(hotkeyExternalConflicts));
    }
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
    if (timerPanelShown) {
      await capture(timerWindow, 'timer-instant');
      await checkNoCommunityLinks('timer', timerWindow);
    }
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

    // Builds hotkey: the same action map used by the global accelerator opens
    // the standalone viewer, and pressing it again hides it.
    runHotkeyAction('openBuilds');
    await wait(900);
    buildsHotkeyOpened = Boolean(
      buildsWindow && !buildsWindow.isDestroyed() && buildsWindow.isVisible()
    );
    if (buildsHotkeyOpened) {
      runHotkeyAction('openBuilds');
      await wait(450);
      buildsHotkeyHidden = Boolean(
        !buildsWindow || buildsWindow.isDestroyed() || !buildsWindow.isVisible()
      );
    }
    console.log('SMOKE_BUILDS_HOTKEY', { buildsHotkeyOpened, buildsHotkeyHidden });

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
    if (tasksShown) {
      await capture(tasksWindow, 'tasks');
      await checkNoCommunityLinks('helper/tasks', tasksWindow);
    }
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
    if (regexShown) {
      await capture(regexPaletteWindow, 'regex');
      await checkNoCommunityLinks('regex palette', regexPaletteWindow);
      const restorePalette = regexPaletteWindow.getBounds();
      regexPaletteWindow.setSize(140, 320);
      await wait(500);
      const narrowPalette = await regexPaletteWindow.webContents.executeJavaScript(`(() => {
        const body = document.querySelector('.palette-body');
        const cats = document.getElementById('regex-cats');
        const list = document.getElementById('regex-list');
        const close = document.getElementById('regex-close');
        const r = (el) => (el ? el.getBoundingClientRect() : null);
        const c = r(cats);
        const l = r(list);
        const x = r(close);
        return {
          direction: body ? getComputedStyle(body).flexDirection : '',
          cats: c ? { w: c.width, h: c.height, top: c.top } : null,
          list: l ? { w: l.width, h: l.height, top: l.top } : null,
          close: x ? { left: x.left, right: x.right } : null,
          overflowX: Math.max(
            document.documentElement.scrollWidth - window.innerWidth,
            body ? body.scrollWidth - body.clientWidth : 0
          ),
          width: window.innerWidth,
          height: window.innerHeight
        };
      })()`);
      regexNarrowOk = Boolean(
        narrowPalette.direction === 'column' &&
          narrowPalette.width === 140 &&
          narrowPalette.cats &&
          narrowPalette.cats.w > 100 &&
          narrowPalette.cats.h > 20 &&
          narrowPalette.list &&
          narrowPalette.list.w > 100 &&
          narrowPalette.list.h > 80 &&
          narrowPalette.list.top >= narrowPalette.cats.top + narrowPalette.cats.h - 1 &&
          narrowPalette.overflowX <= 1 &&
          narrowPalette.close &&
          narrowPalette.close.left >= 0 &&
          narrowPalette.close.right <= narrowPalette.width
      );
      if (regexNarrowOk) await capture(regexPaletteWindow, 'regex-narrow');
      if (!regexNarrowOk) console.log('SMOKE_REGEX_NARROW ' + JSON.stringify(narrowPalette, null, 2));
      regexPaletteWindow.setBounds(restorePalette);
      await wait(750);
    }
    if (regexShown && !regexNarrowOk) throw new Error('Regex palette did not stack into one column at 140px');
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
    const appearanceUi = await companionWindow.webContents.executeJavaScript(`(() => {
      const cards = [...document.querySelectorAll('#view-settings .theme-card')];
      const roles = [...document.querySelectorAll('#view-settings .theme-role')];
      return {
        cards: cards.length,
        lightCards: cards.filter((card) => ['samaritan', 'paper', 'porcelain', 'sage', 'frost'].includes(card.dataset.theme)).length,
        selected: document.querySelector('#view-settings .theme-card[aria-selected="true"]')?.dataset.theme || '',
        roles: roles.length,
        sliders: document.querySelectorAll('#view-settings [data-role-intensity]').length,
        swatches: document.querySelectorAll('#view-settings [data-role-color]').length,
        colorInputs: document.querySelectorAll('#view-settings input[type="color"]').length,
        customRow: Boolean(document.querySelector('#theme-custom-row')),
        appearanceOpen: Boolean(document.querySelector('#appearance-disclosure')?.open),
        appearanceSummary: document.querySelector('#appearance-disclosure > summary')?.textContent || '',
        customizerOpen: Boolean(document.querySelector('#theme-customizer')?.open),
        summary: document.querySelector('#view-settings [data-theme-customizer-summary]')?.textContent || '',
        heading: document.querySelector('#theme-current')?.textContent || ''
      };
    })()`);
    appearanceUiOk = Boolean(
      appearanceUi.cards === 16 &&
        appearanceUi.lightCards === 5 &&
        ((appearanceUi.selected === 'weathered' && appearanceUi.heading === 'Weathered Stone') ||
          (appearanceUi.selected === 'blue' && appearanceUi.heading === 'Nyxih Blue')) &&
        appearanceUi.roles === 4 &&
        appearanceUi.sliders === 4 &&
        appearanceUi.swatches === 64 &&
        appearanceUi.colorInputs === 0 &&
        appearanceUi.customRow === false &&
        appearanceUi.appearanceOpen === false &&
        appearanceUi.appearanceSummary.includes('Appearance') &&
        appearanceUi.appearanceSummary.includes('16 premade matte themes') &&
        appearanceUi.customizerOpen === false &&
        appearanceUi.summary.includes('Matte palette + intensity')
    );
    if (!appearanceUiOk) console.log('SMOKE_APPEARANCE ' + JSON.stringify(appearanceUi, null, 2));
    // Appearance starts as a single closed row; capture that, then open it.
    await companionWindow.webContents.executeJavaScript(
      "document.getElementById('appearance-card')?.scrollIntoView({ block: 'start' }); true"
    );
    await wait(250);
    await capture(companionWindow, 'settings-appearance-closed');
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('#appearance-disclosure > summary')?.click(); true"
    );
    await wait(320);
    const openedAppearance = await companionWindow.webContents.executeJavaScript(`(() => ({
      open: Boolean(document.querySelector('#appearance-disclosure')?.open),
      cards: document.querySelectorAll('#view-settings .theme-card').length,
      customizerOpen: Boolean(document.querySelector('#theme-customizer')?.open)
    }))()`);
    await companionWindow.webContents.executeJavaScript(
      "document.getElementById('appearance-card')?.scrollIntoView({ block: 'start' }); true"
    );
    await wait(250);
    await capture(companionWindow, 'settings-themes');
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('#view-settings .theme-card[data-theme=\"samaritan\"]')?.click(); true"
    );
    await wait(750);
    const afterThemePick = await companionWindow.webContents.executeJavaScript(`(() => ({
      theme: document.documentElement.dataset.theme,
      mode: document.documentElement.dataset.mode,
      appearanceOpen: Boolean(document.querySelector('#appearance-disclosure')?.open),
      customizerOpen: Boolean(document.querySelector('#theme-customizer')?.open),
      cardSelected: document.querySelector('#view-settings .theme-card[aria-selected="true"]')?.dataset.theme || ''
    }))()`);
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('#theme-customizer > summary')?.click(); true"
    );
    await wait(250);
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('#view-settings .theme-role[data-role=\"title\"] [data-role-color=\"title\"][data-color=\"#7d3a35\"]')?.click(); true"
    );
    await wait(650);
    const clickedRole = await companionWindow.webContents.executeJavaScript(`(() => ({
      theme: document.documentElement.dataset.theme,
      mode: document.documentElement.dataset.mode,
      title: getComputedStyle(document.body).getPropertyValue('--title').trim(),
      selectedTitleSwatch: Boolean(document.querySelector('#view-settings .theme-role[data-role="title"] [data-role-color="title"][data-color="#7d3a35"].is-selected')),
      resetDisabled: Boolean(document.querySelector('#view-settings #theme-roles-reset')?.disabled),
      appearanceOpen: Boolean(document.querySelector('#appearance-disclosure')?.open),
      customizerOpen: Boolean(document.querySelector('#theme-customizer')?.open),
      summary: document.querySelector('#view-settings [data-theme-customizer-summary]')?.textContent || '',
      cardSelected: document.querySelector('#view-settings .theme-card[aria-selected="true"]')?.dataset.theme || ''
    }))()`);
    await companionWindow.webContents.executeJavaScript(
      "document.getElementById('theme-customizer')?.scrollIntoView({ block: 'start' }); true"
    );
    await wait(250);
    await capture(companionWindow, 'settings-samaritan');
    await companionWindow.webContents.executeJavaScript(
      "document.getElementById('theme-roles-reset')?.click(); true"
    );
    await wait(550);
    const afterRoleReset = await companionWindow.webContents.executeJavaScript(`(() => ({
      title: getComputedStyle(document.body).getPropertyValue('--title').trim(),
      resetDisabled: Boolean(document.querySelector('#view-settings #theme-roles-reset')?.disabled),
      appearanceOpen: Boolean(document.querySelector('#appearance-disclosure')?.open),
      customizerOpen: Boolean(document.querySelector('#theme-customizer')?.open),
      summary: document.querySelector('#view-settings [data-theme-customizer-summary]')?.textContent || ''
    }))()`);
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('#view-settings .theme-card[data-theme=\"blue\"]')?.click(); true"
    );
    await wait(650);
    const backToBlue = await companionWindow.webContents.executeJavaScript(`(() => ({
      theme: document.documentElement.dataset.theme,
      mode: document.documentElement.dataset.mode,
      appearanceOpen: Boolean(document.querySelector('#appearance-disclosure')?.open),
      customizerOpen: Boolean(document.querySelector('#theme-customizer')?.open),
      cardSelected: document.querySelector('#view-settings .theme-card[aria-selected="true"]')?.dataset.theme || ''
    }))()`);
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('#appearance-disclosure > summary')?.click(); true"
    );
    await wait(320);
    const closedAgain = await companionWindow.webContents.executeJavaScript(`(() => ({
      appearanceOpen: Boolean(document.querySelector('#appearance-disclosure')?.open),
      customizerOpen: Boolean(document.querySelector('#theme-customizer')?.open),
      theme: document.documentElement.dataset.theme
    }))()`);
    themeUiClickOk = Boolean(
      openedAppearance.open === true &&
        openedAppearance.cards === 16 &&
        openedAppearance.customizerOpen === false &&
        afterThemePick.theme === 'samaritan' &&
        afterThemePick.mode === 'light' &&
        afterThemePick.appearanceOpen === true &&
        afterThemePick.customizerOpen === false &&
        afterThemePick.cardSelected === 'samaritan' &&
      clickedRole.theme === 'samaritan' &&
        clickedRole.mode === 'light' &&
        clickedRole.title === '#7d3a35' &&
        clickedRole.selectedTitleSwatch &&
        clickedRole.resetDisabled === false &&
        clickedRole.appearanceOpen === true &&
        clickedRole.customizerOpen === true &&
        clickedRole.summary.includes('1 custom role') &&
        clickedRole.cardSelected === 'samaritan' &&
        afterRoleReset.title === '#121315' &&
        afterRoleReset.resetDisabled === true &&
        afterRoleReset.appearanceOpen === true &&
        afterRoleReset.customizerOpen === false &&
        afterRoleReset.summary.includes('Matte palette + intensity') &&
        backToBlue.theme === 'blue' &&
        backToBlue.mode === 'dark' &&
        backToBlue.appearanceOpen === true &&
        backToBlue.customizerOpen === false &&
        backToBlue.cardSelected === 'blue' &&
        closedAgain.appearanceOpen === false &&
        closedAgain.customizerOpen === false &&
        closedAgain.theme === 'blue'
    );
    if (!themeUiClickOk) {
      console.log('SMOKE_THEME_UI ' + JSON.stringify({ openedAppearance, afterThemePick, clickedRole, afterRoleReset, backToBlue, closedAgain }, null, 2));
    }
    // Settings -> About (SLIM): official dark Ko-fi banner first, then Discord +
    // Repository text links and the optional-tips note; no separate Ko-fi text link.
    const aboutState = await companionWindow.webContents.executeJavaScript(`(() => {
      const row = document.getElementById('about-community');
      const links = row ? [...row.querySelectorAll('[data-action="open-link"]')] : [];
      const kofi = document.getElementById('about-kofi');
      const banner = kofi?.querySelector('img') || null;
      if (row && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'center' });
      const rect = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { width: Math.round(r.width), height: Math.round(r.height) };
      };
      return {
        exists: !!row,
        inSettings: !!row?.closest('#view-settings'),
        title: row?.querySelector('.about-community-title')?.textContent.trim() || '',
        order: links.map((a) => a.id || ''),
        links: links.map((a) => ({
          id: a.id,
          url: a.getAttribute('data-url') || '',
          aria: a.getAttribute('aria-label') || '',
          text: (a.textContent || '').trim(),
          tag: a.tagName,
          action: a.getAttribute('data-action') || '',
          rect: rect(a)
        })),
        kofiLink: kofi
          ? { id: kofi.id, url: kofi.getAttribute('data-url') || '', aria: kofi.getAttribute('aria-label') || '', action: kofi.getAttribute('data-action') || '' }
          : null,
        banner: banner
          ? {
              src: banner.getAttribute('src') || '',
              alt: banner.getAttribute('alt') || '',
              complete: Boolean(banner.complete && banner.naturalWidth > 0),
              natural: { w: banner.naturalWidth, h: banner.naturalHeight },
              rect: rect(banner)
            }
          : null,
        note: row?.querySelector('.about-community-note')?.textContent.trim() || '',
        hasTipLink: !!document.getElementById('about-tip'),
        rowText: row?.innerText || ''
      };
    })()`);
    await wait(450);
    await capture(companionWindow, 'settings-about');
    await companionWindow.webContents.executeJavaScript(
      "(() => { window.scrollTo(0, 0); const v = document.querySelector('.views'); if (v) v.scrollTop = 0; return true; })()"
    );
    await wait(220);
    const aboutOk = Boolean(
      aboutState.exists &&
        aboutState.inSettings &&
        aboutState.title === 'Community & support' &&
        aboutState.links.length === 3 &&
        aboutState.order.join('|') === 'about-kofi|about-discord|about-repository' &&
        aboutState.kofiLink &&
        aboutState.kofiLink.url === COMMUNITY_KOFI_URL &&
        aboutState.kofiLink.aria === 'Support me on Ko-fi' &&
        aboutState.kofiLink.action === 'open-link' &&
        aboutState.banner &&
        aboutState.banner.src === './assets/kofi-banner-dark.png' &&
        aboutState.banner.alt === 'Support me on Ko-fi' &&
        aboutState.banner.complete &&
        aboutState.banner.natural.w === 980 &&
        aboutState.banner.natural.h === 198 &&
        aboutState.banner.rect &&
        aboutState.banner.rect.width >= 245 &&
        aboutState.banner.rect.width <= 260 &&
        aboutState.banner.rect.height >= 48 &&
        aboutState.banner.rect.height <= 55 &&
        aboutState.links[0].id === 'about-kofi' &&
        aboutState.links[0].tag === 'A' &&
        aboutState.links[0].text === '' &&
        aboutState.links[1].id === 'about-discord' &&
        aboutState.links[1].url === COMMUNITY_DISCORD_URL &&
        aboutState.links[1].text === 'Join the Discord' &&
        aboutState.links[1].tag === 'A' &&
        aboutState.links[2].id === 'about-repository' &&
        aboutState.links[2].url === COMMUNITY_REPO_URL &&
        aboutState.links[2].text === 'Repository' &&
        aboutState.note === 'Nyxih is free and GPL-3.0-only. Tips are optional and unlock nothing.' &&
        aboutState.hasTipLink === false &&
        !/Tip Nyxih on Ko-fi/i.test(aboutState.rowText) &&
        !/kofi-symbol/i.test(aboutState.banner ? aboutState.banner.src : '')
    );
    const aboutClicksOk = aboutOk && shellExternalStubbed
      ? await communityClick('about', companionWindow, ['#about-kofi', '#about-discord', '#about-repository'], [
          COMMUNITY_KOFI_URL,
          COMMUNITY_DISCORD_URL,
          COMMUNITY_REPO_URL
        ])
      : false;
    community.about = aboutOk;
    community.aboutClicks = aboutClicksOk;
    if (!aboutOk || !aboutClicksOk) communityLinkFailures.push({ label: 'about', aboutState, aboutClicksOk });
    // Hotkeys live in their own Companion view. Keep the add/edit/capture/remove
    // smoke deterministic with one temporary custom command, then restore the
    // user's real custom hotkeys verbatim.
    await companionWindow.webContents.executeJavaScript(
      "document.getElementById('hotkeys-card')?.scrollIntoView({ block: 'center' }); true"
    );
    await wait(220);
    await capture(companionWindow, 'settings-hotkeys');
    const originalCustomHotkeys = JSON.parse(JSON.stringify(settingsStore.get().customHotkeys || []));
    settingsStore.update({
      customHotkeys: [{ id: 'smoke-existing', name: 'Smoke existing', command: '/smoke-existing', accelerator: '' }]
    });
    registerHotkeys();
    broadcast();
    await wait(220);
    const settingsHotkeysUi = await companionWindow.webContents.executeJavaScript(`(() => {
      const panel = document.querySelector('#view-settings');
      return {
        title: document.querySelector('#view-title')?.textContent || '',
        active: Boolean(panel && !panel.hidden),
        button: Boolean(panel?.querySelector('#open-hotkeys')),
        label: (panel?.querySelector('#open-hotkeys')?.textContent || '').trim(),
        builtinRows: panel?.querySelectorAll('[data-rebind]').length ?? -1,
        customRows: panel?.querySelectorAll('[data-custom-capture]').length ?? -1,
        editors: panel?.querySelectorAll('#custom-name, #custom-command, #custom-add').length ?? -1,
        lists: panel?.querySelectorAll('.hotkey-list').length ?? -1
      };
    })()`);
    if (!settingsHotkeysUi.button) throw new Error('Settings is missing the Change hotkeys button');
    await click(companionWindow, '#open-hotkeys');
    await wait(300);
    const hotkeysUi = await companionWindow.webContents.executeJavaScript(`(() => {
      const view = document.querySelector('#view-custom-hotkeys');
      const settingsPanel = document.querySelector('#view-settings');
      const rail = document.querySelector('.rail-btn[data-view="custom-hotkeys"]');
      return {
        settingsHidden: Boolean(settingsPanel?.hidden),
        viewVisible: Boolean(view && !view.hidden),
        title: document.querySelector('#view-title')?.textContent || '',
        railTitle: rail?.getAttribute('title') || '',
        railLabel: rail?.getAttribute('aria-label') || '',
        railActive: Boolean(rail?.classList.contains('is-active')),
        builtinRows: view?.querySelectorAll('[data-rebind]').length ?? -1,
        customRows: view?.querySelectorAll('.custom-hotkey-row').length ?? -1,
        add: Boolean(view?.querySelector('#custom-add')),
        inputs: view?.querySelectorAll('#custom-name, #custom-command').length ?? -1,
        builtinCard: Boolean(view?.querySelector('#built-in-hotkeys-card')),
        customCard: Boolean(view?.querySelector('#custom-hotkeys-card')),
        customCapture: view?.querySelectorAll('[data-custom-capture]').length ?? -1,
        customEdit: view?.querySelectorAll('[data-custom-edit]').length ?? -1,
        customRemove: view?.querySelectorAll('[data-custom-remove]').length ?? -1
      };
    })()`);
    await capture(companionWindow, 'custom-hotkeys');
    await companionWindow.webContents.executeJavaScript(
      "document.getElementById('built-in-hotkeys-card')?.scrollIntoView({ block: 'start' }); true"
    );
    await wait(220);
    await capture(companionWindow, 'custom-hotkeys-builtin');
    const expectedBuiltinRows = Object.keys(settingsStore.get().hotkeys || {}).length;
    hotkeysViewOk = Boolean(
      settingsHotkeysUi.active &&
        settingsHotkeysUi.title === 'Settings' &&
        settingsHotkeysUi.button &&
        settingsHotkeysUi.label === 'Change hotkeys' &&
        settingsHotkeysUi.builtinRows === 0 &&
        settingsHotkeysUi.customRows === 0 &&
        settingsHotkeysUi.editors === 0 &&
        settingsHotkeysUi.lists === 0 &&
        hotkeysUi.settingsHidden &&
        hotkeysUi.viewVisible &&
        hotkeysUi.title === 'Custom hotkeys' &&
        hotkeysUi.railTitle === 'Custom hotkeys' &&
        hotkeysUi.railLabel === 'Custom hotkeys' &&
        hotkeysUi.railActive &&
        hotkeysUi.builtinRows === expectedBuiltinRows &&
        hotkeysUi.builtinRows > 0 &&
        hotkeysUi.customRows === 1 &&
        hotkeysUi.customCapture === 1 &&
        hotkeysUi.customEdit === 1 &&
        hotkeysUi.customRemove === 1 &&
        hotkeysUi.add &&
        hotkeysUi.inputs === 2 &&
        hotkeysUi.builtinCard &&
        hotkeysUi.customCard
    );
    if (!hotkeysViewOk) {
      console.log(
        'SMOKE_HOTKEYS_VIEW ' +
          JSON.stringify({ settingsHotkeysUi, hotkeysUi, expectedBuiltinRows }, null, 2)
      );
    }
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
    // Navigation keys are valid global shortcuts without a modifier, and an
    // internal conflict must prompt before clearing the old action.
    const originalToggleGuide = settingsStore.get().hotkeys.toggleGuide || '';
    const originalShowMessageBox = dialog.showMessageBox;
    try {
      await click(companionWindow, '[data-rebind="refresh"]');
      await wait(250);
      handleCapturedKey({
        keycode: UiohookKey.Home,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        metaKey: false
      });
      await wait(500);
      hotkeyNavKeyOk = settingsStore.get().hotkeys.refresh === 'Home';
      settingsStore.update({ hotkeys: { refresh: originalHotkey } });
      registerHotkeys();
      await wait(150);

      dialog.showMessageBox = async () => ({ response: 0 });
      await click(companionWindow, '[data-rebind="refresh"]');
      await wait(250);
      handleCapturedKey({
        keycode: UiohookKey.G,
        ctrlKey: true,
        shiftKey: true,
        altKey: false,
        metaKey: false
      });
      await wait(700);
      hotkeyReassignOk =
        settingsStore.get().hotkeys.refresh === originalToggleGuide &&
        settingsStore.get().hotkeys.toggleGuide === '';
    } finally {
      dialog.showMessageBox = originalShowMessageBox;
      settingsStore.update({
        hotkeys: { refresh: originalHotkey, toggleGuide: originalToggleGuide }
      });
      registerHotkeys();
      await wait(150);
    }

    let customAddState = null;
    let customCaptureState = null;
    let customEditState = null;
    let customRemoveState = null;
    let customUiError = null;
    const smokeWaitFor = async (check, timeoutMs = 4000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await check()) return true;
        await wait(100);
      }
      return false;
    };
    try {
      await wait(250);
      await companionWindow.webContents.executeJavaScript(`(() => {
        const name = document.querySelector('#view-custom-hotkeys #custom-name');
        const command = document.querySelector('#view-custom-hotkeys #custom-command');
        if (!name || !command) return false;
        name.value = 'Smoke custom command';
        command.value = '/smoke-test';
        document.querySelector('#view-custom-hotkeys #custom-add')?.click();
        return true;
      })()`);
      let added = null;
      const addedPersisted = await smokeWaitFor(() => {
        added = (settingsStore.get().customHotkeys || []).find(
          (entry) => entry.name === 'Smoke custom command'
        );
        return Boolean(added);
      });
      if (!addedPersisted || !added) customUiError = 'add did not persist';
      if (added) {
        await smokeWaitFor(
          () =>
            companionWindow.webContents.executeJavaScript(`(() => {
              return [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
                .some((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
            })()`),
          3000
        );
        // The add button intentionally starts capture. Wait for that state, and
        // recover via the row's own capture button if a late previous capture
        // result or active desktop input cancelled the automatic start.
        await wait(250);
        customAddState = await companionWindow.webContents.executeJavaScript(`(() => {
          const rows = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')];
          return {
            count: rows.length,
            capturing: rows.some((row) => row.textContent.includes('press keys…')),
            addDisabled: Boolean(document.querySelector('#view-custom-hotkeys #custom-add')?.disabled)
          };
        })()`);
        let captureArmed = customAddState.capturing;
        for (let attempt = 0; attempt < 3 && !captureArmed; attempt += 1) {
          await companionWindow.webContents.executeJavaScript(`(() => {
            const row = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
              .find((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
            row?.querySelector('[data-custom-capture]')?.click();
            return true;
          })()`);
          captureArmed = await smokeWaitFor(
            () =>
              companionWindow.webContents.executeJavaScript(`(() => {
                const row = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
                  .find((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
                return Boolean(row && row.textContent.includes('press keys…'));
              })()`),
            900
          );
        }
        if (!captureArmed) customUiError = 'capture did not enter press-keys state';
        if (captureArmed) {
          handleCapturedKey({
            keycode: UiohookKey.F9,
            ctrlKey: true,
            shiftKey: true,
            altKey: false,
            metaKey: false
          });
          await smokeWaitFor(() => {
            const captured = (settingsStore.get().customHotkeys || []).find(
              (entry) => entry.id === added.id
            );
            return (
              captured?.accelerator === 'Control+Shift+F9' &&
              globalShortcut.isRegistered('Control+Shift+F9')
            );
          });
          const rendered = await smokeWaitFor(
            () =>
              companionWindow.webContents.executeJavaScript(`(() => {
                const row = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
                  .find((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
                return Boolean(row && row.querySelector('kbd') && !row.textContent.includes('press keys…'));
              })()`),
            3000
          );
          const captured = (settingsStore.get().customHotkeys || []).find(
            (entry) => entry.id === added.id
          );
          customCaptureState = {
            armed: captureArmed,
            stored: captured?.accelerator === 'Control+Shift+F9',
            registered: globalShortcut.isRegistered('Control+Shift+F9'),
            rendered
          };
          if (!customCaptureState.stored || !customCaptureState.registered || !customCaptureState.rendered) {
            customUiError = 'capture did not persist, register or render';
          }
        }
      }
      if (added && !customUiError) {
        await companionWindow.webContents.executeJavaScript(`(() => {
          const row = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
            .find((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
          row?.querySelector('[data-custom-edit]')?.click();
          return true;
        })()`);
        const editorOpen = await smokeWaitFor(
          () =>
            companionWindow.webContents.executeJavaScript(`(() => {
              const row = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
                .find((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
              return Boolean(row?.querySelector('[data-edit-name]') && row?.querySelector('[data-edit-command]'));
            })()`),
          2000
        );
        if (!editorOpen) {
          customUiError = 'edit form did not open';
        } else {
          await companionWindow.webContents.executeJavaScript(`(() => {
            const row = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
              .find((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
            const name = row?.querySelector('[data-edit-name]');
            const command = row?.querySelector('[data-edit-command]');
            if (!name || !command) return false;
            name.value = 'Smoke custom edited';
            command.value = '/smoke-edited';
            row.querySelector('[data-edit-save]')?.click();
            return true;
          })()`);
          await smokeWaitFor(() => {
            const edited = (settingsStore.get().customHotkeys || []).find(
              (entry) => entry.id === added.id
            );
            return (
              edited?.name === 'Smoke custom edited' &&
              edited?.command === '/smoke-edited' &&
              edited?.accelerator === 'Control+Shift+F9'
            );
          });
          const rendered = await smokeWaitFor(
            () =>
              companionWindow.webContents.executeJavaScript(
                "document.querySelector('#view-custom-hotkeys')?.textContent.includes('Smoke custom edited') === true"
              ),
            3000
          );
          const edited = (settingsStore.get().customHotkeys || []).find(
            (entry) => entry.id === added.id
          );
          customEditState = {
            name: edited?.name || '',
            command: edited?.command || '',
            accelerator: edited?.accelerator || '',
            rendered
          };
          if (
            customEditState.name !== 'Smoke custom edited' ||
            customEditState.command !== '/smoke-edited' ||
            customEditState.accelerator !== 'Control+Shift+F9' ||
            !customEditState.rendered
          ) {
            customUiError = 'edit did not persist or render';
          }
        }
      }
      if (added && !customUiError) {
        const removeClicked = await companionWindow.webContents.executeJavaScript(`(() => {
          const row = [...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')]
            .find((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)});
          if (!row) return false;
          row.querySelector('[data-custom-remove]')?.click();
          return true;
        })()`);
        if (!removeClicked) {
          customUiError = 'remove control missing';
        } else {
          await smokeWaitFor(() => {
            const remaining = settingsStore.get().customHotkeys || [];
            return remaining.length === 1 && !remaining.some((entry) => entry.id === added.id);
          });
          const renderedAbsent = await smokeWaitFor(
            () =>
              companionWindow.webContents.executeJavaScript(
                `![...document.querySelectorAll('#view-custom-hotkeys .custom-hotkey-row')].some((item) => item.dataset.hotkeyId === ${JSON.stringify(added.id)})`
              ),
            3000
          );
          const remaining = settingsStore.get().customHotkeys || [];
          customRemoveState = {
            removed: !remaining.some((entry) => entry.id === added.id),
            left: remaining.length,
            renderedAbsent
          };
          if (!customRemoveState.removed || !customRemoveState.renderedAbsent || remaining.length !== 1) {
            customUiError = 'remove did not persist or render';
          }
        }
      }
    } catch (error) {
      customUiError = error.message;
    }
    customHotkeysUiOk = Boolean(
      customUiError === null &&
        customAddState?.count === 2 &&
        !customAddState.addDisabled &&
        customCaptureState?.armed &&
        customCaptureState?.stored &&
        customCaptureState.registered &&
        customCaptureState.rendered &&
        customEditState?.name === 'Smoke custom edited' &&
        customEditState.command === '/smoke-edited' &&
        customEditState.accelerator === 'Control+Shift+F9' &&
        customEditState.rendered &&
        customRemoveState?.removed &&
        customRemoveState.renderedAbsent &&
        customRemoveState.left === 1
    );
    if (!customHotkeysUiOk) {
      console.log(
        'SMOKE_CUSTOM_HOTKEYS ' +
          JSON.stringify(
            { customUiError, customAddState, customCaptureState, customEditState, customRemoveState },
            null,
            2
          )
      );
    }

    await click(companionWindow, '[data-view="settings"]');
    await wait(300);
    const hotkeysReturnUi = await companionWindow.webContents.executeJavaScript(`(() => {
      const panel = document.querySelector('#view-settings');
      const custom = document.querySelector('#view-custom-hotkeys');
      return {
        visible: Boolean(panel && !panel.hidden),
        customHidden: Boolean(custom?.hidden),
        title: document.querySelector('#view-title')?.textContent || '',
        active: Boolean(document.querySelector('.rail-btn.is-active[data-view="settings"]')),
        button: Boolean(panel?.querySelector('#open-hotkeys')),
        builtinRows: panel?.querySelectorAll('[data-rebind]').length ?? -1,
        customRows: panel?.querySelectorAll('[data-custom-capture]').length ?? -1,
        editors: panel?.querySelectorAll('#custom-name, #custom-command, #custom-add').length ?? -1
      };
    })()`);
    await click(companionWindow, '.rail-btn[data-view="custom-hotkeys"]');
    await wait(300);
    const hotkeysRailUi = await companionWindow.webContents.executeJavaScript(`(() => ({
      visible: !document.querySelector('#view-custom-hotkeys')?.hidden,
      title: document.querySelector('#view-title')?.textContent || '',
      active: Boolean(document.querySelector('.rail-btn.is-active[data-view="custom-hotkeys"]')),
      button: Boolean(document.querySelector('#view-custom-hotkeys #custom-add'))
    }))()`);
    await click(companionWindow, '[data-view="settings"]');
    await wait(300);
    const hotkeysReturnAgain = await companionWindow.webContents.executeJavaScript(`(() => ({
      visible: !document.querySelector('#view-settings')?.hidden,
      title: document.querySelector('#view-title')?.textContent || '',
      active: Boolean(document.querySelector('.rail-btn.is-active[data-view="settings"]'))
    }))()`);
    hotkeysViewOk = Boolean(
      hotkeysViewOk &&
        hotkeysReturnUi.visible &&
        hotkeysReturnUi.customHidden &&
        hotkeysReturnUi.title === 'Settings' &&
        hotkeysReturnUi.active &&
        hotkeysReturnUi.button &&
        hotkeysReturnUi.builtinRows === 0 &&
        hotkeysReturnUi.customRows === 0 &&
        hotkeysReturnUi.editors === 0 &&
        hotkeysRailUi.visible &&
        hotkeysRailUi.title === 'Custom hotkeys' &&
        hotkeysRailUi.active &&
        hotkeysRailUi.button &&
        hotkeysReturnAgain.visible &&
        hotkeysReturnAgain.title === 'Settings' &&
        hotkeysReturnAgain.active
    );
    if (!hotkeysViewOk) {
      console.log(
        'SMOKE_HOTKEYS_NAV ' +
          JSON.stringify({ hotkeysReturnUi, hotkeysRailUi, hotkeysReturnAgain }, null, 2)
      );
    }

    settingsStore.update({ customHotkeys: originalCustomHotkeys });
    registerHotkeys();
    broadcast();
    await wait(180);
    customHotkeysRestoredOk =
      JSON.stringify(settingsStore.get().customHotkeys || []) === JSON.stringify(originalCustomHotkeys) &&
      JSON.stringify(
        JSON.parse(fs.readFileSync(settingsStore.settingsPath(), 'utf8')).customHotkeys || []
      ) === JSON.stringify(originalCustomHotkeys);
    if (!customHotkeysRestoredOk) {
      throw new Error('original custom hotkeys were not restored after the smoke UI checks');
    }

    await click(companionWindow, '[data-game="poe2"]');
    await wait(700);
    await click(companionWindow, '[data-view="mini"]');
    await wait(300);
    await companionWindow.webContents.executeJavaScript('window.nyxih.inspectLog()');
    await wait(900);
    await capture(companionWindow, 'poe2');
    const poe2Tips = await captureGuideTips('guide-tips-poe2');
    guideTipsDetails = {
      poe2: { ok: poe2Tips.ok, text: poe2Tips.text.slice(0, 600), fullTextLength: (poe2Tips.fullText || '').length },
      poe1: null
    };
    guideTipsPoe2Ok =
      poe2Tips.ok &&
      /1\.0 campaign reminders/.test(poe2Tips.fullText) &&
      /Resistances & level gates/.test(poe2Tips.fullText) &&
      /Trial of the Sekhemas/.test(poe2Tips.fullText) &&
      /Runeforging at the Verisium Anvil/.test(poe2Tips.fullText) &&
      /Not every unique has a Runeforging outcome yet/.test(poe2Tips.fullText) &&
      !/1\.0\.0[a-z]|hotfix|Endgame, maps|Blood Marked|Sanguar/i.test(poe2Tips.fullText);
    await click(companionWindow, '[data-view="settings"]');
    await wait(250);
    await click(companionWindow, '[data-game="poe1"]');
    await wait(600);
    await click(companionWindow, '[data-view="mini"]');
    await wait(300);
    await companionWindow.webContents.executeJavaScript('window.nyxih.inspectLog()');
    await wait(900);
    let poe1Tips = await captureGuideTips('guide-tips-poe1');
    if (!poe1Tips.ok) {
      await click(companionWindow, '#companion-guide-toggle');
      await wait(350);
      poe1Tips = await captureGuideTips('guide-tips-poe1');
    }
    if (guideTipsDetails) {
      guideTipsDetails.poe1 = {
        ok: poe1Tips.ok,
        text: poe1Tips.text.slice(0, 600),
        fullTextLength: (poe1Tips.fullText || '').length
      };
    }
    guideTipsPoe1Ok =
      poe1Tips.ok &&
      /3\.30-era reminders/.test(poe1Tips.fullText) &&
      /Bandits & passive points/.test(poe1Tips.fullText) &&
      /Weapons, flasks & links/.test(poe1Tips.fullText) &&
      /Crafting, vendors & loot/.test(poe1Tips.fullText) &&
      /Act rewards to grab/.test(poe1Tips.fullText) &&
      /Safe XP rule: full XP while the area is within floor\(3 \+ character level \/ 16\) levels/.test(poe1Tips.fullText) &&
      !/3\.30 vendor|3\.30 item tiers|3\.30 campaign extras|3\.30:/i.test(poe1Tips.fullText);

    // Price popup: same code path as the hotkey, mock response in smoke mode.
    const priceOpenFirstStarted = Date.now();
    await openPriceCheck();
    const priceOpenFirstMs = Date.now() - priceOpenFirstStarted;
    const priceWin = priceWindow;

    // Wait for the check to settle instead of guessing a delay: a live run may
    // need to download the 2 MB stat list first. Note: do NOT poll the renderer
    // with executeJavaScript while its priceCheck invoke is pending — that can
    // starve the reply and look exactly like a hung network request.
    await wait(6000);
    await capture(priceWin, 'price');
    await checkNoCommunityLinks('price popup', priceWin);
    priceLocked = !priceWin.isResizable();
    // Ambient budget warning is hidden while comfortable; verify the small
    // centered text under Search, its IPC data and the no-numeric-values rule.
    const budgetState = await priceWin.webContents.executeJavaScript(`(async () => {
      const row = document.getElementById('rate-budget-row');
      const note = document.getElementById('rate-budget-note');
      const searchBtn = document.querySelector('[data-action="search"]');
      const api = await window.nyxih.tradeBudget();
      const style = row ? getComputedStyle(row) : null;
      const noteStyle = note ? getComputedStyle(note) : null;
      return {
        exists: Boolean(row && note),
        hasBar: Boolean(document.getElementById('rate-budget') || document.getElementById('rate-budget-fill')),
        childCount: row ? row.children.length : -1,
        role: row ? row.getAttribute('role') : '',
        ariaLive: note ? note.getAttribute('aria-live') : '',
        btnBeforeRow: Boolean(searchBtn && row && (searchBtn.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING)),
        hidden: row ? row.hidden : null,
        state: row ? row.dataset.state : '',
        note: note ? note.textContent.trim() : '',
        visibleText: row ? row.innerText.trim() : '',
        tooltip: row ? row.title : '',
        justifyContent: style ? style.justifyContent : '',
        borderTop: style ? style.borderTopWidth : '',
        background: style ? style.backgroundColor : '',
        fontSize: noteStyle ? noteStyle.fontSize : '',
        used: api ? api.used : null,
        blocked: api ? api.blocked : null,
        exhausted: api ? api.exhausted : null,
        policies: api && api.policies ? Object.keys(api.policies) : []
      };
    })()`);
    rateBudgetOk = Boolean(
      budgetState.exists &&
        budgetState.hasBar === false &&
        budgetState.childCount === 1 &&
        budgetState.role === null &&
        budgetState.ariaLive === 'polite' &&
        budgetState.btnBeforeRow === true &&
        budgetState.justifyContent === 'center' &&
        budgetState.borderTop === '0px' &&
        budgetState.background === 'rgba(0, 0, 0, 0)' &&
    budgetState.fontSize === '13px' &&
        budgetState.policies.includes('search') &&
        Number.isFinite(budgetState.used) &&
        budgetState.used >= 0 &&
        budgetState.used <= 1 &&
        ['ok', 'full'].includes(budgetState.state) &&
        /budget/i.test(budgetState.tooltip) &&
        /^\D*$/.test(budgetState.visibleText) &&
        (budgetState.hidden ? budgetState.note === '' : budgetState.note.length > 0)
    );
    if (!rateBudgetOk) console.log('SMOKE_RATE_BUDGET ' + JSON.stringify(budgetState, null, 2));
    if (rateBudgetOk) {
      // Show the full/paused warning visually once (the real poll restores it
      // within a second): small centered text under the Search button, no bar.
      const warningVisual = await priceWin.webContents.executeJavaScript(`(() => {
        const row = document.getElementById('rate-budget-row');
        const note = document.getElementById('rate-budget-note');
        const btn = document.querySelector('[data-action="search"]');
        if (!row || !note || !btn) return { ok: false };
        // Pause the renderer's 1s budget poll while we hold the full/paused
        // state for the capture; restored in warningReset below.
        try { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); } catch {}
        row.hidden = false;
        row.dataset.state = 'full';
        note.textContent = 'Budget full — wait a moment before new requests.';
        const rr = row.getBoundingClientRect();
        const br = btn.getBoundingClientRect();
        const rs = getComputedStyle(row);
        const ns = getComputedStyle(note);
        const out = {
          ok: true,
          shown: !row.hidden,
          childCount: row.children.length,
          role: row.getAttribute('role'),
          centered: rs.justifyContent,
          borderTop: rs.borderTopWidth,
          fontSize: ns.fontSize,
          color: ns.color,
          textAlign: ns.textAlign,
          belowSearch: rr.top >= br.bottom - 2,
          text: note.textContent,
          digits: /\\d/.test(note.textContent),
          hasBar: Boolean(document.getElementById('rate-budget'))
        };
        return out;
      })()`);
      if (warningVisual.shown) await capture(priceWin, 'price-budget-warning');
      const warningReset = await priceWin.webContents.executeJavaScript(`(() => {
        try { delete document.hidden; } catch {}
        const row = document.getElementById('rate-budget-row');
        const note = document.getElementById('rate-budget-note');
        if (row) { row.hidden = true; row.dataset.state = 'ok'; }
        if (note) note.textContent = '';
        return Boolean(row && row.hidden);
      })()`);
      rateBudgetOk = Boolean(
        warningVisual.ok &&
          warningVisual.shown &&
          warningVisual.childCount === 1 &&
          warningVisual.role === null &&
          warningVisual.centered === 'center' &&
          warningVisual.borderTop === '0px' &&
    warningVisual.fontSize === '13px' &&
          warningVisual.textAlign === 'center' &&
          warningVisual.belowSearch === true &&
          warningVisual.text.includes('Budget full') &&
          warningVisual.digits === false &&
          warningVisual.hasBar === false &&
          warningReset
      );
      if (!rateBudgetOk) console.log('SMOKE_RATE_BUDGET_VISUAL ' + JSON.stringify(warningVisual, null, 2));
    }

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
    const manualFocusStart = await priceWin.webContents.executeJavaScript(`(() => {
      const input = document.querySelector('[data-manual-query]');
      if (!input) return false;
      input.focus();
      input.value = 'h';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return document.activeElement === input;
    })()`);
    // A state broadcast (game focus/presence/campaign updates fire constantly)
    // must not redraw the popup and drop focus/caret from the search field.
    broadcast();
    await wait(250);
    const manualFocusAfterState = await priceWin.webContents.executeJavaScript(`(() => {
      const input = document.querySelector('[data-manual-query]');
      return { focused: Boolean(input) && document.activeElement === input, value: input ? input.value : '' };
    })()`);
    const manualFocusAfterResults = await priceWin.webContents.executeJavaScript(`(() => {
      const input = document.querySelector('[data-manual-query]');
      if (!input) return { focused: false, value: '' };
      input.focus();
      input.value = 'head';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return { focused: document.activeElement === input, value: input.value };
    })()`);
    await wait(900);
    const manualStillFocused = await priceWin.webContents.executeJavaScript(`(() => {
      const input = document.querySelector('[data-manual-query]');
      return Boolean(input) && document.activeElement === input && input.value === 'head';
    })()`);
    manualInputFocusOk =
      manualFocusStart === true &&
      manualFocusAfterState.focused &&
      manualFocusAfterState.value === 'h' &&
      manualFocusAfterResults.focused &&
      manualStillFocused;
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
      const listingScroll = await priceWin.webContents.executeJavaScript(`(() => {
        const list = document.querySelector('.listings-card .listing-list');
        const buttons = [...document.querySelectorAll('[data-listing-toggle]')];
        if (!list || !buttons.length) return { skipped: true };
        const scrollable = list.scrollHeight > list.clientHeight + 2;
        if (scrollable) list.scrollTop = Math.min(120, list.scrollHeight - list.clientHeight);
        const before = list.scrollTop;
        buttons[Math.min(2, buttons.length - 1)].click();
        return { skipped: false, scrollable, before, after: list.scrollTop, rows: buttons.length };
      })()`);
      await wait(300);
      if (!listingScroll.skipped) {
        const afterWait = await priceWin.webContents.executeJavaScript(
          "(() => { const l = document.querySelector('.listings-card .listing-list'); return l ? l.scrollTop : -1; })()"
        );
        if (listingScroll.scrollable && afterWait < listingScroll.before - 1) {
          throw new Error(`Price Check listing list jumped after opening a detail (${listingScroll.before} -> ${afterWait})`);
        }
      }
      await capture(priceWin, 'price-expanded');
    }

    // Bulk price check: Runic Astrolabe must show poe.ninja's average value and
    // 7-day trend, not the single stale 1-divine GGG exchange offer, and no raw
    // exchange listings/offers. The mock branch in ipc.js picks this fixture
    // from the printed item name.
    closePrice();
    await wait(250);
    const priceOpenSecondStarted = Date.now();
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
    const priceOpenSecondMs = Date.now() - priceOpenSecondStarted;
    console.log('SMOKE_PRICE_OPEN ' + JSON.stringify({ firstMs: priceOpenFirstMs, secondMs: priceOpenSecondMs }));
    await wait(1200);
    const bulkPriceState = await priceWin.webContents.executeJavaScript(
      `(() => {
        const text = document.body.innerText;
        const spark = document.querySelector('svg.currency-spark');
        return {
          title: document.querySelector('#price-item-name')?.textContent?.trim() || '',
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

    // PoE2 bulk family cards: Forgemark (Sanguar Resin / Sanguar Thread) and
    // Soul Core of Tacati. Each family comes from one poe.ninja overview; the
    // small Forgemark family shows all 16 siblings, SoulCores shows the 16
    // nearest out of 52. Values below 1 divine display in Exalted.
    const poe2BulkCases = [
      {
        label: 'Sanguar Resin',
        capture: 'price-bulk-sanguar-resin',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Sanguar Resin',
          '--------',
          'Stack Size: 3/20',
          'Maximum Item Level: 35',
          '--------',
          'Apply an Upgrading Forgemark to a modifier of your choice on a Weapon or Quiver, allowing you to upgrade the tier of the modifier at the Reforging Bench',
          '--------',
          'Right click this item then left click a weapon or quiver to apply it.',
          'Shift click to unstack.',
          'SMOKE_FIXTURE=price-result-sanguar-resin.json'
        ].join('\n'),
        value: '2.80',
        volume: '5,125 exalted traded/hour',
        change: '+272.3% 7d',
        header: 'Other forgemarks',
        sibling: 'Sanguar Thread'
      },
      {
        label: 'Sanguar Thread',
        capture: 'price-bulk-sanguar-thread',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Sanguar Thread',
          '--------',
          'Stack Size: 5/20',
          'Maximum Item Level: 35',
          '--------',
          'Apply an Upgrading Forgemark to a modifier of your choice on an Armour or Belt, allowing you to upgrade the tier of the modifier at the Reforging Bench',
          '--------',
          'Right click this item then left click an armour or belt to apply it.',
          'Shift click to unstack.',
          'SMOKE_FIXTURE=price-result-sanguar-thread.json'
        ].join('\n'),
        value: '0.60',
        volume: '777 exalted traded/hour',
        change: '+44.13% 7d',
        header: 'Other forgemarks',
        sibling: 'Sanguar Resin'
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
            title: document.querySelector('#price-item-name')?.textContent?.trim() || '',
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
    // "Item details" toggle or a family row expands only what it is + its
    // effect; the hover title carries the same, and the source link points at
    // the matching wiki page.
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
        expects: ['Runic Astrolabe is an astrolabe', 'Expedition', 'PoE Wiki'],
        absent: ['Originator Voidstone', 'How to use', 'Where to find it', 'Mechanics', 'Drop level'],
        titleNeedle: 'Expedition',
        wikiUrl: 'https://www.poewiki.net/wiki/Runic_Astrolabe'
      },
      {
        label: 'Sanguar Resin',
        capture: 'price-bulk-sanguar-resin-info',
        open: 'sibling',
        sibling: 'Sanguar Thread',
        text: [
          'Item Class: Stackable Currency',
          'Rarity: Currency',
          'Sanguar Resin',
          '--------',
          'Stack Size: 3/20',
          'Maximum Item Level: 35',
          '--------',
          'Apply an Upgrading Forgemark to a modifier of your choice on a Weapon or Quiver, allowing you to upgrade the tier of the modifier at the Reforging Bench',
          '--------',
          'Right click this item then left click a weapon or quiver to apply it.',
          'Shift click to unstack.',
          'SMOKE_FIXTURE=price-result-sanguar-resin.json'
        ].join('\n'),
        expects: ['Upgrading Forgemark', 'Reforging Bench', 'PoE 2 Wiki'],
        absent: ['Conquerors of Wraeclast', 'How to use', 'Where to find it', 'Mechanics', 'Drop level'],
        titleNeedle: 'Upgrading Forgemark',
        wikiUrl: 'https://www.poe2wiki.net/wiki/Sanguar_Thread'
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
        expects: ['Magnitude of Poison', 'PoE 2 Wiki'],
        absent: ['Augment Socket', 'Trial of Chaos', 'How to use', 'Where to find it', 'Mechanics', 'Drop level'],
        titleNeedle: 'Magnitude of Poison',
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
            (infoCase.absent || []).every((needle) => !infoState.text.includes(needle)) &&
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
    const usesRow = tabletState.rows.find((row) => row.text === 'Uses remaining' || row.text.startsWith('Uses remaining '));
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
        corruptArmour.max === '122' &&
        corruptArmour.disabled === false &&
        corruptSpirit &&
        corruptSpirit.min === '119' &&
        corruptSpirit.max === '122' &&
        corruptSpirit.disabled === false &&
        corruptSpirit.title.includes('Corrupted roll outside the normal range') &&
        corruptRes &&
        corruptRes.min === '19' &&
        corruptRes.max === '20' &&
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
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'samaritan', themeRoles: {} } })"
    );
    await wait(550);
    await capture(priceWin, 'price-corrupted-unique-samaritan');
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'blue', themeRoles: {} } })"
    );
    await wait(350);
    closePrice();
    await wait(250);

    // Trap bases all share "Grants Skill: Shrapnel Trap". Basket Trap must search
    // the Trap category by default (showing Medallion Trap and other bases with
    // the same skill), with Exact base only unticked; no base-implicit pin row
    // and no "read but not filterable" line.
    await openPriceCheck({
      itemText: [
        'Item Class: Traps',
        'Rarity: Rare',
        'Basket Trap',
        '--------',
        'Physical Damage: 6-9',
        'Critical Hit Chance: 10.00%',
        'Attacks per Second: 1.56',
        '--------',
        'Requires: Level 1',
        '--------',
        'Sockets: S S',
        '--------',
        'Item Level: 20',
        '--------',
        'Grants Skill: Shrapnel Trap',
        '--------',
        'Adds 6(5-8) to 14(9-14) Physical Damage',
        '+17(16-20) to Accuracy Rating',
        '+2 to Level of all Trap Skills',
        'Gain 4(4-6) Life per Enemy Killed',
        'Grants 3 Life per Enemy Hit',
        'SMOKE_FIXTURE=price-result-basket-trap.json'
      ].join('\n')
    });
    await wait(1400);
    const trapState = await priceWin.webContents.executeJavaScript(`(() => {
      const exactRow = document.querySelector('[data-action="exact-base"]');
      const granted = document.querySelector('.granted-skill');
      const cards = [...document.querySelectorAll('.listing, [data-listing-toggle]')];
      return {
        title: document.querySelector('.item-title')?.textContent?.trim() || '',
        exactPressed: exactRow?.getAttribute('aria-pressed') || null,
        exactText: exactRow?.closest('.stat-row')?.innerText?.replace(/\\s+/g, ' ').trim() || '',
        granted: granted?.innerText?.replace(/\\s+/g, ' ').trim() || '',
        listings: cards.length,
        baseImplicitRow: Boolean(document.querySelector('.price-base-implicit-row')),
        unmatched: Boolean(document.querySelector('.unmatched-block'))
      };
    })()`);
    priceTrapOk = Boolean(
      trapState.title === 'Basket Trap' &&
        trapState.exactPressed === 'false' &&
        trapState.exactText.includes('Exact base only: Basket Trap') &&
        trapState.granted.includes('Shrapnel Trap') &&
        trapState.listings >= 1 &&
        trapState.baseImplicitRow === false &&
        trapState.unmatched === false
    );
    if (!priceTrapOk) console.log('SMOKE_TRAP ' + JSON.stringify(trapState, null, 2));
    await capture(priceWin, 'price-trap-base');

    // Unique PoE2 socketed rune/soul-core rows: the Agnar clipboard with
    // "Adds 18 to 30 Cold Damage (rune)" starts with Perfect Glacial Rune
    // checked beside Total DPS (60). Unticking it must run the search with
    // that socket treated as empty: Total DPS (30), Ele. DPS (0), and the rune
    // stat filter absent from the generated query. Ticking it again restores
    // the 60/30 values and its >=24 rune filter. The fixture also carries
    // noComparableListings=true to prove the noisy "no matching listings —
    // not priced" header chip is gone.
    closePrice();
    await wait(250);
    await openPriceCheck({ itemText: 'SMOKE_FIXTURE=price-result-agnar-runes.json' });
    await wait(1400);
    const agnarBefore = await priceWin.webContents.executeJavaScript(`(() => {
      const rows = [...document.querySelectorAll('.stat-row')];
      const rune = rows.find((row) => row.querySelector('.stat-rune-name')?.textContent.trim() === 'Perfect Glacial Rune');
      return {
        runeRows: rows.filter((row) => row.querySelector('.stat-rune-name')?.textContent.trim() === 'Perfect Glacial Rune').length,
        runeText: rune?.querySelector('.stat-text')?.textContent.trim() || '',
        pressed: rune?.querySelector('.check')?.getAttribute('aria-pressed') || '',
        disabled: rune?.querySelector('.stat-number')?.disabled ?? null,
        min: rune?.querySelector('.stat-number')?.value || '',
        dps: rows.some((row) => /Total DPS/.test(row.querySelector('.stat-text')?.textContent || '') && /\\(60\\)/.test(row.innerText)),
        edps: rows.some((row) => /Ele\\. DPS/.test(row.querySelector('.stat-text')?.textContent || '') && /\\(30\\)/.test(row.innerText)),
        noPricedChip: /no matching listings\\s*—\\s*not priced/i.test(document.body.innerText),
        chipTitle: [...document.querySelectorAll('.filter-top-chips [title]')].some((node) => /No listing matched all checked modifiers/.test(node.getAttribute('title') || '')),
        emptyListingText: document.body.innerText.includes('No priced listings came back.')
      };
    })()`);
    const agnarRead = () => priceWin.webContents.executeJavaScript(`(() => {
      const rows = [...document.querySelectorAll('.stat-row')];
      const rune = rows.find((row) => row.querySelector('.stat-rune-name')?.textContent.trim() === 'Perfect Glacial Rune');
      const text = (name) => rows.find((row) => (row.querySelector('.stat-text')?.textContent || '').includes(name))?.innerText || '';
      return {
        pressed: rune?.querySelector('.check')?.getAttribute('aria-pressed') || '',
        disabled: rune?.querySelector('.stat-number')?.disabled ?? null,
        min: rune?.querySelector('.stat-number')?.value || '',
        dpsText: text('Total DPS'),
        edpsText: text('Ele. DPS')
      };
    })()`);
    await capture(priceWin, 'price-agnar-runes');
    await priceWin.webContents.executeJavaScript(`(() => {
      const row = [...document.querySelectorAll('.stat-row')].find((item) => item.querySelector('.stat-rune-name')?.textContent.trim() === 'Perfect Glacial Rune');
      row?.querySelector('.check')?.click();
      return Boolean(row);
    })()`);
    let agnarAfter = await agnarRead();
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await wait(150);
      agnarAfter = await agnarRead();
      if (agnarAfter.pressed === 'false' && /\(30\)/.test(agnarAfter.dpsText) && /\(0\)/.test(agnarAfter.edpsText)) break;
    }
    await capture(priceWin, 'price-agnar-runes-empty');
    await priceWin.webContents.executeJavaScript(`(() => {
      const row = [...document.querySelectorAll('.stat-row')].find((item) => item.querySelector('.stat-rune-name')?.textContent.trim() === 'Perfect Glacial Rune');
      row?.querySelector('.check')?.click();
      return Boolean(row);
    })()`);
    let agnarRestored = await agnarRead();
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await wait(150);
      agnarRestored = await agnarRead();
      if (agnarRestored.pressed === 'true' && /\(60\)/.test(agnarRestored.dpsText) && /\(30\)/.test(agnarRestored.edpsText)) break;
    }
    priceAgnarRunesOk = Boolean(
      agnarBefore.runeRows === 1 &&
        agnarBefore.runeText === 'Adds 18 to 30 Cold Damage' &&
        agnarBefore.pressed === 'true' &&
        agnarBefore.disabled === false &&
        agnarBefore.min === '24' &&
        agnarBefore.dps &&
        agnarBefore.edps &&
        !agnarBefore.noPricedChip &&
        !agnarBefore.chipTitle &&
        agnarBefore.emptyListingText &&
        agnarAfter.pressed === 'false' &&
        agnarAfter.disabled === true &&
        /\(30\)/.test(agnarAfter.dpsText) &&
        /\(0\)/.test(agnarAfter.edpsText) &&
        agnarRestored.pressed === 'true' &&
        agnarRestored.disabled === false &&
        agnarRestored.min === '24' &&
        /\(60\)/.test(agnarRestored.dpsText) &&
        /\(30\)/.test(agnarRestored.edpsText)
    );
    if (!priceAgnarRunesOk) {
      console.log('SMOKE_AGNAR_RUNES ' + JSON.stringify({ agnarBefore, agnarAfter, agnarRestored }, null, 2));
    }

    // Unidentified Diamond: every possible unique is an illustrated card, and
    // clicking one must immediately ask the backend for that exact unique name
    // with exactSelection so the follow-up is its unidentified listing search.
    closePrice();
    await wait(250);
    await openPriceCheck({
      itemText: [
        'Item Class: Jewels',
        'Rarity: Unique',
        'Diamond',
        '--------',
        'Item Level: 81',
        '--------',
        'Unidentified',
        '--------',
        'Corrupted',
        'SMOKE_FIXTURE=price-result-unidentified-diamond.json'
      ].join('\n')
    });
    await wait(1600);
    const uniqueChooserState = await priceWin.webContents.executeJavaScript(`(() => {
      const cards = [...document.querySelectorAll('.unique-choice-btn')];
      const imgs = [...document.querySelectorAll('.unique-choice-img')];
      const grid = document.querySelector('.unique-choice-grid');
      return {
        cards: cards.length,
        images: imgs.length,
        loaded: imgs.filter((img) => img.complete && img.naturalWidth > 0).length,
        labels: cards.map((card) => card.querySelector('.unique-choice-name')?.textContent?.trim() || ''),
        bases: cards.map((card) => card.querySelector('.unique-choice-base')?.textContent?.trim() || ''),
        sizes: cards.map((card) => {
          const rect = card.getBoundingClientRect();
          return [Math.round(rect.width), Math.round(rect.height)];
        }),
        sized: cards.every((card) => {
          const rect = card.getBoundingClientRect();
          return rect.width >= 120 && rect.height >= 110;
        }),
        cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0,
        paleIcon: imgs.some((img) => img.src.includes('pale-sovereigns-demand.png'))
      };
    })()`);
    await capture(priceWin, 'price-unidentified-diamond');
    const expectedUniqueLabels = [
      'Controlled Metamorphosis',
      'Flesh Crucible',
      'From Nothing',
      'Heart of the Well',
      'Megalomaniac',
      "Pale Sovereign's Demand",
      'Prism of Belief',
      'The Adorned'
    ];
    const uniqueChooserRendered = Boolean(
      uniqueChooserState.cards === 8 &&
        uniqueChooserState.images === 8 &&
        uniqueChooserState.loaded === 8 &&
        uniqueChooserState.cols === 3 &&
        uniqueChooserState.sized &&
        uniqueChooserState.paleIcon &&
        uniqueChooserState.bases.every((base) => base === 'Diamond') &&
        JSON.stringify(uniqueChooserState.labels) === JSON.stringify(expectedUniqueLabels)
    );
    let uniqueChoiceSettled = false;
    let uniqueChoiceState = null;
    if (uniqueChooserRendered) {
      const clickedUnique = await priceWin.webContents.executeJavaScript(`(() => {
        const card = [...document.querySelectorAll('[data-action="pick-unique"]')].find(
          (button) => button.dataset.name === "Pale Sovereign's Demand"
        );
        card?.click();
        return Boolean(card);
      })()`);
      if (clickedUnique) {
        for (let attempt = 0; attempt < 30; attempt += 1) {
          await wait(100);
          uniqueChoiceState = await priceWin.webContents.executeJavaScript(`({
            chooser: Boolean(document.querySelector('.unique-choice-card')),
            title: document.querySelector('#price-item-name')?.textContent?.trim() || ''
          })`);
          if (!uniqueChoiceState.chooser) {
            uniqueChoiceSettled = true;
            break;
          }
        }
      }
    }
    priceUniqueChooserOk = Boolean(uniqueChooserRendered && uniqueChoiceSettled);
    if (!priceUniqueChooserOk) {
      console.log(
        'SMOKE_UNIQUE_CHOOSER ' +
          JSON.stringify({ rendered: uniqueChooserState, choice: uniqueChoiceState }, null, 2)
      );
    }
    closePrice();
    await wait(250);

    // Quick Search fallback: Back and Reset on the picker and item pages, then
    // Price Check -> New search returns to the compact, empty Quick Search.
    await openPriceCheck({ fromScreen: true, errorText: 'smoke quick search' });
    let quickReady = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await wait(100);
      quickReady = await priceWin.webContents.executeJavaScript(
        "Boolean(document.querySelector('[data-manual-query]'))"
      );
      if (quickReady) break;
    }
    const quickInitial = await priceWin.webContents.executeJavaScript(`({
      ready: Boolean(document.querySelector('[data-manual-query]')),
      back: Boolean(document.querySelector('[data-manual-back]')),
      reset: Boolean(document.querySelector('[data-manual-reset]')),
      quick: document.body.innerText.includes('Quick search')
    })`);
    let quickResults = 0;
    let quickItemReady = false;
    let quickItemButtons = { back: false, reset: false };
    if (quickReady) {
      await priceWin.webContents.executeJavaScript(`(() => {
        const input = document.querySelector('[data-manual-query]');
        if (!input) return false;
        input.focus();
        input.value = 'head';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await wait(900);
      quickResults = await priceWin.webContents.executeJavaScript(
        "document.querySelectorAll('.manual-result').length"
      );
      if (quickResults > 0) {
        await click(priceWin, '.manual-result');
        await wait(500);
        quickItemReady = await priceWin.webContents.executeJavaScript(
          "Boolean(document.querySelector('.manual-item-head'))"
        );
        quickItemButtons = await priceWin.webContents.executeJavaScript(`({
          back: Boolean(document.querySelector('[data-manual-back]')),
          reset: Boolean(document.querySelector('[data-manual-reset]'))
        })`);
      }
    }
    let quickResultView = { newSearch: false, backToBuilder: false };
    let quickHeightBeforeReset = 0;
    let quickFresh = { query: '', reset: false };
    let quickHeightAfterReset = 0;
    if (quickItemReady) {
      await priceWin.webContents.executeJavaScript(
        "document.querySelector('[data-manual-price]')?.click(); true"
      );
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await wait(100);
        quickResultView = await priceWin.webContents.executeJavaScript(`({
          newSearch: Boolean(document.querySelector('[data-action="manual-reset"]')),
          backToBuilder: Boolean(document.querySelector('[data-action="manual-return"]'))
        })`);
        if (quickResultView.newSearch) break;
      }
      if (quickResultView.newSearch) {
        quickHeightBeforeReset = priceWin.getSize()[1];
        await priceWin.webContents.executeJavaScript(
          "document.querySelector('[data-action=\"manual-reset\"]')?.click(); true"
        );
        await wait(500);
        quickFresh = await priceWin.webContents.executeJavaScript(`({
          query: document.querySelector('[data-manual-query]')?.value ?? null,
          reset: Boolean(document.querySelector('[data-manual-reset]')),
          back: Boolean(document.querySelector('[data-manual-back]')),
          newSearch: Boolean(document.querySelector('[data-action="manual-reset"]')),
          quick: document.body.innerText.includes('Quick search')
        })`);
        quickHeightAfterReset = priceWin.getSize()[1];
      }
    }
    quickSearchOk =
      quickInitial.ready &&
      quickInitial.quick &&
      quickInitial.back &&
      quickInitial.reset &&
      quickResults > 0 &&
      quickItemReady &&
      quickItemButtons.back &&
      quickItemButtons.reset &&
      quickResultView.newSearch &&
      quickResultView.backToBuilder &&
      quickFresh.query === '' &&
      quickFresh.reset &&
      quickFresh.back &&
      quickFresh.quick &&
      !quickFresh.newSearch &&
      quickHeightAfterReset > 0 &&
      quickHeightAfterReset < quickHeightBeforeReset;
    console.log('SMOKE_QUICK_SEARCH', {
      quickInitial,
      quickResults,
      quickItemReady,
      quickItemButtons,
      quickResultView,
      quickFresh,
      quickHeightBeforeReset,
      quickHeightAfterReset,
      quickSearchOk
    });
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
    // the campaign guide and the regex palette. Sixteen premade themes (five
    // light, eleven dark) plus matte role overrides.
    setTasksPinned(true);
    openRegexPalette();
    await wait(700);
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'amethyst', themeRoles: {} } })"
    );
    showCompanion();
    await wait(600);
    themeWiringOk = await companionWindow.webContents.executeJavaScript(
      "document.body.classList.contains('theme-amethyst') && document.documentElement.dataset.theme === 'amethyst' && document.documentElement.dataset.mode === 'dark' && getComputedStyle(document.body).getPropertyValue('--bg').trim() === '#08070b'"
    );
    await capture(companionWindow, 'theme-amethyst');
    compareWindow = ensureCompareWindow();
    compareWindow.showInactive();
    if (compareWindow.webContents.isLoading()) {
      await new Promise((resolve) => compareWindow.webContents.once('did-finish-load', resolve));
    }
    await wait(800);
    const compareThemeState = await compareWindow.webContents.executeJavaScript(
      "(async () => { const shell = document.querySelector('.compare-shell'); let stateTheme = null; let stateError = null; try { stateTheme = (await window.nyxih.getState()).settings.ui.theme; } catch (error) { stateError = error.message; } return { cls: document.body.className, theme: document.documentElement.dataset.theme, mode: document.documentElement.dataset.mode, stateTheme, stateError, bg: shell ? getComputedStyle(shell).backgroundColor : null, vars: getComputedStyle(document.body).getPropertyValue('--glass').trim() }; })()"
    );
    console.log('COMPARE_THEME_STATE ' + JSON.stringify(compareThemeState));
    compareThemeOk = Boolean(
      compareThemeState.theme === 'amethyst' &&
        compareThemeState.mode === 'dark' &&
        /(?:^|\s)theme-amethyst(?:\s|$)/.test(compareThemeState.cls || '') &&
        compareThemeState.stateTheme === 'amethyst' &&
        compareThemeState.bg &&
        compareThemeState.vars
    );
    compareRuleOk = await compareWindow.webContents.executeJavaScript(
      "(() => { const r = document.querySelector('.brand-rule'); const s = document.querySelector('.compare-shell'); return !!r && !!s && Math.abs(r.getBoundingClientRect().width - (s.getBoundingClientRect().width - 2)) < 4; })()"
    );
    await capture(compareWindow, 'compare-amethyst');
    compareWindow.hide();
    for (const theme of ThemeKit.THEME_IDS) {
      const expected = ThemeKit.resolveTheme(theme, {});
      const classHas = (cls, name) => String(cls || '').split(/\s+/).includes(name);
      await companionWindow.webContents.executeJavaScript(
        `window.nyxih.updateSettings(${JSON.stringify({ ui: { theme, themeRoles: {} } })})`
      );
      showCompanion();
      await wait(350);
      const themeState = await companionWindow.webContents.executeJavaScript(
        `(() => ({
          cls: document.body.className,
          theme: document.documentElement.dataset.theme,
          mode: document.documentElement.dataset.mode,
          bg: getComputedStyle(document.body).getPropertyValue('--bg').trim(),
          panel: getComputedStyle(document.body).getPropertyValue('--surface-panel').trim(),
          title: getComputedStyle(document.body).getPropertyValue('--title').trim()
        }))()`
      );
      const applied =
        themeState.theme === theme &&
        themeState.mode === expected.mode &&
        themeState.bg === expected.vars['--bg'] &&
        themeState.panel === expected.vars['--surface-panel'] &&
        themeState.title === expected.vars['--title'] &&
        (expected.mode === 'light'
          ? classHas(themeState.cls, 'theme-light') && !classHas(themeState.cls, 'theme-dark')
          : classHas(themeState.cls, 'theme-dark') && !classHas(themeState.cls, 'theme-light')) &&
        classHas(themeState.cls, `theme-${theme}`);
      const taskState = tasksWindow && !tasksWindow.isDestroyed()
        ? await tasksWindow.webContents.executeJavaScript(
            `({ cls: document.body.className, theme: document.documentElement.dataset.theme, mode: document.documentElement.dataset.mode })`
          )
        : null;
      const regexState = regexPaletteWindow && !regexPaletteWindow.isDestroyed()
        ? await regexPaletteWindow.webContents.executeJavaScript(
            `({ cls: document.body.className, theme: document.documentElement.dataset.theme, mode: document.documentElement.dataset.mode })`
          )
        : null;
      const taskApplied = Boolean(taskState && classHas(taskState.cls, `theme-${theme}`) && taskState.mode === expected.mode);
      const regexApplied = Boolean(regexState && classHas(regexState.cls, `theme-${theme}`) && regexState.mode === expected.mode);
      themeVariantsOk = themeVariantsOk && Boolean(applied) && Boolean(taskApplied) && Boolean(regexApplied);
      if (!applied || !taskApplied || !regexApplied) {
        console.log('SMOKE_THEME ' + JSON.stringify({ theme, expected: { mode: expected.mode, bg: expected.vars['--bg'], panel: expected.vars['--surface-panel'], title: expected.vars['--title'] }, actual: themeState, taskState, regexState }, null, 2));
      }
      await capture(companionWindow, `theme-${theme}`);
    }
    // Matte role overrides apply through the same resolver.
    const roleOverrides = {
      title: { color: '#7d3a35', intensity: 100 },
      text: { color: '#1b1c1e', intensity: 80 },
      button: { color: '#2b2c2e', intensity: 100 },
      highlight: { color: '#3d4d63', intensity: 50 }
    };
    const roleExpected = ThemeKit.resolveTheme('samaritan', roleOverrides);
    await companionWindow.webContents.executeJavaScript(
      `window.nyxih.updateSettings(${JSON.stringify({ ui: { theme: 'samaritan', themeRoles: roleOverrides } })})`
    );
    showCompanion();
    await wait(550);
    const roleState = await companionWindow.webContents.executeJavaScript(
      `(() => ({
        cls: document.body.className,
        theme: document.documentElement.dataset.theme,
        mode: document.documentElement.dataset.mode,
        title: getComputedStyle(document.body).getPropertyValue('--title').trim(),
        text: getComputedStyle(document.body).getPropertyValue('--text').trim(),
        button: getComputedStyle(document.body).getPropertyValue('--button-bg').trim(),
        buttonFg: getComputedStyle(document.body).getPropertyValue('--button-fg').trim(),
        highlight: getComputedStyle(document.body).getPropertyValue('--highlight').trim(),
        brass: getComputedStyle(document.body).getPropertyValue('--brass').trim()
      }))()`
    );
    themeRoleOk = Boolean(
      roleState.theme === 'samaritan' &&
        roleState.mode === 'light' &&
        /(?:^|\s)theme-light(?:\s|$)/.test(roleState.cls) &&
        roleState.title === roleExpected.vars['--title'] &&
        roleState.text === roleExpected.vars['--text'] &&
        roleState.button === roleExpected.vars['--button-bg'] &&
        roleState.buttonFg === roleExpected.vars['--button-fg'] &&
        roleState.highlight === roleExpected.vars['--highlight'] &&
        roleState.brass === roleExpected.vars['--highlight']
    );
    if (!themeRoleOk) {
      console.log('SMOKE_THEME_ROLE ' + JSON.stringify({ expected: { title: roleExpected.vars['--title'], text: roleExpected.vars['--text'], button: roleExpected.vars['--button-bg'], buttonFg: roleExpected.vars['--button-fg'], highlight: roleExpected.vars['--highlight'] }, actual: roleState }, null, 2));
    }
    await capture(companionWindow, 'theme-samaritan-custom');
    hideCompanion();
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'blue', themeRoles: {} } })"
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
    await checkNoCommunityLinks('note', noteWin);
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

    // The Trade Search contract below starts in PoE 1 mode (then switches to
    // PoE 2 and back). Normalize the profile so it never depends on the user's
    // currently saved game.
    settingsStore.update({ gameProfile: 'poe1', gameProfileAuto: false });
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

    // Saved-search folders: create a folder, save into it from the dialog,
    // add notes to folder/category, then move ordinary searches with both the
    // later-edit dialog and actual drag/drop events. The button must be large
    // enough and its magnifier centered.
    const savedFoldersState = await searchWindow.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const stamp = Date.now().toString(36);
      const debug = {};
      const folderName = 'Smoke Build ' + stamp;
      const categoryName = 'Smoke Gear ' + stamp;
      const searchName = 'Smoke Gear search ' + stamp;
      document.getElementById('new-folder').click();
      document.getElementById('saved-new-folder-name').value = folderName;
      document.getElementById('saved-new-folder-add').click();
      const folder = state.folders.find((entry) => entry.name === folderName);
      debug.folderCreated = Boolean(folder);

      await openSaveDialog();
      document.getElementById('save-dialog-name').value = searchName;
      document.getElementById('save-dialog-folder').value = folder.id;
      document.getElementById('save-dialog-folder').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('save-new-category').click();
      document.getElementById('save-new-category-name').value = categoryName;
      document.getElementById('save-new-category-add').click();
      debug.dialogSelection = saveDialogFolder.value === folder.id && saveDialogCategory.value === categoryName;
      await confirmSaveDialog();
      await wait(60);
      const item = state.saved.find((entry) => entry.name === searchName);
      debug.savedInFolder = Boolean(item && savedFolderId(item) === folder.id && item.category === categoryName);
      debug.hiddenAtRoot = !document.querySelector('[data-saved-row="' + (item && item.id) + '"]');

      state.currentFolderId = folder.id;
      renderSaved();
      await wait(30);
      debug.visibleInFolder = Boolean(item && document.querySelector('[data-saved-row="' + item.id + '"]'));
      const run = item ? document.querySelector('[data-saved-run="' + item.id + '"]') : null;
      const rr = run && run.getBoundingClientRect();
      const sr = run && run.querySelector('svg').getBoundingClientRect();
      debug.runSize = rr ? [Math.round(rr.width), Math.round(rr.height)] : [0, 0];
      debug.runCenterDelta = rr && sr
        ? [
            Math.round(((sr.left + sr.width / 2) - (rr.left + rr.width / 2)) * 100) / 100,
            Math.round(((sr.top + sr.height / 2) - (rr.top + rr.height / 2)) * 100) / 100
          ]
        : null;
      debug.runCentered = Boolean(
        rr && sr &&
        Math.abs((sr.left + sr.width / 2) - (rr.left + rr.width / 2)) <= 1.1 &&
        Math.abs((sr.top + sr.height / 2) - (rr.top + rr.height / 2)) <= 1.1 &&
        rr.width >= 28 && rr.height >= 28 &&
        ['inline-flex', 'flex'].includes(getComputedStyle(run).display)
      );

      const stateForSave = payloadState();
      const moveTarget = await window.nyxih.tradeSearchSave({ name: 'Smoke Move ' + stamp, state: stateForSave });
      const dragTarget = await window.nyxih.tradeSearchSave({ name: 'Smoke Drag ' + stamp, state: stateForSave });
      await refreshSaved();
      state.currentFolderId = '';
      renderSaved();
      await wait(30);
      document.querySelector('[data-saved-row="' + moveTarget.item.id + '"] [data-saved-menu]').click();
      const moveMenuChoice = [...document.querySelectorAll('#saved-item-menu [data-saved-action]')]
        .find((button) => button.dataset.savedAction === 'move');
      debug.menuHasMove = Boolean(moveMenuChoice);
      if (moveMenuChoice) moveMenuChoice.click();
      debug.moveDialogOpen = !savedMoveDialog.hidden;
      savedMoveFolder.value = folder.id;
      savedMoveFolder.dispatchEvent(new Event('change', { bubbles: true }));
      savedMoveCategory.value = categoryName;
      document.getElementById('saved-move-save').click();
      for (let attempt = 0; attempt < 80; attempt += 1) {
        await wait(25);
        const entry = state.saved.find((candidate) => candidate.id === moveTarget.item.id);
        if (entry && entry.category === categoryName && savedFolderId(entry) === folder.id) break;
      }
      let moved = state.saved.find((candidate) => candidate.id === moveTarget.item.id);
      debug.menuMove = Boolean(moved && moved.category === categoryName && savedFolderId(moved) === folder.id);

      // Drag the second search onto a closed folder row (moves into the folder
      // without a category), then inside the folder onto the category group.
      const dragMain = document.querySelector('[data-saved-row="' + dragTarget.item.id + '"] .saved-item-main');
      const folderRow = document.querySelector('[data-open-folder="' + folder.id + '"]');
      let transfer = new DataTransfer();
      dragMain.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      folderRow.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      folderRow.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      dragMain.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      for (let attempt = 0; attempt < 80; attempt += 1) {
        await wait(25);
        const entry = state.saved.find((candidate) => candidate.id === dragTarget.item.id);
        if (entry && !entry.category && savedFolderId(entry) === folder.id) break;
      }
      let dragged = state.saved.find((candidate) => candidate.id === dragTarget.item.id);
      debug.dragToFolder = Boolean(dragged && !dragged.category && savedFolderId(dragged) === folder.id);
      state.currentFolderId = folder.id;
      renderSaved();
      await wait(30);
      const categoryGroup = [...document.querySelectorAll('.saved-group')]
        .find((group) => group.dataset.groupCategory === categoryName);
      const dragMainAgain = document.querySelector('[data-saved-row="' + dragTarget.item.id + '"] .saved-item-main');
      transfer = new DataTransfer();
      dragMainAgain.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      categoryGroup.querySelector('.saved-group-head').dispatchEvent(
        new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer })
      );
      categoryGroup.querySelector('.saved-group-head').dispatchEvent(
        new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer })
      );
      dragMainAgain.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      for (let attempt = 0; attempt < 80; attempt += 1) {
        await wait(25);
        const entry = state.saved.find((candidate) => candidate.id === dragTarget.item.id);
        if (entry && entry.category === categoryName) break;
      }
      dragged = state.saved.find((candidate) => candidate.id === dragTarget.item.id);
      debug.dragToCategory = Boolean(dragged && dragged.category === categoryName && savedFolderId(dragged) === folder.id);

      savedList.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: 80, clientY: 420
      }));
      const contextLabels = [...savedContextMenu.querySelectorAll('.saved-menu-item span')]
        .map((span) => span.textContent.trim());
      debug.contextMenuOpen = !savedContextMenu.hidden;
      debug.contextMenuLabels = contextLabels;
      debug.contextMenuFolderNote = contextLabels.includes('Add note to this folder');
      const contextNewCategory = [...savedContextMenu.querySelectorAll('[data-context-action]')]
        .find((entry) => entry.dataset.contextAction === 'new-category');
      if (contextNewCategory) contextNewCategory.click();
      debug.contextMenuNewCategory = !savedNewCategory.hidden && state.currentFolderId === folder.id;
      savedNewCategory.hidden = true;
      const currentCategoryGroup = [...document.querySelectorAll('.saved-group')]
        .find((group) => group.dataset.groupCategory === categoryName);
      const contextCategoryHead = currentCategoryGroup.querySelector('.saved-group-head');
      contextCategoryHead.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: 80, clientY: 420
      }));
      debug.contextMenuCategoryNote = [...savedContextMenu.querySelectorAll('.saved-menu-item span')]
        .some((span) => span.textContent.trim() === 'Add note to category');
      closeSavedContextMenu();
      savedList.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: 80, clientY: 420
      }));
      const contextNewFolder = [...savedContextMenu.querySelectorAll('[data-context-action]')]
        .find((entry) => entry.dataset.contextAction === 'new-folder');
      if (contextNewFolder) contextNewFolder.click();
      debug.contextMenuNewFolder = !savedNewFolder.hidden && state.currentFolderId === '';
      savedNewFolder.hidden = true;
      state.currentFolderId = folder.id;
      renderSaved();
      debug.folderId = folder.id;
      debug.categoryName = categoryName;
      debug.searchName = searchName;
      debug.stamp = stamp;
      debug.ok = Boolean(
        debug.folderCreated && debug.dialogSelection && debug.savedInFolder && debug.hiddenAtRoot &&
        debug.visibleInFolder && debug.runCentered &&
        debug.menuHasMove && debug.moveDialogOpen && debug.menuMove && debug.dragToFolder && debug.dragToCategory &&
        debug.contextMenuOpen && debug.contextMenuFolderNote && debug.contextMenuNewCategory &&
        debug.contextMenuCategoryNote && debug.contextMenuNewFolder
      );
      return debug;
    })()`);
    searchSavedFoldersOk = Boolean(savedFoldersState.ok);
    if (!searchSavedFoldersOk) console.log('SMOKE_SAVED_FOLDERS ' + JSON.stringify(savedFoldersState, null, 2));

    // Folder/category notes must use the same dedicated note window as saved
    // searches (not an inline dialog). Saving from that window updates the
    // renderer state; existing notes show a tiny Open Note button, never a
    // preview paragraph beneath the name/category.
    const savedNoteDiag = {};
    const noteTrace = (stage, extra = '') => {
      try {
        fs.appendFileSync(
          path.join(SMOKE_DIR, 'smoke-note-trace.log'),
          `${new Date().toISOString()} ${stage}${extra ? ` ${extra}` : ''}\n`
        );
      } catch { /* diagnostic only */ }
    };
    try {
      const folderIdForNote = savedFoldersState.folderId;
      const categoryForNote = savedFoldersState.categoryName;
      const stampForNote = savedFoldersState.stamp;
      const noteWindowInfo = async () =>
        noteWindow && !noteWindow.isDestroyed()
          ? await noteWindow.webContents.executeJavaScript(`({
              eyebrow: document.getElementById('note-eyebrow')?.textContent || '',
              title: document.title,
              value: document.getElementById('note-text')?.textContent || '',
              status: document.getElementById('note-status')?.textContent || ''
            })`)
          : null;
      const clickSaveInNoteWindow = async (text) => {
        await noteWindow.webContents.executeJavaScript(`(() => {
          const field = document.getElementById('note-text');
          field.textContent = ${JSON.stringify(text)};
          field.dispatchEvent(new Event('input', { bubbles: true }));
          document.getElementById('btn-save').click();
          return true;
        })()`);
      };
      noteTrace('folder:click');
      await searchWindow.webContents.executeJavaScript("document.getElementById('folder-note').click(); true");
      noteTrace('folder:clicked');
      await wait(700);
      noteTrace('folder:window-info-start');
      const folderNoteOpen = await noteWindowInfo();
      noteTrace('folder:window-info', JSON.stringify(folderNoteOpen));
      savedNoteDiag.folderWindow = Boolean(
        noteWindow && !noteWindow.isDestroyed() && noteWindow.isVisible() &&
        folderNoteOpen?.eyebrow === 'Folder note' &&
        folderNoteOpen?.title.includes('Folder note') &&
        folderNoteOpen?.value === ''
      );
      noteTrace('folder:save-start');
      await clickSaveInNoteWindow(`Folder note ${stampForNote}`);
      noteTrace('folder:save-clicked');
      for (let attempt = 0; attempt < 80; attempt += 1) {
        await wait(25);
        savedNoteDiag.folderSaved = await searchWindow.webContents.executeJavaScript(
          `folderById(${JSON.stringify(folderIdForNote)})?.note === ${JSON.stringify(`Folder note ${stampForNote}`)}`
        );
        if (savedNoteDiag.folderSaved) break;
      }
      noteTrace('folder:saved', String(savedNoteDiag.folderSaved));

      noteTrace('category:click');
      await searchWindow.webContents.executeJavaScript(`(() => {
        const button = [...document.querySelectorAll('[data-category-note]')]
          .find((entry) => entry.dataset.categoryNote === ${JSON.stringify(categoryForNote)});
        if (button) button.click();
        return Boolean(button);
      })()`);
      noteTrace('category:clicked');
      await wait(500);
      const categoryNoteOpen = await noteWindowInfo();
      noteTrace('category:window-info', JSON.stringify(categoryNoteOpen));
      savedNoteDiag.categoryWindow = Boolean(
        noteWindow && noteWindow.isVisible() && categoryNoteOpen?.eyebrow === 'Category note' &&
        categoryNoteOpen?.title.includes('Category note')
      );
      noteTrace('category:save-start');
      await clickSaveInNoteWindow(`Category note ${stampForNote}`);
      noteTrace('category:save-clicked');
      for (let attempt = 0; attempt < 80; attempt += 1) {
        await wait(25);
        savedNoteDiag.categorySaved = await searchWindow.webContents.executeJavaScript(
          `state.categoryNotes[${JSON.stringify(categoryForNote)}] === ${JSON.stringify(`Category note ${stampForNote}`)}`
        );
        if (savedNoteDiag.categorySaved) break;
      }
      noteTrace('category:saved', String(savedNoteDiag.categorySaved));

      savedNoteDiag.searchItemId = await searchWindow.webContents.executeJavaScript(
        `(state.saved.find((entry) => savedFolderId(entry) === ${JSON.stringify(folderIdForNote)}) || {}).id || ''`
      );
      await searchWindow.webContents.executeJavaScript(
        `window.nyxih.tradeSearchNoteOpen(${JSON.stringify(savedNoteDiag.searchItemId)})`
      );
      noteTrace('search:opened', savedNoteDiag.searchItemId);
      await wait(500);
      const searchNoteOpen = await noteWindowInfo();
      noteTrace('search:window-info', JSON.stringify(searchNoteOpen));
      savedNoteDiag.searchWindow = Boolean(
        noteWindow && noteWindow.isVisible() && searchNoteOpen?.eyebrow === 'Saved search note' &&
        searchNoteOpen?.title.includes('Saved search note')
      );
      noteTrace('search:save-start');
      await clickSaveInNoteWindow(`Saved search note ${stampForNote}`);
      noteTrace('search:save-clicked');
      for (let attempt = 0; attempt < 80; attempt += 1) {
        await wait(25);
        savedNoteDiag.searchSaved = await searchWindow.webContents.executeJavaScript(`(() => {
          const item = state.saved.find((entry) => entry.id === ${JSON.stringify(savedNoteDiag.searchItemId)});
          return Boolean(item && item.note === ${JSON.stringify(`Saved search note ${stampForNote}`)});
        })()`);
        if (savedNoteDiag.searchSaved) break;
      }
      noteTrace('search:saved', String(savedNoteDiag.searchSaved));
      savedNoteDiag.chips = await searchWindow.webContents.executeJavaScript(`(() => {
        const folderChip = document.getElementById('saved-folder-note');
        const categoryChip = document.querySelector('.saved-category-note-btn');
        const itemChip = document.querySelector('[data-saved-open-note="${savedNoteDiag.searchItemId}"]');
        return {
          folder: Boolean(!folderChip.hidden && folderChip.textContent.trim() === 'Open Note' && folderChip.title.includes('Folder note ${stampForNote}')),
          category: Boolean(categoryChip && categoryChip.textContent.trim() === 'Open Note' && categoryChip.title.includes('Category note ${stampForNote}')),
          item: Boolean(itemChip && itemChip.textContent.trim() === 'Open Note' && itemChip.title.includes('Saved search note ${stampForNote}')),
          previewsGone: !document.querySelector('.saved-item-note, .saved-category-note, .saved-folder-note')
        };
      })()`);
      savedNoteDiag.chipsWork = {};
      for (const kind of ['folder', 'category', 'item']) {
        noteTrace('chip:' + kind + ':click');
        if (noteWindow && !noteWindow.isDestroyed()) noteWindow.hide();
        await wait(120);
        await searchWindow.webContents.executeJavaScript(
          kind === 'folder'
            ? "document.getElementById('saved-folder-note').click(); true"
            : kind === 'category'
              ? "document.querySelector('.saved-category-note-btn').click(); true"
              : `document.querySelector('[data-saved-open-note="${savedNoteDiag.searchItemId}"]').click(); true`
        );
        await wait(450);
        const reopened = await noteWindowInfo();
        savedNoteDiag.chipsWork[kind] = Boolean(
          noteWindow && noteWindow.isVisible() &&
          reopened?.eyebrow === (kind === 'folder' ? 'Folder note' : kind === 'category' ? 'Category note' : 'Saved search note')
        );
      }
      searchSavedNoteWindowOk = Boolean(
        savedNoteDiag.folderWindow && savedNoteDiag.folderSaved &&
        savedNoteDiag.categoryWindow && savedNoteDiag.categorySaved &&
        savedNoteDiag.searchWindow && savedNoteDiag.searchSaved &&
        Object.values(savedNoteDiag.chips).every((value) => value === true) &&
        Object.values(savedNoteDiag.chipsWork).every((value) => value === true)
      );
      await capture(searchWindow, 'saved-folders');
      noteTrace('done');
    } catch (error) {
      savedNoteDiag.error = String(error?.stack || error);
      noteTrace('error', String(error?.message || error));
    } finally {
      if (noteWindow && !noteWindow.isDestroyed()) noteWindow.hide();
      noteTrace('finally');
    }
    if (!searchSavedNoteWindowOk) console.log('SMOKE_SAVED_NOTE_WINDOW ' + JSON.stringify(savedNoteDiag, null, 2));

    // Shared folders: creator upload gets a link; folder/category/search notes
    // travel with it; importing makes an editable local copy; creator republish
    // changes the same link; recipient's explicit Update replaces local edits.
    const savedFolderShareState = await searchWindow.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const originalFolderId = ${JSON.stringify(savedFoldersState.folderId)};
      const categoryName = ${JSON.stringify(savedFoldersState.categoryName)};
      const stamp = ${JSON.stringify(savedFoldersState.stamp)};
      const debug = {};
      let folder = folderById(originalFolderId);
      let originalSearch = state.saved.find((entry) => savedFolderId(entry) === originalFolderId);
      state.currentFolderId = originalFolderId;
      renderSaved();
      await wait(30);
      document.getElementById('folder-share').click();
      debug.dialogOpen = !folderShareDialog.hidden && folderShareTitle.textContent.includes(folder.name);
      document.getElementById('folder-share-action').click();
      for (let attempt = 0; attempt < 120; attempt += 1) {
        await wait(25);
        if (state.folderShares[originalFolderId]) break;
      }
      let share = state.folderShares[originalFolderId];
      debug.created = Boolean(share && /^https:\\/\\/services\\.nyxih\\.com\\/s\\/ts_[a-f0-9]{24}$/.test(share.url) && share.editToken.length === 64);
      debug.shareUrlShown = Boolean(share && folderShareUrl.value === share.url && !folderShareCopy.disabled);
      let fetched = share ? await window.nyxih.tradeSearchShareFetch(share.url) : null;
      debug.initialSnapshot = Boolean(
        fetched && fetched.ok && fetched.payload.folder.name === folder.name &&
        fetched.payload.folder.note === 'Folder note ' + stamp &&
        fetched.payload.categories[0].note === 'Category note ' + stamp &&
        fetched.payload.searches.some((entry) => entry.note === 'Saved search note ' + stamp) &&
        fetched.payload.searches.length === 3
      );

      // Creator changes all three note kinds and republishes the same link.
      folder.note = 'Creator note ' + stamp + ' v2';
      state.categoryNotes[categoryName] = 'Creator category ' + stamp + ' v2';
      saveFolderState();
      await window.nyxih.tradeSearchUpdate({ id: originalSearch.id, note: 'Creator search ' + stamp + ' v2' });
      await refreshSaved();
      folder = folderById(originalFolderId);
      renderSaved();
      await wait(25);
      await runFolderShareAction();
      for (let attempt = 0; attempt < 120; attempt += 1) {
        fetched = await window.nyxih.tradeSearchShareFetch(share.url);
        if (fetched.payload?.folder?.note === 'Creator note ' + stamp + ' v2') break;
        await wait(25);
      }
      debug.creatorUpdated = Boolean(
        fetched?.payload?.folder?.note === 'Creator note ' + stamp + ' v2' &&
        fetched.payload.categories[0].note === 'Creator category ' + stamp + ' v2' &&
        fetched.payload.searches.some((entry) => entry.note === 'Creator search ' + stamp + ' v2') &&
        state.folderShares[originalFolderId].url === share.url
      );
      closeFolderShareDialog();

      // Recipient pastes the link: a new editable folder + searches are added.
      openShareImportDialog();
      shareImportUrl.value = share.url;
      await confirmAddSharedFolder();
      await wait(50);
      const importedFolder = state.folders.find((entry) =>
        entry.id !== originalFolderId &&
        state.folderShares[entry.id]?.url === share.url
      );
      debug.imported = Boolean(importedFolder && state.currentFolderId === importedFolder.id);
      debug.noEditKey = Boolean(importedFolder && state.folderShares[importedFolder.id].editToken === '');
      const importedCategory = importedFolder ? categoriesInFolder(importedFolder.id)[0] : '';
      let importedSearch = importedFolder
        ? state.saved.find((entry) => savedFolderId(entry) === importedFolder.id)
        : null;
      debug.notesCopied = Boolean(
        importedFolder && importedFolder.note === 'Creator note ' + stamp + ' v2' &&
        state.categoryNotes[importedCategory] === 'Creator category ' + stamp + ' v2' &&
        importedSearch && importedSearch.note === 'Creator search ' + stamp + ' v2'
      );
      debug.importedEditable = Boolean(importedSearch && importedSearch.name !== originalSearch.name);
      if (importedSearch) {
        await window.nyxih.tradeSearchUpdate({ id: importedSearch.id, name: 'Recipient own ' + stamp });
        await refreshSaved();
      }
      debug.localEditSaved = state.saved.some((entry) => entry.name === 'Recipient own ' + stamp);

      // Creator publishes a final change to the same link.
      folder = folderById(originalFolderId);
      folder.note = 'Creator final note';
      state.categoryNotes[categoryName] = 'Creator final category';
      saveFolderState();
      await window.nyxih.tradeSearchUpdate({ id: originalSearch.id, note: 'Creator search final' });
      await refreshSaved();
      state.currentFolderId = originalFolderId;
      renderSaved();
      openFolderShareDialog(originalFolderId);
      await runFolderShareAction();
      for (let attempt = 0; attempt < 120; attempt += 1) {
        fetched = await window.nyxih.tradeSearchShareFetch(share.url);
        if (fetched.payload?.folder?.note === 'Creator final note') break;
        await wait(25);
      }

      // Recipient explicitly updates: latest structure/notes replace their copy.
      state.currentFolderId = importedFolder.id;
      renderSaved();
      openFolderShareDialog(importedFolder.id);
      const updateConfirm = { shown: false, title: '', className: '' };
      const updateConfirmWatcher = new Promise((resolve) => {
        const deadline = Date.now() + 3000;
        const poll = () => {
          const dialog = document.querySelector('.nyxih-confirm-dialog[open]');
          if (dialog) {
            updateConfirm.shown = true;
            updateConfirm.title = document.getElementById('nyxih-confirm-title')?.textContent || '';
            updateConfirm.className = dialog.className;
            dialog.querySelector('[data-nyxih-confirm="confirm"]')?.click();
            resolve(true);
          } else if (Date.now() > deadline) resolve(false);
          else setTimeout(poll, 25);
        };
        poll();
      });
      const folderShareActionPromise = runFolderShareAction();
      await updateConfirmWatcher;
      await folderShareActionPromise;
      await wait(40);
      debug.updateConfirm = updateConfirm;
      const afterFolder = folderById(importedFolder.id);
      const afterCategory = categoriesInFolder(importedFolder.id)[0];
      const afterSearch = state.saved.find((entry) => savedFolderId(entry) === importedFolder.id);
      debug.recipientUpdated = Boolean(
        afterFolder && afterFolder.note === 'Creator final note' &&
        state.categoryNotes[afterCategory] === 'Creator final category' &&
        afterSearch && afterSearch.note === 'Creator search final'
      );
      debug.localEditReplaced = !state.saved.some((entry) => entry.name === 'Recipient own ' + stamp);
      debug.originalKept = Boolean(
        folderById(originalFolderId)?.note === 'Creator final note' &&
        state.saved.some((entry) => entry.id === originalSearch.id && entry.note === 'Creator search final')
      );
      debug.status = folderShareStatus.textContent;
      debug.updatedTimestamp = Boolean(state.folderShares[importedFolder.id].updatedAt);
      debug.ok = Boolean(
        debug.dialogOpen && debug.created && debug.shareUrlShown && debug.initialSnapshot &&
        debug.creatorUpdated && debug.imported && debug.noEditKey && debug.notesCopied &&
        debug.importedEditable && debug.localEditSaved && debug.recipientUpdated &&
        debug.localEditReplaced && debug.originalKept && debug.updatedTimestamp &&
        debug.updateConfirm?.shown && debug.updateConfirm?.title === 'Update this folder from its shared link?' &&
        debug.updateConfirm?.className === 'nyxih-confirm-dialog'
      );
      closeFolderShareDialog();
      return debug;
    })()`);
    searchSavedFoldersShareOk = Boolean(savedFolderShareState.ok);
    if (!searchSavedFoldersShareOk) console.log('SMOKE_SAVED_FOLDER_SHARE ' + JSON.stringify(savedFolderShareState, null, 2));

    searchCardOk = await searchWindow.webContents.executeJavaScript(`(async () => {
      const sortCalls = [];
      window.serverSortByKey = async (key) => { sortCalls.push(key); return false; };
      window.serverSortByModifier = async () => false;
      const tokenColor = (name) => {
        const probe = document.createElement('span');
        probe.style.color = \`var(\${name})\`;
        document.body.appendChild(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      };
      const expectedRune = tokenColor('--poe-mod-rune');
      const expectedDesecrated = tokenColor('--poe-mod-desecrated');
      const expectedFractured = tokenColor('--poe-mod-fractured');
      const expectedExplicit = tokenColor('--poe-mod-explicit');
      const expectedRare = tokenColor('--poe-rarity-rare');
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
        icon: './assets/nyxih-logo.png',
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
            statId: 'explicit.stat_test_physical',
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
        modDesc === 'dread skewer,kraken song' &&
        modAsc === 'dread skewer,kraken song' &&
        dpsDesc === 'kraken song,dread skewer' &&
        sortCalls[0] === 'stat.explicit.stat_test_physical' &&
        sortCalls[2] === 'dps' &&
        !!document.querySelector('.filters-actions #run-search') &&
        !!document.querySelector('.filters-actions #clear-filters') &&
        !!document.querySelector('.results-head-main #results-count') &&
        !!document.querySelector('.results-head-end #toggle-live') &&
        !!document.querySelector('.results-head-end #open-rapid-buy') &&
        document.getElementById('sort-price') === null &&
        document.getElementById('open-trade') === null &&
        document.getElementById('trade-layout-toggle') === null &&
        document.getElementById('toggle-filters') === null &&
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
        (() => { const el = card.querySelector('[data-mod-key="Adds # to # Lightning Damage"] .ggg-mod-text'); return el && getComputedStyle(el).color === expectedRune; })() &&
        (() => { const el = card.querySelector('[data-mod-key="Bonded: #% increased Ignite Magnitude"] .ggg-mod-text'); return el && getComputedStyle(el).color === expectedRune; })() &&
        (() => { const el = card.querySelector('[data-mod-key="+#% to Chaos Resistance"] .ggg-mod-text'); return el && getComputedStyle(el).color === expectedDesecrated; })() &&
        (() => { const el = card.querySelector('[data-mod-key="+# to maximum Life"] .ggg-mod-text'); return el && getComputedStyle(el).color === expectedFractured; })() &&
        !!card.querySelector('.ggg-grant .ggg-grant-icon') &&
        (card.querySelector('.ggg-grant')?.textContent || '').includes('Impaling Blade') &&
        getComputedStyle(card.querySelector('.ggg-grant .ggg-mod-text')).color === expectedExplicit &&
        card.classList.contains('rarity-frame-rare') &&
        getComputedStyle(card.querySelector('.ggg-title')).color === expectedRare &&
        (() => { const el = card.querySelector('[data-mod-key="Gain # Life per enemy killed"] .ggg-mod-text'); return el && getComputedStyle(el).color === expectedExplicit; })() &&
        getComputedStyle(card.querySelector('.ggg-info')).backgroundColor === 'rgba(0, 0, 0, 0.7)' &&
        getComputedStyle(card.querySelector('.ggg-item')).backgroundColor === 'rgba(0, 0, 0, 0.5)' &&
        getComputedStyle(card.querySelector('.ggg-side')).backgroundColor === 'rgba(0, 0, 0, 0.5)' &&
        getComputedStyle(card).backgroundImage === 'none' &&
        getComputedStyle(card.querySelector('.ggg-side-label')).color === 'rgb(183, 154, 104)' &&
        getComputedStyle(card.querySelector('.ggg-price')).color === 'rgb(169, 156, 128)' &&
        getComputedStyle(card.querySelector('.ggg-listed')).color === 'rgb(196, 172, 131)' &&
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
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'samaritan', themeRoles: {} } })"
    );
    await wait(550);
    // Samaritan is a light theme: the listing card is game UI and must keep the
    // same fixed GGG palette + translucent black fill instead of flipping text
    // and accents to the light theme's dark variants.
    searchCardLightOk = await searchWindow.webContents.executeJavaScript(`(() => {
      const card = document.querySelector('.ggg-card');
      if (!card) return false;
      const title = card.querySelector('.ggg-title');
      const mod = card.querySelector('[data-mod-key="Gain # Life per enemy killed"] .ggg-mod-text') || card.querySelector('.ggg-mod .ggg-mod-text');
      const price = card.querySelector('.ggg-price');
      const label = card.querySelector('.ggg-side-label');
      const listed = card.querySelector('.ggg-listed');
      const cs = (el) => (el ? getComputedStyle(el) : null);
      return cs(card.querySelector('.ggg-info'))?.backgroundColor === 'rgba(0, 0, 0, 0.7)' &&
        cs(card.querySelector('.ggg-item'))?.backgroundColor === 'rgba(0, 0, 0, 0.5)' &&
        cs(card.querySelector('.ggg-side'))?.backgroundColor === 'rgba(0, 0, 0, 0.5)' &&
        cs(card).backgroundImage === 'none' &&
        cs(title)?.color === 'rgb(252, 223, 84)' &&
        cs(mod)?.color === 'rgb(140, 140, 232)' &&
        cs(label)?.color === 'rgb(183, 154, 104)' &&
        cs(price)?.color === 'rgb(169, 156, 128)' &&
        cs(listed)?.color === 'rgb(196, 172, 131)';
    })()`);
    await capture(searchWindow, 'search-card-samaritan');
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'blue', themeRoles: {} } })"
    );
    await wait(350);
      await searchWindow.webContents.executeJavaScript(`(() => {
        document.querySelectorAll('.is-demo-hover').forEach((el) => el.classList.remove('is-demo-hover'));
      })()`);
    }

    // Live PoE2 fetch shape (saved response): GGG now puts stat lines such as
    // "Recovers {0} Mana every {1} Seconds" in properties with typed values.
    // Trade Search must evaluate them like the official site, omit the usage
    // hint, and keep Corruption then flavour text after the mods.
    {
      const laviangaItem = JSON.parse(
        fs.readFileSync(
          path.join(app.getAppPath(), 'test', 'fixtures', 'trade2-templated-lavianga-item.json'),
          'utf8'
        )
      );
      const laviangaListings = await searchService.mapFetchedListings(
        {
          result: [
            {
              id: 'smoke-lavianga',
              listing: {
                price: { amount: 1, currency: 'divine', type: '~price' },
                account: { name: 'SmokeSeller#1234' },
                indexed: new Date().toISOString()
              },
              item: laviangaItem
            }
          ]
        },
        {
          normalized: 'poe2',
          league: 'Conquerors of Wraeclast',
          cacheDir: path.join(app.getPath('userData'), 'cache')
        }
      );
      const templatedState = await searchWindow.webContents.executeJavaScript(`(() => {
        renderResults({
          id: 'templated-flask-test',
          total: 1,
          url: 'https://example.test',
          travelReady: 1,
          listings: ${JSON.stringify(laviangaListings)}
        });
        const card = document.querySelector('.ggg-card');
        if (!card) return { card: false };
        const text = card.innerText;
        const mods = card.querySelector('.ggg-mods');
        const corrupt = card.querySelector('.ggg-corrupt');
        const flavour = card.querySelector('.ggg-flavour');
        const follows = (later, earlier) =>
          Boolean(earlier && later && (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING));
        return {
          card: true,
          props: [...card.querySelectorAll('.ggg-prop-line')].map((el) => el.textContent.trim()),
          augmented: [...card.querySelectorAll('.ggg-prop-line .ggg-val-aug')].map((el) => el.textContent),
          noTokens: !/\\{\\d+\\}/.test(text),
          noUsageHint: !text.includes('Right click to drink'),
          mods: Boolean(mods),
          corrupted: corrupt?.textContent.trim() || '',
          flavour: flavour?.textContent || '',
          order: follows(corrupt, mods) && follows(flavour, corrupt) && follows(card.querySelector('.ggg-buyout'), flavour),
          title: card.querySelector('.ggg-title')?.textContent.trim() || ''
        };
      })()`);
      searchTemplatedCardOk = Boolean(
        templatedState.card &&
          templatedState.title === "Lavianga's Spirits" &&
          JSON.stringify(templatedState.props) ===
            JSON.stringify([
              'Recovers 41 Mana every 2 Seconds',
              'Consumes 10 of 75 Charges on use',
              'Currently has 0 Charges'
            ]) &&
          JSON.stringify(templatedState.augmented) === JSON.stringify(['41']) &&
          templatedState.noTokens &&
          templatedState.noUsageHint &&
          templatedState.mods &&
          templatedState.corrupted === 'Corrupted' &&
          templatedState.flavour.includes('How do I cope with what I witnessed on Wraeclast?') &&
          templatedState.flavour.includes('former advisor to Kaom') &&
          templatedState.order
      );
      if (!searchTemplatedCardOk) {
        console.log('SMOKE_SEARCH_TEMPLATED_CARD ' + JSON.stringify(templatedState, null, 2));
      }
      await wait(350);
      await capture(searchWindow, 'search-card-templated-flask');
    }

    // Let the initial filter/leagues load finish before driving the busy UI.
    // The official filter/stat metadata is a network read on a cold process;
    // allow it to settle before driving the activity UI.
    for (let attempt = 0; attempt < 300; attempt++) {
      const ready = await searchWindow.webContents.executeJavaScript(
        "document.getElementById('search-activity').hidden && !document.querySelector('.search-loading') && !document.getElementById('run-search').disabled && !document.querySelector('.pane-empty')"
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
    // Bring the search window forward first: the autocomplete deliberately
    // drops stale results when its input is not the active element, and earlier
    // smoke steps may leave another window focused.
    searchWindow.focus();
    await wait(250);
    searchOtherHintOk = await searchWindow.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const input = document.getElementById('query-name');
      window.focus();
      input.focus();
      input.value = 'rain of blades';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      let ok = false;
      let lastText = '';
      for (let i = 0; i < 80; i += 1) {
        await wait(120);
        if (document.activeElement !== input) {
          window.focus();
          input.focus();
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const box = document.getElementById('item-suggestions');
        lastText = box?.textContent || '';
        ok = Boolean(box && !box.hidden &&
          lastText.includes('No match in Path of Exile 1') &&
          lastText.includes('Found in Path of Exile 2') &&
          lastText.includes('Rain of Blades'));
        if (ok) break;
      }
      if (!ok) console.log('SMOKE_SEARCH_OTHER_HINT_TEXT ' + JSON.stringify({ text: lastText }));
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
      for (let i = 0; i < 80 && label() !== 'Path of Exile 2'; i += 1) await wait(120);
      for (let i = 0; i < 120 && document.querySelector('.pane-empty'); i += 1) await wait(100);
      await wait(500);
      const input = document.getElementById('query-name');
      input.focus();
      input.value = 'rain of blades';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const box = document.getElementById('item-suggestions');
      const league = document.getElementById('query-league');
      const uncutItems = await window.nyxih.tradeSearchSuggest('uncut spirit gem');
      const uncutOk = (uncutItems || []).some((item) => item.name === 'Uncut Spirit Gem (Level 4)');
      let names = [];
      let ok = false;
      for (let i = 0; i < 50; i += 1) {
        await wait(120);
        names = [...(box?.querySelectorAll('[data-item-name]') || [])].map((button) => button.dataset.itemName);
        ok = label() === 'Path of Exile 2' &&
          names.includes('Rain of Blades') &&
          uncutOk &&
          !(box?.textContent || '').includes('Found in Path of Exile 1') &&
          Boolean(league && league.options.length > 0);
        if (ok) break;
      }
      if (!ok) console.log('SMOKE_SEARCH_PROFILE_TEXT ' + JSON.stringify({ label: label(), names, uncutOk, leagues: league ? league.options.length : 0 }));
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (box) box.hidden = true;
      return ok;
    })()`);
    // Cross-game Builds import: a PoE1 query sent while the already-open
    // Trade Search is on PoE2 must switch the whole window (header, league,
    // metatable and subsequent Search endpoint) to PoE1. Stub only the network
    // call so this remains deterministic while exercising the real payload path.
    {
      const originalSearch = searchService.search;
      let captured = null;
      let stateReplay = null;
      searchService.search = async (params) => {
        captured = params;
        return {
          id: 'smoke-cross-game-import',
          total: 0,
          idsTotal: 0,
          nextOffset: 0,
          url: 'https://example.test/smoke-cross-game-import',
          league: params.league,
          game: params.game,
          listings: [],
          whisperReady: 0,
          travelReady: 0
        };
      };
      try {
        // State broadcasts also happen for unrelated changes. Replaying the
        // unchanged Settings profile here used to pull the imported search back
        // to PoE2 depending on broadcast timing; keep that race under test.
        stateReplay = setInterval(() => {
          if (searchWindow && !searchWindow.isDestroyed()) {
            searchWindow.webContents.send('nyxih:state', snapshot());
          }
        }, 100);
        searchWindow.webContents.send('nyxih:trade-search:open', {
          queryBody: {
            query: {
              status: { option: 'available' },
              filters: {
                type_filters: {
                  filters: { category: { option: 'accessory.ring' }, rarity: { option: 'rare' } }
                }
              },
              stats: []
            },
            sort: { price: 'asc' }
          },
          league: 'Covens',
          game: 'poe1',
          label: 'Smoke cross-game Builds import'
        });
        const view = await searchWindow.webContents.executeJavaScript(`(async () => {
          const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
          const label = () => document.getElementById('search-game-label')?.textContent || '';
          for (let i = 0; i < 100 && label() !== 'Path of Exile 1'; i += 1) await wait(100);
          await wait(650);
          const league = document.getElementById('query-league');
          const fields = [...document.querySelectorAll('#filters-groups select, #filters-groups input')];
          const category = fields.find((field) => [...(field.options || [])].some((option) => option.value === 'accessory.ring'));
          return {
            label: label(),
            title: document.title,
            league: league?.value || '',
            leagueOptions: [...(league?.options || [])].map((option) => option.value),
            category: category?.value || '',
            error: document.querySelector('.search-error:not([hidden])')?.textContent || '',
            noListings: document.getElementById('results')?.textContent || ''
          };
        })()`);
        clearInterval(stateReplay);
        searchBuildsGameImportOk = Boolean(
          view.label === 'Path of Exile 1' &&
            view.title.includes('Path of Exile 1') &&
            view.league === 'Covens' &&
            view.category === 'accessory.ring' &&
            !view.error &&
            captured?.game === 'poe1' &&
            captured?.league === 'Covens'
        );
        if (!searchBuildsGameImportOk) {
          console.log('SMOKE_SEARCH_BUILDS_IMPORT ' + JSON.stringify({ view, capturedGame: captured?.game, capturedLeague: captured?.league }));
        }
      } finally {
        if (stateReplay) clearInterval(stateReplay);
        searchService.search = originalSearch;
      }
    }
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

    const rapidSmokeListings = Array.from({ length: 3 }, (_, index) => ({
      id: `smoke-rapid-${index + 1}`,
      name: index === 0 ? 'Smoke Breach Tablet' : `Smoke Tablet ${index + 1}`,
      typeLine: 'Breach Tablet',
      baseType: 'Breach Tablet',
      rarity: index === 0 ? 'rare' : 'normal',
      account: `SmokeSeller${index + 1}`,
      hideoutToken: index < 2 ? `smoke-token-${index + 1}` : '',
      mods: [{ statId: 'explicit.stat_smoke_pack', text: '32% increased Pack Size' }],
      preview: { properties: [] }
    }));
    await openRapidBuyWindow({
      listings: rapidSmokeListings,
      stats: [{ id: 'explicit.stat_smoke_pack', text: '#% increased Pack Size' }],
      label: 'Smoke Rapid Buy',
      total: 42,
      ignoredAccounts: [],
      game: 'poe1',
      league: 'Smoke League',
      url: 'https://example.invalid/trade'
    });
    let rapidRows = 0;
    const rapidStarted = Date.now();
    while (Date.now() - rapidStarted < 5000) {
      try {
        rapidRows = await rapidBuyWindow.webContents.executeJavaScript(
          "document.querySelectorAll('.rb-row').length"
        );
      } catch {
        rapidRows = 0;
      }
      if (rapidRows >= 3) break;
      await wait(100);
    }
    const rapidState = rapidBuyWindow && !rapidBuyWindow.isDestroyed()
      ? await rapidBuyWindow.webContents.executeJavaScript(`({
          rows: document.querySelectorAll('.rb-row').length,
          first: document.querySelector('.rb-row .rb-name')?.textContent.trim() || '',
          firstTitle: document.querySelector('.rb-row .rb-name')?.getAttribute('title') || '',
          actionButtons: document.querySelectorAll('.rb-row .rb-action').length,
          headerLabels: [...document.querySelectorAll('.rb-head-actions button')].map((node) => node.getAttribute('aria-label')),
          visibleButtonText: [...document.querySelectorAll('.rb-head-actions button, .rb-row .rb-action')]
            .map((node) => node.textContent.trim())
            .filter(Boolean),
          regexPresent: Boolean(document.querySelector('.rb-row .rb-highlight')?.dataset.rbRegex),
          disabledTravel: document.querySelectorAll('.rb-travel:disabled').length,
          statusText: document.getElementById('rb-sub')?.textContent.trim() || '',
          statusRole: document.getElementById('rb-sub')?.getAttribute('role') || '',
          statusHeight: Math.round(document.getElementById('rb-sub')?.getBoundingClientRect().height || 0),
          homeBeforeRefresh: (() => {
            const ids = [...document.querySelectorAll('.rb-head-actions button')].map((node) => node.id);
            const home = ids.indexOf('rb-home');
            return home >= 0 && ids[home + 1] === 'rb-refresh';
          })(),
          headerFits: (() => {
            const title = document.querySelector('.rb-title');
            const actions = document.querySelector('.rb-head-actions');
            const head = document.querySelector('.rb-head');
            return Boolean(
              title && actions && head &&
              title.scrollWidth <= title.clientWidth + 1 &&
              title.getBoundingClientRect().right <= actions.getBoundingClientRect().left + 0.5 &&
              actions.getBoundingClientRect().right <= head.getBoundingClientRect().right + 0.5
            );
          })()
        })`)
      : { rows: 0 };
    rapidBuySmokeOk =
      rapidState.rows === 3 &&
      rapidState.first === 'Smoke Breach Tablet' &&
      rapidState.firstTitle === 'Smoke Breach Tablet' &&
      rapidState.actionButtons === 6 &&
      rapidState.headerLabels.includes('Refresh listings') &&
      rapidState.headerLabels.includes('Open in Trade Search') &&
      rapidState.headerLabels.includes('Close Rapid Buy') &&
      rapidState.visibleButtonText.length === 0 &&
      rapidState.regexPresent &&
      rapidState.disabledTravel === 1 &&
      rapidState.statusText.length > 0 &&
      !/Search:/i.test(rapidState.statusText) &&
      !rapidState.statusText.includes('Smoke Rapid Buy') &&
      rapidState.statusRole === 'status' &&
      rapidState.statusHeight > 0 &&
      rapidState.homeBeforeRefresh &&
      rapidState.headerFits === true;
    if (rapidBuyWindow && !rapidBuyWindow.isDestroyed()) {
      await capture(rapidBuyWindow, 'rapid-buy');
    }
    console.log('SMOKE_RAPID_BUY', rapidState);
    // Exercise the real Home click through the renderer/preload IPC. SMOKE
    // short-circuits the native focus/chat input in main and counts the one
    // /hideout dispatch instead, so no game input is sent by the smoke.
    rapidBuyHomeSmokeAttempts = 0;
    const rapidHomeClicked = rapidBuyWindow && !rapidBuyWindow.isDestroyed()
      ? await rapidBuyWindow.webContents.executeJavaScript(
          "(() => { const button = document.getElementById('rb-home'); if (!button) return false; button.click(); return true; })()"
        )
      : false;
    let rapidHomeHidden = false;
    for (let attempt = 0; attempt < 40 && !rapidHomeHidden; attempt += 1) {
      rapidHomeHidden =
        !rapidBuyWindow || rapidBuyWindow.isDestroyed() || !rapidBuyWindow.isVisible();
      if (!rapidHomeHidden) await wait(25);
    }
    if (!rapidHomeClicked || !rapidHomeHidden || rapidBuyHomeSmokeAttempts !== 1) {
      rapidBuySmokeOk = false;
    }
    console.log('SMOKE_RAPID_BUY_HOME', {
      clicked: rapidHomeClicked,
      hidden: rapidHomeHidden,
      attempts: rapidBuyHomeSmokeAttempts
    });
    closeRapidBuyWindow({ focusGame: false });
    await wait(200);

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

    // War Atlas: the rail button must open the standalone window, IPC must
    // return the deterministic smoke readings, and both the map and ranking
    // tabs must render without a network call.
    const railWarAtlasClicked = await companionWindow.webContents.executeJavaScript(`(() => {
      const button = document.getElementById('rail-war-atlas');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    if (railWarAtlasClicked) {
      const started = Date.now();
      while (Date.now() - started < 7000 && (!warAtlasWindow || warAtlasWindow.isDestroyed())) {
        await wait(100);
      }
    }
    if (!warAtlasWindow || warAtlasWindow.isDestroyed()) {
      console.log('SMOKE_WAR_ATLAS missing window', { railWarAtlasClicked });
    } else {
      const started = Date.now();
      let warAtlasNodes = 0;
      while (Date.now() - started < 7000) {
        try {
          warAtlasNodes = await warAtlasWindow.webContents.executeJavaScript(
            "document.querySelectorAll('#wa-map .wa-node').length"
          );
        } catch {
          warAtlasNodes = 0;
        }
        if (warAtlasNodes > 0) break;
        await wait(100);
      }
      const accountStarted = Date.now();
      while (Date.now() - accountStarted < 3000) {
        const detected = await warAtlasWindow.webContents.executeJavaScript(
          "document.getElementById('wa-account')?.value || ''"
        );
        if (detected) break;
        await wait(100);
      }
      const warAtlasInitial = await warAtlasWindow.webContents.executeJavaScript(`({
        nodes: document.querySelectorAll('#wa-map .wa-node').length,
        factions: document.querySelectorAll('[data-faction-card]').length,
        updated: document.getElementById('wa-updated')?.textContent || '',
        ranking: !!document.querySelector('[data-view-tab="ranking"]'),
        variantTag: document.getElementById('wa-variant-select')?.tagName || '',
        variantOptions: document.querySelectorAll('#wa-variant-select option').length,
        live: document.querySelector('#wa-live .wa-live-text')?.textContent || '',
        autoChecked: Boolean(document.getElementById('wa-account-auto')?.checked),
        account: document.getElementById('wa-account')?.value || '',
        accountReadOnly: Boolean(document.getElementById('wa-account')?.readOnly),
        timelineLabel: document.querySelector('#wa-timeline .wa-eyebrow')?.textContent || '',
        timelineCount: document.getElementById('wa-timeline-count')?.textContent || '',
        underAttackNodes: document.querySelectorAll('#wa-map .wa-node.is-attacked').length,
        attackEdges: document.querySelectorAll('#wa-map .wa-edge.is-attack').length,
        indexLabels: document.querySelectorAll('#wa-map .wa-node-index').length,
        progressRings: document.querySelectorAll('#wa-map .wa-node-progress').length,
        progressTracks: document.querySelectorAll('#wa-map .wa-node-progress-track').length,
        labelsInsideDots: (() => {
          const labels = [...document.querySelectorAll('#wa-map .wa-node-index')].map((el) => el.getBoundingClientRect());
          const dots = [...document.querySelectorAll('#wa-map .wa-node-dot')].map((el) => el.getBoundingClientRect());
          return labels.filter((label) => dots.some((dot) =>
            label.left >= dot.left && label.right <= dot.right && label.top >= dot.top && label.bottom <= dot.bottom
          )).length;
        })(),
        labelWidth: (() => {
          const label = document.querySelector('#wa-map .wa-node-index');
          return label ? label.getBoundingClientRect().width : 0;
        })(),
        dotWidth: (() => {
          const dot = document.querySelector('#wa-map .wa-node-dot');
          return dot ? dot.getBoundingClientRect().width : 0;
        })()
      })`);
      await capture(warAtlasWindow, 'war-atlas-map');
      await warAtlasWindow.webContents.executeJavaScript(
        "(() => { for (let i = 0; i < 3; i += 1) document.getElementById('wa-zoom-in')?.click(); return true; })()"
      );
      await wait(250);
      const warAtlasZoom = await warAtlasWindow.webContents.executeJavaScript(`({
        labels: document.querySelectorAll('#wa-map .wa-node-index').length,
        labelsInsideDots: (() => {
          const labels = [...document.querySelectorAll('#wa-map .wa-node-index')].map((el) => el.getBoundingClientRect());
          const dots = [...document.querySelectorAll('#wa-map .wa-node-dot')].map((el) => el.getBoundingClientRect());
          return labels.filter((label) => dots.some((dot) =>
            label.left >= dot.left && label.right <= dot.right && label.top >= dot.top && label.bottom <= dot.bottom
          )).length;
        })(),
        labelWidth: (() => {
          const label = document.querySelector('#wa-map .wa-node-index');
          return label ? label.getBoundingClientRect().width : 0;
        })(),
        dotWidth: (() => {
          const dot = document.querySelector('#wa-map .wa-node-dot');
          return dot ? dot.getBoundingClientRect().width : 0;
        })()
      })`);
      await capture(warAtlasWindow, 'war-atlas-zoom');
      await warAtlasWindow.webContents.executeJavaScript(
        "(() => { const r = document.getElementById('wa-timeline-range'); if (!r) return false; r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true })); return true; })()"
      );
      let warAtlasLive = null;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await wait(100);
        warAtlasLive = await warAtlasWindow.webContents.executeJavaScript(`({
          isHistory: document.getElementById('wa-timeline')?.classList.contains('is-history') || false,
          current: document.getElementById('wa-timeline-current')?.textContent || '',
          timelineDisabled: Boolean(document.getElementById('wa-timeline-range')?.disabled),
          indexLabels: document.querySelectorAll('#wa-map .wa-node-index').length,
          progressRings: document.querySelectorAll('#wa-map .wa-node-progress').length
        })`);
        if (warAtlasLive.isHistory) break;
      }
      await capture(warAtlasWindow, 'war-atlas-history-drag');
      await warAtlasWindow.webContents.executeJavaScript(
        "document.getElementById('wa-timeline-latest')?.click(); true"
      );
      await wait(200);
      await warAtlasWindow.webContents.executeJavaScript(
        "document.querySelector('[data-view-tab=\"ranking\"]').click(); true"
      );
      await wait(300);
      const warAtlasRanking = await warAtlasWindow.webContents.executeJavaScript(`({
        rows: document.querySelectorAll('#wa-ranking-body tbody tr').length,
        tabs: document.querySelectorAll('[data-ranking-tab]').length,
        heading: document.querySelector('#wa-ranking-body h2')?.textContent || ''
      })`);
      await capture(warAtlasWindow, 'war-atlas-ranking');
      warAtlasOk =
        warAtlasInitial.nodes === 6 &&
        warAtlasInitial.factions === 3 &&
        warAtlasInitial.ranking &&
        warAtlasInitial.variantTag === 'SELECT' &&
        warAtlasInitial.variantOptions === 4 &&
        warAtlasInitial.updated.includes('Updated') &&
        warAtlasInitial.live === 'Live' &&
        warAtlasInitial.autoChecked &&
        Boolean(warAtlasInitial.account) &&
        warAtlasInitial.accountReadOnly &&
        /7-day history/i.test(warAtlasInitial.timelineLabel) &&
        /hourly/i.test(warAtlasInitial.timelineCount) &&
        warAtlasInitial.underAttackNodes === 1 &&
        warAtlasInitial.attackEdges === 2 &&
        warAtlasInitial.indexLabels === 6 &&
        warAtlasInitial.labelsInsideDots === 6 &&
        warAtlasInitial.progressRings === 6 &&
        warAtlasInitial.progressTracks === 6 &&
        warAtlasInitial.labelWidth > 0 &&
        warAtlasInitial.dotWidth > 0 &&
        warAtlasZoom.labels === 6 &&
        warAtlasZoom.labelsInsideDots === 6 &&
        Math.abs(warAtlasZoom.labelWidth - warAtlasInitial.labelWidth) <= 2 &&
        Math.abs(warAtlasZoom.dotWidth - warAtlasInitial.dotWidth) <= 2 &&
        warAtlasLive.isHistory &&
        /Hour 1 of 7/i.test(warAtlasLive.current) &&
        !warAtlasLive.timelineDisabled &&
        warAtlasLive.indexLabels === 6 &&
        warAtlasLive.progressRings === 6 &&
        warAtlasRanking.rows === 3 &&
        warAtlasRanking.tabs === 4;
      console.log('SMOKE_WAR_ATLAS', { warAtlasInitial, warAtlasZoom, warAtlasLive, warAtlasRanking, warAtlasOk });
      closeWarAtlasWindow();
      await wait(300);
    }

    // Builds: the rail button opens the standalone PoB viewer, a raw XML
    // import travels through the real preload/IPC decoder, and presets, items,
    // gems, tree summary and notes all render from the imported build.
    let savedBuildLibrary = null;
    let pobSmokeXml = '';
    try {
      const pobSmokeDocs = path.join(app.getAppPath(), '.smoke', 'pob-smoke-documents');
      const pobSmokeBuilds = path.join(pobSmokeDocs, 'Path of Building (PoE2)', 'Builds');
      fs.mkdirSync(pobSmokeBuilds, { recursive: true });
      const pobSmokeXmlRaw = fs.readFileSync(
        path.join(app.getAppPath(), 'test', 'fixtures', 'pob-smoke.xml'),
        'utf8'
      );
      // Give the active Endgame spec real WeaponSet1/2/3 child lists from
      // nodes already in its combined allocation. The union/count is unchanged,
      // but the viewer must now paint and label those branches by set.
      pobSmokeXml = pobSmokeXmlRaw.replace(
        ' masteryEffects="{5,77},{18,88}" />',
        ' masteryEffects="{5,77},{18,88}"><URL></URL><WeaponSet1 nodes="11275,11433" /><WeaponSet2 nodes="25162,33452" /><WeaponSet3 nodes="1200" /></Spec>'
      );
      const pobSmokeFirst = path.join(pobSmokeBuilds, 'Shadow \u00b7 Cluster Trap.xml');
      const pobSmokeSecond = path.join(pobSmokeBuilds, 'Leveling Plan.xml');
      fs.writeFileSync(pobSmokeFirst, pobSmokeXml, 'utf8');
      const pobMasterXml = pobSmokeXml
        .replace('ascendClassName="None"', 'ascendClassName="Master at Arms"')
        .replace(
          '<Slot name="Weapon 1 Swap" itemId="0" />',
          '<Slot name="Weapon 1 Swap" itemId="0" />\n      <Slot name="Weapon 1 Set 3" itemId="1" />'
        );
      fs.writeFileSync(pobSmokeSecond, pobMasterXml, 'utf8');
      const pobNow = new Date();
      fs.utimesSync(pobSmokeFirst, pobNow, new Date(pobNow.getTime() + 2000));
      fs.utimesSync(pobSmokeSecond, pobNow, new Date(pobNow.getTime() - 60000));
      process.env.NYXIH_POB_DOCUMENTS_DIR = pobSmokeDocs;
      savedBuildLibrary = await companionWindow.webContents.executeJavaScript(`
        (() => {
          const keys = ['nyxih.pobBuilds.v1', 'nyxih.pobBuilds.selected',
            'nyxih.pobLibrary.lastSelected', 'nyxih.pobBuilds.game',
            'nyxih.pobBuilds.lastByGame', 'nyxih.builds.treeHoverSimilar'];
          return Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]));
        })()
      `);
      console.log('SMOKE_BUILDS_LIBRARY saved', Array.isArray(JSON.parse(savedBuildLibrary?.['nyxih.pobBuilds.v1'] || '[]'))
        ? JSON.parse(savedBuildLibrary?.['nyxih.pobBuilds.v1'] || '[]').length
        : -1);
      await companionWindow.webContents.executeJavaScript(
        "localStorage.removeItem('nyxih.pobBuilds.v1'); localStorage.removeItem('nyxih.pobBuilds.selected'); localStorage.removeItem('nyxih.pobLibrary.lastSelected'); localStorage.removeItem('nyxih.pobBuilds.game'); localStorage.removeItem('nyxih.pobBuilds.lastByGame'); localStorage.removeItem('nyxih.builds.treeHoverSimilar'); true"
      );
    } catch (error) {
      console.log('SMOKE_BUILDS fixture setup failed', error?.message || String(error));
    }
    const railBuildsClicked = await companionWindow.webContents.executeJavaScript(`(async () => {
      const button = document.getElementById('rail-builds');
      if (!button) return false;
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 180));
      const planning = document.getElementById('view-planning');
      const builds = planning?.querySelector('[data-planning-open="builds"]');
      const atlas = planning?.querySelector('[data-planning-open="atlas"]');
      const result = { planning: Boolean(planning && !planning.hidden), builds: Boolean(builds), atlas: Boolean(atlas) };
      builds?.click();
      return result;
    })()`);
    if (railBuildsClicked) {
      const started = Date.now();
      while (Date.now() - started < 7000 && (!buildsWindow || buildsWindow.isDestroyed())) {
        await wait(100);
      }
    }
    if (!buildsWindow || buildsWindow.isDestroyed()) {
      console.log('SMOKE_BUILDS missing window', { railBuildsClicked });
    } else {
      const started = Date.now();
      let buildsReady = false;
      while (Date.now() - started < 7000) {
        try {
          buildsReady = await buildsWindow.webContents.executeJavaScript(
            "Boolean(document.getElementById('pb-import-open'))"
          );
        } catch {
          buildsReady = false;
        }
        if (buildsReady) break;
        await wait(100);
      }
      if (!buildsReady) {
        console.log('SMOKE_BUILDS renderer did not become ready');
      } else {
        try {
          await buildsWindow.webContents.executeJavaScript(`(() => {
            for (const key of ['nyxih.pobBuilds.v1', 'nyxih.pobBuilds.selected',
              'nyxih.pobLibrary.lastSelected', 'nyxih.pobBuilds.game',
              'nyxih.pobBuilds.lastByGame', 'nyxih.builds.treeHoverSimilar']) localStorage.removeItem(key);
            return true;
          })()`);
          await new Promise((resolve) => {
            const done = () => {
              clearTimeout(fallback);
              resolve();
            };
            const fallback = setTimeout(done, 5000);
            buildsWindow.webContents.once('did-finish-load', done);
            buildsWindow.webContents.reload();
          });
          const resetStarted = Date.now();
          let resetReady = false;
          while (Date.now() - resetStarted < 7000 && !resetReady) {
            await wait(100);
            try {
              resetReady = await buildsWindow.webContents.executeJavaScript(
                "Boolean(document.getElementById('pb-import-open'))"
              );
            } catch {
              resetReady = false;
            }
          }
        } catch (error) {
          console.log('SMOKE_BUILDS library reset failed', error?.message || String(error));
        }
        let pobAutoTitle = '';
        const pobAutoStarted = Date.now();
        while (Date.now() - pobAutoStarted < 8000 && !pobAutoTitle) {
          await wait(120);
          try {
            pobAutoTitle = await buildsWindow.webContents.executeJavaScript(
              "document.querySelector('#pb-pob-select')?.selectedOptions[0]?.textContent.trim() || ''"
            );
          } catch {
            pobAutoTitle = '';
          }
        }
        const buildsPobAuto = await buildsWindow.webContents.executeJavaScript(`({
          title: document.querySelector('#pb-pob-select')?.selectedOptions[0]?.textContent.trim() || '',
          hasBigTitle: Boolean(document.querySelector('.pb-build-title')),
          toolbarButtons: [...document.querySelectorAll('.pb-pobbar .pb-btn')].map((button) => button.textContent.trim()),
          singleLine: (() => {
            const bar = document.querySelector('.pb-pobbar');
            if (!bar) return false;
            const tops = [...bar.children].map((child) => Math.round(child.getBoundingClientRect().top));
            return tops.length >= 4 && new Set(tops).size === 1;
          })(),
          savedOptions: document.querySelectorAll('#pb-pob-select option[value^="pob:"]').length,
          optionLabels: [...document.querySelectorAll('#pb-pob-select option')].map((option) => option.textContent.trim()),
          statRows: document.querySelectorAll('.pb-side-stat').length,
          sideLabel: document.querySelector('.pb-stats-side')?.getAttribute('aria-label') || '',
          hasSavedList: Boolean(document.getElementById('pb-build-list'))
        })`);
        let pobSwitched = false;
        try {
          pobSwitched = await buildsWindow.webContents.executeJavaScript(`(() => {
            const select = document.getElementById('pb-pob-select');
            if (!select) return false;
            const option = [...select.options].find((entry) => entry.textContent.includes('Leveling Plan'));
            if (!option) return false;
            select.value = option.value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
          })()`);
        } catch {
          pobSwitched = false;
        }
        let pobSwitchTitle = '';
        let buildsWeaponTabs = null;
        let buildsWeaponTabsBack = null;
        if (pobSwitched) {
          const switchedStarted = Date.now();
          while (Date.now() - switchedStarted < 2500 && pobSwitchTitle !== 'Leveling Plan') {
            await wait(100);
            try {
              pobSwitchTitle = await buildsWindow.webContents.executeJavaScript(
                "document.querySelector('#pb-pob-select')?.selectedOptions[0]?.textContent.trim() || ''"
              );
            } catch {
              pobSwitchTitle = '';
            }
          }
          if (pobSwitchTitle === 'Leveling Plan') {
            buildsWeaponTabs = await buildsWindow.webContents.executeJavaScript(`(() => {
              const tabs = [...document.querySelectorAll('#pb-main [data-weapon-set]')];
              const third = tabs.find((tab) => tab.dataset.weaponSet === '3');
              const before = { tabCount: tabs.length, thirdVisible: Boolean(third) };
              third?.click();
              return {
                ...before,
                activeThird: document.querySelectorAll('.pb-weapon-tab[data-weapon-set="3"].is-active').length,
                thirdWeapon: document.querySelector('.pb-area-w1')?.getAttribute('aria-label') || ''
              };
            })()`);
            await buildsWindow.webContents.executeJavaScript(`(() => {
              const select = document.getElementById('pb-pob-select');
              if (!select) return false;
              const option = [...select.options].find((entry) => entry.textContent.includes('Shadow'));
              if (!option) return false;
              select.value = option.value;
              select.dispatchEvent(new Event('change', { bubbles: true }));
              return true;
            })()`);
            const backStarted = Date.now();
            let backTitle = '';
            while (Date.now() - backStarted < 2500 && backTitle !== 'Shadow · Cluster Trap') {
              await wait(100);
              try {
                backTitle = await buildsWindow.webContents.executeJavaScript(
                  "document.querySelector('#pb-pob-select')?.selectedOptions[0]?.textContent.trim() || ''"
                );
              } catch {
                backTitle = '';
              }
            }
            buildsWeaponTabsBack = await buildsWindow.webContents.executeJavaScript(`({
              tabCount: document.querySelectorAll('#pb-main [data-weapon-set]').length,
              thirdVisible: Boolean(document.querySelector('#pb-main [data-weapon-set="3"]'))
            })`);
            pobSwitchTitle += backTitle === 'Shadow · Cluster Trap' ? ' → saved' : ' → not returned';
          }
        }
        const buildsPobSwitch = {
          title: pobSwitchTitle,
          switched: pobSwitched,
          weaponTabs: buildsWeaponTabs,
          weaponTabsBack: buildsWeaponTabsBack
        };
        // Import the same weapon-set fixture through the renderer's paste/import
        // path too; otherwise the later tree checks would inspect the raw,
        // unmodified test file rather than the library file written above.
        const smokeBuildXml = pobSmokeXml;
        await buildsWindow.webContents.executeJavaScript(`(() => {
          document.getElementById('pb-import-open')?.click();
          const input = document.getElementById('pb-import-input');
          if (!input) return false;
          input.value = ${JSON.stringify(smokeBuildXml)};
          document.getElementById('pb-import-submit')?.click();
          return true;
        })()`);
        let buildsTitle = '';
        const importStarted = Date.now();
        while (Date.now() - importStarted < 7000 && !buildsTitle) {
          await wait(120);
          try {
            buildsTitle = await buildsWindow.webContents.executeJavaScript(
              "document.querySelector('#pb-pob-select')?.selectedOptions[0]?.textContent.trim() || ''"
            );
          } catch {
            buildsTitle = '';
          }
        }
        let localImportReady = false;
        const localImportStarted = Date.now();
        while (Date.now() - localImportStarted < 5000 && !localImportReady) {
          try {
            localImportReady = await buildsWindow.webContents.executeJavaScript(
              "Boolean(localStorage.getItem('nyxih.pobBuilds.v1')) && document.querySelectorAll('#pb-pob-select option[value^=\"local:\"]').length > 0"
            );
          } catch {
            localImportReady = false;
          }
          if (!localImportReady) await wait(120);
        }
        let buildsArtImages = 0;
        let buildsArtLoaded = 0;
        const artStarted = Date.now();
        while (Date.now() - artStarted < 7000) {
          const artState = await buildsWindow.webContents.executeJavaScript(`({
            count: document.querySelectorAll('.pb-art-img').length,
            loaded: [...document.querySelectorAll('.pb-art-img')].filter((img) => img.complete && img.naturalWidth > 0).length
          })`);
          buildsArtImages = artState.count;
          buildsArtLoaded = artState.loaded;
          if (buildsArtImages >= 6 && buildsArtLoaded >= 6) break;
          await wait(120);
        }
        const buildsInitial = await buildsWindow.webContents.executeJavaScript(`({
          title: document.querySelector('#pb-pob-select')?.selectedOptions[0]?.textContent.trim() || '',
          items: document.querySelectorAll('#pb-main [data-art-item]').length,
          artImages: ${buildsArtImages},
          loadedImages: ${buildsArtLoaded},
          artSources: [...document.querySelectorAll('.pb-art-img')].map((img) => img.getAttribute('src') || ''),
          doll: Boolean(document.querySelector('.pb-paper-doll')),
          localOptions: document.querySelectorAll('#pb-pob-select option[value^="local:"]').length,
          tabs: document.querySelectorAll('[data-build-tab]').length,
          hasGemsTab: Boolean(document.querySelector('[data-build-tab="gems"]')),
          presets: [...document.querySelectorAll('[data-common-preset] option')].map((option) => option.value),
          activePreset: document.querySelector('[data-common-preset]')?.value || '',
          activeItemSet: document.querySelector('[data-item-set]')?.selectedOptions[0]?.textContent || '',
          stats: [...document.querySelectorAll('.pb-side-stat')].map((node) => node.textContent.replace(/\\s+/g, ' ').trim()),
          saved: Boolean(localStorage.getItem('nyxih.pobBuilds.v1'))
        })`);
        await capture(buildsWindow, 'builds-items');
        await buildsWindow.webContents.executeJavaScript(
          "document.querySelector('#pb-main [data-art-item]')?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); true"
        );
        await wait(100);
        const buildsTip = await buildsWindow.webContents.executeJavaScript(`({
          hidden: document.getElementById('pb-tip')?.hidden ?? true,
          text: document.getElementById('pb-tip')?.textContent.replace(/\\s+/g, ' ').trim() || ''
        })`);
        await capture(buildsWindow, 'builds-item-tooltip');
        await buildsWindow.webContents.executeJavaScript(
          "document.querySelector('#pb-main [data-art-item]')?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); true"
        );

        await buildsWindow.webContents.executeJavaScript(`(() => {
          const select = document.querySelector('[data-common-preset]');
          if (!select) return false;
          select.value = 'Leveling';
          select.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()`);
        await wait(180);
        const buildsLeveling = await buildsWindow.webContents.executeJavaScript(`({
          items: document.querySelectorAll('#pb-main [data-art-item]').length,
          activeItemSet: document.querySelector('[data-item-set]')?.selectedOptions[0]?.textContent || '',
          statNote: document.querySelector('.pb-side-note')?.textContent.trim() || ''
        })`);
        await buildsWindow.webContents.executeJavaScript(`(() => {
          const select = document.querySelector('[data-common-preset]');
          if (!select) return false;
          select.value = 'Endgame';
          select.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()`);
        await wait(180);

        await buildsWindow.webContents.executeJavaScript(
          "document.querySelector('[data-build-tab=\"items\"]')?.click(); true"
        );
        let buildsGemsReady = false;
        const buildsGemsStarted = Date.now();
        while (Date.now() - buildsGemsStarted < 5000) {
          buildsGemsReady = await buildsWindow.webContents
            .executeJavaScript(
              "document.querySelectorAll('.pb-gem-row').length === 4 && document.querySelectorAll('.pb-skill-uncut').length === 2 && Boolean(document.querySelector('.pb-skill-dps')) && [...document.querySelectorAll('.pb-skill-gem-icon')].filter((img) => img.tagName === 'IMG' && img.complete && img.naturalWidth > 0).length === 4"
            )
            .catch(() => false);
          if (buildsGemsReady) break;
          await wait(100);
        }
        await wait(180);
        const buildsGems = await buildsWindow.webContents.executeJavaScript(`({
          rows: document.querySelectorAll('.pb-gem-row').length,
          supports: document.querySelectorAll('.pb-gem-row.is-support').length,
          groups: document.querySelectorAll('.pb-gem-group').length,
          cards: document.querySelectorAll('.pb-skill-card').length,
          iconsLoaded: [...document.querySelectorAll('.pb-skill-gem-icon')].filter((img) => img.tagName === 'IMG' && img.complete && img.naturalWidth > 0).length,
          dps: document.querySelector('.pb-skill-dps')?.textContent.replace(/\\s+/g, ' ').trim() || '',
          names: [...document.querySelectorAll('.pb-skill-gem .pb-gem-name')].map((node) => node.textContent.trim()),
          uncut: [...document.querySelectorAll('.pb-skill-uncut')].map((node) => node.textContent.trim())
        })`);
        await capture(buildsWindow, 'builds-gems');
        await buildsWindow.webContents.executeJavaScript(`(() => {
          const row = document.querySelector('.pb-gem-row.is-support');
          row?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          return Boolean(row);
        })()`);
        await wait(150);
        const buildsGemTip = await buildsWindow.webContents.executeJavaScript(`({
          hidden: document.getElementById('pb-tip')?.hidden ?? true,
          text: document.getElementById('pb-tip')?.innerText.replace(/\\s+/g, ' ').trim() || ''
        })`);
        await capture(buildsWindow, 'builds-gem-tooltip');
        await buildsWindow.webContents.executeJavaScript(`(() => {
          const row = document.querySelector('.pb-gem-row.is-support');
          row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, button: 2, clientX: 420, clientY: 340 }));
          return true;
        })()`);
        await wait(100);
        const buildsGemMenu = await buildsWindow.webContents.executeJavaScript(`({
          hidden: document.getElementById('pb-menu')?.hidden ?? true,
          text: document.getElementById('pb-menu')?.textContent || '',
          actions: [...document.querySelectorAll('#pb-menu [data-menu-action]')].map((node) => node.dataset.menuAction)
        })`);
        await buildsWindow.webContents.executeJavaScript(
          "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true"
        );
        await buildsWindow.webContents.executeJavaScript(
          "document.querySelector('[data-build-tab=\"tree\"]')?.click(); true"
        );
        let buildsTreeReady = false;
        const buildsTreeStarted = Date.now();
        while (Date.now() - buildsTreeStarted < 10000) {
          buildsTreeReady = await buildsWindow.webContents
        .executeJavaScript("Boolean(document.getElementById('pb-tree-art')) && document.getElementById('pb-tree-art').dataset.nodes && Number(document.getElementById('pb-tree-art').dataset.nodes) > 4900")
            .catch(() => false);
          if (buildsTreeReady) break;
          await wait(100);
        }
        await wait(260);
        const buildsTree = await buildsWindow.webContents.executeJavaScript(`({
          title: document.querySelector('.pb-tree-card h3')?.textContent.trim() || '',
          count: document.querySelector('.pb-tree-count')?.textContent.replace(/\\s+/g, ' ').trim() || '',
          mastery: document.querySelector('.pb-tree-facts')?.textContent.replace(/\\s+/g, ' ').trim() || '',
          nodes: Number(document.getElementById('pb-tree-art')?.dataset.nodes || 0),
          allocated: Number(document.getElementById('pb-tree-art')?.dataset.allocated || 0),
          allocatedEdges: Number(document.getElementById('pb-tree-art')?.dataset.allocatedEdges || 0),
          weaponSet1Nodes: Number(document.getElementById('pb-tree-art')?.dataset.weaponSet1Nodes || 0),
          weaponSet2Nodes: Number(document.getElementById('pb-tree-art')?.dataset.weaponSet2Nodes || 0),
          weaponSet3Nodes: Number(document.getElementById('pb-tree-art')?.dataset.weaponSet3Nodes || 0),
          weaponSetEdges: Number(document.getElementById('pb-tree-art')?.dataset.weaponSetEdges || 0),
          weaponSet1Edges: Number(document.getElementById('pb-tree-art')?.dataset.weaponSet1Edges || 0),
          weaponSet2Edges: Number(document.getElementById('pb-tree-art')?.dataset.weaponSet2Edges || 0),
          weaponSet3Edges: Number(document.getElementById('pb-tree-art')?.dataset.weaponSet3Edges || 0),
          weaponSetLegend: [...document.querySelectorAll('.pb-tree-art-legend .pb-tree-legend-weapon-sets span')]
            .map((node) => node.textContent.trim()).join('|'),
          view: document.getElementById('pb-tree-art')?.dataset.view || '',
          worldWidth: Number(document.getElementById('pb-tree-art')?.dataset.worldWidth || 0),
          worldHeight: Number(document.getElementById('pb-tree-art')?.dataset.worldHeight || 0),
          worldK: Number(document.getElementById('pb-tree-art')?.dataset.worldK || 0),
          worldPixels: Number(document.getElementById('pb-tree-art')?.dataset.worldPixels || 0),
          worldBuildMs: Number(document.getElementById('pb-tree-art')?.dataset.worldBuildMs || 0),
          iconSprites: Number(document.getElementById('pb-tree-art')?.dataset.iconSprites || 0),
          masteryArt: Number(document.getElementById('pb-tree-art')?.dataset.masteryArt || 0),
          background: document.getElementById('pb-tree-art')?.dataset.background || '',
          hasSvg: Boolean(document.getElementById('pb-tree-svg')),
          canvasWidth: document.getElementById('pb-tree-art')?.width || 0,
          searchPlaceholder: document.getElementById('pb-tree-search')?.getAttribute('placeholder') || '',
          similarToggle: Boolean(document.getElementById('pb-tree-hover-similar')?.checked),
          summaryCards: document.querySelectorAll('.pb-tree-cards, .pb-tree-card, .pb-tree-summary').length,
          searchInPresets: Boolean(document.querySelector('.pb-presets #pb-tree-search')),
          updateLabel: document.querySelector('.pb-presets [data-update-build]')?.textContent.trim() || '',
          gameSwitch: [...document.querySelectorAll('.pb-game-switch button')].map((button) => button.textContent.trim())
        })`);
        await capture(buildsWindow, 'builds-tree');
        const passiveTreeManifest = JSON.parse(
          fs.readFileSync(path.join(app.getAppPath(), 'data', 'poe2', 'passive-tree-dots.json'), 'utf8')
        );
        const artBounds = passiveTreeManifest.bounds;
        const artScale = 960 / (artBounds.maxX - artBounds.minX);
        const artHeight = Math.ceil((artBounds.maxY - artBounds.minY) * artScale + 40);
        const moveArtPointer = (nodeIndex) => {
          const node = passiveTreeManifest.nodes[nodeIndex];
          const px = 20 + (node[1] - artBounds.minX) * artScale;
          const py = 20 + (node[2] - artBounds.minY) * artScale;
          return buildsWindow.webContents.executeJavaScript(`(() => {
            const canvas = document.getElementById('pb-tree-art');
            const rect = canvas.getBoundingClientRect();
            const view = (canvas.dataset.view || '1,0,0').split(',').map(Number);
            canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 91,
              clientX: rect.left + ((view[1] + ${px} * view[0]) / 1000) * rect.width,
              clientY: rect.top + ((view[2] + ${py} * view[0]) / ${artHeight}) * rect.height }));
            return true;
          })()`);
        };
        const weaponSetNodeIndex = passiveTreeManifest.nodes.findIndex((node) => Number(node[0]) === 25162);
        await moveArtPointer(weaponSetNodeIndex);
        await wait(160);
        const buildsWeaponSetTip = await buildsWindow.webContents.executeJavaScript(`({
          hidden: document.getElementById('pb-tip')?.hidden ?? true,
          text: document.getElementById('pb-tip')?.innerText.replace(/\\s+/g, ' ').trim() || ''
        })`);
        const similarGroups = new Map();
        passiveTreeManifest.nodes.forEach((node, index) => {
          let key = String(node[5] || '')
            .toLowerCase()
            .replace(/\d+(?:\.\d+)?/g, '#')
            .replace(/\s+/g, ' ')
            .trim();
          if (!key) key = `name:${String(node[4] || '').toLowerCase()}`;
          if (!similarGroups.has(key)) similarGroups.set(key, []);
          similarGroups.get(key).push(index);
        });
        const similarGroup =
          [...similarGroups.values()].find((entries) => entries.length > 1 && entries.length <= 40) || [];
        const similarIndex = similarGroup[0] ?? -1;
        const avatarIndex = passiveTreeManifest.nodes.findIndex((node) => node[4] === 'Avatar of Fire');
        await moveArtPointer(similarIndex);
        await wait(160);
        const buildsTreeHover = await buildsWindow.webContents.executeJavaScript(`({
          hidden: document.getElementById('pb-tip')?.hidden ?? true,
          text: document.getElementById('pb-tip')?.innerText.replace(/\\s+/g, ' ').trim() || '',
          hovered: Number(document.getElementById('pb-tree-art')?.dataset.hoverIndex === '${similarIndex}' ? 1 : 0),
          similar: Number(document.getElementById('pb-tree-art')?.dataset.similar || 0)
        })`);
        await capture(buildsWindow, 'builds-tree-hover');
        await buildsWindow.webContents.executeJavaScript(
          "document.getElementById('pb-tree-hover-similar')?.click(); true"
        );
        await wait(120);
        const buildsTreeHoverOff = await buildsWindow.webContents.executeJavaScript(`({
          similar: Number(document.getElementById('pb-tree-art')?.dataset.similar || 0),
          hovered: Number(document.getElementById('pb-tree-art')?.dataset.hoverIndex === '${similarIndex}' ? 1 : 0),
          tipHidden: document.getElementById('pb-tip')?.hidden ?? true,
          checked: Boolean(document.getElementById('pb-tree-hover-similar')?.checked)
        })`);
        await buildsWindow.webContents.executeJavaScript(
          "document.getElementById('pb-tree-hover-similar')?.click(); true"
        );
        await wait(120);
        const buildsTreeHoverOn = await buildsWindow.webContents.executeJavaScript(`({
          similar: Number(document.getElementById('pb-tree-art')?.dataset.similar || 0),
          checked: Boolean(document.getElementById('pb-tree-hover-similar')?.checked)
        })`);
        await buildsWindow.webContents.executeJavaScript(`(() => {
          const canvas = document.getElementById('pb-tree-art');
          canvas?.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerId: 91 }));
          const input = document.getElementById('pb-tree-search');
          input.value = 'Avatar of Fire';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        })()`);
        await wait(180);
        const buildsTreeSearch = await buildsWindow.webContents.executeJavaScript(`({
          matches: Number(document.getElementById('pb-tree-art')?.dataset.searchMatches || 0),
          count: document.getElementById('pb-tree-match-count')?.textContent || '',
          tipHidden: document.getElementById('pb-tip')?.hidden ?? true
        })`);
        // The new default camera frames the allocated path; Avatar of Fire is
        // elsewhere on the tree, so ease to full-tree fit for its smoke hover.
        await buildsWindow.webContents.executeJavaScript("document.getElementById('pb-tree-zoom-reset')?.click(); true");
        await wait(120);
        await moveArtPointer(avatarIndex);
        await wait(160);
        const buildsTreeTip = await buildsWindow.webContents.executeJavaScript(`({
          hidden: document.getElementById('pb-tip')?.hidden ?? true,
          text: document.getElementById('pb-tip')?.innerText.replace(/\\s+/g, ' ').trim() || ''
        })`);
        await capture(buildsWindow, 'builds-tree-search');
        // Reproduce the expensive case without relying on wall-clock timing:
        // zoom past the old 4.001 cutoff, drag 24 pointer moves synchronously,
        // and verify the full-tree bitmap previews every move without building
        // a new viewport scene until pointer-up. Preview duration is recorded
        // for diagnosis but not a hard gate (machine speed varies).
        const buildsTreeDrag = await buildsWindow.webContents.executeJavaScript(`(async () => {
          const canvas = document.getElementById('pb-tree-art');
          if (!canvas) return { ok: false };
          const rect = canvas.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          for (let i = 0; i < 5; i += 1) {
            canvas.dispatchEvent(new WheelEvent('wheel', {
              deltaY: -240, bubbles: true, cancelable: true, clientX: cx, clientY: cy
            }));
          }
          await new Promise((resolve) => setTimeout(resolve, 650));
          const snapshot = () => ({
            view: canvas.dataset.view || '',
            staticFrames: Number(canvas.dataset.staticFrames || 0),
            previewFrames: Number(canvas.dataset.previewFrames || 0)
          });
          const before = snapshot();
          canvas.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true, pointerId: 991, button: 0, buttons: 1, clientX: cx, clientY: cy
          }));
          const started = performance.now();
          for (let i = 1; i <= 24; i += 1) {
            canvas.dispatchEvent(new PointerEvent('pointermove', {
              bubbles: true, pointerId: 991, buttons: 1, clientX: cx + i * 5, clientY: cy + i
            }));
          }
          const previewMs = performance.now() - started;
          const during = snapshot();
          canvas.dispatchEvent(new PointerEvent('pointerup', {
            bubbles: true, pointerId: 991, button: 0, buttons: 0, clientX: cx + 120, clientY: cy + 24
          }));
          const after = snapshot();
          return {
            ok: true, before, during, after, previewMs,
            perMoveMs: Math.round((previewMs / 24) * 1000) / 1000
          };
        })()`);
        await buildsWindow.webContents.executeJavaScript(
          "document.querySelector('[data-build-tab=\"notes\"]')?.click(); true"
        );
        await wait(220);
        const buildsNotes = await buildsWindow.webContents.executeJavaScript(`({
          text: document.querySelector('.pb-notes')?.textContent || ''
        })`);
        // Switching away from the tree tab must release the large canvases;
        // switching back must rebuild the tree cleanly.
        await buildsWindow.webContents.executeJavaScript(
          "document.querySelector('[data-build-tab=\"tree\"]')?.click(); true"
        );
        let buildsTreeReopened = null;
        const reopenStarted = Date.now();
        while (Date.now() - reopenStarted < 9000) {
          try {
            buildsTreeReopened = await buildsWindow.webContents.executeJavaScript(`({
              width: Number(document.getElementById('pb-tree-art')?.dataset.worldWidth || 0),
              pixels: Number(document.getElementById('pb-tree-art')?.dataset.worldPixels || 0),
              releases: Number(document.documentElement.dataset.treeArtReleases || 0)
            })`);
            // Resolution-adaptive: on a 1920×1080 display the full-tree cache is
            // ~4321×3838 (~16.6M px), while the old 8M-pixel cap cannot pass.
            if (buildsTreeReopened.width > 4000 && buildsTreeReopened.pixels > 15_000_000) break;
          } catch {
            buildsTreeReopened = null;
          }
          await wait(100);
        }
        buildsTreeReopenOk = Boolean(
          buildsTreeReopened &&
          buildsTreeReopened.width > 4000 &&
          buildsTreeReopened.pixels > 15_000_000 &&
          buildsTreeReopened.releases >= 1
        );
        console.log('SMOKE_BUILDS_TREE_REOPEN', { buildsTreeReopenOk, buildsTreeReopened });
        buildsSmokeOk =
          buildsInitial.title === 'Shadow · Cluster Trap' &&
          buildsInitial.items === 6 &&
          buildsInitial.artImages === 6 &&
          buildsInitial.loadedImages === 6 &&
          buildsInitial.artSources.filter((src) => src.startsWith('https://cdn.poe2db.tw/')).length === 6 &&
          buildsInitial.artSources.some((src) => src.endsWith('/Mjolner.webp')) &&
          buildsInitial.doll &&
          !buildsTip.hidden &&
          buildsTip.text.includes('Mjölner') &&
          buildsInitial.tabs === 3 &&
          buildsInitial.hasGemsTab === false &&
          buildsInitial.presets.includes('Leveling') &&
          buildsInitial.presets.includes('Endgame') &&
          buildsInitial.activePreset === 'Endgame' &&
          buildsInitial.activeItemSet === 'Endgame' &&
          buildsInitial.stats.length === 6 &&
          buildsInitial.stats.some((stat) => stat.includes('2,500')) &&
          buildsPobAuto.title === 'Shadow · Cluster Trap' &&
          buildsPobAuto.hasBigTitle === false &&
          buildsPobAuto.singleLine &&
          buildsPobAuto.toolbarButtons.includes('Refresh') &&
          buildsPobAuto.toolbarButtons.includes('Locate PoB 2 Folder') &&
          buildsPobAuto.toolbarButtons.includes('Auto-detect') &&
          buildsPobAuto.toolbarButtons.includes('Import build') &&
          buildsPobAuto.savedOptions >= 2 &&
          !buildsPobAuto.hasSavedList &&
          buildsPobAuto.statRows >= 4 &&
          buildsPobAuto.sideLabel.includes('Cached build stats') &&
          buildsPobSwitch.switched &&
          buildsPobSwitch.title.includes('Leveling Plan') &&
          buildsPobSwitch.title.includes('→ saved') &&
          buildsPobSwitch.weaponTabs?.thirdVisible &&
          buildsPobSwitch.weaponTabs?.tabCount === 6 &&
          buildsPobSwitch.weaponTabs?.activeThird === 2 &&
          buildsPobSwitch.weaponTabs?.thirdWeapon.includes('Example Trap') &&
          buildsPobSwitch.weaponTabsBack?.thirdVisible === false &&
          buildsPobSwitch.weaponTabsBack?.tabCount === 4 &&
          buildsInitial.localOptions >= 1 &&
          buildsInitial.saved &&
          buildsLeveling.items === 1 &&
          buildsLeveling.activeItemSet === 'Leveling' &&
          buildsLeveling.statNote.includes("Cached stats belong to the exporter's active preset") &&
          buildsGems.rows === 4 &&
          buildsGems.supports === 2 &&
          buildsGems.groups === 2 &&
          buildsGems.cards === 2 &&
          buildsGems.iconsLoaded === 4 &&
          buildsGems.dps.includes('DPS') &&
          buildsGems.names.join('|') === 'Cluster Trap|Brutality II|Rearm II|Despair' &&
          buildsGems.uncut.includes('Uncut Support Gem · Lv 2+') &&
          buildsGems.uncut.includes('Uncut Support Gem · Lv 5+') &&
          !buildsGemTip.hidden &&
          buildsGemTip.text.includes('Brutality II') &&
          buildsGemTip.text.includes('Uncut Support Gem · Level 2 or higher') &&
          buildsGemTip.text.includes('Supports any Skill') &&
          !buildsGemMenu.hidden &&
          buildsGemMenu.text.includes('Search gem on Trade') &&
          buildsGemMenu.actions.includes('trade') &&
          buildsTree.summaryCards === 0 &&
          buildsTree.searchInPresets === true &&
          buildsTree.updateLabel === 'Update build from Source' &&
          buildsTree.gameSwitch.join('|') === 'PoE 1|PoE 2' &&
          buildsTree.nodes > 4900 &&
          buildsTree.allocated === 82 &&
          buildsTree.allocatedEdges > 50 &&
          buildsTree.weaponSet1Nodes === 2 &&
          buildsTree.weaponSet2Nodes === 2 &&
          buildsTree.weaponSet3Nodes === 1 &&
          buildsTree.weaponSetEdges >= 3 &&
          buildsTree.weaponSet1Edges > 0 &&
          buildsTree.weaponSet2Edges > 0 &&
          buildsTree.weaponSet3Edges > 0 &&
          buildsTree.worldPixels > 20_000_000 &&
          buildsTree.worldBuildMs > 0 &&
          buildsTree.weaponSetLegend === 'Weapon Set I|Weapon Set II|Weapon Set III' &&
          !buildsWeaponSetTip.hidden &&
          buildsWeaponSetTip.text.includes('Weapon Set II only') &&
          buildsTree.hasSvg === false &&
          buildsTree.iconSprites > 4300 &&
          buildsTree.masteryArt > 300 &&
          buildsTree.background === '1' &&
          buildsTree.canvasWidth > 500 &&
          buildsTree.searchPlaceholder.includes('Search node names or effects') &&
          buildsTree.similarToggle === true &&
          !buildsTreeHover.hidden &&
          buildsTreeHover.hovered === 1 &&
          buildsTreeHover.similar >= 2 &&
          buildsTreeHover.text.length > 0 &&
          buildsTreeHoverOff.checked === false &&
          buildsTreeHoverOff.similar === 0 &&
          buildsTreeHoverOff.hovered === 1 &&
          buildsTreeHoverOff.tipHidden === false &&
          buildsTreeHoverOn.checked === true &&
          buildsTreeHoverOn.similar >= 2 &&
          buildsTreeSearch.matches > 0 &&
          buildsTreeSearch.count.includes('node') &&
          buildsTreeSearch.tipHidden === true &&
          !buildsTreeTip.hidden &&
          buildsTreeTip.text.includes('Avatar of Fire') &&
          buildsTreeTip.text.includes('75% of Damage Converted to Fire Damage') &&
          buildsTreeDrag.ok &&
          Number(buildsTreeDrag.before.view.split(',')[0]) > 4 &&
          buildsTreeDrag.during.previewFrames >= buildsTreeDrag.before.previewFrames + 24 &&
          buildsTreeDrag.during.staticFrames === buildsTreeDrag.before.staticFrames &&
          buildsTreeDrag.after.staticFrames === buildsTreeDrag.before.staticFrames + 1 &&
          buildsHotkeyOpened &&
          buildsHotkeyHidden &&
          buildsNotes.text.includes('Smoke build notes') &&
          !buildsNotes.text.includes('^x');
        console.log('SMOKE_BUILDS', {
          buildsInitial,
          buildsPobAuto,
          buildsPobSwitch,
          buildsTip,
          buildsLeveling,
          buildsGems,
          buildsGemTip,
          buildsGemMenu,
          buildsTree,
          buildsWeaponSetTip,
          buildsTreeHover,
          buildsTreeHoverOff,
          buildsTreeHoverOn,
          buildsTreeSearch,
          buildsTreeTip,
          buildsTreeDrag,
          buildsHotkeyOpened,
          buildsHotkeyHidden,
          buildsNotes: { length: buildsNotes.text.length },
          buildsSmokeOk
        });
      }
      if (savedBuildLibrary) {
        try {
          const restored = await buildsWindow.webContents.executeJavaScript(`
            (() => {
              const saved = JSON.parse(${JSON.stringify(JSON.stringify(savedBuildLibrary))});
              for (const [key, value] of Object.entries(saved)) {
                if (value === null) localStorage.removeItem(key);
                else localStorage.setItem(key, value);
              }
              return {
                count: JSON.parse(localStorage.getItem('nyxih.pobBuilds.v1') || '[]').length,
                savedKeys: Object.keys(saved),
                valueType: typeof saved['nyxih.pobBuilds.v1'],
                valueLength: String(saved['nyxih.pobBuilds.v1'] || '').length
              };
            })()
          `);
          console.log('SMOKE_BUILDS_LIBRARY restored in builds', restored);
        } catch (error) {
          console.log('SMOKE_BUILDS_LIBRARY builds restore failed', error?.message || String(error));
          /* restoring an optional pre-smoke build library must not fail smoke */
        }
      }
      const metricsPrivateBytes = () =>
        app.getAppMetrics().reduce(
          (sum, metric) => sum + Number(metric.memory?.privateBytes || metric.memory?.workingSetSize || 0),
          0
        );
      const buildsMemoryBeforeClose = metricsPrivateBytes();
      closeBuildsWindow();
      await wait(900);
      const buildsMemoryAfterClose = metricsPrivateBytes();
      console.log('SMOKE_BUILDS_MEMORY_RELEASE', {
        beforeMB: Math.round(buildsMemoryBeforeClose / 1024),
        afterMB: Math.round(buildsMemoryAfterClose / 1024),
        releasedMB: Math.round((buildsMemoryBeforeClose - buildsMemoryAfterClose) / 1024)
      });
      buildsTreeReleaseOk = !buildsWindow || buildsWindow.isDestroyed();
      console.log('SMOKE_BUILDS_WINDOW_DESTROYED', { buildsTreeReleaseOk });
      buildsSmokeOk = buildsSmokeOk && buildsTreeReopenOk && buildsTreeReleaseOk;
    }
    if (savedBuildLibrary) {
      try {
        await companionWindow.webContents.executeJavaScript(`
          (() => {
            const saved = JSON.parse(${JSON.stringify(JSON.stringify(savedBuildLibrary))});
            for (const [key, value] of Object.entries(saved)) {
              if (value === null) localStorage.removeItem(key);
              else localStorage.setItem(key, value);
            }
            return true;
          })()
        `);
        console.log('SMOKE_BUILDS_LIBRARY restored after close', await companionWindow.webContents.executeJavaScript(
          "JSON.parse(localStorage.getItem('nyxih.pobBuilds.v1') || '[]').length"
        ));
      } catch (error) {
        console.log('SMOKE_BUILDS_LIBRARY companion restore failed', error?.message || String(error));
        /* restoring an optional pre-smoke build library must not fail smoke */
      }
    }

    // Atlas editor: saved strategies are one dropdown, with + New / Save,
    // an editable name field, and secondary Duplicate / Delete actions.
    // Also check the live computed styling of the tablet heading and the
    // Add/Trade/Regex buttons that share the farming set-up.
    const atlasPlansPath = path.join(app.getPath('userData'), 'atlas-plans.json');
    const atlasOriginalBytes = fs.existsSync(atlasPlansPath) ? fs.readFileSync(atlasPlansPath) : null;
    let atlasGamePreferenceBefore = null;
    let atlasGamePreferenceChanged = false;
    const atlasUiDetails = { error: null };
    try {
      if (!atlasWindow || atlasWindow.isDestroyed()) await openAtlasWindow();
      const atlasEval = (expression) => atlasWindow.webContents.executeJavaScript(expression);
      const atlasReady = await smokeWaitFor(
        () =>
          atlasEval(
            "Boolean(document.getElementById('atlas-plan-select')?.options.length && document.getElementById('atlas-name')?.type === 'text' && document.querySelector('.nyxih-select-atlas-plan-select .nyxih-select-label')?.textContent.trim())"
          ),
        9000
      );
      if (!atlasReady) throw new Error('Atlas editor did not become ready');
      const readActiveAtlas = () => {
        const state = atlasStore.read(app.getPath('userData'));
        return state.plans.find((plan) => plan.id === state.activePlanId) || null;
      };
      const initialPlan = readActiveAtlas();
      const initialUi = await atlasEval(`(() => {
        const select = document.getElementById('atlas-plan-select');
        const name = document.getElementById('atlas-name');
        const rect = name?.getBoundingClientRect();
        return {
          optionCount: select?.options.length || 0,
          selectedId: select?.value || '',
          selectedLabel: document.querySelector('.nyxih-select-atlas-plan-select .nyxih-select-label')?.textContent.trim() || '',
          name: name?.value || '',
          nameVisible: Boolean(rect && rect.width > 0 && rect.height > 0 && name?.type === 'text'),
          oldList: Boolean(document.getElementById('atlas-plan-list') || document.getElementById('atlas-load')),
          newLabel: document.getElementById('atlas-new')?.textContent.trim() || '',
          saveLabel: document.getElementById('atlas-save')?.textContent.trim() || ''
        };
      })()`);
      atlasUiDetails.initial = initialUi;
      if (
        !initialPlan ||
        initialUi.optionCount < 1 ||
        initialUi.selectedId !== initialPlan.id ||
        initialUi.selectedLabel !== (initialPlan.name || 'Untitled strategy') ||
        !initialUi.nameVisible ||
        initialUi.oldList ||
        initialUi.newLabel !== '+ New' ||
        initialUi.saveLabel !== 'Save'
      ) {
        throw new Error('Atlas strategy selector did not match the saved active plan');
      }
      let atlasThemeOk = false;
      let atlasThemeDetails = null;
      {
        const atlasLook = () => atlasEval(`(() => {
          const side = document.getElementById('atlas-side');
          const header = document.querySelector('.atlas-top');
          const s = getComputedStyle(side), h = getComputedStyle(header);
          return {
            theme: document.documentElement.dataset.theme || '',
            mode: document.documentElement.dataset.mode || '',
            bodyClass: document.body.className,
            sideBg: s.backgroundImage,
            headerColor: h.backgroundColor,
            sideColor: s.color
          };
        })()`);
        const before = await atlasLook();
        await atlasEval("window.nyxih.updateSettings({ ui: { theme: 'samaritan', themeRoles: {} } })");
        let light = null;
        const lightApplied = await smokeWaitFor(async () => {
          light = await atlasLook();
          return light.theme === 'samaritan' && light.mode === 'light' && light.bodyClass.split(/\s+/).includes('theme-light') && light.sideBg.includes('rgb(244, 243, 239)') && light.headerColor === 'rgb(241, 240, 235)';
        }, 3000);
        if (lightApplied) {
          await wait(450);
          await capture(atlasWindow, 'atlas-theme-samaritan');
          await atlasEval("document.querySelector('.atlas-setup').open = true; document.querySelector('.atlas-setup').scrollIntoView({ block: 'start' }); true");
          await wait(300);
          await capture(atlasWindow, 'atlas-theme-samaritan-setup');
          await atlasEval("document.getElementById('atlas-side').scrollTop = 0; true");
          await wait(200);
        }
        await atlasEval(`window.nyxih.updateSettings({ ui: { theme: ${JSON.stringify(before.theme || 'blue')}, themeRoles: {} } })`);
        let restored = null;
        const restoredTheme = await smokeWaitFor(async () => {
          restored = await atlasLook();
          const restoredClasses = restored.bodyClass.split(/\s+/);
          return restored.theme === before.theme && restored.mode === before.mode && restored.sideBg === before.sideBg && restored.headerColor === before.headerColor && restoredClasses.includes('theme-light') === (before.mode === 'light');
        }, 3000);
        if (restoredTheme) await wait(300);
        atlasThemeOk = Boolean(lightApplied && restoredTheme);
        atlasThemeDetails = { before, light, restored, lightApplied, restoredTheme };
        if (!atlasThemeOk) console.log('SMOKE_ATLAS_THEME ' + JSON.stringify(atlasThemeDetails, null, 2));
      }
      const readAtlasField = (name) =>
        atlasEval(
          `document.getElementById('atlas-name')?.value === ${JSON.stringify(name)} && document.querySelector('.nyxih-select-atlas-plan-select .nyxih-select-label')?.textContent.trim() === ${JSON.stringify(name)}`
        );
      const renameAtlas = async (name) => {
        const changed = await atlasEval(`(() => {
          const input = document.getElementById('atlas-name');
          if (!input) return false;
          input.value = ${JSON.stringify(name)};
          input.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        })()`);
        if (!changed) throw new Error('Atlas strategy name field missing');
        return smokeWaitFor(() => readAtlasField(name), 3000);
      };
      const chooseAtlas = (name) =>
        atlasEval(`(() => {
          const wrap = document.querySelector('.nyxih-select-atlas-plan-select');
          wrap?.querySelector('.nyxih-select-button')?.click();
          const option = [...(wrap?.querySelectorAll('.nyxih-select-option') || [])]
            .find((entry) => entry.textContent.trim() === ${JSON.stringify(name)});
          if (!option) return { clicked: false, options: [...(wrap?.querySelectorAll('.nyxih-select-option') || [])].map((entry) => entry.textContent.trim()) };
          option.click();
          return { clicked: true };
        })()`);
      const saveAtlas = async (expectedName, expectedId) => {
        await atlasEval("document.getElementById('atlas-save').click(); true");
        return smokeWaitFor(() => {
          const state = atlasStore.read(app.getPath('userData'));
          const active = state.plans.find((plan) => plan.id === state.activePlanId);
          return Boolean(active && active.id === expectedId && active.name === expectedName);
        }, 4000);
      };

      await atlasEval("document.getElementById('atlas-new').click(); true");
      await smokeWaitFor(() => {
        const active = readActiveAtlas();
        return Boolean(active && active.id !== initialPlan.id && active.name.startsWith('Strategy '));
      }, 4000);
      const planA = readActiveAtlas();
      if (!planA || planA.id === initialPlan.id) throw new Error('Atlas + New did not create a saved strategy');
      await smokeWaitFor(() => readAtlasField(planA.name), 3000);
      const atlasFreshPlanEmptyOk = await smokeWaitFor(
        () => atlasEval("document.querySelectorAll('#atlas-tablet-tabs [data-atlas-tablet-index]').length === 0 && document.querySelector('.atlas-setup-tablets')?.classList.contains('is-tablet-empty') && document.getElementById('atlas-tablet-add')?.disabled === false"),
        3000
      );
      const renamedA = await renameAtlas('Smoke Atlas Farm A');
      const savedA = renamedA && (await saveAtlas('Smoke Atlas Farm A', planA.id));
      if (!savedA) throw new Error('Atlas first strategy rename/Save did not persist');

      await atlasEval("document.getElementById('atlas-new').click(); true");
      await smokeWaitFor(() => {
        const active = readActiveAtlas();
        return Boolean(active && active.id !== planA.id && active.name.startsWith('Strategy '));
      }, 4000);
      const planB = readActiveAtlas();
      if (!planB || planB.id === planA.id) throw new Error('Atlas second + New did not create a saved strategy');
      await smokeWaitFor(() => readAtlasField(planB.name), 3000);
      const renamedB = await renameAtlas('Smoke Atlas Farm B');
      const savedB = renamedB && (await saveAtlas('Smoke Atlas Farm B', planB.id));
      if (!savedB) throw new Error('Atlas second strategy rename/Save did not persist');

      const pickA = await chooseAtlas('Smoke Atlas Farm A');
      const loadedA = Boolean(pickA?.clicked) && await smokeWaitFor(async () => {
        const active = readActiveAtlas();
        return active?.id === planA.id && await readAtlasField('Smoke Atlas Farm A');
      }, 5000);
      if (!loadedA) throw new Error(`Atlas dropdown did not load strategy A: ${JSON.stringify(pickA)}`);
      const pickB = await chooseAtlas('Smoke Atlas Farm B');
      const loadedB = Boolean(pickB?.clicked) && await smokeWaitFor(async () => {
        const active = readActiveAtlas();
        return active?.id === planB.id && await readAtlasField('Smoke Atlas Farm B');
      }, 5000);
      if (!loadedB) throw new Error(`Atlas dropdown did not load strategy B: ${JSON.stringify(pickB)}`);

      const renamedB2 = await renameAtlas('Smoke Atlas Farm B Updated');
      const savedB2 = renamedB2 && (await saveAtlas('Smoke Atlas Farm B Updated', planB.id));
      if (!savedB2) throw new Error('Atlas saved strategy name update did not persist');

      await atlasEval("document.querySelector('.atlas-setup').open = true; document.getElementById('atlas-side').scrollTop = 0; true");
      await atlasEval("document.querySelector('[data-atlas-add-mod=\"waystoneRolls\"]')?.click(); true");
      const atlasModPickerOpen = await smokeWaitFor(
        () => atlasEval("!document.getElementById('atlas-picker-backdrop')?.hidden"),
        2000
      );
      if (atlasModPickerOpen) {
        await atlasEval(
          "document.querySelector('#atlas-picker-options .atlas-picker-option')?.click(); true"
        );
      }
      const atlasWaystoneModAdded = await smokeWaitFor(
        () => atlasEval("Boolean(document.querySelector('#atlas-waystone-rolls .atlas-mod-chip'))"),
        3000
      );
      atlasUiDetails.waystoneModAdded = atlasWaystoneModAdded;
      await wait(300);
      const atlasStyles = await atlasEval(`(() => {
        const way = [...document.querySelectorAll('.atlas-mod-head .atlas-mod-heading')].find((node) => node.textContent.trim() === 'Waystone mods');
        const tablet = document.querySelector('.atlas-setup-tablets .atlas-setup-group-title');
        const waystoneGroup = document.querySelector('.atlas-setup-waystone');
        const waystoneHead = waystoneGroup?.querySelector('.atlas-setup-group-head .atlas-head-actions');
        const waystoneTitle = waystoneGroup?.querySelector('.atlas-setup-group-title');
        const waystoneModHead = [...document.querySelectorAll('.atlas-mod-head')].find((node) => node.querySelector('.atlas-mod-heading')?.textContent.trim() === 'Waystone mods');
        const wsr = waystoneTitle?.getBoundingClientRect(), whr = waystoneHead?.getBoundingClientRect();
        const ws = way ? getComputedStyle(way) : null;
        const ts = tablet ? getComputedStyle(tablet) : null;
        const lineCount = (node) => {
          if (!node) return 0;
          const range = document.createRange();
          range.selectNodeContents(node);
          return [...range.getClientRects()].filter((rect) => rect.width > 1).length;
        };
        const buttons = [...document.querySelectorAll('.atlas-head-actions button')].map((button) => {
          const style = getComputedStyle(button);
          return {
            text: button.textContent.trim(),
            borderWidth: parseFloat(style.borderTopWidth) || 0,
            borderStyle: style.borderTopStyle,
            background: style.backgroundColor,
            radius: parseFloat(style.borderTopLeftRadius) || 0,
            disabled: button.disabled
          };
        });
        return {
          wayText: way?.textContent.trim() || '',
          tabletText: tablet?.textContent.trim() || '',
          waystoneHeaderActions: [...(waystoneHead?.querySelectorAll('button') || [])].map((button) => button.textContent.trim()),
          waystoneModActions: [...(waystoneModHead?.querySelectorAll('button') || [])].map((button) => button.textContent.trim()),
          waystoneHeaderOnTitleLine: Boolean(wsr && whr && wsr.right < whr.left && Math.abs((wsr.top + wsr.bottom) / 2 - (whr.top + whr.bottom) / 2) < 12),
          waystoneHeaderAtRight: Boolean(whr && waystoneGroup && Math.abs(waystoneGroup.getBoundingClientRect().right - whr.right) < 30),
          wayLines: lineCount(way),
          tabletLines: lineCount(tablet),
          tabletTransform: ts?.textTransform || '',
          sameColor: Boolean(ws && ts && ws.color === ts.color),
          sameFont: Boolean(ws && ts && ws.fontSize === ts.fontSize),
          sameWeight: Boolean(ws && ts && ws.fontWeight === ts.fontWeight),
          sameLetter: Boolean(ws && ts && ws.letterSpacing === ts.letterSpacing),
          buttons
        };
      })()`);
      atlasUiDetails.styles = atlasStyles;
      await atlasEval("document.getElementById('atlas-tablet-add').click(); true");
      const atlasTabletFirstAdded = await smokeWaitFor(
        () => atlasEval("document.querySelectorAll('#atlas-tablet-tabs [data-atlas-tablet-index]').length === 1 && document.querySelector('#atlas-tablet-tabs .is-active')?.dataset.atlasTabletIndex === '0' && !document.querySelector('.atlas-setup-tablets')?.classList.contains('is-tablet-empty')"),
        3000
      );
      await atlasEval("document.getElementById('atlas-tablet-add').click(); true");
      const atlasTabletAdded = await smokeWaitFor(
        () => atlasEval("document.querySelectorAll('#atlas-tablet-tabs [data-atlas-tablet-index]').length === 2 && document.querySelector('#atlas-tablet-tabs .is-active')?.dataset.atlasTabletIndex === '1'"),
        3000
      );
      await atlasEval("document.querySelector('[data-atlas-add-mod=\"tabletMust\"]')?.click(); true");
      const atlasTabletPickerOpen = await smokeWaitFor(
        () => atlasEval("!document.getElementById('atlas-picker-backdrop')?.hidden"),
        2000
      );
      if (atlasTabletPickerOpen) await atlasEval("document.querySelector('#atlas-picker-options .atlas-picker-option')?.click(); true");
      const atlasTabletModAdded = await smokeWaitFor(
        () => atlasEval("document.querySelectorAll('#atlas-tablet-must .atlas-mod-chip').length === 1"),
        3000
      );
      await atlasEval("document.querySelector('#atlas-tablet-tabs [data-atlas-tablet-index=\"0\"]')?.click(); true");
      const atlasTabletOneSeparate = await smokeWaitFor(
        () => atlasEval("document.querySelector('#atlas-tablet-tabs .is-active')?.dataset.atlasTabletIndex === '0' && document.querySelectorAll('#atlas-tablet-must .atlas-mod-chip').length === 0"),
        3000
      );
      await atlasEval("document.querySelector('#atlas-tablet-tabs [data-atlas-tablet-index=\"1\"]')?.click(); true");
      const atlasTabletTwoSeparate = await smokeWaitFor(
        () => atlasEval("document.querySelector('#atlas-tablet-tabs .is-active')?.dataset.atlasTabletIndex === '1' && document.querySelectorAll('#atlas-tablet-must .atlas-mod-chip').length === 1"),
        3000
      );
      await atlasEval("document.getElementById('atlas-tablet-type').click(); true");
      const atlasTabletTypePickerOpen = await smokeWaitFor(
        () => atlasEval("!document.getElementById('atlas-picker-backdrop')?.hidden && [...document.querySelectorAll('#atlas-picker-options .atlas-picker-option')].some((option) => option.textContent.includes('Expedition Tablet'))"),
        2000
      );
      if (atlasTabletTypePickerOpen) await atlasEval("[...document.querySelectorAll('#atlas-picker-options .atlas-picker-option')].find((option) => option.textContent.includes('Expedition Tablet'))?.click(); true");
      const atlasTabletTypeNamed = await smokeWaitFor(
        () => atlasEval("document.querySelector('#atlas-tablet-tabs .is-active .atlas-tablet-tab-label')?.textContent === 'Expedition' && document.getElementById('atlas-tablet-type')?.textContent.trim() === 'Expedition Tablet'"),
        3000
      );
      const atlasTabletPersisted = await smokeWaitFor(() => {
        const active = readActiveAtlas();
        return Boolean(active?.setup?.tablets?.length === 2 && active.setup.tablets[0].must.length === 0 && active.setup.tablets[1].must.length === 1 && active.setup.tablets[1].type === 'Expedition Tablet');
      }, 3000);
      const atlasMultiTabletOk = Boolean(atlasTabletFirstAdded && atlasTabletAdded && atlasTabletModAdded && atlasTabletOneSeparate && atlasTabletTwoSeparate && atlasTabletTypePickerOpen && atlasTabletTypeNamed && atlasTabletPersisted);
      atlasUiDetails.multiTablet = { atlasTabletFirstAdded, atlasTabletAdded, atlasTabletModAdded, atlasTabletOneSeparate, atlasTabletTwoSeparate, atlasTabletTypePickerOpen, atlasTabletTypeNamed, atlasTabletPersisted };
      await atlasEval("document.getElementById('atlas-waystone-filter-add').click(); true");
      const atlasEndgamePickerOpen = await smokeWaitFor(() => atlasEval("!document.getElementById('atlas-picker-backdrop')?.hidden && document.querySelectorAll('#atlas-picker-options .atlas-picker-option').length === 6"), 2500);
      if (atlasEndgamePickerOpen) await atlasEval("document.querySelector('#atlas-picker-options .atlas-picker-option')?.click(); true");
      const atlasEndgameAdded = await smokeWaitFor(() => atlasEval("document.querySelectorAll('#atlas-waystone-filters .atlas-endgame-row').length === 1 && document.querySelector('#atlas-waystone-filters input[data-atlas-waystone-filter-field=\"min\"]')?.value === '' && document.querySelector('#atlas-waystone-filters input[data-atlas-waystone-filter-field=\"min\"]')?.placeholder === 'Min' && document.querySelector('#atlas-waystone-filters input[data-atlas-waystone-filter-field=\"max\"]')?.placeholder === 'Max'"), 3000);
      await atlasEval("(() => { const input = document.querySelector('#atlas-waystone-filters input[data-atlas-waystone-filter-field=\"min\"]'); if (!input) return false; input.value = '30'; input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
      const atlasEndgameValue = await smokeWaitFor(() => {
        const active = readActiveAtlas();
        return active?.setup?.waystoneFilters?.length === 1 && active.setup.waystoneFilters[0].min === 30 && active.setup.waystoneFilters[0].max === null;
      }, 3000);
      await atlasEval("document.querySelector('[data-atlas-add-mod=\"waystoneAvoid\"]')?.click(); true");
      const atlasAvoidPickerOpen = await smokeWaitFor(() => atlasEval("!document.getElementById('atlas-picker-backdrop')?.hidden"), 2000);
      if (atlasAvoidPickerOpen) await atlasEval("document.querySelector('#atlas-picker-options .atlas-picker-option')?.click(); true");
      const atlasAvoidAdded = await smokeWaitFor(() => atlasEval("document.querySelectorAll('#atlas-waystone-avoid .atlas-mod-chip').length === 1"), 3000);
      const atlasEndgameUiOk = Boolean(atlasEndgamePickerOpen && atlasEndgameAdded && atlasEndgameValue && atlasAvoidPickerOpen && atlasAvoidAdded);
      atlasUiDetails.endgame = { atlasEndgamePickerOpen, atlasEndgameAdded, atlasEndgameValue, atlasAvoidPickerOpen, atlasAvoidAdded };
      const smokeAtlasGuide = 'Smoke guide line 1\nSmoke guide line 2';
      await atlasEval("document.getElementById('atlas-guide-open').click(); true");
      const atlasGuideOpened = await smokeWaitFor(async () => {
        if (!noteWindow || noteWindow.isDestroyed() || !noteWindow.isVisible()) return false;
        return noteWindow.webContents.executeJavaScript("document.getElementById('note-eyebrow')?.textContent === 'Farming Plan guide' && document.getElementById('note-name')?.value === 'Smoke Atlas Farm B Updated' && document.getElementById('note-text')?.textContent === ''");
      }, 3000);
      let atlasGuideSaved = false;
      let atlasGuideUiOk = false;
      if (atlasGuideOpened) {
        await capture(noteWindow, 'atlas-guide-note');
        await noteWindow.webContents.executeJavaScript(`(() => { const field = document.getElementById('note-text'); field.textContent = ${JSON.stringify(smokeAtlasGuide)}; field.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-save').click(); return true; })()`);
        atlasGuideSaved = await smokeWaitFor(() => readActiveAtlas()?.setup?.guide === smokeAtlasGuide, 3000);
        atlasGuideUiOk = Boolean(atlasGuideSaved) && await smokeWaitFor(() => atlasEval("document.getElementById('atlas-guide-open')?.classList.contains('has-note') && document.getElementById('atlas-guide-open')?.textContent === 'Open guide note'"), 3000);
        noteWindow.hide();
      }
      atlasUiDetails.guide = { atlasGuideOpened, atlasGuideSaved, atlasGuideUiOk };
      let atlasAnnotationsOk = false;
      let atlasAnnotationDetails = null;
      {
        const annotationText = 'Start here';
        await atlasEval("document.getElementById('atlas-annotate').click(); true");
        const annotateMode = await smokeWaitFor(
          () => atlasEval("document.getElementById('atlas-annotate').getAttribute('aria-pressed') === 'true' && document.getElementById('atlas-stage').classList.contains('is-annotating') && getComputedStyle(document.getElementById('atlas-canvas')).cursor === 'text'"),
          3000
        );
        if (annotateMode) {
          await atlasEval("(() => { const canvas = document.getElementById('atlas-canvas'); const r = canvas.getBoundingClientRect(); canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0, clientX: r.left + r.width * .68, clientY: r.top + r.height * .34 })); return true; })()");
        }
        const editorOpen = annotateMode && await smokeWaitFor(
          () => atlasEval("Boolean(document.querySelector('#atlas-annotations .atlas-annotation-input')) && document.querySelectorAll('#atlas-annotation-toolbar [data-atlas-annotation-color]').length === 4 && document.getElementById('atlas-annotation-toolbar')?.hidden === false"),
          3000
        );
        let annotationSaved = false;
        let colorSaved = false;
        let sizeSaved = false;
        let annotationUi = null;
        let viewerReady = false;
        let viewerAnnotations = false;
        if (editorOpen) {
          await atlasEval(`(() => { const input = document.querySelector('#atlas-annotations .atlas-annotation-input'); input.value = ${JSON.stringify(annotationText)}; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); input.blur(); return true; })()`);
          annotationSaved = await smokeWaitFor(() => {
            const annotations = readActiveAtlas()?.setup?.annotations;
            return Array.isArray(annotations) && annotations.length === 1 && annotations[0].text === annotationText && annotations[0].color === 'gold' && annotations[0].size === 16;
          }, 3000);
        }
        if (annotationSaved) {
          await atlasEval("document.querySelector('#atlas-annotation-toolbar [data-atlas-annotation-color=\"blue\"]').click(); true");
          colorSaved = await smokeWaitFor(() => readActiveAtlas()?.setup?.annotations?.[0]?.color === 'blue', 3000);
          await atlasEval("document.querySelector('#atlas-annotation-toolbar [data-atlas-annotation-size=\"2\"]').click(); true");
          sizeSaved = await smokeWaitFor(() => readActiveAtlas()?.setup?.annotations?.[0]?.size === 18, 3000);
          annotationUi = await atlasEval("(() => { const annotation = document.querySelector('#atlas-annotations .atlas-annotation'); const bar = document.getElementById('atlas-annotation-toolbar'); const a = annotation?.getBoundingClientRect(), b = bar?.getBoundingClientRect(); return { text: annotation?.textContent.trim() || '', fontSize: annotation ? getComputedStyle(annotation).fontSize : '', color: annotation ? getComputedStyle(annotation).color : '', barHidden: Boolean(bar?.hidden), above: Boolean(a && b && b.bottom <= a.top + 1), colors: [...(bar?.querySelectorAll('[data-atlas-annotation-color]') || [])].map((item) => item.getAttribute('aria-pressed')) }; })()");
          await capture(atlasWindow, 'atlas-annotation-toolbar');
          await atlasEval("window.nyxih.atlasViewerOpen?.(); true");
          viewerReady = await smokeWaitFor(() => Boolean(atlasViewerWindow && !atlasViewerWindow.isDestroyed() && !atlasViewerWindow.webContents.isLoading()), 9000);
          if (viewerReady) {
            viewerAnnotations = await smokeWaitFor(
              () => atlasViewerWindow.webContents.executeJavaScript("document.querySelectorAll('#atlas-annotations .atlas-annotation').length === 1 && document.querySelector('#atlas-annotations .atlas-annotation')?.textContent.trim() === 'Start here' && document.getElementById('atlas-annotation-toolbar')?.hidden === true"),
              3000
            );
            await capture(atlasViewerWindow, 'atlas-viewer-annotation');
          }
          closeAtlasViewerWindow();
          await atlasEval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true");
        }
        atlasAnnotationDetails = { annotateMode, editorOpen, annotationSaved, annotationText, colorSaved, sizeSaved, annotationUi, viewerReady, viewerAnnotations };
        atlasAnnotationsOk = Boolean(annotateMode && editorOpen && annotationSaved && colorSaved && sizeSaved && annotationUi?.text === annotationText && annotationUi?.fontSize === '18px' && annotationUi?.above && annotationUi?.barHidden === false && annotationUi?.colors?.filter((value) => value === 'true').length === 1 && viewerAnnotations);
      }
      atlasUiDetails.annotations = atlasAnnotationDetails;
      if (!atlasAnnotationsOk) console.log('SMOKE_ATLAS_ANNOTATIONS ' + JSON.stringify(atlasAnnotationDetails, null, 2));
      let atlasShareUiOk = false;
      let atlasShareUiDetails = null;
      {
        const desiredDescription = 'Smoke public listing description';
        await atlasEval("document.getElementById('atlas-share').click(); true");
        const opened = await smokeWaitFor(
          () => atlasEval("document.getElementById('atlas-code-dialog')?.open === true && document.getElementById('atlas-share-link-row')?.hidden === false && document.getElementById('atlas-code-text')?.hidden === true && document.getElementById('atlas-share-options')?.hidden === false && document.getElementById('atlas-share-link')?.value.startsWith('https://services.nyxih.com/s/ts_')"),
          5000
        );
        const shareLink = opened ? await atlasEval("document.getElementById('atlas-share-link').value") : '';
        const shareId = (/ts_[a-f0-9]{24}/.exec(shareLink) || [])[0] || '';
        const identityReady = opened && await smokeWaitFor(
          () => atlasEval("document.getElementById('atlas-share-identity')?.textContent.includes('current character name: SmokeCharacter') && document.getElementById('atlas-share-ggg-name')?.disabled === false && document.getElementById('atlas-share-ggg-label')?.textContent.includes('SmokeAccount#1234')"),
          5000
        );
        const layout = identityReady ? await atlasEval("(() => { const input = document.getElementById('atlas-share-link'), copy = document.getElementById('atlas-share-copy'), ir = input.getBoundingClientRect(), cr = copy.getBoundingClientRect(); return { tag: input.tagName, readOnly: input.readOnly, sameLine: Math.abs((ir.top + ir.bottom) / 2 - (cr.top + cr.bottom) / 2) < 2, inputHeight: ir.height, copyText: copy.textContent.trim(), bottomCopyHidden: document.getElementById('atlas-code-apply').hidden, descriptionVisible: document.getElementById('atlas-share-description').offsetParent !== null, descriptionMax: Number(document.getElementById('atlas-share-description').dataset.maxlength || 0), checkboxText: document.getElementById('atlas-share-ggg-label').textContent.trim(), checkboxChecked: document.getElementById('atlas-share-ggg-name').checked, checkboxDisabled: document.getElementById('atlas-share-ggg-name').disabled, identity: document.getElementById('atlas-share-identity').textContent }; })()") : null;
        let descriptionLocal = false;
        let descriptionShared = false;
        let switchedToGgg = false;
        let publishedAsGgg = false;
        let characterSwitchedBack = false;
        let closed = false;
        if (layout) {
          await atlasEval(`(() => { const field = document.getElementById('atlas-share-description'); field.textContent = ${JSON.stringify(desiredDescription)}; field.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          descriptionLocal = await smokeWaitFor(() => readActiveAtlas()?.description === desiredDescription, 3000);
          descriptionShared = await smokeWaitFor(() => smokeTradeShares.get(shareId)?.payload?.plan?.description === desiredDescription, 3000);
          await atlasEval("document.getElementById('atlas-share-ggg-name').click(); true");
          switchedToGgg = await smokeWaitFor(async () => await atlasEval("document.getElementById('atlas-share-ggg-name').checked === true && document.getElementById('atlas-share-identity').textContent.includes('GGG account name: SmokeAccount#1234')") && readActiveAtlas()?.share?.useGggAccountName === true, 3000);
          await wait(250);
          await capture(atlasWindow, 'atlas-share-dialog');
          await atlasEval("document.getElementById('atlas-code-public').click(); true");
          publishedAsGgg = await smokeWaitFor(() => {
            const share = readActiveAtlas()?.share;
            return Boolean(share?.publicAt) && share.authorName === 'SmokeAccount#1234';
          }, 4000);
          if (publishedAsGgg) {
            await atlasEval("document.getElementById('atlas-share-ggg-name').click(); true");
            characterSwitchedBack = await smokeWaitFor(async () => {
              const share = readActiveAtlas()?.share;
              return share?.authorName === 'SmokeCharacter' && share.useGggAccountName !== true && await atlasEval("document.getElementById('atlas-code-public-status')?.textContent.includes('listed in Public Plans by SmokeCharacter')");
            }, 4000);
          }
          await atlasEval("document.getElementById('atlas-code-cancel').click(); true");
          closed = await smokeWaitFor(() => atlasEval("document.getElementById('atlas-code-dialog')?.open === false"), 2000);
        }
        atlasShareUiDetails = { opened, shareId, identityReady, layout, descriptionLocal, descriptionShared, switchedToGgg, publishedAsGgg, characterSwitchedBack, closed };
        atlasShareUiOk = Boolean(opened && identityReady && layout?.tag === 'INPUT' && layout.readOnly && layout.sameLine && layout.copyText === 'Copy link' && layout.bottomCopyHidden && layout.descriptionVisible && layout.descriptionMax === 1200 && layout.checkboxText.includes('Use my GGG account name') && !layout.checkboxChecked && !layout.checkboxDisabled && descriptionLocal && descriptionShared && switchedToGgg && publishedAsGgg && characterSwitchedBack && closed);
        atlasUiDetails.share = atlasShareUiDetails;
        if (!atlasShareUiOk) console.log('SMOKE_ATLAS_SHARE ' + JSON.stringify(atlasUiDetails.share, null, 2));
      }
      const buttonsShaped =
        atlasStyles.buttons.length >= 7 &&
        atlasStyles.buttons.every(
          (button) =>
            button.borderWidth > 0 &&
            button.borderStyle === 'solid' &&
            !['transparent', 'rgba(0, 0, 0, 0)'].includes(button.background) &&
            button.radius > 0
        );
      const activeWaystoneActions =
        atlasStyles.buttons.length >= 7 &&
        atlasStyles.buttons.some((button) => button.text === '+ Add' && !button.disabled) &&
        atlasStyles.buttons.some((button) => button.text === 'Avoid' && !button.disabled);
      atlasStrategiesUiOk = Boolean(
        loadedA &&
          loadedB &&
          savedB2 &&
          atlasWaystoneModAdded &&
          atlasMultiTabletOk &&
          atlasEndgameUiOk &&
          atlasThemeOk &&
          atlasGuideUiOk &&
          atlasAnnotationsOk &&
          atlasFreshPlanEmptyOk &&
          atlasShareUiOk &&
          activeWaystoneActions &&
          JSON.stringify(atlasStyles.waystoneHeaderActions) === JSON.stringify(['Trade', 'Regex']) &&
          JSON.stringify(atlasStyles.waystoneModActions) === JSON.stringify(['+ Add', 'Avoid']) &&
          atlasStyles.waystoneHeaderOnTitleLine &&
          atlasStyles.waystoneHeaderAtRight &&
          atlasStyles.tabletText === 'Tablets' &&
          atlasStyles.wayText === 'Waystone mods' &&
          atlasStyles.tabletTransform === 'uppercase' &&
          atlasStyles.wayLines === 1 &&
          atlasStyles.tabletLines === 1 &&
          atlasStyles.sameColor &&
          atlasStyles.sameFont &&
          atlasStyles.sameWeight &&
          atlasStyles.sameLetter &&
          buttonsShaped
      );
      await capture(atlasWindow, 'atlas-strategies');
      await atlasEval("document.querySelector('.atlas-setup-tablets')?.scrollIntoView({ block: 'center' }); true");
      await wait(250);
      await capture(atlasWindow, 'atlas-setup-headings');

      // Public Plans: description-first browser, like-only after a copy, copy updates and themed confirms.
      const atlasPublicUi = { opened: false };
      atlasPublicUi.heading = await atlasEval("document.getElementById('atlas-heading')?.textContent.trim() || ''");
      atlasPublicUi.documentTitle = await atlasEval('document.title');
      await atlasEval("document.getElementById('atlas-public-open').click(); true");
      atlasPublicUi.opened = await smokeWaitFor(
        () => atlasEval("document.querySelectorAll('#atlas-public-list .atlas-public-item').length === 3"),
        6000
      );
      if (!atlasPublicUi.opened) throw new Error('Public Plans did not load the public plan list');
      atlasPublicUi.initialFirst = await atlasEval("document.querySelector('#atlas-public-list .atlas-public-name')?.textContent || ''");
      atlasPublicUi.listShape = await atlasEval("(() => { const items = [...document.querySelectorAll('#atlas-public-list .atlas-public-item')]; return items.every((item) => item.querySelectorAll('.atlas-public-name,.atlas-public-meta').length === 2 && Boolean(item.querySelector('.atlas-public-item-top')) && !item.querySelector('.atlas-public-item-votes, .atlas-public-vote, [data-atlas-public-vote]')); })()");
      atlasPublicUi.firstLikes = await atlasEval("Number(document.querySelector('#atlas-public-list .atlas-public-likes b')?.textContent || '0')");
      atlasPublicUi.detailHasDescription = await atlasEval("(document.querySelector('#atlas-public-detail .atlas-public-description')?.textContent || '').includes('Community Delirium Rush shared by AtlasNerd.')");
      atlasPublicUi.detailHasSetup = await atlasEval("document.getElementById('atlas-public-detail').innerText.toLowerCase().includes('farming set-up')");
      atlasPublicUi.detailHasNodes = await atlasEval("document.getElementById('atlas-public-detail').innerText.toLowerCase().includes('allocated passives')");
      atlasPublicUi.detailHasGuide = await atlasEval("document.getElementById('atlas-public-detail').innerText.toLowerCase().includes('strategy guide')");
      atlasPublicUi.likeBlockedBeforeCopy = await atlasEval("!document.querySelector('#atlas-public-detail [data-atlas-public-like]') && (document.querySelector('#atlas-public-detail .atlas-public-like-note')?.textContent || '').includes('Copy this plan')");
      await atlasEval(`document.querySelector('[data-atlas-public-sort="liked"]').click(); true`);
      atlasPublicUi.topFirst = await smokeWaitFor(
        () => atlasEval("document.querySelector('#atlas-public-list .atlas-public-name')?.textContent === 'Community Breach Farm'"),
        3000
      );
      atlasPublicUi.topLikes = await atlasEval("Number(document.querySelector('#atlas-public-list .atlas-public-likes b')?.textContent || '0')");
      atlasPublicUi.rangeVisible = await atlasEval("Boolean(document.querySelector('.nyxih-select-atlas-public-range')) && !document.querySelector('.nyxih-select-atlas-public-range').hidden");
      atlasPublicUi.rangeOptions = await atlasEval("Array.from(document.getElementById('atlas-public-range').options).map((option) => option.value + ':' + option.textContent).join('|')");
      atlasPublicUi.hasLeagueFilter = await atlasEval("Boolean(document.getElementById('atlas-public-league')) && document.getElementById('atlas-public-league').options.length >= 2");
      const publicLeagueChoices = await atlasEval("Array.from(document.getElementById('atlas-public-league').options).map((option) => ({ value: option.value, text: option.textContent.trim() }))");
      const publicLeagueCurrent = await atlasEval("document.getElementById('atlas-public-league').value");
      const publicLeagueOther = publicLeagueChoices.find((entry) => entry.value && entry.value !== publicLeagueCurrent) || null;
      atlasPublicUi.leagueFilterOther = publicLeagueOther?.text || '';
      if (publicLeagueOther) {
        await atlasEval("document.querySelector('.nyxih-select-atlas-public-league .nyxih-select-button').click(); true");
        atlasPublicUi.leagueFilterMenu = await smokeWaitFor(
          () => atlasEval("(() => { const menu = document.querySelector('.nyxih-select-atlas-public-league .nyxih-select-menu'); if (!menu || menu.hidden) return false; const rect = menu.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight + 1; })()"),
          2000
        );
        atlasPublicUi.leagueFilterChose = await atlasEval(
          `(() => { const button = [...document.querySelectorAll('.nyxih-select-atlas-public-league .nyxih-select-option')].find((entry) => entry.textContent.trim() === ${JSON.stringify(publicLeagueOther.text)}); if (!button) return false; button.click(); return true; })()`
        );
        atlasPublicUi.leagueFilterZero = await smokeWaitFor(
          () => atlasEval(`document.getElementById('atlas-public-league').value === ${JSON.stringify(publicLeagueOther.value)} && document.querySelectorAll('#atlas-public-list .atlas-public-item').length === 0 && (document.querySelector('#atlas-public-list .atlas-public-empty')?.textContent || '').includes('No public plans in this league')`),
          3000
        );
        await atlasEval("document.querySelector('.nyxih-select-atlas-public-league .nyxih-select-button').click(); true");
        atlasPublicUi.leagueFilterAllChose = await atlasEval("(() => { const button = [...document.querySelectorAll('.nyxih-select-atlas-public-league .nyxih-select-option')].find((entry) => entry.textContent.trim() === 'All leagues'); if (!button) return false; button.click(); return true; })()");
        atlasPublicUi.leagueFilterRestored = await smokeWaitFor(
          () => atlasEval("document.getElementById('atlas-public-league').value === '' && document.querySelectorAll('#atlas-public-list .atlas-public-item').length === 3"),
          3000
        );
      }
      await atlasEval("(() => { const select = document.getElementById('atlas-public-range'); select.value = '7'; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
      atlasPublicUi.rangeSelected = await smokeWaitFor(() => atlasEval("document.getElementById('atlas-public-range').value === '7'"), 2500);
      await atlasEval("(() => { const input = document.getElementById('atlas-public-search'); input.value = 'atlasnerd'; input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
      atlasPublicUi.search = await smokeWaitFor(
        () => atlasEval("document.querySelectorAll('#atlas-public-list .atlas-public-item').length === 1 && document.querySelector('#atlas-public-list .atlas-public-name')?.textContent === 'Community Delirium Rush'"),
        4000
      );
      await atlasEval("(() => { const input = document.getElementById('atlas-public-search'); input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
      await smokeWaitFor(() => atlasEval("document.querySelectorAll('#atlas-public-list .atlas-public-item').length === 3"), 4000);
      const atlasPublicTargetId = await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-report]')?.dataset.atlasPublicReport || ''");
      atlasPublicUi.targetId = atlasPublicTargetId;
      atlasPublicUi.likesBefore = await atlasEval("Number(document.querySelector('#atlas-public-detail .atlas-public-liked-total b')?.textContent || '0')");
      atlasPublicUi.copyBefore = await atlasEval("Boolean(document.querySelector('#atlas-public-detail [data-atlas-public-copy]'))");
      await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-copy]')?.click(); true");
      atlasPublicUi.copied = await smokeWaitFor(async () => {
        const savedNow = atlasStore.read(app.getPath('userData'));
        const linked = savedNow.plans.find((plan) => plan.publicSource?.id === atlasPublicTargetId);
        return Boolean(linked) && await atlasEval("Boolean(document.querySelector('#atlas-public-detail [data-atlas-public-update]') && document.querySelector('#atlas-public-detail [data-atlas-public-like]'))");
      }, 5000);
      const copiedAfterPublic = atlasStore.read(app.getPath('userData')).plans.find((plan) => plan.publicSource?.id === atlasPublicTargetId);
      atlasPublicUi.copyId = copiedAfterPublic?.id || '';
      atlasPublicUi.modalStayedOpen = await atlasEval("!document.getElementById('atlas-public-backdrop').hidden");
      await wait(250);
      await capture(atlasWindow, 'atlas-public-copied');
      await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-like]')?.click(); true");
      atlasPublicUi.liked = await smokeWaitFor(async () => (await atlasEval("Number(document.querySelector('#atlas-public-detail .atlas-public-liked-total b')?.textContent || '0')")) === atlasPublicUi.likesBefore + 1, 3000);
      atlasPublicUi.likedInList = await smokeWaitFor(() => atlasEval(`Number(document.querySelector('#atlas-public-list .atlas-public-item[data-atlas-public-id="${atlasPublicTargetId}"] .atlas-public-likes b')?.textContent || '0') === ${atlasPublicUi.likesBefore + 1}`), 3000);
      await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-like]')?.click(); true");
      atlasPublicUi.likeRemoved = await smokeWaitFor(() => atlasEval(`Number(document.querySelector('#atlas-public-detail .atlas-public-liked-total b')?.textContent || '0') === ${atlasPublicUi.likesBefore}`), 3000);
      const publicSmokeItem = smokeAtlasPublicPlans.get(atlasPublicTargetId);
      publicSmokeItem.updatedAt = '2026-12-30T01:30:00.000Z';
      publicSmokeItem.plan.description = `${publicSmokeItem.plan.description} Updated by the creator.`;
      await atlasEval("document.getElementById('atlas-public-refresh').click(); true");
      atlasPublicUi.updateOffered = await smokeWaitFor(() => atlasEval("(document.querySelector('#atlas-public-detail .atlas-public-hint')?.textContent || '').includes('newer version')"), 4000);
      await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-update]')?.click(); true");
      atlasPublicUi.updateConfirmOpen = await smokeWaitFor(() => atlasEval("Boolean(document.querySelector('.nyxih-confirm-dialog[open]') && document.querySelector('#nyxih-confirm-title')?.textContent === 'Update your copy?')"), 3000);
      if (atlasPublicUi.updateConfirmOpen) {
        await wait(200);
        await capture(atlasWindow, 'nyxih-atlas-update-copy-confirm');
        await atlasEval(`document.querySelector('.nyxih-confirm-dialog [data-nyxih-confirm="cancel"]')?.click(); true`);
        atlasPublicUi.updateConfirmDismissed = await smokeWaitFor(() => atlasEval("!document.querySelector('.nyxih-confirm-dialog')"), 2000);
      }
      await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-update]')?.click(); true");
      await smokeWaitFor(() => atlasEval("Boolean(document.querySelector('.nyxih-confirm-dialog[open]'))"), 3000);
      await atlasEval(`document.querySelector('.nyxih-confirm-dialog [data-nyxih-confirm="confirm"]')?.click(); true`);
      atlasPublicUi.updatedCopy = await smokeWaitFor(() => {
        const savedNow = atlasStore.read(app.getPath('userData'));
        const linked = savedNow.plans.find((plan) => plan.publicSource?.id === atlasPublicTargetId);
        return Boolean(linked && linked.description.includes('Updated by the creator.') && linked.publicSource?.updatedAt === publicSmokeItem.updatedAt);
      }, 5000);
      atlasPublicUi.updateUpToDate = await smokeWaitFor(() => atlasEval("(document.querySelector('#atlas-public-detail .atlas-public-hint')?.textContent || '').includes('up to date')"), 3000);
      const atlasReportUi = { button: false, opened: false, requiresReason: false, submitted: false };
      atlasReportUi.button = await atlasEval("Boolean(document.querySelector('#atlas-public-detail [data-atlas-public-report]:not([disabled])'))");
      if (atlasReportUi.button) {
        const reportTarget = await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-report]')?.dataset.atlasPublicReport || ''");
        await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-report]').click(); true");
        atlasReportUi.opened = await smokeWaitFor(
          () => atlasEval("document.getElementById('atlas-report-dialog')?.open === true && document.getElementById('atlas-report-fields')?.hidden === false && document.getElementById('atlas-report-submit')?.hidden === false && document.querySelectorAll('#atlas-report-reason option').length >= 7"),
          2500
        );
        if (atlasReportUi.opened) {
          await atlasEval("document.getElementById('atlas-report-submit').click(); true");
          atlasReportUi.requiresReason = await smokeWaitFor(
            () => atlasEval("document.getElementById('atlas-report-error')?.hidden === false && document.getElementById('atlas-report-error')?.textContent.includes('Choose a report reason first')") && smokeAtlasPublicReports.length === 0,
            2000
          );
          await atlasEval("(() => { const reason = document.getElementById('atlas-report-reason'); reason.value = 'rmt'; reason.dispatchEvent(new Event('change', { bubbles: true })); const note = document.getElementById('atlas-report-note'); note.value = 'Smoke RMT note in public annotation.'; note.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
          await wait(250);
          await capture(atlasWindow, 'atlas-public-report');
          await atlasEval("document.getElementById('atlas-report-submit').click(); true");
          atlasReportUi.submitted = await smokeWaitFor(
            () => smokeAtlasPublicReports.length === 1 && atlasEval("document.getElementById('atlas-report-dialog')?.open === false && document.querySelector('#atlas-public-detail [data-atlas-public-report]')?.disabled === true && document.querySelector('#atlas-public-detail [data-atlas-public-report]')?.textContent.trim() === 'Reported'"),
            3000
          );
          const sentReport = smokeAtlasPublicReports[0] || {};
          atlasReportUi.record = { ...sentReport };
          atlasReportUi.targetMatches = sentReport.targetType === 'public_plan' && sentReport.targetId === reportTarget && sentReport.reason === 'rmt' && sentReport.note === 'Smoke RMT note in public annotation.';
        }
      }
      atlasPublicUi.report = atlasReportUi;
      await wait(350);
      await capture(atlasWindow, 'atlas-public-plans');
      await atlasEval("document.getElementById('atlas-public-close').click(); true");
      atlasPublicUi.closed = await smokeWaitFor(() => atlasEval("document.getElementById('atlas-public-backdrop').hidden"), 2000);
      await atlasEval("document.getElementById('atlas-description-open')?.click(); true");
      atlasPublicUi.descriptionDialog = await smokeWaitFor(() => atlasEval("document.getElementById('atlas-description-dialog')?.open === true"), 2000);
      await atlasEval("(() => { const field = document.getElementById('atlas-description-editor'); field.textContent = 'Smoke authored description.\\nSecond line.'; field.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
      atlasPublicUi.descriptionToolbar = await atlasEval(`(() => {
        const field = document.getElementById('atlas-description-editor');
        const button = document.querySelector('[data-rich-toolbar="atlas-description-editor"] [data-rich-format="b"]');
        const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const start = String(node.nodeValue || '').indexOf('Second line.');
          if (start < 0) continue;
          const range = document.createRange();
          range.setStart(node, start);
          range.setEnd(node, start + 'Second line.'.length);
          const selection = getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          button.click();
          return true;
        }
        return false;
      })()`);
      await atlasEval("document.getElementById('atlas-description-save').click(); true");
      atlasPublicUi.descriptionSaved = await smokeWaitFor(() => {
        const savedNow = atlasStore.read(app.getPath('userData'));
        return savedNow.plans.find((plan) => plan.id === atlasPublicUi.copyId)?.description === 'Smoke authored description.\n[b]Second line.[/b]';
      }, 3000);
      atlasPublicUi.descriptionButton = await atlasEval("document.getElementById('atlas-description-open')?.textContent.trim() || ''");
      const atlasLeagueUi = await atlasEval("(() => { const select = document.getElementById('atlas-league-select'); return { value: select?.value || '', options: [...(select?.options || [])].map((option) => option.value) }; })()");
      atlasPublicUi.leagueSelected = atlasLeagueUi.value;
      const atlasOtherLeague = atlasLeagueUi.options.find((value) => value && value !== atlasLeagueUi.value) || '';
      if (atlasOtherLeague) {
        const atlasOtherLeagueLabel = await atlasEval(
          `(() => { const select = document.getElementById('atlas-league-select'); return [...select.options].find((option) => option.value === ${JSON.stringify(atlasOtherLeague)})?.textContent.trim() || ''; })()`
        );
        await atlasEval("document.querySelector('.nyxih-select-atlas-league-select .nyxih-select-button').click(); true");
        atlasPublicUi.leagueMenuOpen = await smokeWaitFor(
          () => atlasEval("(() => { const menu = document.querySelector('.nyxih-select-atlas-league-select .nyxih-select-menu'); if (!menu || menu.hidden) return false; const rect = menu.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight + 1; })()"),
          2000
        );
        atlasPublicUi.leagueOptionClicked = await atlasEval(
          `(() => { const button = [...document.querySelectorAll('.nyxih-select-atlas-league-select .nyxih-select-option')].find((entry) => entry.textContent.trim() === ${JSON.stringify(atlasOtherLeagueLabel)}); if (!button) return false; button.click(); return true; })()`
        );
        atlasPublicUi.leagueSaved = await smokeWaitFor(() => {
          const savedNow = atlasStore.read(app.getPath('userData'));
          return savedNow.plans.find((plan) => plan.id === atlasPublicUi.copyId)?.league === atlasOtherLeague;
        }, 3000);
        atlasPublicUi.leagueValue = atlasOtherLeague;
      } else { atlasPublicUi.leagueSaved = false; }

      // Updating your own Public Plan must push the latest saved original to
      // the same listing (same id/likes) without removing and republishing.
      const ownPublicItem = [...smokeAtlasPublicPlans.values()].find((item) => item.isOwn);
      const ownPublicId = ownPublicItem?.id || '';
      atlasPublicUi.ownPublicId = ownPublicId;
      if (ownPublicItem) {
        const ownOriginal = atlasStore.read(app.getPath('userData')).plans.find((plan) => plan.id === ownPublicItem.plan?.id);
        const ownOriginalName = ownOriginal?.name || ownPublicItem.plan?.name || '';
        const ownNamePick = ownOriginalName ? await chooseAtlas(ownOriginalName) : null;
        atlasPublicUi.ownOriginalSelected = Boolean(ownNamePick?.clicked) && await smokeWaitFor(async () => readActiveAtlas()?.id === ownOriginal?.id, 5000);
        if (atlasPublicUi.ownOriginalSelected) {
          const ownUpdatedDescription = 'Smoke own public listing update.';
          await atlasEval("document.getElementById('atlas-description-open')?.click(); true");
          const ownDialogOpen = await smokeWaitFor(() => atlasEval("document.getElementById('atlas-description-dialog')?.open === true"), 2000);
          if (ownDialogOpen) {
            await atlasEval(`(() => { const field = document.getElementById('atlas-description-editor'); field.textContent = ${JSON.stringify(ownUpdatedDescription)}; field.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
            await atlasEval("document.getElementById('atlas-description-save').click(); true");
            atlasPublicUi.ownDescriptionSaved = await smokeWaitFor(() => readActiveAtlas()?.description === ownUpdatedDescription, 3000);
          }
          const ownBefore = smokeAtlasPublicPlans.get(ownPublicId);
          const ownLikesBefore = ownBefore?.likes;
          const ownPublishedBefore = ownBefore?.publishedAt;
          const ownMapSizeBefore = smokeAtlasPublicPlans.size;
          await atlasEval("document.getElementById('atlas-public-open').click(); true");
          atlasPublicUi.ownPublicOpened = await smokeWaitFor(
            () => atlasEval(`Boolean(document.querySelector('#atlas-public-list .atlas-public-item[data-atlas-public-id="${ownPublicId}"]'))`),
            5000
          );
          if (atlasPublicUi.ownPublicOpened) {
            await atlasEval(`document.querySelector('#atlas-public-list .atlas-public-item[data-atlas-public-id="${ownPublicId}"] .atlas-public-pick').click(); true`);
            atlasPublicUi.ownPublicDetail = await smokeWaitFor(
              () => atlasEval("Boolean(document.querySelector('#atlas-public-detail [data-atlas-public-update-own]')) && (document.querySelector('#atlas-public-detail .atlas-public-like-note')?.textContent || '').includes('This is your public plan.') && !document.querySelector('#atlas-public-detail [data-atlas-public-copy]') && !document.querySelector('#atlas-public-detail [data-atlas-public-update]')"),
              3000
            );
            await capture(atlasWindow, 'atlas-own-public-update');
            const ownUpdatedAtBeforeClick = smokeAtlasPublicPlans.get(ownPublicId)?.updatedAt;
            await atlasEval("document.querySelector('#atlas-public-detail [data-atlas-public-update-own]').click(); true");
            atlasPublicUi.ownUpdated = await smokeWaitFor(() => {
              const item = smokeAtlasPublicPlans.get(ownPublicId);
              return Boolean(item) &&
                item.plan?.description === ownUpdatedDescription &&
                item.updatedAt !== ownUpdatedAtBeforeClick &&
                item.likes === ownLikesBefore &&
                item.publishedAt === ownPublishedBefore &&
                smokeAtlasPublicPlans.size === ownMapSizeBefore;
            }, 5000);
            atlasPublicUi.ownUpdateNotice = await atlasEval("document.querySelector('.atlas-toast')?.textContent || ''");
            atlasPublicUi.ownDetailAfter = await atlasEval("document.querySelector('#atlas-public-detail .atlas-public-description')?.textContent || ''");
            await atlasEval("document.getElementById('atlas-public-close').click(); true");
            atlasPublicUi.ownPublicClosed = await smokeWaitFor(() => atlasEval("document.getElementById('atlas-public-backdrop').hidden"), 2000);
          }
        }
      }
      const atlasRestoreB = await chooseAtlas('Smoke Atlas Farm B Updated');
      atlasPublicUi.restoredPlanB = Boolean(atlasRestoreB?.clicked) && await smokeWaitFor(async () => readActiveAtlas()?.id === planB.id, 5000);
      atlasUiDetails.public = atlasPublicUi;
      const atlasPublicPlansUiOk = Boolean(
        atlasPublicUi.heading === 'Farming Plans' &&
          atlasPublicUi.documentTitle === 'Nyxih — Farming Plans' &&
          atlasPublicUi.opened &&
          atlasPublicUi.initialFirst === 'Community Delirium Rush' &&
          atlasPublicUi.listShape &&
          atlasPublicUi.firstLikes === 3 &&
          atlasPublicUi.detailHasDescription &&
          !atlasPublicUi.detailHasSetup &&
          !atlasPublicUi.detailHasNodes &&
          !atlasPublicUi.detailHasGuide &&
          atlasPublicUi.likeBlockedBeforeCopy &&
          atlasPublicUi.topFirst &&
          atlasPublicUi.topLikes === 7 &&
          atlasPublicUi.rangeVisible &&
          atlasPublicUi.rangeOptions.startsWith('all:All time') &&
          atlasPublicUi.rangeOptions.includes('|7:Last 7 days') &&
          atlasPublicUi.rangeOptions.includes('|14:Last 14 days') &&
          atlasPublicUi.rangeOptions.includes('|28:Last 28 days') &&
          atlasPublicUi.hasLeagueFilter &&
          atlasPublicUi.leagueFilterMenu &&
          atlasPublicUi.leagueFilterChose &&
          atlasPublicUi.leagueFilterZero &&
          atlasPublicUi.leagueFilterAllChose &&
          atlasPublicUi.leagueFilterRestored &&
          atlasPublicUi.rangeSelected &&
          atlasPublicUi.search &&
          atlasPublicUi.copyBefore &&
          atlasPublicUi.copied &&
          atlasPublicUi.modalStayedOpen &&
          atlasPublicUi.liked &&
          atlasPublicUi.likedInList &&
          atlasPublicUi.likeRemoved &&
          atlasPublicUi.updateOffered &&
          atlasPublicUi.updateConfirmOpen &&
          atlasPublicUi.updateConfirmDismissed &&
          atlasPublicUi.updatedCopy &&
          atlasPublicUi.updateUpToDate &&
          atlasReportUi.button &&
          atlasReportUi.opened &&
          atlasReportUi.requiresReason &&
          atlasReportUi.submitted &&
          atlasReportUi.targetMatches &&
          atlasPublicUi.closed &&
          atlasPublicUi.descriptionDialog &&
          atlasPublicUi.descriptionToolbar &&
          atlasPublicUi.descriptionSaved &&
          atlasPublicUi.descriptionButton === 'Edit description' &&
          Boolean(atlasPublicUi.leagueSelected) &&
          atlasPublicUi.leagueMenuOpen &&
          atlasPublicUi.leagueOptionClicked &&
          atlasPublicUi.leagueSaved &&
          atlasPublicUi.ownOriginalSelected &&
          atlasPublicUi.ownDescriptionSaved &&
          atlasPublicUi.ownPublicOpened &&
          atlasPublicUi.ownPublicDetail &&
          atlasPublicUi.ownUpdated &&
          String(atlasPublicUi.ownDetailAfter || '').includes('Smoke own public listing update.') &&
          atlasPublicUi.ownPublicClosed &&
          atlasPublicUi.restoredPlanB
      );
      console.log('SMOKE_ATLAS_PUBLIC ' + JSON.stringify(atlasPublicUi));
      if (!atlasPublicPlansUiOk) {
        atlasStrategiesUiOk = false;
        throw new Error('Public Plans description, likes, copy update, league or themed confirm failed');
      }
      atlasStrategiesUiOk = atlasStrategiesUiOk && atlasPublicPlansUiOk;

      // Delete must not resurrect the active strategy. Rename B via its live
      // input (leaving a pending debounce), immediately accept the Delete
      // prompt, then verify the store, active selection and UI all forget it.
      const beforeDeleteState = atlasStore.read(app.getPath('userData'));
      await atlasEval(`(() => {
        const input = document.getElementById('atlas-name');
        input.value = 'Smoke Atlas Pending Delete';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('atlas-delete').click();
        return true;
      })()`);
      const deleteConfirmOpen = await smokeWaitFor(() => atlasEval("Boolean(document.querySelector('.nyxih-confirm-dialog[open]') && (document.querySelector('#nyxih-confirm-title')?.textContent || '').includes('Smoke Atlas Pending Delete'))"), 3000);
      const deleteConfirmUi = deleteConfirmOpen ? await atlasEval("({ title: document.getElementById('nyxih-confirm-title')?.textContent || '', message: document.getElementById('nyxih-confirm-message')?.textContent || '', buttons: [...document.querySelectorAll('.nyxih-confirm-dialog [data-nyxih-confirm]')].map((button) => button.textContent.trim()) })") : null;
      if (deleteConfirmOpen) {
        await wait(250);
        await capture(atlasWindow, 'nyxih-atlas-delete-confirm');
        await atlasEval(`document.querySelector('.nyxih-confirm-dialog [data-nyxih-confirm="cancel"]')?.click(); true`);
        await smokeWaitFor(() => atlasEval("!document.querySelector('.nyxih-confirm-dialog')"), 2000);
      }
      const deleteCancelKept = atlasStore.read(app.getPath('userData')).plans.some((plan) => plan.id === planB.id);
      await atlasEval("document.getElementById('atlas-delete').click(); true");
      const deleteConfirmAgain = await smokeWaitFor(() => atlasEval("Boolean(document.querySelector('.nyxih-confirm-dialog[open]'))"), 3000);
      if (deleteConfirmAgain) {
        await atlasEval(`document.querySelector('.nyxih-confirm-dialog [data-nyxih-confirm="confirm"]')?.click(); true`);
      }
      const deleteRemoved = await smokeWaitFor(() => {
        const stored = atlasStore.read(app.getPath('userData'));
        return stored.plans.length === beforeDeleteState.plans.length - 1 &&
          !stored.plans.some((plan) => plan.id === planB.id) &&
          stored.activePlanId !== planB.id;
      }, 5000);
      await wait(500);
      const afterDeleteState = atlasStore.read(app.getPath('userData'));
      const afterDeleteActive = afterDeleteState.plans.find(
        (plan) => plan.id === afterDeleteState.activePlanId
      );
      const afterDeleteUi = await atlasEval(`({
        name: document.getElementById('atlas-name')?.value || '',
        heading: document.getElementById('atlas-tree-title')?.textContent || ''
      })`);
      atlasDeleteOk = Boolean(
        deleteConfirmOpen &&
          deleteConfirmUi?.title === 'Delete “Smoke Atlas Pending Delete”?' &&
          deleteConfirmUi?.buttons?.includes('Delete strategy') &&
          deleteConfirmUi?.buttons?.includes('Cancel') &&
          deleteConfirmAgain &&
          deleteCancelKept &&
          deleteRemoved &&
          afterDeleteState.plans.length === beforeDeleteState.plans.length - 1 &&
          !afterDeleteState.plans.some((plan) => plan.id === planB.id || plan.name === 'Smoke Atlas Pending Delete') &&
          afterDeleteActive &&
          afterDeleteUi.name === afterDeleteActive.name &&
          afterDeleteUi.heading === afterDeleteActive.name.toUpperCase()
      );
      atlasUiDetails.delete = {
        confirmOpen: deleteConfirmOpen,
        confirmAgain: deleteConfirmAgain,
        confirmUi: deleteConfirmUi,
        cancelKept: deleteCancelKept,
        deleteRemoved,
        beforeCount: beforeDeleteState.plans.length,
        afterCount: afterDeleteState.plans.length,
        activeId: afterDeleteState.activePlanId,
        activeName: afterDeleteActive?.name || '',
        uiName: afterDeleteUi.name,
        uiHeading: afterDeleteUi.heading
      };
      atlasStrategiesUiOk = atlasStrategiesUiOk && atlasDeleteOk;
      if (atlasDeleteOk) await capture(atlasWindow, 'atlas-after-delete');
      // A PoE 2 multi-choice keystone must show its chosen option's icon, not
      // repeatedly show the generic base icon for every option.
      let atlasChoiceIconDetails = null;
      try {
        await atlasEval("(() => { const q = document.getElementById('atlas-search'); if (!q) return false; q.value = 'History of the Faridun'; q.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
        const choiceResult = await smokeWaitFor(() => atlasEval("document.querySelectorAll('#atlas-results .atlas-result').length > 0 && document.querySelector('#atlas-results .atlas-result')?.textContent.includes('History of the Faridun')"), 3000);
        if (choiceResult) await atlasEval("document.querySelector('#atlas-results .atlas-result')?.click(); true");
        const choiceDetail = choiceResult && await smokeWaitFor(() => atlasEval("!document.getElementById('atlas-detail')?.hidden && document.querySelector('#atlas-detail h2')?.textContent === 'History of the Faridun' && document.getElementById('atlas-toggle-node')?.textContent.includes('Allocate path')"), 3000);
        if (choiceDetail) await atlasEval("document.getElementById('atlas-toggle-node')?.click(); true");
        const choiceDialog = choiceDetail && await smokeWaitFor(() => atlasEval("!document.getElementById('atlas-choice-backdrop')?.hidden && document.querySelectorAll('#atlas-choice-content [data-choice-index]').length === 2"), 3000);
        if (choiceDialog) await atlasEval("document.querySelector('#atlas-choice-content [data-choice-index=\"0\"]')?.click(); true");
        const choicePersisted = choiceDialog && await smokeWaitFor(() => {
          const currentState = atlasStore.read(app.getPath('userData'));
          const active = currentState.plans.find((plan) => plan.id === currentState.activePlanId);
          return Boolean(active && active.choices?.['30270'] === 0 && active.nodes.includes(30270));
        }, 4000);
        const expectedChoiceIcon = atlasStore.treeFor('poe2').nodes['30270'].choices[0].icon;
        atlasChoiceIconOk = Boolean(choiceResult && choiceDetail && choiceDialog && choicePersisted && expectedChoiceIcon === 'atlas-icons/atlastrees-desertbiome.webp');
        atlasChoiceIconDetails = { choiceResult, choiceDetail, choiceDialog, choicePersisted, expectedChoiceIcon };
        if (choicePersisted) {
          await wait(350);
          await capture(atlasWindow, 'atlas-choice-option-art');
        }
      } catch (choiceError) { atlasChoiceIconDetails = { error: choiceError?.message || String(choiceError) }; }
      atlasUiDetails.choiceIcon = atlasChoiceIconDetails;
      if (!atlasChoiceIconOk) console.log('SMOKE_ATLAS_CHOICE_ICON ' + JSON.stringify(atlasChoiceIconDetails, null, 2));
      atlasStrategiesUiOk = atlasStrategiesUiOk && atlasChoiceIconOk;
      // PoE 1 3.30 Atlas: official 1118-node tree, independent saved plans,
      // 150-point budget and a game selector that lives inside Farming Plans.
      let atlasPoe1Ready = false, atlasPoe1Search = false, atlasPoe1Detail = false, atlasPoe1Allocated = false, atlasPoe2Restored = false;
      let atlasPoe1Points = '';
      try {
        atlasGamePreferenceBefore = await atlasEval("localStorage.getItem('nyxih.atlas.game')");
        atlasGamePreferenceChanged = true;
        await atlasEval("document.querySelector('[data-atlas-game=\"poe1\"]')?.click(); true");
        atlasPoe1Ready = await smokeWaitFor(async () => {
          const ui = await atlasEval(`(() => ({ label: document.getElementById('atlas-game-label')?.textContent || '', selected: document.querySelector('[data-atlas-game="poe1"]')?.getAttribute('aria-selected') || '', budget: document.getElementById('atlas-points')?.textContent || '', setupHidden: document.querySelector('.atlas-setup')?.hidden === true, plans: document.getElementById('atlas-plan-select')?.options.length || 0 }))()`);
          if (ui.label !== 'PATH OF EXILE 1' || ui.selected !== 'true' || !ui.budget.includes('/ 150 points spent') || !ui.setupHidden || ui.plans < 1) return false;
          const state = atlasStore.read(app.getPath('userData'));
          const active = state.plans.find((plan) => plan.id === state.activePlanIds?.poe1);
          return Boolean(active && active.game === 'poe1' && active.patch === '3.30.0c' && state.activePlanIds?.poe1 === active.id);
        }, 6000);
        if (atlasPoe1Ready) {
          await wait(350);
          await capture(atlasWindow, 'atlas-poe1');
        }
        await atlasEval("(() => { const q = document.getElementById('atlas-search'); if (!q) return false; q.value = 'Thread Drop Chance'; q.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
        atlasPoe1Search = await smokeWaitFor(() => atlasEval("document.querySelectorAll('#atlas-results .atlas-result').length > 0 && document.querySelector('#atlas-results .atlas-result')?.textContent.includes('Thread Drop Chance')"), 3000);
        if (atlasPoe1Search) await atlasEval("document.querySelector('#atlas-results .atlas-result')?.click(); true");
        atlasPoe1Detail = atlasPoe1Search && await smokeWaitFor(() => atlasEval("!document.getElementById('atlas-detail')?.hidden && document.getElementById('atlas-detail')?.textContent.includes('Thread Drop Chance') && document.getElementById('atlas-toggle-node')?.textContent.includes('Allocate path')"), 3000);
        if (atlasPoe1Detail) await atlasEval("document.getElementById('atlas-toggle-node')?.click(); true");
        atlasPoe1Allocated = atlasPoe1Detail && await smokeWaitFor(() => {
          const state = atlasStore.read(app.getPath('userData'));
          const active = state.plans.find((plan) => plan.id === state.activePlanIds?.poe1);
          return Boolean(active && active.nodes.includes(31) && active.nodes.length >= 9);
        }, 5000);
        atlasPoe1Points = await atlasEval("document.getElementById('atlas-points')?.textContent || ''");
        await atlasEval("document.querySelector('[data-atlas-game=\"poe2\"]')?.click(); true");
        atlasPoe2Restored = await smokeWaitFor(() => atlasEval("document.getElementById('atlas-game-label')?.textContent === 'PATH OF EXILE 2' && document.querySelector('[data-atlas-game=\"poe2\"]')?.getAttribute('aria-selected') === 'true' && document.querySelector('.atlas-setup')?.hidden === false && document.querySelectorAll('#atlas-plan-select option').length >= 1"), 6000);
        if (atlasPoe2Restored) await capture(atlasWindow, 'atlas-poe2-restored');
        atlasPoe1Ok = Boolean(atlasPoe1Ready && atlasPoe1Search && atlasPoe1Detail && atlasPoe1Allocated && atlasPoe1Points.includes('/ 150 points spent') && atlasPoe2Restored);
        atlasUiDetails.poe1 = { atlasPoe1Ready, atlasPoe1Search, atlasPoe1Detail, atlasPoe1Allocated, atlasPoe1Points, atlasPoe2Restored };
      } catch (poe1Error) { atlasUiDetails.poe1 = { error: poe1Error?.message || String(poe1Error) }; }
      if (!atlasPoe1Ok) console.log('SMOKE_ATLAS_POE1 ' + JSON.stringify(atlasUiDetails.poe1, null, 2));
      atlasStrategiesUiOk = atlasStrategiesUiOk && atlasPoe1Ok;
    } catch (error) {
      atlasUiDetails.error = error?.message || String(error);
      atlasStrategiesUiOk = false;
    } finally {
      try {
        if (atlasGamePreferenceChanged && atlasWindow && !atlasWindow.isDestroyed()) {
          await atlasWindow.webContents.executeJavaScript(`(() => { const old = ${JSON.stringify(atlasGamePreferenceBefore)}; if (old === null) localStorage.removeItem('nyxih.atlas.game'); else localStorage.setItem('nyxih.atlas.game', old); return true; })()`);
        }
      } catch { /* best effort */ }
      try { closeAtlasWindow(); } catch { /* best effort */ }
      try {
        if (atlasOriginalBytes) fs.writeFileSync(atlasPlansPath, atlasOriginalBytes);
        else if (fs.existsSync(atlasPlansPath)) fs.unlinkSync(atlasPlansPath);
        atlasPlansRestoredOk = atlasOriginalBytes
          ? Buffer.compare(fs.readFileSync(atlasPlansPath), atlasOriginalBytes) === 0
          : !fs.existsSync(atlasPlansPath);
      } catch (error) {
        atlasUiDetails.restoreError = error?.message || String(error);
        atlasPlansRestoredOk = false;
      }
    }
    if (!atlasStrategiesUiOk || !atlasPlansRestoredOk) {
      console.log('SMOKE_ATLAS_UI ' + JSON.stringify(atlasUiDetails, null, 2));
    }

    /* ---------------- Services: live wiring against the SMOKE transport ---------------- */
    // Everything here runs on the deterministic in-process smoke transport and a
    // recorded game adapter: no production network, no real game input and no
    // real token/userData writes. Two fresh runtimes cover the unlinked -> link
    // buyer flow and the seeded linked seller/buyer flow.
    const servicesTokenPath = path.join(app.getPath('userData'), 'services-token.bin');
    const realServicesDir = path.join(process.env.APPDATA || '', 'Nyxih');
    const realServicesTokenPath = path.join(realServicesDir, 'services-token.bin');
    const realServicesSettingsPath = path.join(realServicesDir, 'settings.json');
    const svcFileState = (file) => {
      try {
        const stat = fs.statSync(file);
        return { exists: true, size: stat.size, mtimeMs: Math.round(stat.mtimeMs) };
      } catch {
        return { exists: false, size: 0, mtimeMs: 0 };
      }
    };
    const svcFileServices = (file) => {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        return JSON.stringify(parsed && typeof parsed === 'object' ? parsed.services ?? null : null);
      } catch {
        return 'missing';
      }
    };
    const svcTokenFileBefore = svcFileState(servicesTokenPath);
    const svcSettingsBefore = JSON.stringify(settingsStore.get().services || null);
    const svcRealTokenBefore = svcFileState(realServicesTokenPath);
    const svcRealServicesBefore = svcFileServices(realServicesSettingsPath);

    const svcEval = (win, script) => win.webContents.executeJavaScript(script);
    const svcWaitFor = async (win, script, { timeout = 7000, interval = 120, label = 'condition' } = {}) => {
      const started = Date.now();
      while (Date.now() - started < timeout) {
        try {
          if (win && !win.isDestroyed()) {
            const value = await svcEval(win, script);
            if (value) return value;
          }
        } catch {
          /* window may be mid-render */
        }
        await wait(interval);
      }
      throw new Error(`Services smoke timed out waiting for ${label}`);
    };
    const svcWaitForFlag = async (checkFn, label, timeout = 7000) => {
      const started = Date.now();
      while (Date.now() - started < timeout) {
        try {
          if (checkFn()) return true;
        } catch {
          /* keep polling */
        }
        await wait(110);
      }
      throw new Error(`Services smoke timed out waiting for ${label}`);
    };
    const svcClick = async (win, selector) => {
      const clicked = await svcEval(
        win,
        `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`
      );
      if (!clicked) throw new Error(`Services smoke could not click ${selector}`);
    };
    const svcSetInput = async (win, selector, value) => {
      const set = await svcEval(
        win,
        `(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return false;
          el.focus();
          el.value = ${JSON.stringify(value)};
          el.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        })()`
      );
      if (!set) throw new Error(`Services smoke could not set ${selector}`);
      await wait(90);
    };
    const svcSetSelect = async (win, selector, value) => {
      const set = await svcEval(
        win,
        `(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return false;
          el.value = ${JSON.stringify(value)};
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()`
      );
      if (!set) throw new Error(`Services smoke could not select ${selector}`);
      await wait(170);
    };
    const svcNoDemo = async (win, rootSelector = '') =>
      svcEval(
        win,
        `(() => {
          const root = ${rootSelector ? `document.querySelector(${JSON.stringify(rootSelector)})` : 'document.body'};
          const bad = document.querySelector('.services-preview-strip, .services-preview-chip, [data-action^="demo-"], [data-action^="new-"]');
          const text = root ? root.innerText : '';
          return !bad && !/Preview\s+mode|Preview\s+join|Preview\s+leave|New\s+sample\s+request|Preview\s+incoming|Sample\s+listings|CraftyMira/.test(text);
        })()`
      );

    const svcCleanCaptures = async (win) => {
      // Persistent banners/toasts from earlier smoke actions would otherwise sit in
      // release screenshots: dismiss the banner and wait out the toast first.
      await svcEval(
        win,
        "(() => { const b = document.querySelector('.services-banners .svc-banner-close'); if (b) b.click(); return true; })()"
      ).catch(() => {});
      const started = Date.now();
      while (Date.now() - started < 4200) {
        const toast = await svcEval(win, "Boolean(document.querySelector('.svc-toast'))").catch(() => false);
        if (!toast) break;
        await wait(150);
      }
      await wait(160);
    };

    // ---- A. Unlinked browse -> GGG identity (deterministic SMOKE fixture) -> prepare/send request ----
    const linkProfile = {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      character: 'SmokeChar',
      className: 'Warden',
      level: 42
    };
    await installServicesRuntime({
      transport: createSmokeTransport(),
      game: createSmokeGameAdapter(),
      noSmokeToken: true,
      incomingPollMs: 600000,
      heartbeatMs: 600000,
      getProfile: () => ({ ...linkProfile }),
      getLogStatus: () => ({ watching: true, path: 'C:/smoke/Client.txt', error: null, afk: false })
    });
    await servicesBridge.whenIdle();
    const svcGameA = servicesSmoke.game;
    const svcTransportA = servicesSmoke.transport;
    const linkedUserNow = () => {
      const snap = svcTransportA.snapshot();
      return {
        snap,
        user: Object.values(snap.users).find((entry) => String(entry.id).startsWith('usr_smoke_link_')) || null
      };
    };

    await openServicesWindow({ tab: 'board' });
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-card').length >= 3", { label: 'unlinked live board' });
    await wait(300);
    servicesLogoOk = await servicesWindow.webContents.executeJavaScript(
      "new Promise((resolve) => { const image = document.querySelector('.services-brand-mark img'); if (!image) return resolve(false); if (image.complete && image.naturalWidth > 0) return resolve(true); const done = (ok) => resolve(Boolean(ok)); image.addEventListener('load', () => done(image.naturalWidth > 0), { once: true }); image.addEventListener('error', () => done(false), { once: true }); setTimeout(() => done(image.complete && image.naturalWidth > 0), 2500); })"
    );
    const unlinkedOpen = await svcEval(
      servicesWindow,
      `(() => ({
        cards: document.querySelectorAll('.svc-card').length,
        linkButtons: document.querySelectorAll('.services-me-card [data-action="open-identity"]').length,
        banner: document.querySelector('.services-banners')?.innerText || '',
        identity: document.querySelector('.services-me-card')?.innerText || ''
      }))()`
    );
    servicesUnlinkedOk = Boolean(
      unlinkedOpen.cards >= 3 &&
        unlinkedOpen.linkButtons >= 1 &&
        /Browsing without a linked identity/i.test(unlinkedOpen.banner) &&
        /No identity linked/i.test(unlinkedOpen.identity)
    );
    if (!servicesUnlinkedOk) console.log('SMOKE_SERVICES_UNLINKED ' + JSON.stringify(unlinkedOpen, null, 2));
    // The Services "Login with GGG account" path must bring up the Companion
    // account view (not merely close a modal behind the Services window).
    const servicesGggOpen = await svcEval(
      servicesWindow,
      "window.nyxih.openGggAccount().then(() => true).catch(() => false)"
    );
    let companionGggState = null;
    if (companionWindow && !companionWindow.isDestroyed()) {
      companionGggState = await companionWindow.webContents.executeJavaScript(`(async () => {
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        let account = false;
        for (let i = 0; i < 40; i += 1) {
          account = !!document.querySelector('.account-view') && !document.getElementById('view-account')?.hidden;
          if (account) break;
          await wait(100);
        }
        return { account, view: !!document.querySelector('.account-view') };
      })()`);
    }
    const companionGggVisible = Boolean(companionWindow && !companionWindow.isDestroyed() && companionWindow.isVisible());
    if (!servicesGggOpen || !companionGggVisible || !companionGggState?.account || !companionGggState?.view) {
      throw new Error('Services Login with GGG account did not bring up the Companion account view');
    }
    await companionWindow.webContents.executeJavaScript(
      "document.querySelector('.rail-btn[data-view=\"mini\"]')?.click(); true"
    );
    await wait(200);
    const servicesLinks = await svcEval(
      servicesWindow,
      `(() => {
        const side = document.querySelector('.services-side');
        const safety = side?.querySelector('.services-side-safety');
        const external = [...document.querySelectorAll('a[href], [data-open-url], [data-action="open-url"]')].map((el) => ({
          tag: el.tagName,
          href: el.getAttribute('href') || '',
          url: el.getAttribute('data-url') || '',
          openUrl: el.getAttribute('data-open-url') || ''
        }));
        const text = document.body.innerText || '';
        return {
          hasSideCommunity: !!document.getElementById('services-side-community'),
          hasSideCommunityClass: !!document.querySelector('.services-side-community'),
          hasKofiText: /ko-fi|kofi/i.test(text),
          hasDiscordLinkText: /discord\\.gg|Join the (Nyxih )?Discord/i.test(text),
          externalLinks: external,
          externalCount: external.length,
          safetyIsLast: !!(side && safety && safety.nextElementSibling === null),
          sideCommunityText: /community & support/i.test(side ? side.innerText : ''),
          sideText: side ? side.innerText : ''
        };
      })()`
    );
    const servicesCleanOk = Boolean(
      servicesLinks.hasSideCommunity === false &&
        servicesLinks.hasSideCommunityClass === false &&
        servicesLinks.hasKofiText === false &&
        servicesLinks.hasDiscordLinkText === false &&
        servicesLinks.externalCount === 0 &&
        servicesLinks.safetyIsLast === true &&
        servicesLinks.sideCommunityText === false
    );
    community.services = servicesCleanOk;
    if (!servicesCleanOk) communityLinkFailures.push({ label: 'services window links', servicesLinks });

    await svcClick(servicesWindow, '.services-me-card [data-action="open-identity"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Link Services identity\"]')", { label: 'link identity modal' });
    await wait(400);
    await checkNoCommunityLinks('identity modal', servicesWindow, '.svc-modal ');
    const gggIdentity = await svcEval(
      servicesWindow,
      `(() => {
        const modal = document.querySelector('.svc-modal[aria-label="Link Services identity"]');
        const submit = modal?.querySelector('[data-action="identity-submit"]');
        return {
          open: !!modal,
          hasDisplayField: !!modal?.querySelector('#identity-displayName'),
          hasCharacterSelect: !!modal?.querySelector('#identity-poeCharacter'),
          hasLevel: !!modal?.querySelector('#identity-level'),
          hasShowLevel: !!modal?.querySelector('#identity-showLevel'),
          refreshButton: !!modal?.querySelector('[data-action="refresh-ggg"]'),
          changeCharacterButton: !!modal?.querySelector('[data-action="open-ggg-account"]'),
          submitDisabled: submit?.disabled ?? null,
          loginPrompt: !!modal?.innerText.includes('Log in with GGG to load your characters'),
          statusText: (modal?.innerText || '').includes('Logged in as SmokeAccount. 1 Path of Exile 2 character loaded. Change character in the Companion GGG account view.')
        };
      })()`
    );
    await capture(servicesWindow, 'services-identity-link');
    const gggIdentityOk = Boolean(
      gggIdentity.open &&
        gggIdentity.hasDisplayField === false &&
        gggIdentity.hasCharacterSelect === false &&
        gggIdentity.hasLevel === false &&
        gggIdentity.hasShowLevel === false &&
        gggIdentity.refreshButton &&
        gggIdentity.changeCharacterButton &&
        gggIdentity.submitDisabled === false &&
        gggIdentity.loginPrompt === false &&
        gggIdentity.statusText
    );
    await svcClick(servicesWindow, '.svc-modal [data-action="identity-submit"]');
    await svcWaitForFlag(() => {
      const { user } = linkedUserNow();
      return Boolean(user && user.poeCharacter === 'SmokeChar');
    }, 'GGG identity linked');
    await svcWaitFor(servicesWindow, "!document.querySelector('.svc-modal')", { label: 'identity modal closed' });
    await wait(350);
    const linkedAfterLink = linkedUserNow();
    const linkTokenSource = servicesBridge.tokenSource();
    const linkTokenCount = servicesBridge.tokenCount ? servicesBridge.tokenCount() : 1;

    // Final linked identity modal + unlink confirmation gate.
    await svcClick(servicesWindow, '.services-me-card [data-action="open-identity"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Services identity\"]')", { label: 'final identity modal' });
    await wait(350);
    const finalModal = await svcEval(
      servicesWindow,
      `(() => {
        const modal = document.querySelector('.svc-modal[aria-label="Services identity"]');
        return {
          open: !!modal,
          hasDisplayField: !!modal?.querySelector('#identity-displayName'),
          hasCharacterSelect: !!modal?.querySelector('#identity-poeCharacter'),
          hasLevel: !!modal?.querySelector('#identity-level'),
          hasShowLevel: !!modal?.querySelector('#identity-showLevel'),
          refreshButton: !!modal?.querySelector('[data-action="refresh-ggg"]'),
          submitDisabled: modal?.querySelector('[data-action="identity-submit"]')?.disabled ?? null,
          unlink: !!modal?.querySelector('[data-action="identity-unlink"]'),
          deleteData: !!modal?.querySelector('[data-action="identity-delete"]'),
          encryptedCopy: (modal?.innerText || '').includes('DPAPI'),
          accountText: (modal?.innerText || '').includes('SmokeAccount'),
          characterText: (modal?.innerText || '').includes('SmokeChar')
        };
      })()`
    );
    await capture(servicesWindow, 'services-identity');
    await svcClick(servicesWindow, '.svc-modal [data-action="identity-unlink"]');
    await wait(240);
    const unlinkConfirm = await svcEval(
      servicesWindow,
      `(() => {
        const confirm = document.querySelector('.svc-modal .svc-confirm');
        return {
          shown: !!confirm,
          text: confirm?.innerText || '',
          confirmButton: !!confirm?.querySelector('[data-action="identity-confirm-unlink"]'),
          keepButton: !!confirm?.querySelector('[data-action="identity-confirm-cancel"]')
        };
      })()`
    );
    const linkedAfterConfirmGate = servicesBridge.isLinked();
    const tokenSourceAfterGate = servicesBridge.tokenSource();
    await svcClick(servicesWindow, '.svc-modal [data-action="identity-confirm-cancel"]');
    await wait(200);
    await svcClick(servicesWindow, '.svc-modal [data-action="close-modal"]');
    await svcWaitFor(servicesWindow, "!document.querySelector('.svc-modal')", { label: 'identity modal closed' });
    const finalModalOk = Boolean(
      finalModal.open &&
        finalModal.hasDisplayField === false &&
        finalModal.hasCharacterSelect === false &&
        finalModal.hasLevel === false &&
        finalModal.hasShowLevel === false &&
        finalModal.refreshButton &&
        finalModal.submitDisabled === false &&
        finalModal.unlink &&
        finalModal.deleteData &&
        finalModal.encryptedCopy &&
        finalModal.accountText &&
        finalModal.characterText &&
        unlinkConfirm.shown &&
        unlinkConfirm.confirmButton &&
        unlinkConfirm.keepButton &&
        /Unlink this PC\?/.test(unlinkConfirm.text) &&
        linkedAfterConfirmGate &&
        tokenSourceAfterGate === 'memory'
    );
    servicesLinkOk = Boolean(
      servicesCleanOk &&
        gggIdentityOk &&
        linkedAfterLink.user &&
        linkTokenSource === 'memory' &&
        linkTokenCount === 1 &&
        finalModalOk
    );
    if (!servicesLinkOk) {
      console.log(
        'SMOKE_IDENTITY ' +
          JSON.stringify(
            {
              servicesCleanOk,
              gggIdentity,
              gggIdentityOk,
              linkedAfterLink,
              linkTokenSource,
              linkTokenCount,
              finalModal,
              unlinkConfirm,
              flags: { finalModalOk }
            },
            null,
            2
          )
      );
    }

    // Prepare + Send request: one whisper, one recorded game action, no retry.
    const trialWhisper = '/w Warden requests: Trial carry — Sekhemas, Trial of the Sekhemas (4 floors) — 5 exalted';
    await svcClick(servicesWindow, '.services-tab[data-tab="board"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-card [data-action=\"request\"][data-listing=\"lst_smoke_trial\"]')", { label: 'trial request button' });
    await wait(300);
    await svcClick(servicesWindow, '.svc-card [data-action="request"][data-listing="lst_smoke_trial"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Send request\"] [data-action=\"send-request\"]')", { label: 'request modal prepared' });
    await wait(220);
    await checkNoCommunityLinks('request modal', servicesWindow, '.svc-modal ');
    const prepareState = await svcEval(
      servicesWindow,
      `(() => {
        const modal = document.querySelector('.svc-modal[aria-label="Send request"]');
        return {
          hasSend: !!modal?.querySelector('[data-action="send-request"]'),
          hasCopy: !!modal?.querySelector('[data-action="copy-request-whisper"]'),
          body: modal?.innerText || ''
        };
      })()`
    );
    const sendsAtPrepare = svcGameA.state.sends.slice();
    servicesRequestModalOk = Boolean(
      prepareState.hasSend &&
        !prepareState.hasCopy &&
        !prepareState.body.includes('/w ') &&
        !prepareState.body.includes('Whisper:') &&
        !prepareState.body.includes('One click') &&
        !prepareState.body.includes('is attached to this request') &&
        sendsAtPrepare.length === 0 &&
        !prepareState.body.includes('Nyxih request #')
    );
    if (!servicesRequestModalOk) console.log('SMOKE_REQUEST_MODAL ' + JSON.stringify({ prepareState, sendsAtPrepare }, null, 2));
    await svcCleanCaptures(servicesWindow);
    await capture(servicesWindow, 'services-request');
    await svcClick(servicesWindow, '[data-action="send-request"]');
    await svcWaitFor(
      servicesWindow,
      `(() => {
        if (document.querySelector('.svc-modal')) return false;
        if (document.querySelector('.services-tab.is-active')?.dataset.tab !== 'requests') return false;
        return [...document.querySelectorAll('.svc-req-card')].some((card) => card.textContent.includes('Warden'));
      })()`,
      { label: 'outgoing request card' }
    );
    await wait(550);
    const sendResultState = await svcEval(
      servicesWindow,
      `(() => {
        const card = [...document.querySelectorAll('.svc-req-card')].find((entry) => entry.textContent.includes('Warden'));
        return {
          card: card?.innerText || '',
          banners: [...document.querySelectorAll('.services-banners .svc-banner')].map((b) => b.textContent.trim()),
          toast: document.querySelector('.svc-toast')?.textContent || ''
        };
      })()`
    );
    const sendsAfterRequest = svcGameA.state.sends.slice();
    const copiesAfterRequest = svcGameA.state.copies.slice();
    const focusesAfterRequest = svcGameA.state.focuses;
    const reqSnapA = svcTransportA.snapshot();
    const newTrialRequest = reqSnapA.requests.find((row) => String(row.id).startsWith('req_smoke_new_') && row.listingId === 'lst_smoke_trial');
    servicesSendRequestOk = Boolean(
      sendsAfterRequest.length === 1 &&
        sendsAfterRequest[0] === trialWhisper &&
        copiesAfterRequest.length === 0 &&
        focusesAfterRequest >= 1 &&
        newTrialRequest &&
        newTrialRequest.status === 'pending' &&
        /your request/i.test(sendResultState.card) &&
        sendResultState.card.includes('Warden') &&
        sendResultState.card.includes('Waiting for seller') &&
        (sendResultState.banners.some((text) => text.includes('Request sent — one whisper was sent to the seller.')) ||
          sendResultState.toast.includes('Request sent'))
    );
    if (!servicesSendRequestOk) {
      console.log('SMOKE_SEND_REQUEST ' + JSON.stringify({ sendsAfterRequest, copiesAfterRequest, focusesAfterRequest, newTrialRequest, sendResultState }, null, 2));
    }

    // Copy fallback: a failed direct send copies once and never retries.
    const bossWhisper = '/w VaalQueen requests: Boss carry — The Arbiter & Xesht (T15+) — 2 divine';
    await svcClick(servicesWindow, '.services-tab[data-tab="board"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-card [data-action=\"request\"][data-listing=\"lst_smoke_boss\"]')", { label: 'boss request button' });
    await wait(300);
    await svcClick(servicesWindow, '.svc-card [data-action="request"][data-listing="lst_smoke_boss"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Send request\"] [data-action=\"send-request\"]')", { label: 'boss request modal' });
    await wait(200);
    svcGameA.state.failSends = true;
    await svcClick(servicesWindow, '[data-action="send-request"]');
    await svcWaitFor(
      servicesWindow,
      `(() => !document.querySelector('.svc-modal') && document.querySelector('.services-tab.is-active')?.dataset.tab === 'requests' && [...document.querySelectorAll('.svc-req-card')].some((card) => card.textContent.includes('VaalQueen')))()`,
      { label: 'copy-fallback outgoing card' }
    );
    await wait(550);
    svcGameA.state.failSends = false;
    const fallbackState = await svcEval(
      servicesWindow,
      `(() => {
        const card = [...document.querySelectorAll('.svc-req-card')].find((entry) => entry.textContent.includes('VaalQueen'));
        return {
          card: card?.innerText || '',
          warnBanner: [...document.querySelectorAll('.services-banners .svc-banner.is-warn')].map((b) => b.textContent.trim()),
          banners: [...document.querySelectorAll('.services-banners .svc-banner')].map((b) => b.textContent.trim())
        };
      })()`
    );
    const sendsAfterFallback = svcGameA.state.sends.slice();
    const copiesAfterFallback = svcGameA.state.copies.slice();
    const newBossRequest = svcTransportA.snapshot().requests.find((row) => String(row.id).startsWith('req_smoke_new_') && row.listingId === 'lst_smoke_boss');
    servicesSendFallbackOk = Boolean(
      sendsAfterFallback.length === 2 &&
        sendsAfterFallback[1] === bossWhisper &&
        copiesAfterFallback.length === 1 &&
        copiesAfterFallback[0] === bossWhisper &&
        newBossRequest &&
        newBossRequest.status === 'pending' &&
        fallbackState.warnBanner.some((text) => text.includes('Copied to clipboard — paste in game.')) &&
        fallbackState.card.includes('Waiting for seller')
    );
    if (!servicesSendFallbackOk) {
      console.log('SMOKE_SEND_FALLBACK ' + JSON.stringify({ sendsAfterFallback, copiesAfterFallback, newBossRequest, fallbackState }, null, 2));
    }
    closeServicesWindow();
    await wait(350);

    // ---- B. Seeded linked runtime: standalone popup, menu, desk, listings, post, offline ----
    await installServicesRuntime({
      transport: createSmokeTransport(),
      game: createSmokeGameAdapter(),
      incomingPollMs: 600000,
      heartbeatMs: 600000
    });
    await servicesBridge.whenIdle();
    const svcGameB = servicesSmoke.game;
    const svcTransportB = servicesSmoke.transport;
    const svcIds = svcTransportB.ids;

    // A new pending request pops automatically as the standalone bottom-centre popup, Services closed.
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible()) break;
      await wait(120);
    }
    await wait(450);
    const popupReady = Boolean(incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible());
    const popupState = popupReady
      ? await svcEval(
          incomingRequestWindow,
          `(() => {
            const popup = document.querySelector('.incoming-popup');
            if (!popup) return null;
            const rule = popup.querySelector('img.brand-rule');
            return {
              title: popup.querySelector('.incoming-title')?.textContent.trim() || '',
              ruleLoaded: !!rule && rule.complete && rule.naturalWidth > 0,
              line: popup.querySelector('.incoming-line')?.textContent.trim() || '',
              buttons: [...popup.querySelectorAll('.incoming-actions .svc-btn')].map((b) => b.textContent.trim()),
              width: Math.round(popup.getBoundingClientRect().width),
              body: popup.innerText || ''
            };
          })()`
        )
      : null;
    const servicesWindowClosed = !servicesWindow || servicesWindow.isDestroyed() || !servicesWindow.isVisible();
    const popupIndependent = Boolean(popupReady && incomingRequestWindow !== servicesWindow && servicesWindowClosed);
    const popupBounds = popupIndependent ? incomingRequestWindow.getBounds() : null;
    const popupArea = screen.getPrimaryDisplay().workArea;
    servicesIncomingOk = Boolean(
      popupIndependent &&
        popupState &&
        popupState.title === 'New request' &&
        popupState.ruleLoaded &&
        popupState.line === '@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"' &&
        popupState.buttons.length === 2 &&
        popupState.buttons[0] === 'Invite' &&
        popupState.buttons[1] === 'Decline' &&
        popupState.width <= 460 &&
        !/Accept|One action per click|Copy reply|NX-|Ready when you are/.test(popupState.body) &&
        popupBounds &&
        Math.abs(popupBounds.x + popupBounds.width / 2 - (popupArea.x + popupArea.width / 2)) <= 2 &&
        Math.abs(popupBounds.y + popupBounds.height - (popupArea.y + popupArea.height - 18)) <= 2
    );
    if (!servicesIncomingOk) {
      console.log('SMOKE_INCOMING ' + JSON.stringify({ popupReady, popupState, popupBounds, popupArea, popupIndependent, servicesWindowClosed }, null, 2));
    }
    await capture(incomingRequestWindow, 'services-incoming');
    await checkNoCommunityLinks('incoming popup', incomingRequestWindow);
    servicesNoDemoOk = servicesNoDemoOk && (await svcNoDemo(incomingRequestWindow));

    // Popup Invite = exactly one recorded /invite, no retries, Services window stays closed.
    await svcClick(incomingRequestWindow, '.incoming-actions [data-action="invite"]');
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (!incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible()) break;
      await wait(120);
    }
    await wait(320);
    const popupHiddenAfterInvite = Boolean(!incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible());
    const inviteSends = svcGameB.state.sends.slice();
    const inviteCopies = svcGameB.state.copies.slice();
    const inviteFocuses = svcGameB.state.focuses;
    const astraRow = svcTransportB.snapshot().requests.find((row) => row.id === svcIds.incomingRequest);
    const servicesStillClosedAfterInvite = !servicesWindow || servicesWindow.isDestroyed() || !servicesWindow.isVisible();
    servicesInviteOk = Boolean(
      popupHiddenAfterInvite &&
        servicesStillClosedAfterInvite &&
        inviteSends.length === 1 &&
        inviteSends[0] === '/invite Astra' &&
        inviteCopies.length === 0 &&
        inviteFocuses >= 1 &&
        astraRow &&
        astraRow.status === 'invited'
    );
    if (!servicesInviteOk) {
      console.log('SMOKE_INVITE ' + JSON.stringify({ popupHiddenAfterInvite, servicesStillClosedAfterInvite, inviteSends, inviteCopies, inviteFocuses, astraStatus: astraRow && astraRow.status }, null, 2));
    }

    // The next pending request (Kael) pops once; Decline = exactly one recorded whisper.
    await servicesBridge.refreshIncoming({ showNew: true, reason: 'smoke' });
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible()) break;
      await wait(120);
    }
    await wait(480);
    const kaelPopupReady = Boolean(incomingRequestWindow && !incomingRequestWindow.isDestroyed() && incomingRequestWindow.isVisible());
    const kaelPopup = kaelPopupReady
      ? await svcEval(
          incomingRequestWindow,
          `(() => {
            const popup = document.querySelector('.incoming-popup');
            return {
              line: popup?.querySelector('.incoming-line')?.textContent.trim() || '',
              buttons: [...(popup?.querySelectorAll('.incoming-actions .svc-btn') || [])].map((b) => b.textContent.trim()),
              title: popup?.querySelector('.incoming-title')?.textContent.trim() || ''
            };
          })()`
        )
      : null;
    const kaelExpectedLine = '@From Kael: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"';
    const declineLine = '/w Kael Your request for "T16 Waystone carry — 5 runs" was declined.';
    if (kaelPopup && kaelPopup.line === kaelExpectedLine) {
      await svcClick(incomingRequestWindow, '.incoming-actions [data-action="decline"]');
      for (let attempt = 0; attempt < 40; attempt += 1) {
        if (!incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible()) break;
        await wait(120);
      }
    }
    await wait(320);
    const popupHiddenAfterDecline = Boolean(!incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible());
    const declineSends = svcGameB.state.sends.slice();
    const declineCopies = svcGameB.state.copies.slice();
    const kaelRow = svcTransportB.snapshot().requests.find((row) => row.id === svcIds.incomingRequest2);
    servicesDeclineOk = Boolean(
      kaelPopup &&
        kaelPopup.title === 'New request' &&
        kaelPopup.line === kaelExpectedLine &&
        kaelPopup.buttons.join('|') === 'Invite|Decline' &&
        popupHiddenAfterDecline &&
        declineSends.length === 2 &&
        declineSends[1] === declineLine &&
        declineCopies.length === 0 &&
        kaelRow &&
        kaelRow.status === 'declined'
    );
    if (!servicesDeclineOk) {
      console.log('SMOKE_DECLINE ' + JSON.stringify({ kaelPopupReady, kaelPopup, popupHiddenAfterDecline, declineSends, declineCopies, kaelStatus: kaelRow && kaelRow.status }, null, 2));
    }

    // Companion menu: live cards, no preview chip, and "Open incoming request" never fabricates a request.
    await svcEval(companionWindow, "document.querySelector('.rail-btn[data-view=\"services\"]')?.click()");
    await svcWaitFor(companionWindow, "!!document.querySelector('#services-open-board')", { label: 'services menu' });
    await wait(380);
    const menuState = await svcEval(
      companionWindow,
      `(() => {
        const menu = document.querySelector('#view-services .services-menu-view');
        const incomingBtn = document.querySelector('#services-open-incoming');
        return {
          openBoard: !!document.querySelector('#services-open-board'),
          cards: document.querySelectorAll('#view-services .services-menu-card').length,
          incomingLive: !!incomingBtn && incomingBtn.dataset.openIncomingLive === '1',
          previewChip: !!document.querySelector('.services-preview-chip'),
          previewCopy: /Preview\s+incoming|New\s+sample\s+request|Preview\s+mode|sample/i.test(menu?.innerText || ''),
          safetyNote: /Listing board only/.test(menu?.innerText || '')
        };
      })()`
    );
    await svcClick(companionWindow, '#services-open-incoming');
    await wait(650);
    const menuNote = await svcEval(
      companionWindow,
      `(() => {
        const note = document.querySelector('#services-menu-live-note');
        return { text: note?.textContent || '', hidden: note ? note.hidden : true };
      })()`
    );
    const popupHiddenAfterMenuClick = Boolean(!incomingRequestWindow || incomingRequestWindow.isDestroyed() || !incomingRequestWindow.isVisible());
    const servicesClosedAtMenu = !servicesWindow || servicesWindow.isDestroyed() || !servicesWindow.isVisible();
    servicesMenuOk = Boolean(
      menuState.openBoard &&
        menuState.cards >= 3 &&
        menuState.incomingLive &&
        !menuState.previewChip &&
        !menuState.previewCopy &&
        menuState.safetyNote &&
        !menuNote.hidden &&
        menuNote.text.includes('No active request right now') &&
        popupHiddenAfterMenuClick &&
        servicesClosedAtMenu
    );
    servicesNoDemoOk = servicesNoDemoOk && (await svcNoDemo(companionWindow, '#view-services .services-menu-view'));
    if (!servicesMenuOk) {
      console.log('SMOKE_MENU ' + JSON.stringify({ menuState, menuNote, popupHiddenAfterMenuClick, servicesClosedAtMenu }, null, 2));
    }
    // SLIM Services menu footer: one quiet muted Discord help link (no Ko-fi, no
    // community eyebrow/block, no sidebar links).
    const menuCommunity = await svcEval(
      companionWindow,
      `(() => {
        const menu = document.querySelector('#view-services .services-menu-view');
        const note = menu?.querySelector('.services-menu-note');
        const help = document.getElementById('services-menu-help');
        const links = menu ? [...menu.querySelectorAll('[data-open-url]')] : [];
        return {
          helpExists: !!help,
          helpInMenu: !!help?.closest('.services-menu-view'),
          afterNote: !!(note && help && (note.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING)),
          helpText: (help?.innerText || '').replace(/\\s+/g, ' ').trim(),
          links: links.map((b) => ({
            id: b.id,
            url: b.getAttribute('data-open-url') || '',
            text: (b.textContent || '').trim(),
            tag: b.tagName,
            fontSize: getComputedStyle(b).fontSize,
            color: getComputedStyle(b).color,
            decoration: getComputedStyle(b).textDecorationLine
          })),
          menuLinkCount: links.length,
          hasCommunityBlock: !!document.getElementById('services-menu-community'),
          hasTip: !!document.getElementById('services-menu-tip'),
          hasKofiText: /ko-fi|kofi|Tip Nyxih/i.test(menu ? menu.innerText : ''),
          menuText: menu ? menu.innerText : ''
        };
      })()`
    );
    const menuCommunityOk = Boolean(
      menuCommunity.helpExists &&
        menuCommunity.helpInMenu &&
        menuCommunity.afterNote &&
        menuCommunity.helpText === 'Need help or feedback? Join the Nyxih Discord' &&
        menuCommunity.links.length === 1 &&
        menuCommunity.menuLinkCount === 1 &&
        menuCommunity.links[0].id === 'services-menu-discord' &&
        menuCommunity.links[0].url === COMMUNITY_DISCORD_URL &&
        menuCommunity.links[0].text === 'Join the Nyxih Discord' &&
        menuCommunity.links[0].tag === 'BUTTON' &&
    menuCommunity.links[0].fontSize === '13px' &&
        /underline/.test(menuCommunity.links[0].decoration) &&
        menuCommunity.hasCommunityBlock === false &&
        menuCommunity.hasTip === false &&
        menuCommunity.hasKofiText === false
    );
    await capture(companionWindow, 'services-menu');
    // Scroll the menu to the quiet help link for its release shot.
    const helpScroll = await svcEval(
      companionWindow,
      `(() => {
        const view = document.querySelector('#view-services');
        const help = document.getElementById('services-menu-help');
        if (!view || !help) return null;
        const prev = view.scrollTop;
        help.scrollIntoView({ block: 'center' });
        const rect = help.getBoundingClientRect();
        return { prev, visible: rect.top >= 0 && rect.bottom <= innerHeight, top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
      })()`
    );
    await wait(450);
    await capture(companionWindow, 'services-menu-help');
    const helpScrollPrev = helpScroll ? Number(helpScroll.prev) || 0 : 0;
    await svcEval(companionWindow, `(() => { const view = document.querySelector('#view-services'); if (view) view.scrollTop = ${helpScrollPrev}; return true; })()`);
    await wait(260);
    if (!helpScroll || !helpScroll.visible) communityLinkFailures.push({ label: 'services menu help scroll', helpScroll });
    const menuClicksOk = menuCommunityOk && shellExternalStubbed
      ? await communityClick('services menu', companionWindow, ['#services-menu-discord'], [COMMUNITY_DISCORD_URL])
      : false;
    community.menu = menuCommunityOk;
    community.menuClicks = menuClicksOk;
    if (!menuCommunityOk || !menuClicksOk) communityLinkFailures.push({ label: 'services menu', menuCommunity, menuClicksOk });
    await svcClick(companionWindow, '#services-open-board');
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (servicesWindow && !servicesWindow.isDestroyed() && servicesWindow.isVisible()) break;
      await wait(120);
    }
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-card').length >= 3 && !!document.querySelector('.svc-card-own')", { label: 'board opened from menu' });
    await wait(450);
    servicesMenuOpenOk = Boolean(
      servicesWindow &&
        !servicesWindow.isDestroyed() &&
        servicesWindow.isVisible() &&
        (await svcEval(servicesWindow, "document.querySelectorAll('.svc-card').length")) >= 3
    );

    // Live board: seeded listings map to cards, own listing flagged, search and game filter work.
    servicesLogoOk =
      servicesLogoOk &&
      (await svcEval(servicesWindow, "(() => { const i = document.querySelector('.services-brand-mark img'); return !!i && i.complete && i.naturalWidth > 0; })()"));
    const boardState = await svcEval(
      servicesWindow,
      `(() => {
        const cards = [...document.querySelectorAll('.svc-card')];
        const own = document.querySelector('.svc-card-own');
        const me = document.querySelector('.services-me-card')?.innerText || '';
        return {
          cards: cards.length,
          titles: cards.map((card) => card.querySelector('.svc-title')?.textContent.trim() || ''),
          ownFlag: (own?.textContent || '').includes('Your listing'),
          ownTitle: own?.querySelector('.svc-title')?.textContent.trim() || '',
          manageButton: !!own?.querySelector('[data-action="tab"][data-tab="my"]'),
          ownIncomingButton: (own?.textContent || '').includes('Incoming ·'),
          requestButtons: document.querySelectorAll('.svc-card [data-action="request"]').length,
          linkedMe: me.includes('NyxihTester') && me.includes('Linked via Nyxih login'),
          onlineRow: me.includes('Services online'),
          bannerError: !!document.querySelector('.services-banners .svc-banner.is-error')
        };
      })()`
    );
    await svcSetInput(servicesWindow, '#services-search', 'Sekhemas');
    await wait(320);
    const searchState = await svcEval(
      servicesWindow,
      "(() => ({ cards: document.querySelectorAll('.svc-card').length, titles: [...document.querySelectorAll('.svc-title')].map((n) => n.textContent.trim()) }))()"
    );
    await svcSetInput(servicesWindow, '#services-search', '');
    await wait(320);
    await svcSetSelect(servicesWindow, '#services-game-filter', 'poe1');
    await wait(450);
    const poe1State = await svcEval(
      servicesWindow,
      "(() => ({ cards: document.querySelectorAll('.svc-card').length, titles: [...document.querySelectorAll('.svc-title')].map((n) => n.textContent.trim()) }))()"
    );
    await svcSetSelect(servicesWindow, '#services-game-filter', 'poe2');
    await wait(450);
    const poe2State = await svcEval(
      servicesWindow,
      "(() => ({ cards: document.querySelectorAll('.svc-card').length, titles: [...document.querySelectorAll('.svc-title')].map((n) => n.textContent.trim()) }))()"
    );
    servicesBoardOk = Boolean(
      boardState.cards === 3 &&
        ['T16 Waystone carry — 5 runs', 'Boss carry — The Arbiter & Xesht (T15+)', 'Sekhemas trial carry — 4 floors'].every((title) => boardState.titles.includes(title)) &&
        boardState.ownFlag &&
        boardState.ownTitle === 'T16 Waystone carry — 5 runs' &&
        boardState.manageButton &&
        boardState.ownIncomingButton &&
        boardState.requestButtons === 2 &&
        boardState.linkedMe &&
        boardState.onlineRow &&
        !boardState.bannerError &&
        searchState.cards === 1 &&
        searchState.titles.includes('Sekhemas trial carry — 4 floors') &&
        poe1State.cards === 2 &&
        poe1State.titles.includes('Uber Shaper carry — Standard') &&
        poe1State.titles.includes('Essence + prefix craft for +2 skill amulet') &&
        poe2State.cards === 3
    );
    if (!servicesBoardOk) {
      console.log('SMOKE_BOARD ' + JSON.stringify({ boardState, searchState, poe1State, poe2State }, null, 2));
    }
    servicesNoDemoOk = servicesNoDemoOk && (await svcNoDemo(servicesWindow));
    await svcCleanCaptures(servicesWindow);
    await capture(servicesWindow, 'services-board');
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'samaritan', themeRoles: {} } })"
    );
    await wait(550);
    await capture(servicesWindow, 'services-board-samaritan');
    await companionWindow.webContents.executeJavaScript(
      "window.nyxih.updateSettings({ ui: { theme: 'blue', themeRoles: {} } })"
    );
    await wait(350);
    // Request desk: invited/declined states sync from the popup actions; review prompt only for completed.
    await svcClick(servicesWindow, '.services-tab[data-tab="requests"]');
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-req-card').length >= 3", { label: 'request desk cards' });
    await wait(500);
    const deskState = await svcEval(
      servicesWindow,
      `(() => {
        const cards = [...document.querySelectorAll('.svc-req-card')];
        const astra = cards.find((card) => card.dataset.requestCard === 'req_smoke_in');
        const kaelHistory = document.querySelector('.svc-history')?.innerText || '';
        const vaalCompleted = cards.find((card) => card.dataset.requestCard === 'req_smoke_out_done');
        const review = document.querySelector('.svc-review');
        return {
          cards: cards.length,
          astraInvited: (astra?.innerText || '').includes('Invited'),
          kaelDeclined:
            /declined/i.test(kaelHistory) &&
            kaelHistory.includes('/w Kael Your request for "T16 Waystone carry — 5 runs" was declined.'),
          outgoingWarden: cards.some((card) => card.dataset.requestCard === 'req_smoke_out' && card.textContent.includes('Warden')),
          completeButton: !!document.querySelector('[data-action="buyer-complete"][data-request="req_smoke_out"]'),
          completedVaal: !!vaalCompleted && vaalCompleted.textContent.includes('VaalQueen'),
          reviewText: review?.innerText || '',
          reviewUp: !!document.querySelector('.svc-review [data-action="review-up"][data-request="req_smoke_out_done"]'),
          reviewBody: !!document.querySelector('#review-body'),
          reviewSubmit: !!document.querySelector('.svc-review [data-action="review-submit"][data-request="req_smoke_out_done"]'),
          actionsNote: cards.some((card) => card.innerText.includes('One action per click'))
        };
      })()`
    );
    servicesReviewOk = Boolean(
      deskState.reviewText.includes('How was your service with VaalQueen?') &&
        deskState.reviewUp &&
        deskState.reviewBody &&
        deskState.reviewSubmit
    );
    servicesActionsOk = Boolean(deskState.astraInvited && deskState.kaelDeclined && deskState.outgoingWarden && deskState.completeButton && deskState.completedVaal && deskState.actionsNote);
    if (!servicesActionsOk || !servicesReviewOk) {
      console.log('SMOKE_DESK ' + JSON.stringify({ deskState }, null, 2));
    }
    servicesNoDemoOk = servicesNoDemoOk && (await svcNoDemo(servicesWindow));
    await svcCleanCaptures(servicesWindow);
    await capture(servicesWindow, 'services-requests');

    // Review submit: Good + short text, server state only, no game input.
    const sendsBeforeReview = svcGameB.state.sends.slice();
    await svcClick(servicesWindow, '.svc-review [data-action="review-up"][data-request="req_smoke_out_done"]');
    await wait(280);
    await svcSetInput(servicesWindow, '#review-body', 'Great run, smooth.');
    await svcClick(servicesWindow, '.svc-review [data-action="review-submit"][data-request="req_smoke_out_done"]');
    await svcWaitFor(
      servicesWindow,
      `(() => {
        const done = document.querySelector('.svc-review .svc-review-done');
        return !!done && done.textContent.includes('Good') && (document.querySelector('.svc-review')?.textContent || '').includes('Review posted');
      })()`,
      { label: 'review posted' }
    );
    await wait(400);
    const postedReview = svcTransportB.snapshot().reviews.find((review) => review.requestId === 'req_smoke_out_done');
    const reviewState = await svcEval(
      servicesWindow,
      `(() => {
        const blocks = [...document.querySelectorAll('.svc-review')];
        const posted = blocks.find((block) => block.textContent.includes('Review posted'));
        return {
          doneText: posted?.querySelector('.svc-review-done')?.textContent.trim() || '',
          stillPrompt: blocks.some((block) => block.textContent.includes('How was your service with'))
        };
      })()`
    );
    servicesReviewSubmitOk = Boolean(
      postedReview &&
        postedReview.value === 1 &&
        postedReview.body === 'Great run, smooth.' &&
        reviewState.doneText.includes('Good') &&
        !reviewState.stillPrompt &&
        svcGameB.state.sends.length === sendsBeforeReview.length
    );
    if (!servicesReviewSubmitOk) {
      console.log('SMOKE_REVIEW ' + JSON.stringify({ postedReview, reviewState, sends: svcGameB.state.sends }, null, 2));
    }

    // Seller desk one-action rules on a fresh request created by Kael (as if from another device).
    const kaelRaw = await svcTransportB.fetchImpl(`https://services.test/listings/${svcIds.ownListing}/request`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${svcTransportB.tokens.buyerKael}`, 'Content-Type': 'application/json' },
      body: '{}'
    });
    const kaelCreated = JSON.parse(await kaelRaw.text());
    const kaelRequestId = kaelCreated && kaelCreated.request ? kaelCreated.request.id : '';
    const kaelCode = kaelCreated && kaelCreated.request ? kaelCreated.request.code : '';
    await servicesBridge.refreshIncoming({ showNew: false, preferredId: kaelRequestId, reason: 'smoke' });
    await wait(300);
    await svcClick(servicesWindow, '[data-action="refresh-requests"]');
    await svcWaitFor(servicesWindow, `!!document.querySelector('.svc-req-card[data-request-card="${kaelRequestId}"] [data-action="accept"]')`, { label: 'new incoming request card' });
    await wait(400);
    // Accept: one reply whisper.
    const sendsBeforeAccept = svcGameB.state.sends.slice();
    await svcClick(servicesWindow, `.svc-req-card[data-request-card="${kaelRequestId}"] [data-action="accept"]`);
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().requests.find((entry) => entry.id === kaelRequestId);
      return row && row.status === 'accepted';
    }, 'desk accept server state');
    await wait(550);
    const sendsAfterAccept = svcGameB.state.sends.slice();
    const acceptReply = `/w Kael Nyxih #${kaelCode} accepted — invite coming`;
    // Invite: separate click, one /invite.
    await svcWaitFor(servicesWindow, `!!document.querySelector('.svc-req-card[data-request-card="${kaelRequestId}"] [data-action="invite"]:not([disabled])')`, { label: 'invite enabled' });
    await svcClick(servicesWindow, `.svc-req-card[data-request-card="${kaelRequestId}"] [data-action="invite"]`);
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().requests.find((entry) => entry.id === kaelRequestId);
      return row && row.status === 'invited';
    }, 'desk invite server state');
    await wait(500);
    const sendsAfterInvite = svcGameB.state.sends.slice();
    // Mark done: server state only, no game input.
    await svcWaitFor(servicesWindow, `!!document.querySelector('.svc-req-card[data-request-card="${kaelRequestId}"] [data-action="mark-done"]:not([disabled])')`, { label: 'mark done enabled' });
    await svcClick(servicesWindow, `.svc-req-card[data-request-card="${kaelRequestId}"] [data-action="mark-done"]`);
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().requests.find((entry) => entry.id === kaelRequestId);
      return row && row.sellerDoneAt != null;
    }, 'desk mark done state');
    await wait(500);
    const sendsAfterDone = svcGameB.state.sends.slice();
    const kaelDeskState = await svcEval(
      servicesWindow,
      `(() => {
        const card = document.querySelector('.svc-req-card[data-request-card="${kaelRequestId}"]');
        const text = card?.innerText || '';
        return {
          text,
          invitedLabel: text.includes('Invited'),
          doneNotice: text.includes('Marked done') || text.includes('Done — waiting') || text.includes('awaiting buyer')
        };
      })()`
    );
    // Buyer confirmation is a server state change: no game input, unlocks Warden's review prompt.
    const sendsBeforeComplete = svcGameB.state.sends.slice();
    await svcClick(servicesWindow, '[data-action="buyer-complete"][data-request="req_smoke_out"]');
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().requests.find((entry) => entry.id === 'req_smoke_out');
      return row && row.status === 'completed';
    }, 'buyer complete state');
    await wait(650);
    const sendsAfterComplete = svcGameB.state.sends.slice();
    const completeState = await svcEval(
      servicesWindow,
      `(() => {
        const card = document.querySelector('.svc-req-card[data-request-card="req_smoke_out"]');
        return {
          card: card?.innerText || '',
          wardenReview: [...document.querySelectorAll('.svc-review')].some((block) => /How was your service with Warden/.test(block.textContent || ''))
        };
      })()`
    );
    // Live seller reviews modal.
    await svcClick(servicesWindow, '.services-tab[data-tab="board"]');
    await svcWaitFor(servicesWindow, `!!document.querySelector('.svc-rating-btn[data-action="seller-reviews"][data-seller="${svcIds.sellerVaal}"]')`, { label: 'seller rating button' });
    await svcClick(servicesWindow, `.svc-rating-btn[data-action="seller-reviews"][data-seller="${svcIds.sellerVaal}"]`);
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Seller reviews\"] .svc-review-row')", { label: 'seller reviews modal' });
    await wait(300);
    const reviewsModal = await svcEval(
      servicesWindow,
      `(() => {
        const modal = document.querySelector('.svc-modal[aria-label="Seller reviews"]');
        return { text: modal?.innerText || '', rows: modal?.querySelectorAll('.svc-review-row').length || 0 };
      })()`
    );
    await svcClick(servicesWindow, '.svc-modal [data-action="close-modal"]');
    await svcWaitFor(servicesWindow, "!document.querySelector('.svc-modal')", { label: 'reviews modal closed' });
    servicesActionsOk = Boolean(
      servicesActionsOk &&
        kaelCreated.ok &&
        kaelRequestId &&
        sendsAfterAccept.length === sendsBeforeAccept.length + 1 &&
        sendsAfterAccept[sendsAfterAccept.length - 1] === acceptReply &&
        sendsAfterInvite.length === sendsAfterAccept.length + 1 &&
        sendsAfterInvite[sendsAfterInvite.length - 1] === '/invite Kael' &&
        sendsAfterDone.length === sendsAfterInvite.length &&
        kaelDeskState.invitedLabel &&
        kaelDeskState.doneNotice &&
        completeState.card.includes('Completed — service received') &&
        completeState.wardenReview &&
        sendsAfterComplete.length === sendsBeforeComplete.length &&
        reviewsModal.rows >= 2 &&
        reviewsModal.text.includes('Fast and clean — would book again.') &&
        reviewsModal.text.includes('completed Nyxih requests')
    );
    if (!servicesActionsOk) {
      console.log(
        'SMOKE_ACTIONS ' +
          JSON.stringify(
            { kaelCreated, sendsAfterAccept, acceptReply, sendsAfterInvite, sendsAfterDone, kaelDeskState, completeState, sendsAfterComplete, reviewsModal },
            null,
            2
          )
      );
    }

    // Report: live modal + server report, no game input.
    const sendsBeforeReport = svcGameB.state.sends.slice();
    await svcClick(servicesWindow, `.svc-report-btn[data-action="report"][data-listing="${svcIds.bossListing}"]`);
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Report listing\"]')", { label: 'report modal' });
    await svcSetInput(servicesWindow, '#report-note', 'Smoke report — please ignore.');
    await svcClick(servicesWindow, '.svc-modal [data-action="submit-report"]');
    await svcWaitFor(servicesWindow, "!document.querySelector('.svc-modal')", { label: 'report submitted' });
    await wait(400);
    const reportSnap = svcTransportB.snapshot();
    const reportState = await svcEval(
      servicesWindow,
      `(() => ({
        toast: document.querySelector('.svc-toast')?.textContent || '',
        banners: [...document.querySelectorAll('.services-banners .svc-banner')].map((b) => b.textContent.trim())
      }))()`
    );
    servicesReportOk = Boolean(
      reportSnap.reports.length === 1 &&
        reportSnap.reports[0].targetId === svcIds.bossListing &&
        reportSnap.reports[0].reason === 'scam' &&
        (reportState.toast.includes('Report submitted to moderation.') || reportState.banners.some((text) => text.includes('Report submitted to moderation.'))) &&
        svcGameB.state.sends.length === sendsBeforeReport.length
    );
    if (!servicesReportOk) console.log('SMOKE_REPORT ' + JSON.stringify({ reports: reportSnap.reports, reportState }, null, 2));

    // My listings: live row, delete confirmation gate, bump, spots, pause/resume.
    await svcClick(servicesWindow, '.services-tab[data-tab="my"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-my-row')", { label: 'my listings rows' });
    await wait(500);
    await svcCleanCaptures(servicesWindow);
    await capture(servicesWindow, 'services-my-listings');
    const myState = await svcEval(
      servicesWindow,
      `(() => {
        const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('T16 Waystone carry — 5 runs'));
        return {
          rows: document.querySelectorAll('.svc-my-row').length,
          text: row?.innerText || '',
          editSpots: !!row?.querySelector('[data-action="edit-spots"]'),
          bump: !!row?.querySelector('[data-action="bump-listing"]'),
          pauseLabel: (row?.querySelector('[data-action="pause-listing"]')?.textContent || '').trim(),
          del: !!row?.querySelector('[data-action="delete-listing"]'),
          incomingShortcut: !!row?.querySelector('[data-action="tab"][data-tab="requests"]')
        };
      })()`
    );
    await svcClick(servicesWindow, '[data-action="delete-listing"][data-listing="lst_smoke_own"]');
    await wait(280);
    const deleteGate = await svcEval(
      servicesWindow,
      `(() => {
        const confirm = document.querySelector('.svc-confirm');
        return {
          shown: !!confirm,
          text: confirm?.innerText || '',
          confirmButton: !!confirm?.querySelector('[data-action="delete-listing-confirm"]'),
          keepButton: !!confirm?.querySelector('[data-action="delete-listing-cancel"]')
        };
      })()`
    );
    const ownBeforeCancel = svcTransportB.snapshot().listings.find((row) => row.id === 'lst_smoke_own');
    await svcClick(servicesWindow, '[data-action="delete-listing-cancel"]');
    await wait(240);
    const ownAfterCancel = svcTransportB.snapshot().listings.find((row) => row.id === 'lst_smoke_own');
    const deleteGateClosed = await svcEval(servicesWindow, "!document.querySelector('.svc-confirm')");
    // Bump: advances bumpedAt, no game input.
    const bumpBefore = svcTransportB.snapshot().listings.find((row) => row.id === 'lst_smoke_own').bumpedAt;
    const sendsBeforeListingActions = svcGameB.state.sends.slice();
    await svcClick(servicesWindow, '[data-action="bump-listing"][data-listing="lst_smoke_own"]');
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().listings.find((entry) => entry.id === 'lst_smoke_own');
      return row && row.bumpedAt > bumpBefore;
    }, 'bump bumpedAt');
    await wait(550);
    const bumpState = await svcEval(
      servicesWindow,
      `(() => ({
        toast: document.querySelector('.svc-toast')?.textContent || '',
        banners: [...document.querySelectorAll('.services-banners .svc-banner')].map((b) => b.textContent.trim()),
        row: [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('T16 Waystone carry'))?.innerText || ''
      }))()`
    );
    // Edit spots: 2 -> 4.
    await svcClick(servicesWindow, '[data-action="edit-spots"][data-listing="lst_smoke_own"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Edit party spots\"] #spots-value')", { label: 'spots modal' });
    await svcSetSelect(servicesWindow, '#spots-value', '4');
    await svcClick(servicesWindow, '[data-action="save-spots"]');
    await svcWaitFor(
      servicesWindow,
      "!document.querySelector('.svc-modal') && [...document.querySelectorAll('.svc-my-row')].some((row) => row.textContent.includes('4 open spots'))",
      { label: 'spots saved' }
    );
    await wait(400);
    const spotsSnap = svcTransportB.snapshot().listings.find((row) => row.id === 'lst_smoke_own');
    servicesEditSpotsOk = Boolean(spotsSnap && spotsSnap.details && spotsSnap.details.spots === 4 && spotsSnap.baseSpots === 4);
    // Pause leaves the board; resume brings it back.
    await svcClick(servicesWindow, '[data-action="pause-listing"][data-listing="lst_smoke_own"]');
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().listings.find((entry) => entry.id === 'lst_smoke_own');
      return row && row.status === 'paused';
    }, 'pause state');
    await svcWaitFor(
      servicesWindow,
      `(() => {
        const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('T16 Waystone carry'));
        return !!row && row.textContent.includes('Paused') && (row.querySelector('[data-action="pause-listing"]')?.textContent || '').includes('Resume') && !row.querySelector('[data-action="bump-listing"]');
      })()`,
      { label: 'paused row' }
    );
    await wait(350);
    await svcClick(servicesWindow, '.services-tab[data-tab="board"]');
    await wait(700);
    const boardWhilePaused = await svcEval(servicesWindow, "(() => ({ cards: document.querySelectorAll('.svc-card').length, own: !!document.querySelector('.svc-card-own') }))()");
    await svcClick(servicesWindow, '.services-tab[data-tab="my"]');
    await svcWaitFor(servicesWindow, `!!document.querySelector('[data-action="pause-listing"][data-listing="lst_smoke_own"]')`, { label: 'my tab after pause' });
    await wait(350);
    const pauseRow = await svcEval(servicesWindow, "(() => ({ label: (document.querySelector('[data-action=\"pause-listing\"][data-listing=\"lst_smoke_own\"]')?.textContent || '').trim(), paused: [...document.querySelectorAll('.svc-my-row')].some((row) => row.textContent.includes('Paused')) }))()");
    await svcClick(servicesWindow, '[data-action="pause-listing"][data-listing="lst_smoke_own"]');
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().listings.find((entry) => entry.id === 'lst_smoke_own');
      return row && row.status === 'open';
    }, 'resume state');
    await wait(550);
    const resumeRow = await svcEval(
      servicesWindow,
      `(() => {
        const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('T16 Waystone carry'));
        return {
          text: row?.innerText || '',
          resumeLabel: (row?.querySelector('[data-action="pause-listing"]')?.textContent || '').trim(),
          hasBump: !!row?.querySelector('[data-action="bump-listing"]')
        };
      })()`
    );
    servicesMyListingsOk = Boolean(
      myState.rows === 1 &&
        myState.text.includes('T16 Waystone carry — 5 runs') &&
        myState.text.includes('Open') &&
        myState.text.includes('2 open spots') &&
        myState.text.includes('30 Chaos') &&
        myState.editSpots &&
        myState.bump &&
        myState.pauseLabel === 'Pause' &&
        myState.del &&
        myState.incomingShortcut &&
        deleteGate.shown &&
        deleteGate.confirmButton &&
        deleteGate.keepButton &&
        /Delete “T16 Waystone carry — 5 runs”\?/.test(deleteGate.text) &&
        ownBeforeCancel &&
        ownBeforeCancel.status === 'open' &&
        ownAfterCancel &&
        ownAfterCancel.status === 'open' &&
        deleteGateClosed &&
        (bumpState.banners.some((text) => text.includes('Carry listing refreshed — it is live for another hour.')) || bumpState.toast.includes('Carry listing refreshed')) &&
        bumpState.row.includes('refreshed just now') &&
        boardWhilePaused.cards === 2 &&
        !boardWhilePaused.own &&
        pauseRow.label.includes('Resume') &&
        pauseRow.paused &&
        resumeRow.text.includes('Open') &&
        resumeRow.hasBump &&
        svcGameB.state.sends.length === sendsBeforeListingActions.length
    );
    if (!servicesMyListingsOk) {
      console.log(
        'SMOKE_MY_LISTINGS ' +
          JSON.stringify({ myState, deleteGate, ownBeforeCancel, ownAfterCancel, deleteGateClosed, bumpState, boardWhilePaused, pauseRow, resumeRow }, null, 2)
      );
    }

    // AFK auto-presence from the passive log event: chip + Available-now filter follow it; no game input.
    await svcClick(servicesWindow, '.services-tab[data-tab="board"]');
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-card').length >= 3 && !!document.querySelector('.svc-card-own')", { label: 'board before AFK' });
    await wait(400);
    const sendsBeforeAfk = svcGameB.state.sends.slice();
    const afkEventOn = { type: 'afk', afk: true, at: Date.now() };
    // Mirror the Client.txt log bridge: the renderer gets the log event (refreshes
    // presence-backed board rows) and the bridge gets it (heartbeat + status).
    if (servicesWindow && !servicesWindow.isDestroyed()) {
      servicesWindow.webContents.send('nyxih:services:log-event', afkEventOn);
    }
    await servicesBridge.handleLogEvent(afkEventOn);
    await svcWaitFor(
      servicesWindow,
      `(() => (document.querySelector('.services-presence-pill')?.textContent || '').includes('AFK · auto') && !!document.querySelector('.services-auto-chip'))()`,
      { label: 'AFK auto presence' }
    );
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-card').length === 2 && !document.querySelector('.svc-card-own')", { label: 'own listing hidden while AFK' });
    await wait(300);
    const afkState = await svcEval(
      servicesWindow,
      `(() => ({
        pill: document.querySelector('.services-presence-pill')?.textContent.trim() || '',
        autoChip: !!document.querySelector('.services-auto-chip'),
        cards: document.querySelectorAll('.svc-card').length
      }))()`
    );
    await svcCleanCaptures(servicesWindow);
    await capture(servicesWindow, 'services-afk');
    await svcEval(
      servicesWindow,
      "(() => { const el = document.getElementById('services-available-only'); if (!el) return false; el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()"
    );
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-card').length === 3 && !!document.querySelector('.svc-card-own')", { label: 'AFK listing shown when filter off' });
    const afkBoardOff = await svcEval(servicesWindow, "(() => ({ cards: document.querySelectorAll('.svc-card').length, own: !!document.querySelector('.svc-card-own') }))()");
    await svcEval(
      servicesWindow,
      "(() => { const el = document.getElementById('services-available-only'); if (!el) return false; el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()"
    );
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-card').length === 2 && !document.querySelector('.svc-card-own')", { label: 'AFK listing hidden again' });
    const afkEventOff = { type: 'afk', afk: false, at: Date.now() };
    if (servicesWindow && !servicesWindow.isDestroyed()) {
      servicesWindow.webContents.send('nyxih:services:log-event', afkEventOff);
    }
    await servicesBridge.handleLogEvent(afkEventOff);
    await svcWaitFor(
      servicesWindow,
      `(() => (document.querySelector('.services-presence-pill')?.textContent || '').includes('Available') && !document.querySelector('.services-auto-chip') && !!document.querySelector('.svc-card-own'))()`,
      { label: 'AFK cleared' }
    );
    await wait(350);
    servicesAutoOk = Boolean(
      afkState.autoChip &&
        afkState.pill.includes('AFK · auto') &&
        afkState.cards === 2 &&
        afkBoardOff.cards === 3 &&
        afkBoardOff.own &&
        svcGameB.state.sends.length === sendsBeforeAfk.length
    );
    if (!servicesAutoOk) console.log('SMOKE_AUTO ' + JSON.stringify({ afkState, afkBoardOff }, null, 2));

    // Only real party join/leave changes spots. Area joins and disconnects are
    // ignored, a full carry hides, and Repost reuses the same listing.
    await svcClick(servicesWindow, '.services-tab[data-tab="my"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-my-row')", { label: 'my tab for party sync' });
    await wait(450);
    const ownSmokeId = 'lst_smoke_own';
    const areaJoinIgnored = await servicesBridge.handleLogEvent(svcTransportB.areaEvent('join', kaelRequestId, 'Kael'));
    const offlineIgnored = await servicesBridge.handleLogEvent({ type: 'party', action: 'offline', player: 'Kael', at: Date.now() });
    await wait(350);
    const spotsAfterNonParty = svcTransportB.snapshot().listings.find((row) => row.id === ownSmokeId).details.spots;
    const joinResult = await servicesBridge.handleLogEvent(svcTransportB.partyEvent('join', kaelRequestId, 'Kael'));
    await svcWaitFor(
      servicesWindow,
      "(() => [...document.querySelectorAll('.svc-my-row')].some((row) => row.textContent.includes('T16 Waystone carry') && row.textContent.includes('3 open spots')))()",
      { label: 'party join spots 3' }
    );
    const spotsAfterJoin = svcTransportB.snapshot().listings.find((row) => row.id === ownSmokeId).details.spots;

    // Lower the base allowance to 1 while Kael is in the party: one joined
    // member takes the only spot, so the listing becomes Full and server-hidden.
    await svcClick(servicesWindow, '[data-action="edit-spots"][data-listing="lst_smoke_own"]');
    await svcWaitFor(servicesWindow, "!!document.querySelector('.svc-modal[aria-label=\"Edit party spots\"] #spots-value')", { label: 'party spots modal' });
    await svcSetSelect(servicesWindow, '#spots-value', '1');
    await svcClick(servicesWindow, '[data-action="save-spots"]');
    await svcWaitFor(
      servicesWindow,
      "!document.querySelector('.svc-modal') && [...document.querySelectorAll('.svc-my-row')].some((row) => row.textContent.includes('T16 Waystone carry') && row.textContent.includes('Full — hidden') && row.textContent.includes('0 open spots'))",
      { label: 'full carry hidden state' }
    );
    await wait(350);
    const fullSnap = svcTransportB.snapshot().listings.find((row) => row.id === ownSmokeId);
    const fullMembers = svcTransportB.snapshot().partyMembers.filter((entry) => entry.listingId === ownSmokeId).length;
    const fullBoard = await servicesBridge.board({ game: fullSnap.game, league: fullSnap.league, available: false, limit: 50 });
    const fullRow = await svcEval(
      servicesWindow,
      `(() => { const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('T16 Waystone carry')); const button = row?.querySelector('[data-action="repost-listing"]'); return { text: row?.textContent || '', repost: Boolean(button), repostDisabled: Boolean(button?.disabled) }; })()`
    );

    // A party leave brings the count back to 1 but leaves it hidden until the
    // poster clicks Repost. Repost reopens the same listing with base 1.
    await servicesBridge.handleLogEvent(svcTransportB.partyEvent('leave', kaelRequestId, 'Kael'));
    await svcWaitFor(
      servicesWindow,
      "(() => [...document.querySelectorAll('.svc-my-row')].some((row) => row.textContent.includes('T16 Waystone carry') && row.textContent.includes('Ready to repost') && row.textContent.includes('1 open spot')))()",
      { label: 'carry ready to repost' }
    );
    await wait(350);
    const readyRow = await svcEval(
      servicesWindow,
      `(() => { const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('T16 Waystone carry')); const button = row?.querySelector('[data-action="repost-listing"]'); return { text: row?.textContent || '', repost: Boolean(button), repostDisabled: Boolean(button?.disabled) }; })()`
    );
    await svcClick(servicesWindow, '[data-action="repost-listing"][data-listing="lst_smoke_own"]');
    await svcWaitForFlag(() => {
      const row = svcTransportB.snapshot().listings.find((entry) => entry.id === ownSmokeId);
      return row && row.status === 'open';
    }, 'repost state');
    await wait(650);
    const repostSnap = svcTransportB.snapshot().listings.find((row) => row.id === ownSmokeId);
    const repostMembers = svcTransportB.snapshot().partyMembers.filter((entry) => entry.listingId === ownSmokeId).length;
    const repostToast = await svcEval(servicesWindow, "document.querySelector('.svc-toast')?.textContent || ''");
    const fullRepostOk = Boolean(
      areaJoinIgnored?.ignored === true &&
        offlineIgnored?.ignored === true &&
        spotsAfterNonParty === 4 &&
        joinResult?.ok === true &&
        spotsAfterJoin === 3 &&
        fullSnap?.status === 'full' &&
        fullSnap?.baseSpots === 1 &&
        fullMembers === 1 &&
        fullSnap?.details?.spots === 0 &&
        fullBoard?.ok === true &&
        !fullBoard.listings.some((row) => row.id === ownSmokeId) &&
        fullRow.text.includes('Full — hidden') &&
        fullRow.repost === true &&
        fullRow.repostDisabled === true &&
        readyRow.text.includes('Ready to repost') &&
        readyRow.repost === true &&
        readyRow.repostDisabled === false &&
        repostSnap?.status === 'open' &&
        repostSnap?.baseSpots === 1 &&
        repostMembers === 0 &&
        repostSnap?.details?.spots === 1 &&
        repostToast.includes('Carry reposted')
    );
    servicesSpotSyncOk = Boolean(fullRepostOk && svcGameB.state.sends.length === sendsBeforeAfk.length);
    if (!fullRepostOk) {
      console.log('SMOKE_SPOT_SYNC ' + JSON.stringify({ areaJoinIgnored, offlineIgnored, spotsAfterNonParty, joinResult, spotsAfterJoin, fullSnap, fullMembers, fullBoard, fullRow, readyRow, repostSnap, repostMembers, repostToast }, null, 2));
    }

    // Post form: live preview, required title, boss/trial catalogs, PoE1 bosses, price typing.
    await svcClick(servicesWindow, '.services-tab[data-tab="post"]');
    await svcWaitFor(servicesWindow, "!!document.getElementById('post-form') && !!document.querySelector('.svc-preview-pane .svc-card')", { label: 'post form' });
    await wait(400);
    const postFormState = await svcEval(
      servicesWindow,
      `(() => {
        const target = document.getElementById('post-target');
        const preview = document.querySelector('.svc-preview-pane .svc-card');
        return {
          typeCards: document.querySelectorAll('.svc-type-card').length,
          hasForm: !!document.getElementById('post-form'),
          preview: !!preview,
          previewOwnFlag: (preview?.textContent || '').includes('Your card'),
          bossOptions: target ? target.options.length : 0,
          bossGroups: target ? target.querySelectorAll('optgroup').length : 0,
          bossText: target ? [...target.options].map((option) => option.textContent).join('|') : ''
        };
      })()`
    );
    await svcCleanCaptures(servicesWindow);
    await capture(servicesWindow, 'services-post');
    await svcClick(servicesWindow, '[data-action="publish-listing"]');
    await wait(280);
    const titleRequired = await svcEval(servicesWindow, "document.querySelector('.svc-form-error')?.textContent.trim() || ''");
    await svcClick(servicesWindow, '.svc-subtype-pill[data-subtype="trial"]');
    await wait(350);
    const trialText = await svcEval(
      servicesWindow,
      "(() => { const el = document.getElementById('post-target'); return el ? [...el.options].map((option) => option.textContent).join('|') : ''; })()"
    );
    await svcClick(servicesWindow, '.svc-subtype-pill[data-subtype="boss"]');
    await wait(300);
    // Price field regression: typing 100 must not become 001 (no form re-render while typing).
    await svcEval(servicesWindow, "(() => { const el = document.getElementById('post-priceAmount'); window.__svcPriceEl = el; el.focus(); el.value = ''; return true; })()");
    for (const keyCode of ['1', '0', '0']) {
      await servicesWindow.webContents.sendInputEvent({ type: 'char', keyCode });
    }
    await wait(320);
    servicesPriceTypingOk = await svcEval(
      servicesWindow,
      "(() => { const el = document.getElementById('post-priceAmount'); return window.__svcPriceEl === el && el.value === '100'; })()"
    );
    // PoE1 boss catalog.
    await svcSetSelect(servicesWindow, '#post-game', 'poe1');
    await wait(450);
    const poe1BossText = await svcEval(
      servicesWindow,
      "(() => { const el = document.getElementById('post-target'); return el ? [...el.options].map((option) => option.textContent).join('|') : ''; })()"
    );
    servicesPoe1BossesOk = Boolean(
      poe1BossText.includes('The Black Barya (Saresh, of the Weeping Black)') && poe1BossText.includes('Zorath, Vile Assembled')
    );
    // Bulk posting uses the offline catalog fallback in SMOKE (no network/cache read): custom unit name.
    await svcClick(servicesWindow, '[data-action="reset-post"]');
    await wait(380);
    await svcClick(servicesWindow, '.svc-type-card[data-category="bulk"]');
    await wait(420);
    const bulkFallback = await svcEval(
      servicesWindow,
      `(() => {
        const picker = document.querySelector('.svc-bulk-custom');
        return {
          custom: !!picker,
          hasUnit: !!document.getElementById('post-unit'),
          copy: picker?.innerText || ''
        };
      })()`
    );
    await svcSetInput(servicesWindow, '#post-title', 'Bulk Exalted Orbs — 100 for 12 divine');
    await svcSetInput(servicesWindow, '#post-description', 'Stack of 100 Exalted Orbs. Trade in game, no account access.');
    await svcSetInput(servicesWindow, '#post-quantity', '100');
    await svcSetInput(servicesWindow, '#post-minQuantity', '10');
    await svcSetInput(servicesWindow, '#post-unit', 'Exalted Orb');
    await svcSetInput(servicesWindow, '#post-priceAmount', '12');
    await svcSetSelect(servicesWindow, '#post-priceCurrency', 'divine');
    await wait(320);
    const postPreview = await svcEval(
      servicesWindow,
      `(() => {
        const card = document.querySelector('.svc-preview-pane .svc-card');
        return { text: card?.innerText || '', formError: document.querySelector('.svc-form-error')?.textContent.trim() || '' };
      })()`
    );
    servicesPostOk = Boolean(
      postFormState.hasForm &&
        postFormState.typeCards === 3 &&
        postFormState.preview &&
        postFormState.previewOwnFlag &&
        postFormState.bossOptions > 20 &&
        postFormState.bossGroups >= 2 &&
        postFormState.bossText.includes('Arbiter of Divinity') &&
        postFormState.bossText.includes('Xesht') &&
          /Choose a boss/i.test(titleRequired) &&
        trialText.includes('Trial of the Sekhemas — all 8 points') &&
        trialText.includes('3rd & 4th points') &&
        trialText.includes('Trial of Chaos') &&
        bulkFallback.custom &&
        bulkFallback.hasUnit &&
        /Item catalog unavailable/.test(bulkFallback.copy)
    );
    if (!servicesPostOk || !servicesPriceTypingOk || !servicesPoe1BossesOk) {
      console.log(
        'SMOKE_POST ' +
          JSON.stringify(
            { postFormState, titleRequired, trialText, priceTypingOk: servicesPriceTypingOk, poe1BossText, bulkFallback },
            null,
            2
          )
      );
    }
    await capture(servicesWindow, 'services-post-bulk');
    // Publish the bulk listing: lands in My listings and on the live board.
    await svcClick(servicesWindow, '[data-action="publish-listing"]');
    await svcWaitFor(
      servicesWindow,
      `(() => document.querySelector('.services-tab.is-active')?.dataset.tab === 'my' && [...document.querySelectorAll('.svc-my-row')].some((row) => row.textContent.includes('Bulk Exalted Orbs — 100 for 12 divine')))()`,
      { label: 'listing published' }
    );
    await wait(600);
    const publishedSnap = svcTransportB.snapshot();
    const publishedListing = publishedSnap.listings.find((row) => row.title === 'Bulk Exalted Orbs — 100 for 12 divine');
    const postPublishState = await svcEval(
      servicesWindow,
      `(() => {
        const row = [...document.querySelectorAll('.svc-my-row')].find((entry) => entry.textContent.includes('Bulk Exalted Orbs — 100 for 12 divine'));
        return {
          rows: document.querySelectorAll('.svc-my-row').length,
          row: row?.innerText || '',
          banners: [...document.querySelectorAll('.services-banners .svc-banner')].map((b) => b.textContent.trim()),
          toast: document.querySelector('.svc-toast')?.textContent || ''
        };
      })()`
    );
    await svcClick(servicesWindow, '.services-tab[data-tab="board"]');
    await svcWaitFor(
      servicesWindow,
      "[...document.querySelectorAll('.svc-card')].some((card) => card.textContent.includes('Bulk Exalted Orbs — 100 for 12 divine'))",
      { label: 'bulk card on board' }
    );
    await wait(550);
    const boardBulkState = await svcEval(
      servicesWindow,
      `(() => {
        const card = [...document.querySelectorAll('.svc-card')].find((entry) => entry.textContent.includes('Bulk Exalted Orbs — 100 for 12 divine'));
        return { cards: document.querySelectorAll('.svc-card').length, text: card?.innerText || '', own: !!card?.classList.contains('svc-card-own') };
      })()`
    );
    await svcCleanCaptures(servicesWindow);
    await svcEval(
      servicesWindow,
      "(() => { const card = [...document.querySelectorAll('.svc-card')].find((entry) => entry.textContent.includes('Bulk Exalted Orbs — 100 for 12 divine')); card?.scrollIntoView({ block: 'center' }); return true; })()"
    );
    await wait(320);
    await capture(servicesWindow, 'services-board-bulk');
    servicesPostPublishOk = Boolean(
      publishedListing &&
        publishedListing.status === 'open' &&
        publishedListing.category === 'bulk' &&
        publishedListing.details &&
        publishedListing.details.quantity === 100 &&
        publishedListing.details.unit === 'Exalted Orb' &&
        publishedListing.priceAmount === 12 &&
        publishedListing.priceCurrency === 'divine' &&
        postPublishState.rows === 2 &&
        postPublishState.row.toLowerCase().includes('bulk exalted orbs') &&
        postPublishState.row.includes('Open') &&
        postPublishState.row.toLowerCase().includes('12 divine') &&
        (postPublishState.banners.some((text) => text.includes('Listing published — it is live on the board for 24 hours.')) || postPublishState.toast.includes('Listing published')) &&
        /Bulk Exalted Orbs — 100 for 12 divine/.test(postPreview.text) &&
        /100 × Exalted Orb/.test(postPreview.text) &&
        postPreview.formError === '' &&
        boardBulkState.cards === 4 &&
        boardBulkState.own &&
        /100 × Exalted Orb/.test(boardBulkState.text)
    );
    if (!servicesPostPublishOk) {
      console.log(
        'SMOKE_POST_PUBLISH ' +
          JSON.stringify({ publishedListing, postPublishState, postPreview, boardBulkState }, null, 2)
      );
    }

    // Offline/retry: a clear error banner + Retry, cached rows stay, then recovery once back online.
    await svcClick(servicesWindow, '.services-tab[data-tab="board"]');
    await svcWaitFor(servicesWindow, "document.querySelectorAll('.svc-card').length === 4", { label: 'board before offline' });
    await wait(400);
    const cardsBeforeOffline = await svcEval(servicesWindow, "document.querySelectorAll('.svc-card').length");
    const sendsBeforeOffline = svcGameB.state.sends.slice();
    await svcCleanCaptures(servicesWindow);
    svcTransportB.setOffline(true);
    await svcClick(servicesWindow, '.services-page-actions [data-action="refresh"]');
    await svcWaitFor(
      servicesWindow,
      `(() => {
        const banner = document.querySelector('.services-banners .svc-banner.is-error');
        return !!banner && (banner.textContent || '').includes('Services is offline') && !!banner.querySelector('[data-action="retry"]');
      })()`,
      { label: 'offline banner' }
    );
    await wait(450);
    const offlineState = await svcEval(
      servicesWindow,
      `(() => {
        const banner = document.querySelector('.services-banners .svc-banner.is-error');
        const me = document.querySelector('.services-me-card')?.innerText || '';
        return {
          banner: banner?.textContent.trim() || '',
          retry: !!banner?.querySelector('[data-action="retry"]'),
          cards: document.querySelectorAll('.svc-card').length,
          sidebarOffline: me.includes('Services offline')
        };
      })()`
    );
    await capture(servicesWindow, 'services-offline');
    svcTransportB.setOffline(false);
    await svcClick(servicesWindow, '.services-banners .svc-banner.is-error [data-action="retry"]');
    await svcWaitFor(
      servicesWindow,
      `(() => !document.querySelector('.services-banners .svc-banner.is-error') && (document.querySelector('.services-me-card')?.innerText || '').includes('Services online'))()`,
      { label: 'offline recovery' }
    );
    await wait(550);
    const onlineState = await svcEval(
      servicesWindow,
      `(() => ({
        cards: document.querySelectorAll('.svc-card').length,
        banners: [...document.querySelectorAll('.services-banners .svc-banner')].map((b) => b.textContent.trim()),
        sidebarOnline: (document.querySelector('.services-me-card')?.innerText || '').includes('Services online')
      }))()`
    );
    servicesOfflineOk = Boolean(
      offlineState.banner.includes('Services is offline') &&
        offlineState.banner.includes('Check your connection and retry.') &&
        offlineState.retry &&
        offlineState.cards === cardsBeforeOffline &&
        offlineState.sidebarOffline &&
        onlineState.cards === cardsBeforeOffline &&
        onlineState.sidebarOnline &&
        !onlineState.banners.some((text) => text.includes('Services is offline')) &&
        svcTransportB.isOffline() === false &&
        svcGameB.state.sends.length === sendsBeforeOffline.length
    );
    if (!servicesOfflineOk) {
      console.log('SMOKE_OFFLINE ' + JSON.stringify({ cardsBeforeOffline, offlineState, onlineState }, null, 2));
    }

    // Smoke may link a fake identity and mutate settings.services; put the
    // user's real saved services state back before the isolation check so the
    // harness never leaves their identity/roster changed.
    try {
      const baselineServices = svcSettingsBefore ? JSON.parse(svcSettingsBefore) : null;
      if (baselineServices && typeof baselineServices === 'object') {
        settingsStore.update({ services: baselineServices });
      }
    } catch {
      /* best effort; the failure path also restores the profile */
    }

    // Isolation: the real token/profile were never touched; SMOKE ran on the memory token + fake transport.
    const svcTokenFileAfter = svcFileState(servicesTokenPath);
    const svcSettingsAfter = JSON.stringify(settingsStore.get().services || null);
    const svcRealTokenAfter = svcFileState(realServicesTokenPath);
    const svcRealServicesAfter = svcFileServices(realServicesSettingsPath);
    const svcIsolation = {
      linked: servicesBridge.isLinked(),
      tokenSource: servicesBridge.tokenSource(),
      hasStoredToken: servicesBridge.hasStoredToken(),
      tokenFileUnchanged: JSON.stringify(svcTokenFileAfter) === JSON.stringify(svcTokenFileBefore),
      settingsUnchanged: svcSettingsAfter === svcSettingsBefore,
      realTokenUnchanged: JSON.stringify(svcRealTokenAfter) === JSON.stringify(svcRealTokenBefore),
      realServicesUnchanged: svcRealServicesAfter === svcRealServicesBefore,
      fakeTransport: Boolean(servicesSmoke && servicesSmoke.transport === svcTransportB && servicesSmoke.game === svcGameB)
    };
    servicesIsolationOk = Boolean(
      svcIsolation.linked &&
        svcIsolation.tokenSource === 'memory' &&
        svcIsolation.hasStoredToken === false &&
        svcIsolation.tokenFileUnchanged &&
        svcIsolation.settingsUnchanged &&
        svcIsolation.realTokenUnchanged &&
        svcIsolation.realServicesUnchanged &&
        svcIsolation.fakeTransport
    );
    if (!servicesIsolationOk) console.log('SMOKE_ISOLATION ' + JSON.stringify(svcIsolation, null, 2));
    servicesNoDemoOk = servicesNoDemoOk && (await svcNoDemo(servicesWindow));
    if (!servicesNoDemoOk) console.log('SMOKE_DEMO_FREE failed: preview/demo/sample markers found in live Services UI');

    closeServicesWindow();
    await wait(300);
    stopServicesRuntime();


    const regexEditSample =
      '"Waystone" "y: r" "m rar.*([6-9][0-9]|5[1-9]|50|[1-9][0-9]{2,})%" "k s.*([3-9][0-9]|2[1-9]|20|[1-9][0-9]{2,})%"';
    await openRegexBuilderWindow({
      id: 'Smoke-edit.json',
      name: 'Waystones Maps · Juicy rare maps',
      body: regexEditSample,
      category: 'Tablets'
    });
    await wait(900);
    const regexEditState = await regexBuilderWindow.webContents.executeJavaScript(`(() => ({
      preview: document.getElementById('rb-preview')?.textContent || '',
      name: document.getElementById('rb-name')?.value || '',
      saveLabel: document.getElementById('rb-save')?.textContent || '',
      editingName: document.getElementById('rb-editing-name')?.textContent || '',
      category: document.getElementById('rb-category')?.value || '',
      rare: Boolean(document.querySelector('[data-core="rare"]')?.checked),
      rarityMin: document.querySelector('[data-core="rarityMin"]')?.value || '',
      packMin: document.querySelector('[data-core="packMin"]')?.value || '',
      base: document.getElementById('rb-base')?.value || '',
      baseToggle: Boolean(document.querySelector('[data-core="baseToggle"]')?.checked),
      notice: document.querySelector('.rb-notice')?.textContent || '',
      startNew: Boolean(document.getElementById('rb-start-new'))
    }))()`);
    await capture(regexBuilderWindow, 'regex-builder-edit');
    await openRegexBuilderWindow({
      id: 'Smoke-edit-2.json',
      name: 'Smoke tablet',
      body: '"Tablet" "eac"',
      category: ''
    });
    await wait(500);
    const regexSecondState = await regexBuilderWindow.webContents.executeJavaScript(`(() => ({
      preview: document.getElementById('rb-preview')?.textContent || '',
      name: document.getElementById('rb-name')?.value || '',
      saveLabel: document.getElementById('rb-save')?.textContent || '',
      editingName: document.getElementById('rb-editing-name')?.textContent || '',
      base: document.getElementById('rb-base')?.value || '',
      selectedType: Boolean(document.querySelector('[data-type="breach"]')?.classList.contains('is-active')),
      startNew: Boolean(document.getElementById('rb-start-new'))
    }))()`);
    await regexBuilderWindow.webContents.executeJavaScript(
      "document.getElementById('rb-start-new')?.click(); true"
    );
    await wait(250);
    const regexNewState = await regexBuilderWindow.webContents.executeJavaScript(`(() => ({
      preview: document.getElementById('rb-preview')?.textContent || '',
      name: document.getElementById('rb-name')?.value || '',
      saveLabel: document.getElementById('rb-save')?.textContent || '',
      editingBar: Boolean(document.querySelector('.rb-editing-bar')),
      startNew: Boolean(document.getElementById('rb-start-new'))
    }))()`);
    regexEditOk = Boolean(
      regexEditState.preview === regexEditSample &&
        regexEditState.name === 'Waystones Maps · Juicy rare maps' &&
        regexEditState.saveLabel === 'Update regex' &&
        regexEditState.editingName === 'Waystones Maps · Juicy rare maps' &&
        regexEditState.category === 'Tablets' &&
        regexEditState.rare === true &&
        regexEditState.rarityMin === '50' &&
        regexEditState.packMin === '20' &&
        regexEditState.base === 'Waystone' &&
        regexEditState.baseToggle === true &&
        !regexEditState.notice &&
        regexEditState.startNew === true &&
        regexSecondState.preview === '"Tablet" "eac"' &&
        regexSecondState.name === 'Smoke tablet' &&
        regexSecondState.saveLabel === 'Update regex' &&
        regexSecondState.editingName === 'Smoke tablet' &&
        regexSecondState.base === 'Tablet' &&
        regexSecondState.selectedType === true &&
        regexSecondState.startNew === true &&
        regexNewState.saveLabel === 'Save regex' &&
        regexNewState.name === '' &&
        regexNewState.editingBar === false &&
        regexNewState.startNew === false
    );
    if (!regexEditOk) {
      console.log(
        'SMOKE_REGEX_EDIT ' +
          JSON.stringify({ first: regexEditState, second: regexSecondState, afterStartNew: regexNewState }, null, 2)
      );
    }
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
        Math.abs(regexSplitState.columns[0] - regexSplitState.columns[1]) <= 2 &&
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
    const regexProfileBeforeRecipe = settingsStore.get().gameProfile;
    if (regexProfileBeforeRecipe !== 'poe2') {
      settingsStore.update({ gameProfile: 'poe2' });
      broadcast();
      await wait(500);
    }
    const regexDefaultState = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      document.querySelector('[data-category="tablet"]')?.click();
      const toggle = document.getElementById('rb-template-toggle');
      return {
        preview: document.getElementById('rb-preview')?.textContent || '',
        length: document.getElementById('rb-length')?.textContent || '',
        selectedRows: document.querySelectorAll('#rb-selected-list [data-selected-affix]').length,
        presetCards: document.querySelectorAll('[data-preset]').length,
        presetTabs: document.querySelectorAll('[data-preset-group]').length,
        templateToggle: (toggle?.textContent || '').replace(/\\s+/g, ' ').trim(),
        templateExpanded: toggle?.getAttribute('aria-expanded') || '',
        lockBanner: Boolean(document.querySelector('.rb-template-lock-bar')),
        saveLabel: document.getElementById('rb-save')?.textContent.trim() || '',
        wantButtons: document.querySelectorAll('#rb-affix-list [data-affix]').length,
        avoidButtons: document.querySelectorAll('#rb-affix-list [data-avoid]').length,
        coreEnabled: [...document.querySelectorAll('[data-core]')].filter((entry) => !entry.disabled).length
      };
    })()`);
    await wait(250);
    await capture(regexBuilderWindow, 'regex-builder-category-default');
    const regexRecipeState = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      const templateToggle = document.getElementById('rb-template-toggle');
      const templateToggleClicked = Boolean(templateToggle);
      templateToggle?.click();
      const tabs = [...document.querySelectorAll('[data-preset-group]')].map((button) => button.textContent.trim());
      const defaultGroupCards = document.querySelectorAll('[data-preset]').length;
      const defaultGroupName = document.querySelector('[data-preset-group].is-active')?.textContent.trim() || '';
      document.querySelector('[data-preset-group="all"]')?.click();
      const allCount = document.querySelectorAll('[data-preset]').length;
      const allTabActive = Boolean(document.querySelector('[data-preset-group="all"]')?.classList.contains('is-active'));
      document.querySelector('[data-preset-group="Ritual"]')?.click();
      const ritualCount = document.querySelectorAll('[data-preset]').length;
      const ritualTabActive = Boolean(document.querySelector('[data-preset-group="Ritual"]')?.classList.contains('is-active'));
      const templateCards = document.querySelectorAll('.rb-preset.is-template').length;
      const templateLockLabels = document.querySelectorAll('.rb-preset.is-template .rb-preset-lock').length;
      document.querySelector('[data-preset="tablet-ritual-jackpot-support"]')?.click();
      const presetPanelClosed = !document.querySelector('[data-preset]') && document.getElementById('rb-template-toggle')?.getAttribute('aria-expanded') === 'false';
      const selected = [...document.querySelectorAll('#rb-selected-list [data-selected-affix]')];
      return {
        templateToggleClicked,
        defaultGroupCards,
        defaultGroupName,
        tabs,
        allCount,
        allTabActive,
        ritualCount,
        ritualTabActive,
        templateCards,
        templateLockLabels,
        presetPanelClosed,
        selectedCount: selected.length,
        wanted: selected.filter((entry) => entry.dataset.selectedKind === 'want').length,
        wantedPreview: [...document.querySelectorAll('#rb-selected-list [data-selected-affix] strong')].slice(0, 2).map((entry) => entry.textContent),
        headings: [...document.querySelectorAll('#rb-selected-list .rb-rule-group')].map((entry) => ({ label: entry.querySelector('strong')?.textContent || '', mode: entry.querySelector('span')?.textContent || '', target: entry.querySelector('.rb-group-target')?.textContent || '', targetActive: Boolean(entry.querySelector('.rb-group-target.is-active')) })),
        activePreset: document.querySelector('.rb-preset.is-active')?.dataset.preset || '',
        activePresetCount: document.querySelectorAll('.rb-preset.is-active').length,
        modeButtons: [...document.querySelectorAll('[data-affix-mode]')].map((button) => button.textContent.trim()),
        activeModeCount: document.querySelectorAll('[data-affix-mode].is-active').length,
        activeMode: document.querySelector('[data-affix-mode].is-active')?.textContent.trim() || '',
        lockBanner: document.querySelector('.rb-template-lock-bar')?.textContent || '',
        copyBanner: document.querySelector('.rb-copy-bar')?.textContent || '',
        editCopyButton: Boolean(document.getElementById('rb-edit-copy')),
        saveLabel: document.getElementById('rb-save')?.textContent.trim() || '',
        lockRows: document.querySelectorAll('#rb-affix-list .rb-affix-lock').length,
        removeButtons: document.querySelectorAll('#rb-selected-list [data-remove-affix]').length,
        targetButtons: document.querySelectorAll('#rb-selected-list .rb-group-target').length,
        coreEnabled: [...document.querySelectorAll('[data-core]')].filter((entry) => !entry.disabled).length,
        typeEnabled: [...document.querySelectorAll('[data-type]')].filter((entry) => !entry.disabled).length,
        modeEnabled: [...document.querySelectorAll('[data-affix-mode]')].filter((entry) => !entry.disabled).length,
        addButtons: document.querySelectorAll('#rb-affix-list [data-add-affix]').length,
        addDisabled: document.querySelectorAll('#rb-affix-list [data-add-affix]:disabled').length,
        wantButtons: document.querySelectorAll('#rb-affix-list [data-affix]').length,
        avoidButtons: document.querySelectorAll('#rb-affix-list [data-avoid]').length,
        note: document.querySelector('.rb-group-mode-note')?.textContent || '',
        ritualType: Boolean(document.querySelector('[data-type="ritual"]')?.classList.contains('is-active')),
        rare: Boolean(document.querySelector('[data-core="rare"]')?.checked),
        preview: document.getElementById('rb-preview')?.textContent || '',
        length: document.getElementById('rb-length')?.textContent || ''
      };
    })()`);
    await wait(250);
    await capture(regexBuilderWindow, 'regex-builder-tablet-template-locked');
    const regexRecipeEditCopy = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      const button = document.getElementById('rb-edit-copy');
      const clicked = Boolean(button);
      button?.click();
      const selected = [...document.querySelectorAll('#rb-selected-list [data-selected-affix]')];
      return {
        clicked,
        lockBanner: Boolean(document.querySelector('.rb-template-lock-bar')),
        copyBanner: document.querySelector('.rb-copy-bar')?.textContent || '',
        saveLabel: document.getElementById('rb-save')?.textContent.trim() || '',
        nameValue: document.getElementById('rb-name')?.value || '',
        activePresetCount: document.querySelectorAll('.rb-preset.is-active').length,
        selectedCount: selected.length,
        wanted: selected.filter((entry) => entry.dataset.selectedKind === 'want').length,
        headings: [...document.querySelectorAll('#rb-selected-list .rb-rule-group')].map((entry) => ({ label: entry.querySelector('strong')?.textContent || '', mode: entry.querySelector('span')?.textContent || '', target: entry.querySelector('.rb-group-target')?.textContent || '', targetActive: Boolean(entry.querySelector('.rb-group-target.is-active')) })),
        activeMode: document.querySelector('[data-affix-mode].is-active')?.textContent.trim() || '',
        activeModeCount: document.querySelectorAll('[data-affix-mode].is-active').length,
        addButtons: document.querySelectorAll('#rb-affix-list [data-add-affix]').length,
        addDisabled: document.querySelectorAll('#rb-affix-list [data-add-affix]:disabled').length,
        wantButtons: document.querySelectorAll('#rb-affix-list [data-affix]').length,
        avoidButtons: document.querySelectorAll('#rb-affix-list [data-avoid]').length,
        targetButtons: document.querySelectorAll('#rb-selected-list .rb-group-target').length,
        removeButtons: document.querySelectorAll('#rb-selected-list [data-remove-affix]').length,
        coreEnabled: [...document.querySelectorAll('[data-core]')].filter((entry) => !entry.disabled).length,
        typeEnabled: [...document.querySelectorAll('[data-type]')].filter((entry) => !entry.disabled).length,
        modeEnabled: [...document.querySelectorAll('[data-affix-mode]')].filter((entry) => !entry.disabled).length,
        preview: document.getElementById('rb-preview')?.textContent || '',
        length: document.getElementById('rb-length')?.textContent || ''
      };
    })()`);
    await wait(250);
    await capture(regexBuilderWindow, 'regex-builder-tablet-recipes');
    await regexBuilderWindow.webContents.executeJavaScript(
      "document.querySelector('.rb-mod-mode')?.scrollIntoView({ block: 'start' }); true"
    );
    await wait(250);
    const regexRecipeDetail = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      const headings = [...document.querySelectorAll('#rb-selected-list .rb-rule-group')];
      const split = document.querySelector('.rb-affix-split')?.getBoundingClientRect();
      return {
        headingsVisible: headings.length === 2 && headings.every((entry) => { const rect = entry.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight; }),
        selectedRows: document.querySelectorAll('#rb-selected-list .rb-selected').length,
        leftWanted: document.querySelectorAll('#rb-affix-list .rb-affix.is-on').length,
        splitWidth: split?.width || 0
      };
    })()`);
    await capture(regexBuilderWindow, 'regex-builder-tablet-recipe-groups');
    const regexRecipeAddedAny = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      const button = document.querySelector('#rb-affix-list [data-add-affix="941003"]');
      const clicked = Boolean(button && !button.disabled);
      button?.click();
      const selected = [...document.querySelectorAll('#rb-selected-list [data-selected-affix]')];
      return {
        clicked,
        selectedCount: selected.length,
        wanted: selected.filter((entry) => entry.dataset.selectedKind === 'want').length,
        headings: [...document.querySelectorAll('#rb-selected-list .rb-rule-group')].map((entry) => ({ label: entry.querySelector('strong')?.textContent || '', mode: entry.querySelector('span')?.textContent || '', target: entry.querySelector('.rb-group-target')?.textContent || '', targetActive: Boolean(entry.querySelector('.rb-group-target.is-active')) })),
        activeMode: document.querySelector('[data-affix-mode].is-active')?.textContent.trim() || '',
        activeModeCount: document.querySelectorAll('[data-affix-mode].is-active').length,
        addButtons: document.querySelectorAll('#rb-affix-list [data-add-affix]').length,
        addDisabled: document.querySelectorAll('#rb-affix-list [data-add-affix]:disabled').length,
        wantButtons: document.querySelectorAll('#rb-affix-list [data-affix]').length,
        avoidButtons: document.querySelectorAll('#rb-affix-list [data-avoid]').length,
        preview: document.getElementById('rb-preview')?.textContent || '',
        length: document.getElementById('rb-length')?.textContent || ''
      };
    })()`);
    const regexRecipeRequiredMode = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      document.querySelector('[data-affix-mode="required"]')?.click();
      return {
        activeMode: document.querySelector('[data-affix-mode].is-active')?.textContent.trim() || '',
        activeModeCount: document.querySelectorAll('[data-affix-mode].is-active').length,
        targetActiveCount: document.querySelectorAll('.rb-group-target.is-active').length,
        headings: [...document.querySelectorAll('#rb-selected-list .rb-rule-group')].map((entry) => ({ label: entry.querySelector('strong')?.textContent || '', target: entry.querySelector('.rb-group-target')?.textContent || '' })),
        addButtons: document.querySelectorAll('#rb-affix-list [data-add-affix]').length,
        addDisabled: document.querySelectorAll('#rb-affix-list [data-add-affix]:disabled').length,
        preview: document.getElementById('rb-preview')?.textContent || ''
      };
    })()`);
    const regexRecipeAddedRequired = await regexBuilderWindow.webContents.executeJavaScript(`(() => {
      const button = document.querySelector('#rb-affix-list [data-add-affix="941115"]');
      const clicked = Boolean(button && !button.disabled);
      button?.click();
      const selected = [...document.querySelectorAll('#rb-selected-list [data-selected-affix]')];
      const names = [...document.querySelectorAll('#rb-selected-list [data-selected-kind="want"] .rb-selected-copy strong')].map((entry) => entry.textContent);
      return {
        clicked,
        selectedCount: selected.length,
        wanted: selected.filter((entry) => entry.dataset.selectedKind === 'want').length,
        headings: [...document.querySelectorAll('#rb-selected-list .rb-rule-group')].map((entry) => ({ label: entry.querySelector('strong')?.textContent || '', mode: entry.querySelector('span')?.textContent || '', target: entry.querySelector('.rb-group-target')?.textContent || '', targetActive: Boolean(entry.querySelector('.rb-group-target.is-active')) })),
        activeMode: document.querySelector('[data-affix-mode].is-active')?.textContent.trim() || '',
        activeModeCount: document.querySelectorAll('[data-affix-mode].is-active').length,
        addButtons: document.querySelectorAll('#rb-affix-list [data-add-affix]').length,
        addDisabled: document.querySelectorAll('#rb-affix-list [data-add-affix]:disabled').length,
        wantButtons: document.querySelectorAll('#rb-affix-list [data-affix]').length,
        avoidButtons: document.querySelectorAll('#rb-affix-list [data-avoid]').length,
        firstRequiredName: names[0] || '',
        secondRequiredName: names[1] || '',
        preview: document.getElementById('rb-preview')?.textContent || '',
        length: document.getElementById('rb-length')?.textContent || ''
      };
    })()`);
    await wait(250);
    await capture(regexBuilderWindow, 'regex-builder-tablet-recipe-edited');
    const recipeInitialPreview = '"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri"';
    const recipeAnyPreview = '"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri|to ga"';
    const recipeEditedPreview = '"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri|to ga" "effectiven"';
    regexRecipeOk = Boolean(
      regexDefaultState.preview === '"Tablet"' &&
        regexDefaultState.length === '8/250' &&
        regexDefaultState.selectedRows === 0 &&
        regexDefaultState.presetCards === 0 &&
        regexDefaultState.presetTabs === 0 &&
        regexDefaultState.templateToggle === 'Templates 19' &&
        regexDefaultState.templateExpanded === 'false' &&
        !regexDefaultState.lockBanner &&
        regexDefaultState.saveLabel === 'Save regex' &&
        regexDefaultState.wantButtons === 97 &&
        regexDefaultState.avoidButtons === 97 &&
        regexDefaultState.coreEnabled > 0 &&
        regexRecipeState.templateToggleClicked &&
        regexRecipeState.defaultGroupCards === 2 &&
        regexRecipeState.defaultGroupName === 'Universal' &&
        regexRecipeState.tabs.includes('All recipes') &&
        ['Universal', 'Ritual', 'Delirium', 'Breach', 'Temple', 'Abyss', 'Expedition'].every((label) => regexRecipeState.tabs.includes(label)) &&
        regexRecipeState.allCount === 19 &&
        regexRecipeState.allTabActive &&
        regexRecipeState.ritualCount === 4 &&
        regexRecipeState.ritualTabActive &&
        regexRecipeState.presetPanelClosed &&
        regexRecipeState.selectedCount === 5 &&
        regexRecipeState.wanted === 5 &&
        regexRecipeState.headings.length === 2 &&
        regexRecipeState.headings[0].label === 'Required' &&
        regexRecipeState.headings[0].mode === 'required' &&
        !regexRecipeState.headings[0].target &&
        regexRecipeState.headings[1].label === 'Omens / Tribute support' &&
        regexRecipeState.headings[1].mode === 'any one matches' &&
        !regexRecipeState.headings[1].target &&
        !regexRecipeState.headings[1].targetActive &&
        regexRecipeState.activePreset === '' &&
        regexRecipeState.activePresetCount === 0 &&
        regexRecipeState.modeButtons.join('|') === 'All|Any|Required|Any one matches' &&
        regexRecipeState.activeMode === 'Any one matches' &&
        regexRecipeState.activeModeCount === 1 &&
        regexRecipeState.lockBanner.includes('Built-in template · read-only') &&
        !regexRecipeState.copyBanner &&
        regexRecipeState.editCopyButton &&
        regexRecipeState.saveLabel === 'Save copy' &&
        regexRecipeState.templateCards === 4 &&
        regexRecipeState.templateLockLabels === 4 &&
        regexRecipeState.lockRows === 97 &&
        regexRecipeState.removeButtons === 0 &&
        regexRecipeState.targetButtons === 0 &&
        regexRecipeState.coreEnabled === 0 &&
        regexRecipeState.typeEnabled === 0 &&
        regexRecipeState.modeEnabled === 0 &&
        regexRecipeState.addButtons === 0 &&
        regexRecipeState.addDisabled === 0 &&
        regexRecipeState.wantButtons === 0 &&
        regexRecipeState.avoidButtons === 0 &&
        regexRecipeState.note.includes('Required modifiers must all match') &&
        regexRecipeState.ritualType &&
        regexRecipeState.rare === false &&
        regexRecipeState.preview === recipeInitialPreview &&
        regexRecipeState.length === regexRecipeState.preview.length + '/250' &&
        regexRecipeEditCopy.clicked &&
        !regexRecipeEditCopy.lockBanner &&
        regexRecipeEditCopy.copyBanner.includes('Editing a new copy of Jackpot + support') &&
        regexRecipeEditCopy.copyBanner.includes('built-in template is unchanged') &&
        regexRecipeEditCopy.saveLabel === 'Save regex' &&
        regexRecipeEditCopy.nameValue === 'Tablets · Jackpot + support (copy)' &&
        regexRecipeEditCopy.activePresetCount === 0 &&
        regexRecipeEditCopy.selectedCount === 5 &&
        regexRecipeEditCopy.wanted === 5 &&
        regexRecipeEditCopy.headings.length === 2 &&
        regexRecipeEditCopy.headings[0].label === 'Required' &&
        regexRecipeEditCopy.headings[1].label === 'Omens / Tribute support' &&
        regexRecipeEditCopy.headings[1].target === 'Adding here' &&
        regexRecipeEditCopy.headings[1].targetActive &&
        regexRecipeEditCopy.activeMode === 'Any one matches' &&
        regexRecipeEditCopy.activeModeCount === 1 &&
        regexRecipeEditCopy.addButtons === 97 &&
        regexRecipeEditCopy.addDisabled === 5 &&
        regexRecipeEditCopy.wantButtons === 0 &&
        regexRecipeEditCopy.avoidButtons === 0 &&
        regexRecipeEditCopy.targetButtons === 1 &&
        regexRecipeEditCopy.removeButtons === 5 &&
        regexRecipeEditCopy.coreEnabled > 0 &&
        regexRecipeEditCopy.typeEnabled === 8 &&
        regexRecipeEditCopy.modeEnabled === 4 &&
        regexRecipeEditCopy.preview === recipeInitialPreview &&
        regexRecipeEditCopy.length === regexRecipeEditCopy.preview.length + '/250' &&
        regexRecipeDetail.headingsVisible &&
        regexRecipeDetail.selectedRows === 5 &&
        regexRecipeDetail.leftWanted === 5 &&
        regexRecipeDetail.splitWidth > 0 &&
        regexRecipeAddedAny.clicked &&
        regexRecipeAddedAny.selectedCount === 6 &&
        regexRecipeAddedAny.wanted === 6 &&
        regexRecipeAddedAny.headings.length === 2 &&
        regexRecipeAddedAny.headings[0].label === 'Required' &&
        regexRecipeAddedAny.headings[1].mode === 'any one matches' &&
        regexRecipeAddedAny.headings[1].target === 'Adding here' &&
        regexRecipeAddedAny.headings[1].targetActive &&
        regexRecipeAddedAny.activeMode === 'Any one matches' &&
        regexRecipeAddedAny.activeModeCount === 1 &&
        regexRecipeAddedAny.addButtons === 97 &&
        regexRecipeAddedAny.addDisabled === 6 &&
        regexRecipeAddedAny.wantButtons === 0 &&
        regexRecipeAddedAny.avoidButtons === 0 &&
        regexRecipeAddedAny.preview === recipeAnyPreview &&
        regexRecipeAddedAny.length === regexRecipeAddedAny.preview.length + '/250' &&
        regexRecipeRequiredMode.activeMode === 'Required' &&
        regexRecipeRequiredMode.activeModeCount === 1 &&
        regexRecipeRequiredMode.targetActiveCount === 0 &&
        regexRecipeRequiredMode.headings.length === 2 &&
        regexRecipeRequiredMode.headings[1].target === 'Add here' &&
        regexRecipeRequiredMode.addButtons === 97 &&
        regexRecipeRequiredMode.addDisabled === 6 &&
        regexRecipeRequiredMode.preview === recipeAnyPreview &&
        regexRecipeAddedRequired.clicked &&
        regexRecipeAddedRequired.selectedCount === 7 &&
        regexRecipeAddedRequired.wanted === 7 &&
        regexRecipeAddedRequired.headings.length === 2 &&
        regexRecipeAddedRequired.headings[0].label === 'Required' &&
        regexRecipeAddedRequired.headings[0].mode === 'required' &&
        regexRecipeAddedRequired.headings[1].mode === 'any one matches' &&
        regexRecipeAddedRequired.activeMode === 'Required' &&
        regexRecipeAddedRequired.activeModeCount === 1 &&
        regexRecipeAddedRequired.addButtons === 97 &&
        regexRecipeAddedRequired.addDisabled === 7 &&
        regexRecipeAddedRequired.wantButtons === 0 &&
        regexRecipeAddedRequired.avoidButtons === 0 &&
        regexRecipeAddedRequired.firstRequiredName.includes('allow rerolling Favours') &&
        regexRecipeAddedRequired.secondRequiredName.includes('Effectiveness') &&
        regexRecipeAddedRequired.preview === recipeEditedPreview &&
        regexRecipeAddedRequired.length === regexRecipeAddedRequired.preview.length + '/250'
    );
    const recipeFileIdsBeforeSave = new Set(library.list('regex').map((entry) => entry.id));
    await regexBuilderWindow.webContents.executeJavaScript("document.getElementById('rb-template-toggle')?.click(); document.querySelector('[data-preset=\"tablet-ritual-jackpot-support\"]')?.click(); true");
    await wait(250);
    const regexRecipeReloadedTemplate = await regexBuilderWindow.webContents.executeJavaScript(`(() => ({
      saveLabel: document.getElementById('rb-save')?.textContent.trim() || '',
      lockBanner: Boolean(document.querySelector('.rb-template-lock-bar')),
      addButtons: document.querySelectorAll('#rb-affix-list [data-add-affix]').length,
      lockRows: document.querySelectorAll('#rb-affix-list .rb-affix-lock').length,
      preview: document.getElementById('rb-preview')?.textContent || ''
    }))()`);
    await regexBuilderWindow.webContents.executeJavaScript("document.getElementById('rb-save')?.click(); true");
    const regexRecipeSavedFile = await smokeWaitFor(() => library.list('regex').some((entry) => !recipeFileIdsBeforeSave.has(entry.id) && entry.body === recipeInitialPreview), 5000);
    if (regexRecipeSavedFile) await wait(350);
    const regexRecipeSavedState = await regexBuilderWindow.webContents.executeJavaScript(`(() => ({
      lockBanner: Boolean(document.querySelector('.rb-template-lock-bar')),
      copyBanner: Boolean(document.querySelector('.rb-copy-bar')),
      editingBar: document.querySelector('.rb-editing-bar')?.textContent || '',
      editingName: document.getElementById('rb-editing-name')?.textContent || '',
      saveLabel: document.getElementById('rb-save')?.textContent.trim() || '',
      nameValue: document.getElementById('rb-name')?.value || '',
      addButtons: document.querySelectorAll('#rb-affix-list [data-add-affix]').length,
      addDisabled: document.querySelectorAll('#rb-affix-list [data-add-affix]:disabled').length,
      wantButtons: document.querySelectorAll('#rb-affix-list [data-affix]').length,
      avoidButtons: document.querySelectorAll('#rb-affix-list [data-avoid]').length,
      activePresetCount: document.querySelectorAll('.rb-preset.is-active').length,
      preview: document.getElementById('rb-preview')?.textContent || ''
    }))()`);
    const regexRecipeSaveOk = Boolean(
      regexRecipeReloadedTemplate.saveLabel === 'Save copy' &&
        regexRecipeReloadedTemplate.lockBanner &&
        regexRecipeReloadedTemplate.addButtons === 0 &&
        regexRecipeReloadedTemplate.lockRows === 97 &&
        regexRecipeReloadedTemplate.preview === recipeInitialPreview &&
        regexRecipeSavedFile &&
        !regexRecipeSavedState.lockBanner &&
        !regexRecipeSavedState.copyBanner &&
        regexRecipeSavedState.editingBar.includes('Editing saved regex') &&
        regexRecipeSavedState.editingName === 'Tablets · Jackpot + support' &&
        regexRecipeSavedState.saveLabel === 'Update regex' &&
        regexRecipeSavedState.nameValue === 'Tablets · Jackpot + support' &&
        regexRecipeSavedState.addButtons === 97 &&
        regexRecipeSavedState.addDisabled === 5 &&
        regexRecipeSavedState.wantButtons === 0 &&
        regexRecipeSavedState.avoidButtons === 0 &&
        regexRecipeSavedState.activePresetCount === 0 &&
        regexRecipeSavedState.preview === recipeInitialPreview
    );
    regexRecipeOk = regexRecipeOk && regexRecipeSaveOk;
    if (!regexRecipeOk) console.log('SMOKE_REGEX_RECIPE ' + JSON.stringify({ defaultState: regexDefaultState, state: regexRecipeState, editCopy: regexRecipeEditCopy, detail: regexRecipeDetail, addedAny: regexRecipeAddedAny, requiredMode: regexRecipeRequiredMode, addedRequired: regexRecipeAddedRequired, reloadedTemplate: regexRecipeReloadedTemplate, savedFile: regexRecipeSavedFile, savedState: regexRecipeSavedState }, null, 2));
    closeRegexBuilderWindow();
    await wait(250);
    if (regexProfileBeforeRecipe !== 'poe2') {
      settingsStore.update({ gameProfile: regexProfileBeforeRecipe });
      broadcast();
      await wait(250);
    }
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
    await checkNoCommunityLinks('live search popup', liveSmokeWin);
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
    // The compact live window must be directly movable and closable: a
    // non-focusable native window made its header/close button unreliable.
    const livePopupFocusable = liveSmokeWin.isFocusable();
    const livePopupMovable = liveSmokeWin.isMovable();
    const livePopupBeforeHide = getLiveSettings().popup;
    await liveSmokeWin.webContents.executeJavaScript("document.getElementById('lp-hide').click(); true");
    await wait(300);
    const liveHiddenByButton = !liveSmokeWin.isVisible() && getLiveSettings().popup === false;
    setLiveSetting('popup', livePopupBeforeHide);
    if (livePopupBeforeHide) showLivePopup();
    await wait(300);
    livePopupControlsOk = Boolean(livePopupFocusable && livePopupMovable && liveHiddenByButton);
    if (!livePopupControlsOk) {
      console.log(
        'SMOKE_LIVE_CONTROLS ' +
          JSON.stringify({ livePopupFocusable, livePopupMovable, liveHiddenByButton }, null, 2)
      );
    }
    livePopupWatch = null;
    livePopupRecent = [];
    livePopupExpanded = false;
    hideLivePopup();
    await wait(250);
    sendLivePopupState();

    // Community & support aggregate (SLIM): every surface verified, clicks recorded
    // the exact https URLs, non-https blocked, Services window/menu slim and
    // minimal overlays clean.
    const communityStubWorked = shellExternalStubbed;
    restoreShellOpenExternal();
    communityLinksDetails = {
      stubbed: communityStubWorked,
      topbar: community.topbar,
      topbarCompact: community.topbarCompact,
      topbarClicks: community.topbarClicks,
      topbarTamper: community.topbarTamper,
      about: community.about,
      aboutClicks: community.aboutClicks,
      menu: community.menu,
      menuClicks: community.menuClicks,
      services: community.services,
      httpsOnly: community.httpsOnly,
      noAutoOpen: community.noAutoOpen,
      minimal: community.minimal,
      opened: communityOpened.slice(),
      failures: communityLinkFailures.slice()
    };
    communityLinksOk = Boolean(
      community.topbar &&
        community.topbarCompact &&
        community.topbarClicks &&
        community.topbarTamper &&
        community.about &&
        community.aboutClicks &&
        community.menu &&
        community.menuClicks &&
        community.services &&
        community.httpsOnly &&
        community.noAutoOpen &&
        community.minimal &&
        communityLinkFailures.length === 0
    );
    if (!communityLinksOk) {
      console.log('SMOKE_COMMUNITY_LINKS ' + JSON.stringify(communityLinksDetails, null, 2));
    }
    const miniRestoredOk = restoreSmokeMini();
    const profileRestoredOk = restoreSmokeProfile();
    const report = {
      shots,
      profileRestoredOk,
      miniRestoredOk,
      priceListings,
      rateBudgetOk,
      lensVisibleWithPanel,
      lensChecksSkipped: SMOKE_SKIP_LENS_CHECKS,
      panelHiddenByButton,
      panelReopened,
      panelTopmost,
      panelOwnershipModelOk,
      panelStaysInactive,
      homeReady,
      guideTipsPoe2Ok,
      guideTipsPoe1Ok,
      guideTipsDetails,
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
      regexNarrowOk,
      manualClickWorks,
      manualInputFocusOk,
      quickSearchOk,
      themeWiringOk,
      compareThemeOk,
      themeVariantsOk,
      themeRoleOk,
      appearanceUiOk,
      themeUiClickOk,
      priceLocked,
      priceFirstClickOk,
      priceToggleDeferredOk,
      priceBulkOk,
      priceBulkPoe2Ok,
      priceInfoOk,
      priceEnhancementOk,
      priceTabletOk,
      priceCorruptedOk,
      priceTrapOk,
      priceAgnarRunesOk,
      priceUniqueChooserOk,
      lensHitTestOk,
      lensStaleFocusClickOk,
      livePopupExpandOk,
      livePopupScrollStableOk,
      livePopupBackToTopOk,
      livePopupControlsOk,
      regexSplitOk,
      regexClearOk,
      regexEditOk,
      regexRecipeOk,
      noteLensOk,
      brandLogosOk,
      dividerOk,
      searchSortOk,
      searchSavedFoldersOk,
      searchSavedNoteWindowOk,
      searchSavedFoldersShareOk,
      searchCardOk,
      searchTemplatedCardOk,
      searchCardLightOk,
      searchGemCardOk,
      searchHoverOk,
      searchOtherHintOk,
      searchProfileSwitchOk,
      searchFeedbackOk,
      accountViewOk,
      warAtlasOk,
      atlasStrategiesUiOk,
      atlasPlansRestoredOk,
      atlasDeleteOk,
      atlasPoe1Ok,
      atlasChoiceIconOk,
      buildsSmokeOk,
      buildsTreeReopenOk,
      buildsTreeReleaseOk,
      rapidBuySmokeOk,
      servicesLogoOk,
      servicesUnlinkedOk,
      servicesLinkOk,
      servicesBoardOk,
      servicesRequestModalOk,
      servicesSendRequestOk,
      servicesSendFallbackOk,
      servicesIncomingOk,
      servicesInviteOk,
      servicesDeclineOk,
      servicesActionsOk,
      servicesReviewOk,
      servicesReviewSubmitOk,
      servicesReportOk,
      servicesPostOk,
      servicesPostPublishOk,
      servicesMenuOk,
      servicesMenuOpenOk,
      servicesAutoOk,
      servicesSpotSyncOk,
      servicesPriceTypingOk,
      servicesPoe1BossesOk,
      servicesMyListingsOk,
      servicesEditSpotsOk,
      servicesOfflineOk,
      servicesIsolationOk,
      servicesNoDemoOk,
      communityLinksOk,
      communityLinksDetails,
      communityLinkFailures,
      lensRestored,
      iconMovedPersisted,
      moveIconWorks,
      hotkeyStored,
      hotkeyRegistered,
      hotkeyNavKeyOk,
      hotkeyReassignOk,
      hotkeysViewOk,
      customHotkeysUiOk,
      customHotkeysRestoredOk,
      clickThroughRecovered,
      inputAvailable: inputAvailable(),
      clickThrough,
      hotkeyFailures,
      hotkeyExternalConflicts,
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
    if (!lensVisibleWithPanel && !SMOKE_SKIP_LENS_CHECKS) throw new Error('lens disappeared when the panel opened');
    if (!panelStaysInactive) throw new Error('opening the panel stole focus from the game');
    if (!panelHiddenByButton) throw new Error('hide button did not hide the panel');
    if (!panelReopened) throw new Error('panel did not reopen after Hide overlay');
    if (!panelOwnershipModelOk) throw new Error('native panel is still globally topmost');
    if (!homeReady) throw new Error('companion home did not render');
    if (!guideTipsPoe2Ok) throw new Error('PoE2 1.0.0c leveling tips card (maps/hideouts/Runeforging) did not render or capture');
    if (!guideTipsPoe1Ok) throw new Error('PoE1 3.30.0f leveling tips card (7 groups) did not render or capture');
    if (!companionLayoutOk) throw new Error('Companion layout is missing the merged rail/guide bar');
    if (!guideToggleWorks) throw new Error('Companion campaign guide did not expand');
    if (!guideHotkeyOk) throw new Error('Helper/guide hotkey did not toggle the Helper and Companion switch');
    if (!timerHotkeyOk) throw new Error('instant timer hotkey did not create/start the timer in the default category and show the panel');
    if (!timerOpenHotkeyOk) throw new Error('open-timers hotkey did not open Stopwatch with the paused in-progress timer');
    if (!hotkeyRegistrationOk) throw new Error('new guide/timer hotkeys were not registered');
    if (!stopwatchPageOk) throw new Error('Stopwatch sub-view inside Companion did not render');
    if (!searchSortOk) throw new Error('trade search sorting helpers failed to load');
    if (!searchSavedFoldersOk) throw new Error('saved-search folder save/move/drag-drop or enlarged centered search button failed');
    if (!searchSavedNoteWindowOk) throw new Error('Folder/category notes did not use the dedicated note window or Open Note buttons failed');
    if (!searchSavedFoldersShareOk) throw new Error('saved-folder create/link import/creator update/recipient resync failed');
    if (!searchCardOk) throw new Error('trade search listing cards did not render in the GGG-style layout');
    if (!searchTemplatedCardOk) throw new Error('Trade Search left templated property placeholders, a usage hint, or misplaced Corruption/flavour on the Lavianga listing');
    if (!searchCardLightOk) throw new Error('trade search card colours changed with the light theme');
    if (!searchGemCardOk) throw new Error('gem listing card did not show sockets, tags, description and proper stats');
    if (!searchOtherHintOk) throw new Error('PoE1 item search did not point out that Rain of Blades exists in PoE2');
    if (!searchProfileSwitchOk) throw new Error('Trade Search did not follow the game profile switch to PoE2 and back');
    if (!searchBuildsGameImportOk) throw new Error('Builds import did not switch the already-open Trade Search to the imported game');
    if (!warAtlasOk) throw new Error('War Atlas window did not render its map and ranking');
    if (!atlasStrategiesUiOk) throw new Error('Atlas strategy selector, Delete cleanup, name/Save workflow or farming set-up styling failed');
    if (!atlasPlansRestoredOk) throw new Error('smoke did not restore the saved Atlas strategies');
    if (!buildsSmokeOk) throw new Error('Builds window did not import a PoB2 build and render its presets, gear, gems, tree summary or notes');
    if (!rapidBuySmokeOk) throw new Error('Rapid Buy window did not render its live status strip, Home button, icon-only list, highlight regex or disabled travel row');
    if (!searchHoverOk) throw new Error('trade search mod hover changed the card layout');
    if (!searchFeedbackOk) throw new Error('trade search activity feedback did not render');
    if (!accountViewOk) throw new Error('Companion GGG account view is missing the top-bar character label, Refresh/Log out, character dropdown or Locate Client.txt');
    if (!servicesLogoOk) throw new Error('Services brand logo did not load');
    if (!servicesUnlinkedOk) throw new Error('Services unlinked browse did not show the live board, link banner or link gate');
    if (!servicesLinkOk) throw new Error('Services identity GGG character flow, blank display name fallback or update sync failed');
    if (!servicesBoardOk) throw new Error('Services board did not render the live listings, own listing, search or game filter');
    if (!servicesRequestModalOk) throw new Error('Services request modal did not prepare the live whisper or sent game input early');
    if (!servicesSendRequestOk) throw new Error('Services Send request did not record exactly one whisper or reach the requests desk');
    if (!servicesSendFallbackOk) throw new Error('Services copy fallback did not attempt once and copy the whisper');
    if (!servicesIncomingOk) throw new Error('Services live New request popup was not the standalone bottom-centre minimal popup');
    if (!servicesInviteOk) throw new Error('Services popup Invite did not record exactly one /invite');
    if (!servicesDeclineOk) throw new Error('Services popup Decline did not record exactly one decline whisper');
    if (!servicesMenuOk) throw new Error('Companion Services menu was not live or fabricated an incoming request');
    if (!servicesMenuOpenOk) throw new Error('Companion Services menu did not open the Services window');
    if (!servicesReviewOk) throw new Error('Services buyer completion did not unlock the review prompt');
    if (!servicesReviewSubmitOk) throw new Error('Services review did not submit through the live bridge');
    if (!servicesActionsOk) throw new Error('Services desk one-action rules or live seller reviews did not behave');
    if (!servicesReportOk) throw new Error('Services report did not submit to the live moderation queue');
    if (!servicesPostOk) throw new Error('Services post form, live preview, catalogs or required title did not behave');
    if (!servicesPostPublishOk) throw new Error('Services post did not publish a live listing into My listings and the board');
    if (!servicesPriceTypingOk) throw new Error('Services price typing regression (100 became 001)');
    if (!servicesPoe1BossesOk) throw new Error('Services PoE1 boss list is missing The Black Barya or Zorath');
    if (!servicesMyListingsOk) throw new Error('Services My listings did not bump/pause/resume or guard delete');
    if (!servicesEditSpotsOk) throw new Error('Services advertiser could not edit open spots');
    if (!servicesAutoOk) throw new Error('Services AFK auto-presence did not update the presence chip and Available-now board');
    if (!servicesSpotSyncOk) throw new Error('Services party-only spot sync, auto-hide or Repost failed');
    if (!servicesOfflineOk) throw new Error('Services offline banner / retry recovery did not behave');
    if (!servicesIsolationOk) throw new Error('Services smoke touched real user data or left the memory token');
    if (!servicesNoDemoOk) throw new Error('Services live UI still shows preview/demo/sample markers');
    if (!communityLinksOk) throw new Error('Community/support links (SLIM) are missing, mis-wired, opening without a click, or Services/minimal surfaces are not link-free');
    if (!priceFirstClickOk) throw new Error('Price Check first Search click after an edit was ignored');
    if (!priceToggleDeferredOk) throw new Error('Price Check filter toggle auto-searched or lost the Search click');
    if (!priceBulkOk) throw new Error('PoE1 bulk Runic Astrolabe check did not show poe.ninja value/trend without listings');
    if (!priceBulkPoe2Ok) throw new Error('PoE2 bulk family cards did not show poe.ninja values and nearest siblings without listings');
    if (!priceInfoOk) throw new Error('Bulk item details dropdown did not show wiki description/drop info and source link');
    if (!priceEnhancementOk) throw new Error('Twisted Amulet Enhancement allocations were not filterable/ticked with a relaxed-pair fallback');
    if (!priceTabletOk) throw new Error('Delirium Tablet did not pin its base and expose the Uses remaining filter');
    if (!priceCorruptedOk) throw new Error('Corrupted unique Vaal rolls were clamped or the +119(100) Spirit row was not editable');
    if (!priceTrapOk) throw new Error('Basket Trap auto-pinned its exact base or lost the granted-skill/category search');
    if (!priceAgnarRunesOk) throw new Error('Agnar rune row was missing, uncheckable, or the not-priced chip remained');
    if (!priceUniqueChooserOk) throw new Error('Unidentified Diamond did not show eight loaded illustrated choices or clicking one did not start its exact-unique search');
    if (!rateBudgetOk) throw new Error('Price Check request-budget warning strip is missing or showing while comfortable');
    if (!lensHitTestOk) throw new Error('N lens WindowFromPoint did not resolve to the lens');
    if (!lensStaleFocusClickOk) throw new Error('N lens ignored a real click while the focus poll was stale');
    if (!livePopupExpandOk) throw new Error('Live Search minipanel did not expand into a scrollable hit list');
    if (!livePopupScrollStableOk) throw new Error('Live Search minipanel jumped while scrolled and a new hit arrived');
    if (!livePopupBackToTopOk) throw new Error('Live Search minipanel Back to top / collapse did not return to newest hits');
    if (!livePopupControlsOk) throw new Error('Live Search popup window is not directly movable/closeable');
    if (!regexSplitOk) throw new Error('Regex Builder modifiers did not split into available + added columns');
    if (!regexClearOk) throw new Error('Regex Builder remove / Clear all did not update added modifiers and preview');
    if (!regexEditOk) throw new Error('Regex Builder did not load an existing saved regex or start a new one cleanly');
    if (!regexRecipeOk) throw new Error('Regex Builder tablet recipe groups did not load or render as an AND of OR requirements');
    if (!servicesMenuOk) throw new Error('Companion Services menu did not render');
    if (!servicesMenuOpenOk) throw new Error('Companion Services menu did not open Services');
    if (!tasksShown) throw new Error('pinned task panel did not show');
    if (!taskToggleWorks) throw new Error('manual task toggle did not round-trip');
    if (!guideLensOverlapResolved && !SMOKE_SKIP_LENS_CHECKS) throw new Error('mini guide and S overlap');
    if (!regexShown) throw new Error('regex palette did not show');
    if (!manualClickWorks) throw new Error('manual result click did not open the editor');
    if (!manualInputFocusOk) {
      throw new Error('manual item search lost focus/caret when a state update arrived or results repainted');
    }
    if (!quickSearchOk) throw new Error('Quick Search Back/Reset/New search navigation failed');
    if (!iconMovedPersisted) throw new Error('lens position was not persisted');
    if (!moveIconWorks) throw new Error('moveIcon did not move the lens');
    if (!themeWiringOk) throw new Error('theme setting did not reach the Companion');
    if (!compareThemeOk) throw new Error('Compare window did not inherit the theme');
    if (!themeVariantsOk) throw new Error('theme variant did not apply');
    if (!themeRoleOk) throw new Error('matte role overrides did not apply');
    if (!appearanceUiOk) throw new Error('Settings Appearance did not render the 16-theme grid and four role customisers');
    if (!themeUiClickOk) throw new Error('Settings Appearance theme/role controls did not apply and reset');
    if (!priceLocked) throw new Error('price window should be fixed-size again');
    if (!noteLensOk) throw new Error('lens did not raise the Companion while a note had focus');
    if (!brandLogosOk) throw new Error('a secondary window still shows a missing/wrong brand logo');
    if (!dividerOk) throw new Error('brand divider is not full-width in one of the window headers');
    if (!hotkeyStored || !hotkeyRegistered) throw new Error('hotkey rebind did not apply');
    if (!hotkeyNavKeyOk) throw new Error('bare navigation hotkey did not save');
    if (!hotkeyReassignOk) throw new Error('conflicting hotkey did not reassign and clear the old action');
    if (!hotkeysViewOk) throw new Error('Settings handoff, dedicated hotkeys view or rail return failed');
    if (!customHotkeysUiOk) throw new Error('Custom hotkeys add/edit/capture/remove UI failed');
    if (!customHotkeysRestoredOk) throw new Error('smoke did not restore the original custom hotkeys');
    if (!lensRestored && !SMOKE_SKIP_LENS_CHECKS) throw new Error('lens did not come back after the panel closed');
    if (!clickThroughRecovered) throw new Error('opening the panel left click-through on');

    console.log('SMOKE_OK');
    quitNyxih('smoke');
  } catch (error) {
    restoreShellOpenExternal();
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

// Real builds read the GGG website's own signed-in session/cache instead of
// cookie-gated direct API probes. Smoke uses its deterministic fixture.
if (!SMOKE) liveSearch.setAccountFetcher(fetchGggAccountCharacters);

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
    closeStartupSplash();
    app.exit(1);
  });
}
