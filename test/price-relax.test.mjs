import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render as renderPrice } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { filterRelaxationInfo } = require('../src/main/trade/client.js');

test('widened searches explain unapplied rows without changing ticks', () => {
  const filters = [
    { id: 'es', enabled: true, display: '20% increased maximum Energy Shield' },
    { id: 'as', enabled: true, display: '10% increased Attack Speed' },
    { id: 'burn', enabled: true, display: 'Unaffected by Burning Ground' },
    { id: 'off', enabled: false, display: 'not ticked' }
  ];
  const info = filterRelaxationInfo(filters, new Set(['as', 'burn']), { uniqueStatsRelaxed: true });
  assert.equal(info.appliedCount, 2);
  assert.deepEqual(info.relaxedFilters, [{ id: 'es', text: '20% increased maximum Energy Shield' }]);
  assert.equal(filters[0].enabled, true, 'the requested tick is never mutated');

  const plain = filterRelaxationInfo(filters, new Set(['es', 'as', 'burn']), {});
  assert.equal(plain.appliedCount, 3);
  assert.deepEqual(plain.relaxedFilters, []);
});

test('widened unique results keep the ticked row visible without a warning paragraph', () => {
  const es = {
    id: 'explicit.stat_2482852589',
    enabled: true,
    applied: false,
    display: '20% increased maximum Energy Shield',
    text: '#% increased maximum Energy Shield',
    min: 20,
    max: null,
    bounds: { roll: 20, min: 20, max: 20 },
    tier: null,
    label: null,
    implicit: false,
    property: false,
    pseudo: false
  };
  const burn = {
    id: 'explicit.stat_1643688236',
    enabled: true,
    applied: true,
    display: 'Unaffected by Burning Ground',
    text: 'Unaffected by Burning Ground',
    min: null,
    max: null,
    bounds: null,
    presence: true,
    tier: null,
    label: null,
    implicit: false,
    property: false,
    pseudo: false
  };
  es.choice = true;
  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    enabledIds: [es.id, burn.id],
    trade: {
      ok: true,
      uniqueStatsRelaxed: true,
      appliedCount: 1,
      relaxedFilters: [{ id: es.id, text: es.display }],
      filters: [es, burn],
      unmatched: [],
      item: {
        rarity: 'unique',
        name: "Zana's Ingenuity",
        baseType: 'Prismatic Ring',
        game: 'poe1',
        itemLevel: 87
      },
      listings: [],
      total: 7
    }
  });
  assert.doesNotMatch(html, /relax-note/);
  assert.doesNotMatch(html, /not applied/);
  assert.match(html, /stats relaxed/);
  assert.doesNotMatch(html, /stat-tier-choice/, 'the internal choice flag is not shown as a badge');
  assert.match(html, /20% increased maximum Energy Shield/);
  // The row stays ticked: the checkbox is pressed and the row is not marked off.
  const esRow = html.slice(html.indexOf('explicit.stat_2482852589'), html.indexOf('explicit.stat_1643688236'));
  assert.match(esRow, /aria-pressed="true"/);
  assert.doesNotMatch(esRow, /is-off/);
});
