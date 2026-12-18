import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  createClientLogIdentityReader,
  parseLevelIdentity,
  pickIdentity
} = require('../src/main/game/log-identity.js');

const tempLog = (prefix = 'nyxih-log-identity-') =>
  path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), 'Client.txt');

const levelLine = (name, level, className = '') =>
  `2026/12/17 21:56:15 43009312 3ef23181 [INFO Client 3972] : ${name}${className ? ` (${className})` : ''} is now level ${level}\n`;

test('level-up lines yield character, class and level for PoE1 and PoE2 formats', () => {
  assert.deepEqual(
    parseLevelIdentity(levelLine('Kyro_SP', 39, 'Assassin').trim()),
    { name: 'Kyro_SP', className: 'Assassin', level: 39 }
  );
  assert.deepEqual(
    parseLevelIdentity('2026/12/17 10:00:00 1 [INFO Client 2] : Old Name (Deadeye) is now level 100'),
    { name: 'Old Name', className: 'Deadeye', level: 100 }
  );
  assert.deepEqual(
    parseLevelIdentity('2026/12/17 10:00:00 1 [INFO Client 2] : NoClass is now level 87'),
    { name: 'NoClass', className: null, level: 87 }
  );
  // Party chatter, deaths, area changes and malformed lines never match.
  assert.equal(parseLevelIdentity('2026/12/17 10:00:00 1 [INFO Client 2] : Someone has been slain.'), null);
  assert.equal(parseLevelIdentity('2026/12/17 10:00:00 1 [INFO Client 2] : You have entered The Coast.'), null);
  assert.equal(parseLevelIdentity('2026/12/17 10:00:00 1 [INFO Client 2] : Kyro is now level 0'), null);
  assert.equal(parseLevelIdentity('2026/12/17 10:00:00 1 [INFO Client 2] : X is now level 101'), null);
  assert.equal(parseLevelIdentity('random text'), null);
  assert.equal(parseLevelIdentity(''), null);
  assert.equal(parseLevelIdentity(null), null);
});

test('reader finds the last level-up beyond the 256 KB campaign prime tail', () => {
  const file = tempLog();
  const filler = `${'2026/12/17 22:00:00 1 [INFO Client 2] : Somebody has joined the area.\n'.repeat(4000)}`;
  // ~390 KB of area/party noise sits between the level-up and the end of the log.
  fs.writeFileSync(
    file,
    levelLine('OldChar', 12, 'Witch') +
      levelLine('Kyro_SP', 39, 'Assassin') +
      filler +
      '2026/12/17 22:57:00 1 [INFO Client 2] : [SCENE] Set Source [The Trial of Chaos]\n',
    'utf8'
  );
  assert.ok(fs.statSync(file).size > 256 * 1024, 'log is larger than the old prime window');

  const reader = createClientLogIdentityReader();
  assert.deepEqual(reader.read(file), { name: 'Kyro_SP', className: 'Assassin', level: 39 });
  // Cached read is identical.
  assert.deepEqual(reader.read(file), { name: 'Kyro_SP', className: 'Assassin', level: 39 });
});

test('reader follows appended level-ups and carries partial lines', () => {
  const file = tempLog();
  fs.writeFileSync(file, levelLine('FirstChar', 20, 'Warrior') + 'chat noise\n', 'utf8');
  const reader = createClientLogIdentityReader();
  assert.deepEqual(reader.read(file), { name: 'FirstChar', className: 'Warrior', level: 20 });

  const next = levelLine('SecondChar', 21, 'Monk');
  // Append only part of the level-up line (as if the game were mid-write).
  fs.appendFileSync(file, next.slice(0, 40), 'utf8');
  assert.deepEqual(reader.read(file), { name: 'FirstChar', className: 'Warrior', level: 20 });
  fs.appendFileSync(file, next.slice(40), 'utf8');
  assert.deepEqual(reader.read(file), { name: 'SecondChar', className: 'Monk', level: 21 });

  // A later level-up for the same character wins.
  fs.appendFileSync(file, levelLine('SecondChar', 22, 'Monk'), 'utf8');
  assert.deepEqual(reader.read(file), { name: 'SecondChar', className: 'Monk', level: 22 });
});

test('reader rescans on truncation, replacement, path change and force', () => {
  const file = tempLog();
  const other = tempLog();
  fs.writeFileSync(file, levelLine('AlphaChar', 30, 'Ranger'), 'utf8');
  fs.writeFileSync(other, levelLine('BetaChar', 31, 'Titan'), 'utf8');
  const reader = createClientLogIdentityReader();
  assert.equal(reader.read(file).name, 'AlphaChar');

  // Truncated/cleared log: old identity must not stick around.
  fs.writeFileSync(file, 'just chat noise\n', 'utf8');
  assert.equal(reader.read(file), null);

  // A new level-up after the clear is picked up.
  fs.appendFileSync(file, levelLine('GammaChar', 32, 'Lich'), 'utf8');
  assert.equal(reader.read(file).name, 'GammaChar');

  // Path change.
  assert.equal(reader.read(other).name, 'BetaChar');

  // Forced refresh re-reads the same file (Refresh from Client.txt).
  fs.writeFileSync(other, levelLine('DeltaChar', 33, 'Oracle'), 'utf8');
  assert.equal(reader.read(other).name, 'BetaChar');
  assert.equal(reader.read(other, { force: true }).name, 'DeltaChar');

  // Missing/unreadable file yields null, then recovers when it appears.
  const missing = path.join(path.dirname(file), 'missing-Client.txt');
  assert.equal(reader.read(missing), null);
  fs.writeFileSync(missing, levelLine('EpsilonChar', 34, 'Deadeye'), 'utf8');
  assert.equal(reader.read(missing).name, 'EpsilonChar');
});

