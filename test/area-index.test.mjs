import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { classifyAreaId } = require('../src/main/game/area-index.js');
const { CampaignTracker } = require('../src/main/game/campaign-tracker.js');
const { isConfirmedMapArea, canAutoStartMapRun } = require('../src/main/game/map-run.js');
const POE2_CAMPAIGN = require('../data/poe2-campaign.json');
const POE1_CAMPAIGN = require('../data/poe1-campaign.json');

function freshTracker(campaign) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-area-'));
  return new CampaignTracker({ storePath: path.join(dir, 'store.json'), campaign });
}

function generated(id, level = 70) {
  return `2026/12/14 20:00:00 1 [DEBUG Client 1] Generating level ${level} area "${id}" with seed 1`;
}

function entered(name, game = 'poe1') {
  return game === 'poe2'
    ? `2026/12/14 20:00:01 1 [INFO Client 1] [SCENE] Set Source [${name}]`
    : `2026/12/14 20:00:01 1 [INFO Client 1] : You have entered ${name}.`;
}

test('area IDs classify maps, hideouts, towns and campaign collisions', () => {
  assert.equal(classifyAreaId('poe1', 'MapWorldsCemetery')?.class, 'map');
  assert.equal(classifyAreaId('poe1', '1_1_2')?.name, 'The Coast');
  assert.equal(classifyAreaId('poe1', '1_1_2')?.act, 1);
  assert.equal(classifyAreaId('poe1', '2_6_2')?.name, 'The Coast');
  assert.equal(classifyAreaId('poe1', '2_6_2')?.act, 6);
  assert.equal(classifyAreaId('poe1', 'Hideout61_3')?.name, 'Winding Pier');
  assert.equal(classifyAreaId('poe1', 'Hideout61_3')?.class, 'hideout');
  assert.equal(classifyAreaId('poe1', 'HeistBoss_Twins')?.name, 'The Den');

  assert.equal(classifyAreaId('poe2', 'G3_9')?.name, 'The Molten Vault');
  assert.equal(classifyAreaId('poe2', 'G3_9')?.class, 'campaign');
  assert.equal(classifyAreaId('poe2', 'MapVaalFoundry')?.name, 'Molten Vault');
  assert.equal(classifyAreaId('poe2', 'MapVaalFoundry')?.class, 'map');
  assert.equal(classifyAreaId('poe2', 'Conquerors_Lighthouse')?.name, 'Twilight Watchtower');
  assert.equal(classifyAreaId('poe2', 'Conquerors_Lighthouse')?.class, 'campaign');
  assert.equal(classifyAreaId('poe2', 'Conquerors_Lighthouse_Endgame')?.class, 'map');
  assert.equal(classifyAreaId('poe2', 'HideoutSummit')?.class, 'hideout');
  assert.equal(classifyAreaId('poe2', 'MapHideoutShoreline_Claimable')?.class, 'hideout');
  assert.equal(classifyAreaId('poe2', 'G_Endgame_Town')?.name, 'The Ziggurat Refuge');
  assert.equal(classifyAreaId('poe2', 'G_Endgame_Town')?.class, 'campaign');
  assert.equal(classifyAreaId('poe2', 'MapLeaguePortal')?.class, 'endgame');
  assert.equal(classifyAreaId('poe2', 'MapAlpineRidge')?.class, 'map');
});

test('PoE2 tracker resolves map/campaign collisions by area ID and reports helper info', () => {
  const t = freshTracker(POE2_CAMPAIGN);
  t.applyLine(generated('G3_9'));
  t.applyLine(entered('The Molten Vault', 'poe2'));
  let state = t.state();
  assert.equal(state.zone.name, 'The Molten Vault');
  assert.equal(state.areaClass, 'campaign');
  assert.equal(state.isMap, false);
  assert.equal(state.hasInfo, true);

  t.applyLine(generated('MapVaalFoundry'));
  t.applyLine(entered('Molten Vault', 'poe2'));
  state = t.state();
  assert.equal(state.zone.name, 'Molten Vault');
  assert.equal(state.zone.areaId, 'MapVaalFoundry');
  assert.equal(state.areaClass, 'map');
  assert.equal(state.isMap, true);
  assert.equal(state.hasInfo, false);

  t.applyLine(generated('HideoutSummit'));
  t.applyLine(entered('Plateau of the Gods Hideout', 'poe2'));
  state = t.state();
  assert.equal(state.areaClass, 'hideout');
  assert.equal(state.zone.isHideout, true);
  assert.equal(state.isMap, false);
  assert.equal(state.hasInfo, true);
  assert.equal(state.zone.actName, null);
});

