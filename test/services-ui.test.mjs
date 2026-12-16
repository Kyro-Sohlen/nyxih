import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const { render: renderServicesMenu } = await import('../src/renderer/js/views/services.js');
const require = createRequire(import.meta.url);
const bulkBeasts = require('../src/main/services/bulk-beasts.js');

/**
 * Load the plain renderer script in a VM with inert DOM stubs so bulk-picker
 * helpers can be exercised directly. `readyState: 'loading'` keeps init() from
 * running, so no real listener or IPC wiring is touched.
 */
function loadServicesWindow() {
  const source = read('src/renderer/js/services-window.js');
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    window: { nyxih: {} },
    document: {
      readyState: 'loading',
      activeElement: null,
      addEventListener() {},
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `${source}\n;globalThis.__servicesWindow = { state, window, BULK_TYPES, defaultPostDraft, defaultIncoming, bulkItemIsBeast, bulkTypeOptions, beastBulkCount, bulkDisplayItems, bulkPickerMatches, bulkCountLabel, bulkGridMarkup, renderBulkItemPicker, renderPost, renderIncomingDeclined, incomingDeclineText, declineIncoming, applyIncomingStateFromMain, applyIncomingActionFromMain, syncIncomingToMain, openIncomingModal, acceptIncoming, inviteIncoming, handleClick, handleChange };`,
    sandbox,
    { filename: 'services-window.js' }
  );
  return sandbox.__servicesWindow;
}

