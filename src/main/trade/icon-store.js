'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

/**
 * Local icon store.
 *
 * Icons are tiny PNGs that are normally stable, so downloading them once and
 * serving them from userData removes a CDN dependency from every popup and keeps
 * working offline. They CAN change when GGG renames or reworks an item (1.0.0c
 * renamed the Crimson currencies to Sanguar and replaced their art). The
 * manifest therefore remembers the source image path from GGG's static data and
 * the cached file is only reused while that path still matches; a changed path
 * re-downloads the icon, and legacy manifest entries without an image path are
 * refreshed too. While a download is in flight the caller gets the CDN URL so
 * the first paint is never empty.
 */

const REMOTE = 'https://web.poecdn.com';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const USER_AGENT = 'Nyxih price checker (+https://github.com/Kyro-Sohlen/nyxih)';

const manifests = new Map();
const inFlight = new Set();
let pendingSave = null;

function iconsDir(cacheDir) {
  return path.join(cacheDir, 'icons');
}

function manifestPath(cacheDir) {
  return path.join(cacheDir, 'icon-manifest.json');
}

function manifestFor(cacheDir) {
  const known = manifests.get(cacheDir);
  if (known) return known;
  let loaded = { icons: {} };
  try {
    const disk = JSON.parse(fs.readFileSync(manifestPath(cacheDir), 'utf8'));
    if (disk && disk.icons) loaded = disk;
  } catch {
    /* first run */
  }
  manifests.set(cacheDir, loaded);
  return loaded;
}

function saveManifest(cacheDir) {
  if (pendingSave) clearTimeout(pendingSave);
  pendingSave = setTimeout(() => {
    pendingSave = null;
    const manifest = manifestFor(cacheDir);
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(manifestPath(cacheDir), JSON.stringify(manifest), 'utf8');
    } catch {
      /* cache is best effort */
    }
  }, 400);
}

function gameKey(game) {
  return game === 'poe2' ? 'poe2' : 'poe1';
}

function iconKey(id, { game } = {}) {
  return `${gameKey(game)}-${id}`;
}

function fileFor(cacheDir, key) {
  return path.join(iconsDir(cacheDir), `${key}.png`);
}

function isCached(cacheDir, key, image) {
  const entry = manifestFor(cacheDir).icons[key];
  if (!entry) return false;
  // Follow GGG's source image: unchanged icons stay local/offline, while a
  // rename or rework that changes the image path invalidates the cached PNG.
  if (image !== undefined && entry.image !== image) return false;
  if (Date.now() - entry.at > TTL_MS) return false;
  try {
    return fs.existsSync(fileFor(cacheDir, key));
  } catch {
    return false;
  }
}

function localUrl(key) {
  return `nyxih-icon://icons/${encodeURIComponent(key)}.png`;
}

function download(url, destination) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { 'User-Agent': USER_AGENT } }, (response) => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`icon ${response.statusCode}`));
        return;
      }
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      const temporary = `${destination}.part`;
      const stream = fs.createWriteStream(temporary);
      response.pipe(stream);
      stream.on('finish', () => {
        try {
          fs.renameSync(temporary, destination);
          resolve();
        } catch (error) {
          reject(error);
        }
      });
      stream.on('error', reject);
    });
    request.on('error', reject);
    request.setTimeout(8000, () => request.destroy(new Error('icon timeout')));
  });
}

async function ensureIcon(id, image, { cacheDir, game } = {}) {
  if (!cacheDir || !id || !image) return false;
  const key = iconKey(id, { game });
  if (isCached(cacheDir, key, image)) return true;
  if (inFlight.has(`${cacheDir}|${key}`)) return false;

  inFlight.add(`${cacheDir}|${key}`);
  try {
    await download(`${REMOTE}${image}`, fileFor(cacheDir, key));
    manifestFor(cacheDir).icons[key] = { at: Date.now(), image };
    saveManifest(cacheDir);
    return true;
  } catch {
    return false;
  } finally {
    inFlight.delete(`${cacheDir}|${key}`);
  }
}

/**
 * URL for a renderer <img>. Local when cached, remote otherwise; an uncached icon is
 * queued in the background so the next popup uses the local copy.
 */
function resolveIcon(id, image, options = {}) {
  if (!image) return null;
  const key = iconKey(id, options);
  if (isCached(options.cacheDir, key, image)) return localUrl(key);
  ensureIcon(id, image, options).catch(() => {});
  return `${REMOTE}${image}`;
}

/**
 * Like resolveIcon, but never starts a download. Used by bulk catalog surfaces
 * that list hundreds of items: show local icons where cached and fall back to
 * the CDN URL for the few actually visible, without queueing hundreds of
 * background requests at once.
 */
function resolveIconCached(id, image, options = {}) {
  if (!image) return null;
  const key = iconKey(id, options);
  if (isCached(options.cacheDir, key, image)) return localUrl(key);
  return `${REMOTE}${image}`;
}

/** Download every icon in the background, three at a time, skipping cached ones. */
async function warmIcons(entries, { cacheDir, concurrency = 3, game } = {}) {
  if (!cacheDir) return 0;
  const queue = entries.filter(
    (entry) =>
      entry.id && entry.image && !isCached(cacheDir, iconKey(entry.id, { game }), entry.image)
  );
  let done = 0;

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length) {
      const entry = queue.shift();
      if (await ensureIcon(entry.id, entry.image, { cacheDir, game })) done += 1;
    }
  });
  await Promise.all(workers);
  return done;
}

/** Write every pending manifest now (called on quit, never during teardown). */
function flushManifests() {
  for (const [cacheDir, manifest] of manifests) {
    try {
      fs.writeFileSync(manifestPath(cacheDir), JSON.stringify(manifest));
    } catch {
      /* best effort */
    }
  }
}

module.exports = { ensureIcon, resolveIcon, resolveIconCached, warmIcons, localUrl, isCached, iconsDir, flushManifests };
