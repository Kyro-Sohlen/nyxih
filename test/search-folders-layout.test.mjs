import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('saved searches support folders, navigation and moving categories', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  const css = read('src/renderer/styles/search.css');

  assert.match(html, /id="new-folder"/);
  assert.match(html, /id="saved-head-folder"/);
  assert.match(html, /id="saved-folder-back"/);
  assert.match(html, /id="saved-folder-title"/);
  assert.match(html, /id="saved-folder-title-row"/);
  assert.match(html, /id="saved-new-folder"/);
  assert.match(html, /id="saved-folder-edit"/);
  assert.match(html, /id="category-move-menu"/);

  assert.match(source, /folders: \[\]/);
  assert.match(source, /categoryFolders: \{\}/);
  assert.match(source, /nyxih\.trade\.folders/);
  assert.match(source, /nyxih\.trade\.categoryFolders/);
  assert.match(source, /function categoriesInFolder/);
  assert.match(source, /function rootCategories/);
  assert.match(source, /function setCategoryFolder/);
  assert.match(source, /function openCategoryMoveMenu/);
  assert.match(source, /function showNewFolder/);
  assert.match(source, /data-open-folder=/);
  assert.match(source, /data-category-move=/);
  assert.match(source, /state\.currentFolderId = folderId/);
  assert.match(source, /state\.currentFolderId = ''/);
  assert.match(source, /savedFolderTitleRow\.hidden = !folder/);
  assert.match(source, /state\.categoryFolders\[name\] = folder\.id/);
  assert.match(source, /This folder has no categories yet\./);
  assert.match(source, /Folder deleted\. Its categories are now at the top level\./);

  // The saved column should use its width edge-to-edge; do not reintroduce the
  // old 10px side padding that squeezed long folder/category names.
  assert.match(css, /\.saved-pane \{[\s\S]*?padding: 9px 0 10px/);
  assert.doesNotMatch(css, /\.saved-pane \{[\s\S]*?padding: 11px 10px/);
  assert.match(css, /\.saved-folder-row \{/);
  assert.match(css, /\.saved-folder-back \{/);
  assert.match(css, /\.saved-group-items \{[^}]*padding-left: 4px/);
});

test('Trade Search keeps the single stat-filter layout without a Layout toggle', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  const css = read('src/renderer/styles/search.css');
  const gggCss = read('src/renderer/styles/search-ggg.css');

  assert.doesNotMatch(html, /trade-layout-toggle|trade-layout-btn/);
  assert.match(html, /id="filters-groups"/);
  assert.match(html, /id="stat-filter-block"/);
  const filtersStart = html.indexOf('<aside class="filters-pane" id="filters-pane">');
  const statsStart = html.indexOf('<section class="stats-pane">');
  assert.ok(filtersStart > 0 && statsStart > filtersStart);
  const filtersHtml = html.slice(filtersStart, statsStart);
  assert.match(filtersHtml, /id="filters-groups"[\s\S]*?id="stat-filter-block"[\s\S]*?id="selected-stats"/);
  assert.doesNotMatch(html.slice(statsStart, html.indexOf('</section>', statsStart)), /id="stat-filter-block"/);

  assert.doesNotMatch(source, /normalizeTradeLayout|applyTradeLayout|state\.tradeLayout/);
  assert.doesNotMatch(source, /trade-layout-toggle/);

  assert.match(css, /\.filters-pane > \.stat-filter-block/);
  assert.match(css, /\.stat-filter-block \.stat-search/);
  assert.doesNotMatch(css, /\.search-main\.layout-stacked|\.trade-layout-btn/);
  assert.match(gggCss, /\.search-main\.filters-collapsed \.stat-filter-block \{ display: none; \}/);
});
