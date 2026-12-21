import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('War Atlas is wired as a live 5-minute window with no background alerts', () => {
  const html = read('src/renderer/war-atlas.html');
  const script = read('src/renderer/js/war-atlas.js');
  const css = read('src/renderer/styles/war-atlas.css');
  const main = read('src/main/main.js');
  const preload = read('src/preload/preload.js');
  const ipc = read('src/main/ipc.js');
  const index = read('src/renderer/index.html');
  const app = read('src/renderer/js/app.js');
  const overlay = read('src/renderer/js/overlay-host.js');
  const build = read('scripts/build-overlay-bundles.mjs');

  assert.match(html, /id="wa-map"/);
  assert.match(html, /id="wa-ranking-view"/);
  assert.match(html, /data-ranking-tab="owners"/);
  assert.match(html, /data-ranking-tab="castles"/);
  assert.match(html, /type="module" src="\.\/js\/war-atlas\.js"/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /<select[^>]*id="wa-variant-select"/);
  assert.doesNotMatch(html, /wa-variant-switch/);
  assert.doesNotMatch(html, /Warn me|background alert|notification/i);
  assert.match(html, /id="wa-live"/);
  assert.match(html, /id="wa-account-auto"/);
  assert.match(html, /7-day history/);
  assert.doesNotMatch(html, /wa-timeline-older/);

  assert.match(script, /onWarAtlasOpen\?\.\(\(\) =>/);
  assert.match(script, /void loadView\(\);/);
  assert.match(script, /LIVE_REFRESH_MS = 5 \* 60 \* 1000/);
  assert.match(script, /setInterval\s*\(/);
  assert.match(script, /document\.visibilityState/);
  assert.match(script, /HISTORY_WINDOW_SECONDS = 7 \* 24 \* 60 \* 60/);
  assert.match(script, /hourlyReadings/);
  assert.match(script, /detectLinkedAccount/);
  assert.match(script, /onServicesStatus/);
  assert.match(script, /onAuthChanged/);
  assert.match(css, /@keyframes wa-edge-flow/);
  assert.match(css, /\.wa-node\.is-attacked/);
  assert.match(css, /\.wa-live\.is-live/);
  assert.match(script, /warAtlasView/);
  assert.match(script, /warAtlasSnapshot/);
  assert.match(script, /data-view-tab/);
  assert.match(script, /renderVariantSelect/);
  assert.match(script, /wa-variant-select/);
  assert.match(script, /WAR_VARIANTS\.map/);
  assert.doesNotMatch(script, /renderVariantButtons/);

  assert.match(main, /createWarAtlasWindow/);
  assert.match(main, /openWarAtlasWindow/);
  assert.match(main, /warAtlasView: \(payload = \{\}\)/);
  assert.match(preload, /openWarAtlas/);
  assert.match(preload, /warAtlasView/);
  assert.match(preload, /onWarAtlasOpen/);
  assert.match(ipc, /nyxih:war-atlas:view/);
  assert.match(index, /id="rail-war-atlas"/);
  assert.ok(
    index.indexOf('data-view="market"') < index.indexOf('id="rail-war-atlas"') &&
      index.indexOf('id="rail-war-atlas"') < index.indexOf('data-view="services"'),
    'War Atlas rail button sits between Market and Services'
  );
  assert.match(app, /openWarAtlas/);
  assert.match(overlay, /\.wa-top/);
  assert.match(build, /\['war-atlas', 'war-atlas\.html'\]/);
});

test('War Atlas renders the map and ranking tables from the core model', () => {
  const script = read('src/renderer/js/war-atlas.js');
  const css = read('src/renderer/styles/war-atlas.css');
  const main = read('src/main/main.js');
  for (const token of [
    'rankingOwnersHtml',
    'rankingFactionsHtml',
    'rankingCastlesHtml',
    'rankingActivityHtml',
    'Latest captures',
    'Change feed'
  ]) {
    assert.match(script, new RegExp(token));
  }
  assert.match(script, /button.*data-castle-pick|data-castle-pick/);
  assert.match(script, /loadMoreEvents/);
  assert.match(script, /ownerRanking/);
  assert.match(script, /deriveWarAtlas/);
  assert.match(script, /wa-node-progress-track/);
  assert.match(script, /wa-node-progress/);
  assert.match(script, /wa-node-index/);
  assert.match(script, /previewReadingByIndex\(Number\(event\.target\.value\)\)/);
  assert.match(script, /cachedSnapshot/);
  assert.match(script, /prefetchHistorySnapshots/);
  assert.match(script, /is-attack/);
  assert.doesNotMatch(script, /wa-timeline-older/);
  assert.match(main, /servicesWindow, warAtlasWindow/);
  assert.match(css, /\.wa-map\s*\{[\s\S]*?width:\s*100%/);
  assert.match(css, /\.wa-node-index\s*\{/);
  assert.match(css, /\.wa-node-progress-track\s*\{/);
  assert.match(css, /\.wa-node-progress\s*\{/);
  assert.match(css, /\.wa-ranking-tab/);
});
