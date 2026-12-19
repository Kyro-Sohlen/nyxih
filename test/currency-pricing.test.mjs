import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  typesFor,
  parseNinjaOverview,
  chaosRatesFromOverview,
  familyForId
} = require('../src/main/trade/ninja.js');
const {
  aggregateLiveOffers,
  selectFamilySiblings
} = require('../src/main/trade/client.js');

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

test('PoE2 bulk families resolve from the family index and fallback patterns', () => {
  assert.equal(familyForId('poe2', 'crimson-copper'), 'Forgemarks');
  assert.equal(familyForId('poe2', 'crimson-leather'), 'Forgemarks');
  assert.equal(familyForId('poe2', 'soul-core-of-tacati'), 'SoulCores');
  assert.equal(familyForId('poe2', 'iron-rune'), 'Runes');
  assert.equal(familyForId('poe2', 'omen-of-chance'), 'Ritual');
  assert.equal(familyForId('poe1', 'runic-astrolabe'), 'Astrolabe');

  assert.equal(typesFor('Sanguar Resin', 'Stackable Currency', 'poe2', 'crimson-copper')[0], 'Forgemarks');
  assert.equal(typesFor('Sanguar Thread', 'Stackable Currency', 'poe2', 'crimson-leather')[0], 'Forgemarks');
  assert.equal(typesFor('Soul Core of Tacati', 'Stackable Currency', 'poe2', 'soul-core-of-tacati')[0], 'SoulCores');
  assert.equal(typesFor('Iron Rune', 'Stackable Currency', 'poe2', 'iron-rune')[0], 'Runes');
  assert.equal(typesFor('Omen of Chance', 'Stackable Currency', 'poe2', 'omen-of-chance')[0], 'Ritual');
  assert.equal(typesFor('Runic Astrolabe', 'Currency Item', 'poe1', 'runic-astrolabe')[0], 'Astrolabe');

  // New/renamed items without an index entry still map by name.
  assert.equal(typesFor('Sanguar Resin', 'Stackable Currency', 'poe2')[0], 'Forgemarks');
  assert.equal(typesFor('Soul Core of Tacati', 'Stackable Currency', 'poe2')[0], 'SoulCores');
  assert.equal(typesFor('Iron Rune', 'Stackable Currency', 'poe2')[0], 'Runes');
  assert.equal(typesFor('Omen of Chance', 'Stackable Currency', 'poe2')[0], 'Ritual');
  assert.equal(typesFor('Runic Alloy', 'Stackable Currency', 'poe2')[0], 'Verisium');
});

test('PoE2 Forgemarks parse in divine primary with exalted/chaos conversions and family total', () => {
  const overview = {
    core: { primary: 'divine', secondary: 'chaos', rates: { exalted: 197.2, chaos: 30.17 } },
    lines: [
      { id: 'crimson-copper', primaryValue: 0.01422, volumePrimaryValue: 25.99, sparkline: { totalChange: 272.3, data: [1, 2, 3, 4, 272.3] } },
      { id: 'crimson-leather', primaryValue: 0.003055, volumePrimaryValue: 3.94, sparkline: { totalChange: 44.13, data: [1, 2, 3, 4, 44.13] } },
      { id: 'sovereign-iron', primaryValue: 2.64, volumePrimaryValue: 10, sparkline: { totalChange: 5, data: [1, 2, 3, 4, 5] } }
    ]
  };
  const price = parseNinjaOverview(overview, 'crimson-copper', 'Forgemarks');
  assert.equal(price.primary, 'divine');
  assert.equal(price.secondary, 'chaos');
  assert.equal(price.value, 0.01422);
  assert.equal(price.divine, 0.01422);
  assert.equal(price.divineRate, 1);
  assert.ok(Math.abs(price.exalted - 2.804184) < 0.0001);
  assert.ok(Math.abs(price.chaos - 0.4290174) < 0.0001);
  assert.equal(price.familyTotal, 3);
  assert.equal(price.siblings.length, 3);
  assert.equal(price.siblings[0].id, 'sovereign-iron');
  assert.ok(Math.abs(price.siblings[0].exalted - 520.608) < 0.0001);
  assert.equal(price.siblings[2].id, 'crimson-leather');
});

test('poe.ninja Currency overview converts primary rates to chaos per currency', () => {
  const poe2 = chaosRatesFromOverview({
    core: { primary: 'divine', secondary: 'chaos', rates: { chaos: 19.33, exalted: 275.6 } },
    lines: [
      { id: 'divine', primaryValue: 1 },
      { id: 'chaos', primaryValue: 1 / 19.33 },
      { id: 'exalted', primaryValue: 1 / 275.6 }
    ]
  });
  assert.equal(poe2.chaos, 1);
  assert.equal(poe2.divine, 19.33);
  assert.ok(Math.abs(poe2.exalted - 19.33 / 275.6) < 1e-9);

  const poe1 = chaosRatesFromOverview({
    core: { primary: 'chaos', secondary: 'divine', rates: { divine: 0.00417 } },
    lines: [
      { id: 'chaos', primaryValue: 1 },
      { id: 'divine', primaryValue: 239.8 },
      { id: 'exalted', primaryValue: 1.19 }
    ]
  });
  assert.equal(poe1.chaos, 1);
  assert.equal(poe1.divine, 239.8);
  assert.equal(poe1.exalted, 1.19);

  // Fall back to the primary/chaos line ratio if core.rates.chaos is absent.
  const inferred = chaosRatesFromOverview({
    core: { primary: 'divine', secondary: 'chaos', rates: {} },
    lines: [
      { id: 'divine', primaryValue: 1 },
      { id: 'chaos', primaryValue: 0.0526 }
    ]
  });
  assert.ok(Math.abs(inferred.divine - 19.0114) < 0.01);
  assert.equal(chaosRatesFromOverview({}), null);
});

