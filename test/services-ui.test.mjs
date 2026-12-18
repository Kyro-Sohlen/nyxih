import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const require = createRequire(import.meta.url);
globalThis.NyxihThemes = require('../src/shared/themes.js');
const { render: renderServicesMenu, bind: bindServicesMenu } = await import('../src/renderer/js/views/services.js');
const { render: renderSettings } = await import('../src/renderer/js/views/settings.js');
const bulkBeasts = require('../src/main/services/bulk-beasts.js');

const tick = () => new Promise((resolve) => setImmediate(resolve));
const plain = (value) => JSON.parse(JSON.stringify(value));

const COMMUNITY_DISCORD_URL = 'https://discord.gg/CnsBF6vJnN';
const COMMUNITY_KOFI_URL = 'https://ko-fi.com/nyxih';
const COMMUNITY_REPO_URL = 'https://github.com/Kyro-Sohlen/nyxih';

const BULK_CURRENCIES = [
  { id: 'chaos', name: 'Chaos Orb', icon: 'nyxih-icon://chaos' },
  { id: 'exalted', name: 'Exalted Orb', icon: 'nyxih-icon://exalted' }
];

/* ---------- fixtures ---------- */

const nowSec = () => Math.floor(Date.now() / 1000);

function linkedStatus(overrides = {}) {
  return {
    ok: true,
    linked: true,
    online: true,
    backend: { ok: true, baseUrl: 'https://services.nyxih.com', version: '1.0.0', error: null },
    user: {
      id: 'usr_me',
      displayName: 'MeChar',
      poeCharacter: 'MeChar',
      poeAccount: 'MeAcc',
      contactDiscord: 'me#1234',
      contactIgn: 'MeChar',
      region: 'EU',
      showLevel: true,
      banned: false
    },
    presence: {
      mode: 'available',
      inGame: true,
      afk: false,
      accepting: true,
      character: 'MeChar',
      className: 'Stormweaver',
      level: 92,
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      fresh: true
    },
    profile: { game: 'poe2', league: 'Conquerors of Wraeclast', character: 'MeChar', className: 'Stormweaver', level: 92 },
    log: { watching: true, path: 'C:/games/Client.txt', error: null, afk: false },
    lastError: null,
    ...overrides
  };
}

function unlinkedStatus(overrides = {}) {
  return {
    ok: true,
    linked: false,
    online: true,
    backend: { ok: true, baseUrl: 'https://services.nyxih.com', version: '1.0.0', error: null },
    user: null,
    presence: null,
    profile: { game: 'poe2', league: 'Conquerors of Wraeclast', character: null, className: null, level: null },
    log: { watching: false, path: null, error: null, afk: false },
    lastError: null,
    ...overrides
  };
}

function autoProfile(overrides = {}) {
  return {
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    character: 'MeChar',
    className: 'Stormweaver',
    level: 92,
    ...overrides
  };
}

function autoLog(overrides = {}) {
  return { watching: true, path: 'C:/games/Client.txt', error: null, afk: false, ...overrides };
}

function listingRaw(overrides = {}) {
  const base = {
    id: 'lst_other',
    userId: 'usr_other',
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    category: 'carries',
    subtype: 'boss',
    title: 'Arbiter carry — loot yours',
    description: 'I tank and damage; you take the loot.',
    price: { amount: 2, currency: 'divine' },
    priceLabel: '2 divine',
    region: 'EU',
    details: { target: 'The Arbiter', lootRule: 'your_loot', spots: 2 },
    status: 'open',
    createdAt: nowSec() - 600,
    updatedAt: nowSec() - 300,
    bumpedAt: nowSec() - 120,
    expiresAt: nowSec() + 3600,
    seller: {
      id: 'usr_other',
      displayName: 'VaalBossRuns',
      region: 'EU',
      contact: {},
      online: true,
      afk: false,
      available: true,
      accepting: true,
      inGame: true,
      character: 'VaalQueen',
      characterClass: 'Stormweaver',
      level: 94,
      league: 'Conquerors of Wraeclast',
      lastSeenAt: nowSec() - 120,
      afkSince: null
    },
    reviews: { positive: 12, negative: 1, total: 13, positivePct: 92, completedRequests: 15 }
  };
  return {
    ...base,
    ...overrides,
    seller: { ...base.seller, ...(overrides.seller || {}) },
    reviews: { ...base.reviews, ...(overrides.reviews || {}) }
  };
}

function myListingRaw(overrides = {}) {
  const base = listingRaw({
    id: 'lst_own',
    userId: 'usr_me',
    title: 'T16 Waystone carry — 5 runs',
    description: 'Group play only; you keep the drops.',
    details: { target: 'T16 Waystones (5 runs)', lootRule: 'not_applicable', spots: 2 },
    seller: { id: 'usr_me', displayName: 'MeChar', character: 'MeChar', characterClass: 'Stormweaver', level: 92 }
  });
  return { ...base, ...overrides, seller: { ...base.seller, ...(overrides.seller || {}) } };
}

function sellerRequestRaw(overrides = {}) {
  const base = {
    id: 'req_s1',
    code: 'NX-AAAA2222',
    status: 'pending',
    summary: 'Boss carry — The Arbiter — 2 Divine',
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    listingId: 'lst_own',
    buyerCharacter: 'Astra',
    sellerCharacter: 'MeChar',
    sellerDone: false,
    createdAt: nowSec() - 120,
    seenAt: null,
    acceptedAt: null,
    invitedAt: null,
    sellerDoneAt: null,
    completedAt: null,
    closedAt: null,
    expiresAt: nowSec() + 300,
    role: 'seller',
    buyer: { id: 'usr_buyer', displayName: 'AstraVale', character: 'Astra', characterClass: 'Deadeye', level: 88, contact: {} },
    seller: { id: 'usr_me', displayName: 'MeChar', character: 'MeChar', characterClass: 'Stormweaver', level: 92, contact: {} },
    review: null,
    actions: {
      canAccept: true,
      canDecline: true,
      canInvite: false,
      canMarkDone: false,
      canComplete: false,
      canCancel: false,
      canReview: false,
      canEditReview: false
    }
  };
  return { ...base, ...overrides, actions: { ...base.actions, ...(overrides.actions || {}) } };
}

function buyerRequestRaw(overrides = {}) {
  const base = {
    id: 'req_b1',
    code: 'NX-BBBB3333',
    status: 'accepted',
    summary: 'Crafting service — +2 amulet — 3 Divine',
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    listingId: 'lst_gone',
    buyerCharacter: 'MeChar',
    sellerCharacter: 'Mira',
    sellerDone: false,
    createdAt: nowSec() - 300,
    expiresAt: nowSec() + 3600,
    role: 'buyer',
    buyer: { id: 'usr_me', displayName: 'MeChar', character: 'MeChar', characterClass: 'Stormweaver', level: 92, contact: {} },
    seller: { id: 'usr_crafty', displayName: 'CraftyMira', character: 'Mira', characterClass: 'Sorceress', level: 95, contact: {} },
    review: null,
    actions: {
      canAccept: false,
      canDecline: false,
      canInvite: false,
      canMarkDone: false,
      canComplete: true,
      canCancel: true,
      canReview: false,
      canEditReview: false
    }
  };
  return { ...base, ...overrides, actions: { ...base.actions, ...(overrides.actions || {}) } };
}

function metaFixture() {
  return {
    bosses: { poe2: [{ group: 'Pinnacle', options: ['The Arbiter', 'Xesht'] }], poe1: [{ group: 'Pinnacle', options: ['Uber Shaper'] }] },
    trials: { poe2: [{ group: 'Trial of the Sekhemas', options: ['Sekhemas — 4 floors'] }], poe1: [] },
    currencies: { poe2: BULK_CURRENCIES, poe1: BULK_CURRENCIES },
    bulkItems: { poe2: BULK_CURRENCIES, poe1: BULK_CURRENCIES },
    leagues: {
      poe2: [{ id: 'Conquerors of Wraeclast', text: 'Conquerors of Wraeclast' }, { id: 'Standard', text: 'Standard' }],
      poe1: [{ id: 'Standard', text: 'Standard' }, { id: 'Covens', text: 'Covens' }]
    },
    log: { watching: true, path: 'C:/games/Client.txt', error: null, afk: false },
    baseUrl: 'https://services.nyxih.com'
  };
}

/* ---------- harnesses ---------- */

/**
 * Load the plain renderer script in a VM with inert DOM stubs and fake timers,
 * so live IPC mapping, rendering and actions can be exercised without Electron.
 * `readyState: 'loading'` keeps init() from running.
 */
