import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

test('Builds is a real Companion rail window with bounded settings and overlay bundle', () => {
  const index = read('src/renderer/index.html');
  const app = read('src/renderer/js/app.js');
  const main = read('src/main/main.js');
  const windowSource = read('src/main/window.js');
  const settings = read('src/main/settings.js');
  const preload = read('src/preload/preload.js');
  const bundles = read('src/renderer/js/overlay-bundles.js');
  assert.match(index, /id="rail-builds"/);
  assert.match(index, /<symbol id="i-build"/);
  assert.match(app, /rail-builds[\s\S]*?openBuilds/);
  assert.match(windowSource, /function createBuildsWindow/);
  assert.match(windowSource, /surface\('builds\.html', preloadPath, \{ \.\.\.position, width, height \}, 'builds'\)/);
  assert.match(main, /let buildsWindow = null/);
  assert.match(main, /async function openBuildsWindow/);
  assert.match(main, /openBuilds: \(\) => openBuildsWindow\(\)/);
  assert.match(settings, /buildsWindow: \{ x: null, y: null, width: 1180, height: 800 \}/);
  assert.match(preload, /openBuilds: \(\) => ipcRenderer\.invoke\('nyxih:builds:open'\)/);
  assert.match(preload, /pobDecode: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:decode'/);
  assert.match(preload, /pobTrade: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:trade-item'/);
  assert.match(bundles, /nyxih-builds/);
});

test('Builds renders multi-preset PoB data with right-click item and gem trade actions', () => {
  const html = read('src/renderer/builds.html');
  const script = read('src/renderer/js/builds.js');
  const css = read('src/renderer/styles/builds.css');
  assert.match(html, /id="pb-import-input"/);
  assert.match(html, /pobb\.in/);
  assert.match(html, /SolvedExile/);
  assert.match(script, /commonPresetTitles/);
  assert.match(script, /parseSolvedExileBuild/);
  assert.match(script, /data-common-preset/);
  assert.match(script, /data-item-set/);
  assert.match(script, /data-tree-spec/);
  assert.match(script, /data-skill-set/);
  assert.match(script, /data-slot-index/);
  assert.match(script, /data-gem-key/);
  assert.match(script, /contextmenu/);
  assert.match(script, /kind: 'gem'/);
  assert.match(script, /kind: 'item'/);
  assert.match(script, /Cached PoB stats are saved only for the active preset/);
  assert.match(css, /\.pb-item-grid\s*\{/);
  assert.match(css, /\.pb-gem-row\s*\{/);
  assert.match(css, /\.pb-tree-card\s*\{/);
});
