import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  manualCharacterEntry,
  mergeCharacterRoster,
  mergeManualCharacter,
  normalizeCharacterEntry,
  sameCharacterName
} = require('../src/main/game/character-roster.js');
const { createClientLogIdentityReader } = require('../src/main/game/log-identity.js');

const levelLine = (name, level, className = '') =>
  `2026/12/17 21:56:15 1 [INFO Client 2] : ${name}${className ? ` (${className})` : ''} is now level ${level}\n`;

test('roster entries are validated; manual entries are tagged manual', () => {
  assert.deepEqual(
    normalizeCharacterEntry({ name: 'Kyro_SP', level: 39, className: 'Assassin', source: 'client' }),
    { name: 'Kyro_SP', level: 39, className: 'Assassin', source: 'client' }
  );
  assert.deepEqual(manualCharacterEntry({ name: 'AutoChar', level: 91 }), {
    name: 'AutoChar',
    level: 91,
    className: null,
    source: 'manual'
  });
  assert.equal(normalizeCharacterEntry({ name: 'X', level: 10 }), null);
  assert.equal(normalizeCharacterEntry({ name: 'Bad!Name', level: 10 }), null);
  assert.equal(normalizeCharacterEntry({ name: 'GoodName', level: 0 }), null);
  assert.equal(normalizeCharacterEntry({ name: 'GoodName', level: 101 }), null);
  assert.equal(normalizeCharacterEntry(null), null);
  assert.equal(sameCharacterName('Kyro_SP', 'kyro_sp'), true);
});

test('roster keeps every recognised character and the highest known level', () => {
  const existing = [
    { name: 'ManualChar', level: 50, className: 'Monk', source: 'manual' },
    { name: 'Kyro_SP', level: 38, className: 'Assassin', source: 'client' }
  ];
  const detected = [
    { name: 'Kyro_SP', level: 39, className: 'Assassin', source: 'client' },
    { name: 'Kyro_S', level: 41, className: 'Acolyte of Chayula', source: 'client' },
    { name: 'ManualChar', level: 20, className: 'Witch', source: 'client' }
  ];
  const merged = mergeCharacterRoster(existing, detected);
  assert.deepEqual(merged, [
    { name: 'Kyro_SP', level: 39, className: 'Assassin', source: 'client' },
    { name: 'Kyro_S', level: 41, className: 'Acolyte of Chayula', source: 'client' },
    // A manually entered higher level is not downgraded by an older log line.
    { name: 'ManualChar', level: 50, className: 'Monk', source: 'manual' }
  ]);
  // Adding a manual entry both saves it and puts it at the front.
  const manual = mergeManualCharacter(merged, { name: 'NewManual', level: 12 });
  assert.deepEqual(manual[0], { name: 'NewManual', level: 12, className: null, source: 'manual' });
  assert.equal(manual.some((entry) => entry.name === 'Kyro_SP'), true);
  // Duplicate manual update replaces the older entry.
  const updated = mergeManualCharacter(manual, { name: 'newmanual', level: 13 });
  assert.equal(updated.filter((entry) => entry.name.toLowerCase() === 'newmanual').length, 1);
  assert.equal(updated[0].level, 13);
});

test('Client.txt reader saves all characters (newest level-up each), newest first', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-roster-'));
  const file = path.join(dir, 'Client.txt');
  fs.writeFileSync(
    file,
    levelLine('OldChar', 12, 'Witch') +
      levelLine('Kyro_SP', 38, 'Assassin') +
      levelLine('Kyro_S', 41, 'Acolyte of Chayula') +
      levelLine('Kyro_SP', 39, 'Assassin') +
      '2026/12/17 22:00:00 1 [INFO Client 2] : [SCENE] Set Source [Ziggurat Encampment]\n',
    'utf8'
  );
  const reader = createClientLogIdentityReader();
  assert.deepEqual(reader.read(file), { name: 'Kyro_SP', className: 'Assassin', level: 39 });
  assert.deepEqual(reader.roster(), [
    { name: 'Kyro_SP', className: 'Assassin', level: 39 },
    { name: 'Kyro_S', className: 'Acolyte of Chayula', level: 41 },
    { name: 'OldChar', className: 'Witch', level: 12 }
  ]);

  // A later level-up for an older character updates its saved entry and makes
  // it the newest/latest character.
  fs.appendFileSync(file, levelLine('OldChar', 13, 'Witch'), 'utf8');
  assert.deepEqual(reader.read(file), { name: 'OldChar', className: 'Witch', level: 13 });
  assert.deepEqual(reader.roster(), [
    { name: 'OldChar', className: 'Witch', level: 13 },
    { name: 'Kyro_SP', className: 'Assassin', level: 39 },
    { name: 'Kyro_S', className: 'Acolyte of Chayula', level: 41 }
  ]);
});
