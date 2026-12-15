import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { render as renderHelper } from '../src/renderer/js/views/mini.js';
import { render as renderStopwatch } from '../src/renderer/js/views/stopwatch.js';

const require = createRequire(import.meta.url);
const { CampaignTracker } = require('../src/main/game/campaign-tracker.js');
const POE1_CAMPAIGN = require('../data/poe1-campaign.json');

function tracker() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-guide-'));
  return new CampaignTracker({ storePath: path.join(dir, 'store.json'), campaign: POE1_CAMPAIGN });
}

function enter(name) {
  return `2026/12/14 20:00:00 123 [INFO Client 1] : You have entered ${name}.`;
}

test('PoE1 guide and map detection follow live areas without an active character', () => {
  const t = tracker();
  t.applyLine(enter('The Coast'));
  let state = t.state();
  assert.equal(state.live, true);
  assert.equal(state.zone.name, 'The Coast');
  assert.equal(state.isMap, false);
  assert.equal(state.zone.known, true);

  t.applyLine('2026/12/14 20:01:00 123 [DEBUG Client 1] Generating level 78 area "MapWorldsCemetery" with seed 1');
  t.applyLine(enter('Cemetery'));
  state = t.state();
  assert.equal(state.zone.name, 'Cemetery');
  assert.equal(state.zone.known, false);
  assert.equal(state.zone.mapHint, true);
  assert.equal(state.isMap, true);
});

test('PoE1 map generation hint wins when the tracked character level is stale', () => {
  const t = tracker();
  t.applyLine('2026/12/14 20:00:00 123 [INFO Client 1] : Testchar is now level 40');
  t.applyLine(enter('The Coast'));
  t.applyLine('2026/12/14 20:02:00 123 [DEBUG Client 1] Generating level 78 area "MapWorldsCemetery" with seed 1');
  t.applyLine(enter('Cemetery'));
  const state = t.state();
  assert.equal(state.character.level, 40);
  assert.equal(state.isMap, true);
  assert.equal(state.zone.name, 'Cemetery');
  assert.equal(state.mapHint, true);

  // Entering a campaign zone again clears the hint and the map state.
  t.applyLine('2026/12/14 20:05:00 123 [DEBUG Client 1] Generating level 10 area "1_1_2" with seed 2');
  t.applyLine(enter('The Coast'));
  assert.equal(t.state().isMap, false);
  assert.equal(t.state().zone.mapHint, false);
});

test('live map zones expose the fields the pinned guide and timer consume', () => {
  const t = tracker();
  t.applyLine('2026/12/14 20:01:00 123 [DEBUG Client 1] Generating level 80 area "MapWorldsStrand" with seed 1');
  t.applyLine(enter('Strand'));
  const state = t.state();
  assert.equal(state.ok, true);
  assert.equal(state.zone.name, 'Strand');
  assert.equal(state.isMap, true);
  assert.equal(state.zone.name.endsWith('Map'), false, 'map names may have no Map suffix');
  assert.equal(Array.isArray(state.guide), true);
});

test('pinned guide shows area state only — no area tips or campaign reminders', () => {
  const tasksHtml = fs.readFileSync(new URL('../src/renderer/tasks.html', import.meta.url), 'utf8');
  assert.doesNotMatch(tasksHtml, /tasks-tips/);
  assert.match(tasksHtml, /Nyxih Helper/);
  assert.match(tasksHtml, /<title>Nyxih — Helper<\/title>/);
  const tasks = fs.readFileSync(new URL('../src/renderer/js/tasks.js', import.meta.url), 'utf8');
  assert.match(tasks, /state\.isMap/);
  assert.match(tasks, /zone\.isHideout/);
  assert.match(tasks, /Home sweet home\./);
  assert.match(tasks, /You are mapping\./);
  assert.match(tasks, /No known side objective/);
  assert.doesNotMatch(tasks, /Area tips|Mapping tips|NYXIH_TASKS_TIPS|leveling tips/i);
  const feed = fs.readFileSync(new URL('../src/renderer/js/views/feed.js', import.meta.url), 'utf8');
  assert.match(feed, /Campaign guidance is hidden here/);
  assert.doesNotMatch(feed, /mapTips/);
});

