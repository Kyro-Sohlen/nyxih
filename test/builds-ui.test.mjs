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
  const buildSymbol = index.match(/<symbol id="i-build"[\s\S]*?<\/symbol>/)?.[0] || '';
  const notesSymbol = index.match(/<symbol id="i-notes"[\s\S]*?<\/symbol>/)?.[0] || '';
  assert.match(buildSymbol, /<circle/, 'Builds uses a node/tree icon, not the Notes page');
  assert.notEqual(buildSymbol, notesSymbol);
  assert.doesNotMatch(buildSymbol, /M5 3\.5h9\.5l4 4/);
  assert.ok(
    index.indexOf('data-view="mini"') < index.indexOf('id="rail-builds"') &&
      index.indexOf('id="rail-builds"') < index.indexOf('data-view="regex"'),
    'Builds sits directly under the Companion rail icon'
  );
  // The rail now opens the in-Companion Planning hub; the hub's Builds card
  // launches the full Builds window and its Atlas card opens the Atlas editor.
  assert.match(app, /rail-builds[\s\S]*?setView\('planning'\)/);
  assert.match(app, /data-planning-open="builds"[\s\S]*?openBuilds/);
  assert.match(app, /data-planning-open="atlas"[\s\S]*?openAtlas/);
  assert.match(windowSource, /function createBuildsWindow/);
  assert.match(windowSource, /surface\('builds\.html', preloadPath, \{ \.\.\.position, width, height \}, 'builds'\)/);
  assert.match(main, /let buildsWindow = null/);
  assert.match(main, /async function openBuildsWindow/);
  assert.match(main, /openBuilds: \(\) => openBuildsWindow\(\)/);
  assert.match(settings, /buildsWindow: \{ x: null, y: null, width: 1180, height: 800 \}/);
  assert.match(preload, /openBuilds: \(\) => ipcRenderer\.invoke\('nyxih:builds:open'\)/);
  assert.match(preload, /pobDecode: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:decode'/);
  assert.match(preload, /pobTrade: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:trade-item'/);
  assert.match(preload, /pobIcons: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:icons'/);
  assert.match(preload, /pobSources: \(\) => ipcRenderer\.invoke\('nyxih:pob:sources'\)/);
  assert.match(preload, /pobRead: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:read'/);
  assert.match(preload, /pobLocate: \(\) => ipcRenderer\.invoke\('nyxih:pob:locate'\)/);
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
  assert.match(script, /data-art-item/);
  assert.match(script, /data-weapon-set/);
  assert.match(script, /renderWeaponTabs/);
  assert.match(script, /weaponSlotInfo/);
  assert.doesNotMatch(script, /renderArtRow\('Flasks & charms'/);
  assert.doesNotMatch(script, /renderArtRow\('Jewels'/);
  assert.match(script, /pb-paper-doll/);
  assert.match(script, /showArtTip/);
  assert.match(html, /id="pb-tip"/);
  assert.match(html, /cdn\.poe2db\.tw/);
  assert.match(html, /id="pb-side-stats"/);
  assert.doesNotMatch(html, /id="pb-build-list"/);
  assert.match(script, /renderSourceBar/);
  assert.match(script, /loadPobBuild/);
  assert.match(script, /refreshPobSources/);
  assert.match(script, /Import from web/);
  assert.doesNotMatch(script, /pb-pobbar-path/);
  assert.doesNotMatch(script, /pb-build-title/);
  assert.match(script, /data-open-import/);
  assert.match(script, /data-gem-key/);
  assert.match(script, /contextmenu/);
  assert.match(script, /pobGemInfo/);
  assert.match(script, /pobPassiveTree/);
  assert.match(script, /pobTreeArt/);
  assert.match(script, /wireTreeArt/);
  assert.match(script, /drawTreeArt/);
  assert.match(script, /runtime\.allocatedPath/);
  assert.match(script, /connectionOrbit/);
  assert.match(script, /path\.arc\(/);
  assert.match(script, /gemTooltipHtml/);
  assert.match(script, /treeHoverSimilar/);
  assert.match(script, /kind: 'gem'/);
  assert.match(script, /kind: 'item'/);
  assert.match(script, /Cached stats belong to the exporter/);
  assert.match(css, /\.pb-paper-doll\s*\{/);
  assert.match(css, /\.pb-doll-frame\s*\{/);
  assert.match(css, /\.pb-weapon-tab\s*\{/);
  assert.match(css, /\.pb-side-stats\s*\{/);
  assert.match(css, /\.pb-pobbar\s*\{/);
  assert.match(css, /\.pb-art-row-jewel\s+\.pb-art-slot\s*\{/);
  assert.match(css, /\.pb-item-tip\s*\{/);
  assert.match(css, /\.pb-gem-row\.pb-skill-gem\s*\{/);
  assert.match(css, /\.pb-tree-card\s*\{/);
  assert.match(css, /\.pb-tree-node\s*\{/);
  assert.match(css, /\.pb-skill-grid\s*\{/);
  assert.match(css, /\.pb-gem-tip-uncut\s*\{/);
  assert.match(css, /\.pb-tree-art\s*\{/);
  assert.match(css, /\.pb-item-tooltip\s+\.pb-tip-section\s*\{/);
  assert.match(css, /\.pb-tip-mod\.is-crafted\s*\{/);
  assert.match(css, /\.pb-tip-socket\.is-str\s*\{/);
});

test('every Builds dropdown uses a short themed popup instead of the native Windows list', () => {
  const script = read('src/renderer/js/builds.js');
  const css = read('src/renderer/styles/builds.css');
  assert.match(script, /data-open-native-select/);
  assert.match(script, /function openNativeSelect\(trigger\)/);
  assert.match(script, /state\.menu = \{ kind: 'native-select', select \}/);
  assert.match(script, /target\.kind === 'native-select'/);
  assert.match(script, /dispatchEvent\(new Event\('change', \{ bubbles: true \}\)\)/);
  assert.ok(script.includes("if (event.target?.closest?.('#pb-menu')) return;"), 'scrolling the menu must not close it');
  assert.match(script, /data-build-game="poe1"/, 'PoE1 has its own library tab');
  assert.match(script, /data-build-game="poe2"/, 'PoE2 has its own library tab');
  assert.match(script, /function switchBuildGame\(game\)/);
  assert.match(script, /buildGameOf\(build\) === currentGame/, 'the source picker only shows the selected game');
  assert.match(script, /wireTreeArt|wireTree/);
  assert.match(css, /\.pb-select-native\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(css, /\.pb-menu\.is-native-select\s*\{[^}]*max-width:\s*330px/s);
  assert.match(css, /\.pb-menu-item-label\s*\{[^}]*text-overflow:\s*ellipsis/s);
  assert.match(css, /\.pb-art-row-flask \.pb-art-slot\s*\{\s*width:\s*52px;\s*height:\s*100px;/);
});
