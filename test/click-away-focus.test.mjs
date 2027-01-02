import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('dismissing Price Check from an outside click never pulls focus back to the game', () => {
  const source = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const closeStart = source.indexOf('function closePrice(');
  assert.ok(closeStart >= 0);
  const closeBlock = source.slice(closeStart, source.indexOf('/* ---------------- regex palette', closeStart));
  assert.match(source, /function closePrice\(\{ refocusGame = true \} = \{\}\)/);
  assert.match(closeBlock, /if \(refocusGame && gameRunning && !gameFocused && externalFocusHold === 0\)/);

  const outsideIndex = source.indexOf("writeOverlayDebug({ event: 'mousedown-outside' })");
  assert.ok(outsideIndex > 0);
  const outsideBlock = source.slice(outsideIndex, outsideIndex + 3000);
  assert.match(outsideBlock, /if \(hideOnBlur !== false\) closePrice\(\{ refocusGame: false \}\);/);
  assert.match(outsideBlock, /hideCompanion\(\{ refocusGame: false \}\);/);
  assert.doesNotMatch(outsideBlock, /closePrice\(\)/);
});