function loadServicesWindow(nyxih = {}) {
  const source = read('src/renderer/js/services-window.js');
  const root = {
    innerHTML: '',
    scrollTop: 0,
    addEventListener() {},
    querySelector() { return null; },
    contains() { return false; }
  };
  const storageMap = new Map();
  const storage = {
    getItem: (key) => (storageMap.has(key) ? storageMap.get(key) : null),
    setItem: (key, value) => storageMap.set(key, String(value)),
    removeItem: (key) => storageMap.delete(key)
  };
  const timers = new Map();
  let timerId = 0;
  const fakeSetTimeout = (fn, ms) => {
    timerId += 1;
    timers.set(timerId, { fn, ms });
    return timerId;
  };
  const fakeClearTimeout = (id) => {
    timers.delete(id);
  };
  const windowRef = { nyxih, localStorage: storage };
  const documentStub = {
    readyState: 'loading',
    visibilityState: 'visible',
    activeElement: null,
    addEventListener() {},
    getElementById(id) { return id === 'services-root' ? root : null; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  const sandbox = {
    console,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    window: windowRef,
    document: documentStub
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `${source}\n;globalThis.__servicesWindow = {
      state, BULK_TYPES, defaultPostDraft, CATEGORY_TREE, REPORT_REASONS,
      mapListing, mapRequest, normalizeIncomingLive, sellerRequests, buyerRequests,
      incomingForListing, activeIncomingCount, requestById, requestWhisperFor,
      replyTextFor, declineTextFor, reviewStateFor, isListingAvailable, isListingRequestable,
      listingById, ownEffectivePresence, relativeTime, timeLeft,
      postDraftListing, postPayload, validatePostDraft,
      identityAutoValues, identityAutoIssue, syncIdentityAutoFields, validateIdentityFields,
      identityPayload, refreshIdentityFromClient, reloadStatusForIdentity,
      renderBoard, renderPost, renderRequests, renderMyListings, renderListingCard,
      renderIncomingCard, renderOutgoingCard, renderReviewBlock, renderRequestModal,
      renderIdentityModal, renderReviewsModal, renderReportModal, renderSpotsModal,
      renderModal, renderHelpModal, renderBanners, renderApp, renderBulkItemPicker, renderSidebar,
      bulkItemIsBeast, bulkTypeOptions, beastBulkCount, bulkDisplayItems,
      bulkPickerMatches, bulkCountLabel, bulkGridMarkup,
      applyStatusPayload, loadStatus, loadMeta, loadBoard, loadRequests, loadMyListings,
      handleStatusEvent, handleLogEvent, applyIncomingStateFromMain, applyIncomingActionFromMain,
      openIncomingModal, openIdentityModal, submitIdentity, executeUnlink, executeDelete,
      loadGggCharacters, loginGgg, selectPostCharacter, syncIdentityRosterSelection,
      rosterCharacters, rosterLabel, chooseClientLogFile, postCharacterMarkup,
      openRequestModal, sendPreparedRequest, closeModal, setPresence, publishListing,
      bumpListing, togglePauseListing, openSpotsModal, saveSpots, deleteListing,
      openReviews, fetchReviews, openReport, submitReport, requestAction, reviewDraftFor,
      submitReview, skipReview, handleClick, handleChange, handleInput, applyPayload,
      loadSkippedReviews, updatePostPreview
    };`,
    sandbox,
    { filename: 'services-window.js' }
  );
  const svc = sandbox.__servicesWindow;
  svc.windowRef = windowRef;
  svc.root = root;
  svc.storage = storage;
  svc.flushTimers = () => {
    const entries = [...timers.entries()];
    timers.clear();
    for (const [, entry] of entries) entry.fn();
  };
  svc.pendingTimerCount = () => timers.size;
  return svc;
}

function fakePanel() {
  const note = { textContent: '', hidden: true, className: 'services-menu-live-note' };
  const makeButton = (dataset) => ({
    dataset,
    handlers: {},
    addEventListener(type, fn) { this.handlers[type] = fn; }
  });
  const tabButtons = [
    makeButton({ openTab: 'board' }),
    makeButton({ openTab: 'post' }),
    makeButton({ openTab: 'requests' }),
    makeButton({ openTab: 'board', openCategory: 'carries', openSubtype: 'boss' })
  ];
  const incomingButtons = [makeButton({ openIncomingLive: '1' })];
  const panel = {
    querySelector(selector) { return selector === '#services-menu-live-note' ? note : null; },
    querySelectorAll(selector) {
      if (selector === '[data-open-tab]') return tabButtons;
      if (selector === '[data-open-incoming-live]') return incomingButtons;
      return [];
    }
  };
  return { panel, note, tabButtons, incomingButtons };
}

/* ---------- Companion Services menu ---------- */

test('Services menu opens the live Services screens and never fabricates an incoming request', async () => {
  const html = renderServicesMenu();
  assert.match(html, /id="services-open-board"/);
  assert.match(html, /data-open-tab="post"/);
  assert.match(html, /data-open-tab="requests"/);
  assert.match(html, /data-open-incoming-live="1"/);
  assert.match(html, /data-open-category="crafting"/);
  assert.match(html, /Boss carry/);
  assert.match(html, /Leveling carries are group play only/);
  assert.match(html, /Open incoming request/);
  assert.match(html, /only while a buyer request is waiting/);
  assert.doesNotMatch(html, /Preview/i);
  assert.doesNotMatch(html, /sample listings/i);
  assert.doesNotMatch(html, /data-open-incoming="1"/);

  const { panel, note, tabButtons, incomingButtons } = fakePanel();
  const calls = [];
  const incoming = { state: null, open: null };
  globalThis.window = {
    nyxih: {
      openServices: (payload) => calls.push(['openServices', payload]),
      incomingRequestState: async () => incoming.state,
      openIncomingRequest: async (payload) => {
        calls.push(['openIncomingRequest', payload]);
        return incoming.open;
      }
    }
  };
  try {
    bindServicesMenu(panel);
    tabButtons[1].handlers.click();
    assert.deepEqual(calls.at(-1), ['openServices', { tab: 'post' }]);
    tabButtons[3].handlers.click();
    assert.deepEqual(calls.at(-1), ['openServices', { tab: 'board', category: 'carries', subtype: 'boss' }]);

    // No live request: a small message appears instead of opening a fake popup.
    incoming.state = null;
    await incomingButtons[0].handlers.click();
    assert.equal(calls.filter(([name]) => name === 'openIncomingRequest').length, 0);
    assert.equal(note.hidden, false);
    assert.match(note.textContent, /No active request right now/);
    assert.match(note.className, /is-warn/);

    // Live request: opens the real popup without any demo reset payload.
    calls.length = 0;
    incoming.state = { buyerCharacter: 'Astra', listingTitle: 'T16 Waystone carry', displayPrice: '30 Chaos' };
    incoming.open = { ok: true, opened: true };
    await incomingButtons[0].handlers.click();
    const popupCalls = calls.filter(([name]) => name === 'openIncomingRequest');
    assert.equal(popupCalls.length, 1);
    assert.deepEqual(popupCalls[0][1], {});
    assert.equal('reset' in popupCalls[0][1], false);
    assert.equal(note.hidden, true);
  } finally {
    delete globalThis.window;
  }
});

test('Services menu source no longer ships preview-only copy or incoming fabrication', () => {
  const js = read('src/renderer/js/views/services.js');
  assert.doesNotMatch(js, /Preview incoming|Sample listings|openIncomingRequest\?\.\(\{ reset: true \}\)|reset: true|data-open-incoming=/);
  assert.match(js, /incomingRequestState/);
  assert.match(js, /No active request right now/);
  const css = read('src/renderer/styles/views.css');
  assert.match(css, /\.services-menu-live-note/);
  assert.doesNotMatch(css, /\.services-preview-chip/);
});

/* ---------- static live-wiring contract ---------- */

test('Services window and incoming popup are live-wired with no sample data or preview-only UI', () => {
  const html = read('src/renderer/services.html');
  assert.match(html, /id="services-root"/);
  assert.match(html, /services-window\.js/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /img-src[^;]*nyxih-icon:/);
  assert.equal((html.match(/<script\b/g) || []).length, 1);

  const js = read('src/renderer/js/services-window.js');
  for (const method of [
    'servicesStatus',
    'servicesLink',
    'servicesUpdateProfile',
    'servicesUnlink',
    'servicesSetPresence',
    'servicesBoard',
    'servicesMyListings',
    'servicesCreateListing',
    'servicesDeleteListing',
    'servicesBumpListing',
    'servicesPauseListing',
    'servicesSetListingSpots',
    'servicesRequests',
    'servicesPrepareRequest',
    'servicesSendRequest',
    'servicesRequestAction',
    'servicesReviews',
    'servicesReport',
    'servicesRefreshProfile',
    'onServicesStatus',
    'onServicesRequestsChanged',
    'onServicesListingsChanged',
    'onServicesIncomingState',
    'onServicesIncomingAction',
    'onServicesOpen',
    'onServicesLog',
    'incomingRequestState',
    'openIncomingRequest'
  ]) {
    assert.match(js, new RegExp(`window\\.nyxih\\??\\.${method}`), `${method} should be called through window.nyxih`);
  }
  assert.match(js, /const CATEGORY_TREE = \{/);
  assert.match(js, /function defaultPostDraft\(\)/);
  assert.match(js, /function mapRequest\(raw\)/);
  assert.match(js, /function mapListing\(raw/);
  assert.match(js, /function normalizeIncomingLive\(raw\)/);
  assert.match(js, /function ownEffectivePresence\(\)/);
  assert.match(js, /one action per click/i);
  assert.match(js, /Decline sends a decline whisper/);
  assert.match(js, /New request/);
  assert.match(js, /function declineTextFor/);
  assert.match(js, /was declined\./);
  assert.match(js, /Review request/);
  assert.match(js, /Mark done/);
  assert.match(js, /Report listing/);
  assert.match(js, /How Services works/);
  assert.match(js, /Send request/);
  assert.match(js, /data-action="send-request"/);
  assert.match(js, /data-action="publish-listing"/);
  assert.match(js, /data-action="edit-spots"/);
  assert.match(js, /data-action="save-spots"/);
  assert.match(js, /data-action="open-identity"/);
  assert.match(js, /Link Services identity/);
  assert.match(js, /Unlink this PC/);
  assert.match(js, /Delete Services data/);
  // Identity contract: display name optional; Character/Level auto-read from
  // Client.txt (read-only, required), refresh control, missing-field handling.
  assert.match(js, /function identityAutoValues\(\)/);
  assert.match(js, /function identityAutoIssue\(\)/);
  assert.match(js, /function syncIdentityAutoFields\(/);
  assert.match(js, /function refreshIdentityFromClient\(\)/);
  assert.match(js, /function reloadStatusForIdentity\(\)/);
  assert.match(js, /window\.nyxih\?\.servicesRefreshProfile/);
  assert.match(js, /Display name/);
  assert.match(js, /optional · defaults to character/);
  assert.match(js, /Optional — defaults to your character name/);
  assert.match(js, /Contact IGN/);
  assert.match(js, /optional · shown to buyers/);
  // Region is not collected, sent or displayed anywhere in the Services window.
  assert.doesNotMatch(js, /region|REGIONS|identity-region|post-region|Europe|North America/i);
  assert.match(js, /auto from Client\.txt · required/);
  assert.match(js, /auto from Client\.txt/);
  assert.match(js, /Read from Client\.txt/);
  assert.match(js, /data-action="identity-refresh"/);
  assert.match(js, /Refresh from Client\.txt/);
  assert.match(js, /data-identity-readonly="1"/);
  assert.match(js, /readonly aria-readonly="true"/);
  assert.match(js, /not available from Client\.txt yet/);
  assert.match(js, /character_required|level_required/);
  assert.doesNotMatch(js, /Display name \/ IGN/);
  assert.doesNotMatch(js, /In-game name \(IGN\)/);
  assert.doesNotMatch(js, /Shown on your listings/);
  assert.match(js, /servicesReport/);
  assert.match(js, /targetType: 'listing'/);
  assert.match(js, /Publish listing/);

  // Removed preview/demo surface: sample data, demo actions, preview strip/pill,
  // old main-process sync hack and direct game/network access.
  assert.doesNotMatch(js, /demoSellers|demoListings|demoReviews|defaultIncoming|defaultOutgoing/);
  assert.doesNotMatch(js, /NyxihTester|u-vaal|l-own|AstraVale|req-in-1|req-out-1/);
  assert.doesNotMatch(js, /Preview mode|Preview join|Preview leave|New sample request|Preview incoming|Preview presence|services-preview-strip|Preview pill/);
  assert.doesNotMatch(js, /data-action="demo-|demo-afk|demo-return|demo-party/);
  assert.doesNotMatch(js, /servicesIncomingSync|syncIncomingToMain|applyAutoPresence|handlePartySignal/);
  assert.doesNotMatch(js, /Queue whisper|Nyxih request #|queue-request/);
  assert.doesNotMatch(js, /\bfetch\s*\(/);
  assert.doesNotMatch(js, /sendChatCommand|sendCtrlV|executeJavaScript/);
  assert.doesNotMatch(js, /nxs_[a-z0-9]|NYXIH_SERVICES|localStorage.*token|services-token\.bin/i);

  // No product name in the player request whisper; the bridge owns the exact line.
  assert.match(js, /return `\/w \$\{seller\} requests: \$\{summary\}`/);
  assert.doesNotMatch(js, /data-action="popup-/);
  assert.doesNotMatch(js, /function renderIncomingModal/);

  // The popup is its own bottom-centre window, live and main-owned.
  const incomingHtml = read('src/renderer/incoming-request.html');
  const incomingJs = read('src/renderer/js/incoming-request.js');
  const incomingCss = read('src/renderer/styles/incoming-request.css');
  assert.match(incomingHtml, /id="incoming-root"/);
  assert.match(incomingHtml, /incoming-request\.js/);
  assert.match(incomingHtml, /incoming-request\.css/);
  assert.match(incomingJs, /New request/);
  assert.match(incomingJs, /@From \$\{buyer\}: Requested to join/);
  assert.match(incomingJs, /brand-rule incoming-rule/);
  assert.match(incomingJs, /src = '\.\/assets\/div\.png'/);
  assert.match(incomingJs, /incomingRequestAction/);
  assert.match(incomingJs, /dataset\.action = 'invite'/);
  assert.match(incomingJs, /dataset\.action = 'decline'/);
  assert.match(incomingJs, /incoming-notice/);
  assert.match(incomingJs, /No active request/);
  assert.match(incomingJs, /onIncomingRequest/);
  assert.match(incomingJs, /incomingRequestState/);
  assert.doesNotMatch(incomingJs, /reset|demo|sample|AstraVale|Preview/i);
  assert.doesNotMatch(incomingJs, /\bfetch\s*\(|sendChatCommand|executeJavaScript/);
  assert.match(incomingCss, /\.incoming-popup/);
  assert.match(incomingCss, /border-radius: 13px/);
  assert.match(incomingCss, /\.incoming-notice/);
  // Invite is the positive action: green (not the Services gold); Close keeps
  // the gold primary treatment for non-actionable requests.
  assert.match(incomingCss, /\.incoming-actions \.svc-btn-primary\[data-action="invite"\]\s*\{[\s\S]*?border-color:\s*color-mix\(in srgb, var\(--good\) 55%, transparent\);[\s\S]*?background:\s*color-mix\(in srgb, var\(--good\) 16%, transparent\);[\s\S]*?color:\s*var\(--good\);/);
  assert.match(incomingCss, /\.incoming-actions \.svc-btn-primary\[data-action="invite"\]:hover\s*\{[\s\S]*?border-color:\s*var\(--good\);[\s\S]*?background:\s*color-mix\(in srgb, var\(--good\) 26%, transparent\);/);

  // Menu and window copy stay accurate about one-action/no-automation safety.
  assert.match(js, /Nyxih never auto-accepts, auto-invites or retries/);
  assert.match(js, /No account sharing, piloting, RMT or botting/);
  assert.match(js, /Listing board only/);
});

test('Services typography keeps small labels readable (no sub-10px text)', () => {
  for (const file of ['src/renderer/styles/services.css', 'src/renderer/styles/incoming-request.css']) {
    const css = read(file);
    const sizes = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)].map((match) => Number(match[1]));
    if (file.endsWith('services.css')) assert.ok(sizes.length > 40, 'Services styles should declare readable sizes');
    for (const size of sizes) assert.ok(size >= 10, `${file}: font-size ${size}px is too small`);
  }
  const viewCss = read('src/renderer/styles/views.css');
  const menuCss = viewCss.slice(viewCss.indexOf('.services-menu-view'), viewCss.indexOf('/* ---------------- Regex builder'));
  const menuSizes = [...menuCss.matchAll(/font-size:\s*([0-9.]+)px/g)].map((match) => Number(match[1]));
  assert.ok(menuSizes.length >= 8);
  for (const size of menuSizes) assert.ok(size >= 10, `menu font-size ${size}px is too small`);
});

test('Server and main-process text is escaped before it reaches the DOM', () => {
  const svc = loadServicesWindow({});
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());

  const nasty = svc.mapListing(
    listingRaw({
      title: '<img src=x onerror=alert(1)>',
      description: '<script>alert(1)</script>',
      details: { target: '<b>Boss</b>', lootRule: 'your_loot', spots: 1 },
      seller: { displayName: '<i>Seller</i>', character: '<b>Char</b>' }
    })
  );
  svc.state.listings = [nasty];
  svc.state.boardLoaded = true;
  const boardHtml = svc.renderBoard();
  assert.doesNotMatch(boardHtml, /<img src=x|<script>alert|<i>Seller<\/i>|<b>Char<\/b>/);
  assert.match(boardHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(boardHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(boardHtml, /&lt;i&gt;Seller&lt;\/i&gt;/);

  // Request desk + review text + notices/errors.
  svc.state.tab = 'requests';
  svc.state.requests = [
    sellerRequestRaw({ id: 'req_xss', summary: '<b>summary</b>', buyer: { id: 'usr_b', displayName: '<img src=x>', character: '<b>Astra</b>' } }),
    buyerRequestRaw({ id: 'req_xss2', status: 'completed', summary: '<svg onload=alert(1)>', actions: { canReview: true } })
  ];
  svc.state.requestsLoaded = true;
  svc.state.myListings = [svc.mapListing(myListingRaw(), { own: true })];
  let html = svc.renderRequests();
  assert.doesNotMatch(html, /<b>summary<\/b>|<img src=x>|<b>Astra<\/b>|<svg onload=/);
  assert.match(html, /&lt;b&gt;summary&lt;\/b&gt;/);

  // Review modal: escaped buyer + body.
  svc.openReviews('usr_other');
  svc.state.modal.loading = false;
  svc.state.reviewsCache.usr_other = {
    reviews: [{ id: 'r1', value: 1, body: '<img src=x onerror=alert(1)>', buyer: '<b>Buyer</b>', ago: '1h ago' }],
    summary: { positive: 1, negative: 0, completedRequests: 1 }
  };
  html = svc.renderReviewsModal();
  assert.doesNotMatch(html, /<img src=x onerror|<b>Buyer<\/b>/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  svc.closeModal();

  // Notice banner and toast escape the message.
  svc.state.tab = 'board';
  svc.state.notice = { text: '<img src=x onerror=alert(1)>', kind: 'warn' };
  svc.state.toast = '<script>alert(1)</script>';
  html = svc.renderApp();
  assert.doesNotMatch(html, /<img src=x onerror|<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);

  // Identity modal escapes field values inside attributes.
  svc.state.notice = null;
  svc.state.toast = '';
  svc.openIdentityModal();
  svc.state.identity.fields.displayName = '"><img src=x onerror=alert(1)>';
  html = svc.renderIdentityModal();
  assert.doesNotMatch(html, /"><img src=x onerror/);
  assert.match(html, /&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
});

/* ---------- mapping ---------- */

test('Backend listing and seller shapes map to the existing board model', () => {
  const svc = loadServicesWindow({});
  svc.applyStatusPayload(linkedStatus());
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;

  const mapped = svc.mapListing(listingRaw());
  assert.equal(mapped.title, 'Arbiter carry — loot yours');
  assert.equal(mapped.priceAmount, 2);
  assert.equal(mapped.priceCurrency, 'divine');
  assert.equal(mapped.seller.account, 'VaalBossRuns');
  assert.equal(mapped.seller.character, 'VaalQueen');
  assert.equal(mapped.seller.className, 'Stormweaver');
  assert.equal(mapped.seller.level, 94);
  assert.equal(mapped.seller.presence, 'available');
  // Legacy backend region fields never reach the board model or the card.
  assert.equal('region' in mapped, false);
  assert.equal('region' in mapped.seller, false);
  assert.deepEqual(plain(mapped.seller.rating), { up: 12, down: 1, completed: 15 });
  assert.equal(mapped.isOwn, false);
  assert.match(mapped.expiresLabel, /left$/);
  assert.match(mapped.bumpedLabel, /ago|just now/);

  // Level and class are omitted when the seller hides them (showLevel=false).
  const hidden = svc.mapListing(listingRaw({ seller: { characterClass: null, level: null } }));
  assert.equal(hidden.seller.level, null);
  assert.equal(hidden.seller.className, '');
  const card = svc.renderListingCard(hidden);
  assert.doesNotMatch(card, /Lnull|undefined/);
  assert.doesNotMatch(card, /\bEU\b|Region/);

  // AFK/offline sellers map to the matching presence labels.
  const afk = svc.mapListing(listingRaw({ seller: { available: false, afk: true, afkSince: nowSec() - 240 } }));
  assert.equal(afk.seller.presence, 'afk');
  assert.match(afk.seller.afkLabel, /m$/);
  const offline = svc.mapListing(listingRaw({ seller: { available: false, online: false, afk: false, lastSeenAt: nowSec() - 7200 } }));
  assert.equal(offline.seller.presence, 'offline');
  assert.match(offline.seller.lastSeenLabel, /h ago/);
});

test('“Your identity” keeps only Source and region stays out of every Services surface', () => {
  const svc = loadServicesWindow({});
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  // Legacy backend data still carries a region; the UI must ignore it.
  svc.applyStatusPayload(linkedStatus({
    user: { ...linkedStatus().user, poeAccount: 'MeAcc', contactIgn: 'MeChar', region: 'EU' }
  }));
  const boardListing = svc.mapListing(listingRaw({ region: 'EU', seller: { region: 'EU' } }));
  const ownListing = svc.mapListing(myListingRaw({ region: 'EU', seller: { region: 'EU' } }), { own: true });
  svc.state.listings = [boardListing];
  svc.state.boardLoaded = true;
  svc.state.myListings = [ownListing];
  svc.state.myLoaded = true;

  // Sidebar card: name + L·Class line, linked chip, Source row, presence and
  // Client.txt/Services status stay; Account/Character/Contact rows are gone.
  const sidebar = svc.renderSidebar();
  assert.match(sidebar, /<strong>MeChar<\/strong>/);
  assert.match(sidebar, /L92 · Stormweaver/);
  assert.match(sidebar, /Linked via Nyxih login/);
  assert.match(sidebar, /<b>Source<\/b> Nyxih login · service token encrypted on this PC/);
  assert.match(sidebar, /data-action="open-identity"/);
  assert.match(sidebar, /Client\.txt connected/);
  assert.match(sidebar, /Services online/);
  assert.doesNotMatch(sidebar, /<b>Account<\/b>|<b>Character<\/b>|<b>Contact<\/b>|IGN MeChar|MeAcc|\bEU\b/);

  // My listings identity panel uses the same trimmed rows.
  const myHtml = svc.renderMyListings();
  assert.match(myHtml, /T16 Waystone carry — 5 runs/);
  assert.match(myHtml, /L92 · Stormweaver/);
  assert.match(myHtml, /<b>Source<\/b> Nyxih login · service token encrypted on this PC/);
  assert.doesNotMatch(myHtml, /<b>Account<\/b>|<b>Character<\/b>|<b>Contact<\/b>|IGN MeChar|MeAcc|\bEU\b/);
  assert.equal('region' in ownListing, false);
  assert.equal('region' in ownListing.seller, false);

  // Board, post form and identity modal stay region-free with legacy input data.
  const board = svc.renderBoard();
  assert.match(board, /Arbiter carry — loot yours/);
  assert.doesNotMatch(board, /\bEU\b|Region/);
  assert.equal('region' in boardListing, false);
  assert.equal('region' in boardListing.seller, false);
  svc.state.tab = 'post';
  const post = svc.renderPost();
  assert.match(post, /Game &amp; league/);
  assert.match(post, /Details/);
  assert.doesNotMatch(post, /services\.nyxih\.com/);
  assert.doesNotMatch(post, /post-region|data-post-field="region"|>Region<|Europe|\bEU\b/);
  svc.openIdentityModal();
  const modal = svc.renderIdentityModal();
  assert.match(modal, /<b>Account<\/b> MeAcc/);
  assert.match(modal, /Contact IGN/);
  assert.doesNotMatch(modal, /identity-region|used for party play|>Region<|Europe|\bEU\b/);
});

test('Board cards mark own listings and only offer Request for available non-own listings', () => {
  const svc = loadServicesWindow({});
  svc.applyStatusPayload(linkedStatus());
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;

  const available = svc.mapListing(listingRaw({ id: 'lst_avail' }));
  const unavailable = svc.mapListing(listingRaw({ id: 'lst_off', seller: { available: false, online: false, afk: false } }));
  const full = svc.mapListing(listingRaw({ id: 'lst_full', details: { target: 'The Arbiter', lootRule: 'your_loot', spots: 0 }, seller: { available: true } }));
  const own = svc.mapListing(myListingRaw(), { own: true });
  assert.equal(own.isOwn, true);
  svc.state.listings = [available, unavailable, full, own];

  const availCard = svc.renderListingCard(available);
  assert.match(availCard, /data-action="request" data-listing="lst_avail"/);
  assert.match(availCard, /Request/);
  assert.match(availCard, /data-action="report" data-listing="lst_avail"/);
  assert.match(availCard, /data-action="seller-reviews" data-seller="usr_other"/);

  const offCard = svc.renderListingCard(unavailable);
  assert.doesNotMatch(offCard, /data-action="request"/);
  assert.match(offCard, /disabled/);
  assert.match(offCard, /Unavailable/);

  const fullCard = svc.renderListingCard(full);
  assert.doesNotMatch(fullCard, /data-action="request"/);
  assert.match(fullCard, /Full/);

  const ownCard = svc.renderListingCard(own);
  assert.match(ownCard, /Your listing/);
  assert.match(ownCard, /Manage listing/);
  assert.doesNotMatch(ownCard, /data-action="request"/);
  assert.doesNotMatch(ownCard, /svc-report-btn/);

  // Own availability follows the live presence state, not the board's snapshot.
  assert.equal(svc.isListingAvailable(own), true);
  svc.applyStatusPayload(linkedStatus({ presence: { mode: 'offline', inGame: false, afk: false, accepting: false, fresh: false } }));
  assert.equal(svc.isListingAvailable(svc.mapListing(myListingRaw(), { own: true })), false);
  assert.equal(svc.renderListingCard(svc.mapListing(myListingRaw(), { own: true })).includes('data-action="request"'), false);

  // Unlinked browsing still renders cards; request buttons remain gated by the server data.
  svc.applyStatusPayload(unlinkedStatus());
  const unlinkedOwn = svc.mapListing(listingRaw({ userId: 'usr_someone' }));
  assert.equal(unlinkedOwn.isOwn, false);
  assert.match(svc.renderListingCard(unlinkedOwn), /data-action="request"/);
});

test('Backend requests map into seller/buyer desk cards with actions and review state', () => {
  const svc = loadServicesWindow({});
  svc.applyStatusPayload(linkedStatus());
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.state.myListings = [svc.mapListing(myListingRaw(), { own: true })];
  svc.state.requests = [sellerRequestRaw(), buyerRequestRaw()];
  svc.state.requestsLoaded = true;

  const seller = svc.sellerRequests();
  assert.equal(seller.length, 1);
  const mapped = seller[0];
  assert.equal(mapped.buyerAccount, 'AstraVale');
  assert.equal(mapped.buyerCharacter, 'Astra');
  assert.equal(mapped.listingTitle, 'T16 Waystone carry — 5 runs'); // filled from own listing cache
  assert.equal(mapped.priceAmount, 2);
  assert.equal(mapped.priceCurrency, 'divine');
  assert.deepEqual(plain(mapped.actions), sellerRequestRaw().actions);
  assert.equal(svc.incomingForListing('lst_own'), 1);
  assert.equal(svc.activeIncomingCount(), 1);

  const buyer = svc.buyerRequests();
  assert.equal(buyer.length, 1);
  assert.equal(buyer[0].sellerAccount, 'CraftyMira');
  assert.equal(buyer[0].status, 'accepted');

  const incomingCard = svc.renderIncomingCard(mapped);
  assert.match(incomingCard, /data-action="accept" data-request="req_s1"/);
  assert.doesNotMatch(incomingCard, /data-action="accept"[^>]*disabled/);
  assert.match(incomingCard, /data-action="decline" data-request="req_s1"/);
  assert.match(incomingCard, /data-action="invite"[^>]*disabled/);
  assert.match(incomingCard, /Copy reply/);
  assert.doesNotMatch(incomingCard, /data-action="mark-done"/);
  assert.match(incomingCard, /One action per click/);

  const outgoingCard = svc.renderOutgoingCard(buyer[0]);
  assert.match(outgoingCard, /data-action="buyer-complete" data-request="req_b1"/);
  assert.match(outgoingCard, /data-action="cancel-outgoing" data-request="req_b1"/);
  assert.match(outgoingCard, /I got the service/);
  assert.match(outgoingCard, /svc-status-track/);

  // Request whisper wording uses the request's summary + seller character.
  assert.equal(
    svc.requestWhisperFor(buyer[0]),
    '/w Mira requests: Crafting service — +2 amulet — 3 Divine'
  );
  assert.equal(svc.replyTextFor(mapped), '/w Astra Nyxih #NX-AAAA2222 accepted — invite coming');
  assert.equal(svc.declineTextFor(mapped), '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.');

  // Review prompt only for a completed request with canReview; Skip is local.
  const reviewRequest = buyerRequestRaw({
    id: 'req_review',
    status: 'completed',
    actions: { canComplete: false, canCancel: false, canReview: true, canEditReview: false }
  });
  svc.state.requests = [reviewRequest];
  assert.equal(svc.reviewStateFor(svc.buyerRequests()[0]), 'prompt');
  let html = svc.renderRequests();
  assert.match(html, /Review request/);
  assert.match(html, /id="review-body"/);
  assert.match(html, /data-action="review-submit" data-request="req_review"/);
  svc.skipReview('req_review');
  assert.equal(svc.reviewStateFor(svc.buyerRequests()[0]), 'skipped');
  assert.ok(svc.storage.getItem('nyxih.services.skippedReviews').includes('req_review'));
  html = svc.renderRequests();
  assert.doesNotMatch(html, /Review request/);
  assert.match(html, /Review skipped/);

  // Closed review window and already-posted review.
  svc.state.requests = [buyerRequestRaw({ id: 'req_closed', status: 'completed', actions: { canReview: false } })];
  assert.equal(svc.reviewStateFor(svc.buyerRequests()[0]), 'closed');
  assert.match(svc.renderRequests(), /Review window closed/);
  svc.state.requests = [
    buyerRequestRaw({
      id: 'req_posted',
      status: 'completed',
      review: { id: 'rev_1', value: 1, body: 'Smooth run', removed: false },
      actions: { canReview: false, canEditReview: true }
    })
  ];
  assert.equal(svc.reviewStateFor(svc.buyerRequests()[0]), 'posted');
  html = svc.renderRequests();
  assert.match(html, /Review posted/);
  assert.match(html, /Smooth run/);
  assert.doesNotMatch(html, /data-action="review-submit"/);
});

/* ---------- unlinked / status ---------- */

test('Unlinked users can browse; posting, requesting, presence and reporting open the link modal', async () => {
  const calls = [];
  const svc = loadServicesWindow({
    servicesStatus: async () => unlinkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [listingRaw()], total: 1, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: false, error: { code: 'not_linked', message: 'Link a Services identity first.' } }),
    servicesMyListings: async () => ({ ok: false, error: { code: 'not_linked', message: 'Link a Services identity first.' } }),
    servicesPrepareRequest: async (id) => {
      calls.push(['prepare', id]);
      return { ok: true, request: { id: 'req_1' }, whisper: '/w VaalQueen requests: x' };
    },
    servicesCreateListing: async () => {
      calls.push(['create']);
      return { ok: true, listing: myListingRaw() };
    },
    servicesSetPresence: async (payload) => {
      calls.push(['presence', payload]);
      return { ok: true, status: linkedStatus() };
    }
  });
  await svc.loadStatus({ silent: true });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  await svc.loadBoard({ silent: true });
  await svc.loadRequests({ silent: true });
  await svc.loadMyListings({ silent: true });

  assert.equal(svc.state.linked, false);
  assert.equal(svc.state.online, true);
  assert.equal(svc.state.requestsError, '');
  assert.equal(svc.state.myError, '');
  assert.equal(svc.state.requests.length, 0);
  assert.equal(svc.state.listings.length, 1);
  assert.match(svc.renderBoard(), /Arbiter carry/);
  assert.match(svc.renderRequests(), /Link a Services identity to use the request desk/);
  assert.match(svc.renderMyListings(), /Link a Services identity to post listings/);
  assert.match(svc.renderApp(), /Browsing without a linked identity/);
  assert.match(svc.renderApp(), /No identity linked/);

  // Request → identity modal, no prepare call.
  await svc.openRequestModal('lst_other');
  assert.equal(svc.state.modal.type, 'identity');
  assert.equal(calls.length, 0);
  svc.closeModal();

  // Publish → identity modal, no create call.
  svc.state.tab = 'post';
  await svc.publishListing();
  assert.equal(svc.state.modal.type, 'identity');
  assert.equal(calls.length, 0);
  svc.closeModal();

  // Presence → identity modal, no presence call.
  await svc.setPresence('afk');
  assert.equal(svc.state.modal.type, 'identity');
  assert.equal(calls.length, 0);
  svc.closeModal();

  // Report → identity modal, no report call.
  svc.openReport('lst_other');
  assert.equal(svc.state.modal.type, 'identity');
  svc.closeModal();

  // Identity modal is openable from the sidebar and shows the link form.
  svc.openIdentityModal();
  const html = svc.renderIdentityModal();
  assert.match(html, /Link a Services identity/);
  assert.match(html, /identity-displayName/);
  assert.match(html, /identity-poeCharacter/);
  assert.match(html, /identity-level/);
  // Services collects IGN only; Discord handles are no longer surfaced or collected.
  assert.doesNotMatch(html, /identity-contactDiscord|Contact Discord|Discord handle/i);
  assert.match(html, /identity-contactIgn/);
  assert.doesNotMatch(html, /identity-region|used for party play|>Region<|Europe/);
  assert.match(html, /identity-showLevel/);
  assert.match(html, /No PoE passwords or session cookies are sent/);
  assert.match(html, /Services token on this PC/);
  assert.doesNotMatch(html, /nxs_|Reveal|password field/i);
});

test('Board loading covers loading, empty, offline/error and retry states', async () => {
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] })
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.state.linked = true;
  svc.state.online = true;
  svc.state.statusLoaded = true;

  // Initial loading state (before the first response).
  svc.state.boardLoading = true;
  assert.match(svc.renderBoard(), /Loading the board/);
  svc.state.boardLoading = false;

  await svc.loadBoard();
  svc.state.boardLoaded = true;
  assert.equal(svc.state.boardError, '');
  assert.match(svc.renderBoard(), /No open listings yet/);
  assert.match(svc.renderBoard(), /Post new/);
  assert.doesNotMatch(svc.renderBoard(), /Post a service/);

  // Server error with no listings → error state + retry banner.
  svc.windowRef.nyxih.servicesBoard = async () => ({ ok: false, error: { code: 'offline', message: 'Could not reach the Services backend.' } });
  await svc.loadBoard();
  assert.match(svc.state.boardError, /Could not reach/);
  const errorHtml = svc.renderBoard();
  assert.match(errorHtml, /Could not load the board/);
  assert.match(errorHtml, /data-action="retry"/);
  assert.match(svc.renderBanners(), /role="alert"/);
  assert.match(svc.renderBanners(), /Could not reach the Services backend/);
  assert.match(svc.renderBanners(), /Retry/);

  // Error with previously loaded listings → keep cards, show the error banner.
  svc.windowRef.nyxih.servicesBoard = async () => ({ ok: true, listings: [listingRaw()], total: 1, fetchedAt: Date.now() });
  await svc.loadBoard({ silent: true });
  svc.windowRef.nyxih.servicesBoard = async () => ({ ok: false, error: { code: 'offline', message: 'Services is offline.' } });
  await svc.loadBoard({ silent: true });
  assert.equal(svc.state.listings.length, 1);
  assert.match(svc.renderBoard(), /svc-card/);
  assert.match(svc.renderBanners(), /Services is offline/);

  // Offline status wins even when cached listings exist.
  svc.applyStatusPayload(linkedStatus({ online: false, backend: { ok: false, baseUrl: '', error: 'DNS failed' } }));
  const banners = svc.renderBanners();
  assert.match(banners, /Services is offline/);
  assert.match(banners, /DNS failed/);
  assert.match(svc.renderApp(), /Services offline/);
  assert.match(svc.renderApp(), /data-action="retry"/);
});

test('Initial render shows checking/loading states before the first bridge responses', () => {
  const svc = loadServicesWindow({});
  const html = svc.renderApp();
  assert.match(html, /Loading the board/);
  assert.match(html, /Checking Services/);
  assert.doesNotMatch(html, /No identity linked/);
  assert.doesNotMatch(html, /No open listings yet/);
  assert.doesNotMatch(html, /Services offline/);
  assert.equal(svc.renderRequests().includes('Checking Services'), true);
  assert.equal(svc.renderMyListings().includes('Checking Services'), true);
  // The board request button stays absent until live rows arrive.
  assert.doesNotMatch(html, /data-action="request"/);
});

/* ---------- request modal ---------- */

test('Request modal prepares, sends one request, shows copy fallback and cancels on close', async () => {
  const calls = [];
  let prepareResult = null;
  let sendResult = null;
  let actionResult = null;
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] }),
    servicesBoard: async () => ({ ok: true, listings: [listingRaw()], total: 1, fetchedAt: Date.now() }),
    servicesPrepareRequest: async (id) => {
      calls.push(['prepare', id]);
      return prepareResult;
    },
    servicesSendRequest: async (id) => {
      calls.push(['send', id]);
      return sendResult;
    },
    servicesRequestAction: async (payload) => {
      calls.push(['action', payload]);
      return actionResult || { ok: true, request: { id: payload.id, status: 'cancelled' }, notice: '' };
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  await svc.loadBoard({ silent: true });
  await svc.loadRequests({ silent: true });

  const prep = {
    ok: true,
    request: { id: 'req_new', code: 'NX-NEW12345', status: 'pending', summary: 'Boss carry — The Arbiter — 2 Divine' },
    whisper: '/w VaalQueen requests: Boss carry — The Arbiter — 2 Divine',
    sellerCharacter: 'VaalQueen',
    buyerCharacter: 'MeChar'
  };
  prepareResult = prep;
  await svc.openRequestModal('lst_other');
  assert.deepEqual(plain(calls[0]), ['prepare', 'lst_other']);
  assert.equal(svc.state.modal.type, 'request');
  assert.equal(svc.state.modal.loading, false);
  let modalHtml = svc.renderRequestModal();
  assert.match(modalHtml, /Send request/);
  assert.match(modalHtml, /Copy whisper/);
  assert.match(modalHtml, /\/w VaalQueen requests: Boss carry — The Arbiter — 2 Divine/);
  assert.match(modalHtml, /One click, one request/);
  assert.match(modalHtml, /No retries and no auto-invite/);
  assert.doesNotMatch(modalHtml, /Preview mode sends nothing/);
  assert.match(modalHtml, /data-action="send-request"/);
  assert.match(modalHtml, /data-action="copy-request-whisper"/);

  // Successful direct send.
  sendResult = { ok: true, gameAction: { attempted: true, ok: true, copied: false }, request: { id: 'req_new', status: 'pending' }, notice: '' };
  await svc.sendPreparedRequest();
  assert.deepEqual(plain(calls.filter(([name]) => name === 'send')), [['send', 'req_new']]);
  assert.equal(svc.state.modal, null);
  assert.equal(svc.state.tab, 'requests');
  assert.equal(svc.state.notice.kind, 'ok');
  assert.match(svc.state.notice.text, /Request sent/);
  svc.flushTimers();

  // Copy fallback: request exists, whisper copied, visible warning — not a failure.
  prepareResult = { ...prep, request: { ...prep.request, id: 'req_copy', code: 'NX-COPY2222' } };
  await svc.openRequestModal('lst_other');
  sendResult = {
    ok: true,
    gameAction: { attempted: true, ok: false, copied: true, text: prep.whisper, reason: 'focus failed' },
    notice: 'Copied to clipboard — paste in game.',
    request: { id: 'req_copy', status: 'pending' }
  };
  await svc.sendPreparedRequest();
  assert.equal(svc.state.modal, null);
  assert.equal(svc.state.notice.kind, 'warn');
  assert.match(svc.state.notice.text, /Copied to clipboard/);
  assert.match(svc.renderBanners(), /Copied to clipboard/);
  svc.flushTimers();

  // Closing the modal without sending cancels the prepared request.
  calls.length = 0;
  prepareResult = { ...prep, request: { ...prep.request, id: 'req_cancel', code: 'NX-CANC3333' } };
  await svc.openRequestModal('lst_other');
  svc.closeModal();
  await tick();
  assert.equal(svc.state.modal, null);
  const cancelCalls = calls.filter(([name, payload]) => name === 'action' && payload.action === 'cancel');
  assert.equal(cancelCalls.length, 1);
  assert.equal(cancelCalls[0][1].id, 'req_cancel');
  svc.flushTimers();

  // Prepare error → server message shown, no send available.
  calls.length = 0;
  prepareResult = { ok: false, error: { code: 'not_available', message: 'That seller is not available right now.' } };
  await svc.openRequestModal('lst_other');
  modalHtml = svc.renderRequestModal();
  assert.match(modalHtml, /That seller is not available right now\./);
  assert.match(modalHtml, /Try again/);
  assert.doesNotMatch(modalHtml, /data-action="send-request"/);
  svc.closeModal();

  // Send error keeps the modal open and shows the server message.
  calls.length = 0;
  prepareResult = prep;
  await svc.openRequestModal('lst_other');
  sendResult = { ok: false, error: { code: 'invalid_state', message: 'This request has expired.' } };
  await svc.sendPreparedRequest();
  assert.equal(svc.state.modal?.type, 'request');
  assert.match(svc.state.modal.error, /This request has expired/);
  assert.match(svc.renderRequestModal(), /This request has expired/);
  svc.closeModal();
  await tick();
  svc.flushTimers();
});

/* ---------- request actions ---------- */

test('Seller Accept/Invite/Decline/Done and buyer Complete/Cancel/Review go through servicesRequestAction', async () => {
  const calls = [];
  let response = null;
  let requestState = [sellerRequestRaw(), buyerRequestRaw()];
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: requestState }),
    servicesMyListings: async () => ({ ok: true, listings: [myListingRaw()] }),
    servicesRequestAction: async (payload) => {
      calls.push(payload);
      return response;
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  await svc.loadRequests({ silent: true });

  // Seller accept — default send=true (one reply whisper), no extra payload keys.
  response = {
    ok: true,
    request: sellerRequestRaw({
      status: 'accepted',
      actions: { canAccept: false, canDecline: true, canInvite: true, canMarkDone: true }
    }),
    replyWhisper: '/w Astra Nyxih #NX-AAAA2222 accepted — invite coming',
    gameAction: { attempted: true, ok: true, copied: false },
    notice: ''
  };
  requestState = [response.request, buyerRequestRaw()];
  await svc.requestAction('req_s1', 'accept');
  assert.equal(calls.at(-1).action, 'accept');
  assert.equal(calls.at(-1).id, 'req_s1');
  assert.equal('send' in calls.at(-1), false, 'accept leaves send at the bridge default (true)');
  assert.equal(svc.state.notice.kind, 'ok');
  assert.match(svc.state.notice.text, /Accepted — one reply whisper sent/);
  let html = svc.renderRequests();
  assert.match(html, /data-action="invite" data-request="req_s1"/);
  assert.doesNotMatch(html, /data-action="invite" data-request="req_s1"[^>]*disabled/);
  assert.match(html, /data-action="mark-done" data-request="req_s1"/);
  svc.flushTimers();

  // Seller invite with copy fallback → warning notice is visible, not a failure.
  response = {
    ok: true,
    request: sellerRequestRaw({
      status: 'invited',
      actions: { canAccept: false, canDecline: true, canInvite: false, canMarkDone: true }
    }),
    inviteCommand: '/invite Astra',
    gameAction: { attempted: true, ok: false, copied: true, text: '/invite Astra' },
    notice: 'Copied to clipboard — paste in game.'
  };
  requestState = [response.request, buyerRequestRaw()];
  await svc.requestAction('req_s1', 'invite');
  assert.equal(calls.at(-1).action, 'invite');
  assert.equal(svc.state.notice.kind, 'warn');
  assert.match(svc.state.notice.text, /Copied to clipboard/);
  assert.match(svc.renderBanners(), /Copied to clipboard/);
  assert.match(svc.renderRequests(), /Invited/);
  svc.flushTimers();

  // Seller done + decline.
  response = {
    ok: true,
    request: sellerRequestRaw({ status: 'invited', sellerDone: true, actions: { canMarkDone: false } }),
    gameAction: null,
    notice: ''
  };
  requestState = [response.request, buyerRequestRaw()];
  await svc.requestAction('req_s1', 'done');
  assert.equal(calls.at(-1).action, 'done');
  assert.equal('send' in calls.at(-1), false);
  assert.match(svc.state.notice.text, /Marked done/);
  assert.match(svc.renderRequests(), /Done — waiting/);
  svc.flushTimers();

  // Decline send failure with no copy → warning explains Copy fallback.
  response = {
    ok: true,
    request: sellerRequestRaw({ status: 'declined', actions: { canAccept: false, canDecline: false } }),
    replyWhisper: '/w Astra Your request for "T16 Waystone carry — 5 runs" was declined.',
    gameAction: { attempted: true, ok: false, copied: false, reason: 'focus failed' },
    notice: ''
  };
  requestState = [response.request, buyerRequestRaw()];
  await svc.requestAction('req_s1', 'decline');
  assert.equal(calls.at(-1).action, 'decline');
  assert.equal(svc.state.notice.kind, 'warn');
  assert.match(svc.state.notice.text, /Copy as a fallback/);
  svc.flushTimers();

  // Server error → error notice with the server message, request reloaded.
  response = { ok: false, error: { code: 'invalid_state', message: 'Cannot decline an invited request.' } };
  requestState = [sellerRequestRaw({ status: 'invited' }), buyerRequestRaw()];
  await svc.requestAction('req_s1', 'decline');
  assert.equal(svc.state.notice.kind, 'error');
  assert.match(svc.state.notice.text, /Cannot decline an invited request\./);
  assert.match(svc.renderBanners(), /Cannot decline an invited request\./);
  svc.flushTimers();

  // Buyer complete + cancel.
  response = {
    ok: true,
    request: buyerRequestRaw({ status: 'completed', actions: { canComplete: false, canCancel: false, canReview: true } }),
    notice: ''
  };
  requestState = [response.request];
  await svc.requestAction('req_b1', 'complete');
  assert.equal(calls.at(-1).action, 'complete');
  assert.match(svc.state.notice.text, /Service confirmed/);
  requestState = [buyerRequestRaw()];
  await svc.requestAction('req_b1', 'cancel');
  assert.equal(calls.at(-1).action, 'cancel');
  assert.match(svc.state.notice.text, /Request cancelled/);
  svc.flushTimers();

  // Buyer review → value/body passed through; server error shown.
  requestState = [buyerRequestRaw({
    id: 'req_review',
    status: 'completed',
    actions: { canReview: true, canEditReview: false }
  })];
  await svc.loadRequests({ silent: true });
  svc.reviewDraftFor('req_review').value = 1;
  svc.reviewDraftFor('req_review').body = '  Smooth run, fast invite.  ';
  response = {
    ok: true,
    request: buyerRequestRaw({
      id: 'req_review',
      status: 'completed',
      review: { id: 'rev_9', value: 1, body: 'Smooth run, fast invite.', removed: false },
      actions: { canReview: false, canEditReview: true }
    }),
    notice: ''
  };
  requestState = [response.request];
  await svc.submitReview('req_review');
  assert.deepEqual(plain(calls.at(-1)), { id: 'req_review', action: 'review', value: 1, body: 'Smooth run, fast invite.' });
  assert.match(svc.state.notice.text, /Review posted/);
  assert.match(svc.renderRequests(), /Review posted/);
  svc.flushTimers();

  // Missing Good/Bad choice → inline error, no IPC call.
  calls.length = 0;
  requestState = [buyerRequestRaw({ id: 'req_review2', status: 'completed', actions: { canReview: true } })];
  await svc.loadRequests({ silent: true });
  await svc.submitReview('req_review2');
  assert.equal(calls.length, 0);
  assert.match(svc.state.reviewErrors.req_review2, /Choose Good or Bad/);
  assert.match(svc.renderRequests(), /Choose Good or Bad first\./);
  svc.flushTimers();
});

/* ---------- incoming state / popup wiring ---------- */

test('Main-owned incoming state and actions update the desk; no active popup shows a clear message', async () => {
  const popupCalls = [];
  let popupState = null;
  let popupOpenResult = { ok: true };
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [myListingRaw()] }),
    incomingRequestState: async () => popupState,
    openIncomingRequest: async (payload) => {
      popupCalls.push(payload);
      return popupOpenResult;
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  await svc.loadRequests({ silent: true });
  await svc.loadMyListings({ silent: true });

  // No incoming request: desk shows empty state, inbox button shows no badge.
  svc.applyIncomingStateFromMain(null);
  assert.equal(svc.state.incomingState, null);
  assert.equal(svc.activeIncomingCount(), 0);
  assert.match(svc.renderRequests(), /No incoming requests yet/);
  assert.doesNotMatch(svc.renderApp(), /services-tab-badge/);

  // Live incoming state from main (old desk shape + actions + listing title).
  const live = {
    id: 'req_live',
    code: 'NX-LIVE9999',
    buyerAccount: 'AstraVale',
    buyerCharacter: 'Astra',
    buyerClass: 'Deadeye',
    buyerLevel: 88,
    listingId: 'lst_own',
    listingTitle: 'T16 Waystone carry — 5 runs',
    displayPrice: '30 Chaos',
    summary: 'Map carry — T16 Waystones — 30 Chaos',
    priceAmount: 30,
    priceCurrency: 'chaos',
    game: 'poe2',
    status: 'pending',
    sellerDone: false,
    message: '',
    declineMessage: '',
    createdAtLabel: 'just now',
    actions: { canAccept: true, canDecline: true, canInvite: false, canMarkDone: false }
  };
  svc.applyIncomingStateFromMain(live);
  assert.equal(svc.state.incomingState.status, 'pending');
  assert.equal(svc.activeIncomingCount(), 1);
  assert.match(svc.renderApp(), /services-tab-badge/);
  const html = svc.renderRequests();
  assert.match(html, /NX-LIVE9999/);
  assert.match(html, /AstraVale/);
  assert.match(html, /T16 Waystone carry — 5 runs/);
  assert.match(html, /data-action="accept" data-request="req_live"/);

  // Popup action from main: status + copy-fallback notice sync back to the desk.
  svc.applyIncomingActionFromMain({
    action: 'invite',
    state: { ...live, status: 'invited', actions: { canAccept: false, canDecline: true, canInvite: false, canMarkDone: true } },
    gameAction: { attempted: true, ok: false, copied: true, text: '/invite Astra' },
    notice: 'Copied to clipboard — paste in game.'
  });
  assert.equal(svc.state.incomingState.status, 'invited');
  assert.equal(svc.state.notice.kind, 'warn');
  assert.match(svc.state.notice.text, /Copied to clipboard/);
  assert.match(svc.renderBanners(), /Copied to clipboard/);
  assert.match(svc.renderRequests(), /Mark done/);
  svc.flushTimers();
  await tick();

  // Popup action error from main is visible and does not pretend success.
  svc.applyIncomingActionFromMain({
    action: 'invite',
    error: { code: 'invalid_state', message: 'Accept the request before inviting the buyer.' }
  });
  assert.equal(svc.state.notice.kind, 'error');
  assert.match(svc.state.notice.text, /Accept the request before inviting/);
  svc.flushTimers();

  // Popup shortcut with no live request: small message, no popup call.
  popupState = null;
  svc.state.incomingState = null;
  popupCalls.length = 0;
  await svc.openIncomingModal();
  assert.equal(popupCalls.length, 0);
  assert.equal(svc.state.notice.kind, 'info');
  assert.match(svc.state.notice.text, /No active incoming request right now/);

  // Live popup: opens the real popup without any reset payload.
  popupState = { buyerCharacter: 'Astra', listingTitle: 'T16 Waystone carry — 5 runs', displayPrice: '30 Chaos', status: 'pending' };
  popupOpenResult = { ok: true, opened: true };
  await svc.openIncomingModal();
  assert.deepEqual(plain(popupCalls), [{}]);
  assert.equal('reset' in popupCalls[0], false);
  assert.notEqual(svc.state.notice?.text, 'No active incoming request right now.');

  // Main says there is nothing live after all.
  popupOpenResult = { ok: false, reason: 'none' };
  popupState = { buyerCharacter: 'Astra' };
  await svc.openIncomingModal();
  assert.equal(svc.state.notice.kind, 'warn');
  assert.match(svc.state.notice.text, /No active incoming request right now/);

  // Accepted/invited requests are handled by the desk, not the popup.
  popupState = null;
  svc.applyIncomingStateFromMain({ ...live, status: 'accepted', actions: { canAccept: false, canInvite: true, canMarkDone: true } });
  popupCalls.length = 0;
  await svc.openIncomingModal();
  assert.equal(popupCalls.length, 0);
  assert.equal(svc.state.tab, 'requests');
});

test('AFK, area and status log events refresh live state without local demo mutations', async () => {
  const calls = [];
  let spots = 2;
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => {
      calls.push(['myListings', spots]);
      return { ok: true, listings: [myListingRaw({ details: { target: 'T16 Waystones (5 runs)', lootRule: 'not_applicable', spots } })] };
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  await svc.loadMyListings({ silent: true });
  assert.equal(svc.state.myListings[0].details.spots, 2);

  // Status event → log row updates.
  svc.handleLogEvent({ type: 'status', status: { watching: true, path: 'C:/games/Client.txt', error: null, afk: false } });
  assert.match(svc.renderApp(), /Client\.txt connected/);

  // Auto-AFK is owned by main: the renderer only refreshes status, never flips presence itself.
  svc.handleStatusEvent(linkedStatus({
    presence: { mode: 'available', inGame: true, afk: true, accepting: false, character: 'MeChar', className: 'Stormweaver', level: 92, fresh: true }
  }));
  assert.equal(svc.ownEffectivePresence(), 'afk');
  assert.match(svc.renderApp(), /AFK · auto/);
  assert.match(svc.renderApp(), /Auto: AFK from game/);

  // Area join: main changes spots; the renderer must not mutate the listing locally,
  // then picks up the refreshed listing when the bridge reports it.
  svc.handleLogEvent({ type: 'area', action: 'join', player: 'Astra' });
  assert.equal(svc.state.myListings[0].details.spots, 2, 'renderer must not guess open spots locally');
  spots = 1;
  svc.flushTimers();
  await tick();
  await tick();
  assert.equal(svc.state.myListings[0].details.spots, 1);
  assert.ok(calls.filter(([name]) => name === 'myListings').length >= 2);
  assert.equal(svc.state.status.presence.mode, 'available', 'refreshed status comes from main, not local guessing');
});

/* ---------- identity modal ---------- */

test('Identity modal links, updates, unlinks and deletes Services data through IPC with confirmations', async () => {
  const calls = [];
  let linked = false;
  let linkedDisplayName = 'MeChar';
  const unlinkedAuto = () => unlinkedStatus({ profile: autoProfile(), log: autoLog() });
  const statusFor = (value) => (value
    ? linkedStatus({ user: { ...linkedStatus().user, displayName: linkedDisplayName } })
    : unlinkedAuto());
  const svc = loadServicesWindow({
    servicesStatus: async () => statusFor(linked),
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => (linked ? { ok: true, requests: [] } : { ok: false, error: { code: 'not_linked', message: 'Link first.' } }),
    servicesMyListings: async () => (linked ? { ok: true, listings: [] } : { ok: false, error: { code: 'not_linked', message: 'Link first.' } }),
    servicesLink: async (payload) => {
      calls.push(['link', payload]);
      linked = true;
      linkedDisplayName = String(payload.displayName || '').trim() || String(payload.poeCharacter || 'MeChar');
      return { ok: true, status: statusFor(true) };
    },
    servicesUpdateProfile: async (payload) => {
      calls.push(['update', payload]);
      linkedDisplayName = String(payload.displayName || '').trim() || String(payload.poeCharacter || 'MeChar');
      return { ok: true, status: statusFor(true) };
    },
    servicesUnlink: async (payload) => {
      calls.push(['unlink', payload]);
      linked = false;
      return { ok: true, status: unlinkedAuto() };
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  await svc.loadStatus({ silent: true });

  // Link modal: optional Display name; Character/Level are read-only auto values.
  svc.openIdentityModal();
  let html = svc.renderIdentityModal();
  assert.match(html, /Link a Services identity/);
  assert.match(html, /id="identity-displayName"[^>]*placeholder="Optional — defaults to your character name"/);
  assert.match(html, /optional · defaults to character/);
  assert.match(html, /id="identity-poeCharacter"[^>]*readonly aria-readonly="true"/);
  assert.match(html, /data-identity-auto="character"/);
  assert.match(html, /data-identity-readonly="1"/);
  assert.match(html, /auto from Client\.txt · required/);
  assert.match(html, /id="identity-poeCharacter"[^>]*value="MeChar"/);
  assert.match(html, /id="identity-level"[^>]*readonly aria-readonly="true"/);
  assert.match(html, /data-identity-auto="level"/);
  assert.match(html, /id="identity-level"[^>]*value="92"/);
  assert.doesNotMatch(html, /data-identity-field="poeCharacter"/);
  assert.doesNotMatch(html, /data-identity-field="level"/);
  assert.match(html, /Contact IGN/);
  assert.match(html, /optional · shown to buyers/);
  assert.doesNotMatch(html, /identity-region|used for party play|>Region<|Europe|\bEU\b/);
  assert.equal('region' in svc.state.identity.fields, false);
  assert.match(html, /Character &amp; level come from Client\.txt/);
  assert.match(html, /Client\.txt connected/);
  assert.match(html, /data-action="identity-refresh"/);
  assert.match(html, /Refresh from Client\.txt/);
  assert.match(html, /Your characters:/);
  assert.match(html, /entering a new area alone does not record them/);
  assert.match(html, /display name is optional/);
  assert.match(html, /No PoE passwords or session cookies are sent/);
  assert.doesNotMatch(html, /required · 2–32 chars/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);

  // Auto fields never take manual input.
  svc.handleInput({ target: { dataset: { identityField: 'poeCharacter' }, value: 'Hacked', type: 'text' } });
  svc.handleInput({ target: { dataset: { identityField: 'level' }, value: '1', type: 'text' } });
  svc.handleChange({ target: { dataset: { identityField: 'level' }, value: '1', tagName: 'INPUT' } });
  assert.equal(svc.state.identity.fields.poeCharacter, 'MeChar');
  assert.equal(svc.state.identity.fields.level, '92');

  // Link: client validation catches a too-short display name before IPC.
  svc.state.identity.fields.displayName = 'x';
  await svc.submitIdentity();
  assert.match(svc.state.identity.error, /2–32 characters/);
  assert.equal(calls.length, 0);

  // Blank display name is allowed: main/server fall back to the auto character.
  svc.state.identity.fields.displayName = '';
  svc.state.identity.fields.contactIgn = 'MeChar';
  svc.state.identity.fields.contactDiscord = 'me#1234';
  // A legacy in-memory region value is ignored by the payload builder.
  svc.state.identity.fields.region = 'EU';
  await svc.submitIdentity();
  const linkPayload = calls.find(([name]) => name === 'link')[1];
  assert.deepEqual(Object.keys(linkPayload).sort(), ['contactDiscord', 'contactIgn', 'displayName', 'level', 'poeCharacter', 'showLevel']);
  assert.equal('region' in linkPayload, false);
  assert.equal(linkPayload.displayName, '');
  assert.equal(linkPayload.poeCharacter, 'MeChar');
  assert.equal(linkPayload.level, 92);
  assert.equal('poeAccount' in linkPayload, false, 'PoE account name is added by main from the local trade session');
  assert.equal('token' in linkPayload, false);
  assert.equal(svc.state.linked, true);
  assert.equal(svc.state.modal, null);
  assert.equal(svc.state.notice.kind, 'ok');
  assert.match(svc.renderApp(), /MeChar/);
  assert.match(svc.renderApp(), /Linked via Nyxih login/);
  // The sidebar/topbar show the character fallback right after linking.
  assert.match(svc.renderSidebar(), /MeChar/);

  // Update: linked panel shows real account/source and edit controls.
  svc.openIdentityModal();
  html = svc.renderIdentityModal();
  assert.match(html, /MeAcc/);
  assert.match(html, /Nyxih login/);
  assert.match(html, /DPAPI/);
  assert.match(html, /Save changes/);
  assert.match(html, /Unlink this PC/);
  assert.match(html, /Delete Services data/);
  assert.match(html, /id="identity-displayName"[^>]*value="MeChar"/);
  assert.match(html, /id="identity-poeCharacter"[^>]*value="MeChar"/);
  assert.match(html, /id="identity-level"[^>]*value="92"/);
  assert.match(html, /<b>Account<\/b> MeAcc/);
  assert.doesNotMatch(html, /identity-region|used for party play|>Region<|\bEU\b/);
  svc.state.identity.fields.displayName = 'MeRenamed';
  svc.state.identity.fields.contactDiscord = '';
  svc.state.identity.fields.showLevel = false;
  svc.state.identity.fields.region = 'NA';
  // Manual/tampered auto values are ignored: submit uses the auto values.
  svc.state.identity.fields.poeCharacter = 'HackedChar';
  svc.state.identity.fields.level = '5';
  await svc.submitIdentity();
  assert.deepEqual(plain(calls.at(-1)), ['update', {
    displayName: 'MeRenamed',
    poeCharacter: 'MeChar',
    contactDiscord: '',
    contactIgn: 'MeChar',
    showLevel: false,
    level: 92
  }]);
  assert.equal('region' in calls.at(-1)[1], false);
  assert.match(svc.state.notice.text, /Identity updated/);
  assert.match(svc.renderApp(), /MeRenamed/);

  // Blank display name on update resets to the auto character.
  svc.openIdentityModal();
  assert.match(svc.renderIdentityModal(), /id="identity-displayName"[^>]*value="MeRenamed"/);
  svc.state.identity.fields.displayName = '';
  await svc.submitIdentity();
  const resetPayload = calls.at(-1)[1];
  assert.equal(resetPayload.displayName, '');
  assert.equal(resetPayload.poeCharacter, 'MeChar');
  assert.equal(resetPayload.level, 92);
  assert.match(svc.state.notice.text, /Identity updated/);
  assert.match(svc.renderSidebar(), /MeChar/);

  // Unlink requires a confirmation click; nothing is sent before it.
  svc.openIdentityModal();
  const unlinkButton = { dataset: { action: 'identity-unlink' } };
  await svc.handleClick({ target: { closest: (selector) => (selector === '[data-action]' ? unlinkButton : null) } });
  assert.equal(svc.state.identity.confirm, 'unlink');
  html = svc.renderIdentityModal();
  assert.match(html, /Unlink this PC\?/);
  assert.match(html, /Confirm unlink/);
  assert.equal(calls.some(([name]) => name === 'unlink'), false);

  // A failed unlink keeps the confirmation (and its error) visible.
  const goodUnlink = svc.windowRef.nyxih.servicesUnlink;
  svc.windowRef.nyxih.servicesUnlink = async () => ({ ok: false, error: { code: 'offline', message: 'Could not reach the Services backend.' } });
  await svc.executeUnlink();
  assert.equal(svc.state.linked, true);
  assert.equal(svc.state.identity.confirm, 'unlink');
  assert.match(svc.state.identity.error, /Could not reach the Services backend/);
  assert.match(svc.renderIdentityModal(), /Could not reach the Services backend/);
  assert.match(svc.renderIdentityModal(), /Confirm unlink/);
  svc.windowRef.nyxih.servicesUnlink = goodUnlink;

  await svc.executeUnlink();
  assert.deepEqual(plain(calls.find(([name]) => name === 'unlink')), ['unlink', {}]);
  assert.equal(svc.state.linked, false);
  assert.equal(svc.state.modal, null);
  assert.match(svc.state.notice.text, /Unlinked from this PC/);

  // Delete requires its own confirmation and calls deleteRemote.
  svc.openIdentityModal();
  linked = true;
  linkedDisplayName = 'MeChar';
  svc.applyStatusPayload(linkedStatus());
  svc.openIdentityModal();
  const deleteButton = { dataset: { action: 'identity-delete' } };
  await svc.handleClick({ target: { closest: (selector) => (selector === '[data-action]' ? deleteButton : null) } });
  assert.equal(svc.state.identity.confirm, 'delete');
  html = svc.renderIdentityModal();
  assert.match(html, /Delete Services data\?/);
  assert.match(html, /cannot be undone/);
  assert.equal(calls.filter(([name]) => name === 'unlink').length, 1);
  await svc.executeDelete();
  const deleteCall = calls.filter(([name]) => name === 'unlink').at(-1);
  assert.deepEqual(plain(deleteCall), ['unlink', { deleteRemote: true }]);
  assert.equal(svc.state.linked, false);
  assert.match(svc.state.notice.text, /Services data deleted/);

  // Server error on link stays in the modal and does not pretend success.
  svc.applyStatusPayload(unlinkedAuto());
  svc.windowRef.nyxih.servicesLink = async () => ({ ok: false, error: { code: 'invalid_request', message: 'displayName has invalid characters', field: 'displayName' } });
  svc.openIdentityModal();
  svc.state.identity.fields.displayName = 'MeChar';
  await svc.submitIdentity();
  assert.equal(svc.state.linked, false);
  assert.equal(svc.state.modal.type, 'identity');
  assert.match(svc.state.identity.error, /displayName has invalid characters/);
  assert.match(svc.renderIdentityModal(), /displayName has invalid characters/);
});

test('Identity modal requires Character and Level from Client.txt, auto-refreshes and never links while missing', async () => {
  const calls = [];
  const missingStatus = () => unlinkedStatus({
    profile: { game: 'poe2', league: 'Conquerors of Wraeclast', character: null, className: null, level: null },
    log: { watching: false, path: null, error: null, afk: false }
  });
  const readableStatus = () => unlinkedStatus({ profile: autoProfile(), log: autoLog() });
  let currentStatus = missingStatus();
  let profileReadable = false;
  let isLinked = false;
  const linkedWithAuto = (character, level) => linkedStatus({
    profile: autoProfile({ character, level }),
    presence: {
      mode: 'available',
      inGame: true,
      afk: false,
      accepting: true,
      character,
      className: character ? 'Stormweaver' : null,
      level,
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      fresh: true
    }
  });
  const svc = loadServicesWindow({
    servicesStatus: async () => (isLinked ? linkedStatus() : currentStatus),
    servicesRefreshProfile: async () => {
      calls.push(['refreshProfile']);
      currentStatus = profileReadable ? readableStatus() : missingStatus();
      return { ok: true, status: currentStatus };
    },
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => (isLinked ? { ok: true, requests: [] } : { ok: false, error: { code: 'not_linked', message: 'Link first.' } }),
    servicesMyListings: async () => (isLinked ? { ok: true, listings: [] } : { ok: false, error: { code: 'not_linked', message: 'Link first.' } }),
    servicesLink: async (payload) => {
      calls.push(['link', payload]);
      isLinked = true;
      return { ok: true, status: linkedStatus() };
    },
    servicesUpdateProfile: async (payload) => {
      calls.push(['update', payload]);
      return { ok: true, status: linkedWithAuto('NewChar', 94) };
    },
    servicesUnlink: async (payload) => {
      calls.push(['unlink', payload]);
      isLinked = false;
      return { ok: true, status: unlinkedStatus() };
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  await svc.loadStatus({ silent: true });

  // Missing character + level: inline message; Character/Level become editable
  // for a manual first link, and Link identity still force-reads Client.txt once
  // when they are left empty.
  svc.openIdentityModal();
  let html = svc.renderIdentityModal();
  assert.match(html, /Character and level are not available from Client\.txt yet/);
  assert.match(html, /Type them below once \(Nyxih will save them\), or log in, level up once and choose Refresh from Client\.txt/);
  assert.match(html, /Client\.txt is not watched right now/);
  assert.match(html, /data-identity-missing="character level"/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);
  assert.match(html, /title="Reads Client\.txt first; if no level-up is found you can type Character and Level below"/);
  assert.match(html, /data-action="identity-refresh"/);
  assert.match(html, /data-action="choose-client-log"/);
  assert.match(html, /id="identity-poeCharacter"[^>]*data-identity-field="poeCharacter"[^>]*data-identity-manual="1"/);
  assert.match(html, /id="identity-level"[^>]*data-identity-field="level"[^>]*data-identity-manual="1"/);
  assert.doesNotMatch(html, /id="identity-poeCharacter"[^>]*readonly/);
  assert.doesNotMatch(html, /id="identity-level"[^>]*readonly/);
  assert.match(html, /No Client\.txt character yet — enter it manually once/);

  // Empty fields + missing Client.txt: clicking Link reads the log once, then
  // asks for manual entry instead of linking.
  const refreshBeforeClick = calls.filter(([name]) => name === 'refreshProfile').length;
  await svc.submitIdentity();
  assert.equal(calls.filter(([name]) => name === 'refreshProfile').length, refreshBeforeClick + 1, 'Link identity force-reads Client.txt first');
  assert.equal(calls.filter(([name]) => name === 'link').length, 0, 'no link without character and level');
  assert.equal(svc.state.modal.type, 'identity');
  assert.equal(svc.state.identity.error, 'Enter your character name.');
  assert.equal(svc.state.identity.fields.poeCharacter, '');
  assert.equal(svc.state.identity.fields.level, '');
  assert.equal(svc.state.identity.manual, true);

  // Manual entry is validated before any IPC link; Character/Level stay editable.
  svc.state.identity.fields.poeCharacter = 'x';
  svc.state.identity.fields.level = '99';
  await svc.submitIdentity();
  assert.equal(calls.filter(([name]) => name === 'link').length, 0);
  assert.match(svc.state.identity.error, /Character name must be 2–32 characters/);
  svc.state.identity.fields.poeCharacter = 'TypedByHand';
  svc.state.identity.fields.level = '0';
  await svc.submitIdentity();
  assert.equal(calls.filter(([name]) => name === 'link').length, 0);
  assert.match(svc.state.identity.error, /Level must be a whole number from 1 to 100/);
  svc.state.identity.fields.poeCharacter = '';
  svc.state.identity.fields.level = '';

  // Refresh from Client.txt (servicesRefreshProfile) fills the read-only fields
  // and removes the missing state; submit becomes available.
  profileReadable = true;
  const refreshButton = { dataset: { action: 'identity-refresh' } };
  await svc.handleClick({ target: { closest: (selector) => (selector === '[data-action]' ? refreshButton : null) } });
  await tick();
  assert.ok(calls.some(([name]) => name === 'refreshProfile'));
  assert.equal(svc.state.identity.fields.poeCharacter, 'MeChar');
  assert.equal(svc.state.identity.fields.level, '92');
  assert.equal(svc.state.identity.refreshing, false);
  html = svc.renderIdentityModal();
  assert.doesNotMatch(html, /data-identity-missing/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);
  assert.match(html, /id="identity-poeCharacter"[^>]*value="MeChar"/);
  assert.match(html, /id="identity-level"[^>]*value="92"/);
  assert.match(html, /Client\.txt connected/);

  // Character present, level missing → only the level message; submit blocked.
  svc.applyStatusPayload(unlinkedStatus({ profile: autoProfile({ level: null }), log: autoLog() }));
  html = svc.renderIdentityModal();
  assert.match(html, /Level is not available from Client\.txt yet/);
  assert.match(html, /data-identity-missing="level"/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);
  assert.equal(svc.state.identity.fields.poeCharacter, 'MeChar');
  assert.equal(svc.state.identity.fields.level, '');

  // Character missing, level present → only the character message.
  svc.applyStatusPayload(unlinkedStatus({ profile: autoProfile({ character: null }), log: autoLog() }));
  html = svc.renderIdentityModal();
  assert.match(html, /Character is not available from Client\.txt yet/);
  assert.match(html, /data-identity-missing="character"/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);

  // Client.txt error is surfaced while fields are missing.
  svc.applyStatusPayload(unlinkedStatus({
    profile: autoProfile({ character: null, level: null }),
    log: { watching: false, path: null, error: 'ENOENT: no Client.txt', afk: false }
  }));
  html = svc.renderIdentityModal();
  assert.match(html, /Client\.txt: ENOENT: no Client\.txt/);
  assert.match(html, /Client\.txt error — ENOENT: no Client\.txt/);

  // Stale modal: server says character_required → the modal re-reads the profile,
  // shows the missing state + server message, and never links.
  currentStatus = readableStatus();
  svc.applyStatusPayload(currentStatus);
  profileReadable = false;
  const goodLink = svc.windowRef.nyxih.servicesLink;
  svc.windowRef.nyxih.servicesLink = async (payload) => {
    calls.push(['link', payload]);
    const message = 'No character found in Client.txt. Log in to the game once so Nyxih can read your character, then try again.';
    return { ok: false, error: { code: 'character_required', field: 'poeCharacter', message }, message };
  };
  await svc.submitIdentity();
  assert.equal(svc.state.linked, false);
  assert.equal(svc.state.modal.type, 'identity');
  assert.match(svc.state.identity.error, /No character found in Client\.txt/);
  assert.equal(svc.state.identity.fields.poeCharacter, '');
  assert.equal(svc.state.identity.fields.level, '');
  html = svc.renderIdentityModal();
  assert.match(html, /data-identity-missing/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);
  assert.match(html, /No character found in Client\.txt/);
  svc.windowRef.nyxih.servicesLink = goodLink;

  // Refresh restores the auto fields; link succeeds with the auto values.
  profileReadable = true;
  await svc.refreshIdentityFromClient();
  assert.equal(svc.state.identity.error, '');
  assert.equal(svc.state.identity.fields.poeCharacter, 'MeChar');
  assert.equal(svc.state.identity.fields.level, '92');
  svc.state.identity.fields.displayName = 'MeChar';
  await svc.submitIdentity();
  const linkCalls = calls.filter(([name]) => name === 'link');
  assert.equal(linkCalls.length, 2);
  assert.equal(linkCalls.at(-1)[1].poeCharacter, 'MeChar');
  assert.equal(linkCalls.at(-1)[1].level, 92);
  assert.equal(svc.state.linked, true);
  assert.equal(svc.state.modal, null);

  // Linked update: status/profile events auto-refresh the read-only fields while
  // the modal is open, preserving a display name the user is typing.
  svc.applyStatusPayload(linkedStatus());
  svc.openIdentityModal();
  svc.state.identity.fields.displayName = 'TypingName';
  svc.handleStatusEvent(linkedWithAuto('NewChar', 93));
  assert.equal(svc.state.identity.fields.poeCharacter, 'NewChar');
  assert.equal(svc.state.identity.fields.level, '93');
  assert.equal(svc.state.identity.fields.displayName, 'TypingName');
  html = svc.renderIdentityModal();
  assert.match(html, /id="identity-poeCharacter"[^>]*value="NewChar"/);
  assert.match(html, /id="identity-level"[^>]*value="93"/);
  assert.match(html, /id="identity-displayName"[^>]*value="TypingName"/);

  // Level disappears → Level missing, Save blocked, Unlink/Delete/Close usable.
  svc.handleStatusEvent(linkedWithAuto('NewChar', null));
  assert.equal(svc.state.identity.fields.poeCharacter, 'NewChar');
  assert.equal(svc.state.identity.fields.level, '');
  html = svc.renderIdentityModal();
  assert.match(html, /Level is not available from Client\.txt yet/);
  assert.match(html, /data-identity-missing="level"/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);
  assert.doesNotMatch(html, /data-action="identity-unlink"[^>]*disabled/);
  assert.doesNotMatch(html, /data-action="identity-delete"[^>]*disabled/);
  assert.doesNotMatch(html, /data-action="identity-confirm-cancel"[^>]*disabled/);
  assert.doesNotMatch(html, /data-action="close-modal"[^>]*disabled/);
  const updatesBefore = calls.filter(([name]) => name === 'update').length;
  // Even after the automatic Client.txt re-read there is still no level, so no
  // update is sent; Save never falls back to manually typed/stale values.
  profileReadable = false;
  await svc.submitIdentity();
  profileReadable = true;
  assert.equal(calls.filter(([name]) => name === 'update').length, updatesBefore, 'save is blocked while Level is missing');
  assert.equal(svc.state.modal.type, 'identity');
  const unlinkBtn = { dataset: { action: 'identity-unlink' } };
  await svc.handleClick({ target: { closest: (selector) => (selector === '[data-action]' ? unlinkBtn : null) } });
  assert.equal(svc.state.identity.confirm, 'unlink');
  assert.match(svc.renderIdentityModal(), /Confirm unlink/);
  svc.state.identity.confirm = '';

  // Level returns → Save re-enabled, auto values updated, typed name kept.
  svc.handleStatusEvent(linkedWithAuto('NewChar', 94));
  assert.equal(svc.state.identity.fields.level, '94');
  assert.equal(svc.state.identity.fields.displayName, 'TypingName');
  html = svc.renderIdentityModal();
  assert.doesNotMatch(html, /data-identity-missing/);
  assert.doesNotMatch(html, /data-action="identity-submit"[^>]*disabled/);
  await svc.submitIdentity();
  assert.deepEqual(plain(calls.at(-1)), ['update', {
    displayName: 'TypingName',
    poeCharacter: 'NewChar',
    // Legacy field kept for backend compatibility, always cleared: Discord is
    // no longer collected in Services (IGN is the only public contact).
    contactDiscord: '',
    contactIgn: 'MeChar',
    showLevel: true,
    level: 94
  }]);
  assert.equal(svc.state.notice.text, 'Identity updated.');

  // Update fallback: profile has no character, but the linked identity does.
  svc.applyStatusPayload(linkedWithAuto(null, 92));
  svc.openIdentityModal();
  assert.equal(svc.state.identity.fields.poeCharacter, 'MeChar');
  assert.equal(svc.state.identity.fields.level, '92');
  assert.doesNotMatch(svc.renderIdentityModal(), /data-identity-missing/);

  // An unusable Client.txt character on update falls back to the linked identity.
  svc.applyStatusPayload(linkedStatus({
    profile: autoProfile({ character: '<bad char>', level: 92 }),
    presence: { mode: 'available', inGame: true, afk: false, accepting: true, character: '<bad char>', className: 'Stormweaver', level: 92, game: 'poe2', league: 'Conquerors of Wraeclast', fresh: true }
  }));
  svc.openIdentityModal();
  assert.equal(svc.state.identity.fields.poeCharacter, 'MeChar');
  assert.equal(svc.state.identity.fields.level, '92');
  assert.doesNotMatch(svc.renderIdentityModal(), /data-identity-missing/);

  // Refresh falls back to servicesStatus() when servicesRefreshProfile is absent.
  delete svc.windowRef.nyxih.servicesRefreshProfile;
  svc.windowRef.nyxih.servicesStatus = async () => linkedWithAuto('FallbackChar', 95);
  await svc.refreshIdentityFromClient();
  assert.equal(svc.state.identity.fields.poeCharacter, 'FallbackChar');
  assert.equal(svc.state.identity.fields.level, '95');
  assert.doesNotMatch(svc.renderIdentityModal(), /data-identity-missing/);
});

test('Link identity reads the latest Client.txt character in one click when fields are missing', async () => {
  const calls = [];
  let profileReadable = false;
  let isLinked = false;
  const missing = unlinkedStatus({
    profile: autoProfile({ character: null, level: null }),
    log: autoLog()
  });
  const readable = unlinkedStatus({ profile: autoProfile(), log: autoLog() });
  const svc = loadServicesWindow({
    servicesStatus: async () => (isLinked ? linkedStatus() : profileReadable ? readable : missing),
    servicesRefreshProfile: async () => {
      calls.push(['refreshProfile']);
      profileReadable = true;
      return { ok: true, status: readable };
    },
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] }),
    servicesLink: async (payload) => {
      calls.push(['link', payload]);
      isLinked = true;
      return { ok: true, status: linkedStatus() };
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  await svc.loadStatus({ silent: true });
  svc.openIdentityModal();
  assert.match(svc.renderIdentityModal(), /data-identity-missing="character level"/);
  // One click on Link identity: force-read Client.txt, fill the auto values and
  // complete the link without needing a separate Refresh click.
  await svc.submitIdentity();
  assert.ok(calls.some(([name]) => name === 'refreshProfile'), 'Link identity refreshed Client.txt first');
  const link = calls.find(([name]) => name === 'link');
  assert.ok(link, 'Link identity proceeded once the character was read');
  assert.equal(link[1].poeCharacter, 'MeChar');
  assert.equal(link[1].level, 92);
  assert.equal(svc.state.linked, true);
  assert.equal(svc.state.modal, null);
});

test('GGG account characters load into the identity dropdown and link the chosen character', async () => {
  const calls = [];
  const roster = [
    { name: 'PortableChar', level: 50, className: 'Warden', source: 'ggg', game: 'poe2', league: 'Covens', latest: false },
    { name: 'GGGChar', level: 75, className: 'Elementalist', source: 'ggg', game: 'poe2', league: 'Covens', latest: true },
    { name: 'OtherRealmChar', level: 90, className: 'Deadeye', source: 'ggg', game: 'poe1', league: 'Standard', latest: true }
  ];
  const characters = {
    game: 'poe2',
    auto: { character: 'GGGChar', className: 'Elementalist', level: 75 },
    active: '',
    roster
  };
  const readableStatus = unlinkedStatus({
    profile: autoProfile({ character: 'GGGChar', className: 'Elementalist', level: 75 }),
    log: autoLog()
  });
  let linked = false;
  const svc = loadServicesWindow({
    servicesStatus: async () =>
      linked
        ? linkedStatus({ characters, profile: autoProfile({ character: 'GGGChar', className: 'Elementalist', level: 75 }) })
        : unlinkedStatus({ profile: autoProfile({ character: null, level: null }) }),
    servicesCharacters: async () => ({
      ok: true,
      characters,
      login: {
        poe1: { loggedIn: true, loginRequired: false },
        poe2: { loggedIn: true, loginRequired: false }
      },
      account: 'Ichih#2082',
      status: readableStatus
    }),
    servicesLink: async (payload) => {
      calls.push(['link', payload]);
      linked = true;
      return { ok: true, status: linkedStatus({ characters }) };
    },
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] })
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  await svc.loadStatus({ silent: true });
  svc.openIdentityModal();
  await tick();
  await tick();
  let html = svc.renderIdentityModal();
  assert.match(html, /GGG account characters/);
  assert.match(html, /2 Path of Exile 2 characters loaded from your GGG account\./);
  // Running game is PoE 2: never show PoE 1 characters or a PoE 1 login button.
  assert.doesNotMatch(html, /OtherRealmChar/);
  assert.doesNotMatch(html, /data-action="login-ggg"/);
  assert.doesNotMatch(html, /data-action="switch-ggg"/);
  assert.match(html, /data-action="refresh-ggg"/);
  assert.match(html, /id="identity-poeCharacter"[^>]*data-identity-character-select="1"/);
  assert.match(html, /<option value="GGGChar" selected>GGGChar · L75 · Elementalist · PoE2 · GGG<\/option>/);
  assert.equal(svc.state.identity.fields.poeCharacter, 'GGGChar');
  assert.equal(svc.state.identity.fields.level, '75');
  assert.match(html, /id="identity-level"[^>]*value="75"[^>]*readonly/);

  // Choose the other GGG character from the dropdown; level follows it.
  svc.handleChange({
    target: { dataset: { identityCharacterSelect: '1' }, value: 'PortableChar', id: '', type: '' }
  });
  html = svc.renderIdentityModal();
  assert.match(html, /<option value="PortableChar" selected>PortableChar · L50 · Warden · PoE2 · GGG<\/option>/);
  assert.match(html, /id="identity-level"[^>]*value="50"/);
  assert.equal(svc.state.identity.fields.poeCharacter, 'PortableChar');
  assert.equal(svc.state.identity.manual, true);

  await svc.submitIdentity();
  const link = calls.find(([name]) => name === 'link');
  assert.ok(link);
  assert.equal(link[1].poeCharacter, 'PortableChar');
  assert.equal(link[1].level, 50);
  assert.equal(link[1].manual, true);
  assert.equal(svc.state.linked, true);
  assert.equal(svc.state.modal, null);
});

test('Identity modal refreshes GGG status on every open and points login to the central button', async () => {
  let characterCalls = 0;
  const svc = loadServicesWindow({
    servicesStatus: async () => unlinkedStatus(),
    servicesCharacters: async () => {
      characterCalls += 1;
      return {
        ok: true,
        characters: { game: 'poe2', auto: null, active: '', roster: [] },
        login: {
          poe1: { loggedIn: false, loginRequired: true },
          poe2: { loggedIn: false, loginRequired: true }
        },
        account: '',
        status: unlinkedStatus()
      };
    },
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] })
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  await svc.loadStatus({ silent: true });
  svc.openIdentityModal();
  await tick();
  await tick();
  assert.equal(characterCalls, 1);
  let html = svc.renderIdentityModal();
  assert.doesNotMatch(html, /data-action="login-ggg"/);
  assert.doesNotMatch(html, /data-action="switch-ggg"/);
  assert.match(html, /data-action="refresh-ggg"/);

  // Reopening must re-check GGG even though an old logged-out status is cached.
  svc.state.modal = null;
  svc.openIdentityModal();
  await tick();
  await tick();
  assert.equal(characterCalls, 2);
  html = svc.renderIdentityModal();
  assert.match(html, /Log in with the GGG Login button in the Companion window to load your Path of Exile 2 characters, then Refresh characters\./);
});

test('Post new character dropdown lists GGG characters and switches the active character', async () => {
  const calls = [];
  const roster = [
    { name: 'PortableChar', level: 50, className: 'Warden', source: 'ggg', game: 'poe2', league: 'Covens', latest: false },
    { name: 'GGGChar', level: 75, className: 'Elementalist', source: 'ggg', game: 'poe2', league: 'Covens', latest: true },
    { name: 'OtherRealmChar', level: 90, className: 'Deadeye', source: 'ggg', game: 'poe1', league: 'Standard', latest: true }
  ];
  let active = '';
  const makeStatus = () =>
    linkedStatus({
      characters: { game: 'poe2', auto: { character: 'GGGChar', className: 'Elementalist', level: 75 }, active, roster },
      user: { ...linkedStatus().user, poeCharacter: active || 'GGGChar', displayName: active || 'GGGChar' },
      profile: autoProfile({ character: active || 'GGGChar', className: 'Elementalist', level: 75 })
    });
  const svc = loadServicesWindow({
    servicesStatus: async () => makeStatus(),
    servicesSelectCharacter: async (payload) => {
      calls.push(payload);
      active = payload.name === 'auto' ? '' : payload.name;
      return { ok: true, status: makeStatus() };
    },
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] })
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  await svc.loadStatus({ silent: true });
  svc.state.tab = 'post';
  let html = svc.renderPost();
  assert.match(html, /Character shown to buyers/);
  assert.match(html, /data-post-character="1"/);
  assert.match(html, /<option value="" selected>Auto — newest character: GGGChar · L75<\/option>/);
  assert.match(html, /<option value="PortableChar"[^>]*>PortableChar · L50 · Warden · PoE2 · GGG<\/option>/);
  assert.doesNotMatch(html, /OtherRealmChar/);
  assert.match(html, /characters for PoE 2/);

  // Switching the post game swaps the character list to that game's characters.
  svc.handleChange({ target: { dataset: { postField: 'game' }, value: 'poe1', id: '', type: '' } });
  html = svc.renderPost();
  assert.match(html, /<option value="" selected>Auto — newest character<\/option>/);
  assert.match(html, /<option value="OtherRealmChar"[^>]*>OtherRealmChar · L90 · Deadeye · PoE1 · GGG<\/option>/);
  assert.doesNotMatch(html, /PortableChar · L50|GGGChar · L75/);
  svc.handleChange({ target: { dataset: { postField: 'game' }, value: 'poe2', id: '', type: '' } });

  svc.handleChange({ target: { dataset: { postCharacter: '1' }, value: 'PortableChar', id: '', type: '' } });
  await tick();
  await tick();
  assert.deepEqual(plain(calls.at(-1)), { name: 'PortableChar' });
  html = svc.renderPost();
  assert.match(html, /<option value="PortableChar" selected>/);
  assert.match(html, /character <b>PortableChar<\/b>/);
});

test('GGG login clears the target realm session before opening a fresh login', async () => {
  const calls = [];
  const svc = loadServicesWindow({
    servicesStatus: async () => unlinkedStatus(),
    servicesCharacters: async () => ({ ok: true, characters: null, login: null, status: unlinkedStatus() }),
    tradeSearchLogout: async (payload) => {
      calls.push(['logout', plain(payload)]);
      return { loggedIn: false, account: '' };
    },
    tradeSearchLogin: async (payload) => {
      calls.push(['login', plain(payload)]);
    },
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] })
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.state.characters = {
    game: 'poe2',
    auto: null,
    active: '',
    roster: [
      { name: 'OldAccountChar', level: 70, className: 'Sorceress', source: 'ggg', game: 'poe2', latest: true },
      { name: 'OtherGameChar', level: 40, className: 'Warden', source: 'ggg', game: 'poe1', latest: true }
    ]
  };
  void svc.loginGgg('poe2');
  await tick();
  await tick();
  assert.equal(calls[0][0], 'logout');
  assert.deepEqual(calls[0][1], {});
  assert.equal(calls[1][0], 'login');
  assert.deepEqual(calls[1][1], { game: 'poe2' });
  // GGG characters disappear immediately; the remaining fallback entries are non-GGG.
  assert.equal(svc.state.characters.roster.some((entry) => entry.name === 'OldAccountChar'), false);
  assert.equal(svc.state.characters.roster.some((entry) => entry.name === 'OtherGameChar'), false);
  assert.equal(svc.state.gggLogin.poe2.loggedIn, false);
});

/* ---------- posting ---------- */

test('Publishing maps the draft to the backend listing payload and shows server errors', async () => {
  const calls = [];
  let createResult = null;
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] }),
    servicesCreateListing: async (payload) => {
      calls.push(['create', payload]);
      return createResult;
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  svc.state.tab = 'post';
  const postForm = svc.renderPost();
  assert.match(postForm, /id="post-game"/);
  assert.match(postForm, /id="post-league"/);
  assert.doesNotMatch(postForm, /post-region|data-post-field="region"|>Region<|Europe|\bEU\b/);
  assert.equal('region' in svc.state.postDraft, false);

  // Client validation: Boss carry has no title field; the boss target is required.
  await svc.publishListing();
  assert.equal(svc.state.postError, 'Choose a boss from the list, or pick “Other boss” and type its name.');
  assert.equal(calls.length, 0);
  assert.match(svc.renderPost(), /Choose a boss from the list/);

  // Server error is shown and the draft is kept.
  Object.assign(svc.state.postDraft, {
    target: 'The Arbiter',
    lootRule: 'carry_keeps',
    extraInfo: '',
    priceAmount: '2',
    priceCurrency: 'divine',
    spots: '2'
  });
  createResult = { ok: false, error: { code: 'listing_limit', message: 'You can have at most 5 active listings.' } };
  await svc.publishListing();
  assert.equal(svc.state.postError, 'You can have at most 5 active listings.');
  assert.equal(svc.state.postDraft.target, 'The Arbiter');
  assert.match(svc.renderPost(), /at most 5 active listings/);
  assert.equal(calls.length, 1);

  // Successful publish sends exactly the validateListingInput payload, resets and lands on My listings.
  createResult = { ok: true, listing: myListingRaw() };
  // A stale legacy draft value must never reach the payload.
  svc.state.postDraft.region = 'NA';
  await svc.publishListing();
  const payload = calls.at(-1)[1];
  assert.deepEqual(Object.keys(payload).sort(), ['category', 'description', 'details', 'game', 'league', 'priceAmount', 'priceCurrency', 'subtype', 'title']);
  assert.equal(payload.game, 'poe2');
  assert.equal(payload.league, 'Conquerors of Wraeclast');
  assert.equal(payload.category, 'carries');
  assert.equal(payload.subtype, 'boss');
  // Trial/Boss take the card title from the target dropdown; optional Extra
  // info falls back to the friendly line the Services API needs.
  assert.equal(payload.title, 'The Arbiter');
  assert.equal(payload.description, 'Message the seller for details.');
  assert.equal(payload.priceAmount, 2);
  assert.equal(payload.priceCurrency, 'divine');
  assert.equal('region' in payload, false);
  assert.deepEqual(plain(payload.details), { target: 'The Arbiter', lootRule: 'carry_keeps', spots: 2 });
  assert.equal('contactIgn' in payload, false, 'contact comes from the linked identity');
  assert.equal(svc.state.postDraft.title, '');
  assert.equal(svc.state.tab, 'my');
  assert.equal(svc.state.postError, '');
  assert.match(svc.state.notice.text, /Listing published/);

  // Bulk payload: only backend-allowed details keys, min ≤ quantity validation.
  svc.state.tab = 'post';
  Object.assign(svc.state.postDraft, { category: 'bulk', subtype: 'bulk', title: 'Exalted Orbs in bulk', description: 'In-game trade only.', bulkType: 'currency', quantity: '100', unit: 'Exalted Orb', minQuantity: '150', preview: 'Fast trade', priceAmount: '0', priceCurrency: 'free' });
  await svc.publishListing();
  assert.match(svc.state.postError, /Minimum per trade cannot be higher than the quantity/);
  svc.state.postDraft.minQuantity = '10';
  calls.length = 0;
  createResult = { ok: true, listing: myListingRaw() };
  await svc.publishListing();
  const bulkPayload = calls.at(-1)[1];
  assert.deepEqual(plain(bulkPayload.details), { bulkType: 'currency', quantity: 100, unit: 'Exalted Orb', minQuantity: 10, preview: 'Fast trade' });
  assert.equal(bulkPayload.priceCurrency, 'free');
  assert.equal(bulkPayload.priceAmount, 0);

  // Bestiary posts under the backend "beasts" bulk type with the beast unit.
  svc.state.tab = 'post';
  Object.assign(svc.state.postDraft, { category: 'bulk', subtype: 'bulk', title: 'Bestiary bulk', description: 'Beasts in bulk.', bulkType: 'beasts', quantity: '5', unit: 'Black Mórrigan', minQuantity: '', preview: '', priceAmount: '1', priceCurrency: 'divine', game: 'poe1', league: 'Standard' });
  assert.match(svc.renderPost(), /Bestiary bulk/);
  calls.length = 0;
  createResult = { ok: true, listing: myListingRaw() };
  await svc.publishListing();
  assert.deepEqual(plain(calls.at(-1)[1].details), { bulkType: 'beasts', quantity: 5, unit: 'Black Mórrigan' });
  assert.equal(calls.at(-1)[1].game, 'poe1');

  // Carries validation: spots must be 1–6; boss/trial require a loot rule; target required.
  svc.state.tab = 'post';
  Object.assign(svc.state.postDraft, { category: 'carries', subtype: 'boss', title: 'Boss run', description: 'Desc', target: '', spots: '2', lootRule: 'your_loot' });
  await svc.publishListing();
  assert.match(svc.state.postError, /Choose a boss from the list/);
  svc.state.postDraft.target = 'The Arbiter';
  svc.state.postDraft.spots = '9';
  await svc.publishListing();
  assert.match(svc.state.postError, /between 1 and 6 open spots/);
  svc.state.postDraft.spots = '2';
  svc.state.postDraft.lootRule = 'nonsense';
  await svc.publishListing();
  assert.match(svc.state.postError, /Choose a loot rule/);

  // Unlinked publish opens the identity modal instead of calling IPC.
  svc.applyStatusPayload(unlinkedStatus());
  calls.length = 0;
  svc.state.postDraft.target = 'The Arbiter';
  svc.state.postDraft.lootRule = 'your_loot';
  svc.state.postDraft.spots = '2';
  await svc.publishListing();
  assert.equal(svc.state.modal.type, 'identity');
  assert.equal(calls.length, 0);
});

test('Post new opens the selected left category and starts a fresh draft only when the type changes', () => {
  const svc = loadServicesWindow({});
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  const click = (dataset) =>
    svc.handleClick({
      target: { closest: (selector) => (selector === '[data-action]' ? { dataset } : null) }
    });

  // All services -> Boss carry (the first Carries subtype).
  click({ action: 'tab', tab: 'post' });
  assert.equal(svc.state.tab, 'post');
  assert.equal(svc.state.postDraft.category, 'carries');
  assert.equal(svc.state.postDraft.subtype, 'boss');
  assert.equal(svc.state.postDraft.lootRule, 'carry_keeps');

  // A leaf row in the sidebar (Trial carry) opens Trial carry — not Boss carry.
  click({ action: 'subtype', category: 'carries', subtype: 'trial' });
  assert.equal(svc.state.tab, 'board');
  assert.equal(svc.state.category, 'carries');
  assert.equal(svc.state.subtype, 'trial');
  svc.state.postDraft.title = 'Old boss draft';
  svc.state.postDraft.extraInfo = 'old extra';
  click({ action: 'tab', tab: 'post' });
  assert.equal(svc.state.tab, 'post');
  assert.equal(svc.state.postDraft.category, 'carries');
  assert.equal(svc.state.postDraft.subtype, 'trial');
  // Switching type starts clean (and the Trial/Boss loot default applies).
  assert.equal(svc.state.postDraft.title, '');
  assert.equal(svc.state.postDraft.extraInfo, '');
  assert.equal(svc.state.postDraft.lootRule, 'carry_keeps');

  // Opening Post new for the same type keeps the draft in progress.
  Object.assign(svc.state.postDraft, {
    target: 'Trial of the Sekhemas — all 8 points',
    extraInfo: 'Keep me'
  });
  click({ action: 'tab', tab: 'post' });
  assert.equal(svc.state.postDraft.target, 'Trial of the Sekhemas — all 8 points');
  assert.equal(svc.state.postDraft.extraInfo, 'Keep me');

  // Bulk leaf opens Bulk exchange; All services falls back to Boss carry.
  click({ action: 'subtype', category: 'bulk', subtype: 'bulk' });
  click({ action: 'tab', tab: 'post' });
  assert.equal(svc.state.postDraft.category, 'bulk');
  assert.equal(svc.state.postDraft.subtype, 'bulk');
  click({ action: 'category', category: 'all' });
  click({ action: 'tab', tab: 'post' });
  assert.equal(svc.state.postDraft.category, 'carries');
  assert.equal(svc.state.postDraft.subtype, 'boss');

  // Opening the Services window directly on the post tab with a category maps it too.
  svc.applyPayload({ tab: 'post', category: 'carries', subtype: 'trial' });
  assert.equal(svc.state.postDraft.category, 'carries');
  assert.equal(svc.state.postDraft.subtype, 'trial');
});

test('Trial and Boss carries drop Listing, use the target as title, default loot to carry keeps loot, and put price in Details', () => {
  const svc = loadServicesWindow({});
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  svc.state.postDraft = {
    ...svc.defaultPostDraft(),
    category: 'carries',
    subtype: 'boss',
    target: 'The Arbiter',
    extraInfo: '',
    lootRule: 'carry_keeps'
  };
  const html = svc.renderPost();
  // No Listing block (no Title/Description inputs) for Trial/Boss.
  assert.doesNotMatch(html, /id="post-title"|id="post-description"/);
  assert.doesNotMatch(html, /Listing<\/h2>/);
  assert.match(html, /id="post-target"/);
  assert.match(html, /id="post-lootRule"/);
  assert.match(html, /<option value="carry_keeps" selected>Carry keeps loot<\/option>/);
  assert.match(html, /id="post-spots"/);
  assert.match(html, /id="post-extraInfo"/);
  // Price + Currency sit inside the renamed Details card; Game & league is separate.
  const detailsHtml = html.slice(html.indexOf('Details</h2>'), html.indexOf('Game &amp; league'));
  assert.match(detailsHtml, /id="post-extraInfo"/);
  assert.match(detailsHtml, /id="post-priceAmount"/);
  assert.match(detailsHtml, /id="post-priceCurrency"/);
  const gameHtml = html.slice(html.indexOf('Game &amp; league'));
  assert.doesNotMatch(gameHtml, /id="post-priceAmount"|id="post-priceCurrency"/);
  // Publish is in the right preview pane under the preview card; only Reset stays in the form.
  const formHtml = html.slice(html.indexOf('id="post-form"'), html.indexOf('</form>'));
  assert.doesNotMatch(formHtml, /data-action="publish-listing"/);
  assert.match(formHtml, /data-action="reset-post"/);
  const asideHtml = html.slice(html.indexOf('<aside class="svc-preview-pane">'));
  assert.ok(asideHtml.indexOf('svc-card-preview') >= 0);
  assert.ok(asideHtml.indexOf('data-action="publish-listing"') > asideHtml.indexOf('svc-card-preview'));
  assert.match(asideHtml, /class="svc-btn svc-btn-publish"[^>]*data-action="publish-listing"/);
  assert.match(asideHtml, /Publish listing/);

  // Card title comes from the chosen target; Extra info is the description and
  // blank Extra info uses the friendly line.
  assert.equal(svc.postDraftListing().title, 'The Arbiter');
  assert.equal(svc.postDraftListing().description, 'Message the seller for details.');
  const previewHtml = svc.renderListingCard(svc.postDraftListing(), { preview: true });
  assert.match(previewHtml, /class="svc-title">The Arbiter</);
  assert.doesNotMatch(previewHtml, /<b>Target<\/b>/);
  assert.match(previewHtml, /Carry keeps loot/);
  svc.state.postDraft.extraInfo = 'Fast kill, bring your own maps.';
  assert.equal(svc.postDraftListing().description, 'Fast kill, bring your own maps.');
  assert.equal(svc.validatePostDraft(), '');
  const payload = svc.postPayload();
  assert.equal(payload.title, 'The Arbiter');
  assert.equal(payload.description, 'Fast kill, bring your own maps.');
  assert.deepEqual(plain(payload.details), { target: 'The Arbiter', lootRule: 'carry_keeps', spots: 2 });
});

test('Leveling, Map, Challenges and Other keep Title + Details + spots + price, without Description or Loot rule', () => {
  const svc = loadServicesWindow({});
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  const targets = {
    leveling: 'Act 1–3 campaign',
    map: 'T15–T16 waystones',
    challenges: '38/40 challenges',
    other: 'Campaign rush'
  };
  for (const subtype of ['leveling', 'map', 'challenges', 'other']) {
    svc.state.postDraft = {
      ...svc.defaultPostDraft(),
      category: 'carries',
      subtype,
      title: '',
      target: '',
      extraInfo: '',
      spots: '2'
    };
    const html = svc.renderPost();
    assert.match(html, /id="post-title"/, `${subtype} keeps a Title input`);
    assert.doesNotMatch(html, /id="post-description"/, `${subtype} has no Description input`);
    assert.doesNotMatch(html, /id="post-lootRule"/, `${subtype} has no Loot rule`);
    assert.match(html, /id="post-extraInfo"/);
    assert.match(html, /id="post-spots"/);
    const detailsHtml = html.slice(html.indexOf('Details</h2>'), html.indexOf('Game &amp; league'));
    assert.match(detailsHtml, /id="post-priceAmount"/, `${subtype} price is inside Details`);
    assert.match(detailsHtml, /id="post-extraInfo"/);
    if (subtype === 'leveling') assert.match(html, /Level range or content/);
    if (subtype === 'map') assert.match(html, /Map \/ waystone target/);
    if (subtype === 'challenges') assert.match(html, /Challenge count/);
    if (subtype === 'other') assert.match(html, /Other details/);

    // Target set but no Title -> the Title is required for these subtypes.
    svc.state.postDraft.target = targets[subtype];
    assert.equal(svc.validatePostDraft(), 'Give the listing a title.');
    svc.state.postDraft.title = 'My carry';
    assert.equal(svc.validatePostDraft(), '');
    // Blank Extra info falls back to the friendly description line.
    assert.equal(svc.validatePostDraft(), '');
    assert.equal(svc.postDraftListing().description, 'Message the seller for details.');
    svc.state.postDraft.extraInfo = 'Bring your own maps';
    assert.equal(svc.validatePostDraft(), '');
    const payload = svc.postPayload();
    assert.equal(payload.title, 'My carry');
    assert.equal(payload.description, 'Bring your own maps');
    assert.deepEqual(plain(payload.details), {
      target: targets[subtype],
      lootRule: 'not_applicable',
      spots: 2
    });
  }
});

test('Bulk keeps its details and price inside them with optional title/description fallbacks; Crafting keeps its fields', () => {
  const svc = loadServicesWindow({});
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.state.postDraft = {
    ...svc.defaultPostDraft(),
    category: 'bulk',
    subtype: 'bulk',
    title: '',
    description: '',
    bulkType: 'currency',
    quantity: '100',
    unit: 'Exalted Orb',
    minQuantity: '',
    preview: '',
    priceAmount: '12',
    priceCurrency: 'divine'
  };
  const html = svc.renderPost();
  assert.match(html, /id="post-title"/);
  assert.match(html, /id="post-description"/);
  assert.match(html, /optional · defaults to Bulk item · max 80/);
  const detailsHtml = html.slice(html.indexOf('Bulk exchange details</h2>'), html.indexOf('Game &amp; league'));
  assert.match(detailsHtml, /id="post-bulkType"/);
  assert.match(detailsHtml, /id="post-quantity"/);
  assert.match(detailsHtml, /id="post-preview"/);
  assert.match(detailsHtml, /id="post-priceAmount"/);
  assert.match(detailsHtml, /id="post-priceCurrency"/);
  assert.doesNotMatch(html.slice(html.indexOf('Game &amp; league')), /id="post-priceAmount"/);

  // Both Title and Description may be blank; Bulk item and the friendly line fill in.
  assert.equal(svc.validatePostDraft(), '');
  let listing = svc.postDraftListing();
  assert.equal(listing.title, 'Exalted Orb');
  assert.equal(listing.description, 'Message the seller for details.');
  let payload = svc.postPayload();
  assert.equal(payload.title, 'Exalted Orb');
  assert.equal(payload.description, 'Message the seller for details.');
  assert.equal(payload.priceAmount, 12);
  assert.equal(payload.priceCurrency, 'divine');
  assert.deepEqual(plain(payload.details), { bulkType: 'currency', quantity: 100, unit: 'Exalted Orb' });

  // Listing notes fill a blank Description; an explicit Description wins.
  svc.state.postDraft.preview = 'Trade in game, no account access.';
  assert.equal(svc.postDraftListing().description, 'Trade in game, no account access.');
  svc.state.postDraft.description = 'Stack of 100 Exalted Orbs.';
  assert.equal(svc.postDraftListing().description, 'Stack of 100 Exalted Orbs.');
  svc.state.postDraft.title = 'Bulk Exalted Orbs';
  assert.equal(svc.postPayload().title, 'Bulk Exalted Orbs');
  svc.state.postDraft.title = 'x'.repeat(81);
  assert.match(svc.validatePostDraft(), /Title must be 80/);

  // Crafting keeps its current fields; price now lives inside Crafting services details.
  svc.state.postDraft = {
    ...svc.defaultPostDraft(),
    category: 'crafting',
    subtype: 'crafting',
    title: '',
    description: '',
    craft: '+2 skill amulet',
    collateral: 'seller',
    materials: 'buyer',
    item: '',
    priceAmount: '5',
    priceCurrency: 'divine'
  };
  const craftHtml = svc.renderPost();
  assert.match(craftHtml, /id="post-title"/);
  assert.match(craftHtml, /id="post-description"/);
  const craftDetails = craftHtml.slice(craftHtml.indexOf('Crafting services details</h2>'), craftHtml.indexOf('Game &amp; league'));
  assert.match(craftDetails, /id="post-craft"/);
  assert.match(craftDetails, /id="post-collateral"/);
  assert.match(craftDetails, /id="post-materials"/);
  assert.match(craftDetails, /id="post-item"/);
  assert.match(craftDetails, /id="post-priceAmount"/);
  assert.equal(svc.validatePostDraft(), 'Give the listing a title.');
  svc.state.postDraft.title = 'Amulet craft';
  assert.equal(svc.validatePostDraft(), 'Add a short description so buyers know what to expect.');
  svc.state.postDraft.description = 'Fast craft, collateral ready.';
  assert.equal(svc.validatePostDraft(), '');
  const craftPayload = svc.postPayload();
  assert.equal(craftPayload.title, 'Amulet craft');
  assert.equal(craftPayload.description, 'Fast craft, collateral ready.');
  assert.equal(craftPayload.details.craft, '+2 skill amulet');
});

test('Post new labels, sidebar online row, empty-state plus icon and matte green publish button', () => {
  const js = read('src/renderer/js/services-window.js');
  const css = read('src/renderer/styles/services.css');
  const menu = renderServicesMenu();
  assert.doesNotMatch(js, /Post a service/);
  assert.match(js, /tab\('post', 'Post new'\)/);
  assert.match(js, /Post new/);
  assert.match(menu, /Post new/);
  assert.doesNotMatch(menu, /Post a service/);

  const svc = loadServicesWindow({});
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  const sidebar = svc.renderSidebar();
  assert.match(sidebar, /Services online/);
  assert.doesNotMatch(sidebar, /services\.nyxih\.com/);
  assert.match(sidebar, /Client\.txt connected/);
  svc.state.tab = 'post';
  const post = svc.renderPost();
  assert.match(post, /Game &amp; league/);
  assert.doesNotMatch(post, /Game, price/);
  assert.match(post, /svc-btn-publish/);

  // Empty-state action icons were inheriting `.services-empty .icon` (brass +
  // 28px) and disappearing on primary buttons; scope the empty-state icon to
  // direct children and make button icons use the button text color.
  assert.match(css, /\.services-empty > \.icon \{/);
  assert.doesNotMatch(css, /\.services-empty \.icon \{/);
  assert.match(css, /\.services-empty \.svc-btn \.icon \{ width: 14px; height: 14px; color: currentColor; \}/);
  assert.match(css, /\.svc-btn \.icon \{ width: 14px; height: 14px; color: currentColor; \}/);
  assert.match(css, /\.svc-btn-primary \.icon \{ color: currentColor; \}/);
  assert.match(css, /\.svc-btn-publish \{[\s\S]*?height: 46px;[\s\S]*?background: #4c7659;/);
  assert.match(css, /\.svc-btn-publish \.icon \{[\s\S]*?color: currentColor;/);
});

/* ---------- my listings ---------- */

test('My listings pause/resume, bump, spots and delete go through IPC with server errors shown', async () => {
  const calls = [];
  let myListings = [myListingRaw()];
  let bumpResult = { ok: false, error: { code: 'bump_cooldown', message: 'You can bump a listing once per hour.' } };
  let pauseResult = null;
  let spotsResult = null;
  let deleteResult = { ok: true };
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [], total: 0, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: myListings }),
    servicesBumpListing: async (id) => {
      calls.push(['bump', id]);
      return bumpResult;
    },
    servicesPauseListing: async (id, paused) => {
      calls.push(['pause', id, paused]);
      return pauseResult;
    },
    servicesSetListingSpots: async (id, spots) => {
      calls.push(['spots', id, spots]);
      return spotsResult;
    },
    servicesDeleteListing: async (id) => {
      calls.push(['delete', id]);
      return deleteResult;
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  await svc.loadMyListings({ silent: true });

  let html = svc.renderMyListings();
  assert.match(html, /T16 Waystone carry — 5 runs/);
  assert.match(html, /Open/);
  assert.match(html, /2 open spots/);
  assert.match(html, /data-action="edit-spots" data-listing="lst_own"/);
  assert.match(html, /data-action="bump-listing"/);
  assert.match(html, /data-action="pause-listing"/);
  assert.match(html, /data-action="delete-listing"/);
  assert.match(html, /data-action="bump-listing"[^>]*>Bump/);
  assert.match(html, />Pause</);
  assert.match(html, /server-enforced/);

  // Bump cooldown error from the server is shown.
  await svc.bumpListing('lst_own');
  assert.deepEqual(plain(calls.at(-1)), ['bump', 'lst_own']);
  assert.equal(svc.state.notice.kind, 'error');
  assert.match(svc.state.notice.text, /once per hour/);
  assert.match(svc.renderBanners(), /once per hour/);
  svc.flushTimers();

  // Pause → IPC(id, true), list refreshes to Paused with Resume.
  pauseResult = { ok: true, listing: { ...myListingRaw(), status: 'paused' } };
  myListings = [myListingRaw({ status: 'paused' })];
  await svc.togglePauseListing('lst_own');
  assert.deepEqual(plain(calls.at(-1)), ['pause', 'lst_own', true]);
  assert.match(svc.state.notice.text, /Listing paused/);
  html = svc.renderMyListings();
  assert.match(html, /Paused/);
  assert.match(html, /Resume/);
  svc.flushTimers();

  // Resume → IPC(id, false).
  pauseResult = { ok: true, listing: myListingRaw() };
  myListings = [myListingRaw()];
  await svc.togglePauseListing('lst_own');
  assert.deepEqual(plain(calls.at(-1)), ['pause', 'lst_own', false]);
  assert.match(svc.state.notice.text, /Listing resumed/);
  svc.flushTimers();

  // Pause error from the server stays visible.
  pauseResult = { ok: false, error: { code: 'listing_not_open', message: 'Listing is not open.' } };
  await svc.togglePauseListing('lst_own');
  assert.equal(svc.state.notice.kind, 'error');
  assert.match(svc.state.notice.text, /Listing is not open/);
  svc.flushTimers();

  // Edit spots: modal uses backend timestamp state and calls servicesSetListingSpots.
  svc.openSpotsModal('lst_own');
  html = svc.renderSpotsModal();
  assert.match(html, /id="spots-value"/);
  assert.match(html, /Open-spot sync|Auto-sync/);
  assert.doesNotMatch(html, /Preview join|Preview leave/);
  assert.match(html, /data-action="save-spots"/);
  svc.state.spotsDraft.value = '4';
  spotsResult = { ok: false, error: { code: 'invalid_request', message: 'details.spots must be an integer from 0 to 6' } };
  await svc.saveSpots();
  assert.deepEqual(plain(calls.at(-1)), ['spots', 'lst_own', 4]);
  assert.match(svc.state.spotsError, /integer from 0 to 6/);
  assert.match(svc.renderSpotsModal(), /integer from 0 to 6/);
  spotsResult = { ok: true, listing: myListingRaw({ details: { target: 'T16 Waystones (5 runs)', lootRule: 'not_applicable', spots: 4 } }) };
  myListings = [myListingRaw({ details: { target: 'T16 Waystones (5 runs)', lootRule: 'not_applicable', spots: 4 } })];
  await svc.saveSpots();
  assert.equal(svc.state.modal, null);
  assert.match(svc.state.notice.text, /Open spots updated to 4/);
  assert.equal(svc.state.myListings[0].details.spots, 4);
  svc.flushTimers();

  // Delete needs an inline confirmation, then calls servicesDeleteListing.
  svc.state.deleteConfirm = '';
  const deleteClick = { dataset: { action: 'delete-listing', listing: 'lst_own' } };
  await svc.handleClick({ target: { closest: (selector) => (selector === '[data-action]' ? deleteClick : null) } });
  assert.equal(svc.state.deleteConfirm, 'lst_own');
  assert.match(svc.renderMyListings(), /Delete “T16 Waystone carry — 5 runs”\?/);
  assert.equal(calls.some(([name]) => name === 'delete'), false);
  myListings = [];
  await svc.deleteListing('lst_own');
  assert.deepEqual(plain(calls.at(-1)), ['delete', 'lst_own']);
  assert.equal(svc.state.myListings.length, 0);
  assert.match(svc.state.notice.text, /Listing deleted/);
  svc.flushTimers();

  // Delete error from the server is shown.
  myListings = [myListingRaw()];
  await svc.loadMyListings({ silent: true });
  deleteResult = { ok: false, error: { code: 'not_found', message: 'Listing not found.' } };
  await svc.deleteListing('lst_own');
  assert.equal(svc.state.notice.kind, 'error');
  assert.match(svc.state.notice.text, /Listing not found/);
  svc.flushTimers();

  // Expired listings are not bumpable/pausable and say so.
  myListings = [myListingRaw({ status: 'expired', expiresAt: nowSec() - 60 })];
  await svc.loadMyListings({ silent: true });
  html = svc.renderMyListings();
  assert.match(html, /Expired/);
  assert.match(html, /has expired and is no longer on the board/);
  assert.doesNotMatch(html, /data-action="bump-listing"/);
  assert.doesNotMatch(html, /data-action="pause-listing"/);
  assert.match(html, /data-action="delete-listing"/);
});

/* ---------- reviews / report ---------- */

test('Reviews modal fetches live reviews; reports submit through IPC with server errors shown', async () => {
  const calls = [];
  let reportResult = { ok: true };
  let reviewsResult = null;
  const svc = loadServicesWindow({
    servicesStatus: async () => linkedStatus(),
    servicesBoard: async () => ({ ok: true, listings: [listingRaw()], total: 1, fetchedAt: Date.now() }),
    servicesRequests: async () => ({ ok: true, requests: [] }),
    servicesMyListings: async () => ({ ok: true, listings: [] }),
    servicesReviews: async (sellerId) => {
      calls.push(['reviews', sellerId]);
      return reviewsResult;
    },
    servicesReport: async (payload) => {
      calls.push(['report', payload]);
      return reportResult;
    }
  });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  await svc.loadBoard({ silent: true });

  // Reviews modal: loading, live data, empty/error states.
  reviewsResult = {
    ok: true,
    seller: { id: 'usr_other', displayName: 'VaalBossRuns' },
    summary: { positive: 2, negative: 0, completedRequests: 3 },
    reviews: [
      { id: 'rev_1', value: 1, body: 'Clean Arbiter kill.', createdAt: nowSec() - 3600, buyerCharacter: 'Astra' },
      { id: 'rev_2', value: -1, body: '', createdAt: nowSec() - 86400, buyerCharacter: 'Tane' }
    ]
  };
  svc.openReviews('usr_other');
  assert.deepEqual(plain(calls.at(-1)), ['reviews', 'usr_other']);
  assert.match(svc.renderReviewsModal(), /Loading reviews/);
  await tick();
  let html = svc.renderReviewsModal();
  assert.match(html, /VaalBossRuns/);
  assert.match(html, /2 good · 0 bad · 3 completed Nyxih requests/);
  assert.match(html, /Clean Arbiter kill\./);
  assert.match(html, /No written review\./);
  assert.match(html, /Tane/);
  svc.closeModal();

  reviewsResult = { ok: false, error: { code: 'not_found', message: 'Seller not found.' } };
  svc.openReviews('usr_missing');
  await tick();
  assert.match(svc.renderReviewsModal(), /Seller not found\./);
  assert.match(svc.renderReviewsModal(), /data-action="retry-reviews"/);
  svc.closeModal();

  // Report modal: submit maps to servicesReport, success closes and confirms.
  svc.openReport('lst_other');
  assert.equal(svc.state.modal.type, 'report');
  html = svc.renderReportModal();
  assert.match(html, /Report listing/);
  assert.match(html, /data-action="submit-report"/);
  assert.doesNotMatch(html, /Preview mode only shows the flow/);
  svc.state.report.reason = 'fake_listing';
  svc.state.report.note = 'Looks like a duplicate posting.';
  await svc.submitReport();
  assert.deepEqual(plain(calls.at(-1)), ['report', { targetType: 'listing', targetId: 'lst_other', reason: 'fake_listing', note: 'Looks like a duplicate posting.' }]);
  assert.equal(svc.state.modal, null);
  assert.match(svc.state.notice.text, /Report submitted to moderation/);
  svc.flushTimers();

  // Server error stays in the report modal.
  reportResult = { ok: false, error: { code: 'rate_limited', message: 'Too many reports — try again later.' } };
  svc.openReport('lst_other');
  svc.state.report.note = 'again';
  await svc.submitReport();
  assert.equal(svc.state.modal.type, 'report');
  assert.match(svc.state.report.error, /Too many reports/);
  assert.match(svc.renderReportModal(), /Too many reports/);
  svc.closeModal();

  // Unlinked report opens the identity modal.
  svc.applyStatusPayload(unlinkedStatus());
  calls.length = 0;
  svc.openReport('lst_other');
  assert.equal(svc.state.modal.type, 'identity');
  assert.equal(calls.length, 0);
});

/* ---------- incoming popup renderer ---------- */

test('Incoming popup stays a standalone bottom-centre live popup: no Services modal, no demo/reset path, copy fallback notice', async () => {
  class FakeNode {
    constructor(tag) {
      this.tag = tag;
      this.className = '';
      this.textContent = '';
      this.dataset = {};
      this.attrs = {};
      this.children = [];
      this.disabled = false;
      this.src = '';
    }
    append(...nodes) {
      for (const node of nodes) this.children.push(node);
    }
    replaceChildren(...nodes) {
      this.children = [...nodes];
    }
    setAttribute(key, value) {
      this.attrs[key] = String(value);
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children || []) {
          if (child.tag === selector) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    closest(selector) {
      if (selector === '[data-action]' && this.dataset.action) return this;
      return null;
    }
  }
  const flatten = (node) => [node.textContent || '', ...(node.children || []).map(flatten)].join(' ').replace(/\s+/g, ' ').trim();
  const root = new FakeNode('div');
  root.id = 'incoming-root';
  const listeners = {};
  const documentStub = {
    createElement: (tag) => new FakeNode(tag),
    getElementById: (id) => (id === 'incoming-root' ? root : null),
    addEventListener: (type, fn) => {
      (listeners[type] = listeners[type] || []).push(fn);
    }
  };
  const actionCalls = [];
  let actionResult = null;
  let dataListener = null;
  let liveState = null;
  const windowRef = {
    nyxih: {
      onIncomingRequest: (cb) => {
        dataListener = cb;
      },
      incomingRequestState: async () => liveState,
      incomingRequestAction: async (payload) => {
        actionCalls.push(payload);
        return actionResult;
      }
    }
  };
  const sandbox = { console, window: windowRef, document: documentStub };
  vm.createContext(sandbox);
  vm.runInContext(read('src/renderer/js/incoming-request.js'), sandbox, { filename: 'incoming-request.js' });
  await tick();

  // No live request → small empty state, no fake sample.
  assert.match(flatten(root), /No active request/);
  assert.equal(root.querySelectorAll('button').some((button) => button.dataset.action === 'invite'), false);

  // Live popup data from main.
  dataListener({ buyerCharacter: 'Astra', listingTitle: 'T16 Waystone carry — 5 runs', displayPrice: '30 Chaos', status: 'pending', code: 'NX-LIVE9999' });
  let text = flatten(root);
  assert.match(text, /New request/);
  assert.match(text, /@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"/);
  const rule = root.children[0].children.find((node) => node.tag === 'img');
  assert.equal(rule.className, 'brand-rule incoming-rule');
  assert.equal(rule.src, './assets/div.png');
  let buttons = root.querySelectorAll('button');
  const invite = buttons.find((button) => button.dataset.action === 'invite');
  const decline = buttons.find((button) => button.dataset.action === 'decline');
  assert.ok(invite && decline);
  assert.equal(invite.textContent, 'Invite');
  assert.equal(decline.textContent, 'Decline');

  // Invite with copy fallback → visible notice, buttons disabled, one IPC call.
  actionResult = {
    ok: true,
    action: 'invite',
    gameAction: { attempted: true, ok: false, copied: true, text: '/invite Astra' },
    notice: 'Copied to clipboard — paste in game.'
  };
  await listeners.click[0]({ target: invite });
  await tick();
  assert.deepEqual(plain(actionCalls), [{ action: 'invite' }]);
  text = flatten(root);
  assert.match(text, /Copied to clipboard — paste in game\./);
  buttons = root.querySelectorAll('button');
  const inviteAfter = buttons.find((button) => button.dataset.action === 'invite');
  assert.equal(inviteAfter.disabled, true);
  const closeAfter = buttons.find((button) => button.dataset.action === 'close');
  assert.equal(closeAfter.disabled, false, 'close stays available while the fallback notice is shown');

  // Server error → message shown, buttons re-enabled, popup stays open.
  dataListener({ buyerCharacter: 'Astra', listingTitle: 'T16 Waystone carry — 5 runs', displayPrice: '30 Chaos', status: 'pending' });
  actionResult = { ok: false, error: { code: 'invalid_state', message: 'Accept the request before inviting the buyer.' } };
  buttons = root.querySelectorAll('button');
  const decline2 = buttons.find((button) => button.dataset.action === 'decline');
  await listeners.click[0]({ target: decline2 });
  await tick();
  assert.deepEqual(plain(actionCalls.at(-1)), { action: 'decline' });
  text = flatten(root);
  assert.match(text, /Accept the request before inviting the buyer\./);
  buttons = root.querySelectorAll('button');
  assert.equal(buttons.find((button) => button.dataset.action === 'decline').disabled, false);
  assert.equal(buttons.find((button) => button.dataset.action === 'invite').disabled, false);

  // Closing sends the close action; null data → empty state again.
  actionResult = { ok: true, action: 'close' };
  await listeners.click[0]({ target: buttons.find((button) => button.dataset.action === 'close') });
  await tick();
  assert.deepEqual(plain(actionCalls.at(-1)), { action: 'close' });
  assert.match(flatten(root), /No active request/);
  dataListener(null);
  assert.match(flatten(root), /No active request/);
});

test('Typing in the post form updates only the live preview card, never re-renders the input (100 -> 001 caret regression)', () => {
  const js = read('src/renderer/js/services-window.js');
  // The post-field input branch (price "100" turning into "001" when the caret
  // jumped) must update only the preview card, not rebuild the form DOM.
  const inputFn = js.slice(js.indexOf('function handleInput'), js.indexOf('function handleChange'));
  const postBranch = inputFn.slice(inputFn.indexOf('target.dataset.postField'), inputFn.indexOf('target.dataset.reviewField'));
  assert.match(postBranch, /updatePostPreview\(\)/);
  assert.doesNotMatch(postBranch, /render\s*\(/);

  const svc = loadServicesWindow({});
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.handleInput({ target: { dataset: { postField: 'priceAmount' }, value: '100' } });
  assert.equal(svc.state.postDraft.priceAmount, '100');
  svc.handleInput({ target: { dataset: { postField: 'priceAmount' }, value: '1000' } });
  assert.equal(svc.state.postDraft.priceAmount, '1000');
  // The live preview reflects the draft without touching the input value.
  const previewHtml = svc.renderListingCard(svc.postDraftListing(), { preview: true });
  assert.match(previewHtml, /svc-card-preview/);
  assert.match(previewHtml, /Your card/);
  assert.match(previewHtml, /1000/);
});

/* ---------- bulk picker (retained from the preview implementation) ---------- */

test('Bulk picker ranks, searches and counts Bestiary beasts supplied through meta', () => {
  const svc = loadServicesWindow(undefined);
  const card = { id: 'a-chilling-wind', name: 'A Chilling Wind', icon: 'nyxih-icon://card' };
  const poe1 = bulkBeasts.mergeBeastBulkItems('poe1', [...BULK_CURRENCIES, card]);
  svc.state.meta = { bulkItems: { poe1, poe2: BULK_CURRENCIES } };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  const draft = () => svc.state.postDraft;

  // Display order: currency tier first, beasts in the second tier (alphabetical), cards last.
  const display = svc.bulkDisplayItems('poe1');
  const chaosAt = display.findIndex((item) => item.id === 'chaos');
  const firstBeastAt = display.findIndex((item) => svc.bulkItemIsBeast(item));
  const cardAt = display.findIndex((item) => item.id === 'a-chilling-wind');
  assert.ok(chaosAt >= 0 && firstBeastAt > chaosAt, 'beasts sit behind the top currency tier');
  assert.ok(cardAt > firstBeastAt, 'beasts are not buried behind all 600+ later items');
  const beastNames = Array.from(display.filter((item) => svc.bulkItemIsBeast(item)).map((item) => item.name));
  assert.equal(beastNames.length, 51);
  assert.deepEqual(beastNames, [...beastNames].sort((a, b) => a.localeCompare(b)), 'beasts stay alphabetical inside their rank');
  assert.equal(beastNames[0], 'Black Mórrigan');

  // Search: group match (`beast`), kind match (`beasts`), plus name and id.
  svc.state.bulkSearch = 'beast';
  const matches = svc.bulkPickerMatches(draft());
  assert.equal(matches.length, 51, 'typing beast shows all 51 Beasts');
  assert.ok(matches.every((item) => item.kind === 'beast' && item.group === 'Beasts'));
  svc.state.bulkSearch = 'Beasts';
  assert.equal(svc.bulkPickerMatches(draft()).length, 51);
  const farric = bulkBeasts.POE1_BEAST_BULK_ITEMS.filter((beast) => beast.name.toLowerCase().includes('farric')).length;
  svc.state.bulkSearch = 'farric';
  assert.equal(svc.bulkPickerMatches(draft()).length, farric);
  svc.state.bulkSearch = 'farrul-first-of-the-plains';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(draft()).map((item) => item.name)), ['Farrul, First of the Plains']);
  svc.state.bulkSearch = 'first of the deep';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(draft()).map((item) => item.name)), ['Craiceann, First of the Deep']);
  svc.state.bulkSearch = 'exalted';
  assert.deepEqual(Array.from(svc.bulkPickerMatches(draft()).map((item) => item.name)), ['Exalted Orb']);
  svc.state.bulkSearch = '';
  assert.equal(svc.bulkPickerMatches(draft()).length, 54);
  svc.state.postDraft.bulkType = 'beasts';
  assert.equal(svc.bulkPickerMatches(draft()).length, 51, 'Bulk type Beasts shows the whole Bestiary list');
  svc.state.postDraft.bulkType = 'currency';

  // Count label: beasts included, no "with icons" wording.
  assert.equal(svc.bulkCountLabel(draft()), '54 of 54 shown · 54 bulk items · 51 beasts');
  svc.state.bulkSearch = 'beast';
  assert.equal(svc.bulkCountLabel(draft()), '51 of 51 shown · 54 bulk items · 51 beasts');
  assert.doesNotMatch(svc.bulkCountLabel(draft()), /with icons/);
  svc.state.bulkSearch = '';

  // Grid cards expose kind/group and use the relative beast asset.
  svc.state.bulkSearch = 'beast';
  const grid = svc.bulkGridMarkup(draft());
  assert.match(grid, /data-item-kind="beast"/);
  assert.match(grid, /data-item-group="Beasts"/);
  assert.match(grid, /src="\.\/assets\/beast\.svg"/);
  svc.state.bulkSearch = '';
  svc.state.postDraft.unit = 'Farric Tiger Alpha';
  svc.state.postDraft.bulkItemId = 'farric-tiger-alpha';
  const beastPicker = svc.renderBulkItemPicker(draft());
  assert.match(beastPicker, /Bestiary beast/);
  assert.match(beastPicker, /generic beast icon/);
  assert.match(beastPicker, /src="\.\/assets\/beast\.svg"/);
  assert.doesNotMatch(beastPicker, /come from the trade item data/);
  svc.state.postDraft.unit = 'Exalted Orb';
  svc.state.postDraft.bulkItemId = 'exalted';
  const currencyPicker = svc.renderBulkItemPicker(draft());
  assert.match(currencyPicker, /come from the trade item data/);
  assert.doesNotMatch(currencyPicker, /Bestiary beast/);

  // Open picker: placeholder advertises Beast for PoE1, and PoE2 stays Rune-only.
  svc.state.postDraft.unit = '';
  svc.state.postDraft.bulkItemId = '';
  svc.state.bulkPickerOpen = true;
  const poe1Open = svc.renderBulkItemPicker(draft());
  assert.match(poe1Open, /placeholder="Search 54 bulk items — Exalted, Waystone, Beast…"/);
  assert.match(poe1Open, /try “beast”/);
  assert.match(poe1Open, /data-action="bulk-show-beasts"/);
  assert.match(poe1Open, /Show Beasts \(51\)/);
  svc.state.postDraft.game = 'poe2';
  const poe2Open = svc.renderBulkItemPicker(draft());
  assert.match(poe2Open, /placeholder="Search 2 bulk items — Exalted, Waystone, Rune…"/);
  assert.doesNotMatch(poe2Open, /Beast/);
  assert.equal(svc.beastBulkCount('poe2'), 0);
});

test('Show Beasts shortcut filters the open bulk picker to all Bestiary beasts', () => {
  const svc = loadServicesWindow(undefined);
  svc.state.meta = {
    bulkItems: {
      poe1: bulkBeasts.mergeBeastBulkItems('poe1', BULK_CURRENCIES),
      poe2: BULK_CURRENCIES
    }
  };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  svc.state.bulkPickerOpen = true;
  svc.state.bulkSearch = '';
  const target = { dataset: { action: 'bulk-show-beasts' } };
  svc.handleClick({
    target: { closest: (selector) => (selector === '[data-action]' ? target : null) }
  });
  assert.equal(svc.state.bulkSearch, 'beasts');
  assert.equal(svc.state.bulkPickerOpen, true);
  assert.equal(svc.bulkPickerMatches(svc.state.postDraft).length, 51);
  const picker = svc.renderBulkItemPicker(svc.state.postDraft);
  assert.match(picker, /value="beasts"/);
  assert.match(picker, /51 of 51 shown · 53 bulk items · 51 beasts/);
  assert.equal((picker.match(/class="svc-bulk-item/g) || []).length, 51);
});

test('Beasts bulk type is offered only for PoE1 and resets on a game switch', () => {
  const svc = loadServicesWindow(undefined);
  svc.state.meta = { bulkItems: { poe1: [], poe2: [] } };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  assert.deepEqual(Object.keys(svc.BULK_TYPES), ['currency', 'fragments', 'maps', 'items', 'sets', 'beasts', 'other']);
  assert.equal(svc.BULK_TYPES.beasts, 'Beasts');
  assert.equal(svc.bulkTypeOptions('poe1').some(([key, label]) => key === 'beasts' && label === 'Beasts'), true);
  assert.equal(svc.bulkTypeOptions('poe2').some(([key]) => key === 'beasts'), false);
  const poe1Html = svc.renderPost();
  assert.match(poe1Html, /<option value="beasts"[^>]*>Beasts<\/option>/);
  svc.state.postDraft.game = 'poe2';
  const poe2Html = svc.renderPost();
  assert.doesNotMatch(poe2Html, /value="beasts"/);

  // Switching PoE1 -> PoE2 with Beasts selected snaps the bulk type back to Currency.
  svc.state.postDraft.game = 'poe1';
  svc.state.postDraft.bulkType = 'beasts';
  svc.state.postDraft.unit = 'Farric Tiger Alpha';
  svc.state.postDraft.bulkItemId = 'farric-tiger-alpha';
  svc.handleChange({ target: { id: '', dataset: { postField: 'game' }, value: 'poe2' } });
  assert.equal(svc.state.postDraft.game, 'poe2');
  assert.equal(svc.state.postDraft.bulkType, 'currency');
  assert.equal(svc.state.postDraft.unit, '');
  assert.equal(svc.state.postDraft.bulkItemId, '');
});

test('Picking a Bestiary beast auto-selects the Beasts bulk type', () => {
  const svc = loadServicesWindow(undefined);
  svc.state.meta = { bulkItems: { poe1: bulkBeasts.mergeBeastBulkItems('poe1', BULK_CURRENCIES), poe2: BULK_CURRENCIES } };
  svc.state.metaLoaded = true;
  svc.state.postDraft = svc.defaultPostDraft();
  svc.state.postDraft.category = 'bulk';
  svc.state.postDraft.game = 'poe1';
  svc.state.postDraft.bulkType = 'currency';
  svc.state.bulkPickerOpen = true;
  svc.state.bulkSearch = 'beast';
  const click = (dataset) => {
    const target = { dataset };
    svc.handleClick({ target: { closest: (selector) => (selector === '[data-action]' ? target : null) } });
  };

  // Meta item with group/kind markers (and matching button data attributes).
  click({ action: 'pick-bulk-item', itemId: 'farric-tiger-alpha', itemName: 'Farric Tiger Alpha', itemKind: 'beast', itemGroup: 'Beasts' });
  assert.equal(svc.state.postDraft.unit, 'Farric Tiger Alpha');
  assert.equal(svc.state.postDraft.bulkItemId, 'farric-tiger-alpha');
  assert.equal(svc.state.postDraft.bulkType, 'beasts');
  assert.equal(svc.state.bulkPickerOpen, false);
  assert.equal(svc.state.bulkSearch, '');

  // Button without kind/group data: still detected from the meta item (kind === 'beast').
  svc.state.postDraft.bulkType = 'currency';
  click({ action: 'pick-bulk-item', itemId: 'primal-crushclaw', itemName: 'Primal Crushclaw' });
  assert.equal(svc.state.postDraft.unit, 'Primal Crushclaw');
  assert.equal(svc.state.postDraft.bulkType, 'beasts');

  // Button data attributes alone are enough when the item is not in the current catalog.
  svc.state.postDraft.bulkType = 'currency';
  click({ action: 'pick-bulk-item', itemId: 'not-in-catalog', itemName: 'Mystery Beast', itemKind: 'beast', itemGroup: 'Beasts' });
  assert.equal(svc.state.postDraft.unit, 'Mystery Beast');
  assert.equal(svc.state.postDraft.bulkType, 'beasts');

  // Non-beast picks do not force a Beast bulk type.
  svc.state.postDraft.bulkType = 'currency';
  click({ action: 'pick-bulk-item', itemId: 'exalted', itemName: 'Exalted Orb' });
  assert.equal(svc.state.postDraft.unit, 'Exalted Orb');
  assert.equal(svc.state.postDraft.bulkType, 'currency');
});

test('Beast bulk icon asset is a clean 64x64 transparent brass SVG for the dark Services UI', () => {
  const svg = read('src/renderer/assets/beast.svg');
  assert.match(svg, /<svg\b[^>]*width="64"[^>]*height="64"[^>]*viewBox="0 0 64 64"/);
  assert.match(svg, /linearGradient id="beast-brass"/);
  assert.match(svg, /fill="url\(#beast-brass\)"/);
  assert.doesNotMatch(svg, /<rect\b/i, 'no background plate — the icon stays transparent');
  assert.doesNotMatch(svg, /<image\b|<script\b|href="https?:|url\(['"]?https?:/i, 'self-contained vector art only');
  const stops = [...svg.matchAll(/stop-color="#([0-9a-f]{6})"/gi)].map((match) => match[1]);
  assert.ok(stops.length >= 2, 'gradient defines brass/tan stops');
  for (const hex of stops) {
    const [r, g, b] = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
    assert.ok(r >= g && g >= b, `stop #${hex} stays warm brass/tan`);
    assert.ok(r >= 120 && b >= 60, `stop #${hex} reads on the dark Services surface`);
  }
  assert.equal(fs.existsSync(new URL('../src/renderer/assets/beast.svg', import.meta.url)), true);
  assert.equal(bulkBeasts.BEAST_ICON, './assets/beast.svg', 'relative renderer path matches the asset');
  const html = read('src/renderer/services.html');
  assert.match(html, /img-src[^;]*'self'/, 'CSP already permits same-origin asset images');
});

/* ---------- main / preload / shell wiring ---------- */

test('Services main, IPC, preload, tray and overlay wiring are present', () => {
  const main = read('src/main/main.js');
  assert.match(main, /createServicesLogBridge/);
  assert.match(main, /async function buildServicesMeta/);
  assert.match(main, /servicesLogStatusSnapshot/);
  assert.match(main, /BOSS_GROUPS/);
  assert.match(main, /TRIAL_GROUPS/);
  assert.match(main, /async function openServicesWindow/);
  assert.match(main, /closeServicesWindow/);
  assert.match(main, /nyxih:services:log-event/);
  assert.doesNotMatch(main, /demoIncomingRequestState/);

  const windowSrc = read('src/main/window.js');
  assert.match(windowSrc, /function createServicesWindow/);
  assert.match(windowSrc, /function createIncomingRequestWindow/);
  assert.match(windowSrc, /services\.html/);
  assert.match(windowSrc, /incoming-request\.html/);

  const ipc = read('src/main/ipc.js');
  for (const channel of ['nyxih:services:open', 'nyxih:services:close', 'nyxih:services:meta', 'nyxih:services:copy', 'nyxih:services:status', 'nyxih:services:board', 'nyxih:services:requests', 'nyxih:services:link', 'nyxih:services:request-action', 'nyxih:services:refresh-profile', 'nyxih:incoming-request:open', 'nyxih:incoming-request:action', 'nyxih:incoming-request:state']) {
    assert.match(ipc, new RegExp(channel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${channel} IPC handler should exist`);
  }

  const preload = read('src/preload/preload.js');
  for (const method of [
    'servicesStatus',
    'servicesLink',
    'servicesUpdateProfile',
    'servicesUnlink',
    'servicesSetPresence',
    'servicesBoard',
    'servicesMyListings',
    'servicesCreateListing',
    'servicesDeleteListing',
    'servicesBumpListing',
    'servicesPauseListing',
    'servicesSetListingSpots',
    'servicesRequests',
    'servicesPrepareRequest',
    'servicesSendRequest',
    'servicesRequestAction',
    'servicesReviews',
    'servicesReport',
    'servicesRefreshProfile',
    'onServicesStatus',
    'onServicesRequestsChanged',
    'onServicesListingsChanged',
    'onServicesOpen',
    'onServicesLog',
    'onServicesIncomingState',
    'onServicesIncomingAction',
    'openIncomingRequest',
    'incomingRequestAction',
    'incomingRequestState',
    'onIncomingRequest'
  ]) {
    assert.match(preload, new RegExp(`${method}:`), `preload should expose ${method}`);
  }

  const tray = read('src/main/tray.js');
  assert.match(tray, /label: 'Services'/);
  const settings = read('src/main/settings.js');
  assert.match(settings, /servicesWindow: \{/);
  const index = read('src/renderer/index.html');
  assert.match(index, /data-view="services"/);
  assert.match(index, /view-services/);
  assert.match(index, /id="i-services"/);
  const app = read('src/renderer/js/app.js');
  assert.match(app, /servicesView/);
  assert.match(app, /services: 'Services'/);
  const overlay = read('scripts/build-overlay-bundles.mjs');
  assert.match(overlay, /\['services', 'services\.html'\]/);
  const host = read('src/renderer/js/overlay-host.js');
  assert.match(host, /\.services-top/);
});

/* ---------- community & support links (slim) ---------- */

function pngSize(relative) {
  const buffer = fs.readFileSync(new URL(`../${relative}`, import.meta.url));
  assert.equal(buffer.subarray(1, 4).toString('ascii'), 'PNG', `${relative} is a PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test('Companion rail carries Discord and official Ko-fi cup buttons with a divider and a close-only topbar with neutral hover', () => {
  const index = read('src/renderer/index.html');
  // Sprites: Discord mark stays; the generic heart is gone.
  assert.match(index, /<symbol id="i-discord" viewBox="0 0 24 24">/);
  assert.doesNotMatch(index, /id="i-heart"/);
  assert.doesNotMatch(index, /id="btn-tip"|id="btn-discord"|id="btn-kofi"|topbar-divider|topbar-community-btn/);

  // The topbar carries GGG login + close; community links live in the rail.
  const actionsMatch = index.match(/<div class="topbar-actions">([\s\S]*?)<\/div>/);
  assert.ok(actionsMatch, 'topbar actions block exists');
  const actions = actionsMatch[1];
  const topbarButtons = [...actions.matchAll(/<button\b([^>]*)>/g)];
  assert.equal(topbarButtons.length, 2, 'topbar has GGG login and close');
  const gggButton = topbarButtons.find(([, attrs]) => attrs.includes('id="ggg-login"'));
  const closeButton = topbarButtons.find(([, attrs]) => attrs.includes('id="btn-close-companion"'));
  assert.ok(gggButton, 'central GGG login button exists');
  assert.ok(closeButton, 'close button exists');
  assert.match(closeButton[1], /class="btn btn-ghost window-close-inline"/);
  assert.equal(actions.includes('data-open-url'), false, 'no community links in the topbar');
  assert.equal(actions.includes('rail-'), false, 'rail buttons are not in the topbar');

  // Rail footer order: Settings -> hairline divider -> Discord -> Ko-fi.
  const footMatch = index.match(/<div class="rail-foot">([\s\S]*?)<\/div>/);
  assert.ok(footMatch, 'rail footer exists');
  const foot = footMatch[1];
  const buttons = [...foot.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
  const community = buttons.filter((match) => match[1].includes('data-open-url='));
  assert.equal(community.length, 2, 'exactly two community buttons in the rail');
  const [discord, kofi] = community;
  assert.ok(foot.indexOf('data-view="settings"') >= 0, 'Settings stays in the rail footer');
  assert.ok(foot.indexOf('data-view="settings"') < foot.indexOf('class="rail-sep"'));
  assert.ok(foot.indexOf('class="rail-sep"') < foot.indexOf('id="rail-discord"'));
  assert.ok(foot.indexOf('id="rail-discord"') < foot.indexOf('id="rail-kofi"'));
  assert.match(foot, /<span class="rail-sep" aria-hidden="true"><\/span>/);
  assert.equal(buttons.at(-1)[0].includes('id="rail-kofi"'), true, 'Ko-fi is the last rail-footer button');

  // Discord: inline sprite, icon-only, before Ko-fi.
  assert.match(discord[1], /id="rail-discord"/);
  assert.match(discord[1], /type="button"/);
  assert.match(discord[1], /class="rail-btn rail-social-btn"/);
  assert.match(discord[1], /data-open-url="https:\/\/discord\.gg\/CnsBF6vJnN"/);
  assert.match(discord[1], /title="Join the Nyxih Discord"/);
  assert.match(discord[1], /aria-label="Join the Nyxih Discord"/);
  assert.match(discord[2], /<svg\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<use href="#i-discord"/);
  assert.equal(discord[2].replace(/<[^>]+>/g, '').trim(), '', 'Discord rail button has no visible text');

  // Ko-fi: official transparent white cup PNG as the button face (no text, no sprite).
  assert.match(kofi[1], /id="rail-kofi"/);
  assert.match(kofi[1], /type="button"/);
  assert.match(kofi[1], /class="rail-btn rail-social-btn rail-kofi-btn"/);
  assert.match(kofi[1], /data-open-url="https:\/\/ko-fi\.com\/nyxih"/);
  assert.match(kofi[1], /title="Tip Nyxih on Ko-fi"/);
  assert.match(kofi[1], /aria-label="Tip Nyxih on Ko-fi"/);
  assert.equal(kofi[2].replace(/<[^>]+>/g, '').trim(), '', 'Ko-fi rail button has no visible text');
  assert.match(kofi[2], /<img class="kofi-cup" src="\.\/assets\/kofi-cup-white\.png" alt="" draggable="false" decoding="sync" \/>/);
  assert.doesNotMatch(kofi[2], /<svg\b|#i-heart|#i-discord/);

  assert.doesNotMatch(foot, /<a\b/);
  assert.doesNotMatch(index, /data-open-url="http:\/\/|data-open-url="javascript:/i);
  assert.doesNotMatch(foot, /autofocus/);
  // No visible label text in the rail community buttons (titles/aria-labels only).
  assert.doesNotMatch(foot.replace(/<button\b[^>]*>/g, ''), /Join the Nyxih Discord|Tip Nyxih on Ko-fi/);

  // Official assets are present and referenced in the right places.
  assert.deepEqual(pngSize('src/renderer/assets/kofi-cup-white.png'), { width: 287, height: 224 });
  assert.deepEqual(pngSize('src/renderer/assets/kofi-banner-dark.png'), { width: 980, height: 198 });
  assert.equal((index.match(/kofi-cup-white\.png/g) || []).length, 1, 'rail is the only kofi-cup-white.png user');
  assert.equal(index.includes('kofi-symbol.png'), false, 'the old white-tile symbol is gone from the shell');
  assert.equal((index.match(/kofi-banner-dark\.png/g) || []).length, 0);

  // CSS: 36px rail buttons, 22px icons, hairline divider, close-only topbar,
  // neutral (not red) close hover. components.css loads after base.css, so the
  // topbar close rules stay scoped under `.topbar`.
  const baseCss = read('src/renderer/styles/base.css');
  assert.ok(index.indexOf('./styles/base.css') < index.indexOf('./styles/components.css'), 'components.css loads after base.css');
  const topbarRule = baseCss.match(/\.topbar \{[\s\S]*?\n\}/)[0];
  const paddingRight = Number((topbarRule.match(/padding:\s*\d+px\s+(\d+)px\s+\d+px\s+\d+px/) || [])[1]);
  assert.equal(paddingRight, 52, 'close-only topbar clears only the 34px close button + inset');
  for (const snippet of [
    '.rail-foot {',
    'margin-top: auto;',
    'align-items: center;',
    '.rail-sep {',
    'width: 20px;',
    'height: 1px;',
    'margin: 4px 0;',
    'background: var(--rail-border);',
    '.rail-social-btn .icon {',
    'width: 22px;',
    'height: 22px;',
    '.rail-kofi-btn img {',
    'display: block;',
    'height: 22px;',
    'width: auto;',
    'object-fit: contain;',
    '.topbar-actions,',
    '-webkit-app-region: no-drag;',
    '.topbar .window-close-inline {',
    'display: grid;',
    'place-items: center;',
    'width: 34px;',
    'min-width: 34px;',
    'height: 34px;',
    'font-size: 18px;',
    '.topbar .window-close-inline:hover {',
    'border-color: var(--stroke-strong);',
    'background: var(--hover-2);',
    'color: var(--text);',
    '@media (max-height: 560px)'
  ]) {
    assert.ok(baseCss.includes(snippet), `rail/topbar CSS must include ${snippet}`);
  }
  // Neutral close hover: the old red/rose hover is gone, and dead 0.108.3
  // topbar-community rules no longer shadow the rail layout.
  assert.equal(/rgba\(217, 112, 112|#f0a79b/.test(baseCss), false, 'the red close hover is gone');
  const closeHover = baseCss.match(/\.topbar \.window-close-inline:hover \{[\s\S]*?\n\}/)[0];
  assert.equal(/--danger|#d97070|rgba\(217|#f0a79b/i.test(closeHover), false, 'close hover is neutral, not red');
  for (const dead of ['.topbar-community-btn', '.topbar-icon-btn', '.topbar-kofi-btn', '.topbar-divider', '.topbar-tip-btn']) {
    assert.equal(baseCss.includes(dead), false, `dead SLIM topbar CSS ${dead} is removed`);
  }

  // app.js: one delegated handler; no auto-open at startup.
  const app = read('src/renderer/js/app.js');
  assert.match(app, /document\.addEventListener\('click', \(event\) => \{[\s\S]*?closest\('\[data-open-url\]'\)[\s\S]*?event\.preventDefault\(\);[\s\S]*?openExternal\(trigger\.dataset\.openUrl\);/);
  assert.equal((app.match(/closest\('\[data-open-url\]'\)/g) || []).length, 1, 'one delegated handler covers rail + Services menu');
  const boot = app.slice(app.indexOf('async function boot()'));
  assert.doesNotMatch(boot, /openExternal|data-open-url|rail-discord|rail-kofi|\.click\(\)/, 'community links never open automatically at startup');
  assert.doesNotMatch(app, /data-open-url[^\n]*\.click\(|\.click\(\)[^\n]*data-open-url/);
});

test('Settings About uses the official Ko-fi banner and keeps Discord and Repository text links', () => {
  const settingsSrc = read('src/renderer/js/views/settings.js');
  assert.match(settingsSrc, /discord: 'https:\/\/discord\.gg\/CnsBF6vJnN'/);
  assert.match(settingsSrc, /support: 'https:\/\/ko-fi\.com\/nyxih'/);
  assert.match(settingsSrc, /repository: 'https:\/\/github\.com\/Kyro-Sohlen\/nyxih'/);
  assert.match(settingsSrc, /querySelectorAll\('\[data-action="open-link"\]'\)[\s\S]{0,140}openExternal\(link\.dataset\.url\)/);
  assert.equal((settingsSrc.match(/kofi-banner-dark\.png/g) || []).length, 1, 'About is the only kofi-banner-dark.png user');
  assert.equal((settingsSrc.match(/kofi-symbol\.png/g) || []).length, 0);

  const html = renderSettings({
    state: {
      settings: {
        gameProfile: 'poe2',
        gameProfileAuto: true,
        ui: {},
        trade: { restoreClipboard: true, hideOnBlur: true },
        libraryPath: '',
        hotkeys: {}
      },
      hotkeyFailures: [],
      gameWatch: {},
      version: '0.108.3',
      electron: '35.0.0'
    },
    capturing: null
  });
  const block = html.match(/<div class="about-community" id="about-community">[\s\S]*?<\/div>/);
  assert.ok(block, 'Community & support row renders in About');
  assert.match(block[0], /<span class="about-community-title">Community &amp; support<\/span>/);

  // Official dark banner is the Ko-fi link; no text Ko-fi link remains.
  const kofi = block[0].match(/<a\b([^>]*)>([\s\S]*?)<\/a>/);
  const anchors = [...block[0].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
  const banner = anchors.find((match) => match[1].includes('id="about-kofi"'));
  assert.ok(banner, 'About has the #about-kofi banner link');
  assert.match(banner[1], /class="about-kofi"/);
  assert.match(banner[1], /data-action="open-link"/);
  assert.match(banner[1], /data-url="https:\/\/ko-fi\.com\/nyxih"/);
  assert.match(banner[1], /aria-label="Support me on Ko-fi"/);
  assert.match(banner[2], /<img src="\.\/assets\/kofi-banner-dark\.png" alt="Support me on Ko-fi" draggable="false" decoding="sync" \/>/);
  assert.equal(banner[2].replace(/<[^>]+>/g, '').trim(), '', 'banner link has no text, only the official image');
  assert.doesNotMatch(block[0], /id="about-tip"|>Tip Nyxih on Ko-fi</);

  // Discord + Repository stay as text links, in order after the banner.
  const discord = anchors.find((match) => match[1].includes('id="about-discord"'));
  const repo = anchors.find((match) => match[1].includes('id="about-repository"'));
  assert.ok(discord && repo);
  assert.equal(discord[2].trim(), 'Join the Discord');
  assert.equal(repo[2].trim(), 'Repository');
  assert.match(discord[1], /data-action="open-link"/);
  assert.match(discord[1], /data-url="https:\/\/discord\.gg\/CnsBF6vJnN"/);
  assert.match(repo[1], /data-action="open-link"/);
  assert.match(repo[1], /data-url="https:\/\/github\.com\/Kyro-Sohlen\/nyxih"/);
  assert.equal((block[0].match(/data-action="open-link"/g) || []).length, 3, 'Ko-fi banner + Discord + Repository');
  assert.ok(block[0].indexOf('id="about-kofi"') < block[0].indexOf('id="about-discord"'));
  assert.ok(block[0].indexOf('id="about-discord"') < block[0].indexOf('id="about-repository"'));
  assert.ok(block[0].indexOf('id="about-repository"') < block[0].indexOf('about-community-note'));
  assert.match(block[0], /<span class="about-community-note">Nyxih is free and GPL-3\.0-only\. Tips are optional and unlock nothing\.<\/span>/);
  assert.doesNotMatch(html, /Buy me a coffee|Repository not published yet/);
  assert.ok(kofi, 'banner is the first About link');

  const viewsCss = read('src/renderer/styles/views.css');
  assert.match(viewsCss, /\.about-community \{/);
  assert.match(viewsCss, /\.about-community-links \{/);
  assert.match(viewsCss, /\.about-community-note \{/);
  const kofiRule = viewsCss.match(/\.about-kofi \{[\s\S]*?\n\}/)[0];
  const width = Number((kofiRule.match(/width:\s*(\d+)px;/) || [])[1]);
  assert.ok(width >= 240 && width <= 260, `About Ko-fi banner width ${width}px should be 240–260px`);
  assert.match(kofiRule, /display: block;/);
  assert.match(kofiRule, /max-width: 100%;/);
  assert.match(kofiRule, /border-radius: 8px;/);
  assert.match(viewsCss, /\.about-kofi img \{[\s\S]*?display: block;[\s\S]*?width: 100%;[\s\S]*?height: auto;[\s\S]*?border-radius: 8px;/);
  assert.match(viewsCss, /\.about-kofi:hover \{[\s\S]*?filter: brightness\(1\.08\);[\s\S]*?box-shadow: 0 0 0 1px var\(--brass-line\);/);
});

test('Services stays slim: quiet Discord-only footer, zero links in the Services window, modals and overlays link-free', async () => {
  // --- Services menu footer: one quiet muted Discord line ---
  const menu = renderServicesMenu();
  assert.equal((menu.match(/data-open-url=/g) || []).length, 1, 'Services menu has exactly one community link (Discord)');
  assert.doesNotMatch(menu, /ko-fi\.com|services-menu-tip|services-menu-community|Community &amp; support/);
  const help = menu.match(/<p class="services-menu-help" id="services-menu-help">([\s\S]*?)<\/p>/);
  assert.ok(help, 'quiet help line renders');
  assert.equal(help[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), 'Need help or feedback? Join the Nyxih Discord');
  const helpButton = help[1].match(/<button\b([^>]*)>([^<]+)<\/button>/);
  assert.ok(helpButton);
  assert.match(helpButton[1], /id="services-menu-discord"/);
  assert.match(helpButton[1], /class="services-menu-help-link"/);
  assert.match(helpButton[1], /type="button"/);
  assert.match(helpButton[1], /data-open-url="https:\/\/discord\.gg\/CnsBF6vJnN"/);
  assert.equal(helpButton[2], 'Join the Nyxih Discord');
  assert.ok(menu.indexOf('services-menu-note') < menu.indexOf('services-menu-help'), 'help line sits after the listing-board note');
  const viewsCss = read('src/renderer/styles/views.css');
  assert.match(viewsCss, /\.services-menu-help \{[\s\S]*?color: var\(--faint\);[\s\S]*?font-size: 12px;/);
  assert.match(viewsCss, /\.services-menu-help-link \{[\s\S]*?color: var\(--muted\);/);
  assert.doesNotMatch(viewsCss, /services-menu-community|services-menu-link\b/);

  // --- Services window: no community block, no external links at all ---
  const servicesJs = read('src/renderer/js/services-window.js');
  assert.doesNotMatch(servicesJs, /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|open-url|COMMUNITY_LINKS|services-side-community|openExternal/);
  assert.doesNotMatch(read('src/renderer/services.html'), /discord\.gg|ko-fi\.com|i-discord|i-heart|data-open-url|open-url/);
  assert.doesNotMatch(read('src/renderer/styles/services.css'), /services-side-community|services-community-link/);
  assert.match(read('src/renderer/services.html'), /id="i-services"/);

  const opened = [];
  const svc = loadServicesWindow({ openExternal: (url) => opened.push(url) });
  svc.state.meta = metaFixture();
  svc.state.metaLoaded = true;
  svc.applyStatusPayload(linkedStatus());
  const sidebar = svc.renderSidebar();
  assert.match(sidebar, /services-side-safety/);
  assert.doesNotMatch(sidebar, /services-side-community|discord\.gg|ko-fi\.com|data-action="open-url"|data-open-url/);
  // The sidebar ends with the Stay safe box (no community block below it).
  assert.ok(sidebar.lastIndexOf('services-side-safety') > sidebar.lastIndexOf('services-side-group'));
  const appHtml = svc.renderApp();
  assert.doesNotMatch(appHtml, /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"/);
  assert.deepEqual(opened, []);

  // Services window has no external-link action any more.
  const target = { dataset: { action: 'open-url', url: COMMUNITY_DISCORD_URL }, closest: (selector) => (selector === '[data-action]' ? target : null) };
  await svc.handleClick({ target });
  assert.deepEqual(opened, [], 'open-url is not handled in the Services window');

  // Requests, modals, forms and cards in the Services window have no links.
  svc.state.listings = [svc.mapListing(listingRaw())];
  svc.state.boardLoaded = true;
  svc.state.myListings = [svc.mapListing(myListingRaw(), { own: true })];
  svc.state.myLoaded = true;
  svc.state.requests = [sellerRequestRaw(), buyerRequestRaw()];
  svc.state.requestsLoaded = true;
  const linkFree = (label, html) => {
    assert.doesNotMatch(html, /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"|services-side-community/, `${label} must not carry community links`);
  };
  linkFree('board', svc.renderBoard());
  linkFree('post form', svc.renderPost());
  linkFree('requests desk', svc.renderRequests());
  linkFree('incoming card', svc.renderIncomingCard(svc.sellerRequests()[0]));
  linkFree('outgoing card', svc.renderOutgoingCard(svc.buyerRequests()[0]));
  svc.state.modal = { type: 'help' };
  linkFree('help modal', svc.renderModal());
  svc.state.modal = { type: 'reviews', sellerId: 'usr_other', seller: { id: 'usr_other', account: 'VaalBossRuns', character: '', className: '', level: null, rating: { up: 0, down: 0, completed: 0 } }, loading: false, error: '' };
  linkFree('reviews modal', svc.renderReviewsModal());
  svc.state.modal = { type: 'request', listingId: 'lst_other', listing: svc.state.listings[0], loading: false, prep: { whisper: '/w VaalQueen requests: x', request: { id: 'req_1', code: 'NX-1', status: 'pending' }, sellerCharacter: 'VaalQueen' }, error: '', busy: false };
  linkFree('request modal', svc.renderRequestModal());
  svc.state.modal = null;
  svc.openIdentityModal();
  linkFree('identity modal', svc.renderIdentityModal());
  svc.closeModal();
  svc.openReport('lst_other');
  linkFree('report modal', svc.renderReportModal());
  svc.closeModal();
  svc.openSpotsModal('lst_own');
  linkFree('spots modal', svc.renderSpotsModal());
  svc.closeModal();
  assert.deepEqual(opened, [], 'opening Services modals never opens a URL');

  // --- Renderer-wide placement: Ko-fi only in the rail (index.html) + About; Discord only in the rail (index.html) + About + Services help line ---
  const rendererFiles = [
    'index.html', 'services.html', 'js/app.js', 'js/incoming-request.js',
    'js/views/settings.js', 'js/views/services.js', 'js/services-window.js',
    'js/icon.js', 'js/overlay-host.js', 'js/live-popup.js',
    'styles/base.css', 'styles/views.css', 'styles/services.css', 'styles/incoming-request.css'
  ];
  for (const file of rendererFiles) {
    const source = read(`src/renderer/${file}`);
    if (/ko-fi\.com/.test(source)) {
      assert.ok(['index.html', 'js/views/settings.js'].includes(file), `${file} must not carry a Ko-fi URL`);
    }
    if (/discord\.gg/.test(source)) {
      assert.ok(['index.html', 'js/views/settings.js', 'js/views/services.js'].includes(file), `${file} must not carry a Discord URL`);
    }
  }
  assert.equal((read('src/renderer/index.html').match(/ko-fi\.com\/nyxih/g) || []).length, 1);
  assert.equal((read('src/renderer/js/views/settings.js').match(/ko-fi\.com\/nyxih/g) || []).length, 1);
  assert.equal((read('src/renderer/js/views/services.js').match(/discord\.gg\/CnsBF6vJnN/g) || []).length, 1);
  assert.equal((read('src/renderer/index.html').match(/discord\.gg\/CnsBF6vJnN/g) || []).length, 1);

  // --- Incoming popup and minimal/overlay surfaces stay link-free ---
  const minimalHtml = [
    'compare.html', 'icon.html', 'incoming-request.html', 'live-popup.html',
    'market-favorites.html', 'market.html', 'note.html', 'overlay-host.html',
    'price.html', 'regex-builder.html', 'regex-palette.html', 'search.html',
    'services.html', 'tasks.html', 'timer.html', 'update.html'
  ];
  for (const file of [
    ...minimalHtml.map((name) => `src/renderer/${name}`),
    'src/renderer/js/incoming-request.js',
    'src/renderer/styles/incoming-request.css',
    'src/renderer/js/icon.js',
    'src/renderer/js/overlay-host.js',
    'src/renderer/js/live-popup.js'
  ]) {
    const source = read(file);
    assert.doesNotMatch(source, /discord\.gg|ko-fi\.com|data-open-url|data-action="open-url"/, `${file} stays free of community links`);
  }
});
