import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountNameMatches,
  analyzeCastleGraph,
  castleRows,
  deriveWarAtlas,
  flagLabel,
  formatAgo,
  formatDateTime,
  formatHistoryHour,
  hourlyReadings,
  mapPoint,
  mergeHourlyReadings,
  ownerRanking,
  searchMatchesCastle
} from '../src/renderer/js/war-atlas-core.js';

function sampleSnapshot() {
  return {
    id: 7,
    fetchedAt: 1_800_000_000,
    castles: [
      {
        index: 0,
        block_x: -2,
        block_y: 4,
        captured: '2026-12-20T18:00:00Z',
        faction: 'Ezomyte',
        account: 'OwnerA#1001',
        relative_strength: 0.2,
        commanders: 10,
        adjacent_castle_indices: [1, 2],
        flags: { UnderAttack: true }
      },
      {
        index: 1,
        block_x: 2,
        block_y: 5,
        captured: '2026-12-20T18:05:00Z',
        faction: 'Maraketh',
        account: 'OwnerB#2002',
        relative_strength: 0.6,
        commanders: 120,
        adjacent_castle_indices: [0, 2],
        flags: {}
      },
      {
        index: 2,
        block_x: 6,
        block_y: 6,
        captured: '2026-12-20T18:10:00Z',
        faction: 'Karui',
        account: 'OwnerC#3003',
        relative_strength: 0.9,
        commanders: 5,
        adjacent_castle_indices: [0, 1, 3],
        flags: { blood_moon: true }
      },
      {
        index: 3,
        block_x: 8,
        block_y: 8,
        captured: '2026-12-20T18:15:00Z',
        faction: 'Ezomyte',
        account: 'OwnerA#1001',
        relative_strength: 0.4,
        commanders: 50,
        adjacent_castle_indices: [2, 4],
        flags: { under_attack: true }
      },
      {
        index: 4,
        block_x: 10,
        block_y: 10,
        captured: '2026-12-20T18:20:00Z',
        faction: 'Maraketh',
        account: 'OwnerB#2002',
        relative_strength: 0.8,
        commanders: 0,
        adjacent_castle_indices: [3],
        flags: {}
      }
    ]
  };
}

test('War Atlas graph ignores missing endpoints and finds bridges/articulation castles', () => {
  const graph = analyzeCastleGraph([
    ...sampleSnapshot().castles,
    {
      index: 5,
      block_x: 0,
      block_y: 0,
      faction: 'Ezomyte',
      account: 'OwnerA#1001',
      relative_strength: 0.5,
      commanders: 0,
      adjacent_castle_indices: [6],
      flags: {}
    }
  ]);
  assert.equal(graph.edges.length, 5);
  assert.equal(graph.components, 2);
  assert.deepEqual(
    graph.bridges
      .map(([a, b]) => (a < b ? `${a}:${b}` : `${b}:${a}`))
      .sort(),
    ['2:3', '3:4']
  );
  assert.deepEqual([...graph.articulations].sort((a, b) => a - b), [2, 3]);
  assert.deepEqual([...graph.keyNodes].sort((a, b) => a - b), [2, 3, 4]);
});

test('War Atlas derive summary counts factions, flags, frontlines and players', () => {
  const derived = deriveWarAtlas(sampleSnapshot());
  assert.equal(derived.counts.castles, 5);
  assert.equal(derived.counts.links, 5);
  assert.equal(derived.counts.key, 3);
  assert.equal(derived.counts.weak, 1);
  assert.equal(derived.counts.commanders100, 1);
  assert.equal(derived.counts.players, 3);
  assert.equal(derived.counts.frontline, 5);
  assert.equal(derived.flagCounts.bloodMoon, 1);
  assert.equal(derived.flagCounts.underAttack, 2);
  assert.equal(derived.graph.components, 1);
  const underAttack = derived.flagGroups.find((group) => group.label === 'Under attack');
  assert.equal(underAttack.count, 2);
  assert.deepEqual(underAttack.keys, ['UnderAttack', 'under_attack']);

  const byId = new Map(derived.factions.map((faction) => [faction.id, faction]));
  assert.equal(byId.get('Ezomyte').count, 2);
  assert.equal(byId.get('Maraketh').count, 2);
  assert.equal(byId.get('Karui').count, 1);
  assert.equal(byId.get('Ezomyte').players, 1);
  assert.equal(byId.get('Ezomyte').frontline, 2);
  assert.equal(byId.get('Maraketh').commanders, 120);

  const node2 = derived.byIndex.get(2);
  assert.equal(node2.links, 3);
  assert.equal(node2.rivals, 3);
  assert.equal(node2.isFrontline, true);
});

