'use strict';

/**
 * Read the official Path of Exile website's own signed-in session data.
 *
 * The website signs in through GGG OAuth and stores its internal session token
 * plus the account's character cache in localStorage (`__POESESSION`,
 * `__POEPROFILE`, `common.characters-pcache`). That token deliberately only has
 * `internal:poe2` scope, so a public `api.pathofexile.com` client (which requires
 * an OAuth app with `account:characters`) is not available to a local tool.
 * Calling the internal API directly from the Electron main process is challenged
 * by Cloudflare even when the browser session is valid. Reading the website's
 * own cache from a same-origin window avoids both problems, and gives us the
 * exact alive, current-league character list the user sees on the GGG site.
 *
 * Token values never leave this module. We only return booleans, the account
 * name, and the character cache.
 */

const { BrowserWindow } = require('electron');

const ORIGIN = {
  poe1: 'https://www.pathofexile.com/',
  poe2: 'https://pathofexile2.com/'
};

// The PoE 2 character cache is only fetched by the site's account overview /
// character list pages. The home page stores the account but not
// `common.characters-pcache`, which made the account view look empty right
// after a successful login even though the account was signed in.
const SESSION_PAGE = {
  poe1: 'https://www.pathofexile.com/',
  poe2: 'https://pathofexile2.com/my-account/overview'
};

const windows = new Map();      // game -> BrowserWindow
const loading = new Map();      // game -> Promise<BrowserWindow>

function normalizeGame(game) {
  return game === 'poe1' ? 'poe1' : 'poe2';
}

function originFor(game) {
  return ORIGIN[normalizeGame(game)];
}

function sessionPageFor(game) {
  return SESSION_PAGE[normalizeGame(game)];
}

function originOf(url) {
  try {
    const parsed = new URL(String(url || ''));
    return `${parsed.protocol}//${parsed.host}/`;
  } catch {
    return '';
  }
}

function matchesGameOrigin(game, url) {
  const wanted = originFor(game);
  // pathofexile.com and www.pathofexile.com are the same session site for PoE1.
  if (normalizeGame(game) === 'poe1') {
    const parsed = originOf(url);
    return parsed === 'https://www.pathofexile.com/' || parsed === 'https://pathofexile.com/';
  }
  return originOf(url) === wanted;
}

function blank(game, error = '') {
  return {
    game: normalizeGame(game),
    ok: false,
    hasSessionToken: false,
    hasRefreshToken: false,
    hasCharactersCache: false,
    characters: [],
    latestId: '',
    profileName: '',
    cacheTimestamp: null,
    tokenExpiresAt: 0,
    error: error || null
  };
}

