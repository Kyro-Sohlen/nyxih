import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  discoverClientLogPaths,
  gameFromLogPath,
  looksLikeGameDir
} = require('../src/main/game/log-discovery.js');

test('Client.txt discovery finds common and custom-path installs without knowing the folder name', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'nyxih-log-discovery-'));
  try {
    const poe2Log = path.join(root, 'Games', 'Path of Exile 2', 'logs', 'Client.txt');
    const poe1Log = path.join(root, 'Path of Exile', 'logs', 'Client.txt');
    const customLog = path.join(root, 'Custom Install', 'logs', 'Client.txt');
    for (const file of [poe2Log, poe1Log, customLog]) {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, '2026/01/01 [INFO Client 1] : Test is now level 2\n');
    }
    await fs.writeFile(path.join(root, 'Custom Install', 'PathOfExile2.exe'), 'stub');
    // A random logs/Client.txt without a game exe must not be mistaken for PoE.
    const unrelatedLog = path.join(root, 'Other', 'logs', 'Client.txt');
    await fs.mkdir(path.dirname(unrelatedLog), { recursive: true });
    await fs.writeFile(unrelatedLog, 'not a game log');

    const found = await discoverClientLogPaths({
      drives: [root],
      extraRoots: [],
      games: ['poe1', 'poe2'],
      maxDepth: 4,
      maxDirsPerRoot: 500,
      timeBudgetMs: 5000
    });
    const byPath = new Map(found.map((entry) => [path.resolve(entry.path).toLowerCase(), entry.game]));
    assert.equal(byPath.get(path.resolve(poe2Log).toLowerCase()), 'poe2');
    assert.equal(byPath.get(path.resolve(poe1Log).toLowerCase()), 'poe1');
    assert.equal(byPath.get(path.resolve(customLog).toLowerCase()), 'poe2');
    assert.equal(byPath.has(path.resolve(unrelatedLog).toLowerCase()), false);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('Client.txt path helpers classify standard install folders', () => {
  assert.equal(looksLikeGameDir('Path of Exile'), true);
  assert.equal(looksLikeGameDir('Path of Exile 2'), true);
  assert.equal(looksLikeGameDir('Path of Exile 2 - copy'), false);
  assert.equal(gameFromLogPath('C:\\Games\\Path of Exile 2\\logs\\Client.txt'), 'poe2');
  assert.equal(gameFromLogPath('C:\\Games\\Path of Exile\\logs\\Client.txt'), 'poe1');
  assert.equal(gameFromLogPath('C:\\Games\\Other\\logs\\Client.txt'), '');
});
