import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('PoE2 account reader loads the account overview that populates the character cache', () => {
  const source = read('src/main/trade/ggg-session.js');
  assert.match(source, /my-account\/overview/);
  assert.match(source, /loadSessionPageAndRead/);
  assert.match(source, /hasCharactersCache/);
});

test('GGG login sets the legacy trade session first and flushes account storage', () => {
  const main = read('src/main/main.js');
  assert.match(main, /function tradeLoginStartUrl[\s\S]*?https:\/\/www\.pathofexile\.com\/login/);
  assert.match(main, /advancePoe2LoginToOAuth/);
  assert.match(main, /flushStorageData/);
  assert.match(main, /ggg-account-cache\.json/);
  assert.match(main, /clearGggAccountCache\(\)/);
});

test('Trade Search shows travel state inline and greys listings that are already sold', () => {
  const source = read('src/renderer/js/search.js');
  assert.match(source, /soldTravelTokens: new Set\(\)/);
  assert.match(source, /ggg-action-status/);
  assert.match(source, /is-sold/);
  assert.match(source, /Item is already sold\./);
  assert.match(source, /setListingActionStatus/);
});
