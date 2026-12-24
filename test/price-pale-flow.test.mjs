import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const http = require('../src/main/trade/http.js');
const searches = [];
http.cooldownFor = () => 0;
http.request = async (url, options = {}) => {
  const target = String(url);
  if (target.includes('/api/trade2/search/')) {
    searches.push(options.body);
    return { json: { id: 'pale-test', result: ['pale-1'], total: 1 } };
  }
  if (target.includes('/api/trade2/fetch/')) {
    return { json: { result: [] } };
  }
  if (target.includes('/data/stats')) {
    return {
      json: {
        result: [
          {
            id: 'explicit',
            entries: [
              { id: 'explicit.stat_1867001943|18', text: 'Grants Lesser Wasting Affinity' },
              { id: 'explicit.stat_3850797892|16', text: 'Grants Moderate Root Affinity' }
            ]
          }
        ]
      }
    };
  }
  if (target.includes('/data/items')) {
    return {
      json: {
        result: [
          {
            id: 'jewel',
            entries: [{ name: "Pale Sovereign's Demand", type: 'Diamond', flags: { unique: true } }]
          }
        ]
      }
    };
  }
  throw new Error(`unexpected request in test: ${target}`);
};

const { priceCheck } = require('../src/main/trade/client.js');

test("Pale Sovereign's Demand prices by unique name and Diamond base; variant affinity rows stay visible and corrupted copies stay open", async () => {
  searches.length = 0;
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-pale-'));
  const text = `Item Class: Jewels
Rarity: Unique
Pale Sovereign's Demand
Diamond
--------
Limited to: 1
--------
Item Level: 82
--------
Grants Lesser Wasting Affinity
Grants Moderate Root Affinity
--------
Corrupted
`;
  const result = await priceCheck({
    itemText: text,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    cacheDir,
    previewOnly: false,
    onParsed: () => {}
  });
  assert.equal(result.ok, true);
  const filters = result.filters || [];
  assert.deepEqual(
    filters.map((filter) => filter.id),
    ['explicit.stat_1867001943|18', 'explicit.stat_3850797892|16'],
    'EE2 fixedStats=[] tags the affinity rows as variants rather than hiding them'
  );
  assert.ok(filters.every((filter) => filter.enabled && filter.label === 'unique'));
  assert.deepEqual(result.unmatched, [], 'the affinity lines are still read, not unmatched');
  assert.deepEqual(
    result.item.mods.map((mod) => mod.text),
    ['Grants Lesser Wasting Affinity', 'Grants Moderate Root Affinity']
  );
  assert.equal(searches.length, 1);
  const query = searches[0].query;
  assert.equal(query.name, "Pale Sovereign's Demand");
  assert.equal(query.type, 'Diamond');
  assert.deepEqual(
    query.stats[0].filters.map((filter) => filter.id),
    ['explicit.stat_1867001943|18', 'explicit.stat_3850797892|16'],
    'the visible variant affinity rows are sent in the default query'
  );
  const misc = query.filters.misc_filters.filters;
  assert.equal(misc.corrupted, undefined, 'corrupted copies are not excluded');
  assert.deepEqual(misc.twice_corrupted, { option: 'false' }, 'single-corrupted copies stay in the market');
  assert.deepEqual(Object.keys(misc), ['twice_corrupted']);
  fs.rmSync(cacheDir, { recursive: true, force: true });
});
