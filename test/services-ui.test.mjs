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
  assert.match(html, /img-src[^;]*nyxih-icon:/);
  assert.match(html, /img-src[^;]*https:/);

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
  // Request wording: no product name in the player whisper; primary button is
  // "Send request" (not a queued whisper placeholder).
  assert.match(js, /return `\/w \$\{seller\.character\} requests: \$\{listingSummary\(listing\)\}`/);
  assert.match(js, /Send request/);
  assert.match(js, /data-action="send-request"/);
  assert.doesNotMatch(js, /Queue whisper/);
  assert.doesNotMatch(js, /Nyxih request #/);
  assert.doesNotMatch(js, /queue-request/);

  // Posting rules: title required, boss/trial dropdowns, editable spots.
  assert.match(js, /required · max 80/);
  assert.match(js, /Which boss\?/);
  assert.match(js, /Which trial & points\?/);
  assert.match(js, /Trial of the Chaos|Trial of Chaos/);
  assert.match(js, /CUSTOM_TARGET/);
  assert.match(js, /Open spots/);
  assert.match(js, /Edit open spots/);
  assert.match(js, /data-action="edit-spots"/);
  assert.match(js, /data-action="save-spots"/);

  // Bulk item + price icons and icon picker.
  assert.match(js, /function renderBulkItemPicker/);
  assert.match(js, /svc-bulk-item/);
  assert.match(js, /svc-item-icon/);
  assert.match(js, /svc-coin/);
  assert.match(js, /function bulkItemFor/);
  assert.match(js, /function currencyIcon/);
  assert.match(js, /svc-currency-preview/);

  // Client.txt auto presence + party-driven spots (with preview controls).
  assert.match(js, /function applyAutoPresence/);
  assert.match(js, /function handlePartySignal/);
  assert.match(js, /function handleLogEvent/);
  assert.match(js, /function incomingPartyMarkup/);
  assert.match(js, /data-action="demo-afk"/);
  assert.match(js, /data-action="demo-return"/);
  assert.match(js, /data-action="demo-party-join"/);
  assert.match(js, /data-action="demo-party-leave"/);
  assert.match(js, /onServicesLog/);
  assert.match(js, /servicesMeta/);

  // Typing in the form must update only the preview card, never re-render the
  // input (the 100 -> 001 caret regression).
  const inputFn = js.slice(js.indexOf('function handleInput'), js.indexOf('function handleChange'));
  const postBranch = inputFn.slice(inputFn.indexOf('target.dataset.postField'), inputFn.indexOf('target.dataset.reviewField'));
  assert.match(postBranch, /updatePostPreview\(\)/);
  assert.doesNotMatch(postBranch, /render\s*\(/);

  // Preview only: no network or game input from this window.
  assert.doesNotMatch(js, /\bfetch\s*\(/);
  assert.doesNotMatch(js, /sendChatCommand|sendCtrlV|executeJavaScript/);
});

test('Services typography keeps small labels readable (no sub-10px text)', () => {
  const css = read('src/renderer/styles/services.css');
  const sizes = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)].map((match) => Number(match[1]));
  assert.ok(sizes.length > 40, 'Services styles should declare readable sizes');
  for (const size of sizes) assert.ok(size >= 10, `font-size ${size}px is too small`);
  const viewCss = read('src/renderer/styles/views.css');
  const menuCss = viewCss.slice(viewCss.indexOf('.services-menu-view'), viewCss.indexOf('/* ---------------- Regex builder'));
  const menuSizes = [...menuCss.matchAll(/font-size:\s*([0-9.]+)px/g)].map((match) => Number(match[1]));
  assert.ok(menuSizes.length >= 8);
  for (const size of menuSizes) assert.ok(size >= 10, `menu font-size ${size}px is too small`);
});

test('Services window, IPC, tray and overlay wiring are present', () => {
  const main = read('src/main/main.js');
  assert.match(main, /createServicesLogBridge/);
  assert.match(main, /async function buildServicesMeta/);
  assert.match(main, /servicesMeta: \(\) => buildServicesMeta\(\)/);
  assert.match(main, /nyxih:services:log-event/);
  assert.match(main, /BOSS_GROUPS/);
  assert.match(main, /TRIAL_GROUPS/);
  assert.match(main, /loadCurrencyIcons/);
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
  assert.match(ipc, /nyxih:services:meta/);
  assert.match(ipc, /nyxih:services:copy/);

  const preload = read('src/preload/preload.js');
  assert.match(preload, /openServices: \(payload\)/);
  assert.match(preload, /closeServices/);
  assert.match(preload, /onServicesOpen/);
  assert.match(preload, /servicesMeta: \(\)/);
  assert.match(preload, /onServicesLog/);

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