const BULK_CURRENCIES = [
  { id: 'chaos', name: 'Chaos Orb', icon: 'nyxih-icon://chaos' },
  { id: 'exalted', name: 'Exalted Orb', icon: 'nyxih-icon://exalted' }
];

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
  assert.equal((html.match(/<script\b/g) || []).length, 1, 'Beasts need no extra script tag in services.html');

  const js = read('src/renderer/js/services-window.js');
  assert.match(js, /Preview mode/);
  assert.match(js, /const CATEGORY_TREE = \{/);
  assert.match(js, /function defaultIncoming\(\)/);
  assert.match(js, /function defaultOutgoing\(\)/);
  assert.match(js, /The Arbiter/);
  assert.match(js, /One action per click/);
  assert.match(js, /Decline queues a decline whisper/);
  assert.match(js, /New request/);
  assert.match(js, /function incomingDeclineText/);
  assert.match(js, /was declined\./);
  assert.match(js, /window\.nyxih\?\.openIncomingRequest\?\./);
  assert.doesNotMatch(js, /function renderIncomingModal/);
  assert.doesNotMatch(js, /svc-modal-mini/);
  assert.doesNotMatch(js, /data-action="popup-/);

  // The popup is its own bottom-centre window, not a modal inside Services.
  const incomingHtml = read('src/renderer/incoming-request.html');
  const incomingJs = read('src/renderer/js/incoming-request.js');
  const incomingCss = read('src/renderer/styles/incoming-request.css');
  assert.match(incomingHtml, /id="incoming-root"/);
  assert.match(incomingHtml, /incoming-request\.js/);
  assert.match(incomingHtml, /incoming-request\.css/);
  assert.match(incomingJs, /New request/);
  assert.match(incomingJs, /@From \$\{buyer\}: Requested to join/);
  assert.match(incomingJs, /brand-rule incoming-rule/);
  assert.match(incomingJs, /src = '\.\/assets\/div\.png'/);
  assert.match(incomingJs, /incomingRequestAction/);
  assert.match(incomingJs, /data-action = 'invite'|dataset\.action = 'invite'/);
  assert.match(incomingJs, /dataset\.action = 'decline'/);
  assert.match(incomingCss, /\.incoming-popup/);
  assert.match(incomingCss, /border-radius: 13px/);
  assert.match(read('src/renderer/js/views/services.js'), /openIncomingRequest\?\.\(\{ reset: true \}\)/);
  assert.match(read('src/renderer/js/views/services.js'), /data-open-incoming="1"/);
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

  // PoE1 Bestiary bulk items: shared beast icon, beast-aware type, search and pick.
  assert.match(js, /beasts: 'Beasts'/);
  assert.match(js, /function bulkItemIsBeast/);
  assert.match(js, /kind === 'beast'/);
  assert.match(js, /item\.group/);
  assert.match(js, /function bulkTypeOptions/);
  assert.match(js, /data-item-kind/);
  assert.match(js, /generic beast icon/);
  assert.doesNotMatch(js, /bulk items with icons/);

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
  assert.match(main, /const \{ mergeBeastBulkItems \} = require\('\.\/services\/bulk-beasts'\)/);
  assert.match(main, /meta\.bulkItems\[game\] = mergeBeastBulkItems\(game, bulkItems\)/);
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

test('Beast bulk icon asset is a clean 64x64 transparent brass SVG for the dark Services UI', () => {
  const svg = read('src/renderer/assets/beast.svg');
  assert.match(svg, /<svg\b[^>]*width="64"[^>]*height="64"[^>]*viewBox="0 0 64 64"/);
  assert.match(svg, /linearGradient id="beast-brass"/);
  assert.match(svg, /fill="url\(#beast-brass\)"/);
  assert.doesNotMatch(svg, /<rect\b/i, 'no background plate — the icon stays transparent');
  assert.doesNotMatch(svg, /<image\b|<script\b|href="https?:|url\(['"]?https?:/i, 'self-contained vector art only');
  const stops = [...svg.matchAll(/stop-color="#([0-9a-f]{6})"/gi)].map((match) => match[1]);
  assert.ok(stops.length >= 2, 'gradient defines brass/tan stops');
  for (const hex of stops) {
    const [r, g, b] = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
    assert.ok(r >= g && g >= b, `stop #${hex} stays warm brass/tan`);
    assert.ok(r >= 120 && b >= 60, `stop #${hex} reads on the dark Services surface`);
  }
  assert.equal(fs.existsSync(new URL('../src/renderer/assets/beast.svg', import.meta.url)), true);
  assert.equal(bulkBeasts.BEAST_ICON, './assets/beast.svg', 'relative renderer path matches the asset');
  const html = read('src/renderer/services.html');
  assert.match(html, /img-src[^;]*'self'/, 'CSP already permits same-origin asset images');
});

test('Bulk picker ranks, searches and counts Bestiary beasts supplied through meta', () => {
  const svc = loadServicesWindow();
  const card = { id: 'a-chilling-wind', name: 'A Chilling Wind', icon: 'nyxih-icon://card' };
  const poe1 = bulkBeasts.mergeBeastBulkItems('poe1', [...BULK_CURRENCIES, card]);
  svc.state.meta = { bulkItems: { poe1, poe2: BULK_CURRENCIES } };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  const draft = () => svc.state.postDraft;

  // Display order: currency tier first, beasts in the second tier (alphabetical), cards last.
  const display = svc.bulkDisplayItems('poe1');
  const chaosAt = display.findIndex((item) => item.id === 'chaos');
  const firstBeastAt = display.findIndex((item) => svc.bulkItemIsBeast(item));
  const cardAt = display.findIndex((item) => item.id === 'a-chilling-wind');
  assert.ok(chaosAt >= 0 && firstBeastAt > chaosAt, 'beasts sit behind the top currency tier');
  assert.ok(cardAt > firstBeastAt, 'beasts are not buried behind all 600+ later items');
  const beastNames = Array.from(display.filter((item) => svc.bulkItemIsBeast(item)).map((item) => item.name));
  assert.equal(beastNames.length, 51);
  assert.deepEqual(beastNames, [...beastNames].sort((a, b) => a.localeCompare(b)), 'beasts stay alphabetical inside their rank');
  assert.equal(beastNames[0], 'Black Mórrigan');

  // Search: group match (`beast`), kind match (`beasts`), plus name and id.
  svc.state.bulkSearch = 'beast';
  const matches = svc.bulkPickerMatches(draft());
  assert.equal(matches.length, 51, 'typing beast shows all 51 Beasts');
  assert.ok(matches.every((item) => item.kind === 'beast' && item.group === 'Beasts'));
  svc.state.bulkSearch = 'Beasts';
  assert.equal(svc.bulkPickerMatches(draft()).length, 51);
  const farric = bulkBeasts.POE1_BEAST_BULK_ITEMS.filter((beast) => beast.name.toLowerCase().includes('farric')).length;
  svc.state.bulkSearch = 'farric';
  assert.equal(svc.bulkPickerMatches(draft()).length, farric);
  svc.state.bulkSearch = 'farrul-first-of-the-plains';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(draft()).map((item) => item.name)), ['Farrul, First of the Plains']);
  svc.state.bulkSearch = 'first of the deep';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(draft()).map((item) => item.name)), ['Craiceann, First of the Deep']);
  svc.state.bulkSearch = 'exalted';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(draft()).map((item) => item.name)), ['Exalted Orb']);
  svc.state.bulkSearch = '';
  assert.equal(svc.bulkPickerMatches(draft()).length, 54);
  svc.state.postDraft.bulkType = 'beasts';
  assert.equal(svc.bulkPickerMatches(draft()).length, 51, 'Bulk type Beasts shows the whole Bestiary list');
  svc.state.postDraft.bulkType = 'currency';

  // Count label: beasts included, no "with icons" wording.
  assert.equal(svc.bulkCountLabel(draft()), '54 of 54 shown · 54 bulk items · 51 beasts');
  svc.state.bulkSearch = 'beast';
  assert.equal(svc.bulkCountLabel(draft()), '51 of 51 shown · 54 bulk items · 51 beasts');
  assert.doesNotMatch(svc.bulkCountLabel(draft()), /with icons/);
  svc.state.bulkSearch = '';

  // Grid cards expose kind/group and use the relative beast asset; selected beast copy
  // explains the generic Bestiary icon rather than claiming trade-data art.
  svc.state.bulkSearch = 'beast';
  const grid = svc.bulkGridMarkup(draft());
  assert.match(grid, /data-item-kind="beast"/);
  assert.match(grid, /data-item-group="Beasts"/);
  assert.match(grid, /src="\.\/assets\/beast\.svg"/);
  svc.state.bulkSearch = '';
  svc.state.postDraft.unit = 'Farric Tiger Alpha';
  svc.state.postDraft.bulkItemId = 'farric-tiger-alpha';
  const beastPicker = svc.renderBulkItemPicker(draft());
  assert.match(beastPicker, /Bestiary beast/);
  assert.match(beastPicker, /generic beast icon/);
  assert.match(beastPicker, /src="\.\/assets\/beast\.svg"/);
  assert.doesNotMatch(beastPicker, /come from the trade item data/);
  svc.state.postDraft.unit = 'Exalted Orb';
  svc.state.postDraft.bulkItemId = 'exalted';
  const currencyPicker = svc.renderBulkItemPicker(draft());
  assert.match(currencyPicker, /come from the trade item data/);
  assert.doesNotMatch(currencyPicker, /Bestiary beast/);

  // Open picker: placeholder advertises Beast for PoE1, and PoE2 stays Rune-only.
  svc.state.postDraft.unit = '';
  svc.state.postDraft.bulkItemId = '';
  svc.state.bulkPickerOpen = true;
  const poe1Open = svc.renderBulkItemPicker(draft());
  assert.match(poe1Open, /placeholder="Search 54 bulk items — Exalted, Waystone, Beast…"/);
  assert.match(poe1Open, /try “beast”/);
  assert.match(poe1Open, /data-action="bulk-show-beasts"/);
  assert.match(poe1Open, /Show Beasts \(51\)/);
  svc.state.postDraft.game = 'poe2';
  const poe2Open = svc.renderBulkItemPicker(draft());
  assert.match(poe2Open, /placeholder="Search 2 bulk items — Exalted, Waystone, Rune…"/);
  assert.doesNotMatch(poe2Open, /Beast/);
  assert.equal(svc.beastBulkCount('poe2'), 0);
});

