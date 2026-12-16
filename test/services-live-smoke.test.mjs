/**
 * Services live smoke contract (offline).
 *
 * The startup `--smoke` run drives the live Services UI against the deterministic
 * in-process smoke transport and a recorded game adapter. These tests pin the
 * contract that smoke relies on, without Electron:
 *   - the SMOKE seed/transport hooks used by runSmoke,
 *   - one click = one recorded game action (no retry) + copy fallback,
 *   - popup Invite/Decline, desk Accept/Invite/Mark done, review, report,
 *   - listing bump/pause/resume/spots + party-sync open spots,
 *   - offline switch and recovery,
 *   - memory-only token + no token leakage,
 *   - static invariants of the runSmoke Services block (no preview-era checks,
 *     live hooks present, every Services flag reported and asserted).
 *
 * UI DOM assertions live in test/services-ui.test.mjs; bridge internals live in
 * test/services-bridge.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createLiveBridge } = require('../src/main/services/live-bridge.js');
const { createTokenStore } = require('../src/main/services/token-store.js');
const {
  createSmokeTransport,
  createSmokeGameAdapter,
  SMOKE_IDS
} = require('../src/main/services/smoke-transport.js');

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const TRIAL_WHISPER =
  '/w Warden requests: Trial carry — Sekhemas, Trial of the Sekhemas (4 floors) — 5 exalted';
const BOSS_WHISPER =
  '/w VaalQueen requests: Boss carry — The Arbiter & Xesht (T15+) — 2 divine';
const ASTRA_LINE = '@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"';
const KAEL_LINE = '@From Kael: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"';
const KAEL_DECLINE = '/w Kael Your request for "T16 Waystone carry — 5 runs" was declined.';

function createHarness({ seedToken = true, existingTransport = null, existingGame = null } = {}) {
  const transport = existingTransport || createSmokeTransport();
  const game = existingGame || createSmokeGameAdapter();
  const tokenStore = createTokenStore({ safeStorage: null, userDataDir: '', env: {}, memoryOnly: true });
  if (seedToken) tokenStore.setMemoryToken(transport.token);
  const state = {
    gameProfile: 'poe2',
    trade: {
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      leagues: { poe1: 'Standard', poe2: 'Conquerors of Wraeclast' }
    },
    services: { baseUrl: '', profile: {} }
  };
  const events = { statuses: [], popups: [], incoming: [], listings: [] };
  const bridge = createLiveBridge({
    settings: {
      get: () => state,
      update: (patch) => {
        if (patch && patch.services) {
          state.services = {
            ...state.services,
            ...patch.services,
            profile: { ...(state.services.profile || {}), ...(patch.services.profile || {}) }
          };
        }
        return state;
      }
    },
    tokenStore,
    fetchImpl: transport.fetchImpl,
    env: {},
    getProfile: () => transport.profile,
    getGameState: () => ({ running: true, focused: true }),
    getLogStatus: () => ({ watching: false, path: null, error: null, afk: false }),
    game,
    focusDelayMs: 0,
    heartbeatMs: 600_000,
    incomingPollMs: 600_000,
    requestTimeoutMs: 600,
    healthTimeoutMs: 600,
    identityTimeoutMs: 600,
    shutdownTimeoutMs: 600,
    getPoeAccount: null,
    onStatus: (status) => events.statuses.push(status),
    onIncoming: (stateValue) => events.incoming.push(stateValue),
    onShowPopup: (popup) => events.popups.push(popup),
    onBuyerReply: () => {},
    onListingsChanged: (info) => events.listings.push(info),
    log: () => {}
  });
  return { bridge, transport, game, tokenStore, state, events };
}

async function direct(transport, routePath, { method = 'GET', token = '', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await transport.fetchImpl(`https://services.smoke.test${routePath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, json: JSON.parse(await response.text()) };
}

async function waitFor(check, timeoutMs = 2500, label = 'condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (check()) return true;
    await tick(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

test('Services live smoke contract: deterministic seed/transport hooks are present', () => {
  const transportSource = read('src/main/services/smoke-transport.js');
  for (const hook of [
    'setOffline',
    'requestIncomingWhisper',
    'requestReplyWhisper',
    'areaEvent',
    'snapshot',
    'failSends',
    'SMOKE_TOKEN',
    'SMOKE_PROFILE',
    'SMOKE_IDS'
  ]) {
    assert.ok(transportSource.includes(hook), `smoke-transport should expose ${hook}`);
  }
  const transport = createSmokeTransport();
  const seed = transport.snapshot();
  assert.equal(seed.listings.length, 5, 'five seeded board listings');
  assert.equal(seed.requests.length >= 6, true, 'incoming + outgoing + completed requests are seeded');
  assert.equal(seed.users[SMOKE_IDS.user].displayName, 'NyxihTester');
  assert.equal(transport.profile.character, 'NyxihTester');
  assert.equal(transport.requestIncomingWhisper().message, 'requests: Map carry — T16 Waystones (5 runs) — 30 chaos');
  assert.equal(transport.requestIncomingWhisper().from, 'Astra');
  assert.equal(transport.requestReplyWhisper().message, 'Nyxih #NX-OUT00001 accepted — invite coming');
  assert.equal(transport.areaEvent('join', SMOKE_IDS.incomingRequest).type, 'area');
  assert.equal(transport.offline, false);
  transport.setOffline(true);
  assert.equal(transport.isOffline(), true);
  transport.reset();
  assert.equal(transport.offline, false, 'reset clears the offline switch');
  assert.equal(transport.snapshot().reports.length, 0, 'a fresh seed has no reports');
});

test('Services live smoke contract: unlinked browse -> link -> send request (one action) + copy fallback', async () => {
  const h = createHarness({ seedToken: false });
  try {
    h.bridge.start();
    await h.bridge.whenIdle();

    const before = await h.bridge.getStatus();
    assert.equal(before.linked, false);
    assert.equal(before.user, null);
    assert.equal(h.bridge.tokenSource(), '');
    assert.equal(h.game.state.sends.length, 0);

    // Unlinked browsing is public and sends nothing.
    const board = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(board.ok, true);
    assert.equal(board.listings.length, 5);
    assert.ok(board.listings.some((listing) => listing.title === 'T16 Waystone carry — 5 runs'));

    // Linking stores the token in the memory-only store (no disk/env) and returns a live status.
    const linked = await h.bridge.link({
      displayName: 'SmokeLinker',
      poeCharacter: 'SmokeLinker',
      contactDiscord: '',
      contactIgn: 'SmokeLinker',
      region: 'EU',
      showLevel: true,
      level: 90
    });
    assert.equal(linked.ok, true, JSON.stringify(linked));
    assert.equal(linked.status.linked, true);
    assert.equal(linked.status.user.displayName, 'SmokeLinker');
    assert.equal(h.bridge.tokenSource(), 'memory');
    assert.equal(h.bridge.hasStoredToken(), false, 'the smoke token is never written to disk');
    assert.equal(h.tokenStore.tokenPath, '');
    const linkedSnap = h.transport.snapshot();
    const newUser = Object.values(linkedSnap.users).find((user) => user.displayName === 'SmokeLinker');
    assert.ok(newUser, 'link created the identity in the fake backend');
    assert.equal(Object.keys(linkedSnap.tokens).length, 7);

    // Prepare creates the server request but sends no game input yet.
    const prep = await h.bridge.prepareRequest(SMOKE_IDS.trialListing);
    assert.equal(prep.ok, true, JSON.stringify(prep));
    assert.equal(prep.whisper, TRIAL_WHISPER);
    assert.equal(h.game.state.sends.length, 0, 'prepare must not type into the game');
    assert.equal(h.bridge.preparedWhisper(prep.request.id), TRIAL_WHISPER);

    // Send request = exactly one recorded whisper, one focus, no retry, no copy.
    const sent = await h.bridge.sendRequest(prep.request.id);
    assert.equal(sent.ok, true, JSON.stringify(sent));
    assert.deepEqual(h.game.state.sends, [TRIAL_WHISPER]);
    assert.equal(h.game.state.focuses, 1);
    assert.deepEqual(h.game.state.copies, []);
    assert.equal(sent.notice, undefined);
    const trialRow = h.transport
      .snapshot()
      .requests.find((row) => String(row.id).startsWith('req_smoke_new_') && row.listingId === SMOKE_IDS.trialListing);
    assert.equal(trialRow.status, 'pending');
    assert.match(trialRow.id, /^req_smoke_new_/);

    // Copy fallback: a failed send is attempted once, copied once, and never retried.
    const prepBoss = await h.bridge.prepareRequest(SMOKE_IDS.bossListing);
    assert.equal(prepBoss.ok, true, JSON.stringify(prepBoss));
    h.game.state.failSends = true;
    const fallback = await h.bridge.sendRequest(prepBoss.request.id);
    h.game.state.failSends = false;
    assert.equal(fallback.ok, true);
    assert.equal(fallback.copied, true);
    assert.equal(fallback.notice, 'Copied to clipboard — paste in game.');
    assert.equal(fallback.gameAction.ok, false);
    assert.equal(fallback.gameAction.copied, true);
    assert.deepEqual(h.game.state.sends, [TRIAL_WHISPER, BOSS_WHISPER], 'one attempt per click, no retry');
    assert.deepEqual(h.game.state.copies, [BOSS_WHISPER], 'the fallback copies the same whisper exactly once');
    const bossRow = h.transport
      .snapshot()
      .requests.find((row) => String(row.id).startsWith('req_smoke_new_') && row.listingId === SMOKE_IDS.bossListing);
    assert.equal(bossRow.status, 'pending');

    // Buyer's outgoing desk shows both requests and nothing in the smoke token leaked.
    const mine = await h.bridge.requests();
    assert.equal(mine.ok, true);
    assert.equal(mine.requests.filter((row) => row.role === 'buyer').length, 2);
    const serialized = JSON.stringify({ status: await h.bridge.getStatus(), mine, prep, sent, fallback });
    assert.equal(serialized.includes(h.transport.token), false, 'the bearer token never appears in bridge responses');
    assert.equal(serialized.includes('nxs_'), false, 'no token-shaped string appears in bridge responses');
  } finally {
    h.bridge.stop();
  }
});

test('Services live smoke contract: standalone popup Invite/Decline + desk one-action rules', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();

    // Bootstrap pops the newest pending request exactly once (Astra); no game input.
    assert.equal(h.events.popups.length, 1);
    assert.equal(h.events.popups[0].buyerCharacter, 'Astra');
    assert.equal(h.events.popups[0].listingTitle, 'T16 Waystone carry — 5 runs');
    assert.equal(h.events.popups[0].displayPrice, '30 Chaos');
    const desk = await h.bridge.getIncomingState();
    assert.equal(desk.id, SMOKE_IDS.incomingRequest);
    assert.equal(desk.status, 'pending');
    assert.equal(h.game.state.sends.length, 0);

    // Popup Invite on a pending request: server accept then exactly one /invite.
    const invited = await h.bridge.handleIncomingAction('invite');
    assert.equal(invited.ok, true, JSON.stringify(invited));
    assert.equal(invited.request.status, 'invited');
    assert.equal(invited.inviteCommand, '/invite Astra');
    assert.deepEqual(h.game.state.sends, ['/invite Astra']);
    assert.deepEqual(h.game.state.copies, []);
    assert.equal(
      h.transport.snapshot().requests.find((row) => row.id === SMOKE_IDS.incomingRequest).status,
      'invited'
    );

    // The next pending request (Kael) pops once on refresh; Decline = exactly one whisper.
    const refreshed = await h.bridge.refreshIncoming({ showNew: true, reason: 'smoke' });
    assert.equal(refreshed.ok, true);
    assert.equal(h.events.popups.length, 2);
    assert.equal(h.events.popups[1].buyerCharacter, 'Kael');
    const declined = await h.bridge.handleIncomingAction('decline');
    assert.equal(declined.ok, true, JSON.stringify(declined));
    assert.equal(declined.request.status, 'declined');
    assert.equal(declined.message, KAEL_DECLINE);
    assert.deepEqual(h.game.state.sends, ['/invite Astra', KAEL_DECLINE]);
    assert.equal(
      h.transport.snapshot().requests.find((row) => row.id === SMOKE_IDS.incomingRequest2).status,
      'declined'
    );
    // No active pending/seen request is left to pop: opening the popup falls back to none.
    assert.equal(h.bridge.getPopupState(), null);
    const reopened = await h.bridge.openIncomingRequest();
    assert.equal(reopened.ok, false);
    assert.equal(reopened.reason, 'none');

    // A fresh incoming request from Kael (as if from another device) for desk actions.
    const created = await direct(h.transport, `/listings/${SMOKE_IDS.ownListing}/request`, {
      method: 'POST',
      token: h.transport.tokens.buyerKael,
      body: {}
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const thirdId = created.json.request.id;
    const thirdCode = created.json.request.code;
    await h.bridge.refreshIncoming({ showNew: false, preferredId: thirdId, reason: 'smoke' });
    assert.equal((await h.bridge.getIncomingState()).id, thirdId, 'the desk follows the preferred request');

    // Accept = one reply whisper; Invite = separate click, one /invite; Mark done = no game input.
    const accepted = await h.bridge.requestAction({ id: thirdId, action: 'accept' });
    assert.equal(accepted.ok, true, JSON.stringify(accepted));
    assert.equal(accepted.replyWhisper, `/w Kael Nyxih #${thirdCode} accepted — invite coming`);
    assert.equal(accepted.request.status, 'accepted');
    const afterAccept = h.game.state.sends.length;
    assert.equal(afterAccept, 3);
    const deskInvited = await h.bridge.requestAction({ id: thirdId, action: 'invite' });
    assert.equal(deskInvited.ok, true, JSON.stringify(deskInvited));
    assert.equal(deskInvited.inviteCommand, '/invite Kael');
    assert.equal(h.game.state.sends.length, afterAccept + 1);
    assert.equal(h.game.state.sends[h.game.state.sends.length - 1], '/invite Kael');
    assert.equal(deskInvited.request.status, 'invited');
    const sentBeforeDone = h.game.state.sends.length;
    const done = await h.bridge.requestAction({ id: thirdId, action: 'done' });
    assert.equal(done.ok, true, JSON.stringify(done));
    assert.equal(done.request.sellerDone, true);
    assert.equal(h.game.state.sends.length, sentBeforeDone, 'Mark done is server state only');

    // Buyer confirmation sends no game input and unlocks the review prompt.
    const completed = await h.bridge.requestAction({ id: SMOKE_IDS.outgoingRequest, action: 'complete' });
    assert.equal(completed.ok, true, JSON.stringify(completed));
    assert.equal(completed.request.status, 'completed');
    assert.equal(completed.request.actions.canReview, true);
    assert.equal(h.game.state.sends.length, sentBeforeDone, 'Buyer completion is server state only');
  } finally {
    h.bridge.stop();
  }
});

test('Services live smoke contract: review, report, listings lifecycle, party sync and offline/retry', async () => {
  const h = createHarness();
  try {
    h.bridge.start();
    await h.bridge.whenIdle();
    // Invite the seeded Astra request so the party/area sync below has an accepted buyer.
    const invited = await h.bridge.handleIncomingAction('invite');
    assert.equal(invited.ok, true, JSON.stringify(invited));
    assert.equal(invited.request.status, 'invited');
    const sendsBefore = h.game.state.sends.slice();
    assert.deepEqual(sendsBefore, ['/invite Astra']);

    // Review on the seeded completed request.
    const review = await h.bridge.requestAction({
      id: SMOKE_IDS.completedRequest,
      action: 'review',
      value: 1,
      body: 'Great run, smooth.'
    });
    assert.equal(review.ok, true, JSON.stringify(review));
    assert.equal(review.request.review.value, 1);
    assert.equal(review.request.review.body, 'Great run, smooth.');
    const reviews = await h.bridge.reviews(SMOKE_IDS.sellerVaal);
    assert.equal(reviews.ok, true);
    assert.equal(reviews.reviews.length, 3);
    assert.equal(reviews.summary.positive, 3);
    assert.equal(
      h.transport.snapshot().reviews.find((row) => row.requestId === SMOKE_IDS.completedRequest).value,
      1
    );

    // Report goes to moderation and sends no game input.
    const report = await h.bridge.report({
      targetType: 'listing',
      targetId: SMOKE_IDS.bossListing,
      reason: 'scam',
      note: 'Smoke report — please ignore.'
    });
    assert.equal(report.ok, true, JSON.stringify(report));
    const reports = h.transport.snapshot().reports;
    assert.equal(reports.length, 1);
    assert.equal(reports[0].targetId, SMOKE_IDS.bossListing);
    assert.equal(reports[0].reason, 'scam');
    assert.equal(h.game.state.sends.length, sendsBefore.length, 'review/report send no game input');

    // Bump advances bumpedAt; pause hides the listing from the board; resume restores it.
    const bumpBefore = h.transport.snapshot().listings.find((row) => row.id === SMOKE_IDS.ownListing).bumpedAt;
    await tick(1100);
    const bumped = await h.bridge.bumpListing(SMOKE_IDS.ownListing);
    assert.equal(bumped.ok, true, JSON.stringify(bumped));
    assert.ok(
      h.transport.snapshot().listings.find((row) => row.id === SMOKE_IDS.ownListing).bumpedAt > bumpBefore,
      'bump moves bumpedAt forward'
    );
    const paused = await h.bridge.pauseListing(SMOKE_IDS.ownListing, true);
    assert.equal(paused.ok, true, JSON.stringify(paused));
    assert.equal(paused.listing.status, 'paused');
    const pausedBoard = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(pausedBoard.listings.some((listing) => listing.id === SMOKE_IDS.ownListing), false);
    const resumed = await h.bridge.pauseListing(SMOKE_IDS.ownListing, false);
    assert.equal(resumed.ok, true, JSON.stringify(resumed));
    assert.equal(resumed.listing.status, 'open');
    const resumedBoard = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(resumedBoard.listings.some((listing) => listing.id === SMOKE_IDS.ownListing), true);

    // Open spots: manual edit works; accepted-buyer area join/leave decrements/increments.
    const spots = await h.bridge.setListingSpots(SMOKE_IDS.ownListing, 4);
    assert.equal(spots.ok, true, JSON.stringify(spots));
    assert.equal(spots.listing.details.spots, 4);
    const spotsNow = () => h.transport.snapshot().listings.find((row) => row.id === SMOKE_IDS.ownListing).details.spots;
    const join = await h.bridge.handleLogEvent(h.transport.areaEvent('join', SMOKE_IDS.incomingRequest, 'Astra'));
    assert.equal(join.ok, true, JSON.stringify(join));
    assert.equal(spotsNow(), 3);
    const leave = await h.bridge.handleLogEvent(h.transport.areaEvent('leave', SMOKE_IDS.incomingRequest, 'Astra'));
    assert.equal(leave.ok, true, JSON.stringify(leave));
    assert.equal(spotsNow(), 4);
    const duplicate = await h.bridge.handleLogEvent(h.transport.areaEvent('leave', SMOKE_IDS.incomingRequest, 'Astra'));
    assert.equal(duplicate.ok, true);
    assert.equal(spotsNow(), 4, 'duplicate leave does not inflate spots');

    // Posting a bulk listing with the smoke catalog fallback (custom unit name).
    const bulk = {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'bulk',
      subtype: 'bulk',
      title: 'Bulk Exalted Orbs — 100 for 12 divine',
      description: 'Stack of 100 Exalted Orbs. Trade in game, no account access.',
      priceAmount: 12,
      priceCurrency: 'divine',
      region: 'EU',
      details: { bulkType: 'currency', quantity: 100, unit: 'Exalted Orb', minQuantity: 10 }
    };
    const createdListing = await h.bridge.createListing(bulk);
    assert.equal(createdListing.ok, true, JSON.stringify(createdListing));
    assert.equal(createdListing.listing.status, 'open');
    assert.equal(createdListing.listing.details.unit, 'Exalted Orb');
    const myListings = await h.bridge.myListings();
    assert.equal(myListings.listings.length, 2);
    const boardAfterPublish = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(
      boardAfterPublish.listings.some((listing) => listing.title === bulk.title),
      true
    );
    const removed = await h.bridge.deleteListing(createdListing.listing.id);
    assert.equal(removed.ok, true);
    assert.equal(
      (await h.bridge.myListings()).listings.some((listing) => listing.id === createdListing.listing.id),
      false
    );
    assert.equal(h.game.state.sends.length, sendsBefore.length, 'listing actions send no game input');

    // Offline: board fails with a network error, status flips offline; back online recovers.
    h.transport.setOffline(true);
    const offlineBoard = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(offlineBoard.ok, false);
    assert.equal(offlineBoard.error.code, 'network');
    assert.match(offlineBoard.error.message, /Could not reach Services/);
    const offlineStatus = await h.bridge.getStatus();
    assert.equal(offlineStatus.online, false);
    assert.equal(offlineStatus.backend.ok, false);
    assert.ok(offlineStatus.backend.error);
    assert.equal(h.events.statuses.some((entry) => entry.online === false), true, 'offline flips emitted a status');
    assert.equal(h.transport.offline, true);
    h.transport.setOffline(false);
    const recoveredBoard = await h.bridge.board({ available: 0, limit: 50 });
    assert.equal(recoveredBoard.ok, true);
    assert.ok(recoveredBoard.listings.length >= 1);
    const onlineStatus = await h.bridge.getStatus();
    assert.equal(onlineStatus.online, true);
    assert.equal(onlineStatus.backend.ok, true);
    assert.equal(h.events.statuses.some((entry) => entry.online === true), true, 'recovery emitted an online status');
    assert.equal(h.transport.offline, false);

    // Isolation: the linked identity stays on the memory-only token, and nothing token-shaped leaks.
    assert.equal(h.bridge.isLinked(), true);
    assert.equal(h.bridge.tokenSource(), 'memory');
    assert.equal(h.bridge.hasStoredToken(), false);
    assert.equal(h.tokenStore.tokenPath, '');
    const leaked = JSON.stringify({ status: onlineStatus, review, report, myListings, offlineBoard });
    assert.equal(leaked.includes(h.transport.token), false);
    assert.equal(leaked.includes('nxs_'), false);
  } finally {
    h.bridge.stop();
  }
});

test('Services live smoke contract: runSmoke uses the live SMOKE hooks and no preview-era checks', () => {
  const main = read('src/main/main.js');
  const smokeTransport = read('src/main/services/smoke-transport.js');
  const uiDoc = read('docs/SERVICES-UI.md');
  const designDoc = read('docs/SERVICES.md');

  // Live-wired smoke hooks (deterministic transport, recorded game adapter, memory token).
  for (const needle of [
    "require('./services/smoke-transport')",
    'createSmokeTransport',
    'createSmokeGameAdapter',
    'await installServicesRuntime({',
    'noSmokeToken: true',
    'incomingPollMs: 600000',
    'servicesSmoke.game',
    'state.sends',
    'state.copies',
    'state.failSends = true',
    'setOffline(true)',
    'setOffline(false)',
    'isOffline()',
    'tokenSource()',
    'hasStoredToken()',
    'realServicesTokenPath',
    'servicesIsolationOk',
    'servicesNoDemoOk',
    'refreshIncoming({ showNew: true',
    "servicesWindow.webContents.send('nyxih:services:log-event'",
    "'SMOKE_OK'"
  ]) {
    assert.ok(main.includes(needle), `runSmoke should use ${needle}`);
  }
  for (const needle of ['setOffline', 'requestIncomingWhisper', 'areaEvent', 'failSends', 'snapshot']) {
    assert.ok(smokeTransport.includes(needle), `smoke transport should expose ${needle}`);
  }

  // Preview-era checks/copy are gone from main.js and from the live UI.
  for (const banned of [
    'new-incoming',
    'Preview incoming',
    'New sample request',
    'data-action="demo-afk"',
    'data-action="demo-party-join"',
    'reset: true',
    'servicesPopupStandaloneOk',
    'servicesTitleRequiredOk',
    'servicesBulkIconsOk',
    'servicesBeastsOk'
  ]) {
    assert.equal(main.includes(banned), false, `main.js must not contain preview-era marker ${banned}`);
  }
  const servicesWindow = read('src/renderer/js/services-window.js');
  const servicesMenu = read('src/renderer/js/views/services.js');
  const incomingPopup = read('src/renderer/js/incoming-request.js');
  for (const source of [servicesWindow, servicesMenu, incomingPopup]) {
    assert.equal(/services-preview-strip|services-preview-chip|data-action="demo-|data-action="new-incoming"|Preview mode|Preview join|New sample request|Preview incoming/.test(source), false);
  }

  // Every Services flag is reported and asserted in runSmoke.
  const flags = [
    'servicesLogoOk',
    'servicesUnlinkedOk',
    'servicesLinkOk',
    'servicesBoardOk',
    'servicesRequestModalOk',
    'servicesSendRequestOk',
    'servicesSendFallbackOk',
    'servicesIncomingOk',
    'servicesInviteOk',
    'servicesDeclineOk',
    'servicesActionsOk',
    'servicesReviewOk',
    'servicesReviewSubmitOk',
    'servicesReportOk',
    'servicesPostOk',
    'servicesPostPublishOk',
    'servicesMenuOk',
    'servicesMenuOpenOk',
    'servicesAutoOk',
    'servicesSpotSyncOk',
    'servicesPriceTypingOk',
    'servicesPoe1BossesOk',
    'servicesMyListingsOk',
    'servicesEditSpotsOk',
    'servicesOfflineOk',
    'servicesIsolationOk',
    'servicesNoDemoOk'
  ];
  for (const flag of flags) {
    assert.ok(main.includes(`let ${flag} =`), `${flag} should be declared in runSmoke`);
    assert.ok(main.includes(`if (!${flag}) throw new Error(`), `${flag} should be asserted in runSmoke`);
    assert.ok(main.includes(`      ${flag},`), `${flag} should be in the smoke report`);
  }

  // Docs reflect the live launch (status, phases, no preview strip claim).
  assert.match(uiDoc, /live in \*\*0\.108\.0\*\*/);
  assert.ok(uiDoc.includes('standalone bottom-centre window'));
  assert.ok(uiDoc.includes('preview strip'));
  assert.ok(uiDoc.includes('Preview history (removed)'));
  assert.match(designDoc, /live in 0\.108\.0/);
  assert.ok(designDoc.includes('Phase 1 — v1 launch (delivered in 0.108.0)'));
  assert.ok(designDoc.includes('Closed 2026-12-16'));
});

test('Services live smoke contract: audit encodes the live-wired Services checks', () => {
  const audit = read('scripts/overlay-input-audit.cjs');
  for (const phrase of [
    'Services live bridge, menu, window, IPC, preload and tray wiring are in place',
    'Services live request wording, carry pickers, spot editing, title validation and icon pickers are in place',
    'Services AFK and party/area auto-sync run through the live Client.txt bridge without sending game input',
    'Services token and network stay in the main process; renderers never see the token or call the API',
    'Services live backend, deployment record and two-identity online check are present (v0.1.1)',
    'Services startup smoke runs live-wired on the deterministic SMOKE transport with recorded game sends and no preview-era checks',
    'Services New request is a standalone bottom-centre live popup (not a Services modal), works with Services closed, and records one Invite/Decline game action'
  ]) {
    assert.ok(audit.includes(phrase), `audit should contain the live check: ${phrase}`);
  }
  assert.equal(audit.includes('Services preview menu, window, requests and incoming popup are wired'), false);
  assert.equal(audit.includes('queues the decline whisper'), false);
  assert.ok(audit.includes("servicesPoe1BossesOk"));
  assert.ok(audit.includes("servicesIsolationOk"));
});
