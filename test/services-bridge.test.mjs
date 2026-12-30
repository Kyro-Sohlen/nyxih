import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createLiveBridge } = require('../src/main/services/live-bridge.js');
const {
  createApiClient,
  errorPayload,
  normalizeBaseUrl,
  redactSecrets,
  DEFAULT_PRIMARY_BASE_URL,
  DEFAULT_FALLBACK_BASE_URL
} = require('../src/main/services/api.js');
const { createTokenStore } = require('../src/main/services/token-store.js');
const {
  createSmokeTransport,
  createSmokeGameAdapter,
  SMOKE_TOKEN,
  SMOKE_PROFILE,
  SMOKE_IDS
} = require('../src/main/services/smoke-transport.js');
const {
  parseIncomingWhisper,
  parseReplyWhisper,
  normalizeSummary,
  buildInitialWhisper,
  matchIncomingRequest,
  buildDeskState,
  buildPopupData
} = require('../src/main/services/incoming.js');
const { parseServiceLogLine } = require('../src/main/services/log-bridge.js');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, timeoutMs = 2500, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (check()) return true;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function createSafeStorage({ available = true } = {}) {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (text) => Buffer.from(`enc:${Buffer.from(String(text), 'utf8').toString('base64')}`),
    decryptString: (buffer) => {
      const raw = Buffer.from(buffer).toString('utf8');
      if (!raw.startsWith('enc:')) throw new Error('not our ciphertext');
      return Buffer.from(raw.slice(4), 'base64').toString('utf8');
    }
  };
}

function createSettings(initial = {}) {
  let state = {
    gameProfile: 'poe2',
    trade: {
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      leagues: { poe1: 'Standard', poe2: 'Conquerors of Wraeclast' }
    },
    services: {
      baseUrl: '',
      profile: {
        displayName: '',
        poeCharacter: '',
        contactDiscord: '',
        contactIgn: '',
        region: 'EU',
        showLevel: true,
        level: null
      }
    },
    ...initial
  };
  return {
    get: () => state,
    update: (patch) => {
      if (patch && patch.services) {
        state.services = {
          ...state.services,
          ...patch.services,
          profile: { ...(state.services ? state.services.profile : {}), ...(patch.services.profile || {}) }
        };
      }
      if (patch && patch.gameProfile) state.gameProfile = patch.gameProfile;
      return state;
    },
    state: () => state
  };
}

/**
 * Build a bridge wired to the in-process smoke transport with recording
 * callbacks, a temp-dir token store (or memory token) and a fake game adapter.
 */
