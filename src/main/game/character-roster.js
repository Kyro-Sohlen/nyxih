'use strict';

/**
 * Saved Services character roster.
 *
 * Entries are `{name, level, className, source}` where source is `client`
 * (recognised from a Client.txt level-up) or `manual` (typed on first link or
 * added by hand). Client.txt is re-read as the player plays; every character
 * with a level-up in the log is saved, and the roster keeps the latest known
 * level for each name. The Services profile can then use either the latest
 * Client.txt character (Auto) or any saved character the user picks.
 */

const CHARACTER_RE = /^[\p{L}\p{N}_' .-]{2,32}$/u;

function cleanName(value) {
  return String(value ?? '').trim();
}

function cleanClass(value) {
  const text = String(value ?? '').trim();
  return text && text.length <= 32 ? text : null;
}

function cleanLevel(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 100 ? number : null;
}

/** Normalise one roster entry; invalid entries are dropped. */
function normalizeCharacterEntry(value, { defaultSource = 'client' } = {}) {
  if (!value || typeof value !== 'object') return null;
  const name = cleanName(value.name ?? value.character ?? value.poeCharacter);
  if (!CHARACTER_RE.test(name)) return null;
  const level = cleanLevel(value.level);
  if (level == null) return null;
  const source =
    value.source === 'manual'
      ? 'manual'
      : value.source === 'ggg'
        ? 'ggg'
        : defaultSource === 'manual'
          ? 'manual'
          : defaultSource === 'ggg'
            ? 'ggg'
            : 'client';
  const entry = {
    name,
    level,
    className: cleanClass(value.className ?? value.characterClass ?? value.class),
    source
  };
  const game = value.game === 'poe1' || value.game === 'poe2' ? value.game : null;
  const league = value.league ? String(value.league).trim().slice(0, 80) : '';
  if (game) entry.game = game;
  if (league) entry.league = league;
  if (value.latest === true) entry.latest = true;
  return entry;
}

/** A manually typed character + level (first-time linking / explicit override). */
function manualCharacterEntry({ name, level, className } = {}) {
  return normalizeCharacterEntry({ name, level, className, source: 'manual' });
}

/**
 * Merge freshly recognised Client.txt/tracked characters into the saved roster.
 * `detected` is newest-first. For the same name, the higher level wins (levels
 * only go up); a manually entered higher level is not downgraded by an older
 * log line, and a newly recognised character is kept as `client`.
 */
function mergeCharacterRoster(existing, detected = []) {
  const saved = [];
  for (const value of Array.isArray(existing) ? existing : []) {
    const entry = normalizeCharacterEntry(value);
    if (!entry) continue;
    const duplicate = saved.find((item) => item.name.toLowerCase() === entry.name.toLowerCase());
    if (duplicate) continue;
    saved.push(entry);
  }
  const fresh = [];
  for (const value of Array.isArray(detected) ? detected : []) {
    const entry = normalizeCharacterEntry(value, { defaultSource: 'client' });
    if (!entry) continue;
    const key = entry.name.toLowerCase();
    if (fresh.some((item) => item.name.toLowerCase() === key)) continue;
    const previous = saved.find((item) => item.name.toLowerCase() === key);
    if (previous && previous.source === 'manual' && previous.level > entry.level) {
      fresh.push(previous);
      continue;
    }
    fresh.push({
      name: entry.name,
      level: entry.level,
      className: entry.className || previous?.className || null,
      source: entry.source,
      ...(entry.game || previous?.game ? { game: entry.game || previous?.game } : {}),
      ...(entry.league || previous?.league ? { league: entry.league || previous?.league } : {}),
      ...(entry.latest ? { latest: true } : {})
    });
  }
  const remaining = saved.filter(
    (entry) => !fresh.some((item) => item.name.toLowerCase() === entry.name.toLowerCase())
  );
  return [...fresh, ...remaining].slice(0, 100);
}

/** Add/update a manual entry at the front of the roster. */
function mergeManualCharacter(existing, entry) {
  const manual = normalizeCharacterEntry(entry, { defaultSource: 'manual' });
  if (!manual) return Array.isArray(existing) ? existing : [];
  const rest = (Array.isArray(existing) ? existing : [])
    .map((item) => normalizeCharacterEntry(item))
    .filter((item) => item && item.name.toLowerCase() !== manual.name.toLowerCase());
  return [manual, ...rest].slice(0, 100);
}

function sameCharacterName(left, right) {
  return cleanName(left).toLowerCase() === cleanName(right).toLowerCase();
}

module.exports = {
  CHARACTER_RE,
  cleanLevel,
  cleanName,
  manualCharacterEntry,
  mergeCharacterRoster,
  mergeManualCharacter,
  normalizeCharacterEntry,
  sameCharacterName
};
