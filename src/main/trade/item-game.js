'use strict';

/**
 * Cheap PoE1/PoE2 item-game detector.
 *
 * The active game profile drives the campaign guide, timer and trade market, so
 * pricing a PoE1 item with the PoE2 profile silently compares it against the
 * wrong item pool (e.g. a PoE1 Aegis Aurora against the PoE2 unique of the same
 * name). Base types and unique bases differ most of the time; mod-template
 * matches break ties for shared bases.
 */

const { parseItem } = require('./item-parser');
const { MatrixEngine, DEFAULT_DB, POE2_DB } = require('../data/matrix/engine');
const { normalizeStat } = require('../data/matrix/normalize');

const engines = {};
function engineFor(game) {
  if (engines[game]) return engines[game];
  try {
    // Do not use getEngine(): it keeps one shared engine and closes the other
    // game's handle, so holding both games at once would break the first.
    engines[game] = new MatrixEngine(game === 'poe2' ? POE2_DB : DEFAULT_DB);
    return engines[game];
  } catch {
    return null;
  }
}

function countModMatches(engine, mods) {
  if (!engine || !Array.isArray(mods) || !mods.length) return 0;
  let count = 0;
  const statement = engine.db.prepare(
    'SELECT 1 FROM modifier_texts WHERE normalized = ? LIMIT 1'
  );
  for (const mod of mods) {
    const normalized = normalizeStat(mod && mod.text);
    if (!normalized) continue;
    try {
      if (statement.get(normalized)) count += 1;
    } catch {
      /* older database without modifier_texts */
    }
  }
  return count;
}

/**
 * @returns {{game: 'poe1'|'poe2', scores: {poe1:number, poe2:number}, reason: string}|null}
 *   The game the item most likely belongs to, or null when there is no clear
 *   signal (or the item does not parse).
 */
function detectItemGame(itemText, currentGame = 'poe1') {
  const current = currentGame === 'poe2' ? 'poe2' : 'poe1';
  const other = current === 'poe2' ? 'poe1' : 'poe2';
  let parsed;
  try {
    parsed = parseItem(String(itemText || ''), { game: current });
  } catch {
    return null;
  }
  if (!parsed || !parsed.ok || !parsed.item) return null;
  const item = parsed.item;
  const engines = { poe1: engineFor('poe1'), poe2: engineFor('poe2') };
  if (!engines.poe1 || !engines.poe2) return null;

  const scores = { poe1: 0, poe2: 0 };
  const reasons = [];
  const base = String(item.baseType || '').trim();
  if (base) {
    for (const game of ['poe1', 'poe2']) {
      if (engines[game].base(base)) {
        scores[game] += 2;
        reasons.push(`${base} is a ${game.toUpperCase()} base`);
      }
    }
  }
  const name = String(item.name || '').trim();
  if (name && item.rarity === 'unique') {
    for (const game of ['poe1', 'poe2']) {
      const known = engines[game].uniqueBase(name);
      if (!known) continue;
      scores[game] += 1;
      if (base && known.name.toLowerCase() === base.toLowerCase()) {
        scores[game] += 3;
        reasons.push(`${name} is a ${game.toUpperCase()} unique on ${known.name}`);
      }
    }
  }
  const modsCur = countModMatches(engines[current], item.mods);
  const modsOther = countModMatches(engines[other], item.mods);
  if (modsCur !== modsOther) {
    scores[current] += Math.min(3, modsCur);
    scores[other] += Math.min(3, modsOther);
    reasons.push(`mod templates: ${current} ${modsCur}, ${other} ${modsOther}`);
  }

  const suggested = scores[other] > scores[current] ? other : current;
  if (suggested === current || scores[other] - scores[current] < 2) return null;
  return { game: suggested, scores, reason: reasons.join('; ') };
}

module.exports = { detectItemGame };
