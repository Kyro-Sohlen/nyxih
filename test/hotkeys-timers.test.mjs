import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const exists = (file) => fs.existsSync(new URL(`../${file}`, import.meta.url));

test('new default hotkeys: Helper toggle, instant timer, open timers', () => {
  const settings = read('src/main/settings.js');
  const settingsView = read('src/renderer/js/views/settings.js');
  const customView = read('src/renderer/js/views/custom-hotkeys.js');
  const app = read('src/renderer/js/app.js');
  assert.match(settings, /toggleGuide: 'Control\+Shift\+G'/);
  assert.match(settings, /timerInstant: 'Alt\+T'/);
  assert.match(settings, /timerOpen: 'Control\+Shift\+T'/);
  assert.match(customView, /toggleGuide: 'Toggle Helper \/ area guide'/);
  assert.match(customView, /timerInstant: 'Start instant timer \(default category\)'/);
  assert.match(customView, /timerOpen: 'Open in-progress timers \(paused too\)'/);
  assert.doesNotMatch(settingsView, /Toggle Helper \/ area guide|Start instant timer/);
  assert.match(app, /toggleGuide: 'Helper \/ area guide'/);
  assert.match(app, /timerInstant: 'instant timer'/);
  assert.match(app, /timerOpen: 'open timers'/);
  // New defaults must not collide with each other or the existing defaults.
  const defaults = [...settings.matchAll(/(\w+): '((?:Control|Alt|Shift)[^']+)'/g)]
    .filter((match) => !['toggleClickThrough', 'toggleVisibility', 'refresh'].includes(match[1]) || true)
    .map((match) => match[2]);
  for (const accelerator of ['Control+Shift+G', 'Alt+T', 'Control+Shift+T']) {
    assert.equal(
      defaults.filter((value) => value === accelerator).length,
      1,
      `${accelerator} declared once`
    );
  }
});

