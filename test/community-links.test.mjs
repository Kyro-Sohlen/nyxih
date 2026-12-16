import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

const DISCORD_URL = 'https://discord.gg/CnsBF6vJnN';
const KOFI_URL = 'https://ko-fi.com/nyxih';
const REPO_URL = 'https://github.com/Kyro-Sohlen/nyxih';
const LABEL_DISCORD = 'Join the Nyxih Discord';
const LABEL_TIP = 'Tip Nyxih on Ko-fi';

function communityButtons(source, selector) {
  const buttons = [];
  const re = /<button\b[^>]*>[\s\S]*?<\/button>/g;
  let match;
  while ((match = re.exec(source))) {
    if (selector.test(match[0])) buttons.push(match[0]);
  }
  return buttons;
}

test('community links: tray menu exposes Discord + Ko-fi through shell.openExternal (click-only)', () => {
  const tray = read('src/main/tray.js');
  assert.ok(tray.includes("const COMMUNITY_URL = 'https://discord.gg/CnsBF6vJnN'"));
  assert.ok(tray.includes("const SUPPORT_URL = 'https://ko-fi.com/nyxih'"));
  assert.ok(tray.includes('function openExternal(url)'));
  assert.ok(tray.includes('Promise.resolve(shell.openExternal(url)).catch(() => {})'));
  assert.ok(tray.includes("{ label: 'Join the Nyxih Discord', click: () => openExternal(COMMUNITY_URL) }"));
  assert.ok(tray.includes("{ label: 'Tip Nyxih on Ko-fi', click: () => openExternal(SUPPORT_URL) }"));
  // Menu order: Open, Services, separator, Discord, Ko-fi, separator, Exit.
  const servicesIndex = tray.indexOf("{ label: 'Services', click: onServices }");
  const discordIndex = tray.indexOf("{ label: 'Join the Nyxih Discord'");
  const kofiIndex = tray.indexOf("{ label: 'Tip Nyxih on Ko-fi'");
  const exitIndex = tray.indexOf("{ label: 'Exit Nyxih', click: onExit }");
  assert.ok(servicesIndex > 0 && discordIndex > servicesIndex, 'Discord must follow Services');
  assert.ok(kofiIndex > discordIndex, 'Ko-fi must follow Discord');
  assert.ok(exitIndex > kofiIndex, 'Exit must follow the community entries');
  // Click-only: each URL is passed only from its menu click callback (no eager openExternal).
  assert.equal((tray.match(/openExternal\(COMMUNITY_URL\)/g) || []).length, 1);
  assert.equal((tray.match(/openExternal\(SUPPORT_URL\)/g) || []).length, 1);
  assert.equal((tray.match(/function openExternal\(/g) || []).length, 1);
  const eager = tray
    .split('\n')
    .filter((line) => /openExternal\(/.test(line) && !/function openExternal\(|click: \(\) => openExternal\(|shell\.openExternal\(url\)/.test(line));
  assert.deepEqual(eager, []);
});

test('community links: Companion topbar has icon-only Discord then Tip buttons wired through one delegated app.js click handler', () => {
  const index = read('src/renderer/index.html');
  const app = read('src/renderer/js/app.js');
  const baseCss = read('src/renderer/styles/base.css');

  // Exact topbar markup: two icon-only buttons before Close, Discord first, Tip second.
  const discordButton = `<button class="btn btn-ghost topbar-icon-btn" id="btn-discord" type="button" data-open-url="${DISCORD_URL}" title="${LABEL_DISCORD}" aria-label="${LABEL_DISCORD}"><svg class="icon" aria-hidden="true"><use href="#i-discord" /></svg></button>`;
  const tipButton = `<button class="btn btn-ghost topbar-icon-btn topbar-tip-btn" id="btn-tip" type="button" data-open-url="${KOFI_URL}" title="${LABEL_TIP}" aria-label="${LABEL_TIP}"><svg class="icon" aria-hidden="true"><use href="#i-heart" /></svg></button>`;
  assert.ok(index.includes(discordButton), 'topbar Discord button must be icon-only with its exact URL/title/aria');
  assert.ok(index.includes(tipButton), 'topbar Tip button must be icon-only with its exact URL/title/aria');
  assert.ok(index.includes('<symbol id="i-discord"'), 'index.html must define the Discord sprite');
  assert.ok(index.includes('<symbol id="i-heart"'), 'index.html must define the Tip heart sprite');
  const actionsStart = index.indexOf('<div class="topbar-actions">');
  assert.ok(actionsStart > 0);
  const actionsEnd = index.indexOf('</div>', actionsStart);
  const actions = index.slice(actionsStart, actionsEnd);
  assert.equal((actions.match(/data-open-url=/g) || []).length, 2, 'exactly two topbar URL buttons');
  const discordIndex = actions.indexOf('id="btn-discord"');
  const tipIndex = actions.indexOf('id="btn-tip"');
  const closeIndex = actions.indexOf('id="btn-close-companion"');
  assert.ok(discordIndex >= 0 && tipIndex > discordIndex, 'Discord must come before Tip');
  assert.ok(closeIndex > tipIndex, 'both community buttons must come before the Close button');
  // Icon-only: no text nodes inside either button (only the SVG sprite).
  const topbarButtons = communityButtons(actions, /id="btn-(discord|tip)"/);
  assert.equal(topbarButtons.length, 2);
  for (const button of topbarButtons) {
    const inner = button.slice(button.indexOf('>') + 1, button.lastIndexOf('</button>'));
    assert.match(inner, /^<svg class="icon" aria-hidden="true"><use href="#i-(discord|heart)" \/><\/svg>$/, 'topbar button must contain only an icon');
    assert.equal(inner.replace(/<[^>]+>/g, '').trim(), '', 'topbar button must not have visible text');
    assert.equal(/\bautofocus\b/.test(button), false);
    assert.equal(button.includes('<a '), false);
  }

  // One delegated click handler in app.js; explicit clicks only, no startup open.
  assert.ok(app.includes("event.target instanceof Element ? event.target.closest('[data-open-url]') : null"));
  assert.ok(app.includes('event.preventDefault();'));
  assert.ok(app.includes('openExternal(trigger.dataset.openUrl);'));
  assert.equal((app.match(/closest\('\[data-open-url\]'\)/g) || []).length, 1, 'one delegated [data-open-url] handler');
  assert.equal((app.match(/openExternal\(trigger\.dataset\.openUrl\)/g) || []).length, 1);
  assert.equal(/openExternal\(\s*['"`]https:\/\/(discord\.gg|ko-fi\.com)/.test(app), false, 'app.js must not open community URLs directly');
  assert.equal(/openExternal\(\s*(COMMUNITY|DISCORD|KOFI)/i.test(app), false);
  // Explicit click listener only: no click()/dispatchEvent() on community buttons at startup.
  assert.equal(/btn-(discord|tip)[^\n]*\.click\(\)/.test(app), false);
  assert.equal(/querySelector\([^)]*data-open-url[^)]*\)[^\n]*click\(\)/.test(app), false);

  // Styling: icon buttons, no-drag actions, room for three buttons at 360-420px.
  assert.ok(baseCss.includes('padding: 16px 112px 10px 16px;'), 'topbar keeps right padding for three actions');
  assert.ok(baseCss.includes('.topbar-icon-btn {'));
  assert.ok(baseCss.includes('width: 30px;'));
  assert.ok(/\.topbar-actions,\s*\n?\.topbar-actions \.btn \{[^}]* -webkit-app-region: no-drag;/.test(baseCss), 'topbar action buttons stay no-drag');
});

test('community links: Settings About, Services menu footer and Services sidebar carry the exact links', () => {
  // --- Settings -> About ---
  const settings = read('src/renderer/js/views/settings.js');
  assert.match(settings, /const LINKS = \{[\s\S]*?repository: 'https:\/\/github\.com\/Kyro-Sohlen\/nyxih',[\s\S]*?discord: 'https:\/\/discord\.gg\/CnsBF6vJnN',[\s\S]*?support: 'https:\/\/ko-fi\.com\/nyxih'[\s\S]*?\};/);
  // About links bind LINKS constants through esc(): the exact URLs live in LINKS.
  const aboutDiscord = '<a data-action="open-link" data-url="${esc(LINKS.discord)}" id="about-discord">Join the Discord</a>';
  const aboutTip = '<a data-action="open-link" data-url="${esc(LINKS.support)}" id="about-tip">Tip Nyxih on Ko-fi</a>';
  const aboutRepo = '<a data-action="open-link" data-url="${esc(LINKS.repository)}" id="about-repository">Repository</a>';
  assert.ok(settings.includes('id="about-community"'));
  assert.ok(settings.includes('<span class="about-community-title">Community &amp; support</span>'));
  assert.ok(settings.includes(aboutDiscord), 'About must link Join the Discord to the exact Discord URL');
  assert.ok(settings.includes(aboutTip), 'About must link Tip Nyxih on Ko-fi to the exact Ko-fi URL');
  assert.ok(settings.includes(aboutRepo), 'About must link Repository to the repo URL');
  const aboutOrder = [settings.indexOf('about-discord'), settings.indexOf('about-tip'), settings.indexOf('about-repository')];
  assert.ok(aboutOrder[0] > 0 && aboutOrder[1] > aboutOrder[0] && aboutOrder[2] > aboutOrder[1], 'About links must be Discord, Tip, Repository');
  assert.ok(settings.includes('Nyxih is free and GPL-3.0. Tips are optional and unlock nothing.'));
  assert.ok(settings.includes("panel.querySelectorAll('[data-action=\"open-link\"]').forEach((link) => {"));
  assert.ok(settings.includes('ctx.openExternal(link.dataset.url)'));
  assert.equal(/openExternal\(\s*['"`]https:/.test(settings), false, 'About links only open via their click binding');

  // --- Services menu footer ---
  const servicesMenu = read('src/renderer/js/views/services.js');
  const noteIndex = servicesMenu.indexOf('class="services-menu-note"');
  const communityIndex = servicesMenu.indexOf('id="services-menu-community"');
  assert.ok(noteIndex > 0 && communityIndex > noteIndex, 'Services menu community block follows the listing-board note');
  assert.ok(servicesMenu.includes('id="services-menu-community"'));
  assert.ok(servicesMenu.includes('<span class="eyebrow">Community &amp; support</span>'));
  assert.ok(servicesMenu.includes(`<button type="button" class="services-menu-link" id="services-menu-discord" data-open-url="${DISCORD_URL}">Join the Discord</button>`));
  assert.ok(servicesMenu.includes(`<button type="button" class="services-menu-link" id="services-menu-tip" data-open-url="${KOFI_URL}">Tip Nyxih on Ko-fi</button>`));
  assert.ok(servicesMenu.indexOf('services-menu-discord') < servicesMenu.indexOf('services-menu-tip'));
  assert.ok(read('src/renderer/styles/views.css').includes('.services-menu-community'));
  assert.ok(read('src/renderer/styles/views.css').includes('.services-menu-link'));

  // --- Services window sidebar ---
  const services = read('src/renderer/js/services-window.js');
  assert.match(services, /const COMMUNITY_LINKS = \{\s*discord: 'https:\/\/discord\.gg\/CnsBF6vJnN',\s*kofi: 'https:\/\/ko-fi\.com\/nyxih'\s*\};/);
  const safetyIndex = services.indexOf('class="services-side-safety"');
  const sideCommunityIndex = services.indexOf('id="services-side-community"');
  assert.ok(safetyIndex > 0 && sideCommunityIndex > safetyIndex, 'sidebar community block follows Stay safe');
  assert.ok(services.includes('<span class="services-side-title">${icon(\'i-heart\')} Community &amp; support</span>'));
  assert.ok(services.includes(`<button class="services-community-link" id="services-side-discord" type="button" data-action="open-url" data-url="\${COMMUNITY_LINKS.discord}">\${icon('i-discord')} Join the Discord</button>`));
  assert.ok(services.includes(`<button class="services-community-link" id="services-side-tip" type="button" data-action="open-url" data-url="\${COMMUNITY_LINKS.kofi}">\${icon('i-heart')} Tip Nyxih on Ko-fi</button>`));
  // The two sidebar buttons are the only data-action="open-url" controls in the window.
  assert.equal((services.match(/data-action="open-url"/g) || []).length, 2, 'only the two sidebar links use data-action="open-url"');
  assert.equal(services.includes('data-open-url'), false, 'Services window must not use app.js data-open-url links');
  // Renderer-side https guard + main-process https-only gate.
  assert.ok(services.includes("if (action === 'open-url') {"));
  assert.ok(services.includes("if (/^https:\\/\\//i.test(url)) window.nyxih?.openExternal?.(url);"));
  assert.ok(services.includes('window.nyxih?.openExternal?.(url)'));
  assert.ok(read('src/renderer/services.html').includes('<symbol id="i-discord"'));
  assert.ok(read('src/renderer/services.html').includes('<symbol id="i-heart"'));
  assert.ok(read('src/renderer/styles/services.css').includes('.services-side-community'));
  assert.ok(read('src/renderer/styles/services.css').includes('.services-community-link'));

  // --- Docs mention the community/support placement ---
  const uiDoc = read('docs/SERVICES-UI.md');
  const designDoc = read('docs/SERVICES.md');
  assert.ok(uiDoc.includes('Community & support'));
  assert.ok(uiDoc.includes(DISCORD_URL));
  assert.ok(uiDoc.includes(KOFI_URL));
  assert.ok(designDoc.includes('Community & support'));
  assert.ok(designDoc.includes(DISCORD_URL));
  assert.ok(designDoc.includes(KOFI_URL));
});

test('community links: minimal overlays, popups, helper/timer/price/search windows and Services modals carry no community links', () => {
  // These surfaces stay focused: no Discord/Ko-fi buttons, links or copy.
  const surfaces = [
    'src/renderer/js/incoming-request.js',
    'src/renderer/incoming-request.html',
    'src/renderer/js/live-popup.js',
    'src/renderer/live-popup.html',
    'src/renderer/js/tasks.js',
    'src/renderer/tasks.html',
    'src/renderer/js/timer.js',
    'src/renderer/timer.html',
    'src/renderer/js/price-window.js',
    'src/renderer/price.html',
    'src/renderer/js/search.js',
    'src/renderer/search.html',
    'src/renderer/js/note-window.js',
    'src/renderer/note.html',
    'src/renderer/js/regex-palette.js',
    'src/renderer/regex-palette.html',
    'src/renderer/js/regex-builder-window.js',
    'src/renderer/regex-builder.html',
    'src/renderer/js/market-window.js',
    'src/renderer/market.html',
    'src/renderer/js/market-favorites.js',
    'src/renderer/market-favorites.html',
    'src/renderer/js/compare.js',
    'src/renderer/compare.html',
    'src/renderer/js/icon.js',
    'src/renderer/icon.html',
    'src/renderer/js/overlay-host.js',
    'src/renderer/overlay-host.html'
  ];
  for (const file of surfaces) {
    const source = read(file);
    assert.equal(
      /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|Join the (Nyxih )?Discord|Tip Nyxih|Community &amp; support|Community & support/i.test(source),
      false,
      `${file} must not carry community/support links`
    );
  }
  // Services window: request/identity/report/reviews/help modals and cards/forms
  // must not carry the sidebar's open-url controls; only renderSidebar() does.
  const services = read('src/renderer/js/services-window.js');
  const sidebarStart = services.indexOf('function renderSidebar()');
  assert.ok(sidebarStart > 0, 'services-window.js should keep renderSidebar()');
  const sidebarEnd = services.indexOf('\nfunction ', sidebarStart + 10);
  assert.ok(sidebarEnd > sidebarStart, 'renderSidebar() must be a top-level function');
  const sidebar = services.slice(sidebarStart, sidebarEnd);
  assert.equal((sidebar.match(/data-action="open-url"/g) || []).length, 2, 'sidebar carries both community links');
  assert.equal((services.match(/data-action="open-url"/g) || []).length, 2, 'community links must not appear outside the Services sidebar');
  for (const modalFragment of ['identity-submit', 'send-request', 'submit-report', 'review-submit']) {
    assert.ok(services.includes(modalFragment), `services-window.js should keep the ${modalFragment} flow`);
  }
});

test('community links: external navigation stays https-only and nothing opens automatically', () => {
  const ipc = read('src/main/ipc.js');
  const app = read('src/renderer/js/app.js');
  const preload = read('src/preload/preload.js');
  const tray = read('src/main/tray.js');
  const services = read('src/renderer/js/services-window.js');

  // Main-process gate: only https URLs reach shell.openExternal; others are blocked.
  assert.ok(ipc.includes("ipcMain.handle('nyxih:open-external', (_event, url) => {"));
  assert.ok(ipc.includes("if (typeof url !== 'string' || !/^https:\\/\\/[^\\s]+$/i.test(url)) return { ok: false, reason: 'blocked' };"));
  assert.ok(ipc.includes('Promise.resolve(shell.openExternal(url)).finally(() => {'));
  assert.ok(preload.includes("openExternal: (url) => ipcRenderer.invoke('nyxih:open-external', url)"));
  // All community links are https, never http/javascript/file.
  assert.equal(/http:\/\/(discord\.gg|ko-fi\.com)|javascript:[^\n]*(discord|ko-fi)/i.test(
    [read('src/renderer/index.html'), app, tray, services, read('src/renderer/js/views/settings.js'), read('src/renderer/js/views/services.js')].join('\n')
  ), false);
  // Renderer surfaces never call shell/electron directly and never auto-open on load.
  for (const source of [app, services, read('src/renderer/js/views/settings.js'), read('src/renderer/js/views/services.js')]) {
    assert.equal(/require\(['"]electron['"]\)|shell\.openExternal/.test(source), false, 'renderer never touches electron/shell');
  }
  assert.equal(/window\.nyxih\.openExternal\(\s*['"`]https:/.test(app + services), false, 'renderer opens links only from click handlers');
  assert.equal(/window\.nyxih\.openExternal\(\s*['"`]https:/.test(read('src/renderer/js/views/settings.js') + read('src/renderer/js/views/services.js')), false);
  // Tray opens only from menu click handlers (no eager open at creation).
  assert.equal((tray.match(/openExternal\((COMMUNITY_URL|SUPPORT_URL)\)/g) || []).length, 2, 'tray: two click handlers');
  const eagerTray = tray
    .split('\n')
    .filter((line) => /openExternal\(/.test(line) && !/function openExternal\(|click: \(\) => openExternal\(|shell\.openExternal\(url\)/.test(line));
  assert.deepEqual(eagerTray, [], 'tray must not open links eagerly');
});
