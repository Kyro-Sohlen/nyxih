import test from 'node:test';
import assert from 'node:assert/strict';

const { manualHtml } = await import('../src/renderer/js/views/manual.js');
const { render: renderPrice } = await import('../src/renderer/js/views/price.js');

function manual(overrides = {}) {
  return {
    mode: 'unique',
    query: '',
    results: [],
    searching: false,
    unique: null,
    item: null,
    variantId: null,
    ilvl: 85,
    quality: 0,
    gemLevel: 1,
    gemMaxLevel: 20,
    gemTransfigured: false,
    props: {},
    mods: [],
    corruptions: [],
    addingMod: false,
    addingCorruption: false,
    modQuery: '',
    modResults: [],
    corruptionQuery: '',
    corruptionResults: [],
    optionsIndex: null,
    error: '',
    ...overrides
  };
}

test('Quick Search header offers Back and Reset on both its initial and item pages', () => {
  const initial = manualHtml({ manual: manual(), manualFallback: true });
  assert.match(initial, /data-manual-back/);
  assert.match(initial, /data-manual-reset/);
  assert.match(initial, /Quick search/);
  assert.match(initial, /Search any item/i);

  const item = manualHtml({
    manual: manual({
      item: {
        name: '',
        base: 'Opal Wand',
        class: 'Wands',
        rarity: 'rare',
        corrupted: false,
        unidentified: false
      }
    }),
    manualFallback: true
  });
  assert.match(item, /data-manual-back/);
  assert.match(item, /data-manual-reset/);
  assert.match(item, /Item details/);
  assert.match(item, /data-manual-use/);
  assert.match(item, /data-manual-price/);
});

test('regular Manual mode keeps Back to price and does not show Quick Search Reset', () => {
  const html = manualHtml({ manual: manual(), manualFallback: false });
  assert.match(html, /data-manual-back/);
  assert.match(html, /Back to price/);
  assert.doesNotMatch(html, /data-manual-reset/);
});

test('a Price Check or Add Item result exposes both Back to builder and New search', () => {
  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: true,
    openListings: new Set(),
    tradeStatus: 'idle',
    manualReturn: true,
    mode: 'stats',
    trade: {
      ok: true,
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      item: {
        game: 'poe2',
        itemClass: 'Gloves',
        rarity: 'rare',
        name: 'Test Gloves',
        baseType: 'Test Gloves',
        typeLine: 'Test Gloves',
        itemLevel: 80
      },
      filters: [],
      unmatched: [],
      listings: [],
      total: 0,
      previewOnly: true
    }
  });
  assert.match(html, /data-action="manual-return"/);
  assert.match(html, /Back to builder/);
  assert.match(html, /data-action="manual-reset"/);
  assert.match(html, /New search/);
});
