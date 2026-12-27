import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ThemeKit = require('../src/shared/themes.js');
globalThis.NyxihThemes = ThemeKit;

const { render: renderSettings } = await import('../src/renderer/js/views/settings.js');
const { render: renderCustomHotkeys } = await import('../src/renderer/js/views/custom-hotkeys.js');
const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

const customHotkeys = [
  { id: 'ch_1', name: 'Hideout <script>', command: '/hideout', accelerator: 'Alt+H' },
  { id: 'ch_2', name: 'Remaining', command: '/remaining', accelerator: '' }
];

function fixture() {
  return {
    state: {
      settings: {
        gameProfile: 'poe2',
        gameProfileAuto: true,
        ui: {},
        trade: { restoreClipboard: true, hideOnBlur: true },
        libraryPath: '',
        hotkeys: {
          refresh: 'Control+Shift+R',
          priceCheck: 'Alt+Q',
          toggleGuide: 'Control+Shift+G'
        },
        customHotkeys
      },
      hotkeyFailures: [
        { action: 'priceCheck', error: 'already in use' },
        { action: 'custom:ch_2', error: 'already in use' }
      ],
      gameWatch: {},
      version: '1.0.1299',
      electron: '45.0.0'
    },
    capturing: null,
    customCapturing: 'ch_1'
  };
}

test('Settings embeds only a Change hotkeys handoff to the dedicated Companion view', () => {
  const html = renderSettings(fixture());
  assert.match(html, /<button class="btn btn-brass" type="button" id="open-hotkeys" data-open-hotkeys>Change hotkeys<\/button>/);
  assert.equal((html.match(/data-rebind=/g) || []).length, 0, 'no built-in hotkey controls in Settings');
  assert.equal((html.match(/data-custom-(?:capture|edit|remove)=/g) || []).length, 0, 'no custom hotkey controls in Settings');
  assert.equal((html.match(/class="hotkey-list"/g) || []).length, 0, 'no embedded hotkey list in Settings');
  assert.equal((html.match(/id="custom-(?:name|command|add)"/g) || []).length, 0, 'no add editor in Settings');
  assert.equal((html.match(/id="(?:built-in|custom)-hotkeys-card"/g) || []).length, 0, 'no hotkey cards in Settings');

  const source = read('src/renderer/js/views/settings.js');
  assert.match(
    source,
    /panel\.querySelector\('#open-hotkeys'\)\?\.addEventListener\('click', \(\) => ctx\.setView\?\.\('custom-hotkeys'\)\);/
  );
  assert.doesNotMatch(source, /data-rebind|data-custom-capture|startCapture\(|hotkey-list|hotkey-row|customHotkeys/);
});

test('the dedicated view owns built-in and custom controls, capture state, failures and escaping', () => {
  const html = renderCustomHotkeys(fixture());
  assert.match(html, /id="custom-hotkeys-card"/);
  assert.match(html, /class="eyebrow">Custom chat commands</);
  assert.match(html, /<span class="chip">2\/20<\/span>/);
  assert.match(html, /id="built-in-hotkeys-card"/);
  assert.match(html, /class="eyebrow">Built-in hotkeys</);

  assert.equal((html.match(/data-rebind="/g) || []).length, 3);
  assert.match(html, /data-builtin-hotkey="refresh"/);
  assert.match(html, /data-rebind="priceCheck"[^>]*>Change<\/button>/);
  assert.match(html, /Price check item[\s\S]*?already in use/);

  assert.match(html, /data-hotkey-id="ch_1"/);
  assert.match(html, /data-custom-capture="ch_1"/);
  assert.match(html, /press keys…/);
  assert.match(html, /data-custom-edit="ch_1"/);
  assert.match(html, /data-custom-remove="ch_1"/);
  assert.match(html, /data-custom-capture="ch_2"/);
  assert.match(html, /Remaining[\s\S]*?already in use/);
  assert.match(html, /Not set/);
  assert.match(html, /id="custom-name"/);
  assert.match(html, /id="custom-command"/);
  assert.match(html, /id="custom-add"/);

  assert.match(html, /Hideout &lt;script&gt;/);
  assert.doesNotMatch(html, /Hideout <script>/);
  assert.match(html, /Press Change, then the keys\.[\s\S]*?left &quot;Not set&quot;|Press Change, then the keys\.[\s\S]*?left "Not set"/);

  const source = read('src/renderer/js/views/custom-hotkeys.js');
  assert.match(source, /panel\.querySelectorAll\('\[data-rebind\]'\)\.forEach/);
  assert.match(source, /ctx\.startCapture\(button\.dataset\.rebind\)/);
  assert.match(source, /ctx\.startCustomCapture\(button\.dataset\.customCapture\)/);
  assert.match(source, /await ctx\.save\(\{ customHotkeys: entries \}\);/);
  assert.match(source, /Hotkey added\. Set a key combination\./);
  assert.match(source, /CUSTOM_HOTKEY_LIMIT = 20/);
});

test('the custom hotkey view enforces the 20-item limit in its editor', () => {
  const ctx = fixture();
  ctx.state.settings.customHotkeys = Array.from({ length: 20 }, (_, index) => ({
    id: `ch_${index}`,
    name: `Command ${index}`,
    command: `/command-${index}`,
    accelerator: ''
  }));
  const html = renderCustomHotkeys(ctx);
  assert.match(html, /<span class="chip">20\/20<\/span>/);
  assert.match(html, /id="custom-add" disabled>Add<\/button>/);

  const source = read('src/renderer/js/views/custom-hotkeys.js');
  assert.match(
    source,
    /if \(current\.length >= CUSTOM_HOTKEY_LIMIT\) \{\s*ctx\.toast\?\.\(`You can have up to \$\{CUSTOM_HOTKEY_LIMIT\} custom hotkeys\. Remove one first\.`, 'error'\);\s*return;/
  );
  assert.doesNotMatch(source, /slice\(0, 19\)/, 'adding at the limit must not silently replace the last saved hotkey');
});

test('Custom hotkeys stays a discoverable Companion rail view', () => {
  const index = read('src/renderer/index.html');
  const app = read('src/renderer/js/app.js');
  const mainSettings = read('src/main/settings.js');
  assert.match(
    index,
    /<button class="rail-btn" data-view="custom-hotkeys" title="Custom hotkeys" aria-label="Custom hotkeys">/
  );
  assert.match(index, /data-view-panel="custom-hotkeys" id="view-custom-hotkeys"/);
  assert.ok(
    index.indexOf('data-view="custom-hotkeys"') < index.indexOf('data-view="settings"'),
    'the hotkeys rail entry is discoverable above Settings'
  );
  assert.match(app, /'custom-hotkeys': customHotkeysView/);
  assert.match(app, /'custom-hotkeys': 'Custom hotkeys'/);
  assert.match(app, /'custom-hotkeys': document\.getElementById\('view-custom-hotkeys'\)/);
  assert.match(
    app,
    /button\.addEventListener\('click', \(\) => setView\(button\.dataset\.view\)\)/
  );
  assert.match(mainSettings, /\['feed',[^\]]*'custom-hotkeys', 'settings'\]/);

  const bundle = read('src/renderer/js/overlay-bundles.js');
  const generated = { self: {} };
  vm.runInNewContext(bundle, generated);
  assert.match(
    generated.self.__NYXIH_BUNDLES.companion.body,
    /id="view-custom-hotkeys"/,
    'the generated Companion shell keeps the rail view panel'
  );
});