function createHarness(overrides = {}) {
  const transport = overrides.transport || createSmokeTransport();
  const game = overrides.game || createSmokeGameAdapter();
  const requests = [];
  const rawFetch = overrides.fetchImpl || transport.fetchImpl;
  const fetchImpl = (url, init = {}) => {
    const parsed = new URL(String(url));
    let body = null;
    if (init.body) {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    requests.push({
      method: String(init.method || 'GET').toUpperCase(),
      path: parsed.pathname,
      search: parsed.search,
      host: parsed.host,
      body,
      headers: init.headers || {}
    });
    return rawFetch(url, init);
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-services-bridge-'));
  const tokenStore =
    overrides.tokenStore ||
    createTokenStore({
      safeStorage: overrides.safeStorage || createSafeStorage(),
      userDataDir: overrides.memoryOnly ? '' : dir,
      env: overrides.env || {},
      memoryOnly: overrides.memoryOnly === true
    });
  if (overrides.token !== undefined) tokenStore.setMemoryToken(overrides.token);
  else if (overrides.seedToken !== false) tokenStore.setMemoryToken(transport.token);
  const settings = overrides.settings || createSettings(overrides.settingsInitial || {});
  let running = overrides.running !== undefined ? overrides.running : true;
  let focused = overrides.focused !== undefined ? overrides.focused : true;
  const logStatus = { watching: true, path: 'C:/Client.txt', error: null, afk: false };
  // One explicit in-process base keeps every test on the fake transport (no
  // production custom-domain/workers.dev fallback attempts).
  const bridgeEnv = overrides.env || { NYXIH_SERVICES_BASE_URL: 'https://services.test' };
  const statuses = [];
  const incomings = [];
  const popups = [];
  const buyerReplies = [];
  const listingsEvents = [];
  const logs = [];
  const bridge = createLiveBridge({
    settings,
    tokenStore,
    fetchImpl,
    env: bridgeEnv,
    primaryBaseUrl: overrides.primaryBaseUrl,
    fallbackBaseUrl: overrides.fallbackBaseUrl,
    getProfile: overrides.getProfile || (() => transport.profile),
    getGameState: () => ({ running, focused }),
    getLogStatus: () => ({ ...logStatus }),
    game: overrides.gameAdapter || game,
    focusDelayMs: 0,
    heartbeatMs: overrides.heartbeatMs || 60_000,
    incomingPollMs: overrides.incomingPollMs || 60_000,
    requestTimeoutMs: overrides.requestTimeoutMs || 500,
    healthTimeoutMs: overrides.healthTimeoutMs || 500,
    identityTimeoutMs: overrides.identityTimeoutMs || 500,
    shutdownTimeoutMs: overrides.shutdownTimeoutMs || 500,
    poeAccountTimeoutMs: overrides.poeAccountTimeoutMs || 1500,
    getPoeAccount: overrides.getPoeAccount,
    onStatus: (status) => statuses.push(status),
    onIncoming: (state) => incomings.push(state),
    onShowPopup: (popup) => popups.push(popup),
    onBuyerReply: (info) => buyerReplies.push(info),
    onListingsChanged: (info) => listingsEvents.push(info),
    log: (entry) => logs.push(entry)
  });
  return {
    bridge,
    transport,
    game,
    tokenStore,
    settings,
    dir,
    requests,
    statuses,
    incomings,
    popups,
    buyerReplies,
    listingsEvents,
    logs,
    logStatus,
    setGame: (nextRunning, nextFocused) => {
      running = nextRunning;
      focused = nextFocused;
    },
    cleanup: () => {
      try {
        bridge.stop();
      } catch {
        /* already stopped */
      }
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* temp cleanup is best effort */
      }
    }
  };
}

async function smokeCall(transport, routePath, { method = 'GET', token = transport.token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await transport.fetchImpl(`https://services.test${routePath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  return { status: response.status, json: JSON.parse(text) };
}

async function connectBuyer(transport, { displayName, character, className = 'Deadeye', level = 86 }) {
  const linked = await smokeCall(transport, '/auth/link', {
    method: 'POST',
    token: '',
    body: { displayName, poeCharacter: character }
  });
  const token = linked.json.token;
  await smokeCall(transport, '/presence', {
    method: 'POST',
    token,
    body: {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      character,
      class: className,
      level,
      inGame: true,
      afk: false,
      accepting: true
    }
  });
  return token;
}

const presenceCalls = (h) =>
  h.requests.filter((entry) => entry.method === 'POST' && entry.path === '/presence');
const callsTo = (h, method, routePath) =>
  h.requests.filter((entry) => entry.method === method && entry.path === routePath);

/* ======================= incoming / whisper helpers ======================= */

test('whisper helpers parse, match and build the code-free initial whisper', () => {
  assert.equal(parseIncomingWhisper('requests: Boss carry — X — 2 divine'), 'Boss carry — X — 2 divine');
  assert.equal(parseIncomingWhisper('hello there'), null);
  assert.equal(parseIncomingWhisper('  requests:   spaced   out  '), 'spaced out');

  assert.deepEqual(parseReplyWhisper('Nyxih #NX-7K3F2AB9 accepted — invite coming'), {
    code: 'NX-7K3F2AB9',
    reply: 'accepted'
  });
  assert.deepEqual(parseReplyWhisper('Nyxih #NX-7K3F2AB9 declined'), {
    code: 'NX-7K3F2AB9',
    reply: 'declined'
  });
  assert.equal(parseReplyWhisper('Nyxih request #NX-7K3F2AB9: Boss carry'), null, 'initial whisper is not a reply');
  assert.equal(parseReplyWhisper('requests: something'), null);

  assert.equal(normalizeSummary('Boss  carry — X'), normalizeSummary('boss carry - x'));

  // New backend: whisperText is `requests: <summary>`; full line adds /w.
  assert.equal(
    buildInitialWhisper({ whisperText: 'requests: Boss carry — X — 2 divine', summary: 'ignored', sellerCharacter: 'VaalQueen' }),
    '/w VaalQueen requests: Boss carry — X — 2 divine'
  );
  // Defensive: an old `Nyxih request #CODE:` whisper is normalised to the code-free form.
  assert.equal(
    buildInitialWhisper({
      whisperText: 'Nyxih request #NX-7K3F2AB9: Boss carry — X — 2 divine',
      summary: 'Boss carry — X — 2 divine',
      sellerCharacter: 'VaalQueen'
    }),
    '/w VaalQueen requests: Boss carry — X — 2 divine'
  );
  // Missing text falls back to the summary; already-prefixed lines are not doubled.
  assert.equal(
    buildInitialWhisper({ summary: 'Map carry — T16 — 30 chaos', sellerCharacter: 'VaalQueen' }),
    '/w VaalQueen requests: Map carry — T16 — 30 chaos'
  );
  assert.equal(
    buildInitialWhisper({ whisperText: '/w VaalQueen requests: X', sellerCharacter: 'VaalQueen' }),
    '/w VaalQueen requests: X'
  );

  const requests = [
    {
      id: 'req_1',
      status: 'pending',
      buyerCharacter: 'Astra',
      summary: 'Boss carry — The Arbiter & Xesht (T15+) — 2 divine',
      createdAt: 10
    }
  ];
  assert.equal(
    matchIncomingRequest(requests, {
      buyerCharacter: 'Astra',
      summary: 'Boss carry — The Arbiter & Xesht (T15+) — 2 divine'
    })?.id,
    'req_1'
  );
  assert.equal(matchIncomingRequest(requests, { buyerCharacter: 'Kael', summary: requests[0].summary }), null);
  assert.equal(matchIncomingRequest(requests, { buyerCharacter: 'Astra', summary: 'something else' }), null);
  assert.equal(
    matchIncomingRequest(requests, { buyerCharacter: 'Astra', summary: 'Boss carry — The Arbiter & Xesht (T15+)' })?.id,
    'req_1',
    'a uniquely truncated summary still matches'
  );

  // Client.txt whisper lines become passive whisper events (never presence/party).
  const [event] = parseServiceLogLine(
    '2026/12/15 17:31:00 1 3ef23181 [INFO Client 28968] @From Astra: requests: Boss carry — X — 2 divine'
  );
  assert.equal(event.type, 'whisper');
  assert.equal(event.from, 'Astra');
  assert.equal(event.outgoing, false);
  assert.equal(parseIncomingWhisper(event.message), 'Boss carry — X — 2 divine');
});

test('desk and popup payloads carry the contracted fields', () => {
  const request = {
    id: 'req_in',
    code: 'NX-7K3F2AB9',
    status: 'pending',
    buyerCharacter: 'Astra',
    sellerCharacter: 'NyxihTester',
    listingId: 'lst_own',
    summary: 'Map carry — T16 Waystones (5 runs) — 30 chaos',
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    createdAt: Math.floor(Date.now() / 1000) - 10,
    sellerDone: false,
    buyer: {
      id: 'usr_buyer',
      displayName: 'AstraVale',
      character: 'Astra',
      characterClass: 'Deadeye',
      level: 88,
      contact: { discord: 'astra', ign: 'Astra' }
    },
    actions: { canAccept: true, canDecline: true, canInvite: false }
  };
  const ownListings = [
    {
      id: 'lst_own',
      title: 'T16 Waystone carry — 5 runs',
      price: { amount: 30, currency: 'chaos' },
      priceLabel: '30 Chaos'
    }
  ];
  const desk = buildDeskState(request, { ownListings, now: Date.now() });
  assert.equal(desk.id, 'req_in');
  assert.equal(desk.code, 'NX-7K3F2AB9');
  assert.equal(desk.buyerAccount, 'AstraVale');
  assert.equal(desk.buyerCharacter, 'Astra');
  assert.equal(desk.buyerClass, 'Deadeye');
  assert.equal(desk.buyerLevel, 88);
  assert.equal(desk.listingTitle, 'T16 Waystone carry — 5 runs');
  assert.equal(desk.displayPrice, '30 Chaos');
  assert.equal(desk.priceAmount, 30);
  assert.equal(desk.priceCurrency, 'chaos');
  assert.equal(desk.status, 'pending');
  assert.equal(desk.sellerDone, false);
  assert.equal(desk.message, '');
  assert.equal(desk.declineMessage, '');
  assert.match(desk.createdAtLabel, /just now|ago/);
  assert.deepEqual(desk.actions, request.actions);

  const popup = buildPopupData(desk);
  assert.deepEqual(Object.keys(popup).sort(), [
    'buyerCharacter',
    'code',
    'declineMessage',
    'displayPrice',
    'listingTitle'
  ]);
  assert.equal(popup.buyerCharacter, 'Astra');
  assert.equal(popup.listingTitle, 'T16 Waystone carry — 5 runs');
  assert.equal(popup.displayPrice, '30 Chaos');
  assert.equal(popup.declineMessage, '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.');
  assert.equal(buildPopupData(null), null);

  // Without the own listing the summary supplies title and price fallbacks.
  const fallback = buildDeskState(request, { ownListings: [], now: Date.now() });
  assert.equal(fallback.listingTitle, 'Map carry — T16 Waystones (5 runs)');
  assert.equal(fallback.displayPrice, '30 chaos');
});

/* ======================= token storage ======================= */

test('service token is stored encrypted (never plaintext) and can be cleared', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-token-'));
  try {
    const token = `nxs_${'ab'.repeat(32)}`;
    const store = createTokenStore({ safeStorage: createSafeStorage(), userDataDir: dir, env: {} });
    assert.equal(store.canStore(), true);
    assert.equal(store.getToken(), '');
    const saved = store.setToken(token);
    assert.equal(saved.ok, true);
    assert.equal(saved.persisted, true);
    const file = path.join(dir, 'services-token.bin');
    assert.equal(fs.existsSync(file), true);
    const raw = fs.readFileSync(file);
    assert.equal(raw.toString('utf8').includes(token), false, 'token must not be written in plaintext');
    assert.equal(raw.includes(Buffer.from(token, 'utf8')), false, 'token bytes must not appear on disk');
    assert.equal(store.getToken(), token);
    assert.equal(store.source(), 'file');
    assert.equal(store.hasStoredToken(), true);

    // A second store decrypts the same file (fresh process).
    const reopened = createTokenStore({ safeStorage: createSafeStorage(), userDataDir: dir, env: {} });
    assert.equal(reopened.getToken(), token);

    // Corrupt/foreign ciphertext is ignored rather than crashing the app.
    fs.writeFileSync(file, 'not-our-ciphertext', 'utf8');
    assert.equal(reopened.getToken(), '');

    store.clear();
    assert.equal(fs.existsSync(file), false);
    assert.equal(store.getToken(), '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('linking fails cleanly when safeStorage is unavailable and writes nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-token-unavail-'));
  try {
    const store = createTokenStore({ safeStorage: createSafeStorage({ available: false }), userDataDir: dir, env: {} });
    assert.equal(store.canStore(), false);
    const saved = store.setToken(`nxs_${'cd'.repeat(32)}`);
    assert.equal(saved.ok, false);
    assert.equal(saved.error.code, 'secure_storage_unavailable');
    assert.equal(fs.existsSync(path.join(dir, 'services-token.bin')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('NYXIH_SERVICES_TOKEN overrides in memory and is never persisted; clear suppresses it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-token-env-'));
  try {
    const envToken = `nxs_${'ef'.repeat(32)}`;
    const store = createTokenStore({
      safeStorage: createSafeStorage(),
      userDataDir: dir,
      env: { NYXIH_SERVICES_TOKEN: envToken }
    });
    assert.equal(store.getToken(), envToken);
    assert.equal(store.source(), 'env');
    const saved = store.setToken(envToken);
    assert.equal(saved.ok, true);
    assert.equal(saved.persisted, false);
    assert.equal(fs.existsSync(path.join(dir, 'services-token.bin')), false, 'env token must never hit disk');
    store.clear();
    assert.equal(store.getToken(), '', 'local unlink suppresses the env override for this process');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ======================= link / identity / status ======================= */

test('link stores the token, saves the profile and returns a linked live status', async () => {
  const h = createHarness({
    seedToken: false,
    getPoeAccount: async () => 'NyxihAccount#1234',
    settingsInitial: { trade: { league: 'Conquerors of Wraeclast', game: 'poe2', leagues: { poe1: 'Standard', poe2: 'Conquerors of Wraeclast' } } }
  });
  try {
    const before = await h.bridge.getStatus();
    assert.equal(before.linked, false);
    assert.equal(before.presence, null);
    assert.equal(before.profile.game, 'poe2');

    const result = await h.bridge.link({
      displayName: 'NyxihTester',
      // Client-supplied character/level must be ignored: the Client.txt profile wins.
      poeCharacter: 'SpoofedCharacter',
      contactDiscord: 'nyxihtester',
      contactIgn: 'NyxihTester',
      region: 'EU',
      showLevel: true,
      level: 12
    });
    assert.equal(result.ok, true, JSON.stringify(result));
    const status = result.status;
    assert.equal(status.linked, true);
    assert.equal(status.online, true);
    assert.equal(status.user.displayName, 'NyxihTester');
    assert.equal(status.user.poeAccount, 'NyxihAccount#1234');
    assert.equal(status.user.showLevel, true);
    assert.equal(status.presence.mode, 'available');
    assert.equal(status.presence.inGame, true);
    assert.equal(status.presence.accepting, true);
    assert.equal(status.presence.character, 'NyxihTester');
    assert.equal(status.presence.level, 87);
    assert.equal(status.presence.fresh, true);
    assert.equal(status.profile.game, 'poe2');
    assert.equal(status.profile.league, 'Conquerors of Wraeclast');
    assert.equal(status.lastError, null);
    assert.equal(status.log.watching, true);

    const linkCall = h.requests.find((entry) => entry.method === 'POST' && entry.path === '/auth/link');
    assert.ok(linkCall);
    assert.equal(linkCall.body.poeAccount, 'NyxihAccount#1234');
    assert.equal(linkCall.body.displayName, 'NyxihTester');
    assert.equal(linkCall.body.poeCharacter, 'NyxihTester', 'auto character overrides the client value');
    assert.equal(linkCall.body.level, undefined, 'level is local only and never sent to the server');
    assert.equal('region' in linkCall.body, false, 'the client never sends a region');
    assert.equal('region' in status.user, false, 'legacy backend region fields are stripped from status');
    assert.equal(linkCall.headers.Authorization, undefined, 'link must not send a bearer token');

    // Token encrypted on disk, never in settings/status/logs.
    const token = h.tokenStore.getToken();
    assert.match(token, /^nxs_[a-f0-9]{64}$/);
    const file = path.join(h.dir, 'services-token.bin');
    assert.equal(fs.existsSync(file), true);
    assert.equal(fs.readFileSync(file).toString('utf8').includes(token), false);
    const profile = h.settings.state().services.profile;
    assert.equal(profile.displayName, 'NyxihTester');
    assert.equal(profile.poeCharacter, 'NyxihTester');
    assert.equal(profile.level, 87);
    assert.equal(profile.showLevel, true);
    assert.equal(JSON.stringify(h.settings.state()).includes(token), false);
    assert.equal(JSON.stringify(status).includes(token), false);
    assert.equal(JSON.stringify(h.logs).includes(token), false);
    assert.equal(JSON.stringify(h.statuses).includes(token), false);
    const presence = presenceCalls(h)[0];
    assert.equal(presence.body.inGame, true);
    assert.equal(presence.body.accepting, true);
    assert.equal(presence.body.character, 'NyxihTester');
    assert.equal(presence.body.class, 'Stormweaver');
    assert.equal(presence.body.level, 87);
    assert.equal(presence.headers.Authorization, `Bearer ${token}`);

    // No request body, query or log ever carries the token.
    for (const entry of h.requests) {
      assert.equal(JSON.stringify(entry.body || {}).includes(token), false);
      assert.equal(entry.search.includes(token), false);
    }
  } finally {
    h.cleanup();
  }
});

test('link fails before any network call when safeStorage is unavailable', async () => {
  const h = createHarness({ seedToken: false, safeStorage: createSafeStorage({ available: false }) });
  try {
    const result = await h.bridge.link({ displayName: 'NyxihTester', poeCharacter: 'NyxihTester' });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'secure_storage_unavailable');
    assert.equal(h.requests.length, 0, 'no orphan identity may be created on the server');
    assert.equal((await h.bridge.getStatus()).linked, false);
  } finally {
    h.cleanup();
  }
});

test('link auto-reads character and level from Client.txt; missing/invalid data returns actionable errors with no API call', async () => {
  let clientProfile = { ...SMOKE_PROFILE, character: '', level: null };
  const h = createHarness({
    seedToken: false,
    getProfile: () => clientProfile,
    getPoeAccount: async () => ''
  });
  try {
    // No character in Client.txt and nothing stored -> character_required.
    let result = await h.bridge.link({ displayName: 'NyxihTester', poeCharacter: 'Spoofed', level: 55 });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'character_required');
    assert.equal(result.error.field, 'poeCharacter');
    assert.match(result.error.message, /Client\.txt/);
    assert.match(result.error.message, /Log in to the game/);
    assert.equal(result.message, result.error.message);
    assert.equal(h.requests.length, 0, 'no API call when the character is missing');
    assert.equal(h.tokenStore.getToken(), '', 'no token is stored on a failed link');

    // Character present, level missing -> level_required.
    clientProfile = { ...SMOKE_PROFILE, character: 'Astra', level: null };
    result = await h.bridge.link({ displayName: '', poeCharacter: 'Astra', level: 55 });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'level_required');
    assert.equal(result.error.field, 'level');
    assert.match(result.error.message, /No character level found in Client\.txt/);
    assert.match(result.error.message, /Astra/);
    assert.equal(h.requests.length, 0, 'no API call when the level is missing');

    // A character name the Worker would reject -> character_invalid (no API call).
    clientProfile = { ...SMOKE_PROFILE, character: 'Bad@Name', level: 87 };
    result = await h.bridge.link({ displayName: 'NyxihTester' });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'character_invalid');
    assert.equal(result.error.field, 'poeCharacter');
    assert.equal(h.requests.length, 0);

    // Blank display name falls back to the auto character; client values are ignored.
    clientProfile = { ...SMOKE_PROFILE, character: 'AutoChar', level: 88 };
    result = await h.bridge.link({ displayName: '   ', poeCharacter: 'Spoofed', level: 12, region: 'EU' });
    assert.equal(result.ok, true, JSON.stringify(result));
    const linkCall = h.requests.find((entry) => entry.method === 'POST' && entry.path === '/auth/link');
    assert.equal(linkCall.body.displayName, 'AutoChar');
    assert.equal(linkCall.body.poeCharacter, 'AutoChar');
    assert.equal(linkCall.body.level, undefined, 'level is local only and never sent to the server');
    assert.equal('region' in linkCall.body, false, 'client-sent region is ignored');
    assert.equal(result.status.user.displayName, 'AutoChar');
    assert.equal(result.status.user.poeCharacter, 'AutoChar');
    assert.equal('region' in result.status.user, false);
    assert.equal(result.status.profile.character, 'AutoChar');
    assert.equal(result.status.profile.level, 88);
    assert.equal(result.status.presence.character, 'AutoChar');
    assert.equal(result.status.presence.level, 88);
    const saved = h.settings.state().services.profile;
    assert.equal(saved.displayName, 'AutoChar');
    assert.equal(saved.poeCharacter, 'AutoChar');
    assert.equal(saved.level, 88);
    const presence = presenceCalls(h)[0];
    assert.equal(presence.body.character, 'AutoChar');
    assert.equal(presence.body.level, 88);
  } finally {
    h.cleanup();
  }

  // The default SMOKE profile (NyxihTester / 87) links with a blank display name.
  const smoke = createHarness({ seedToken: false, getPoeAccount: async () => '' });
  try {
    const result = await smoke.bridge.link({});
    assert.equal(result.ok, true, JSON.stringify(result));
    const linkCall = smoke.requests.find((entry) => entry.method === 'POST' && entry.path === '/auth/link');
    assert.equal(linkCall.body.displayName, 'NyxihTester');
    assert.equal(linkCall.body.poeCharacter, 'NyxihTester');
    assert.equal(result.status.user.displayName, 'NyxihTester');
    assert.equal(result.status.presence.level, 87);
  } finally {
    smoke.cleanup();
  }
});

test('updateProfile patches /me with auto character/level and keeps the token untouched', async () => {
  let clientProfile = { ...SMOKE_PROFILE };
  const h = createHarness({
    seedToken: false,
    getPoeAccount: async () => '',
    getProfile: () => clientProfile
  });
  try {
    await h.bridge.link({
      displayName: 'NyxihTester',
      poeCharacter: 'NyxihTester',
      contactDiscord: 'old',
      region: 'EU',
      showLevel: true,
      level: 80
    });
    const token = h.tokenStore.getToken();
    assert.equal(
      h.settings.state().services.profile.level,
      87,
      'link saves the profile level, not the client-sent one'
    );
    // The profile now reports level 91; the client tries to spoof both values.
    clientProfile = { ...SMOKE_PROFILE, level: 91 };
    h.requests.length = 0;
    const result = await h.bridge.updateProfile({
      displayName: 'NyxihTester',
      poeCharacter: 'SpoofedCharacter',
      contactDiscord: 'new-discord',
      contactIgn: 'IGN',
      region: 'NA',
      showLevel: false,
      level: 55
    });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.status.user.contactDiscord, 'new-discord');
    assert.equal('region' in result.status.user, false, 'legacy region is stripped from status');
    assert.equal(result.status.user.showLevel, false);
    assert.equal(result.status.user.poeCharacter, 'NyxihTester');
    assert.equal(result.status.profile.character, 'NyxihTester');
    assert.equal(result.status.profile.level, 91);
    const patchCall = h.requests.find((entry) => entry.method === 'PATCH' && entry.path === '/me');
    assert.ok(patchCall);
    assert.equal(patchCall.body.contactDiscord, 'new-discord');
    assert.equal(patchCall.body.displayName, 'NyxihTester');
    assert.equal(patchCall.body.poeCharacter, 'NyxihTester', 'auto character overrides the client value');
    assert.equal(patchCall.body.level, undefined, 'level is local only and never sent to the server');
    assert.equal('region' in patchCall.body, false, 'client-sent region is ignored on update');
    const savedProfile = h.settings.state().services.profile;
    assert.equal(savedProfile.level, 91);
    assert.equal(savedProfile.contactDiscord, 'new-discord');
    assert.equal(h.tokenStore.getToken(), token);
  } finally {
    h.cleanup();
  }
});

test('legacy linked identities backfill a missing GGG account from the current login and do not overwrite it', async () => {
  let accountLookups = 0;
  const h = createHarness({
    getPoeAccount: async () => {
      accountLookups += 1;
      return 'NyxihAccount#1234';
    }
  });
  try {
    assert.equal(h.transport.clearPoeAccountForTest(SMOKE_IDS.user), true);
    assert.equal(h.transport.snapshot().users[SMOKE_IDS.user].poeAccount, null);
    h.requests.length = 0;
    h.bridge.start();
    await h.bridge.whenIdle();
    assert.equal(h.transport.snapshot().users[SMOKE_IDS.user].poeAccount, 'NyxihAccount#1234');
    const patches = () => h.requests.filter((entry) => entry.method === 'PATCH' && entry.path === '/me' && entry.body && 'poeAccount' in entry.body);
    assert.equal(patches().length, 1);
    assert.equal(patches()[0].body.poeAccount, 'NyxihAccount#1234');
    const status = await h.bridge.getStatus();
    assert.equal(status.user.poeAccount, 'NyxihAccount#1234');
    await h.bridge.publicPlans();
    assert.equal(patches().length, 1, 'the linked account is not overwritten or patched on every public request');
    assert.equal(accountLookups, 1);
  } finally {
    h.cleanup();
  }
});

test('updateProfile auto-fills character/level, resets blank display names and keeps existing-character fallbacks', async () => {
  let clientProfile = { ...SMOKE_PROFILE, character: 'AutoChar', level: 90 };
  const h = createHarness({
    seedToken: false,
    getProfile: () => clientProfile,
    getPoeAccount: async () => ''
  });
  try {
    const linked = await h.bridge.link({ displayName: 'CustomName' });
    assert.equal(linked.ok, true, JSON.stringify(linked));
    assert.equal(linked.status.user.displayName, 'CustomName');
    assert.equal(linked.status.user.poeCharacter, 'AutoChar');

    // Blank display name resets to the auto character; client char/level ignored.
    h.requests.length = 0;
    let result = await h.bridge.updateProfile({
      displayName: '  ',
      poeCharacter: 'Spoofed',
      contactDiscord: 'discord#1',
      level: 44
    });
    assert.equal(result.ok, true, JSON.stringify(result));
    let patch = h.requests.find((entry) => entry.method === 'PATCH' && entry.path === '/me');
    assert.deepEqual(patch.body, {
      displayName: 'AutoChar',
      poeCharacter: 'AutoChar',
      contactDiscord: 'discord#1'
    });
    assert.equal(result.status.user.displayName, 'AutoChar');
    assert.equal(result.status.user.poeCharacter, 'AutoChar');
    assert.equal(result.status.profile.character, 'AutoChar');
    assert.equal(result.status.profile.level, 90);
    let saved = h.settings.state().services.profile;
    assert.equal(saved.displayName, 'AutoChar');
    assert.equal(saved.poeCharacter, 'AutoChar');
    assert.equal(saved.level, 90);

    // Custom display name is kept; omitted display name does not reset it.
    h.requests.length = 0;
    result = await h.bridge.updateProfile({ displayName: 'Renamed', region: 'NA' });
    assert.equal(result.ok, true);
    patch = h.requests.find((entry) => entry.method === 'PATCH' && entry.path === '/me');
    assert.deepEqual(patch.body, { displayName: 'Renamed', poeCharacter: 'AutoChar' });
    assert.equal('region' in patch.body, false, 'client-sent region is ignored on update');
    assert.equal(result.status.user.displayName, 'Renamed');
    assert.equal('region' in result.status.user, false, 'legacy region is stripped from status');

    // Client.txt switches character: PATCH follows the profile while the custom
    // display name stays; an omitted displayName keeps the current one.
    clientProfile = { ...SMOKE_PROFILE, character: 'SecondChar', level: 91 };
    h.requests.length = 0;
    result = await h.bridge.updateProfile({ showLevel: false });
    assert.equal(result.ok, true, JSON.stringify(result));
    patch = h.requests.find((entry) => entry.method === 'PATCH' && entry.path === '/me');
    assert.deepEqual(patch.body, {
      displayName: 'Renamed',
      poeCharacter: 'SecondChar',
      showLevel: false
    });
    assert.equal(result.status.user.displayName, 'Renamed');
    assert.equal(result.status.user.poeCharacter, 'SecondChar');
    assert.equal(result.status.profile.character, 'SecondChar');
    assert.equal(result.status.profile.level, 91);
    saved = h.settings.state().services.profile;
    assert.equal(saved.poeCharacter, 'SecondChar');
    assert.equal(saved.level, 91);

    // No usable profile character: keep the linked user's character; level still
    // comes from the locally stored profile value.
    clientProfile = { ...SMOKE_PROFILE, character: '', level: null };
    h.settings.state().services.profile = {
      ...h.settings.state().services.profile,
      poeCharacter: '',
      displayName: ''
    };
    h.requests.length = 0;
    result = await h.bridge.updateProfile({ displayName: 'FallbackName' });
    assert.equal(result.ok, true, JSON.stringify(result));
    patch = h.requests.find((entry) => entry.method === 'PATCH' && entry.path === '/me');
    assert.deepEqual(patch.body, { displayName: 'FallbackName', poeCharacter: 'SecondChar' });
    assert.equal(result.status.user.poeCharacter, 'SecondChar');
    assert.equal(result.status.user.displayName, 'FallbackName');
    assert.equal(result.status.profile.level, 91, 'stored local level is the fallback');
  } finally {
    h.cleanup();
  }

  // Missing character (even with an empty linked user) -> character_required, no PATCH.
  const emptyUserTransport = createSmokeTransport();
  const missingChar = createHarness({
    transport: emptyUserTransport,
    getProfile: () => ({ ...SMOKE_PROFILE, character: '', level: null }),
    fetchImpl: async (url, init = {}) => {
      const res = await emptyUserTransport.fetchImpl(url, init);
      const pathname = new URL(String(url)).pathname;
      const method = String(init.method || 'GET').toUpperCase();
      if (pathname === '/me' && method === 'GET') {
        const json = JSON.parse(await res.text());
        if (json.user) {
          json.user.poeCharacter = null;
          json.user.displayName = '';
        }
        return { ok: true, status: 200, text: async () => JSON.stringify(json) };
      }
      return res;
    }
  });
  try {
    missingChar.bridge.start();
    await missingChar.bridge.whenIdle();
    missingChar.requests.length = 0;
    const result = await missingChar.bridge.updateProfile({ displayName: 'Whatever' });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'character_required');
    assert.equal(missingChar.requests.length, 0, 'no PATCH without a character');
  } finally {
    missingChar.cleanup();
  }

  // Character fallback exists but level is missing -> level_required, no PATCH.
  const noLevelTransport = createSmokeTransport();
  const missingLevel = createHarness({
    transport: noLevelTransport,
    getProfile: () => ({ ...SMOKE_PROFILE, character: '', level: null }),
    fetchImpl: async (url, init = {}) => {
      const res = await noLevelTransport.fetchImpl(url, init);
      const pathname = new URL(String(url)).pathname;
      const method = String(init.method || 'GET').toUpperCase();
      if (pathname === '/me' && method === 'GET') {
        const json = JSON.parse(await res.text());
        if (json.user) json.user.poeCharacter = 'ExistingChar';
        return { ok: true, status: 200, text: async () => JSON.stringify(json) };
      }
      return res;
    }
  });
  try {
    missingLevel.bridge.start();
    await missingLevel.bridge.whenIdle();
    missingLevel.requests.length = 0;
    const result = await missingLevel.bridge.updateProfile({ displayName: 'Whatever' });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'level_required');
    assert.equal(result.error.field, 'level');
    assert.match(result.error.message, /ExistingChar/);
    assert.equal(missingLevel.requests.length, 0, 'no PATCH without a level');
  } finally {
    missingLevel.cleanup();
  }
});

test('profile changes auto-sync the stored character while linked; custom names are kept; failures never fail presence', async () => {
  let clientProfile = { ...SMOKE_PROFILE };
  let failMePatch = false;
  const transport = createSmokeTransport();
  const h = createHarness({
    transport,
    seedToken: false,
    getProfile: () => clientProfile,
    getPoeAccount: async () => '',
    fetchImpl: (url, init = {}) => {
      if (
        failMePatch &&
        String(init.method || '').toUpperCase() === 'PATCH' &&
        new URL(String(url)).pathname === '/me'
      ) {
        return Promise.resolve({
          ok: false,
          status: 500,
          text: async () => JSON.stringify({ ok: false, error: { code: 'internal_error', message: 'patch failed' } })
        });
      }
      return transport.fetchImpl(url, init);
    }
  });
  try {
    const linked = await h.bridge.link({ displayName: 'NyxihTester', region: 'EU' });
    assert.equal(linked.ok, true, JSON.stringify(linked));
    assert.equal(linked.status.user.displayName, 'NyxihTester');
    assert.equal(linked.status.user.poeCharacter, 'NyxihTester');
    h.bridge.start();
    await h.bridge.whenIdle();
    h.requests.length = 0;

    // Character changes while displayName still equals the old character -> both follow.
    clientProfile = { ...SMOKE_PROFILE, character: 'VaalQueen', level: 88 };
    const first = await h.bridge.handleProfileChange();
    assert.equal(first.changed, true);
    const patch1 = h.requests.find((entry) => entry.method === 'PATCH' && entry.path === '/me');
    assert.ok(patch1, 'profile change PATCHes the stored character while linked');
    assert.deepEqual(patch1.body, { poeCharacter: 'VaalQueen', displayName: 'VaalQueen' });
    let status = await h.bridge.getStatus();
    assert.equal(status.user.poeCharacter, 'VaalQueen');
    assert.equal(status.user.displayName, 'VaalQueen');
    assert.equal(status.profile.character, 'VaalQueen');
    assert.equal(status.profile.level, 88);
    const presence1 = presenceCalls(h).pop();
    assert.equal(presence1.body.character, 'VaalQueen');
    assert.equal(presence1.body.level, 88);
    let saved = h.settings.state().services.profile;
    assert.equal(saved.poeCharacter, 'VaalQueen');
    assert.equal(saved.displayName, 'VaalQueen');
    assert.equal(saved.level, 88);

    // A custom display name is set explicitly.
    await h.bridge.updateProfile({ displayName: 'CustomName' });

    // Character changes again: only poeCharacter is PATCHed; the custom name stays.
    h.requests.length = 0;
    clientProfile = { ...SMOKE_PROFILE, character: 'ThirdChar', level: 89 };
    await h.bridge.handleProfileChange();
    let patches = h.requests.filter((entry) => entry.method === 'PATCH' && entry.path === '/me');
    assert.equal(patches.length, 1);
    assert.deepEqual(patches[0].body, { poeCharacter: 'ThirdChar' });
    status = await h.bridge.getStatus();
    assert.equal(status.user.poeCharacter, 'ThirdChar');
    assert.equal(status.user.displayName, 'CustomName');
    assert.equal(status.profile.character, 'ThirdChar');
    assert.equal(presenceCalls(h).pop().body.character, 'ThirdChar');
    saved = h.settings.state().services.profile;
    assert.equal(saved.poeCharacter, 'ThirdChar');
    assert.equal(saved.displayName, 'CustomName');

    // Level-only change: no /me PATCH, but the heartbeat and local level follow.
    h.requests.length = 0;
    clientProfile = { ...SMOKE_PROFILE, character: 'ThirdChar', level: 90 };
    await h.bridge.handleProfileChange();
    assert.equal(h.requests.filter((entry) => entry.method === 'PATCH' && entry.path === '/me').length, 0);
    assert.equal(presenceCalls(h).pop().body.level, 90);
    assert.equal(h.settings.state().services.profile.level, 90);

    // Best-effort PATCH failure: presence still heartbeats the new character and
    // status reports no presence failure; the local profile still follows Client.txt.
    failMePatch = true;
    h.requests.length = 0;
    clientProfile = { ...SMOKE_PROFILE, character: 'FourthChar', level: 91 };
    await h.bridge.handleProfileChange();
    assert.equal(
      h.requests.filter((entry) => entry.method === 'PATCH' && entry.path === '/me').length,
      1,
      'sync is attempted'
    );
    const presenceFail = presenceCalls(h).pop();
    assert.equal(presenceFail.body.character, 'FourthChar');
    assert.equal(presenceFail.body.level, 91);
    status = await h.bridge.getStatus();
    assert.equal(status.user.poeCharacter, 'ThirdChar', 'server user is unchanged when the best-effort PATCH failed');
    assert.equal(status.user.displayName, 'CustomName');
    assert.equal(status.presence.character, 'FourthChar', 'presence uses the fresh Client.txt profile');
    assert.equal(status.presence.level, 91);
    assert.equal(status.lastError, null, 'sync failure must not be reported as a presence failure');
    assert.equal(
      h.settings.state().services.profile.poeCharacter,
      'FourthChar',
      'local stored character still follows Client.txt'
    );
    failMePatch = false;
  } finally {
    h.cleanup();
  }

  // Unlinked: a profile change never PATCHes /me.
  const unlinked = createHarness({
    seedToken: false,
    getProfile: () => ({ ...SMOKE_PROFILE, character: 'Someone' })
  });
  try {
    unlinked.bridge.start();
    await unlinked.bridge.whenIdle();
    unlinked.requests.length = 0;
    const result = await unlinked.bridge.handleProfileChange();
    assert.equal(result.ok, true);
    assert.equal(unlinked.requests.length, 0);
    assert.equal((await unlinked.bridge.getStatus()).profile.character, 'Someone');
  } finally {
    unlinked.cleanup();
  }
});

test('refreshProfile force-reads Client.txt and emits a fresh status', async () => {
  let clientProfile = { ...SMOKE_PROFILE };
  const h = createHarness({
    seedToken: false,
    getProfile: () => clientProfile,
    getPoeAccount: async () => ''
  });
  try {
    const linked = await h.bridge.link({ displayName: 'NyxihTester' });
    assert.equal(linked.ok, true);
    clientProfile = { ...SMOKE_PROFILE, character: 'FreshChar', level: 93 };
    h.statuses.length = 0;
    const result = await h.bridge.refreshProfile();
    assert.equal(result.ok, true);
    assert.equal(result.status.profile.character, 'FreshChar');
    assert.equal(result.status.profile.level, 93);
    assert.equal(result.status.user.poeCharacter, 'NyxihTester', 'refresh does not PATCH by itself');
    assert.ok(
      h.statuses.some((entry) => entry.profile && entry.profile.character === 'FreshChar'),
      'refresh emits a fresh services status event'
    );
  } finally {
    h.cleanup();
  }
});

test('unlink sends a final offline heartbeat, clears the token and emits null incoming state', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.requests.length = 0;
    const token = h.tokenStore.getToken();
    const result = await h.bridge.unlink({ deleteRemote: false });
    assert.equal(result.ok, true);
    assert.equal(result.status.linked, false);
    assert.equal(result.status.presence, null);
    assert.equal(result.status.user, null);
    assert.equal(h.tokenStore.getToken(), '');
    assert.equal(fs.existsSync(path.join(h.dir, 'services-token.bin')), false);
    const offline = presenceCalls(h);
    assert.equal(offline.length, 1);
    assert.equal(offline[0].body.inGame, false);
    assert.equal(offline[0].body.accepting, false);
    assert.equal(offline[0].headers.Authorization, `Bearer ${token}`);
    assert.equal(h.incomings[h.incomings.length - 1], null);
    assert.equal(h.bridge.getIncomingState(), null);
    assert.equal(h.bridge.getPopupState(), null);
  } finally {
    h.cleanup();
  }
});

