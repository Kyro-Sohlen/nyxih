import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { roundedRectShape, shapeWindowToShell } = require('../src/main/window-shape.js');
const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

test('roundedRectShape builds a compact, symmetric, in-bounds corner region', () => {
  const rects = roundedRectShape(420, 717, 18);
  assert.equal(rects.length, 37, '18 top rows + 1 middle + 18 bottom rows');
  assert.deepEqual(rects[0], { x: 14, y: 0, width: 392, height: 1 });
  assert.deepEqual(rects[17], { x: 1, y: 17, width: 418, height: 1 });
  assert.deepEqual(rects[18], { x: 0, y: 18, width: 420, height: 681 });
  assert.deepEqual(rects[36], { x: 14, y: 716, width: 392, height: 1 });
  for (let y = 0; y < 18; y += 1) {
    assert.deepEqual(
      { x: rects[y].x, width: rects[y].width },
      { x: rects[36 - y].x, width: rects[36 - y].width },
      `corner row ${y} mirrors row ${36 - y}`
    );
    assert.ok(rects[y].x > rects[y + 1]?.x || rects[y].x === rects[y + 1]?.x, `inset narrows toward the middle at row ${y}`);
  }
  for (const rect of rects) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0);
    assert.ok(rect.x + rect.width <= 420);
    assert.ok(rect.y + rect.height <= 717);
  }
  // The middle + corner rows cover every row exactly once.
  const rows = new Set();
  for (const rect of rects) {
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      assert.equal(rows.has(y), false, `row ${y} covered once`);
      rows.add(y);
    }
  }
  assert.equal(rows.size, 717);
  assert.deepEqual(roundedRectShape(100, 80, 0), [{ x: 0, y: 0, width: 100, height: 80 }]);
  // Radius is clamped to half the smaller side for tiny windows.
  const tiny = roundedRectShape(20, 20, 18);
  assert.ok(tiny.every((rect) => rect.x >= 0 && rect.x + rect.width <= 20 && rect.y + rect.height <= 20));
  assert.deepEqual(roundedRectShape(420, 717, 1), [
    { x: 1, y: 0, width: 418, height: 1 },
    { x: 0, y: 1, width: 420, height: 715 },
    { x: 1, y: 716, width: 418, height: 1 }
  ]);
});

class FakeWindow extends EventEmitter {
  constructor(radius = '18px') {
    super();
    this.metrics = { radius, innerWidth: 420, innerHeight: 717, outerWidth: 436, outerHeight: 725 };
    this.maximized = false;
    this.fullScreen = false;
    this.destroyed = false;
    this.shapes = [];
    this.webContents = new EventEmitter();
    this.webContents.executeJavaScript = async () => this.metrics;
  }
  isDestroyed() { return this.destroyed; }
  getContentSize() { return [420, 717]; }
  isMaximized() { return this.maximized; }
  isFullScreen() { return this.fullScreen; }
  setShape(shape) { this.shapes.push(shape); }
}

test('shapeWindowToShell reads the shell radius, shapes on load/resize and squares when maximised', async () => {
  const win = new FakeWindow('18px');
  shapeWindowToShell(win, '.shell');
  assert.equal(win.shapes.length, 0, 'no shape before the shell CSS is read');
  win.webContents.emit('did-finish-load');
  await tick();
  assert.equal(win.shapes.length, 1);
  assert.equal(win.shapes[0].length, 37);
  // Windows 11 adds an 8px invisible border on the left/right (and 8px at the
  // bottom), so the shadow region is offset to line up with the content.
  assert.deepEqual(win.shapes[0][0], { x: 22, y: 0, width: 392, height: 1 });
  assert.deepEqual(win.shapes[0][18], { x: 8, y: 18, width: 420, height: 681 });

  win.emit('resize');
  await tick();
  assert.equal(win.shapes.length, 2);
  assert.equal(win.shapes[1].length, 37);

  win.maximized = true;
  win.emit('maximize');
  await tick();
  assert.deepEqual(win.shapes.at(-1), [{ x: 0, y: 0, width: 436, height: 725 }]);

  win.maximized = false;
  win.emit('unmaximize');
  await tick();
  assert.equal(win.shapes.at(-1).length, 37);

  win.fullScreen = true;
  win.emit('enter-full-screen');
  await tick();
  assert.deepEqual(win.shapes.at(-1), [{ x: 0, y: 0, width: 436, height: 725 }]);

  win.fullScreen = false;
  win.emit('leave-full-screen');
  await tick();
  assert.equal(win.shapes.at(-1).length, 37);
});

