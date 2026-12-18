'use strict';

/**
 * Client.txt bridge for Services.
 *
 * The game writes its own system lines to Client.txt, so Nyxih can keep
 * presence and party-driven open spots in sync without touching the game:
 *   - "[INFO Client 123] : AFK mode is now ON. Autoreply "...""
 *   - "[INFO Client 123] : AFK mode is now OFF."
 *   - "[INFO Client 123] : Astra has joined the area."
 *   - "[INFO Client 123] : Astra has left the area."
 * Some builds/tools also log "has joined/left the party" and "has gone
 * offline"; those are accepted too. Whispers (`@From <name>: <message>` and
 * `@To <name>: <message>`) are emitted as passive `whisper` events so the
 * Services bridge can match an incoming request; they are never treated as
 * presence or party events. Global/local chat (`$Name:`, `#Name:`) is ignored.
 */

const fs = require('node:fs');
const { ClientLogWatcher } = require('../game/log-watcher');

const AFK_RE = /\[INFO Client \d+\]\s*:\s*AFK mode is now (ON|OFF)\.?(?:\s*Autoreply "(.*)")?/i;
const SYSTEM_RE = /\[INFO Client \d+\]\s*:\s*(.+?)\s*$/i;
const JOIN_PARTY_RE = /^(.+?) has joined the party\.?$/i;
const LEAVE_PARTY_RE = /^(.+?) has left the party\.?$/i;
const JOIN_AREA_RE = /^(.+?) has joined the area\.?$/i;
const LEAVE_AREA_RE = /^(.+?) has left the area\.?$/i;
const OFFLINE_RE = /^(.+?) has gone offline\.?$/i;
const SELF_JOIN_RE = /^You have joined the (?:party|area)\.?$/i;
const SELF_LEAVE_RE = /^You have left the (?:party|area)\.?$/i;
const WHISPER_RE = /\[INFO Client \d+\]\s*@(From|To)\s+([^:]+?):\s*(.*?)\s*$/i;
const TIMESTAMP_RE = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})/;
// PoE can keep "AFK mode is now ON" in the log while the player returns to the
// game; the window regaining focus is the reliable sign they are back. Treat it
// as an AFK-off signal so Services does not stay stuck on AFK while playing.
const FOCUS_GAINED_RE = /\[INFO Client \d+\]\s*\[WINDOW\] Gained focus/i;

const FRESH_AFK_MS = 15 * 60 * 1000;

function cleanPlayer(raw) {
  let name = String(raw || '').trim();
  const guild = name.match(/^<[^>]+>\s*(.+)$/);
  if (guild) name = guild[1];
  return name.replace(/[.\s]+$/g, '').trim();
}

function parseTimestamp(line) {
  const match = TIMESTAMP_RE.exec(String(line || ''));
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const value = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  ).getTime();
  return Number.isFinite(value) ? value : null;
}

/**
 * Parse one Client.txt line into Services events.
 * Returns [] for chat, area generation, combat lines and anything unknown.
 */
function parseServiceLogLine(line) {
  if (typeof line !== 'string' || !line.trim()) return [];
  const afk = AFK_RE.exec(line);
  if (afk) {
    return [
      {
        type: 'afk',
        afk: afk[1].toUpperCase() === 'ON',
        autoreply: afk[2] || '',
        at: parseTimestamp(line)
      }
    ];
  }
  if (FOCUS_GAINED_RE.test(line)) {
    return [
      {
        type: 'afk',
        afk: false,
        autoreply: '',
        focus: true,
        at: parseTimestamp(line)
      }
    ];
  }
  // Passive whisper events: used only for request matching / reply detection,
  // never as presence or party signals.
  const whisper = WHISPER_RE.exec(line);
  if (whisper) {
    const name = cleanPlayer(whisper[2]);
    if (name) {
      return [
        {
          type: 'whisper',
          from: name,
          message: String(whisper[3] || '').trim(),
          outgoing: whisper[1].toUpperCase() === 'TO',
          at: parseTimestamp(line)
        }
      ];
    }
  }
  const system = SYSTEM_RE.exec(line);
  if (!system) return [];
  const message = system[1];
  let match;
  if ((match = JOIN_PARTY_RE.exec(message))) {
    return [{ type: 'party', action: 'join', player: cleanPlayer(match[1]), at: parseTimestamp(line) }];
  }
  if ((match = LEAVE_PARTY_RE.exec(message))) {
    return [{ type: 'party', action: 'leave', player: cleanPlayer(match[1]), at: parseTimestamp(line) }];
  }
  if ((match = JOIN_AREA_RE.exec(message))) {
    return [{ type: 'area', action: 'join', player: cleanPlayer(match[1]), at: parseTimestamp(line) }];
  }
  if ((match = LEAVE_AREA_RE.exec(message))) {
    return [{ type: 'area', action: 'leave', player: cleanPlayer(match[1]), at: parseTimestamp(line) }];
  }
  if ((match = OFFLINE_RE.exec(message))) {
    return [{ type: 'party', action: 'offline', player: cleanPlayer(match[1]), at: parseTimestamp(line) }];
  }
  if (SELF_JOIN_RE.test(message)) return [{ type: 'self', action: 'join', at: parseTimestamp(line) }];
  if (SELF_LEAVE_RE.test(message)) return [{ type: 'self', action: 'leave', at: parseTimestamp(line) }];
  return [];
}