test('unlink with deleteRemote calls DELETE /me first and clears; failure keeps the identity', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.requests.length = 0;
    const deleted = await h.bridge.unlink({ deleteRemote: true });
    assert.equal(deleted.ok, true);
    const deleteCall = h.requests.find((entry) => entry.method === 'DELETE' && entry.path === '/me');
    assert.ok(deleteCall, 'DELETE /me must be called for remote data deletion');
    assert.equal(h.tokenStore.getToken(), '');
    assert.equal((await h.bridge.getStatus()).linked, false);
  } finally {
    h.cleanup();
  }

  // Remote delete failure must not clear the local token (nothing was deleted).
  const failing = createHarness({
    fetchImpl: (url, init = {}) => {
      if (String(init.method || 'GET').toUpperCase() === 'DELETE' && new URL(String(url)).pathname === '/me') {
        return Promise.resolve({
          ok: false,
          status: 500,
          text: async () => JSON.stringify({ ok: false, error: { code: 'internal_error', message: 'boom' } })
        });
      }
      return createSmokeTransport().fetchImpl(url, init);
    }
  });
  try {
    failing.bridge.start();
    await failing.bridge.whenIdle();
    const token = failing.tokenStore.getToken();
    assert.ok(token);
    const result = await failing.bridge.unlink({ deleteRemote: true });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'internal_error');
    assert.equal(failing.tokenStore.getToken(), token, 'token stays when remote deletion failed');
    assert.equal((await failing.bridge.getStatus()).linked, true);
  } finally {
    failing.cleanup();
  }
});

/* ======================= presence / heartbeat ======================= */

test('presence: startup heartbeat, auto-AFK, manual modes and final offline', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    let calls = presenceCalls(h);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.inGame, true);
    assert.equal(calls[0].body.afk, false);
    assert.equal(calls[0].body.accepting, true);
    assert.equal(calls[0].body.afkSince, null);
    let status = await h.bridge.getStatus();
    assert.equal(status.presence.fresh, true);
    assert.equal(status.presence.mode, 'available');
    assert.equal(status.presence.inGame, true);
    assert.equal(status.presence.accepting, true);
    assert.equal(status.presence.character, 'NyxihTester');
    assert.equal(status.presence.className, 'Stormweaver');
    assert.equal(status.presence.level, 87);
    assert.equal(status.presence.league, 'Conquerors of Wraeclast');

    // Client.txt AFK while manual mode is available -> afk, not accepting.
    await h.bridge.handleLogEvent({ type: 'afk', afk: true });
    calls = presenceCalls(h);
    assert.equal(calls[calls.length - 1].body.afk, true);
    assert.equal(calls[calls.length - 1].body.accepting, false);
    assert.equal(typeof calls[calls.length - 1].body.afkSince, 'number');
    status = await h.bridge.getStatus();
    assert.equal(status.presence.mode, 'available');
    assert.equal(status.presence.afk, true);
    assert.equal(status.presence.accepting, false);

    // Return from AFK.
    await h.bridge.handleLogEvent({ type: 'afk', afk: false });
    calls = presenceCalls(h);
    assert.equal(calls[calls.length - 1].body.afk, false);
    assert.equal(calls[calls.length - 1].body.accepting, true);

    // Manual AFK wins over a non-AFK log.
    const afkResult = await h.bridge.setPresence({ mode: 'afk' });
    assert.equal(afkResult.ok, true);
    calls = presenceCalls(h);
    assert.equal(calls[calls.length - 1].body.afk, true);
    assert.equal(calls[calls.length - 1].body.accepting, false);
    assert.equal(afkResult.status.presence.mode, 'afk');

    // Manual available resumes accepting.
    const available = await h.bridge.setPresence({ mode: 'available' });
    assert.equal(available.status.presence.mode, 'available');
    calls = presenceCalls(h);
    assert.equal(calls[calls.length - 1].body.accepting, true);

    // Manual offline sends one final inGame:false and pauses the heartbeat.
    const offline = await h.bridge.setPresence({ mode: 'offline' });
    assert.equal(offline.ok, true);
    assert.equal(offline.status.presence.mode, 'offline');
    assert.equal(offline.status.presence.inGame, false);
    assert.equal(offline.status.presence.accepting, false);
    calls = presenceCalls(h);
    assert.equal(calls[calls.length - 1].body.inGame, false);
    assert.equal(calls[calls.length - 1].body.accepting, false);
    const countAtOffline = calls.length;
    await sleep(60);
    assert.equal(presenceCalls(h).length, countAtOffline, 'no timer heartbeat in offline mode');

    // Invalid mode is rejected without a heartbeat.
    const invalid = await h.bridge.setPresence({ mode: 'nope' });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error.code, 'invalid_mode');
    assert.equal(presenceCalls(h).length, countAtOffline);

    // Back to available while in game sends immediately.
    await h.bridge.setPresence({ mode: 'available' });
    calls = presenceCalls(h);
    assert.equal(calls.length, countAtOffline + 1);
    assert.equal(calls[calls.length - 1].body.inGame, true);
  } finally {
    h.cleanup();
  }
});

