import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('hidden auxiliary windows are reaped almost immediately while core, live-search and login windows stay protected', () => {
  const source = read('src/main/main.js');
  assert.match(source, /function sweepHiddenWindows\(\)/);
  assert.match(source, /function startHiddenWindowReaper\(\)/);
  assert.match(source, /function hookHiddenWindow\(win\)/);
  assert.match(source, /win\.on\('show', \(\) => hiddenWindowSince\.delete\(win\)\)/);
  assert.match(source, /win\.on\('hide', \(\) => hiddenWindowSince\.set\(win, Date\.now\(\)\)\)/);
  assert.match(source, /const HIDDEN_REAP_FAST_MS = 1000;/);
  assert.match(source, /const HIDDEN_REAP_FORM_MS = 1500;/);
  assert.match(source, /const HIDDEN_REAP_AUTH_MS = 3000;/);
  assert.match(source, /setInterval\(sweepHiddenWindows, 1000\)/);
  assert.match(source, /liveSearch\.getState\(\)\.length > 0/);
  assert.match(source, /if \(guard && !guard\(\)\)/);
  assert.match(source, /\['companion', companionWindow, HIDDEN_REAP_FAST_MS, null\]/);
  assert.match(source, /\['icon', iconWindow, HIDDEN_REAP_FAST_MS, null\]/);
  assert.match(source, /\[incomingRequestWindow, tradeLoginWindow\]/);
  assert.match(source, /reapHiddenWindow\(win, 'stale-auth-window'/);
  assert.match(source, /win\.destroy\(\)/);
  assert.match(source, /startHiddenWindowReaper\(\);/);
});

test('startup uses no blank keeper renderer, no hidden price warmup, and closes the hidden GGG reader after reads', () => {
  const source = read('src/main/main.js');
  assert.doesNotMatch(source, /keeperWindow/);
  assert.doesNotMatch(source, /schedulePriceWarmup\(/);
  assert.doesNotMatch(source, /schedulePriceWindowWarmup\(/);
  assert.match(source, /let gggAccountReadsInFlight = 0;/);
  assert.match(source, /function scheduleGggSessionWindowClose\(\)/);
  assert.match(source, /gggSession\.closeGggSessionWindows\(\);\s*\n\s*\}, 750\);/);
  const allClosed = source.slice(source.indexOf("app.on('window-all-closed'"), source.indexOf("app.on('will-quit'"));
  assert.doesNotMatch(allClosed, /app\.quit\(\)/);
  assert.doesNotMatch(source, /warmPriceData\s*,/);
  const fetchStart = source.indexOf('async function fetchGggAccountCharacters');
  const fetchEnd = source.indexOf('function scheduleGggSessionWindowClose');
  assert.match(source.slice(fetchStart, fetchEnd), /gggAccountReadsInFlight \+= 1/);
  assert.match(source.slice(fetchStart, fetchEnd), /finally \{\s*\n\s*gggAccountReadsInFlight -= 1;/);
  const app = read('src/renderer/js/app.js');
  assert.doesNotMatch(app, /void refreshGggAccount\(\);/);
  assert.match(read('src/renderer/js/views/account.js'), /tradeSearchLoginStatus/);
  // An off lens / hidden Companion must not be created and then reaped; only
  // the smoke harness pre-creates them (it has no game watcher).
  const core = source.slice(source.indexOf('function ensureCoreWindows() {'), source.indexOf('function ensureTasksWindow()'));
  assert.doesNotMatch(core, /ensureCompanionWindow\(\)/);
  assert.match(core, /if \(settingsStore\.get\(\)\.ui\?\.showLens !== false\) ensureIconWindow\(\);/);
  assert.match(source, /if \(SMOKE\) \{\s*\n\s*ensureCompanionWindow\(\);\s*\n\s*ensureIconWindow\(\);/);
});
