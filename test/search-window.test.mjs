import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { toggleSearchWindow, isExpandedBounds } = require('../src/main/search-window-bounds.js');

const area = { x: 0, y: 0, width: 1920, height: 1040 };

test('Trade Search expand/restore returns to the original bounds on the second click', () => {
  const current = { x: 260, y: 70, width: 1400, height: 900 };
  const first = toggleSearchWindow({
    current,
    stored: { ...current },
    area,
    restore: null,
    expanded: false
  });
  assert.equal(first.expanded, true);
  assert.deepEqual(first.bounds, { x: 20, y: 20, width: 1880, height: 1000 });
  assert.deepEqual(first.restore, current);

  // The old code compared width >= 1800 and then used the persisted (now
  // expanded) bounds as the restore size, so clicking again did nothing.
  const second = toggleSearchWindow({
    current: first.bounds,
    stored: first.bounds,
    area,
    restore: first.restore,
    expanded: true
  });
  assert.equal(second.expanded, false);
  assert.deepEqual(second.bounds, current);
  assert.equal(second.restore, null);
});

test('expand/restore also works on screens narrower than 1800px', () => {
  const small = { x: 0, y: 0, width: 1366, height: 728 };
  const current = { x: 80, y: 50, width: 1200, height: 680 };
  const first = toggleSearchWindow({
    current,
    stored: { ...current },
    area: small,
    restore: null,
    expanded: false
  });
  assert.equal(first.expanded, true);
  assert.deepEqual(first.bounds, { x: 20, y: 20, width: 1326, height: 688 });
  assert.equal(isExpandedBounds(first.bounds, small), true);
  const second = toggleSearchWindow({
    current: first.bounds,
    stored: first.bounds,
    area: small,
    restore: first.restore,
    expanded: true
  });
  assert.deepEqual(second.bounds, current);
});

test('an expanded persisted size restores to a normal window when no in-memory restore exists', () => {
  const persisted = { x: 20, y: 20, width: 1880, height: 1000 };
  const next = toggleSearchWindow({
    current: persisted,
    stored: persisted,
    area,
    restore: null,
    expanded: false
  });
  assert.equal(next.expanded, false);
  assert.deepEqual(next.bounds, { x: 260, y: 70, width: 1400, height: 900 });
});

test('normal persisted bounds are restored when an expanded window has no in-memory restore', () => {
  const stored = { x: 200, y: 60, width: 1200, height: 800 };
  const current = { x: 20, y: 20, width: 1880, height: 1000 };
  const next = toggleSearchWindow({
    current,
    stored,
    area,
    restore: null,
    expanded: false
  });
  assert.equal(next.expanded, false);
  assert.deepEqual(next.bounds, stored);
});
