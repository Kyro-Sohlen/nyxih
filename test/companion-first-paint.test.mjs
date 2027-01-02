import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('showing the hidden companion repaints its transparent surface to avoid a stale clipped first frame', () => {
  const source = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const start = source.indexOf('function presentCompanion()');
  assert.ok(start >= 0);
  const block = source.slice(start, source.indexOf('function overlayVisible()', start));
  assert.match(source, /function repaintCompanion\(\)[\s\S]*?companionWindow\.webContents\.invalidate\(\)/);
  assert.match(block, /repaintCompanion\(\);\s*revealWindow\(companionWindow, \{ focus: false \}\);\s*for \(const delay of \[40, 160, 420\]\) setTimeout\(repaintCompanion, delay\);/);
  assert.doesNotMatch(block, /\.moveTop\(|\.focus\(/);
});
