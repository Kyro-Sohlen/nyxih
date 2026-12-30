'use strict';

/**
 * IPC surface. Every channel is explicit, validated, and narrow — the renderer
 * never gets a general-purpose bridge to the filesystem or the network.
 */

const { app, BrowserWindow, clipboard, dialog, ipcMain, screen, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { inspect } = require('./log/tail');
const campaigns = require('./data/campaigns');
const {
  priceCheck,
  priceCheckWithRarities,
  normalizeRaritySelection,
  getLeagues,
  resolveLeague,
  listingSearchUrl,
  listingSearchQuery
} = require('./trade/client');
const { getItemIntelligence } = require('./trade/intelligence');
const {
  decodePobInput,
  gemItemText,
  preparePobItemText
} = require('./pob');
const { resolveBuildIcons } = require('./build-icons');
const { gemInfo, passiveTree, treeArt } = require('./pob-data');
const {
  scanPobLibrary,
  readPobLibraryBuild,
  rememberManualExe,
  rememberManualBuildPath
} = require('./pob-library');
const { fetchItemInfo } = require('./trade/item-info');
const { cooldownFor, lastRateFor, tradeBudget } = require('./trade/http');
const library = require('./library');
const { getEngine: getMatrixEngine } = require('./data/matrix/engine');

function describePolicy(policy) {
  const rate = lastRateFor(policy);
  return {
    cooldown: cooldownFor(policy),
    scopes: rate ? rate.rules : [],
    limits: rate ? rate.limits : {},
    states: rate ? rate.states : {}
  };
}

/**
 * Electron 45 returns a Promise from clipboard.readText(). Older versions return
 * the string directly. Handle both so the app works either way.
 */
async function readClipboardText() {
  const value = clipboard.readText();
  return typeof value === 'string' ? value : await value;
}

/** The saved league for this game, never the other game's league. */
function savedLeague(settings) {
  const game = settings.gameProfile === 'poe2' ? 'poe2' : 'poe1';
  const perGame = settings.trade?.leagues?.[game];
  if (typeof perGame === 'string' && perGame) return perGame;
  return settings.trade?.game === game && typeof settings.trade?.league === 'string'
    ? settings.trade.league
    : '';
}

function rememberLeague(ctx, settings, league) {
  const game = settings.gameProfile === 'poe2' ? 'poe2' : 'poe1';
  if (!league) return;
  if (
    settings.trade?.league === league &&
    settings.trade?.game === game &&
    settings.trade?.leagues?.[game] === league
  ) {
    return;
  }
  ctx.settings.update({
    trade: {
      league,
      game,
      leagues: { ...(settings.trade?.leagues || {}), [game]: league }
    }
  });
}

const SETTING_KEYS = new Set(['gameProfile', 'gameProfileAuto', 'clientLogPath', 'libraryPath', 'hotkeys', 'customHotkeys', 'companion', 'ui', 'window', 'icon', 'progress', 'trade', 'tasks']);

function registerIpc(ctx) {
  const { getWindow, getState, setClickThrough, onSettingsChanged, onRendererError } = ctx;
  const priceDebug = (stage, extra = {}) => {
    try {
      const file = path.join(app.getPath('userData'), 'price-debug.log');
      fs.appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), stage, ...extra })}\n`, 'utf8');
      const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
      if (lines.length > 120) fs.writeFileSync(file, `${lines.slice(-120).join('\n')}\n`, 'utf8');
    } catch {
      /* diagnostics only */
    }
  };
  // A newer price check supersedes any older one still walking its unique
  // fallback ladder. The old request stops at its next progress point instead
  // of spending the user's GGG search budget on a result nobody will see.
  let priceCheckGeneration = 0;
  const initialSettings = ctx.settings.get();
  library.configure(initialSettings.libraryPath, {
    migrateLegacy: !initialSettings.libraryPath
  });

  const broadcastLibrary = (kind) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send('nyxih:library:changed', { kind });
    }
  };

  // Services handlers resolve to plain objects and never throw across IPC.
  const callServices = async (fn, ...args) => {
    try {
      if (typeof fn !== 'function') {
        const message = 'Services is not ready. Try again in a moment.';
        return { ok: false, error: { code: 'unavailable', message }, message };
      }
      return await fn(...args);
    } catch (error) {
      const message = error && error.message ? error.message : 'Services request failed.';
      return { ok: false, error: { code: 'error', message }, message };
    }
  };

  function watchLibraries() {
    library.stopWatching();
    for (const kind of ['notes', 'regex']) {
      library.watch(kind, (changed) => broadcastLibrary(changed));
    }
  }

  ipcMain.handle('nyxih:get-state', () => getState());
  ipcMain.handle('nyxih:set-click-through', (_event, value) => setClickThrough(Boolean(value)));

  ipcMain.handle('nyxih:settings:update', (_event, patch) => {
    if (!patch || typeof patch !== 'object') return getState();
    const known = {};
    for (const key of Object.keys(patch)) {
      if (SETTING_KEYS.has(key)) known[key] = patch[key];
    }
    const previousLibraryPath = ctx.settings.get().libraryPath;
    ctx.settings.update(known);
    if ('libraryPath' in known && ctx.settings.get().libraryPath !== previousLibraryPath) {
      library.configure(ctx.settings.get().libraryPath, {
        migrateLegacy: !ctx.settings.get().libraryPath
      });
      watchLibraries();
      broadcastLibrary('notes');
      broadcastLibrary('regex');
    }
    onSettingsChanged?.(known);
    // Theme/UI changes must reach every existing window immediately.
    ctx.broadcast?.();
    return getState();
  });

  ipcMain.handle('nyxih:log:inspect', () => {
    const settings = ctx.settings.get();
    return inspect(settings.clientLogPath, settings.gameProfile);
  });

  ipcMain.handle('nyxih:campaign:get', (_event, game) => {
    const target = game === 'poe1' || game === 'poe2' ? game : ctx.settings.get().gameProfile;
    return campaigns.load(target);
  });

  // Live campaign tracking (Client.txt watcher + per-character progress).
  const campaign = () => (ctx.campaign ? ctx.campaign() : null);
  ipcMain.handle('nyxih:campaign:state', () => campaign()?.state() || { ok: false, reason: 'not-started' });
  ipcMain.handle('nyxih:campaign:character', (_event, id) => campaign()?.setCharacter(id) || { ok: false });
  ipcMain.handle('nyxih:campaign:create', (_event, name) => campaign()?.createCharacter(name) || { ok: false });
  ipcMain.handle('nyxih:campaign:delete', (_event, id) => campaign()?.deleteCharacter(id) || { ok: false });
  ipcMain.handle('nyxih:campaign:toggle', (_event, payload) => campaign()?.toggle(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:campaign:complete-before', () => campaign()?.completeBefore() || { ok: false });
  ipcMain.handle('nyxih:campaign:dismiss-reminder', (_event, zone) => {
    const state = campaign()?.dismissReminder(String(zone || '')) || { ok: false };
    if (state && typeof state === 'object' && state.endgameSeen) state.reviewUnlocked = true;
    ctx.afterCampaignReminder?.();
    return state;
  });
  ipcMain.handle('nyxih:campaign:refresh', () => campaign()?.refresh() || { ok: false });

  // Pinned mini task panel.
  ipcMain.handle('nyxih:tasks:pin', (_event, value) => ctx.tasksPin?.(Boolean(value)) || { ok: false });
  ipcMain.handle('nyxih:tasks:unpin', () => ctx.tasksUnpin?.() || { ok: false });
  ipcMain.handle('nyxih:tasks:refresh', () => ctx.tasksRefresh?.() || { ok: false });
  ipcMain.handle('nyxih:tasks:expand', () => ctx.tasksExpand?.() || { ok: false });
  ipcMain.on('nyxih:tasks:fit', (_event, height) => ctx.fitTasks?.(height));
  ipcMain.handle('nyxih:compare:close', () => {
    ctx.closeCompare?.();
    return true;
  });

  ipcMain.handle('nyxih:clipboard:read', async () => {
    const text = await readClipboardText();
    return { ok: true, text, length: text.length };
  });

  ipcMain.handle('nyxih:pob:decode', async (_event, payload = {}) => {
    const input = typeof payload.input === 'string' ? payload.input.slice(0, 12_000_000) : '';
    return decodePobInput(input);
  });

  ipcMain.handle('nyxih:pob:trade-item', async (_event, payload = {}) => {
    const kind = payload.kind === 'gem' ? 'gem' : 'item';
    const game = payload.game === 'poe1' ? 'poe1' : 'poe2';
    const settings = ctx.settings.get();
    const savedForGame =
      settings.trade?.leagues?.[game] ||
      (settings.trade?.game === game ? settings.trade?.league : '') ||
      null;
    let itemText;
    let gem = null;
    if (kind === 'gem') {
      gem = payload.gem && typeof payload.gem === 'object' ? payload.gem : {};
      itemText = gemItemText(gem);
      if (!itemText) return { ok: false, message: 'That gem has no name to search.' };
    } else {
      const prepared = preparePobItemText(payload.itemText, game);
      if (!prepared.ok) return prepared;
      itemText = prepared.text;
    }
    try {
      const league = await resolveLeague(savedForGame, game);
      const result = await priceCheck({
        itemText,
        game,
        league,
        cacheDir: path.join(app.getPath('userData'), 'cache'),
        listingLimit: 20,
        ...(kind === 'gem'
          ? {
              corruptedOnly: Boolean(gem.corrupted),
              nonCorruptedOnly: !gem.corrupted
            }
          : { allStats: true })
      });
      if (!result || result.ok === false || !result.queryBody) {
        return {
          ok: false,
          message: result?.message || 'The Trade query for this item could not be prepared.'
        };
      }
      if (typeof ctx.tradeSearchOpenImported !== 'function') {
        return { ok: false, message: 'Trade Search is not available in this session.' };
      }
      const label =
        typeof payload.label === 'string' && payload.label.trim()
          ? payload.label.trim().slice(0, 120)
          : kind === 'gem'
            ? `PoB gem: ${String(gem.name || '').slice(0, 100)}`
            : 'PoB item';
      const statLabels = {};
      for (const filter of Array.isArray(result.filters) ? result.filters : []) {
        if (filter?.id && typeof filter.text === 'string') {
          statLabels[filter.id] = filter.text.slice(0, 160);
        }
      }
      await ctx.tradeSearchOpenImported({
        queryBody: result.queryBody,
        league: result.league || league,
        game,
        label,
        statLabels
      });
      return { ok: true, game, league: result.league || league };
    } catch (error) {
      return { ok: false, message: error?.message || 'Trade Search could not be opened.' };
    }
  });

  ipcMain.handle('nyxih:pob:icons', async (_event, payload = {}) => {
    const game = payload.game === 'poe1' ? 'poe1' : 'poe2';
    const settings = ctx.settings.get();
    const savedForGame =
      settings.trade?.leagues?.[game] ||
      (settings.trade?.game === game ? settings.trade?.league : '') ||
      '';
    const items = (Array.isArray(payload.items) ? payload.items : []).slice(0, 80).map((item) => ({
      rarity: typeof item?.rarity === 'string' ? item.rarity.slice(0, 16) : 'normal',
      name: typeof item?.name === 'string' ? item.name.slice(0, 160) : '',
      baseType: typeof item?.baseType === 'string' ? item.baseType.slice(0, 160) : ''
    }));
    try {
      return await resolveBuildIcons(items, {
        game,
        league: savedForGame || 'Standard',
        cacheDir: path.join(app.getPath('userData'), 'cache')
      });
    } catch {
      return { ok: true, icons: new Array(items.length).fill(null) };
    }
  });

  ipcMain.handle('nyxih:pob:gem-info', (_event, payload = {}) => gemInfo(payload.game));
  ipcMain.handle('nyxih:pob:passive-tree', (_event, payload = {}) => passiveTree(payload.game, payload.version));
  ipcMain.handle('nyxih:pob:tree-art', (_event, payload = {}) => treeArt(payload.game));

  const scanPobFolders = ({ includeManual = true } = {}) => {
    const documentsOverride = process.env.NYXIH_POB_DOCUMENTS_DIR || '';
    const isolated = Boolean(documentsOverride);
    return scanPobLibrary({
      documentsDir: documentsOverride || app.getPath('documents'),
      localAppDataDir: isolated ? '' : process.env.LOCALAPPDATA || '',
      appDataDir: isolated ? '' : app.getPath('appData'),
      userDataDir: app.getPath('userData'),
      programDirs: isolated
        ? []
        : [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean),
      includeManual,
      detectRunning: !isolated
    });
  };

  ipcMain.handle('nyxih:pob:sources', async () => {
    try {
      return await scanPobFolders();
    } catch (error) {
      return { ok: false, message: error?.message || 'Path of Building folders could not be scanned.' };
    }
  });

  ipcMain.handle('nyxih:pob:auto', async () => {
    try {
      return await scanPobFolders({ includeManual: false });
    } catch (error) {
      return { ok: false, message: error?.message || 'Path of Building folders could not be scanned.' };
    }
  });

  ipcMain.handle('nyxih:pob:read', async (_event, payload = {}) => {
    const id = typeof payload.id === 'string' ? payload.id : '';
    if (!id) return { ok: false, message: 'No saved build was selected.' };
    return readPobLibraryBuild(id);
  });

  ipcMain.handle('nyxih:pob:locate', async (event) => {
    try {
      const owner = BrowserWindow.fromWebContents(event.sender) || undefined;
      const picked = await dialog.showOpenDialog(owner, {
        title: 'Choose Path of Building Builds folder',
        properties: ['openDirectory']
      });
      const pickedFolder = picked && !picked.canceled ? picked.filePaths?.[0] : '';
      if (!pickedFolder) return { ok: false, canceled: true };
      let folder = pickedFolder;
      try {
        const nested = path.join(pickedFolder, 'Builds');
        if (fs.statSync(nested).isDirectory()) folder = nested;
      } catch {
        /* the user may have selected the Builds folder directly */
      }
      rememberManualBuildPath(app.getPath('userData'), folder);
      return await scanPobFolders();
    } catch (error) {
      return { ok: false, message: error?.message || 'Path of Building could not be located.' };
    }
  });

  ipcMain.handle('nyxih:open-external', (_event, url) => {
    if (typeof url !== 'string' || !/^https:\/\/[^\s]+$/i.test(url)) return { ok: false, reason: 'blocked' };
    ctx.beginExternalFocus?.();
    ctx.passiveOverlay?.();
    Promise.resolve(shell.openExternal(url)).finally(() => {
      setTimeout(() => ctx.endExternalFocus?.(), 3000);
    });
    return { ok: true };
  });

  ipcMain.handle('nyxih:window:hide', () => {
    // Route through the companion's own hide path so the lens comes back.
    if (ctx.hideCompanion) {
      ctx.hideCompanion();
      return true;
    }
    const win = getWindow();
    if (win && !win.isDestroyed()) win.hide();
    return true;
  });

  ipcMain.handle('nyxih:app:quit', () => {
    ctx.quitApp?.();
    return true;
  });

  ipcMain.handle('nyxih:mini:get', () => ctx.miniState?.() || null);
  ipcMain.handle('nyxih:mini:command', (_event, payload) => ctx.miniCommand?.(payload) || null);
  ipcMain.handle('nyxih:mini:open', () => {
    ctx.openMini?.();
    return true;
  });

  ipcMain.handle('nyxih:window:control', (_event, action) => {
    ctx.windowControl?.(String(action || ''));
    return true;
  });
  ipcMain.handle('nyxih:trade-search:meta', () => ctx.tradeSearchMeta?.() || null);
  ipcMain.handle('nyxih:trade-search:leagues', () => ctx.tradeSearchLeagues?.() || []);
  ipcMain.handle('nyxih:trade-search:travel', (_event, payload) => ctx.tradeSearchTravel?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:login', (_event, payload) => {
    ctx.tradeSearchLogin?.(payload || {});
    return true;
  });
  ipcMain.handle('nyxih:trade-search:login-status', (_event, payload) => ctx.tradeSearchLoginStatus?.(payload || {}) || { loggedIn: false, account: '' });
  ipcMain.handle('nyxih:trade-search:logout', (_event, payload) => ctx.tradeSearchLogout?.(payload || {}) || { loggedIn: false });
  ipcMain.handle('nyxih:trade-search:live-start', (_event, payload) => ctx.tradeSearchLiveStart?.(payload || {}) || { ok: false, reason: 'unavailable' });
  ipcMain.handle('nyxih:trade-search:live-stop', (_event, payload) => ctx.tradeSearchLiveStop?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:live-status', () => ctx.tradeSearchLiveStatus?.() || []);
  ipcMain.handle('nyxih:trade-search:live-settings', () => ctx.tradeSearchLiveSettings?.() || { sound: true, popup: true });
  ipcMain.handle('nyxih:trade-search:live-setting', (_event, payload) => ctx.tradeSearchLiveSetSetting?.(payload || {}) || { sound: true, popup: true });
  ipcMain.handle('nyxih:live-popup:state', () => ctx.livePopupState?.() || { watch: null, recent: [], settings: { sound: true, popup: true } });
  ipcMain.handle('nyxih:live-popup:set-sound', (_event, value) => ctx.livePopupSetSetting?.('sound', Boolean(value)) || { sound: true, popup: true });
  ipcMain.handle('nyxih:live-popup:set-popup', (_event, value) => ctx.livePopupSetSetting?.('popup', Boolean(value)) || { sound: true, popup: true });
  ipcMain.handle('nyxih:live-popup:set-expanded', (_event, value) => ctx.livePopupSetExpanded?.(Boolean(value)) || { expanded: false });
  ipcMain.handle('nyxih:live-popup:open-trade', () => ctx.livePopupOpenTrade?.() || { ok: false });
  ipcMain.handle('nyxih:live-popup:open-listing', (_event, payload) => ctx.livePopupOpenListing?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:live-popup:stop', () => ctx.livePopupStop?.() || { ok: false });
  ipcMain.handle('nyxih:live-popup:hide', () => ctx.livePopupHide?.() || { ok: false });
  ipcMain.on('nyxih:live-popup:drag', (_event, payload) => ctx.livePopupDrag?.(payload || {}));
  ipcMain.handle('nyxih:market:data', (_event, payload) => ctx.marketData?.(payload) || null);
  ipcMain.handle('nyxih:market:open', () => { ctx.openMarket?.(); return true; });
  ipcMain.handle('nyxih:market:favorites-open', () => { ctx.openMarketFavorites?.(); return true; });
  ipcMain.handle('nyxih:market:close', () => { ctx.closeMarket?.(); return true; });
  ipcMain.handle('nyxih:market:favorites-close', () => { ctx.closeMarketFavorites?.(); return true; });
  ipcMain.handle('nyxih:war-atlas:open', () => { ctx.openWarAtlas?.(); return true; });
  ipcMain.handle('nyxih:war-atlas:close', () => { ctx.closeWarAtlas?.(); return true; });
  ipcMain.handle('nyxih:builds:open', () => { ctx.openBuilds?.(); return true; });
  ipcMain.handle('nyxih:builds:close', () => { ctx.closeBuilds?.(); return true; });
  ipcMain.handle('nyxih:atlas:open', () => { void ctx.openAtlas?.(); return true; });
  ipcMain.handle('nyxih:atlas:close', () => { ctx.closeAtlas?.(); return true; });
  ipcMain.handle('nyxih:atlas:viewer-open', () => { void ctx.atlasViewerOpen?.(); return true; });
  ipcMain.handle('nyxih:atlas:viewer-close', () => { ctx.closeAtlasViewer?.(); return true; });
  ipcMain.handle('nyxih:atlas:tree', (_event, game) => ctx.atlasTree?.(game) || null);
  ipcMain.handle('nyxih:atlas:masters', (_event, game) => ctx.atlasMasters?.(game) || null);
  ipcMain.handle('nyxih:atlas:leagues', () => ctx.atlasLeagues?.() || { ok: false });
  ipcMain.handle('nyxih:atlas:state', () => ctx.atlasState?.() || { ok: false });
  ipcMain.handle('nyxih:atlas:ensure-plan', (_event, game) => ctx.atlasEnsurePlan?.(game) || { ok: false });
  ipcMain.handle('nyxih:atlas:save-plan', (_event, payload) => ctx.atlasSavePlan?.(payload) || { ok: false });
  ipcMain.handle('nyxih:atlas:guide-note:save', (_event, payload) => ctx.atlasGuideNoteSave?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:atlas:delete-plan', (_event, id) => ctx.atlasDeletePlan?.(id) || { ok: false });
  ipcMain.handle('nyxih:atlas:set-active', (_event, id) => ctx.atlasSetActive?.(id) || { ok: false });
  ipcMain.handle('nyxih:atlas:share-create', (_event, payload) => ctx.atlasShareCreate?.(payload) || { ok: false });
  ipcMain.handle('nyxih:atlas:share-fetch', (_event, link) => ctx.atlasShareFetch?.(String(link || '')) || { ok: false });
  ipcMain.handle('nyxih:atlas:share-update', (_event, payload) => ctx.atlasShareUpdate?.(payload) || { ok: false });
  ipcMain.handle('nyxih:atlas:public-plans', (_event, query) => ctx.atlasPublicPlans?.(query || {}) || { ok: false });
  ipcMain.handle('nyxih:atlas:public-vote', (_event, id, value) => ctx.atlasPublicPlanVote?.(id, value) || { ok: false });
  ipcMain.handle('nyxih:atlas:public-publish', (_event, payload) => ctx.atlasPublicPlanPublish?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:atlas:public-unpublish', (_event, payload) => ctx.atlasPublicPlanUnpublish?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:atlas:public-report', (_event, payload) => ctx.atlasPublicPlanReport?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:war-atlas:leagues', () => callServices(ctx.warAtlasLeagues));
  ipcMain.handle('nyxih:war-atlas:view', (_event, payload) =>
    callServices(ctx.warAtlasView, payload && typeof payload === 'object' ? payload : {})
  );
  ipcMain.handle('nyxih:war-atlas:snapshot', (_event, payload) =>
    callServices(ctx.warAtlasSnapshot, payload && typeof payload === 'object' ? payload : {})
  );
  ipcMain.handle('nyxih:war-atlas:history', (_event, payload) =>
    callServices(ctx.warAtlasHistory, payload && typeof payload === 'object' ? payload : {})
  );
  ipcMain.handle('nyxih:war-atlas:events', (_event, payload) =>
    callServices(ctx.warAtlasEvents, payload && typeof payload === 'object' ? payload : {})
  );
  ipcMain.handle('nyxih:services:open', (_event, payload) => { ctx.openServices?.(payload || {}); return true; });
  ipcMain.handle('nyxih:ggg:open-account', () => { ctx.openGggAccount?.(); return true; });
  ipcMain.handle('nyxih:services:close', () => { ctx.closeServices?.(); return true; });
  ipcMain.handle('nyxih:services:meta', () => ctx.servicesMeta?.() || null);
  ipcMain.handle('nyxih:services:copy', (_event, text) => {
    clipboard.writeText(String(text || '').slice(0, 2000));
    return true;
  });
  ipcMain.handle('nyxih:services:status', () => callServices(ctx.servicesStatus));
  ipcMain.handle('nyxih:services:link', (_event, payload) => callServices(ctx.servicesLink, payload || {}));
  ipcMain.handle('nyxih:services:update-profile', (_event, payload) =>
    callServices(ctx.servicesUpdateProfile, payload || {})
  );
  ipcMain.handle('nyxih:services:unlink', (_event, payload) =>
    callServices(ctx.servicesUnlink, payload || {})
  );
  ipcMain.handle('nyxih:services:set-presence', (_event, payload) =>
    callServices(ctx.servicesSetPresence, payload || {})
  );
  ipcMain.handle('nyxih:services:refresh-profile', () => callServices(ctx.servicesRefreshProfile));
  ipcMain.handle('nyxih:services:select-character', (_event, payload) =>
    callServices(ctx.servicesSelectCharacter, payload || {})
  );
  ipcMain.handle('nyxih:services:characters', (_event, payload) =>
    callServices(ctx.servicesCharacters, payload || {})
  );
  ipcMain.handle('nyxih:choose-client-log', () => callServices(ctx.chooseClientLogPath));
  ipcMain.handle('nyxih:services:board', (_event, query) => callServices(ctx.servicesBoard, query || {}));
  ipcMain.handle('nyxih:services:my-listings', () => callServices(ctx.servicesMyListings));
  ipcMain.handle('nyxih:services:create-listing', (_event, payload) =>
    callServices(ctx.servicesCreateListing, payload || {})
  );
  ipcMain.handle('nyxih:services:update-listing', (_event, id, payload) =>
    callServices(ctx.servicesUpdateListing, String(id || ''), payload || {})
  );
  ipcMain.handle('nyxih:services:delete-listing', (_event, id) =>
    callServices(ctx.servicesDeleteListing, String(id || ''))
  );
  ipcMain.handle('nyxih:services:bump-listing', (_event, id) =>
    callServices(ctx.servicesBumpListing, String(id || ''))
  );
  ipcMain.handle('nyxih:services:repost-listing', (_event, id) =>
    callServices(ctx.servicesRepostListing, String(id || ''))
  );
  ipcMain.handle('nyxih:services:pause-listing', (_event, id, paused) =>
    callServices(ctx.servicesPauseListing, String(id || ''), paused !== false)
  );
  ipcMain.handle('nyxih:services:set-listing-spots', (_event, id, spots) =>
    callServices(ctx.servicesSetListingSpots, String(id || ''), spots)
  );
  ipcMain.handle('nyxih:services:requests', () => callServices(ctx.servicesRequests));
  ipcMain.handle('nyxih:services:prepare-request', (_event, listingId) =>
    callServices(ctx.servicesPrepareRequest, String(listingId || ''))
  );
  ipcMain.handle('nyxih:services:send-request', (_event, id) =>
    callServices(ctx.servicesSendRequest, String(id || ''))
  );
  ipcMain.handle('nyxih:services:request-action', (_event, payload) =>
    callServices(ctx.servicesRequestAction, payload || {})
  );
  ipcMain.handle('nyxih:services:reviews', (_event, sellerId) =>
    callServices(ctx.servicesReviews, String(sellerId || ''))
  );
  ipcMain.handle('nyxih:services:report', (_event, payload) =>
    callServices(ctx.servicesReport, payload || {})
  );
  ipcMain.handle('nyxih:services:ack-warning', (_event, id) =>
    callServices(ctx.servicesAckWarning, String(id || ''))
  );
  ipcMain.handle('nyxih:services:incoming-state', () => ctx.servicesIncomingState?.() || null);
  ipcMain.handle('nyxih:services:incoming-sync', (_event, state) => {
    ctx.servicesIncomingSync?.(state || {});
    return true;
  });
  ipcMain.handle('nyxih:incoming-request:open', (_event, payload) =>
    callServices(ctx.openIncomingRequest, payload || {})
  );
  ipcMain.handle('nyxih:incoming-request:action', (_event, payload) =>
    callServices(ctx.incomingRequestAction, payload || {})
  );
  ipcMain.handle('nyxih:incoming-request:state', () => ctx.incomingRequestState?.() || null);
  ipcMain.handle('nyxih:regex-builder:open', (_event, payload) => {
    ctx.openRegexBuilder?.(payload || null);
    return true;
  });
  ipcMain.handle('nyxih:regex-builder:initial', () => ctx.regexBuilderInitial?.() || null);
  ipcMain.handle('nyxih:regex-builder:close', () => { ctx.closeRegexBuilder?.(); return true; });
  ipcMain.handle('nyxih:trader:open', () => {
    ctx.openTrader?.();
    return true;
  });
  ipcMain.handle('nyxih:trade-search:run', (_event, payload) => ctx.tradeSearchRun?.(payload) || null);
  ipcMain.handle('nyxih:trade-search:run-imported', (_event, payload) => ctx.tradeSearchRunImported?.(payload || {}) || null);
  ipcMain.handle('nyxih:trade-search:more', (_event, payload) => ctx.tradeSearchMore?.(payload) || null);
  ipcMain.handle('nyxih:trade-search:saved', () => ctx.tradeSearchSaved?.() || []);
  ipcMain.handle('nyxih:trade-search:save', (_event, payload) => ctx.tradeSearchSave?.(payload) || { ok: false });
  ipcMain.handle('nyxih:trade-search:delete', (_event, id) => ctx.tradeSearchDelete?.(id) || false);
  ipcMain.handle('nyxih:trade-search:update', (_event, payload) => ctx.tradeSearchUpdate?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:arrange', (_event, payload) => ctx.tradeSearchArrange?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:import-shared', (_event, payload) => ctx.tradeSearchImportShared?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:share-create', (_event, payload) => ctx.tradeSearchShareCreate?.(payload) || { ok: false });
  ipcMain.handle('nyxih:trade-search:share-fetch', (_event, link) => ctx.tradeSearchShareFetch?.(String(link || '')) || { ok: false });
  ipcMain.handle('nyxih:trade-search:share-update', (_event, payload) => ctx.tradeSearchShareUpdate?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:note-open', (_event, id) => ctx.tradeSearchNoteOpen?.(id) || { ok: false });
  ipcMain.handle('nyxih:trade-search:container-note-open', (_event, payload) => ctx.tradeSearchContainerNoteOpen?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:note-save', (_event, payload) => ctx.tradeSearchNoteSave?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:trade-search:category', (_event, payload) => ctx.tradeSearchSetCategory?.(payload) || { ok: false });
  ipcMain.handle('nyxih:trade-search:suggest', (_event, term, game) =>
    ctx.tradeSearchSuggest?.(String(term || ''), game) || []
  );
  ipcMain.handle('nyxih:trade-search:icons', () => ctx.tradeSearchIcons?.() || []);
  ipcMain.handle('nyxih:trade-search:close', () => {
    ctx.tradeSearchClose?.();
    return true;
  });
  ipcMain.handle('nyxih:rapid-buy:open', (_event, payload) => ctx.rapidBuyOpen?.(payload || {}) || { ok: false });
  ipcMain.handle('nyxih:rapid-buy:state', () => ctx.rapidBuyState?.() || null);
  ipcMain.handle('nyxih:rapid-buy:refresh', () => ctx.rapidBuyRefresh?.() || { ok: false });
  ipcMain.handle('nyxih:rapid-buy:close', () => ctx.rapidBuyClose?.() || { ok: false });
  ipcMain.handle('nyxih:rapid-buy:open-trade', () => ctx.rapidBuyOpenTrade?.() || { ok: false });
  ipcMain.handle('nyxih:rapid-buy:focus-game', () => ctx.rapidBuyFocusGame?.() || { ok: false });
  ipcMain.handle('nyxih:rapid-buy:highlight', (_event, payload) =>
    ctx.rapidBuyHighlight?.(payload || {}) || { ok: false }
  );

  ipcMain.handle('nyxih:companion:toggle', () => {
    ctx.toggleCompanion?.();
    return true;
  });

  ipcMain.handle('nyxih:price:close', () => {
    priceCheckGeneration += 1;
    ctx.closePrice?.();
    return true;
  });

  // Fit the popup to its content, clamped to the display under the cursor. The
  // renderer measures the rendered height; the window never grows off-screen.
  ipcMain.handle('nyxih:price:fit', (_event, requested, compact = false) => {
    const win = ctx.getPriceWindow?.();
    if (!win || win.isDestroyed()) return false;

    const height = Math.round(Number(requested));
    if (!Number.isFinite(height)) return false;

    const point = screen.getCursorScreenPoint();
    const { workArea } = screen.getDisplayNearestPoint(point);
    const maxHeight = Math.max(320, workArea.height - 56);
    const minHeight = compact ? Math.min(220, maxHeight) : Math.min(420, maxHeight);
    const nextHeight = Math.max(minHeight, Math.min(maxHeight, height));
    const maxWidth = Math.max(320, workArea.width - 16);
    const currentWidth = win.getSize()[0];
    const nextWidth = Math.min(currentWidth, maxWidth);

    const [x, y] = win.getPosition();
    const nextY = Math.max(workArea.y + 4, Math.min(y, workArea.y + workArea.height - nextHeight - 4));
    const nextX = Math.max(workArea.x, Math.min(x, workArea.x + workArea.width - nextWidth));
    // Ignore sub-6px changes: a warning line or a spinner appearing should not make
    // the whole window twitch.
    if (
      Math.abs(nextHeight - win.getSize()[1]) < 6 &&
      nextWidth === currentWidth &&
      nextY === y &&
      nextX === x
    ) {
      return true;
    }

    win.setBounds({ x: nextX, y: nextY, width: nextWidth, height: nextHeight });
    return true;
  });

  ipcMain.handle('nyxih:library:list', (_event, kind) => library.list(kind));
  ipcMain.handle('nyxih:library:save', (_event, payload) => {
    const result = library.save(payload && payload.kind, payload || {});
    if (payload && payload.kind === 'regex') broadcastLibrary('regex');
    return result;
  });
  ipcMain.handle('nyxih:library:delete', (_event, payload) => {
    const result = library.remove(payload && payload.kind, payload && payload.id);
    if (payload && payload.kind === 'regex' && result) broadcastLibrary('regex');
    return result;
  });
  ipcMain.handle('nyxih:library:copy', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });
  ipcMain.handle('nyxih:library:folder', async (_event, kind) => {
    const dir = library.folder(kind);
    const error = await shell.openPath(dir);
    return { ok: !error, path: dir, error: error || null };
  });

  ipcMain.handle('nyxih:library:root', () => ({ path: library.root() }));

  ipcMain.handle('nyxih:regex:list', () => library.list('regex'));
  ipcMain.handle('nyxih:regex:categories', () => library.regexCategories());
  ipcMain.handle('nyxih:regex:category:save', (_event, payload) => {
    const result = library.saveRegexCategory(payload || {});
    broadcastLibrary('regex');
    return result;
  });
  ipcMain.handle('nyxih:regex:category:delete', (_event, name) => {
    const result = library.deleteRegexCategory(String(name || ''));
    broadcastLibrary('regex');
    return result;
  });
  ipcMain.handle('nyxih:regex:paste', (_event, id) =>
    ctx.regexPaste ? ctx.regexPaste(String(id || '')) : { ok: false, reason: 'unavailable' }
  );
  ipcMain.handle('nyxih:regex:hide', () => {
    ctx.regexHide?.();
    return true;
  });

  ipcMain.handle('nyxih:library:choose', async () => {
    const settings = ctx.settings.get();
    ctx.beginExternalFocus?.();
    try {
      // In overlay mode getWindow() is a DomSurface, not a BrowserWindow; passing
      // it to showOpenDialog throws. Let the OS parent the picker instead.
      const result = await dialog.showOpenDialog({
        title: 'Choose the Nyxih notes and regex folder',
        defaultPath: settings.libraryPath || library.root(),
        properties: ['openDirectory', 'createDirectory']
      });
      if (result.canceled || !result.filePaths || !result.filePaths[0]) {
        return { ok: false, canceled: true, path: library.root() };
      }
      const chosen = result.filePaths[0];
      ctx.settings.update({ libraryPath: chosen });
      library.configure(chosen, { migrateLegacy: false });
      watchLibraries();
      broadcastLibrary('notes');
      broadcastLibrary('regex');
      onSettingsChanged?.();
      return { ok: true, path: library.root() };
    } finally {
      ctx.endExternalFocus?.();
    }
  });

  watchLibraries();

  ipcMain.handle('nyxih:note:open', (_event, payload) => {
    ctx.openNote?.(payload || {});
    return true;
  });
  ipcMain.handle('nyxih:note:close', () => {
    ctx.closeNote?.();
    return true;
  });
  ipcMain.handle('nyxih:window:close', (event) => {
    // One-DOM overlay: never let a surface close the host window itself.
    if (String(event.senderFrame?.url || '').includes('overlay-host.html')) return false;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.close();
    return true;
  });
  ipcMain.handle('nyxih:window:toggle-max', (event) => {
    if (String(event.senderFrame?.url || '').includes('overlay-host.html')) return false;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return false;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return win.isMaximized();
  });

  ipcMain.on('nyxih:icon:move', (_event, position) => ctx.moveIcon?.(position));
  ipcMain.on('nyxih:icon:drag', (_event, payload) => ctx.iconDrag?.(payload || {}));

  ipcMain.handle('nyxih:app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    userData: app.getPath('userData')
  }));

  ipcMain.on('nyxih:renderer-error', (_event, payload) => {
    onRendererError?.(payload);
  });

  ipcMain.handle('nyxih:trade:price-check', async (event, payload = {}) => {
    ctx.onPriceCheck?.(payload);
    const settings = ctx.settings.get();
    const generation = ++priceCheckGeneration;
    const superseded = () => generation !== priceCheckGeneration;
    const itemText = typeof payload.itemText === 'string' ? payload.itemText : await readClipboardText();
    priceDebug('start', {
      chars: itemText.length,
      previewOnly: payload.previewOnly === true,
      game: settings.gameProfile
    });
    const enabledIds = Array.isArray(payload.enabledIds)
      ? payload.enabledIds.filter((id) => typeof id === 'string').slice(0, 30)
      : undefined;

    // Smoke runs render a captured API response instead of touching the network.
    if (ctx.mockPrice) {
      try {
        // The startup smoke covers a normal item card plus the PoE1 Runic
        // Astrolabe card and PoE2 Forgemark / Soul Core family cards (poe.ninja
        // average + 7-day trend + sibling families, no listings). The specific
        // fixture is selected only by an explicit smoke marker so a real
        // clipboard item can never redirect the normal capture.
        const printed = itemText || '';
        const marker = /SMOKE_FIXTURE=(price-result-[a-z0-9-]+\.json)/i.exec(printed);
  // Known smoke captures: price-result.json,
  // price-result-runic-astrolabe.json, price-result-sanguar-resin.json,
  // price-result-sanguar-thread.json, price-result-soul-core-of-tacati.json,
  // price-result-twisted-amulet.json, price-result-delirium-tablet.json,
  // price-result-corrupted-unique.json, price-result-basket-trap.json,
  // price-result-unidentified-diamond.json, price-result-agnar-runes.json.
        const smokeFixtures = new Set([
          'price-result.json',
          'price-result-runic-astrolabe.json',
          'price-result-sanguar-resin.json',
          'price-result-sanguar-thread.json',
          'price-result-soul-core-of-tacati.json',
          'price-result-twisted-amulet.json',
    'price-result-delirium-tablet.json',
    'price-result-corrupted-unique.json',
    'price-result-basket-trap.json',
    'price-result-unidentified-diamond.json',
    'price-result-agnar-runes.json'
        ]);
        const fixtureName = marker && smokeFixtures.has(marker[1]) ? marker[1] : 'price-result.json';
        const fixturePath = path.join(app.getAppPath(), 'test', 'fixtures', fixtureName);
        const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
        if (fixtureName === 'price-result-agnar-runes.json' && fixture.item?.raw) {
          // Let smoke exercise the real checkbox semantics: re-derive filters
          // from the copied item with the current enabledIds, offline.
          const dynamic = await priceCheck({
            itemText: fixture.item.raw,
            league: fixture.league || payload.league || 'Conquerors of Wraeclast',
            game: 'poe2',
            previewOnly: true,
            enabledIds: Array.isArray(payload.enabledIds) ? payload.enabledIds : undefined,
            mins: payload.mins && typeof payload.mins === 'object' ? payload.mins : {},
            maxs: payload.maxs && typeof payload.maxs === 'object' ? payload.maxs : {},
            exactBase: payload.exactBase,
            baseMode: payload.baseMode === true,
            cacheDir: path.join(app.getPath('userData'), 'cache')
          });
          if (dynamic.ok && Array.isArray(dynamic.filters)) {
            return {
              ...fixture,
              item: dynamic.item,
              unmatched: dynamic.unmatched,
              filters: dynamic.filters
            };
          }
        }
        if (
          fixtureName === 'price-result-unidentified-diamond.json' &&
          fixture.needsUnique === true &&
          payload.exactSelection === true &&
          typeof payload.uniqueName === 'string' &&
          fixture.uniqueCandidates?.includes(payload.uniqueName)
        ) {
          // Let smoke click an illustrated card and prove the follow-up request
          // carries that exact unique name. A real search continues into the
          // normal listings flow; this acknowledgement makes the chooser close.
          return {
            ...fixture,
            needsUnique: false,
            previewOnly: true,
            uniqueName: payload.uniqueName,
            uniqueCandidates: [],
            uniqueCandidateCards: [],
            item: {
              ...fixture.item,
              name: payload.uniqueName,
              uniqueNameKnown: true
            }
          };
        }
        return fixture;
      } catch (error) {
        return { ok: false, reason: 'mock-missing', message: error.message };
      }
    }

    try {
      const requestedLeague =
        typeof payload.league === 'string' && payload.league.length <= 64 ? payload.league : null;
      const game = settings.gameProfile;
      const league = await resolveLeague(requestedLeague || savedLeague(settings), game);
      priceDebug('league', { league });
      rememberLeague(ctx, settings, league);
      const cacheDir = path.join(app.getPath('userData'), 'cache');
      const widenLevel = Math.max(0, Math.min(4, Number(payload.widenLevel) || 0));
      const exactBase = payload.exactBase === true ? true : payload.exactBase === false ? false : undefined;
      const baseMode = payload.baseMode === true;
      const fracturedOnly = payload.fracturedOnly === true;
      // undefined = use the per-rarity default in priceCheck (corrupted
      // uniques/gems only); an explicit boolean is a user override.
      const corruptedOnly = typeof payload.corruptedOnly === 'boolean' ? payload.corruptedOnly : undefined;
      const uniqueName =
        typeof payload.uniqueName === 'string' && payload.uniqueName.trim()
          ? payload.uniqueName.trim().slice(0, 120)
          : undefined;
      const exactSelection = payload.exactSelection === true;
      const nonCorruptedOnly = payload.nonCorruptedOnly === true;
      const gemLevelOverride = Number.isFinite(Number(payload.gemLevelOverride))
        ? Math.max(1, Math.min(40, Math.round(Number(payload.gemLevelOverride))))
        : undefined;
      const gemQualityOverride = Number.isFinite(Number(payload.gemQualityOverride))
        ? Math.max(0, Math.min(100, Math.round(Number(payload.gemQualityOverride))))
        : undefined;
      const gemLevelEnabled = payload.gemLevelEnabled !== false;
      const gemQualityEnabled = payload.gemQualityEnabled !== false;
      const gemSocketsEnabled = payload.gemSocketsEnabled !== false;
      const socketEnabled = payload.socketEnabled === true;
      const mins = {};
      if (payload.mins && typeof payload.mins === 'object') {
        for (const [id, value] of Object.entries(payload.mins).slice(0, 30)) {
          if (typeof id === 'string' && id.length <= 80 && Number.isFinite(value)) {
            mins[id] = Math.max(0, Math.round(value * 100) / 100);
          }
        }
      }
      const maxs = {};
      if (payload.maxs && typeof payload.maxs === 'object') {
        for (const [id, value] of Object.entries(payload.maxs).slice(0, 30)) {
          if (typeof id === 'string' && id.length <= 80 && Number.isFinite(value)) {
            maxs[id] = Math.max(0, Math.round(value * 100) / 100);
          }
        }
      }
      const listingLimit = Math.max(10, Math.min(20, Number(payload.listingLimit) || 20));
      const previewOnly = payload.previewOnly === true;
      const explicitAnyRarity = Array.isArray(payload.rarities) && payload.rarities.length === 0;
      const requestedRarities = explicitAnyRarity
        ? []
        : normalizeRaritySelection(payload.rarities) || undefined;
      // A ceiling below the floor is not a query GGG accepts; treat it as no ceiling.
      for (const id of Object.keys(maxs)) {
        if (Number.isFinite(mins[id]) && maxs[id] < mins[id]) delete maxs[id];
      }
      priceDebug('search-start', { league });
      if (superseded()) {
        return { ok: false, reason: 'superseded', message: 'A newer price check replaced this one.' };
      }
      const result = await Promise.race([
        priceCheckWithRarities({
          itemText,
          league,
          game,
          uniqueName,
          exactSelection,
          ignoreStats: payload.ignoreStats === true,
          cacheDir,
          fromOcr: payload.fromOcr === true,
          enabledIds,
          widenLevel,
          mins,
          maxs,
          listingLimit,
          exactBase,
          baseMode,
          fracturedOnly,
          corruptedOnly,
          nonCorruptedOnly,
          gemLevelOverride,
          gemQualityOverride,
          gemLevelEnabled,
          gemQualityEnabled,
          gemSocketsEnabled,
          socketEnabled,
          previewOnly,
          allStats: payload.allStats === true || settings.trade?.defaultAllSelected === true,
          rarities: requestedRarities,
          onProgress: (stage, extra = {}) => {
            if (superseded()) {
              const stop = new Error('A newer price check replaced this one.');
              // The client's every fallback loop stops on rate-limited; the old
              // result is ignored by the renderer's request id anyway.
              stop.code = 'rate-limited';
              stop.retryAfter = 0;
              throw stop;
            }
            priceDebug('progress', { stage, ...extra });
          },
          onParsed: (preview) => {
            if (superseded()) return;
            priceDebug('preview-sent', {
              itemOnly: preview.itemOnly === true,
              filters: preview.filters?.length || 0,
              requestId: payload.requestId
            });
            if (event.sender && !event.sender.isDestroyed()) {
              try {
                event.sender.send('nyxih:price:parsed', {
                  ...preview,
                  intelligence: preview.item ? getItemIntelligence(preview.item, { game }) : preview.intelligence,
                  requestId: payload.requestId
                });
              } catch (error) {
                priceDebug('preview-send-error', {
                  message: error.message,
                  itemOnly: preview.itemOnly === true
                });
              }
            }
          }
        }),
        new Promise((_resolve, reject) => {
          const timeout = requestedRarities?.length === 2 ? 60_000 : 30_000;
          setTimeout(() => reject(new Error('The price check timed out. Try again.')), timeout);
        })
      ]);
      priceDebug('search-done', { ok: result?.ok, listings: result?.listings?.length ?? null });
      if (result?.item) {
        try {
          result.intelligence = getItemIntelligence(result.item, { game });
        } catch {
          /* explanatory facts must never break a price result */
        }
      }
      return result;
    } catch (error) {
      priceDebug('error', { message: error.message, code: error.code || null });
      return {
        ok: false,
        reason: error.code || 'error',
        message: error.message,
        retryAfter: error.retryAfter || 0
      };
    }
  });

  ipcMain.handle('nyxih:manual:search', (_event, payload = {}) => {
    const query = typeof payload.query === 'string' ? payload.query.slice(0, 80) : '';
    const game = ctx.settings.get().gameProfile;
    try {
      return { ok: true, items: getMatrixEngine(game).searchUniques(query, 16) };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  ipcMain.handle('nyxih:manual:bases', (_event, payload = {}) => {
    const query = typeof payload.query === 'string' ? payload.query.slice(0, 80) : '';
    const game = ctx.settings.get().gameProfile;
    try {
      return { ok: true, items: getMatrixEngine(game).searchBases(query, 18) };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  ipcMain.handle('nyxih:manual:gems', (_event, payload = {}) => {
    const query = typeof payload.query === 'string' ? payload.query.slice(0, 80) : '';
    const game = ctx.settings.get().gameProfile;
    try {
      return { ok: true, items: getMatrixEngine(game).searchGems(query, 30) };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  ipcMain.handle('nyxih:manual:mods', (_event, payload = {}) => {
    const query = typeof payload.query === 'string' ? payload.query.slice(0, 80) : '';
    const game = ctx.settings.get().gameProfile;
    try {
      return { ok: true, items: getMatrixEngine(game).manualMods(query, 30) };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  ipcMain.handle('nyxih:manual:unique', (_event, payload = {}) => {
    const id = Number(payload.id);
    if (!Number.isInteger(id) || id === 0) return { ok: false, reason: 'bad-id' };
    const game = ctx.settings.get().gameProfile;
    try {
      const unique = getMatrixEngine(game).manualUnique(id);
      return unique ? { ok: true, unique } : { ok: false, reason: 'not-found' };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  ipcMain.handle('nyxih:manual:corruptions', (_event, payload = {}) => {
    const query = typeof payload.query === 'string' ? payload.query.slice(0, 80) : '';
    const game = ctx.settings.get().gameProfile;
    try {
      return { ok: true, items: getMatrixEngine(game).corruptionMods(query, 40) };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  ipcMain.handle('nyxih:trade:item-info', async (_event, payload = {}) => {
    const game = payload.game === 'poe2' ? 'poe2' : 'poe1';
    const names = [
      ...new Set(
        (Array.isArray(payload.names) ? payload.names : [])
          .map((name) => (typeof name === 'string' ? name.trim().slice(0, 160) : ''))
          .filter(Boolean)
      )
    ].slice(0, 40);
    if (!names.length) return { ok: false, game, reason: 'empty', items: {} };

    // Smoke renders a deterministic capture instead of touching the wikis.
    if (ctx.mockPrice) {
      try {
        const fixture = JSON.parse(
          fs.readFileSync(path.join(app.getAppPath(), 'test', 'fixtures', 'item-info.json'), 'utf8')
        );
        const wikiLabel = game === 'poe2' ? 'PoE 2 Wiki' : 'PoE Wiki';
        const host = game === 'poe2' ? 'www.poe2wiki.net' : 'www.poewiki.net';
        const items = {};
        for (const name of names) {
          items[name] =
            fixture.items[name] || {
              found: false,
              title: name,
              game,
              wikiLabel,
              url: `https://${host}/wiki/Special:Search?search=${encodeURIComponent(name)}`,
              search: true
            };
        }
        return { ok: true, game, wiki: wikiLabel, items };
      } catch (error) {
        return { ok: false, game, reason: 'mock-missing', message: error.message, items: {} };
      }
    }

    try {
      return await fetchItemInfo({
        game,
        names,
        cacheDir: path.join(app.getPath('userData'), 'cache')
      });
    } catch (error) {
      return { ok: false, game, reason: 'wiki-unavailable', message: error.message, items: {} };
    }
  });

  ipcMain.handle('nyxih:trade:leagues', async () => {
    if (ctx.mockPrice) {
      return {
        ok: true,
        leagues: [
          { id: 'Covens', text: 'Covens' },
          { id: 'Hardcore Covens', text: 'Hardcore Covens' },
          { id: 'Ruthless Covens', text: 'Ruthless Covens' },
          { id: 'HC Ruthless Covens', text: 'HC Ruthless Covens' },
          { id: 'Standard', text: 'Standard' },
          { id: 'Hardcore', text: 'Hardcore' },
          { id: 'Ruthless', text: 'Ruthless' },
          { id: 'Hardcore Ruthless', text: 'Hardcore Ruthless' }
        ]
      };
    }
    try {
      return { ok: true, leagues: await getLeagues(ctx.settings.get().gameProfile) };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  // "Open in Trade" from the price checker uses Nyxih's own Trade Search
  // instead of a browser tab. It carries the exact query used by the price
  // check (or the listing's base + rolls) into the search window and runs it.
  ipcMain.handle('nyxih:trade:open-in-trade', async (_event, payload = {}) => {
    const settings = ctx.settings.get();
    const game = settings.gameProfile === 'poe1' ? 'poe1' : 'poe2';
    const requestedLeague =
      typeof payload.league === 'string' && payload.league.length <= 64 ? payload.league : null;
    try {
      const league = await resolveLeague(requestedLeague || savedLeague(settings), game);
      let queryBody =
        payload.queryBody && payload.queryBody.query && typeof payload.queryBody.query === 'object'
          ? payload.queryBody
          : null;
      let label = typeof payload.label === 'string' ? payload.label.slice(0, 120) : '';
      if (payload.kind === 'listing' && payload.listing && typeof payload.listing.baseType === 'string') {
        const prepared = await listingSearchQuery(payload.listing, {
          league,
          cacheDir: path.join(app.getPath('userData'), 'cache'),
          game
        });
        queryBody = { query: prepared.query, sort: prepared.sort };
        label = label || [payload.listing.name, payload.listing.baseType].filter(Boolean).join(' ');
      }
      if (!queryBody) return { ok: false, reason: 'bad-query' };
      if (typeof ctx.tradeSearchOpenImported !== 'function') {
        return { ok: false, reason: 'unsupported' };
      }
      // Optional display labels from the price popup (stat id → label), so the
      // imported Trade Search rows match the rows the user selected.
      const statLabels = {};
      if (payload.statLabels && typeof payload.statLabels === 'object' && !Array.isArray(payload.statLabels)) {
        for (const [id, text] of Object.entries(payload.statLabels).slice(0, 80)) {
          if (typeof id !== 'string' || !id || id.length > 120) continue;
          if (typeof text !== 'string' || !text.trim()) continue;
          statLabels[id] = text.trim().slice(0, 160);
        }
      }
      return await ctx.tradeSearchOpenImported({ queryBody, league, game, label, statLabels });
    } catch (error) {
      return { ok: false, reason: error.code || 'error', message: error.message };
    }
  });

  ipcMain.handle('nyxih:trade:listing-url', async (_event, payload = {}) => {
    const settings = ctx.settings.get();
    const requestedLeague =
      typeof payload.league === 'string' && payload.league.length <= 64 ? payload.league : null;
    const listing = payload.listing && typeof payload.listing === 'object' ? payload.listing : null;
    if (!listing || typeof listing.baseType !== 'string') {
      return { ok: false, reason: 'bad-listing' };
    }
    try {
      const league = await resolveLeague(requestedLeague || savedLeague(settings), settings.gameProfile);
      rememberLeague(ctx, settings, league);
      const cacheDir = path.join(app.getPath('userData'), 'cache');
      const url = await listingSearchUrl(listing, { league, cacheDir, game: settings.gameProfile });
      return { ok: true, url };
    } catch (error) {
      return { ok: false, reason: error.code || 'error', message: error.message };
    }
  });

  ipcMain.handle('nyxih:trade:cooldown', () => ({
    search: cooldownFor('search'),
    fetch: cooldownFor('fetch')
  }));

  ipcMain.handle('nyxih:trade:budget', () => tradeBudget());

  ipcMain.handle('nyxih:trade:limits', () => ({
    search: describePolicy('search'),
    fetch: describePolicy('fetch')
  }));
}

module.exports = { registerIpc };