test('Show Beasts shortcut filters the open bulk picker to all Bestiary beasts', () => {
  const svc = loadServicesWindow();
  svc.state.meta = {
    bulkItems: {
      poe1: bulkBeasts.mergeBeastBulkItems('poe1', BULK_CURRENCIES),
      poe2: BULK_CURRENCIES
    }
  };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  svc.state.bulkPickerOpen = true;
  svc.state.bulkSearch = '';
  const target = { dataset: { action: 'bulk-show-beasts' } };
  svc.handleClick({
    target: { closest: (selector) => (selector === '[data-action]' ? target : null) }
  });
  assert.equal(svc.state.bulkSearch, 'beasts');
  assert.equal(svc.state.bulkPickerOpen, true);
  assert.equal(svc.bulkPickerMatches(svc.state.postDraft).length, 51);
  const picker = svc.renderBulkItemPicker(svc.state.postDraft);
  assert.match(picker, /value="beasts"/);
  assert.match(picker, /51 of 51 shown · 53 bulk items · 51 beasts/);
  assert.equal((picker.match(/class="svc-bulk-item/g) || []).length, 51);
});

test('Bulk search and beast helpers recognise kind and group markers from meta', () => {
  const svc = loadServicesWindow();
  svc.state.meta = {
    bulkItems: {
      poe1: [
        { id: 'kind-only', name: 'Kind Only', icon: bulkBeasts.BEAST_ICON, kind: 'beast' },
        { id: 'group-only', name: 'Group Only', icon: bulkBeasts.BEAST_ICON, group: 'Beasts' },
        { id: 'other', name: 'Other Thing', icon: 'nyxih-icon://other' }
      ],
      poe2: []
    }
  };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  assert.equal(svc.bulkItemIsBeast({ kind: 'beast' }), true);
  assert.equal(svc.bulkItemIsBeast({ group: 'Beasts' }), true);
  assert.equal(svc.bulkItemIsBeast({ kind: 'currency', group: 'Currency' }), false);
  assert.equal(svc.bulkItemIsBeast(null), false);
  assert.equal(svc.beastBulkCount('poe1'), 2);
  for (const query of ['beast', 'beasts']) {
    svc.state.bulkSearch = query;
    const ids = Array.from(svc.bulkPickerMatches(svc.state.postDraft).map((item) => item.id)).sort();
    assert.deepEqual(ids, ['group-only', 'kind-only'], `${query} matches kind and group markers`);
  }
  svc.state.bulkSearch = 'group';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(svc.state.postDraft).map((item) => item.id)), ['group-only']);
  svc.state.bulkSearch = 'kind-only';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(svc.state.postDraft).map((item) => item.id)), ['kind-only']);
  svc.state.bulkSearch = '';
  assert.equal(svc.bulkCountLabel(svc.state.postDraft), '3 of 3 shown · 3 bulk items · 2 beasts');
});

