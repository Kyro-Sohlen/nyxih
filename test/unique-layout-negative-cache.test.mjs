import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const http = require('../src/main/trade/http.js');
let requests = 0;
http.request = async () => {
  requests += 1;
  return { json: { result: [], id: 'empty' } };
};
const { fetchLayout } = require('../src/main/trade/unique-layouts.js');

test('a unique with no identified listing is not re-searched on the next price check', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-layout-miss-'));
  const item = {
    rarity: 'unique',
    name: 'Unique With No Listing',
    baseType: 'Test Base'
  };
  try {
    assert.equal(await fetchLayout(item, { league: 'Test League', cacheDir, game: 'poe2' }), null);
    assert.equal(requests, 1);
    assert.equal(await fetchLayout(item, { league: 'Test League', cacheDir, game: 'poe2' }), null);
    assert.equal(requests, 1, 'the cached miss avoids another search+fetch');
    const disk = JSON.parse(fs.readFileSync(path.join(cacheDir, 'unique-layouts-poe2.json'), 'utf8'));
    assert.ok(disk.misses && Object.values(disk.misses).some((at) => Number(at) > 0));
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
