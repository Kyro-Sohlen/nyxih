import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('Save Search lets the user choose a folder and filtered category, including new categories inside that folder', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  assert.match(html, /id="save-dialog-folder"/);
  assert.match(source, /function saveCategoriesForFolder\(folderId\)/);
  assert.match(source, /renderSaveCategoryOptions\(selected\?\.category \|\| state\.lastCategory \|\| ''\)/);
  assert.match(source, /folderId: validFolderId\(saveDialogFolder\.value\) \? saveDialogFolder\.value : '',/);
  assert.match(source, /state\.categoryFolders\[name\] = folderId;/);
  assert.match(source, /function savedFolderId\(item\)/);
  assert.match(source, /if \(savedFolderId\(item\) !== viewingFolderId\) continue;/);
});

test('saved searches can be moved by drag/drop or later edit into folders and categories', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  assert.match(html, /id="saved-move-dialog"/);
  assert.match(html, /id="saved-move-folder"/);
  assert.match(html, /id="saved-move-category"/);
  assert.match(source, /function openSavedMoveDialog\(id\)/);
  assert.match(source, /window\.nyxih\.tradeSearchUpdate\(\{ id, category, folderId \}\)/);
  assert.match(source, /data-saved-action="move"/);
  assert.match(source, /saved-folder-row\[data-open-folder\]/);
  assert.match(source, /void moveSavedItem\(draggedId, \{ folderId: folderRow\.dataset\.openFolder, category: 'Uncategorized' \}\);/);
  assert.match(source, /folderId: targetCategory === 'Uncategorized' \? \(viewingFolder\?\.id \|\| ''\) : categoryFolderId\(targetCategory\)/);
  assert.match(source, /items: items\.map\(\(entry\) => \(\{\s*id: entry\.id,\s*category: entry\.category \|\| '',\s*folderId: entry\.folderId \|\| ''/);
});

test('folders and categories have notes included in the share snapshot', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  assert.match(html, /id="folder-note"/);
  assert.match(html, /id="saved-note-dialog"/);
  assert.match(html, /id="saved-note-text"/);
  assert.match(source, /data-category-note=/);
  assert.match(source, /function openSavedNoteDialog\(kind, id, title\)/);
  assert.match(source, /folder\.note = value;/);
  assert.match(source, /state\.categoryNotes\[id\] = value;/);
  assert.match(source, /note: safeShareText\(state\.categoryNotes\[name\], 1000\)/);
  assert.match(source, /folder: \{ name: safeShareText\(folder\.name, 60\), note: safeShareText\(folder\.note, 1000\) \}/);
  assert.match(source, /note: safeShareText\(item\.note, 1000\)/);
});

test('folder sharing uses Cloudflare links: create, paste-to-import and explicit update/resync', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  const css = read('src/renderer/styles/search.css');
  assert.match(html, /id="import-shared-folder"/);
  assert.match(html, /id="share-import-dialog"/);
  assert.match(html, /id="folder-share-dialog"/);
  assert.match(source, /buildFolderSharePayload\(folderId\)/);
  assert.match(source, /kind: 'nyxih\.trade\.folder'/);
  assert.match(source, /window\.nyxih\.tradeSearchShareCreate\(/);
  assert.match(source, /window\.nyxih\.tradeSearchShareFetch\(/);
  assert.match(source, /window\.nyxih\.tradeSearchShareUpdate\(/);
  assert.match(source, /window\.nyxih\.tradeSearchImportShared\(\{ items: mapped\.items, removeIds: \[\] \}\)/);
  assert.match(source, /window\.nyxih\.tradeSearchImportShared\(\{\s*items: mapped\.items,\s*removeIds: oldItems\.map/);
  assert.match(source, /editToken: ''/);
  assert.match(source, /Local changes in this folder will be replaced/);
  assert.match(source, /Update from link/);
  assert.match(source, /Update from shared link/);
  assert.match(source, /state\.folderShares\[folder\.id\] =/);
  assert.match(source, /nyxih\.trade\.folderShares/);
  assert.match(source, /window\.nyxih\.libraryCopy\(folderShareUrl\.value\)/);
  // No accounts/roles/sync loops: recipient copy has no edit token, is local and editable.
  assert.match(css, /\.share-dialog-status/);
  assert.match(css, /\.share-url-row/);
});

test('saved-search run button is larger and its magnifier is centered', () => {
  const css = read('src/renderer/styles/search.css');
  const ggg = read('src/renderer/styles/search-ggg.css');
  const block = css.match(/\.saved-item-run \{[^}]+\}/)?.[0] || '';
  assert.match(block, /display:\s*inline-flex/);
  assert.match(block, /align-items:\s*center/);
  assert.match(block, /justify-content:\s*center/);
  assert.match(block, /width:\s*28px/);
  assert.match(block, /height:\s*28px/);
  assert.match(block, /padding:\s*0/);
  assert.match(block, /border:\s*1px solid var\(--stroke\)/);
  assert.match(css, /\.saved-item-run svg \{[^}]*display:\s*block;[^}]*width:\s*16px;[^}]*height:\s*16px;[^}]*margin:\s*auto/);
  assert.doesNotMatch(ggg, /\.saved-item-run \{ margin-right: 0; \}/);
});
