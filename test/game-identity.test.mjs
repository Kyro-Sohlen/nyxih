import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  gameFromLogText,
  inferGameFromLogs,
  defaultGameProfileForLogs
} = require('../src/main/game/identity.js');
const {
  shouldAdoptDetectedGame,
  manualProfileForSession,
  nextProfileTracking
} = require('../src/main/game/profile-policy.js');

const POE1_LOG = [
  '2026/12/14 20:00:00 1 [DEBUG Client 1] Generating level 10 area "1_1_2" with seed 1',
  '2026/12/14 20:00:01 1 [INFO Client 1] : You have entered The Coast.'
].join('\n');
const POE2_LOG = [
  '2026/12/14 20:00:00 1 [DEBUG Client 1] Generating level 5 area "G2_6" with seed 1',
  '2026/12/14 20:00:01 1 [INFO Client 1] [SCENE] Set Source [Valley of the Titans]'
].join('\n');

function writeLog(dir, name, text, mtimeSeconds) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, `${text}\n`, 'utf8');
  if (mtimeSeconds !== undefined) {
    fs.utimesSync(file, mtimeSeconds, mtimeSeconds);
  }
  return file;
}

test('Client.txt markers identify each game', () => {
  assert.equal(gameFromLogText(POE2_LOG), 'poe2');
  assert.equal(gameFromLogText(POE1_LOG), 'poe1');
  assert.equal(gameFromLogText('2026/12/14 20:00:00 [INFO Client 1] #Player: hello'), '');
  // Both markers in one scan: the most recent one wins.
  assert.equal(gameFromLogText(`${POE1_LOG}\n${POE2_LOG}`), 'poe2');
  assert.equal(gameFromLogText(`${POE2_LOG}\n${POE1_LOG}`), 'poe1');
});

test('log inference prefers the most recently active Client.txt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-logs-'));
  const poe1 = writeLog(dir, 'poe1-client.txt', POE1_LOG, 1000);
  const poe2 = writeLog(dir, 'poe2-client.txt', POE2_LOG, 2000);
  assert.equal(inferGameFromLogs({ paths: [poe1, poe2] }), 'poe2');
  assert.equal(inferGameFromLogs({ paths: [poe1] }), 'poe1');
  assert.equal(inferGameFromLogs({ paths: [poe2] }), 'poe2');

  // Near-identical mtimes are a tie, not a guess.
  fs.utimesSync(poe1, 2000.5, 2000.5);
  fs.utimesSync(poe2, 2000, 2000);
  assert.equal(inferGameFromLogs({ paths: [poe1, poe2] }), '');

  // PoE1 active this time.
  fs.utimesSync(poe1, 4000, 4000);
  fs.utimesSync(poe2, 2000, 2000);
  assert.equal(inferGameFromLogs({ paths: [poe1, poe2] }), 'poe1');
});

test('log inference falls back to the install folder when the tail has no marker', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-logs-'));
  const poe2Dir = path.join(dir, 'Path of Exile 2', 'logs');
  const poe1Dir = path.join(dir, 'Path of Exile', 'logs');
  fs.mkdirSync(poe2Dir, { recursive: true });
  fs.mkdirSync(poe1Dir, { recursive: true });
  const poe2 = writeLog(poe2Dir, 'Client.txt', '2026/12/14 [INFO Client 1] #Player: hi', 3000);
  const poe1 = writeLog(poe1Dir, 'Client.txt', '2026/12/11 [INFO Client 1] #Player: old', 1000);
  assert.equal(inferGameFromLogs({ poe1Path: poe1, poe2Path: poe2 }), 'poe2');
});

test('only the PoE2 log on first launch picks the PoE2 profile', () => {
  assert.equal(defaultGameProfileForLogs({ poe1Path: '', poe2Path: 'x' }), 'poe2');
  assert.equal(defaultGameProfileForLogs({ poe1Path: 'x', poe2Path: '' }), 'poe1');
  assert.equal(defaultGameProfileForLogs({ poe1Path: 'x', poe2Path: 'y' }), 'poe1');
  assert.equal(defaultGameProfileForLogs({ poe1Path: '', poe2Path: '' }), 'poe1');
});

