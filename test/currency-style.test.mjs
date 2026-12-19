import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('currency numbers use the in-game currency colour everywhere and match their coin size in Price Check', () => {
  const tokens = read('src/renderer/styles/tokens.css');
  const views = read('src/renderer/styles/views.css');
  const ggg = read('src/renderer/styles/search-ggg.css');
  const search = read('src/renderer/styles/search.css');
  const services = read('src/renderer/styles/services.css');
  const live = read('src/renderer/styles/live-popup.css');
  const market = read('src/renderer/styles/market.css');
  const priceJs = read('src/renderer/js/views/price.js');

  assert.match(tokens, /--poe-rarity-currency: #a99c80;/);
  assert.match(tokens, /--currency-text: #a99c80;/);
  assert.match(views, /\.price-amount \{[\s\S]*?color: var\(--currency-text/);
  assert.match(views, /\.price em \{[\s\S]*?color: var\(--currency-text/);
  assert.match(views, /\.rarity-currency \{ color: var\(--currency-text/);
  assert.match(views, /:not\(\.price-amount\):not\(\.sibling-price\) \{/);
  assert.match(views, /\.popup-shell \.listing-head \.price-amount \{\s*font-size: 17px !important;/);
  assert.match(views, /\.popup-shell \.listing-head \.price-amount \{[^}]*font-family: var\(--font-display\);[^}]*font-weight: 600;/);
  const compactPriceHtml = priceJs.slice(priceJs.indexOf('function priceHtml'), priceJs.indexOf('function deltaClass'));
  assert.match(compactPriceHtml, /gggCurrencyShort\(price\.currency\)/);
  assert.doesNotMatch(compactPriceHtml, /price\.icon|class="coin"/);
  assert.match(views, /\.popup-shell \.currency-side \.item-price strong \{\s*font-size: 21px;/);
  assert.match(ggg, /\.ggg-price strong \{[^}]*font-size: 20px;/);
  assert.match(ggg, /\.ggg-price strong \{[^}]*color: var\(--poe-rarity-currency\)/);
  assert.match(ggg, /\.ggg-price \.coin \{ width: 14px; height: 14px; \}\s*\n\s*\.ggg-price strong \{ font-size: 14px; \}/);
  assert.match(ggg, /\.ggg-currency \{\s*min-width: 0;\s*color: var\(--poe-rarity-currency\)/);
  assert.match(ggg, /\.ggg-buyout \{[\s\S]*?color: var\(--poe-rarity-currency\)/);
  assert.match(ggg, /\.ggg-fee \{ margin-top: 2px; color: var\(--poe-rarity-currency\)/);
  assert.match(search, /\.result-price \{[\s\S]*?color: var\(--currency-text/);
  assert.match(search, /\.result-currency \{ color: var\(--currency-text/);
  assert.match(search, /\.preview-trade \.result-price strong \{[^}]*color: var\(--currency-text/);
  assert.match(services, /\.svc-price-amount \{[^}]*color: var\(--currency-text/);
  assert.match(services, /\.svc-price-note \{ color: var\(--currency-text/);
  assert.match(live, /\.lp-price \{[\s\S]*?color: var\(--currency-text/);
  assert.match(market, /\.market-pair-copy strong \{[^}]*color: var\(--currency-text/);
  assert.match(market, /\.market-fav-rate \{[^}]*color: var\(--currency-text/);
});
