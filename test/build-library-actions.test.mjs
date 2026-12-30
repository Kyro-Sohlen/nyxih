import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const builds = fs.readFileSync(new URL('../src/renderer/js/builds.js', import.meta.url), 'utf8');
const smoke = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
const styles = fs.readFileSync(new URL('../src/renderer/styles/builds.css', import.meta.url), 'utf8');

test('local build library exposes in-place rename and remove controls', () => {
  assert.match(builds, /function renameBuild\(/);
  assert.match(builds, /data-rename-build/);
  assert.match(builds, /data-save-build-name/);
  assert.match(builds, /data-cancel-build-rename/);
  assert.match(builds, /data-remove-build/);
  assert.match(builds, /state\.builds\.some\(\(entry\) => entry\.id === build\.id\)/);
  assert.match(styles, /\.pb-build-name-input/);
  assert.match(styles, /\.pb-btn-danger/);
});

test('saved Path of Building-folder builds can be removed from Nyxih without deleting their source files', () => {
  assert.match(builds, /const HIDDEN_POB_KEY = 'nyxih\.pobLibrary\.hidden\.v1'/);
  assert.match(builds, /function readHiddenPobBuildIds\(/);
  assert.match(builds, /build\.source === 'pob-file' && build\.pobBuildId/);
  assert.match(builds, /data-remove-build="\$\{esc\(build\.pobBuildId\)\}"/);
  assert.match(builds, /function applyPobScanResult\(result\)/);
  assert.match(builds, /allBuilds\.filter\(\(build\) => !hiddenPobBuildIds\.has\(String\(build\.id\)\)\)/);
  assert.match(builds, /async function removePobFileBuild\(id\)/);
  assert.match(builds, /The original file in your Path of Building folder will not be deleted\./);
  assert.match(builds, /Your Path of Building file is unchanged\./);
});

test('build smoke saves and restores the user build library instead of leaving fixtures behind', () => {
  assert.match(smoke, /let savedBuildLibrary = null;/);
  assert.match(smoke, /savedBuildLibrary = await companionWindow\.webContents\.executeJavaScript/);
  assert.match(smoke, /localStorage\.setItem\(key, value\)/);
});