/** Latest AFK mode written in a batch of lines, or null if none. */
function latestAfkMode(lines) {
  if (!Array.isArray(lines)) return null;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (FOCUS_GAINED_RE.test(lines[index])) {
      return { afk: false, autoreply: '' };
    }
    const match = AFK_RE.exec(lines[index]);
    if (match) {
      return { afk: match[1].toUpperCase() === 'ON', autoreply: match[2] || '' };
    }
  }
  return null;
}

/**
 * Watches the configured Client.txt and emits live Services events.
 * Prime (existing tail) only restores AFK when the log was written recently,
 * so reopening Nyxih hours after a session never shows a stale AFK state.
 */
function createServicesLogBridge({
  getPath,
  onEvent = () => {},
  onStatus = () => {},
  enabled = true,
  pollMs = 2000,
  now = () => Date.now()
} = {}) {
  let watcher = null;
  let currentPath = '';
  let afk = false;
  let afkKnown = false;

  function status() {
    const raw = watcher ? watcher.status() : { watching: false, path: currentPath || null, error: null, size: 0 };
    return {
      watching: Boolean(enabled && raw.watching),
      path: raw.path || currentPath || null,
      error: raw.error || null,
      afk: Boolean(afkKnown && afk)
    };
  }

  function emit(event) {
    try {
      onEvent({ ...event, source: 'client-log' });
    } catch {
      /* listeners are best effort */
    }
  }

  function emitStatus() {
    try {
      onStatus(status());
    } catch {
      /* listeners are best effort */
    }
  }

  function handleLine(line) {
    for (const event of parseServiceLogLine(line)) {
      if (event.type === 'afk') {
        afk = event.afk;
        afkKnown = true;
      }
      emit(event);
    }
  }

  function start() {
    stop();
    currentPath = String(getPath?.() || '');
    afk = false;
    afkKnown = false;
    if (!enabled || !currentPath) {
      emitStatus();
      return;
    }
    watcher = new ClientLogWatcher({ pollMs });
    watcher.on('prime', (lines) => {
      const latest = latestAfkMode(lines);
      let fresh = false;
      try {
        fresh = now() - fs.statSync(currentPath).mtimeMs <= FRESH_AFK_MS;
      } catch {
        fresh = false;
      }
      if (latest && fresh) {
        afk = latest.afk;
        afkKnown = true;
        emit({ type: 'afk', afk, autoreply: latest.autoreply, initial: true });
      }
      emitStatus();
    });
    watcher.on('line', handleLine);
    watcher.on('reset', () => {
      afk = false;
      afkKnown = false;
      emit({ type: 'reset' });
      emitStatus();
    });
    watcher.on('status', emitStatus);
    watcher.start(currentPath);
    emitStatus();
  }

  function stop() {
    if (!watcher) return;
    watcher.removeAllListeners();
    watcher.stop();
    watcher = null;
  }

  function restartIfNeeded() {
    const nextPath = String(getPath?.() || '');
    if (nextPath !== currentPath) start();
  }

  return { start, stop, restartIfNeeded, status, parse: parseServiceLogLine };
}

module.exports = {
  AFK_RE,
  WHISPER_RE,
  FRESH_AFK_MS,
  parseServiceLogLine,
  latestAfkMode,
  parseTimestamp,
  createServicesLogBridge
};
