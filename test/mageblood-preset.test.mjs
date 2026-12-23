import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const POE2_CACHE = path.join(process.cwd(), '.smoke', 'cache');
const MAGEBLOOD = fs.readFileSync(
  new URL('./fixtures/mageblood-legacy.txt', import.meta.url),
  'utf8'
);
const LEGACY = /^explicit\.stat_264262054\|\d+$/;

async function preview() {
  return priceCheck({
    itemText: MAGEBLOOD,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: POE2_CACHE
  });
}

const toSpec = (filter) => ({
  id: filter.id,
  min: filter.min,
  max: filter.max,
  orIds: filter.orIds || null,
  negated: Boolean(filter.negated)
});

test('Mageblood preview exposes the reference Duplicates row seeded to zero for four legacies', async () => {
  const result = await preview();
  assert.equal(result.ok, true);
  const duplicates = result.filters.find((filter) => filter.id === 'meta.mageblood_duplicates');
  assert.equal(duplicates?.enabled, true);
  assert.equal(duplicates.display, 'Duplicates: 0');
  assert.equal(duplicates.min, 0);
  assert.equal(duplicates.max, 0);
  assert.equal(result.filters.filter((filter) => LEGACY.test(filter.id)).length, 4);
});

test('Mageblood duplicates generate reference-style count constraints and never leak the meta stat', async () => {
  const result = await preview();
  const specs = result.filters.filter((filter) => filter.enabled).map(toSpec);
  const legacies = specs.filter((spec) => LEGACY.test(spec.id));
  const others = specs.filter(
    (spec) => !LEGACY.test(spec.id) && spec.id !== 'meta.mageblood_duplicates'
  );
  const queryFor = (knownIds, duplicates) =>
    buildQuery(
      result.item,
      [
        ...others,
        { id: 'meta.mageblood_duplicates', min: duplicates, max: duplicates },
        ...legacyIds.filter((id) => knownIds.includes(id)).map((id) => legacies.find((spec) => spec.id === id))
      ],
      { game: 'poe2' }
    ).query;
  const legacyIds = legacies.map((spec) => spec.id);

  const plain = queryFor(legacyIds, 0);
  assert.equal(plain.stats.length, 1);
  assert.ok(plain.stats[0].filters.some((entry) => LEGACY.test(entry.id) && !entry.value));

  const one = queryFor(legacyIds.slice(0, 3), 1);
  assert.equal(one.stats.length, 2);
  assert.deepEqual(one.stats[1].value, { min: 7 });
  assert.equal(one.stats[1].filters.length, 9);
  assert.ok(one.stats[1].filters.every((entry) => LEGACY.test(entry.id)));

  const two = queryFor(legacyIds.slice(0, 2), 2);
  assert.equal(two.stats[1].filters.length, 6);
  assert.deepEqual(two.stats[1].value, { min: 4 });

  const three = queryFor(legacyIds.slice(0, 1), 3);
  assert.equal(three.stats.length, 1);
  assert.deepEqual(three.stats[0].filters.find((entry) => LEGACY.test(entry.id)).value, { min: 4 });

  const hardOne = queryFor(legacyIds.slice(0, 2), 1);
  assert.deepEqual(hardOne.stats[1].value, { min: 1 });
  assert.equal(hardOne.stats[1].filters.length, 14);
  assert.ok(hardOne.stats[1].filters.every((entry) => entry.value.min === 2));

  const hardTwo = queryFor(legacyIds.slice(0, 1), 2);
  assert.equal(hardTwo.stats[1].filters.length, 14);
  assert.ok(hardTwo.stats[1].filters.every((entry) => entry.value.min === 1));
  assert.equal(JSON.stringify(one).includes('mageblood_duplicates'), false);
});