test('presence: game exit/focus updates, heartbeat timer and profile changes', async () => {
  let profile = { ...SMOKE_PROFILE };
  const h = createHarness({
    heartbeatMs: 30,
    incomingPollMs: 60_000,
    getProfile: () => profile
  });
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    const afterStart = presenceCalls(h).length;

    // Timer heartbeats while running (scaled interval for the test).
    await waitFor(() => presenceCalls(h).length >= afterStart + 1, 1500, 'heartbeat timer');
    const callsAfterTimer = presenceCalls(h).length;

    // Game loses focus: immediate heartbeat (still in game).
    h.setGame(true, false);
    await h.bridge.handleGameStateChange({ running: true, focused: false });
    assert.equal(presenceCalls(h).length, callsAfterTimer + 1);
    await sleep(80);
    assert.ok(presenceCalls(h).length > callsAfterTimer + 1, 'timer keeps firing while focused out (game running)');

    // Duplicate unchanged state does not send an extra heartbeat.
    const beforeDuplicate = presenceCalls(h).length;
    await h.bridge.handleGameStateChange({ running: true, focused: false });
    assert.equal(presenceCalls(h).length, beforeDuplicate);

    // Game exits: immediate final inGame:false, then no more timer heartbeats.
    h.setGame(false, false);
    await h.bridge.handleGameStateChange({ running: false, focused: false });
    let calls = presenceCalls(h);
    assert.equal(calls[calls.length - 1].body.inGame, false);
    const afterExit = calls.length;
    await sleep(90);
    assert.equal(presenceCalls(h).length, afterExit, 'no heartbeats while the game is not running');
    const offlineStatus = await h.bridge.getStatus();
    assert.equal(offlineStatus.presence.inGame, false);
    assert.equal(offlineStatus.presence.fresh, false);

    // Game relaunches: immediate in-game heartbeat.
    h.setGame(true, true);
    await h.bridge.handleGameStateChange({ running: true, focused: true });
    calls = presenceCalls(h);
    assert.equal(calls[calls.length - 1].body.inGame, true);
    const afterRelaunch = calls.length;

    // Character/level change: immediate heartbeat with the new profile.
    profile = { ...SMOKE_PROFILE, character: 'VaalQueen', className: 'Deadeye', level: 91, league: 'Standard' };
    await h.bridge.handleProfileChange();
    calls = presenceCalls(h);
    assert.equal(calls.length, afterRelaunch + 1);
    assert.equal(calls[calls.length - 1].body.character, 'VaalQueen');
    assert.equal(calls[calls.length - 1].body.class, 'Deadeye');
    assert.equal(calls[calls.length - 1].body.level, 91);
    assert.equal(calls[calls.length - 1].body.league, 'Standard');
    const status = await h.bridge.getStatus();
    assert.equal(status.profile.character, 'VaalQueen');
    assert.equal(status.presence.level, 91);

    // No change -> no heartbeat.
    await h.bridge.handleProfileChange();
    assert.equal(presenceCalls(h).length, afterRelaunch + 1);

    // Incomplete in-game profile: skip the heartbeat and surface lastError
    // instead of inventing a level.
    profile = { ...SMOKE_PROFILE, character: '', level: null };
    h.settings.state().services.profile = { displayName: '', poeCharacter: '', level: null };
    await h.bridge.handleProfileChange();
    assert.equal(presenceCalls(h).length, afterRelaunch + 1, 'no heartbeat with missing character/level');
    const incomplete = await h.bridge.getStatus();
    assert.equal(incomplete.lastError.code, 'presence_incomplete');
    assert.match(incomplete.lastError.message, /Presence was not sent/);
    assert.equal(incomplete.presence.character, null);
    assert.equal(incomplete.presence.level, null);
  } finally {
    h.cleanup();
  }
});

test('presence: backend offline toggles status and recovers without retrying writes', async () => {
  const transport = createSmokeTransport();
  let failPresence = false;
  const h = createHarness({
    transport,
    fetchImpl: (url, init = {}) => {
      if (failPresence && String(init.method || 'GET') === 'POST' && new URL(String(url)).pathname === '/presence') {
        const error = new TypeError('fetch failed');
        error.cause = { code: 'ECONNREFUSED' };
        return Promise.reject(error);
      }
      return transport.fetchImpl(url, init);
    }
  });
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    assert.equal((await h.bridge.getStatus()).online, true);

    failPresence = true;
    const before = presenceCalls(h).length;
    const wentOffline = await h.bridge.setPresence({ mode: 'afk' });
    assert.equal(wentOffline.ok, true, 'presence mode is still applied locally');
    assert.equal(presenceCalls(h).length, before + 1, 'network failure must not be retried');
    let status = await h.bridge.getStatus();
    assert.equal(status.online, false);
    assert.equal(status.backend.ok, false);
    assert.equal(status.backend.error, status.lastError.message);
    assert.equal(status.lastError.code, 'network');
    assert.equal(status.presence.mode, 'afk', 'local mode is kept while offline');
    assert.ok(h.statuses.some((entry) => entry.online === false), 'offline toggle emits a status event');

    failPresence = false;
    const recovered = await h.bridge.setPresence({ mode: 'available' });
    assert.equal(recovered.ok, true);
    status = await h.bridge.getStatus();
    assert.equal(status.online, true);
    assert.equal(status.lastError, null);
    assert.equal(status.presence.mode, 'available');
  } finally {
    h.cleanup();
  }
});

test('unlinked startup makes no network calls and no game input', async () => {
  const h = createHarness({ seedToken: false });
  try {
    const started = h.bridge.start();
    assert.equal(started.linked, false);
    await sleep(60);
    assert.equal(h.requests.length, 0, 'no request on unlinked startup');
    assert.equal(h.game.state.sends.length, 0);
    assert.equal(h.bridge.getIncomingState(), null);
    assert.equal(h.bridge.getPopupState(), null);
    const opened = await h.bridge.openIncomingRequest();
    assert.deepEqual(opened, { ok: false, reason: 'none', opened: false });
    assert.equal((await h.bridge.getStatus()).linked, false);
  } finally {
    h.cleanup();
  }
});

/* ======================= board + listings ======================= */

test('board passes supported query params and normalises the response', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.requests.length = 0;
    const result = await h.bridge.board({ available: 0, limit: 50, game: 'poe2', q: 'Boss', region: 'NA', unknown: 'ignored' });
    assert.equal(result.ok, true);
    assert.equal(typeof result.fetchedAt, 'number');
    assert.equal(result.total, result.listings.length);
    assert.equal(result.offset, 0);
    assert.equal(result.limit, 50);
    assert.ok(result.listings.length >= 1);
    for (const listing of result.listings) {
      assert.equal(listing.game, 'poe2');
      assert.ok(listing.price && typeof listing.price.amount === 'number');
      assert.ok(listing.seller && typeof listing.seller.available === 'boolean');
      assert.ok(listing.reviews && typeof listing.reviews.positive === 'number');
      assert.equal('region' in listing, false, 'legacy listing region is stripped from IPC');
      assert.equal('region' in listing.seller, false, 'legacy seller region is stripped from IPC');
    }
    assert.equal(JSON.stringify(result).includes('"region"'), false);
    assert.ok(
      h.transport.snapshot().listings.some((entry) => entry.region),
      'fixture still holds legacy backend regions'
    );
    const call = h.requests.find((entry) => entry.method === 'GET' && entry.path === '/board');
    assert.ok(call);
    assert.match(call.search, /available=0/);
    assert.match(call.search, /limit=50/);
    assert.match(call.search, /game=poe2/);
    assert.match(call.search, /q=Boss/);
    assert.equal(call.search.includes('unknown='), false);
    assert.equal(call.search.includes('region='), false, 'region is never sent as a board query param');
    assert.equal(call.headers.Authorization, undefined, 'board is a public read');

    // available:false is serialised as 0 too; limit is clamped to <= 50.
    h.requests.length = 0;
    const all = await h.bridge.board({ available: false, limit: 999 });
    assert.equal(all.ok, true);
    const second = h.requests.find((entry) => entry.method === 'GET' && entry.path === '/board');
    assert.match(second.search, /available=0/);
    assert.match(second.search, /limit=50/);
    const allTitles = all.listings.map((entry) => entry.title);
    assert.ok(allTitles.includes('Uber Shaper carry — Standard'), 'available=0 includes offline-league listings');
  } finally {
    h.cleanup();
  }
});

test('legacy backend region is stripped from every IPC surface and never sent', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();

    // The fixture (like older backend rows) still stores a region.
    const snapshot = h.transport.snapshot();
    assert.equal(snapshot.users[SMOKE_IDS.user].region, 'EU');
    assert.ok(snapshot.listings.some((entry) => entry.region));

    const status = await h.bridge.getStatus();
    assert.equal(status.linked, true);
    assert.equal('region' in status.user, false, 'safeUser drops the legacy region field');
    assert.equal(JSON.stringify(status).includes('"region"'), false);

    h.requests.length = 0;
    const board = await h.bridge.board({ available: 0, limit: 50, region: 'NA' });
    assert.equal(board.ok, true);
    const boardCall = h.requests.find((entry) => entry.method === 'GET' && entry.path === '/board');
    assert.equal(boardCall.search.includes('region='), false, 'board query never sends region');
    assert.ok(board.listings.length >= 1);
    assert.equal(JSON.stringify(board).includes('"region"'), false);
    assert.ok(board.listings.every((listing) => !('region' in listing) && !('region' in listing.seller)));

    const mine = await h.bridge.myListings();
    assert.equal(mine.ok, true);
    assert.ok(mine.listings.length >= 1);
    assert.equal(JSON.stringify(mine).includes('"region"'), false);

    // Region is not an editable identity field any more: no PATCH is attempted.
    h.requests.length = 0;
    const onlyRegion = await h.bridge.updateProfile({ region: 'NA' });
    assert.equal(onlyRegion.ok, false);
    assert.equal(onlyRegion.error.code, 'empty_update');
    assert.equal(h.requests.length, 0);
  } finally {
    h.cleanup();
  }
});

test('listings CRUD, bump, pause/resume and set-spots follow the API contract', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.requests.length = 0;
    const beforePresence = presenceCalls(h).length;

    const created = await h.bridge.createListing({
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'boss',
      title: 'Smoke test carry',
      description: 'A listing created by the bridge test.',
      priceAmount: 1,
      priceCurrency: 'divine',
      region: 'EU',
      details: { target: 'Test Boss', lootRule: 'your_loot', spots: 2 },
      ignoredField: 'must not be forwarded'
    });
    assert.equal(created.ok, true, JSON.stringify(created));
    assert.ok(created.listing.id);
    assert.equal(created.listing.title, 'Smoke test carry');
    const createCall = callsTo(h, 'POST', '/listings')[0];
    assert.ok(createCall);
    assert.equal(createCall.body.ignoredField, undefined);
    assert.equal(createCall.body.details.spots, 2);
    assert.equal('region' in createCall.body, false, 'listing create never forwards region');
    assert.equal('region' in created.listing, false, 'legacy listing region is stripped from IPC');
    assert.equal('region' in created.listing.seller, false, 'legacy seller region is stripped from IPC');
    const createRow = h.transport.snapshot().listings.find((entry) => entry.id === created.listing.id);
    assert.equal(createRow.region, 'EU', 'fixture keeps a legacy backend region for the bridge to strip');
    assert.ok(presenceCalls(h).length >= beforePresence + 1, 'listing create sends an immediate heartbeat');
    assert.ok(h.listingsEvents.some((entry) => entry.reason === 'create'));
    assert.ok(h.statuses.length > 0);

    const listingId = created.listing.id;
    const updated = await h.bridge.updateListing(listingId, {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'boss',
      title: 'Smoke test carry (edited)',
      description: 'Updated description.',
      priceAmount: 2,
      priceCurrency: 'divine',
      region: 'EU',
      details: { target: 'Test Boss', lootRule: 'your_loot', spots: 3 }
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.listing.title, 'Smoke test carry (edited)');
    assert.equal(updated.listing.price.amount, 2);
    assert.equal('region' in updated.listing, false);
    assert.equal('region' in updated.listing.seller, false);
    const updateCall = callsTo(h, 'PATCH', `/listings/${listingId}`)[0];
    assert.equal('region' in updateCall.body, false, 'listing update never forwards region');
    assert.equal(callsTo(h, 'PATCH', `/listings/${listingId}`).length, 1);

    const bumped = await h.bridge.bumpListing(listingId);
    assert.equal(bumped.ok, true);
    assert.equal(callsTo(h, 'POST', `/listings/${listingId}/bump`).length, 1);

    const paused = await h.bridge.pauseListing(listingId, true);
    assert.equal(paused.ok, true);
    assert.equal(paused.listing.status, 'paused');
    assert.equal(callsTo(h, 'POST', `/listings/${listingId}/pause`).length, 1);

    const resumed = await h.bridge.pauseListing(listingId, false);
    assert.equal(resumed.ok, true);
    assert.equal(resumed.listing.status, 'open');
    assert.equal(callsTo(h, 'POST', `/listings/${listingId}/resume`).length, 1);

    // set-spots fetches the cached own listing, merges details and clamps 0..5.
    h.requests.length = 0;
    const spots = await h.bridge.setListingSpots(SMOKE_IDS.ownListing, 9);
    assert.equal(spots.ok, true, JSON.stringify(spots));
    assert.equal(spots.listing.baseSpots, 5);
    assert.equal(spots.listing.details.spots, 5);
    const patchCall = callsTo(h, 'PATCH', `/listings/${SMOKE_IDS.ownListing}`)[0];
    assert.ok(patchCall);
    assert.equal(patchCall.body.details.spots, 5);
    assert.equal(patchCall.body.title, 'T16 Waystone carry — 5 runs');
    assert.equal(patchCall.body.priceAmount, 30);
    assert.equal(patchCall.body.priceCurrency, 'chaos');
    assert.equal(patchCall.body.description.length > 0, true);
    assert.equal(patchCall.body.category, 'carries');
    assert.equal(patchCall.body.subtype, 'map');
    const clampedLow = await h.bridge.setListingSpots(SMOKE_IDS.ownListing, -4);
    assert.equal(clampedLow.ok, true);
    assert.equal(clampedLow.listing.details.spots, 0);

    const mine = await h.bridge.myListings();
    assert.equal(mine.ok, true);
    assert.ok(mine.listings.some((entry) => entry.id === SMOKE_IDS.ownListing));
    assert.ok(mine.listings.some((entry) => entry.id === listingId));

    const removed = await h.bridge.deleteListing(listingId);
    assert.equal(removed.ok, true);
    assert.equal(callsTo(h, 'DELETE', `/listings/${listingId}`).length, 1);
    const afterDelete = await h.bridge.myListings();
    assert.equal(afterDelete.listings.some((entry) => entry.id === listingId), false);

    // Unknown listing / not-yours errors are normalised and never retried.
    h.requests.length = 0;
    const missing = await h.bridge.pauseListing('lst_missing', true);
    assert.equal(missing.ok, false);
    assert.equal(missing.error.code, 'not_found');
    assert.equal(callsTo(h, 'POST', '/listings/lst_missing/pause').length, 1);
    assert.equal(callsTo(h, 'POST', '/listings/lst_missing/resume').length, 0);
  } finally {
    h.cleanup();
  }
});

test('unlinked write/read methods return not_linked without touching the network', async () => {
  const h = createHarness({ seedToken: false });
  try {
    h.requests.length = 0;
    for (const result of await Promise.all([
      h.bridge.myListings(),
      h.bridge.requests(),
      h.bridge.prepareRequest(SMOKE_IDS.bossListing),
      h.bridge.sendRequest('req_x'),
      h.bridge.requestAction({ id: 'req_x', action: 'seen' }),
      h.bridge.createListing({}),
      h.bridge.report({ targetType: 'listing', targetId: 'x', reason: 'spam' }),
      h.bridge.updateProfile({ displayName: 'x' })
    ])) {
      assert.equal(result.ok, false);
    }
    assert.equal(h.requests.length, 0, 'unlinked calls make no network requests');
    // Unlink when already unlinked is idempotent; with nothing linked the only
    // possible network call is the status health probe, never a write.
    h.requests.length = 0;
    const unlink = await h.bridge.unlink({ deleteRemote: true });
    assert.equal(unlink.ok, true);
    assert.equal(unlink.status.linked, false);
    assert.equal(
      h.requests.some((entry) => entry.method !== 'GET' || entry.path !== '/health'),
      false,
      'unlink with nothing linked only probes health, never a write'
    );
  } finally {
    h.cleanup();
  }
});

/* ======================= requests / one-action game sends ======================= */

