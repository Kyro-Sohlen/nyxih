import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const activity = require('../src/renderer/js/search-activity.js');
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

const html = read('src/renderer/search.html');
const js = read('src/renderer/js/search.js');
const css = read('src/renderer/styles/search.css');

test('search activity labels and elapsed time formats are consistent', () => {
  assert.equal(activity.elapsedLabel(0), '0.0s');
  assert.equal(activity.elapsedLabel(3200), '3.2s');
  assert.equal(activity.elapsedLabel(9000), '9.0s');
  assert.equal(activity.elapsedLabel(12000), '12s');
  assert.equal(activity.elapsedLabel(65000), '1m 05s');
  assert.equal(activity.elapsedLabel(120000), '2m 00s');
  assert.equal(activity.label('search').text, 'Searching the trade site…');
  assert.equal(activity.label('search').button, 'Searching…');
  assert.equal(activity.label('sort').button, 'Sorting…');
  assert.equal(activity.label('import').button, 'Opening…');
  assert.equal(activity.label('init').button, 'Loading…');
  assert.equal(activity.label('more').text, 'Loading more listings…');
  assert.equal(activity.busyKey(['more']), '');
  assert.equal(activity.busyKey(['more', 'sort']), 'sort');
  assert.equal(activity.busyKey(['init', 'search']), 'search');
});

test('Trade Search renders a visible activity strip, loading card and busy Search button', () => {
  assert.match(html, /id="search-activity" role="status" aria-live="polite" hidden/);
  assert.match(html, /id="search-activity-text"/);
  assert.match(html, /id="search-activity-elapsed"/);
  assert.match(html, /id="search-activity-close"/);
  // Search lives in the top-right trade toolbar above the Listings heading;
  // the activity strip sits in the listings column between the heading and the
  // results/loading area.
  const resultsHeadAt = html.indexOf('class="results-head"');
  const activityAt = html.indexOf('id="search-activity"');
  const toolbarAt = html.indexOf('class="trade-toolbar"');
  assert.ok(resultsHeadAt > 0 && activityAt > resultsHeadAt, 'activity strip follows the Listings heading');
  assert.ok(activityAt < html.indexOf('id="results"'), 'activity strip precedes the results/loading area');
  assert.ok(toolbarAt > 0 && toolbarAt < resultsHeadAt, 'the trade toolbar sits above the Listings heading');
  assert.ok(html.indexOf('id="run-search"') > toolbarAt && html.indexOf('id="run-search"') < resultsHeadAt, 'Search sits above the Listings heading');
  assert.ok(html.indexOf('js/search-activity.js') > 0);
  assert.ok(html.indexOf('js/search-activity.js') < html.indexOf('js/search.js'));

  assert.match(js, /startSearchActivity\('search', activityLabel\('search'\)\.text\)/);
  assert.match(js, /startSearchActivity\('import', activityLabel\('import'\)\.text\)/);
  assert.match(js, /startSearchActivity\('sort', activityLabel\('sort'\)\.text\)/);
  assert.match(js, /startSearchActivity\('more', activityLabel\('more'\)\.text\)/);
  assert.match(js, /startSearchActivity\('init', activityLabel\('init'\)\.text\)/);
  assert.match(js, /renderSearchLoading\('search'\)/);
  assert.match(js, /renderSearchLoading\('import'\)/);
  assert.match(js, /renderSearchLoading\('sort'\)/);
  assert.match(js, /renderSearchLoading\('init'\)/);
  assert.match(js, /function renderSearchLoading/);
  assert.match(js, /Waiting for the official trade site/);
  assert.match(js, /function showSearchError/);
  assert.match(js, /function restoreResultsAfterFailure/);
  assert.match(js, /is-busy/);
  assert.match(js, /aria-busy/);
  assert.match(js, /updateLoadMoreButton/);
  assert.match(js, /searchActivityClose\?\.addEventListener\('click'/);
  assert.match(js, /function searchOperationActive\(\)/);
  assert.match(
    js,
    /for \(let waited = 0; waited < 300 && searchOperationActive\(\); waited \+= 1\)/
  );
  assert.match(
    js,
    /if \(searchOperationActive\(\)\) return;[\s\S]{0,220}?startSearchActivity\('search'/
  );
  // The old tiny sidebar note is no longer the only searching feedback.
  assert.doesNotMatch(js, /note\('Searching…'\)/);
  assert.doesNotMatch(js, /note\('Sorting on the trade server…'\)/);
  assert.doesNotMatch(js, /note\('Loading more listings…'\)/);

  // Every waiting path restores or rerenders results after failure, rather
  // than leaving the loading card or old results silently stuck.
  assert.match(js, /stopSearchActivity\('sort'\);\s*restoreResultsAfterFailure\(\);\s*showSearchError/);
  assert.match(js, /stopSearchActivity\('search'\);\s*restoreResultsAfterFailure\(\);\s*showSearchError/);
  assert.match(js, /stopSearchActivity\('import'\);\s*restoreResultsAfterFailure\(\);\s*showSearchError/);
  // Load more keeps its existing results and only marks its own button busy.
  assert.match(js, /if \(activeSearchKey\(\)\) return false;/);
  assert.match(js, /state\.loadingMore = true;\s*startSearchActivity\('more'/);
  assert.match(js, /function updateLoadMoreButton/);

  assert.match(css, /@keyframes search-spin/);
  assert.match(css, /\.search-activity\s*\{/);
  assert.match(css, /\.search-activity\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(css, /\.search-activity\.is-error/);
  assert.match(css, /\.search-loading\s*\{/);
  assert.match(css, /\.search-loading-elapsed/);
  assert.match(css, /\.btn\.is-busy::before/);
  assert.match(css, /#run-search\.is-busy/);
});
