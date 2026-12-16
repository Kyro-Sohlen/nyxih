'use strict';

const { app, Tray, Menu, nativeImage, shell } = require('electron');
const path = require('node:path');

const COMMUNITY_URL = 'https://discord.gg/CnsBF6vJnN';
const SUPPORT_URL = 'https://ko-fi.com/nyxih';

function openExternal(url) {
  Promise.resolve(shell.openExternal(url)).catch(() => {});
}

let tray = null;
let lastStatus = { running: false, focused: false };

function iconPath() {
  const base = __dirname.includes('app.asar')
    ? __dirname.replace('app.asar', 'app.asar.unpacked')
    : __dirname;
  return path.join(base, 'assets', 'tray.ico');
}

function statusLabel(status) {
  if (!status.running) return 'Path of Exile: not running';
  return status.focused ? 'Path of Exile: focused' : 'Path of Exile: running (not focused)';
}

function tooltip(status) {
  return `Nyxih ${app.getVersion()} — ${statusLabel(status)}`;
}

function rebuildMenu(onOpen, onExit, onServices) {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: statusLabel(lastStatus), enabled: false },
      { type: 'separator' },
      { label: 'Open Nyxih', click: onOpen },
      { label: 'Services', click: onServices },
      { type: 'separator' },
      { label: 'Join the Nyxih Discord', click: () => openExternal(COMMUNITY_URL) },
      { label: 'Tip Nyxih on Ko-fi', click: () => openExternal(SUPPORT_URL) },
      { type: 'separator' },
      { label: 'Exit Nyxih', click: onExit }
    ])
  );
}

function createTray({ onOpen, onExit, onServices, getStatus }) {
  if (tray) return tray;
  lastStatus = getStatus() || lastStatus;
  const image = nativeImage.createFromPath(iconPath());
  tray = new Tray(image.isEmpty() ? iconPath() : image);
  tray.setToolTip(tooltip(lastStatus));
  rebuildMenu(onOpen, onExit, onServices);
  tray.on('click', onOpen);
  tray.on('double-click', onOpen);
  return tray;
}

function updateTray(status, handlers = {}) {
  if (!tray) return;
  lastStatus = status || lastStatus;
  tray.setToolTip(tooltip(lastStatus));
  if (handlers.onOpen && handlers.onExit) rebuildMenu(handlers.onOpen, handlers.onExit, handlers.onServices);
}

function destroyTray() {
  if (!tray) return;
  tray.destroy();
  tray = null;
}

module.exports = { createTray, updateTray, destroyTray };
