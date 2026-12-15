'use strict';

/**
 * Pure helpers for the live-search WebSocket protocols. Kept separate from
 * live-search.js so the URL/message rules can be unit-tested without Electron.
 *
 * PoE1 (www.pathofexile.com):
 *   wss://www.pathofexile.com/api/trade/live/<league>/<searchId>
 *   messages: { auth: true }, { new: [listingId, ...] }
 *
 * PoE2 (pathofexile2.com, the new trade site):
 *   wss://pathofexile2.com/api/trade/live/poe2/<league>/<searchId>
 *   messages: { auth: true }, { debug: true }, { count, result: [fetchEntry...] }
 * The new site's own live client maps the supplied fetch entries directly and
 * does not issue a separate fetch for them.
 *
 * Both hosts are driven by browser cookies; the old PoE2 /api/trade2/live
 * endpoint returns 401 even with a valid pathofexile.com session.
 */

const LIVE_POLICY = Object.freeze({
  // GGG's own live-search UI allows more, but 2 keeps our account well clear
  // of the 20-concurrent ceiling and the 50-attempts/24h budget.
  maxWatches: 2,
  // Live messages carry short-lived result tokens (their JWT exp is only a few
  // seconds away), so collect briefly and fetch promptly. The shared fetch
  // limiter still serializes/bounds the actual requests.
  batchDelayMs: 400,
  fetchBatchSize: 10,
  tokensPerFlush: 4,
  // Reconnect only for unexpected drops; auth/rate-limit closes never retry.
  retryDelaysMs: Object.freeze([15000, 30000])
});

function normalizeLiveGame(game) {
  return game === 'poe2' ? 'poe2' : 'poe1';
}

/**
 * @param {{game?: string, league: string, searchId: string, realm?: string}} options
 */
function buildLiveUrl({ game = 'poe2', league, searchId, realm } = {}) {
  const normalized = normalizeLiveGame(game);
  const safeLeague = encodeURIComponent(String(league || ''));
  const safeId = encodeURIComponent(String(searchId || ''));
  if (normalized === 'poe1') {
    return `wss://www.pathofexile.com/api/trade/live/${safeLeague}/${safeId}`;
  }
  // The new site's search-state route is /trade/search/poe2/<league>/<id>,
  // and its live code prefixes every realm except "pc". PoE2's realm is poe2.
  const selectedRealm = realm === undefined ? 'poe2' : String(realm || '');
  const realmPart = selectedRealm && selectedRealm !== 'pc'
    ? `/${encodeURIComponent(selectedRealm)}`
    : '';
  return `wss://pathofexile2.com/api/trade/live${realmPart}/${safeLeague}/${safeId}`;
}

function liveHost(game) {
  return normalizeLiveGame(game) === 'poe2'
    ? 'https://pathofexile2.com'
    : 'https://www.pathofexile.com';
}

function liveLoginUrl(game) {
  return normalizeLiveGame(game) === 'poe2'
    ? 'https://pathofexile2.com/login'
    : 'https://www.pathofexile.com/login';
}

/**
 * Parse a live-search WebSocket payload into a normalized event.
 * @param {string|Buffer|object} raw
 * @returns {{kind: 'auth'|'debug'|'new'|'results'|'unknown'|'error', ids?: string[], entries?: object[], count?: number, message?: string, payload?: object}}
 */
function parseLiveMessage(raw) {
  let data = raw;
  if (typeof raw === 'string' || Buffer.isBuffer(raw)) {
    try {
      data = JSON.parse(String(raw));
    } catch {
      return { kind: 'unknown', message: String(raw).slice(0, 200) };
    }
  }
  if (!data || typeof data !== 'object') return { kind: 'unknown' };
  if (data.auth) return { kind: 'auth', payload: data };
  if (data.debug) return { kind: 'debug', payload: data };
  if (data.error) {
    return {
      kind: 'error',
      message: typeof data.error === 'string' ? data.error : data.error.message || 'Live search error',
      payload: data
    };
  }
  if (Array.isArray(data.new)) {
    const ids = data.new
      .map((entry) => (typeof entry === 'string' ? entry : entry && entry.id))
      .filter(Boolean)
      .map(String);
    return { kind: 'new', ids, payload: data };
  }
  // New pathofexile2.com protocol: { count, result: [fetchEntry...] }.
  // Some variants wrap the entries in { result: [...] } as well.
  if (data.count !== undefined || data.result !== undefined) {
    let entries = data.result;
    // The same { count, result } envelope is used on PoE1 with a listing id
    // string (or comma-separated ids) instead of fetched entries.
    if (typeof entries === 'string') {
      const ids = entries.split(',').map((value) => value.trim()).filter(Boolean);
      return { kind: 'new', ids, count: Number(data.count) || ids.length, payload: data };
    }
    if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
      if (Array.isArray(entries.result)) entries = entries.result;
      else entries = [entries];
    }
    if (!Array.isArray(entries)) entries = [];
    const count = Number.isFinite(Number(data.count)) ? Number(data.count) : entries.length;
    if (entries.length || count > 0) {
      return { kind: 'results', entries, count, payload: data };
    }
  }
  return { kind: 'unknown', payload: data };
}

/** Delay before reconnecting after an unexpected drop, or null when out of retries. */
function retryDelay(attempts) {
  const index = Math.max(0, Math.min(LIVE_POLICY.retryDelaysMs.length - 1, Number(attempts) || 0));
  if ((Number(attempts) || 0) >= LIVE_POLICY.retryDelaysMs.length) return null;
  return LIVE_POLICY.retryDelaysMs[index];
}

function loginRequiredMessage(game) {
  return normalizeLiveGame(game) === 'poe2'
    ? 'Log in on pathofexile2.com to use Live Search for Path of Exile 2.'
    : 'Log in on pathofexile.com to use Live Search for Path of Exile 1.';
}

module.exports = {
  LIVE_POLICY,
  normalizeLiveGame,
  buildLiveUrl,
  liveHost,
  liveLoginUrl,
  parseLiveMessage,
  retryDelay,
  loginRequiredMessage
};
