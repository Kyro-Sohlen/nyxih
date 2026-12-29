'use strict';

/**
 * Main-process Services live bridge.
 *
 * Owns the service token (via token-store), the presence heartbeat, the request
 * desk state, incoming-request popup matching and the one-action game sends.
 * Everything Electron-specific is injected:
 *
 *   settings        settings store ({ get(), update(patch) })
 *   tokenStore      token-store instance (or {safeStorage, userDataDir})
 *   fetchImpl       fetch implementation (tests inject a fake)
 *   getProfile      () => {game, league, character, className, level}
 *   getGameState    () => {running, focused}
 *   getLogStatus    () => {watching, path, error, afk}
 *   game            {focus(), send(text), copy(text)} — one send = one action
 *   onStatus        full servicesStatus() payload sink (nyxih:services:status)
 *   onIncoming      desk state (or null) sink (nyxih:services:incoming-state)
 *   onShowPopup     opens/updates the standalone New request popup
 *
 * No network calls happen at construction or `start()` when unlinked. All
 * public methods resolve to plain objects and never throw.
 */

const { createTokenStore } = require('./token-store');
const { createApiClient, errorPayload } = require('./api');
const {
  activeIncoming,
  buildDeskState,
  buildInitialWhisper,
  buildPopupData,
  chooseNewPopupRequest,
  cleanCharacterName,
  declineWhisper,
  deskSignature,
  inviteLine,
  isActiveStatus,
  isPopupStatus,
  listingTitleFor,
  matchAcceptedBuyer,
  matchIncomingRequest,
  parseIncomingWhisper,
  parseReplyWhisper,
  requestBuyerCharacter,
  requestSellerCharacter,
  sanitizeChatLine,
  whisperLine
} = require('./incoming');

const DEFAULT_HEARTBEAT_MS = 60_000;
const DEFAULT_INCOMING_POLL_MS = 5_000;
const PRESENCE_TTL_MS = 180_000;
const DEFAULT_FOCUS_DELAY_MS = 120;
const DEFAULT_REQUEST_TIMEOUT_MS = 8_000;
const DEFAULT_HEALTH_TIMEOUT_MS = 3_000;
const DEFAULT_IDENTITY_TIMEOUT_MS = 3_500;
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 1_500;
const DEFAULT_POE_ACCOUNT_TIMEOUT_MS = 5_000;
const PRESENCE_MODES = new Set(['available', 'afk', 'offline']);
const MAX_SHOWN_INCOMING = 500;
const NOT_LINKED = { code: 'not_linked', message: 'Link a Services identity first.' };
// Same character rules the Worker enforces (`cleanCharacter`): 2–32 letters,
// numbers, spaces, apostrophes, dots, dashes or underscores.
const CHARACTER_RE = /^[\p{L}\p{N}_' .-]{2,32}$/u;
const ACTIVE_LISTING_FIELDS = [
  'game',
  'league',
  'category',
  'subtype',
  'title',
  'description',
  'priceAmount',
  'priceCurrency',
  'details'
];

function emptyProfile() {
  return { game: '', league: '', character: '', className: null, level: null };
}

function profileSignature(profile) {
  return [
    profile.game || '',
    profile.league || '',
    profile.character || '',
    profile.className || '',
    profile.level == null ? '' : profile.level
  ].join('|');
}

function validLevel(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 100 ? number : null;
}

/** A character name the Services backend will accept, or ''. */
function validCharacterName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim();
  return name && CHARACTER_RE.test(name) ? name : '';
}

function identityError(code, field, message) {
  return { ok: false, error: { code, field, message }, message };
}

/**
 * Resolve the identity character + level from the Client.txt profile.
 *
 * The profile is authoritative: a client-sent character/level can never override
 * it. `fallbackCharacter` lets an update keep the already-linked character when
 * Client.txt has no character right now. Missing/invalid data returns an
 * actionable structured error before any API call.
 */
function resolveIdentityProfile(profile, { fallbackCharacter = '' } = {}) {
  const rawCharacter =
    profile && typeof profile.character === 'string' ? profile.character.trim() : '';
  const profileCharacter = validCharacterName(rawCharacter);
  const existingCharacter = validCharacterName(fallbackCharacter);
  if (!profileCharacter && rawCharacter && !existingCharacter) {
    return identityError(
      'character_invalid',
      'poeCharacter',
      `The character name read from Client.txt (${rawCharacter.slice(0, 40)}) can't be used for Services. Log in with a character name using letters, numbers, spaces, apostrophes, dots, dashes or underscores.`
    );
  }
  const character = profileCharacter || existingCharacter;
  if (!character) {
    return identityError(
      'character_required',
      'poeCharacter',
      'No character found in Client.txt. Log in to the game once so Nyxih can read your character, then try again.'
    );
  }
  const level = validLevel(profile && profile.level);
  if (!level) {
    return identityError(
      'level_required',
      'level',
      `No character level found in Client.txt for ${character} yet. Log in to the game with that character once so Nyxih can read your level, then try again.`
    );
  }
  return { ok: true, character, level };
}

function clampSpots(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(6, Math.trunc(number)));
}

/**
 * Allowlist the identity fields the renderer uses. Legacy backend fields that
 * are no longer part of the desktop experience stay out of IPC payloads.
 */
function safeUser(userValue) {
  const source = userValue && typeof userValue === 'object' ? userValue : {};
  return {
    id: source.id ?? '',
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
    displayName: source.displayName ?? '',
    poeCharacter: source.poeCharacter ?? null,
    poeAccount: source.poeAccount ?? null,
    contactDiscord: source.contactDiscord ?? null,
    contactIgn: source.contactIgn ?? null,
    showLevel: Boolean(source.showLevel),
    banned: Boolean(source.banned),
    bannedReason: typeof source.bannedReason === 'string' ? source.bannedReason.slice(0, 300) : null
  };
}

/** Allowlist moderator warnings shown in the Services window. */
function safeWarnings(value) {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, 20)
    .map((entry) => ({
      id: typeof entry?.id === 'string' ? entry.id : '',
      reportId: typeof entry?.reportId === 'string' ? entry.reportId : null,
      message: typeof entry?.message === 'string' ? entry.message.slice(0, 600) : '',
      createdAt: entry?.createdAt ?? null,
      acknowledgedAt: entry?.acknowledgedAt ?? null
    }))
    .filter((entry) => entry.id && entry.message);
}

/** Allowlist seller fields exposed on board/my-listings cards. */
function safeSeller(sellerValue) {
  const source = sellerValue && typeof sellerValue === 'object' ? sellerValue : {};
  const contact = source.contact && typeof source.contact === 'object' ? source.contact : {};
  return {
    id: source.id ?? '',
    displayName: source.displayName ?? '',
    contact: {
      discord: contact.discord ?? null,
      ign: contact.ign ?? null
    },
    online: Boolean(source.online),
    afk: Boolean(source.afk),
    available: Boolean(source.available),
    accepting: Boolean(source.accepting),
    inGame: Boolean(source.inGame),
    character: source.character ?? null,
    characterClass: source.characterClass ?? null,
    level: source.level ?? null,
    league: source.league ?? null,
    lastSeenAt: source.lastSeenAt ?? null,
    afkSince: source.afkSince ?? null
  };
}

/** Allowlist listing fields exposed over IPC; legacy backend fields are dropped. */
function safeListing(listingValue) {
  if (!listingValue || typeof listingValue !== 'object') return listingValue;
  const source = listingValue;
  const out = {
    id: source.id,
    userId: source.userId,
    game: source.game,
    league: source.league,
    category: source.category,
    categoryLabel: source.categoryLabel,
    subtype: source.subtype,
    subtypeLabel: source.subtypeLabel,
    title: source.title,
    description: source.description,
    price:
      source.price && typeof source.price === 'object'
        ? { amount: source.price.amount, currency: source.price.currency }
        : source.price,
    priceLabel: source.priceLabel,
    priceAmount: source.priceAmount,
    priceCurrency: source.priceCurrency,
    details: source.details && typeof source.details === 'object' ? { ...source.details } : {},
    status: source.status,
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
    bumpedAt: source.bumpedAt,
    expiresAt: source.expiresAt
  };
  if (source.seller && typeof source.seller === 'object') out.seller = safeSeller(source.seller);
  if (source.reviews && typeof source.reviews === 'object') {
    out.reviews = {
      positive: Number(source.reviews.positive) || 0,
      negative: Number(source.reviews.negative) || 0,
      total: Number(source.reviews.total) || 0,
      positivePct: source.reviews.positivePct ?? null,
      completedRequests: Number(source.reviews.completedRequests) || 0
    };
  }
  return out;
}

function pickListingFields(payload) {
  const out = {};
  if (!payload || typeof payload !== 'object') return out;
  for (const key of ACTIVE_LISTING_FIELDS) {
    if (payload[key] !== undefined) out[key] = payload[key];
  }
  return out;
}

function listingPatchPayload(listing, { spots } = {}) {
  const details = { ...((listing && listing.details) || {}) };
  if (spots !== undefined) details.spots = clampSpots(spots);
  const payload = {
    game: listing.game,
    league: listing.league,
    category: listing.category,
    subtype: listing.subtype,
    title: listing.title,
    description: listing.description,
    priceAmount:
      listing.price && Number.isFinite(Number(listing.price.amount)) ? Number(listing.price.amount) : 0,
    priceCurrency: (listing.price && listing.price.currency) || 'free',
    details
  };
  return payload;
}

