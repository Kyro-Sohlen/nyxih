import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { placeWindow, centeredWindow } = require('../src/main/window-placement.js');

const secondary = { x: -1920, y: 0, width: 1920, height: 1032 };

test('fallback offsets are relative to a negative-x secondary display', () => {
  // Cursor on the secondary display, stored position on the primary: the icon
  // fallback must land at -1920 + 16 = -1904, not -1920 + (-1920 + 16) = -3824.
  assert.deepEqual(
    placeWindow({
      x: 46,
      y: 340,
      width: 56,
      height: 56,
      area: secondary,
      sameDisplay: false,
      fallback: (area) => ({ x: 16, y: Math.round((area.height - 56) / 2) })
    }),
    { x: -1904, y: 488 }
  );
  assert.deepEqual(
    placeWindow({
      width: 376,
      height: 188,
      area: secondary,
      sameDisplay: false,
      fallback: (area) => ({ x: 12, y: Math.round(area.height * 0.22) })
    }),
    { x: -1908, y: 227 }
  );
});

test('first-use centering lands in the middle of the active work area', () => {
  const primary = { x: 0, y: 0, width: 1920, height: 1040 };
  assert.deepEqual(centeredWindow({ width: 520, height: 840, area: primary }), {
    x: 700,
    y: 100
  });
  assert.deepEqual(centeredWindow({ width: 520, height: 840, area: secondary }), {
    x: -1920 + 700,
    y: 96
  });
  // A window larger than the work area keeps the work-area origin.
  assert.deepEqual(centeredWindow({ width: 2400, height: 1200, area: primary }), { x: 0, y: 0 });
});

test('default offsets and centered fallbacks stay on the target display', () => {
  assert.deepEqual(
    placeWindow({ width: 300, height: 200, area: secondary, sameDisplay: false }),
    { x: -1920 + 24, y: 48 }
  );
  assert.deepEqual(
    placeWindow({
      x: 100,
      y: 100,
      width: 1400,
      height: 900,
      area: secondary,
      sameDisplay: false,
      fallback: (area) => ({
        x: Math.round((area.width - 1400) / 2),
        y: Math.round((area.height - 900) / 2)
      })
    }),
    { x: -1920 + 260, y: 66 }
  );
});

test('same-display stored coordinates are clamped, not offset again', () => {
  assert.deepEqual(
    placeWindow({ x: -1000, y: 100, width: 400, height: 300, area: secondary, sameDisplay: true }),
    { x: -1000, y: 100 }
  );
  assert.deepEqual(
    placeWindow({ x: -5000, y: 2000, width: 400, height: 300, area: secondary, sameDisplay: true }),
    { x: -1920, y: 732 }
  );
});

test('window fallbacks stay relative to the display work area', () => {
  const windowSrc = fs.readFileSync(new URL('../src/main/window.js', import.meta.url), 'utf8');
  assert.match(windowSrc, /const \{ placeWindow, centeredWindow \} = require\('\.\/window-placement'\);/);
  assert.match(windowSrc, /return placeWindow\(\{/);
  assert.doesNotMatch(windowSrc, /(?:x|y):\s*(?:Math\.(?:round|max)\()?area\.[xy]\s*\+/);
});
