import test from 'node:test';
import assert from 'node:assert/strict';
import { relaxFilterValues } from '../src/renderer/js/relax-stats.js';

test('Relax −10% widens min-only rows by the signed 10% rule and step floor', () => {
  const filters = [
    { id: 'positive', min: 37, max: null, step: 1 },
    { id: 'negative', min: -3, max: null, step: 1 },
    { id: 'disabled', min: 100, max: null, step: 1 },
    { id: 'presence', presence: true },
    { id: 'exact', min: 5, max: 5, exact: true }
  ];
  const next = relaxFilterValues(filters, new Set(['positive', 'negative', 'presence', 'exact']), {}, {});
  assert.deepEqual(next.mins, { positive: 33, negative: -4 });
  assert.deepEqual(next.maxs, {});
  assert.equal(next.changed, true);
});

test('Relax −10% raises EE2 lower-is-better max-only thresholds', () => {
  const filters = [
    { id: 'max-integer', min: null, max: 3, step: 1 },
    { id: 'max-negative', min: null, max: -3, step: 1 },
    { id: 'max-step', min: null, max: 12, step: 5 },
    { id: 'max-decimal', min: null, max: 3.1, step: 0.1 }
  ];
  const next = relaxFilterValues(
    filters,
    new Set(filters.map((entry) => entry.id)),
    {},
    {}
  );
  assert.deepEqual(next.maxs, {
    'max-integer': 4,
    'max-negative': -2,
    'max-step': 20,
    'max-decimal': 3.5
  });
  assert.deepEqual(next.mins, {});

  const overridden = relaxFilterValues(
    [{ id: 'max-integer', min: null, max: 3, step: 1 }],
    new Set(['max-integer']),
    {},
    { 'max-integer': 10 }
  );
  assert.equal(overridden.maxs['max-integer'], 11, 'a typed maximum is relaxed from the override');
});
