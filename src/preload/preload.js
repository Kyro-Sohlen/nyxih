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

ipcRenderer.invoke('nyxih:get-state').then(applyTheme).catch(() => {});
ipcRenderer.on('nyxih:state', (_event, state) => applyTheme(state));

/* ---------- on-demand keyboard focus for non-activating windows ---------- */

/**
 * Non-activating panels (Companion, Services, popup, price, …) are created with
 * `focusable: false` so clicking them never pulls focus from the game. A text
 * control still needs a real keyboard: hovering/clicking one arms the window
 * (main flips `focusable` true without activating), and a focusin that follows
 * a trusted pointerdown asks main to activate the window for natural typing.
 * Buttons/checkboxes/drags keep working without ever focusing the window.
 *
 * Sandboxed preloads cannot require local modules, so the selector mirrors
 * FOCUSABLE_CONTROL_SELECTOR in src/main/window-focus.js (kept in sync by
 * test/window-focus.test.mjs).
 */
const FOCUS_CONTROL_SELECTOR = [
  'input:not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="submit"]):not([type="reset"]):not([type="color"]):not([type="hidden"]):not([type="image"])',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[data-nyxih-keyboard]'
].join(', ');
const FOCUS_RECENT_POINTER_MS = 900;
const FOCUS_RELEASE_DELAY_MS = 160;

