'use strict';

/**
 * The only bridge between the renderer and the main process.
 * Nothing here exposes Node, the filesystem, or fetch — only named operations.
 */

const { contextBridge, ipcRenderer } = require('electron');

function listen(channel) {
  return (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  };
}

const THEMES = ['blue', 'brass', 'wraeclast', 'light', 'graphite'];

function applyTheme(state) {
  const requested = state?.settings?.ui?.theme;
  const theme = THEMES.includes(requested) ? requested : 'blue';
  const paint = () => {
    if (document.documentElement) document.documentElement.dataset.theme = theme;
    if (!document.body) return;
    for (const name of THEMES) document.body.classList.toggle(`theme-${name}`, name === theme);
  };
  paint();
  if (!document.body) window.addEventListener('DOMContentLoaded', paint, { once: true });
}

ipcRenderer.invoke('sarn:get-state').then(applyTheme).catch(() => {});
ipcRenderer.on('sarn:state', (_event, state) => applyTheme(state));

contextBridge.exposeInMainWorld('sarn', {
  platform: process.platform || 'win32',
  getState: () =>
    ipcRenderer.invoke('sarn:get-state').catch(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(ipcRenderer.invoke('sarn:get-state')), 1500)
        )
    ),
  setClickThrough: (value) => ipcRenderer.invoke('sarn:set-click-through', Boolean(value)),
  updateSettings: (patch) => ipcRenderer.invoke('sarn:settings:update', patch),
  beginHotkeyCapture: (target) => ipcRenderer.send('sarn:hotkeys:capture', { active: true, target }),
  endHotkeyCapture: () => ipcRenderer.send('sarn:hotkeys:capture', false),
  inspectLog: () => ipcRenderer.invoke('sarn:log:inspect'),
  getCampaign: (game) => ipcRenderer.invoke('sarn:campaign:get', game),
  libraryList: (kind) => ipcRenderer.invoke('sarn:library:list', String(kind || '')),
  librarySave: (payload) => ipcRenderer.invoke('sarn:library:save', payload || {}),
  libraryDelete: (payload) => ipcRenderer.invoke('sarn:library:delete', payload || {}),
  libraryCopy: (text) => ipcRenderer.invoke('sarn:library:copy', String(text || '')),
  libraryFolder: (kind) => ipcRenderer.invoke('sarn:library:folder', String(kind || '')),
  libraryRoot: () => ipcRenderer.invoke('sarn:library:root'),
  libraryChoose: () => ipcRenderer.invoke('sarn:library:choose'),
  regexList: () => ipcRenderer.invoke('sarn:regex:list'),
  regexPaste: (id) => ipcRenderer.invoke('sarn:regex:paste', String(id || '')),
  regexHide: () => ipcRenderer.invoke('sarn:regex:hide'),
  onRegexRefresh: listen('sarn:regex:refresh'),
  onLibraryChanged: listen('sarn:library:changed'),
  openNote: (payload) => ipcRenderer.invoke('sarn:note:open', payload || {}),
  onNoteData: listen('sarn:note:data'),
  closeSelf: () => ipcRenderer.invoke('sarn:window:close'),
  closeNote: () => ipcRenderer.invoke('sarn:note:close'),
  overlayReady: () => ipcRenderer.send('sarn:overlay:host-ready'),
  overlayDebug: () => ipcRenderer.invoke('sarn:overlay:debug'),
  onOverlaySurface: listen('sarn:overlay:surface'),
  setSurfaceBounds: (name, bounds) =>
    ipcRenderer.send('sarn:overlay:surface-bounds', { name, bounds }),
  setSurfaceDragging: (active) => ipcRenderer.send('sarn:overlay:dragging', Boolean(active)),
  requestTextFocus: () => ipcRenderer.send('sarn:overlay:text-focus'),
  releaseTextFocus: () => ipcRenderer.send('sarn:overlay:text-blur'),
  overlayHover: () => ipcRenderer.send('sarn:overlay:hover'),
  overlayDomMouse: () => ipcRenderer.send('sarn:overlay:dom-mouse'),
  toggleMaximize: () => ipcRenderer.invoke('sarn:window:toggle-max'),
  campaignState: () => ipcRenderer.invoke('sarn:campaign:state'),
  campaignSetCharacter: (id) => ipcRenderer.invoke('sarn:campaign:character', String(id || '')),
  campaignCreateCharacter: (name) => ipcRenderer.invoke('sarn:campaign:create', String(name || '')),
  campaignDeleteCharacter: (id) => ipcRenderer.invoke('sarn:campaign:delete', String(id || '')),
  campaignToggle: (payload) => ipcRenderer.invoke('sarn:campaign:toggle', payload || {}),
  campaignDismissReminder: (zone) => ipcRenderer.invoke('sarn:campaign:dismiss-reminder', String(zone || '')),
  campaignCompleteBefore: () => ipcRenderer.invoke('sarn:campaign:complete-before'),
  pinTasks: (value) => ipcRenderer.invoke('sarn:tasks:pin', Boolean(value)),
  tasksUnpin: () => ipcRenderer.invoke('sarn:tasks:unpin'),
  tasksRefresh: () => ipcRenderer.invoke('sarn:tasks:refresh'),
  tasksExpand: () => ipcRenderer.invoke('sarn:tasks:expand'),
  fitTasks: (height) => ipcRenderer.send('sarn:tasks:fit', height),
  campaignRefresh: () => ipcRenderer.invoke('sarn:campaign:refresh'),
  onCampaign: listen('sarn:campaign:changed'),
  miniState: () => ipcRenderer.invoke('sarn:mini:get'),
  miniCommand: (payload) => ipcRenderer.invoke('sarn:mini:command', payload || {}),
  openMini: () => ipcRenderer.invoke('sarn:mini:open'),
  onMiniState: listen('sarn:mini:state'),
  onMiniOpen: listen('sarn:mini:open'),
  tradeSearchMeta: () => ipcRenderer.invoke('sarn:trade-search:meta'),
  tradeSearchLeagues: () => ipcRenderer.invoke('sarn:trade-search:leagues'),
  tradeSearchTravel: (payload) => ipcRenderer.invoke('sarn:trade-search:travel', payload || {}),
  tradeSearchLogin: () => ipcRenderer.invoke('sarn:trade-search:login'),
  tradeSearchLoginStatus: () => ipcRenderer.invoke('sarn:trade-search:login-status'),
  tradeSearchLogout: () => ipcRenderer.invoke('sarn:trade-search:logout'),
  marketData: (payload) => ipcRenderer.invoke('sarn:market:data', payload || {}),
  openMarket: () => ipcRenderer.invoke('sarn:market:open'),
  openMarketFavorites: () => ipcRenderer.invoke('sarn:market:favorites-open'),
  closeMarket: () => ipcRenderer.invoke('sarn:market:close'),
  closeMarketFavorites: () => ipcRenderer.invoke('sarn:market:favorites-close'),
  openRegexBuilder: () => ipcRenderer.invoke('sarn:regex-builder:open'),
  closeRegexBuilder: () => ipcRenderer.invoke('sarn:regex-builder:close'),
  onMarketOpen: listen('sarn:market:open'),
  onMarketFavoritesOpen: listen('sarn:market:favorites-open'),
  openTrader: () => ipcRenderer.invoke('sarn:trader:open'),
  onTradeSearchLogin: listen('sarn:trade-search:login-ok'),
  tradeSearchRun: (payload) => ipcRenderer.invoke('sarn:trade-search:run', payload || {}),
  tradeSearchMore: (payload) => ipcRenderer.invoke('sarn:trade-search:more', payload || {}),
  tradeSearchSaved: () => ipcRenderer.invoke('sarn:trade-search:saved'),
  tradeSearchSave: (payload) => ipcRenderer.invoke('sarn:trade-search:save', payload || {}),
  tradeSearchDelete: (id) => ipcRenderer.invoke('sarn:trade-search:delete', id),
  tradeSearchSetCategory: (payload) => ipcRenderer.invoke('sarn:trade-search:category', payload),
  tradeSearchSuggest: (term) => ipcRenderer.invoke('sarn:trade-search:suggest', String(term || '')),
  tradeSearchIcons: () => ipcRenderer.invoke('sarn:trade-search:icons'),
  tradeSearchClose: () => ipcRenderer.invoke('sarn:trade-search:close'),
  onTradeSearchOpen: listen('sarn:trade-search:open'),
  windowControl: (action) => ipcRenderer.invoke('sarn:window:control', action),
  readClipboard: () => ipcRenderer.invoke('sarn:clipboard:read'),
  openExternal: (url) => ipcRenderer.invoke('sarn:open-external', url),
  hideWindow: () => ipcRenderer.invoke('sarn:window:hide'),
  toggleCompanion: () => ipcRenderer.invoke('sarn:companion:toggle'),
  moveIcon: (position) => ipcRenderer.send('sarn:icon:move', position),
  iconDrag: (payload) => ipcRenderer.send('sarn:icon:drag', payload || {}),
  closePrice: () => ipcRenderer.invoke('sarn:price:close'),
  onPriceReset: listen('sarn:price:reset'),
  fitPrice: (height, compact = false) => ipcRenderer.invoke('sarn:price:fit', height, compact === true),
  appInfo: () => ipcRenderer.invoke('sarn:app:info'),
  priceCheck: (payload) => ipcRenderer.invoke('sarn:trade:price-check', payload || {}),
  compareClose: () => ipcRenderer.invoke('sarn:compare:close'),
  onCompareItem: listen('sarn:compare:item'),
  onCompareReset: listen('sarn:compare:reset'),
  onCompareError: listen('sarn:compare:error'),
  onPriceParsed: listen('sarn:price:parsed'),
  getLeagues: () => ipcRenderer.invoke('sarn:trade:leagues'),
  manualSearch: (payload) => ipcRenderer.invoke('sarn:manual:search', payload || {}),
  manualBases: (payload) => ipcRenderer.invoke('sarn:manual:bases', payload || {}),
  manualGems: (payload) => ipcRenderer.invoke('sarn:manual:gems', payload || {}),
  manualMods: (payload) => ipcRenderer.invoke('sarn:manual:mods', payload || {}),
  manualUnique: (payload) => ipcRenderer.invoke('sarn:manual:unique', payload || {}),
  manualCorruptions: (payload) => ipcRenderer.invoke('sarn:manual:corruptions', payload || {}),
  listingUrl: (payload) => ipcRenderer.invoke('sarn:trade:listing-url', payload || {}),
  tradeCooldown: () => ipcRenderer.invoke('sarn:trade:cooldown'),
  tradeLimits: () => ipcRenderer.invoke('sarn:trade:limits'),
  updateState: () => ipcRenderer.invoke('sarn:update:get'),
  updateCheck: () => ipcRenderer.invoke('sarn:update:check'),
  updateDownload: () => ipcRenderer.invoke('sarn:update:download'),
  updateInstall: () => ipcRenderer.invoke('sarn:update:install'),
  onUpdate: listen('sarn:update:state'),
  onState: listen('sarn:state'),
  onHotkeyCaptured: listen('sarn:hotkeys:captured'),
  onHome: listen('sarn:companion:home'),
  onRefresh: listen('sarn:refresh'),
  onPriceBegin: listen('sarn:price-begin'),
  priceReady: () => ipcRenderer.send('sarn:price-ready'),
  reportError: (payload) => ipcRenderer.send('sarn:renderer-error', payload)
});
