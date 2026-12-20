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

const MAIL_BREAKER = {
  realm: 'poe2',
  verified: true,
  w: 1,
  h: 2,
  icon: 'https://web.poecdn.com/image/fake-mail-breaker.png',
  league: 'Conquerors of Wraeclast',
  id: 'mail-breaker-item',
  name: 'Miracle Edge',
  typeLine: 'Mail Breaker',
  baseType: 'Mail Breaker',
  rarity: 'rare',
  ilvl: 47,
  identified: true,
  properties: [{ name: '[Dagger]', values: [], displayMode: 0 }],
  requirements: [],
  implicitMods: [
    {
      description: '[Ambushing] [Hit|Hits] with this weapon [ArmourBreak|Break] 433 [Armour|Armour]',
      domain: 'implicit',
      hash: 'stat.implicit.stat_1964837119'
    }
  ],
  explicitMods: [
    {
      description: 'Adds 21 to 35 [Fire|Fire] Damage',
      domain: 'explicit',
      hash: 'stat.explicit.stat_709508406'
    },
    {
      description: 'Grants 5 Life per Enemy [Hit]',
      domain: 'explicit',
      hash: 'stat.explicit.stat_821021828'
    },
    {
      description: 'Causes 34% increased [Stun|Stun] Buildup',
      domain: 'explicit',
      hash: 'stat.explicit.stat_791928121'
    },
    {
      description: '10% increased [Critical|Critical Hit] Chance',
      domain: 'explicit',
      hash: 'stat.explicit.stat_2375316951'
    }
  ],
  frameType: 2,
  frameTypeId: 'rare',
  extended: {}
};

const MAIL_BREAKER_META = {
  stats: [
    {
      id: 'implicit',
      entries: [
        {
          id: 'implicit.stat_1964837119',
          text: 'Ambushing Hits with this weapon Break # Armour',
          type: 'implicit'
        }
      ]
    },
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_709508406', text: 'Adds # to # Fire Damage', type: 'explicit' },
        { id: 'explicit.stat_821021828', text: 'Grants # Life per Enemy Hit', type: 'explicit' },
        { id: 'explicit.stat_791928121', text: 'Causes #% increased Stun Buildup', type: 'explicit' },
        { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance', type: 'explicit' },
        { id: 'explicit.stat_2375316951', text: '#% increased Critical Hit Chance', type: 'explicit' }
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

test('search listings keep exact GGG stat hashes when display text is duplicated', async () => {
  const listings = await mapFetchedListings(
    {
      result: [
        {
          id: 'mail-breaker-listing',
          listing: {
            price: { amount: 1, currency: 'exalted', type: '~price' },
            account: { name: 'Seller#1234' }
          },
          item: MAIL_BREAKER
        }
      ]
    },
    { normalized: 'poe2', league: 'Conquerors of Wraeclast', cacheDir: undefined }
  );
  assert.equal(listings.length, 1);
  const listing = listings[0];
  const crit = listing.mods.find((mod) => /Critical Hit Chance/.test(mod.text));
  assert.equal(crit.statId, 'explicit.stat_2375316951');

  const filters = statFiltersForMods(listing.mods, MAIL_BREAKER_META, {
    itemClass: listing.itemClass || listing.preview?.itemClass || '',
    itemTags: listing.preview?.tags || [],
    game: 'poe2'
  });
  assert.deepEqual(
    filters.map((entry) => entry.id),
    [
      'implicit.stat_1964837119',
      'explicit.stat_709508406',
      'explicit.stat_821021828',
      'explicit.stat_791928121',
      'explicit.stat_2375316951'
    ]
  );
});