test('family sibling selection keeps small families whole and picks the 16 nearest in large ones', () => {
  const small = Array.from({ length: 16 }, (_, index) => ({
    id: `f${index}`,
    value: 17 - index
  }));
  const whole = selectFamilySiblings(small, 8);
  assert.equal(whole.length, 16);
  assert.deepEqual(whole.map((entry) => entry.value), [...whole.map((entry) => entry.value)].sort((a, b) => b - a));

  const large = Array.from({ length: 52 }, (_, index) => ({
    id: `s${index + 1}`,
    value: index + 1
  }));
  const nearest = selectFamilySiblings(large, 26.4, 16);
  assert.equal(nearest.length, 16);
  assert.deepEqual(nearest.map((entry) => entry.value), [...nearest.map((entry) => entry.value)].sort((a, b) => b - a));
  assert.ok(nearest.some((entry) => entry.value === 26));
  assert.ok(nearest.some((entry) => entry.value === 27));
  assert.equal(nearest.some((entry) => entry.value === 1), false);
  const five = selectFamilySiblings(large, 10.5, 5);
  assert.equal(five.length, 5);
  assert.ok(five.some((entry) => entry.value === 10));
  assert.ok(five.some((entry) => entry.value === 11));
  assert.ok(five.every((entry) => entry.value >= 8 && entry.value <= 13));
  assert.deepEqual(five.map((entry) => entry.value), [...five.map((entry) => entry.value)].sort((a, b) => b - a));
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
  assert.match(client, /selectFamilySiblings\(family, ninja\.value, 16\)/);
  assert.match(client, /familyTotal: ninja\.familyTotal/);
  assert.match(client, /exaltedIcon/);
  assert.match(client, /game === 'poe2' \? \['exalted', 'divine', 'chaos'\]/);
  assert.match(client, /listings: \[\],\s*\n\s*currency: \{/);
  assert.match(client, /offerCount: summary\.count/);
  assert.match(client, /sparse: summary\.sparse/);
  assert.doesNotMatch(client, /cardMarket/);
  assert.doesNotMatch(client, /liveListings/);
  assert.doesNotMatch(client, /offers: shown/);

  // The rendered bulk card shows the average value + trend and no listing rows.
  assert.match(price, /currency-spark/);
  assert.match(price, /currencyValueFor/);
  assert.match(price, /formatCurrencyValue/);
  assert.match(price, /currencyVolumeFor/);
  assert.match(price, /nearest \$\{shownCount\} of \$\{familyTotal\}/);
  assert.match(price, /exalted/);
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

  // PoE2 family cards: one poe.ninja overview gives the value, trend and the
  // whole family; small Forgemark family lists all 16 siblings and large
  // SoulCores lists the 16 nearest out of 52. Values under 1 divine are exalted.
  const copper = JSON.parse(read('test/fixtures/price-result-sanguar-resin.json'));
  const leather = JSON.parse(read('test/fixtures/price-result-sanguar-thread.json'));
  const soulCore = JSON.parse(read('test/fixtures/price-result-soul-core-of-tacati.json'));
  assert.equal(copper.currency.source, 'poe.ninja');
  assert.equal(copper.currency.primary, 'divine');
  assert.equal(copper.currency.category, 'Forgemarks');
  assert.equal(copper.currency.familyTotal, 17);
  assert.equal(copper.currency.siblings.length, 16);
  assert.equal(copper.currency.exalted, 2.8042);
  assert.equal(copper.currency.divine, 0.0142);
  assert.equal(copper.listings.length, 0);
  assert.equal(copper.currency.offers, undefined);
  assert.ok(copper.currency.siblings.some((entry) => entry.name === 'Sanguar Thread'));
  assert.equal(leather.currency.category, 'Forgemarks');
  assert.equal(leather.currency.familyTotal, 17);
  assert.equal(leather.currency.siblings.length, 16);
  assert.equal(leather.currency.exalted, 0.6024);
  assert.equal(soulCore.currency.source, 'poe.ninja');
  assert.equal(soulCore.currency.category, 'SoulCores');
  assert.equal(soulCore.currency.familyTotal, 52);
  assert.equal(soulCore.currency.siblings.length, 16);
  assert.ok(soulCore.currency.siblings.some((entry) => entry.name === 'Soul Core of Puhuarte'));
  assert.equal(soulCore.listings.length, 0);
});
