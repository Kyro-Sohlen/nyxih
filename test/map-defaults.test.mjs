import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const MAP = fs.readFileSync(
  new URL('./fixtures/map-abandoned-solace.txt', import.meta.url),
  'utf8'
);
const CACHE = path.join(process.cwd(), '.smoke', 'cache');

async function preview() {
  return priceCheck({
    itemText: MAP,
    league: 'Standard',
    game: 'poe1',
    previewOnly: true,
    cacheDir: CACHE
  });
}

test('rare map preview starts with every mod ticked, including map-bonus rows', async () => {
  const result = await preview();
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.filters.filter((filter) => !filter.enabled).map((filter) => filter.id),
    [],
    'all-stats default leaves no supported filter unticked'
  );
  const mapRows = Object.fromEntries(
    result.filters.filter((filter) => filter.id.startsWith('map.')).map((filter) => [filter.id, filter])
  );
  assert.equal(mapRows['map.map_iir']?.min, 26);
  assert.equal(mapRows['map.map_iir']?.enabled, true);
  assert.equal(mapRows['map.map_packsize']?.min, 17);
  assert.equal(mapRows['map.map_packsize']?.enabled, true);
  assert.equal(mapRows['map.map_bonus']?.min, 43);
  assert.equal(mapRows['map.map_bonus']?.enabled, true);
});

test('map bonuses are only sent when their map property row is ticked', async () => {
  const result = await preview();
  const query = buildQuery(result.item, [], { game: 'poe1', mapBonuses: false }).query;
  assert.deepEqual(query.filters.map_filters.filters, { map_tier: { min: 16, max: 16 } });

  const withPackSize = buildQuery(
    result.item,
    [{ id: 'map.map_packsize', min: 17, max: null }],
    { game: 'poe1', mapBonuses: false }
  ).query;
  assert.deepEqual(withPackSize.filters.map_filters.filters, {
    map_tier: { min: 16, max: 16 },
    map_packsize: { min: 17 }
  });
  assert.equal(
    JSON.stringify(withPackSize).includes('map.map_packsize'),
    false,
    'the map property id is translated, never sent as a stat'
  );
  const source = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  assert.ok(source.includes('mapBonuses: false,'));
});
