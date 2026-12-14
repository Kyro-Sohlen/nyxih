'use strict';

/**
 * Which game is running?
 *
 * The executable names overlap:
 *   - PoE1 Steam: PathOfExileSteam.exe / PathOfExile_x64Steam.exe
 *   - PoE2 Steam: PathOfExileSteam.exe / PathOfExile_x64Steam.exe
 *   - PoE2 standalone: PathOfExile.exe
 * Only the install folder and the window title reliably separate them when the
 * process name is shared. Client.txt is the other strong oracle: PoE2 writes
 * "[SCENE] Set Source [...]" and IDs such as "G2_6"; PoE1 writes
 * "You have entered ..." and IDs such as "1_1_2".
 */

const fs = require('node:fs');

const LOG_SCAN_BYTES = 512 * 1024;

function pathLooksLikePoe2(value) {
  const text = String(value || '');
  return /path of exile 2/i.test(text) || /pathofexile2/i.test(text);
}

function pathLooksLikePoe1(value) {
  const text = String(value || '');
  // Deliberately only the spaced install folder: "PathOfExile" alone is shared
  // by both games and must not decide the profile.
  return /path of exile(?!\s*2)/i.test(text);
}

/**
 * Classify one process from its executable path, command line and window title.
 * Returns 'poe1', 'poe2' or '' when the evidence is genuinely ambiguous.
 */
function gameForProcess(processName, { path = '', title = '', commandLine = '' } = {}) {
  const name = String(processName || '').trim();
  if (!name || /Launcher|CrashHandler/i.test(name)) return '';
  const exePath = String(path || '').trim();
  const cmd = String(commandLine || '').trim();
  const titleText = String(title || '').trim();
  const nameIsClient = /^PathOfExile/i.test(name);
  const client = nameIsClient || /PathOfExile/i.test(exePath);

  // Install-folder evidence is strongest. Check PoE2 before PoE1 because
  // "Path of Exile" is a prefix of "Path of Exile 2".
  const pathText = exePath || (nameIsClient ? cmd : '');
  if (pathLooksLikePoe2(pathText)) return 'poe2';
  if (pathLooksLikePoe1(pathText)) return 'poe1';

  // The title is safe only for a process that is actually a PoE client (a
  // browser tab that mentions the trade site must never match).
  if (client && titleText) {
    if (/path of exile 2/i.test(titleText)) return 'poe2';
    if (/path of exile/i.test(titleText)) return 'poe1';
  }

  // PathOfExile2*.exe is unambiguous by name.
  if (/^PathOfExile2/i.test(name)) return 'poe2';

  // PathOfExile.exe / PathOfExileSteam.exe names are shared with PoE1. Never
  // default them to PoE1: leave the decision to Client.txt or the user.
  return '';
}

function lastMatchIndex(text, regex) {
  let last = -1;
  regex.lastIndex = 0;
  let match;
  while ((match = regex.exec(text))) {
    last = match.index;
  }
  return last;
}

/** Strong markers found in the tail of Client.txt. */
function gameFromLogText(text) {
  const value = String(text || '');
  if (!value) return '';
  const poe2 = Math.max(
    value.lastIndexOf('[SCENE] Set Source'),
    lastMatchIndex(value, /Generating level \d+ area "[GP]\d+_/g)
  );
  const poe1 = Math.max(
    value.lastIndexOf('You have entered'),
    lastMatchIndex(value, /Generating level \d+ area "\d+_\d+/g)
  );
  if (poe2 < 0 && poe1 < 0) return '';
  if (poe2 > poe1) return 'poe2';
  if (poe1 > poe2) return 'poe1';
  return '';
}

function gameFromLogPath(filePath) {
  if (pathLooksLikePoe2(filePath)) return 'poe2';
  if (pathLooksLikePoe1(filePath)) return 'poe1';
  return '';
}

function readLogTail(file, bytes = LOG_SCAN_BYTES) {
  let fd;
  try {
    const stat = fs.statSync(file);
    const length = Math.min(bytes, Math.max(0, stat.size));
    if (!length) return '';
    const buffer = Buffer.alloc(length);
    fd = fs.openSync(file, 'r');
    const read = fs.readSync(fd, buffer, 0, length, stat.size - length);
    return buffer.subarray(0, read).toString('utf8');
  } catch {
    return '';
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* best effort */
      }
    }
  }
}

/**
 * Infer the running game from the most recently active Client.txt.
 * Used only when the process itself is ambiguous (e.g. shared exe name and
 * unreadable path/title). Content beats path; the newer log wins, and a near
 * tie stays unknown rather than guessing.
 */
function inferGameFromLogs({ poe1Path = '', poe2Path = '', paths = [] } = {}) {
  const files = [...new Set([poe1Path, poe2Path, ...(Array.isArray(paths) ? paths : [])].filter(Boolean))];
  const entries = [];
  for (const file of files) {
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    const text = readLogTail(file);
    const game = gameFromLogText(text) || gameFromLogPath(file);
    if (!game) continue;
    entries.push({ game, mtimeMs: stat.mtimeMs || 0, file });
  }
  const games = new Set(entries.map((entry) => entry.game));
  if (!games.size) return '';
  if (games.size === 1) return [...games][0];
  entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (entries[0].mtimeMs - entries[1].mtimeMs > 2000) return entries[0].game;
  return '';
}

function defaultGameProfileForLogs({ poe1Path = '', poe2Path = '' } = {}) {
  return poe2Path && !poe1Path ? 'poe2' : 'poe1';
}

module.exports = {
  gameForProcess,
  gameFromLogText,
  gameFromLogPath,
  inferGameFromLogs,
  readLogTail,
  defaultGameProfileForLogs
};
