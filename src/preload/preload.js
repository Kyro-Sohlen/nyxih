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

const THEMES = ['blue', 'brass', 'wraeclast', 'amethyst', 'graphite', 'custom'];
const CUSTOM_COLOR_DEFAULT = '#b79a68';

function normalizeHex(value, fallback = CUSTOM_COLOR_DEFAULT) {
  const text = String(value || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(text)) {
    return `#${text.slice(1).split('').map((c) => `${c}${c}`).join('')}`.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h, s, l) {
  const hh = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [
    Math.round(channel(hh + 1 / 3) * 255),
    Math.round(channel(hh) * 255),
    Math.round(channel(hh - 1 / 3) * 255)
  ];
}

function cssHsl(h, s, l, a) {
  const hh = Math.round(((h % 360) + 360) % 360);
  const ss = Math.round(Math.max(0, Math.min(1, s)) * 1000) / 10;
  const ll = Math.round(Math.max(0, Math.min(1, l)) * 1000) / 10;
  return a === undefined ? `hsl(${hh} ${ss}% ${ll}%)` : `hsla(${hh}, ${ss}%, ${ll}%, ${a})`;
}

function rgbChannels(h, s, l) {
  const [r, g, b] = hslToRgb(h, s, l);
  return `${r} ${g} ${b}`;
}

/** Builds a full dark palette from one user-picked colour. */
function customThemeVars(hex) {
  const [r, g, b] = hexToRgb(normalizeHex(hex));
  const [h, s, l] = rgbToHsl(r, g, b);
  // Near-greyscale picks must stay neutral: forcing a minimum saturation+hue
  // turned black/white/grey picks into red/pink themes. Coloured picks keep
  // their own hue/saturation, with surfaces tinted toward the chosen colour.
  const neutral = s < 0.14;
  const surfSat = neutral ? 0 : Math.min(0.6, s * 0.8);
  const accentSat = neutral ? s : Math.max(0.3, Math.min(0.94, s));
  const accentL = neutral
    ? Math.min(0.84, Math.max(0.6, 0.62 + l * 0.2))
    : Math.max(0.46, Math.min(0.76, l));
  const accentBright = Math.min(0.9, accentL + (neutral ? 0.1 : 0.13));
  return {
    '--bg': cssHsl(h, surfSat * 0.55, 0.045),
    '--glass': cssHsl(h, surfSat * 0.6, 0.105, 0.88),
    '--glass-2': cssHsl(h, surfSat * 0.6, 0.135, 0.58),
    '--glass-3': cssHsl(h, surfSat * 0.6, 0.17, 0.44),
    '--surface-input': cssHsl(h, surfSat * 0.65, 0.06),
    '--surface-panel': cssHsl(h, surfSat * 0.55, 0.09),
    '--surface-solid': cssHsl(h, surfSat * 0.55, 0.068),
    '--surface-top': cssHsl(h, surfSat * 0.6, 0.12),
    '--surface-bottom': cssHsl(h, surfSat * 0.55, 0.052),
    '--surface-well': cssHsl(h, surfSat * 0.5, 0.042),
    '--surface-panel-2': cssHsl(h, surfSat * 0.55, 0.105),
    '--surface-panel-3': cssHsl(h, surfSat * 0.58, 0.135),
    '--surface-deep': cssHsl(h, surfSat * 0.55, 0.078),
    '--surface-brand-well': cssHsl(h, surfSat * 0.65, 0.17),
    '--surface-glow': cssHsl(h, accentSat, accentL, 0.07),
    '--surface-glow-2': cssHsl(h, surfSat, 0.55, 0.05),
    '--surface-head-rgb': rgbChannels(h, surfSat * 0.6, 0.12),
    '--surface-tail-rgb': rgbChannels(h, surfSat * 0.55, 0.052),
    '--surface-side-rgb': rgbChannels(h, surfSat * 0.55, 0.105),
    '--surface-side-tail-rgb': rgbChannels(h, surfSat * 0.5, 0.042),
    '--surface-toast-rgb': rgbChannels(h, surfSat * 0.55, 0.09),
    '--stroke': cssHsl(h, surfSat * 0.35, 0.85, 0.09),
    '--stroke-strong': cssHsl(h, surfSat * 0.35, 0.85, 0.17),
    '--text': cssHsl(h, 0.1, 0.86),
    '--muted': cssHsl(h, 0.08, 0.64),
    '--faint': cssHsl(h, 0.08, 0.48),
    '--brass': cssHsl(h, accentSat, accentL),
    '--brass-bright': cssHsl(h, accentSat, accentBright),
    '--brass-soft': cssHsl(h, accentSat, accentL, 0.14),
    '--brass-line': cssHsl(h, accentSat, accentL, 0.34),
    '--scroll-thumb': cssHsl(h, accentSat, accentL, 0.38),
    '--scroll-thumb-hover': cssHsl(h, accentSat, Math.min(0.84, accentL + 0.15), 0.62)
  };
}

const CUSTOM_VARS = Object.keys(customThemeVars(CUSTOM_COLOR_DEFAULT));

function applyTheme(state) {
  const requested = state?.settings?.ui?.theme;
  const theme = THEMES.includes(requested) ? requested : 'blue';
  const customColor = normalizeHex(state?.settings?.ui?.customColor);
  const customVars = theme === 'custom' ? customThemeVars(customColor) : null;
  const paint = () => {
    const root = document.documentElement;
    if (root) {
      root.dataset.theme = theme;
      if (customVars) {
        for (const [name, value] of Object.entries(customVars)) root.style.setProperty(name, value);
      } else {
        for (const name of CUSTOM_VARS) root.style.removeProperty(name);
      }
    }
    if (!document.body) return;
    for (const name of THEMES) document.body.classList.toggle(`theme-${name}`, name === theme);
  };
  paint();
  if (!document.body) window.addEventListener('DOMContentLoaded', paint, { once: true });
}

ipcRenderer.invoke('nyxih:get-state').then(applyTheme).catch(() => {});
ipcRenderer.on('nyxih:state', (_event, state) => applyTheme(state));

contextBridge.exposeInMainWorld('nyxih', {
  platform: process.platform || 'win32',
  getState: () =>
    ipcRenderer.invoke('nyxih:get-state').catch(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(ipcRenderer.invoke('nyxih:get-state')), 1500)
        )
    ),
  setClickThrough: (value) => ipcRenderer.invoke('nyxih:set-click-through', Boolean(value)),
  updateSettings: (patch) => ipcRenderer.invoke('nyxih:settings:update', patch),
  beginHotkeyCapture: (target) => ipcRenderer.send('nyxih:hotkeys:capture', { active: true, target }),
  endHotkeyCapture: () => ipcRenderer.send('nyxih:hotkeys:capture', false),
  inspectLog: () => ipcRenderer.invoke('nyxih:log:inspect'),
  getCampaign: (game) => ipcRenderer.invoke('nyxih:campaign:get', game),
  libraryList: (kind) => ipcRenderer.invoke('nyxih:library:list', String(kind || '')),
  librarySave: (payload) => ipcRenderer.invoke('nyxih:library:save', payload || {}),
  libraryDelete: (payload) => ipcRenderer.invoke('nyxih:library:delete', payload || {}),
  libraryCopy: (text) => ipcRenderer.invoke('nyxih:library:copy', String(text || '')),
  libraryFolder: (kind) => ipcRenderer.invoke('nyxih:library:folder', String(kind || '')),
  libraryRoot: () => ipcRenderer.invoke('nyxih:library:root'),
  libraryChoose: () => ipcRenderer.invoke('nyxih:library:choose'),
  regexList: () => ipcRenderer.invoke('nyxih:regex:list'),
  regexCategories: () => ipcRenderer.invoke('nyxih:regex:categories'),
  regexCategorySave: (payload) => ipcRenderer.invoke('nyxih:regex:category:save', payload || {}),
  regexCategoryDelete: (name) => ipcRenderer.invoke('nyxih:regex:category:delete', String(name || '')),
  regexPaste: (id) => ipcRenderer.invoke('nyxih:regex:paste', String(id || '')),
  regexHide: () => ipcRenderer.invoke('nyxih:regex:hide'),
  onRegexRefresh: listen('nyxih:regex:refresh'),
  onLibraryChanged: listen('nyxih:library:changed'),
  openNote: (payload) => ipcRenderer.invoke('nyxih:note:open', payload || {}),
  onNoteData: listen('nyxih:note:data'),
  closeSelf: () => ipcRenderer.invoke('nyxih:window:close'),
  closeNote: () => ipcRenderer.invoke('nyxih:note:close'),
  overlayReady: () => ipcRenderer.send('nyxih:overlay:host-ready'),
  overlayDebug: () => ipcRenderer.invoke('nyxih:overlay:debug'),
  onOverlaySurface: listen('nyxih:overlay:surface'),
  setSurfaceBounds: (name, bounds) =>
    ipcRenderer.send('nyxih:overlay:surface-bounds', { name, bounds }),
  setSurfaceDragging: (active) => ipcRenderer.send('nyxih:overlay:dragging', Boolean(active)),
  requestTextFocus: () => ipcRenderer.send('nyxih:overlay:text-focus'),
  releaseTextFocus: () => ipcRenderer.send('nyxih:overlay:text-blur'),
  overlayHover: () => ipcRenderer.send('nyxih:overlay:hover'),
  overlayDomMouse: () => ipcRenderer.send('nyxih:overlay:dom-mouse'),
  toggleMaximize: () => ipcRenderer.invoke('nyxih:window:toggle-max'),
  campaignState: () => ipcRenderer.invoke('nyxih:campaign:state'),
  campaignSetCharacter: (id) => ipcRenderer.invoke('nyxih:campaign:character', String(id || '')),
  campaignCreateCharacter: (name) => ipcRenderer.invoke('nyxih:campaign:create', String(name || '')),
  campaignDeleteCharacter: (id) => ipcRenderer.invoke('nyxih:campaign:delete', String(id || '')),
  campaignToggle: (payload) => ipcRenderer.invoke('nyxih:campaign:toggle', payload || {}),
  campaignDismissReminder: (zone) => ipcRenderer.invoke('nyxih:campaign:dismiss-reminder', String(zone || '')),
  campaignCompleteBefore: () => ipcRenderer.invoke('nyxih:campaign:complete-before'),
  pinTasks: (value) => ipcRenderer.invoke('nyxih:tasks:pin', Boolean(value)),
  tasksUnpin: () => ipcRenderer.invoke('nyxih:tasks:unpin'),
  tasksRefresh: () => ipcRenderer.invoke('nyxih:tasks:refresh'),
  tasksExpand: () => ipcRenderer.invoke('nyxih:tasks:expand'),
  fitTasks: (height) => ipcRenderer.send('nyxih:tasks:fit', height),
  campaignRefresh: () => ipcRenderer.invoke('nyxih:campaign:refresh'),
  onCampaign: listen('nyxih:campaign:changed'),
  miniState: () => ipcRenderer.invoke('nyxih:mini:get'),
  miniCommand: (payload) => ipcRenderer.invoke('nyxih:mini:command', payload || {}),
  openMini: () => ipcRenderer.invoke('nyxih:mini:open'),
  onMiniState: listen('nyxih:mini:state'),
  onMiniOpen: listen('nyxih:mini:open'),
  tradeSearchMeta: () => ipcRenderer.invoke('nyxih:trade-search:meta'),
  tradeSearchLeagues: () => ipcRenderer.invoke('nyxih:trade-search:leagues'),
  tradeSearchTravel: (payload) => ipcRenderer.invoke('nyxih:trade-search:travel', payload || {}),
  tradeSearchLogin: (payload) => ipcRenderer.invoke('nyxih:trade-search:login', payload || {}),
  tradeSearchLoginStatus: (payload) => ipcRenderer.invoke('nyxih:trade-search:login-status', payload || {}),
  tradeSearchLogout: (payload) => ipcRenderer.invoke('nyxih:trade-search:logout', payload || {}),
  tradeSearchLiveStart: (payload) => ipcRenderer.invoke('nyxih:trade-search:live-start', payload || {}),
  tradeSearchLiveStop: (payload) => ipcRenderer.invoke('nyxih:trade-search:live-stop', payload || {}),
  tradeSearchLiveStatus: () => ipcRenderer.invoke('nyxih:trade-search:live-status'),
  tradeSearchLiveSettings: () => ipcRenderer.invoke('nyxih:trade-search:live-settings'),
  tradeSearchLiveSetSetting: (payload) => ipcRenderer.invoke('nyxih:trade-search:live-setting', payload || {}),
  livePopupState: () => ipcRenderer.invoke('nyxih:live-popup:state'),
  livePopupSetSound: (value) => ipcRenderer.invoke('nyxih:live-popup:set-sound', value),
  livePopupSetPopup: (value) => ipcRenderer.invoke('nyxih:live-popup:set-popup', value),
  livePopupSetExpanded: (value) => ipcRenderer.invoke('nyxih:live-popup:set-expanded', Boolean(value)),
  livePopupOpenTrade: () => ipcRenderer.invoke('nyxih:live-popup:open-trade'),
  livePopupOpenListing: (payload) => ipcRenderer.invoke('nyxih:live-popup:open-listing', payload || {}),
  livePopupStop: () => ipcRenderer.invoke('nyxih:live-popup:stop'),
  livePopupHide: () => ipcRenderer.invoke('nyxih:live-popup:hide'),
  livePopupDrag: (payload) => ipcRenderer.send('nyxih:live-popup:drag', payload || {}),
  marketData: (payload) => ipcRenderer.invoke('nyxih:market:data', payload || {}),
  openMarket: () => ipcRenderer.invoke('nyxih:market:open'),
  openMarketFavorites: () => ipcRenderer.invoke('nyxih:market:favorites-open'),
  closeMarket: () => ipcRenderer.invoke('nyxih:market:close'),
  closeMarketFavorites: () => ipcRenderer.invoke('nyxih:market:favorites-close'),
  openServices: (payload) => ipcRenderer.invoke('nyxih:services:open', payload || {}),
  closeServices: () => ipcRenderer.invoke('nyxih:services:close'),
  servicesMeta: () => ipcRenderer.invoke('nyxih:services:meta'),
  servicesStatus: () => ipcRenderer.invoke('nyxih:services:status'),
  servicesLink: (payload) => ipcRenderer.invoke('nyxih:services:link', payload || {}),
  servicesUpdateProfile: (payload) => ipcRenderer.invoke('nyxih:services:update-profile', payload || {}),
  servicesUnlink: (payload) => ipcRenderer.invoke('nyxih:services:unlink', payload || {}),
  servicesSetPresence: (payload) => ipcRenderer.invoke('nyxih:services:set-presence', payload || {}),
  servicesRefreshProfile: () => ipcRenderer.invoke('nyxih:services:refresh-profile'),
  servicesBoard: (query) => ipcRenderer.invoke('nyxih:services:board', query || {}),
  servicesMyListings: () => ipcRenderer.invoke('nyxih:services:my-listings'),
  servicesCreateListing: (payload) => ipcRenderer.invoke('nyxih:services:create-listing', payload || {}),
  servicesUpdateListing: (id, payload) =>
    ipcRenderer.invoke('nyxih:services:update-listing', String(id || ''), payload || {}),
  servicesDeleteListing: (id) => ipcRenderer.invoke('nyxih:services:delete-listing', String(id || '')),
  servicesBumpListing: (id) => ipcRenderer.invoke('nyxih:services:bump-listing', String(id || '')),
  servicesPauseListing: (id, paused) =>
    ipcRenderer.invoke('nyxih:services:pause-listing', String(id || ''), paused !== false),
  servicesSetListingSpots: (id, spots) =>
    ipcRenderer.invoke('nyxih:services:set-listing-spots', String(id || ''), spots),
  servicesRequests: () => ipcRenderer.invoke('nyxih:services:requests'),
  servicesPrepareRequest: (listingId) =>
    ipcRenderer.invoke('nyxih:services:prepare-request', String(listingId || '')),
  servicesSendRequest: (id) => ipcRenderer.invoke('nyxih:services:send-request', String(id || '')),
  servicesRequestAction: (payload) => ipcRenderer.invoke('nyxih:services:request-action', payload || {}),
  servicesReviews: (sellerId) => ipcRenderer.invoke('nyxih:services:reviews', String(sellerId || '')),
  servicesReport: (payload) => ipcRenderer.invoke('nyxih:services:report', payload || {}),
  servicesCopy: (text) => ipcRenderer.invoke('nyxih:services:copy', String(text || '')),
  servicesIncomingState: () => ipcRenderer.invoke('nyxih:services:incoming-state'),
  servicesIncomingSync: (state) => ipcRenderer.invoke('nyxih:services:incoming-sync', state || {}),
  onServicesOpen: listen('nyxih:services:open'),
  onServicesLog: listen('nyxih:services:log-event'),
  onServicesStatus: listen('nyxih:services:status'),
  onServicesRequestsChanged: listen('nyxih:services:request-update'),
  onServicesListingsChanged: listen('nyxih:services:listings-changed'),
  onServicesIncomingState: listen('nyxih:services:incoming-state'),
  onServicesIncomingAction: listen('nyxih:services:incoming-action'),
  openIncomingRequest: (payload) => ipcRenderer.invoke('nyxih:incoming-request:open', payload || {}),
  incomingRequestAction: (payload) => ipcRenderer.invoke('nyxih:incoming-request:action', payload || {}),
  incomingRequestState: () => ipcRenderer.invoke('nyxih:incoming-request:state'),
  onIncomingRequest: listen('nyxih:incoming-request:data'),
  openRegexBuilder: (payload) => ipcRenderer.invoke('nyxih:regex-builder:open', payload || null),
  regexBuilderInitial: () => ipcRenderer.invoke('nyxih:regex-builder:initial'),
  onRegexBuilderLoad: listen('nyxih:regex-builder:load'),
  closeRegexBuilder: () => ipcRenderer.invoke('nyxih:regex-builder:close'),
  onMarketOpen: listen('nyxih:market:open'),
  onMarketFavoritesOpen: listen('nyxih:market:favorites-open'),
  openTrader: () => ipcRenderer.invoke('nyxih:trader:open'),
  onTradeSearchLogin: listen('nyxih:trade-search:login-ok'),
  onTradeSearchLive: listen('nyxih:trade-search:live'),
  onTradeSearchLiveSettings: listen('nyxih:trade-search:live-settings'),
  onLivePopupState: listen('nyxih:live-popup:state'),
  tradeSearchRun: (payload) => ipcRenderer.invoke('nyxih:trade-search:run', payload || {}),
  tradeSearchRunImported: (payload) => ipcRenderer.invoke('nyxih:trade-search:run-imported', payload || {}),
  tradeSearchMore: (payload) => ipcRenderer.invoke('nyxih:trade-search:more', payload || {}),
  tradeSearchSaved: () => ipcRenderer.invoke('nyxih:trade-search:saved'),
  tradeSearchSave: (payload) => ipcRenderer.invoke('nyxih:trade-search:save', payload || {}),
  tradeSearchDelete: (id) => ipcRenderer.invoke('nyxih:trade-search:delete', id),
  tradeSearchSetCategory: (payload) => ipcRenderer.invoke('nyxih:trade-search:category', payload),
  tradeSearchSuggest: (term, game) =>
    ipcRenderer.invoke('nyxih:trade-search:suggest', String(term || ''), game || ''),
  tradeSearchIcons: () => ipcRenderer.invoke('nyxih:trade-search:icons'),
  tradeSearchClose: () => ipcRenderer.invoke('nyxih:trade-search:close'),
  onTradeSearchOpen: listen('nyxih:trade-search:open'),
  windowControl: (action) => ipcRenderer.invoke('nyxih:window:control', action),
  readClipboard: () => ipcRenderer.invoke('nyxih:clipboard:read'),
  openExternal: (url) => ipcRenderer.invoke('nyxih:open-external', url),
  hideWindow: () => ipcRenderer.invoke('nyxih:window:hide'),
  quitApp: () => ipcRenderer.invoke('nyxih:app:quit'),
  toggleCompanion: () => ipcRenderer.invoke('nyxih:companion:toggle'),
  moveIcon: (position) => ipcRenderer.send('nyxih:icon:move', position),
  iconDrag: (payload) => ipcRenderer.send('nyxih:icon:drag', payload || {}),
  closePrice: () => ipcRenderer.invoke('nyxih:price:close'),
  onPriceReset: listen('nyxih:price:reset'),
  fitPrice: (height, compact = false) => ipcRenderer.invoke('nyxih:price:fit', height, compact === true),
  appInfo: () => ipcRenderer.invoke('nyxih:app:info'),
  priceCheck: (payload) => ipcRenderer.invoke('nyxih:trade:price-check', payload || {}),
  itemInfo: (payload) => ipcRenderer.invoke('nyxih:trade:item-info', payload || {}),
  compareClose: () => ipcRenderer.invoke('nyxih:compare:close'),
  onCompareItem: listen('nyxih:compare:item'),
  onCompareReset: listen('nyxih:compare:reset'),
  onCompareError: listen('nyxih:compare:error'),
  onPriceParsed: listen('nyxih:price:parsed'),
  getLeagues: () => ipcRenderer.invoke('nyxih:trade:leagues'),
  manualSearch: (payload) => ipcRenderer.invoke('nyxih:manual:search', payload || {}),
  manualBases: (payload) => ipcRenderer.invoke('nyxih:manual:bases', payload || {}),
  manualGems: (payload) => ipcRenderer.invoke('nyxih:manual:gems', payload || {}),
  manualMods: (payload) => ipcRenderer.invoke('nyxih:manual:mods', payload || {}),
  manualUnique: (payload) => ipcRenderer.invoke('nyxih:manual:unique', payload || {}),
  manualCorruptions: (payload) => ipcRenderer.invoke('nyxih:manual:corruptions', payload || {}),
  listingUrl: (payload) => ipcRenderer.invoke('nyxih:trade:listing-url', payload || {}),
  openInTrade: (payload) => ipcRenderer.invoke('nyxih:trade:open-in-trade', payload || {}),
  tradeCooldown: () => ipcRenderer.invoke('nyxih:trade:cooldown'),
  tradeBudget: () => ipcRenderer.invoke('nyxih:trade:budget'),
  tradeLimits: () => ipcRenderer.invoke('nyxih:trade:limits'),
  updateState: () => ipcRenderer.invoke('nyxih:update:get'),
  updateCheck: () => ipcRenderer.invoke('nyxih:update:check'),
  updateDownload: () => ipcRenderer.invoke('nyxih:update:download'),
  updateInstall: () => ipcRenderer.invoke('nyxih:update:install'),
  onUpdate: listen('nyxih:update:state'),
  onState: listen('nyxih:state'),
  onHotkeyCaptured: listen('nyxih:hotkeys:captured'),
  onHome: listen('nyxih:companion:home'),
  onRefresh: listen('nyxih:refresh'),
  onPriceBegin: listen('nyxih:price-begin'),
  priceReady: () => ipcRenderer.send('nyxih:price-ready'),
  reportError: (payload) => ipcRenderer.send('nyxih:renderer-error', payload)
});