test('hotkey actions are shared by registration and smoke: guide toggle, instant timer, open timers', () => {
  const main = read('src/main/main.js');
  for (const action of ['toggleGuide', 'timerInstant', 'timerOpen']) {
    assert.match(main, new RegExp(`${action}: \\(\\) => \\{`), `${action} handler`);
  }
  assert.match(main, /const HOTKEY_ACTIONS = \{/);
  assert.match(main, /function runHotkeyAction\(action\)/);
  assert.match(main, /const actions = HOTKEY_ACTIONS;/);
  assert.match(main, /toggleGuide: \(\) => \{\s*writeHotkeyDebug\(\{ event: 'fired', action: 'toggleGuide' \}\);\s*toggleMiniGuide\(\);/);
  assert.match(main, /timerInstant: \(\) => \{\s*writeHotkeyDebug\(\{ event: 'fired', action: 'timerInstant' \}\);\s*startInstantTimer\(\);/);
  assert.match(main, /timerOpen: \(\) => \{\s*writeHotkeyDebug\(\{ event: 'fired', action: 'timerOpen' \}\);\s*openStopwatchView\(\);/);
  assert.match(main, /function startInstantTimer\(\)/);
  assert.match(main, /mini\.command\(\{ action: 'instant-timer' \}\)/);
  assert.match(main, /function openStopwatchView\(\)/);
  assert.match(main, /sendWhenReady\(companionWindow, 'nyxih:mini:open'\)/);
  assert.match(main, /openMini: \(\) => openStopwatchView\(\)/);
  // Opening timers must open the Stopwatch list in Companion, including paused cards.
  assert.match(main, /runHotkeyAction\('timerOpen'\)/);
  assert.match(main, /openTimersState\.cards\.some/);
  assert.match(main, /text\.includes\('Paused'\)/);
  // Instant timer creates + starts + shows the panel in one command.
  assert.match(read('src/main/mini.js'), /instantTimer\(\{ name, presetId \} = \{\}\)/);
  assert.match(read('src/main/mini.js'), /status: 'running'/);
  assert.match(read('src/main/mini.js'), /showInPanel: true/);
  assert.match(read('src/main/mini.js'), /case 'instant-timer'/);
});

test('hotkey capture accepts bare F1-F24 and Shift+letter bindings without migration', () => {
  const main = read('src/main/main.js');
  const capture = main.slice(main.indexOf('function handleCapturedKey'), main.indexOf('function setHotkeyCapture'));
  assert.match(capture, /const standaloneKey = .*F\\d\+.*Home.*End.*PageUp.*PageDown.*Insert.*Delete.*ArrowUp/);
  assert.match(capture, /if \(!modifierPressed && !standaloneKey\)/);
  assert.match(capture, /F1–F24/);
  // Shift+D must survive both capture and registration; the old typing guard and
  // startup migration converted it to Control+Shift+D.
  assert.doesNotMatch(main, /unsafeShiftHotkey/);
  assert.doesNotMatch(main, /migrateUnsafeHotkeys/);
  assert.match(main, /globalShortcut\.register\(accelerator, run\)/);
});

test('hotkey reassignment warns, clears the old action, and shows Not set', () => {
  const main = read('src/main/main.js');
  const app = read('src/renderer/js/app.js');
  const settingsView = read('src/renderer/js/views/settings.js');
  const customView = read('src/renderer/js/views/custom-hotkeys.js');
  assert.match(main, /dialog\.showMessageBox\(companionWindow, options\)/);
  assert.match(main, /buttons: \['Reassign', 'Cancel'\]/);
  assert.match(main, /will be left without a hotkey/);
  assert.match(main, /hotkeys\[conflict\.action\] = ''/);
  assert.match(main, /emitHotkeyCapture\(\{ ok: true, accelerator, target, reassigned \}\)/);
  assert.match(main, /if \(conflicts\.length\) \{\s*endHotkeyCapture\(\);\s*void confirmHotkeyReassign/);
  assert.match(app, /Array\.isArray\(result\.reassigned\)/);
  assert.match(app, /result\.reassigned\.length === 1 \? 'is' : 'are'/);
  assert.match(app, /now not set/);
  assert.doesNotMatch(settingsView, /Not set|data-rebind/);
  assert.match(customView, /Not set/);
  assert.match(read('src/main/settings.js'), /value === '' \|\| \/\^\[A-Za-z0-9\+\]\{1,64\}\$\//);
});

test('the N lens is hideable and the Companion hotkey still opens Companion', () => {
  const settings = read('src/main/settings.js');
  const settingsView = read('src/renderer/js/views/settings.js');
  const customView = read('src/renderer/js/views/custom-hotkeys.js');
  const app = read('src/renderer/js/app.js');
  const main = read('src/main/main.js');
  assert.match(settings, /lensPlacement: 1, showLens: true/);
  assert.match(settings, /typeof patch\.ui\.showLens === 'boolean'/);
  assert.match(settingsView, /id="show-lens"/);
  assert.match(settingsView, /ctx\.save\(\{ ui: \{ showLens: showLens\.checked \} \}\)/);
  assert.match(customView, /toggleVisibility: 'Open \/ hide Companion'/);
  assert.doesNotMatch(settingsView, /toggleVisibility: 'Open \/ hide Companion'/);
  assert.match(app, /toggleVisibility: 'open \/ hide Companion'/);
  // The hotkey action is the existing Companion toggle, independent of the lens.
  assert.match(main, /toggleVisibility: toggleCompanion/);
  // The lens must stay hidden even when game/Companion focus would normally
  // reveal it, and toggling the setting applies immediately.
  assert.match(main, /function revealLens\([\s\S]*?settingsStore\.get\(\)\.ui\?\.showLens === false/);
  assert.match(main, /function syncLensVisibility\([\s\S]*?settingsStore\.get\(\)\.ui\?\.showLens === false/);
  assert.match(main, /Object\.prototype\.hasOwnProperty\.call\(patch\.ui, 'showLens'\)[\s\S]*?syncLensVisibility\(\)/);
});

test('the little i toggle window is removed; Helper stays in the Companion menu and hotkey', () => {
  assert.equal(exists('src/renderer/guide-toggle.html'), false);
  assert.equal(exists('src/renderer/js/guide-toggle.js'), false);
  const main = read('src/main/main.js');
  const window = read('src/main/window.js');
  const overlayHost = read('src/renderer/js/overlay-host.js');
  const build = read('scripts/build-overlay-bundles.mjs');
  for (const source of [main, window, overlayHost, build]) {
    assert.doesNotMatch(
      source,
      /guideToggleWindow|createGuideToggleWindow|GUIDE_TOGGLE|guide-toggle\.html|guide-toggle\.js|#nyxih-guide-toggle|'guide-toggle'/
    );
  }
  const miniView = read('src/renderer/js/views/mini.js');
  assert.match(miniView, /id="mini-guide-toggle"/);
  assert.match(main, /function toggleMiniGuide\(\)/);
  assert.match(main, /mini\.setGuide\(!mini\.state\(\)\.guideOn\)/);
  // No i button hover/press branch survives in the global mouse hook.
  assert.doesNotMatch(main, /guideTogglePress|guideClick &&|guideClick\)/);
  // Helper/lens overlap resolution stays; there is no third window to place.
  assert.match(main, /function resolveLensGuideOverlapInner/);
  assert.match(main, /guideLensOverlapResolved = !rectsOverlap\(movedIcon, movedGuide, 0\);/);
});

test('Stopwatch has an Instant action and smoke protects existing timers with a snapshot', () => {
  const stopwatch = read('src/renderer/js/views/stopwatch.js');
  assert.match(stopwatch, /id="mini-instant"/);
  assert.match(stopwatch, /command\(ctx, 'instant-timer'\)/);
  const main = read('src/main/main.js');
  assert.match(main, /miniBackup = mini\.snapshot\(\)/);
  assert.match(main, /mini\.restore\(miniBackup\)/);
  assert.match(main, /miniRestoredOk/);
  assert.match(main, /restoreSmokeMini\(\)/);
  assert.match(read('src/main/mini.js'), /snapshot\(\) \{/);
  assert.match(read('src/main/mini.js'), /restore\(snapshot\) \{/);
  // Smoke checks both hotkeys end-to-end with the same action map as the real keys.
  for (const flag of ['guideHotkeyOk', 'timerHotkeyOk', 'timerOpenHotkeyOk', 'hotkeyRegistrationOk']) {
    assert.match(main, new RegExp(flag));
  }
});
