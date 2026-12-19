'use strict';

/**
 * Live search watcher for Path of Exile 1 and Path of Exile 2.
 *
 * PoE1: www.pathofexile.com API + WebSocket (verified working with the normal
 *       pathofexile.com login session).
 * PoE2: the new pathofexile2.com trade site. Its live WebSocket lives at
 *       /api/trade/live/poe2/<league>/<searchId> and is authenticated with the
 *       pathofexile2.com browser session (not the old /api/trade2/live route,
 *       which returns 401).
 *
 * Safety limits:
 *  - at most 2 watchers at once (LIVE_POLICY.maxWatches);
 *  - live messages carry short-lived result tokens (JWT exp is only ~8 s), so
 *    tokens are collected briefly and each fetched promptly; the shared fetch
 *    limiter serializes and bounds the requests;
 *  - no retry on 401/403/429 or close 1013, and at most two backed-off retries
 *    for an unexpected drop;
 *  - every watcher is closed when Trade Search closes or the app exits.
 */

const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('ws');
const { request } = require('./http');
const { gameConfig } = require('./game');
const { loginProfile, mapFetchedListings } = require('./search-service');
const { fetchAccountCharacters, selectCurrentLeagueCharacters } = require('./account-characters');
const {
  LIVE_POLICY,
  normalizeLiveGame,
  buildLiveUrl,
  liveHost,
  loginRequiredMessage,
  parseLiveMessage,
  retryDelay
} = require('./live-protocol');

const watchers = new Map();
let nextWatchId = 1;

function electron() {
  try {
    return require('electron');
  } catch {
    return null;
  }
}

function debugFile() {
  return process.env.APPDATA ? path.join(process.env.APPDATA, 'Nyxih', 'trade-live-debug.log') : null;
}

function debug(entry) {
  const file = debugFile();
  if (!file) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, 'utf8');
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    if (lines.length > 120) fs.writeFileSync(file, `${lines.slice(-120).join('\n')}\n`, 'utf8');
  } catch {
    /* diagnostics only */
  }
}

async function getCookieHeader(host) {
  const el = electron();
  if (!el?.session?.defaultSession) return '';
  try {
    const cookies = new Map();
    for (const url of [host, `${host}/trade`]) {
      const found = await el.session.defaultSession.cookies.get({ url });
      for (const cookie of found) {
        cookies.set(`${cookie.domain}|${cookie.path}|${cookie.name}`, cookie);
      }
    }
    return [...cookies.values()].map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  } catch {
    return '';
  }
}

async function getUserAgent() {
  const el = electron();
  try {
    return el?.session?.defaultSession?.getUserAgent?.()
      || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
  } catch {
    return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
  }
}

/**
 * Login status for the new PoE2 trade site. Its HTTP API expects a DPoP bearer
 * token (the site's own JS adds it), but the WebSocket handshake can only carry
 * cookies; logging in through the OAuth flow sets a pathofexile2.com POESESSID.
 * We therefore treat that session cookie as the login marker. A stale cookie
 * still fails safely: the live handshake reports 401/403 and surfaces the login
 * prompt instead of retrying.
 */
async function newSiteProfile() {
  try {
    const host = 'https://pathofexile2.com';
    const el = electron();
    if (!el?.session?.defaultSession) return { loggedIn: false, account: '' };
    const cookies = await el.session.defaultSession.cookies.get({ url: host });
    const session = cookies.find((cookie) => cookie.name === 'POESESSID' && cookie.value);
    return { loggedIn: Boolean(session), account: '' };
  } catch {
    return { loggedIn: false, account: '' };
  }
}

async function liveLoginStatus(game = 'poe2') {
  if (normalizeLiveGame(game) === 'poe2') return newSiteProfile();
  try {
    return await loginProfile();
  } catch {
    return { loggedIn: false, account: '' };
  }
}

/* ==========================================================================
   Validated login status — real API check, not cookie-presence.
   This is the single source of truth for "is the user actually logged in to GGG?"
   Cached for 12 seconds to avoid hammering the endpoint; invalidated by
   login-ok / logout events (caller clears the cache).
   ========================================================================== */

let _validatedCache = null;   // { game, result, ts }
let _validatedTTL = 12_000;   // 12 s for a validated session
let _validatedMissTTL = 2_000; // short TTL so a fresh login is noticed quickly
let _accountFetcher = null;

/**
 * Main installs a fetcher that reads the GGG website's own signed-in cache
 * (localStorage token + characters). When set it replaces the cookie-gated
 * direct API probe; account-characters.js stays pure for its unit tests.
 */
