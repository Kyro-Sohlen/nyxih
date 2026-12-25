import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { CampaignTracker } = require('../src/main/game/campaign-tracker.js');
const POE2 = require('../data/poe2-campaign.json');

function freshTracker() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-guide-progress-'));
  return new CampaignTracker({ storePath: path.join(dir, 'store.json'), campaign: POE2 });
}
function zoneLine(name, id, level = 1) {
  return [
    `2026/12/25 14:50:08 1 [DEBUG Client 1] Generating level ${level} area "${id}" with seed 1`,
    `2026/12/25 14:50:09 1 [INFO Client 1] [SCENE] Set Source [${name}]`
  ];
}
function visit(tracker, name, id, level = 1) {
  for (const line of zoneLine(name, id, level)) tracker.applyLine(line);
}
function newHero() {
  const tracker = freshTracker();
  tracker.applyLine('2026/12/25 14:50:01 1 [INFO Client 1] : Kyro_V (Ranger) is now level 1');
  return tracker;
}

test('entering a destination strikes the matching travel guide step, but never assumes a boss kill', () => {
  const tracker = newHero();
  visit(tracker, 'The Riverbank', 'G1_1');
  const before = tracker.state();
  assert.equal(before.guide[1].title, 'Head into town');
  assert.equal(before.guide[1].done, false);

  visit(tracker, 'Clearfell Encampment', 'G1_town');
  const done = tracker.state().character && tracker.store.characters['kyro-v'].done;
  assert.ok(done.includes(before.guide[1].id), 'Head into town is proven by entering the town');
  assert.ok(!done.includes(before.guide[0].id), 'Defeat Bloated Miller is not inferred from entering town');
});

test('a weapon-set point line completes the reward guide step only in its area, and records auto', () => {
  const tracker = newHero();
  visit(tracker, 'Hunting Grounds', 'G1_11', 12);
  const step = tracker.state().guide.find((entry) => entry.title === 'Defeat Crowbell');
  assert.equal(step.done, false);
  tracker.applyLine('2026/12/25 14:51:00 1 [INFO Client 1] : You have received 2 Weapon Set Passive Skill Points.');
  const after = tracker.state().guide.find((entry) => entry.title === 'Defeat Crowbell');
  assert.equal(after.done, true);
  assert.equal(after.auto, true);
});

test('Campaign review stays hidden in a campaign zone even when the stored active character has endgame visits', () => {
  const tracker = freshTracker();
  tracker.applyLine('2026/12/25 14:50:01 1 [INFO Client 1] : Kyro_P (Pathfinder) is now level 62');
  visit(tracker, 'Cabaret', 'MapCabaret', 62);
  assert.equal(tracker.state().endgameSeen, true);
  visit(tracker, 'The Riverbank', 'G1_1', 62);
  const state = tracker.state();
  assert.equal(state.endgameSeen, true);
  assert.equal(state.zone.known, true);
  assert.equal(state.reviewUnlocked, false);
  assert.ok(state.permanentMisses.length > 0, 'the review data can still exist without being shown in a campaign zone');
});

test('prime uses the latest logged area even when the last level-up came after entering it', () => {
  const tracker = freshTracker();
  const lines = [
    '2026/12/25 14:50:01 1 [INFO Client 1] : Kyro_V (Shadow) is now level 2',
    ...zoneLine('The Grelwood', 'G1_5', 5),
    ...zoneLine('The Grim Tangle', 'G1_6', 6),
    '2026/12/25 16:49:28 1 [INFO Client 1] : Kyro_V (Shadow) is now level 7'
  ];
  for (const line of lines.slice(0, 3)) tracker.applyLine(line);
  const before = tracker.state();
  assert.equal(before.zone.name, 'The Grelwood');
  const step = before.guide.find((entry) => entry.title === 'Head to The Grim Tangle');
  assert.equal(step.done, false);
  tracker.prime(lines);
  const after = tracker.state();
  assert.equal(after.zone.name, 'The Grim Tangle');
  assert.ok(tracker.store.characters['kyro-v'].done.includes(step.id));
});

test('returning to a familiar area is not proven before the guide origin area was visited', () => {
  const tracker = newHero();
  visit(tracker, 'The Grelwood', 'G1_4', 5);
  visit(tracker, 'Cemetery of the Eternals', 'G1_7', 6);
  const afterFirstCemetery = tracker.store.characters['kyro-v'];
  assert.ok(!afterFirstCemetery.done.includes('guide:act1:8:2'), 'Mausoleum return is not marked from the earlier visit');
  assert.ok(!afterFirstCemetery.done.includes('guide:act1:9:2'), 'Tomb return is not marked from the earlier visit');

  visit(tracker, 'Mausoleum of the Praetor', 'G1_8', 6);
  const inMausoleum = tracker.state().guide.find((entry) => entry.title === 'Head back to Cemetery of the Eternals');
  assert.equal(inMausoleum.done, false);
  visit(tracker, 'Cemetery of the Eternals', 'G1_7', 6);
  assert.ok(tracker.store.characters['kyro-v'].done.includes(inMausoleum.id), 'the return completes after leaving its source area');
});
