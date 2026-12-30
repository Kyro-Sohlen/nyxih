'use strict';

/**
 * Read-only Builds metadata manifests. These are tiny generated summaries of
 * the ignored game snapshots (gem descriptions/tags and passive-tree dot
 * positions), so installed Builds can show gem panels and a lightweight tree
 * without loading the game's artwork, full exports or a web connection.
 */
const fs = require('node:fs');
const path = require('node:path');

const cache = new Map();

function readManifest(game, file) {
  const normalizedGame = game === 'poe1' ? 'poe1' : 'poe2';
  const key = `${normalizedGame}:${file}`;
  if (cache.has(key)) return cache.get(key);
  let value = null;
  try {
    value = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'data', normalizedGame, file), 'utf8')
    );
  } catch {
    value = null;
  }
  cache.set(key, value);
  return value;
}

function gemInfo(game = 'poe2') {
  const normalizedGame = game === 'poe1' ? 'poe1' : 'poe2';
  const gems = readManifest(normalizedGame, 'gem-info.json');
  if (!gems) return { ok: false, game: normalizedGame, message: 'Gem details are unavailable.' };
  return { ok: true, game: normalizedGame, gems };
}

function passiveTree(game = 'poe2', treeVersion = '') {
  const normalizedGame = game === 'poe1' ? 'poe1' : 'poe2';
  const safeVersion = String(treeVersion || '').replace(/[^0-9a-zA-Z_]/g, '');
  const tree =
    (safeVersion && readManifest(normalizedGame, `passive-tree-dots-${safeVersion}.json`)) ||
    readManifest(normalizedGame, 'passive-tree-dots.json');
  if (!tree) {
    return { ok: false, game: normalizedGame, message: 'Passive node details are unavailable.' };
  }
  const clusterJewels =
    normalizedGame === 'poe1' ? readManifest('poe1', 'cluster-jewels.json') : null;
  const nodeOptions =
    normalizedGame === 'poe2' && tree.treeVersion === '1_0'
      ? readManifest('poe2', 'passive-tree-node-options.json')
      : null;
  return {
    ok: true,
    ...tree,
    ...(nodeOptions ? { nodeOptions } : {}),
    ...(clusterJewels ? { clusterJewels } : {})
  };
}

function treeArt(game = 'poe2') {
  const normalized = game === 'poe1' ? 'poe1' : 'poe2';
  const art = readManifest(normalized, 'tree-art.json');
  if (!art) return { ok: false, game: normalized, message: 'Passive tree art details are unavailable.' };
  return { ok: true, game: normalized, ...art };
}

module.exports = { gemInfo, passiveTree, treeArt };
