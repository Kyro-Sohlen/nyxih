import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('Builds has a default, configurable global hotkey (Alt+B)', () => {
  const settings = read('src/main/settings.js');
  const main = read('src/main/main.js');
  const settingsView = read('src/renderer/js/views/settings.js');
  const customView = read('src/renderer/js/views/custom-hotkeys.js');
  const app = read('src/renderer/js/app.js');
  assert.match(settings, /timerOpen: 'Control\+Shift\+T',\s*openBuilds: 'Alt\+B'/);
  assert.match(main, /openBuilds: \(\) => \{\s*writeHotkeyDebug\(\{ event: 'fired', action: 'openBuilds' \}\);/);
  assert.match(main, /buildsWindow && !buildsWindow\.isDestroyed\(\) && buildsWindow\.isVisible\(\)\) closeBuildsWindow\(\)/);
  assert.match(main, /else openBuildsWindow\(\)\.catch/);
  assert.match(main, /openBuilds: 'Open \/ hide Builds'/);
  assert.match(customView, /openBuilds: 'Open \/ hide Builds'/);
  assert.doesNotMatch(settingsView, /openBuilds: 'Open \/ hide Builds'/);
  assert.match(app, /openBuilds: 'Builds'/);
  const accelerators = [...settings.matchAll(/\b(?:toggleClickThrough|toggleVisibility|refresh|priceCheck|compareItems|screenCheck|regexSearch|tradeSearch|toggleGuide|timerInstant|timerOpen|openBuilds): '([^']+)'/g)]
    .map((match) => match[1]);
  assert.equal(accelerators.filter((value) => value === 'Alt+B').length, 1, 'Alt+B is declared once');
  assert.equal(new Set(accelerators).size, accelerators.length, 'the new default does not collide with existing defaults');
});

test('Builds hotkey action is shared with the startup smoke path', () => {
  const main = read('src/main/main.js');
  const actions = main.slice(main.indexOf('const HOTKEY_ACTIONS = {'), main.indexOf('const HOTKEY_LABELS = {'));
  assert.match(actions, /openBuilds: \(\) => \{/);
  assert.match(main, /function runHotkeyAction\(action\)/);
  assert.match(main, /runHotkeyAction\('openBuilds'\)/);
});
