import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { mapFetchedListings } = require('../src/main/trade/search-service.js');
const { statFiltersForMods } = require('../src/renderer/js/search-sort.js');

const DAGGER = {
  realm: 'poe2',
  verified: true,
  w: 1,
  h: 2,
  icon: 'https://web.poecdn.com/image/fake-dagger.png',
  league: 'Standard',
  id: 'dagger-item',
  name: 'Foe Scalpel',
  typeLine: 'Parrying Dagger',
  baseType: 'Parrying Dagger',
  rarity: 'rare',
  ilvl: 69,
  identified: true,
  properties: [
    { name: '[Dagger]', values: [], displayMode: 0 },
    { name: '[Physical] Damage', values: [['14-49', 0]], displayMode: 0 }
  ],
  requirements: [],
  implicitMods: [],
  explicitMods: [
    'Adds 17 to 30 Cold Damage',
    '+10 to Accuracy Rating',
    '18% increased Attack Speed',
    'Gain 21 Mana per Enemy Killed',
    '5% increased Light Radius'
  ],
  frameType: 2,
  frameTypeId: 'rare',
  extended: { dps: 66, pdps: 66, edps: 0, hashes: {} }
};

const LOCAL_META = {
  stats: [
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_accuracy_global', text: '# to Accuracy Rating', type: 'explicit' },
        { id: 'explicit.stat_accuracy_local', text: '# to Accuracy Rating (Local)', type: 'explicit' },
        { id: 'explicit.stat_speed_global', text: '#% increased Attack Speed', type: 'explicit' },
        { id: 'explicit.stat_speed_local', text: '#% increased Attack Speed (Local)', type: 'explicit' }
      ]
    }
  ]
};

test('search listings without clipboard text keep bracketed weapon classes for local stats', async () => {
  const listings = await mapFetchedListings(
    {
      result: [
        {
          id: 'dagger-listing',
          listing: {
            price: { amount: 1, currency: 'exalted', type: '~price' },
            account: { name: 'Seller#1234' }
          },
          item: DAGGER
        }
      ]
    },
    { normalized: 'poe2', league: 'Standard', cacheDir: undefined }
  );
  assert.equal(listings.length, 1);
  const dagger = listings[0];
  assert.equal(dagger.itemClass, '');
  assert.equal(dagger.preview.itemClass, 'Dagger');
  assert.deepEqual(dagger.preview.tags, ['Dagger']);

  const filters = statFiltersForMods(dagger.mods, LOCAL_META, {
    itemClass: dagger.itemClass || dagger.preview?.itemClass || '',
    itemTags: dagger.preview.tags,
    game: 'poe2'
  });
  assert.deepEqual(
    filters.map((entry) => entry.id),
    ['explicit.stat_accuracy_local', 'explicit.stat_speed_local']
  );
});
