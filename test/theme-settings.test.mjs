import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ThemeKit = require('../src/shared/themes.js');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-theme-settings-'));
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === 'electron') {
    return {
      app: {
        getPath: (name) => path.join(temp, name === 'userData' ? 'userData' : name),
        getVersion: () => '0.110.0'
      },
      shell: { openPath: async () => '' },
      clipboard: { readText: () => '', writeText: () => {} }
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const settings = await import('../src/main/settings.js');

test.after(() => {
  Module._load = originalLoad;
  fs.rmSync(temp, { recursive: true, force: true });
});

test('settings default to the shared theme catalogue and migrate legacy custom/light selections', () => {
  const defaults = settings.DEFAULTS.ui;
  assert.equal(defaults.theme, ThemeKit.DEFAULT_THEME);
  assert.deepEqual(defaults.themeRoles, {});
  assert.equal('customColor' in defaults, false);

  const file = settings.settingsPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({
      ui: {
        theme: 'light',
        customColor: '#ff00ff',
        themeRoles: { title: { color: '#7d3a35', intensity: 140 }, text: { color: '#d8d2c6', intensity: 100 } }
      }
    })
  );
  settings.reset();
  // reset() writes defaults; write the legacy file again to exercise load().
  fs.writeFileSync(
    file,
    JSON.stringify({
      ui: {
        theme: 'light',
        customColor: '#ff00ff',
        themeRoles: { title: { color: '#7d3a35', intensity: 140 }, text: { color: '#d8d2c6', intensity: 100 } }
      }
    })
  );
  // settings caches its state; update() reads the cache, so load migration is
  // exercised through a fresh child process instead of trying to clear the cache.
  const script = `
    const Module = require('node:module');
    const original = Module._load;
    Module._load = function (request, parent, isMain) {
      if (request === 'electron') return { app: { getPath: () => ${JSON.stringify(path.dirname(file))}, getVersion: () => '0.110.0' } };
      return original.call(this, request, parent, isMain);
    };
    const settings = require(${JSON.stringify(path.join(process.cwd(), 'src/main/settings.js'))});
    const ui = settings.get().ui;
    process.stdout.write(JSON.stringify(ui));
  `;
  const out = require('node:child_process').execFileSync(process.execPath, ['-e', script], {
    cwd: process.cwd(),
    encoding: 'utf8'
  });
  const migrated = JSON.parse(out);
  assert.equal(migrated.theme, 'samaritan');
  assert.equal('customColor' in migrated, false);
  assert.deepEqual(migrated.themeRoles, { title: { color: '#7d3a35', intensity: 100 } }, 'valid light palette role survives; wrong-mode and invalid entries are dropped');
});

test('updating theme clears role overrides unless supplied; themeRoles validates palette and intensity', () => {
  // Start from a clean theme.
  settings.update({ ui: { theme: 'samaritan', themeRoles: {} } });
  assert.deepEqual(settings.get().ui.themeRoles, {});

  settings.update({
    ui: {
      themeRoles: {
        title: { color: '#7d3a35', intensity: 80 },
        highlight: { color: '#3d4d63', intensity: 61.8 },
        button: { color: '#2b2c2e', intensity: 100 },
        bogus: { color: '#1b1c1e', intensity: 100 }
      }
    }
  });
  assert.deepEqual(settings.get().ui.themeRoles, {
    title: { color: '#7d3a35', intensity: 80 },
    highlight: { color: '#3d4d63', intensity: 62 },
    button: { color: '#2b2c2e', intensity: 100 }
  });

  // A dark-palette colour is rejected while on a light theme.
  settings.update({ ui: { themeRoles: { text: { color: '#d8d2c6', intensity: 100 } } } });
  assert.deepEqual(settings.get().ui.themeRoles, {});

  // Switching theme without explicit roles clears them.
  settings.update({ ui: { themeRoles: { title: { color: '#7d3a35', intensity: 100 } } } });
  assert.ok(settings.get().ui.themeRoles.title);
  settings.update({ ui: { theme: 'noir' } });
  assert.equal(settings.get().ui.theme, 'noir');
  assert.deepEqual(settings.get().ui.themeRoles, {});

  // Dark palette roles now work and survive a same-theme save.
  settings.update({ ui: { themeRoles: { highlight: { color: '#b06a4e', intensity: 45 } } } });
  assert.deepEqual(settings.get().ui.themeRoles, { highlight: { color: '#b06a4e', intensity: 45 } });
  settings.update({ ui: { themeRoles: {} } });
  assert.deepEqual(settings.get().ui.themeRoles, {});

  // Invalid theme names are ignored; legacy names are not accepted as patches.
  settings.update({ ui: { theme: 'custom' } });
  assert.equal(settings.get().ui.theme, 'noir');
  settings.update({ ui: { theme: 'wine' } });
  assert.equal(settings.get().ui.theme, 'wine');
  assert.equal('customColor' in settings.get().ui, false);
});
