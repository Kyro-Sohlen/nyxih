#!/usr/bin/env node
'use strict';

/**
 * Static contract audit for Nyxih's overlay input/window model.
 *
 * These checks encode the failures found while comparing Nyxih with Awakened PoE
 * Trade and PoE Overlay: native state churn on every mouse move, live-cursor
 * gesture classification, missing dialog interactive state, stale click-through
 * overrides, and renderer rebuilds that detach buttons mid-click.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.dirname(__dirname);
// Normalize newlines so the contract holds for LF working trees and CRLF
// checkouts (Windows CI checks out text files with CRLF).
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8').replace(/\r\n/g, '\n');
const exists = (relative) => fs.existsSync(path.join(ROOT, relative));

const failures = [];
const checks = [];
function check(name, condition, detail) {
  checks.push({ name, ok: Boolean(condition), detail });
  if (!condition) failures.push(`${name}: ${detail}`);
}

const overlay = read('src/main/overlay.js');
const main = read('src/main/main.js');
const host = read('src/renderer/js/overlay-host.js');
const app = read('src/renderer/js/app.js');
const mini = read('src/renderer/js/views/mini.js');
const stopwatch = read('src/renderer/js/views/stopwatch.js');
const windowSource = read('src/main/window.js');

// 0. The stable path is one native window per panel. The full-screen DOM host
//    must stay an explicit experiment.
check(
  'native panel windows are the default',
  windowSource.includes("process.argv.includes('--one-dom')") &&
    /if \(!process\.argv\.includes\('--one-dom'\)\) return false;/.test(windowSource),
  'initOverlay must only create the DOM host behind --one-dom'
);
check(
  'native panels are game-owned, not globally topmost',
  main.includes('function applyNativeGameOwnership') &&
    main.includes('.setOwner(hwnd, nativeGameOwnerHwnd)') &&
    main.includes('win.setAlwaysOnTop(false)'),
  'native windows must be owned by the game and never stay topmost'
);
check(
  'window-move stutter guards stay in place',
  main.includes('CalculateNativeWinOcclusion') &&
    main.includes("getSwitchValue('disable-features')") &&
    main.includes('win.isAlwaysOnTop()') &&
    main.includes('if (!surfaceDrag && !lensDrag && !overlayHostEnabled) return;') &&
    windowSource.includes('rememberPosition(panel, (bounds) => onBoundsChange') &&
    windowSource.includes('rememberPosition(win, (bounds) => onBoundsChange'),
  'native occlusion opt-out, per-move fast path, ownership no-op guard or debounced position saves are missing'
);
check(
  'window fallbacks are relative to the display work area (secondary monitors with negative x)',
  windowSource.includes("window-placement") &&
    windowSource.includes('return placeWindow({') &&
    !/(?:x|y):\s*(?:Math\.(?:round|max)\()?area\.[xy]\s*\+/.test(windowSource) &&
    read('test/window-placement.test.mjs').includes('fallback offsets are relative to a negative-x secondary display'),
  'placeOnDisplay adds area.x/area.y itself; fallbacks must return offsets or secondary windows land off-screen'
);
check(
  'lens dragging has one owner and overlap resolution cannot yank it mid-drag',
  main.includes("if (lensDrag) {") &&
    main.includes('iconDomDrag = null;') &&
    main.includes('allowMoveLens: !dragging') &&
    main.includes('resolveLensGuideOverlap({ allowMoveLens: !dragging })') &&
    read('test/lens-drag.test.mjs').includes('the global mouse hook keeps ownership of a lens drag once it starts'),
  'the global hook must own in-game drags; DOM drag is a fallback, and the lens must follow the cursor across the Helper'
);
check(
  'N lens verifies stale-focus clicks against WindowFromPoint, not the 800 ms focus poll',
  read('src/main/clickthrough.js').includes('WindowFromPoint(POINT point)') &&
    read('src/main/clickthrough.js').includes('GetAncestor(child, 2)') &&
    read('src/main/clickthrough.js').includes('function hitTest(x, y)') &&
    read('src/main/clickthrough.js').includes('function hitAllowsLens(hit, iconHwnd)') &&
    read('src/main/clickthrough.js').includes('function prepare()') &&
    main.includes('function beginLensGesture') &&
    main.includes('function verifyLensPress') &&
    main.includes('const press = beginLensGesture(cursor, event, { pending: true });') &&
    main.includes('clickthrough.hitTest(press.hitPoint.x, press.hitPoint.y)') &&
    main.includes("event: allowed ? 'lens-hit-allowed' : 'lens-hit-blocked'") &&
    main.includes('lens-up-pending') &&
    main.includes('lastCompanionToggleAt < press.pressAt') &&
    main.includes('clickthrough.prepare()') &&
    !main.includes('pointInWindow(iconWindow, cursor) && lensInputAllowed()') &&
    main.includes('lensHitTestOk') &&
    main.includes('lensStaleFocusClickOk') &&
    read('test/lens-hit.test.mjs').includes('N lens click after alt-tab is verified by WindowFromPoint instead of the focus poll') &&
    read('docs/LENS-ALT-TAB.md').includes('click-time WindowFromPoint verification') &&
    read('docs/LENS-ALT-TAB.md').includes('GameWatch'),
  'a stale gameFocused must not turn a real lens click into a no-op; verify the window under the cursor'
);
check(
  'click-time lens hit test fails closed when another app covers the lens',
  read('src/main/clickthrough.js').includes("root !== '' && root !== '0' && root === String(iconHwnd)") &&
    main.includes('if (!allowed) {') &&
    main.includes('if (lensDrag && lensDrag.verifying) lensDrag = null;') &&
    read('test/lens-hit.test.mjs').includes('lens hit-test accepts only the lens root HWND and fails closed') &&
    read('test/lens-hit.test.mjs').includes("hitAllowsLens({ root: '33' }, '22')") &&
    read('docs/LENS-ALT-TAB.md').includes('fail closed') &&
    read('docs/LENS-ALT-TAB.md').includes('a click on a covering app never reaches') &&
    read('test/lens-drag.test.mjs').includes('the global mouse hook keeps ownership of a lens drag once it starts'),
  'a click on Chrome covering the lens must not toggle Nyxih; non-lens, null and helper-failure results must be rejected'
);
check(
  'Live Search minipanel expands into a scrollable hit list without losing the reading position',
  read('src/main/live-popup-data.js').includes('const STORE_MAX = 200;') &&
    read('src/main/live-popup-data.js').includes('const EXPANDED_MAX_ROWS = 10;') &&
    read('src/main/live-popup-data.js').includes('function popupHeight(rowCount, expanded = false)') &&
    read('src/main/live-popup-data.js').includes('function canExpand(rowCount)') &&
    main.includes('STORE_MAX: LIVE_POPUP_STORE_MAX') &&
    main.includes('livePopupHeight(livePopupRecent.length, livePopupExpanded)') &&
    main.includes('expanded: livePopupExpanded') &&
    main.includes('function setLivePopupExpanded') &&
    read('src/main/ipc.js').includes('nyxih:live-popup:set-expanded') &&
    read('src/preload/preload.js').includes('livePopupSetExpanded') &&
    read('src/renderer/live-popup.html').includes('id="lp-expand"') &&
    read('src/renderer/live-popup.html').includes('id="lp-foot"') &&
    read('src/renderer/live-popup.html').includes('id="lp-backtop"') &&
    read('src/renderer/live-popup.html').includes('id="lp-collapse"') &&
    read('src/renderer/js/live-popup.js').includes('function captureScrollAnchor()') &&
    read('src/renderer/js/live-popup.js').includes("insertAdjacentHTML('afterbegin', newHtml)") &&
    read('src/renderer/js/live-popup.js').includes('rowsEl.scrollTop = 0') &&
    read('src/renderer/js/live-popup.js').includes('function canExpand()') &&
    read('src/renderer/styles/live-popup.css').includes('overflow-anchor: none') &&
    read('src/renderer/styles/live-popup.css').includes('overflow-y: auto') &&
    read('src/renderer/styles/live-popup.css').includes('height: 36px') &&
    read('test/live-search.test.mjs').includes('the Live Search popup expands into a scrollable list without jumping while new hits arrive') &&
    main.includes('livePopupScrollStableOk') &&
    main.includes('livePopupBackToTopOk') &&
    read('docs/LIVE-SEARCH-POPUP.md').includes('No scroll jump while new hits arrive'),
  'the compact popup must expand to every stored hit, keep scroll anchored on new hits, and offer Back to top'
);
check(
  'Regex Builder modifiers split into available + added columns with remove and Clear all',
  read('src/renderer/js/regex-builder-window.js').includes('function selectedAffixEntries()') &&
    read('src/renderer/js/regex-builder-window.js').includes('rb-affix-split') &&
    read('src/renderer/js/regex-builder-window.js').includes('id="rb-selected-list"') &&
    read('src/renderer/js/regex-builder-window.js').includes('id="rb-clear-all"') &&
    read('src/renderer/js/regex-builder-window.js').includes('data-remove-affix') &&
    read('src/renderer/js/regex-builder-window.js').includes('state.affixes.clear();') &&
    read('src/renderer/js/regex-builder-window.js').includes('state.avoid.clear();') &&
    read('src/renderer/js/regex-builder-window.js').includes('renderSelectedList();') &&
    read('src/renderer/styles/regex-builder.css').includes('grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)') &&
    read('src/renderer/styles/regex-builder.css').includes('@media (max-width: 900px)') &&
    read('test/regex-builder-ui.test.mjs').includes('Clear all clears wanted, avoided and recipe-group state, then syncs both columns') &&
    read('test/regex-builder-ui.test.mjs').includes('grid-template-columns:\\s*minmax\\(0,\\s*1fr\\)\\s+minmax\\(0,\\s*1fr\\)') &&
    main.includes('regexSplitOk') &&
    main.includes('regexClearOk') &&
    main.includes('regexNarrowOk') &&
    read('src/main/window.js').includes('minWidth: 140') &&
    read('src/renderer/regex-palette.html').includes('container-type: inline-size') &&
    read('src/renderer/regex-palette.html').includes('@container palette (max-width: 280px)') &&
    read('test/regex-categories.test.mjs').includes('regex palette narrows to a stacked, independently scrolling layout below ~280px') &&
    read('docs/REGEX-BUILDER-SPLIT.md').includes('Clear all') &&
    read('docs/REGEX-BUILDER-SPLIT.md').includes('equal two-column grid') &&
    read('docs/REGEX-BUILDER-SPLIT.md').includes('minmax(0,1fr) minmax(0,1fr)'),
  'long regex modifier lists need two equal columns (available left, added right) with independent scroll and a working Clear all; the mini palette must narrow to 140px and stack below 280px'
);
check(
  'Services PoE1 bosses and all 51 Bestiary Beasts are selectable in bulk exchange',
  read('src/main/services/catalog.js').includes("'The Black Barya (Saresh, of the Weeping Black)'") &&
    read('src/main/services/catalog.js').includes("'Zorath, Vile Assembled'") &&
    read('src/main/services/bulk-beasts.js').includes('const POE1_BEAST_BULK_ITEMS = [') &&
    read('src/main/services/bulk-beasts.js').includes('function mergeBeastBulkItems') &&
    read('src/renderer/js/services-window.js').includes("beasts: 'Beasts'") &&
    read('src/renderer/js/services-window.js').includes('bulk-show-beasts') &&
    read('src/renderer/js/services-window.js').includes("bulkType === 'beasts'") &&
    main.includes("const { mergeBeastBulkItems } = require('./services/bulk-beasts')") &&
    main.includes('meta.bulkItems[game] = mergeBeastBulkItems(game, bulkItems)') &&
    read('src/renderer/assets/beast.svg').includes('beast-brass') &&
    main.includes('servicesPoe1BossesOk') &&
    read('test/services-catalog.test.mjs').includes('The Black Barya') &&
    read('test/services-ui.test.mjs').includes('Show Beasts shortcut filters the open bulk picker to all Bestiary beasts') &&
    read('docs/SERVICES-BEASTS-BOSSES.md').includes('Beasts') &&
    read('docs/SERVICES-BEASTS-BOSSES.md').includes('Farric Flame Hellion Alpha'),
  'The Black Barya/Zorath must be in the PoE1 boss list; PoE1 Bestiary bulk posts use bulkType beasts with the 80-char unit cap (backend validation lives in the private services repo), the picker/search is renderer-tested, and SMOKE keeps PoE1 boss coverage'
);
check(
  'live search uses verified PoE1/new PoE2 endpoints, caps watchers and always closes sockets',
  read('src/main/trade/live-protocol.js').includes("wss://pathofexile2.com/api/trade/live") &&
    read('src/main/trade/live-protocol.js').includes('maxWatches: 2') &&
    read('src/main/trade/live-search.js').includes("cookie.name === 'POESESSID'") &&
    read('src/main/trade/live-search.js').includes('for (const token of ids)') &&
    read('src/main/trade/live-search.js').includes('code === 1013') &&
    read('src/main/main.js').includes("pathofexile2.com/login") &&
    read('src/main/main.js').includes('liveSearch.stopAll()') &&
    read('src/main/main.js').includes('sendLiveEvent') &&
    read('src/main/main.js').includes('livePopupOpenListing') &&
    read('src/main/live-popup-data.js').includes('DEFAULT_X_FRACTION = 0.688') &&
    read('src/main/live-popup-data.js').includes('MAX_ROWS = 3') &&
    read('src/main/window.js').includes('createLivePopupWindow') &&
    read('src/renderer/live-popup.html').includes('id="lp-sound"') &&
    read('src/renderer/js/live-popup.js').includes('Open in trade') &&
    read('src/renderer/js/search.js').includes('tradeSearchLiveStart') &&
    read('src/renderer/js/search.js').includes('revealLiveListing') &&
    read('src/renderer/search.html').includes('id="live-bar"') &&
    read('test/live-search.test.mjs').includes('live search stays inside GGG-safe limits') &&
    read('test/live-search.test.mjs').includes('compact Live Search popup shows the latest 3 hits'),
  'live sockets must use the verified endpoints, fetch tokens singly, and feed a compact 3-hit popup with sound/popup controls, drag and Open in trade'
);
check(
  'trade search is not excluded from game ownership',
  !main.includes('win === searchWindow || win === tradeLoginWindow'),
  'trade search must not stay topmost over the desktop'
);
check(
  'lens window is transparent (no square frame)',
  /function createIconWindow[\s\S]*?transparent: true/.test(windowSource),
  'the circular S must not paint an opaque rectangular window'
);
check(
  'mini guide has optional stable click-through, no X',
  main.includes('applyTasksClickThrough(state.tasksClickThrough)') &&
    /function createTasksWindow[\s\S]*?transparent: true/.test(windowSource) &&
    !read('src/renderer/tasks.html').includes('data-action="close"') &&
    read('src/renderer/js/views/mini.js').includes('Click-through guide'),
  'the guide needs an optional whole-window click-through setting and no X'
);

// 1. Native window styles/ownership must not be rewritten from every mousemove.
const hoverBody = overlay.slice(
  overlay.indexOf('function hoverInteractive'),
  overlay.indexOf('function activateHost')
);
check(
  'hover does not reapply native ownership',
  hoverBody.length > 0 && !hoverBody.includes('applyGameOwner'),
  'hoverInteractive still calls applyGameOwner()'
);
check(
  'hover is transition-gated',
  hoverBody.includes('interactive && host.isVisible()'),
  'hoverInteractive lacks the interactive fast path'
);
check(
  'drag does not reshape the native window per frame',
  overlay.includes('shapeSuppressed') &&
    main.includes('overlay.setShapeSuppressed(true)') &&
    main.includes('overlay.setShapeSuppressed(false)'),
  'surface dragging must defer native shape writes until mouse-up'
);
check(
  'normal hover uses the non-forced path',
  (main.match(/hoverInteractive\(true\)/g) || []).length <= 1,
  'hover/poll must not force native reasserts on every move'
);
check(
  'dialog activation helper exists',
  overlay.includes('function activateHost') && overlay.includes('focusOverlay(hwnd)'),
  'activateHost() must focus the host through the foreground-lock helper'
);
check(
  'host is focusable for dialogs',
  /focusable:\s*true/.test(overlay),
  'overlay host must be focusable again (see overlay.js createHost)'
);

// 2. Gestures must be classified from the hook event position.
check(
  'hookPointer helper exists',
  main.includes('function hookPointer'),
  'missing hookPointer()'
);
check(
  'mousedown uses hook event coordinates',
  /onMouseDown\(\(event\)[\s\S]{0,900}?const cursor = hookPointer\(event\)/.test(main),
  'onMouseDown still uses the live cursor'
);
check(
  'mousemove uses hook event coordinates',
  /onMouseMove\(\(event\)[\s\S]{0,500}?hookPointer\(event\)/.test(main),
  'onMouseMove still uses the live cursor'
);

// 3. Click-through override must be cleared when the host is passivated.
check(
  'setPassive clears guide passthrough',
  /function setPassive[\s\S]{0,500}?mousePassthrough = false/.test(overlay),
  'setPassive() leaves mousePassthrough armed'
);

// 4. Every full overlay panel must keep the host interactive on game blur.
const panels = main.slice(main.indexOf('function nyxihPanelsOpen'), main.indexOf('function pointInWindow'));
for (const name of ['marketWindow', 'regexBuilderWindow', 'searchWindow', 'compareWindow']) {
  check(`nyxihPanelsOpen includes ${name}`, panels.includes(name), `${name} missing from nyxihPanelsOpen()`);
}

// 5. Forwarded moves must reassert hover, not only on surface change.
check(
  'forwarded mousemove reasserts hover',
  host.includes('now - lastHoverAssert > 40') && host.includes('window.nyxih.overlayHover?.()'),
  'overlay-host must reassert overlayHover while over a surface'
);

// 6. Renderer must not rebuild the whole view on timer ticks / duplicate nav.
check(
  'stopwatch ticks patch the clock',
  stopwatch.includes('export function patchClock') && app.includes('patchMiniClock(ctx)'),
  'Stopwatch timer ticks still rebuild the panel'
);
check(
  'setView is idempotent',
  /function setView\([^)]*force = false[^)]*\)[\s\S]{0,500}?ctx\.view === name/.test(app),
  'setView lacks the same-view early-out'
);
check(
  'boot does not block navigation on campaign data',
  /bindChrome\(\);[\s\S]{0,300}?setView\('mini'/.test(app) &&
    app.includes('Promise.allSettled'),
  'boot still awaits campaign/tracker before binding navigation'
);

// 7. The lens must always beat Helper click-through (the old i toggle is gone).
const lensIndex = main.indexOf('pointInWindow(iconWindow, cursor)');
const passthroughIndex = main.indexOf('if (guideClickThroughAt(cursor))');
check(
  'lens click is checked before Helper click-through',
  lensIndex !== -1 && passthroughIndex !== -1 && lensIndex < passthroughIndex,
  'Helper click-through is checked before the lens'
);
check(
  'lens drag is renderer-owned with pointer capture',
  read('src/renderer/js/icon.js').includes('setPointerCapture') &&
    read('src/renderer/js/icon.js').includes("iconDrag") &&
    main.includes('iconDrag:'),
  'S drag must not depend on the global hook delivering mousemoves'
);
check(
  'guide click-through is cached and not forwarded',
  main.includes('tasksClickThroughApplied') &&
    !main.includes('tasksWindow.setIgnoreMouseEvents(Boolean(state.tasksClickThrough)') &&
    !read('src/renderer/tasks.html').includes('tasks-drag'),
  'cursor flicker came from forwarding/toggling; the grip is redundant with title drag'
);

check(
  'native panels never assert topmost',
  !windowSource.includes('alwaysOnTop: true') && !windowSource.includes('setAlwaysOnTop(true'),
  'native windows must rely on game ownership only'
);
check(
  'native ownership is cleared without a game owner',
  main.includes('win.__nyxihOwnerHwnd') && main.includes('nativeOwnerWarnings'),
  'topmost must be cleared even before a game HWND exists'
);
check(
  'click-away settings are live before the outside-click return',
  main.includes('settingsStore.get().companion?.closeOnClickAway') &&
    main.includes('hideOnBlur !== false'),
  'click-away code must not be unreachable'
);
check(
  'native mode skips blocking overlay title lookup',
  main.includes('overlayHostEnabled && !overlay.isAttached()'),
  'findOverlayTitle must only run for the one-DOM host'
);
check(
  'all popup headers are draggable',
  ['timer.css', 'market.css', 'compare.css', 'regex-builder.css'].every((file) =>
    read(`src/renderer/styles/${file}`).includes('-webkit-app-region: drag')
  ),
  'timer/market/compare/regex-builder need a drag region'
);
{
  const searchCss = read('src/renderer/styles/search.css');
  const fieldsRule = (searchCss.match(/\.search-fields\s*\{[^}]*\}/) || [''])[0];
  check(
    'Trade Search title bar is fully draggable except its controls',
    searchCss.includes('-webkit-app-region: drag') &&
      fieldsRule.length > 0 &&
      !fieldsRule.includes('no-drag') &&
      /\.search-fields > \.live-search[\s\S]*?-webkit-app-region:\s*no-drag/.test(searchCss) &&
      searchCss.includes('.search-fields > .nyxih-select') &&
      searchCss.includes('.search-fields .nyxih-select-menu'),
    'the Search fields wrapper must not swallow the title bar drag region, and custom dropdowns must stay no-drag'
  );
}
{
  const marketCss = read('src/renderer/styles/market.css');
  const fieldsRule = (marketCss.match(/\.market-head-fields\s*\{[^}]*\}/) || [''])[0];
  check(
    'Market Info title bar is fully draggable except its controls',
    marketCss.includes('-webkit-app-region: drag') &&
      fieldsRule.length > 0 &&
      !fieldsRule.includes('no-drag') &&
      /\.market-head-fields > button[\s\S]*?-webkit-app-region:\s*no-drag/.test(marketCss) &&
      /\.window-btns > button[\s\S]*?-webkit-app-region:\s*no-drag/.test(marketCss),
    'Market head fields must not swallow the title bar drag region, and the top-bar buttons must stay no-drag'
  );
}
check(
  'app survives game-owned window destruction',
  main.includes('keeperWindow') &&
    main.includes('window-all-closed') &&
    main.includes('ensureCoreWindows()'),
  'keep an unowned window and recreate core panels after game exit'
);
check(
  'mini guide and S cannot overlap',
  main.includes('resolveLensGuideOverlap') &&
    main.includes('guideLensOverlapResolved') &&
    !main.includes('placeGuideToggle'),
  'lens must be pushed clear when the Helper covers it; no third i window remains'
);

check(
  'trade window allows local and remote item/currency icons',
  read('src/renderer/search.html').includes('nyxih-icon:') &&
    !read('src/renderer/search.html').includes("img-src 'self' data: https:;") &&
    read('src/main/trade/icon-store.js').includes('entry.image !== image') &&
    read('src/main/trade/icon-store.js').includes('{ at: Date.now(), image }') &&
    read('src/main/trade/icon-store.js').includes('isCached(cacheDir, iconKey(entry.id, { game }), entry.image)') &&
    read('test/icon-cache.test.mjs').includes('icon cache follows GGG image path') &&
    read('docs/ICON-CACHE.md').includes('SanguarResin.png') &&
    read('package.json').includes('test/icon-cache.test.mjs'),
  'search.html CSP must allow nyxih-icon:; cached icons must follow GGG image paths and refresh renamed art'
);
check(
  'stat filters show type badges and results load more explicitly',
  read('src/renderer/js/search.js').includes('stat-kind') &&
    read('src/renderer/js/search.js').includes('results-footer') &&
    read('src/renderer/js/search.js').includes('nyxih-select-search'),
  'trade UI needs searchable dropdowns, stat badges and load-more'
);
check(
  'Trade Search shows visible searching, sorting and load-more feedback',
  read('src/renderer/search.html').includes('id="search-activity"') &&
    read('src/renderer/search.html').includes('js/search-activity.js') &&
    read('src/renderer/search.html').indexOf('js/search-activity.js') <
      read('src/renderer/search.html').indexOf('js/search.js') &&
    read('src/renderer/js/search-activity.js').includes('Searching the trade site…') &&
    read('src/renderer/js/search-activity.js').includes('Loading more listings…') &&
    read('src/renderer/js/search.js').includes("startSearchActivity('search'") &&
    read('src/renderer/js/search.js').includes("startSearchActivity('sort'") &&
    read('src/renderer/js/search.js').includes("startSearchActivity('import'") &&
    read('src/renderer/js/search.js').includes("startSearchActivity('more'") &&
    read('src/renderer/js/search.js').includes("startSearchActivity('init'") &&
    read('src/renderer/js/search.js').includes('renderSearchLoading') &&
    read('src/renderer/js/search.js').includes('Waiting for the official trade site') &&
    read('src/renderer/js/search.js').includes('showSearchError') &&
    read('src/renderer/js/search.js').includes('restoreResultsAfterFailure') &&
    read('src/renderer/js/search.js').includes("note('Searching…')") === false &&
    read('src/renderer/styles/search.css').includes('@keyframes search-spin') &&
    read('src/renderer/styles/search.css').includes('.search-loading') &&
    read('src/renderer/styles/search.css').includes('.btn.is-busy::before') &&
    read('src/main/main.js').includes('searchFeedbackOk') &&
    read('test/search-feedback.test.mjs').includes('visible activity strip'),
  'slow trade requests must show a spinner, elapsed time and busy Search/Load more controls, and restore results on failure'
);
check(
  'PoE2 traps map to the official trade category',
  read('src/main/trade/categories.js').includes("Traps: 'weapon.trap'") &&
    read('src/main/trade/client.js').includes("if (/trap/.test(klass)) return 'weapon';"),
  'Trap items were returning unsupported-base from the price checker'
);
check(
  'price-check numerics are enlarged',
  read('src/renderer/styles/views.css').includes('width: 30px') &&
    read('src/renderer/styles/views.css').includes('font-size: 15px;') &&
    read('src/renderer/styles/views.css').includes('font-size: 24px;'),
  'price/currency numbers and MIN/MAX fields must be readable'
);
check(
  'price header keeps editable meta checkboxes (ilvl/sockets/Links) and wraps',
  read('src/renderer/js/views/price.js').includes('socket-check') &&
    read('src/renderer/js/views/price.js').includes('data-action="ilvl-filter"') &&
    read('src/renderer/js/views/price.js').includes('data-action="socket-filter"') &&
    read('src/renderer/js/views/price.js').includes('data-action="links-filter"') &&
    read('src/renderer/js/views/price.js').includes('<svg class="icon"><use href="#i-check" /></svg>') &&
    read('src/renderer/js/views/price.js').includes('inline-toggle') === false &&
    read('src/renderer/js/views/price.js').includes('granted-check') === false &&
    read('src/renderer/js/views/price.js').includes('granted-skill-label') &&
    !read('src/renderer/js/views/price.js').includes('filter-top-price') &&
    !read('src/renderer/js/views/price.js').includes('priceSummaryHtml') &&
    read('src/renderer/styles/views.css').includes('text-overflow: clip'),
  'ilvl/sockets/Links carry proper small checkboxes; granted skill is a small muted line; subtitle wraps'
);
check(
  'price popup uses one base text size with title and bulk Value exceptions',
  read('src/renderer/styles/views.css').includes('--price-text: 13px') &&
    read('src/renderer/styles/views.css').includes('.popup-shell .item-title') &&
    read('src/renderer/styles/views.css').includes('font-size: 16px !important') &&
    read('src/renderer/styles/views.css').includes('not(.item-price):not(.item-price *)') &&
    read('src/renderer/styles/views.css').includes('.popup-shell .currency-side .item-price strong') &&
    read('src/renderer/styles/views.css').includes('font-size: 19px;'),
  'universal 13px text with the item title and the bulk Value line larger'
);
check(
  'price window is fixed-size again',
  !read('src/main/window.js').includes('__priceUserSized') &&
    read('src/main/window.js').includes('const PRICE = { width: 520'),
  'price popup must stay fixed-size to avoid open resize vibration'
);
check(
  'stats/base toggle is centered and light-weight',
  read('src/renderer/styles/views.css').includes('.popup-shell .mode-option') &&
    read('src/renderer/styles/views.css').includes('font-weight: 300'),
  'mode toggle text must be centered and normal-weight'
);
check(
  'price popup settles fit and ownership before showing',
  read('src/renderer/js/price-window.js').includes('150') &&
    read('src/main/main.js').includes('ensureNativeOwnership(win)') &&
    read('src/main/main.js').includes('win.setSkipTaskbar(true)'),
  'resizable price popup must fit while hidden and be game-owned before reveal'
);
check(
  'trade and market panels are game-owned before showing',
  read('src/main/main.js').includes('async function showNativeGameWindow') &&
    read('src/main/main.js').includes('await showNativeGameWindow(searchWindow)') &&
    read('src/main/main.js').includes('await showNativeGameWindow(marketWindow)'),
  'taskbar flash: own the panel before its first visible frame'
);
check(
  'lens defaults to the middle-left edge',
  read('src/main/window.js').includes('x: 16,') &&
    read('src/main/window.js').includes('Math.round((area.height - ICON_SIZE) / 2)') &&
    read('src/main/window-placement.js').includes('area.x + offset.x') &&
    read('src/main/main.js').includes('ensureLensPlacementMigration'),
  'the S lens must open at the middle-left edge, not over the mana bar'
);
check(
  'price check warms metadata at startup',
  read('src/main/main.js').includes('schedulePriceWarmup') &&
    read('src/main/trade/client.js').includes('warmPriceData') &&
    read('src/main/trade/client.js').includes("parallel: true"),
  'prewarm trade stats/items/matrix and fetch listing chunks together'
);
check(
  'market tool is named Market Info',
  read('src/renderer/js/views/market.js').includes('<strong>Market Info</strong>') &&
    !read('src/renderer/js/views/market.js').includes('Market Exchange'),
  'Market Exchange was a misleading name'
);
check(
  'product identity is Nyxih everywhere current',
  read('package.json').includes('"name": "nyxih"') &&
    read('package.json').includes('"productName": "Nyxih"') &&
    read('package.json').includes('"appId": "net.nyxih.overlay"') &&
    read('package.json').includes('"repo": "nyxih"') &&
    read('src/renderer/icon.html').includes('./assets/nyxih-logo.png') &&
    read('src/renderer/index.html').includes('./assets/nyxih-logo.png') &&
    read('src/renderer/index.html').includes('./assets/div.png') &&
    read('src/renderer/js/views/settings.js').includes('./assets/nyxih-banner.png'),
  'package/app identity, repo, lens mark, divider and About banner must be Nyxih'
);
check(
  'old IPC namespace is gone',
  !read('src/main/ipc.js').includes("'sarn:") &&
    !read('src/preload/preload.js').includes("'sarn:") &&
    read('src/preload/preload.js').includes("'nyxih:get-state'"),
  'IPC channels must use the nyxih namespace after the clean rename'
);
check(
  'Path of Exile Sarn place names are preserved',
  read('data/poe1-campaign.json').includes('The Sarn Encampment') &&
    read('data/poe1-campaign.json').includes('The City of Sarn') &&
    !read('data/poe1-campaign.json').includes('Nyxih Encampment'),
  'game lore (Sarn Encampment / City of Sarn) must not be renamed'
);
check(
  'every secondary window uses the N brand mark',
  ['market.html', 'note.html', 'search.html', 'regex-builder.html'].every((file) =>
    read(`src/renderer/${file}`).includes('./assets/nyxih-logo.png')
  ) &&
    !read('src/renderer/market.html').includes('>S<') &&
    !read('src/renderer/note.html').includes('>S<') &&
    !read('src/renderer/search.html').includes('>S<') &&
    !read('src/renderer/regex-builder.html').includes('>.*<'),
  'Trade Search, Market Info, Note and Regex Builder must show the N logo'
);
check(
  'lens raises the Companion when another panel has focus',
  read('src/main/main.js').includes('otherPanelFocused') &&
    read('src/main/main.js').includes('noteLensOk') &&
    read('src/main/main.js').includes('brandLogosOk') &&
    read('src/main/main.js').includes('dividerOk'),
  'a focused Note must not make N toggle the Companion off behind it'
);
check(
  'brand divider is full-width in every window header',
  ['search.html', 'market.html', 'note.html', 'regex-builder.html', 'compare.html'].every((file) =>
    read(`src/renderer/${file}`).includes('class="brand-rule"')
  ) &&
    read('src/renderer/styles/tokens.css').includes('.brand-rule') &&
    read('src/renderer/styles/base.css').includes('width: 100%') &&
    read('src/renderer/index.html').includes('topbar-rule'),
  'Companion and secondary windows must use the full-width gradient rule'
);
check(
  'tray Exit has a guarded quit path',
  read('src/main/main.js').includes('function quitNyxih') &&
    read('src/main/main.js').includes("onExit: () => quitNyxih('tray')") &&
    read('src/main/main.js').includes('app.exit(exitCode)') &&
    read('src/main/ipc.js').includes("'nyxih:app:quit'"),
  'Exit must close windows and force exit if Electron quit stalls'
);
check(
  'Open in trade builds type-aware local stat queries',
  read('src/main/trade/client.js').includes('function listingQueryFilters') &&
    read('src/main/trade/client.js').includes('preferLocalStat(') &&
    read('src/main/trade/client.js').includes('tradeStatRolls(') &&
    read('src/main/trade/stats.js').includes('localTwinFor(') &&
    read('src/main/trade/client.js').includes("itemClass: parsedItem?.itemClass"),
  'listing queries must resolve local twins, keep stat types and omit numberless values'
);
check(
  'option stats keep their full |N stat id in every search path (price, Trade Search, listing queries, imports and the editor)',
  (() => {
    const query = read('src/main/trade/query.js');
    const service = read('src/main/trade/search-service.js');
    const client = read('src/main/trade/client.js');
    const search = read('src/renderer/js/search.js');
    const importer = read('src/renderer/js/search-import.js');
    const listingTest = read('test/listing-trade.test.mjs');
    const importTest = read('test/search-import.test.mjs');
    return (
      // Price Check / Open in trade: makeStatEntry keeps "stat|N" untouched, adds
      // no numeric roll and never converts to base id + value.option.
      query.includes('const makeStatEntry = (filter, id = filter.id) => {') &&
      !query.includes("if (String(id).includes('|')) {") &&
      !query.includes('return { id: String(id), disabled: false, hide: false };') &&
      query.includes('value: { option }') === false &&
      // Trade Search: statFilter keeps the full option-qualified id, and every
      // group type (AND/NOT/COUNT/IF/WEIGHTED SUM) goes through it.
      service.includes("function statFilter(stat, groupType = 'and') {") &&
      service.includes("if (rawId.includes('|')) {") &&
      service.includes('return { id: rawId, disabled, hide: false };') &&
      service.includes('function buildStatGroup(group)') &&
      service.includes('for (const stat of Array.isArray(group.filters) ? group.filters : []) {') &&
      // Listing queries / Open in trade: full id, empty value object.
      client.includes("if (String(id).includes('|')) {") &&
      client.includes('filterValue.option = option') === false &&
      client.includes('filters.push({ id, disabled: false, hide: false, ...(Object.keys(filterValue).length ? { value: filterValue } : {}) });') &&
      // Renderer: option rows render as fixed options with no min/max inputs.
      search.includes("const isOption = String(stat.id || '').includes('|');") &&
      search.includes('This stat is a fixed option; no roll value is sent') &&
      search.includes("const values = isOption") &&
      // Import: legacy base id + value.option is normalised to the full pipe id,
      // while already-qualified ids round-trip unchanged.
      importer.includes('const optionId = `${id}|${option}`;') &&
      importer.includes('stat = { id: optionId,') &&
      importer.includes("if (raw.option !== undefined && raw.option !== null && raw.option !== '') {") &&
      // Lead-owned tests pin the real paths: price/listing, Trade Search and import.
      listingTest.includes('price query keeps option ids as the full GGG stat id') &&
      listingTest.includes('Open in trade keeps option stats as full ids without min/max values') &&
      listingTest.includes("assert.equal(filters[0].id, 'explicit.stat_choice|2');") &&
      listingTest.includes('Trade Search keeps option ids and normal min/max') &&
      listingTest.includes("id: 'explicit.stat_3891355829|1',") &&
      importTest.includes("id: 'explicit.stat_opt|2', disabled: false, hide: false") &&
      importTest.includes('explicit.stat_2891184298|3') &&
      read('docs/FEATURES.md').includes('option stats use full `|N` ids')
    );
  })(),
  'option stats (explicit.stat_...|N) must keep the full GGG id through price checks, listing queries, Trade Search, imports and the editor; the old base-id + value.option form returned zero listings for stats like Prism of Belief skill choices'
);
check(
  'stat-handling audit is documented and reproducible',
  read('docs/STAT-HANDLING-AUDIT.md').includes('Live proof') &&
    read('scripts/audit-stat-mapping.mjs').includes('local preference matches every real local stat') &&
    read('package.json').includes('audit:stats'),
  'the stat audit and its offline checker must stay in the repo'
);
check(
  'Companion close button is a normal topbar control',
  read('src/renderer/index.html').includes('window-close-inline') &&
    !read('src/renderer/index.html').includes('class="window-close"') &&
    !read('src/renderer/index.html').includes('id="btn-pin"'),
  'the absolute close button could be swallowed by the drag region'
);
check(
  'trade stat labels use trade-site chip design',
  read('src/renderer/styles/search.css').includes('font-variant: small-caps') &&
    read('src/renderer/styles/search.css').includes('.kind-fractured'),
  'stat/mod type labels should look like the trade-site labels'
);
check(
  'all window themes are wired through the shared 16-theme resolver, matte roles and Compare',
  (() => {
    const tokens = read('src/renderer/styles/tokens.css');
    const shared = read('src/shared/themes.js');
    const preload = read('src/preload/preload.js');
    const settings = read('src/main/settings.js');
    const settingsView = read('src/renderer/js/views/settings.js');
    const compareCss = read('src/renderer/styles/compare.css');
    return (
      tokens.includes('--brass: #a99c80') &&
        tokens.includes('--title: #e5e1d8') &&
        tokens.includes('--button-bg: #476c90') &&
        tokens.includes('--poe-mod-explicit: #8c8ce8') &&
        !tokens.includes('brand-rule-filter') &&
        !shared.includes('brand-rule-filter') &&
        ['samaritan', 'paper', 'porcelain', 'sage', 'frost', 'blue', 'graphite', 'noir', 'brass', 'wraeclast', 'amethyst', 'ember', 'forest', 'copper', 'wine'].every(
          (theme) => shared.includes(`id: '${theme}'`)
        ) &&
        shared.includes('const ROLES = [') &&
        shared.includes('function resolveTheme(') &&
        // Settings validation and migration use the shared catalogue.
        settings.includes("const ThemeKit = require('../shared/themes.js');") &&
        settings.includes('ThemeKit.THEME_IDS.includes(patch.ui.theme)') &&
        settings.includes('cache.ui.theme = ThemeKit.migrateThemeId(cache.ui?.theme);') &&
        settings.includes('cache.ui.themeRoles = ThemeKit.normalizeThemeRoles(cache.ui?.themeRoles, cache.ui.theme);') &&
        !settings.includes('customColor:') &&
        // Appearance has 15 cards + four matte role rows, no colour picker.
        settingsView.includes('const ThemeKit = globalThis.NyxihThemes;') &&
        settingsView.includes('data-role-color=') &&
        settingsView.includes('data-role-intensity=') &&
        settingsView.includes('<details class="appearance-disclosure"') &&
        settingsView.includes('ctx.appearanceOpen') &&
        settingsView.includes('<details class="theme-customizer"') &&
        settingsView.includes('data-theme-customizer-summary') &&
        settingsView.includes('customizer.open = false') &&
        read('src/renderer/js/app.js').includes("if (name === 'settings') ctx.appearanceOpen = false;") &&
        settingsView.includes("ctx.save({ ui: { theme: nextTheme, themeRoles: {} } })") &&
        !settingsView.includes('type="color"') &&
        !settingsView.includes('customColor') &&
        // Preload applies resolved vars/classes from the state snapshot.
        preload.includes('const resolved = state?.theme;') &&
        preload.includes('root.dataset.theme = resolved.id;') &&
        preload.includes('root.dataset.mode = resolved.mode;') &&
        preload.includes('for (const [name, value] of Object.entries(resolved.vars)) root.style.setProperty(name, value);') &&
        preload.includes("document.body.classList.toggle('theme-light', resolved.mode === 'light');") &&
        // Compare reads the shared tokens so it follows the active theme.
        compareCss.includes('var(--glass)') &&
        compareCss.includes('var(--surface-glow)') &&
        compareCss.includes('var(--stroke-strong)') &&
        read('docs/FEATURES.md').includes('Themes (0.110.0)') &&
        read('docs/FEATURES.md').includes('Samaritan') &&
        read('docs/FEATURES.md').includes('the **rail footer** below Settings') &&
        read('docs/FEATURES.md').includes('neutral hover') &&
        read('docs/THEMES.md').includes('16 themes') &&
        read('test/theme.test.mjs').includes('theme catalogue has 16 premade themes') &&
        read('test/theme.test.mjs').includes('matte role overrides blend toward selected palette colours')
    );
  })(),
  'theme tokens, the shared 16-theme resolver, matte role validation, preload application, the Appearance cards/role controls and Compare token usage must stay in sync'
);
check(
  'theme changes broadcast live to mini windows and startup smoke verifies every current theme and role override',
  read('src/main/ipc.js').includes('ctx.broadcast?.()') &&
    read('src/renderer/regex-palette.html').includes('./styles/tokens.css') &&
    read('src/main/main.js').includes("theme: 'amethyst', themeRoles: {}") &&
    read('src/main/main.js').includes("document.body.classList.contains('theme-amethyst')") &&
    read('src/main/main.js').includes("getPropertyValue('--bg').trim() === '#08070b'") &&
    read('src/main/main.js').includes("capture(compareWindow, 'compare-amethyst')") &&
    read('src/main/main.js').includes('for (const theme of ThemeKit.THEME_IDS)') &&
    read('src/main/main.js').includes("ui: { theme: 'samaritan', themeRoles: roleOverrides }") &&
    read('src/main/main.js').includes('themeWiringOk') &&
    read('src/main/main.js').includes('compareThemeOk') &&
    read('src/main/main.js').includes('themeVariantsOk') &&
    read('src/main/main.js').includes('themeRoleOk') &&
    read('src/main/main.js').includes('appearanceUiOk') &&
    read('src/main/main.js').includes('themeUiClickOk') &&
    read('src/main/main.js').includes('data-theme-customizer-summary') &&
    read('src/main/main.js').includes('customizerOpen === false') &&
    read('src/main/main.js').includes('settings-appearance-closed') &&
    read('src/main/main.js').includes('appearance-disclosure > summary') &&
    read('src/main/main.js').includes('appearanceOpen === false') &&
    read('src/main/main.js').includes('afterThemePick') &&
    read('src/main/main.js').includes('theme-ivory') === false &&
    read('src/main/main.js').includes('compare-ivory') === false &&
    read('src/main/main.js').includes('#e9e5df') === false,
  'settings save must broadcast state; mini regex palette must use theme tokens; startup smoke must switch to Amethyst, verify Compare inherits it, cycle all 16 themes, exercise matte role overrides and the Appearance controls'
);
check(
  'uniques mark all resolved stats and widen price-aware when a combo is absent',
  (() => {
    const client = read('src/main/trade/client.js');
    const priceView = read('src/renderer/js/views/price.js');
    const modQueryTest = read('test/mod-query.test.mjs');
    const poe1PricingTest = read('test/poe1-pricing.test.mjs');
    const priceRelaxTest = read('test/price-relax.test.mjs');
    return (
      // Rows are identified by key, not stat id: PoE2 hybrid/pure pairs can share
      // one stat id. Every resolved unique row is ticked in both games,
      // including fixed/implicit/presence and skill rows.
      client.includes('function groupKey(group)') &&
      client.includes("return (group && (group.key || group.id)) || '';") &&
      client.includes('grouped.map(groupKey)') &&
      client.includes('grouped.map((group) => group.id)') === false &&
      client.includes("item.rarity === 'unique'") &&
      client.includes('function selectUniqueDefaultIds') &&
      client.includes('return withCharmSlotDefaults(grouped.map(groupKey), grouped);') &&
      client.includes("if (enabledIds === undefined && baseMode !== true && item.rarity === 'unique')") &&
      client.includes('selectUniqueDefaultIds(grouped, item, { isBaseImplicit })') &&
      client.includes('function poe2UnrevealedModifierGroups(item, stats)') &&
      client.includes('isUnrevealedCountGroup(group)') &&
      read('src/renderer/js/views/price.js').includes('Unrevealed Prefix Modifiers') === false &&
      read('src/renderer/js/views/price.js').includes('not in known unique pool') === false &&
      client.includes('const fixed = () => false;') &&
      client.includes('fixedUnique') === false &&
      // PoE2 explicit stats that GGG sums (pure + hybrid increased Physical
      // Damage) collapse into one pseudo-styled row keyed by the real stat id;
      // the displayed roll is the sum and the query sends one stat filter.
      client.includes('function canAggregateExplicitStat(mod, stat') &&
      client.includes('aggregatedExplicit: aggregateExplicit') &&
      client.includes('function aggregateExplicitDisplay(group)') &&
      client.includes('group.pseudo = true;') &&
      client.includes('aggregateExplicitDisplay(group)') &&
      client.includes('aggregateExplicit ? stat.id :') &&
      client.includes('${stat.id}#${explicitIndex++}') &&
      // Widening: uniqueRelaxationGroups keeps every presence/numberless line and
      // stable numeric roll, drops random choice-pool numeric rolls, and never
      // drops exact +level rolls. Fallbacks keep base specs/corruption implicits
      // and stop forcing Twice Corrupted when a corruption implicit is dropped.
      client.includes('function uniqueRelaxationGroups(groups)') &&
      client.includes('const stableNumeric = numeric.filter((group) => !group.choice);') &&
      client.includes('const exact = groups.filter((group) => isExactPinnedGroup(group));') &&
      client.includes('const ids = new Set([...list, ...exact].map(groupKey));') &&
      client.includes('uniqueStatsRelaxed = true') &&
      client.includes('const uniqueFallbackCandidates = () => {') &&
      client.includes('baseSpecs') &&
      client.includes('const corruptGroupIds = new Set(corruptImplicitGroups.map(groupKey));') &&
      client.includes('add(groups.filter((group) => !corruptGroupIds.has(groupKey(group))));') &&
      // Variant/choice classification and preservation on the UI side.
      read('src/main/data/matrix/engine.js').includes('choice: !isVersionRow && variantCount > 1') &&
      read('src/main/data/matrix/engine.js').includes('versionVariantIds') &&
      read('src/main/trade/item-parser.js').includes('unaffected') &&
      priceView.includes('stats relaxed') &&
      priceView.includes('stat-tier-choice') === false &&
      // Tests pin the intent: every unique mod ticked (incl. numberless choice
      // pool), fallback keeps presence/stable rolls, hybrid aggregation, widened
      // rows stay visible without a warning paragraph.
      poe1PricingTest.includes('unique price check exposes and ticks every modifier row, including ordinary base implicits and fixed stats') &&
      read('test/unique-modifier-visibility.test.mjs').includes('Raven-Touched') &&
      poe1PricingTest.includes('twice-corrupted unique marks and selects its corruption implicits') &&
      poe1PricingTest.includes('unique fallback keeps presence and stable rolls, dropping random choice-pool rolls') &&
      modQueryTest.includes('PoE2 sums pure and hybrid increased Physical Damage into one explicit stat filter') &&
      modQueryTest.includes('PoE2 keeps the hybrid accuracy part as its own row with its own roll') &&
      modQueryTest.includes('PoE1 uses the total increased Physical Damage pseudo stat for hybrid pairs') &&
      priceRelaxTest.includes('widened unique results keep the ticked row visible without a warning paragraph') &&
      read('docs/FEATURES.md').includes('Hybrid stats + user-requested default ticks (0.108.4; 1.0.1260)')
    );
  })(),
  'unique filters must tick every modifier row, expose unrevealed prefix/suffix counts, classify variants, aggregate PoE2 pure+hybrid stats by key and preserve presence/stable/exact-level rows when widening'
);
check(
  'corruption states are labelled, auto-ticked and queried correctly',
  read('src/main/trade/client.js').includes("mod.label = 'corrupted'") &&
    read('src/main/trade/client.js').includes('twiceCorruptedOnly') &&
    read('src/main/trade/query.js').includes('twice_corrupted = { option: \'false\' }') &&
    read('src/renderer/js/views/price.js').includes('corrupted-mod-list') &&
    read('src/renderer/js/views/price.js').includes('function displayLabel') &&
    read('src/renderer/js/views/price.js').includes('twice corrupted'),
  'corrupt implicits need C/I badges, a section, default ticks and single/twice query semantics'
);
check(
  'corruption defaults follow item kind and corrupted outcomes are uncheckable mods',
  read('src/main/trade/client.js').includes('function defaultCorruptedOnly') &&
    read('src/main/trade/client.js').includes("rarity === 'unique' || rarity === 'gem'") &&
    read('src/main/trade/client.js').includes('function twiceCorruptedQueryFlag') &&
    read('src/main/ipc.js').includes("typeof payload.corruptedOnly === 'boolean'") &&
    read('src/main/trade/item-parser.js').includes('corruptedImplicitBlock') &&
    read('src/main/trade/item-parser.js').includes('knownPoe1Mod') &&
    read('src/main/trade/item-parser.js').includes('item.corrupted && implicitSection && !advanced') &&
    read('src/main/trade/client.js').includes('baseImplicitTexts') &&
    read('src/main/data/matrix/engine.js').includes('baseImplicitTexts(name)') &&
    read('test/poe1-pricing.test.mjs').includes('corrupted market defaults follow item kind') &&
    read('test/poe1-pricing.test.mjs').includes('rare corrupted gear marks its corruption outcome without forcing corrupted-only'),
  'unique/gem corrupted=only by default; rares not forced; corrupt outcomes auto-tick, label and uncheck'
);
check(
  'unidentified items search unidentified listings only',
  read('src/main/trade/query.js').includes('if (item.unidentified)') &&
    read('src/main/trade/query.js').includes("misc.identified = { option: 'false' }") &&
    read('src/main/trade/client.js').includes("if (item.unidentified) misc.identified = { option: 'false' }") &&
    read('src/main/trade/client.js').includes('!item.unidentified && isClusterJewel(item)') &&
    read('src/main/trade/cluster.js').includes('if (item.unidentified) miscFilters.identified') &&
    read('test/poe1-pricing.test.mjs').includes('unidentified items always search unidentified listings only'),
  'regular, gem, map and cluster-jewel paths must all force identified=false for unidentified items'
);
check(
  'unidentified uniques resolve their fixed unique name (auto or chooser)',
  read('src/main/data/matrix/engine.js').includes('unidentifiedUniqueCandidates(name)') &&
    read('src/main/trade/client.js').includes('unidentifiedUniqueCandidates = getMatrixEngine(game).unidentifiedUniqueCandidates') &&
    read('src/main/trade/client.js').includes('needsUnique: true') &&
    read('src/main/trade/client.js').includes('item.uniqueNameKnown = true') &&
    read('src/main/trade/query.js').includes('looksLikeBase') &&
    read('src/main/ipc.js').includes('payload.uniqueName') &&
    read('src/renderer/js/price-window.js').includes('pickUnique') &&
    read('src/renderer/js/views/price.js').includes('unique-choice-card') &&
    read('test/poe1-pricing.test.mjs').includes('unidentified uniques resolve their fixed unique name'),
  'unidentified unique name must be sent when known (auto from base or user pick), not suppressed'
);
check(
  'campaign guide carries the researched PoE1/PoE2 leveling tips',
  read('src/renderer/js/views/feed.js').includes('levelingTipsCard') &&
    read('src/renderer/js/views/feed.js').includes('24 if all bandits killed') &&
    read('src/renderer/js/views/feed.js').includes('+30/+30/+40') &&
    read('src/renderer/js/guide-tips.js').includes('Trial of the Sekhemas') &&
    read('src/renderer/js/guide-tips.js').includes('Alira +15% all res') &&
    read('src/renderer/js/guide-tips.js').includes('1.0 campaign reminders') &&
    read('src/renderer/js/guide-tips.js').includes('Resistances & level gates') &&
    read('src/renderer/js/guide-tips.js').includes('Runeforging at the Verisium Anvil') &&
    read('src/renderer/js/guide-tips.js').includes('Not every unique has a Runeforging outcome yet') &&
    !read('src/renderer/js/guide-tips.js').includes('Endgame, maps & Conquerors') &&
    !read('src/renderer/js/guide-tips.js').includes('Blood Marked') &&
    read('src/renderer/js/guide-tips.js').includes('3.30-era reminders') &&
    read('src/renderer/js/guide-tips.js').includes('Weapons, flasks & links') &&
    read('src/renderer/js/guide-tips.js').includes('Crafting, vendors & loot') &&
    read('src/renderer/js/guide-tips.js').includes('Safe XP rule: full XP while the area is within floor(3 + character level / 16) levels') &&
    read('src/renderer/js/guide-tips.js').includes('Since 3.27 the town caster/jewellery vendor identifies everything') &&
    read('src/renderer/js/guide-tips.js').includes('Since 3.27 act vendors respec passive points for gold') &&
    read('src/renderer/js/guide-tips.js').includes('Since 3.29 any gem fits any socket regardless of colour') &&
    read('src/renderer/js/guide-tips.js').includes('Covens league: clear covenite packs') &&
    !read('src/renderer/js/guide-tips.js').includes('3.30 vendor/currency changes') &&
    read('src/renderer/js/guide-tips.js').includes('Act rewards to grab') &&
    read('data/poe1-act-steps.json').includes('Plan your bandit choice') &&
    read('data/poe1-act-steps.json').includes('Run the Labyrinth when ready') &&
    read('data/poe2-campaign.json').includes('Defeat The Beast') &&
    read('data/poe2-campaign.json').includes('"patch1_0_0c"') &&
    read('docs/POE2-1.0.0c-RESEARCH.md').includes('Runeforging outcomes') &&
    read('test/guide-tips.test.mjs').includes('PoE2 leveling tips stay general and do not carry patch-note/endgame change bullets') &&
    read('test/guide-tips.test.mjs').includes('PoE1 tips cover general weapons, recipes and act rewards for parity') &&
    read('test/guide-tips.test.mjs').includes('PoE2 Acts 4-6 carry verified 1.0 guidance'),
  'PoE1 bandit/trial/points tips and PoE2 campaign tips + Act 5-6 steps must render'
);
check(
  'PoE1 map regex uses current Map (Tier N), correct thresholds and Atlas Drops',
  read('src/renderer/js/regex-core.js').includes("base: 'Map \\\\(Tier'") &&
    read('src/renderer/js/regex-core.js').includes('Monster Pack Size: \\\\+') &&
    read('src/renderer/js/regex-core.js').includes('Item Rarity: \\\\+') &&
    read('src/renderer/js/regex-core.js').includes('Atlas Drops|Item Quantity') &&
    read('src/renderer/js/regex-core.js').includes('rarity: ${') &&
    read('src/renderer/js/regex-builder-window.js').includes('POE1_CATEGORIES') &&
    read('src/renderer/js/regex-builder-window.js').includes('id="rb-game-label"') === false &&
    read('src/renderer/regex-builder.html').includes('id="rb-game-label"') &&
    read('test/poe1-regex.test.mjs').includes('100%+ rolls'),
  'PoE1 maps must not use Waystone/old two-digit thresholds or bare Map'
);
check(
  'PoE1/PoE2 regex builder matches the online maps/logbooks/heist/vendor feature set',
  read('src/renderer/js/regex-core.js').includes('qualityMin') &&
    read('src/renderer/js/regex-core.js').includes("label: 'Expedition Logbooks'") &&
    read('src/renderer/js/regex-core.js').includes("label: 'Invitations'") &&
    read('src/renderer/js/regex-core.js').includes("label: 'Heist Contracts'") &&
    read('src/renderer/js/regex-core.js').includes("label: 'Vendor search'") &&
    read('src/renderer/js/regex-core.js').includes('generateAvoidRegex') &&
    read('src/renderer/js/regex-core.js').includes('!${selected.map') &&
    read('src/renderer/js/regex-core.js').includes('LOGBOOK_FACTIONS') &&
    read('src/renderer/js/regex-core.js').includes('QUICK_AVOID') &&
    read('src/renderer/js/regex-core.js').includes('socketPattern') &&
    read('src/renderer/js/regex-core.js').includes('More Maps') &&
    read('src/renderer/js/regex-core.js').includes('Converts to Scarab') &&
    read('src/renderer/js/regex-core.js').includes('nightmare') &&
    read('src/renderer/js/regex-core.js').includes('explosiveRadiusMin') &&
    read('src/renderer/js/regex-affixes-poe1.js').includes('Rare Monsters have Elemental Thorns') &&
    read('src/renderer/js/regex-affixes-poe1.js').includes('"name": "map"') &&
    read('src/renderer/js/regex-affixes-poe1.js').includes('"name": "logbook"') &&
    read('src/renderer/js/regex-affixes-poe1.js').includes('"name": "heist"') &&
    read('src/renderer/js/regex-affixes-poe1.js').includes('"t17": true') &&
    read('src/renderer/js/regex-affixes-poe1.js').includes('Medved') &&
    read('src/renderer/js/regex-affixes-poe2.js').includes('"name": "waystone"') &&
    read('src/renderer/js/regex-affixes-poe2.js').includes('"name": "tablet"') &&
    read('src/renderer/js/regex-builder-window.js').includes('POE1_AFFIXES') &&
    read('src/renderer/js/regex-builder-window.js').includes('POE2_AFFIXES') &&
    read('src/renderer/js/regex-builder-window.js').includes('LOGBOOK_FACTIONS') &&
    read('src/renderer/js/regex-builder-window.js').includes('affixTokensFor') &&
    read('src/renderer/js/regex-builder-window.js').includes('data-quick-avoid') &&
    read('src/renderer/js/regex-builder-window.js').includes('rb-hide-t17') &&
    read('src/renderer/js/regex-builder-window.js').includes('rb-seg-avoid') &&
    read('src/renderer/js/regex-builder-window.js').includes('data-socket') &&
    read('src/renderer/js/regex-builder-window.js').includes("data-core=\"unidentified\"") &&
    read('test/poe1-regex.test.mjs').includes('PoE1 avoid modifiers generate quoted !hide terms') &&
    read('test/poe1-regex.test.mjs').includes('PoE1 logbook builder filters implicit rolls') &&
    read('test/regex-parity.test.mjs').includes('full modifier lists are loaded') &&
    read('test/regex-parity.test.mjs').includes('Nightmare/T17'),
  'PoE1/PoE2 builder must expose full online mod pools, Want/Avoid, T17, sockets, logbooks, heist and vendor'
);
check(
  'search keeps user ticks, uses the item context and supersedes automatic checks',
  (() => {
    const client = read('src/main/trade/client.js');
    const priceWindow = read('src/renderer/js/price-window.js');
    const priceView = read('src/renderer/js/views/price.js');
    return (
      // User ticks travel as row keys (hybrid/pure pairs can share a stat id):
      // filters carry key, specs carry key, and applied flags/values resolve by
      // spec.key || spec.id then filter.key || filter.id.
      client.includes('filterRelaxationInfo') &&
      client.includes('function applyAppliedFilterValues(filters, appliedSpecs)') &&
      client.includes('const specKeyOf = (spec) => spec.key || spec.id;') &&
      client.includes('const appliedIds = new Set(specs.map(specKeyOf));') &&
      client.includes('const filterKeyOf = (filter) => filter.key || filter.id;') &&
      client.includes('const key = filter.key || filter.id;') &&
      client.includes('filter.applied = appliedIds.has(key);') &&
      client.includes('filter.applied = appliedIds.has(filter.id)') === false &&
      client.includes('id: filterKeyOf(filter),') &&
      client.includes('key: groupKey(group),') &&
      client.includes('(specs || []).map((spec) => spec.key || spec.id)') &&
      client.includes('enabledIds.includes(groupKey(group))') &&
      // Renderer sends/uses the same keys for enabled rows, mins/maxs and applied
      // flags, and the trade view resolves the row by key too.
      priceWindow.includes('filter.key || filter.id') &&
      priceWindow.includes('ctx.enabledIds = result.filters.filter((filter) => filter.enabled).map((filter) => filter.key || filter.id);') &&
      priceView.includes('const fid = filter.key || filter.id;') &&
      priceView.includes('ctx.enabledIds') &&
      // Explicit Search supersedes automatic checks; a pending auto-check never
      // swallows the user's Search click.
      client.includes('!exactSelection &&') &&
      read('src/main/ipc.js').includes('payload.exactSelection') &&
      priceView.includes('exactSelection: exactSelection === true') &&
      priceWindow.includes('priceCheckSelectionPayload(ctx, { requestId, exactSelection })') &&
      priceWindow.includes('runCheck({ exactSelection: true })') &&
      priceWindow.includes('!checkInFlight &&') === false &&
      priceWindow.includes('checkInFlight && !force && !exactSelection') &&
      priceWindow.includes('runCheck({ exactSelection: true, force: true })') &&
      // Widening explains unapplied rows without changing the user's ticks; no
      // warning paragraph and no "not applied" label.
      client.includes('relaxedFilters') &&
      client.includes('baseSpecs') &&
      client.includes('const uniqueFallbackCandidates = () => {') &&
      client.includes('twiceCorruptedForSpecs') &&
      client.includes('searchOptionsForSpecs') &&
      priceView.includes('relax-note') === false &&
      priceView.includes('not applied') === false &&
      read('src/main/trade/stats.js').includes('contextualStatHash') &&
      read('src/main/data/matrix/engine.js').includes('textMatchedStats') &&
      read('src/main/ipc.js').includes('detectItemGame') === false &&
      read('src/main/ipc.js').includes('switchGame') === false &&
      // Tests pin the intent: user ticks survive widening/unchecking; duplicate
      // stats use item context; corruption fallback keeps Twice Corrupted honest;
      // valuable defaults follow the user-requested T5-or-better policy.
      read('test/price-relax.test.mjs').includes('widened searches explain unapplied rows without changing ticks') &&
      read('test/price-relax.test.mjs').includes('without a warning paragraph') &&
      read('test/corrupted-unique-rolls.test.mjs').includes('These boxes keep the item’s rolled values') &&
      read('test/corrupted-unique-rolls.test.mjs').includes('assert.deepEqual(filters.map((filter) => filter.applied), [true, true, true])') &&
      read('test/poe1-pricing.test.mjs').includes('the user can untick a corruption outcome') &&
      read('test/poe1-pricing.test.mjs').includes('fallback without one does not force Twice Corrupted') &&
      read('test/poe2-stats.test.mjs').includes('duplicate "#% more Spell Damage"') &&
      read('test/price-defaults.test.mjs').includes('PoE2 pseudo defaults tick Tier 5-or-better valuable rolls, including added damage only at Tier 5 or better') &&
      read('test/price-defaults.test.mjs').includes('reference defaults enable only the always-on pseudo totals') &&
      read('docs/FEATURES.md').includes('auto-check **T5 or better (T5–T0)** valuable explicit rolls')
    );
  })(),
  'explicit Search must supersede auto-checks; ticks, applied flags and default ticks use row keys (spec.key || spec.id / filter.key || filter.id); duplicate stats use item context; corruption fallback keeps Twice Corrupted consistent'
);
check(
  'PoE2 default stats use the active pseudo preset and skip basic rune filler',
  read('src/main/trade/client.js').includes('increased Elemental Damage with Attacks') &&
    read('src/main/trade/client.js').includes("DEFAULT_RUNE_TIERS = new Set(['greater', 'perfect', 'soulcore', 'special'])") &&
    read('src/main/trade/client.js').includes('selectRareDefaultIds') &&
    read('src/main/trade/client.js').includes('defaultRuneAllowed') &&
    read('src/main/data/matrix/engine.js').includes('runeInfo(text, values = [])') &&
    read('src/main/data/matrix/engine.js').includes('classification.rune = info') &&
    read('test/price-defaults.test.mjs').includes('PoE2 pseudo defaults tick Tier 5-or-better valuable rolls, including added damage only at Tier 5 or better') &&
    read('test/price-defaults.test.mjs').includes('PoE2 pseudo defaults apply the Tier 5 cutoff and always tick exact skill/spell levels') &&
    read('test/price-defaults.test.mjs').includes('basic rune stats are not default-ticked'),
  'basic/Lesser rune stats stay unticked; high-tier/soul-core runes stay eligible; valuable explicit rolls tick at Tier 5 or better'
);
check(
  'Trade Search ordering uses server-side stat and price sorts with local fallback helpers',
  read('src/renderer/search.html').includes('./js/search-sort.js') &&
    read('src/renderer/search.html').indexOf('./js/search-sort.js') <
      read('src/renderer/search.html').indexOf('./js/search.js') &&
    read('src/renderer/js/search.js').includes('window.NyxihSearchSort') &&
    read('src/renderer/js/search.js').includes('serverSortByModifier') === false &&
    read('src/renderer/js/search.js').includes('data-mod-stat-id') &&
    read('src/renderer/js/search.js').includes('serverSortByKey(statSortKey(statId))') &&
    read('src/renderer/search.html').includes('id="sort-price"') === false &&
    read('src/renderer/js/search.js').includes("serverSortByKey('price')") === false &&
    read('src/renderer/js/search.js').includes('data-sort-key="price"') &&
    read('src/renderer/js/search-sort.js').includes('function normalizeStatText') &&
    read('src/renderer/js/search-sort.js').includes('function canonicalStatKey') &&
    read('src/renderer/js/search-sort.js').includes('function statSortKey') &&
    read('src/renderer/js/search-sort.js').includes('stat.${id}') &&
    read('src/renderer/js/search-sort.js').includes('function sortListings') &&
    read('test/search-sort.test.mjs').includes('stat.<domain-qualified id> column and support price') &&
    read('test/search-sort.test.mjs').includes('sortListings reorders by stats, modifiers, properties and item level'),
  'modifier clicks must send GGG the prefixed domain-qualified stat column for a server-wide sort, price sorting must use the price column, and list rows without a stat id must still fall back to local ordering'
);
check(
  'Trade Search cards match GGG: unframed art left, tooltip middle, trade panel right, hover affix tier/ranges',
  read('src/renderer/search.html').includes('./js/search-card.js') &&
    read('src/renderer/search.html').indexOf('./js/search-sort.js') <
      read('src/renderer/search.html').indexOf('./js/search-card.js') &&
    read('src/renderer/search.html').indexOf('./js/search-card.js') <
      read('src/renderer/search.html').indexOf('./js/search.js') &&
    read('src/main/trade/search-service.js').includes("require('./search-mods')") &&
    read('src/main/trade/search-service.js').includes('mods: mapSearchMods(listing.rawItem)') &&
    read('src/main/trade/search-mods.js').includes('runeMods') &&
    read('src/renderer/js/search-card.js').includes('function modAffixes') &&
    read('src/renderer/js/search-card.js').includes('function listedAgo') &&
    read('src/renderer/js/search.js').includes('ggg-card') &&
    read('src/renderer/js/search.js').includes('ggg-layout') &&
    read('src/renderer/js/search.js').includes('ggg-item') &&
    read('src/renderer/js/search.js').includes('ggg-info') &&
    read('src/renderer/js/search.js').includes('ggg-side') &&
    read('src/renderer/js/search.js').includes('ggg-mod-tier') &&
    read('src/renderer/js/search.js').includes('artSizeFor(listing)') &&
    read('src/renderer/js/search.js').includes('art-${artClass}') &&
    read('src/renderer/js/search-card.js').includes('function artSizeFor') &&
    read('src/main/trade/search-service.js').includes('itemClass: listing.itemClass') &&
    // Per-item-class art buckets replace the old fixed frame: tall weapons fill
    // the row, rings/amulets/jewels are tiny, and the art slot is unframed.
    read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card .ggg-item.art-two-hand { --art-pct: 80%; --art-min-h: 120px; --art-max-h: 280px; }') &&
    read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card .ggg-item.art-armour { --art-pct: 56%; --art-min-h: 112px; --art-max-h: 180px; }') &&
      read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card .ggg-item.art-ring { --art-pct: 22%; --art-min-h: 44px; --art-max-h: 52px; }') &&
      read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card .ggg-item.art-belt { --art-pct: 22%; --art-min-h: 46px; --art-max-h: 54px; }') &&
    read('src/renderer/styles/search-ggg.css').includes('height: clamp(var(--art-min-h), var(--art-pct), var(--art-max-h))') &&
    read('src/renderer/styles/search-ggg.css').includes('border: 0;\n  border-radius: 0;\n  background: transparent;') &&
    read('test/search-card.test.mjs').includes('small item art follows GGG item-class buckets') &&
    read('src/main/main.js').includes('toggleSearchWindow') &&
    read('src/main/main.js').includes('searchWindowExpanded') &&
    read('src/main/main.js').includes('current.width >= 1800') === false &&
    read('src/main/search-window-bounds.js').includes('function toggleSearchWindow') &&
    read('test/search-window.test.mjs').includes('Trade Search expand/restore returns to the original bounds') &&
    read('src/renderer/js/search.js').includes('ggg-tier-hover') &&
    read('src/renderer/js/search.js').includes('ggg-name-hover') &&
    read('src/renderer/js/search.js').includes('Negotiable Price') &&
    read('src/renderer/js/search.js').includes('listedAgo(listing.indexed)') &&
    read('src/renderer/search.html').includes('./styles/search-ggg.css') &&
    read('src/renderer/styles/search.css').includes('.ggg-layout') === false &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-layout') &&
    read('src/renderer/styles/search-ggg.css').includes('grid-template-columns: 24% minmax(0, 1fr) 24%') &&
    read('src/renderer/styles/search-ggg.css').includes('align-items: stretch;') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-info {') &&
    read('src/renderer/styles/search-ggg.css').includes('text-align: center;') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-side {') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-mod:hover .ggg-tier-hover') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-mod:hover .ggg-name-hover') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-tier-hover,\n.ggg-name-hover { display: none; }') &&
    read('src/renderer/styles/search-ggg.css').includes('font: 400 13px/1.2 var(--ggg-sc-font)') &&
    read('src/renderer/styles/search-ggg.css').includes('@container trade-results') &&
    read('src/renderer/styles/search-ggg.css').includes('max-width: 1070px;') &&
    read('src/renderer/styles/search-ggg.css').includes('grid-template-columns: 266px minmax(0, 1fr)') &&
    read('src/renderer/styles/search-ggg.css').includes('grid-template-columns: clamp(390px, 30vw, 440px) minmax(0, 1fr)') &&
    read('src/renderer/styles/search-ggg.css').includes('grid-template-columns: 216px minmax(0, 1fr)') &&
    read('src/renderer/styles/search-ggg.css').includes('grid-template-columns: clamp(560px, 42vw, 600px) minmax(0, 1fr)') &&
    read('src/renderer/styles/search-ggg.css').includes('grid-template-columns: 26% minmax(0, 1fr) 26%') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-mod.ggg-mod-desecrated') &&
    read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card:hover') === false &&
    read('src/renderer/styles/search-ggg.css').includes('.search-main.filters-collapsed .filters-pane') === false &&
    read('src/renderer/js/search.js').includes('ggg-mod-desecrated') &&
    read('src/renderer/styles/search-ggg.css').includes('--ggg-font: "Fontin", "Palatino Linotype"') &&
    read('src/renderer/styles/search-ggg.css').includes('--ggg-blue: var(--poe-mod-explicit)') &&
    read('src/renderer/styles/search-ggg.css').includes('--ggg-white: var(--text)') &&
    read('src/renderer/styles/search-ggg.css').includes('--ggg-gold: var(--poe-mod-fractured)') &&
    read('src/renderer/styles/search-ggg.css').includes('--ggg-sc-font: "Fontin SmallCaps"') &&
    read('src/renderer/styles/search-ggg.css').includes('--ggg-rune: var(--poe-mod-rune)') &&
    read('src/renderer/styles/search-ggg.css').includes('--ggg-corrupt: var(--poe-mod-corrupt)') &&
    read('src/renderer/styles/tokens.css').includes('@font-face') &&
    read('src/renderer/styles/tokens.css').includes('font-family: "Fontin SmallCaps"') &&
    read('src/renderer/styles/tokens.css').includes('--font-currency: "Fontin SmallCaps"') &&
      read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card .ggg-layout > .ggg-info {\n  background: rgba(0, 0, 0, 0.70);\n}') &&
      read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card .ggg-layout > .ggg-item,\n.result-card.ggg-card .ggg-layout > .ggg-side {\n  background: rgba(0, 0, 0, 0.50);\n}') &&
      read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card.rarity-frame-unique {\n  border-color: color-mix(in srgb, var(--poe-rarity-unique) 48%, transparent);\n  background: transparent;\n}') &&
      read('src/renderer/styles/search-ggg.css').includes('--ggg-side-text: #c4ac83;') &&
      read('src/renderer/styles/search-ggg.css').includes('--ggg-side-label: #b79a68;') &&
      read('src/renderer/styles/search-ggg.css').includes('--poe-mod-explicit: #8c8ce8;') &&
      read('src/renderer/styles/search-ggg.css').includes('--poe-rarity-rare: #fcdf54;') &&
      read('src/renderer/styles/search-ggg.css').includes('--text: #d6d3cc;') &&
    read('src/renderer/styles/search-ggg.css').includes('border-left: 2px solid var(--stroke-strong)') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-head {') &&
    read('src/renderer/styles/search-ggg.css').includes('background: transparent;') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-card.is-live-new') &&
    read('src/renderer/styles/search-ggg.css').includes('color-mix(in srgb, var(--good) 55%, transparent)') &&
    read('src/renderer/styles/search-ggg.css').includes('color-mix(in srgb, var(--danger) 55%, transparent)') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-sockets') &&
    read('src/renderer/js/search.js').includes("const RUNE_CYAN = 'var(--poe-mod-rune)'") &&
    read('src/renderer/js/search.js').includes('smallCapsText') === false &&
    read('src/renderer/search.html').includes("font-src 'self' data:") &&
    read('src/renderer/js/search.js').includes('data-external="https://www.exljbris.com/fontin.html"') &&
    read('src/renderer/js/search.js').includes('function currencyLabel') &&
    read('src/renderer/js/search.js').includes('function propertyValueClass') &&
    read('src/renderer/js/search.js').includes('ggg-val-fire') &&
    read('src/renderer/js/search.js').includes('ggg-buyout') &&
    read('src/renderer/js/search.js').includes('ggg-head') &&
    read('src/renderer/js/search.js').includes('ggg-meta-line') &&
    read('src/renderer/js/search.js').includes('ggg-stats') &&
    read('src/renderer/js/search.js').includes('ggg-seller') &&
    read('src/renderer/js/search.js').includes('ggg-actions') &&
    read('src/renderer/js/search.js').includes('ggg-gem-sockets') &&
    read('src/renderer/js/search.js').includes('ggg-tags') &&
    read('src/renderer/js/search.js').includes('ggg-description') &&
    read('src/renderer/js/search.js').includes('ggg-live-badge') &&
    read('src/renderer/js/search.js').includes('ggg-tier-base') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-tier-prefix { color: var(--ggg-prefix); }') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-tier-suffix { color: var(--ggg-suffix); }') &&
    read('src/renderer/js/search.js').includes('ggg-divider') &&
    read('src/renderer/js/search.js').includes('results-credit') &&
    read('src/renderer/js/search.js').includes('ggg-item${artClass') &&
    read('src/renderer/js/search.js').includes('ggg-filter-stats-row') &&
    read('src/renderer/styles/search-ggg.css').includes('.result-card.ggg-card .ggg-item .ggg-filter-stats-row') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-prop .ggg-val-fire') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-pricebox') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-buyout') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-mod-new-group') &&
    read('src/main/trade/search-mods.js').includes('function mapSocketedItems') &&
    read('src/main/trade/search-mods.js').includes('function grantedSkillRows') &&
    read('src/main/trade/search-mods.js').includes("bondedMods") &&
    read('src/main/trade/search-mods.js').includes("forgemarked") &&
    read('src/main/trade/search-service.js').includes('runes: mapSocketedItems(entry.item || {})') &&
    read('src/renderer/js/search.js').includes('ggg-sockets') &&
    read('src/renderer/js/search.js').includes('ggg-grant-icon') &&
    read('src/renderer/styles/search-ggg.css').includes('.ggg-mod.ggg-grant') &&
    read('src/renderer/styles/search-ggg.css').includes('.rarity-frame-unique .ggg-title') &&
    read('src/renderer/styles/search-ggg.css').includes('filters-collapsed') === false &&
    read('src/renderer/styles/search-ggg.css').includes('font: 400 20px/1.12 var(--ggg-sc-font)') &&
    read('src/renderer/search.html').includes('class="results-head-main"') &&
    read('src/renderer/search.html').includes('class="results-head-end"') &&
    read('src/renderer/search.html').includes('id="toggle-filters"') === false &&
    read('src/renderer/search.html').includes('class="filters-actions"') &&
    read('src/renderer/search.html').includes('id="delete-search"') === false &&
    read('src/renderer/js/search.js').includes('setFiltersCollapsed') === false &&
    read('src/renderer/js/search.js').includes('data-saved-menu') &&
    read('src/renderer/js/search.js').includes('data-saved-action="update"') &&
    read('src/renderer/js/search.js').includes('tradeSearchUpdate') &&
    read('src/renderer/js/search.js').includes('tradeSearchArrange') &&
    read('src/main/trade/search-service.js').includes('function updateSearch') &&
    read('src/main/trade/search-service.js').includes('function arrangeSaved') &&
    read('src/main/ipc.js').includes('nyxih:trade-search:update') &&
    read('src/main/ipc.js').includes('nyxih:trade-search:arrange') &&
    read('src/renderer/js/search.js').includes("getElementById('delete-search')") === false &&
    read('src/renderer/js/search.js').includes('runImportedQuery') &&
    read('src/main/main.js').includes('Remember the league the user searched with') &&
    read('src/main/main.js').includes('tradeSearchOpenImported') &&
    read('src/main/ipc.js').includes('nyxih:trade:open-in-trade') &&
    read('src/renderer/js/views/price.js').includes('data-listing-open-trade') &&
    read('src/renderer/js/price-window.js').includes('btn-open-trade-app') &&
    read('src/main/trade/query.js').includes('https://pathofexile2.com/trade/search/poe2/') &&
    read('src/main/trade/game.js').includes("site: 'https://pathofexile2.com/trade'") &&
    read('src/renderer/search.html').includes('<option value="securable" selected>Instant Buyout</option>') &&
    read('src/renderer/js/search.js').includes("saved.status || 'securable'") &&
    read('src/main/trade/search-service.js').includes("payload.status || 'securable'") &&
    read('src/main/main.js').includes('searchCardOk') &&
    read('docs/FEATURES.md').includes('GGG-style card redesign (0.108.4)') &&
    read('docs/FEATURES.md').includes('art left, tooltip middle, trade panel right') &&
    read('src/main/main.js').includes('searchHoverOk') &&
    read('src/main/main.js').includes('is-demo-hover') &&
    // Hover must swap the tier for tier+range and reveal the affix name without
    // changing the card or row height (no layout shift).
    read('src/main/main.js').includes("getComputedStyle(tierBase).display === 'none'") &&
    read('src/main/main.js').includes("getComputedStyle(tierHover).display !== 'none'") &&
    read('src/main/main.js').includes("getComputedStyle(nameHover).display !== 'none'") &&
    read('src/main/main.js').includes('Math.abs(card.getBoundingClientRect().height - ${JSON.stringify(beforeHover[0])}) < 0.5') &&
    read('src/main/main.js').includes('Math.abs(row.getBoundingClientRect().height - ${JSON.stringify(beforeHover[1])}) < 0.5') &&
    read('src/main/main.js').includes('P8[4-6 to 7-11]') &&
    read('test/search-mods.test.mjs').includes("keep GGG order, cleaned text and affix metadata") &&
    read('test/search-mods.test.mjs').includes('socketed runes and soul cores') &&
    read('test/search-card.test.mjs').includes('affix hover data shows tier, roll ranges and mod names like GGG') &&
    read('test/search-card.test.mjs').includes('Fontin small caps, white/element values, cyan runes, sockets on art and the current glass card') &&
    read('test/search-card.test.mjs').includes('rarity tinting, centred rune sockets, granted skills, league default and Open in Trade wiring') &&
    read('test/search-card.test.mjs').includes('Search controls sit above the Listings count') &&
    read('test/search-card.test.mjs').includes('PoE2 trade links use the new pathofexile2.com site') &&
    read('test/search-card.test.mjs').includes('Trade Search defaults to Instant Buyout'),
  'trade listings should show icon left, centered item tooltip with left tier/range + right mod-name hover, and price/seller/actions right'
);
check(
  'price checker keeps a compact body/rows and expands listings into the GGG item description; base implicit guaranteed; startup updates automatic',
  read('src/main/trade/client.js').includes("matrixBase = getMatrixEngine('poe2').base(lookupBase)") &&
    read('src/main/trade/client.js').includes('unresolvedBaseImplicit') &&
    read('src/main/trade/client.js').includes('SHARED_BASE_IMPLICIT_SHARE = 0.75') &&
    read('src/main/trade/client.js').includes('function sharedBaseGrant(engine, baseName, implicitText)') &&
    read('src/main/trade/client.js').includes('if (grant.has && !grant.shared) return true;') &&
    read('src/main/trade/client.js').includes('baseGrant.sharedKeys.has(baseImplicitKey(entry.mod.text))') &&
    read('src/main/trade/client.js').includes('skillEnabled') === false &&
    read('src/main/data/matrix/engine.js').includes('baseImplicitShare(name, implicitLine)') &&
    read('test/price-ggg-and-updates.test.mjs').includes('base grants (shared and base-specific) stay on the category under the EE2 pseudo preset') &&
    read('docs/BASE-AUTO-PIN.md').includes('Trap category') &&
    read('docs/BASE-AUTO-PIN.md').includes('Shrapnel Trap') &&
    read('src/main/ipc.js').includes("'price-result-basket-trap.json'") &&
    main.includes("capture(priceWin, 'price-trap-base')") &&
    main.includes('priceTrapOk') &&
    (() => {
      const trap = JSON.parse(read('test/fixtures/price-result-basket-trap.json'));
      return (
        trap.exactBase === false &&
        trap.category === 'weapon.trap' &&
        trap.item?.grantedSkills?.some((skill) => skill.name === 'Shrapnel Trap') &&
        (trap.listings || []).some((listing) =>
          /Medallion Trap|Lead Trap|Snare Trap|Conduit Trap|Masterwork Trap|Refined Trap/.test(
            listing.baseType || listing.typeLine || ''
          )
        )
      );
    })() &&
    read('src/main/trade/client.js').includes('baseImplicit: item.specialBase') &&
    read('src/main/trade/client.js').includes('listing.displayMods = card.mods') &&
    read('src/main/trade/client.js').includes('async function attachGggCardExtras') &&
    read('src/main/trade/search-service.js').includes('mapFetchedListings,') &&
    read('src/renderer/js/views/price.js').includes('function gggListingDetailHtml') &&
    read('src/renderer/js/views/price.js').includes('price-detail-ggg') &&
    read('src/renderer/js/views/price.js').includes('listing-detail-ggg') &&
    read('src/renderer/js/views/price.js').includes('data-listing-toggle') &&
    read('src/renderer/js/views/price.js').includes('function baseImplicitRowHtml') &&
    read('src/renderer/js/views/price.js').includes('price-base-implicit-row') &&
    read('src/renderer/js/views/price.js').includes('function priceExactBaseRowHtml') &&
    read('src/renderer/js/views/price.js').includes('price-exact-base-row') &&
    read('src/renderer/js/views/price.js').includes('tier-pseudo') &&
    read('src/renderer/js/views/price.js').includes('>pseudo</span>') &&
    read('src/renderer/js/views/price.js').includes("desecrated: ['D', 'Desecrated']") &&
    read('src/renderer/js/views/price.js').includes('matches normal or desecrated stats') === false &&
    read('src/renderer/js/views/price.js').includes('fitStatLabel') === false &&
    read('src/renderer/js/views/price.js').includes('check-static') === false &&
    read('src/renderer/js/views/price.js').includes('ggg-mod-desecrated') &&
    read('src/renderer/js/views/price.js').includes('baseImplicitHtml') === false &&
    read('src/renderer/js/views/price.js').includes('price-item-ggg') === false &&
    read('src/renderer/js/views/price.js').includes('price-ggg-list') === false &&
    read('src/renderer/js/views/price.js').includes('gggListingHtml') === false &&
    read('src/renderer/price.html').includes('styles/search-ggg.css') &&
    read('src/renderer/price.html').includes('js/search-card.js') &&
    read('src/renderer/styles/views.css').includes(':not(.ggg-card):not(.ggg-card *)') &&
    read('src/renderer/styles/views.css').includes(':not(.price-detail-ggg)') &&
    read('src/renderer/styles/views.css').includes('.stat-row-desecrated') &&
    read('src/renderer/styles/views.css').includes('.price-exact-base-row') &&
    read('src/renderer/styles/views.css').includes('.tier-rune') &&
    read('src/renderer/styles/views.css').includes('.tier-pseudo') &&
    read('src/renderer/styles/views.css').includes('.stat-pseudo-suffix') &&
    read('src/renderer/styles/views.css').includes('.stat-overlay:empty') &&
    read('src/renderer/styles/views.css').includes('.stat-row:hover .stat-overlay') === false &&
    read('src/main/trade/client.js').includes('alwaysAggregate') &&
    read('src/main/trade/client.js').includes('pseudo.pseudo_total_elemental_resistance') &&
    read('src/main/trade/client.js').includes('group.orIds = [altId]') === false &&
    read('src/main/trade/query.js').includes("type: 'count'") &&
    read('test/mod-query.test.mjs').includes('a single elemental resistance roll becomes a pseudo total') &&
    read('test/mod-query.test.mjs').includes('desecrated mods keep their desecrated stat in the query') &&
    read('test/price-ggg-and-updates.test.mjs').includes('a cold-resist ring defaults to a checked pseudo total elemental resistance') &&
    read('test/price-ggg-and-updates.test.mjs').includes('a desecrated added-physical mod searches the explicit stat family in the PoE2 pseudo preset') &&
    read('src/renderer/styles/search-ggg.css').includes('.price-detail-ggg') &&
    read('src/renderer/styles/search-ggg.css').includes('.price-item-ggg') === false &&
    read('src/renderer/styles/search-ggg.css').includes('.price-ggg-list') === false &&
    read('src/renderer/styles/search-ggg.css').includes('filters-collapsed') === false &&
    read('src/renderer/styles/search-ggg.css').includes('.results-head { max-width: none; margin-left: 0; margin-right: 0; padding-left: 14px; padding-right: 14px; }') &&
    read('src/main/updater.js').includes('async function autoUpdateOnStartup') &&
    read('src/main/updater.js').includes('Math.max(0, 5000 - elapsed)') &&
    read('src/main/updater.js').includes('createUpdateSplash') &&
    read('src/main/main.js').includes('void autoUpdateOnStartup()') &&
    read('src/main/main.js').includes('await autoUpdateOnStartup()') === false &&
    read('src/main/main.js').includes('renderer-cache-version') &&
    read('src/main/main.js').includes('schedulePriceWarmup(600)') &&
    read('src/main/main.js').includes('Promise.all([painted, ownershipReady])') &&
    read('src/renderer/update.html').includes('Updating Nyxih') &&
    read('test/price-ggg-and-updates.test.mjs').includes('Obsidian Dagger base implicit is treated as base-guaranteed') &&
    read('test/price-ggg-and-updates.test.mjs').includes('price body stays compact') &&
    read('test/price-ggg-and-updates.test.mjs').includes('price listing rows stay compact and expand into the GGG item description') &&
    read('test/price-ggg-and-updates.test.mjs').includes('a cold-resist ring defaults to a checked pseudo total elemental resistance') &&
    read('test/price-ggg-and-updates.test.mjs').includes('update check runs automatically on startup'),
  'price body/rows, expanded GGG listing, base implicit handling and automatic startup update must stay wired'
);
check(
  'PoE2 normal mods keep source families; runes search rune; matrix entries cannot cross source families',
  read('src/main/trade/client.js').includes('SOURCE_SPECIFIC_SEARCH_TYPES') &&
    read('src/main/trade/client.js').includes('function normalSearchMod') &&
    read('src/main/trade/client.js').includes('!preserveSearchSource') &&
    read('src/main/trade/client.js').includes('function matrixEntryAllowed') &&
    read('src/main/trade/client.js').includes("if (type === 'rune') return entryType === 'rune'") &&
    read('src/main/trade/stats.js').includes("'desecrated',") &&
    read('src/main/trade/stats.js').includes("'sanctum',") &&
    read('src/main/data/matrix/engine.js').includes("if (domain === 'rune') return 'augment'") &&
    read('src/main/data/matrix/engine.js').includes("context.type === 'desecrated' || context.type === 'sanctified'") &&
    read('src/main/trade/mod-headers.js').includes('instilled') &&
    read('src/main/trade/client.js').includes('runeFamily') &&
    read('src/main/trade/client.js').includes("['rune', listingItem.runeMods]") &&
    read('src/main/trade/client.js').includes("['desecrated', listingItem.desecratedMods]") &&
    read('test/mod-source-search.test.mjs').includes('desecrated Life remaps to explicit in the PoE2 pseudo preset; price grouping uses pseudo total Life') &&
    read('test/mod-source-search.test.mjs').includes('rune and soul-core rows search the Rune stat family') &&
    read('test/listing-trade.test.mjs').includes('listing rows and Open in Trade keep rune/desecrated sources') &&
    read('test/support-parser.test.mjs').includes('{ Instilled Modifier — Notable }'),
  'normal rolls must search explicit; runes must search rune; source families must stay separated'
);
check(
  'extra +level rows stay editable/min-only, T1 and unique defaults are exact, and lower rare tiers use the 5% floor',
  read('src/main/trade/client.js').includes('function isExactLevelRollText') &&
    read('src/main/trade/client.js').includes('function exactLevelRoll') &&
    read('src/main/trade/client.js').includes('function shrinkSpecsForComplexity') &&
    read('src/main/trade/client.js').includes('const exact = active.filter((group) => isExactPinnedGroup(group))') &&
    read('src/main/trade/client.js').includes('keepExact(groups)') &&
    read('src/main/trade/client.js').includes('function groupMax') &&
    read('src/main/trade/client.js').includes('function corruptedUniqueDefaultMax') &&
    read('src/renderer/js/views/price.js').includes('Level minimum — editable; T1 and unique rows start at the printed value') &&
    read('src/renderer/js/views/price.js').includes('readonly aria-readonly="true"') === false &&
    read('src/renderer/js/price-window.js').includes('function isExactPriceFilter') === false &&
    read('test/level-roll-exact.test.mjs').includes('T1 and unique level rolls stay exact; non-T1 rare level rolls use the 5% floor and honor user edits') &&
    read('test/level-roll-exact.test.mjs').includes('Price Check keeps +level rows min-only, ticks raw explicit levels, and Relax leaves them exact') &&
    read('test/level-roll-exact.test.mjs').includes('PoE1 +level gem modifiers stay min-only editable rows and start ticked as a valuable roll') &&
    read('test/level-roll-exact.test.mjs').includes('Price Check renders +level rows as editable min-only inputs'),
  'extra +level rows must stay min-only/editable with user edits preserved; T1 and unique default exact while lower rare tiers use the 5% floor'
);
check(
  'Services live bridge, menu, window, IPC, preload and tray wiring are in place',
  read('src/renderer/index.html').includes('data-view="services"') &&
    read('src/renderer/js/views/services.js').includes('data-open-incoming-live="1"') &&
    read('src/renderer/js/views/services.js').includes('incomingRequestState') &&
    read('src/renderer/js/views/services.js').includes('No active request right now') &&
    !read('src/renderer/js/views/services.js').includes('Preview incoming request') &&
    !read('src/renderer/js/views/services.js').includes('data-open-incoming="1"') &&
    read('src/renderer/js/app.js').includes("services: 'Find players for in-game services'") &&
    read('src/main/window.js').includes('function createServicesWindow') &&
    read('src/main/window.js').includes('function createIncomingRequestWindow') &&
    read('src/main/main.js').includes('async function openServicesWindow') &&
    read('src/main/main.js').includes('function createServicesRuntime') &&
    read('src/main/main.js').includes('function installServicesRuntime') &&
    read('src/main/main.js').includes('function servicesBridgeCall') &&
    read('src/main/main.js').includes('function onShowIncomingPopup') &&
    read('src/main/main.js').includes('function applyLiveIncomingState') &&
    read('src/main/main.js').includes('function handleIncomingRequestAction') &&
    read('src/main/ipc.js').includes('nyxih:services:open') &&
    read('src/main/ipc.js').includes('nyxih:services:status') &&
    read('src/main/ipc.js').includes('nyxih:services:board') &&
    read('src/main/ipc.js').includes('nyxih:services:link') &&
    read('src/main/ipc.js').includes('nyxih:services:request-action') &&
    read('src/main/ipc.js').includes('nyxih:incoming-request:action') &&
    read('src/preload/preload.js').includes('onServicesOpen') &&
    read('src/preload/preload.js').includes('servicesStatus:') &&
    read('src/preload/preload.js').includes('servicesBoard:') &&
    read('src/preload/preload.js').includes('servicesRequestAction:') &&
    read('src/preload/preload.js').includes('openIncomingRequest:') &&
    read('src/preload/preload.js').includes('incomingRequestAction:') &&
    read('src/main/tray.js').includes("label: 'Services'") &&
    read('src/main/settings.js').includes('servicesWindow: {') &&
    read('src/main/services/live-bridge.js').includes('function createLiveBridge') &&
    read('src/main/services/live-bridge.js').includes('function handleIncomingAction') &&
    read('src/renderer/js/services-window.js').includes('window.nyxih.servicesStatus') &&
    read('src/renderer/js/services-window.js').includes('window.nyxih.servicesBoard') &&
    read('src/renderer/js/services-window.js').includes('window.nyxih.servicesRequestAction') &&
    read('src/renderer/js/services-window.js').includes('One action per click') &&
    read('src/renderer/js/services-window.js').includes('Review request') &&
    read('src/main/main.js').includes('servicesBoardOk') &&
    read('test/services-ui.test.mjs').includes('Services main, IPC, preload, tray and overlay wiring are present') &&
    read('test/services-bridge.test.mjs').includes('IPC, preload and main wiring expose the full live Services contract') &&
    read('docs/SERVICES-ONLINE.md').includes('Main ↔ renderer IPC contract'),
  'Services must stay reachable from Companion/tray and run on the live main-process bridge with the full IPC/preload surface'
);
check(
  'Services live request wording, carry pickers, spot editing, title validation and icon pickers are in place',
  read('src/renderer/js/services-window.js').includes('function requestWhisperFor') &&
    read('src/renderer/js/services-window.js').includes('return `/w ${seller} requests: ${summary}`;') &&
    read('src/renderer/js/services-window.js').includes('servicesPrepareRequest') &&
    read('src/renderer/js/services-window.js').includes('servicesSendRequest') &&
    !read('src/renderer/js/services-window.js').includes('Queue whisper') &&
    !read('src/renderer/js/services-window.js').includes('Nyxih request #') &&
    read('src/renderer/js/services-window.js').includes('Send request') &&
    read('src/renderer/js/services-window.js').includes('Which boss?') &&
    read('src/renderer/js/services-window.js').includes('Which trial & points?') &&
    read('src/renderer/js/services-window.js').includes('Give the listing a title.') &&
    read('src/renderer/js/services-window.js').includes('function renderBulkItemPicker') &&
    read('src/renderer/js/services-window.js').includes('Item catalog unavailable') &&
    read('src/renderer/js/services-window.js').includes('svc-coin') &&
    read('src/renderer/js/services-window.js').includes('function updatePostPreview') &&
    read('src/renderer/js/services-window.js').includes('data-action="edit-spots"') &&
    read('src/main/services/incoming.js').includes('function buildInitialWhisper') &&
    read('src/main/services/incoming.js').includes('`requests: ${') &&
    read('src/main/services/catalog.js').includes('Trial of the Sekhemas — all 8 points') &&
    read('src/main/main.js').includes('async function buildServicesMeta') &&
    read('src/renderer/services.html').includes('nyxih-icon:') &&
    read('src/main/main.js').includes('servicesRequestModalOk') &&
    read('src/main/main.js').includes('servicesSendRequestOk') &&
    read('test/services-catalog.test.mjs').includes('trial dropdown data explains trial type') &&
    read('test/services-ui.test.mjs').includes('100 -> 001'),
  'Request copy comes from the bridge whisper (code-free requests: …), required title/dropdown carries/editable spots/icon pickers must stay, and an empty SMOKE catalog falls back to a custom unit name'
);
check(
  'Services identity follows the Companion-selected GGG character, has no duplicate display-name/show-level fields, prompts login with Login with GGG account, and loads only alive current-league GGG characters',
  (() => {
    const js = read('src/renderer/js/services-window.js');
    const main = read('src/main/main.js');
    const ipc = read('src/main/ipc.js');
    const preload = read('src/preload/preload.js');
    const bridge = read('src/main/services/live-bridge.js');
    const ui = read('docs/SERVICES-UI.md');
    const design = read('docs/SERVICES.md');
    return (
      js.includes('function identityAutoValues()') &&
      js.includes('function identityAutoIssue()') &&
      js.includes('function syncIdentityAutoFields(') &&
      js.includes('function refreshIdentityFromClient()') &&
      js.includes('function reloadStatusForIdentity()') &&
      js.includes('servicesRefreshProfile') &&
  js.includes('data-action="refresh-ggg"') &&
  js.includes('data-action="open-ggg-account"') &&
  js.includes('Log in with GGG to load your characters') &&
  js.includes('Change character in the Companion GGG account view') &&
  js.includes('>Change character</button>') &&
  js.includes('displayName: \'\'') &&
  js.includes('showLevel: true') &&
  js.includes('identity-displayName') === false &&
  js.includes('identity-showLevel') === false &&
  js.includes('identity-poeCharacter') === false &&
  js.includes('identity-level') === false &&
  js.includes('optional · defaults to character') === false &&
  js.includes('Optional — defaults to your character name') === false &&
      js.includes('identity-contactIgn') === false &&
      js.includes('optional · shown to buyers') === false &&
      js.includes('Login with GGG account') &&
      js.includes('REGIONS') === false &&
      js.includes('identity-region') === false &&
      js.includes('<b>Contact</b>') === false &&
      (js.match(/<b>Account<\/b>/g) || []).length === 1 &&
      (js.match(/<b>Character<\/b>/g) || []).length === 1 &&
      (js.match(/<b>Source<\/b>/g) || []).length === 3 &&
      // Services contact is IGN-only; Discord is no longer collected or shown,
      // and identityPayload always sends the legacy empty contactDiscord.
      js.includes('// Discord contact is no longer surfaced in Services; IGN is the only public contact.') &&
      js.includes('// Discord contact is no longer collected in Services. Send an empty value so') &&
      js.includes("contactDiscord: '',") &&
      js.includes('identity-contactDiscord') === false &&
      read('test/services-ui.test.mjs').includes("assert.doesNotMatch(html, /identity-contactDiscord|Contact Discord|Discord handle/i)") &&
      read('test/services-ui.test.mjs').includes('Log in with GGG to load your characters') &&
      !js.includes('Display name / IGN') &&
      !js.includes('In-game name (IGN)') &&
      !js.includes('Give a display name or IGN.') &&
      !js.includes('Shown on your listings') &&
      !js.includes('optional · local only') &&
      bridge.includes('CHARACTER_RE') &&
      bridge.includes('function validCharacterName') &&
      bridge.includes('function resolveIdentityProfile') &&
      bridge.includes('character_required') &&
      bridge.includes('level_required') &&
      bridge.includes('character_invalid') &&
      bridge.includes('async function syncProfileCharacter') &&
      bridge.includes('async function refreshProfile') &&
      main.includes('servicesRefreshProfile') &&
      ipc.includes('nyxih:services:refresh-profile') &&
      preload.includes('servicesRefreshProfile:') &&
      read('test/services-bridge.test.mjs').includes('link auto-reads character and level from Client.txt; missing/invalid data returns actionable errors with no API call') &&
      read('test/services-bridge.test.mjs').includes('updateProfile auto-fills character/level, resets blank display names and keeps existing-character fallbacks') &&
      read('test/services-ui.test.mjs').includes('data-action="refresh-ggg"') &&
      read('test/services-live-smoke.test.mjs').includes('Services identity contract: display name optional, character+level required and auto-read from the game profile') &&
      read('test/services-ui.test.mjs').includes('“Your identity” keeps only Source and region stays out of every Services surface') &&
      read('test/services-bridge.test.mjs').includes('legacy backend region is stripped from every IPC surface and never sent') &&
      !main.includes('#identity-region') &&
      main.includes('gggIdentityOk') &&
      bridge.includes('region') === false &&
      ui.includes('GGG account characters are the primary Character source') &&
      ui.includes('Identity follows the Companion character selection') &&
      js.includes('Change character in the Companion GGG account view') &&
      js.includes('function loadGggCharacters(') &&
      js.includes('data-action="refresh-ggg"') &&
      js.includes('data-post-character="1"') &&
      ui.includes('Services no longer has Display name, Character, Level or Show-level fields') &&
      ui.includes('Contact IGN input was removed in 1.0.6') &&
      design.includes('Services identity has no Display name / Show-level fields (1.0.7)') &&
      design.includes('Character name + level come from GGG account characters first')
    );
  })(),
  'The identity modal must follow the Companion character selection, load only live GGG account characters, prompt GGG login when the session is missing, expose no duplicate display-name/show-level fields, and let main resolve/validate character and level before the bridge calls the API'
);
check(
  'Services AFK and party-only auto-sync run through the live Client.txt bridge without sending game input',
  read('src/main/services/log-bridge.js').includes('AFK mode is now') &&
    read('src/main/services/log-bridge.js').includes('Gained focus') &&
    read('src/main/services/log-bridge.js').includes('has joined the area') &&
    read('src/main/services/log-bridge.js').includes('has left the area') &&
    read('src/main/services/log-bridge.js').includes('has joined the party') &&
    read('src/main/services/log-bridge.js').includes('WHISPER_RE') &&
    read('src/main/main.js').includes('createServicesLogBridge') &&
    read('src/main/main.js').includes('servicesBridge?.handleLogEvent') &&
    read('src/main/main.js').includes('servicesBridge?.handleLogStatus') &&
    read('src/main/main.js').includes("sendWhenReady(servicesWindow, 'nyxih:services:log-event'") &&
    read('src/main/main.js').includes('servicesLogBridge?.restartIfNeeded()') &&
    read('src/main/ipc.js').includes('nyxih:services:meta') &&
    read('src/preload/preload.js').includes('onServicesLog') &&
    read('src/preload/preload.js').includes('servicesMeta:') &&
    read('src/main/services/live-bridge.js').includes('function handlePartyEvent') &&
    read('src/main/services/live-bridge.js').includes('function handleLogEvent') &&
    read('src/main/services/live-bridge.js').includes("callApi('POST', '/listings/party-event'") &&
    read('src/main/services/live-bridge.js').includes("if (event.type === 'area') return { ok: true, ignored: true }") &&
    read('src/main/services/live-bridge.js').includes('function repostListing') &&
    read('src/main/services/live-bridge.js').includes("afterListingChange('repost', listing)") &&
    read('src/main/services/live-bridge.js').includes('onListingsChanged') &&
    read('src/renderer/js/services-window.js').includes('function handleLogEvent') &&
    read('src/renderer/js/services-window.js').includes('onServicesListingsChanged') &&
    !read('src/renderer/js/services-window.js').includes('function handlePartySignal') &&
    !read('src/renderer/js/services-window.js').includes('function applyAutoPresence') &&
    !read('src/renderer/js/services-window.js').includes('data-action="demo-afk"') &&
    !read('src/renderer/js/services-window.js').includes('data-action="demo-party-join"') &&
    read('test/services-log.test.mjs').includes('area and party join/leave lines become party signals, not chat events') &&
    read('test/services-log.test.mjs').includes('whisper lines become passive whisper events and never presence/party events') &&
    read('test/services-bridge.test.mjs').includes('only party join/leave changes the base allowance; full hides and Repost reuses the listing') &&
    read('test/services-bridge.test.mjs').includes("assert.equal(areaJoin.ignored, true)") &&
    read('src/main/services/smoke-transport.js').includes('function partyEvent') &&
    read('src/main/main.js').includes('servicesAutoOk') &&
    read('src/main/main.js').includes('servicesSpotSyncOk'),
  'AFK/return and accepted-buyer party joins/leaves must feed the live bridge (presence + open spots) from Client.txt; area joins/leaves and offline events are ignored, the renderer only refreshes, and there are no demo controls or game input'
);
check(
  'Services token and network stay in the main process; renderers never see the token or call the API',
  read('src/main/services/token-store.js').includes('safeStorage.encryptString') &&
    read('src/main/services/token-store.js').includes('services-token.bin') &&
    read('src/main/services/token-store.js').includes('secure_storage_unavailable') &&
    read('src/main/services/token-store.js').includes('memoryOnly') &&
    read('src/main/services/token-store.js').includes("ENV_KEY = 'NYXIH_SERVICES_TOKEN'") &&
    read('src/main/services/api.js').includes('function createApiClient') &&
    read('src/main/services/api.js').includes('DEFAULT_PRIMARY_BASE_URL') &&
    read('src/main/services/api.js').includes('DEFAULT_FALLBACK_BASE_URL') &&
    read('src/main/services/api.js').includes('function redactSecrets') &&
    read('src/main/services/live-bridge.js').includes("require('./api')") &&
    read('src/main/services/live-bridge.js').includes("require('./token-store')") &&
    read('src/main/main.js').includes('createServicesTokenStore') &&
    read('src/main/main.js').includes('memoryOnly: smoke') &&
    read('src/main/main.js').includes('safeStorage: smoke ? null : safeStorage') &&
    read('src/main/main.js').includes('function servicesBridgeCall') &&
    read('src/main/ipc.js').includes('const callServices = async') &&
    !read('src/main/ipc.js').includes('servicesToken') &&
    !read('src/preload/preload.js').includes('servicesToken') &&
    read('src/renderer/services.html').includes("connect-src 'none'") &&
    !read('src/renderer/js/services-window.js').includes('fetch(') &&
    !read('src/renderer/js/services-window.js').includes('XMLHttpRequest') &&
    !read('src/renderer/js/services-window.js').includes('nxs_') &&
    !read('src/renderer/js/incoming-request.js').includes('fetch(') &&
    read('test/services-bridge.test.mjs').includes('service token is stored encrypted (never plaintext) and can be cleared') &&
    read('test/services-bridge.test.mjs').includes('NYXIH_SERVICES_TOKEN overrides in memory and is never persisted; clear suppresses it') &&
    read('test/services-bridge.test.mjs').includes('real HTTP round-trip: local server link -> encrypted token -> presence -> unlink offline') &&
    read('docs/SERVICES-ONLINE.md').includes('Never call the Services API from a renderer') &&
    read('docs/SERVICES-ONLINE.md').includes('services-token.bin') &&
    read('docs/SERVICES-UI.md').includes('live'),
  'The service token is encrypted with safeStorage/DPAPI in userData and API calls stay in the main bridge; the Services renderer keeps CSP connect-src none and never touches a token'
);
check(
  'Cloudflare backend moved to the private nyxih-services repo; public repo keeps only the client bridge and public contract',
  exists('services') === false &&
    exists('docs/SERVICES-DEPLOYMENT.md') === false &&
    exists('scripts/services-online-check.mjs') === false &&
    read('.gitignore').includes('services/') &&
    !read('package.json').includes('services:dev') &&
    !read('package.json').includes('test:services') &&
    !read('package.json').includes('services:check') &&
    read('docs/SERVICES-ARCHITECTURE.md').includes('Kyro-Sohlen/nyxih-services') &&
    read('docs/SERVICES-ARCHITECTURE.md').includes('private') &&
    read('docs/SERVICES-ONLINE.md').includes('deployed 2026-12-16') &&
    read('docs/SERVICES-ONLINE.md').includes('https://services.nyxih.com') &&
    read('docs/SERVICES-ONLINE.md').includes('Never call the Services API from a renderer') &&
    read('docs/SERVICES-ONLINE.md').includes('services-token.bin') &&
    read('src/main/services/api.js').includes("DEFAULT_PRIMARY_BASE_URL = 'https://services.nyxih.com'") &&
    read('test/services-bridge.test.mjs').includes('service token is stored encrypted (never plaintext) and can be cleared') &&
    !read('docs/SERVICES-ONLINE.md').includes('cdcfef15a153296292ad03aee79d8872') &&
    !read('docs/SERVICES-ONLINE.md').includes('e8ec6f3e-e720-4c81-999b-62c904f0b45c') &&
    !read('docs/SERVICES-ARCHITECTURE.md').includes('cdcfef15a153296292ad03aee79d8872') &&
    !read('docs/SERVICES-ARCHITECTURE.md').includes('e8ec6f3e-e720-4c81-999b-62c904f0b45c'),
  'The backend source, D1 ids and deployment record live in the private Kyro-Sohlen/nyxih-services repo; the public repo only ships the client bridge, token isolation and the public contract'
);
check(
  'Services startup smoke runs live-wired on the deterministic SMOKE transport with recorded game sends and no preview-era checks',
  read('src/main/main.js').includes("require('./services/smoke-transport')") &&
    read('src/main/main.js').includes('createSmokeTransport') &&
    read('src/main/main.js').includes('createSmokeGameAdapter') &&
    read('src/main/main.js').includes('await installServicesRuntime({') &&
    read('src/main/main.js').includes('noSmokeToken: true') &&
    read('src/main/main.js').includes('incomingPollMs: 600000') &&
    read('src/main/main.js').includes('servicesSmoke.game') &&
    read('src/main/main.js').includes('state.sends') &&
    read('src/main/main.js').includes('state.copies') &&
    read('src/main/main.js').includes('state.failSends = true') &&
    read('src/main/main.js').includes('setOffline(true)') &&
    read('src/main/main.js').includes('setOffline(false)') &&
    read('src/main/main.js').includes('isOffline()') &&
    read('src/main/main.js').includes('tokenSource()') &&
    read('src/main/main.js').includes('hasStoredToken()') &&
    read('src/main/main.js').includes('realServicesTokenPath') &&
    read('src/main/main.js').includes('servicesIsolationOk') &&
    read('src/main/main.js').includes('servicesNoDemoOk') &&
    read('src/main/main.js').includes('linkProfile') &&
    read('src/main/main.js').includes('getProfile: () => ({ ...linkProfile })') &&
    read('src/main/main.js').includes('gggIdentity') &&
    read('src/main/main.js').includes('services-identity-link') &&
    read('src/main/main.js').includes('handleProfileChange') &&
    read('src/main/services/live-bridge.js').includes('character_required') &&
    read('src/main/services/live-bridge.js').includes('level_required') &&
    read('src/main/main.js').includes('character_invalid') &&
    read('src/main/main.js').includes('communityLinksOk') &&
    read('src/main/main.js').includes('COMMUNITY_DISCORD_URL') &&
    read('src/main/main.js').includes('COMMUNITY_KOFI_URL') &&
    read('src/main/main.js').includes('COMMUNITY_REPO_URL') &&
    read('src/main/main.js').includes('shellExternalStubbed') &&
    read('src/main/main.js').includes('communityOpened') &&
    read('src/main/main.js').includes('companion-topbar') &&
    read('src/main/main.js').includes('companion-topbar-360') &&
    read('src/main/main.js').includes('settings-about') &&
    read('src/main/main.js').includes('checkNoCommunityLinks') &&
    read('src/main/main.js').includes('communityLinkFailures') &&
    read('src/main/main.js').includes('readTopbarState') &&
    read('src/main/main.js').includes('topbarContentOk') &&
    read('src/main/main.js').includes('topbarLayoutOk') &&
    read('src/main/main.js').includes('railFootOrder') &&
    read('src/main/main.js').includes("'settings|rail-sep|rail-discord|rail-kofi'") &&
    read('src/main/main.js').includes('topbarButtons === 2') &&
    read('src/main/main.js').includes('topbarCommunityButtons === 0') &&
    read('src/main/main.js').includes("topbarPaddingRight === '42px'") &&
    read('src/main/main.js').includes("centerHits.discord === 'rail-discord'") &&
    read('src/main/main.js').includes("centerHits.kofi === 'rail-kofi'") &&
    read('src/main/main.js').includes('rail-kofi') &&
    read('src/main/main.js').includes('kofi-cup-white.png') &&
    read('src/main/main.js').includes('kofi-banner-dark.png') &&
    read('src/main/main.js').includes('services-menu-help') &&
    read('src/main/main.js').includes('services-menu-discord') &&
    read('src/main/main.js').includes('btn-kofi') === false &&
    read('src/main/main.js').includes('btn-discord') === false &&
    read('src/main/main.js').includes('topbar-divider') === false &&
    read('src/main/main.js').includes('kofi-symbol.png') === false &&
    read('src/main/main.js').includes('#btn-tip') === false &&
    read('src/main/main.js').includes('#about-tip') === false &&
    read('src/main/main.js').includes('services-sidebar-community') === false &&
    read('src/main/main.js').includes("capture(companionWindow, 'services-menu-community')") === false &&
    read('src/main/main.js').includes("'SMOKE_OK'") &&
    !read('src/main/main.js').includes('new-incoming') &&
    !read('src/main/main.js').includes('Preview incoming') &&
    !read('src/main/main.js').includes('New sample request') &&
    !read('src/main/main.js').includes('data-action="demo-afk"') &&
    !read('src/main/main.js').includes('data-action="demo-party-join"') &&
    !read('src/main/main.js').includes('reset: true') &&
    read('src/main/services/smoke-transport.js').includes('setOffline') &&
    read('src/main/services/smoke-transport.js').includes('requestIncomingWhisper') &&
    read('src/main/services/smoke-transport.js').includes('areaEvent') &&
    read('src/main/services/smoke-transport.js').includes('failSends') &&
    read('test/services-bridge.test.mjs').includes('smoke transport offline switch: board fails offline, recovers online, reset clears it') &&
    read('test/services-live-smoke.test.mjs').includes('Services live smoke contract'),
  'Startup smoke must exercise the live bridge/UI with the in-process fake transport and recorded game action (one click = one recorded send, no retry), identity auto-fields/missing-field gating, SLIM rail community/support links (Settings -> Discord + official Ko-fi cup in the rail footer, close-only topbar with neutral hover, About dark banner, quiet Services-menu Discord line, recorded via a shell.openExternal stub, never a real browser), offline/retry, token isolation and no preview-era checks or sample copy'
);
check(
  'Price Check first Search click works after edits and filter toggles wait for Search',
  read('src/renderer/js/price-window.js').includes('function markDirtyLight()') &&
    (read('src/renderer/js/price-window.js').match(/markDirtyLight\(\);/g) || []).length >= 4 &&
    (read('src/renderer/js/price-window.js').match(/void runCheck\(\{ exactSelection: true \}\)/g) || []).length === 2 &&
    // searchNow, widen, relaxStats, and the two explicit stats/base switches.
    (read('src/renderer/js/price-window.js').match(/void runCheck\(\{ exactSelection: true, force: true \}\)/g) || []).length === 5 &&
    read('src/renderer/js/price-window.js').includes('function relaxStats()') &&
    read('src/renderer/js/price-window.js').includes('Filters changed — run the search') &&
    read('src/renderer/js/price-window.js').includes('markDirty();') &&
    read('src/renderer/js/views/price.js').includes("const searchLabel = busy ? 'Searching…' : ctx.dirty ? 'Search •' : 'Search';") &&
    read('src/renderer/js/views/price.js').includes('ctx.setMinLive(input.dataset.min, value)') &&
    read('src/renderer/js/views/price.js').includes('ctx.setMaxLive(input.dataset.max, raw === \'\' ? NaN : Number(raw))') &&
    read('src/main/main.js').includes('priceFirstClickOk') &&
    read('src/main/main.js').includes('priceToggleDeferredOk') &&
      read('test/price-latency.test.mjs').includes('Price Check fetches 20 listings up front in two parallel ten-listing batches') &&
    read('docs/PRICE-CHECK-PERFORMANCE.md').includes('First Search click lost after editing') &&
    read('docs/PRICE-CHECK-PERFORMANCE.md').includes('Listing payload reuse'),
  'Editing a min/max must not replace the Search button under the mouse, and filter toggles must not silently auto-search'
);
check(
      'Price Check fetches twenty listings first in two parallel batches, reuses listing payloads and never blocks on chaos rates',
      read('src/main/trade/client.js').includes('const LISTING_DEFAULT = 20;') &&
      read('src/renderer/js/price-window.js').includes('listingLimit: 20,') &&
      read('src/main/ipc.js').includes('Math.min(20, Number(payload.listingLimit) || 20)') &&
    read('src/main/trade/client.js').includes('const listingEntryCache = new TtlCache') &&
    read('src/main/trade/client.js').includes('options.entryCache || listingEntryCache') &&
    read('src/main/trade/client.js').includes("onProgress('fetch-cache-hit'") &&
    !read('src/main/trade/client.js').includes('CHAOS_RATE_WAIT_MS') &&
    read('src/main/trade/client.js').includes('function readChaosRateCache') &&
    read('src/main/trade/client.js').includes('function warmChaosRates') &&
    read('src/main/trade/client.js').includes('await Promise.all([iconsPromise, extrasPromise])') &&
    read('test/price-latency.test.mjs').includes('changed filters reuse already-fetched listing payloads and only fetch new ids') &&
    read('test/price-latency.test.mjs').includes('mixed-currency ordering never waits for missing bulk-exchange rates') &&
    read('docs/PRICE-CHECK-PERFORMANCE.md').includes('900 ms') &&
    read('src/main/main.js').includes('priceStartCount'),
      'First price must need one search + two parallel ten-listing fetch batches; filter edits must reuse payloads and skip the old 900 ms chaos-rate wait'
);
check(
  'game databases are selected from the running game profile, never inferred from item text',
  read('src/main/ipc.js').includes('const game = settings.gameProfile') &&
    read('src/main/ipc.js').includes('detectItemGame') === false &&
    read('src/main/main.js').includes('adoptDetectedGame(detectedGame)') &&
    read('src/main/main.js').includes('switchGameProfile') === false &&
    read('src/main/game-watch.js').includes('gameForProcess') &&
    read('src/main/trade/client.js').includes('two databases') === false &&
    read('src/main/trade/client.js').includes('normalizeGame(options.game') &&
    read('src/renderer/js/tasks.js').includes('switchGame') === false &&
    read('src/renderer/tasks.html').includes('tasks-game') === false &&
    read('src/preload/preload.js').includes('switchGame') === false &&
    read('src/renderer/js/price-window.js').includes('gameSwitched') === false,
  'PoE1 and PoE2 databases stay separate: profile comes from the running game, price checks never switch games from item text'
);
check(
  'running-game detection uses path/title/Client.txt and a manual profile choice is never auto-reverted',
  read('src/main/game-watch.js').includes('classifyWatchStatus') &&
    read('src/main/game-watch.js').includes('Get-CimInstance') &&
    read('src/main/game-watch.js').includes('QueryFullProcessImageName') &&
    read('src/main/game-watch.js').includes('TitleForPid') &&
    read('src/main/game-watch.js').includes('NyxihGame') === false &&
    read('src/main/game/identity.js').includes('gameFromLogText') &&
    read('src/main/game/identity.js').includes('inferGameFromLogs') &&
    read('src/main/game/identity.js').includes("pathLooksLikePoe2") &&
    read('src/main/game/identity.js').includes('shared with PoE1') &&
    read('src/main/game/profile-policy.js').includes('manualProfile') &&
    read('src/main/main.js').includes('inferGameFromRunningLogs(status)') &&
    read('src/main/main.js').includes('nextProfileTracking') &&
    read('src/main/main.js').includes('manualProfileGame') &&
    read('src/main/main.js').includes("'game-profile-manual'") &&
    read('src/main/ipc.js').includes('onSettingsChanged?.(known)') &&
    read('test/game-watch.test.mjs').includes('shared executable names are never guessed as PoE1') &&
    read('test/game-watch.test.mjs').includes('path, command line and title separate PoE1') &&
    read('test/game-identity.test.mjs').includes('Client.txt markers identify each game') &&
    read('test/game-identity.test.mjs').includes('manual profile choice holds for the session') &&
    read('test/poe2.test.mjs').includes("gameForProcess('PathOfExileSteam'), ''"),
  'PoE2 Steam/standalone share exe names with PoE1; classify from path/title/Client.txt, never default shared names to PoE1, and keep manual Settings choices'
);
check(
  'Settings offers Automatic vs manual profile; manual persists and is never overwritten',
  read('src/main/settings.js').includes('gameProfileAuto: true') &&
    read('src/main/settings.js').includes('gameProfileAuto') &&
    read('src/main/ipc.js').includes("'gameProfileAuto'") &&
    read('src/main/game/profile-policy.js').includes('manualProfileForSession') &&
    read('src/main/main.js').includes('manualProfileForSession') &&
    read('src/main/main.js').includes('gameProfileAuto') &&
    read('src/main/main.js').includes('gameWatch: {') &&
    read('src/renderer/js/views/settings.js').includes('data-game="auto"') &&
    read('src/renderer/js/views/settings.js').includes('game-detect') &&
    read('src/renderer/js/views/settings.js').includes('will not overwrite that choice') &&
    read('src/renderer/js/app.js').includes("game === 'auto'") &&
    read('src/renderer/js/app.js').includes('gameProfileAuto: false') &&
    read('src/renderer/js/app.js').includes("watchChanged && ctx.view === 'settings'") &&
    read('test/game-identity.test.mjs').includes('persistent manual mode survives game restarts'),
  'Automatic may follow the running game, but choosing PoE 1/PoE 2 must persist across restarts and never be auto-reverted'
);
check(
  'Aegis-style corruption implicits keep the 0.98.1 corrupt-outcome and Twice Corrupted rules',
  read('src/main/trade/item-parser.js').includes('corruptedImplicitBlock') &&
    read('src/main/trade/item-parser.js').includes("(item.corrupted && implicitSection && !advanced)") &&
    read('src/main/trade/client.js').includes("if (game === 'poe1' && item.corrupted)") &&
    read('src/main/trade/client.js').includes('twiceCorruptedForSpecs') &&
    read('src/main/trade/client.js').includes('const corruptImplicitGroups = grouped.filter') &&
    read('test/poe1-pricing.test.mjs').includes('Aegis Aurora corruption rows stay corrupt') &&
    read('test/poe1-pricing.test.mjs').includes('Aegis Aurora preview keeps both corruption outcomes') &&
    read('test/poe1-pricing.test.mjs').includes('Twice Corrupted is only forced when every corruption implicit is ticked'),
  'numberless corruption outcomes must stay implicit/corrupt and Twice Corrupted must follow the applied corruption rows'
);
check(
  'area IDs drive map/campaign/hideout classification instead of map-name lists and level hacks',
  read('data/area-index/poe1.json').includes('MapWorldsCemetery') &&
    read('data/area-index/poe2.json').includes('MapVaalFoundry') &&
    read('data/area-index/poe2.json').includes('HideoutSummit') &&
    read('src/main/game/area-index.js').includes('classifyAreaId') &&
    read('src/main/game/campaign-tracker.js').includes('classifyAreaId') &&
    read('src/main/game/campaign-tracker.js').includes('const liveAreaId = this.liveAreaId') &&
    read('src/main/game/campaign-tracker.js').includes('state.isMap = liveArea ?') &&
    read('src/main/game/campaign-tracker.js').includes('pendingAreaId') &&
    read('src/main/game/campaign-tracker.js').includes('hasInfo') &&
    read('test/area-index.test.mjs').includes('campaign collisions by area ID') &&
    read('test/guide-timer.test.mjs').includes('follow live areas without an active character'),
  'Client.txt area IDs must classify maps/campaign/hideouts; display names and character level must not decide the mode'
);
check(
  'Companion is the first rail page: Helper + Stopwatch sub-view + collapsed guide; old rail entries removed',
  read('src/renderer/index.html').includes('data-view="mini"') &&
    read('src/renderer/index.html').includes('title="Companion"') &&
    read('src/renderer/index.html').includes('data-view="stopwatch"') === false &&
    read('src/renderer/index.html').includes('data-view="feed"') === false &&
    read('src/renderer/index.html').includes('<section class="view is-active" data-view-panel="mini"') &&
    read('src/renderer/js/app.js').includes("from './views/stopwatch.js'") &&
    read('src/renderer/js/app.js').includes("stopwatch: 'Stopwatch'") &&
    read('src/renderer/js/app.js').includes("mini: 'Companion'") &&
    read('src/renderer/js/app.js').includes("['stopwatch', 'mini-categories', 'mini-runs', 'feed']") &&
    read('src/renderer/js/app.js').includes("if (!panels[name]) name = 'mini'") &&
    read('src/renderer/js/app.js').includes("onMiniOpen(() => setView('stopwatch'))") &&
    read('src/renderer/js/app.js').includes('ctx.companionGuideOpen = false') &&
    read('src/renderer/js/views/mini.js').includes('Nyxih Helper') &&
    read('src/renderer/js/views/mini.js').includes("from './feed.js'") &&
    read('src/renderer/js/views/mini.js').includes('companion-guide-toggle') &&
    read('src/renderer/js/views/mini.js').includes('companion-guide-content') &&
    mini.includes('mini-open-stopwatch') &&
    mini.includes('id="mini-timer-panel"') === false &&
    mini.includes('mini-start-new') === false &&
    stopwatch.includes('stopwatch-back') &&
    stopwatch.includes('mini-create') &&
    stopwatch.includes('mini-create-dialog') &&
    stopwatch.includes('mini-timer-card') &&
    stopwatch.includes('id="mini-timer-panel"') === false &&
    stopwatch.includes('mini-map-timer-auto') === false &&
    stopwatch.includes('mini-start-new') === false &&
    stopwatch.includes('mini-categories-open') &&
    stopwatch.includes('mini-runs-open') &&
    read('src/main/main.js').includes('const helperInfo = Boolean(review?.ok && review.hasInfo)') &&
    read('src/main/main.js').includes('if (state.guideOn && active && (helperInfo || reviewPending)) showTasks()') &&
    read('src/main/main.js').includes('overlayHost: overlayHostEnabled') &&
    read('src/main/main.js').includes('win.webContents.invalidate()') &&
    read('src/main/main.js').includes('toggleGuide: () =>') &&
    read('src/renderer/js/views/mini.js').includes('id="mini-guide-toggle"') &&
    fs.existsSync(path.join(ROOT, 'src/renderer/guide-toggle.html')) === false &&
    fs.existsSync(path.join(ROOT, 'src/renderer/js/guide-toggle.js')) === false &&
    read('test/guide-timer.test.mjs').includes('the old i button window is gone') &&
    read('src/main/main.js').includes('if (state.timerOn && active) showTimer()') &&
    read('src/main/main.js').includes('mapTimerDismissed') === false &&
    read('src/main/main.js').includes('mapMode') === false &&
    read('src/main/main.js').includes('const newMap') === false &&
    read('src/renderer/tasks.html').includes('Nyxih Helper') &&
    read('src/renderer/tasks.html').includes('<title>Nyxih — Helper</title>') &&
    read('src/renderer/timer.html').includes('<span class="timer-label">Stopwatch</span>') &&
    read('src/main/window.js').includes("title: 'Nyxih — Helper'") &&
    read('test/area-index.test.mjs').includes('reports helper info') &&
    read('test/guide-timer.test.mjs').includes('Companion renders Helper, Stopwatch entry and collapsed campaign guide') &&
    read('src/main/main.js').includes('companionLayoutOk') &&
    read('src/main/main.js').includes('guideToggleWorks') &&
    read('src/main/main.js').includes("await click(companionWindow, '#mini-open-stopwatch')") &&
    read('src/renderer/styles/views.css').includes('.companion-guide-bar'),
  'Companion must contain the Helper card, the Stopwatch entry (opening its sub-view) and the closed-by-default guide bar; Stopwatch/feed rail buttons stay gone'
);
check(
  'Stopwatch has no map auto-start; map detection stays display-only',
  fs.existsSync(path.join(ROOT, 'src/main/game/map-run.js')) === false &&
    read('src/main/main.js').includes('canAutoStartMapRun') === false &&
    read('src/main/main.js').includes('isConfirmedMapArea') === false &&
    read('src/main/main.js').includes('maybeAutoStartMapRun') === false &&
    read('src/main/mini.js').includes('mapTimerAutoStart') === false &&
    read('src/renderer/js/views/stopwatch.js').includes('mini-map-timer-auto') === false &&
    read('src/main/game/campaign-tracker.js').includes("classifyAreaId") &&
    read('test/stopwatch.test.mjs').includes('autosave a run') &&
    read('test/stopwatch.test.mjs').includes('unlimited'),
  'map entry cannot be detected reliably enough to auto-start: the timer is manual only; area-index classification remains for guide display'
);
check(
  'Stopwatch timers are persistent cards with Play/Pause/Stop, autosave and a Show in panel switch',
  read('src/main/mini.js').includes("case 'create-timer'") &&
    read('src/main/mini.js').includes("case 'show-panel'") &&
    read('src/main/mini.js').includes('recordRun') &&
    read('src/main/mini.js').includes('panelTimerId') &&
    read('src/main/mini.js').includes('showInPanel') &&
    read('src/main/mini.js').includes('MAX_RUNS') === false &&
    read('src/main/mini.js').includes('slice(-500)') === false &&
    read('src/renderer/js/views/stopwatch.js').includes('mini-timer-action') &&
    read('src/renderer/js/views/stopwatch.js').includes('Show in panel') &&
    read('src/renderer/js/views/stopwatch.js').includes("'create-timer'") &&
    read('src/renderer/js/timer.js').includes("command('hide-panel')") &&
    read('src/renderer/js/timer.js').includes("'play'") &&
    read('test/guide-timer.test.mjs').includes('data-mini-timer-panel="t1" checked') &&
    read('test/stopwatch.test.mjs').includes('only one timer can be shown in the overlay panel'),
  'created timers must render below Create, expose Play/Pause/Stop and a single Show in panel switch, autosave runs on Stop, and keep unlimited history'
);
check(
  'About banner uses the new gradient asset and is centered',
  (() => {
    const file = path.join(ROOT, 'src/renderer/assets/nyxih-banner.png');
    if (!fs.existsSync(file)) return false;
    const image = fs.readFileSync(file);
    const width = image.readUInt32BE(16);
    const height = image.readUInt32BE(20);
    return (
      read('src/renderer/js/views/settings.js').includes('./assets/nyxih-banner.png') &&
      read('src/renderer/styles/views.css').includes('margin: 2px auto 8px') &&
      width === 1416 &&
      height === 150 &&
      read('test/stopwatch.test.mjs').includes('saved runs are unlimited')
    );
  })(),
  'the About banner must use the user-provided gradient image and be horizontally centered'
);
check(
  'pinned guide is objectives-only (no added area tips/reminders) and the mini timer is clickable',
  read('src/renderer/js/tasks.js').includes('state.isMap') &&
    read('src/renderer/js/tasks.js').includes('Home sweet home.') &&
    read('src/renderer/js/tasks.js').includes('You are mapping.') &&
    read('src/renderer/js/tasks.js').includes('No known side objective') &&
    read('src/renderer/js/tasks.js').includes('Area tips') === false &&
    read('src/renderer/js/tasks.js').includes('Mapping tips') === false &&
    read('src/renderer/js/views/feed.js').includes('Campaign guidance is hidden here') &&
    read('src/renderer/js/views/feed.js').includes('mapTips') === false &&
    read('src/renderer/tasks.html').includes('tasks-tips') === false &&
    read('src/renderer/tasks.html').includes('id="tasks-game"') === false &&
    read('src/main/window.js').includes("title: 'Nyxih — Timer'") &&
    read('src/main/window.js').includes('focusable: true') &&
    read('src/main/window.js').includes('setIgnoreMouseEvents(false)') &&
    read('test/guide-timer.test.mjs').includes('no area tips or campaign reminders'),
  'hideout must show only Home sweet home, maps only You are mapping, campaign only objectives; no leveling/area reminders in the pinned guide; mini timer clicks work'
);
check(
  'the guide toggle only controls the Helper (no map-timer coupling)',
  read('src/main/main.js').includes('function toggleMiniGuide()') &&
    read('src/main/main.js').includes('mini.setGuide(!mini.state().guideOn)') &&
    read('src/main/main.js').includes('mapTimerDismissed') === false,
  'guide toggle must not toggle map timer state or hide/show Stopwatch'
);
check(
  'PoE2 1.0 item pool, unique coverage and trade mapping are rebuilt from 1.0 data',
  (() => {
    const manifest = JSON.parse(read('data/poe2/db/build-manifest.json'));
    return (
      manifest.dataEra === '1.0' &&
      // Rebuilt from the installed 1.0.0c client (Steam build 27434897); the
      // DB test accepts 1.0.0 / 1.0.0b / 1.0.0c, and the manifest now records gameData.
      /^1\.0\.0[a-z]?$/.test(manifest.gameDataVersion || '') &&
      manifest.gameData?.version === manifest.gameDataVersion &&
      manifest.gameData?.build === '27434897' &&
      manifest.expectedUniques.expected === 67 &&
      manifest.expectedUniques.found === 67 &&
      manifest.expectedUniques.withMods >= 56 &&
      manifest.counts.mods >= 10000 &&
      read('data/poe2/expected/1.0-untraded.json').includes('Requiem') &&
      read('scripts/build-poe2-matrix-db.mjs').includes('!name.endsWith(\'.min.json\')') &&
      read('scripts/build-poe2-matrix-db.mjs').includes('existing.modifier_id = mt.modifier_id') &&
      read('data/poe2/unique-definitions-1.0.json').includes('Aegis Aurora') &&
      read('data/poe2/unique-definitions-1.0.json').includes('Deified Crest Shield') &&
      read('docs/POE2-PRICE-AUDIT.md').includes('duplicate trade stat') &&
      read('docs/POE2-DATA-AUDIT-2026-12-17.md').includes('Sanguar Resin') &&
      read('data/poe2/README.md').includes('Sanguar Resin') &&
      read('src/main/trade/items-data.js').includes('STATIC_CACHE_VERSION = 2') &&
      read('test/poe2-stats.test.mjs').includes('rebuilt PoE2 1.0 database')
    );
  })(),
  'PoE2 matrix must be 1.0, cover the 67 tradable new uniques, keep PoB trade hashes and exclude .min duplicates'
);
check(
  'PoE1 companion has per-game progress, live log discovery and map detection',
  read('src/main/game/campaign-store.js').includes('migrateLegacyStore') &&
    read('src/main/game/service.js').includes('migrateLegacyStore(') &&
    read('src/main/game/service.js').includes('campaign-progress-') === false &&
    read('src/main/game/campaign-store.js').includes('campaign-progress-') &&
    read('src/main/main.js').includes('ensureGameLogPath') &&
    read('src/main/settings.js').includes('pickNewestFile') &&
    read('src/main/game-watch.js').includes('gamePath') &&
    read('src/main/game/map-zone.js').includes('UNIQUE_MAP_NAMES') &&
    read('src/main/game/map-zone.js').includes('isMapZone') &&
    read('src/main/data/campaigns.js').includes("['poe1-act-steps.json', 'poe1-area-guide.json']"),
  'PoE1 guide/timer must not share PoE2 characters, tail a stale log or miss map entry'
);
check(
  'PoE1 guide covers all zones with directions, rewards and boss tips',
  (() => {
    const campaign = JSON.parse(read('data/poe1-campaign.json'));
    const guide = JSON.parse(read('data/poe1-act-steps.json'));
    const norm = (value) =>
      String(value || '')
        .toLowerCase()
        .replace(/\((?:town|return)\)/gi, ' ')
        .replace(/^return to\s+/, '')
        .replace(/^the\s+/, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const by = new Map();
    for (const entry of guide) {
      const key = `${entry.act}|${norm(entry.zone)}`;
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(...entry.steps);
    }
    let missing = 0;
    for (const [index, act] of campaign.acts.entries()) {
      const n = Number(String(act.id || '').replace(/^act/i, '')) || index + 1;
      for (const zone of act.zones) if (!by.get(`${n}|${norm(zone.name)}`)?.length) missing += 1;
    }
    const steps = guide.flatMap((entry) => entry.steps);
    return (
      missing === 0 &&
      steps.filter((step) => step.bossTip).length >= 40 &&
      steps.filter((step) => step.rewardText).length >= 100
    );
  })(),
  'every PoE1 zone needs a guide step and the rich tip data must be the used guide'
);
check(
  'PoE1 bulk items use poe.ninja values (Runic Astrolabe = Astrolabe category) with trend and never raw listings',
  read('src/main/trade/ninja.js').includes('if (/astrolabe/i.test(text))') &&
    read('src/main/trade/ninja.js').includes('parseNinjaOverview') &&
    read('src/main/trade/ninja.js').includes('sparkline:') &&
    read('src/main/trade/client.js').includes('sparkline: ninja.sparkline || []') &&
    read('src/main/trade/client.js').includes('aggregateLiveOffers(live.offers)') &&
    read('src/main/trade/client.js').includes('offerCount: summary.count') &&
    read('src/main/trade/client.js').includes('cardMarket') === false &&
    read('src/renderer/js/views/price.js').includes('currency-spark') &&
    read('src/renderer/js/views/price.js').includes('Value ≈') &&
    read('src/renderer/js/views/price.js').includes('Exchange listings') === false &&
    read('src/renderer/js/views/price.js').includes('currency-offers') === false &&
    read('src/renderer/js/price-window.js').includes('Bulk item') &&
    read('src/renderer/styles/windows.css').includes('.currency-spark.is-up') &&
    read('src/main/ipc.js').includes('price-result-runic-astrolabe.json') &&
    read('test/currency-pricing.test.mjs').includes('Runic Astrolabe') &&
    read('test/fixtures/price-result-runic-astrolabe.json').includes('"source": "poe.ninja"') &&
    read('docs/BULK-PRICING.md').includes('Runic Astrolabe') &&
    read('docs/BULK-PRICING.md').includes('Astrolabe'),
  'bulk price checks must use poe.ninja category averages + 7-day trend, fall back to median exchange values, and never show website listings/offers'
);
check(
  'PoE1/PoE2 bulk families come from one poe.ninja family overview (Forgemarks, SoulCores, Runes, ...), with nearest siblings and Exalted/Divine display',
  (() => {
    const index = JSON.parse(read('src/main/trade/bulk-family-index.json'));
    const copper = JSON.parse(read('test/fixtures/price-result-sanguar-resin.json'));
    const leather = JSON.parse(read('test/fixtures/price-result-sanguar-thread.json'));
    const soulCore = JSON.parse(read('test/fixtures/price-result-soul-core-of-tacati.json'));
    return (
      Object.keys(index.poe1).length >= 19 &&
      Object.keys(index.poe2).length >= 15 &&
      index.poe1.Astrolabe.includes('runic-astrolabe') &&
      index.poe2.Forgemarks.includes('crimson-copper') &&
      index.poe2.Forgemarks.includes('crimson-leather') &&
      index.poe2.SoulCores.includes('soul-core-of-tacati') &&
      index.poe2.Runes.length >= 100 &&
      read('src/main/trade/ninja.js').includes('poe2: 60 * 60 * 1000') &&
      read('src/main/trade/ninja.js').includes('sanguar (?:resin|thread|oil)') &&
      read('src/main/trade/ninja.js').includes('familyTotal') &&
      read('src/main/trade/client.js').includes("game === 'poe2' ? ['exalted', 'divine', 'chaos']") &&
      read('src/main/trade/client.js').includes('selectFamilySiblings') &&
      read('src/renderer/js/views/price.js').includes('currencyVolumeFor') &&
      read('src/renderer/js/views/price.js').includes('nearest ${shownCount} of ${familyTotal}') &&
      read('src/main/ipc.js').includes('price-result-soul-core-of-tacati.json') &&
      read('docs/BULK-PRICING.md').includes('Forgemarks') &&
      read('docs/BULK-PRICING.md').includes('SoulCores') &&
      read('docs/BULK-PRICING.md').includes('no extra') &&
      read('docs/BULK-PRICING.md').includes('Sanguar Resin') &&
      copper.currency.category === 'Forgemarks' &&
      copper.currency.name === 'Sanguar Resin' &&
      copper.currency.exalted === 2.8042 &&
      copper.currency.familyTotal === 17 &&
      copper.currency.siblings.some((entry) => entry.name === 'Sanguar Thread') &&
      leather.currency.category === 'Forgemarks' &&
      leather.currency.name === 'Sanguar Thread' &&
      soulCore.currency.category === 'SoulCores' &&
      soulCore.currency.familyTotal === 52 &&
      soulCore.currency.siblings.length === 16
    );
  })(),
  'PoE2 bulk families (Forgemarks/SoulCores/Runes/etc.) must use poe.ninja values and nearest siblings, with Exalted/Divine display and no raw listings'
);
check(
  'Bulk family rows have hover summaries + click-to-expand item details (what it is, effect) from the community wikis, with attribution',
  (() => {
    const info = read('src/main/trade/item-info.js');
    const fixture = JSON.parse(read('test/fixtures/item-info.json'));
    return (
      info.includes('www.poewiki.net') &&
      info.includes('www.poewiki.net') &&
      info.includes('www.poe2wiki.net') &&
      info.includes('fetchWikiBatch') &&
      info.includes('parseItemWikitext') &&
      info.includes('resolveRequestedPages') &&
      read('src/main/ipc.js').includes('nyxih:trade:item-info') &&
      read('src/main/ipc.js').includes('fetchItemInfo') &&
      read('src/preload/preload.js').includes("itemInfo: (payload) => ipcRenderer.invoke('nyxih:trade:item-info'") &&
      read('src/renderer/js/views/price.js').includes('data-info-toggle') &&
      read('src/renderer/js/views/price.js').includes('bulk-info-toggle') &&
      read('src/renderer/js/views/price.js').includes('sibling-toggle') &&
      read('src/renderer/js/price-window.js').includes('prefetchBulkItemInfo') &&
      read('src/renderer/js/price-window.js').includes("add('What it is'") &&
      read('src/renderer/js/price-window.js').includes("add('Effect'") &&
      read('src/renderer/js/price-window.js').includes('How to use') === false &&
      read('src/renderer/js/price-window.js').includes('Where to find it') === false &&
      read('src/renderer/js/price-window.js').includes("add('Mechanics'") === false &&
      read('src/renderer/js/price-window.js').includes('data-wiki-url') &&
      read('src/renderer/styles/windows.css').includes('.sibling-detail') &&
      read('src/renderer/styles/windows.css').includes('.info-wiki-link') &&
      read('src/main/main.js').includes('priceInfoOk') &&
      read('test/item-info.test.mjs').includes('wiki markup is cleaned') &&
      read('docs/BULK-ITEM-INFO.md').includes('PoE Wiki') &&
      read('docs/BULK-ITEM-INFO.md').includes('dropdown') &&
      fixture.items['Runic Astrolabe'].found === true &&
      fixture.items['Runic Astrolabe'].drop.includes('Originator Voidstone') &&
      fixture.items['Sanguar Resin'].drop.includes('Conquerors of Wraeclast') &&
      fixture.items['Sanguar Resin'].url.includes('Sanguar_Resin') &&
      fixture.items['Sanguar Thread'].mechanics.includes('Acts 1-3') &&
      fixture.items['Sanguar Oil'].description.includes('Amulet or Ring') &&
      read('test/fixtures/item-info.json').includes('Crimson Copper') === false &&
      read('test/fixtures/item-info.json').includes('Crimson Leather') === false &&
      fixture.items['Soul Core of Tacati'].effect.includes('Poison')
    );
  })(),
  'bulk rows need a hover summary and expandable wiki details (what/effect only) with source attribution; no wiki text may be bundled outside the smoke fixture'
);
check(
  'PoE2 Enhancement allocations (Twisted Amulet) are filterable, ticked by default, exact-base pinned, with a labelled single-allocation fallback',
  (() => {
    const fixture = JSON.parse(read('test/fixtures/price-result-twisted-amulet.json'));
    return (
      read('src/main/trade/mod-headers.js').includes('\\benhancement\\b') &&
      read('src/main/trade/client.js').includes('const enchantedBase') &&
      read('src/main/trade/client.js').includes('(?:rings?|amulets?|belts?)') &&
      read('src/main/trade/client.js').includes('const allocationGroups') &&
      read('src/main/trade/client.js').includes('enchantRelaxed') &&
      read('src/main/trade/client.js').includes('if (group.roll < 0) return Math.floor(group.roll * margin)') &&
      read('src/renderer/js/views/price.js').includes('allocation relaxed') &&
      read('src/main/main.js').includes('priceEnhancementOk') &&
      read('src/main/ipc.js').includes('price-result-twisted-amulet.json') &&
      read('test/enhancement.test.mjs').includes('Twisted Amulet') &&
      read('test/support-parser.test.mjs').includes("['{ Enhancement }', 'enchant']") &&
      read('docs/ENHANCEMENT-FILTERS.md').includes('Allocates Delayed Danger') &&
      fixture.exactBase === true &&
      fixture.unmatched.length === 0 &&
      fixture.enchantRelaxed === true &&
      fixture.filters.filter((filter) => /^Allocates /.test(filter.display || '')).length === 2 &&
      fixture.filters.filter((filter) => /^Allocates /.test(filter.display || '')).every((filter) => filter.enabled) &&
      fixture.filters.find((filter) => filter.label === 'implicit')?.min === -1 &&
      fixture.queryBody.query.type === 'Twisted Amulet' &&
      fixture.listings.length >= 1
    );
  })(),
  'Enhancement allocations must not land in "Read but not filterable"; both Allocates rows default tick, base pins exactly, negative rolls keep their sign, and a zero-result pair relaxes one allocation with a visible chip'
);
check(
  'PoE2 Tablets: singular class maps to map.tablet, base pins, uses remaining is an editable default filter, and the live fixture renders in smoke',
  (() => {
    const fixture = JSON.parse(read('test/fixtures/price-result-delirium-tablet.json'));
    return (
      read('src/main/trade/categories.js').includes("Tablet: 'map.tablet'") &&
      read('src/main/trade/categories.js').includes('POE2_IDENTITY_CLASS') &&
      read('src/main/trade/client.js').includes('const isTabletItem') &&
      read('src/main/trade/client.js').includes('item.tabletUses') &&
      read('src/main/trade/client.js').includes('pseudo.pseudo_number_of_uses_remaining') &&
      read('src/main/trade/client.js').includes("'Uses remaining'") &&
      read('src/main/trade/client.js').includes("reason: 'unsupported-class'") &&
      read('src/main/trade/query.js').includes('const isWaystone') &&
      read('src/main/trade/item-parser.js').includes('const waystoneTier') &&
      read('src/renderer/js/views/price.js').includes('unsupported-class') &&
      read('src/main/main.js').includes('priceTabletOk') &&
      read('src/main/ipc.js').includes('price-result-delirium-tablet.json') &&
      read('test/endgame-classes.test.mjs').includes('Delirium Tablet') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('Uses remaining') &&
      fixture.ok === true &&
      fixture.category === 'map.tablet' &&
      fixture.exactBase === true &&
      fixture.unmatched.length === 0 &&
      fixture.item.tabletUses === 10 &&
      fixture.filters.length === 1 &&
      fixture.filters[0].id === 'pseudo.pseudo_number_of_uses_remaining' &&
      fixture.filters[0].enabled === true &&
      fixture.filters[0].min === 10 &&
      fixture.queryBody.query.type === 'Delirium Tablet' &&
      fixture.listings.length >= 1
    );
  })(),
  'Tablets must pin the base, expose Uses remaining from the implicit, never report the mechanic line as unfilterable, and pass the live smoke fixture'
);
check(
  'All tradeable item classes are mapped or explicitly listed as unsupported; unknown classes error instead of broad fallback',
  (() => {
    const coverageTest = read('test/endgame-classes.test.mjs');
    return (
      read('src/main/trade/categories.js').includes("Tablet: 'map.tablet'") &&
      read('src/main/trade/categories.js').includes("'Expedition Logbook': 'map.logbook'") &&
      read('src/main/trade/categories.js').includes("'Trial Coins': 'map.barya'") &&
      read('src/main/trade/categories.js').includes("'Inscribed Ultimatum': 'map.ultimatum'") &&
      read('src/main/trade/categories.js').includes("Relics: 'sanctum.relic'") &&
      read('src/main/trade/categories.js').includes("'Uncut Skill Gems': 'gem'") &&
      read('src/main/trade/categories.js').includes("Charts: 'chart'") &&
      read('src/main/trade/categories.js').includes("Blueprints: 'heistmission.blueprint'") &&
      read('src/main/trade/categories.js').includes("'Expedition Logbooks': 'logbook'") &&
      read('src/main/trade/item-parser.js').includes('vault\\s*keys?') &&
      read('src/main/trade/item-parser.js').includes('idols?') &&
      read('src/main/trade/client.js').includes("reason: 'unsupported-class'") &&
      read('src/main/trade/client.js').includes('randomImplicitIds') &&
      read('src/main/trade/client.js').includes('endgameMods') &&
      read('src/main/trade/query.js').includes('Waystones are pinned by type') &&
      coverageTest.includes('POE2_UNSUPPORTED') &&
      coverageTest.includes('POE1_UNSUPPORTED') &&
      coverageTest.includes('70, \'PoE2 supported classes\'') &&
      coverageTest.includes('64, \'PoE1 supported classes\'') &&
      coverageTest.includes('unsupported-class') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('70 supported') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('64 supported') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('16 explicitly unsupported') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('Logbooks (edge-case pass)') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('Charms') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('No silent fallback')
    );
  })(),
  'Tradeable classes (Tablets, Waystones, Logbooks, Relics, Baryas, Ultimatums, Breachstones, uncut/meta gems, PoE1 heist/league items) must map; untradeable/legacy classes must be listed; unknown classes must fail clearly'
);
check(
  'Services New request is a standalone bottom-centre live popup (not a Services modal), works with Services closed, and records one Invite/Decline game action',
  (() => {
    const js = read('src/renderer/js/services-window.js');
    const popup = read('src/renderer/js/incoming-request.js');
    const popupHtml = read('src/renderer/incoming-request.html');
    const popupCss = read('src/renderer/styles/incoming-request.css');
    const windowSrc = read('src/main/window.js');
    const main = read('src/main/main.js');
    const menu = read('src/renderer/js/views/services.js');
    const incoming = read('src/main/services/incoming.js');
    const bridge = read('src/main/services/live-bridge.js');
    return (
      windowSrc.includes('function createIncomingRequestWindow') &&
      windowSrc.includes('INCOMING_REQUEST') &&
      windowSrc.includes('workArea') &&
      main.includes('function openIncomingRequestWindow') &&
      main.includes('function incomingPopupData') &&
      main.includes('function handleIncomingRequestAction') &&
      main.includes('servicesBridge.openIncomingRequest()') &&
      !main.includes('servicesPopupStandaloneOk') &&
      !main.includes('openIncomingRequestWindow({ reset: true })') &&
      !main.includes('incomingDeclineWhisper') &&
      main.includes('incomingRequestWindow.getBounds()') &&
      main.includes("services-incoming") &&
      incoming.includes('function buildPopupData') &&
      incoming.includes('function declineWhisper') &&
      incoming.includes('function matchIncomingRequest') &&
      incoming.includes('function parseIncomingWhisper') &&
      bridge.includes('function getPopupState') &&
      bridge.includes('function handleIncomingAction') &&
      bridge.includes('async function openIncomingRequest') &&
      js.includes('window.nyxih?.openIncomingRequest?.') &&
      !js.includes('function renderIncomingModal') &&
      !js.includes('svc-modal-mini') &&
      !js.includes('data-action="popup-') &&
      js.includes('function renderIncomingCard') &&
      js.includes('One action per click') &&
      popup.includes('function normalize') &&
      popup.includes('New request') &&
      popup.includes('Requested to join') &&
      popup.includes('brand-rule incoming-rule') &&
      popup.includes("src = './assets/div.png'") &&
      popup.includes('incomingRequestAction') &&
      popup.includes('incomingRequestState') &&
      popup.includes('onIncomingRequest') &&
      popup.includes("dataset.action = 'invite'") &&
      popup.includes("dataset.action = 'decline'") &&
      popup.includes('incoming-notice') &&
      popup.includes('No active request') &&
      !popup.includes('reset') &&
      !popup.includes('Astra') &&
      popupHtml.includes('incoming-root') &&
      popupCss.includes('.incoming-popup') &&
      popupCss.includes('.incoming-actions .svc-btn-primary[data-action="invite"]') &&
      popupCss.includes('var(--good) 55%, transparent') &&
      popupCss.includes('var(--good) 16%, transparent') &&
      menu.includes('data-open-incoming-live="1"') &&
      menu.includes('incomingRequestState') &&
      menu.includes('No active request right now') &&
      !menu.includes('Preview incoming request') &&
      !menu.includes('data-open-incoming="1"') &&
      main.includes('servicesIncomingOk') &&
      main.includes('servicesInviteOk') &&
      main.includes('servicesDeclineOk') &&
      main.includes('refreshIncoming({ showNew: true') &&
      main.includes("'/invite Astra'") &&
      main.includes('was declined.') &&
      main.includes('hideIncomingRequestWindow()') &&
      read('test/services-ui.test.mjs').includes('Incoming popup stays a standalone bottom-centre live popup') &&
      read('test/services-bridge.test.mjs').includes('popup actions: Invite (accept then /invite), Decline (one whisper), close, no incoming/open fallbacks') &&
      read('docs/SERVICES-UI.md').includes('standalone bottom-centre window') &&
      read('docs/SERVICES-ONLINE.md').includes('standalone popup') &&
      read('src/renderer/assets/div.png').length > 0
    );
  })(),
  'The seller popup must be its own bottom-centre window: live request line, Invite/Decline, opens with Services closed, never fabricates a request, and each click records exactly one game action (Invite accepts + /invite; Decline one whisper)'
);
check(
  'PoE1 edge cases: logbook area/faction/Underground, blueprint/contract level + jobs, rolled implicits, Sanctum Research pin, chart type mapping, corrected currency/legacy ledger',
  (() => {
    const client = read('src/main/trade/client.js');
    const query = read('src/main/trade/query.js');
    const parser = read('src/main/trade/item-parser.js');
    const categories = read('src/main/trade/categories.js');
    const tests = read('test/endgame-classes.test.mjs');
    return (
      client.includes('function poe1LogbookGroups') &&
      client.includes('pseudo_logbook_area_') &&
      client.includes('pseudo_logbook_faction_') &&
      client.includes('implicit.stat_1160596338') &&
      client.includes('additional Chest Markers') &&
      client.includes('baseImplicitRolled') &&
      client.includes('rolledBaseImplicitIds') &&
      client.includes('poe1ImplicitItem') &&
      client.includes('enabledByDefault: true') &&
      parser.includes('logbookNumberless') &&
      parser.includes('const areaLevel') &&
      parser.includes('cursed ducat|embers of the allflame|delve socketable currency|incubators?') &&
      query.includes('const isLogbook') &&
      query.includes('const isHeistMission') &&
      query.includes('const isChart') &&
      query.includes('const isSanctumResearch') &&
      query.includes('mapFilters.area_level') &&
      categories.includes("'Sanctum Research': 'sanctum.research'") &&
      categories.includes("Pieces: 'currency.piece'") &&
      categories.includes("Memories: 'memoryline'") &&
      categories.includes("'Sanctified Relics': 'sanctum.relic'") &&
      read('src/main/trade/items-data.js').includes('displayToType') &&
      client.includes('displayToType') &&
      tests.includes('PoE1 logbooks pin area/faction/Underground identity') &&
      tests.includes('PoE1 rolled implicits tick by default') &&
      tests.includes('PoE1 Relic random implicits default-tick') &&
      tests.includes('PoE1 Contracts send area level') &&
      tests.includes('64, \'PoE1 supported classes\'') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('Logbooks (edge-case pass)') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('Charts:') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('Charms')
    );
  })(),
  'PoE1 must handle logbook identity, blueprint/contract level+jobs, rolled implicits, Sanctum Research, chart type mapping, and list its true unsupported/legacy classes'
);
check(
  'Gem listing detail shows sockets, tags, Level/Cost/Cooldown, Requires and description, and hides bogus Item Level 0 in Trade Search and Price Check',
  (() => {
    const service = read('src/main/trade/search-service.js');
    const search = read('src/renderer/js/search.js');
    const price = read('src/renderer/js/views/price.js');
    const css = read('src/renderer/styles/search-ggg.css');
    const main = read('src/main/main.js');
    return (
      service.includes('const tagOnly') &&
      service.includes('const gemSockets') &&
      service.includes('item.secDescrText') &&
      service.includes('gemSockets') &&
      service.includes('gem: Boolean(listing.gem)') &&
      search.includes('const gemSockets = Array.isArray(preview.gemSockets)') &&
      search.includes('const tags = Array.isArray(preview.tags)') &&
      search.includes('const showIlvl') &&
      search.includes('class="ggg-gem-sockets"') &&
      search.includes('class="ggg-tags"') &&
      search.includes('class="ggg-description"') &&
      price.includes('const gemSockets = Array.isArray(preview.gemSockets)') &&
      price.includes('const tags = Array.isArray(preview.tags)') &&
      price.includes('class="ggg-gem-sockets"') &&
      price.includes('class="ggg-tags"') &&
      price.includes('class="ggg-description"') &&
      price.includes('listing.preview.tags') &&
      css.includes('.ggg-gem-socket') &&
      css.includes('.ggg-tag') &&
      css.includes('.ggg-description') &&
      main.includes('searchGemCardOk') &&
      read('test/gem-detail.test.mjs').includes('Rain of Blades') &&
      read('docs/GEM-TOOLTIP.md').includes('Item Level: 0') &&
      read('docs/FEATURES.md').includes('GEM-TOOLTIP.md')
    );
  })(),
  'Gem tooltips must show two sockets, keyword tags, skill description, Level/Cost/Cooldown/Requires and no Item Level 0; both listing views must render them'
);
check(
  'Trade Search follows the active game profile: PoE2 header/league/trade2, live profile switch, other-game autocomplete hint, and smoke restores the user profile',
  (() => {
    const html = read('src/renderer/search.html');
    const search = read('src/renderer/js/search.js');
    const preload = read('src/preload/preload.js');
    const ipc = read('src/main/ipc.js');
    const main = read('src/main/main.js');
    const css = read('src/renderer/styles/search.css');
    const tests = read('test/trade-game-profile.test.mjs');
    return (
      html.includes('id="search-game-label"') &&
      search.includes('function gameDisplayName') &&
      search.includes('function syncGameBranding') &&
      search.includes('function switchSearchGame') &&
      search.includes('syncGameBranding();') &&
      search.includes('window.nyxih.onState') &&
      search.includes('void switchSearchGame(next)') &&
      search.includes('No match in ${esc(gameDisplayName(state.game))}') &&
      search.includes('Found in ${esc(gameDisplayName(other))}') &&
      search.includes('Switch the game profile in Settings to search') &&
      search.includes('window.nyxih.tradeSearchSuggest(term, other)') &&
      css.includes('.item-suggestion.is-other-game') &&
      preload.includes('tradeSearchSuggest: (term, game)') &&
      ipc.includes("nyxih:trade-search:suggest', (_event, term, game)") &&
      main.includes('tradeSearchSuggest: (term, game)') &&
      main.includes('profileRestoredOk') &&
      main.includes('smoke-restore-profile') &&
      main.includes('searchOtherHintOk') &&
      main.includes('searchProfileSwitchOk') &&
      main.includes('smokeForceHelper') &&
      read('src/main/trade/game.js').includes("pathofexile2.com/trade") &&
      read('src/main/trade/query.js').includes('pathofexile2.com/trade/search/poe2') &&
      tests.includes('PoE2 item search finds Rain of Blades') &&
      tests.includes('Trade Search follows the active game profile') &&
      read('docs/TRADE-SEARCH-GAME-PROFILE.md').includes('gameProfileAuto') &&
      read('docs/TRADE-SEARCH-GAME-PROFILE.md').includes('42') &&
      read('docs/GEM-TOOLTIP.md').includes('TRADE-SEARCH-GAME-PROFILE.md') &&
      read('docs/FEATURES.md').includes('TRADE-SEARCH-GAME-PROFILE.md')
    );
  })(),
  'Trade Search must label and use the active game, follow profile switches while open, hint at other-game items, and smoke must restore the user profile instead of locking PoE1'
);
check(
  'PoE2 uncut gems (all 42 levels) price under the PoE2 profile; checking one in the PoE1 profile explains the mismatch instead of "no trade market"',
  (() => {
    const client = read('src/main/trade/client.js');
    const price = read('src/renderer/js/views/price.js');
    const categories = read('src/main/trade/categories.js');
    const tests = read('test/trade-game-profile.test.mjs');
    return (
      client.includes('function gameMismatchFor') &&
      client.includes('This looks like a ${itemName} item') &&
      client.includes('gameMismatch: { activeGame: mismatch.activeGame, itemGame: mismatch.itemGame }') &&
      client.includes("reason: 'unsupported-kind'") &&
      price.includes("'unsupported-kind': result.message ||") &&
      categories.includes("'Uncut Spirit Gems': 'gem'") &&
      categories.includes("'Uncut Skill Gems': 'gem'") &&
      categories.includes("'Uncut Support Gems': 'gem'") &&
      read('src/main/trade/ninja.js').includes("['UncutGems', 'Currency']") &&
      tests.includes('every uncut gem level has a PoE2 trade/currency id') &&
      tests.includes('gameMismatch') &&
      read('docs/TRADE-SEARCH-GAME-PROFILE.md').includes('All **42**') &&
      read('docs/ENDGAME-ITEM-SUPPORT.md').includes('Uncut')
    );
  })(),
  'PoE2 uncut gems must price on the currency path under PoE2, and a PoE1-profile check must explain the game mismatch rather than claiming no market exists'
);
check(
  'Corrupted PoE2 unique rolls keep exact editable minimums and get smart caps from the printed band (underrolls capped at normal max, overrolls at 122%)',
  (() => {
    const client = read('src/main/trade/client.js');
    const price = read('src/renderer/js/views/price.js');
    const css = read('src/renderer/styles/views.css');
    const main = read('src/main/main.js');
    const ipc = read('src/main/ipc.js');
    const tests = read('test/corrupted-unique-rolls.test.mjs');
    const fixture = JSON.parse(read('test/fixtures/price-result-corrupted-unique.json'));
    const byId = Object.fromEntries((fixture.filters || []).map((filter) => [filter.id, filter]));
    const queryFilters = Object.fromEntries(
      ((fixture.queryBody?.query?.stats || []).find((group) => group.type === 'and')?.filters || []).map((filter) => [filter.id, filter])
    );
    return (
      client.includes('group.normalBounds = group.bounds ? { ...group.bounds } : null') &&
      client.includes('corrupted: Boolean(group.corrupted)') &&
      client.includes('if (filter.corrupted) continue;') &&
      client.includes('function applyAppliedFilterValues') &&
      client.includes('function augmentUniqueBounds') &&
      client.includes('if (!corruptedUnique)') &&
      price.includes('corrupted-roll-hint') &&
      price.includes('Corrupted roll outside the normal range') &&
      price.includes('Corrupted unique rolls (including fixed values like +119(100) Spirit)') &&
      css.includes('.corrupted-roll-hint') &&
      main.includes('priceCorruptedOk') &&
      main.includes('SMOKE_FIXTURE=price-result-corrupted-unique.json') &&
      main.includes('SMOKE_CORRUPTED') &&
      ipc.includes('price-result-corrupted-unique.json') &&
      tests.includes('corrupted unique preview keeps Vaal rolls') &&
      tests.includes('presence-only unique fallback keeps the item values') &&
      tests.includes('post-fetch unique bounds never clamp corrupted rows') &&
      tests.includes('renderer shows editable 110/119/19 minimums') &&
      fixture.ok === true &&
      byId['explicit.stat_3321629045']?.min === 110 &&
      byId['explicit.stat_3981240776']?.min === 119 &&
      byId['explicit.stat_2901986750']?.min === 19 &&
      byId['explicit.stat_3321629045']?.max === 122 &&
      byId['explicit.stat_3981240776']?.max === 122 &&
      byId['explicit.stat_2901986750']?.max === 20 &&
      queryFilters['explicit.stat_3321629045']?.value?.max === 122 &&
      queryFilters['explicit.stat_3981240776']?.value?.max === 122 &&
      queryFilters['explicit.stat_2901986750']?.value?.max === 20 &&
      byId['explicit.stat_3981240776']?.corrupted === true &&
      client.includes('function corruptedUniqueDefaultMax') &&
      read('docs/CORRUPTED-UNIQUE-ROLLS.md').includes('+119(100) to Spirit') &&
      read('docs/FEATURES.md').includes('CORRUPTED-UNIQUE-ROLLS.md')
    );
  })(),
  'Corrupted unique fixed and ranged rolls must stay editable and outside-band (110/119/19) with exact mins and smart caps (122/122/20), fallbacks must keep them, and post-fetch ranges must not clamp them back'
);
check(
  'Expanded listing CORRUPTED label uses the in-game red, not the rune blue',
  (() => {
    const css = read('src/renderer/styles/search-ggg.css');
    const main = read('src/main/main.js');
    const tests = read('test/corrupted-unique-rolls.test.mjs');
    return (
      css.includes('--ggg-corrupt: var(--poe-mod-corrupt);') &&
      css.includes('color: var(--ggg-corrupt)') &&
      !/\.ggg-corrupt\s*\{[^}]*var\(--ggg-rune\)/.test(css) &&
      read('src/renderer/js/views/price.js').includes('<div class="ggg-corrupt">Corrupted</div>') &&
      read('src/renderer/js/search.js').includes('class="ggg-corrupt"') &&
      main.includes("corruptedPreview.color === 'rgb(210, 0, 0)'") &&
      main.includes("document.querySelector('.ggg-corrupt')") &&
      tests.includes('expanded listing renders CORRUPTED in red') &&
      read('docs/CORRUPTED-UNIQUE-ROLLS.md').includes('`#d20000`')
    );
  })(),
  'The GGG preview CORRUPTED line must be red in both Trade Search and Price Check, verified by computed color in smoke'
);
check(
  'The i toggle is gone; Helper/instant-timer/open-timers hotkeys work through settings, actions and smoke; timers survive smoke',
  (() => {
    const main = read('src/main/main.js');
    const settings = read('src/main/settings.js');
    const settingsView = read('src/renderer/js/views/settings.js');
    const customHotkeysView = read('src/renderer/js/views/custom-hotkeys.js');
    const mini = read('src/main/mini.js');
    const stopwatch = read('src/renderer/js/views/stopwatch.js');
    const windowSource = read('src/main/window.js');
    const build = read('scripts/build-overlay-bundles.mjs');
    return (
      settings.includes("toggleGuide: 'Control+Shift+G'") &&
      settings.includes("timerInstant: 'Alt+T'") &&
      settings.includes("timerOpen: 'Control+Shift+T'") &&
      customHotkeysView.includes("toggleGuide: 'Toggle Helper / area guide'") &&
      customHotkeysView.includes("timerInstant: 'Start instant timer (default category)'") &&
      customHotkeysView.includes("timerOpen: 'Open in-progress timers (paused too)'") &&
      settingsView.includes('Change hotkeys') &&
      settingsView.includes("ctx.setView?.('custom-hotkeys')") &&
      !settingsView.includes('data-rebind=') &&
      customHotkeysView.includes('data-rebind=') &&
      customHotkeysView.includes('ctx.startCapture(button.dataset.rebind)') &&
      main.includes('const HOTKEY_ACTIONS = {') &&
      main.includes('function runHotkeyAction(action)') &&
      main.includes('toggleGuide: () => {') &&
      main.includes('timerInstant: () => {') &&
      main.includes('timerOpen: () => {') &&
      main.includes('function startInstantTimer()') &&
      main.includes('function openStopwatchView()') &&
      main.includes("mini.command({ action: 'instant-timer' })") &&
      main.includes('miniBackup = mini.snapshot()') &&
      main.includes('mini.restore(miniBackup)') &&
      main.includes('miniRestoredOk') &&
      main.includes('guideHotkeyOk') &&
      main.includes('timerHotkeyOk') &&
      main.includes('timerOpenHotkeyOk') &&
      main.includes('hotkeyRegistrationOk') &&
      main.includes('const actions = HOTKEY_ACTIONS;') &&
      mini.includes('instantTimer({ name, presetId } = {})') &&
      mini.includes("case 'instant-timer'") &&
      mini.includes('snapshot() {') &&
      mini.includes('restore(snapshot) {') &&
      stopwatch.includes('id="mini-instant"') &&
      stopwatch.includes("command(ctx, 'instant-timer')") &&
      !windowSource.includes('createGuideToggleWindow') &&
      !build.includes('guide-toggle') &&
      fs.existsSync(path.join(ROOT, 'src/renderer/guide-toggle.html')) === false &&
      read('test/hotkeys-timers.test.mjs').includes('new default hotkeys: Helper toggle, instant timer, open timers') &&
      read('test/stopwatch.test.mjs').includes('instant-timer creates, starts and shows a timer') &&
      read('test/stopwatch.test.mjs').includes('snapshot/restore leaves existing running and paused timers') &&
      read('docs/FEATURES.md').includes('Start instant timer') &&
      read('docs/FEATURES.md').includes('Open in-progress timers')
    );
  })(),
  'The i button must be removed; helper toggle, instant timer and open-timers hotkeys must be wired through shared actions and the dedicated hotkeys view, and smoke must restore the user timer/guide state'
);
check(
  'Custom hotkeys live in their own Companion rail view, reached from a single Settings handoff',
  (() => {
    const index = read('src/renderer/index.html');
    const app = read('src/renderer/js/app.js');
    const main = read('src/main/main.js');
    const settingsView = read('src/renderer/js/views/settings.js');
    const customHotkeysView = read('src/renderer/js/views/custom-hotkeys.js');
    return (
      index.includes('data-view="custom-hotkeys"') &&
      index.includes('data-view-panel="custom-hotkeys" id="view-custom-hotkeys"') &&
      index.indexOf('data-view="custom-hotkeys"') < index.indexOf('data-view="settings"') &&
      app.includes("'custom-hotkeys': customHotkeysView") &&
      app.includes("'custom-hotkeys': 'Custom hotkeys'") &&
      app.includes("'custom-hotkeys': document.getElementById('view-custom-hotkeys')") &&
      settingsView.includes('id="open-hotkeys"') &&
      settingsView.includes('>Change hotkeys</button>') &&
      settingsView.includes("ctx.setView?.('custom-hotkeys')") &&
      !settingsView.includes('data-rebind=') &&
      !settingsView.includes('data-custom-capture=') &&
      !settingsView.includes('class="hotkey-list"') &&
      customHotkeysView.includes('Built-in hotkeys') &&
      customHotkeysView.includes('Custom chat commands') &&
      customHotkeysView.includes('data-rebind=') &&
      customHotkeysView.includes('data-custom-capture=') &&
      customHotkeysView.includes('data-custom-edit=') &&
      customHotkeysView.includes('data-custom-remove=') &&
      customHotkeysView.includes('CUSTOM_HOTKEY_LIMIT = 20') &&
      main.includes('hotkeysViewOk') &&
      main.includes('customHotkeysUiOk') &&
      read('test/custom-hotkeys-ui.test.mjs').includes('Settings embeds only a Change hotkeys handoff')
    );
  })(),
  'Settings must not embed built-in or custom hotkey controls; its Change hotkeys button must open the rail-backed dedicated view, and smoke must cover the handoff and custom UI'
);
check(
  'GGG 405/403 refusals fail fast, pause every trade policy, stop old fallback ladders and enforce conservative search pacing',
  (() => {
    const http = read('src/main/trade/http.js');
    const limiter = read('src/main/trade/limiter.js');
    const client = read('src/main/trade/client.js');
    const ipc = read('src/main/ipc.js');
    const tests = read('test/rate-limit.test.mjs');
    return (
      http.includes('const REFUSAL_BLOCK_MS = 180_000;') &&
      http.includes('const REFUSAL_STATUSES = new Set([403, 405]);') &&
      http.includes('function refusalError(status)') &&
      http.includes('limiter.blockAll(REFUSAL_BLOCK_MS)') &&
      http.includes('throw refusal;') &&
      !http.includes('[502, 503, 504, 405]') &&
      limiter.includes('const SEARCH_SAFETY_RULES = [') &&
      limiter.includes('{ hits: 5, period: 10 }') &&
      limiter.includes('{ hits: 15, period: 60 }') &&
      limiter.includes('{ hits: 30, period: 300 }') &&
      limiter.includes('{ hits: 600, period: 21600 }') &&
      limiter.includes('seedSafety()') &&
      limiter.includes("this.bucket('search', 'IpSafety')") &&
      limiter.includes('blockAll(ms)') &&
      limiter.includes("const POLICIES = ['search', 'fetch', 'exchange', 'data', 'leagues'];") &&
      client.includes("if (error.code === 'rate-limited') return rateLimitPreview(error);") &&
      client.includes("if (retryError.code === 'rate-limited') return rateLimitPreview(retryError);") &&
      ipc.includes('let priceCheckGeneration = 0;') &&
      ipc.includes('const generation = ++priceCheckGeneration;') &&
      ipc.includes('const superseded = () => generation !== priceCheckGeneration;') &&
      ipc.includes("stop.code = 'rate-limited';") &&
      ipc.includes('if (superseded()) return;') &&
      ipc.includes('priceCheckGeneration += 1;') &&
      tests.includes('edge 405/403 refusals become a clear temporary block') &&
      tests.includes('a refusal blocks every trade policy locally') &&
      tests.includes('conservative search safety caps stay below GGG IP quotas') &&
      tests.includes('a superseded price check stops at the next progress point') &&
      tests.includes('a rate-limited result renders the parsed item and refusal message instead of a spinner') &&
      read('docs/PRICE-CHECK-REFUSALS.md').includes('405 Not Allowed') &&
      read('docs/FEATURES.md').includes('PRICE-CHECK-REFUSALS.md') &&
      read('docs/FEATURES.md').includes('5/10 s, 15/60 s, 30/300 s, 600/6 h')
    );
  })(),
  'A 405/403 refusal must become a temporary block with no ladder retries, old price checks must stop when superseded, and search pacing must stay within the conservative IP safety window'
);
check(
  'Price Check shows a quiet GGG request-budget warning as small centered text under Search only when searches are paused or a long wait is pending (short 3-per-5-seconds account cooldowns are waited out quietly; background fetch/exchange activity never triggers it), with no numeric values and no progress bar',
  (() => {
    const limiter = read('src/main/trade/limiter.js');
    const http = read('src/main/trade/http.js');
    const ipc = read('src/main/ipc.js');
    const preload = read('src/preload/preload.js');
    const html = read('src/renderer/price.html');
    const js = read('src/renderer/js/price-window.js');
    const helper = read('src/renderer/js/rate-budget.js');
    const css = read('src/renderer/styles/windows.css');
    const main = read('src/main/main.js');
    const tests = read('test/rate-limit.test.mjs');
    const row = html.slice(html.indexOf('id="rate-budget-row"'), html.indexOf('</footer>'));
    return (
      limiter.includes('budgetFor(policy, now = this.clock())') &&
      limiter.includes('remaining = Math.min(remaining, Math.max(0, rule.hits - count));') &&
      limiter.includes('blocked = true;') &&
      http.includes('function budgetFor(policy)') &&
      http.includes('function tradeBudget()') &&
      http.includes("const policies = ['search', 'fetch', 'exchange'];") &&
      http.includes('function searchBudgetState(policies = {})') &&
      http.includes('return { ...searchBudgetState(detail), policies: detail };') &&
      http.includes('near: !exhausted') === false &&
      ipc.includes("ipcMain.handle('nyxih:trade:budget', () => tradeBudget());") &&
      preload.includes("tradeBudget: () => ipcRenderer.invoke('nyxih:trade:budget')") &&
      helper.includes("export const RATE_BUDGET_FULL_NOTE = 'Budget full — wait a moment before new requests.';") &&
    helper.includes('const longWait = !Number.isFinite(cooldownMs) || cooldownMs > 10_000;') &&
    helper.includes("const full = Boolean(budget && budget.blocked) || Boolean(budget && budget.exhausted && longWait) || (used >= 0.995 && longWait);") &&
      helper.includes('hidden: !full') &&
      helper.includes('almost full') === false &&
      html.includes('id="rate-budget-row" data-state="ok" hidden') &&
      html.includes('id="rate-budget-note" aria-live="polite"') &&
      html.includes('role="progressbar"') === false &&
      html.includes('id="rate-budget"') === false &&
      html.includes('rate-budget-fill') === false &&
      html.indexOf('id="price-root"') < html.indexOf('id="rate-budget-row"') &&
      html.indexOf('id="rate-budget-row"') < html.indexOf('</footer>') &&
      !/\d/.test(row) &&
      js.includes("import { budgetDisplay, RATE_BUDGET_TOOLTIP } from './rate-budget.js';") &&
      js.includes('budgetRow.hidden = view.hidden;') &&
      js.includes('budgetRow.dataset.state = view.state;') &&
      js.includes('budgetFill') === false &&
      js.includes('budgetBar') === false &&
      js.includes('window.nyxih.tradeBudget?.()') &&
      js.includes('if (!document.hidden) void refreshRateBudget();') &&
      css.includes('.rate-budget-row[hidden] {') &&
      css.includes('justify-content: center;') &&
      css.includes('.rate-budget-note {') &&
      css.includes('font-size: 13px;') &&
      css.includes('.rate-budget {') === false &&
      css.includes('rate-budget-fill') === false &&
      css.includes('.rate-budget-row[data-state="full"] .rate-budget-note') &&
      main.includes('let rateBudgetOk = false;') &&
      main.includes('window.nyxih.tradeBudget()') &&
      main.includes('budgetState.hasBar === false') &&
      main.includes('budgetState.justifyContent === \'center\'') &&
      main.includes("['ok', 'full'].includes(budgetState.state)") &&
      main.includes("if (!rateBudgetOk) throw new Error('Price Check request-budget warning strip is missing or showing while comfortable');") &&
      main.includes("warningVisual.text.includes('Budget full')") &&
      tests.includes('budget warning stays hidden for short account cooldowns and shows a numeric-free note only for long or blocked waits') &&
      tests.includes('the budget warning is wired through GGG limits, IPC and a hidden-by-default text line under Search') &&
      read('docs/PRICE-CHECK-REFUSALS.md').includes('Quiet budget warning') &&
      read('docs/PRICE-CHECK-REFUSALS.md').includes('search budget is actually full or paused') &&
      read('docs/FEATURES.md').includes('request-budget warning')
    );
  })(),
  'The warning must be absent while searches can still run; only a full/paused search budget may show it (never background fetch/exchange near-states), as small centered text under Search with no bar and no numeric values, verified by smoke'
);
check(
  'Community & support links follow the SLIM rail layout (Discord + official Ko-fi cup below Settings, close-only topbar with neutral hover, About dark banner, one quiet Services-menu Discord link, tray unchanged) and never appear in Services/minimal overlays',
  (() => {
    const index = read('src/renderer/index.html');
    const app = read('src/renderer/js/app.js');
    const baseCss = read('src/renderer/styles/base.css');
    const settings = read('src/renderer/js/views/settings.js');
    const servicesMenu = read('src/renderer/js/views/services.js');
    const services = read('src/renderer/js/services-window.js');
    const servicesHtml = read('src/renderer/services.html');
    const servicesCss = read('src/renderer/styles/services.css');
    const viewsCss = read('src/renderer/styles/views.css');
    const tray = read('src/main/tray.js');
    const ipc = read('src/main/ipc.js');
    const preload = read('src/preload/preload.js');
    const main = read('src/main/main.js');
    const communityTest = read('test/community-links.test.mjs');
    const uiDoc = read('docs/SERVICES-UI.md');
    const designDoc = read('docs/SERVICES.md');
    const exists = (relative) => fs.existsSync(path.join(ROOT, relative));
    const isPng = (relative) => {
      try {
        const bytes = fs.readFileSync(path.join(ROOT, relative));
        return bytes.length > 1000 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      } catch {
        return false;
      }
    };
    const discordButton = '<button class="rail-btn rail-social-btn" id="rail-discord" type="button" data-open-url="https://discord.gg/CnsBF6vJnN" title="Join the Nyxih Discord" aria-label="Join the Nyxih Discord"><svg class="icon" aria-hidden="true"><use href="#i-discord" /></svg></button>';
    const kofiButton = '<button class="rail-btn rail-social-btn rail-kofi-btn" id="rail-kofi" type="button" data-open-url="https://ko-fi.com/nyxih" title="Tip Nyxih on Ko-fi" aria-label="Tip Nyxih on Ko-fi"><img class="kofi-cup" src="./assets/kofi-cup-white.png" alt="" draggable="false" decoding="sync" /></button>';
    const divider = '<span class="rail-sep" aria-hidden="true"></span>';
    const kofiBanner = '<a id="about-kofi" class="about-kofi" data-action="open-link" data-url="${esc(LINKS.support)}" aria-label="Support me on Ko-fi"><img src="./assets/kofi-banner-dark.png" alt="Support me on Ko-fi" draggable="false" decoding="sync" /></a>';
    const helpLine = '<p class="services-menu-help" id="services-menu-help">Need help or feedback? <button type="button" class="services-menu-help-link" id="services-menu-discord" data-open-url="https://discord.gg/CnsBF6vJnN">Join the Nyxih Discord</button></p>';
    const minimalSurfaces = [
      'src/renderer/js/incoming-request.js',
      'src/renderer/live-popup.html',
      'src/renderer/js/live-popup.js',
      'src/renderer/tasks.html',
      'src/renderer/js/tasks.js',
      'src/renderer/timer.html',
      'src/renderer/js/timer.js',
      'src/renderer/price.html',
      'src/renderer/js/price-window.js',
      'src/renderer/search.html',
      'src/renderer/js/search.js',
      'src/renderer/note.html',
      'src/renderer/js/note-window.js',
      'src/renderer/js/regex-palette.js',
      'src/renderer/js/regex-builder-window.js',
      'src/renderer/js/icon.js',
      'src/renderer/js/overlay-host.js'
    ];
    // Renderer-wide placement: community URLs live only in the rail footer,
    // About and the one Services-menu Discord line; the cup is used once.
    const rendererFiles = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'assets') walk(full);
        } else if (/\.(?:js|html|css)$/.test(entry.name)) {
          // Generated one-DOM bundle; source-of-truth checks run on the files it
          // was built from (it embeds the same URLs/assets by construction).
          if (entry.name === 'overlay-bundles.js') continue;
          rendererFiles.push(full);
        }
      }
    };
    walk(path.join(ROOT, 'src', 'renderer'));
    const rel = (file) => path.relative(ROOT, file).replace(/\\/g, '/');
    const filesWith = (needle) => rendererFiles.filter((file) => fs.readFileSync(file, 'utf8').includes(needle)).map(rel).sort();
    const topbarActionsStart = index.indexOf('<div class="topbar-actions">');
    const topbarActions = topbarActionsStart >= 0 ? index.slice(topbarActionsStart, index.indexOf('</div>', topbarActionsStart)) : '';
    const railFootStart = index.indexOf('<div class="rail-foot">');
    const railFoot = railFootStart >= 0 ? index.slice(railFootStart, index.indexOf('</div>', railFootStart)) : '';
    const closeHover = (baseCss.match(/\.topbar \.window-close-inline:hover \{[\s\S]*?\n\}/) || [''])[0];
    const aboutStart = settings.indexOf('id="about-community"');
    const aboutEnd = settings.indexOf('</div>', settings.indexOf('about-community-note', aboutStart));
    const aboutBlock = aboutStart >= 0 && aboutEnd > aboutStart ? settings.slice(aboutStart, aboutEnd) : '';
    const sidebarStart = services.indexOf('function renderSidebar()');
    const sidebarEnd = sidebarStart >= 0 ? services.indexOf('\nfunction ', sidebarStart + 10) : -1;
    const sidebar = sidebarStart >= 0 && sidebarEnd > sidebarStart ? services.slice(sidebarStart, sidebarEnd) : '';
    return (
      // Rail footer markup: GGG login -> Settings -> hairline -> Discord -> Ko-fi;
      // the topbar holds only the close control (1.0.6).
      index.includes(discordButton) &&
      index.includes(kofiButton) &&
      index.includes(divider) &&
      index.includes('<button class="btn btn-ghost window-close-inline" id="btn-close-companion" title="Hide Nyxih" aria-label="Hide Nyxih">✕</button>') &&
      index.includes('<symbol id="i-discord"') &&
      index.includes('i-heart') === false &&
      index.includes('btn-tip') === false &&
      index.includes('btn-discord') === false &&
      index.includes('btn-kofi') === false &&
      index.includes('topbar-divider') === false &&
      index.includes('kofi-symbol.png') === false &&
      index.includes('kofi-banner-dark.png') === false &&
      /* Topbar has the single GGG account button + Close; rail has no login. */
      topbarActions.includes('id="ggg-account-btn"') &&
      topbarActions.includes('id="btn-close-companion"') &&
      (topbarActions.match(/<button\b/g) || []).length === 2 &&
      topbarActions.includes('data-open-url') === false &&
      railFoot.includes('rail-ggg-login') === false &&
      railFoot.indexOf('data-view="settings"') >= 0 &&
      railFoot.indexOf('data-view="settings"') < railFoot.indexOf('class="rail-sep"') &&
      railFoot.indexOf('class="rail-sep"') < railFoot.indexOf('id="rail-discord"') &&
      railFoot.indexOf('id="rail-discord"') < railFoot.indexOf('id="rail-kofi"') &&
      (railFoot.match(/data-open-url=/g) || []).length === 2 &&
      railFoot.includes('<a ') === false &&
      railFoot.includes('autofocus') === false &&
      // Rail geometry and close-only topbar with neutral hover (no red).
      baseCss.includes('padding: 16px 42px 10px 16px;') &&
      baseCss.includes('.rail-foot {') &&
      baseCss.includes('.rail-sep {') &&
      baseCss.includes('width: 20px;') &&
      baseCss.includes('height: 1px;') &&
      baseCss.includes('margin: 4px 0;') &&
      baseCss.includes('background: var(--rail-border);') &&
      baseCss.includes('.rail-social-btn .icon {') &&
      baseCss.includes('width: 22px;') &&
      baseCss.includes('height: 22px;') &&
      baseCss.includes('.rail-kofi-btn img {') &&
      baseCss.includes('height: 22px;') &&
      baseCss.includes('width: auto;') &&
      baseCss.includes('object-fit: contain;') &&
      baseCss.includes('.topbar .window-close-inline {') &&
      baseCss.includes('place-items: center;') &&
      baseCss.includes('font-size: 14px;') &&
      baseCss.includes('width: 24px;') &&
      baseCss.includes('@media (max-height: 560px)') &&
      closeHover.includes('border-color: var(--stroke-strong);') &&
      closeHover.includes('background: var(--hover-2);') &&
      closeHover.includes('color: var(--text);') &&
      !/--danger|#d97070|rgba\(217|#f0a79b/i.test(closeHover) &&
      baseCss.includes('rgba(217, 112, 112') === false &&
      baseCss.includes('#f0a79b') === false &&
      ['.topbar-community-btn', '.topbar-icon-btn', '.topbar-kofi-btn', '.topbar-divider', '.topbar-tip-btn'].every((dead) => !baseCss.includes(dead)) &&
      // One delegated click handler; explicit clicks only, no startup open.
      app.includes("event.target instanceof Element ? event.target.closest('[data-open-url]') : null") &&
      app.includes('openExternal(trigger.dataset.openUrl);') &&
      app.includes('event.preventDefault();') &&
      (app.match(/closest\('\[data-open-url\]'\)/g) || []).length === 1 &&
      !/openExternal\(\s*['"`]https:\/\/(discord\.gg|ko-fi\.com)/.test(app) &&
      // About: official dark Ko-fi banner + Discord/Repository text links + note.
      settings.includes("repository: 'https://github.com/Kyro-Sohlen/nyxih'") &&
      settings.includes("discord: 'https://discord.gg/CnsBF6vJnN'") &&
      settings.includes("support: 'https://ko-fi.com/nyxih'") &&
      settings.includes('id="about-community"') &&
      settings.includes(kofiBanner) &&
      settings.includes('data-action="open-link" data-url="${esc(LINKS.discord)}" id="about-discord">Join the Discord') &&
      settings.includes('data-action="open-link" data-url="${esc(LINKS.repository)}" id="about-repository">Repository') &&
      settings.includes('Nyxih is free and GPL-3.0-only. Tips are optional and unlock nothing.') &&
      settings.indexOf('id="about-kofi"') < settings.indexOf('id="about-discord"') &&
      settings.indexOf('id="about-discord"') < settings.indexOf('id="about-repository"') &&
      (aboutBlock.match(/data-action="open-link"/g) || []).length === 3 &&
      settings.includes('about-tip') === false &&
      settings.includes('Tip Nyxih on Ko-fi') === false &&
      settings.includes('ctx.openExternal(link.dataset.url)') &&
      viewsCss.includes('.about-kofi {') &&
      viewsCss.includes('width: 252px;') &&
      viewsCss.includes('.about-kofi:hover {') &&
      viewsCss.includes('.about a.about-kofi:hover {') &&
      // Services menu: exactly one quiet Discord help line after the note.
      servicesMenu.includes(helpLine) &&
      servicesMenu.indexOf('services-menu-note') < servicesMenu.indexOf('services-menu-help') &&
      (servicesMenu.match(/data-open-url=/g) || []).length === 1 &&
      servicesMenu.includes('ko-fi.com') === false &&
      servicesMenu.includes('services-menu-community') === false &&
      servicesMenu.includes('services-menu-tip') === false &&
      servicesMenu.includes('services-menu-link') === false &&
      viewsCss.includes('.services-menu-help {') &&
  viewsCss.includes('font-size: 13px;') &&
      viewsCss.includes('.services-menu-help-link {') &&
      viewsCss.includes('color: var(--muted);') &&
      viewsCss.includes('text-decoration: underline;') &&
      // Services window: slim, no Ko-fi, no sidebar community block, zero links.
      /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|open-url|COMMUNITY_LINKS|services-side-community|services-community-link|i-discord|i-heart/i.test(services) === false &&
      /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|open-url|services-side-community|services-community-link|i-discord|i-heart/i.test(servicesHtml) === false &&
      /services-side-community|services-community-link|discord|ko-fi/i.test(servicesCss) === false &&
      services.includes('openExternal') === false &&
      sidebar.includes('class="services-side-safety"') &&
      sidebar.slice(sidebar.indexOf('services-side-safety')).includes('</aside>') &&
      /community|discord|ko-fi/i.test(sidebar) === false &&
      // Official assets: transparent white cup for the rail, dark banner for About.
      exists('src/renderer/assets/kofi-cup-white.png') &&
      exists('src/renderer/assets/kofi-banner-dark.png') &&
      isPng('src/renderer/assets/kofi-cup-white.png') &&
      isPng('src/renderer/assets/kofi-banner-dark.png') &&
      exists('Documentation/media/kofi-badge-dark.png') &&
      exists('Documentation/media/kofi-banner-dark.png') &&
      isPng('Documentation/media/kofi-badge-dark.png') &&
      isPng('Documentation/media/kofi-banner-dark.png') &&
      !exists('Documentation/media/services-menu-community.png') &&
      !exists('Documentation/media/services-sidebar-community.png') &&
      // Tray: unchanged entries, click-only.
      tray.includes("const COMMUNITY_URL = 'https://discord.gg/CnsBF6vJnN'") &&
      tray.includes("const SUPPORT_URL = 'https://ko-fi.com/nyxih'") &&
      tray.includes("{ label: 'Join the Nyxih Discord', click: () => openExternal(COMMUNITY_URL) }") &&
      tray.includes("{ label: 'Tip Nyxih on Ko-fi', click: () => openExternal(SUPPORT_URL) }") &&
      ipc.includes("if (typeof url !== 'string' || !/^https:\\/\\/[^\\s]+$/i.test(url)) return { ok: false, reason: 'blocked' };") &&
      preload.includes("openExternal: (url) => ipcRenderer.invoke('nyxih:open-external', url)") &&
      // Placement map and link-free minimal surfaces.
      minimalSurfaces.every((file) => !/discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|Community &amp; support|Community & support|kofi-symbol|kofi-banner|kofi-cup/i.test(read(file))) &&
      filesWith('ko-fi.com/nyxih').join('|') === 'src/renderer/index.html|src/renderer/js/views/settings.js' &&
      filesWith('discord.gg/CnsBF6vJnN').join('|') === 'src/renderer/index.html|src/renderer/js/views/services.js|src/renderer/js/views/settings.js' &&
      filesWith('kofi-cup-white.png').join('|') === 'src/renderer/index.html' &&
      filesWith('kofi-symbol.png').length === 0 &&
      filesWith('kofi-banner-dark.png').join('|') === 'src/renderer/js/views/settings.js' &&
      // Startup smoke exercises the same rail DOM, geometry and click/tamper paths.
      main.includes('readTopbarState') &&
      main.includes('topbarContentOk') &&
      main.includes('topbarLayoutOk') &&
      main.includes('railFootOrder') &&
      main.includes("'settings|rail-sep|rail-discord|rail-kofi'") &&
      main.includes('topbarButtons === 2') &&
      main.includes('topbarCommunityButtons === 0') &&
      main.includes("topbarPaddingRight === '42px'") &&
      main.includes("centerHits.discord === 'rail-discord'") &&
      main.includes("centerHits.kofi === 'rail-kofi'") &&
      main.includes("btn-close-companion") &&
      main.includes('./assets/kofi-cup-white.png') &&
      main.includes('btn-kofi') === false &&
      main.includes('btn-discord') === false &&
      main.includes('topbar-divider') === false &&
      main.includes('kofi-symbol.png') === false &&
      // Current test titles pin the rail contract.
      communityTest.includes('community links: SLIM rail has Discord + official Ko-fi cup buttons below Settings, a close-only topbar with neutral hover, wired through one delegated app.js handler') &&
      communityTest.includes('community links: Settings About uses the official dark Ko-fi banner + Discord/Repository links; Services menu has one quiet Discord link and Services window has no external links') &&
      communityTest.includes('community links: minimal overlays, popups and forms stay link-free and only the rail/About/Services-menu carry community URLs') &&
      communityTest.includes('community links: external navigation stays https-only and nothing opens automatically') &&
      // Docs describe the rail layout + official cup and record the topbar
      // community buttons / white-tile symbol as retired.
      uiDoc.includes('0.108.4') &&
      uiDoc.includes('Community & support (rail footer)') &&
      uiDoc.includes('kofi-cup-white.png') &&
      uiDoc.includes('kofi-symbol.png` and the topbar community buttons were retired in 0.108.4') &&
      uiDoc.includes('kofi-banner-dark.png') &&
      uiDoc.includes('kofi-badge-dark.png') &&
      uiDoc.includes('https://discord.gg/CnsBF6vJnN') &&
      uiDoc.includes('https://ko-fi.com/nyxih') &&
      uiDoc.includes('services-menu-community') === false &&
      uiDoc.includes('services-sidebar-community') === false &&
      designDoc.includes('Community & support links (rail footer, 0.108.4)') &&
      designDoc.includes('kofi-cup-white.png') &&
      designDoc.includes('#rail-discord') &&
      designDoc.includes('#rail-kofi') &&
      designDoc.includes('kofi-banner-dark.png') &&
      designDoc.includes('https://discord.gg/CnsBF6vJnN') &&
      designDoc.includes('https://ko-fi.com/nyxih') &&
      /services-side-community|services-menu-community|#about-tip|#btn-tip/i.test(designDoc) === false
    );
  })(),
  'SLIM rail: Settings -> hairline -> Discord (22px SVG) -> official Ko-fi white cup in the rail footer, close-only topbar with neutral hover (no red), official dark Ko-fi banner + Discord/Repository + tips note in About, one quiet muted Discord help line in the Services menu footer, no Ko-fi/sidebar community block or external links in the Services window, and the tray menu without a redundant Open Nyxih entry — all explicit-click https-only, absent from minimal overlays/popups/forms, and verified by the startup smoke'
);
check(
  'Tray exposes Discord and Ko-fi support links through shell.openExternal only on click',
  (() => {
    const tray = read('src/main/tray.js');
    return (
      tray.includes("const { app, Tray, Menu, nativeImage, shell } = require('electron')") &&
      tray.includes("const COMMUNITY_URL = 'https://discord.gg/CnsBF6vJnN'") &&
      tray.includes("const SUPPORT_URL = 'https://ko-fi.com/nyxih'") &&
      tray.includes('function openExternal(url)') &&
      tray.includes('Promise.resolve(shell.openExternal(url)).catch(() => {})') &&
      tray.includes("label: 'Open Nyxih'") === false &&
      tray.includes("{ label: 'Services', click: onServices }") &&
      tray.includes("{ label: 'Join the Nyxih Discord', click: () => openExternal(COMMUNITY_URL) }") &&
      tray.includes("{ label: 'Tip Nyxih on Ko-fi', click: () => openExternal(SUPPORT_URL) }") &&
      tray.includes("{ label: 'Exit Nyxih', click: onExit }") &&
      tray.indexOf("{ label: 'Join the Nyxih Discord'") > tray.indexOf("{ label: 'Services'") &&
      tray.indexOf("{ label: 'Tip Nyxih on Ko-fi'") > tray.indexOf("{ label: 'Join the Nyxih Discord'") &&
      tray.indexOf("{ label: 'Tip Nyxih on Ko-fi'") < tray.indexOf("{ label: 'Exit Nyxih'") &&
      // The URL constants are only used inside menu click callbacks: never at tray creation.
      (tray.match(/openExternal\(COMMUNITY_URL\)/g) || []).length === 1 &&
      (tray.match(/openExternal\(SUPPORT_URL\)/g) || []).length === 1 &&
      (tray.match(/function openExternal\(/g) || []).length === 1 &&
      read('test/community-links.test.mjs').includes('community links: tray menu exposes Discord + Ko-fi through shell.openExternal (click-only)')
    );
  })(),
  'The tray menu must not repeat Open Nyxih (the tray icon click already opens it); it adds Join the Nyxih Discord and Tip Nyxih on Ko-fi between Services and Exit, each opening its exact https URL through shell.openExternal only when clicked (never on startup)'
);

check(
  'Services uses the GGG website session/cache for the identity/post character dropdown, saves recognised characters, prompts GGG login, and finds Client.txt for non-Steam installs',
  read('src/main/trade/account-characters.js').includes('POE1_PROFILE_URL') &&
    read('src/main/trade/account-characters.js').includes('POE1_CHARACTERS_URL') &&
    read('src/main/trade/account-characters.js').includes('POE2_CHARACTERS_URL') &&
    read('src/main/trade/account-characters.js').includes('function fetchAccountCharacters') &&
  read('src/main/main.js').includes('fetchAccountCharacters') &&
    read('src/main/main.js').includes('mapSiteCacheCharacters') &&
    read('src/main/main.js').includes('selectCurrentLeagueCharacters') &&
    read('src/main/main.js').includes("require('./trade/ggg-session')") &&
    read('src/main/main.js').includes('async function loadServicesCharacters(options = {})') &&
    read('src/main/main.js').includes('servicesCharacters: (payload) => loadServicesCharacters(payload || {})') &&
    read('src/main/main.js').includes('async function fetchGggAccountCharacters(') &&
    read('src/main/trade/ggg-session.js').includes('hasSessionToken') &&
    read('src/main/trade/account-characters.js').includes('function mapSiteCacheCharacters') &&
    read('src/main/main.js').includes('servicesSelectCharacter: (payload) => selectServicesCharacter') &&
    read('src/main/main.js').includes('resolveClientLogIdentity({ force: true })') &&
    read('src/main/main.js').includes('function rememberManualCharacter(') &&
    read('src/main/main.js').includes('function characterRosterStatus()') &&
    read('src/main/main.js').includes('if (input.manual) {') &&
    read('src/main/main.js').includes('chooseClientLogPath') &&
    read('src/main/main.js').includes("servicesWindow.webContents.send('nyxih:trade-search:login-ok'") &&
    read('src/main/ipc.js').includes("ipcMain.handle('nyxih:services:characters'") &&
    read('src/main/ipc.js').includes("ipcMain.handle('nyxih:services:select-character'") &&
    read('src/preload/preload.js').includes('servicesCharacters:') &&
    read('src/preload/preload.js').includes('chooseClientLogPath:') &&
    read('src/main/settings.js').includes('characters: []') &&
    read('src/main/settings.js').includes('activeCharacter:') &&
  read('src/main/settings.js').includes("for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ')") &&
    read('src/main/settings.js').includes('function standaloneRoots()') &&
    read('src/renderer/js/services-window.js').includes('async function loadGggCharacters(') &&
    read('src/renderer/js/services-window.js').includes('async function loginGgg(') &&
    read('src/renderer/js/services-window.js').includes('data-action="refresh-ggg"') &&
    read('src/renderer/js/services-window.js').includes('Change character in the Companion GGG account view') &&
    read('src/renderer/js/services-window.js').includes('function postCharacterMarkup()') &&
    read('src/renderer/js/services-window.js').includes('data-post-character="1"') &&
    read('src/renderer/js/services-window.js').includes('async function selectPostCharacter(') &&
  read('src/renderer/js/services-window.js').includes('Login with GGG account') &&
  read('src/renderer/js/services-window.js').includes('Log in with GGG to load your characters') &&
    read('test/account-characters.test.mjs').includes('PoE1 characters load through the session profile') &&
    read('test/character-roster.test.mjs').includes('roster keeps every recognised character') &&
    read('test/log-identity.test.mjs').includes('reader finds the last level-up beyond the 256 KB campaign prime tail') &&
    read('test/services-ui.test.mjs').includes('GGG account characters load into the identity status and link the Companion-selected character') &&
    read('test/services-ui.test.mjs').includes('Post new character dropdown lists GGG characters') &&
    read('docs/SERVICES-UI.md').includes('GGG account characters are the primary Character source') &&
    read('docs/SERVICES-UI.md').includes('Character shown to buyers') &&
    read('docs/SERVICES-ONLINE.md').includes('servicesCharacters()') &&
    read('docs/SERVICES-ONLINE.md').includes('servicesSelectCharacter({name})') &&
    read('docs/SERVICES.md').includes('Character name + level come from GGG account characters first') &&
    !read('src/renderer/js/services-window.js').includes('no trade-site login is needed'),
  'Logging in through GGG must load the signed-in website character cache (alive, current game/current league) into the identity status and Post new picker; the identity follows the Companion character selection with no duplicate fields; missing sessions must prompt GGG login with Login with GGG account; recognised characters must be saved; Client.txt remains for campaign/presence (with Locate) and non-Steam installs must be probed; the old claim that no trade-site login is needed must be gone'
);

for (const entry of checks) {
  console.log(`${entry.ok ? 'ok  ' : 'FAIL'} ${entry.name}`);
}
if (failures.length) {
  console.error(`\n${failures.length} overlay input audit failure(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`\nOverlay input audit passed (${checks.length} checks).`);
