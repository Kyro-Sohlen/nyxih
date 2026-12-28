import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ThemeKit = require('../src/shared/themes.js');
globalThis.NyxihThemes = ThemeKit;
const { render: renderSettings } = await import('../src/renderer/js/views/settings.js');

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

const SETTINGS_FIXTURE = {
  state: {
    settings: {
      gameProfile: 'poe2',
      gameProfileAuto: true,
      ui: {},
      trade: { restoreClipboard: true, hideOnBlur: true },
      libraryPath: '',
      hotkeys: {}
    },
    hotkeyFailures: [],
    gameWatch: {},
    version: '0.110.0',
    electron: '35.0.0'
  },
  capturing: null
};

function fixtureWithUi(ui) {
  return {
    ...SETTINGS_FIXTURE,
    state: {
      ...SETTINGS_FIXTURE.state,
      settings: { ...SETTINGS_FIXTURE.state.settings, ui }
    }
  };
}

function hslSaturation(hex) {
  const value = hex.slice(1);
  const red = Number.parseInt(value.slice(0, 2), 16) / 255;
  const green = Number.parseInt(value.slice(2, 4), 16) / 255;
  const blue = Number.parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  if (max === min) return 0;
  const lightness = (max + min) / 2;
  return lightness > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}

test('theme catalogue has 16 premade themes with five light and eleven dark, all matte', () => {
  assert.equal(ThemeKit.THEMES.length, 16);
  assert.equal(new Set(ThemeKit.THEMES.map((theme) => theme.id)).size, 16);
  assert.equal(new Set(ThemeKit.THEMES.map((theme) => theme.label)).size, 16);
  assert.equal(ThemeKit.THEMES.filter((theme) => theme.mode === 'light').length, 5);
  assert.equal(ThemeKit.THEMES.filter((theme) => theme.mode === 'dark').length, 11);
  assert.equal(ThemeKit.DEFAULT_THEME, 'weathered');
  for (const required of ['samaritan', 'paper', 'porcelain', 'sage', 'frost', 'weathered', 'blue', 'graphite', 'noir', 'brass', 'wraeclast', 'amethyst', 'ember', 'forest', 'copper', 'wine']) {
    assert.ok(ThemeKit.THEME_IDS.includes(required), `${required} theme exists`);
  }
  const samaritan = ThemeKit.THEMES.find((theme) => theme.id === 'samaritan');
  assert.equal(samaritan.mode, 'light');
  assert.equal(samaritan.label, 'Samaritan');
  assert.match(samaritan.description, /paper white/i);
  assert.equal(samaritan.swatch.length, 4);
  assert.equal(ThemeKit.ROLES.length, 4);
  assert.deepEqual(ThemeKit.ROLES.map((role) => role.key), ['title', 'text', 'button', 'highlight']);
  for (const mode of ['light', 'dark']) {
    assert.equal(ThemeKit.PALETTES[mode].length, 16, `${mode} palette has 16 matte colours`);
    for (const entry of ThemeKit.PALETTES[mode]) {
      assert.match(entry.hex, /^#[0-9a-f]{6}$/);
      assert.ok(hslSaturation(entry.hex) <= 0.56, `${entry.name} (${entry.hex}) is matte`);
    }
  }
  for (const theme of ThemeKit.THEMES) {
    for (const role of ThemeKit.ROLES) {
      assert.match(theme.roles[role.key], /^#[0-9a-f]{6}$/);
      assert.ok(hslSaturation(theme.roles[role.key]) <= 0.6, `${theme.id} ${role.key} is matte`);
    }
  }
});

test('legacy theme selections migrate to the new catalogue', () => {
  assert.equal(ThemeKit.migrateThemeId('custom'), 'blue');
  assert.equal(ThemeKit.migrateThemeId('light'), 'samaritan');
  assert.equal(ThemeKit.migrateThemeId('ivory'), 'samaritan');
  assert.equal(ThemeKit.migrateThemeId('amethyst'), 'amethyst');
  assert.equal(ThemeKit.migrateThemeId('nonsense'), 'weathered');
  assert.equal(ThemeKit.normalizeThemeId('nonsense'), 'weathered');
});

test('Nyxih Blue uses matte blue buttons, currency-toned highlights, matte orange warnings, green positives and red negatives', () => {
  const vars = ThemeKit.resolveTheme('blue', {}).vars;
  assert.equal(vars['--button-bg'], '#476c90');
  assert.equal(vars['--highlight'], '#a99c80');
  assert.equal(vars['--currency-text'], '#a99c80');
  assert.equal(vars['--poe-rarity-magic'], '#7996fc');
  assert.equal(vars['--poe-rarity-rare'], '#fcdf54');
  assert.equal(vars['--poe-rarity-unique'], '#ee6815');
  assert.equal(vars['--poe-rarity-currency'], '#a99c80');
  assert.equal(vars['--warn'], '#c9855a');
  assert.equal(vars['--good'], '#86b892');
  assert.equal(vars['--danger'], '#c47c7c');
});

test('Weathered Stone is the default stone-and-bronze chrome while keeping PoE item colours untouched', () => {
  assert.equal(ThemeKit.DEFAULT_THEME, 'weathered');
  const vars = ThemeKit.resolveTheme('weathered', {}).vars;
  assert.equal(vars['--bg'], '#0b0d0e');
  assert.equal(vars['--surface-panel'], '#151718');
  assert.equal(vars['--surface-panel-2'], '#222527');
  assert.equal(vars['--surface-panel-3'], '#222527');
  assert.equal(vars['--stroke'], '#34383a');
  assert.equal(vars['--stroke-strong'], '#5a6062');
  assert.equal(vars['--text'], '#b4b7b8');
  assert.equal(vars['--title'], '#d4caa7');
  assert.equal(vars['--muted'], '#919596');
  assert.equal(vars['--highlight'], '#b6a76d');
  assert.equal(vars['--button-bg'], '#2c3032');
  assert.equal(vars['--button-fg'], '#d6ceb0');
  assert.equal(vars['--button-line-strong'], '#91805a');
  assert.match(vars['--glow-1'], /^rgba\(123, 135, 139/);
  assert.match(vars['--button-image'], /^linear-gradient\(/);
  assert.match(vars['--button-shadow'], /^inset 0 1px 0/);
  assert.equal(ThemeKit.resolveTheme('blue', {}).vars['--button-image'], 'none');
  assert.equal(vars['--poe-rarity-magic'], '#7996fc');
  assert.equal(vars['--poe-rarity-rare'], '#fcdf54');
  assert.equal(vars['--poe-rarity-unique'], '#ee6815');
  assert.equal(vars['--poe-mod-explicit'], '#8c8ce8');
  assert.equal(vars['--poe-tier-1'], '#e8c46a');
  assert.equal(ThemeKit.resolveTheme('blue', {}).vars['--button-bg'], '#476c90', 'blue stays selectable');
});

test('every resolved theme keeps readable contrast and light themes are genuinely light', () => {
  const required = [
    '--bg', '--glass', '--surface-panel', '--surface-input', '--surface-top', '--surface-bottom',
    '--title', '--text', '--muted', '--faint', '--highlight', '--highlight-bright', '--highlight-soft',
    '--highlight-line', '--brass', '--brass-bright', '--brass-soft', '--brass-line',
    '--button-bg', '--button-bg-hover', '--button-fg', '--button-soft', '--button-line',
    '--rail-bg', '--rail-text', '--rail-active', '--shell-bg', '--shell-lip', '--glow-1', '--glow-2',
    '--scroll-thumb', '--hover-1', '--hover-2', '--hover-3', '--well-bg', '--track-bg',
    '--overlay-backdrop', '--overlay-panel', '--shadow-menu', '--slider-track', '--slider-thumb',
    '--slider-tick', '--guide-passive', '--guide-spirit', '--info', '--info-soft',
    '--poe-mod-explicit', '--poe-mod-rune', '--poe-rarity-unique', '--currency-text', '--poe-tier-1'
  ];
  for (const theme of ThemeKit.THEMES) {
    const resolved = ThemeKit.resolveTheme(theme.id, {});
    for (const token of required) {
      assert.ok(resolved.vars[token], `${theme.id} resolves ${token}`);
    }
    const vars = resolved.vars;
    assert.ok(ThemeKit.contrastRatio(resolved.roles.text, vars['--surface-panel']) >= 7, `${theme.id} body text`);
    assert.ok(ThemeKit.contrastRatio(resolved.roles.title, vars['--surface-panel']) >= 7, `${theme.id} title`);
    assert.ok(ThemeKit.contrastRatio(vars['--muted'], vars['--surface-panel']) >= 4.5, `${theme.id} muted text`);
    if (theme.mode === 'light') {
      assert.ok(ThemeKit.contrastRatio(vars['--faint'], vars['--surface-panel']) >= 4.5, `${theme.id} faint text`);
      assert.ok(ThemeKit.contrastRatio(vars['--poe-mod-explicit'], vars['--surface-panel']) >= 4.5, `${theme.id} PoE mod colour`);
    } else {
      assert.ok(ThemeKit.contrastRatio(vars['--faint'], vars['--surface-panel']) >= 3.2, `${theme.id} faint text`);
    }
    assert.ok(ThemeKit.contrastRatio(vars['--button-fg'], vars['--button-bg']) >= 4.5, `${theme.id} button contrast`);
    assert.ok(ThemeKit.contrastRatio(resolved.roles.highlight, vars['--surface-panel']) >= 4.2, `${theme.id} highlight`);
    assert.ok(ThemeKit.contrastRatio(vars['--rail-text'], vars['--rail-bg']) >= 7, `${theme.id} rail text`);
    assert.ok(ThemeKit.contrastRatio(vars['--rail-active'], vars['--rail-bg']) >= 4.5, `${theme.id} rail active`);
    const bgLuminance = ThemeKit.luminance(vars['--bg']);
    if (theme.mode === 'light') {
      assert.ok(bgLuminance > 0.55, `${theme.id} is a light theme (luminance ${bgLuminance})`);
      assert.match(vars['--shell-lip'], /rgba\(255, 255, 255/);
    } else {
      assert.ok(bgLuminance < 0.08, `${theme.id} is a dark theme (luminance ${bgLuminance})`);
    }
    assert.match(vars['--shell-bg'], /var\(--glow-1\)/);
  }
  // The reported Samaritan palette is a real white / red / grey theme.
  const samaritan = ThemeKit.resolveTheme('samaritan', {});
  assert.equal(samaritan.vars['--bg'], '#dfddd8');
  assert.equal(samaritan.vars['--highlight'], '#9e3a34');
  assert.equal(samaritan.vars['--button-bg'], '#212225');
  assert.ok(ThemeKit.luminance(samaritan.vars['--surface-panel']) > 0.8);
});

test('matte role overrides blend toward selected palette colours and validate by theme mode', () => {
  // Light palette: Oxblood title, Navy highlight at 50%, Charcoal buttons, Ink text.
  const light = ThemeKit.resolveTheme('samaritan', {
    title: { color: '#7d3a35', intensity: 100 },
    text: { color: '#1b1c1e', intensity: 80 },
    button: { color: '#2b2c2e', intensity: 100 },
    highlight: { color: '#3d4d63', intensity: 50 }
  });
  assert.equal(light.vars['--title'], '#7d3a35');
  assert.equal(light.vars['--button-bg'], '#2b2c2e');
  assert.equal(light.vars['--button-fg'], '#f4f1ea');
  assert.ok(ThemeKit.contrastRatio(light.vars['--button-fg'], light.vars['--button-bg']) >= 4.5);
  assert.equal(
    light.vars['--highlight'],
    ThemeKit.mixHex('#9e3a34', '#3d4d63', 0.5)
  );
  assert.equal(light.vars['--brass'], light.vars['--highlight']);
  assert.equal(light.vars['--text'], ThemeKit.mixHex('#1c1d1f', '#1b1c1e', 0.8));
  assert.match(light.vars['--highlight-soft'], /^rgba\(/);
  assert.match(light.vars['--scroll-thumb'], /^rgba\(/);

  // Dark palette colours are rejected on a light theme, and vice versa.
  const rejected = ThemeKit.resolveTheme('samaritan', {
    title: { color: '#d8d2c6', intensity: 100 },
    highlight: { color: '#b79a68', intensity: 100 }
  });
  assert.deepEqual(rejected.overrides, {});
  assert.equal(rejected.vars['--title'], '#121315');
  assert.equal(rejected.vars['--highlight'], '#9e3a34');

  // Intensity extremes and malformed input.
  const low = ThemeKit.resolveTheme('blue', { highlight: { color: '#b06a4e', intensity: 0 } });
  assert.equal(low.vars['--highlight'], '#a99c80');
  const high = ThemeKit.resolveTheme('blue', { highlight: { color: '#b06a4e', intensity: 500 } });
  assert.equal(high.vars['--highlight'], '#b06a4e');
  assert.deepEqual(ThemeKit.normalizeThemeRoles({ title: { color: 'red', intensity: 100 } }, 'blue'), {});
  assert.deepEqual(
    ThemeKit.normalizeThemeRoles({ title: { color: '#B06A4E', intensity: 63.6 } }, 'blue'),
    { title: { color: '#b06a4e', intensity: 64 } }
  );
  assert.equal(ThemeKit.nearestPaletteColor('samaritan', 'highlight').hex, '#9e3a34');
});

test('Settings renders 16 theme cards and four matte role customisers, with no custom colour picker', () => {
  const html = renderSettings(SETTINGS_FIXTURE);
  const cards = [...html.matchAll(/class="theme-card"[^>]*data-theme="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(cards, ThemeKit.THEMES.map((theme) => theme.id));
  assert.match(html, /Light &amp; paper/);
  assert.match(html, /Dark &amp; ink/);
  assert.match(html, /data-theme="weathered" aria-selected="true"/);
  assert.match(html, /data-theme="blue" aria-selected="false"/);
  assert.match(html, /data-theme="samaritan" aria-selected="false"/);
  assert.match(html, /16 premade matte themes/);
  assert.equal((html.match(/class="theme-role"/g) || []).length, 4);
  for (const role of ['title', 'text', 'button', 'highlight']) {
    assert.match(html, new RegExp(`data-role="${role}"`));
    assert.match(html, new RegExp(`data-role-intensity="${role}"[^>]*disabled`));
  }
  assert.match(html, /data-color="#d8d2c6"/, 'dark palette swatches are rendered for the default theme');
  assert.match(html, /id="theme-roles-reset"[^>]*disabled/);
  assert.match(html, /<details class="appearance-disclosure" id="appearance-disclosure">/, 'Appearance section starts collapsed');
  assert.match(html, /<summary class="appearance-summary">[\s\S]*?16 premade matte themes · optional colour controls[\s\S]*?id="theme-current">Weathered Stone</);
  assert.match(html, /<details class="theme-customizer" id="theme-customizer">/, 'colour customiser starts collapsed');
  assert.match(html, /<summary class="theme-customizer-head">[\s\S]*?Customise colours[\s\S]*?Matte palette \+ intensity for titles, text, buttons and highlights/);
  assert.doesNotMatch(html, /type="color"|theme-custom-row|theme-custom-color|Custom colour/);

  const selected = renderSettings(fixtureWithUi({
    theme: 'samaritan',
    themeRoles: { title: { color: '#7d3a35', intensity: 100 } }
  }));
  assert.match(selected, /data-theme="samaritan" aria-selected="true"/);
  assert.match(selected, /id="theme-current">Samaritan</);
  assert.match(selected, /data-color="#1b1c1e"/, 'light palette swatches are rendered for a light theme');
  assert.match(selected, /data-role="title"[\s\S]*?data-role-color="title" data-color="#7d3a35"[^>]*aria-pressed="true"/);
  assert.match(selected, /value="100" data-role-intensity="title" aria-label="Titles &amp; headings intensity"/);
  assert.match(selected, /data-role-value>#7d3a35</);
  assert.match(selected, /id="theme-roles-reset" type="button" >Reset all</);
  assert.match(selected, /<details class="theme-customizer" id="theme-customizer" open>/, 'existing overrides open the customiser');
  assert.match(selected, /<details class="appearance-disclosure" id="appearance-disclosure">/, 'Appearance itself still starts closed');
  assert.match(selected, /1 custom role · matte palette \+ intensity/);

  const expanded = renderSettings({ ...fixtureWithUi({ theme: 'samaritan' }), appearanceOpen: true });
  assert.match(expanded, /<details class="appearance-disclosure" id="appearance-disclosure" open>/, 'open state survives an in-place re-render');

  // Legacy custom/light selections fall back safely in the UI too.
  const legacy = renderSettings(fixtureWithUi({ theme: 'custom', customColor: '#ff0000' }));
  assert.match(legacy, /data-theme="blue" aria-selected="true"/);
  const legacyLight = renderSettings(fixtureWithUi({ theme: 'light' }));
  assert.match(legacyLight, /data-theme="samaritan" aria-selected="true"/);
});

test('theme source contract: one shared resolver, no custom colour picker, light/dark classes', () => {
  const settings = read('src/main/settings.js');
  const preload = read('src/preload/preload.js');
  const view = read('src/renderer/js/views/settings.js');
  const index = read('src/renderer/index.html');
  const tokens = read('src/renderer/styles/tokens.css');
  const overlayHost = read('src/renderer/js/overlay-host.js');
  const overlayHtml = read('src/renderer/overlay-host.html');
  const main = read('src/main/main.js');
  const priceView = read('src/renderer/js/views/price.js');
  const searchView = read('src/renderer/js/search.js');

  assert.match(settings, /const ThemeKit = require\('\.\.\/shared\/themes\.js'\);/);
  assert.match(settings, /ui: \{ notes: '', lastView: 'mini', theme: ThemeKit\.DEFAULT_THEME, themeRoles: \{\}, lensPlacement: 1, showLens: true \}/);
  assert.match(settings, /ThemeKit\.THEME_IDS\.includes\(patch\.ui\.theme\)/);
  assert.match(settings, /cache\.ui\.theme = ThemeKit\.migrateThemeId\(cache\.ui\?\.theme\);/);
  assert.match(settings, /cache\.ui\.themeRoles = ThemeKit\.normalizeThemeRoles\(cache\.ui\?\.themeRoles, cache\.ui\.theme\);/);
  assert.match(settings, /if \(themeChanged && !rolesProvided\) cache\.ui\.themeRoles = \{\};/);
  assert.match(settings, /delete cache\.ui\.customColor;/);
  assert.doesNotMatch(settings, /const THEMES =|normalizeThemeColor|customColor: '#/);

  assert.match(preload, /const resolved = state\?\.theme;/);
  assert.match(preload, /root\.dataset\.theme = resolved\.id;/);
  assert.match(preload, /root\.dataset\.mode = resolved\.mode;/);
  assert.match(preload, /root\.style\.colorScheme = resolved\.mode;/);
  assert.match(preload, /for \(const \[name, value\] of Object\.entries\(resolved\.vars\)\) root\.style\.setProperty\(name, value\);/);
  assert.match(preload, /document\.body\.classList\.toggle\('theme-light', resolved\.mode === 'light'\);/);
  assert.match(preload, /document\.body\.classList\.toggle\('theme-dark', resolved\.mode === 'dark'\);/);
  assert.match(preload, /ipcRenderer\.on\('nyxih:state', \(_event, state\) => applyTheme\(state\)\);/);
  assert.doesNotMatch(preload, /customThemeVars|CUSTOM_COLOR_DEFAULT|const THEMES =/);
  assert.doesNotMatch(preload, /require\('\.\.\/shared\/themes\.js'\)/, 'sandboxed preload receives the resolved theme in state');

  assert.match(view, /const ThemeKit = globalThis\.NyxihThemes;/);
  assert.match(view, /ThemeKit\.resolveTheme\(theme\.id, roleDraft\)/);
  assert.match(view, /ctx\.save\(\{ ui: \{ theme: nextTheme, themeRoles: \{\} \} \}\)/);
  assert.match(view, /ctx\.save\(\{ ui: \{ themeRoles: roles \} \}\)/);
  assert.match(view, /data-role-intensity/);
  assert.match(view, /data-theme/);
  assert.match(view, /<details class="theme-customizer" id="theme-customizer"/);
  assert.match(view, /<details class="appearance-disclosure" id="appearance-disclosure"/);
  assert.match(view, /const appearanceOpen = Boolean\(ctx\.appearanceOpen\);/);
  assert.match(view, /appearanceDetails\.addEventListener\('toggle'/);
  assert.match(view, /data-theme-customizer-summary/);
  assert.match(view, /if \(customizer\) customizer\.open = false;/);
  assert.doesNotMatch(view, /type="color"|customColor|normalizeCustomColor|CUSTOM_COLOR_DEFAULT/);

  assert.ok(index.indexOf('../shared/themes.js') > 0, 'index loads the shared theme catalogue');
  assert.ok(index.indexOf('../shared/themes.js') < index.indexOf('./js/app.js'), 'catalogue loads before app');
  assert.match(tokens, /--title: #e5e1d8;/);
  assert.match(tokens, /--button-bg: #476c90;/);
  assert.match(tokens, /--highlight: #a99c80;/);
  assert.doesNotMatch(tokens, /brand-rule-filter|filter:\s*grayscale/, 'brand divider is never filtered');
  assert.doesNotMatch(read('src/shared/themes.js'), /brand-rule-filter/, 'no theme filters the brand divider');
  assert.match(tokens, /\.brand-rule \{/);
  assert.doesNotMatch(tokens, /\.theme-(?:brass|wraeclast|amethyst|graphite|light|ivory)\b/, 'no dead per-theme token blocks');
  assert.match(overlayHost, /body\.classList\.add\(`theme-\$\{theme\}`, `theme-\$\{mode\}`\)/);
  assert.match(overlayHost, /for \(const \[name, value\] of Object\.entries\(resolved\.vars\)\) body\.style\.setProperty\(name, value\);/);
  assert.match(overlayHtml, /<script src="\.\.\/shared\/themes\.js"><\/script>/);
  assert.match(main, /theme: \(\(\) => \{[\s\S]*?ThemeKit\.resolveTheme\(ui\.theme, ui\.themeRoles\)/);
  assert.match(read('src/renderer/js/app.js'), /if \(name === 'settings'\) ctx\.appearanceOpen = false;/);
  assert.doesNotMatch(priceView, /#8080ff|#b0d8e8|#c8a86a/);
  assert.doesNotMatch(searchView, /#8080ff|#b0d8e8|#c8a86a/);
  assert.match(priceView, /'var\(--poe-mod-explicit\)'/);
  assert.match(searchView, /const RUNE_CYAN = 'var\(--poe-mod-rune\)';/);

  // Every themed renderer surface still loads tokens.css.
  for (const file of [
    'index.html', 'compare.html', 'services.html', 'search.html', 'regex-builder.html',
    'regex-palette.html', 'price.html', 'tasks.html', 'timer.html', 'note.html',
    'market.html', 'market-favorites.html', 'icon.html', 'live-popup.html', 'incoming-request.html',
    'atlas.html'
  ]) {
    assert.match(read(`src/renderer/${file}`), /styles\/tokens\.css/, `${file} loads shared tokens`);
  }
});

test('Farming Plans and its Quick Viewer receive live theme broadcasts and repaint their chrome and canvas', () => {
  const main = read('src/main/main.js');
  const atlasCss = read('src/renderer/styles/atlas.css');
  const atlasJs = read('src/renderer/js/atlas.js');
  const live = main.match(/function liveWindows\(\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.ok(live, 'live window list exists');
  assert.match(live, /\batlasWindow\b/, 'editor receives shared state/theme broadcasts');
  assert.match(live, /\batlasViewerWindow\b/, 'Quick Viewer receives shared state/theme broadcasts');
  const nativeBackgrounds = main.match(/function applyNativeThemeBackgrounds\(\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.ok(nativeBackgrounds, 'native theme background updater exists');
  assert.match(nativeBackgrounds, /\batlasWindow\b/);
  assert.match(nativeBackgrounds, /\batlasViewerWindow\b/);
  assert.match(main, /const sent = new Set\(\);/);
  assert.match(main, /sent\.has\(win\.webContents\.id\)/);
  assert.match(atlasCss, /--atlas-sheet: color-mix\(in srgb, var\(--surface-panel\) 84%, var\(--surface-bottom\)\);/);
  assert.match(atlasCss, /body\.atlas-body\.theme-light \{/);
  assert.match(atlasJs, /getComputedStyle\(document\.body\)/);
  assert.match(atlasJs, /bg\.addColorStop\(0, colors\.top\)/);
  assert.match(atlasJs, /ctx\.strokeStyle = colors\.info/);
  assert.match(atlasJs, /window\.nyxih\.onState\?\.\(\(\) => scheduleDraw\(\)\)/);
});

test('opaque panel shells use one square outer edge; transparent panels keep rounded shells', () => {
  const style = (file) => read(`src/renderer/styles/${file}`);
  const square = [
    ['src/renderer/styles/base.css', '.shell'],
    ['src/renderer/styles/search.css', '.search-shell'],
    ['src/renderer/styles/services.css', '.services-shell'],
    ['src/renderer/styles/market.css', '.market-shell'],
    ['src/renderer/styles/windows.css', '.popup-shell'],
    ['src/renderer/styles/timer.css', '.timer-shell'],
    ['src/renderer/styles/regex-builder.css', '.rb-shell']
  ];
  for (const [file, selector] of square) {
    const source = read(file);
    const block = source.match(new RegExp(`\\${selector} \\{[\\s\\S]*?\\n\\}`));
    assert.ok(block, `${selector} block exists in ${file}`);
    assert.match(block[0], /border-radius:\s*0;/, `${selector} is square (no backing corner behind it)`);
  }
  assert.match(read('src/renderer/regex-palette.html'), /\.palette \{[\s\S]*?border-radius: 0;/);
  assert.match(read('src/renderer/market-favorites.html'), /\.fav-shell \{[^}]*border-radius: 0;/);
  // Transparent windows rely on real alpha and keep their rounded shells.
  assert.match(style('compare.css'), /\.compare-shell \{[\s\S]*?border-radius: 12px;/);
  assert.match(style('tasks.css'), /\.tasks-shell \{[\s\S]*?border-radius: 12px;/);
  // The native window-region experiment drew black borders on Windows and was
  // reverted; only the lens keeps its intentional circular native shape.
  const windowJs = read('src/main/window.js');
  assert.doesNotMatch(windowJs, /shapeWindowToShell|window-shape|window-shape\.js/);
  assert.match(windowJs, /win\.setShape\(lensShape\(ICON_SIZE\)\)/);
  assert.equal(fs.existsSync(new URL('../src/main/window-shape.js', import.meta.url)), false);
});