test('War Atlas owners ranking uses current holdings plus capture counts', () => {
  const owners = ownerRanking(sampleSnapshot(), { 'OwnerA#1001': 2, 'OwnerB#2002': 1 });
  assert.equal(owners.length, 3);
  assert.equal(owners[0].account, 'OwnerB#2002');
  assert.equal(owners[0].holdings, 2);
  assert.equal(owners[0].commanders, 120);
  assert.equal(owners[0].capturesSeen, 1);
  assert.equal(owners[0].faction, 'Maraketh');
  assert.equal(owners[1].account, 'OwnerA#1001');
  assert.equal(owners[1].capturesSeen, 2);
  assert.equal(owners[1].faction, 'Ezomyte');
  assert.equal(owners[2].account, 'OwnerC#3003');
});

test('War Atlas castle rows sort newest captures first and preserve strength deltas', () => {
  const derived = deriveWarAtlas(sampleSnapshot());
  const rows = castleRows(sampleSnapshot(), derived, { 0: -0.05, 2: 0.01 });
  assert.deepEqual(
    rows.map((row) => row.index),
    [4, 3, 2, 1, 0]
  );
  assert.equal(rows.find((row) => row.index === 0).change, -0.05);
  assert.equal(rows.find((row) => row.index === 2).change, 0.01);
  assert.equal(rows.find((row) => row.index === 3).key, true);
  assert.equal(rows.find((row) => row.index === 0).key, false);
});

test('War Atlas labels, search, map points and relative times are deterministic', () => {
  assert.equal(flagLabel('blood_moon'), 'Blood Moon');
  assert.equal(flagLabel('under_attack'), 'Under attack');
  assert.equal(flagLabel('frozen_waste'), 'Frozen Waste');

  const snapshot = sampleSnapshot();
  assert.equal(searchMatchesCastle(snapshot.castles[0], 'ownerA'), true);
  assert.equal(searchMatchesCastle(snapshot.castles[0], '#0'), true);
  assert.equal(searchMatchesCastle(snapshot.castles[0], '-2, 4'), true);
  assert.equal(searchMatchesCastle(snapshot.castles[0], 'karui'), false);

  const point = mapPoint(snapshot.castles[2]);
  assert.ok(point.x > 0 && point.x < 1000);
  assert.ok(point.y > 0 && point.y < 620);

  const nowMs = 1_800_000_000 * 1000;
  assert.equal(formatAgo(1_799_999_700, nowMs), '5m ago');
  assert.equal(formatAgo(1_799_999_999, nowMs), 'just now');
  assert.equal(formatAgo(null, nowMs), '—');
});

test('War Atlas hourly history keeps the freshest reading in each hour and merges without duplicates', () => {
  const base = 1_800_000_000;
  const first = { id: 1, fetchedAt: base + 60, castleCount: 6 };
  const second = { id: 2, fetchedAt: base + 3600 + 120, castleCount: 6 };
  const third = { id: 3, fetchedAt: base + 3600 + 600, castleCount: 6 };
  const fourth = { id: 4, fetchedAt: base + 7200 + 30, castleCount: 6 };
  assert.deepEqual(
    hourlyReadings([first, second, third, fourth]).map((reading) => reading.id),
    [1, 3, 4]
  );
  assert.deepEqual(
    mergeHourlyReadings([first, fourth], [second, third]).map((reading) => reading.id),
    [1, 3, 4]
  );
  assert.equal(formatHistoryHour(base + 3660), formatDateTime(base + 3600));
});

test('War Atlas account matching accepts a name without the discriminator', () => {
  assert.equal(accountNameMatches('OwnerA', 'OwnerA#1001'), true);
  assert.equal(accountNameMatches('ownera#1001', 'OwnerA#1001'), true);
  assert.equal(accountNameMatches('OwnerA#9999', 'OwnerA#1001'), false);
  assert.equal(accountNameMatches('', 'OwnerA#1001'), false);
});