test('auto-adopt runs on start/change, but a manual profile choice holds for the session', () => {
  assert.equal(
    shouldAdoptDetectedGame({ detectedGame: 'poe2', lastDetectedGame: '', wasRunning: false }),
    true
  );
  assert.equal(
    shouldAdoptDetectedGame({ detectedGame: 'poe2', lastDetectedGame: 'poe2', wasRunning: true }),
    false
  );
  assert.equal(
    shouldAdoptDetectedGame({ detectedGame: 'poe1', lastDetectedGame: 'poe2', wasRunning: true }),
    true
  );
  assert.equal(
    shouldAdoptDetectedGame({
      detectedGame: 'poe1',
      lastDetectedGame: '',
      wasRunning: false,
      manualProfile: 'poe2'
    }),
    false
  );

  // First sample of a running game adopts.
  let tracking = nextProfileTracking({
    running: true,
    detectedGame: 'poe2',
    lastDetectedGame: '',
    wasRunning: false
  });
  assert.equal(tracking.adopt, true);
  assert.equal(tracking.lastDetectedGame, 'poe2');

  // Focus changes re-reporting the same (even wrong) game must not re-adopt.
  tracking = nextProfileTracking({
    running: true,
    detectedGame: 'poe1',
    lastDetectedGame: 'poe1',
    wasRunning: true,
    manualProfile: 'poe2'
  });
  assert.equal(tracking.adopt, false);
  assert.equal(tracking.manualProfile, 'poe2');

  // Exiting clears the manual override and the "was running" latch.
  tracking = nextProfileTracking({
    running: false,
    detectedGame: '',
    lastDetectedGame: 'poe1',
    wasRunning: true,
    manualProfile: 'poe2'
  });
  assert.equal(tracking.adopt, false);
  assert.equal(tracking.manualProfile, null);
  assert.equal(tracking.lastDetectedGame, '');
  assert.equal(tracking.wasRunning, false);

  // Next launch auto-detects again.
  tracking = nextProfileTracking({
    running: true,
    detectedGame: 'poe2',
    lastDetectedGame: tracking.lastDetectedGame,
    wasRunning: tracking.wasRunning,
    manualProfile: tracking.manualProfile
  });
  assert.equal(tracking.adopt, true);
});

test('persistent manual mode survives game restarts until Automatic is chosen', () => {
  assert.equal(manualProfileForSession({ gameProfileAuto: false, gameProfile: 'poe2' }), 'poe2');
  assert.equal(manualProfileForSession({ gameProfileAuto: true, gameProfile: 'poe2' }), null);
  assert.equal(
    manualProfileForSession({ gameProfileAuto: true, gameProfile: 'poe2', sessionManual: 'poe1' }),
    'poe1'
  );

  // Manual PoE2 selection: game exits, next launch still must not auto-adopt.
  let tracking = nextProfileTracking({
    running: false,
    detectedGame: '',
    lastDetectedGame: 'poe1',
    wasRunning: true,
    manualProfile: 'poe2'
  });
  assert.equal(tracking.manualProfile, null);
  const persistentManual = manualProfileForSession({
    gameProfileAuto: false,
    gameProfile: 'poe2',
    sessionManual: tracking.manualProfile
  });
  assert.equal(persistentManual, 'poe2');
  tracking = nextProfileTracking({
    running: true,
    detectedGame: 'poe1',
    lastDetectedGame: tracking.lastDetectedGame,
    wasRunning: tracking.wasRunning,
    manualProfile: persistentManual
  });
  assert.equal(tracking.adopt, false);

  // Choosing Automatic clears the persistent override and adopts detection.
  const autoManual = manualProfileForSession({ gameProfileAuto: true, gameProfile: 'poe2' });
  assert.equal(autoManual, null);
  tracking = nextProfileTracking({
    running: true,
    detectedGame: 'poe1',
    lastDetectedGame: '',
    wasRunning: true,
    manualProfile: autoManual
  });
  assert.equal(tracking.adopt, true);
});
