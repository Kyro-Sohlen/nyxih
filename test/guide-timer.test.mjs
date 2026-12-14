import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { actQuickTips, mapTips } from '../src/renderer/js/guide-tips.js';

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

test('PoE1 guide and map timer follow live areas without an active character', () => {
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

test('guide tips cover every area, including maps, for both games', () => {
  for (const game of ['poe1', 'poe2']) {
    assert.ok(mapTips(game).length >= 4);
    assert.ok(actQuickTips(game, 'act1').length >= 1);
  }
  const tips = fs.readFileSync(new URL('../src/renderer/js/tasks-tips.js', import.meta.url), 'utf8');
  assert.match(tips, /NYXIH_TASKS_TIPS/);
  assert.match(tips, /POE1_MAP_TIPS/);
  assert.match(tips, /POE2_LEVELING_TIPS/);
  const tasksHtml = fs.readFileSync(new URL('../src/renderer/tasks.html', import.meta.url), 'utf8');
  assert.ok(tasksHtml.indexOf('./js/tasks-tips.js') > 0);
  assert.ok(tasksHtml.indexOf('./js/tasks-tips.js') < tasksHtml.indexOf('./js/tasks.js'));
  const tasks = fs.readFileSync(new URL('../src/renderer/js/tasks.js', import.meta.url), 'utf8');
  assert.match(tasks, /state\.isMap/);
  assert.match(tasks, /Mapping tips/);
  assert.match(tasks, /Area tips/);
  const feed = fs.readFileSync(new URL('../src/renderer/js/views/feed.js', import.meta.url), 'utf8');
  assert.match(feed, /mapTips/);
  assert.doesNotMatch(feed, /Campaign guidance is hidden here/);
});