test('prepare + send request: one whisper, one game action, no retry, copy fallback', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.requests.length = 0;
    const prepared = await h.bridge.prepareRequest(SMOKE_IDS.bossListing);
    assert.equal(prepared.ok, true, JSON.stringify(prepared));
    assert.equal(prepared.sellerCharacter, 'VaalQueen');
    assert.equal(prepared.buyerCharacter, 'NyxihTester');
    assert.equal(
      prepared.whisper,
      '/w VaalQueen requests: Boss carry — The Arbiter & Xesht (T15+) — 2 divine'
    );
    assert.equal(prepared.request.status, 'pending');
    assert.equal(prepared.request.code.startsWith('NX-'), true);
    assert.equal(prepared.whisper.includes(prepared.request.code), false, 'initial whisper carries no code');

    const sent = await h.bridge.sendRequest(prepared.request.id);
    assert.equal(sent.ok, true, JSON.stringify(sent));
    assert.equal(sent.request.id, prepared.request.id);
    assert.equal(sent.whisper, prepared.whisper);
    assert.equal(sent.copied, false);
    assert.deepEqual(sent.gameAction, {
      attempted: true,
      ok: true,
      copied: false,
      text: prepared.whisper
    });
    assert.equal(h.game.state.focuses, 1);
    assert.deepEqual(h.game.state.sends, [prepared.whisper]);
    assert.deepEqual(h.game.state.copies, []);
    assert.equal(callsTo(h, 'POST', `/listings/${SMOKE_IDS.bossListing}/request`).length, 1);
  } finally {
    h.cleanup();
  }

  // Direct send fails: copy once, never retry, request is still ok for the caller.
  const fallback = createHarness();
  try {
    fallback.bridge.start();
    await fallback.bridge.whenIdle();
    fallback.game.state.failSends = true;
    const prepared = await fallback.bridge.prepareRequest(SMOKE_IDS.bossListing);
    assert.equal(prepared.ok, true);
    const sent = await fallback.bridge.sendRequest(prepared.request.id);
    assert.equal(sent.ok, true);
    assert.equal(sent.copied, true);
    assert.equal(sent.notice, 'Copied to clipboard — paste in game.');
    assert.equal(sent.gameAction.attempted, true);
    assert.equal(sent.gameAction.ok, false);
    assert.equal(sent.gameAction.copied, true);
    assert.equal(sent.gameAction.reason, 'smoke-send-failed');
    assert.equal(sent.gameAction.text, prepared.whisper);
    assert.equal(fallback.game.state.sends.length, 1, 'exactly one send attempt');
    assert.equal(fallback.game.state.focuses, 1, 'focus once per click');
    assert.deepEqual(fallback.game.state.copies, [prepared.whisper]);
  } finally {
    fallback.cleanup();
  }

  // Copy failure is surfaced too.
  const noCopy = createHarness();
  try {
    noCopy.bridge.start();
    await noCopy.bridge.whenIdle();
    noCopy.game.state.failSends = true;
    noCopy.game.state.failCopies = true;
    const prepared = await noCopy.bridge.prepareRequest(SMOKE_IDS.bossListing);
    const sent = await noCopy.bridge.sendRequest(prepared.request.id);
    assert.equal(sent.ok, true);
    assert.equal(sent.copied, false);
    assert.equal(sent.gameAction.copied, false);
    assert.equal(sent.notice, 'Could not send to game — copy the text manually.');
    assert.equal(noCopy.game.state.sends.length, 1, 'no automatic retry after copy failure');
  } finally {
    noCopy.cleanup();
  }
});

test('accept sends one reply whisper; send:false is server-only; done/complete/cancel/seen/review send no game input', async () => {
  // Seller accept (send defaults true) -> exactly one reply whisper.
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.game.state.sends.length = 0;
    const accepted = await h.bridge.requestAction({ id: SMOKE_IDS.incomingRequest, action: 'accept' });
    assert.equal(accepted.ok, true, JSON.stringify(accepted));
    assert.equal(accepted.request.status, 'accepted');
    assert.equal(accepted.replyWhisper, '/w Astra Nyxih #NX-7K3F2AB9 accepted — invite coming');
    assert.equal(accepted.gameAction.ok, true);
    assert.equal(accepted.gameAction.text, accepted.replyWhisper);
    assert.deepEqual(h.game.state.sends, ['/w Astra Nyxih #NX-7K3F2AB9 accepted — invite coming']);
    assert.equal(h.game.state.copies.length, 0);

    // Done is a server state change, no game input.
    const done = await h.bridge.requestAction({ id: SMOKE_IDS.incomingRequest, action: 'done' });
    assert.equal(done.ok, true);
    assert.equal(done.request.sellerDone, true);
    assert.equal(h.game.state.sends.length, 1, 'done sends nothing');

    // Invite after accept: one /invite only.
    const invited = await h.bridge.requestAction({ id: SMOKE_IDS.incomingRequest, action: 'invite' });
    assert.equal(invited.ok, true, JSON.stringify(invited));
    assert.equal(invited.request.status, 'invited');
    assert.equal(invited.inviteCommand, '/invite Astra');
    assert.equal(invited.gameAction.text, '/invite Astra');
    assert.equal(h.game.state.sends.length, 2);
    assert.deepEqual(h.game.state.sends.slice(-1), ['/invite Astra']);
  } finally {
    h.cleanup();
  }

  // send:false accept / invite sends no game input.
  const silent = createHarness();
  try {
    silent.bridge.start();
    await silent.bridge.whenIdle();
    silent.game.state.sends.length = 0;
    const accepted = await silent.bridge.requestAction({
      id: SMOKE_IDS.incomingRequest,
      action: 'accept',
      send: false
    });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.replyWhisper, '/w Astra Nyxih #NX-7K3F2AB9 accepted — invite coming');
    assert.equal(accepted.gameAction, undefined);
    assert.equal(silent.game.state.sends.length, 0);
    const invited = await silent.bridge.requestAction({
      id: SMOKE_IDS.incomingRequest,
      action: 'invite',
      send: false
    });
    assert.equal(invited.ok, true);
    assert.equal(invited.request.status, 'invited');
    assert.equal(invited.gameAction, undefined);
    assert.equal(silent.game.state.sends.length, 0);
  } finally {
    silent.cleanup();
  }

  // Buyer complete -> review (no game input), and buyer cancel.
  const buyer = createHarness();
  try {
    buyer.bridge.start();
    await buyer.bridge.whenIdle();
    buyer.game.state.sends.length = 0;
    const completed = await buyer.bridge.requestAction({ id: SMOKE_IDS.outgoingRequest, action: 'complete' });
    assert.equal(completed.ok, true, JSON.stringify(completed));
    assert.equal(completed.request.status, 'completed');
    assert.equal(buyer.game.state.sends.length, 0);
    const review = await buyer.bridge.requestAction({
      id: SMOKE_IDS.outgoingRequest,
      action: 'review',
      value: 1,
      body: 'Fast run, thanks!'
    });
    assert.equal(review.ok, true, JSON.stringify(review));
    assert.equal(review.request.review.value, 1);
    assert.equal(review.request.review.body, 'Fast run, thanks!');
    assert.equal(buyer.game.state.sends.length, 0);
    const reviewCall = callsTo(buyer, 'POST', `/requests/${SMOKE_IDS.outgoingRequest}/review`)[0];
    assert.deepEqual(reviewCall.body, { value: 1, body: 'Fast run, thanks!' });

    // Bad review value is rejected locally without a request.
    const badReview = await buyer.bridge.requestAction({
      id: SMOKE_IDS.completedRequest,
      action: 'review',
      value: 2
    });
    assert.equal(badReview.ok, false);
    assert.equal(badReview.error.code, 'invalid_value');

    // A buyer in the PoE2 league cannot request a PoE1 Standard listing.
    const crossGame = await buyer.bridge.prepareRequest(SMOKE_IDS.poe1Listing);
    assert.equal(crossGame.ok, false, 'buyer in PoE2 league cannot request a PoE1 Standard listing');
    assert.equal(crossGame.error.code, 'buyer_not_in_game');

    // Completing the seeded outgoing request freed the trial listing: prepare
    // and cancel a new buyer request (server-only actions, no game input).
    const fresh = await buyer.bridge.prepareRequest(SMOKE_IDS.trialListing);
    assert.equal(fresh.ok, true, JSON.stringify(fresh));
    assert.equal(
      fresh.whisper,
      '/w Warden requests: Trial carry — Sekhemas, Trial of the Sekhemas (4 floors) — 5 exalted'
    );
    const cancelled = await buyer.bridge.requestAction({ id: fresh.request.id, action: 'cancel' });
    assert.equal(cancelled.ok, true, JSON.stringify(cancelled));
    assert.equal(cancelled.request.status, 'cancelled');
    assert.equal(buyer.game.state.sends.length, 0, 'prepare and cancel send no game input');
  } finally {
    buyer.cleanup();
  }
});

test('decline sends the title-specific whisper; invite on pending accepts then sends only /invite', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.game.state.sends.length = 0;
    // Seed incoming request 2 (Kael) is pending and not yet popped.
    const declined = await h.bridge.requestAction({ id: SMOKE_IDS.incomingRequest2, action: 'decline' });
    assert.equal(declined.ok, true, JSON.stringify(declined));
    assert.equal(declined.request.status, 'declined');
    assert.equal(declined.replyWhisper, '/w Kael Your request for "T16 Waystone carry — 5 runs" was declined.');
    assert.equal(declined.message, declined.replyWhisper);
    assert.equal(declined.state.status, 'declined');
    assert.equal(declined.state.declineMessage, declined.replyWhisper);
    assert.deepEqual(h.game.state.sends, ['/w Kael Your request for "T16 Waystone carry — 5 runs" was declined.']);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest2}/decline`).length, 1);

    // Invite on a pending request (Astra) auto-accepts and sends only /invite.
    h.requests.length = 0;
    h.game.state.sends.length = 0;
    const invited = await h.bridge.requestAction({ id: SMOKE_IDS.incomingRequest, action: 'invite' });
    assert.equal(invited.ok, true, JSON.stringify(invited));
    assert.equal(invited.request.status, 'invited');
    assert.equal(invited.inviteCommand, '/invite Astra');
    assert.deepEqual(h.game.state.sends, ['/invite Astra'], 'only /invite is typed, never the reply whisper');
    assert.equal(invited.replyWhisper, undefined);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest}/accept`).length, 1);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest}/invite`).length, 1);
    assert.equal(h.game.state.sends.some((line) => line.includes('accepted')), false);
  } finally {
    h.cleanup();
  }

  // Decline with a failing direct send falls back to clipboard with a notice.
  const fallback = createHarness();
  try {
    fallback.bridge.start();
    await fallback.bridge.whenIdle();
    fallback.game.state.failSends = true;
    fallback.game.state.sends.length = 0;
    const declined = await fallback.bridge.handleIncomingAction('decline');
    assert.equal(declined.ok, true, JSON.stringify(declined));
    assert.equal(declined.copied, true);
    assert.equal(declined.notice, 'Copied to clipboard — paste in game.');
    assert.equal(declined.gameAction.copied, true);
    assert.equal(fallback.game.state.sends.length, 1);
    assert.equal(fallback.game.state.copies.length, 1);
    assert.equal(fallback.game.state.copies[0], '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.');
  } finally {
    fallback.cleanup();
  }
});

test('request errors are normalised, writes are not retried and tokens never leak into errors', async () => {
  const transport = createSmokeTransport();
  let failNext = false;
  const h = createHarness({
    transport,
    fetchImpl: (url, init = {}) => {
      const pathname = new URL(String(url)).pathname;
      if (failNext && pathname.endsWith('/request')) {
        failNext = false;
        return Promise.resolve({
          ok: false,
          status: 400,
          text: async () =>
            JSON.stringify({
              ok: false,
              error: {
                code: 'invalid_request',
                message: `bad title for ${transport.token}`,
                field: 'title'
              }
            })
        });
      }
      return transport.fetchImpl(url, init);
    }
  });
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.requests.length = 0;

    failNext = true;
    const failed = await h.bridge.prepareRequest(SMOKE_IDS.bossListing);
    assert.equal(failed.ok, false);
    assert.equal(failed.error.code, 'invalid_request');
    assert.equal(failed.error.field, 'title');
    assert.equal(failed.error.message.includes(transport.token), false, 'token is redacted from error messages');
    assert.equal(failed.message.includes(transport.token), false);
    assert.equal(failed.error.status, undefined, 'error payload keeps the contracted code/message/field shape');
    assert.equal(callsTo(h, 'POST', `/listings/${SMOKE_IDS.bossListing}/request`).length, 1, 'no write retry');

    // Backend 409 (already requested) surfaces code and message.
    const duplicate = await h.bridge.prepareRequest(SMOKE_IDS.trialListing);
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.error.code, 'already_requested');
    assert.match(duplicate.error.message, /active request/);
    const sent = await h.bridge.sendRequest('req_does_not_exist');
    assert.equal(sent.ok, false);
    assert.equal(sent.error.code, 'not_found');

    // Unknown action / missing id are rejected without network calls.
    const before = h.requests.length;
    const badAction = await h.bridge.requestAction({ id: SMOKE_IDS.incomingRequest, action: 'explode' });
    assert.equal(badAction.ok, false);
    assert.equal(badAction.error.code, 'invalid_action');
    const noId = await h.bridge.prepareRequest('');
    assert.equal(noId.ok, false);
    assert.equal(noId.error.code, 'invalid_listing');
    assert.equal(h.requests.length, before);
  } finally {
    h.cleanup();
  }
});

test('reviews and report use the expected routes and unlinked reviews still work', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    const reviews = await h.bridge.reviews(SMOKE_IDS.sellerVaal);
    assert.equal(reviews.ok, true, JSON.stringify(reviews));
    assert.equal(reviews.seller.displayName, 'VaalQueen');
    assert.equal(reviews.reviews.length, 2);
    assert.equal(reviews.reviews[0].value, 1);
    assert.match(reviews.reviews[0].body, /Fast and clean/);
    assert.ok(reviews.summary);

    h.requests.length = 0;
    const reported = await h.bridge.report({
      targetType: 'listing',
      targetId: SMOKE_IDS.bossListing,
      reason: 'fake_listing',
      note: 'Looks like a test listing.'
    });
    assert.equal(reported.ok, true, JSON.stringify(reported));
    const reportCall = callsTo(h, 'POST', '/reports')[0];
    assert.equal(reportCall.body.reason, 'fake_listing');
    assert.equal(reportCall.body.note, 'Looks like a test listing.');
    const snapshot = h.transport.snapshot();
    assert.equal(snapshot.reports.length, 1);

    const badReport = await h.bridge.report({ targetType: 'listing', targetId: 'missing', reason: 'spam' });
    assert.equal(badReport.ok, false);
    assert.equal(badReport.error.code, 'not_found');
  } finally {
    h.cleanup();
  }

  const unlinked = createHarness({ seedToken: false });
  try {
    const reviews = await unlinked.bridge.reviews(SMOKE_IDS.sellerVaal);
    assert.equal(reviews.ok, true, 'reviews are public and work while unlinked');
    assert.equal(reviews.reviews.length, 2);
  } finally {
    unlinked.cleanup();
  }
});

test('moderation warnings from /me reach status and acknowledge through the bridge', async () => {
  const h = createHarness();
  try {
    const warningId = h.transport.addWarning(SMOKE_IDS.user, 'Please follow the Nyxih Services rules.');
    h.bridge.start();
    await h.bridge.whenIdle();
    let status = await h.bridge.getStatus();
    assert.equal(status.warnings.length, 1);
    assert.equal(status.warnings[0].id, warningId);
    assert.equal(status.warnings[0].message, 'Please follow the Nyxih Services rules.');
    assert.equal(status.warnings[0].acknowledgedAt, null);
    const ack = await h.bridge.ackWarning(warningId);
    assert.equal(ack.ok, true, JSON.stringify(ack));
    status = await h.bridge.getStatus();
    assert.ok(status.warnings[0].acknowledgedAt);
    const unknown = await h.bridge.ackWarning('wrn_missing');
    assert.equal(unknown.ok, false);
    assert.equal(unknown.error.code, 'warning_not_found');
  } finally {
    h.cleanup();
  }
});

test('public Farming Plans bridge sends the optional viewer token for browsing and requires auth for votes and publishing', async () => {
  const shareId = 'ts_0123456789abcdef01234567';
  const h = createHarness({
    fetchImpl: async () => fakeResponse(200, { ok: true, plans: [], total: 0, limit: 20, offset: 0, viewer: { linked: true } })
  });
  try {
    const listed = await h.bridge.publicPlans({ sort: 'top', range: '14', league: 'Standard', q: ' alice ', limit: 999, offset: -4 });
    assert.equal(listed.ok, true, JSON.stringify(listed));
    const listRequest = h.requests.at(-1);
    assert.equal(listRequest.method, 'GET');
    assert.equal(listRequest.path, '/public/plans');
    const listParams = new URLSearchParams(listRequest.search);
    assert.equal(listParams.get('sort'), 'liked', 'the new liked sort is forwarded');
    assert.equal(listParams.get('range'), '14');
    assert.equal(listParams.get('league'), 'Standard');
    assert.equal(listParams.get('q'), 'alice');
    assert.equal(listParams.get('limit'), '50');
    assert.equal(listParams.get('offset'), '0');
    assert.match(JSON.stringify(listRequest.headers), new RegExp(`Bearer ${h.transport.token}`));

    const filtered = await h.bridge.publicPlans({ sort: 'new', range: '84', league: '  Conquerors of Wraeclast  ' });
    assert.equal(filtered.ok, true);
    const filteredParams = new URLSearchParams(h.requests.at(-1).search);
    assert.equal(filteredParams.get('sort'), 'new');
    assert.equal(filteredParams.get('range'), 'all', 'unsupported ranges fall back to all');
    assert.equal(filteredParams.get('league'), 'Conquerors of Wraeclast');

    const voted = await h.bridge.votePublicPlan(shareId, 1);
    assert.equal(voted.ok, true, JSON.stringify(voted));
    assert.equal(h.requests.at(-1).path, `/public/plans/${shareId}/vote`);
    assert.equal(h.requests.at(-1).method, 'POST');
    assert.deepEqual(h.requests.at(-1).body, { value: 1 });
    assert.match(JSON.stringify(h.requests.at(-1).headers), /Bearer nxs_/);

    const published = await h.bridge.publishPublicPlan(shareId, 'a'.repeat(64));
    assert.equal(published.ok, true);
    assert.equal(h.requests.at(-1).path, `/trade-shares/${shareId}/publish`);
    assert.deepEqual(h.requests.at(-1).body, { editToken: 'a'.repeat(64) });
    const publishedAsGgg = await h.bridge.publishPublicPlan(shareId, 'c'.repeat(64), { useGggAccountName: true });
    assert.equal(publishedAsGgg.ok, true);
    assert.deepEqual(h.requests.at(-1).body, { editToken: 'c'.repeat(64), useGggAccountName: true });
    const unpublished = await h.bridge.unpublishPublicPlan(shareId, 'b'.repeat(64));
    assert.equal(unpublished.ok, true);
    assert.equal(h.requests.at(-1).path, `/trade-shares/${shareId}/unpublish`);
    assert.equal((await h.bridge.votePublicPlan(shareId, 2)).error.code, 'invalid_vote');
  } finally {
    h.cleanup();
  }

  const guest = createHarness({
    seedToken: false,
    fetchImpl: async () => fakeResponse(200, { ok: true, plans: [], total: 0, viewer: { linked: false } })
  });
  try {
    const listed = await guest.bridge.publicPlans({ sort: 'new' });
    assert.equal(listed.ok, true, JSON.stringify(listed));
    assert.doesNotMatch(JSON.stringify(guest.requests.at(-1).headers), /authorization|bearer/i, 'anonymous browsing does not send a token');
    const before = guest.requests.length;
    const voted = await guest.bridge.votePublicPlan(shareId, 1);
    assert.equal(voted.ok, false);
    assert.equal(voted.error.code, 'not_linked');
    assert.equal(guest.requests.length, before, 'a guest vote does not make a network request');
  } finally {
    guest.cleanup();
  }
});

/* ======================= incoming popup + polling ======================= */

test('incoming: bootstrap pops the newest pending request once; whisper matching marks seen and pops once', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    assert.equal(h.popups.length, 1, 'one popup on bootstrap');
    const popup = h.popups[0];
    assert.deepEqual(popup, {
      buyerCharacter: 'Astra',
      listingTitle: 'T16 Waystone carry — 5 runs',
      displayPrice: '30 Chaos',
      declineMessage: '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.',
      code: 'NX-7K3F2AB9'
    });
    const desk = h.incomings[h.incomings.length - 1];
    assert.equal(desk.id, SMOKE_IDS.incomingRequest);
    assert.equal(desk.status, 'pending');
    assert.equal(desk.buyerAccount, 'AstraVale');
    assert.equal(desk.buyerClass, 'Deadeye');
    assert.equal(desk.buyerLevel, 88);
    assert.equal(desk.listingTitle, 'T16 Waystone carry — 5 runs');
    assert.equal(desk.displayPrice, '30 Chaos');
    assert.equal(desk.summary, 'Map carry — T16 Waystones (5 runs) — 30 chaos');
    assert.equal(desk.priceAmount, 30);
    assert.equal(desk.priceCurrency, 'chaos');
    assert.equal(desk.game, 'poe2');
    assert.equal(desk.message, '');
    assert.equal(desk.sellerDone, false);
    assert.equal(desk.actions.canAccept, true);
    assert.equal(desk.actions.canDecline, true);
    assert.equal(desk.notice, undefined);
    assert.ok(h.bridge.getPopupState());
    assert.equal(h.bridge.getIncomingState().id, SMOKE_IDS.incomingRequest);

    // A poll that is not looking for new popups must not pop the same request
    // again; Kael's older pending request stays unshown until its whisper (or a
    // showNew poll) arrives.
    await h.bridge.refreshIncoming({ showNew: false, reason: 'test' });
    assert.equal(h.popups.length, 1);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest}/seen`).length, 0);

    // Whisper match for the second pending request (Kael): refresh once? The
    // cache already has it from bootstrap; match, mark seen, popup once.
    h.requests.length = 0;
    const whisper = h.transport.requestIncomingWhisper(SMOKE_IDS.incomingRequest2);
    assert.equal(whisper.from, 'Kael');
    assert.match(whisper.message, /^requests: Map carry/);
    const matched = await h.bridge.handleLogEvent(whisper);
    assert.equal(matched.matched, true);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest2}/seen`).length, 1);
    assert.equal(h.popups.length, 2);
    assert.equal(h.popups[1].buyerCharacter, 'Kael');
    assert.equal(h.popups[1].code, 'NX-KAEL0001');
    const desk2 = h.incomings[h.incomings.length - 1];
    assert.equal(desk2.id, SMOKE_IDS.incomingRequest2);
    assert.equal(desk2.status, 'seen');

    // Duplicate Client.txt line for the same request: no second popup or seen.
    h.requests.length = 0;
    const duplicate = await h.bridge.handleLogEvent(whisper);
    assert.equal(duplicate.duplicate, true);
    assert.equal(h.popups.length, 2);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest2}/seen`).length, 0);

    // A non-matching requests: whisper refreshes /requests/incoming once and
    // then ignores it; no game input and no popup.
    h.requests.length = 0;
    const unmatched = await h.bridge.handleLogEvent({
      type: 'whisper',
      from: 'Astra',
      message: 'requests: Something else — 1 chaos',
      outgoing: false
    });
    assert.equal(unmatched.matched, false);
    assert.equal(callsTo(h, 'GET', '/requests/incoming').length, 1);
    assert.equal(h.popups.length, 2);
    assert.equal(h.game.state.sends.length, 0);
  } finally {
    h.cleanup();
  }
});

