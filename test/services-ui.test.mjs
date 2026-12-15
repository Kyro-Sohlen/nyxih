import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const { render: renderServicesMenu } = await import('../src/renderer/js/views/services.js');

test('Companion Services menu offers the board, post form, requests and incoming preview', () => {
  const html = renderServicesMenu();
  assert.match(html, /id="services-open-board"/);
  assert.match(html, /data-open-tab="post"/);
  assert.match(html, /data-open-tab="requests"/);
  assert.match(html, /data-open-incoming="1"/);
  assert.match(html, /data-open-category="crafting"/);
  assert.match(html, /Boss carry/);
  assert.match(html, /Leveling carries are group play only/);
  assert.match(html, /Preview/);
});

test('Services window is a self-contained preview for the intended service flows', () => {
  const html = read('src/renderer/services.html');
  assert.match(html, /id="services-root"/);
  assert.match(html, /services-window\.js/);
  assert.match(html, /Content-Security-Policy/);

  const js = read('src/renderer/js/services-window.js');
  assert.match(js, /Preview mode/);
  assert.match(js, /const CATEGORY_TREE = \{/);
  assert.match(js, /function defaultIncoming\(\)/);
  assert.match(js, /function defaultOutgoing\(\)/);
  assert.match(js, /The Arbiter/);
  assert.match(js, /One action per click/);
  assert.match(js, /Accept queues one reply whisper; Invite is a separate/);
  assert.match(js, /Review request/);
  assert.match(js, /Mark done/);
  assert.match(js, /Report listing/);
  assert.match(js, /How Services works/);
  // Preview only: no network or game input from this window.
  assert.doesNotMatch(js, /\bfetch\s*\(/);
  assert.doesNotMatch(js, /sendChatCommand|sendCtrlV|executeJavaScript/);
});

test('Services window, IPC, tray and overlay wiring are present', () => {
  const main = read('src/main/main.js');
  assert.match(main, /async function openServicesWindow/);
  assert.match(main, /sendWhenReady\(servicesWindow, 'nyxih:services:open'/);
  assert.match(main, /closeServicesWindow/);
  assert.match(main, /onServices: \(\) =>/);
  assert.match(main, /openServices: \(payload\) => openServicesWindow/);

  const windowSrc = read('src/main/window.js');
  assert.match(windowSrc, /function createServicesWindow/);
  assert.match(windowSrc, /services\.html/);

  const ipc = read('src/main/ipc.js');
  assert.match(ipc, /nyxih:services:open/);
  assert.match(ipc, /nyxih:services:close/);
  assert.match(ipc, /nyxih:services:copy/);

  const preload = read('src/preload/preload.js');
  assert.match(preload, /openServices: \(payload\)/);
  assert.match(preload, /closeServices/);
  assert.match(preload, /onServicesOpen/);

  const tray = read('src/main/tray.js');
  assert.match(tray, /label: 'Services'/);

  const settings = read('src/main/settings.js');
  assert.match(settings, /servicesWindow: \{/);

  const index = read('src/renderer/index.html');
  assert.match(index, /data-view="services"/);
  assert.match(index, /view-services/);
  assert.match(index, /id="i-services"/);

  const app = read('src/renderer/js/app.js');
  assert.match(app, /servicesView/);
  assert.match(app, /services: 'Services'/);
  assert.match(app, /services: document\.getElementById\('view-services'\)/);

  const overlay = read('scripts/build-overlay-bundles.mjs');
  assert.match(overlay, /\['services', 'services\.html'\]/);
  const host = read('src/renderer/js/overlay-host.js');
  assert.match(host, /\.services-top/);
});
