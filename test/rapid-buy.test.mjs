import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

test('Trade Search launches a compact Rapid Buy window from its listings', () => {
  const searchHtml = read('src/renderer/search.html');
  const search = read('src/renderer/js/search.js');
  const preload = read('src/preload/preload.js');
  const ipc = read('src/main/ipc.js');
  const main = read('src/main/main.js');
  const windowFactory = read('src/main/window.js');
  const rapidHtml = read('src/renderer/rapid-buy.html');
  const rapidCss = read('src/renderer/styles/rapid-buy.css');
  const rapidJs = read('src/renderer/js/rapid-buy.js');

  assert.match(searchHtml, /id="open-rapid-buy"/);
  assert.match(search, /async function openRapidBuy/);
  assert.match(search, /window\.nyxih\.rapidBuyOpen/);
  assert.match(search, /state\.lastSearchPayload/);
  assert.match(search, /source\.type === 'filters' \? source\.payload\.stats/);
  assert.match(search, /searchFilters = source\.payload\?\.filters/);
  assert.match(search, /searchFilters = source\.queryBody\?\.query\?\.filters/);
  assert.match(search, /filters: JSON\.parse\(JSON\.stringify\(searchFilters\)\)/);
  assert.match(main, /filters: current\.filters/);
  assert.match(main, /const filters = payload\.filters/);
  assert.match(rapidJs, /filters: state\.filters/);
  assert.match(rapidJs, /state\.filters = payload\?\.filters/);
  assert.match(preload, /rapidBuyOpen: \(payload\) => ipcRenderer\.invoke\('nyxih:rapid-buy:open'/);
  assert.match(preload, /onRapidBuyShow: listen\('nyxih:rapid-buy:show'\)/);
  for (const channel of ['open', 'state', 'refresh', 'close', 'open-trade', 'focus-game', 'highlight']) {
    assert.match(ipc, new RegExp(`nyxih:rapid-buy:${channel}`));
  }
  assert.match(windowFactory, /function createRapidBuyWindow/);
  assert.match(windowFactory, /rapid-buy\.html/);
  assert.match(main, /async function openRapidBuyWindow/);
  assert.match(main, /async function refreshRapidBuyWindow/);
  assert.match(main, /searchService\.search\(\{[\s\S]{0,180}batch: 20/);
  assert.match(main, /async function openTradeFromRapidBuy/);
  assert.match(main, /async function pasteRegexText/);
  assert.match(main, /const listings = Array\.isArray\(payload\.listings\) \? payload\.listings\.slice\(0, 20\)/);

  // The compact window uses icon-only controls and at most 20 rows.
  for (const id of ['rb-refresh', 'rb-open-trade', 'rb-close']) {
    assert.match(rapidHtml, new RegExp(`id="${id}"`));
  }
  assert.match(rapidHtml, /<script src="\.\/js\/rapid-buy-regex\.js"><\/script>/);
  assert.match(rapidHtml, /<script src="\.\/js\/rapid-buy\.js"><\/script>/);
  assert.match(rapidJs, /slice\(0, 20\)/);
  assert.match(rapidJs, /state\.usedHighlights/);
  assert.match(rapidCss, /\.rb-action\.is-visited/);
  assert.match(rapidCss, /\.rb-action\.is-visited:hover/);
  assert.doesNotMatch(rapidCss, /\.rb-action\.is-visited[^{]*\{[^}]*cursor:\s*not-allowed/);
  assert.match(rapidJs, /state\.sold\.add\(key\)/);
  assert.match(rapidJs, /is-sold/);
  assert.match(rapidJs, /travelDisabled = !token \|\| sold/);
  assert.match(rapidJs, /if \(state\.sold\.has\(key\)\)/);
  assert.match(rapidCss, /\.rb-row\.is-sold\s*\{[^}]*background:/);
  assert.match(rapidCss, /\.rb-row\.is-sold \.rb-action:not\(:disabled\):hover/);
  assert.match(rapidCss, /\.rb-row\.is-sold \.rb-travel:disabled/);
  assert.match(rapidJs, /rapidBuyRefresh/);
  assert.match(rapidJs, /rapidBuyHighlight/);
  assert.match(rapidJs, /rapidBuyFocusGame/);
  const headRule = rapidCss.match(/\.rb-head\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(headRule, /-webkit-app-region:\s*drag/, 'the Rapid Buy header is the window drag handle');
  assert.match(headRule, /-webkit-user-select:\s*none/, 'dragging the title must not select its text');
  assert.match(headRule, /user-select:\s*none/);
  assert.match(rapidCss, /\.rb-title\b[^{]*\{[^}]*white-space:\s*nowrap/);
  assert.match(rapidCss, /\.rb-head-actions\s*\{[^}]*-webkit-app-region:\s*no-drag/);
});

test('Rapid Buy groups adjacent same-seller rows without touching rarity text colors', () => {
  const rapidCss = read('src/renderer/styles/rapid-buy.css');
  const rapidJs = read('src/renderer/js/rapid-buy.js');
  const windowFactory = read('src/main/window.js');
  const settings = read('src/main/settings.js');

  assert.match(rapidJs, /class="rb-seller-group"/);
  assert.match(rapidJs, /end - start >= 2/);
  assert.match(rapidJs, /listing\?\.account/);
  assert.match(rapidCss, /\.rb-seller-group\s*\{/);
  const groupBlock = rapidCss.match(/\.rb-seller-group\s*\{([^}]*)\}/)?.[1] || '';
  assert.doesNotMatch(groupBlock, /(?:^|[;{\s])color\s*:/, 'seller grouping may not set text color');
  assert.match(rapidCss, /\.rb-row\.rarity-unique \.rb-name \{ color: #d7a350; \}/);
  assert.match(rapidCss, /\.rb-row\.rarity-rare \.rb-name \{ color: #e2c568; \}/);
  assert.match(rapidCss, /\.rb-row\.rarity-magic \.rb-name \{ color: var\(--poe-rarity-magic, #7996fc\); \}/);
});

test('Rapid Buy is freely resizable and becomes an action-only strip when narrow', () => {
  const rapidCss = read('src/renderer/styles/rapid-buy.css');
  const windowFactory = read('src/main/window.js');
  const settings = read('src/main/settings.js');

  assert.match(windowFactory, /const RAPID_BUY_ACTION_ROW = 6 \* 24 \+ 5 \* 3;/);
  assert.match(windowFactory, /minWidth: 1, minHeight: 1/);
  assert.doesNotMatch(windowFactory, /RAPID_BUY\.maxHeight/);
  assert.match(settings, /rapidBuy: \{ x: null, y: null, width: 500, height: null \}/);
  assert.match(rapidCss, /@media \(max-width: 190px\)/);
  assert.match(rapidCss, /\.rb-name, \.rb-price \{ display: none; \}/);
  assert.match(rapidCss, /@media \(max-width: 130px\)/);
  assert.match(rapidCss, /@media \(max-width: 76px\)/);
});

test('Rapid Buy replaces the static search label with a reserved live status strip', () => {
  const rapidHtml = read('src/renderer/rapid-buy.html');
  const rapidCss = read('src/renderer/styles/rapid-buy.css');
  const rapidJs = read('src/renderer/js/rapid-buy.js');

  assert.doesNotMatch(rapidHtml, /Search:/i);
  assert.doesNotMatch(rapidJs, /Search:/);
  assert.doesNotMatch(rapidJs, /state\.label\b/);
  assert.match(
    rapidHtml,
    /<div class="rb-sub" id="rb-sub" role="status" aria-live="polite" aria-atomic="true"><\/div>/
  );
  assert.doesNotMatch(rapidHtml, /id="rb-status"/);
  assert.match(rapidJs, /subEl\.textContent = state\.statusMessage \|\| 'Ready'/);
  assert.match(rapidJs, /setStatus\('Refreshing listings…', 'loading'\)/);
  assert.match(rapidJs, /setStatus\('Listings refreshed\.', 'success'\)/);
  assert.match(rapidJs, /setStatus\('Item is already sold — travel disabled\.', 'warning'\)/);
  assert.doesNotMatch(rapidJs, /statusTimer|setTimeout/, 'status messages persist instead of timing out');
  const subRule = rapidCss.match(/\.rb-sub\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(subRule, /height:\s*27px/);
  assert.doesNotMatch(rapidCss, /\.rb-sub:empty/);
  for (const tone of ['info', 'success', 'warning', 'error', 'loading']) {
    assert.match(rapidCss, new RegExp(`\\.rb-sub\\.is-${tone}`));
  }
});

test('Rapid Buy Home sits before Refresh and runs one explicit /hideout command', () => {
  const rapidHtml = read('src/renderer/rapid-buy.html');
  const rapidJs = read('src/renderer/js/rapid-buy.js');
  const preload = read('src/preload/preload.js');
  const main = read('src/main/main.js').replace(/\r\n/g, '\n');

  const homeButton = rapidHtml.match(/<button[^>]*id="rb-home"[^>]*>[\s\S]*?<\/button>/)?.[0] || '';
  assert.match(homeButton, /aria-label="Return Home to Hideout"/);
  assert.match(homeButton, /<svg /);
  assert.doesNotMatch(homeButton, /<span|<strong|>[^<\s]/, 'Home stays an icon-only header button');
  const headerOrder = [...rapidHtml.matchAll(/<button[^>]*id="(rb-[^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(headerOrder.slice(0, 2), ['rb-home', 'rb-refresh']);
  assert.match(rapidJs, /window\.nyxih\?\.rapidBuyHome|window\.nyxih\.rapidBuyHome/);
  assert.match(preload, /rapidBuyHome: \(\) => ipcRenderer\.invoke\('nyxih:rapid-buy:home'\)/);
  assert.match(main, /ipcMain\.handle\('nyxih:rapid-buy:home', \(\) => goHomeFromRapidBuy\(\)\)/);

  const helperStart = main.indexOf('async function goHomeFromRapidBuy()');
  const helperEnd = main.indexOf('\n}\n', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'goHomeFromRapidBuy is defined');
  const helper = main.slice(helperStart, helperEnd + 3);
  assert.match(helper, /if \(rapidBuyHomePending\)/);
  assert.match(helper, /rapidBuyWindow\.isVisible\(\)/);
  assert.match(helper, /closeRapidBuyWindow\(\{ focusGame: false \}\)/);
  assert.match(helper, /runCustomHotkey\(\{ name: 'Rapid Buy Home', command: '\/hideout' \}\)/);
  assert.equal((helper.match(/runCustomHotkey\(/g) || []).length, 1);
  assert.doesNotMatch(helper, /sendChatCommand|sendCtrl|for\s*\(|while\s*\(/, 'no extra chat commands, retries or loops');
  assert.match(helper, /if \(SMOKE\)[\s\S]*?rapidBuyHomeSmokeAttempts \+= 1[\s\S]*?return/);

  assert.match(main, /statusText: document\.getElementById\('rb-sub'\)/);
  assert.match(main, /const rapidHomeClicked = rapidBuyWindow/);
  assert.match(main, /rapidBuyHomeSmokeAttempts !== 1/);
});

function makeElement() {
  const listeners = new Map();
  const classes = new Set();
  const attributes = new Map();
  return {
    innerHTML: '',
    textContent: '',
    title: '',
    disabled: false,
    dataset: {},
    className: '',
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name)
    },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    dispatch(type, event = {}) {
      for (const handler of listeners.get(type) || []) handler(event);
    },
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
    querySelectorAll() {
      return [];
    }
  };
}

function bootRapidBuy() {
  const rapidJs = read('src/renderer/js/rapid-buy.js');
  const regexArgs = [];
  const elements = {
    '#rb-list': makeElement(),
    '#rb-count': makeElement(),
    '#rb-sub': makeElement(),
    '#rb-refresh': makeElement(),
    '#rb-home': makeElement()
  };
  const byId = {
    'rb-home': elements['#rb-home'],
    'rb-open-trade': makeElement(),
    'rb-close': makeElement()
  };
  let showHandler = null;
  let resolveRefresh = null;
  const calls = { refresh: 0, home: 0 };
  const nyxih = {
    onRapidBuyShow(handler) {
      showHandler = handler;
    },
    rapidBuyState: async () => null,
    rapidBuyRefresh() {
      calls.refresh += 1;
      return new Promise((resolve) => {
        resolveRefresh = resolve;
      });
    },
    rapidBuyHome: async () => {
      calls.home += 1;
      return { ok: true };
    },
    rapidBuyHighlight: async () => ({ ok: true }),
    tradeSearchTravel: async () => ({ ok: false, status: 404, message: 'not found' }),
    rapidBuyFocusGame: async () => ({ ok: true }),
    rapidBuyOpenTrade: async () => ({ ok: true }),
    rapidBuyClose: async () => ({ ok: true })
  };
  const document = {
    querySelector: (selector) => elements[selector] || null,
    getElementById: (id) => byId[id] || elements[`#${id}`] || null
  };
  const window = { nyxih, NyxihRapidBuyRegex: { buildHighlightRegex: (args) => { regexArgs.push(args); return { regex: '"Smoke"' }; } } };
  vm.runInNewContext(rapidJs, { window, document, console }, { filename: 'rapid-buy.js' });
  return {
    elements,
    calls,
    nyxih,
    regexArgs,
    show(payload) {
      showHandler(payload);
    },
    resolveRefresh(result) {
      resolveRefresh(result);
    }
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('Rapid Buy passes active Endgame Filters into every highlight regex and clears them with the next payload', () => {
  const harness = bootRapidBuy();
  const filters = {
    'map_filters|map_tier': { min: 15, max: 15 },
    'map_filters|map_packsize': { min: 30 },
    'map_filters|map_iir': { min: 20 }
  };
  const listing = { id: 'waystone-one', typeLine: 'Waystone (Tier 15)', mods: [] };
  harness.show({ listings: [listing], stats: [], filters, total: 1, ignoredAccounts: [] });
  assert.equal(harness.regexArgs.length, 1);
  assert.equal(JSON.stringify(harness.regexArgs[0].filters), JSON.stringify(filters));
  assert.equal(harness.regexArgs[0].listing.id, listing.id);
  harness.show({ listings: [listing], stats: [], total: 1, ignoredAccounts: [] });
  assert.equal(JSON.stringify(harness.regexArgs.at(-1).filters), '{}');
});

test('Rapid Buy status updates show refreshing, persist the result and surface sold warnings', async () => {
  const harness = bootRapidBuy();
  const sub = harness.elements['#rb-sub'];
  const refresh = harness.elements['#rb-refresh'];
  const listing = {
    id: 'smoke-listing',
    name: 'Smoke Breach Tablet',
    account: 'SmokeSeller',
    hideoutToken: 'smoke-token'
  };
  const payload = { listings: [listing], stats: [], label: 'Hidden League', total: 1, ignoredAccounts: [] };

  assert.equal(sub.textContent, 'Ready');
  harness.show(payload);
  assert.equal(sub.textContent, 'Ready');
  assert.doesNotMatch(sub.textContent, /Search:|Hidden League/);

  refresh.dispatch('click');
  assert.equal(refresh.disabled, true);
  assert.equal(sub.textContent, 'Refreshing listings…');
  assert.match(sub.className, /\bis-loading\b/);
  assert.equal(sub.getAttribute('aria-busy'), 'true');
  harness.resolveRefresh({ ok: true, listings: [listing], stats: [], total: 2, ignoredAccounts: [] });
  await flush();
  assert.equal(sub.textContent, 'Listings refreshed.');
  assert.match(sub.className, /\bis-success\b/);
  assert.equal(sub.getAttribute('aria-busy'), 'false');
  assert.equal(refresh.disabled, false);
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(sub.textContent, 'Listings refreshed.', 'the status persists until the next action');

  harness.elements['#rb-list'].dispatch('click', {
    target: {
      closest: (selector) =>
        selector === '[data-rb-travel]'
          ? { dataset: { rbTravel: '0' }, classList: { add() {}, remove() {} } }
          : null
    }
  });
  await flush();
  assert.equal(sub.textContent, 'Item is already sold — travel disabled.');
  assert.match(sub.className, /\bis-warning\b/);
  assert.match(harness.elements['#rb-list'].innerHTML, /is-sold/);
});

test('Rapid Buy Home calls the preload API once per click and recovers after a rejected click', async () => {
  const harness = bootRapidBuy();
  const home = harness.elements['#rb-home'];
  const sub = harness.elements['#rb-sub'];
  const payload = { listings: [], stats: [], total: 0, ignoredAccounts: [] };
  harness.show(payload);

  let resolveHome;
  harness.nyxih.rapidBuyHome = () => {
    harness.calls.home += 1;
    return new Promise((resolve) => {
      resolveHome = resolve;
    });
  };
  home.dispatch('click');
  home.dispatch('click');
  assert.equal(harness.calls.home, 1);
  assert.equal(home.disabled, true);
  resolveHome({ ok: true });
  await flush();
  assert.equal(harness.calls.home, 1);
  assert.equal(home.disabled, true);

  harness.show(payload);
  assert.equal(home.disabled, false, 'showing Rapid Buy again restores the Home button');
  harness.nyxih.rapidBuyHome = async () => ({ ok: false, message: 'Rapid Buy is not open.' });
  home.dispatch('click');
  await flush();
  assert.equal(sub.textContent, 'Rapid Buy is not open.');
  assert.match(sub.className, /\bis-error\b/);
  assert.equal(home.disabled, false);
});
