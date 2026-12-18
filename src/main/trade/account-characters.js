'use strict';

/**
 * Fetch the logged-in GGG account's character list for Services.
 *
 * Both requests use the existing Nyxih trade-login session cookies (the user
 * signs in through the normal trade login window):
 *   - PoE1: /api/profile gives the account name (with #discriminator), then
 *     /character-window/get-characters?accountName=<encoded>&realm=pc.
 *   - PoE2: pathofexile2.com's own account API used by its website,
 *     /internal-api/my-account/characters?realm=poe2&meta=latestCharacterId.
 *
 * This is the "proper character info" source: names, levels and classes come
 * straight from GGG, no Client.txt parsing or manual typing required. A 401/403
 * means the session for that game is missing/expired, so the UI can prompt for
 * the normal GGG login and refresh.
 */

const CHARACTER_RE = /^[\p{L}\p{N}_' .-]{2,32}$/u;
const POE1_PROFILE_URL = 'https://www.pathofexile.com/api/profile';
const POE1_CHARACTERS_URL = 'https://www.pathofexile.com/character-window/get-characters';
const POE2_CHARACTERS_URL =
  'https://pathofexile2.com/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId';
const DEFAULT_TIMEOUT_MS = 12_000;

function defaultFetch() {
  try {
    const electron = require('electron');
    const ses = electron?.session?.defaultSession;
    if (ses && typeof ses.fetch === 'function') {
      return (url, options) => ses.fetch(url, options);
    }
  } catch {
    /* plain Node (tests) */
  }
  if (typeof globalThis.fetch === 'function') return (url, options) => globalThis.fetch(url, options);
  return null;
}

function cleanCharacterLevel(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 100 ? number : null;
}

function cleanClassName(value) {
  const text = String(value ?? '').trim();
  return text && text.length <= 40 ? text : null;
}

function cleanLeague(value) {
  const raw = value && typeof value === 'object' ? value.name ?? value.label ?? value.id ?? '' : value;
  const text = String(raw ?? '').trim();
  return text && text.length <= 80 ? text : null;
}

function cleanCharacterName(value) {
  const name = String(value ?? '').trim();
  return CHARACTER_RE.test(name) ? name : '';
}

function truthyFlag(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return !['', '0', 'false', 'no', 'null', 'undefined'].includes(value.trim().toLowerCase());
  return Boolean(value);
}

/** GGG may keep deleted/removed characters in account payloads; never list them. */
function isDeletedCharacter(raw) {
  if (!raw || typeof raw !== 'object') return true;
  for (const key of ['deleted', 'isDeleted', 'removed', 'isRemoved', 'retired', 'isRetired']) {
    if (truthyFlag(raw[key])) return true;
  }
  if (truthyFlag(raw.deletedAt) || truthyFlag(raw.removedAt) || truthyFlag(raw.retiredAt)) return true;
  return typeof raw.status === 'string' && /delet|remov|retir/i.test(raw.status);
}

/**
 * Only the characters relevant to where the user is playing now: the current
 * game's live league (the league of GGG's newest/latest character). Deleted
 * rows are already removed by the mappers. If the payload carries no league
 * data, keep all alive characters rather than hiding everything.
 */
function selectCurrentLeagueCharacters(characters = []) {
  const list = (Array.isArray(characters) ? characters : []).filter(Boolean);
  if (!list.length) return [];
  const latest = list.find((entry) => entry.latest) || list[0];
  const league = String(latest?.league || '').trim().toLowerCase();
  if (!league) return list;
  const sameLeague = list.filter((entry) => String(entry.league || '').trim().toLowerCase() === league);
  return sameLeague.length ? sameLeague : list;
}

/** Map the PoE1 character-window array; the newest lastLoginTime is `latest`. */
function mapPoe1Characters(rawList, account = '') {
  if (!Array.isArray(rawList)) return [];
  const rows = rawList
    .map((raw) => {
      if (!raw || typeof raw !== 'object' || isDeletedCharacter(raw)) return null;
      const name = cleanCharacterName(raw.name);
      const level = cleanCharacterLevel(raw.level);
      if (!name || level == null) return null;
      const lastLoginTime = Number(raw.lastLoginTime) || 0;
      return {
        id: `${name.toLowerCase()}:poe1`,
        name,
        level,
        className: cleanClassName(raw.class ?? raw.className),
        league: cleanLeague(raw.league),
        game: 'poe1',
        realm: raw.realm || 'pc',
        lastLoginTime
      };
    })
    .filter(Boolean);
  let latest = null;
  for (const row of rows) {
    if (!latest || row.lastLoginTime > latest.lastLoginTime) latest = row;
  }
  return rows.map(({ lastLoginTime, ...row }) => ({
    ...row,
    latest: Boolean(latest && row.name === latest.name),
    account
  }));
}

/** Map the PoE2 internal-api `{data, meta.latestCharacterId}` payload. */
function mapPoe2Characters(rawPayload) {
  const list = Array.isArray(rawPayload?.data)
    ? rawPayload.data
    : Array.isArray(rawPayload)
      ? rawPayload
      : [];
  const latestId = rawPayload?.meta?.latestCharacterId != null ? String(rawPayload.meta.latestCharacterId) : '';
  const rows = list
    .map((raw) => {
      if (!raw || typeof raw !== 'object' || isDeletedCharacter(raw)) return null;
      const name = cleanCharacterName(raw.name);
      const level = cleanCharacterLevel(raw.level);
      if (!name || level == null) return null;
      const id = raw.id != null ? String(raw.id) : '';
      return {
        id: id || `${name.toLowerCase()}:poe2`,
        name,
        level,
        className: cleanClassName(raw.class ?? raw.className),
        league: cleanLeague(raw.league ?? raw.leagueName ?? raw.league_name),
        game: 'poe2',
        realm: 'poe2'
      };
    })
    .filter(Boolean);
  return rows.map((row, index) => ({
    ...row,
    latest: latestId ? row.id === latestId : index === 0
  }));
}

/**
 * Map the character list cached by the official GGG website's own session
 * (localStorage `common.characters-pcache` → `currentCharacters.value`).
 *
 * The website stores a token with internal PoE 2 scope and its already-fetched
 * characters. Reading that cache is much more reliable than calling
 * api.pathofexile.com (which needs a public OAuth app) or the internal API from
 * main (which Cloudflare challenges). Shape:
 *   { id, name, realm, class, league, level, lastLoginTime, expired }
 */
function mapSiteCacheCharacters({ characters = [], latestId = '', game = 'poe2', account = '' } = {}) {
  const targetGame = game === 'poe1' ? 'poe1' : 'poe2';
  const rows = (Array.isArray(characters) ? characters : [])
    .map((raw) => {
      if (!raw || typeof raw !== 'object' || isDeletedCharacter(raw) || raw.expired === true) return null;
      const realm = String(raw.realm || '').trim().toLowerCase();
      if (targetGame === 'poe1' && realm && !['pc', 'poe1'].includes(realm)) return null;
      if (targetGame === 'poe2' && realm && !['poe2', 'pc'].includes(realm)) return null;
      const name = cleanCharacterName(raw.name);
      const level = cleanCharacterLevel(raw.level);
      if (!name || level == null) return null;
      const id = raw.id != null ? String(raw.id) : `${name.toLowerCase()}:${targetGame}`;
      return {
        id,
        name,
        level,
        className: cleanClassName(raw.class ?? raw.className),
        league: cleanLeague(raw.league ?? raw.leagueName ?? raw.league_name),
        game: targetGame,
        realm: realm || (targetGame === 'poe2' ? 'poe2' : 'pc'),
        lastLoginTime: Number(raw.lastLoginTime) || 0,
        ...(account ? { account } : {})
      };
    })
    .filter(Boolean);
  if (!rows.length) return [];
  let latest = latestId != null && latestId !== ''
    ? rows.find((row) => row.id === String(latestId))
    : null;
  if (!latest) {
    latest = rows.reduce((best, row) => (row.lastLoginTime > (best?.lastLoginTime || 0) ? row : best), null) || rows[0];
  }
  return rows.map(({ lastLoginTime, ...row }) => ({
    ...row,
    latest: Boolean(latest && row.name === latest.name)
  }));
}

async function getJson(fetchImpl, url, { headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  let timer = null;
  try {
    const timeout = new Promise((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('timeout'));
      }, timeoutMs);
      timer.unref?.();
    });
    const response = await Promise.race([
      fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
          ...headers
        },
        signal: controller.signal,
        credentials: 'include'
      }),
      timeout
    ]);
    const status = Number(response.status) || 0;
    let json = null;
    let text = '';
    try {
      text = typeof response.text === 'function' ? await response.text() : '';
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!json && response && typeof response.json === 'function') {
      try {
        json = await response.json();
      } catch {
        json = null;
      }
    }
    return { ok: response.ok === true || (status >= 200 && status < 300), status, json, text };
  } catch (error) {
    return { ok: false, status: 0, json: null, text: '', error: error?.message || 'network' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function loggedOut(game, status, error) {
  return {
    game,
    loggedIn: false,
    loginRequired: true,
    characters: [],
    account: '',
    error: error || null
  };
}

async function fetchPoe1Characters({ fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const doFetch = fetchImpl || defaultFetch();
  if (!doFetch) return { game: 'poe1', loggedIn: false, loginRequired: true, characters: [], account: '', error: 'http-unavailable' };
  const headers = { Origin: 'https://www.pathofexile.com', Referer: 'https://www.pathofexile.com/' };
  const profile = await getJson(doFetch, POE1_PROFILE_URL, { headers, timeoutMs });
  if (profile.status === 401 || profile.status === 403) return loggedOut('poe1', profile.status);
  if (!profile.ok) return { game: 'poe1', loggedIn: false, loginRequired: false, characters: [], account: '', error: profile.error || `profile-http-${profile.status}` };
  const account = String(profile.json?.name || profile.json?.account?.name || '').trim();
  if (!account) return { game: 'poe1', loggedIn: false, loginRequired: true, characters: [], account: '', error: null };
  const url = `${POE1_CHARACTERS_URL}?accountName=${encodeURIComponent(account)}&realm=pc`;
  const res = await getJson(doFetch, url, { headers, timeoutMs });
  if (res.status === 401 || res.status === 403) {
    return { ...loggedOut('poe1', res.status), account };
  }
  if (!res.ok) return { game: 'poe1', loggedIn: true, loginRequired: false, characters: [], account, error: res.error || `characters-http-${res.status}` };
  if (!Array.isArray(res.json)) {
    return { game: 'poe1', loggedIn: true, loginRequired: false, characters: [], account, error: 'character-list-unavailable' };
  }
  return {
    game: 'poe1',
    loggedIn: true,
    loginRequired: false,
    characters: mapPoe1Characters(res.json, account),
    account,
    error: null
  };
}

async function fetchPoe2Characters({ fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const doFetch = fetchImpl || defaultFetch();
  if (!doFetch) return { game: 'poe2', loggedIn: false, loginRequired: true, characters: [], account: '', error: 'http-unavailable' };
  const headers = {
    Origin: 'https://pathofexile2.com',
    Referer: 'https://pathofexile2.com/',
    'X-Requested-With': 'XMLHttpRequest'
  };
  const res = await getJson(doFetch, POE2_CHARACTERS_URL, { headers, timeoutMs });
  if (res.status === 401 || res.status === 403) return loggedOut('poe2', res.status);
  if (!res.ok) return { game: 'poe2', loggedIn: false, loginRequired: false, characters: [], account: '', error: res.error || `characters-http-${res.status}` };
  const characters = mapPoe2Characters(res.json);
  return {
    game: 'poe2',
    loggedIn: true,
    loginRequired: false,
    characters,
    account: '',
    error: null
  };
}

/**
 * Fetch both realms. One missing/expired session never hides the other game's
 * characters; `login` reports per-game status for the login prompt.
 */
async function fetchAccountCharacters({ games = ['poe1', 'poe2'], fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const unique = [...new Set((Array.isArray(games) ? games : [games]).map((game) => (game === 'poe2' ? 'poe2' : 'poe1')))];
  const results = await Promise.all(
    unique.map((game) =>
      (game === 'poe2' ? fetchPoe2Characters : fetchPoe1Characters)({ fetchImpl, timeoutMs })
    )
  );
  const login = {};
  for (const result of results) {
    login[result.game] = {
      loggedIn: Boolean(result.loggedIn),
      loginRequired: Boolean(result.loginRequired),
      error: result.error || null
    };
  }
  const characters = results.flatMap((result) => result.characters || []);
  const account = results.map((result) => result.account).find(Boolean) || '';
  return {
    ok: true,
    games: unique,
    characters,
    login,
    account,
    errors: results.filter((result) => result.error).map((result) => ({ game: result.game, error: result.error }))
  };
}

module.exports = {
  POE1_CHARACTERS_URL,
  POE1_PROFILE_URL,
  POE2_CHARACTERS_URL,
  fetchAccountCharacters,
  fetchPoe1Characters,
  fetchPoe2Characters,
  mapPoe1Characters,
  mapPoe2Characters,
  mapSiteCacheCharacters,
  selectCurrentLeagueCharacters
};
