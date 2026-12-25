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

test('build smoke saves and restores the user build library instead of leaving fixtures behind', () => {
  assert.match(smoke, /let savedBuildLibrary = null;/);
  assert.match(smoke, /savedBuildLibrary = await companionWindow\.webContents\.executeJavaScript/);
  assert.match(smoke, /localStorage\.setItem\(key, value\)/);
});
