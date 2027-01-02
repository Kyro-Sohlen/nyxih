'use strict';

const { app, ipcMain, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

let updater = null;
let registered = false;
let autoCheckTimer = null;
let installWanted = false;
let startupRunning = false;
let startupSplash = null;
const RESTART_MARKER = 'pending-update-restart.json';

let state = {
  status: app.isPackaged ? 'idle' : 'dev',
  currentVersion: app.getVersion(),
  availableVersion: null,
  percent: 0,
  message: app.isPackaged ? 'Not checked yet.' : 'Updates apply to the installed build.',
  checkedAt: null
};

function broadcast() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('nyxih:update:state', state);
  }
}

function setState(patch) {
  state = {
    ...state,
    ...patch,
    currentVersion: app.getVersion()
  };
  broadcast();
}

function registerIpc() {
  if (registered) return;
  registered = true;
  ipcMain.handle('nyxih:update:get', () => state);
  ipcMain.handle('nyxih:update:check', () => checkForUpdates(true));
  ipcMain.handle('nyxih:update:download', () => downloadUpdate());
  ipcMain.handle('nyxih:update:install', () => installUpdate());
}

async function checkForUpdates(manual = false) {
  if (!updater) {
    setState({ status: 'dev', message: 'Updates apply to the installed build.' });
    return state;
  }
  if (state.status === 'checking' || state.status === 'downloading') return state;
  // A click on Update means "do the whole thing": download and install.
  if (manual) installWanted = true;

  setState({ status: 'checking', message: 'Checking for updates…', percent: 0 });
  try {
    await updater.checkForUpdates();
  } catch (error) {
    setState({
      status: 'error',
      message: `Update check failed: ${error.message}`,
      checkedAt: new Date().toISOString()
    });
    if (manual) throw error;
  }
  return state;
}

async function downloadUpdate() {
  if (!updater) return state;
  if (state.status === 'downloaded') return installUpdate();
  try {
    setState({ status: 'downloading', message: 'Downloading update…', percent: 0 });
    await updater.downloadUpdate();
  } catch (error) {
    setState({ status: 'error', message: `Download failed: ${error.message}` });
    throw error;
  }
  return state;
}

function installUpdate() {
  if (!updater || state.status !== 'downloaded') return state;
  // Updates are requested from inside Nyxih: install silently and relaunch.
  const version = state.availableVersion || app.getVersion();
  markUpdateRestart(version);
  setState({
    status: 'installing',
    availableVersion: state.availableVersion,
    percent: 100,
    message: `Installing ${version}… Nyxih will start shortly.`
  });
  setImmediate(() => {
    try {
      // Must be silent: the NSIS assisted installer (oneClick: false) opens a
      // "Choose Installation Options" wizard otherwise, after Nyxih has
      // already exited, and waits forever for a click. That broke both the
      // Update button and the automatic startup install. Our own progress
      // window covers the gap; /S lets the installer finish and relaunch us.
      updater.quitAndInstall(true, true);
    } catch (error) {
      clearUpdateRestartMarker();
      setState({ status: 'error', message: `Install failed: ${error.message}` });
    }
  });
  return state;
}

/* ---------------- startup auto-update ---------------- */

function createUpdateSplash({ startup = false } = {}) {
  const win = new BrowserWindow({
    width: 430,
    height: 172,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: startup,
    hasShadow: true,
    backgroundColor: '#0b0e13',
    focusable: !startup,
    title: startup ? 'Nyxih — Starting' : 'Nyxih — Updating',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'update.html'));
  return win;
}

function patchUpdateSplash(win, patch) {
  if (!win || win.isDestroyed()) return;
  const run = () => {
    if (win.isDestroyed()) return;
    win.webContents
      .executeJavaScript(
        `window.__updateSplash && window.__updateSplash(${JSON.stringify(patch)});`
      )
      .catch(() => {});
  };
  if (win.webContents.isLoadingMainFrame()) win.webContents.once('did-finish-load', run);
  else run();
}

function restartMarkerPath() {
  return path.join(app.getPath('userData'), RESTART_MARKER);
}

function markUpdateRestart(version) {
  try {
    const file = restartMarkerPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      JSON.stringify({ version: String(version || app.getVersion()), at: Date.now() }),
      'utf8'
    );
  } catch {
    /* marker is best effort */
  }
}

