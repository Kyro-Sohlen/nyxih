import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('listing price is a clickable price-sort button and starts cheapest-first', () => {
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  assert.match(
    source,
    /<button class="ggg-price is-sortable\$\{priceSortActive \? ' is-sorted' : ''\}" type="button" data-sort-key="price"/,
    'the price shown on each listing is a button that sorts by price'
  );
  assert.match(source, /state\.sortDir = key === 'price' \? 1 : -1;/, 'first price click sorts cheapest first');
  assert.match(source, /data-sort-key="price"[\s\S]{0,300}ggg-price-arrow/, 'sorted price shows its direction arrow');
  assert.match(css, /\.ggg-price\.is-sortable \{ cursor: pointer; \}/);
  assert.match(css, /\.ggg-price\.is-sortable:hover \{/);
});
