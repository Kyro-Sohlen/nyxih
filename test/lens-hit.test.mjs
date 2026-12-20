import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const clickthrough = require('../src/main/clickthrough.js');

test('lens hit-test accepts only the lens root HWND and fails closed', () => {
  assert.equal(
    clickthrough.hitAllowsLens({ child: '11', root: '22', foreground: '33' }, '22'),
    true
  );
  assert.equal(clickthrough.hitAllowsLens({ root: '22' }, '22'), true);
  assert.equal(clickthrough.hitAllowsLens({ root: 22 }, 22), true);
  assert.equal(clickthrough.hitAllowsLens({ root: '33' }, '22'), false);
  assert.equal(clickthrough.hitAllowsLens({ root: '0' }, '0'), false);
  assert.equal(clickthrough.hitAllowsLens({ root: '0' }, '22'), false);
  assert.equal(clickthrough.hitAllowsLens({}, '22'), false);
  assert.equal(clickthrough.hitAllowsLens(null, '22'), false);
  assert.equal(clickthrough.hitAllowsLens({ root: '22' }, ''), false);
});

test('the native helper exposes the game-window rect used for toast placement', async () => {
  assert.equal(typeof clickthrough.windowRect, 'function');
  assert.equal(await clickthrough.windowRect(''), null);
  const helper = fs.readFileSync(new URL('../src/main/clickthrough.js', import.meta.url), 'utf8');
  assert.match(helper, /GetWindowRect\(IntPtr hWnd, out RECT rect\)/);
  assert.match(helper, /windowRect,/);
});

test('N lens click after alt-tab is verified by WindowFromPoint instead of the focus poll', () => {
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const helper = fs.readFileSync(new URL('../src/main/clickthrough.js', import.meta.url), 'utf8');
  const icon = fs.readFileSync(new URL('../src/renderer/js/icon.js', import.meta.url), 'utf8');

  // Native helper answers the real window under the cursor.
  assert.match(helper, /WindowFromPoint\(POINT point\)/);
  assert.match(helper, /GetAncestor\(child, 2\)/);
  assert.match(helper, /function hitTest\(x, y\)/);
  assert.match(helper, /function hitAllowsLens\(hit, iconHwnd\)/);
  assert.match(helper, /module\.exports = \{[\s\S]*hitTest[\s\S]*hitAllowsLens[\s\S]*prepare/);

  // Main fast-path stays, but a stale focus poll no longer makes the press a
  // no-op: the real click is verified against the lens root before it acts.
  assert.doesNotMatch(main, /pointInWindow\(iconWindow, cursor\) && lensInputAllowed\(\)/);
  assert.match(main, /if \(lensInputAllowed\(\)\) \{/);
  assert.match(main, /const press = beginLensGesture\(cursor, event, \{ pending: true \}\);/);
  assert.match(main, /clickthrough\.hitTest\(press\.hitPoint\.x, press\.hitPoint\.y\)/);
  assert.match(main, /clickthrough\.hitAllowsLens\(hit, iconHwnd\)/);
  assert.match(main, /function verifyLensPress\(press\)/);
  assert.match(main, /event: allowed \? 'lens-hit-allowed' : 'lens-hit-blocked'/);
  assert.match(main, /lens-hit-blocked/);
  assert.match(main, /lens-up-pending/);
  assert.match(main, /lastCompanionToggleAt < press\.pressAt/);
  assert.match(main, /clickthrough\.prepare\(\)/);

  // The DOM fallback remains so a normal lens click still works if the helper
  // misses; duplicate handling is absorbed by toggleCompanion's timestamp.
  assert.match(icon, /window\.nyxih\.toggleCompanion\(\)/);
});
