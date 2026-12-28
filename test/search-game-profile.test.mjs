import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createProfileTracker } = require('../src/renderer/js/search-game-profile.js');

test('profile tracker only reports real Settings changes, not repeated broadcasts', () => {
  const tracker = createProfileTracker();
  assert.equal(tracker.current, null);
  assert.equal(tracker.observe('poe2'), true, 'first observed profile seeds the tracker');
  assert.equal(tracker.current, 'poe2');
  assert.equal(tracker.observe('poe2'), false, 'unrelated state broadcasts keep the same profile');
  assert.equal(tracker.observe('poe1'), true, 'a real Settings change is reported');
  assert.equal(tracker.observe('poe1'), false);
  assert.equal(tracker.observe('invalid'), false, 'unknown values do not replace the tracked profile');
  assert.equal(tracker.current, 'poe1');
});

test('repeated broadcasts after an imported cross-game search do not count as a profile change', () => {
  const tracker = createProfileTracker();
  tracker.observe('poe2');
  // The imported Builds query moves the window to PoE 1 while Settings stays
  // PoE 2. Later generic broadcasts replay that unchanged profile.
  assert.equal(tracker.observe('poe2'), false);
  assert.equal(tracker.observe('poe2'), false);
});