test('incoming poll: a new pending request is shown once and no game input is sent', async () => {
  const h = createHarness({ incomingPollMs: 25, heartbeatMs: 60_000 });
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    const initialPopups = h.popups.length;
    assert.equal(initialPopups, 1);
    const buyerToken = await connectBuyer(h.transport, {
      displayName: 'Rhea',
      character: 'Rhea',
      className: 'Chronomancer',
      level: 84
    });
    const created = await smokeCall(h.transport, `/listings/${SMOKE_IDS.ownListing}/request`, {
      method: 'POST',
      token: buyerToken,
      body: {}
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const requestId = created.json.request.id;
    await waitFor(
      () => h.popups.some((popup) => popup.buyerCharacter === 'Rhea'),
      1500,
      'poll to show Rhea request'
    );
    assert.equal(h.popups.filter((popup) => popup.buyerCharacter === 'Rhea').length, 1);
    // Let several poll intervals pass: never popped twice.
    await sleep(90);
    const rheaPopups = h.popups.filter((popup) => popup.buyerCharacter === 'Rhea');
    assert.equal(rheaPopups.length, 1);
    assert.equal(rheaPopups[0].code, 'NX-SMOKE001');
    assert.deepEqual(
      h.popups.map((popup) => popup.buyerCharacter),
      ['Astra', 'Rhea'],
      'the older Kael backlog request does not replace the live Rhea popup'
    );
    const cached = h.bridge.getIncomingRequests().find((entry) => entry.id === requestId);
    assert.ok(cached);
    assert.equal(cached.status, 'pending');
    assert.equal(cached.buyerCharacter, 'Rhea');
    assert.equal(cached.buyer.displayName, 'Rhea');
    // The desk shows the live pending arrival; polling never changes server or
    // game state.
    const desk = h.bridge.getIncomingState();
    assert.equal(desk.buyerCharacter, 'Rhea');
    assert.equal(desk.id, requestId);
    assert.equal(h.game.state.sends.length, 0, 'polling never sends game input');
    assert.equal(h.transport.snapshot().requests.find((entry) => entry.id === requestId).status, 'pending');
  } finally {
    h.cleanup();
  }
});

test('incoming backlog: the older pending request waits in the desk and pops once the current one is handled', async () => {
  const h = createHarness({ incomingPollMs: 20, heartbeatMs: 60_000 });
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    assert.equal(h.popups.length, 1);
    assert.equal(h.popups[0].buyerCharacter, 'Astra');
    await sleep(100); // several poll intervals
    assert.deepEqual(
      h.popups.map((popup) => popup.buyerCharacter),
      ['Astra'],
      'the older Kael request must not auto-replace the open Astra popup'
    );
    assert.equal(h.bridge.getIncomingState().buyerCharacter, 'Astra');
    assert.equal(h.bridge.getIncomingRequests().length, 2, 'both pending requests stay in the cache/desk');

    // Once Astra is handled, Kael pops exactly once (explicit refresh or poll).
    const invited = await h.bridge.handleIncomingAction('invite');
    assert.equal(invited.ok, true, JSON.stringify(invited));
    await h.bridge.refreshIncoming({ showNew: true, reason: 'test' });
    assert.deepEqual(
      h.popups.map((popup) => popup.buyerCharacter),
      ['Astra', 'Kael']
    );
    await sleep(80);
    assert.equal(h.popups.filter((popup) => popup.buyerCharacter === 'Kael').length, 1);
    assert.equal(h.bridge.getIncomingState().buyerCharacter, 'Kael');
    assert.deepEqual(h.game.state.sends, ['/invite Astra']);
  } finally {
    h.cleanup();
  }
});

test('popup actions: Invite (accept then /invite), Decline (one whisper), close, no incoming/open fallbacks', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.game.state.sends.length = 0;
    h.requests.length = 0;

    // Invite on the popped pending request (Astra): accept + invite, one send.
    const invited = await h.bridge.handleIncomingAction('invite');
    assert.equal(invited.ok, true, JSON.stringify(invited));
    assert.equal(invited.action, 'invite');
    assert.equal(invited.request.status, 'invited');
    assert.equal(invited.inviteCommand, '/invite Astra');
    assert.equal(invited.state.status, 'invited');
    assert.deepEqual(h.game.state.sends, ['/invite Astra']);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest}/accept`).length, 1);
    assert.equal(callsTo(h, 'POST', `/requests/${SMOKE_IDS.incomingRequest}/invite`).length, 1);
    // The invited request is not popup-live; the other pending request is.
    assert.equal(h.bridge.getPopupState().buyerCharacter, 'Kael');
    assert.equal(h.bridge.getIncomingState().status, 'invited');

    // Refresh: the other pending request (Kael) now pops once.
    const popupsBefore = h.popups.length;
    await h.bridge.refreshIncoming({ showNew: true, reason: 'test' });
    assert.equal(h.popups.length, popupsBefore + 1);
    assert.equal(h.popups[h.popups.length - 1].buyerCharacter, 'Kael');
    assert.equal(h.bridge.getIncomingState().id, SMOKE_IDS.incomingRequest2);

    // Decline Kael: exactly one decline whisper, state updated with the line.
    h.game.state.sends.length = 0;
    const declined = await h.bridge.handleIncomingAction('decline');
    assert.equal(declined.ok, true, JSON.stringify(declined));
    assert.equal(declined.action, 'decline');
    assert.equal(declined.request.status, 'declined');
    assert.equal(declined.state.status, 'declined');
    assert.equal(declined.state.declineMessage, '/w Kael Your request for "T16 Waystone carry — 5 runs" was declined.');
    assert.equal(declined.message, declined.state.declineMessage);
    assert.deepEqual(h.game.state.sends, ['/w Kael Your request for "T16 Waystone carry — 5 runs" was declined.']);
    assert.equal(h.bridge.getPopupState(), null);

    // The buyer completes the invited request from their side; once no active
    // incoming request remains, the poll reconciles to null.
    await smokeCall(h.transport, `/requests/${SMOKE_IDS.incomingRequest}/complete`, {
      method: 'POST',
      token: h.transport.tokens.buyerAstra,
      body: {}
    });
    await h.bridge.refreshIncoming({ showNew: true, reason: 'test' });
    assert.equal(h.bridge.getIncomingState(), null);
    assert.equal(h.bridge.getPopupState(), null);
    assert.equal(h.bridge.getIncomingRequests().length, 0);
    const none = await h.bridge.openIncomingRequest();
    assert.deepEqual(none, { ok: false, reason: 'none', opened: false });
    const noIncoming = await h.bridge.handleIncomingAction('invite');
    assert.equal(noIncoming.ok, false);
    assert.equal(noIncoming.error.code, 'no_incoming');
    assert.equal((await h.bridge.handleIncomingAction('close')).ok, true);
    assert.equal((await h.bridge.handleIncomingAction('bogus')).ok, false);
  } finally {
    h.cleanup();
  }
});

test('openIncomingRequest reopens a live pending request and popup Invite works on accepted requests', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    h.game.state.sends.length = 0;
    const reopened = await h.bridge.openIncomingRequest();
    assert.equal(reopened.ok, true);
    assert.equal(h.bridge.getPopupState().buyerCharacter, 'Astra');
    assert.equal(h.bridge.getIncomingState().id, SMOKE_IDS.incomingRequest);

    // Accept via the desk (no game send), then popup Invite targets the accepted
    // request and sends only /invite.
    const accepted = await h.bridge.requestAction({
      id: SMOKE_IDS.incomingRequest,
      action: 'accept',
      send: false
    });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.request.status, 'accepted');
    // The accepted request itself is no longer popup-live (Kael's pending request
    // is), and the popup action still targets the accepted current request.
    assert.equal(h.bridge.getPopupState().buyerCharacter, 'Kael');
    h.game.state.sends.length = 0;
    const invited = await h.bridge.handleIncomingAction('invite');
    assert.equal(invited.ok, true, JSON.stringify(invited));
    assert.deepEqual(h.game.state.sends, ['/invite Astra']);
    assert.equal(invited.request.status, 'invited');
  } finally {
    h.cleanup();
  }
});

test('buyer reply whisper matches the outgoing request and notifies the desk', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    const prepared = await h.bridge.prepareRequest(SMOKE_IDS.bossListing);
    assert.equal(prepared.ok, true);
    const code = prepared.request.code;
    // The seller (VaalQueen) accepts the request on the server.
    const accepted = await smokeCall(h.transport, `/requests/${prepared.request.id}/accept`, {
      method: 'POST',
      token: h.transport.tokens.sellerVaal,
      body: {}
    });
    assert.equal(accepted.json.ok, true);

    const reply = await h.bridge.handleLogEvent({
      type: 'whisper',
      from: 'VaalQueen',
      message: `Nyxih #${code} accepted — invite coming`,
      outgoing: false
    });
    assert.equal(reply.matched, true);
    assert.equal(h.buyerReplies.length, 1);
    assert.equal(h.buyerReplies[0].code, code);
    assert.equal(h.buyerReplies[0].reply, 'accepted');
    assert.equal(h.buyerReplies[0].request.status, 'accepted');
    assert.equal(h.game.state.sends.length, 0, 'reply detection never sends game input');

    // A reply for an unknown code is ignored without a fetch storm.
    const unknown = await h.bridge.handleLogEvent({
      type: 'whisper',
      from: 'VaalQueen',
      message: 'Nyxih #NX-ZZZZZZZZ declined',
      outgoing: false
    });
    assert.equal(unknown.matched, false);
    assert.equal(h.buyerReplies.length, 1);
  } finally {
    h.cleanup();
  }
});

