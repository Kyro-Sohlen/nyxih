import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/renderer/js/builds.js', import.meta.url), 'utf8');

test('the full-tree bitmap uses a 32M-pixel budget and keeps only the active build', () => {
  assert.match(source, /const TREE_WORLD_PIXEL_BUDGET = 32_000_000;/);
  assert.match(source, /Math\.sqrt\(TREE_WORLD_PIXEL_BUDGET \/ Math\.max\(1, cw \* ch\)\)/);
  assert.doesNotMatch(source, /Math\.sqrt\(8_000_000 \/ Math\.max\(1, cw \* ch\)\)/);
  assert.match(source, /while \(treeWorldCaches\.size > 1\)/);
  assert.match(source, /pixels: worldCanvas\.width \* worldCanvas\.height/);
});

test('the full-tree bitmap previews panning at every zoom without rebuilding the viewport mid-drag', () => {
  // Always take the world-preview path when the full tree is available; the
  // old k <= 4.001 cutoff is gone.
  assert.match(source, /const useWorld = Boolean\(world\?\.canvas\);/);
  assert.match(
    source,
    /if \(cached\?\.canvas && \(cached\.k \|\| 1\) >= \(world\.k \|\| 1\)\) \{[\s\S]*?cached\.cw \* \(sx \/ sx0\) \* crispRatio/
  );
  assert.match(source, /function scheduleTreeArtRefresh\(delay = 110\) \{\s*\n\s*\/\/ Debounce/);
  assert.match(source, /if \(treeArtRefreshTimer\) clearTimeout\(treeArtRefreshTimer\);\s*\n\s*treeArtRefreshTimer = setTimeout/);
  assert.match(source, /if \(cachedScene\) \{[\s\S]{0,250}ctx\.drawImage\(cachedScene, 0, 0\);/);
});

test('the static crisp frame is used only while the world bitmap is not being enlarged', () => {
  assert.match(
    source,
    /if \(!runtime\._buildingWorld\) \{[\s\S]*?canvas\.dataset\.worldPixels[\s\S]*?if \(treeView\.k <= \(world\.k \|\| 1\) \+ 0\.001\) \{/
  );
  assert.doesNotMatch(source, /if \(!runtime\._buildingWorld && treeView\.k <= 4\.001\)/);
  assert.doesNotMatch(source, /const useWorld = world\?\.canvas && treeView\.k <= 4\.001/);
  assert.match(source, /A full-tree bitmap at 32M pixels costs ~128 MB/);
});

test('weapon-set nodes use tinted active-frame sprites with thin connector paths, not glowing rings', () => {
  assert.match(source, /function tintTreeArtSprite\(image, rect, color\)/);
  assert.match(source, /tintedCtx\.globalCompositeOperation = 'source-in';/);
  assert.match(source, /const tinted = tintTreeArtSprite\(images\.frame, poe2Frame, weaponSetColor\);/);
  assert.doesNotMatch(source, /drawTreeWeaponSetRings/);
  assert.match(source, /ctx\.lineWidth = 0\.46;/);
  assert.match(source, /ctx\.shadowBlur = 1\.15;/);
});

test('inactive-tab tree/item resources are released and closing Builds destroys its renderer', () => {
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.match(source, /function releaseTreeArtMemory\(\)/);
  assert.match(source, /canvas\.width = 1;\s*\n\s*canvas\.height = 1;/);
  assert.match(source, /treeWorldCaches\.clear\(\);/);
  assert.match(source, /runtime\.worldCache = null;\s*\n\s*runtime\.sceneCache = null;/);
  assert.match(source, /treeRuntime = null;\s*\n\s*treeDrag = null;/);
  assert.match(source, /if \(state\.tab !== 'tree'\) releaseTreeArtMemory\(\);/);
  assert.match(source, /treeImageCache\.clear\(\);[\s\S]{0,120}treeArtReadyKey = '';/);
  assert.match(source, /if \(state\.tab !== 'items'\) \{[\s\S]{0,120}artIconCache\.clear\(\);[\s\S]{0,100}gemInfoCache\.clear\(\);/);
  const close = main.slice(main.indexOf('function closeBuildsWindow() {'), main.indexOf('async function openMarketFavorites()', main.indexOf('function closeBuildsWindow() {')));
  assert.match(close, /buildsWindow\.destroy\(\);/);
  assert.doesNotMatch(close, /buildsWindow\.hide\(\)/);
});
