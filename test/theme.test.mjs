import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const { render: renderSettings } = await import('../src/renderer/js/views/settings.js');

const THEMES = ['blue', 'brass', 'wraeclast', 'amethyst', 'graphite', 'custom'];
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
    version: '0.109.0',
    electron: '35.0.0'
  },
  capturing: null
};

test('the six window themes are one list across settings, preload and the Appearance picker', () => {
  const settings = read('src/main/settings.js');
  const preload = read('src/preload/preload.js');
  const view = read('src/renderer/js/views/settings.js');
  const tokens = read('src/renderer/styles/tokens.css');

  // One canonical list, including Amethyst (replaces Ivory) and the custom
  // colour theme. It must not drift between main-process validation, preload
  // application and the Settings UI.
  const themeList = `const THEMES = ${JSON.stringify(THEMES).replace(/"/g, "'").replace(/,/g, ', ')};`;
  assert.ok(settings.includes(themeList), 'main settings validation uses the current theme list');
  assert.ok(preload.includes(themeList), 'preload theme application uses the current theme list');
  assert.ok(view.includes(themeList), 'Settings Appearance picker uses the current theme list');
  assert.equal((settings.match(/const THEMES =/g) || []).length, 1, 'settings.js defines THEMES once');
  assert.equal((preload.match(/const THEMES =/g) || []).length, 1, 'preload.js defines THEMES once');
  assert.equal((view.match(/const THEMES =/g) || []).length, 1, 'views/settings.js defines THEMES once');

  // No removed light/Ivory option survives in any of the three places.
  assert.doesNotMatch(settings, /'light'|'ivory'/i, 'settings validation no longer accepts light/ivory');
  assert.doesNotMatch(preload, /'light'|'ivory'/i, 'preload no longer applies light/ivory');
  assert.doesNotMatch(view, /data-theme="(?:light|ivory)"/i, 'no light/ivory picker button');
  assert.doesNotMatch(view, />\s*(?:Ivory|Light)\s*</i, 'no Ivory/Light picker label');
  assert.match(view, /All themes are dark\./, 'Appearance copy says every theme is dark');

  // Default (blue) + validation + Ivory migration + custom colour normalisation.
  assert.match(settings, /ui: \{ notes: '', lastView: 'mini', theme: 'blue', customColor: '#b79a68', lensPlacement: 1 \}/);
  assert.match(settings, /if \(THEMES\.includes\(patch\.ui\.theme\)\) \{[\s\S]*?ui\.theme = patch\.ui\.theme;/);
  assert.match(
    settings,
    /if \(!THEMES\.includes\(cache\.ui\?\.theme\)\) cache\.ui\.theme = 'blue';/,
    'a stored Ivory/light theme migrates to the blue default'
  );
  assert.match(settings, /const THEMES = \[[\s\S]*?'custom'\];\r?\n\r?\nfunction normalizeThemeColor/);
  assert.match(settings, /function normalizeThemeColor\(value, fallback = '#b79a68'\)/);
  assert.match(settings, /if \(\/\^#\[0-9a-f\]\{6\}\$\/i\.test\(text\)\) return text\.toLowerCase\(\);/);
  assert.match(settings, /if \(\/\^#\[0-9a-f\]\{3\}\$\/i\.test\(text\)\)/);
  assert.match(settings, /cache\.ui\.customColor = normalizeThemeColor\(cache\.ui\?\.customColor, DEFAULTS\.ui\.customColor\);/);

  // Tokens: blue is the :root default; every other built-in theme is a class.
  assert.match(tokens, /:root \{[\s\S]*?--brass: #b79a68;[\s\S]*?--danger: #d97070;/);
  assert.match(tokens, /--bg: #07080a;/, 'the default palette is the dark Nyxih blue');
  for (const theme of ['brass', 'wraeclast', 'amethyst', 'graphite']) {
    assert.match(tokens, new RegExp(`\\.theme-${theme} \\{[\\s\\S]*?--bg:`), `.theme-${theme} overrides the dark palette`);
  }
  assert.doesNotMatch(tokens, /\.theme-light\b|\.theme-ivory\b|\.theme-blue\b/, 'no light/ivory tokens; blue is :root');
  assert.match(tokens, /\.theme-amethyst \{[\s\S]*?--bg: #08070b;/, 'Amethyst is the deep-violet dark palette the smoke test asserts');
  assert.match(tokens, /Amethyst — deep violet dusk with a lilac accent/);
  assert.match(tokens, /Graphite — layered neutral greys, cool silver accent/);

  // Appearance picker: six buttons in order, custom colour row + reset, and
  // the selected theme (and only custom) is marked/hidden correctly.
  const html = renderSettings(SETTINGS_FIXTURE);
  const labels = [...html.matchAll(/data-theme="([^"]+)"[^>]*>([^<]+)</g)].map((match) => [match[1], match[2]]);
  assert.deepEqual(labels, [
    ['blue', 'Nyxih blue'],
    ['brass', 'Warm brass'],
    ['wraeclast', 'Wraeclast'],
    ['amethyst', 'Amethyst'],
    ['graphite', 'Graphite'],
    ['custom', 'Custom colour']
  ]);
  assert.match(html, /id="theme-custom-row" hidden/, 'custom colour row is hidden unless custom is selected');
  assert.match(html, /id="theme-custom-color"[^>]*value="#b79a68"/, 'custom colour defaults to the brass accent');
  assert.match(html, /id="theme-custom-reset"/, 'custom colour has a reset control');
  assert.match(html, /data-theme="blue" aria-selected="true"/, 'blue is selected by default');
  assert.match(html, /data-theme="amethyst" aria-selected="false"/);

  const customCtx = {
    ...SETTINGS_FIXTURE,
    state: { ...SETTINGS_FIXTURE.state, settings: { ...SETTINGS_FIXTURE.state.settings, ui: { theme: 'custom', customColor: '#7C5CFF' } } }
  };
  const customHtml = renderSettings(customCtx);
  assert.match(customHtml, /data-theme="custom" aria-selected="true"/, 'custom is selected when stored');
  assert.match(customHtml, /id="theme-custom-row">/, 'custom colour row is visible for the custom theme');
  assert.match(customHtml, /id="theme-custom-color"[^>]*value="#7c5cff"/, 'custom colour is normalised to lowercase hex');
  assert.match(customHtml, /id="theme-custom-hex">#7c5cff</);

  const amethystHtml = renderSettings({
    ...SETTINGS_FIXTURE,
    state: { ...SETTINGS_FIXTURE.state, settings: { ...SETTINGS_FIXTURE.state.settings, ui: { theme: 'amethyst' } } }
  });
  assert.match(amethystHtml, /data-theme="amethyst" aria-selected="true"/);
  assert.match(amethystHtml, /id="theme-custom-row" hidden/);

  // Selecting a theme or the custom colour is persisted through those exact
  // save payloads; a queued colour save must not pull a theme switch back to custom.
  assert.match(view, /save\(\{ ui: \{ theme \} \}\)/);
  assert.match(view, /save\(\{ ui: \{ theme: 'custom', customColor: color \} \}\)/);
  assert.match(view, /A queued colour save must never land after a theme switch and pull the/);
  assert.match(view, /ctx\.save\(\{ ui: \{ theme: 'custom', customColor: color \} \}\)|saveCustomColor/);
  assert.match(view, /aria-selected/);
  assert.match(view, /customRow\.hidden = applied !== 'custom'/);
  assert.match(view, /if \(customColorInput && customColorInput\.value !== color\) customColorInput\.value = color/);
  assert.match(view, /function normalizeCustomColor\(value\) \{/);
  assert.match(view, /if \(\/\^#\[0-9a-f\]\{3\}\$\/i\.test\(text\)\)/);
});

test('Compare and the other panels consume shared theme tokens and no light-theme CSS remains', () => {
  const tokens = read('src/renderer/styles/tokens.css');
  const compareHtml = read('src/renderer/compare.html');
  const compareCss = read('src/renderer/styles/compare.css');
  const preload = read('src/preload/preload.js');

  // Compare loads the shared tokens before its own rules and draws every
  // surface from them, so it follows blue/brass/wraeclast/amethyst/graphite/custom.
  assert.ok(compareHtml.indexOf('./styles/tokens.css') > 0);
  assert.ok(compareHtml.indexOf('./styles/tokens.css') < compareHtml.indexOf('./styles/compare.css'));
  assert.ok(compareHtml.indexOf('./styles/base.css') > compareHtml.indexOf('./styles/tokens.css'));
  for (const token of ['var(--glass)', 'var(--surface-glow)', 'var(--stroke-strong)', 'var(--surface-deep)', 'var(--text)', 'var(--muted)', 'var(--brass)', 'var(--good)', 'var(--danger)']) {
    assert.ok(compareCss.includes(token), `compare.css uses ${token}`);
  }
  assert.doesNotMatch(compareCss, /\.theme-(?:light|ivory)\b/, 'Compare has no dead light/ivory overrides');

  // Every themed renderer surface loads tokens.css; only the explicit DOM-host
  // experiment and the standalone update splash do not.
  for (const file of [
    'index.html', 'compare.html', 'services.html', 'search.html', 'regex-builder.html',
    'regex-palette.html', 'price.html', 'tasks.html', 'timer.html', 'note.html',
    'market.html', 'market-favorites.html', 'icon.html', 'live-popup.html', 'incoming-request.html'
  ]) {
    assert.match(read(`src/renderer/${file}`), /styles\/tokens\.css/, `${file} loads the shared theme tokens`);
  }

  // Preload applies the stored theme to every window: body class (used by the
  // token overrides), html data-theme, and the generated custom-colour palette.
  assert.match(preload, /function applyTheme\(state\)/);
  assert.match(preload, /const theme = THEMES\.includes\(requested\) \? requested : 'blue';/);
  assert.match(preload, /const customVars = theme === 'custom' \? customThemeVars\(customColor\) : null;/);
  assert.match(preload, /root\.dataset\.theme = theme;/);
  assert.match(preload, /for \(const name of THEMES\) document\.body\.classList\.toggle\(`theme-\$\{name\}`, name === theme\);/);
  assert.match(preload, /for \(const name of CUSTOM_VARS\) root\.style\.removeProperty\(name\);/);
  assert.match(preload, /ipcRenderer\.invoke\('nyxih:get-state'\)\.then\(applyTheme\)\.catch\(\(\) => \{\}\);/);
  assert.match(preload, /ipcRenderer\.on\('nyxih:state', \(_event, state\) => applyTheme\(state\)\);/);
  assert.match(preload, /'--glass': cssHsl\(/, 'custom colour builds a dark glass surface from the picked hue');
  assert.match(preload, /'--brass': cssHsl\(h, accentSat, accentL\)/, 'custom colour drives the accent');
  assert.match(preload, /'--text': cssHsl\(h, 0\.1, 0\.86\)/, 'custom colour keeps light text on a dark background');
  // Dark-surface guard: near-black background regardless of the picked colour.
  assert.match(preload, /'--bg': cssHsl\(h, surfSat \* 0\.55, 0\.045\)/);

  // No source stylesheet carries a dead light-theme block now that Ivory is gone.
  const stylesDir = new URL('../src/renderer/styles/', import.meta.url);
  const cssFiles = fs.readdirSync(stylesDir).filter((name) => name.endsWith('.css'));
  assert.ok(cssFiles.length >= 10, 'style sheets are present');
  for (const name of cssFiles) {
    const source = fs.readFileSync(new URL(`../src/renderer/styles/${name}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\.theme-(?:light|ivory)\b/, `${name} has no dead light/ivory rules`);
  }
  // The only mention of "Ivory" in the theme code is the migration comment.
  const settings = read('src/main/settings.js');
  const ivoryMentions = [...settings.matchAll(/ivory/gi)];
  assert.equal(ivoryMentions.length, 1, 'ivory only survives as the migration comment');
  assert.match(settings, /\/\/ Ivory was removed in favour of the dark Amethyst theme \+ custom colour;/);
});
