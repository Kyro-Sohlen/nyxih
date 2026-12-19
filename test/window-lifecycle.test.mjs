import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('hidden warm windows are reaped after idle while core, live-search and login windows stay protected', () => {
  const source = read('src/main/main.js');
  assert.match(source, /function sweepHiddenWindows\(\)/);
  assert.match(source, /function startHiddenWindowReaper\(\)/);
  assert.match(source, /function hookHiddenWindow\(win\)/);
  assert.match(source, /win\.on\('show', \(\) => hiddenWindowSince\.delete\(win\)\)/);
  assert.match(source, /win\.on\('hide', \(\) => hiddenWindowSince\.set\(win, Date\.now\(\)\)\)/);
  assert.match(source, /const HIDDEN_REAP_FAST_MS = 5 \* 60 \* 1000;/);
  assert.match(source, /const HIDDEN_REAP_FORM_MS = 20 \* 60 \* 1000;/);
  assert.match(source, /const HIDDEN_REAP_AUTH_MS = 2 \* 60 \* 1000;/);
  assert.match(source, /liveSearch\.getState\(\)\.length > 0/);
  assert.match(source, /if \(guard && !guard\(\)\)/);
  assert.match(source, /\[keeperWindow, companionWindow, iconWindow, incomingRequestWindow, tradeLoginWindow\]/);
  assert.match(source, /reapHiddenWindow\(win, 'stale-auth-window'/);
  assert.match(source, /win\.destroy\(\)/);
  assert.match(source, /startHiddenWindowReaper\(\);/);
});
