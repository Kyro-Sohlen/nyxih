'use strict';

/**
 * Read the player's latest character identity from Client.txt.
 *
 * PoE's log has no character name on area changes ("You have entered ..." /
 * "[SCENE] Set Source [...]"). The one reliable line carrying the player's own
 * character and level is a level-up:
 *   ": Kyro_SP (Assassin) is now level 39"
 *   ": CharacterName is now level 87"
 *
 * The campaign watcher only primes the last 256 KB, which is a few minutes of a
 * busy PoE2 log; a character who has not levelled recently is invisible to it.
 * Services identity needs the last level-up anywhere in the log (or as far back
 * as the scan cap), so this module scans backwards and then follows appends
 * incrementally.
 */

const fs = require('node:fs');

const LEVEL_LINE_RE = /\]\s*:\s*(.+?)(?: \(([A-Za-z' -]+)\))? is now level (\d+)\s*$/;
const CHARACTER_RE = /^[\p{L}\p{N}_' .-]{2,32}$/u;
const DEFAULT_MAX_BYTES = 128 * 1024 * 1024;

/** Parse a level-up line into a character identity, or null. */
function parseLevelIdentity(line) {
  if (typeof line !== 'string' || !line) return null;
  const match = LEVEL_LINE_RE.exec(line);
  if (!match) return null;
  const name = String(match[1] || '').trim();
  const level = Number(match[3]);
  if (!CHARACTER_RE.test(name)) return null;
  if (!Number.isInteger(level) || level < 1 || level > 100) return null;
  return {
    name,
    className: match[2] ? String(match[2]).trim() : null,
    level
  };
}

/**
 * Pick the Services identity from the available sources.
 * Priority: latest Client.txt level-up (what "last character info in the log"
 * means), then the campaign tracker's active character, then the saved profile.
 * Levels are clamped to the valid 1-100 integer range; a missing level stays
 * null so the modal/bridge can ask for a level-up instead of guessing.
 */
function pickIdentity({ logIdentity = null, active = null, stored = {} } = {}) {
  const logName = logIdentity && typeof logIdentity.name === 'string' ? logIdentity.name.trim() : '';
  const logLevel =
    logIdentity && Number.isInteger(logIdentity.level) && logIdentity.level >= 1 && logIdentity.level <= 100
      ? logIdentity.level
      : null;
  const activeName = active && typeof active.name === 'string' ? active.name.trim() : '';
  const source = stored && typeof stored === 'object' ? stored : {};
  const character = logName || activeName || source.poeCharacter || source.displayName || '';
  const className = (logIdentity && logIdentity.className) || (active && active.className) || null;
  const rawLevel = logLevel != null ? logLevel : active?.level != null ? active.level : source.level;
  const numericLevel = Number(rawLevel);
  const level =
    Number.isInteger(numericLevel) && numericLevel >= 1 && numericLevel <= 100 ? numericLevel : null;
  return { character, className, level };
}

/**
 * Stateful reader: first call scans the last `maxBytes` of the log, later calls
 * read only appended bytes (with any partial line carried over). `force` / path
 * changes / truncation trigger a fresh scan. A reset or missing/unreadable file
 * yields null so callers can fall back to stored/tracked profile values.
 */
function createClientLogIdentityReader({ maxBytes = DEFAULT_MAX_BYTES } = {}) {
  const cap = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.trunc(maxBytes) : DEFAULT_MAX_BYTES;
  let filePath = '';
  let offset = 0;
  let mtimeMs = -1;
  let carry = '';
  let identity = null;
  // Characters seen in the scanned log, newest level-up first, one entry per
  // character (the latest level-up found for that name).
  let roster = [];
  let initialised = false;

  function reset(nextPath = '') {
    filePath = nextPath;
    offset = 0;
    mtimeMs = -1;
    carry = '';
    identity = null;
    roster = [];
    initialised = false;
  }

  function addRosterEntry(entry, { prepend = true } = {}) {
    const key = entry.name.toLowerCase();
    const index = roster.findIndex((item) => item.name.toLowerCase() === key);
    if (index >= 0) roster.splice(index, 1);
    if (prepend) roster.unshift(entry);
    else roster.push(entry);
    if (roster.length > 100) roster = roster.slice(0, 100);
  }

  function scanTail(target, size) {
    const start = Math.max(0, size - cap);
    let text = '';
    if (size > start) {
      const buffer = Buffer.alloc(size - start);
      let fd;
      try {
        fd = fs.openSync(target, 'r');
        fs.readSync(fd, buffer, 0, buffer.length, start);
      } finally {
        if (fd !== undefined) {
          try {
            fs.closeSync(fd);
          } catch {
            /* best effort */
          }
        }
      }
      text = buffer.toString('utf8');
      // The scan may start mid-line; ignore that partial first line.
      if (start > 0) {
        const newline = text.indexOf('\n');
        text = newline >= 0 ? text.slice(newline + 1) : '';
      }
    }
    const lines = text.split(/\r?\n/);
    roster = [];
    let latest = null;
    // Walk backwards so the first level-up found is the newest; each character
    // keeps its most recent level-up.
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const parsed = parseLevelIdentity(lines[index]);
      if (!parsed) continue;
      if (!latest) latest = parsed;
      if (!roster.some((item) => item.name.toLowerCase() === parsed.name.toLowerCase())) {
        roster.push(parsed);
      }
    }
    // If the recent tail has no level-up at all (a long session, a fresh
    // character, or a quiet endgame stretch), continue backwards in bounded
    // chunks until the last recorded character identity is found. The scan cap
    // limits the first allocation, not how far back the last identity may be.
    if (!latest && start > 0) {
      const chunkBytes = 4 * 1024 * 1024;
      const overlapBytes = 64 * 1024;
      let scanEnd = start;
      while (scanEnd > 0) {
        const begin = Math.max(0, scanEnd - chunkBytes);
        const readEnd = Math.min(size, scanEnd + overlapBytes);
        let chunkText = '';
        try {
          const buffer = Buffer.alloc(readEnd - begin);
          let fd;
          try {
            fd = fs.openSync(target, 'r');
            fs.readSync(fd, buffer, 0, buffer.length, begin);
          } finally {
            if (fd !== undefined) {
              try {
                fs.closeSync(fd);
              } catch {
                /* best effort */
              }
            }
          }
          chunkText = buffer.toString('utf8');
        } catch {
          break;
        }
        if (begin > 0) {
          const newline = chunkText.indexOf('\n');
          chunkText = newline >= 0 ? chunkText.slice(newline + 1) : '';
        }
        const olderLines = chunkText.split(/\r?\n/);
        for (let index = olderLines.length - 1; index >= 0; index -= 1) {
          const parsed = parseLevelIdentity(olderLines[index]);
          if (parsed) {
            latest = parsed;
            break;
          }
        }
        if (latest) break;
        scanEnd = begin;
      }
      if (latest && !roster.some((item) => item.name.toLowerCase() === latest.name.toLowerCase())) {
        roster.push(latest);
      }
    }
    identity = latest;
    offset = size;
    // Keep a trailing unterminated line so the next append can complete it.
    carry = text.includes('\n') ? text.slice(text.lastIndexOf('\n') + 1) : text;
  }

  function read(target, { force = false } = {}) {
    const nextPath = String(target || '');
    if (!nextPath) {
      reset();
      return null;
    }
    let stat;
    try {
      stat = fs.statSync(nextPath);
    } catch {
      reset(nextPath);
      return null;
    }
    if (!stat.isFile()) {
      reset(nextPath);
      return null;
    }

    if (!initialised || force || nextPath !== filePath || stat.size < offset) {
      filePath = nextPath;
      scanTail(nextPath, stat.size);
      mtimeMs = stat.mtimeMs || 0;
      initialised = true;
      return identity;
    }
    if (stat.size === offset && (stat.mtimeMs || 0) === mtimeMs) return identity;
    if (stat.size === offset) {
      // Same length but rewritten (e.g. replaced log): rescan the tail.
      scanTail(nextPath, stat.size);
      mtimeMs = stat.mtimeMs || 0;
      return identity;
    }

    const added = stat.size - offset;
    if (added > cap) {
      scanTail(nextPath, stat.size);
      mtimeMs = stat.mtimeMs || 0;
      return identity;
    }
    try {
      const buffer = Buffer.alloc(added);
      let fd;
      try {
        fd = fs.openSync(nextPath, 'r');
        fs.readSync(fd, buffer, 0, buffer.length, offset);
      } finally {
        if (fd !== undefined) {
          try {
            fs.closeSync(fd);
          } catch {
            /* best effort */
          }
        }
      }
      const combined = carry + buffer.toString('utf8');
      const parts = combined.split(/\r?\n/);
      carry = parts.pop() || '';
      for (const line of parts) {
        const parsed = parseLevelIdentity(line);
        if (!parsed) continue;
        // Newest appended line becomes the latest identity and moves to the
        // front of the saved roster; a character's older entry is replaced.
        addRosterEntry(parsed, { prepend: true });
        identity = parsed;
      }
      offset = stat.size;
      mtimeMs = stat.mtimeMs || 0;
    } catch {
      /* keep the last good identity */
    }
    return identity;
  }

  return {
    read,
    reset,
    roster: () => roster.map((entry) => ({ ...entry })),
    get identity() {
      return identity;
    }
  };
}

module.exports = {
  CHARACTER_RE,
  DEFAULT_MAX_BYTES,
  LEVEL_LINE_RE,
  createClientLogIdentityReader,
  parseLevelIdentity,
  pickIdentity
};
