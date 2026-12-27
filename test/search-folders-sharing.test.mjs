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
  assert.match(html, /id="saved-folder-note"[^>]*>Open Note<\/button>/);
  assert.doesNotMatch(html, /id="saved-note-dialog"|id="saved-note-text"/);
  assert.match(source, /data-category-note=/);
  assert.match(source, /data-category-open-note=/);
  assert.match(source, /data-saved-open-note=/);
  assert.match(source, /function openSavedNoteDialog\(kind, id, title\)/);
  assert.match(source, /window\.nyxih\.tradeSearchContainerNoteOpen\?\.\(\{/);
  assert.match(source, /window\.nyxihApplyContainerNote = \(kind, id, noteText\) =>/);
  assert.match(source, /folder\.note = value;/);
  assert.match(source, /state\.categoryNotes\[id\] = value;/);
  assert.match(source, /note: safeShareText\(state\.categoryNotes\[name\], 1000\)/);
  assert.match(source, /folder: \{ name: safeShareText\(folder\.name, 60\), note: safeShareText\(folder\.note, 1000\) \}/);
  assert.match(source, /note: safeShareText\(item\.note, 1000\)/);
});

test('folder, category and saved-search notes share the dedicated note window with Open Note chips instead of previews', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  const noteWindow = read('src/renderer/js/note-window.js');
  const main = read('src/main/main.js');
  const preload = read('src/preload/preload.js');
  const ipc = read('src/main/ipc.js');
  const css = read('src/renderer/styles/search.css');

  assert.match(noteWindow, /'search-folder': 'Folder note'/);
  assert.match(noteWindow, /'search-category': 'Category note'/);
  assert.match(noteWindow, /kind: note\.mode === 'search-folder' \? 'folder' : 'category'/);
  assert.match(main, /tradeSearchContainerNoteOpen: \(payload = \{\}\) =>/);
  assert.match(main, /mode: kind === 'folder' \? 'search-folder' : 'search-category'/);
  assert.match(main, /window\.nyxihApplyContainerNote && window\.nyxihApplyContainerNote/);
  assert.match(preload, /tradeSearchContainerNoteOpen:/);
  assert.match(ipc, /nyxih:trade-search:container-note-open/);

  // With a note, the saved row offers a real tiny Open Note button and does
  // not print the note body/preview under its name. Same for folder/category.
  assert.match(source, /class="saved-note-chip saved-item-note-btn"[^>]*data-saved-open-note=/);
  assert.match(source, /class="saved-note-chip saved-category-note-btn"[^>]*data-category-open-note=/);
  assert.doesNotMatch(source, /class="saved-item-note"|class="saved-category-note"|savedFolderNote\.textContent = folderNote/);
  assert.doesNotMatch(html, /class="saved-folder-note"/);
  assert.match(source, /window\.nyxih\.tradeSearchNoteOpen\?\.\(button\.dataset\.savedOpenNote\)/);
  assert.match(source, /savedFolderNote\.addEventListener\('click', \(\) => \{/);
  assert.match(source, /<div class="saved-item-main" data-saved-id="\$\{esc\(item\.id\)\}" role="button" tabindex="0" draggable="true"/);
  const chip = css.match(/\.saved-note-chip \{[^}]+\}/)?.[0] || '';
  assert.match(chip, /height:\s*19px/);
  assert.match(chip, /font:\s*13px\/1/);
  assert.match(css, /\.saved-item-note-btn \{ margin-top: 3px; \}/);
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

test('right-clicking anywhere in the saved-searches column offers add category, folder and contextual notes', () => {
  const html = read('src/renderer/search.html');
  const source = read('src/renderer/js/search.js');
  assert.match(html, /id="saved-context-menu"/);
  assert.match(source, /function openSavedContextMenu\(event\)/);
  assert.match(source, /document\.querySelector\('\.saved-pane'\)\.addEventListener\('contextmenu', openSavedContextMenu\)/);
  assert.match(source, /data-context-action="new-category"/);
  assert.match(source, /data-context-action="new-folder"/);
  assert.match(source, /data-context-action="folder-note"/);
  assert.match(source, /<span>Add new Category<\/span>/);
  assert.match(source, /<span>Add new folder<\/span>/);
  assert.match(source, /folderHasNote \? 'Open folder note' : 'Add note to this folder'/);
  assert.match(source, /data-context-action="category-note"/);
  assert.match(source, /categoryHasNote \? 'Open category note' : 'Add note to category'/);
  assert.match(source, /else if \(action === 'folder-note' && contextFolder\)/);
  assert.match(source, /else if \(action === 'category-note' && contextCategory\)/);
});
