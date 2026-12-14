import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isMapZone } = require('../src/main/game/map-zone.js');
const { migrateLegacyStore, storePath } = require('../src/main/game/campaign-store.js');

const POE1_CAMPAIGN = {
  acts: [
    {
      id: 'act1',
      town: "Lioneye's Watch",
      zones: [{ name: "Lioneye's Watch" }, { name: 'The Coast' }, { name: 'The Twilight Strand' }]
    }
  ]
};
const POE2_CAMPAIGN = {
  acts: [
    {
      id: 'act1',
      town: 'Clearfell Encampment',
      zones: [{ name: 'Clearfell Encampment' }, { name: 'The Halani Gates' }, { name: 'The Riverbank' }]
    }
  ]
};

test('map timer recognises map areas even when the tracked character level is stale', () => {
  // The level-50 alt is not a reason to ignore an actual "Cemetery Map".
  assert.equal(
    isMapZone({ zone: { name: 'Cemetery Map', known: false }, character: { level: 50 } }),
    true
  );
  assert.equal(isMapZone({ zone: { name: 'Cemetery Map', known: false }, character: { level: 90 } }), true);
});

test('map timer ignores campaign towns, hideouts and low-level side areas', () => {
  assert.equal(
    isMapZone({ zone: { name: "Lioneye's Watch", known: true }, character: { level: 90 } }),
    false
  );
  assert.equal(
    isMapZone({ zone: { name: 'Celestial Nebula Hideout', known: false }, character: { level: 90 } }),
    false
  );
  assert.equal(
    isMapZone({ zone: { name: 'The Fetid Pool', known: false }, character: { level: 12 } }),
    false
  );
  assert.equal(
    isMapZone({ zone: { name: 'The Twilight Temple', known: false }, character: { level: 50 } }),
    true
  );
  assert.equal(
    isMapZone({ zone: { name: 'Some Endgame Area', known: false }, character: { level: 80 } }),
    true
  );
});

test('campaign stores are separated per game and migrate the shared legacy store', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-campaign-'));
  try {
    const legacy = {
      version: 1,
      activeId: 'kyro-s',
      pendingZone: null,
      characters: {
        'kyhro-kinefus': {
          id: 'kyhro-kinefus',
          name: 'Kyhro_Kinefus',
          level: 50,
          currentZone: "Lioneye's Watch",
          visits: [{ zone: 'The Coast', actId: 'act1' }],
          updatedAt: 100
        },
        'kyro-s': {
          id: 'kyro-s',
          name: 'Kyro_S',
          level: 22,
          currentZone: 'The Halani Gates',
          visits: [{ zone: 'The Halani Gates', actId: 'act1' }],
          updatedAt: 300
        },
        'kyro-p': {
          id: 'kyro-p',
          name: 'Kyro_P',
          level: 12,
          currentZone: null,
          visits: [],
          updatedAt: 200
        }
      }
    };
    const legacyFile = path.join(dir, 'campaign-progress.json');
    fs.writeFileSync(legacyFile, JSON.stringify(legacy, null, 2), 'utf8');

    const first = migrateLegacyStore({
      userDataDir: dir,
      game: 'poe1',
      campaign: POE1_CAMPAIGN,
      campaignOther: POE2_CAMPAIGN
    });
    assert.equal(first.migrated, true);
    assert.equal(first.path, storePath(dir, 'poe1'));
    const one = JSON.parse(fs.readFileSync(first.path, 'utf8'));
    assert.ok(one.characters['kyhro-kinefus']);
    assert.ok(!one.characters['kyro-s'], 'PoE2 character is not in the PoE1 store');
    assert.ok(one.characters['kyro-p'], 'unclassified character is preserved');
    assert.equal(one.activeId, 'kyhro-kinefus');
    assert.equal(fs.readFileSync(legacyFile, 'utf8'), JSON.stringify(legacy, null, 2), 'legacy file untouched');

    const two = migrateLegacyStore({
      userDataDir: dir,
      game: 'poe2',
      campaign: POE2_CAMPAIGN,
      campaignOther: POE1_CAMPAIGN
    });
    assert.equal(two.migrated, true);
    const second = JSON.parse(fs.readFileSync(two.path, 'utf8'));
    assert.ok(second.characters['kyro-s']);
    assert.ok(!second.characters['kyhro-kinefus']);
    assert.equal(second.activeId, 'kyro-s');

    // Existing per-game stores are never overwritten by a later migration pass.
    const again = migrateLegacyStore({
      userDataDir: dir,
      game: 'poe1',
      campaign: POE1_CAMPAIGN,
      campaignOther: POE2_CAMPAIGN
    });
    assert.equal(again.migrated, false);
    assert.deepEqual(JSON.parse(fs.readFileSync(again.path, 'utf8')), one);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('PoE1 area guide is complete and carries directions/rewards/boss tips', () => {
  const campaign = JSON.parse(fs.readFileSync(new URL('../data/poe1-campaign.json', import.meta.url), 'utf8'));
  const guide = JSON.parse(fs.readFileSync(new URL('../data/poe1-act-steps.json', import.meta.url), 'utf8'));
  const norm = (value) =>
    String(value || '')
      .toLowerCase()
      .replace(/\((?:town|return)\)/gi, ' ')
      .replace(/^return to\s+/, '')
      .replace(/^the\s+/, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const byZone = new Map();
  for (const entry of guide) {
    const key = `${entry.act}|${norm(entry.zone)}`;
    if (!byZone.has(key)) byZone.set(key, []);
    byZone.get(key).push(...entry.steps);
  }
  const missing = [];
  for (const [index, act] of campaign.acts.entries()) {
    const actNumber = Number(String(act.id || '').replace(/^act/i, '')) || index + 1;
    for (const zone of act.zones) {
      const steps = byZone.get(`${actNumber}|${norm(zone.name)}`);
      if (!steps || !steps.length) missing.push(`${act.id}:${zone.name}`);
    }
  }
  assert.deepEqual(missing, []);
  const steps = guide.flatMap((entry) => entry.steps);
  assert.ok(steps.filter((step) => step.bossTip).length >= 40, 'boss tips are present');
  assert.ok(steps.filter((step) => step.rewardText).length >= 100, 'reward hints are present');
  assert.ok(steps.filter((step) => step.direction).length >= 100, 'directions are present');
});