test('reader still finds the last character identity when it is older than the initial scan cap', () => {
  const file = tempLog();
  const bigFiller = `${'2026/12/17 22:00:00 1 [INFO Client 2] : noise line padding padding padding.\n'.repeat(2000)}`;
  fs.writeFileSync(file, levelLine('TooOld', 10, 'Witch') + bigFiller, 'utf8');
  const reader = createClientLogIdentityReader({ maxBytes: 64 * 1024 });
  assert.deepEqual(reader.read(file), { name: 'TooOld', className: 'Witch', level: 10 });
});

test('Services identity prefers the latest Client.txt level-up, then tracked/stored values', () => {
  // The last level-up in the log wins over a stale tracker character.
  assert.deepEqual(
    pickIdentity({
      logIdentity: { name: 'Kyro_SP', className: 'Assassin', level: 39 },
      active: { name: 'OldTrackerChar', className: 'Witch', level: 50 },
      stored: { poeCharacter: 'StoredChar', level: 12 }
    }),
    { character: 'Kyro_SP', className: 'Assassin', level: 39 }
  );
  // No level-up in the log: fall back to the campaign tracker.
  assert.deepEqual(
    pickIdentity({
      logIdentity: null,
      active: { name: 'TrackedChar', className: 'Monk', level: 21 },
      stored: { poeCharacter: 'StoredChar', level: 12 }
    }),
    { character: 'TrackedChar', className: 'Monk', level: 21 }
  );
  // Log has a character but no valid level; the tracked/stored level can fill it.
  assert.deepEqual(
    pickIdentity({
      logIdentity: { name: 'Kyro_SP', className: 'Assassin', level: 0 },
      active: null,
      stored: { poeCharacter: 'StoredChar', level: 12 }
    }),
    { character: 'Kyro_SP', className: 'Assassin', level: 12 }
  );
  // Nothing in the log/tracker: saved profile is the last resort.
  assert.deepEqual(
    pickIdentity({ logIdentity: null, active: null, stored: { poeCharacter: 'StoredChar', level: 12 } }),
    { character: 'StoredChar', className: null, level: 12 }
  );
  // Missing/invalid levels stay null; displayName is a character fallback.
  assert.deepEqual(
    pickIdentity({ logIdentity: null, active: null, stored: { displayName: 'DisplayOnly', level: 999 } }),
    { character: 'DisplayOnly', className: null, level: null }
  );
  assert.deepEqual(pickIdentity(), { character: '', className: null, level: null });
});

test('Services profile wiring reads the full log and forces a scan for Refresh', () => {
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const windowSrc = fs.readFileSync(new URL('../src/renderer/js/services-window.js', import.meta.url), 'utf8');

  assert.match(main, /const \{ CHARACTER_RE, createClientLogIdentityReader, pickIdentity \} = require\('\.\/game\/log-identity'\)/);
  assert.match(main, /function resolveClientLogIdentity\(\{ force = false \} = \{\}\)/);
  assert.match(main, /function resolveClientLogSnapshot\(\{ force = false \} = \{\}\)/);
  assert.match(main, /function characterRosterStatus\(\)/);
  assert.match(main, /pickIdentity\(\{ logIdentity: log\.identity, active, stored: storedProfile \}\)/);
  assert.match(main, /function rememberManualCharacter\(/);
  assert.match(main, /async function selectServicesCharacter\(/);
  assert.match(main, /servicesSelectCharacter: \(payload\) => selectServicesCharacter/);
  assert.match(main, /chooseClientLogPath/);
  assert.match(main, /servicesRefreshProfile: \(\) => \{[\s\S]*?resolveClientLogIdentity\(\{ force: true \}\);[\s\S]*?servicesBridgeCall\('refreshProfile'\)/);
  // Link identity clears missing fields by force-reading Client.txt before it
  // decides whether it can submit.
  assert.match(windowSrc, /async function submitIdentity\(\) \{[\s\S]*?if \(!typedBoth && \(state\.identity\.manual \|\| autoIssue\.missing\.length\)\) \{[\s\S]*?state\.identity\.refreshing = true;[\s\S]*?await reloadStatusForIdentity\(\);[\s\S]*?syncIdentityAutoFields\(\{ fromRefresh: true \}\);/);
  assert.match(windowSrc, /const submitDisabled = identity\.busy \|\| identity\.refreshing \|\| !useRoster;/);
  assert.match(windowSrc, /function postCharacterMarkup\(\)/);
  assert.match(windowSrc, /data-post-character="1"/);
  assert.match(windowSrc, /async function selectPostCharacter\(/);
});
