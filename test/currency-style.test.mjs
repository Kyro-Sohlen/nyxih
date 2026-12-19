import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('currency numbers use the in-game currency colour everywhere; compact Price Check prices use one Fontin size', () => {
  const tokens = read('src/renderer/styles/tokens.css');
  const views = read('src/renderer/styles/views.css');
  const ggg = read('src/renderer/styles/search-ggg.css');
  const search = read('src/renderer/styles/search.css');
  const windows = read('src/renderer/styles/windows.css');
  const services = read('src/renderer/styles/services.css');
  const live = read('src/renderer/styles/live-popup.css');
  const market = read('src/renderer/styles/market.css');
  const priceJs = read('src/renderer/js/views/price.js');

  assert.match(tokens, /--poe-rarity-currency: #a99c80;/);
  assert.match(tokens, /--currency-text: #a99c80;/);
  assert.match(tokens, /--font:\s*"Segoe UI Variable Text"/);
  assert.match(tokens, /--font-currency:\s*"Fontin SmallCaps"/);
  assert.match(views, /\.price-amount \{[\s\S]*?color: var\(--currency-text/);
  assert.match(views, /\.price em \{[\s\S]*?color: var\(--currency-text/);
  assert.match(views, /\.rarity-currency \{ color: var\(--currency-text/);
  assert.match(views, /:not\(\.price-amount\):not\(\.sibling-price\):not\(\.eyebrow\):not\(\.listing-state\):not\(em\):not\(\.item-title\) \{/);
  assert.match(views, /\.price em \{[\s\S]*?font-family:\s*var\(--font-currency\)/);
  assert.match(views, /\.popup-shell \.listing-head \.price \{[^}]*font-family:\s*"Fontin"/);
  assert.match(views, /\.popup-shell \.listing-head \.price \{[^}]*align-items:\s*baseline;/);
  assert.match(views, /\.popup-shell \.listing-head \.price-amount \{\s*font-family:\s*"Fontin"/);
  const amountRules = views.split('.popup-shell .listing-head .price-amount');
  assert.match(amountRules[amountRules.length - 1] || '', /^\s*\{\s*font-size:\s*14px !important;/);
  assert.match(
    views,
    /\.popup-shell \.listing-head \.price-amount,\s*\n\s*\.popup-shell \.listing-head \.price em \{\s*font-size:\s*13px !important;\s*font-weight:\s*400;/
  );
  assert.match(views, /\.popup-shell \.listing-head \.price em \{\s*font-family:\s*var\(--font-currency\)/);
  const compactPriceHtml = priceJs.slice(priceJs.indexOf('function priceHtml'), priceJs.indexOf('function deltaClass'));
  assert.match(compactPriceHtml, /gggCurrencyLabel\(price\.currency\)/);
  assert.match(priceJs, /transmute:\s*'Orb of Transmutation'/);
  assert.match(priceJs, /aug:\s*'Orb of Augmentation'/);
  assert.doesNotMatch(priceJs, /function gggCurrencyShort\s*\(/);
  assert.doesNotMatch(compactPriceHtml, /price\.icon|class="coin"/);
  assert.match(views, /\.popup-shell \.currency-side \.item-price strong \{\s*font-size: 21px;/);
  assert.match(ggg, /\.ggg-price strong \{[^}]*font-size: 20px;/);
  assert.match(ggg, /\.ggg-price strong \{[^}]*color: var\(--poe-rarity-currency\)/);
  assert.match(ggg, /\.ggg-price \.coin \{ width: 14px; height: 14px; \}\s*\n\s*\.ggg-price strong \{ font-size: 14px; \}/);
  assert.match(ggg, /\.ggg-currency \{\s*min-width: 0;\s*color: var\(--poe-rarity-currency\)/);
  assert.match(ggg, /\.ggg-currency \{[\s\S]*?font-family:\s*var\(--ggg-sc-font\)/);
  assert.match(services, /\.svc-price-note \{[^}]*font-family:\s*var\(--font-currency\)/);
  assert.match(windows, /\.popup-head \.eyebrow \{[^}]*color:\s*var\(--title\);[^}]*font-size:\s*17px !important;/);
  assert.match(views, /\.popup-shell \.item-title \{\s*font-size:\s*17px !important;/);
  assert.match(views, /\.popup-shell \.listing-head > \.price \{\s*flex-basis:\s*152px;/);
  const listingHtml = priceJs.slice(priceJs.indexOf('function listingHtml'), priceJs.indexOf('function listingRowsHtml'));
  assert.match(listingHtml, /listing-state is-corrupted[^>]*>C<\/span>/);
  assert.ok(listingHtml.indexOf('listing-state is-corrupted') < listingHtml.indexOf('listing-ilvl'));
  assert.match(views, /\.listing-state\.is-corrupted \{\s*color:\s*var\(--poe-mod-corrupt/);
  assert.match(views, /\.popup-shell \.listing-ilvl \{\s*flex-basis:\s*56px;/);
  assert.match(views, /\.popup-shell \.listing-age \{\s*flex-basis:\s*84px;/);
  assert.match(views, /\.popup-shell \.listings-card \.card-head \.eyebrow \{\s*font-size:\s*12px;/);
  assert.match(views, /\.popup-shell \.listing-state \{\s*font-size:\s*12px;/);
  assert.match(
    views,
    /\/\* Final readability pass for price stats \*\/\s*\.stat-tier-badge \{\s*font-family:\s*var\(--font\);\s*font-size:\s*13px;\s*line-height:\s*1\.4;\s*font-weight:\s*400;/
  );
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

test('small UI labels are at least 13px except compact listing metadata', () => {
  const dir = new URL('../src/renderer/styles/', import.meta.url);
  const htmlDir = new URL('../src/renderer/', import.meta.url);
  const minimum = /font(?:-size)?:\s*(?:[^;]*\b)?(?:9|9\.5|10|10\.5|11|11\.5|12|12\.5)(?:px|rem)\b/;
  const allowed = [
    /\.popup-shell \.listings-card \.card-head \.eyebrow \{[^}]*\}/g,
    /\.popup-shell \.listing-state \{[^}]*\}/g
  ];
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.css'))) {
    let css = fs.readFileSync(new URL(file, dir), 'utf8');
    for (const rule of allowed) css = css.replace(rule, '');
    assert.doesNotMatch(css, minimum, `${file} keeps small labels at 13px or above`);
  }
  for (const file of fs.readdirSync(htmlDir).filter((name) => name.endsWith('.html'))) {
    const html = fs.readFileSync(new URL(file, htmlDir), 'utf8');
    assert.doesNotMatch(html, minimum, `${file} keeps inline labels at 13px or above`);
  }
});

test('every window that loads the global tokens allows the embedded Fontin data fonts', () => {
  const dir = new URL('../src/renderer/', import.meta.url);
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.html'))) {
    const html = fs.readFileSync(new URL(file, dir), 'utf8');
    if (!html.includes('styles/tokens.css')) continue;
    assert.match(html, /font-src 'self' data:/, `${file} must allow the embedded fonts`);
  }
});