function createLiveBridge(options = {}) {
  const settings = options.settings || { get: () => ({}), update: () => ({}) };
  const env = options.env || process.env || {};
  const tokenStore =
    options.tokenStore ||
    createTokenStore({
      safeStorage: options.safeStorage || null,
      userDataDir: options.userDataDir || '',
      env
    });
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const heartbeatMs = Number.isFinite(Number(options.heartbeatMs))
    ? Math.max(10, Number(options.heartbeatMs))
    : DEFAULT_HEARTBEAT_MS;
  const incomingPollMs = Number.isFinite(Number(options.incomingPollMs))
    ? Math.max(10, Number(options.incomingPollMs))
    : DEFAULT_INCOMING_POLL_MS;
  const focusDelayMs =
    options.focusDelayMs === 0
      ? 0
      : Number.isFinite(Number(options.focusDelayMs))
        ? Math.max(0, Number(options.focusDelayMs))
        : DEFAULT_FOCUS_DELAY_MS;
  const requestTimeoutMs = Number.isFinite(Number(options.requestTimeoutMs))
    ? Number(options.requestTimeoutMs)
    : DEFAULT_REQUEST_TIMEOUT_MS;
  const healthTimeoutMs = Number.isFinite(Number(options.healthTimeoutMs))
    ? Number(options.healthTimeoutMs)
    : DEFAULT_HEALTH_TIMEOUT_MS;
  const identityTimeoutMs = Number.isFinite(Number(options.identityTimeoutMs))
    ? Number(options.identityTimeoutMs)
    : DEFAULT_IDENTITY_TIMEOUT_MS;
  const shutdownTimeoutMs = Number.isFinite(Number(options.shutdownTimeoutMs))
    ? Number(options.shutdownTimeoutMs)
    : DEFAULT_SHUTDOWN_TIMEOUT_MS;
  const poeAccountTimeoutMs = Number.isFinite(Number(options.poeAccountTimeoutMs))
    ? Number(options.poeAccountTimeoutMs)
    : DEFAULT_POE_ACCOUNT_TIMEOUT_MS;
  const customTimers = options.timers && typeof options.timers === 'object' ? options.timers : null;
  const intervalFn =
    customTimers && typeof customTimers.setInterval === 'function'
      ? customTimers.setInterval
      : (fn, ms) => {
          const timer = setInterval(fn, ms);
          timer.unref?.();
          return timer;
        };
  const clearIntervalFn =
    customTimers && typeof customTimers.clearInterval === 'function'
      ? customTimers.clearInterval
      : (timer) => clearInterval(timer);
  const timeoutFn =
    customTimers && typeof customTimers.setTimeout === 'function'
      ? customTimers.setTimeout
      : (fn, ms) => setTimeout(fn, ms);

  const getProfile = typeof options.getProfile === 'function' ? options.getProfile : () => ({});
  const getCharacters = typeof options.getCharacters === 'function' ? options.getCharacters : null;
  const getGameState =
    typeof options.getGameState === 'function'
      ? options.getGameState
      : () => ({ running: false, focused: false });
  const getLogStatus =
    typeof options.getLogStatus === 'function'
      ? options.getLogStatus
      : () => ({ watching: false, path: null, error: null, afk: false });
  const getPoeAccount = typeof options.getPoeAccount === 'function' ? options.getPoeAccount : null;
  const gameAdapter = options.game && typeof options.game === 'object' ? options.game : {};
  const focusGame = typeof gameAdapter.focus === 'function' ? gameAdapter.focus : async () => ({ ok: false });
  const sendGame =
    typeof gameAdapter.send === 'function'
      ? gameAdapter.send
      : async () => ({ ok: false, reason: 'no-input' });
  const copyGame = typeof gameAdapter.copy === 'function' ? gameAdapter.copy : () => false;
  const onStatus = typeof options.onStatus === 'function' ? options.onStatus : () => {};
  const onIncoming = typeof options.onIncoming === 'function' ? options.onIncoming : () => {};
  const onShowPopup = typeof options.onShowPopup === 'function' ? options.onShowPopup : () => {};
  const onBuyerReply = typeof options.onBuyerReply === 'function' ? options.onBuyerReply : () => {};
  const onListingsChanged =
    typeof options.onListingsChanged === 'function' ? options.onListingsChanged : () => {};
  const log = typeof options.log === 'function' ? options.log : () => {};

  function safeSettings() {
    try {
      const value = settings.get();
      return value && typeof value === 'object' ? value : {};
    } catch {
      return {};
    }
  }

  const client =
    options.api && typeof options.api.request === 'function'
      ? options.api
      : createApiClient({
          fetchImpl: options.fetchImpl,
          env,
          getSettings: () => safeSettings(),
          primaryBaseUrl: options.primaryBaseUrl,
          fallbackBaseUrl: options.fallbackBaseUrl,
          timeoutMs: requestTimeoutMs,
          log: (entry) => safeLog(entry)
        });

  let started = false;
  let disposed = false;
  let user = null;
  let warnings = [];
  let lastIdentityAt = 0;
  let presenceMode = 'available';
  let logAfk = Boolean(safeLogStatus().afk);
  let logAfkSince = logAfk ? now() : 0;
  let lastHeartbeatAt = 0;
  let lastHeartbeatOk = false;
  let backendOnline = false;
  let backendVersion = null;
  let backendError = null;
  let lastHealthAt = 0;
  let healthInFlight = null;
  let identityInFlight = null;
  let gggAccountInFlight = null;
  let bootstrapPromise = null;
  let lastError = null;
  let lastErrorSource = '';
  let cachedProfile = emptyProfile();
  let profileResolvedAt = 0;
  let lastProfileSig = null;
  let incomingRequests = [];
  let incomingLoaded = false;
  let incomingInFlight = null;
  let ownListings = null;
  let ownListingsAt = 0;
  let currentIncomingId = null;
  let deskMeta = { id: '', notice: '', declineMessage: '' };
  let lastDeskState = null;
  let lastEmittedIncomingSig;
  let shownIncoming = new Set();
  const preparedRequests = new Map();
  let buyerRequests = [];
  const partyMembers = new Map();
  let heartbeatTimer = null;
  let incomingTimer = null;
  let heartbeatChain = Promise.resolve();
  let statusChain = Promise.resolve();
  let lastGameRunning = null;
  let lastGameFocused = null;
  let shuttingDown = false;

  /* ---------------- small safe helpers ---------------- */

  function safeLogStatus() {
    try {
      const status = getLogStatus();
      return status && typeof status === 'object'
        ? status
        : { watching: false, path: null, error: null, afk: false };
    } catch {
      return { watching: false, path: null, error: null, afk: false };
    }
  }

  function safeLog(entry) {
    try {
      log(entry);
    } catch {
      /* logging must never affect the bridge */
    }
  }

  function safeGameState() {
    try {
      const state = getGameState();
      return state && typeof state === 'object' ? state : { running: false, focused: false };
    } catch {
      return { running: false, focused: false };
    }
  }

  function safeCallback(callback, ...args) {
    try {
      const result = callback(...args);
      if (result && typeof result.catch === 'function') result.catch(() => {});
      return result;
    } catch {
      return undefined;
    }
  }

  function isGameRunning() {
    return Boolean(safeGameState().running);
  }

  function linked() {
    return Boolean(tokenOrEmpty());
  }

  function tokenOrEmpty() {
    try {
      return tokenStore.getToken() || '';
    } catch {
      return '';
    }
  }

  function fail(code, message, extra = {}) {
    return { ok: false, error: { code, message }, message, ...extra };
  }

  function failFrom(callResult, extra = {}) {
    const error =
      callResult && callResult.error
        ? callResult.error
        : { code: 'error', message: 'Services request failed.' };
    return { ok: false, error, message: error.message || 'Services request failed.', ...extra };
  }

  function setBackgroundError(error, source) {
    if (!error) return;
    lastError = { code: error.code || 'error', message: error.message || 'Services error.' };
    lastErrorSource = source || '';
  }

  function clearBackgroundError(source = '') {
    if (!lastError) return;
    if (!source || source === 'all' || lastErrorSource === source) {
      lastError = null;
      lastErrorSource = '';
    }
  }

  function emitStatus() {
    const run = async () => {
      try {
        const profile = await ensureProfile({ force: false, maxAgeMs: 2_000 });
        safeCallback(onStatus, buildStatus(profile));
      } catch {
        /* status emission must never break the bridge */
      }
    };
    statusChain = statusChain.then(run, run);
    return statusChain;
  }

  function markBackendReachable() {
    const toggled = !backendOnline;
    backendOnline = true;
    backendError = null;
    if (toggled) void emitStatus();
  }

  function markBackendUnreachable(error) {
    const wasOnline = backendOnline;
    backendOnline = false;
    backendError = (error && error.message) || 'Services is unreachable.';
    if (wasOnline) void emitStatus();
  }

  function currentBaseUrl() {
    try {
      return typeof client.baseUrl === 'function' ? client.baseUrl() : '';
    } catch {
      return '';
    }
  }

  /* ---------------- settings profile ---------------- */

  function settingsProfile() {
    const services = safeSettings().services;
    const stored = services && services.profile;
    return stored && typeof stored === 'object' ? stored : {};
  }

  function saveProfileSettings(profile) {
    try {
      settings.update({ services: { profile } });
    } catch {
      /* settings persistence is best effort; the server is the source of truth */
    }
  }

  function profileFromUser(userValue, level) {
    const stored = settingsProfile();
    const sourceUser = userValue && typeof userValue === 'object' ? userValue : {};
    return {
      displayName: sourceUser.displayName || '',
      poeCharacter: sourceUser.poeCharacter || '',
      contactDiscord: sourceUser.contactDiscord || '',
      contactIgn: sourceUser.contactIgn || '',
      showLevel: Boolean(sourceUser.showLevel),
      level: level !== undefined ? validLevel(level) : validLevel(stored.level)
    };
  }

  /* ---------------- profile / presence ---------------- */

  function normalizeProfile(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const settingsNow = safeSettings();
    const fallbackGame = settingsNow.gameProfile === 'poe2' ? 'poe2' : 'poe1';
    const stored = settingsProfile();
    const character =
      typeof source.character === 'string' && source.character.trim()
        ? source.character.trim()
        : typeof stored.poeCharacter === 'string'
          ? stored.poeCharacter.trim()
          : '';
    // A missing/invalid Client.txt level falls back to the local stored level;
    // the identity methods then require the result to be a valid 1–100.
    const level = validLevel(source.level) ?? validLevel(stored.level);
    return {
      game: source.game === 'poe2' ? 'poe2' : source.game === 'poe1' ? 'poe1' : fallbackGame,
      league: typeof source.league === 'string' ? source.league.trim() : '',
      character,
      className:
        typeof source.className === 'string' && source.className.trim()
          ? source.className.trim()
          : null,
      level
    };
  }

  async function ensureProfile({ force = false, maxAgeMs = 4_000 } = {}) {
    if (!force && cachedProfile && profileResolvedAt && now() - profileResolvedAt < maxAgeMs) {
      return cachedProfile;
    }
    let raw = null;
    try {
      raw = await getProfile();
    } catch {
      raw = null;
    }
    const next = normalizeProfile(raw);
    cachedProfile = next;
    profileResolvedAt = now();
    return next;
  }

  function presenceModel(profile) {
    const game = safeGameState();
    const running = Boolean(game.running);
    const inGame = running && presenceMode !== 'offline';
    const afk = inGame && (presenceMode === 'afk' || (presenceMode === 'available' && logAfk));
    const accepting = inGame && presenceMode === 'available' && !afk;
    const fresh = Boolean(
      linked() &&
        lastHeartbeatOk &&
        lastHeartbeatAt &&
        now() - lastHeartbeatAt < PRESENCE_TTL_MS &&
        inGame
    );
    return {
      mode: presenceMode,
      inGame,
      afk,
      accepting,
      character: profile.character || null,
      className: profile.className || null,
      level: profile.level == null ? null : profile.level,
      game: profile.game || null,
      league: profile.league || null,
      fresh
    };
  }

  async function computePresencePayload({ forceOffline = false } = {}) {
    const profile = await ensureProfile({ force: true });
    const running = isGameRunning();
    const inGame = forceOffline ? false : running && presenceMode !== 'offline';
    const afk = inGame && (presenceMode === 'afk' || (presenceMode === 'available' && logAfk));
    const accepting = inGame && presenceMode === 'available' && !afk;
    const payload = {
      game: profile.game || null,
      league: profile.league || null,
      character: profile.character || null,
      class: profile.className || null,
      level: profile.level == null ? null : profile.level,
      inGame,
      afk,
      afkSince: afk ? Math.floor((logAfkSince || now()) / 1000) : null,
      accepting
    };
    if (!payload.game) {
      return {
        ok: false,
        error: { code: 'presence_incomplete', message: 'Presence was not sent: no active game profile.' }
      };
    }
    if (inGame) {
      const missing = [];
      if (!payload.character) missing.push('character');
      if (!payload.level) missing.push('level');
      if (!payload.league) missing.push('league');
      if (missing.length) {
        return {
          ok: false,
          error: {
            code: 'presence_incomplete',
            message: `Presence was not sent: missing ${missing.join(', ')}. Open the game or set your character and level in Services.`
          }
        };
      }
    }
    return { ok: true, payload, profile };
  }

  /**
   * Send one presence heartbeat. Heartbeats are serialised so a final
   * `inGame:false` can never be overtaken by an earlier queued `inGame:true`.
   */
  function heartbeat(reason = 'manual', { forceOffline = false, timeoutMs } = {}) {
    const run = async () => {
      const token = tokenOrEmpty();
      if (!token) return fail(NOT_LINKED.code, NOT_LINKED.message);
      const built = await computePresencePayload({ forceOffline });
      if (!built.ok) {
        setBackgroundError(built.error, 'presence');
        await emitStatus();
        return { ok: false, error: built.error, message: built.error.message };
      }
      try {
        const res = await client.request('POST', '/presence', {
          body: built.payload,
          token,
          timeoutMs: timeoutMs || requestTimeoutMs
        });
        lastHeartbeatAt = now();
        lastHeartbeatOk = true;
        markBackendReachable();
        clearBackgroundError('all');
        return { ok: true, data: res.data };
      } catch (error) {
        const payload = errorPayload(error, { token });
        if (error && (error.transport || error.code === 'network' || error.code === 'timeout')) {
          markBackendUnreachable(error);
        } else {
          markBackendReachable();
        }
        lastHeartbeatOk = false;
        setBackgroundError(payload.error, 'heartbeat');
        return { ok: false, error: payload.error, message: payload.error.message };
      }
    };
    const next = heartbeatChain.then(run, run);
    heartbeatChain = next.then(
      () => {},
      () => {}
    );
    return next.then(async (result) => {
      await emitStatus();
      return result;
    });
  }

  /* ---------------- HTTP wrapper ---------------- */

  async function callApi(method, path, { body, auth = true, query, timeoutMs, token, optionalToken = false } = {}) {
    const activeToken = auth
      ? token !== undefined
        ? token
        : tokenOrEmpty()
      : optionalToken
        ? tokenOrEmpty()
        : '';
    if (auth && !activeToken) {
      return { ok: false, error: { ...NOT_LINKED }, message: NOT_LINKED.message };
    }
    try {
      const res = await client.request(method, path, {
        body,
        auth: auth || Boolean(activeToken),
        token: activeToken,
        query,
        timeoutMs: timeoutMs || requestTimeoutMs
      });
      markBackendReachable();
      return { ok: true, data: res.data, baseUrl: res.baseUrl };
    } catch (error) {
      if (error && (error.transport || error.code === 'network' || error.code === 'timeout')) {
        markBackendUnreachable(error);
      } else {
        markBackendReachable();
      }
      const payload = errorPayload(error, { token: activeToken });
      return { ...payload, _error: error };
    }
  }

  async function refreshHealth({ timeoutMs } = {}) {
    if (healthInFlight) return healthInFlight;
    const run = (async () => {
      try {
        const res = await client.request('GET', '/health', {
          auth: false,
          timeoutMs: timeoutMs || healthTimeoutMs
        });
        backendOnline = true;
        backendError = null;
        backendVersion =
          res.data && typeof res.data.version === 'string'
            ? res.data.version.slice(0, 40)
            : backendVersion;
        lastHealthAt = now();
        clearBackgroundError('health');
        return { ok: true, data: res.data };
      } catch (error) {
        const payload = errorPayload(error);
        if (error && (error.transport || error.code === 'network' || error.code === 'timeout')) {
          backendOnline = false;
          backendError = payload.error.message;
          lastHealthAt = now();
          setBackgroundError(payload.error, 'health');
        }
        return { ok: false, error: payload.error, message: payload.error.message };
      }
    })();
    healthInFlight = run;
    try {
      return await run;
    } finally {
      if (healthInFlight === run) healthInFlight = null;
    }
  }

  async function ensureIdentity({ force = false } = {}) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    if (user && !force) return { ok: true, user };
    if (identityInFlight) {
      const existing = await identityInFlight;
      if (existing && existing.ok) return { ok: true, user: user || existing.user || null };
      if (user && !force) return { ok: true, user };
      return existing || fail('error', 'Could not load the Services identity.');
    }
    const token = tokenOrEmpty();
    const run = (async () => {
      const res = await callApi('GET', '/me', { token, timeoutMs: identityTimeoutMs });
      if (!res.ok) {
        if (
          res.error &&
          res.error.code !== 'unauthorized' &&
          res.error.code !== 'not_linked' &&
          res.error.code !== 'network' &&
          res.error.code !== 'timeout'
        ) {
          setBackgroundError(res.error, 'identity');
        }
        return res;
      }
      if (res.data && res.data.user && typeof res.data.user === 'object') {
        user = safeUser(res.data.user);
        warnings = safeWarnings(res.data.warnings);
        lastIdentityAt = now();
        clearBackgroundError('identity');
        if (!String(user.poeAccount || '').trim()) {
          try {
            await syncGggAccount();
          } catch {
            /* best effort: the account name is rechecked on later status refreshes */
          }
        }
      }
      return { ok: true, user };
    })();
    identityInFlight = run;
    try {
      return await run;
    } finally {
      if (identityInFlight === run) identityInFlight = null;
    }
  }

  /* ---------------- status ---------------- */

  function buildStatus(profile = cachedProfile) {
    const isLinked = linked();
    const safeProfile = profile || cachedProfile || emptyProfile();
    const logStatus = safeLogStatus();
    const logView = {
      watching: Boolean(logStatus.watching),
      path: logStatus.path || null,
      error: logStatus.error || null,
      afk: Boolean(logStatus.afk || logAfk)
    };
  const baseUrl = currentBaseUrl();
  let characters = null;
  try {
    characters = getCharacters ? getCharacters() : null;
  } catch {
    characters = null;
  }
  return {
      ok: true,
      linked: isLinked,
      online: Boolean(backendOnline),
      backend: {
        ok: Boolean(backendOnline),
        baseUrl,
        version: backendVersion || null,
        error: backendError || null
      },
      baseUrl,
      user: isLinked && user ? safeUser(user) : null,
      presence: isLinked ? presenceModel(safeProfile) : null,
      warnings: isLinked ? safeWarnings(warnings) : [],
    profile: {
      game: safeProfile.game || null,
      league: safeProfile.league || null,
      character: safeProfile.character || null,
      className: safeProfile.className || null,
      level: safeProfile.level == null ? null : safeProfile.level
    },
    characters,
    log: logView,
      lastError: lastError ? { code: lastError.code, message: lastError.message } : null
    };
  }

  async function getStatus() {
    const isLinked = linked();
    const jobs = [];
    if (isLinked) {
      if (!user || !lastIdentityAt || now() - lastIdentityAt > 30_000) jobs.push(ensureIdentity({ force: Boolean(user) }));
      if (!lastHealthAt || now() - lastHealthAt > 45_000) jobs.push(refreshHealth());
    } else if (!lastHealthAt || now() - lastHealthAt > 45_000) {
      jobs.push(refreshHealth());
    }
    if (jobs.length) await Promise.allSettled(jobs);
    const profile = await ensureProfile({ force: false, maxAgeMs: 10_000 });
    return buildStatus(profile);
  }

  /* ---------------- link / update / unlink / presence ---------------- */

  async function resolvePoeAccount() {
    if (!getPoeAccount) return '';
    let timer = null;
    try {
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => resolve(''), poeAccountTimeoutMs);
      });
      const value = await Promise.race([Promise.resolve().then(() => getPoeAccount()), timeout]);
      return typeof value === 'string' ? value.trim().slice(0, 40) : '';
    } catch {
      return '';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Older Services identities predate the required poe_account column and
   * have only the GGG-derived character stored. Once the local GGG session
   * exposes the signed-in account name, attach it once so public-plan
   * moderation can use the same account-name ban propagation as new links.
   */
  async function syncGggAccount() {
    if (!linked() || !user || String(user.poeAccount || '').trim()) return false;
    if (gggAccountInFlight) return gggAccountInFlight;
    const expectedUserId = user.id;
    const run = (async () => {
      const account = await resolvePoeAccount();
      if (!account || !linked() || !user || user.id !== expectedUserId || String(user.poeAccount || '').trim()) {
        return false;
      }
      const res = await callApi('PATCH', '/me', {
        body: { poeAccount: account },
        timeoutMs: requestTimeoutMs
      });
      if (res.ok && res.data && res.data.user && user && user.id === expectedUserId) {
        user = safeUser(res.data.user);
        return Boolean(String(user.poeAccount || '').trim());
      }
      return false;
    })();
    gggAccountInFlight = run;
    try {
      return await run;
    } catch {
      return false;
    } finally {
      if (gggAccountInFlight === run) gggAccountInFlight = null;
    }
  }

  async function link(payload = {}) {
    if (linked()) {
      return fail('already_linked', 'This installation is already linked to a Services identity.');
    }
    if (!tokenStore.canStore()) {
      return fail(
        'secure_storage_unavailable',
        'Secure token storage is unavailable on this system, so the Services identity cannot be linked safely.'
      );
    }
    const input = payload && typeof payload === 'object' ? payload : {};
    // Client.txt/campaign profile is authoritative for character + level; a
    // client-sent poeCharacter/level can never spoof the linked identity.
    const profile = await ensureProfile({ force: true });
    const identity = resolveIdentityProfile(profile);
    if (!identity.ok) return identity;
    const requestedDisplayName = typeof input.displayName === 'string' ? input.displayName.trim() : '';
    // Display name is optional: blank falls back to the character (the server
    // applies the same fallback for older/newer clients).
    const displayName = requestedDisplayName || identity.character;
    const poeAccount = await resolvePoeAccount();
    const body = {
      displayName,
      poeCharacter: identity.character,
      contactDiscord: typeof input.contactDiscord === 'string' ? input.contactDiscord.trim() : '',
      contactIgn: typeof input.contactIgn === 'string' ? input.contactIgn.trim() : '',
      showLevel: input.showLevel !== false
    };
    if (poeAccount) body.poeAccount = poeAccount;
    const res = await callApi('POST', '/auth/link', { body, auth: false, timeoutMs: requestTimeoutMs });
    if (!res.ok) return failFrom(res);
    const token = res.data && typeof res.data.token === 'string' ? res.data.token.trim() : '';
    const stored = tokenStore.setToken(token);
    if (!stored.ok) {
      // Never keep an unstoreable token in memory or settings.
      return { ok: false, error: stored.error, message: stored.error.message };
    }
    user = res.data.user && typeof res.data.user === 'object' ? safeUser(res.data.user) : null;
    warnings = safeWarnings(res.data.warnings);
    lastIdentityAt = now();
    clearBackgroundError('all');
    lastHeartbeatAt = 0;
    lastHeartbeatOk = false;
    backendOnline = true;
    backendError = null;
    lastHealthAt = now();
    incomingRequests = [];
    incomingLoaded = false;
    ownListings = null;
    ownListingsAt = 0;
    currentIncomingId = null;
    deskMeta = { id: '', notice: '', declineMessage: '' };
    lastEmittedIncomingSig = 'null';
    lastDeskState = null;
    shownIncoming = new Set();
    preparedRequests.clear();
    buyerRequests = [];
    partyMembers.clear();
    // Keep the auto values locally even if an older Worker response omitted them.
    const linkedUser = user && typeof user === 'object' ? user : {};
    user = {
      ...linkedUser,
      displayName: linkedUser.displayName || displayName,
      poeCharacter: linkedUser.poeCharacter || identity.character
    };
    saveProfileSettings(profileFromUser(user, identity.level));
    lastProfileSig = profileSignature(profile);
    startTimers();
    if (isGameRunning() && presenceMode !== 'offline') {
      await heartbeat('link');
      await refreshIncoming({ showNew: false, reason: 'link' });
    }
    const status = await getStatus();
    await emitStatus();
    return { ok: true, status };
  }

  async function updateProfile(payload = {}) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const input = payload && typeof payload === 'object' ? payload : {};
    const editableKeys = ['displayName', 'contactDiscord', 'contactIgn', 'showLevel'];
    if (!editableKeys.some((key) => key in input) && !('level' in input)) {
      return fail('empty_update', 'Nothing to update.');
    }
    // Character + level are always auto-read from Client.txt; the linked user's
    // existing character is the fallback when the log currently has none.
    const profile = await ensureProfile({ force: true });
    const identity = resolveIdentityProfile(profile, {
      fallbackCharacter: user && user.poeCharacter
    });
    if (!identity.ok) return identity;
    const existingDisplayName =
      user && typeof user.displayName === 'string' ? user.displayName.trim() : '';
    const requestedDisplayName =
      'displayName' in input && typeof input.displayName === 'string' ? input.displayName.trim() : null;
    // Blank display name resets to the character; omitting it keeps the current one.
    const displayName =
      requestedDisplayName === null
        ? existingDisplayName || identity.character
        : requestedDisplayName || identity.character;
    const body = {
      displayName,
      poeCharacter: identity.character
    };
    for (const key of ['contactDiscord', 'contactIgn', 'showLevel']) {
      if (key in input) body[key] = input[key];
    }
    const res = await callApi('PATCH', '/me', { body, timeoutMs: requestTimeoutMs });
    if (!res.ok) return failFrom(res);
    const nextUser = res.data && res.data.user ? res.data.user : user || {};
    user = {
      ...safeUser(nextUser),
      displayName: nextUser.displayName || displayName,
      poeCharacter: nextUser.poeCharacter || identity.character
    };
    cachedProfile = { ...cachedProfile, character: identity.character, level: identity.level };
    profileResolvedAt = now();
    lastProfileSig = profileSignature({ ...profile, character: identity.character, level: identity.level });
    saveProfileSettings(profileFromUser(user, identity.level));
    const status = await getStatus();
    await emitStatus();
    return { ok: true, status };
  }

  /**
   * Keep the server's stored character in step with Client.txt while linked.
   * Best effort: a failed PATCH never fails presence, and the local profile
   * still follows the log. `displayName` only follows the character when it was
   * still the old character (a custom display name is kept).
   */
  async function syncProfileCharacter(profile) {
    const nextCharacter = validCharacterName(profile && profile.character);
    // Nothing usable in Client.txt (log missing / not logged in): keep the
    // stored profile and linked character untouched; presence uses its fallback.
    if (!nextCharacter) return { ok: true, skipped: true, patched: false, character: '' };
    const stored = settingsProfile();
    const level = validLevel(profile && profile.level) ?? validLevel(stored.level);
    const existingUser = user && typeof user === 'object' ? user : null;
    const oldCharacter = existingUser
      ? String(existingUser.poeCharacter || '').trim()
      : String(stored.poeCharacter || '').trim();
    const oldDisplayName = existingUser
      ? String(existingUser.displayName || '').trim()
      : String(stored.displayName || '').trim();
    let patched = false;
    if (nextCharacter && existingUser && oldCharacter !== nextCharacter) {
      const body = { poeCharacter: nextCharacter };
      if (oldDisplayName === oldCharacter) body.displayName = nextCharacter;
      const res = await callApi('PATCH', '/me', { body, timeoutMs: requestTimeoutMs });
      if (res.ok) {
        user = res.data && res.data.user ? safeUser(res.data.user) : { ...existingUser, ...body };
        patched = true;
      }
      // A failed PATCH is logged as the last background error only by callApi's
      // reachability toggle; presence continues with the fresh profile.
    }
    const base = user && typeof user === 'object' ? user : stored;
    const merged = profileFromUser(base, level == null ? undefined : level);
    if (nextCharacter) merged.poeCharacter = nextCharacter;
    if (nextCharacter && (!merged.displayName || merged.displayName === oldCharacter)) {
      merged.displayName = nextCharacter;
    }
    if (merged.level == null && stored.level != null) merged.level = validLevel(stored.level);
    saveProfileSettings(merged);
    return { ok: true, patched, character: nextCharacter || oldCharacter };
  }

  /** Force-read the Client.txt profile and return a fresh status (Refresh button). */
  async function refreshProfile() {
    await ensureProfile({ force: true });
    const status = await getStatus();
    await emitStatus();
    return { ok: true, status };
  }

  function resetLocalState({ emitNullIncoming = true } = {}) {
    stopTimers();
    user = null;
    warnings = [];
    lastIdentityAt = 0;
    lastHeartbeatAt = 0;
    lastHeartbeatOk = false;
    lastHealthAt = 0;
    backendOnline = false;
    backendVersion = null;
    backendError = null;
    lastError = null;
    lastErrorSource = '';
    cachedProfile = emptyProfile();
    profileResolvedAt = 0;
    lastProfileSig = null;
    incomingRequests = [];
    incomingLoaded = false;
    ownListings = null;
    ownListingsAt = 0;
    currentIncomingId = null;
    deskMeta = { id: '', notice: '', declineMessage: '' };
    lastDeskState = null;
    shownIncoming = new Set();
    preparedRequests.clear();
    gggAccountInFlight = null;
    buyerRequests = [];
    partyMembers.clear();
    const hadState = lastEmittedIncomingSig !== 'null';
    lastEmittedIncomingSig = 'null';
    if (emitNullIncoming && hadState) safeCallback(onIncoming, null);
  }

  async function unlink(payload = {}) {
    const deleteRemote = Boolean(payload && payload.deleteRemote);
    const token = tokenOrEmpty();
    if (!token) {
      tokenStore.clear();
      resetLocalState();
      const status = await getStatus();
      await emitStatus();
      return { ok: true, status };
    }
    if (deleteRemote) {
      const res = await callApi('DELETE', '/me', { token, timeoutMs: requestTimeoutMs });
      if (!res.ok) return failFrom(res);
      tokenStore.clear();
      resetLocalState();
      const status = await getStatus();
      await emitStatus();
      return { ok: true, status };
    }
    // Local unlink: send one final offline heartbeat best effort, then clear.
    if (presenceMode !== 'offline' && (lastHeartbeatOk || isGameRunning() || lastHeartbeatAt)) {
      try {
        await heartbeat('unlink', { forceOffline: true, timeoutMs: shutdownTimeoutMs });
      } catch {
        /* offline is best effort */
      }
    }
    tokenStore.clear();
    resetLocalState();
    const status = await getStatus();
    await emitStatus();
    return { ok: true, status };
  }

  async function setPresence(payload = {}) {
    const mode = String((payload && payload.mode) || '');
    if (!PRESENCE_MODES.has(mode)) {
      return fail('invalid_mode', 'Presence mode must be available, afk or offline.');
    }
    presenceMode = mode;
    if (!linked()) {
      await emitStatus();
      const status = await getStatus();
      return { ok: true, status };
    }
    if (mode === 'offline') {
      await heartbeat('presence-offline');
    } else if (isGameRunning()) {
      await heartbeat('presence-mode');
    } else {
      await emitStatus();
    }
    const status = await getStatus();
    return { ok: true, status };
  }

  /* ---------------- game actions (one click = at most one send) ---------------- */

  function wait(ms) {
    if (!(ms > 0)) return Promise.resolve();
    return new Promise((resolve) => timeoutFn(resolve, ms));
  }

  /**
   * Focus the game (best effort) and make exactly ONE send attempt. On failure
   * copy the line to the clipboard and never retry. The returned `gameAction`
   * is always `{attempted, ok, copied, text}` (+ `reason` / `notice` on failure).
   */
  async function performGameAction(rawText) {
    const text = sanitizeChatLine(rawText);
    const action = { attempted: true, ok: false, copied: false, text };
    if (!text) {
      action.reason = 'empty';
      return action;
    }
    try {
      await focusGame();
    } catch {
      /* focus is best effort; the send attempt below is still the single action */
    }
    if (focusDelayMs > 0) await wait(focusDelayMs);
    let result;
    try {
      result = await sendGame(text);
    } catch (error) {
      result = { ok: false, reason: (error && (error.code || error.message)) || 'send-failed' };
    }
    if (result && result.ok) {
      action.ok = true;
      return action;
    }
    action.reason = result && result.reason ? String(result.reason).slice(0, 60) : 'send-failed';
    let copied = false;
    try {
      copied = Boolean(await copyGame(text));
    } catch {
      copied = false;
    }
    action.copied = copied;
    action.notice = copied
      ? 'Copied to clipboard — paste in game.'
      : 'Could not send to game — copy the text manually.';
    return action;
  }

  /* ---------------- incoming request state ---------------- */

  function markShown(id) {
    if (!id) return;
    shownIncoming.add(id);
    if (shownIncoming.size > MAX_SHOWN_INCOMING) {
      const keep = [...shownIncoming].slice(-Math.floor(MAX_SHOWN_INCOMING / 2));
      shownIncoming = new Set(keep);
    }
  }

  function livePopupRequest() {
    if (!linked()) return null;
    const active = activeIncoming(incomingRequests);
    if (currentIncomingId) {
      const current = active.find((request) => request.id === currentIncomingId);
      if (current && isPopupStatus(current.status)) return current;
    }
    return chooseNewPopupRequest(incomingRequests, new Set());
  }

  function getPopupState() {
    const request = livePopupRequest();
    if (!request) return null;
    const desk = buildDeskState(request, {
      ownListings: ownListings || [],
      now: now(),
      notice: deskMeta.id === request.id ? deskMeta.notice : '',
      declineMessage: deskMeta.id === request.id ? deskMeta.declineMessage : ''
    });
    return buildPopupData(desk);
  }

  function getIncomingState() {
    return lastDeskState || null;
  }

  async function publishIncoming(desk, { showPopup = false } = {}) {
    lastDeskState = desk || null;
    const sig = desk ? deskSignature(desk) : 'null';
    const changed = sig !== lastEmittedIncomingSig;
    if (changed) {
      lastEmittedIncomingSig = sig;
      safeCallback(onIncoming, desk || null);
      void emitStatus();
    }
    if (showPopup && desk && isPopupStatus(desk.status) && !shownIncoming.has(desk.id)) {
      markShown(desk.id);
      const popup = buildPopupData(desk);
      if (popup) safeCallback(onShowPopup, popup, desk);
    }
    return desk || null;
  }

  async function publishDeskForRequest(request, { notice = '', declineMessage = '', showPopup = false } = {}) {
    if (!request || typeof request !== 'object') {
      currentIncomingId = null;
      deskMeta = { id: '', notice: '', declineMessage: '' };
      return publishIncoming(null);
    }
    currentIncomingId = request.id || currentIncomingId;
    deskMeta = { id: request.id || '', notice: notice || '', declineMessage: declineMessage || '' };
    if (!ownListings) await ensureOwnListings().catch(() => {});
    const desk = buildDeskState(request, {
      ownListings: ownListings || [],
      now: now(),
      notice: deskMeta.notice,
      declineMessage: deskMeta.declineMessage
    });
    await publishIncoming(desk, { showPopup });
    return desk;
  }

  function upsertIncomingRequest(request) {
    if (!request || typeof request !== 'object' || !request.id) return;
    const index = incomingRequests.findIndex((entry) => entry.id === request.id);
    if (index >= 0) {
      incomingRequests = incomingRequests.map((entry) => (entry.id === request.id ? request : entry));
    } else {
      incomingRequests = [request, ...incomingRequests].slice(0, 60);
    }
    incomingLoaded = true;
  }

  function rememberBuyerRequest(request) {
    if (!request || typeof request !== 'object' || !request.id) return;
    const isBuyer = request.role === 'buyer' || Boolean(user && request.buyer && request.buyer.id === user.id);
    if (!isBuyer) return;
    const index = buyerRequests.findIndex((entry) => entry.id === request.id);
    if (index >= 0) {
      buyerRequests = buyerRequests.map((entry) => (entry.id === request.id ? request : entry));
    } else {
      buyerRequests = [request, ...buyerRequests].slice(0, 40);
    }
  }

  async function reconcileIncoming({ showNew = false, preferredId = '', reason = 'poll' } = {}) {
    const active = activeIncoming(incomingRequests);
    let current = null;
    if (preferredId) current = active.find((request) => request.id === preferredId) || null;
    if (!current && currentIncomingId) {
      current = active.find((request) => request.id === currentIncomingId) || null;
    }
    if (!current) {
      current = [...active].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))[0] || null;
    }
    let popupRequest = null;
    if (showNew) {
      popupRequest = chooseNewPopupRequest(incomingRequests, shownIncoming);
      // Show a newer arrival over an open pending request, but never replace a
      // pending request the seller is looking at with an older backlog item
      // (the desk still lists backlog requests). After the current request is
      // handled, the backlog can pop on the next poll / explicit refresh.
      if (popupRequest) {
        const currentIsPending = Boolean(current && isPopupStatus(current.status));
        const candidateIsNewer =
          !current || Number(popupRequest.createdAt || 0) >= Number(current.createdAt || 0);
        if (!currentIsPending || candidateIsNewer) current = popupRequest;
        else popupRequest = null;
      }
    }
    if (!current) {
      currentIncomingId = null;
      deskMeta = { id: '', notice: '', declineMessage: '' };
      await publishIncoming(null);
      return { current: null };
    }
    if (deskMeta.id !== current.id) {
      deskMeta = { id: current.id, notice: '', declineMessage: '' };
    }
    currentIncomingId = current.id;
    if (!ownListings) await ensureOwnListings().catch(() => {});
    const desk = buildDeskState(current, {
      ownListings: ownListings || [],
      now: now(),
      notice: deskMeta.notice,
      declineMessage: deskMeta.declineMessage
    });
    await publishIncoming(desk, { showPopup: Boolean(popupRequest) });
    return { current };
  }

  async function refreshIncoming({ showNew = false, reason = 'poll', preferredId = '' } = {}) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    if (incomingInFlight) {
      try {
        await incomingInFlight;
      } catch {
        /* a failed poll leaves the cache as-is */
      }
      await reconcileIncoming({ showNew, reason, preferredId });
      return { ok: true, requests: incomingRequests };
    }
    const run = (async () => {
      const res = await callApi('GET', '/requests/incoming', {
        token: tokenOrEmpty(),
        timeoutMs: requestTimeoutMs
      });
      if (!res.ok) return res;
      const list = res.data && Array.isArray(res.data.requests) ? res.data.requests : [];
      incomingRequests = list.filter((request) => request && typeof request === 'object');
      incomingLoaded = true;
      await reconcileIncoming({ showNew, reason, preferredId });
      return { ok: true, requests: incomingRequests };
    })();
    incomingInFlight = run;
    try {
      return await run;
    } catch {
      return fail('error', 'Could not refresh incoming requests.');
    } finally {
      if (incomingInFlight === run) incomingInFlight = null;
    }
  }

  async function openIncomingRequest() {
    const request = livePopupRequest();
    if (!request) return { ok: false, reason: 'none', opened: false };
    if (currentIncomingId !== request.id) {
      currentIncomingId = request.id;
      deskMeta = { id: request.id, notice: '', declineMessage: '' };
      await reconcileIncoming({ showNew: false, preferredId: request.id, reason: 'open' });
    }
    const popup = getPopupState();
    if (!popup) return { ok: false, reason: 'none', opened: false };
    markShown(request.id);
    safeCallback(onShowPopup, popup, lastDeskState);
    return { ok: true, opened: true, popup };
  }

  async function refreshSellerRequest(id) {
    const res = await callApi('GET', `/requests/${encodeURIComponent(id)}`, {
      token: tokenOrEmpty(),
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return { ok: false, error: res.error };
    const request = res.data && res.data.request ? res.data.request : null;
    if (!request) return { ok: false, error: { code: 'not_found', message: 'Request not found.' } };
    if (request.role === 'seller' || !request.role) upsertIncomingRequest(request);
    return { ok: true, request };
  }

  async function inviteRequest(id, { send = true } = {}) {
    const current = await refreshSellerRequest(id);
    if (!current.ok) return current;
    let request = current.request;
    if (request.status === 'pending' || request.status === 'seen') {
      const acc = await callApi('POST', `/requests/${encodeURIComponent(id)}/accept`, {
        token: tokenOrEmpty(),
        timeoutMs: requestTimeoutMs
      });
      if (!acc.ok) return { ok: false, error: acc.error, request };
      request = acc.data && acc.data.request ? acc.data.request : { ...request, status: 'accepted' };
      upsertIncomingRequest(request);
    }
    if (!['accepted', 'invited'].includes(request.status)) {
      return {
        ok: false,
        error: { code: 'invalid_state', message: `Cannot invite a ${request.status} request.` },
        request
      };
    }
    const inv = await callApi('POST', `/requests/${encodeURIComponent(id)}/invite`, {
      token: tokenOrEmpty(),
      timeoutMs: requestTimeoutMs
    });
    if (!inv.ok) {
      const state = await publishDeskForRequest(request, {});
      return { ok: false, error: inv.error, request, state };
    }
    request = inv.data && inv.data.request ? inv.data.request : { ...request, status: 'invited' };
    upsertIncomingRequest(request);
    const line = sanitizeChatLine(
      (inv.data && inv.data.inviteCommand) || inviteLine(requestBuyerCharacter(request))
    );
    const gameAction = send === false ? null : await performGameAction(line);
    const notice = gameAction && gameAction.notice ? gameAction.notice : '';
    const state = await publishDeskForRequest(request, { notice });
    return {
      ok: true,
      request,
      state,
      inviteCommand: line,
      gameAction,
      copied: Boolean(gameAction && gameAction.copied),
      notice
    };
  }

  async function handleIncomingAction(actionRaw) {
    const action = String(actionRaw || '');
    if (action === 'close') return { ok: true, action: 'close' };
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message, { action });
    if (action !== 'invite' && action !== 'decline') {
      return fail('invalid_action', 'Unknown incoming request action.', { action });
    }
    let current = currentIncomingId
      ? incomingRequests.find((request) => request.id === currentIncomingId) || null
      : null;
    if (!current) current = livePopupRequest();
    if (!current || !isActiveStatus(current.status)) {
      return fail('no_incoming', 'No active incoming request.', { action });
    }
    if (action === 'invite') {
      const result = await inviteRequest(current.id, { send: true });
      if (!result.ok) {
        return {
          ok: false,
          action: 'invite',
          error: result.error,
          message: result.error && result.error.message,
          ...(result.request ? { request: result.request } : {}),
          ...(result.state ? { state: result.state } : {})
        };
      }
      return {
        ok: true,
        action: 'invite',
        request: result.request,
        state: result.state,
        inviteCommand: result.inviteCommand,
        message: result.inviteCommand,
        gameAction: result.gameAction,
        copied: result.copied,
        ...(result.notice ? { notice: result.notice } : {})
      };
    }
    if (!['pending', 'seen', 'accepted'].includes(current.status)) {
      return fail('invalid_state', `Cannot decline a ${current.status} request.`, {
        action,
        request: current
      });
    }
    await ensureOwnListings().catch(() => {});
    const buyerCharacter = cleanCharacterName(requestBuyerCharacter(current));
    const title = listingTitleFor(current, ownListings || []);
    const line = declineWhisper(buyerCharacter, title);
    const res = await callApi('POST', `/requests/${encodeURIComponent(current.id)}/decline`, {
      token: tokenOrEmpty(),
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) {
      return {
        ok: false,
        action: 'decline',
        error: res.error,
        message: res.error.message,
        request: current
      };
    }
    const request = res.data && res.data.request ? res.data.request : { ...current, status: 'declined' };
    upsertIncomingRequest(request);
    const gameAction = await performGameAction(line);
    const notice = gameAction.notice || '';
    const state = await publishDeskForRequest(request, { notice, declineMessage: line });
    return {
      ok: true,
      action: 'decline',
      request,
      state,
      message: line,
      replyWhisper: line,
      gameAction,
      copied: Boolean(gameAction.copied),
      ...(notice ? { notice } : {})
    };
  }

  /* ---------------- log events ---------------- */

  async function handleLogStatus(status) {
    if (!status || typeof status !== 'object') return { ok: true };
    const next = Boolean(status.afk);
    if (next === logAfk) return { ok: true };
    logAfk = next;
    logAfkSince = next ? logAfkSince || now() : 0;
    if (linked() && isGameRunning() && presenceMode === 'available' && !shuttingDown) {
      await heartbeat(next ? 'auto-afk' : 'auto-return');
    } else {
      await emitStatus();
    }
    return { ok: true };
  }

  async function handleIncomingWhisper(event) {
    if (!linked()) return { ok: false };
    const summary = parseIncomingWhisper(event.message);
    if (!summary) return { ok: true, matched: false };
    const buyer = cleanCharacterName(event.from || '');
    if (!buyer) return { ok: true, matched: false };
    let matched = matchIncomingRequest(incomingRequests, { buyerCharacter: buyer, summary });
    if (!matched) {
      await refreshIncoming({ showNew: false, reason: 'whisper-miss' });
      matched = matchIncomingRequest(incomingRequests, { buyerCharacter: buyer, summary });
    }
    if (!matched) {
      safeLog({ event: 'incoming-unmatched', from: buyer });
      return { ok: true, matched: false };
    }
    if (shownIncoming.has(matched.id)) {
      // Client.txt can repeat a whisper across reconnects / duplicate lines;
      // never re-popup or re-send only the passive mark-seen.
      return { ok: true, matched: true, duplicate: true };
    }
    let request = matched;
    if (request.status === 'pending') {
      const seen = await callApi('POST', `/requests/${encodeURIComponent(request.id)}/seen`, {
        token: tokenOrEmpty(),
        timeoutMs: requestTimeoutMs
      });
      if (seen.ok && seen.data && seen.data.request) request = seen.data.request;
      upsertIncomingRequest(request);
    }
    await ensureOwnListings().catch(() => {});
    currentIncomingId = request.id;
    deskMeta = { id: request.id, notice: '', declineMessage: '' };
    const desk = buildDeskState(request, { ownListings: ownListings || [], now: now() });
    await publishIncoming(desk, { showPopup: true });
    return { ok: true, matched: true, id: request.id };
  }

  async function handleReplyWhisper(event) {
    if (!linked()) return { ok: false };
    const reply = parseReplyWhisper(event.message);
    if (!reply) return { ok: true, matched: false };
    let request = buyerRequests.find((entry) => entry.code === reply.code) || null;
    if (!request) {
      const mine = await callApi('GET', '/requests/mine', {
        query: { role: 'buyer' },
        token: tokenOrEmpty(),
        timeoutMs: requestTimeoutMs
      });
      if (mine.ok && mine.data && Array.isArray(mine.data.requests)) {
        buyerRequests = mine.data.requests.filter((entry) => entry && entry.role === 'buyer');
        request = buyerRequests.find((entry) => entry.code === reply.code) || null;
      }
    }
    if (!request) return { ok: true, matched: false };
    const fresh = await callApi('GET', `/requests/${encodeURIComponent(request.id)}`, {
      token: tokenOrEmpty(),
      timeoutMs: requestTimeoutMs
    });
    if (fresh.ok && fresh.data && fresh.data.request) {
      request = fresh.data.request;
      rememberBuyerRequest(request);
    }
    safeCallback(onBuyerReply, {
      code: reply.code,
      reply: reply.reply,
      from: cleanCharacterName(event.from || ''),
      request
    });
    await emitStatus();
    return { ok: true, matched: true, code: reply.code };
  }

  async function handlePartyEvent(event) {
    if (!linked()) return { ok: false };
    if (!['join', 'leave', 'offline'].includes(event.action)) return { ok: true };
    const player = cleanCharacterName(event.player || '');
    if (!player) return { ok: true };
    const key = player.toLowerCase();
    const isJoin = event.action === 'join';
    let listingId = '';
    const knownListing = [...partyMembers.entries()].find(([, members]) => members.has(key));
    if (knownListing) listingId = knownListing[0];
    if (!listingId) {
      if (!incomingLoaded) await refreshIncoming({ showNew: false, reason: 'party' });
      let request = matchAcceptedBuyer(incomingRequests, player);
      if (!request) {
        // The accept may have happened on another device since the last poll.
        await refreshIncoming({ showNew: false, reason: 'party' });
        request = matchAcceptedBuyer(incomingRequests, player);
      }
      if (request) listingId = request.listingId || '';
    }
    if (!listingId) return { ok: true, ignored: true };
    if (!ownListings) await ensureOwnListings().catch(() => {});
    let listing = (ownListings || []).find((entry) => entry.id === listingId) || null;
    if (!listing) {
      await ensureOwnListings({ force: true }).catch(() => {});
      listing = (ownListings || []).find((entry) => entry.id === listingId) || null;
    }
    if (!listing || listing.category !== 'carries') return { ok: true, ignored: true };
    const currentSpots = Number(listing.details && listing.details.spots);
    if (!Number.isFinite(currentSpots)) return { ok: true, ignored: true };
    const members = partyMembers.get(listingId) || new Set();
    if (isJoin) {
      if (members.has(key)) return { ok: true, duplicate: true };
      const nextSpots = Math.max(0, Math.min(6, currentSpots - 1));
      const saved = await applyListingSpots(listing, nextSpots, 'party-join');
      if (saved.ok) {
        members.add(key);
        partyMembers.set(listingId, members);
      }
      return saved;
    }
    if (!members.has(key)) return { ok: true, ignored: true };
    const nextSpots = Math.max(0, Math.min(6, currentSpots + 1));
    const saved = await applyListingSpots(listing, nextSpots, 'party-leave');
    if (saved.ok) {
      members.delete(key);
      if (!members.size) partyMembers.delete(listingId);
    }
    return saved;
  }

  async function handleLogEvent(event) {
    if (!event || typeof event !== 'object') return { ok: true };
    if (event.type === 'afk') {
      const next = Boolean(event.afk);
      const changed = next !== logAfk;
      logAfk = next;
      if (next) logAfkSince = logAfkSince || now();
      else logAfkSince = 0;
      if (!changed) return { ok: true };
      if (linked() && isGameRunning() && presenceMode === 'available' && !shuttingDown) {
        await heartbeat(next ? 'auto-afk' : 'auto-return');
      } else {
        await emitStatus();
      }
      return { ok: true };
    }
    if (event.type === 'reset') {
      logAfk = false;
      logAfkSince = 0;
      await emitStatus();
      return { ok: true };
    }
    if (event.type === 'whisper') {
      if (event.outgoing) {
        if (parseReplyWhisper(event.message)) await handleReplyWhisper(event);
        return { ok: true };
      }
      if (parseIncomingWhisper(event.message)) return handleIncomingWhisper(event);
      if (parseReplyWhisper(event.message)) return handleReplyWhisper(event);
      return { ok: true };
    }
    if (event.type === 'party' || event.type === 'area') {
      return handlePartyEvent(event);
    }
    return { ok: true };
  }

  /* ---------------- board / listings ---------------- */

  function boardParams(query = {}) {
    const input = query && typeof query === 'object' ? query : {};
    const params = {};
    for (const key of ['game', 'league', 'category', 'subtype', 'q']) {
      if (typeof input[key] === 'string' && input[key].trim()) {
        params[key] = input[key].trim().slice(0, key === 'q' ? 60 : 80);
      }
    }
    if (input.available !== undefined) {
      const off =
        input.available === false ||
        input.available === 0 ||
        input.available === '0' ||
        input.available === 'false';
      params.available = off ? '0' : '1';
    }
    if (input.limit !== undefined && Number.isFinite(Number(input.limit))) {
      params.limit = Math.max(1, Math.min(50, Math.floor(Number(input.limit))));
    }
    if (input.offset !== undefined && Number.isFinite(Number(input.offset))) {
      params.offset = Math.max(0, Math.floor(Number(input.offset)));
    }
    return params;
  }

  async function board(query = {}) {
    const params = boardParams(query);
    const res = await callApi('GET', '/board', { query: params, auth: false });
    if (!res.ok) return failFrom(res);
    const data = res.data || {};
    const listings = Array.isArray(data.listings) ? data.listings.map(safeListing) : [];
    const offset = Number.isFinite(Number(data.offset)) ? Number(data.offset) : params.offset || 0;
    const limit = Number.isFinite(Number(data.limit)) ? Number(data.limit) : params.limit || 30;
    return {
      ok: true,
      listings,
      total: Number.isFinite(Number(data.total)) ? Number(data.total) : listings.length,
      offset,
      limit,
      nextOffset: data.nextOffset === undefined ? null : data.nextOffset,
      fetchedAt: now()
    };
  }

  function replaceOwnListing(listing) {
    if (!listing || typeof listing !== 'object' || !listing.id) return;
    const safe = safeListing(listing);
    if (!Array.isArray(ownListings)) ownListings = [safe];
    else if (ownListings.some((entry) => entry.id === listing.id)) {
      ownListings = ownListings.map((entry) => (entry.id === safe.id ? safe : entry));
    } else {
      ownListings = [safe, ...ownListings];
    }
    ownListingsAt = now();
  }

  function removeOwnListing(id) {
    if (!Array.isArray(ownListings)) return;
    ownListings = ownListings.filter((entry) => entry.id !== id);
    ownListingsAt = now();
  }

  async function refreshOwnListings() {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const res = await callApi('GET', '/me/listings', { token: tokenOrEmpty(), timeoutMs: requestTimeoutMs });
    if (!res.ok) return failFrom(res);
    // The Worker returns soft-deleted rows from /me/listings too; removed
    // listings are not "my listings" any more and must never be editable.
    ownListings =
      res.data && Array.isArray(res.data.listings)
        ? res.data.listings.filter((entry) => entry && entry.status !== 'removed').map(safeListing)
        : [];
    ownListingsAt = now();
    return { ok: true, listings: ownListings };
  }

  async function ensureOwnListings({ force = false } = {}) {
    if (!linked()) return [];
    if (Array.isArray(ownListings) && !force && ownListingsAt && now() - ownListingsAt < 60_000) {
      return ownListings;
    }
    await refreshOwnListings();
    return Array.isArray(ownListings) ? ownListings : [];
  }

  async function myListings() {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const res = await refreshOwnListings();
    if (!res.ok) return failFrom(res);
    return { ok: true, listings: ownListings || [] };
  }

  async function afterListingChange(reason, listing) {
    await emitStatus();
    safeCallback(onListingsChanged, {
      reason,
      ...(listing ? { listing } : {}),
      listings: ownListings || []
    });
    if (linked() && isGameRunning() && presenceMode !== 'offline' && !shuttingDown) {
      await heartbeat(`listing-${reason}`);
    }
  }

  async function createListing(payload = {}) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const body = pickListingFields(payload && typeof payload === 'object' ? payload : {});
    const res = await callApi('POST', '/listings', { body, timeoutMs: requestTimeoutMs });
    if (!res.ok) return failFrom(res);
    const listing = res.data && res.data.listing ? safeListing(res.data.listing) : null;
    if (listing) replaceOwnListing(listing);
    await afterListingChange('create', listing);
    return { ok: true, listing };
  }

  async function updateListing(idRaw, payload = {}) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const id = String(idRaw || '').trim();
    if (!id) return fail('invalid_id', 'Listing id is missing.');
    const body = pickListingFields(payload && typeof payload === 'object' ? payload : {});
    const res = await callApi('PATCH', `/listings/${encodeURIComponent(id)}`, {
      body,
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    const listing = res.data && res.data.listing ? safeListing(res.data.listing) : null;
    if (listing) replaceOwnListing(listing);
    await afterListingChange('update', listing);
    return { ok: true, listing };
  }

  async function deleteListing(idRaw) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const id = String(idRaw || '').trim();
    if (!id) return fail('invalid_id', 'Listing id is missing.');
    const res = await callApi('DELETE', `/listings/${encodeURIComponent(id)}`, {
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    removeOwnListing(id);
    await afterListingChange('delete', null);
    return { ok: true };
  }

  async function bumpListing(idRaw) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const id = String(idRaw || '').trim();
    if (!id) return fail('invalid_id', 'Listing id is missing.');
    const res = await callApi('POST', `/listings/${encodeURIComponent(id)}/bump`, {
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    const listing = res.data && res.data.listing ? safeListing(res.data.listing) : null;
    if (listing) replaceOwnListing(listing);
    await afterListingChange('bump', listing);
    return { ok: true, listing };
  }

  async function pauseListing(idRaw, paused) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const id = String(idRaw || '').trim();
    if (!id) return fail('invalid_id', 'Listing id is missing.');
    const pause = paused !== false;
    const action = pause ? 'pause' : 'resume';
    const res = await callApi('POST', `/listings/${encodeURIComponent(id)}/${action}`, {
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    const listing = res.data && res.data.listing ? safeListing(res.data.listing) : null;
    if (listing) replaceOwnListing(listing);
    await afterListingChange(pause ? 'pause' : 'resume', listing);
    return { ok: true, listing };
  }

  async function applyListingSpots(listing, spots, reason) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const body = listingPatchPayload(listing, { spots: clampSpots(spots) });
    const res = await callApi('PATCH', `/listings/${encodeURIComponent(listing.id)}`, {
      body,
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) {
      setBackgroundError(res.error, 'listing');
      await emitStatus();
      return failFrom(res);
    }
    const updated =
      res.data && res.data.listing
        ? safeListing(res.data.listing)
        : safeListing({ ...listing, details: { ...(listing.details || {}), spots: clampSpots(spots) } });
    replaceOwnListing(updated);
    await afterListingChange(reason || 'spots', updated);
    return { ok: true, listing: updated };
  }

  async function setListingSpots(idRaw, spotsRaw) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const id = String(idRaw || '').trim();
    if (!id) return fail('invalid_id', 'Listing id is missing.');
    const spots = clampSpots(spotsRaw);
    // Contract: fetch the listing, merge details.spots and PATCH the full
    // payload. Refresh rather than trusting a potentially stale session cache.
    await ensureOwnListings({ force: true });
    let listing = (ownListings || []).find((entry) => entry.id === id) || null;
    if (!listing) return fail('not_found', 'Listing not found in your listings.');
    const body = listingPatchPayload(listing, { spots });
    const res = await callApi('PATCH', `/listings/${encodeURIComponent(id)}`, {
      body,
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    const updated =
      res.data && res.data.listing
        ? safeListing(res.data.listing)
        : safeListing({ ...listing, details: { ...(listing.details || {}), spots } });
    replaceOwnListing(updated);
    await afterListingChange('spots', updated);
    return { ok: true, listing: updated };
  }

  /* ---------------- requests ---------------- */

  async function requests() {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const res = await callApi('GET', '/requests/mine', { token: tokenOrEmpty(), timeoutMs: requestTimeoutMs });
    if (!res.ok) return failFrom(res);
    const list = res.data && Array.isArray(res.data.requests) ? res.data.requests : [];
    buyerRequests = list.filter((entry) => entry && entry.role === 'buyer');
    return { ok: true, requests: list };
  }

  async function prepareRequest(listingIdRaw) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const listingId = String(listingIdRaw || '').trim();
    if (!listingId) return fail('invalid_listing', 'Listing id is missing.');
    const res = await callApi('POST', `/listings/${encodeURIComponent(listingId)}/request`, {
      body: {},
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    const data = res.data || {};
    const request = data.request && typeof data.request === 'object' ? data.request : null;
    if (!request || !request.id) return fail('bad_response', 'Services did not return a request.');
    const sellerCharacter = cleanCharacterName(
      data.sellerCharacter || requestSellerCharacter(request) || ''
    );
    const buyerCharacter = cleanCharacterName(
      data.buyerCharacter || requestBuyerCharacter(request) || ''
    );
    const whisper = buildInitialWhisper({
      whisperText: data.whisperText,
      summary: request.summary || data.summary || '',
      sellerCharacter
    });
    preparedRequests.set(request.id, {
      id: request.id,
      whisper,
      sellerCharacter,
      buyerCharacter,
      summary: request.summary || '',
      listingId,
      request,
      sent: false
    });
    rememberBuyerRequest(request);
    await emitStatus();
    return { ok: true, request, whisper, sellerCharacter, buyerCharacter };
  }

  async function sendRequest(idRaw) {
    const id = String(idRaw || '').trim();
    if (!id) return fail('invalid_id', 'Request id is missing.');
    const prepared = preparedRequests.get(id) || null;
    let request = prepared && prepared.request ? prepared.request : null;
    let whisper = prepared ? prepared.whisper : '';
    if (!request) {
      if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
      const res = await callApi('GET', `/requests/${encodeURIComponent(id)}`, {
        token: tokenOrEmpty(),
        timeoutMs: requestTimeoutMs
      });
      if (!res.ok) return failFrom(res);
      request = res.data && res.data.request ? res.data.request : null;
      if (!request) return fail('not_found', 'Request not found.');
      whisper = buildInitialWhisper({
        whisperText: '',
        summary: request.summary || '',
        sellerCharacter: requestSellerCharacter(request)
      });
    }
    if (!['pending', 'seen'].includes(request.status)) {
      return fail('request_not_active', 'This request is no longer pending.', { request });
    }
    if (!whisper) {
      whisper = buildInitialWhisper({
        whisperText: '',
        summary: request.summary || '',
        sellerCharacter: requestSellerCharacter(request)
      });
    }
    const gameAction = await performGameAction(whisper);
    if (prepared) {
      prepared.sent = true;
      prepared.request = { ...request };
      prepared.whisper = whisper;
      preparedRequests.set(id, prepared);
    }
    const notice = gameAction.notice || '';
    return {
      ok: true,
      request,
      whisper,
      gameAction,
      copied: Boolean(gameAction.copied),
      ...(notice ? { notice } : {})
    };
  }

  async function requestAction(payload = {}) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const input = payload && typeof payload === 'object' ? payload : {};
    const id = String(input.id || '').trim();
    const action = String(input.action || '').trim();
    if (!id) return fail('invalid_id', 'Request id is missing.');
    if (!['seen', 'accept', 'decline', 'invite', 'done', 'complete', 'cancel', 'review'].includes(action)) {
      return fail('invalid_action', 'Unknown request action.');
    }
    const token = tokenOrEmpty();
    const send = input.send !== false;

    if (action === 'review') {
      const value = Number(input.value);
      if (value !== 1 && value !== -1) return fail('invalid_value', 'Review value must be 1 or -1.');
      const body = typeof input.body === 'string' ? input.body.slice(0, 200) : '';
      const res = await callApi('POST', `/requests/${encodeURIComponent(id)}/review`, {
        body: { value, body },
        token,
        timeoutMs: requestTimeoutMs
      });
      if (!res.ok) return failFrom(res);
      const request = res.data && res.data.request ? res.data.request : null;
      if (request) rememberBuyerRequest(request);
      await emitStatus();
      return {
        ok: true,
        request,
        ...(res.data && res.data.sellerReviews ? { sellerReviews: res.data.sellerReviews } : {})
      };
    }

    if (action === 'seen') {
      const res = await callApi('POST', `/requests/${encodeURIComponent(id)}/seen`, {
        token,
        timeoutMs: requestTimeoutMs
      });
      if (!res.ok) return failFrom(res);
      const request = res.data && res.data.request ? res.data.request : null;
      let state = null;
      if (request && (request.role === 'seller' || !request.role)) {
        upsertIncomingRequest(request);
        state = await publishDeskForRequest(request, {});
      }
      await emitStatus();
      return { ok: true, request, ...(state ? { state } : {}) };
    }

    if (action === 'accept') {
      const res = await callApi('POST', `/requests/${encodeURIComponent(id)}/accept`, {
        token,
        timeoutMs: requestTimeoutMs
      });
      if (!res.ok) return failFrom(res);
      const request = res.data && res.data.request ? res.data.request : null;
      if (!request) return fail('bad_response', 'Services did not return the updated request.');
      upsertIncomingRequest(request);
      const replyText =
        (res.data && res.data.replyWhisper) || `Nyxih #${request.code || ''} accepted — invite coming`;
      const replyLine = whisperLine(requestBuyerCharacter(request), replyText);
      await ensureOwnListings().catch(() => {});
      let gameAction = null;
      let notice = '';
      if (send) {
        gameAction = await performGameAction(replyLine);
        notice = gameAction.notice || '';
      }
      const state = await publishDeskForRequest(request, { notice });
      await emitStatus();
      return {
        ok: true,
        request,
        state,
        replyWhisper: replyLine,
        ...(send ? { gameAction, copied: Boolean(gameAction.copied) } : {}),
        ...(notice ? { notice } : {})
      };
    }

    if (action === 'decline') {
      const current = await refreshSellerRequest(id);
      if (!current.ok) return failFrom(current);
      const before = current.request;
      if (!['pending', 'seen', 'accepted'].includes(before.status)) {
        return fail('invalid_state', `Cannot decline a ${before.status} request.`, { request: before });
      }
      await ensureOwnListings().catch(() => {});
      const title = listingTitleFor(before, ownListings || []);
      const line = declineWhisper(requestBuyerCharacter(before), title);
      const res = await callApi('POST', `/requests/${encodeURIComponent(id)}/decline`, {
        token,
        timeoutMs: requestTimeoutMs
      });
      if (!res.ok) return failFrom(res);
      const request = res.data && res.data.request ? res.data.request : { ...before, status: 'declined' };
      upsertIncomingRequest(request);
      let gameAction = null;
      let notice = '';
      if (send) {
        gameAction = await performGameAction(line);
        notice = gameAction.notice || '';
      }
      const state = await publishDeskForRequest(request, { notice, declineMessage: line });
      await emitStatus();
      return {
        ok: true,
        request,
        state,
        replyWhisper: line,
        message: line,
        ...(send ? { gameAction, copied: Boolean(gameAction.copied) } : {}),
        ...(notice ? { notice } : {})
      };
    }

    if (action === 'invite') {
      const result = await inviteRequest(id, { send });
      if (!result.ok) {
        return {
          ok: false,
          error: result.error,
          message: result.error && result.error.message,
          ...(result.request ? { request: result.request } : {}),
          ...(result.state ? { state: result.state } : {})
        };
      }
      await emitStatus();
      return {
        ok: true,
        request: result.request,
        state: result.state,
        inviteCommand: result.inviteCommand,
        ...(send ? { gameAction: result.gameAction, copied: result.copied } : {}),
        ...(result.notice ? { notice: result.notice } : {})
      };
    }

    // done / complete / cancel
    const res = await callApi('POST', `/requests/${encodeURIComponent(id)}/${action}`, {
      token,
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    const request = res.data && res.data.request ? res.data.request : null;
    if (!request) return fail('bad_response', 'Services did not return the updated request.');
    let state = null;
    if (request.role === 'seller' || request.role === undefined) {
      upsertIncomingRequest(request);
      state = await publishDeskForRequest(request, {});
    } else {
      rememberBuyerRequest(request);
    }
    await emitStatus();
    return { ok: true, request, ...(state ? { state } : {}) };
  }

  /* ---------------- reviews / reports ---------------- */

  async function reviews(sellerIdRaw) {
    const sellerId = String(sellerIdRaw || '').trim();
    if (!sellerId) return fail('invalid_seller', 'Seller id is missing.');
    const res = await callApi('GET', `/sellers/${encodeURIComponent(sellerId)}/reviews`, {
      auth: false,
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    const data = res.data || {};
    return {
      ok: true,
      seller: data.seller || { id: sellerId, displayName: '' },
      reviews: Array.isArray(data.reviews) ? data.reviews : [],
      ...(data.summary ? { summary: data.summary } : {})
    };
  }

  async function report(payload = {}) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const input = payload && typeof payload === 'object' ? payload : {};
    const body = {
      targetType: typeof input.targetType === 'string' ? input.targetType : '',
      targetId: typeof input.targetId === 'string' ? input.targetId : '',
      reason: typeof input.reason === 'string' ? input.reason : '',
      note: typeof input.note === 'string' ? input.note : ''
    };
    const res = await callApi('POST', '/reports', { body, token: tokenOrEmpty(), timeoutMs: requestTimeoutMs });
    if (!res.ok) return failFrom(res);
    return { ok: true };
  }

  async function ackWarning(idRaw) {
    if (!linked()) return fail(NOT_LINKED.code, NOT_LINKED.message);
    const id = String(idRaw || '').trim();
    if (!id || !warnings.some((entry) => entry.id === id)) {
      return fail('warning_not_found', 'That moderation warning is no longer available.');
    }
    const res = await callApi('POST', `/me/warnings/${encodeURIComponent(id)}/ack`, {
      token: tokenOrEmpty(),
      timeoutMs: requestTimeoutMs
    });
    if (!res.ok) return failFrom(res);
    warnings = warnings.map((entry) =>
      entry.id === id ? { ...entry, acknowledgedAt: entry.acknowledgedAt || now() } : entry
    );
    await emitStatus();
    return { ok: true };
  }

  /* ---------------- connection state from main ---------------- */

  async function handleGameStateChange(status = {}) {
    if (disposed) return { ok: true };
    const nextRunning = Boolean(status && status.running);
    const nextFocused = Boolean(status && status.focused);
    const hadState = lastGameRunning !== null;
    const prevRunning = lastGameRunning;
    const prevFocused = lastGameFocused;
    lastGameRunning = nextRunning;
    lastGameFocused = nextFocused;
    if (!hadState) {
      if (nextRunning && linked()) await refreshIncoming({ showNew: true, reason: 'game-start' });
      await emitStatus();
      return { ok: true };
    }
    if (prevRunning === nextRunning && prevFocused === nextFocused) {
      return { ok: true, unchanged: true };
    }
    if (prevRunning !== nextRunning) {
      if (nextRunning) {
        if (linked()) {
          if (presenceMode !== 'offline' && !shuttingDown) await heartbeat('game-running');
          await refreshIncoming({ showNew: true, reason: 'game-running' });
        }
      } else if (linked()) {
        await heartbeat('game-exit', { forceOffline: true });
      }
      await emitStatus();
      return { ok: true };
    }
    if (prevFocused !== nextFocused && nextRunning && linked() && presenceMode !== 'offline' && !shuttingDown) {
      await heartbeat('game-focus');
    } else {
      await emitStatus();
    }
    return { ok: true };
  }

  async function handleProfileChange() {
    if (disposed) return { ok: true };
    const profile = await ensureProfile({ force: true });
    const sig = profileSignature(profile);
    if (lastProfileSig === null) {
      lastProfileSig = sig;
      await emitStatus();
      return { ok: true, changed: false };
    }
    if (sig === lastProfileSig) return { ok: true, changed: false };
    lastProfileSig = sig;
    // Auto-sync the stored character from Client.txt while linked. This is
    // best effort and must never block/fail the presence heartbeat or status.
    if (linked() && !shuttingDown) {
      try {
        await syncProfileCharacter(profile);
        await syncGggAccount();
      } catch {
        /* best effort: presence still uses the fresh profile */
      }
    }
    if (linked() && isGameRunning() && presenceMode !== 'offline' && !shuttingDown) {
      await heartbeat('profile');
    } else {
      await emitStatus();
    }
    return { ok: true, changed: true };
  }

  /* ---------------- lifecycle ---------------- */

  function startTimers() {
    if (!heartbeatTimer) {
      heartbeatTimer = intervalFn(() => {
        if (disposed || shuttingDown || !linked()) return;
        if (presenceMode === 'offline' || !isGameRunning()) return;
        void heartbeat('heartbeat').catch(() => {});
      }, heartbeatMs);
    }
    if (!incomingTimer) {
      incomingTimer = intervalFn(() => {
        if (disposed || shuttingDown || !linked()) return;
        if (!isGameRunning()) return;
        void refreshIncoming({ showNew: true, reason: 'poll' }).catch(() => {});
      }, incomingPollMs);
    }
  }

  function stopTimers() {
    if (heartbeatTimer) {
      try {
        clearIntervalFn(heartbeatTimer);
      } catch {
        /* already cleared */
      }
      heartbeatTimer = null;
    }
    if (incomingTimer) {
      try {
        clearIntervalFn(incomingTimer);
      } catch {
        /* already cleared */
      }
      incomingTimer = null;
    }
  }

  async function bootstrap() {
    if (!linked()) return;
    await Promise.allSettled([refreshHealth(), ensureIdentity({ force: true })]);
    const profile = await ensureProfile({ force: true });
    if (lastProfileSig === null) lastProfileSig = profileSignature(profile);
    if (!linked()) return;
    if (isGameRunning() && presenceMode !== 'offline') {
      await heartbeat('startup');
      await refreshIncoming({ showNew: true, reason: 'startup' });
    }
    await emitStatus();
  }

  function start() {
    if (started) return { ok: true, linked: linked() };
    started = true;
    disposed = false;
    shuttingDown = false;
    const gameState = safeGameState();
    lastGameRunning = Boolean(gameState.running);
    lastGameFocused = Boolean(gameState.focused);
    const logStatus = safeLogStatus();
    logAfk = Boolean(logStatus.afk);
    logAfkSince = logAfk ? now() : 0;
    // Profile is read without touching the network when unlinked (main's
    // getProfile falls back to settings while unlinked).
    void ensureProfile({ force: true })
      .then((profile) => {
        if (lastProfileSig === null) lastProfileSig = profileSignature(profile);
      })
      .catch(() => {});
    if (linked()) {
      startTimers();
      bootstrapPromise = bootstrap().catch(() => {});
    }
    return { ok: true, linked: linked() };
  }

  /**
   * App quit: stop timers and send one final `inGame:false` heartbeat before the
   * token/timers go away. Best effort and bounded by `shutdownTimeoutMs`.
   */
  async function shutdown() {
    if (shuttingDown) {
      try {
        await heartbeatChain;
      } catch {
        /* best effort */
      }
      return { ok: true };
    }
    shuttingDown = true;
    stopTimers();
    let result = { ok: true };
    if (linked() && presenceMode !== 'offline' && (isGameRunning() || lastHeartbeatOk || lastHeartbeatAt)) {
      try {
        result = await heartbeat('quit', { forceOffline: true, timeoutMs: shutdownTimeoutMs });
      } catch {
        result = { ok: false };
      }
    }
    disposed = true;
    return result;
  }

  /** Stop timers immediately without sending a final heartbeat (tests). */
  function stop() {
    shuttingDown = true;
    disposed = true;
    stopTimers();
    return { ok: true };
  }

  async function whenIdle() {
    try {
      if (bootstrapPromise) await bootstrapPromise;
      await heartbeatChain;
      await statusChain;
      if (incomingInFlight) await incomingInFlight;
      await statusChain;
    } catch {
      /* best effort */
    }
    return { ok: true };
  }

  async function publicPlans(query = {}) {
    if (linked()) {
      if (!user) await ensureIdentity();
      else if (!String(user.poeAccount || '').trim()) await syncGggAccount();
    }
    const input = query && typeof query === 'object' ? query : {};
    const sort = ['new', 'top', 'voted'].includes(input.sort) ? input.sort : 'new';
    const q = String(input.q || '').trim().slice(0, 80);
    const limit = Math.max(1, Math.min(50, Number(input.limit) || 20));
    const offset = Math.max(0, Math.min(100000, Number(input.offset) || 0));
    return callApi('GET', '/public/plans', {
      query: { sort, q, limit, offset },
      auth: false,
      optionalToken: true
    });
  }

  async function votePublicPlan(id, value) {
    const vote = Number(value);
    if (![-1, 0, 1].includes(vote)) return fail('invalid_vote', 'Vote must be up, down or cleared.');
    const shareId = String(id || '');
    if (!/^ts_[a-f0-9]{24}$/.test(shareId)) return fail('not_found', 'Public plan was not found.');
    return callApi('POST', `/public/plans/${shareId}/vote`, { body: { value: vote } });
  }

  async function publishPublicPlan(id, editToken, options = {}) {
    const shareId = String(id || '');
    if (!/^ts_[a-f0-9]{24}$/.test(shareId)) return fail('not_found', 'Shared plan was not found.');
    return callApi('POST', `/trade-shares/${shareId}/publish`, {
      body: {
        editToken: String(editToken || ''),
        ...(options && options.useGggAccountName === true ? { useGggAccountName: true } : {})
      }
    });
  }

  async function unpublishPublicPlan(id, editToken) {
    const shareId = String(id || '');
    if (!/^ts_[a-f0-9]{24}$/.test(shareId)) return fail('not_found', 'Shared plan was not found.');
    return callApi('POST', `/trade-shares/${shareId}/unpublish`, {
      body: { editToken: String(editToken || '') }
    });
  }

  return {
    // lifecycle
    start,
    shutdown,
    stop,
    whenIdle,
    // identity + status
    getStatus,
    refreshProfile,
    emitStatus,
    link,
    updateProfile,
    unlink,
    setPresence,
    // board + listings
    board,
    myListings,
    createListing,
    updateListing,
    deleteListing,
    bumpListing,
    pauseListing,
    setListingSpots,
    // requests
    requests,
    prepareRequest,
    sendRequest,
    requestAction,
    reviews,
    report,
    ackWarning,
    // incoming popup / log events (main + smoke/tests)
    getIncomingState,
    getPopupState,
    getIncomingRequests: () => incomingRequests.slice(),
    getOwnListings: () => (Array.isArray(ownListings) ? ownListings.slice() : null),
    openIncomingRequest,
    handleIncomingAction,
    handleLogEvent,
    handleLogStatus,
    handleGameStateChange,
    handleProfileChange,
    refreshIncoming,
    // public Farming Plans (browsing is anonymous; voting/publishing uses the linked Services token)
    publicPlans,
    votePublicPlan,
    publishPublicPlan,
    unpublishPublicPlan,
    // introspection (tests/diagnostics, never exposes the token)
    baseUrl: currentBaseUrl,
    isLinked: linked,
    hasStoredToken: () => tokenStore.hasStoredToken(),
    tokenSource: () => (typeof tokenStore.source === 'function' ? tokenStore.source() : ''),
    preparedWhisper: (id) => {
      const entry = preparedRequests.get(String(id || ''));
      return entry ? entry.whisper : null;
    }
  };
}

module.exports = {
  createLiveBridge,
  DEFAULT_HEARTBEAT_MS,
  DEFAULT_INCOMING_POLL_MS,
  PRESENCE_TTL_MS,
  ACTIVE_LISTING_FIELDS,
  listingPatchPayload,
  pickListingFields,
  clampSpots,
  validLevel
};