test('repeated PoE2 SCENE lines without a fresh Generating hint do not clear the area ID', () => {
  const t = freshTracker(POE2_CAMPAIGN);
  t.applyLine(generated('G2_6'));
  t.applyLine(entered('Valley of the Titans', 'poe2'));
  t.applyLine(entered('Valley of the Titans', 'poe2'));
  const state = t.state();
  assert.equal(state.zone.areaId, 'G2_6');
  assert.equal(state.areaClass, 'campaign');
  assert.equal(state.hasInfo, true);
});

test('PoE1 tracker uses area-ID act to resolve repeated campaign names and hideouts', () => {
  const campaign = JSON.parse(JSON.stringify(POE1_CAMPAIGN));
  const coast = campaign.acts[0].zones.find((zone) => zone.name === 'The Coast');
  coast.guide = [{ title: 'Follow the coastline to the waypoint' }];
  const coastSix = campaign.acts[5].zones.find((zone) => zone.name === 'The Coast');
  coastSix.guide = [{ title: 'Follow the coastline to the waypoint' }];
  const t = freshTracker(campaign);
  t.applyLine(generated('2_6_2'));
  t.applyLine(entered('The Coast'));
  let state = t.state();
  assert.equal(state.zone.name, 'The Coast');
  assert.equal(state.zone.actName, 'Act 6');
  assert.equal(state.isMap, false);
  assert.equal(state.hasInfo, true);

  t.applyLine(generated('1_1_2'));
  t.applyLine(entered('The Coast'));
  state = t.state();
  assert.equal(state.zone.actName, 'Act 1');

  t.applyLine(generated('Hideout61_3'));
  t.applyLine(entered('Winding Pier'));
  state = t.state();
  assert.equal(state.areaClass, 'hideout');
  assert.equal(state.zone.isHideout, true);
  assert.equal(state.hasInfo, true);
  assert.equal(state.isMap, false);
});

test('map auto-start requires a positively identified map area and never uses the unknown fallback', () => {
  const base = {
    ok: true,
    primed: true,
    areaId: 'MapVaalFoundry',
    areaClass: 'map',
    isMap: true
  };
  const mini = { timerOn: true, mapTimerAutoStart: true, status: 'idle' };
  assert.equal(isConfirmedMapArea(base, true), true);
  assert.equal(canAutoStartMapRun({ campaignState: base, gameRunning: true, miniState: mini }), true);

  // Unknown/new map ID: hint fallback may mark isMap, but class/id is not
  // positively known, so Stopwatch must not auto-start.
  const unknown = { ...base, areaId: 'MapNewLeagueArea', areaClass: null };
  assert.equal(isConfirmedMapArea(unknown, true), false);
  assert.equal(canAutoStartMapRun({ campaignState: unknown, gameRunning: true, miniState: mini }), false);

  assert.equal(canAutoStartMapRun({ campaignState: base, gameRunning: false, miniState: mini }), false);
  assert.equal(
    canAutoStartMapRun({ campaignState: base, gameRunning: true, miniState: { ...mini, timerOn: false } }),
    false
  );
  assert.equal(
    canAutoStartMapRun({ campaignState: base, gameRunning: true, miniState: { ...mini, mapTimerAutoStart: false } }),
    false
  );
  assert.equal(
    canAutoStartMapRun({ campaignState: base, gameRunning: true, miniState: { ...mini, status: 'running' } }),
    false
  );
  assert.equal(
    canAutoStartMapRun({ campaignState: base, gameRunning: true, miniState: mini, mapTimerRun: true }),
    false
  );
});
