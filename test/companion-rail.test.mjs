import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const index = fs.readFileSync(new URL('../src/renderer/index.html', import.meta.url), 'utf8');

test('Companion rail settings uses a standard gear icon, not slider switches', () => {
  const symbol = index.match(/<symbol id="i-settings"[\s\S]*?<\/symbol>/)?.[0] || '';
  assert.match(symbol, /<circle cx="12" cy="12" r="3"/);
  assert.match(symbol, /a2 2 0 0 0-2-2z/);
  assert.doesNotMatch(symbol, /M4 7h16|M4 17h16|r="2\.4"/, 'no old two-slider glyph');
  const settingsButton = index.match(/<button[^>]*data-view="settings"[\s\S]*?<\/button>/)?.[0] || '';
  assert.match(settingsButton, /<use href="#i-settings"/);
  assert.match(settingsButton, /title="Settings"/);
});
