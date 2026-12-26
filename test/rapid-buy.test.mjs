import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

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