function initWindowKeyboardFocus() {
  const noop = {
    arm: () => false,
    activate: () => Promise.resolve(null),
    release: () => false,
    isNonActivating: () => false
  };
  if (
    typeof document === 'undefined' ||
    typeof window === 'undefined' ||
    !document.addEventListener ||
    typeof ipcRenderer === 'undefined'
  ) {
    return noop;
  }
  let enabled = false;
  try {
    enabled =
      typeof process !== 'undefined' &&
      Array.isArray(process.argv) &&
      process.argv.includes('--nyxih-non-activating');
  } catch {
    enabled = false;
  }
  let armed = false;
  let keyboardActive = false;
  let activating = false;
  let lastPointerDownAt = 0;
  let lastActivateAt = 0;
  let releaseTimer = null;

  function clearReleaseTimer() {
    if (!releaseTimer) return;
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }

  function controlFor(target) {
    if (!target || typeof target.closest !== 'function') return null;
    const control = target.closest(FOCUS_CONTROL_SELECTOR);
    return control || null;
  }

  function sendArm() {
    if (!enabled || armed) return;
    armed = true;
    ipcRenderer.send('nyxih:window:arm-input');
  }

  function sendRelease() {
    if (!enabled) return;
    if (!armed && !keyboardActive) return;
    clearReleaseTimer();
    armed = false;
    keyboardActive = false;
    ipcRenderer.send('nyxih:window:release-input');
  }

  function armNow() {
    if (!enabled) return;
    clearReleaseTimer();
    sendArm();
  }

  function onPointerOver(event) {
    if (!enabled || !event || !event.isTrusted) return;
    if (controlFor(event.target)) armNow();
  }

  /**
   * Ask main to make the window focusable + foreground so a text control can be
   * typed into. Called directly from a trusted pointerdown on a control (Windows
   * can defer DOM focusin events while a WS_EX_NOACTIVATE window is inactive, so
   * waiting for focusin alone is not reliable) and from a click-driven focusin
   * (button-to-text flows, keyboard targets).
   */
  function requestActivation(control) {
    if (!enabled) return;
    keyboardActive = true;
    clearReleaseTimer();
    sendArm();
    if (activating) return;
    // pointerdown followed by focusin on the same control must not double-invoke
    // activate, but a fresh click after a release must activate again even within
    // the debounce window (the page no longer has focus then).
    const pageFocused =
      typeof document.hasFocus === 'function' ? document.hasFocus() : document.activeElement === control;
    if (Date.now() - lastActivateAt < 500 && pageFocused) return;
    activating = true;
    lastActivateAt = Date.now();
    Promise.resolve(ipcRenderer.invoke('nyxih:window:activate-input'))
      .catch(() => null)
      .then(() => {
        activating = false;
        if (!keyboardActive) return;
        // Keep DOM focus on the control once the native window is focusable
        // (button-to-text flows may have moved focus while we waited).
        if (document.activeElement === control && typeof control.focus === 'function') {
          try {
            control.focus({ preventScroll: true });
          } catch {
            /* best effort */
          }
        }
      });
  }

  function onPointerDown(event) {
    if (!enabled || !event || !event.isTrusted) return;
    lastPointerDownAt = Date.now();
    // Hover already armed most clicks; pointerdown also covers touch/pen and a
    // fast move straight onto the control.
    const control = controlFor(event.target);
    if (control) {
      armNow();
      // Activate immediately on the trusted click: do not rely on focusin,
      // which Chromium may defer while the window is inactive.
      requestActivation(control);
    }
    else if (releaseTimer && !controlFor(document.activeElement)) sendRelease();
  }

  function onPointerOut(event) {
    if (!enabled || !event || !event.isTrusted) return;
    if (!controlFor(event.target)) return;
    if (keyboardActive || activating) return;
    if (controlFor(event.relatedTarget)) return;
    // Leaving a text control without focusing it: drop the hover arm right away
    // so a following click on a button stays non-activating.
    if (controlFor(document.activeElement)) return;
    clearReleaseTimer();
    sendRelease();
  }

  function onFocusIn(event) {
    if (!enabled) return;
    const control = controlFor(event.target);
    if (!control) return;
    const recentPointer = Date.now() - lastPointerDownAt <= FOCUS_RECENT_POINTER_MS;
    // Programmatic autofocus (e.g. on window open) must never activate the window.
    if (!recentPointer && !armed) return;
    requestActivation(control);
  }

  function onFocusOut(event) {
    if (!enabled || !event) return;
    if (!controlFor(event.target)) return;
    clearReleaseTimer();
    releaseTimer = setTimeout(() => {
      releaseTimer = null;
      if (activating) return;
      if (controlFor(document.activeElement)) return;
      keyboardActive = false;
      sendRelease();
    }, 0);
  }

  function onSelectChange(event) {
    if (!enabled || !event || !event.isTrusted) return;
    const target = event.target;
    if (!target || typeof target.matches !== 'function' || !target.matches('select')) return;
    // A native select keeps DOM focus after choosing; release shortly after the
    // choice so the panel goes back to non-activating unless another field took
    // focus (e.g. a button-to-text flow right after the change).
    clearReleaseTimer();
    releaseTimer = setTimeout(() => {
      releaseTimer = null;
      if (activating) return;
      const active = document.activeElement;
      if (active && active !== target && controlFor(active)) return;
      keyboardActive = false;
      sendRelease();
    }, FOCUS_RELEASE_DELAY_MS);
  }

  function onWindowBlur() {
    clearReleaseTimer();
    armed = false;
    keyboardActive = false;
    activating = false;
  }

  document.addEventListener('pointerover', onPointerOver, true);
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('pointerout', onPointerOut, true);
  document.addEventListener('focusin', onFocusIn, true);
  document.addEventListener('focusout', onFocusOut, true);
  document.addEventListener('change', onSelectChange, true);
  window.addEventListener('blur', onWindowBlur);

  // Ask main whether this window is non-activating. `additionalArguments` is the
  // synchronous hint; this IPC lookup covers sandboxed preloads where argv is not
  // forwarded and keeps the shim off for activating editors.
  try {
    Promise.resolve(ipcRenderer.invoke('nyxih:window:focus-policy'))
      .then((policy) => {
        if (policy && policy.nonActivating) enabled = true;
      })
      .catch(() => {});
  } catch {
    /* older main process: no focus policy */
  }

  return {
    // Explicit hooks for smoke tests / renderer release points (hotkey capture,
    // select changes). The trusted-event listeners above do the real work.
    arm() {
      clearReleaseTimer();
      armed = true;
      ipcRenderer.send('nyxih:window:arm-input');
      return true;
    },
    activate() {
      keyboardActive = true;
      lastPointerDownAt = Date.now();
      return Promise.resolve(ipcRenderer.invoke('nyxih:window:activate-input')).catch(() => null);
    },
    release() {
      clearReleaseTimer();
      armed = false;
      keyboardActive = false;
      ipcRenderer.send('nyxih:window:release-input');
      return true;
    },
    isNonActivating: () => enabled
  };
}

const windowKeyboardFocus = initWindowKeyboardFocus();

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
  openRegexBuilder: () => ipcRenderer.invoke('nyxih:regex-builder:open'),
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
  armWindowInputFocus: () => windowKeyboardFocus.arm(),
  activateWindowInputFocus: () => windowKeyboardFocus.activate(),
  releaseWindowInputFocus: () => windowKeyboardFocus.release(),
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
