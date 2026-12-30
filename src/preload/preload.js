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

/**
 * Resolve the stored theme + matte role overrides to CSS variables and apply
 * them to every window. The main process resolves the theme into the state
 * snapshot (preloads are sandboxed and cannot require the shared module).
 */
function applyTheme(state) {
  const resolved = state?.theme;
  if (!resolved || !resolved.vars || !resolved.id) return;
  const paint = () => {
    const root = document.documentElement;
    if (root) {
      root.dataset.theme = resolved.id;
      root.dataset.mode = resolved.mode;
      root.style.colorScheme = resolved.mode;
      for (const [name, value] of Object.entries(resolved.vars)) root.style.setProperty(name, value);
    }
    if (!document.body) return;
    for (const name of [...document.body.classList]) {
      if (name.startsWith('theme-')) document.body.classList.remove(name);
    }
    document.body.classList.add(`theme-${resolved.id}`);
    document.body.classList.toggle('theme-light', resolved.mode === 'light');
    document.body.classList.toggle('theme-dark', resolved.mode === 'dark');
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
  tradeSearchMeta: (payload) => ipcRenderer.invoke('nyxih:trade-search:meta', payload || {}),
  tradeSearchLeagues: (payload) => ipcRenderer.invoke('nyxih:trade-search:leagues', payload || {}),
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
  openWarAtlas: () => ipcRenderer.invoke('nyxih:war-atlas:open'),
  closeWarAtlas: () => ipcRenderer.invoke('nyxih:war-atlas:close'),
  warAtlasLeagues: () => ipcRenderer.invoke('nyxih:war-atlas:leagues'),
  warAtlasView: (payload) => ipcRenderer.invoke('nyxih:war-atlas:view', payload || {}),
  warAtlasSnapshot: (payload) => ipcRenderer.invoke('nyxih:war-atlas:snapshot', payload || {}),
  warAtlasHistory: (payload) => ipcRenderer.invoke('nyxih:war-atlas:history', payload || {}),
  warAtlasEvents: (payload) => ipcRenderer.invoke('nyxih:war-atlas:events', payload || {}),
  onWarAtlasOpen: listen('nyxih:war-atlas:open'),
  openBuilds: () => ipcRenderer.invoke('nyxih:builds:open'),
  closeBuilds: () => ipcRenderer.invoke('nyxih:builds:close'),
  onBuildsOpen: listen('nyxih:builds:open'),
  atlasOpen: () => ipcRenderer.invoke('nyxih:atlas:open'),
  openAtlas: () => ipcRenderer.invoke('nyxih:atlas:open'),
  atlasClose: () => ipcRenderer.invoke('nyxih:atlas:close'),
  atlasViewerOpen: () => ipcRenderer.invoke('nyxih:atlas:viewer-open'),
  atlasViewerClose: () => ipcRenderer.invoke('nyxih:atlas:viewer-close'),
  atlasTree: (game) => ipcRenderer.invoke('nyxih:atlas:tree', game || ''),
  atlasMasters: (game) => ipcRenderer.invoke('nyxih:atlas:masters', game || ''),
  atlasLeagues: () => ipcRenderer.invoke('nyxih:atlas:leagues'),
  atlasState: () => ipcRenderer.invoke('nyxih:atlas:state'),
  atlasEnsurePlan: (game) => ipcRenderer.invoke('nyxih:atlas:ensure-plan', game || ''),
  atlasSavePlan: (plan) => ipcRenderer.invoke('nyxih:atlas:save-plan', plan || {}),
  atlasGuideNoteSave: (payload) => ipcRenderer.invoke('nyxih:atlas:guide-note:save', payload || {}),
  atlasDeletePlan: (id) => ipcRenderer.invoke('nyxih:atlas:delete-plan', id),
  atlasSetActive: (id) => ipcRenderer.invoke('nyxih:atlas:set-active', id),
  atlasShareCreate: (payload) => ipcRenderer.invoke('nyxih:atlas:share-create', payload || {}),
  atlasShareFetch: (link) => ipcRenderer.invoke('nyxih:atlas:share-fetch', String(link || '')),
  atlasShareUpdate: (payload) => ipcRenderer.invoke('nyxih:atlas:share-update', payload || {}),
  atlasPublicPlans: (query) => ipcRenderer.invoke('nyxih:atlas:public-plans', query || {}),
  atlasPublicPlanVote: (id, value) => ipcRenderer.invoke('nyxih:atlas:public-vote', String(id || ''), value),
  atlasPublicPlanPublish: (payload) => ipcRenderer.invoke('nyxih:atlas:public-publish', payload || {}),
  atlasPublicPlanUnpublish: (payload) => ipcRenderer.invoke('nyxih:atlas:public-unpublish', payload || {}),
  atlasPublicPlanReport: (payload) => ipcRenderer.invoke('nyxih:atlas:public-report', payload || {}),
  onAtlasChanged: listen('nyxih:atlas:changed'),
  pobDecode: (payload) => ipcRenderer.invoke('nyxih:pob:decode', payload || {}),
  pobTrade: (payload) => ipcRenderer.invoke('nyxih:pob:trade-item', payload || {}),
  pobIcons: (payload) => ipcRenderer.invoke('nyxih:pob:icons', payload || {}),
  pobGemInfo: (payload) => ipcRenderer.invoke('nyxih:pob:gem-info', payload || {}),
  pobPassiveTree: (payload) => ipcRenderer.invoke('nyxih:pob:passive-tree', payload || {}),
  pobTreeArt: (payload) => ipcRenderer.invoke('nyxih:pob:tree-art', payload || {}),
  pobSources: () => ipcRenderer.invoke('nyxih:pob:sources'),
  pobRead: (payload) => ipcRenderer.invoke('nyxih:pob:read', payload || {}),
  pobLocate: () => ipcRenderer.invoke('nyxih:pob:locate'),
  pobAutoDetect: () => ipcRenderer.invoke('nyxih:pob:auto'),
  openServices: (payload) => ipcRenderer.invoke('nyxih:services:open', payload || {}),
  openGggAccount: () => ipcRenderer.invoke('nyxih:ggg:open-account'),
  closeServices: () => ipcRenderer.invoke('nyxih:services:close'),
  servicesMeta: () => ipcRenderer.invoke('nyxih:services:meta'),
  servicesStatus: () => ipcRenderer.invoke('nyxih:services:status'),
  servicesLink: (payload) => ipcRenderer.invoke('nyxih:services:link', payload || {}),
  servicesUpdateProfile: (payload) => ipcRenderer.invoke('nyxih:services:update-profile', payload || {}),
  servicesUnlink: (payload) => ipcRenderer.invoke('nyxih:services:unlink', payload || {}),
  servicesSetPresence: (payload) => ipcRenderer.invoke('nyxih:services:set-presence', payload || {}),
  servicesRefreshProfile: () => ipcRenderer.invoke('nyxih:services:refresh-profile'),
  servicesSelectCharacter: (payload) => ipcRenderer.invoke('nyxih:services:select-character', payload || {}),
  servicesCharacters: (payload) => ipcRenderer.invoke('nyxih:services:characters', payload || {}),
  chooseClientLogPath: () => ipcRenderer.invoke('nyxih:choose-client-log'),
  servicesBoard: (query) => ipcRenderer.invoke('nyxih:services:board', query || {}),
  servicesMyListings: () => ipcRenderer.invoke('nyxih:services:my-listings'),
  servicesCreateListing: (payload) => ipcRenderer.invoke('nyxih:services:create-listing', payload || {}),
  servicesUpdateListing: (id, payload) =>
    ipcRenderer.invoke('nyxih:services:update-listing', String(id || ''), payload || {}),
  servicesDeleteListing: (id) => ipcRenderer.invoke('nyxih:services:delete-listing', String(id || '')),
  servicesBumpListing: (id) => ipcRenderer.invoke('nyxih:services:bump-listing', String(id || '')),
  servicesRepostListing: (id) => ipcRenderer.invoke('nyxih:services:repost-listing', String(id || '')),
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
  servicesAckWarning: (id) => ipcRenderer.invoke('nyxih:services:ack-warning', String(id || '')),
  servicesCopy: (text) => ipcRenderer.invoke('nyxih:services:copy', String(text || '')),
  servicesIncomingState: () => ipcRenderer.invoke('nyxih:services:incoming-state'),
  servicesIncomingSync: (state) => ipcRenderer.invoke('nyxih:services:incoming-sync', state || {}),
  onServicesOpen: listen('nyxih:services:open'),
  onCompanionView: listen('nyxih:companion:view'),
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
  onAuthChanged: listen('nyxih:auth-changed'),
  onTradeSearchLive: listen('nyxih:trade-search:live'),
  onTradeSearchLiveSettings: listen('nyxih:trade-search:live-settings'),
  onLivePopupState: listen('nyxih:live-popup:state'),
  tradeSearchRun: (payload) => ipcRenderer.invoke('nyxih:trade-search:run', payload || {}),
  tradeSearchRunImported: (payload) => ipcRenderer.invoke('nyxih:trade-search:run-imported', payload || {}),
  tradeSearchMore: (payload) => ipcRenderer.invoke('nyxih:trade-search:more', payload || {}),
  tradeSearchSaved: () => ipcRenderer.invoke('nyxih:trade-search:saved'),
  tradeSearchSave: (payload) => ipcRenderer.invoke('nyxih:trade-search:save', payload || {}),
  tradeSearchDelete: (id) => ipcRenderer.invoke('nyxih:trade-search:delete', id),
  tradeSearchUpdate: (payload) => ipcRenderer.invoke('nyxih:trade-search:update', payload || {}),
  tradeSearchArrange: (payload) => ipcRenderer.invoke('nyxih:trade-search:arrange', payload || {}),
  tradeSearchImportShared: (payload) => ipcRenderer.invoke('nyxih:trade-search:import-shared', payload || {}),
  tradeSearchShareCreate: (payload) => ipcRenderer.invoke('nyxih:trade-search:share-create', payload || {}),
  tradeSearchShareFetch: (link) => ipcRenderer.invoke('nyxih:trade-search:share-fetch', String(link || '')),
  tradeSearchShareUpdate: (payload) => ipcRenderer.invoke('nyxih:trade-search:share-update', payload || {}),
  tradeSearchNoteOpen: (id) => ipcRenderer.invoke('nyxih:trade-search:note-open', id),
  tradeSearchContainerNoteOpen: (payload) => ipcRenderer.invoke('nyxih:trade-search:container-note-open', payload || {}),
  tradeSearchNoteSave: (payload) => ipcRenderer.invoke('nyxih:trade-search:note-save', payload || {}),
  tradeSearchSetCategory: (payload) => ipcRenderer.invoke('nyxih:trade-search:category', payload),
  tradeSearchSuggest: (term, game) =>
    ipcRenderer.invoke('nyxih:trade-search:suggest', String(term || ''), game || ''),
  tradeSearchIcons: () => ipcRenderer.invoke('nyxih:trade-search:icons'),
  tradeSearchClose: () => ipcRenderer.invoke('nyxih:trade-search:close'),
  onTradeSearchOpen: listen('nyxih:trade-search:open'),
  rapidBuyOpen: (payload) => ipcRenderer.invoke('nyxih:rapid-buy:open', payload || {}),
  rapidBuyState: () => ipcRenderer.invoke('nyxih:rapid-buy:state'),
  rapidBuyRefresh: () => ipcRenderer.invoke('nyxih:rapid-buy:refresh'),
  rapidBuyClose: () => ipcRenderer.invoke('nyxih:rapid-buy:close'),
  rapidBuyHome: () => ipcRenderer.invoke('nyxih:rapid-buy:home'),
  rapidBuyOpenTrade: () => ipcRenderer.invoke('nyxih:rapid-buy:open-trade'),
  rapidBuyFocusGame: () => ipcRenderer.invoke('nyxih:rapid-buy:focus-game'),
  rapidBuyHighlight: (payload) => ipcRenderer.invoke('nyxih:rapid-buy:highlight', payload || {}),
  onRapidBuyShow: listen('nyxih:rapid-buy:show'),
  onTradeSearchNoteSaved: listen('nyxih:trade-search:note-saved'),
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
