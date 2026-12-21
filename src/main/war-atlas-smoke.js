'use strict';

/**
 * Deterministic War Atlas data for `--smoke`. Keeping this in the main process
 * means the smoke run exercises the real window, preload, IPC and renderer
 * without touching services.nyxih.com or the real D1 history.
 */

const VARIANTS = [
  { id: 'sc', label: 'Softcore', gggLeague: 'Conquerors of Wraeclast' },
  { id: 'hc', label: 'Hardcore', gggLeague: 'HC Conquerors of Wraeclast' },
  { id: 'ssf', label: 'SSF', gggLeague: 'SSF Conquerors of Wraeclast' },
  { id: 'hc-ssf', label: 'HC SSF', gggLeague: 'HC SSF Conquerors of Wraeclast' }
];

function isoAt(seconds) {
  return new Date(seconds * 1000).toISOString();
}

function buildFixture() {
  const now = Math.floor(Date.now() / 1000);
  const castles = [
    {
      index: 0,
      block_x: -2,
      block_y: 4,
      captured: isoAt(now - 1800),
      faction: 'Ezomyte',
      account: 'SmokeAlpha#0001',
      relative_strength: 0.3,
      commanders: 10,
      adjacent_castle_indices: [1, 2],
      flags: {}
    },
    {
      index: 1,
      block_x: 2,
      block_y: 5,
      captured: isoAt(now - 900),
      faction: 'Maraketh',
      account: 'SmokeBravo#0002',
      relative_strength: 0.7,
      commanders: 120,
      adjacent_castle_indices: [0, 2],
      flags: { UnderAttack: true }
    },
    {
      index: 2,
      block_x: 6,
      block_y: 6,
      captured: isoAt(now - 600),
      faction: 'Karui',
      account: 'SmokeCharlie#0003',
      relative_strength: 0.9,
      commanders: 5,
      adjacent_castle_indices: [0, 1, 3],
      flags: {}
    },
    {
      index: 3,
      block_x: 8,
      block_y: 8,
      captured: isoAt(now - 2400),
      faction: 'Ezomyte',
      account: 'SmokeAlpha#0001',
      relative_strength: 0.5,
      commanders: 60,
      adjacent_castle_indices: [2, 4],
      flags: { BloodMoon: true }
    },
    {
      index: 4,
      block_x: 10,
      block_y: 10,
      captured: isoAt(now - 300),
      faction: 'Maraketh',
      account: 'SmokeBravo#0002',
      relative_strength: 0.6,
      commanders: 20,
      adjacent_castle_indices: [3, 5],
      flags: {}
    },
    {
      index: 5,
      block_x: 12,
      block_y: 12,
      captured: isoAt(now - 1200),
      faction: 'Karui',
      account: 'SmokeCharlie#0003',
      relative_strength: 0.8,
      commanders: 0,
      adjacent_castle_indices: [4],
      flags: {}
    }
  ];
  const snapshot = {
    id: 10,
    fetchedAt: now,
    sourceUpdatedAt: isoAt(now - 60),
    lastUpdate: isoAt(now - 60),
    castles,
    meta: { last_update: isoAt(now - 60) }
  };
  const historyReadings = [];
  for (let hour = 6; hour >= 1; hour -= 1) {
    historyReadings.push({
      id: 10 - hour,
      fetchedAt: now - hour * 3600,
      sourceUpdatedAt: isoAt(now - hour * 3600 - 60),
      castleCount: castles.length
    });
  }
  historyReadings.push({
    id: 10,
    fetchedAt: now,
    sourceUpdatedAt: isoAt(now - 60),
    castleCount: castles.length
  });
  return {
    now,
    snapshot,
    history: {
      total: historyReadings.length,
      readings: historyReadings
    },
    events: [
      {
        id: 2,
        occurredAt: now - 60,
        castleIndex: 1,
        type: 'flag',
        capturedAt: isoAt(now - 900),
        fromFaction: 'Maraketh',
        fromAccount: 'SmokeBravo#0002',
        toFaction: 'Maraketh',
        toAccount: 'SmokeBravo#0002',
        flagKey: 'UnderAttack',
        flagState: 'added',
        beforeValue: null,
        afterValue: true
      },
      {
        id: 1,
        occurredAt: now - 120,
        castleIndex: 0,
        type: 'captured',
        capturedAt: isoAt(now - 1800),
        fromFaction: 'Karui',
        fromAccount: 'SmokeCharlie#0003',
        toFaction: 'Ezomyte',
        toAccount: 'SmokeAlpha#0001',
        flagKey: null,
        flagState: null,
        beforeValue: null,
        afterValue: null
      }
    ]
  };
}

function variantInfo(id) {
  return VARIANTS.find((variant) => variant.id === id) || VARIANTS[0];
}

function createWarAtlasSmokeApi() {
  const fixture = buildFixture();
  const viewFor = (variant) => {
    const info = variantInfo(variant);
    return {
      ok: true,
      variant: { ...info, game: 'poe2' },
      snapshot: fixture.snapshot,
      previous: fixture.history.readings[fixture.history.readings.length - 2] || null,
      history: fixture.history,
      events: { total: fixture.events.length, items: fixture.events },
      ownerCaptures: {
        'SmokeAlpha#0001': 1,
        'SmokeBravo#0002': 1
      },
      strengthChanges: { 0: -0.02, 1: 0.015 },
      pollSeconds: 300,
      now: fixture.now
    };
  };
  return {
    async leagues() {
      return {
        ok: true,
        variants: VARIANTS.map((variant) => ({
          ...variant,
          game: 'poe2',
          lastSnapshot: {
            id: fixture.snapshot.id,
            fetchedAt: fixture.snapshot.fetchedAt,
            sourceUpdatedAt: fixture.snapshot.sourceUpdatedAt,
            castleCount: fixture.snapshot.castles.length
          }
        })),
        pollSeconds: 300,
        now: fixture.now
      };
    },
    async view(variant) {
      return viewFor(variant);
    },
    async snapshot(variant, query = {}) {
      const reading =
        fixture.history.readings.find((entry) => entry.id === Number(query.id)) ||
        fixture.history.readings[fixture.history.readings.length - 1];
      const shift = (reading.id - fixture.snapshot.id) * 0.02;
      const castles = fixture.snapshot.castles.map((castle) => ({
        ...castle,
        relative_strength: Math.max(
          0.01,
          Math.min(0.99, Number(castle.relative_strength || 0) + shift)
        )
      }));
      return {
        ok: true,
        variant: { ...variantInfo(variant), game: 'poe2' },
        snapshot: {
          ...fixture.snapshot,
          id: reading.id,
          fetchedAt: reading.fetchedAt,
          sourceUpdatedAt: reading.sourceUpdatedAt,
          castles
        },
        now: fixture.now
      };
    },
    async history(variant, query = {}) {
      return {
        ok: true,
        variant: { ...variantInfo(variant), game: 'poe2' },
        total: fixture.history.total,
        readings: query.before ? [] : fixture.history.readings,
        now: fixture.now
      };
    },
    async events(variant, query = {}) {
      return {
        ok: true,
        variant: { ...variantInfo(variant), game: 'poe2' },
        total: fixture.events.length,
        items: query.before ? [] : fixture.events,
        now: fixture.now
      };
    }
  };
}

module.exports = { createWarAtlasSmokeApi, VARIANTS };