function clearUpdateRestartMarker() {
  try {
    fs.rmSync(restartMarkerPath(), { force: true });
  } catch {
    /* marker is best effort */
  }
}

function takeUpdateRestartMarker() {
  const file = restartMarkerPath();
  let raw = '';
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  clearUpdateRestartMarker();
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.version !== app.getVersion()) return null;
    if (Number.isFinite(data.at) && Date.now() - data.at > 10 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * After an installed update, show the existing update splash while the new
 * build finishes startup. The marker is written just before quitAndInstall, so
 * this only fires on the relaunch that follows a real update.
 */
function showStartupSplashIfNeeded() {
  if (!app.isPackaged || startupSplash) return null;
  const marker = takeUpdateRestartMarker();
  if (!marker) return null;
  if (process.argv.includes('--smoke')) return { version: marker.version };
  const win = createUpdateSplash({ startup: true });
  startupSplash = win;
  win.on('closed', () => {
    if (startupSplash === win) startupSplash = null;
  });
  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    patchUpdateSplash(win, {
      title: 'Nyxih — Starting',
      headline: 'Starting Nyxih',
      version: marker.version,
      percent: 100,
      message: 'Nyxih will start shortly…',
      hint: 'The update is installed. Finishing startup.'
    });
    win.showInactive();
  });
  return { version: marker.version };
}

function closeStartupSplash() {
  if (!startupSplash) return;
  const win = startupSplash;
  startupSplash = null;
  try {
    if (!win.isDestroyed()) win.close();
  } catch {
    /* already closing */
  }
}

/**
 * Silent update on startup. When a new version is available, download it behind
 * a small progress window (visible for at least ~5 seconds), then install and
 * relaunch. Returns only when there is nothing to install (no update, offline,
 * or a failure), so the normal startup can continue.
 */
async function autoUpdateOnStartup() {
  if (!app.isPackaged || !updater || startupRunning) return { updated: false };
  startupRunning = true;
  return new Promise((resolve) => {
    let finished = false;
    let splash = null;
    let splashShownAt = 0;
    let checkTimer = null;
    let installTimer = null;
    let fallbackTimer = null;

    const cleanup = () => {
      clearTimeout(checkTimer);
      clearTimeout(installTimer);
      clearTimeout(fallbackTimer);
      updater.removeListener('update-available', onAvailable);
      updater.removeListener('download-progress', onProgress);
      updater.removeListener('update-downloaded', onDownloaded);
      updater.removeListener('update-not-available', onNotAvailable);
      updater.removeListener('error', onError);
    };
    const finish = (updated = false) => {
      if (finished) return;
      finished = true;
      cleanup();
      startupRunning = false;
      if (splash && !splash.isDestroyed()) {
        try {
          splash.close();
        } catch {
          /* window may already be closing */
        }
      }
      resolve({ updated });
    };
    const showSplash = (info) => {
      if (splash || finished) return;
      splash = createUpdateSplash();
      splash.on('closed', () => {
        splash = null;
        if (!finished) finish(false);
      });
      splash.once('ready-to-show', () => {
        if (finished || !splash || splash.isDestroyed()) return;
        splashShownAt = Date.now();
        splash.show();
        patchUpdateSplash(splash, {
          version: info?.version || '',
          percent: 0,
          message: `Downloading Nyxih ${info?.version || ''}…`
        });
      });
    };

    const onAvailable = (info) => {
      clearTimeout(checkTimer);
      showSplash(info);
      setState({
        status: 'downloading',
        availableVersion: info?.version || null,
        percent: 0,
        message: `Downloading update ${info?.version || ''}…`
      });
      updater.downloadUpdate().catch(() => finish(false));
    };
    const onProgress = (progress) => {
      const percent = Math.round(progress?.percent || 0);
      setState({ status: 'downloading', percent, message: `Downloading update… ${percent}%` });
      patchUpdateSplash(splash, { percent, message: `Downloading update… ${percent}%` });
    };
    const onDownloaded = (info) => {
      setState({
        status: 'downloaded',
        availableVersion: info?.version || null,
        percent: 100,
        message: `Update ${info?.version || ''} ready — Nyxih will start shortly.`
      });
      patchUpdateSplash(splash, {
        percent: 100,
        message: `Update ${info?.version || ''} ready. Installing and restarting…`,
        hint: 'Nyxih will start shortly.'
      });
      // Keep the progress window up for about five seconds before restarting.
      const elapsed = splashShownAt ? Date.now() - splashShownAt : 0;
      const wait = Math.max(0, 5000 - elapsed) + 600;
      installTimer = setTimeout(() => {
        if (finished) return;
        patchUpdateSplash(splash, {
          message: `Installing ${info?.version || ''}… Nyxih will start shortly.`,
          hint: 'Nyxih will start shortly.'
        });
        setState({
          status: 'installing',
          availableVersion: info?.version || null,
          percent: 100,
          message: `Installing ${info?.version || ''}… Nyxih will start shortly.`
        });
        // Leave the notice readable before this process closes for the install.
        installTimer = setTimeout(() => {
          if (finished) return;
          markUpdateRestart(info?.version || '');
          try {
            updater.quitAndInstall(true, true);
          } catch {
            clearUpdateRestartMarker();
            finish(false);
            return;
          }
          // If the installer cannot restart us, fall back to the current build.
          fallbackTimer = setTimeout(() => finish(false), 15000);
        }, 1200);
      }, wait);
    };
    const onNotAvailable = () => finish(false);
    const onError = () => finish(false);

    updater.on('update-available', onAvailable);
    updater.on('download-progress', onProgress);
    updater.on('update-downloaded', onDownloaded);
    updater.on('update-not-available', onNotAvailable);
    updater.on('error', onError);

    // Don't hold startup hostage to an unreachable update feed.
    checkTimer = setTimeout(() => finish(false), 5000);
    updater.checkForUpdates().catch(() => finish(false));
  });
}