test('only party join/leave changes the base allowance; full hides and Repost reuses the listing', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    // Accept + invite Astra so the buyer is accepted/invited. Neither action
    // changes spots; the team allowance remains the poster's original 2.
    const invited = await h.bridge.handleIncomingAction('invite');
    assert.equal(invited.ok, true);
    let own = h.bridge.getOwnListings().find((entry) => entry.id === SMOKE_IDS.ownListing);
    assert.equal(own.baseSpots, 2);
    assert.equal(own.partyJoined, 0);
    assert.equal(own.details.spots, 2);

    h.requests.length = 0;

    // Area joins, area leaves, disconnects and strangers are not party events.
    const areaJoin = await h.bridge.handleLogEvent({ type: 'area', action: 'join', player: 'Astra' });
    assert.equal(areaJoin.ignored, true);
    const areaLeave = await h.bridge.handleLogEvent({ type: 'area', action: 'leave', player: 'Astra' });
    assert.equal(areaLeave.ignored, true);
    const offline = await h.bridge.handleLogEvent({ type: 'party', action: 'offline', player: 'Astra' });
    assert.equal(offline.ignored, true);
    assert.equal(callsTo(h, 'POST', '/listings/party-event').length, 0);
    assert.equal(h.bridge.getOwnListings().find((entry) => entry.id === SMOKE_IDS.ownListing).details.spots, 2);

    // A party join from a character without an accepted/invited request is
    // sent for the server to verify and leaves the listing untouched.
    const stranger = await h.bridge.handleLogEvent({ type: 'party', action: 'join', player: 'Stranger' });
    assert.equal(stranger.ok, true);
    assert.equal(stranger.ignored, true);
    assert.equal(
      h.bridge.getOwnListings().find((entry) => entry.id === SMOKE_IDS.ownListing).details.spots,
      2
    );

    const joined = await h.bridge.handleLogEvent({ type: 'party', action: 'join', player: 'Astra' });
    assert.equal(joined.ok, true, JSON.stringify(joined));
    assert.equal(joined.changed, true);
    const partyCall = callsTo(h, 'POST', '/listings/party-event').find(
      (call) => call.body.character === 'Astra'
    );
    assert.deepEqual(partyCall.body, { character: 'Astra', action: 'join' });
    own = h.bridge.getOwnListings().find((entry) => entry.id === SMOKE_IDS.ownListing);
    assert.equal(own.details.spots, 1);
    assert.equal(own.partyJoined, 1);
    assert.ok(h.listingsEvents.some((entry) => entry.reason === 'party-join'));
    const sendsAfterInvite = h.game.state.sends.length;

    // Duplicate party lines are idempotent on the server.
    await h.bridge.handleLogEvent({ type: 'party', action: 'join', player: 'Astra' });
    own = h.bridge.getOwnListings().find((entry) => entry.id === SMOKE_IDS.ownListing);
    assert.equal(own.details.spots, 1);
    assert.equal(own.partyJoined, 1);
    assert.equal(h.game.state.sends.length, sendsAfterInvite, 'party sync sends no game input');

    // Editing the allowance replaces the base and recalculates against the
    // actual joined member. Base 1 with Astra joined means fully full.
    const lowered = await h.bridge.setListingSpots(SMOKE_IDS.ownListing, 1);
    assert.equal(lowered.ok, true, JSON.stringify(lowered));
    assert.equal(lowered.listing.baseSpots, 1);
    assert.equal(lowered.listing.partyJoined, 1);
    assert.equal(lowered.listing.details.spots, 0);
    assert.equal(lowered.listing.status, 'full');
    const patchCall = callsTo(h, 'PATCH', `/listings/${SMOKE_IDS.ownListing}`).at(-1);
    assert.equal(patchCall.body.details.spots, 1, 'Edit spots sends the new base allowance');

    // Area/offline events do not repair or change a full party even now.
    await h.bridge.handleLogEvent({ type: 'area', action: 'leave', player: 'Astra' });
    await h.bridge.handleLogEvent({ type: 'party', action: 'offline', player: 'Astra' });
    own = h.bridge.getOwnListings().find((entry) => entry.id === SMOKE_IDS.ownListing);
    assert.equal(own.details.spots, 0);
    assert.equal(own.status, 'full');

    const early = await h.bridge.repostListing(SMOKE_IDS.ownListing);
    assert.equal(early.ok, false);
    assert.equal(early.error.code, 'listing_full');
    const refusedPause = await h.bridge.pauseListing(SMOKE_IDS.ownListing, true);
    assert.equal(refusedPause.ok, false);
    assert.equal(refusedPause.error.code, 'listing_full');

    // A real party leave returns one spot from the base calculation, but the
    // carry stays hidden until the poster explicitly clicks Repost.
    await h.bridge.handleLogEvent({ type: 'party', action: 'leave', player: 'Astra' });
    own = h.bridge.getOwnListings().find((entry) => entry.id === SMOKE_IDS.ownListing);
    assert.equal(own.partyJoined, 0);
    assert.equal(own.details.spots, 1);
    assert.equal(own.status, 'full');
    assert.ok(h.listingsEvents.some((entry) => entry.reason === 'party-leave'));

    const reposted = await h.bridge.repostListing(SMOKE_IDS.ownListing);
    assert.equal(reposted.ok, true, JSON.stringify(reposted));
    assert.equal(reposted.listing.id, SMOKE_IDS.ownListing);
    assert.equal(reposted.listing.status, 'open');
    assert.equal(reposted.listing.baseSpots, 1);
    assert.equal(reposted.listing.details.spots, 1);
    assert.equal(callsTo(h, 'POST', `/listings/${SMOKE_IDS.ownListing}/repost`).length, 2);
    assert.ok(h.listingsEvents.some((entry) => entry.reason === 'repost'));
  } finally {
    h.cleanup();
  }
});

/* ======================= base URL fallback + API errors ======================= */

function fakeResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload)
  };
}

test('base URL: env > settings > default-with-fallback; fallback only on safe failures and remembered', async () => {
  assert.equal(DEFAULT_PRIMARY_BASE_URL, 'https://services.nyxih.com');
  assert.equal(DEFAULT_FALLBACK_BASE_URL, 'https://nyxih-services.kyro-sohlen.workers.dev');
  assert.equal(normalizeBaseUrl('https://services.nyxih.com/'), 'https://services.nyxih.com');
  assert.equal(normalizeBaseUrl('http://127.0.0.1:8787/'), 'http://127.0.0.1:8787');
  assert.equal(normalizeBaseUrl('ftp://nope'), '');
  assert.equal(normalizeBaseUrl('not a url'), '');

  const hosts = [];
  const primaryError = () => {
    const error = new TypeError('fetch failed');
    error.cause = { code: 'ENOTFOUND' };
    return Promise.reject(error);
  };
  const fetchImpl = (url, init = {}) => {
    const host = new URL(String(url)).host;
    hosts.push(`${init.method || 'GET'} ${host}`);
    if (host === 'fallback.test') return Promise.resolve(fakeResponse(200, { ok: true, upstream: host }));
    return primaryError();
  };
  const client = createApiClient({
    fetchImpl,
    env: {},
    getSettings: () => ({ services: { baseUrl: '' } }),
    primaryBaseUrl: 'https://primary.test',
    fallbackBaseUrl: 'https://fallback.test'
  });

  // DNS failure on the custom domain falls back to workers.dev for reads and writes.
  const read = await client.request('GET', '/board', { auth: false });
  assert.equal(read.data.upstream, 'fallback.test');
  assert.deepEqual(hosts, ['GET primary.test', 'GET fallback.test']);
  assert.equal(client.baseUrl(), 'https://fallback.test', 'working base is remembered for the session');

  // The remembered base is tried first next time.
  hosts.length = 0;
  await client.request('POST', '/presence', { auth: false, body: { inGame: false } });
  assert.deepEqual(hosts, ['POST fallback.test']);
  assert.equal(client.baseUrl(), 'https://fallback.test');

  // A write that fails before connecting (DNS) may still try the fallback host:
  // nothing was sent, so no duplicate write is possible.
  hosts.length = 0;
  const writeClient = createApiClient({
    fetchImpl,
    env: {},
    getSettings: () => ({}),
    primaryBaseUrl: 'https://primary.test',
    fallbackBaseUrl: 'https://fallback.test'
  });
  const written = await writeClient.request('POST', '/listings', { auth: false, body: { title: 'x' } });
  assert.equal(written.data.upstream, 'fallback.test');
  assert.deepEqual(hosts, ['POST primary.test', 'POST fallback.test']);

  // Explicit env base never falls back.
  hosts.length = 0;
  const envClient = createApiClient({
    fetchImpl,
    env: { NYXIH_SERVICES_BASE_URL: 'https://env.test' },
    getSettings: () => ({ services: { baseUrl: 'https://settings.test' } }),
    primaryBaseUrl: 'https://primary.test',
    fallbackBaseUrl: 'https://fallback.test'
  });
  assert.equal(envClient.baseUrl(), 'https://env.test');
  const envWrite = await envClient.request('POST', '/presence', { auth: false, body: {} }).catch((error) => error);
  assert.equal(envWrite.code, 'network');
  assert.deepEqual(hosts, ['POST env.test']);

  // Settings base is used when env is absent and also never falls back.
  hosts.length = 0;
  const settingsClient = createApiClient({
    fetchImpl,
    env: {},
    getSettings: () => ({ services: { baseUrl: 'https://settings.test/' } }),
    primaryBaseUrl: 'https://primary.test',
    fallbackBaseUrl: 'https://fallback.test'
  });
  assert.equal(settingsClient.baseUrl(), 'https://settings.test');
  const settingsRead = await settingsClient.request('GET', '/health', { auth: false }).catch((error) => error);
  assert.equal(settingsRead.code, 'network');
  assert.deepEqual(hosts, ['GET settings.test']);

  // A server answer (even 5xx) is never retried or sent to the fallback host.
  hosts.length = 0;
  const errorFetch = (url, init = {}) => {
    hosts.push(`${init.method || 'GET'} ${new URL(String(url)).host}`);
    return Promise.resolve(fakeResponse(500, { ok: false, error: { code: 'internal_error', message: 'kaboom' } }));
  };
  const serverErrorClient = createApiClient({
    fetchImpl: errorFetch,
    env: {},
    getSettings: () => ({}),
    primaryBaseUrl: 'https://primary.test',
    fallbackBaseUrl: 'https://fallback.test'
  });
  const serverError = await serverErrorClient.request('POST', '/listings', { auth: false, body: {} }).catch((error) => error);
  assert.equal(serverError.code, 'internal_error');
  assert.equal(serverError.message, 'kaboom');
  assert.deepEqual(hosts, ['POST primary.test'], 'no retry / no fallback after a server response');

  // A timeout on a write must not fall back (the write may have been applied).
  hosts.length = 0;
  let hangSignal = null;
  const hangFetch = (url, init = {}) => {
    const host = new URL(String(url)).host;
    hosts.push(`${init.method || 'GET'} ${host}`);
    if (host === 'primary.test') {
      hangSignal = init.signal;
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    }
    return Promise.resolve(fakeResponse(200, { ok: true, upstream: host }));
  };
  const timeoutWriteClient = createApiClient({
    fetchImpl: hangFetch,
    env: {},
    getSettings: () => ({}),
    primaryBaseUrl: 'https://primary.test',
    fallbackBaseUrl: 'https://fallback.test',
    timeoutMs: 250
  });
  const timedOutWrite = await timeoutWriteClient
    .request('POST', '/listings', { auth: false, body: {}, timeoutMs: 250 })
    .catch((error) => error);
  assert.equal(timedOutWrite.code, 'timeout');
  assert.equal(timedOutWrite.transport, true);
  assert.deepEqual(hosts, ['POST primary.test'], 'timed-out write is not retried on another host');
  assert.equal(hangSignal.aborted, true, 'timed-out request is aborted');

  // A timeout on a read may fall back (reads are idempotent).
  hosts.length = 0;
  const timeoutReadClient = createApiClient({
    fetchImpl: hangFetch,
    env: {},
    getSettings: () => ({}),
    primaryBaseUrl: 'https://primary.test',
    fallbackBaseUrl: 'https://fallback.test',
    timeoutMs: 250
  });
  const timedOutRead = await timeoutReadClient
    .request('GET', '/board', { auth: false, timeoutMs: 250 })
    .catch((error) => error);
  assert.equal(timedOutRead.data.upstream, 'fallback.test');
  assert.deepEqual(hosts, ['GET primary.test', 'GET fallback.test']);
});

test('API error normalisation covers backend errors, HTTP failures, bad JSON, network and redaction', async () => {
  const token = `nxs_${'11'.repeat(32)}`;

  // Backend error payload keeps code/message/field and adds a top-level message.
  const backend = errorPayload(
    { code: 'invalid_request', message: 'title is required', field: 'title', status: 400 },
    { token }
  );
  assert.deepEqual(backend, {
    ok: false,
    error: { code: 'invalid_request', message: 'title is required', field: 'title' },
    message: 'title is required'
  });

  // Token-like strings are redacted from free text.
  assert.equal(redactSecrets(`bad ${token} and nxs_${'ab'.repeat(32)}`, token), 'bad [redacted] and [redacted]');
  const leaked = errorPayload({ code: 'invalid_request', message: `token ${token} bad` }, { token });
  assert.equal(leaked.error.message.includes(token), false);

  const clientWith = (fetchImpl) =>
    createApiClient({
      fetchImpl,
      env: {},
      getSettings: () => ({}),
      primaryBaseUrl: 'https://primary.test',
      fallbackBaseUrl: 'https://fallback.test',
      timeoutMs: 250
    });

  // 400 -> backend code/message/field; no fallback and no retry.
  let calls = 0;
  const badRequest = await clientWith(() => {
    calls += 1;
    return Promise.resolve(
      fakeResponse(400, { ok: false, error: { code: 'invalid_request', message: 'bad field', field: 'title' } })
    );
  })
    .request('POST', '/listings', { auth: false, body: {} })
    .catch((error) => error);
  assert.equal(calls, 1);
  assert.equal(badRequest.code, 'invalid_request');
  assert.equal(badRequest.field, 'title');
  assert.equal(badRequest.status, 400);
  assert.equal(badRequest.transport, false);

  // 401 with an empty/non-JSON body -> normalised code.
  const unauthorized = await clientWith(() => Promise.resolve(fakeResponse(401, { ok: false })))
    .request('GET', '/me', { auth: false })
    .catch((error) => error);
  assert.equal(unauthorized.code, 'unauthorized');

  // 500 with HTML -> http_500 with a safe generic message.
  const serverError = await clientWith(() =>
    Promise.resolve({ ok: false, status: 500, text: async () => '<html>oops</html>' })
  )
    .request('GET', '/board', { auth: false })
    .catch((error) => error);
  assert.equal(serverError.code, 'http_500');
  assert.match(serverError.message, /Services returned an error/);
  assert.equal(serverError.message.includes('<html>'), false);

  // 200 with invalid JSON -> bad_response.
  const badJson = await clientWith(() =>
    Promise.resolve({ ok: true, status: 200, text: async () => 'not json' })
  )
    .request('GET', '/board', { auth: false })
    .catch((error) => error);
  assert.equal(badJson.code, 'bad_response');

  // Both hosts unreachable -> network with no token leakage.
  const network = await clientWith(() => {
    const error = new TypeError('fetch failed');
    error.cause = { code: 'ENOTFOUND' };
    return Promise.reject(error);
  })
    .request('GET', '/board', { auth: false })
    .catch((error) => error);
  assert.equal(network.code, 'network');
  assert.equal(network.transport, true);

  // Auth-required request without a token is rejected locally.
  const notLinked = await clientWith(() => Promise.resolve(fakeResponse(200, { ok: true })))
    .request('POST', '/presence', { auth: true, body: {} })
    .catch((error) => error);
  assert.equal(notLinked.code, 'not_linked');
});

/* ======================= realistic local HTTP round-trip ======================= */

