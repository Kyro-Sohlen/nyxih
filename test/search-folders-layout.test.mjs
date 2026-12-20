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

test('Trade Search has a persisted two-state layout with the stat filters in the filter column', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  const css = read('src/renderer/styles/search.css');
  const gggCss = read('src/renderer/styles/search-ggg.css');
  const settings = read('src/main/settings.js');

  assert.match(html, /id="query-league"[\s\S]*?id="trade-layout-toggle"/);
  assert.match(html, /id="filters-groups"/);
  assert.match(html, /id="stat-filter-block"/);
  assert.match(html, /id="stat-filter-block"[\s\S]*?id="selected-stats"[\s\S]*?<\/div>\s*<div class="trade-toolbar"/);

  assert.match(source, /function normalizeTradeLayout/);
  assert.match(source, /function applyTradeLayout/);
  assert.match(source, /filtersPane\.appendChild\(statFilterBlock\)/);
  assert.match(source, /statsPane\.insertBefore\(statFilterBlock, toolbar \|\| statsPane\.firstChild\)/);
  assert.match(source, /applyTradeLayout\(settings\.trade\?\.layout\)/);
  assert.match(source, /window\.nyxih\.updateSettings\?\.\(\{ trade: \{ layout: next \} \}\)/);
  assert.match(settings, /layout: 'split'/);
  assert.match(settings, /patch\.trade\.layout === 'split' \|\| patch\.trade\.layout === 'stacked'/);

  assert.match(css, /\.filters-pane > \.stat-filter-block/);
  assert.match(css, /\.stat-filter-block \.stat-search/);
  assert.match(css, /\.search-main\.layout-stacked \.filters-pane \.stat-filter-block \.stat-suggestions \{[\s\S]*?bottom: 100%/);
  assert.match(gggCss, /\.search-main\.filters-collapsed \.stat-filter-block \{ display: none; \}/);
});
