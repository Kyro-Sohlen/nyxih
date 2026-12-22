import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { uniqueRelaxationGroups } = require('../src/main/trade/client.js');

const group = (id, roll) => ({ id, roll, bounds: { min: roll, max: roll + 5 } });

test('unique zero-result relaxation tries keeping all-but-one stat before dropping every stat', () => {
  const groups = [
    group('desecrated.stat_a', 7),
    group('desecrated.stat_b', 7),
    group('desecrated.stat_c', 10),
    group('desecrated.stat_d', 1)
  ];
  const candidates = uniqueRelaxationGroups(groups);
  assert.deepEqual(candidates[0].map((entry) => entry.id), groups.map((entry) => entry.id));
  const keptThree = candidates.slice(1, 5);
  assert.equal(keptThree.length, 4);
  for (const candidate of keptThree) assert.equal(candidate.length, 3);
  // Empty fallback must come after the leave-one-out candidates.
  const emptyAt = candidates.findIndex((candidate) => candidate.length === 0);
  assert.ok(emptyAt >= 5, 'name/base-only fallback is not chosen before progressive stat relaxation');
});

test('priceCheck never automatically replaces recognized unique stats with a zero-stat name market', () => {
  const source = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /if \(\s*!exactSelection &&\s*!uniqueFallbackAlreadyRan &&/);
  assert.match(source, /noComparableListings: exactUniqueZero/);
});
