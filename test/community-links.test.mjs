import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const exists = (relative) => fs.existsSync(new URL(`../${relative}`, import.meta.url));
const pngDimensions = (relative) => {
  const buffer = fs.readFileSync(new URL(`../${relative}`, import.meta.url));
  assert.equal(buffer.subarray(1, 4).toString('ascii'), 'PNG', `${relative} is a PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
};
const rootDir = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

const DISCORD_URL = 'https://discord.gg/CnsBF6vJnN';
const KOFI_URL = 'https://ko-fi.com/nyxih';
const REPO_URL = 'https://github.com/Kyro-Sohlen/nyxih';
const LABEL_DISCORD = 'Join the Nyxih Discord';
const LABEL_TIP = 'Tip Nyxih on Ko-fi';

function listRendererFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'assets') continue;
      out.push(...listRendererFiles(full));
    } else if (/\.(?:js|html|css)$/.test(entry.name)) {
      // Generated one-DOM bundle: it embeds source URLs/assets by construction;
      // placement checks apply to the source files it is built from.
      if (entry.name === 'overlay-bundles.js') continue;
      out.push(full);
    }
  }
  return out;
}

test('community links: tray menu exposes Discord + Ko-fi through shell.openExternal (click-only)', () => {
  const tray = read('src/main/tray.js');
  assert.ok(tray.includes("const COMMUNITY_URL = 'https://discord.gg/CnsBF6vJnN'"));
  assert.ok(tray.includes("const SUPPORT_URL = 'https://ko-fi.com/nyxih'"));
  assert.ok(tray.includes('function openExternal(url)'));
  assert.ok(tray.includes('Promise.resolve(shell.openExternal(url)).catch(() => {})'));
  assert.ok(tray.includes("{ label: 'Join the Nyxih Discord', click: () => openExternal(COMMUNITY_URL) }"));
  assert.ok(tray.includes("{ label: 'Tip Nyxih on Ko-fi', click: () => openExternal(SUPPORT_URL) }"));
  // Tray menu: Services, separator, Discord, Ko-fi, separator, Exit. The old
  // Open Nyxih menu item was removed because clicking the tray icon already opens it.
  assert.equal(tray.includes('Open Nyxih'), false);
  const servicesIndex = tray.indexOf("{ label: 'Services', click: onServices }");
  const discordIndex = tray.indexOf("{ label: 'Join the Nyxih Discord'");
  const kofiIndex = tray.indexOf("{ label: 'Tip Nyxih on Ko-fi'");
  const exitIndex = tray.indexOf("{ label: 'Exit Nyxih', click: onExit }");
  assert.ok(servicesIndex > 0 && discordIndex > servicesIndex, 'Discord must follow Services');
  assert.ok(kofiIndex > discordIndex, 'Ko-fi must follow Discord');
  assert.ok(exitIndex > kofiIndex, 'Exit must follow the community entries');
  assert.equal((tray.match(/openExternal\(COMMUNITY_URL\)/g) || []).length, 1);
  assert.equal((tray.match(/openExternal\(SUPPORT_URL\)/g) || []).length, 1);
  assert.equal((tray.match(/function openExternal\(/g) || []).length, 1);
  const eager = tray
    .split('\n')
    .filter((line) => /openExternal\(/.test(line) && !/function openExternal\(|click: \(\) => openExternal\(|shell\.openExternal\(url\)/.test(line));
  assert.deepEqual(eager, []);
});

test('community links: SLIM rail has Discord + official Ko-fi cup buttons below Settings, a close-only topbar with neutral hover, wired through one delegated app.js handler', () => {
  const index = read('src/renderer/index.html');
  const app = read('src/renderer/js/app.js');
  const baseCss = read('src/renderer/styles/base.css');

  // Exact rail markup: Settings -> hairline -> Discord icon -> Ko-fi white cup.
  const discordButton = `<button class="rail-btn rail-social-btn" id="rail-discord" type="button" data-open-url="${DISCORD_URL}" title="${LABEL_DISCORD}" aria-label="${LABEL_DISCORD}"><svg class="icon" aria-hidden="true"><use href="#i-discord" /></svg></button>`;
  const kofiButton = `<button class="rail-btn rail-social-btn rail-kofi-btn" id="rail-kofi" type="button" data-open-url="${KOFI_URL}" title="${LABEL_TIP}" aria-label="${LABEL_TIP}"><img class="kofi-cup" src="./assets/kofi-cup-white.png" alt="" draggable="false" decoding="sync" /></button>`;
  const divider = '<span class="rail-sep" aria-hidden="true"></span>';
  const closeButton = '<button class="btn btn-ghost window-close-inline" id="btn-close-companion" title="Hide Nyxih" aria-label="Hide Nyxih">✕</button>';
  assert.ok(index.includes(discordButton), 'rail Discord button must be the icon-only rail button with exact URL/title/aria');
  assert.ok(index.includes(kofiButton), 'rail Ko-fi button must use the official white cup PNG with no text');
  assert.ok(index.includes(divider), 'rail must have the hairline divider between Settings and the community pair');
  assert.ok(index.includes(closeButton), 'close button stays the compact window-close-inline');
  assert.ok(index.includes('<symbol id="i-discord"'), 'index.html keeps the Discord sprite');
  assert.equal(index.includes('i-heart'), false, 'the heart/Tip icon is gone');
  assert.equal(index.includes('btn-tip'), false, 'the old Tip button is gone');
  assert.equal(index.includes('topbar-tip-btn'), false);
  assert.equal(index.includes('kofi-banner-dark.png'), false, 'the About banner belongs to Settings, not the companion shell');

  // The topbar carries the single GGG account button + Close; community links
  // stay in the rail.
  const actionsStart = index.indexOf('<div class="topbar-actions">');
  const actionsEnd = index.indexOf('</div>', actionsStart);
  const actions = index.slice(actionsStart, actionsEnd);
  assert.equal((actions.match(/<button\b/g) || []).length, 2, 'topbar actions are GGG account + Close');
  assert.equal(actions.includes('id="ggg-account-btn"'), true, 'central GGG account button is in the topbar');
  assert.equal((actions.match(/data-open-url=/g) || []).length, 0, 'no community buttons in the topbar');
  assert.equal(actions.includes('id="btn-close-companion"'), true, 'close button stays in the topbar');
  assert.equal(actions.includes('rail-'), false, 'rail buttons are not in the topbar');
  assert.equal(actions.includes('<a '), false, 'topbar actions are buttons, not anchors');
  assert.equal(actions.includes('btn-discord'), false, 'old topbar Discord button is gone');
  assert.equal(actions.includes('btn-kofi'), false, 'old topbar Ko-fi button is gone');
  assert.equal(actions.includes('topbar-divider'), false, 'old topbar divider is gone');

  // Rail footer: Settings -> divider -> Discord -> Ko-fi. GGG login is the one
  // topbar button; the rail carries no login control.
  const footStart = index.indexOf('<div class="rail-foot">');
  const footEnd = index.indexOf('</div>', footStart);
  const foot = index.slice(footStart, footEnd);
  assert.ok(footStart > 0 && footEnd > footStart, 'rail footer block exists');
  assert.equal((foot.match(/data-open-url=/g) || []).length, 2, 'exactly two rail URL buttons');
  assert.equal(foot.includes('rail-ggg-login'), false, 'rail has no login button');
  const order = [
    foot.indexOf('data-view="settings"'),
    foot.indexOf('class="rail-sep"'),
    foot.indexOf('id="rail-discord"'),
    foot.indexOf('id="rail-kofi"')
  ];
  assert.ok(order.every((at) => at >= 0), 'all four rail footer children must be present');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'rail order must be Settings -> divider -> Discord -> Ko-fi');
  // Icon-only: neither community button has visible text; Ko-fi contains only the <img>.
  const footButtons = [...foot.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
  const community = footButtons.filter((match) => match[1].includes('data-open-url='));
  assert.equal(community.length, 2, 'exactly two community rail buttons');
  const [discord, kofi] = community;
  assert.match(discord[1], /id="rail-discord"/);
  assert.match(discord[1], /type="button"/);
  assert.equal(discord[2], '<svg class="icon" aria-hidden="true"><use href="#i-discord" /></svg>');
  assert.match(kofi[1], /id="rail-kofi"/);
  assert.match(kofi[1], /type="button"/);
  assert.equal(kofi[2], '<img class="kofi-cup" src="./assets/kofi-cup-white.png" alt="" draggable="false" decoding="sync" />');
  assert.equal(kofi[2].replace(/<[^>]+>/g, '').trim(), '');
  assert.equal(/\bautofocus\b/.test(foot), false);
  assert.equal(foot.includes('<a '), false, 'rail community actions are buttons, not anchors');
  assert.match(discord[1], /class="rail-btn rail-social-btn"/);
  assert.match(kofi[1], /class="rail-btn rail-social-btn rail-kofi-btn"/);
  assert.doesNotMatch(index, /data-open-url="http:\/\/|data-open-url="javascript:/i, 'community URLs stay https-only');

  // Official assets exist and are real PNGs (the cup is the transparent rail mark).
  for (const asset of ['src/renderer/assets/kofi-cup-white.png', 'src/renderer/assets/kofi-banner-dark.png']) {
    assert.ok(exists(asset), `${asset} must be bundled`);
    const bytes = fs.readFileSync(new URL(`../${asset}`, import.meta.url));
    assert.ok(bytes.length > 1000, `${asset} should not be empty`);
    assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${asset} must be a PNG`);
  }
  assert.deepEqual(pngDimensions('src/renderer/assets/kofi-cup-white.png'), { width: 287, height: 224 }, 'rail uses the official 287x224 white cup');
  assert.equal(index.includes('kofi-symbol.png'), false, 'the old white-tile symbol is no longer used by the companion');
  assert.equal((index.match(/kofi-cup-white\.png/g) || []).length, 1, 'the rail Ko-fi button is the only cup user in the shell');

  // One delegated click handler in app.js; explicit clicks only, no startup open.
  assert.ok(app.includes("event.target instanceof Element ? event.target.closest('[data-open-url]') : null"));
  assert.ok(app.includes('event.preventDefault();'));
  assert.ok(app.includes('openExternal(trigger.dataset.openUrl);'));
  assert.equal((app.match(/closest\('\[data-open-url\]'\)/g) || []).length, 1, 'one delegated [data-open-url] handler covers rail + Services menu');
  assert.equal((app.match(/openExternal\(trigger\.dataset\.openUrl\)/g) || []).length, 1);
  assert.equal(/openExternal\(\s*['"`]https:\/\/(discord\.gg|ko-fi\.com)/.test(app), false, 'app.js must not open community URLs directly');
  assert.equal(/openExternal\(\s*(COMMUNITY|DISCORD|KOFI)/i.test(app), false);
  assert.equal(/rail-(discord|kofi)[^\n]*\.click\(\)/.test(app), false);
  assert.equal(/querySelector\([^)]*data-open-url[^)]*\)[^\n]*click\(\)/.test(app), false);

  // SLIM rail CSS: 36px rail buttons, 22px Discord icon, transparent white cup,
  // hairline divider; close-only topbar with neutral (not red) hover.
  for (const snippet of [
    'padding: 16px 42px 10px 16px;',
    '.rail-foot {',
    'margin-top: auto;',
    'align-items: center;',
    '.rail-sep {',
    'width: 20px;',
    'height: 1px;',
    'margin: 4px 0;',
    'background: var(--rail-border);',
    '.rail-social-btn .icon {',
    'width: 22px;',
    'height: 22px;',
    '.rail-kofi-btn img {',
    'display: block;',
    'height: 22px;',
    'width: auto;',
    'object-fit: contain;',
    '.topbar .window-close-inline {',
    'display: grid;',
    'place-items: center;',
    'width: 24px;',
    'height: 24px;',
    'font-size: 14px;',
    '.topbar .window-close-inline:hover {',
    'border-color: var(--stroke-strong);',
    'background: var(--hover-2);',
    'color: var(--text);',
    '@media (max-height: 560px)'
  ]) {
    assert.ok(baseCss.includes(snippet), `SLIM rail CSS must include ${snippet}`);
  }
  // Neutral close hover: the old red/rose hover is gone.
  assert.equal(baseCss.includes('rgba(217, 112, 112'), false, 'the red close hover is gone');
  assert.equal(baseCss.includes('#f0a79b'), false, 'the rose close glyph colour is gone');
  const closeHover = baseCss.match(/\.topbar \.window-close-inline:hover \{[\s\S]*?\n\}/)[0];
  assert.equal(/--danger|#d97070|rgba\(217|#f0a79b|#f0/i.test(closeHover), false, 'close hover is neutral, not red');
  // Dead 0.108.3 topbar-community CSS is removed, not left shadowing the rail.
  for (const dead of ['.topbar-community-btn', '.topbar-icon-btn', '.topbar-kofi-btn', '.topbar-divider', '.topbar-tip-btn']) {
    assert.equal(baseCss.includes(dead), false, `dead SLIM topbar rule ${dead} must be removed`);
  }
  assert.match(baseCss, /\.topbar-actions,\s*\n?\.topbar-actions \.btn \{[^}]* -webkit-app-region: no-drag;/);
});

test('community links: Settings About uses the official dark Ko-fi banner + Discord/Repository links; Services menu has one quiet Discord link and Services window has no external links', () => {
  // --- Settings -> About ---
  const settings = read('src/renderer/js/views/settings.js');
  assert.match(settings, /const LINKS = \{[\s\S]*?repository: 'https:\/\/github\.com\/Kyro-Sohlen\/nyxih',[\s\S]*?discord: 'https:\/\/discord\.gg\/CnsBF6vJnN',[\s\S]*?support: 'https:\/\/ko-fi\.com\/nyxih'[\s\S]*?\};/);
  const kofiBanner = '<a id="about-kofi" class="about-kofi" data-action="open-link" data-url="${esc(LINKS.support)}" aria-label="Support me on Ko-fi"><img src="./assets/kofi-banner-dark.png" alt="Support me on Ko-fi" draggable="false" decoding="sync" /></a>';
  const aboutDiscord = '<a data-action="open-link" data-url="${esc(LINKS.discord)}" id="about-discord">Join the Discord</a>';
  const aboutRepo = '<a data-action="open-link" data-url="${esc(LINKS.repository)}" id="about-repository">Repository</a>';
  assert.ok(settings.includes('id="about-community"'));
  assert.ok(settings.includes('<span class="about-community-title">Community &amp; support</span>'));
  assert.ok(settings.includes(kofiBanner), 'About must use the official dark Ko-fi banner as the Ko-fi link');
  assert.ok(settings.includes(aboutDiscord), 'About must keep the Join the Discord text link');
  assert.ok(settings.includes(aboutRepo), 'About must keep the Repository text link');
  const aboutOrder = [settings.indexOf('id="about-kofi"'), settings.indexOf('id="about-discord"'), settings.indexOf('id="about-repository"')];
  assert.ok(aboutOrder[0] > 0 && aboutOrder[1] > aboutOrder[0] && aboutOrder[2] > aboutOrder[1], 'About order must be Ko-fi banner, Discord, Repository');
  assert.ok(settings.includes('Nyxih is free and GPL-3.0-only. Tips are optional and unlock nothing.'));
  assert.equal(settings.includes('about-tip'), false, 'the old plain-text Ko-fi link is gone');
  assert.equal(settings.includes('Tip Nyxih on Ko-fi'), false, 'About must not add a separate Tip text link');
  assert.equal(settings.includes('kofi-badge-dark'), false, 'no stacked badge in-app');
  // Exactly three About links: Ko-fi banner + Discord + Repository.
  const aboutStart = settings.indexOf('id="about-community"');
  const aboutEnd = settings.indexOf('</div>', settings.indexOf('about-community-note', aboutStart));
  const aboutBlock = settings.slice(aboutStart, aboutEnd);
  assert.equal((aboutBlock.match(/data-action="open-link"/g) || []).length, 3, 'About must have exactly 3 open-link controls');
  assert.ok(settings.includes("panel.querySelectorAll('[data-action=\"open-link\"]').forEach((link) => {"));
  assert.ok(settings.includes('ctx.openExternal(link.dataset.url)'));
  assert.equal(/openExternal\(\s*['"`]https:/.test(settings), false);
  const viewsCss = read('src/renderer/styles/views.css');
  for (const snippet of ['.about-kofi {', 'width: 252px;', '.about-kofi img {', '.about-kofi:hover {', '.about a.about-kofi:hover {']) {
    assert.ok(viewsCss.includes(snippet), `About banner CSS must include ${snippet}`);
  }

  // --- Services menu: ONE quiet muted Discord help line after the note ---
  const servicesMenu = read('src/renderer/js/views/services.js');
  const helpLine = '<p class="services-menu-help" id="services-menu-help">Need help or feedback? <button type="button" class="services-menu-help-link" id="services-menu-discord" data-open-url="https://discord.gg/CnsBF6vJnN">Join the Nyxih Discord</button></p>';
  assert.ok(servicesMenu.includes(helpLine), 'Services menu footer must be the quiet Discord-only help line');
  const noteIndex = servicesMenu.indexOf('class="services-menu-note"');
  const helpIndex = servicesMenu.indexOf('id="services-menu-help"');
  assert.ok(noteIndex > 0 && helpIndex > noteIndex, 'Services menu help line follows the listing-board note');
  assert.equal((servicesMenu.match(/data-open-url=/g) || []).length, 1, 'Services menu carries exactly one external link (Discord)');
  assert.equal(servicesMenu.includes('ko-fi.com'), false, 'Services menu must not carry Ko-fi');
  assert.equal(servicesMenu.includes('services-menu-community'), false, 'old community footer block is gone');
  assert.equal(servicesMenu.includes('services-menu-tip'), false, 'old menu Ko-fi button is gone');
  assert.equal(servicesMenu.includes('services-menu-link'), false, 'old menu link buttons are gone');
  assert.equal(servicesMenu.includes('Community &amp; support'), false, 'Services menu no longer has a community eyebrow block');
  assert.ok(viewsCss.includes('.services-menu-help {'));
  assert.ok(viewsCss.includes('font-size: 13px;'));
  assert.ok(viewsCss.includes('color: var(--faint);'));
  assert.ok(viewsCss.includes('.services-menu-help-link {'));
  assert.ok(viewsCss.includes('color: var(--muted);'));
  assert.ok(viewsCss.includes('text-decoration: underline;'));

  // --- Services window: SLIM — no Ko-fi, no sidebar block, zero external links ---
  const services = read('src/renderer/js/services-window.js');
  const servicesHtml = read('src/renderer/services.html');
  const servicesCss = read('src/renderer/styles/services.css');
  for (const [file, source] of [['services-window.js', services], ['services.html', servicesHtml], ['services.css', servicesCss]]) {
    assert.equal(/discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|open-url|COMMUNITY_LINKS|services-side-community|services-community-link|i-discord|i-heart/i.test(source), false, `${file} must be free of community/external links`);
  }
  assert.equal(services.includes('window.nyxih?.openExternal'), false);
  assert.equal(services.includes('openExternal'), false);
  const sidebarStart = services.indexOf('function renderSidebar()');
  assert.ok(sidebarStart > 0, 'services-window.js should keep renderSidebar()');
  const sidebarEnd = services.indexOf('\nfunction ', sidebarStart + 10);
  assert.ok(sidebarEnd > sidebarStart);
  const sidebar = services.slice(sidebarStart, sidebarEnd);
  assert.ok(sidebar.includes('class="services-side-safety"'), 'sidebar keeps Stay safe');
  assert.equal(/community|discord|ko-fi/i.test(sidebar), false, 'sidebar ends at Stay safe with no community block');
  assert.ok(sidebar.slice(sidebar.indexOf('services-side-safety')).includes('</aside>'), 'Stay safe is the last sidebar block');

  // --- Docs describe the rail layout and official assets; obsolete screenshots stay gone ---
  const uiDoc = read('docs/SERVICES-UI.md');
  const designDoc = read('docs/SERVICES.md');
  assert.ok(uiDoc.includes('0.108.4'));
  assert.ok(uiDoc.includes('Community & support (rail footer)'));
  assert.ok(uiDoc.includes('kofi-cup-white.png'));
  assert.ok(uiDoc.includes('kofi-symbol.png` and the topbar community buttons were retired in 0.108.4'));
  assert.ok(uiDoc.includes('kofi-banner-dark.png'));
  assert.ok(uiDoc.includes('kofi-badge-dark.png'));
  assert.ok(uiDoc.includes(DISCORD_URL));
  assert.ok(uiDoc.includes(KOFI_URL));
  assert.equal(/services-sidebar-community|services-menu-community/.test(uiDoc), false, 'obsolete community screenshots must be removed from SERVICES-UI');
  assert.equal(/Services sidebar.*(community|Ko-fi)|Community & support.*Services sidebar/i.test(uiDoc), false, 'no stale Services sidebar community claims');
  assert.ok(designDoc.includes('Community & support links (rail footer, 0.108.4)'));
  assert.ok(designDoc.includes('kofi-cup-white.png'));
  assert.ok(designDoc.includes('#rail-discord'));
  assert.ok(designDoc.includes('#rail-kofi'));
  assert.ok(designDoc.includes('kofi-banner-dark.png'));
  assert.ok(designDoc.includes(DISCORD_URL));
  assert.ok(designDoc.includes(KOFI_URL));
  assert.equal(/services-side-community|services-menu-community|#about-tip|#btn-tip/i.test(designDoc), false, 'SERVICES design doc must not reference removed 0.108.2 controls');
  // Official assets kept in Documentation/media for docs/release.
  for (const media of ['Documentation/media/kofi-badge-dark.png', 'Documentation/media/kofi-banner-dark.png']) {
    assert.ok(exists(media), `${media} should stay in Documentation/media`);
  }
  assert.equal(exists('Documentation/media/services-menu-community.png'), false, 'obsolete services-menu-community.png must be removed');
  assert.equal(exists('Documentation/media/services-sidebar-community.png'), false, 'obsolete services-sidebar-community.png must be removed');
});

test('community links: minimal overlays, popups and forms stay link-free and only the rail/About/Services-menu carry community URLs', () => {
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
      /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|Join the (Nyxih )?Discord|Tip Nyxih|Community &amp; support|Community & support|kofi-symbol|kofi-banner/i.test(source),
      false,
      `${file} must not carry community/support links`
    );
  }
  // Renderer-wide placement map: Ko-fi only in the rail (index.html) + Settings;
  // Discord only in the rail (index.html) + Settings + Services menu. Services
  // window, modals and overlays are therefore link-free by construction.
  const files = listRendererFiles(path.join(rootDir, 'src', 'renderer'));
  const rel = (file) => path.relative(rootDir, file).replace(/\\/g, '/');
  const kofiFiles = files.filter((file) => fs.readFileSync(file, 'utf8').includes(KOFI_URL)).map(rel).sort();
  const discordFiles = files.filter((file) => fs.readFileSync(file, 'utf8').includes(DISCORD_URL)).map(rel).sort();
  assert.deepEqual(kofiFiles, ['src/renderer/index.html', 'src/renderer/js/views/settings.js'], 'Ko-fi URL placement');
  assert.deepEqual(discordFiles, ['src/renderer/index.html', 'src/renderer/js/views/services.js', 'src/renderer/js/views/settings.js'], 'Discord URL placement');
  const cupRefs = files.filter((file) => fs.readFileSync(file, 'utf8').includes('kofi-cup-white.png')).map(rel).sort();
  const bannerRefs = files.filter((file) => fs.readFileSync(file, 'utf8').includes('kofi-banner-dark.png')).map(rel).sort();
  assert.deepEqual(cupRefs, ['src/renderer/index.html'], 'kofi-cup-white.png is referenced only by the rail');
  assert.deepEqual(bannerRefs, ['src/renderer/js/views/settings.js'], 'kofi-banner-dark.png is referenced only by Settings About');
  // The old white-tile symbol is no longer wired into any renderer surface.
  assert.equal(files.some((file) => fs.readFileSync(file, 'utf8').includes('kofi-symbol.png')), false, 'kofi-symbol.png is unused by the current renderer');
});

test('community links: external navigation stays https-only and nothing opens automatically', () => {
  const ipc = read('src/main/ipc.js');
  const app = read('src/renderer/js/app.js');
  const preload = read('src/preload/preload.js');
  const tray = read('src/main/tray.js');
  const settings = read('src/renderer/js/views/settings.js');
  const servicesMenu = read('src/renderer/js/views/services.js');
  const services = read('src/renderer/js/services-window.js');

  // Main-process gate: only https URLs reach shell.openExternal; others are blocked.
  assert.ok(ipc.includes("ipcMain.handle('nyxih:open-external', (_event, url) => {"));
  assert.ok(ipc.includes("if (typeof url !== 'string' || !/^https:\\/\\/[^\\s]+$/i.test(url)) return { ok: false, reason: 'blocked' };"));
  assert.ok(ipc.includes('Promise.resolve(shell.openExternal(url)).finally(() => {'));
  assert.ok(preload.includes("openExternal: (url) => ipcRenderer.invoke('nyxih:open-external', url)"));
  // All community links are https; renderer never opens them directly or on load.
  const rendererSources = [read('src/renderer/index.html'), app, settings, servicesMenu, services];
  for (const source of rendererSources) {
    assert.equal(/http:\/\/(discord\.gg|ko-fi\.com)|javascript:[^\n]*(discord|ko-fi)/i.test(source), false);
  }
  for (const source of [app, settings, servicesMenu, services]) {
    assert.equal(/require\(['"]electron['"]\)|shell\.openExternal/.test(source), false, 'renderer never touches electron/shell');
    assert.equal(/window\.nyxih\.openExternal\(\s*['"`]https:/.test(source), false, 'renderer opens links only from click handlers');
  }
  assert.equal(services.includes('openExternal'), false, 'Services window never opens external links');
  assert.equal(settings.includes('ctx.openExternal(link.dataset.url)'), true);
  // Tray: both entries open only from their click callbacks.
  assert.equal((tray.match(/openExternal\((COMMUNITY_URL|SUPPORT_URL)\)/g) || []).length, 2);
  const eagerTray = tray
    .split('\n')
    .filter((line) => /openExternal\(/.test(line) && !/function openExternal\(|click: \(\) => openExternal\(|shell\.openExternal\(url\)/.test(line));
  assert.deepEqual(eagerTray, [], 'tray must not open links eagerly');
});