test('real HTTP round-trip: local server link -> encrypted token -> presence -> unlink offline', async () => {
  const token = `nxs_${'ab'.repeat(32)}`;
  const seen = [];
  let port = 0;
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      let body = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }
      const url = new URL(req.url, 'http://127.0.0.1');
      seen.push({ method: req.method, path: url.pathname, body, auth: req.headers.authorization || '' });
      const send = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(payload));
      };
      if (req.method === 'POST' && url.pathname === '/auth/link') {
        return send(201, {
          ok: true,
          token,
          user: {
            id: 'usr_local',
            displayName: body.displayName,
            poeCharacter: body.poeCharacter || null,
            poeAccount: body.poeAccount || null,
            contactDiscord: null,
            contactIgn: null,
            region: 'EU',
            showLevel: true,
            banned: false
          }
        });
      }
      if (req.method === 'GET' && url.pathname === '/health') {
        return send(200, { ok: true, service: 'nyxih-services', version: '0.1.1' });
      }
      if (req.method === 'GET' && url.pathname === '/me') {
        if (req.headers.authorization !== `Bearer ${token}`) {
          return send(401, { ok: false, error: { code: 'unauthorized', message: 'bad token' } });
        }
        return send(200, { ok: true, user: { id: 'usr_local', displayName: 'NyxihTester' }, presence: null });
      }
      if (req.method === 'POST' && url.pathname === '/presence') {
        if (req.headers.authorization !== `Bearer ${token}`) {
          return send(401, { ok: false, error: { code: 'unauthorized', message: 'bad token' } });
        }
        return send(200, { ok: true, now: Math.floor(Date.now() / 1000), ttlSeconds: 180, online: body.inGame, accepting: body.accepting });
      }
      if (req.method === 'GET' && (url.pathname === '/requests/incoming' || url.pathname === '/me/listings')) {
        return send(200, url.pathname === '/requests/incoming' ? { ok: true, requests: [] } : { ok: true, listings: [] });
      }
      return send(404, { ok: false, error: { code: 'not_found', message: 'Not found.' } });
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-services-http-'));
  const tokenStore = createTokenStore({ safeStorage: createSafeStorage(), userDataDir: dir, env: {} });
  const statuses = [];
  const bridge = createLiveBridge({
    settings: createSettings(),
    tokenStore,
    env: { NYXIH_SERVICES_BASE_URL: base },
    getProfile: () => SMOKE_PROFILE,
    getGameState: () => ({ running: true, focused: true }),
    getLogStatus: () => ({ watching: true, path: 'C:/Client.txt', error: null, afk: false }),
    game: createSmokeGameAdapter(),
    focusDelayMs: 0,
    heartbeatMs: 60_000,
    incomingPollMs: 60_000,
    onStatus: (status) => statuses.push(status)
  });
  try {
    bridge.start();
    await sleep(60);
    assert.equal(seen.length, 0, 'unlinked startup with explicit local base makes no requests');
    const linked = await bridge.link({
      displayName: 'NyxihTester',
      poeCharacter: 'NyxihTester',
      region: 'EU',
      showLevel: true,
      level: 87
    });
    assert.equal(linked.ok, true, JSON.stringify(linked));
    assert.equal(linked.status.baseUrl, base);
    assert.equal(linked.status.online, true);
    assert.equal(linked.status.linked, true);
    assert.equal(linked.status.presence.fresh, true);
    assert.equal('region' in linked.status.user, false, 'legacy region from the HTTP response is stripped');
    const linkCall = seen.find((entry) => entry.path === '/auth/link');
    assert.equal(linkCall.method, 'POST');
    assert.equal(linkCall.auth, '');
    assert.equal('region' in linkCall.body, false, 'the client never sends region');
    assert.equal(tokenStore.getToken(), token);
    const file = path.join(dir, 'services-token.bin');
    assert.equal(fs.readFileSync(file).toString('utf8').includes(token), false);
    assert.ok(seen.some((entry) => entry.path === '/presence' && entry.auth === `Bearer ${token}`));
    for (const entry of seen) {
      assert.equal(JSON.stringify(entry.body || {}).includes(token), false);
    }
    assert.equal(JSON.stringify(statuses).includes(token), false);
    assert.equal(JSON.stringify(linked.status).includes(token), false);
    assert.equal(statuses.length > 0, true);

    // Local unlink: one final presence with inGame:false, then token removed.
    seen.length = 0;
    const unlinked = await bridge.unlink({ deleteRemote: false });
    assert.equal(unlinked.ok, true);
    assert.equal(unlinked.status.linked, false);
    const presence = seen.filter((entry) => entry.path === '/presence');
    assert.equal(presence.length, 1);
    assert.equal(presence[0].body.inGame, false);
    assert.equal(fs.existsSync(file), false);
  } finally {
    bridge.stop();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ======================= IPC / preload / main wiring ======================= */

test('IPC, preload and main wiring expose the full live Services contract', () => {
  const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
  const ipc = read('src/main/ipc.js');
  const preload = read('src/preload/preload.js');
  const main = read('src/main/main.js');

  const channels = [
    'status',
    'link',
    'update-profile',
    'unlink',
    'set-presence',
    'refresh-profile',
    'board',
    'my-listings',
    'create-listing',
    'update-listing',
    'delete-listing',
    'bump-listing',
    'pause-listing',
    'set-listing-spots',
    'requests',
    'prepare-request',
    'send-request',
    'request-action',
    'reviews',
    'report'
  ];
  for (const channel of channels) {
    assert.match(ipc, new RegExp(`nyxih:services:${channel}`), `ipc handler for ${channel}`);
  }
  const preloadMethods = [
    'servicesStatus',
    'servicesLink',
    'servicesUpdateProfile',
    'servicesUnlink',
    'servicesSetPresence',
    'servicesRefreshProfile',
    'servicesBoard',
    'servicesMyListings',
    'servicesCreateListing',
    'servicesUpdateListing',
    'servicesDeleteListing',
    'servicesBumpListing',
    'servicesRepostListing',
    'servicesPauseListing',
    'servicesSetListingSpots',
    'servicesRequests',
    'servicesPrepareRequest',
    'servicesSendRequest',
    'servicesRequestAction',
    'servicesReviews',
    'servicesReport',
    'onServicesStatus',
    'onServicesRequestsChanged',
    'onServicesListingsChanged'
  ];
  for (const method of preloadMethods) {
    assert.match(preload, new RegExp(`${method}:`), `preload exposes ${method}`);
  }
  // Existing channels and events stay available.
  for (const legacy of [
    'servicesMeta',
    'servicesCopy',
    'servicesIncomingState',
    'servicesIncomingSync',
    'onServicesOpen',
    'onServicesLog',
    'onServicesIncomingState',
    'onServicesIncomingAction',
    'openIncomingRequest',
    'incomingRequestAction',
    'incomingRequestState',
    'onIncomingRequest',
    'nyxih:services:status'
  ]) {
    assert.ok(preload.includes(legacy), `preload keeps ${legacy}`);
  }
  assert.match(preload, /onServicesStatus: listen\('nyxih:services:status'\)/);
  assert.match(ipc, /nyxih:incoming-request:open/);
  assert.match(ipc, /nyxih:incoming-request:action/);
  assert.match(ipc, /nyxih:incoming-request:state/);
  assert.match(ipc, /nyxih:services:incoming-state/);
  assert.match(ipc, /nyxih:services:incoming-sync/);

  // Main wires the live bridge and never fabricates demo request state.
  assert.match(main, /createServicesRuntime\(/);
  assert.match(main, /installServicesRuntime/);
  assert.match(main, /createLiveBridge/);
  assert.match(main, /onShowIncomingPopup/);
  assert.match(main, /applyLiveIncomingState/);
  assert.match(main, /handleIncomingRequestAction/);
  assert.doesNotMatch(main, /demoIncomingRequestState/);
  assert.match(main, /servicesBridge\?\.handleLogEvent/);
  assert.match(main, /servicesBridge\?\.handleGameStateChange/);
  assert.match(main, /servicesBridge\?\.handleProfileChange/);
  assert.match(main, /servicesBridge\?\.shutdown/);
  assert.match(main, /nyxih:services:status/);
  assert.match(main, /getLeagues/);
  assert.match(main, /leagues/);
  assert.match(main, /servicesUnavailableStatus/);
  assert.match(main, /SMOKE/);
  assert.match(main, /createSmokeTransport/);

  // IPC handlers for the old demo-shaped action now return live results.
  assert.match(ipc, /callServices\(ctx\.incomingRequestAction/);
  assert.match(ipc, /callServices\(ctx\.openIncomingRequest/);
});

/* ======================= smoke transport contract ======================= */

test('smoke transport offline switch: board fails offline, recovers online, reset clears it', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    assert.equal((await h.bridge.getStatus()).online, true);
    assert.equal(h.transport.offline, false);
    assert.equal(h.transport.isOffline(), false);

    h.transport.setOffline(true);
    assert.equal(h.transport.offline, true);
    assert.equal(h.transport.state.offline, true);
    const failed = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(failed.ok, false);
    assert.equal(failed.error.code, 'network');
    assert.match(failed.error.message, /Could not reach Services/);
    assert.equal(failed.error.transport, undefined);
    let status = await h.bridge.getStatus();
    assert.equal(status.online, false);
    assert.equal(status.backend.ok, false);
    assert.ok(status.backend.error, 'backend error is surfaced while offline');
    assert.ok(h.statuses.some((entry) => entry.online === false), 'offline toggle emitted a status event');

    // Board retry after the network returns recovers and clears the offline state.
    h.transport.setOffline(false);
    const recovered = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(recovered.ok, true);
    assert.ok(recovered.listings.length >= 1);
    status = await h.bridge.getStatus();
    assert.equal(status.online, true);
    assert.equal(status.backend.ok, true);
    assert.equal(status.backend.error, null);
    assert.equal(status.lastError, null);
    assert.ok(h.statuses.some((entry) => entry.online === true));

    // reset() restores the pristine seed and the offline flag.
    h.transport.setOffline(true);
    h.transport.reset();
    assert.equal(h.transport.offline, false);
    assert.equal(h.transport.snapshot().requests.find((entry) => entry.id === SMOKE_IDS.incomingRequest).status, 'pending');
  } finally {
    h.cleanup();
  }
});

test('smoke seed: own listing bumps, pause/resume updates snapshots, create honors the 5-active cap', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    const own = () => h.transport.snapshot().listings.find((entry) => entry.id === SMOKE_IDS.ownListing);
    const before = own();
    const bumped = await h.bridge.bumpListing(SMOKE_IDS.ownListing);
    assert.equal(bumped.ok, true, JSON.stringify(bumped));
    const afterBump = own();
    assert.ok(afterBump.bumpedAt >= before.bumpedAt);
    assert.ok(afterBump.expiresAt >= before.expiresAt, 'bump refreshes expiry');
    assert.equal(afterBump.expiresAt, afterBump.bumpedAt + 60 * 60, 'refreshing a carry sets a fresh one-hour expiry');
    assert.equal(bumped.listing.status, 'open');
    assert.equal(bumped.listing.bumpedAt, afterBump.bumpedAt);

    const paused = await h.bridge.pauseListing(SMOKE_IDS.ownListing, true);
    assert.equal(paused.ok, true);
    assert.equal(own().status, 'paused');
    const hidden = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(hidden.listings.some((entry) => entry.id === SMOKE_IDS.ownListing), false, 'paused listings leave the board');
    const resumed = await h.bridge.pauseListing(SMOKE_IDS.ownListing, false);
    assert.equal(resumed.ok, true);
    assert.equal(own().status, 'open');

    const payload = {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'bulk',
      subtype: 'bulk',
      title: 'Bulk chaos trade',
      description: 'Selling chaos in bulk for divines.',
      priceAmount: 1,
      priceCurrency: 'divine',
      region: 'EU',
      details: { bulkType: 'currency', quantity: 100, unit: 'chaos' }
    };
    for (let index = 0; index < 4; index += 1) {
      const created = await h.bridge.createListing(payload);
      assert.equal(created.ok, true, JSON.stringify(created));
      assert.equal('region' in created.listing, false);
      assert.equal(h.transport.snapshot().listings.filter((entry) => entry.userId === SMOKE_IDS.user && entry.status === 'open').length, index + 2);
    }
    const createCalls = h.requests.filter((entry) => entry.method === 'POST' && entry.path === '/listings');
    assert.equal(createCalls.length, 4);
    assert.ok(createCalls.every((entry) => !('region' in (entry.body || {}))), 'listing create payloads never carry region');
    const overLimit = await h.bridge.createListing(payload);
    assert.equal(overLimit.ok, false);
    assert.equal(overLimit.error.code, 'listing_limit');
    assert.match(overLimit.error.message, /at most 5 active listings/);
  } finally {
    h.cleanup();
  }
});

test('link tolerates a failing or slow poeAccount lookup', async () => {
  const failing = createHarness({
    seedToken: false,
    getPoeAccount: async () => {
      throw new Error('not logged in');
    }
  });
  try {
    const linked = await failing.bridge.link({
      displayName: 'NyxihTester',
      poeCharacter: 'NyxihTester',
      level: 87
    });
    assert.equal(linked.ok, true, JSON.stringify(linked));
    const linkCall = failing.requests.find((entry) => entry.path === '/auth/link');
    assert.equal(linkCall.body.poeAccount, undefined);
  } finally {
    failing.cleanup();
  }

  const slow = createHarness({
    seedToken: false,
    poeAccountTimeoutMs: 40,
    getPoeAccount: () => new Promise(() => {})
  });
  try {
    const start = Date.now();
    const linked = await slow.bridge.link({
      displayName: 'NyxihTester',
      poeCharacter: 'NyxihTester',
      level: 87
    });
    assert.equal(linked.ok, true, JSON.stringify(linked));
    assert.ok(Date.now() - start < 1200, 'link is not blocked by a slow local login profile');
    const linkCall = slow.requests.find((entry) => entry.path === '/auth/link');
    assert.equal(linkCall.body.poeAccount, undefined);
  } finally {
    slow.cleanup();
  }
});

test('settings store: Services defaults and sanitize keep only safe baseUrl/profile fields', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-settings-'));
  const Module = require('node:module');
  const originalLoad = Module._load;
  let settings = null;
  try {
    fs.writeFileSync(
      path.join(dir, 'settings.json'),
      JSON.stringify({
        gameProfile: 'poe2',
        clientLogPath: 'C:/none/Client.txt',
        // Legacy stored Services profile: the region setting was removed.
        services: { profile: { region: 'EU', displayName: '' } }
      }),
      'utf8'
    );
    Module._load = function load(request, parent, isMain) {
      if (request === 'electron') return { app: { getPath: () => dir } };
      return originalLoad.call(this, request, parent, isMain);
    };
    settings = require('../src/main/settings.js');
  } finally {
    Module._load = originalLoad;
  }
  try {
    assert.deepEqual(settings.DEFAULTS.services.profile, {
      displayName: '',
      poeCharacter: '',
      contactDiscord: '',
      contactIgn: '',
      showLevel: true,
      level: null
    });
    assert.equal(settings.DEFAULTS.services.baseUrl, '');
    const state = settings.get();
    assert.equal(state.services.baseUrl, '');
    assert.equal('region' in state.services.profile, false, 'legacy region is dropped on load');

    const cleaned = settings.sanitize({
      services: {
        baseUrl: ' https://local.test:8787/ ',
        profile: {
          displayName: ' Nyx ',
          poeCharacter: ' Char ',
          contactDiscord: ' discord#1 ',
          contactIgn: ' IGN ',
          region: 'NA',
          showLevel: false,
          level: 90,
          token: 'must-not-be-stored',
          evil: true
        },
        token: 'must-not-be-stored'
      }
    });
    assert.equal(cleaned.services.baseUrl, 'https://local.test:8787');
    assert.deepEqual(cleaned.services.profile, {
      displayName: 'Nyx',
      poeCharacter: 'Char',
      contactDiscord: 'discord#1',
      contactIgn: 'IGN',
      showLevel: false,
      level: 90
    });
    assert.equal(cleaned.services.token, undefined);
    assert.equal(cleaned.services.profile.token, undefined);

    // Invalid base URLs are ignored; empty clears the override; bad values are dropped.
    const invalid = settings.sanitize({
      services: {
        baseUrl: 'javascript:alert(1)',
        profile: { region: 'XX', level: 900, showLevel: 'yes' }
      }
    });
    assert.deepEqual(invalid, {});
    assert.deepEqual(settings.sanitize({ services: { profile: { region: 'NA' } } }), {});
    assert.deepEqual(settings.sanitize({ services: { baseUrl: '' } }), { services: { baseUrl: '' } });
    const local = settings.sanitize({ services: { baseUrl: 'http://127.0.0.1:8787' } });
    assert.equal(local.services.baseUrl, 'http://127.0.0.1:8787');

    // Partial profile patches merge field-by-field and never persist tokens.
    settings.update({
      services: {
        baseUrl: 'http://127.0.0.1:8787',
        profile: { displayName: 'NyxihTester', poeCharacter: 'NyxihTester', level: 87, region: 'NA' }
      }
    });
    settings.update({ services: { profile: { level: 95 } } });
    settings.update({ services: { profile: { region: 'EU' } } });
    const merged = settings.get();
    assert.equal(merged.services.baseUrl, 'http://127.0.0.1:8787');
    assert.equal(merged.services.profile.displayName, 'NyxihTester');
    assert.equal(merged.services.profile.poeCharacter, 'NyxihTester');
    assert.equal(merged.services.profile.level, 95);
    assert.equal(merged.services.profile.showLevel, true);
    assert.equal('region' in merged.services.profile, false, 'region is never parsed or persisted');
    const onDisk = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
    assert.equal(onDisk.services.profile.level, 95);
    assert.equal('region' in onDisk.services.profile, false, 'saved settings contain no legacy region');
    assert.equal(JSON.stringify(onDisk).includes('token'), false);
  } finally {
    try {
      delete require.cache[require.resolve('../src/main/settings.js')];
    } catch {
      /* not cached */
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
