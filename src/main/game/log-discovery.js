'use strict';

/**
 * Last-resort Client.txt discovery for installs that are neither on Steam nor
 * in the registry/App Paths/Epic manifests and are not currently running.
 *
 * Walks fixed drives and a few user folders for a `Path of Exile` /
 * `Path of Exile 2` directory (or a `logs/Client.txt` beside a game exe),
 * with depth/size/time budgets so it never turns startup into a disk crawl.
 * Normal launches usually already know the path from the running process or a
 * known location; this supplements those probes.
 */

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const SKIP_NAMES = new Set([
  'windows',
  'winSxS'.toLowerCase(),
  'system volume information',
  '$recycle.bin',
  'node_modules',
  '.git',
  'temp',
  'tmp',
  'cache',
  'caches',
  'code cache',
  'gpucache',
  'gpu cache',
  'dawncache',
  'dawnwebgpuache',
  'servicedata',
  'netlog',
  'crashpad'
]);

const GAME_DIR_RE = /^Path of Exile(?: 2)?$/i;
const EXE_RE = /^PathOfExile(?:2|Steam|_x64)?\.exe$/i;

function normalizeGame(game) {
  return game === 'poe1' ? 'poe1' : 'poe2';
}

function fixedDriveRoots() {
  const roots = [];
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    try {
      if (fs.existsSync(`${letter}:\\`)) roots.push(`${letter}:\\`);
    } catch {
      /* unreadable drive letter */
    }
  }
  return roots;
}

/** Guess the game from a Client.txt path; returns '' when unknown. */
function gameFromLogPath(logPath) {
  const text = String(logPath || '').replace(/\//g, '\\').toLowerCase();
  if (!text) return '';
  if (/\\path of exile 2\\logs\\client\.txt$/.test(text)) return 'poe2';
  if (/\\path of exile\\logs\\client\.txt$/.test(text)) return 'poe1';
  if (/pathofexile2\.exe/i.test(text) || /\\poe2\\logs\\client\.txt$/.test(text)) return 'poe2';
  return '';
}

function looksLikeGameDir(name) {
  return GAME_DIR_RE.test(String(name || '').trim());
}

async function gameExeInDir(dir) {
  try {
    const names = await fsp.readdir(dir);
    if (names.some((name) => /^PathOfExile2(?:Steam|_x64)?\.exe$/i.test(name))) return 'poe2';
    if (names.some((name) => /^PathOfExile(?:Steam|_x64)?\.exe$/i.test(name))) return 'poe1';
    return '';
  } catch {
    return '';
  }
}

async function fileCandidate(logPath, gameHint = '') {
  try {
    const stat = await fsp.stat(logPath);
    if (!stat.isFile()) return null;
    const game = normalizeGame(gameHint || gameFromLogPath(logPath) || 'poe2');
    return { path: logPath, game, mtimeMs: stat.mtimeMs || 0 };
  } catch {
    return null;
  }
}

/**
 * Search a bounded set of roots. `drives` can be restricted for tests; by
 * default all existing fixed drive roots are used. Returns [{path, game, mtimeMs}].
 */
async function discoverClientLogPaths({
  games = ['poe1', 'poe2'],
  drives = null,
  extraRoots = [],
  maxDepth = 5,
  maxDirsPerRoot = 4500,
  timeBudgetMs = 4500
} = {}) {
  const wanted = new Set((Array.isArray(games) ? games : [games]).map(normalizeGame));
  const roots = [];
  if (Array.isArray(drives) && drives.length) {
    for (const drive of drives) {
      const root = /^[A-Za-z]:[\\/]?$/.test(String(drive)) ? `${String(drive)[0].toUpperCase()}:\\` : String(drive);
      try {
        if (fs.existsSync(root)) roots.push(root);
      } catch {
        /* ignore */
      }
    }
  } else {
    roots.push(...fixedDriveRoots());
  }
  for (const extra of extraRoots || []) {
    if (extra && fs.existsSync(extra) && !roots.some((root) => root.toLowerCase() === String(extra).toLowerCase())) {
      roots.push(String(extra));
    }
  }

  const found = new Map(); // lower path -> entry

  async function searchRoot(root) {
    const started = Date.now();
    const queue = [{ dir: root, depth: 0 }];
    const seen = new Set();
    let visited = 0;
    while (queue.length && visited < maxDirsPerRoot && Date.now() - started < timeBudgetMs) {
      const { dir, depth } = queue.shift();
      const key = dir.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      visited += 1;
      let entries;
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      // A game directory directly under this dir: check its logs/Client.txt.
      if (looksLikeGameDir(path.basename(dir))) {
        const gameHint = /^Path of Exile 2$/i.test(path.basename(dir)) ? 'poe2' : 'poe1';
        if (wanted.has(gameHint)) {
          const entry = await fileCandidate(path.join(dir, 'logs', 'Client.txt'), gameHint);
          if (entry) found.set(path.resolve(entry.path).toLowerCase(), entry);
        }
      }
      // A `logs` directory: check Client.txt beside a game executable.
      if (path.basename(dir).toLowerCase() === 'logs') {
        const parent = path.dirname(dir);
        const gameHint = await gameExeInDir(parent);
        if (gameHint) {
          const entry = await fileCandidate(path.join(dir, 'Client.txt'), gameHint);
          if (entry && wanted.has(entry.game)) found.set(path.resolve(entry.path).toLowerCase(), entry);
        }
        continue;
      }
      if (depth >= maxDepth) continue;
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
        const name = entry.name;
        const lower = name.toLowerCase();
        if (SKIP_NAMES.has(lower)) continue;
        queue.push({ dir: path.join(dir, name), depth: depth + 1 });
      }
    }
  }

  await Promise.all(roots.map((root) => searchRoot(root).catch(() => {})));
  return [...found.values()].sort((a, b) => b.mtimeMs - a.mtimeMs);
}

module.exports = {
  discoverClientLogPaths,
  fixedDriveRoots,
  gameFromLogPath,
  looksLikeGameDir
};
