import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { resolveIconCached, isCached } = require('../src/main/trade/icon-store.js');

function seedCache() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-icon-cache-'));
  const icons = path.join(dir, 'icons');
  fs.mkdirSync(icons, { recursive: true });
  fs.writeFileSync(path.join(icons, 'poe2-crimson-copper.png'), 'old-art');
  fs.writeFileSync(
    path.join(dir, 'icon-manifest.json'),
    JSON.stringify({
      icons: {
        'poe2-crimson-copper': { at: Date.now(), image: '/gen/image/CrimsonCopper.png' }
      }
    })
  );
  return dir;
}

test('icon cache follows GGG image path: unchanged stays local, renamed art falls back to CDN', () => {
  const dir = seedCache();
  try {
    const options = { cacheDir: dir, game: 'poe2' };
    assert.equal(isCached(dir, 'poe2-crimson-copper', '/gen/image/CrimsonCopper.png'), true);
    assert.match(
      resolveIconCached('crimson-copper', '/gen/image/CrimsonCopper.png', options),
      /^nyxih-icon:\/\//
    );
    // 1.0.0c kept the trade id but replaced the art with SanguarResin.png.
    assert.equal(isCached(dir, 'poe2-crimson-copper', '/gen/image/SanguarResin.png'), false);
    assert.equal(
      resolveIconCached('crimson-copper', '/gen/image/SanguarResin.png', options),
      'https://web.poecdn.com/gen/image/SanguarResin.png'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('legacy icon manifests without an image path are not trusted', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-icon-legacy-'));
  try {
    const icons = path.join(dir, 'icons');
    fs.mkdirSync(icons, { recursive: true });
    fs.writeFileSync(path.join(icons, 'poe2-crimson-copper.png'), 'old-art');
    fs.writeFileSync(
      path.join(dir, 'icon-manifest.json'),
      JSON.stringify({ icons: { 'poe2-crimson-copper': { at: Date.now() } } })
    );
    assert.equal(isCached(dir, 'poe2-crimson-copper', '/gen/image/SanguarResin.png'), false);
    assert.equal(
      resolveIconCached('crimson-copper', '/gen/image/SanguarResin.png', {
        cacheDir: dir,
        game: 'poe2'
      }),
      'https://web.poecdn.com/gen/image/SanguarResin.png'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