function initUpdater() {
  registerIpc();
  if (!app.isPackaged) return;

  try {
    updater = require('electron-updater').autoUpdater;
  } catch (error) {
    setState({ status: 'error', message: `Updater unavailable: ${error.message}` });
    return;
  }

  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  // Versioning returns to the 1.0.x patch line after the short 1.1.x run.
  // Semver sees 1.0.x as lower; allow that controlled downgrade so installed
  // 1.1.x builds can pick up the next batch normally.
  updater.allowDowngrade = true;

  updater.on('checking-for-update', () => {
    setState({ status: 'checking', message: 'Checking for updates…' });
  });
  updater.on('update-available', (info) => {
    setState({
      status: 'available',
      availableVersion: info.version,
      message: `Update ${info.version} is available — open Settings to download it.`,
      percent: 0
    });
    // Automatic checks only report availability. A manual Check/Download is
    // the only path that starts a download.
    if (installWanted) downloadUpdate().catch(() => {});
  });
  updater.on('update-not-available', () => {
    installWanted = false;
    setState({
      status: 'current',
      availableVersion: null,
      message: `You are up to date (v${app.getVersion()}).`,
      checkedAt: new Date().toISOString()
    });
  });
  updater.on('download-progress', (progress) => {
    setState({
      status: 'downloading',
      percent: Math.round(progress.percent || 0),
      message: `Downloading update… ${Math.round(progress.percent || 0)}%`
    });
  });
  updater.on('update-downloaded', (info) => {
    setState({
      status: 'downloaded',
      availableVersion: info.version,
      percent: 100,
      message: `Update ${info.version} is ready — restart Nyxih to install it.`,
      checkedAt: new Date().toISOString()
    });
    if (installWanted) {
      installWanted = false;
      setState({
        status: 'downloaded',
        availableVersion: info.version,
        percent: 100,
        message: `Installing ${info.version}… Nyxih will start shortly.`,
        checkedAt: new Date().toISOString()
      });
      setTimeout(() => installUpdate(), 1200);
    }
  });
  updater.on('error', (error) => {
    installWanted = false;
    setState({ status: 'error', message: `Update error: ${error.message}` });
  });

  // Check once after startup and then every hour. Automatic checks never
  // download or install; that stays a manual action in Settings.
  autoCheckTimer = setTimeout(() => {
    autoCheckTimer = null;
    checkForUpdates(false).catch(() => {});
  }, 5000);
  setInterval(() => {
    if (state.status === 'checking' || state.status === 'downloading' || state.status === 'downloaded') return;
    checkForUpdates(false).catch(() => {});
  }, 60 * 60 * 1000).unref?.();
}

module.exports = {
  initUpdater,
  checkForUpdates,
  installUpdate,
  autoUpdateOnStartup,
  showStartupSplashIfNeeded,
  closeStartupSplash
};