test('Beasts bulk type is offered only for PoE1 and resets on a game switch', () => {
  const svc = loadServicesWindow();
  svc.state.meta = { bulkItems: { poe1: [], poe2: [] } };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  assert.deepEqual(Object.keys(svc.BULK_TYPES), ['currency', 'fragments', 'maps', 'items', 'sets', 'beasts', 'other']);
  assert.equal(svc.BULK_TYPES.beasts, 'Beasts');
  assert.equal(svc.bulkTypeOptions('poe1').some(([key, label]) => key === 'beasts' && label === 'Beasts'), true);
  assert.equal(svc.bulkTypeOptions('poe2').some(([key]) => key === 'beasts'), false);
  const poe1Html = svc.renderPost();
  assert.match(poe1Html, /<option value="beasts"[^>]*>Beasts<\/option>/);
  svc.state.postDraft.game = 'poe2';
  const poe2Html = svc.renderPost();
  assert.doesNotMatch(poe2Html, /value="beasts"/);

  // Switching PoE1 -> PoE2 with Beasts selected snaps the bulk type back to Currency.
  svc.state.postDraft.game = 'poe1';
  svc.state.postDraft.bulkType = 'beasts';
  svc.state.postDraft.unit = 'Farric Tiger Alpha';
  svc.state.postDraft.bulkItemId = 'farric-tiger-alpha';
  svc.handleChange({ target: { id: '', dataset: { postField: 'game' }, value: 'poe2' } });
  assert.equal(svc.state.postDraft.game, 'poe2');
  assert.equal(svc.state.postDraft.bulkType, 'currency');
  assert.equal(svc.state.postDraft.unit, '');
  assert.equal(svc.state.postDraft.bulkItemId, '');
});

test('Picking a Bestiary beast auto-selects the Beasts bulk type', () => {
  const svc = loadServicesWindow();
  svc.state.meta = { bulkItems: { poe1: bulkBeasts.mergeBeastBulkItems('poe1', BULK_CURRENCIES), poe2: BULK_CURRENCIES } };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  svc.state.postDraft.bulkType = 'currency';
  svc.state.bulkPickerOpen = true;
  svc.state.bulkSearch = 'beast';
  const click = (dataset) => {
    const target = { dataset };
    svc.handleClick({ target: { closest: (selector) => (selector === '[data-action]' ? target : null) } });
  };

  // Meta item with group/kind markers (and matching button data attributes).
  click({ action: 'pick-bulk-item', itemId: 'farric-tiger-alpha', itemName: 'Farric Tiger Alpha', itemKind: 'beast', itemGroup: 'Beasts' });
  assert.equal(svc.state.postDraft.unit, 'Farric Tiger Alpha');
  assert.equal(svc.state.postDraft.bulkItemId, 'farric-tiger-alpha');
  assert.equal(svc.state.postDraft.bulkType, 'beasts');
  assert.equal(svc.state.bulkPickerOpen, false);
  assert.equal(svc.state.bulkSearch, '');

  // Button without kind/group data: still detected from the meta item (kind === 'beast').
  svc.state.postDraft.bulkType = 'currency';
  click({ action: 'pick-bulk-item', itemId: 'primal-crushclaw', itemName: 'Primal Crushclaw' });
  assert.equal(svc.state.postDraft.unit, 'Primal Crushclaw');
  assert.equal(svc.state.postDraft.bulkType, 'beasts');

  // Button data attributes alone are enough when the item is not in the current catalog.
  svc.state.postDraft.bulkType = 'currency';
  click({ action: 'pick-bulk-item', itemId: 'not-in-catalog', itemName: 'Mystery Beast', itemKind: 'beast', itemGroup: 'Beasts' });
  assert.equal(svc.state.postDraft.unit, 'Mystery Beast');
  assert.equal(svc.state.postDraft.bulkType, 'beasts');

  // Non-beast picks do not force a Beast bulk type.
  svc.state.postDraft.bulkType = 'currency';
  click({ action: 'pick-bulk-item', itemId: 'exalted', itemName: 'Exalted Orb' });
  assert.equal(svc.state.postDraft.unit, 'Exalted Orb');
  assert.equal(svc.state.postDraft.bulkType, 'currency');
});