function setAccountFetcher(fetcher) {
  _accountFetcher = typeof fetcher === 'function' ? fetcher : null;
  clearValidatedCache();
}

function clearValidatedCache() {
  _validatedCache = null;
}

async function hasSessionCookie(game) {
  const el = electron();
  const ses = el?.session?.defaultSession;
  if (!ses) return false;
  try {
    // PoE 2 signs in through the GGG OAuth page on www.pathofexile.com, which
    // can leave the session cookie on either host. Check both, but still treat
    // the cookie only as a cheap gate — the account API call below decides.
    const urls = game === 'poe2'
      ? ['https://pathofexile2.com', 'https://www.pathofexile2.com', 'https://www.pathofexile.com', 'https://pathofexile.com']
      : ['https://www.pathofexile.com', 'https://pathofexile.com'];
    for (const url of urls) {
      const cookies = await ses.cookies.get({ url });
      if (cookies.some((cookie) => cookie.name === 'POESESSID' && cookie.value)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function validatedLoginStatus(game = 'poe2') {
  const norm = normalizeLiveGame(game);
  const loggedOut = { game: norm, loggedIn: false, loginRequired: true, error: null, account: '', league: '', character: '', characters: [] };
  const now = Date.now();
  if (_validatedCache && _validatedCache.game === norm) {
    const ttl = _validatedCache.result.loggedIn ? _validatedTTL : _validatedMissTTL;
    if (now - _validatedCache.ts < ttl) return _validatedCache.result;
  }

  // Without an installed site-cache fetcher (unit tests / fallback), use the
  // cheap cookie gate first. The real app uses the website session reader,
  // because GGG's direct internal API is Cloudflare-challenged from main.
  if (!_accountFetcher && !(await hasSessionCookie(norm))) {
    return loggedOut;
  }

  let result;
  try {
    const fetched = _accountFetcher
      ? await _accountFetcher({ games: [norm] })
      : await fetchAccountCharacters({ games: [norm] });
    const login = fetched.login?.[norm] || {};
    if (login.loggedIn) {
      const alive = selectCurrentLeagueCharacters(
        (fetched.characters || []).filter((entry) => entry.game === norm)
      );
      const latest = alive.find((entry) => entry.latest) || alive[0] || null;
      result = {
        game: norm,
        loggedIn: true,
        loginRequired: false,
        charactersKnown: Boolean(login.charactersKnown),
        error: null,
        account: fetched.account || '',
        league: latest?.league || '',
        character: latest?.name || '',
        characters: alive
      };
    } else {
      result = { ...loggedOut, loginRequired: Boolean(login.loginRequired), error: login.error || null };
    }
  } catch (error) {
    result = { ...loggedOut, loginRequired: false, error: error?.message || 'validation failed' };
  }

  _validatedCache = { game: norm, result, ts: now };
  return result;
}

function publicWatch(watch) {
  return {
    id: watch.id,
    game: watch.game,
    league: watch.league,
    searchId: watch.searchId,
    label: watch.label,
    status: watch.status,
    message: watch.message,
    hits: watch.hits,
    attempts: watch.attempts,
    createdAt: watch.createdAt,
    updatedAt: watch.updatedAt
  };
}

function emit(watch, type, extra = {}) {
  watch.updatedAt = Date.now();
  const payload = { type, watch: publicWatch(watch), ...extra };
  try {
    watch.onEvent?.(payload);
  } catch {
    /* UI may be gone */
  }
}

function setState(watch, status, message, extra = {}) {
  watch.status = status;
  watch.message = message || '';
  emit(watch, 'status', extra);
}

function clearTimers(watch) {
  if (watch.flushTimer) {
    clearTimeout(watch.flushTimer);
    watch.flushTimer = null;
  }
  if (watch.retryTimer) {
    clearTimeout(watch.retryTimer);
    watch.retryTimer = null;
  }
}

function closeSocket(watch) {
  const socket = watch.socket;
  watch.socket = null;
  if (!socket) return;
  try {
    socket.removeAllListeners();
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close(1000, 'Nyxih stopped live search');
    } else {
      socket.terminate();
    }
  } catch {
    /* close is best effort */
  }
}

function hardFail(watch, status, message) {
  watch.hardFailed = true;
  clearTimers(watch);
  watch.status = status;
  watch.message = message;
  closeSocket(watch);
  emit(watch, 'status');
}

async function connect(watch) {
  if (watch.stopped || watch.hardFailed) return;
  clearTimers(watch);
  const host = liveHost(watch.game);
  const url = buildLiveUrl({
    game: watch.game,
    league: watch.league,
    searchId: watch.searchId,
    realm: watch.game === 'poe2' ? 'poe2' : undefined
  });
  const cookie = await getCookieHeader(host);
  if (!cookie) {
    hardFail(watch, 'login-required', loginRequiredMessage(watch.game));
    return;
  }
  if (watch.stopped || watch.hardFailed) return;
  setState(watch, 'connecting', 'Connecting to live search…');
  debug({ event: 'connect', watch: watch.id, game: watch.game, url, attempt: watch.attempts });

  let socket;
  try {
    socket = new WebSocket(url, {
      origin: host,
      headers: {
        Cookie: cookie,
        Referer: `${host}/trade`,
        'User-Agent': await getUserAgent(),
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache'
      },
      handshakeTimeout: 15000,
      perMessageDeflate: false,
      followRedirects: false
    });
  } catch (error) {
    hardFail(watch, 'error', error?.message || 'Could not start live search.');
    return;
  }
  watch.socket = socket;

  socket.on('open', () => {
    if (watch.stopped || watch.hardFailed || watch.socket !== socket) return;
    debug({ event: 'open', watch: watch.id, game: watch.game, url });
    setState(watch, 'connecting', 'Connected — waiting for authentication…');
  });

  socket.on('message', (raw) => {
    if (watch.stopped || watch.hardFailed || watch.socket !== socket) return;
    const message = parseLiveMessage(raw);
    const keys = message.payload && typeof message.payload === 'object'
      ? Object.keys(message.payload).slice(0, 12)
      : [];
    const rawResult = message.payload && typeof message.payload === 'object' ? message.payload.result : undefined;
    const resultShape = rawResult === null
      ? 'null'
      : Array.isArray(rawResult)
        ? `array(${rawResult.length})`
        : typeof rawResult;
    const resultKeys = rawResult && typeof rawResult === 'object' && !Array.isArray(rawResult)
      ? Object.keys(rawResult).slice(0, 10)
      : [];
    const resultPreview = typeof rawResult === 'string'
      ? `token(${rawResult.length})`
      : Array.isArray(rawResult) && rawResult[0] && typeof rawResult[0] === 'object'
        ? `entries(${rawResult.length})`
        : '';
    debug({
      event: 'message',
      watch: watch.id,
      game: watch.game,
      kind: message.kind,
      keys,
      count: message.count,
      ids: message.ids?.length,
      entries: message.entries?.length,
      resultShape,
      resultKeys,
      resultPreview
    });
    if (message.kind === 'auth') {
      setState(watch, 'searching', 'Live — watching for new listings');
      return;
    }
    if (message.kind === 'debug') return;
    if (message.kind === 'error') {
      hardFail(watch, 'error', message.message || 'Live search error.');
      return;
    }
    if (message.kind === 'new') {
      if (watch.status !== 'searching') setState(watch, 'searching', 'Live — watching for new listings');
      for (const id of message.ids || []) queueId(watch, id);
      return;
    }
    if (message.kind === 'results') {
      if (watch.status !== 'searching') setState(watch, 'searching', 'Live — watching for new listings');
      void deliverNewSiteResults(watch, message.entries || [], message.count || 0).catch((error) => {
        debug({ event: 'deliver-error', watch: watch.id, message: error?.message });
        setState(watch, 'error', error?.message || 'Could not process live results.');
      });
    }
  });

  socket.on('unexpected-response', (_req, response) => {
    if (watch.stopped || watch.hardFailed || watch.socket !== socket) return;
    let body = '';
    response.on('data', (chunk) => {
      if (body.length < 600) body += chunk.toString();
    });
    response.on('end', () => {
      const status = Number(response.statusCode) || 0;
      const retryAfter = Number(response.headers['retry-after']) || null;
      const headers = {
        status,
        retryAfter,
        accountLimit: response.headers['x-rate-limit-account'] || null,
        ipLimit: response.headers['x-rate-limit-ip'] || null
      };
      debug({ event: 'handshake-rejected', watch: watch.id, game: watch.game, headers, body: body.slice(0, 300) });
      if (status === 401 || status === 403) {
        hardFail(watch, 'login-required', loginRequiredMessage(watch.game));
      } else if (status === 429) {
        hardFail(watch, 'rate-limited', `Rate limit is active for your account${retryAfter ? ` — try again in ${retryAfter}s` : ''}.`);
      } else {
        hardFail(watch, 'error', `Live search handshake failed${status ? ` (HTTP ${status})` : ''}.`);
      }
    });
    response.on('error', () => {});
  });

  socket.on('error', (error) => {
    debug({ event: 'socket-error', watch: watch.id, game: watch.game, message: error?.message });
  });

  socket.on('close', (code, reasonBuffer) => {
    if (watch.socket === socket) watch.socket = null;
    const reason = String(reasonBuffer || '').slice(0, 200);
    debug({ event: 'close', watch: watch.id, game: watch.game, code, reason, attempts: watch.attempts });
    if (watch.stopped || watch.hardFailed) return;
    if (code === 1013) {
      hardFail(watch, 'rate-limited', 'Rate-limiting is active for your account — live search stopped.');
      return;
    }
    const delay = retryDelay(watch.attempts);
    if (delay === null) {
      hardFail(watch, 'error', 'Live search disconnected. Click Retry live or press Live again.');
      return;
    }
    watch.attempts += 1;
    setState(watch, 'waiting', `Disconnected${code ? ` (${code})` : ''} — reconnecting in ${Math.round(delay / 1000)}s…`);
    watch.retryTimer = setTimeout(() => {
      watch.retryTimer = null;
      if (watch.stopped || watch.hardFailed) return;
      void connect(watch);
    }, delay);
    watch.retryTimer.unref?.();
  });
}

function queueId(watch, id) {
  const value = String(id || '');
  if (!value || watch.seenIds.has(value)) return;
  watch.seenIds.add(value);
  if (watch.buffer.length >= 100) {
    debug({ event: 'buffer-overflow', watch: watch.id, dropped: value });
    return;
  }
  watch.buffer.push(value);
  if (!watch.flushTimer && !watch.fetching) {
    watch.flushTimer = setTimeout(() => {
      watch.flushTimer = null;
      void flush(watch);
    }, LIVE_POLICY.batchDelayMs);
    watch.flushTimer.unref?.();
  }
}

async function flush(watch) {
  if (watch.stopped || watch.hardFailed || watch.fetching || !watch.buffer.length) return;
  watch.fetching = true;
  const ids = watch.buffer.splice(0, LIVE_POLICY.tokensPerFlush || 4);
  debug({ event: 'flush', watch: watch.id, game: watch.game, batch: ids.length });
  let lastError = null;
  const freshAll = [];
  try {
    for (const token of ids) {
      if (watch.stopped || watch.hardFailed) break;
      try {
        const listings = await fetchLiveListings(watch, [token]);
        const fresh = listings.filter((listing) => listing && listing.id && !watch.emittedIds.has(listing.id));
        for (const listing of fresh) watch.emittedIds.add(listing.id);
        debug({ event: 'flush-ok', watch: watch.id, game: watch.game, batch: 1, fresh: fresh.length });
        freshAll.push(...fresh);
      } catch (error) {
        lastError = error;
        debug({ event: 'fetch-error', watch: watch.id, game: watch.game, batch: 1, status: error?.status, message: error?.message });
        if (error?.status === 429 || error?.status === 403) {
          hardFail(watch, 'rate-limited', error.message || 'Rate limit reached while fetching live results.');
          break;
        }
      }
    }
    if (!watch.stopped && !watch.hardFailed && freshAll.length) {
      watch.status = 'searching';
      watch.message = 'Live — watching for new listings';
      watch.hits += freshAll.length;
      emit(watch, 'listings', { listings: freshAll, count: freshAll.length });
      try {
        watch.onNotify?.({ watch: publicWatch(watch), listings: freshAll, count: freshAll.length });
      } catch {
        /* notification is best effort */
      }
    }
    if (!watch.stopped && !watch.hardFailed && lastError) {
      setState(watch, 'searching', `Live — some new listings could not be fetched (${lastError.message || 'request failed'}).`);
    }
  } finally {
    watch.fetching = false;
    if (!watch.stopped && !watch.hardFailed && watch.buffer.length) {
      if (!watch.flushTimer) {
        watch.flushTimer = setTimeout(() => {
          watch.flushTimer = null;
          void flush(watch);
        }, 250);
        watch.flushTimer.unref?.();
      }
    }
  }
}

async function fetchLiveListings(watch, ids) {
  const config = gameConfig(watch.game);
  const entries = [];
  // Live messages carry a single short-lived token per new listing batch. The
  // old fetch endpoint accepted one token per request; sending several tokens
  // comma-joined returns "Invalid query; Token is invalid". Fetch each token
  // promptly, one request at a time (the shared limiter bounds the rate).
  for (const token of ids) {
    const url = `${config.fetch}/${encodeURIComponent(token)}?query=${encodeURIComponent(watch.searchId)}${watch.game === 'poe2' ? '&realm=poe2' : ''}`;
    const { json } = await request(url, { policy: 'fetch' });
    entries.push(...(json.result || []));
  }
  return mapFetchedListings(
    { result: entries },
    { normalized: watch.game, league: watch.league, cacheDir: watch.cacheDir }
  );
}

function looksMapped(entry) {
  return Boolean(entry && !entry.listing && !entry.item && (entry.price || entry.account || entry.whisper !== undefined));
}

async function deliverNewSiteResults(watch, entries, count) {
  if (watch.stopped || watch.hardFailed || watch.game !== 'poe2') return;
  let listings;
  if (entries.length && entries.every(looksMapped)) {
    listings = entries;
  } else {
    listings = await mapFetchedListings(
      { result: entries },
      { normalized: 'poe2', league: watch.league, cacheDir: watch.cacheDir }
    );
  }
  const fresh = listings.filter((listing) => listing && listing.id && !watch.emittedIds.has(listing.id));
  for (const listing of fresh) watch.emittedIds.add(listing.id);
  const increment = Math.max(fresh.length, count || 0, fresh.length ? 1 : 0);
  if (!fresh.length) {
    debug({ event: 'results-empty', watch: watch.id, entries: entries.length, count });
    return;
  }
  watch.hits += increment;
  emit(watch, 'listings', { listings: fresh, count: increment });
  try {
    watch.onNotify?.({ watch: publicWatch(watch), listings: fresh, count: increment });
  } catch {
    /* notification is best effort */
  }
}

/**
 * Start watching one search. Only two watchers may exist at once.
 * @param {{game?: string, league: string, searchId: string, label?: string, cacheDir?: string, onEvent?: Function, onNotify?: Function}} options
 */
async function start(options = {}) {
  const game = normalizeLiveGame(options.game);
  const league = String(options.league || '').trim();
  const searchId = String(options.searchId || '').trim();
  if (!league || !searchId) {
    return { ok: false, reason: 'invalid', message: 'Run a search before starting Live Search.' };
  }
  if (watchers.size >= LIVE_POLICY.maxWatches) {
    return {
      ok: false,
      reason: 'limit',
      message: `Live Search limit reached (${LIVE_POLICY.maxWatches} at once). Stop one first.`
    };
  }
  const auth = await liveLoginStatus(game);
  if (!auth.loggedIn) {
    return {
      ok: false,
      reason: 'login-required',
      game,
      message: loginRequiredMessage(game)
    };
  }
  const watch = {
    id: `live-${Date.now().toString(36)}-${nextWatchId++}`,
    game,
    league,
    searchId,
    label: String(options.label || '').slice(0, 80),
    cacheDir: options.cacheDir || '',
    status: 'connecting',
    message: 'Starting live search…',
    hits: 0,
    attempts: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    stopped: false,
    hardFailed: false,
    socket: null,
    retryTimer: null,
    flushTimer: null,
    fetching: false,
    buffer: [],
    seenIds: new Set(),
    emittedIds: new Set(),
    onEvent: options.onEvent,
    onNotify: options.onNotify
  };
  watchers.set(watch.id, watch);
  debug({ event: 'start', watch: watch.id, game, league, searchId });
  emit(watch, 'status');
  void connect(watch);
  return { ok: true, watch: publicWatch(watch) };
}

function stop(id) {
  const targets = id ? [watchers.get(id)].filter(Boolean) : [...watchers.values()];
  const stopped = [];
  for (const watch of targets) {
    watch.stopped = true;
    clearTimers(watch);
    closeSocket(watch);
    watch.status = 'stopped';
    watch.message = 'Live search stopped.';
    watch.buffer = [];
    watchers.delete(watch.id);
    emit(watch, 'status');
    debug({ event: 'stop', watch: watch.id, game: watch.game });
    stopped.push(watch.id);
  }
  return { ok: true, stopped };
}

function stopAll() {
  return stop();
}

function getState() {
  return [...watchers.values()].map(publicWatch);
}

module.exports = {
  newSiteProfile,
  liveLoginStatus,
  validatedLoginStatus,
  setAccountFetcher,
  clearValidatedCache,
  start,
  stop,
  stopAll,
  getState,
  _policy: LIVE_POLICY
};
