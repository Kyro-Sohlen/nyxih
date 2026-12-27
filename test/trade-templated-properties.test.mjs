import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { mapFetchedListings } = require('../src/main/trade/search-service.js');
const { gggListingDetailHtml } = await import('../src/renderer/js/views/price.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const LAVIANGA = JSON.parse(
  fs.readFileSync(new URL('./fixtures/trade2-templated-lavianga-item.json', import.meta.url), 'utf8')
);

async function mapLavianga() {
  const listings = await mapFetchedListings(
    {
      result: [
        {
          id: 'lavianga-templated-properties',
          listing: {
            price: { amount: 1, currency: 'divine', type: '~price' },
            account: { name: 'Seller#1234' },
            indexed: new Date().toISOString()
          },
          item: LAVIANGA
        }
      ]
    },
    { normalized: 'poe2', league: 'Conquerors of Wraeclast', cacheDir: undefined }
  );
  assert.equal(listings.length, 1);
  return listings[0];
}

test('GGG templated property rows are evaluated instead of showing {0}/{1} placeholders', async () => {
  const listing = await mapLavianga();
  const preview = listing.preview;
  assert.deepEqual(
    preview.properties.map((property) => property.name),
    [
      'Recovers 41 Mana every 2 Seconds',
      'Consumes 10 of 75 Charges on use',
      'Currently has 0 Charges'
    ]
  );
  assert.equal(preview.properties.every((property) => property.inline === true), true);
  assert.deepEqual(preview.properties[0].values, ['41', '2']);
  assert.deepEqual(preview.properties[0].segments, [
    { text: 'Recovers ' },
    { text: '41', style: 1, value: true },
    { text: ' Mana every ' },
    { text: '2', style: 0, value: true },
    { text: ' Seconds' }
  ]);
  assert.equal(preview.properties[0].key, 'recovers-0-mana-every-1-seconds');
  assert.equal(
    JSON.stringify(preview.properties).includes('{0}'),
    false,
    'the shipped preview must never expose a localization token'
  );
});

test('a new-format bracketed Quality row is still shown as Quality: +value', async () => {
  const item = {
    ...LAVIANGA,
    properties: [
      { name: '[Quality]', values: [['+11%', 1]], displayMode: 0, type: 6 },
      ...LAVIANGA.properties.slice(1)
    ]
  };
  const listings = await mapFetchedListings(
    {
      result: [
        {
          id: 'lavianga-quality',
          listing: {
            price: { amount: 1, currency: 'divine', type: '~price' },
            account: { name: 'Seller#1234' },
            indexed: new Date().toISOString()
          },
          item
        }
      ]
    },
    { normalized: 'poe2', league: 'Conquerors of Wraeclast', cacheDir: undefined }
  );
  assert.equal(listings[0].preview.properties[0].name, 'Quality');
  assert.deepEqual(listings[0].preview.properties[0].values, ['+11%']);
  const html = gggListingDetailHtml(listings[0]);
  assert.match(html, /<span class="ggg-prop-label">Quality:<\/span><strong class="ggg-val">\+11%<\/strong>/);
  assert.doesNotMatch(html, /\[Quality\]/);
});

test('the expanded listing matches GGG ordering: evaluated stats, mods, Corruption, flavour', async () => {
  const listing = await mapLavianga();
  assert.equal(listing.preview.description, '', 'usage help is not the listing description');
  assert.match(listing.preview.helpText, /^Right click to drink\./);
  assert.equal(
    listing.preview.flavourText,
    '"How do I cope with what I witnessed on Wraeclast?\nThank the Ancestors! My cup, it overflows."\n- Lavianga, former advisor to Kaom'
  );
  const html = gggListingDetailHtml({ ...listing, displayMods: listing.mods });
  assert.match(
    html,
    /<span class="ggg-prop-text">Recovers <\/span><strong class="ggg-val ggg-val-aug">41<\/strong><span class="ggg-prop-text"> Mana every <\/span><strong class="ggg-val">2<\/strong><span class="ggg-prop-text"> Seconds<\/span>/
  );
  assert.match(
    html,
    /<span class="ggg-prop-text">Consumes <\/span><strong class="ggg-val">10<\/strong><span class="ggg-prop-text"> of <\/span><strong class="ggg-val">75<\/strong><span class="ggg-prop-text"> Charges on use<\/span>/
  );
  assert.match(
    html,
    /<span class="ggg-prop-text">Currently has <\/span><strong class="ggg-val">0<\/strong><span class="ggg-prop-text"> Charges<\/span>/
  );
  assert.doesNotMatch(html, /\{\d+\}/);
  assert.doesNotMatch(html, /Right click to drink|: 41, 2/);
  assert.match(html, /This Flask cannot be Used but applies its Effect constantly/);
  assert.match(html, /78% reduced Amount Recovered/);
  assert.match(html, /<div class="ggg-corrupt">Corrupted<\/div>/);
  assert.match(html, /<div class="ggg-flavour">.*How do I cope with what I witnessed on Wraeclast\?/s);
  assert.match(html, /former advisor to Kaom/);
  assert.ok(html.indexOf('78% reduced Amount Recovered') < html.indexOf('ggg-corrupt'));
  assert.ok(html.indexOf('ggg-corrupt') < html.indexOf('ggg-flavour'));
  assert.ok(html.indexOf('ggg-flavour') < html.indexOf('ggg-buyout'));
});

test('Trade Search uses the same evaluated property segments, flavour and Corruption ordering', () => {
  const search = read('src/renderer/js/search.js');
  assert.match(search, /if \(property\.inline\)/);
  assert.match(search, /property\.segments/);
  assert.match(search, /ggg-prop-line/);
  assert.match(search, /ggg-prop-text/);
  assert.match(search, /ggg-val-aug/);
  assert.match(search, /preview\.flavourText \? `<div class="ggg-flavour">/);
  assert.ok(
    search.indexOf('listing.corrupted ? `<div class="ggg-corrupt">') >
      search.indexOf('${descriptionHtml}'),
    'Corruption should follow the mods/description as on the official listing'
  );
  const css = read('src/renderer/styles/search-ggg.css');
  assert.match(css, /\.ggg-prop-line\s*\{\s*gap:\s*0;/);
  assert.match(css, /\.ggg-prop \.ggg-val\.ggg-val-aug\s*\{\s*color:\s*var\(--ggg-blue\);/);
  assert.match(css, /\.ggg-flavour\s*\{/);
});