test('Incoming request opens the standalone bottom-centre popup, never a Services modal', () => {
  const svc = loadServicesWindow();
  svc.state.incoming = svc.defaultIncoming();
  const calls = [];
  svc.window.nyxih = { openIncomingRequest: (payload) => calls.push(payload) };
  svc.openIncomingModal();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].reset, false);
  assert.equal(svc.state.modal, null);

  // Once accepted/invited, the desk owns the flow; no new-request popup.
  svc.state.incoming = { ...svc.state.incoming, status: 'invited' };
  calls.length = 0;
  svc.openIncomingModal();
  assert.equal(calls.length, 0);
  assert.equal(svc.state.tab, 'requests');
});

test('Decline queues a clear "your request was declined" whisper and syncs to the popup/main state', () => {
  const svc = loadServicesWindow();
  svc.state.incoming = svc.defaultIncoming();
  const syncs = [];
  svc.window.nyxih = { servicesIncomingSync: (state) => syncs.push(state) };
  svc.declineIncoming();
  assert.equal(svc.state.incoming.status, 'declined');
  assert.equal(
    svc.state.incoming.declineMessage,
    '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.'
  );
  assert.match(svc.state.toast, /Declined — message queued/);
  assert.equal(syncs.length, 1);
  assert.equal(syncs[0].status, 'declined');
  assert.equal(syncs[0].declineMessage, svc.state.incoming.declineMessage);
  const declined = svc.renderIncomingDeclined();
  assert.match(declined, /Request declined/);
  assert.match(declined, /Message queued for Astra/);
  assert.match(declined, /Your request for/);
  clearTimeout(svc.state.toastTimer);
});

test('Popup actions update the request desk: Invite accepts+invites; Decline shows the queued message', () => {
  const svc = loadServicesWindow();
  svc.state.incoming = svc.defaultIncoming();
  svc.applyIncomingActionFromMain({
    action: 'invite',
    message: '/invite Astra',
    state: { status: 'invited', sellerDone: false }
  });
  assert.equal(svc.state.incoming.status, 'invited');
  assert.match(svc.state.toast, /Invite queued: \/invite Astra/);
  clearTimeout(svc.state.toastTimer);

  const declined = loadServicesWindow();
  declined.state.incoming = declined.defaultIncoming();
  const message = '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.';
  declined.applyIncomingActionFromMain({
    action: 'decline',
    message,
    state: { status: 'declined', declineMessage: message, sellerDone: false }
  });
  assert.equal(declined.state.incoming.status, 'declined');
  assert.equal(declined.state.incoming.declineMessage, message);
  assert.match(declined.state.toast, /Declined — message queued/);
  assert.match(declined.renderIncomingDeclined(), /Message queued for Astra/);
  clearTimeout(declined.state.toastTimer);
});

test('Request-desk Accept/Invite keep the standalone popup state in sync', () => {
  const svc = loadServicesWindow();
  svc.state.incoming = svc.defaultIncoming();
  const syncs = [];
  svc.window.nyxih = { servicesIncomingSync: (state) => syncs.push(state) };
  svc.acceptIncoming();
  assert.equal(svc.state.incoming.status, 'accepted');
  assert.equal(syncs.at(-1).status, 'accepted');
  svc.inviteIncoming();
  assert.equal(svc.state.incoming.status, 'invited');
  assert.equal(syncs.at(-1).status, 'invited');
  clearTimeout(svc.state.toastTimer);
});
