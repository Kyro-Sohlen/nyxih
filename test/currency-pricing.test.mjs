import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { typesFor, parseNinjaOverview } = require('../src/main/trade/ninja.js');
const { aggregateLiveOffers } = require('../src/main/trade/client.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('poe.ninja bulk categories map to their own overview types (Runic Astrolabe is Astrolabe)', () => {
  assert.deepEqual(typesFor('Runic Astrolabe', 'Currency Item'), ['Astrolabe', 'Currency', 'Fragment']);
  assert.equal(typesFor('Runegraft of the River', 'Currency Item')[0], 'Runegraft');
  assert.equal(typesFor('Allflame Ember of Kulemak', 'Currency Item')[0], 'AllflameEmber');
  assert.equal(typesFor('Abyss Thread', 'Currency Item')[0], 'Thread');
  assert.equal(typesFor('Omen of Fortune', 'Currency Item')[0], 'Omen');
  assert.equal(typesFor('Fine Delirium Orb', 'Currency Item')[0], 'DeliriumOrb');
  assert.equal(typesFor('Karui Enshrouding Crystal', 'Currency Item')[0], 'EnshroudingCrystal');
  assert.equal(typesFor("Merrick's Ducat", 'Currency Item')[0], 'Ducat');
  assert.equal(typesFor('Burial Medallion', 'Currency Item')[0], 'Artifact');
  assert.equal(typesFor('Tattoo of the Arohongui Warmonger', 'Currency Item')[0], 'Tattoo');
  assert.equal(typesFor('Deafening Essence of Doubt', 'Currency Item')[0], 'Essence');
  assert.equal(typesFor('Divine Orb', 'Currency Item')[0], 'Currency');
  assert.deepEqual(typesFor('The Apothecary', 'Divination Card'), ['DivinationCard']);
});

test('Runic Astrolabe parses its poe.ninja Astrolabe line with average, 7d change and sparkline', () => {
  const overview = {
    core: { primary: 'chaos', secondary: 'divine', rates: { divine: 0.003983 } },
    lines: [
      { id: 'timeless-astrolabe', primaryValue: 6.91, volumePrimaryValue: 38, sparkline: { totalChange: 50.49, data: [1, 2, 3, 4, 5, 6, 50.49] } },
      {
        id: 'runic-astrolabe',
        primaryValue: 4.37,
        volumePrimaryValue: 25.5,
        sparkline: { totalChange: 78.23, data: [39.2, 54.76, -14.09, 16.75, -18.46, -36.11, 78.23] }
      },
      { id: 'feral-astrolabe', primaryValue: 0.6667, volumePrimaryValue: 0.3333, sparkline: { totalChange: -9.68, data: [-1, -9.68] } }
    ]
  };
  const price = parseNinjaOverview(overview, 'runic-astrolabe', 'Astrolabe');
  assert.equal(price.type, 'Astrolabe');
  assert.equal(price.chaos, 4.37);
  assert.equal(price.change, 78.23);
  assert.equal(price.volume, 25.5);
  assert.equal(price.divineRate, 0.003983);
  assert.deepEqual(price.sparkline, [39.2, 54.76, -14.09, 16.75, -18.46, -36.11, 78.23]);
  assert.deepEqual(price.siblings.map((entry) => entry.id), ['timeless-astrolabe', 'runic-astrolabe', 'feral-astrolabe']);
  assert.equal(price.siblings[0].change, 50.49);
  // A missing line (for example, the file for a league without Astrolabes) is a miss, not a zero price.
  assert.equal(parseNinjaOverview(overview, 'royal-astrolabe', 'Astrolabe'), null);
});

test('live exchange fallback uses the median and flags a one-offer book as sparse', () => {
  const book = aggregateLiveOffers([
    { unit: 4.2, stock: 5 },
    { unit: 4.5, stock: 3 },
    { unit: 4.4, stock: 2 }
  ]);
  assert.equal(book.median, 4.4);
  assert.equal(book.count, 3);
  assert.equal(book.stock, 10);
  assert.equal(book.sparse, false);

  const stale = aggregateLiveOffers([{ unit: 1, stock: 1, currency: 'divine' }]);
  assert.equal(stale.median, 1);
  assert.equal(stale.count, 1);
  assert.equal(stale.sparse, true);
  assert.equal(aggregateLiveOffers([]), null);
});

test('bulk price checks use poe.ninja and never render raw exchange listings or offers', () => {
  const client = read('src/main/trade/client.js');
  const price = read('src/renderer/js/views/price.js');
  const css = read('src/renderer/styles/windows.css');
  const fixture = JSON.parse(read('test/fixtures/price-result-runic-astrolabe.json'));

  // poe.ninja first, with its trend samples; GGG exchange only as the fallback,
  // and only as an aggregate.
  assert.match(client, /sparkline: ninja\.sparkline \|\| \[\]/);
  assert.match(client, /aggregateLiveOffers\(live\.offers\)/);
  assert.match(client, /listings: \[\],\s*\n\s*currency: \{/);
  assert.match(client, /offerCount: summary\.count/);
  assert.match(client, /sparse: summary\.sparse/);
  assert.doesNotMatch(client, /cardMarket/);
  assert.doesNotMatch(client, /liveListings/);
  assert.doesNotMatch(client, /offers: shown/);

  // The rendered bulk card shows the average value + trend and no listing rows.
  assert.match(price, /currency-spark/);
  assert.match(price, /Value ≈/);
  assert.match(price, /Indicative ≈/);
  assert.match(price, /c\.offerCount/);
  assert.doesNotMatch(price, /Exchange listings/);
  assert.doesNotMatch(price, /currency-offers/);
  assert.doesNotMatch(price, /Live offers/);
  assert.doesNotMatch(price, /priceWarning/);
  assert.match(css, /\.currency-spark\b/);
  assert.match(css, /\.currency-spark\.is-up/);
  assert.match(css, /\.currency-spark\.is-down/);

  // The smoke fixture captures the real corrected Runic Astrolabe response.
  assert.equal(fixture.currency.id, 'runic-astrolabe');
  assert.equal(fixture.currency.source, 'poe.ninja');
  assert.equal(fixture.currency.lowest, 4.37);
  assert.equal(fixture.currency.change, 78.23);
  assert.equal(fixture.currency.sparkline.length, 7);
  assert.equal(fixture.listings.length, 0);
  assert.equal(fixture.currency.offers, undefined);
  assert.equal(fixture.priceWarning, undefined);
  assert.ok(fixture.currency.siblings.some((entry) => entry.name === 'Timeless Astrolabe'));
});
