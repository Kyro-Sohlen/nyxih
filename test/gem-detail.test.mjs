import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { mapFetchedListings } = require('../src/main/trade/search-service.js');
const { render: renderPrice } = await import('../src/renderer/js/views/price.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

const RAIN_OF_BLADES = {
  realm: 'poe2',
  verified: true,
  w: 1,
  h: 1,
  icon: 'https://web.poecdn.com/gen/image/gem.png',
  support: false,
  league: 'Conquerors of Wraeclast',
  id: 'gem-item',
  gemSockets: ['W', 'W'],
  sockets: [
    { group: 0, type: 'gem' },
    { group: 1, type: 'gem' }
  ],
  name: '',
  typeLine: 'Rain of Blades',
  baseType: 'Rain of Blades',
  ilvl: 0,
  identified: true,
  properties: [
    {
      name: '[Attack], [Buff], [Trigger], [AoESkill|AoE], [DurationSkill|Duration]',
      values: [],
      displayMode: 0
    },
    { name: 'Level', values: [['20 (Max)', 0]], displayMode: 0, type: 5 },
    { name: 'Cost', values: [['59 Ward', 0]], displayMode: 0 },
    { name: 'Cooldown Time', values: [['10.00s', 0]], displayMode: 0, type: 113 }
  ],
  requirements: [{ name: 'Level', values: [['90', 0]], displayMode: 0, type: 62 }],
  secDescrText:
    'Pour your [Ward|Runic Ward] into conjuring blades. For the duration of the [Buff], these blades fall on enemies [Hit] by your [Projectile] [Attack|Attacks].',
  descrText: 'Skills can be managed in the Skills Panel.',
  frameTypeId: 'Gem',
  frameType: 4,
  socketedItems: [],
  extended: []
};

test('gem fetch data maps sockets, tags and the skill description without stealing the item class', async () => {
  const fetched = {
    result: [
      {
        id: 'gem-1',
        listing: {
          price: { amount: 1, currency: 'exalted', type: '~price' },
          account: { name: 'GemSeller#1234' },
          indexed: new Date().toISOString()
        },
        item: RAIN_OF_BLADES
      }
    ]
  };
  const listings = await mapFetchedListings(fetched, {
    normalized: 'poe2',
    league: 'Conquerors of Wraeclast',
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(listings.length, 1);
  const listing = listings[0];
  assert.equal(listing.rarity, 'gem');
  assert.equal(listing.gem, true);
  assert.equal(listing.sockets, 2);
  assert.equal(listing.preview.itemClass, 'Gem');
  assert.deepEqual(listing.preview.tags, ['Attack', 'Buff', 'Trigger', 'AoE', 'Duration']);
  assert.deepEqual(listing.preview.gemSockets, ['W', 'W']);
  assert.equal(
    listing.preview.description,
    'Pour your Runic Ward into conjuring blades. For the duration of the Buff, these blades fall on enemies Hit by your Projectile Attacks.'
  );
  assert.equal(listing.preview.helpText, 'Skills can be managed in the Skills Panel.');
  assert.deepEqual(
    listing.preview.properties.map((property) => property.name),
    ['Level', 'Cost', 'Cooldown Time']
  );
  assert.deepEqual(listing.preview.requirements, [{ name: 'Level', values: ['90'] }]);
});

test('PoE1 gem sockets/tags/description map too; ungated socket fallback is safe', async () => {
  const poe1Gem = {
    ...RAIN_OF_BLADES,
    realm: 'poe1',
    gemSockets: undefined,
    sockets: [
      { group: 0, type: 'W' },
      { group: 1, type: 'W' }
    ],
    properties: [
      { name: '[Spell], [Projectile]', values: [] },
      { name: 'Level', values: [['20', 0]] }
    ],
    requirements: [{ name: 'Level', values: [['90', 0]] }],
    secDescrText: 'A PoE1 skill gem description.',
    descrText: 'Right click to use.'
  };
  const listings = await mapFetchedListings(
    {
      result: [
        {
          id: 'gem-poe1',
          listing: { price: { amount: 5, currency: 'chaos' }, account: { name: 'Seller' } },
          item: poe1Gem
        }
      ]
    },
    { normalized: 'poe1', league: 'Covens', cacheDir: undefined }
  );
  assert.deepEqual(listings[0].preview.tags, ['Spell', 'Projectile']);
  assert.deepEqual(listings[0].preview.gemSockets, ['W', 'W']);
  assert.equal(listings[0].preview.description, 'A PoE1 skill gem description.');
  assert.equal(listings[0].preview.helpText, 'Right click to use.');
});

test('expanded gem listing shows sockets, tags, stats, description and no bogus Item Level 0', async () => {
  const previousWindow = globalThis.window;
  globalThis.window = { NyxihSearchCard: require('../src/renderer/js/search-card.js') };
  try {
    const listings = await mapFetchedListings(
      {
        result: [
          {
            id: 'gem-1',
            listing: {
              price: { amount: 1, currency: 'exalted', type: '~price' },
              account: { name: 'GemSeller#1234' },
              indexed: new Date().toISOString()
            },
            item: RAIN_OF_BLADES
          }
        ]
      },
      {
        normalized: 'poe2',
        league: 'Conquerors of Wraeclast',
        cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
      }
    );
    const listing = listings[0];
    listing.displayMods = [];
    const html = renderPrice({
      state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
      compact: false,
      openListings: new Set([listing.id]),
      tradeStatus: 'idle',
      trade: {
        ok: true,
        game: 'poe2',
        league: 'Conquerors of Wraeclast',
        total: 1,
        listings: [listing],
        unmatched: [],
        filters: [],
        item: {
          game: 'poe2',
          itemClass: 'Skill Gems',
          rarity: 'gem',
          baseType: 'Rain of Blades',
          typeLine: 'Rain of Blades',
          itemLevel: 0
        }
      }
    });
    assert.equal((html.match(/class="ggg-gem-socket"/g) || []).length, 2);
    assert.match(html, /class="ggg-tags"/);
    for (const tag of ['Attack', 'Buff', 'Trigger', 'AoE', 'Duration']) {
      assert.match(html, new RegExp(`class="ggg-tag">${tag}<`));
    }
    assert.match(html, /Pour your Runic Ward into conjuring blades\./);
    assert.match(html, /Level:<\/span><strong[^>]*>20 \(Max\)<\/strong>/);
    assert.match(html, /Cost:<\/span><strong[^>]*>59 Ward<\/strong>/);
    assert.match(html, /Cooldown Time:<\/span><strong[^>]*>10\.00s<\/strong>/);
    assert.match(html, /Requires: <strong>Level: 90<\/strong>/);
    assert.doesNotMatch(html, /Item Level: <strong>0<\/strong>/);
    assert.doesNotMatch(html, /Item Level:/);
    assert.match(html, /ggg-title[^>]*>Rain of Blades/);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('Trade Search gem card source and CSS carry the same socket/tag/description fields', () => {
  const search = read('src/renderer/js/search.js');
  const css = read('src/renderer/styles/search-ggg.css');
  assert.match(search, /const gemSockets = Array\.isArray\(preview\.gemSockets\)/);
  assert.match(search, /const tags = Array\.isArray\(preview\.tags\)/);
  assert.match(search, /const description = String\(preview\.description \|\| ''\)/);
  assert.match(search, /const showIlvl = !\(isGem && !\(Number\(listing\.ilvl\) > 0\)\)/);
  assert.match(search, /class="ggg-gem-sockets"/);
  assert.match(search, /class="ggg-tags"/);
  assert.match(search, /class="ggg-description"/);
  assert.match(css, /\.ggg-gem-socket\s*\{/);
  assert.match(css, /\.ggg-tag\s*\{/);
  assert.match(css, /\.ggg-description\s*\{/);
  // Main-process mapping is shared with Price Check.
  assert.match(read('src/main/trade/client.js'), /listing\.preview = card\.preview/);
});
