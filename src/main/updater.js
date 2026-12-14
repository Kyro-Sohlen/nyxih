'use strict';

const { app, ipcMain, BrowserWindow } = require('electron');

let updater = null;
let registered = false;
let autoCheckTimer = null;
let installWanted = false;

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
  setImmediate(() => updater.quitAndInstall(true, true));
  return state;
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
        message: `Installing ${info.version}… Nyxih will restart.`,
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

module.exports = { initUpdater, checkForUpdates, installUpdate };