test('shapeWindowToShell falls back to a square region when CSS cannot be read', async () => {
  const win = new FakeWindow('0px');
  win.webContents.executeJavaScript = async () => { throw new Error('closed'); };
  shapeWindowToShell(win, '.shell');
  win.webContents.emit('did-finish-load');
  await tick();
  assert.deepEqual(win.shapes.at(-1), [{ x: 0, y: 0, width: 420, height: 717 }]);
});

test('shapeWindowToShell handles borderless and symmetric-border windows', async () => {
  const borderless = new FakeWindow('10px');
  borderless.metrics = { radius: '10px', innerWidth: 1400, innerHeight: 900, outerWidth: 1400, outerHeight: 900 };
  borderless.getContentSize = () => [1400, 900];
  shapeWindowToShell(borderless, '.search-shell');
  borderless.webContents.emit('did-finish-load');
  await tick();
  assert.equal(borderless.shapes.at(-1).length, 21, '10 top rows + 1 middle + 10 bottom rows');
  assert.deepEqual(borderless.shapes.at(-1)[0], { x: 7, y: 0, width: 1386, height: 1 });
  assert.deepEqual(borderless.shapes.at(-1)[10], { x: 0, y: 10, width: 1400, height: 880 });

  // Classic symmetric border: 8px on all four sides (outer is 16px larger).
  const symmetric = new FakeWindow('18px');
  symmetric.metrics = { radius: '18px', innerWidth: 420, innerHeight: 717, outerWidth: 436, outerHeight: 733 };
  shapeWindowToShell(symmetric, '.shell');
  symmetric.webContents.emit('did-finish-load');
  await tick();
  assert.deepEqual(symmetric.shapes.at(-1)[0], { x: 22, y: 8, width: 392, height: 1 });
  assert.deepEqual(symmetric.shapes.at(-1).at(-1), { x: 22, y: 724, width: 392, height: 1 });
  symmetric.maximized = true;
  symmetric.emit('maximize');
  await tick();
  assert.deepEqual(symmetric.shapes.at(-1), [{ x: 0, y: 0, width: 436, height: 733 }]);
});

test('every opaque rounded window is shaped to its shell and transparent windows are left alone', () => {
  const windowJs = read('src/main/window.js');
  assert.match(windowJs, /const \{ shapeWindowToShell \} = require\('\.\/window-shape'\);/);
  const expected = [
    ['.shell', 'index.html'],
    ['.timer-shell', 'timer.html'],
    ['.popup-shell', 'price.html'],
    ['.palette', 'regex-palette.html'],
    ['.search-shell', 'search.html'],
    ['.market-shell', 'market.html'],
    ['.services-shell', 'services.html'],
    ['.fav-shell', 'market-favorites.html'],
    ['.rb-shell', 'regex-builder.html']
  ];
  for (const [selector, file] of expected) {
    const index = windowJs.indexOf(`shapeWindowToShell(win, '${selector}');`);
    assert.ok(index >= 0, `${file} gets shaped with ${selector}`);
    const load = windowJs.indexOf(`win.loadFile(path.join(__dirname, '..', 'renderer', '${file}'));`, index);
    assert.ok(load > index && load - index < 200, `${selector} shaping is attached before ${file} loads`);
  }
  // Transparent windows (tasks, compare, lens, live popup, incoming) rely on
  // real alpha and must not be clipped by an opaque-window shape.
  for (const file of ['tasks.html', 'compare.html', 'icon.html', 'live-popup.html', 'incoming-request.html']) {
    const load = windowJs.indexOf(`loadFile(path.join(__dirname, '..', 'renderer', '${file}'))`);
    assert.ok(load >= 0, `${file} is loaded`);
    const before = windowJs.slice(Math.max(0, load - 220), load);
    assert.doesNotMatch(before, /shapeWindowToShell\(win, /, `${file} is transparent, not shaped`);
  }
});