test('Companion renders Helper, Stopwatch entry and collapsed campaign guide', () => {
  const state = {
    guideOn: true,
    timerOn: false,
    tasksClickThrough: false,
    status: 'idle',
    elapsedMs: 0,
    timers: [],
    activePresetId: 'maps',
    presets: [{ id: 'maps', name: 'Map runs', locked: false }],
    runs: []
  };
  const helper = renderHelper({ mini: state, companionGuideOpen: false });
  assert.match(helper, /id="mini-guide-toggle"/);
  assert.match(helper, /id="mini-click-through"/);
  assert.match(helper, /id="mini-open-stopwatch"/);
  assert.match(helper, /id="companion-guide-toggle"/);
  assert.match(helper, /aria-expanded="false"/);
  assert.match(helper, /Campaign guide/);
  assert.doesNotMatch(helper, /mini-create|mini-timer-panel|mini-map-timer-auto|mini-timer-card|guide-area-card|companion-guide-content/);

  const expanded = renderHelper({ mini: state, companionGuideOpen: true });
  assert.match(expanded, /aria-expanded="true"/);
  assert.match(expanded, /companion-guide-content/);
  assert.match(expanded, /Area guide is starting/);

  const stopwatch = renderStopwatch({ mini: state });
  assert.match(stopwatch, /id="stopwatch-back"/);
  assert.match(stopwatch, /id="mini-create"/);
  assert.match(stopwatch, /id="mini-create-dialog"/);
  assert.match(stopwatch, /id="mini-categories-open"/);
  assert.match(stopwatch, /id="mini-runs-open"/);
  assert.doesNotMatch(stopwatch, /mini-start-new|mini-timer-panel|mini-map-timer-auto|mini-save-start|mini-save-panel|mini-clock|No active timer/);
  assert.doesNotMatch(stopwatch, /mini-guide-toggle|mini-click-through|companion-guide-content/);

  const withTimers = renderStopwatch({
    mini: {
      ...state,
      timerOn: true,
      timerId: 't1',
      panelTimerId: 't1',
      status: 'running',
      runName: 'T16 map run',
      runPresetName: 'Map runs',
      timers: [
        { id: 't1', name: 'T16 map run', presetName: 'Map runs', status: 'running', elapsedMs: 65000, showInPanel: true },
        { id: 't2', name: 'Boss rush', presetName: 'Map runs', status: 'paused', elapsedMs: 12000, showInPanel: false }
      ]
    }
  });
  assert.match(withTimers, /data-mini-timer-card="t1"/);
  assert.match(withTimers, /data-mini-timer-card="t2"/);
  assert.match(withTimers, /T16 map run/);
  assert.match(withTimers, /00:01:05/);
  assert.match(withTimers, /data-mini-timer-action="pause" data-mini-timer-id="t1"/);
  assert.match(withTimers, /data-mini-timer-action="play" data-mini-timer-id="t2"/);
  assert.match(withTimers, /data-mini-timer-action="stop" data-mini-timer-id="t1"/);
  assert.match(withTimers, /data-mini-timer-panel="t1" checked/);
  assert.match(withTimers, /Show in panel/);
});

test('the Helper i button has exactly one toggle owner in each window mode', () => {
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const guideToggle = fs.readFileSync(new URL('../src/renderer/js/guide-toggle.js', import.meta.url), 'utf8');
  const guideToggleHtml = fs.readFileSync(new URL('../src/renderer/guide-toggle.html', import.meta.url), 'utf8');
  // Snapshot tells the renderer which mode it is in.
  assert.match(main, /overlayHost: overlayHostEnabled/);
  // Default native windows: the i button's DOM click toggles; the global hook
  // must not toggle a second time.
  assert.match(guideToggle, /if \(latest\.overlayHost\) return;/);
  assert.match(main, /if \(guideClick && overlayHostEnabled\) toggleMiniGuide\(\);/);
  assert.match(main, /if \(\(event\.button === 0 \|\| event\.button === 1\) && overlayHostEnabled\) toggleMiniGuide\(\);/);
  assert.doesNotMatch(main, /if \(guideClick\) toggleMiniGuide\(\);/);
  // The first visible Helper frame is forced after a hide so it cannot flash empty.
  assert.match(main, /win\.webContents\.invalidate\(\)/);
  // One-DOM experiment: the global hook owns the click, so the DOM handler
  // backs off instead of toggling twice.
  assert.match(guideToggle, /window\.nyxih\.miniCommand\(\{ action: 'guide', value: !latest\.mini\.guideOn \}\);/);
  // The round i is a button, not selectable text: no I-beam typing cursor.
  assert.match(guideToggleHtml, /\.guide-i\s*\{[\s\S]*?cursor:\s*pointer;[\s\S]*?user-select:\s*none;/);
  assert.match(guideToggleHtml, /html,\s*\n\s*body\s*\{[\s\S]*?cursor:\s*default;/);
});
