import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { render } from '../src/renderer/js/views/feed.js';

const tasksSource = fs.readFileSync(new URL('../src/renderer/js/tasks.js', import.meta.url), 'utf8');

function tasksHelpers() {
  const start = tasksSource.indexOf('function withoutUncutSpiritGems');
  const end = tasksSource.indexOf('function reminderHtml');
  assert.ok(start > 0 && end > start, 'Helper reward helpers are present');
  return new Function(
    `${tasksSource.slice(start, end)}; return { isOptionalStep, isPermanentProgress, rewardClass };`
  )();
}

const tracker = (guide, here = []) => ({
  ok: true,
  character: { level: 20 },
  zone: { name: 'Ogham Farmlands', actName: 'Act 1', actId: 'act1', known: true, isTown: false },
  guide,
  here,
  nextZone: null,
  acts: []
});

function blockFor(html, title) {
  const index = html.indexOf(title);
  assert.ok(index >= 0, `missing rendered title: ${title}`);
  return html.slice(html.lastIndexOf('<li class="guide-objective', index), html.indexOf('</li>', index) + 5);
}

test('Helper reward semantics: Spirit and point rewards are mandatory and gold; Uncut gems stay optional', () => {
  const { isOptionalStep, rewardClass } = tasksHelpers();
  assert.equal(isOptionalStep({ optional: true, rewardText: '2 Weapon Set points' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: '1 passive skill point + 2 respec points' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Ascendancy points from the trial' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Gemcrust Skull: +40 Spirit · Level 14 Uncut Spirit Gem' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Book of Specialisation (2 Weapon Set points)' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: "Candlemass' Essence: +20 maximum Life" }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: '10% cold resistance' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: '+1 Charm Slot · choice of +30% Charm Charges gained or +30% Charm Effect Duration' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Pick one: +25% Stun Threshold · +30% Elemental Ailment Threshold · +25% Mana Regeneration Rate' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: '+5% maximum Mana · Greater Mind Rune' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Tattoo choices: +5 Dex or +5% Lightning · +5 Int or +5% Cold · +5 Str or +5% Fire' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: "Choice of Kaom's Lesson or Rakiata's Lesson" }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Choice: 30% flask Life recovery or 30% flask Mana recovery' }), false);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Uncut skill gem (level 4)' }), true);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Uncut Spirit Gem (level 6–7)' }), true);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'A resistance ring' }), true);
  assert.equal(isOptionalStep({ optional: true, rewardText: 'Rare ruby or topaz ring (10% quality)' }), true);
  assert.equal(rewardClass('2 Weapon Set points'), 'is-passive');
  assert.equal(rewardClass('+30 Spirit'), 'is-spirit');
  assert.equal(rewardClass('Uncut Spirit Gem (level 4)'), '');
  assert.match(tasksSource, /if \(isOptionalStep\(step\)\) bits\.push\('<span class="tasks-optional">optional<\/span>'\)/);
  assert.match(tasksSource, /const classes = \['tasks-item', isOptionalStep\(step\) \? 'is-optional' : '', step\.done \? 'is-done' : ''\]/);
});

test('Companion guide applies the same mandatory Spirit/point semantics and keeps optional Uncut gems optional', () => {
  const html = render({
    tracker: tracker([
      { title: 'Probe weapon points', optional: true, rewardText: '2 Weapon Set points' },
      { title: 'Probe spirit plus gem', optional: true, rewardText: 'Gembloom Skull: +30 Spirit · Uncut Spirit Gem (level 4)' },
      { title: 'Probe permanent life', optional: true, rewardText: "Candlemass' Essence: +20 maximum Life" },
      { title: 'Probe optional gem', optional: true, rewardText: 'Uncut skill gem (level 4)' }
    ]),
    state: { settings: { gameProfile: 'poe2' } }
  });
  const points = blockFor(html, 'Probe weapon points');
  assert.doesNotMatch(points, /guide-optional|is-optional/);
  assert.match(points, /guide-reward is-passive">2 Weapon Set points/);
  const spirit = blockFor(html, 'Probe spirit plus gem');
  assert.doesNotMatch(spirit, /guide-optional|is-optional/);
  assert.equal((spirit.match(/guide-reward is-spirit/g) || []).length, 1, 'only the +30 Spirit line is blue, not the Uncut Spirit Gem');
  const life = blockFor(html, 'Probe permanent life');
  assert.doesNotMatch(life, /guide-optional|is-optional/);
  const gem = blockFor(html, 'Probe optional gem');
  assert.match(gem, /guide-optional">optional/);
  assert.match(gem, /guide-objective is-optional/);
  assert.doesNotMatch(gem, /guide-reward is-(?:passive|spirit)/);
});

test('Optional flag is removed from permanent-progress objectives in the companion', () => {
  const html = render({
    tracker: tracker([], [{ id: 'probe-skill', type: 'skill', optional: true, text: 'Through Sacred Ground — 1 skill point' }]),
    state: { settings: { gameProfile: 'poe1' } }
  });
  const index = html.indexOf('Through Sacred Ground');
  assert.ok(index >= 0);
  const block = html.slice(html.lastIndexOf('<li class="guide-objective', index), html.indexOf('</li>', index) + 5);
  assert.match(block, /guide-objective-meta">skill point/);
  assert.doesNotMatch(block, /optional/);
});