async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms);
        timer.unref?.();
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function ensureWindow(game) {
  const target = normalizeGame(game);
  const existing = windows.get(target);
  if (existing && !existing.isDestroyed()) return existing;
  if (loading.has(target)) return loading.get(target);
  const task = (async () => {
    const win = new BrowserWindow({
      show: false,
      focusable: false,
      skipTaskbar: true,
      width: 960,
      height: 700,
      webPreferences: {
        session: require('electron').session.defaultSession,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        spellcheck: false,
        backgroundThrottling: false
      }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    windows.set(target, win);
    win.on('closed', () => {
      if (windows.get(target) === win) windows.delete(target);
    });
    try {
      await withTimeout(win.loadURL(sessionPageFor(target)), 12_000);
    } catch {
      /* Cloudflare/the site may be slow or down; localStorage can still be read. */
    }
    return win;
  })();
  loading.set(target, task);
  try {
    return await task;
  } finally {
    loading.delete(target);
  }
}

async function loadSessionPageAndRead(win, target, { previousTimestamp = null } = {}) {
  try {
    await withTimeout(win.loadURL(sessionPageFor(target)), 12_000);
  } catch {
    /* keep whatever persisted state is readable */
  }
  let raw = await readLocalState(win);
  // PoE 2's overview page fetches the character list after the document
  // finishes loading. Wait briefly for that cache (or for a refresh to produce
  // a new timestamp) instead of reporting the old/empty list.
  if (normalizeGame(target) === 'poe2') {
    const started = Date.now();
    const deadline = started + 6_000;
    while (Date.now() < deadline) {
      if (raw && raw.hasSessionToken && raw.hasCharactersCache) {
        const fresh = !previousTimestamp || raw.cacheTimestamp !== previousTimestamp;
        if (fresh || Date.now() - started > 1_500) break;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
      raw = await readLocalState(win);
    }
  } else {
    await new Promise((resolve) => setTimeout(resolve, 500));
    raw = await readLocalState(win);
  }
  return raw;
}

function readLocalState(win) {
  return win.webContents.executeJavaScript(`(() => {
    try {
      const readJson = (key) => {
        try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
      };
      const token = localStorage.getItem('__POESESSION') || '';
      let tokenExpiresAt = 0;
      try {
        const parts = token.split('.');
        if (parts.length >= 2) {
          const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
          tokenExpiresAt = Number(payload.exp) || 0;
        }
      } catch { /* opaque token */ }
      const profile = readJson('__POEPROFILE');
      const charactersCache = readJson('common.characters-pcache');
      const accountCache = readJson('common.account-pcache');
      const chars = charactersCache && charactersCache.currentCharacters && Array.isArray(charactersCache.currentCharacters.value)
        ? charactersCache.currentCharacters.value
        : null;
      return {
        ok: true,
        hasSessionToken: Boolean(token),
        hasRefreshToken: Boolean(localStorage.getItem('__POEREFRESH')),
        hasCharactersCache: chars !== null,
        characters: chars || [],
        latestId: charactersCache && charactersCache.latestCharacter && charactersCache.latestCharacter.value
          ? String(charactersCache.latestCharacter.value.id || '')
          : '',
        profileName: String(
          profile && profile.name
            || accountCache && accountCache.currentAccount && accountCache.currentAccount.value && accountCache.currentAccount.value.name
            || ''
        ).trim(),
        cacheTimestamp: charactersCache && charactersCache.currentCharacters ? charactersCache.currentCharacters.timestamp || null : null,
        tokenExpiresAt
      };
    } catch (error) {
      return { ok: false, error: String(error && error.message || error) };
    }
  })()`);
}

function normalizeState(game, raw) {
  if (!raw || raw.ok === false) return blank(game, raw?.error || 'site-session-unreadable');
  return {
    game: normalizeGame(game),
    ok: true,
    hasSessionToken: Boolean(raw.hasSessionToken),
    hasRefreshToken: Boolean(raw.hasRefreshToken),
    hasCharactersCache: Boolean(raw.hasCharactersCache),
    characters: Array.isArray(raw.characters) ? raw.characters : [],
    latestId: String(raw.latestId || ''),
    profileName: String(raw.profileName || ''),
    cacheTimestamp: raw.cacheTimestamp || null,
    tokenExpiresAt: Number(raw.tokenExpiresAt) || 0,
    error: null
  };
}

/**
 * Read the GGG website session for one game. When a live login window is on the
 * matching origin we read it there (best Cloudflare state); otherwise a hidden
 * same-origin reader is reused. `refresh` reloads the site to make its cache
 * newer before reading.
 */
async function readGggSiteSession(game, { window: preferred = null, refresh = false } = {}) {
  const target = normalizeGame(game);
  try {
    if (
      preferred &&
      !preferred.isDestroyed() &&
      !preferred.webContents.isDestroyed() &&
      matchesGameOrigin(target, preferred.webContents.getURL())
    ) {
      let raw = await readLocalState(preferred);
      const needsAccountPage = Boolean(
        raw &&
        raw.ok &&
        raw.hasSessionToken &&
        (refresh || !raw.hasCharactersCache)
      );
      // Do not navigate the live login window here: it may be mid-flow and
      // navigation triggers extra did-navigate/login checks. Let the hidden
      // reader load the account page, then read the shared origin storage.
      if (raw && raw.ok && !needsAccountPage) return normalizeState(target, raw);
    }
    const win = await ensureWindow(target);
    let raw = await readLocalState(win);
    const needsAccountPage = Boolean(
      raw &&
      raw.ok &&
      raw.hasSessionToken &&
      (refresh || !raw.hasCharactersCache)
    );
    if (needsAccountPage) {
      raw = await loadSessionPageAndRead(win, target, {
        previousTimestamp: raw.cacheTimestamp || null
      });
    }
    return normalizeState(target, raw);
  } catch (error) {
    return blank(target, String(error?.message || error || 'site-session-unavailable'));
  }
}

function closeGggSessionWindows() {
  for (const win of windows.values()) {
    try {
      if (win && !win.isDestroyed()) win.destroy();
    } catch {
      /* best effort */
    }
  }
  windows.clear();
  loading.clear();
}

module.exports = {
  ORIGIN,
  closeGggSessionWindows,
  matchesGameOrigin,
  readGggSiteSession
};
