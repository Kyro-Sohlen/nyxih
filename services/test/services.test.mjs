import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { parseRequestCode, whisperText } from '../src/domain.js';
import { createSqliteD1 } from '../src/node-d1.js';

const LEAGUE = 'Conquerors of Wraeclast';
const ADMIN = 'test-admin-secret';

function makeEnv() {
  const db = createSqliteD1();
  let clock = 1_800_000_000;
  const app = createApp({ DB: db, ADMIN_TOKEN: ADMIN }, { now: () => clock });
  return {
    app,
    db,
    now: () => clock,
    advance: (seconds) => {
      clock += seconds;
    }
  };
}

async function api(app, method, path, { token, body, ip = '203.0.113.10', headers = {} } = {}) {
  const finalHeaders = {
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(ip ? { 'cf-connecting-ip': ip } : {}),
    ...headers
  };
  let payload;
  if (body !== undefined) {
    finalHeaders['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await app.fetch(
    new Request(`https://services.test${path}`, { method, headers: finalHeaders, body: payload })
  );
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* non-JSON */
  }
  return { status: response.status, body: data, headers: response.headers };
}

let ipCounter = 10;
function nextIp() {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

async function register(app, { name = 'Seller', account = 'Account1', character = 'SellerChar', discord = 'seller#1', region = 'EU' } = {}) {
  const response = await api(app, 'POST', '/auth/link', {
    ip: nextIp(),
    body: {
      poeAccount: account,
      poeCharacter: character,
      displayName: name,
      contactDiscord: discord,
      region
    }
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return { token: response.body.token, user: response.body.user };
}

async function heartbeat(app, account, options = {}) {
  const {
    game = 'poe2',
    league = LEAGUE,
    character = 'SellerChar',
    cls = 'Monk',
    level = 92,
    accepting = true,
    afk = false,
    inGame = true
  } = options;
  const response = await api(app, 'POST', '/presence', {
    token: account.token,
    body: { game, league, character, class: cls, level, inGame, accepting, afk }
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body;
}

async function createListing(app, account, overrides = {}) {
  const payload = {
    game: 'poe2',
    league: LEAGUE,
    category: 'carries',
    subtype: 'boss',
    title: 'Maven carry',
    description: 'Fast Maven kill, your loot.',
    priceAmount: 80,
    priceCurrency: 'divine',
    region: 'EU',
    details: { target: 'Maven', lootRule: 'your_loot', spots: 3 },
    ...overrides
  };
  const response = await api(app, 'POST', '/listings', { token: account.token, body: payload });
  return response;
}

async function setupSeller(app, overrides = {}) {
  const seller = await register(app, {
    name: overrides.name || 'Seller',
    account: overrides.account || `Account${nextIp()}`,
    character: overrides.character || 'SellerChar',
    discord: overrides.discord || 'seller#1',
    region: overrides.region || 'EU'
  });
  if (overrides.heartbeat !== false) {
    await heartbeat(app, seller, {
      character: overrides.character || 'SellerChar',
      accepting: overrides.accepting !== false,
      afk: overrides.afk === true,
      inGame: overrides.inGame !== false,
      game: overrides.game || 'poe2',
      league: overrides.league || LEAGUE,
      level: overrides.level || 92
    });
  }
  return seller;
}

async function setupBuyer(app, overrides = {}) {
  const buyer = await register(app, {
    name: overrides.name || 'Buyer',
    account: overrides.account || `Buyer${nextIp()}`,
    character: overrides.character || 'BuyerChar',
    discord: overrides.discord || 'buyer#1',
    region: overrides.region || 'EU'
  });
  if (overrides.heartbeat !== false) {
    await heartbeat(app, buyer, {
      character: overrides.character || 'BuyerChar',
      accepting: false,
      game: overrides.game || 'poe2',
      league: overrides.league || LEAGUE,
      level: overrides.level || 42,
      cls: 'Ranger'
    });
  }
  return buyer;
}

test('health, meta and auth/link basics', async () => {
  const { app } = makeEnv();
  const health = await api(app, 'GET', '/health', { ip: null });
  assert.equal(health.status, 200);
  assert.equal(health.body.service, 'nyxih-services');

  const meta = await api(app, 'GET', '/meta', { ip: null });
  assert.equal(meta.status, 200);
  assert.deepEqual(
    meta.body.categories.map((group) => group.label),
    ['Carries', 'Crafting services', 'Bulk exchange']
  );
  assert.deepEqual(
    meta.body.categories[0].subtypes.map((subtype) => subtype.label),
    ['Boss carry', 'Trial carry', 'Leveling carry', 'Map carry', 'Challenges', 'Other']
  );
  assert.equal(meta.body.ttl.presence, 180);

  const badLink = await api(app, 'POST', '/auth/link', {
    ip: nextIp(),
    body: { poeCharacter: 'SellerChar', region: 'MARS' }
  });
  assert.equal(badLink.status, 400);

  const seller = await register(app, { name: 'SellerOne', account: 'Account#1234', character: 'SellerOne', discord: 'seller#1' });
  assert.match(seller.token, /^nxs_[a-f0-9]{64}$/);

  const me = await api(app, 'GET', '/me', { token: seller.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.poeAccount, 'Account#1234');
  assert.equal(me.body.user.poeCharacter, 'SellerOne');
  assert.equal(me.body.presence, null);

  const patched = await api(app, 'PATCH', '/me', {
    token: seller.token,
    body: { contactIgn: 'SellerIGN', showLevel: false, region: 'NA' }
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.user.region, 'NA');
  assert.equal(patched.body.user.showLevel, false);

  const noAuth = await api(app, 'GET', '/me', { ip: null });
  assert.equal(noAuth.status, 401);
  const badToken = await api(app, 'GET', '/me', { token: 'nxs_' + '0'.repeat(64) });
  assert.equal(badToken.status, 401);
});

test('auth/link requires a character; display name is optional and falls back to it', async () => {
  const { app } = makeEnv();

  // Missing character fails on poeCharacter, even with a display name/account.
  for (const body of [
    {},
    { displayName: 'No Character' },
    { poeAccount: 'AccountOnly#1234', displayName: 'Account Only' }
  ]) {
    const response = await api(app, 'POST', '/auth/link', { ip: nextIp(), body });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    assert.equal(response.body.error.field, 'poeCharacter');
  }

  // Invalid characters fail on the same field.
  for (const poeCharacter of ['X', 'Bad<Char>', 'a'.repeat(33)]) {
    const response = await api(app, 'POST', '/auth/link', { ip: nextIp(), body: { poeCharacter } });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    assert.equal(response.body.error.field, 'poeCharacter');
  }

  // Character alone: display name falls back to it; account and region stay optional.
  const charOnly = await api(app, 'POST', '/auth/link', {
    ip: nextIp(),
    body: { poeCharacter: 'CharOnly' }
  });
  assert.equal(charOnly.status, 201, JSON.stringify(charOnly.body));
  assert.equal(charOnly.body.user.poeCharacter, 'CharOnly');
  assert.equal(charOnly.body.user.displayName, 'CharOnly');
  assert.equal(charOnly.body.user.poeAccount, null);
  assert.equal(charOnly.body.user.region, null);

  // Blank/whitespace display name also falls back to the character.
  const blankName = await api(app, 'POST', '/auth/link', {
    ip: nextIp(),
    body: { poeCharacter: 'BlankNameChar', displayName: '   ' }
  });
  assert.equal(blankName.status, 201, JSON.stringify(blankName.body));
  assert.equal(blankName.body.user.displayName, 'BlankNameChar');

  // Old clients that send both fields keep their chosen display name.
  const both = await api(app, 'POST', '/auth/link', {
    ip: nextIp(),
    body: {
      poeAccount: 'BothAccount#1234',
      poeCharacter: 'BothChar',
      displayName: 'Chosen Name',
      region: 'EU'
    }
  });
  assert.equal(both.status, 201, JSON.stringify(both.body));
  assert.equal(both.body.user.poeCharacter, 'BothChar');
  assert.equal(both.body.user.displayName, 'Chosen Name');
  assert.equal(both.body.user.poeAccount, 'BothAccount#1234');

  // PATCH /me: a supplied display name must stay non-empty; character is optional.
  const patched = await api(app, 'PATCH', '/me', {
    token: both.body.token,
    body: { displayName: 'Updated Name', poeCharacter: 'RenamedChar' }
  });
  assert.equal(patched.status, 200, JSON.stringify(patched.body));
  assert.equal(patched.body.user.displayName, 'Updated Name');
  assert.equal(patched.body.user.poeCharacter, 'RenamedChar');

  const emptyName = await api(app, 'PATCH', '/me', {
    token: both.body.token,
    body: { displayName: '   ' }
  });
  assert.equal(emptyName.status, 400, JSON.stringify(emptyName.body));
  assert.equal(emptyName.body.error.field, 'displayName');

  const untouchedName = await api(app, 'PATCH', '/me', {
    token: both.body.token,
    body: { contactIgn: 'KeepName' }
  });
  assert.equal(untouchedName.status, 200, JSON.stringify(untouchedName.body));
  assert.equal(untouchedName.body.user.displayName, 'Updated Name');
});

test('listing categories validate structured fields and enforce limits', async () => {
  const { app, advance } = makeEnv();
  const seller = await setupSeller(app, { heartbeat: false });

  const valid = [
    {
      category: 'carries',
      subtype: 'boss',
      title: 'Maven carry',
      // Open spots may be 0 when every spot is filled after party joins.
      details: { target: 'Maven', lootRule: 'your_loot', spots: 0 }
    },
    {
      category: 'carries',
      subtype: 'trial',
      title: 'Sekhemas carry',
      details: { target: 'Trial of the Sekhemas', lootRule: 'your_loot' }
    },
    {
      category: 'carries',
      subtype: 'leveling',
      title: 'Act 1-3 XP run',
      details: { target: 'Acts 1-3', lootRule: 'not_applicable' }
    },
    {
      category: 'carries',
      subtype: 'map',
      title: 'T15 map carry',
      details: { target: 'T15 maps', lootRule: 'not_applicable' }
    },
    {
      category: 'carries',
      subtype: 'challenges',
      title: 'League challenges help',
      details: { target: 'Conquerors challenges', lootRule: 'not_applicable', challengeCount: 5 }
    }
  ];
  for (const item of valid) {
    const response = await createListing(app, seller, item);
    assert.equal(response.status, 201, JSON.stringify(response.body));
    assert.equal(response.body.listing.category, item.category);
    assert.equal(response.body.listing.subtype, item.subtype);
    assert.equal(response.body.listing.seller.available, false);
  }

  // 6th active listing is refused.
  const overLimit = await createListing(app, seller, { heartbeat: false });
  assert.equal(overLimit.status, 409);
  assert.equal(overLimit.body.error.code, 'listing_limit');

  // Remove one, then add the remaining categories one at a time.
  const mine = await api(app, 'GET', '/me/listings', { token: seller.token });
  assert.equal(mine.body.listings.length, 5);
  const ids = mine.body.listings.map((item) => item.id);
  for (const id of ids.slice(0, 3)) {
    const removed = await api(app, 'DELETE', `/listings/${id}`, { token: seller.token });
    assert.equal(removed.status, 200);
  }

  const other = await createListing(app, seller, {
    category: 'carries',
    subtype: 'other',
    title: 'Other carry',
    details: { target: 'Special request', lootRule: 'not_applicable' }
  });
  assert.equal(other.status, 201, JSON.stringify(other.body));

  const crafting = await createListing(app, seller, {
    category: 'crafting',
    subtype: 'crafting',
    title: 'Bench craft service',
    details: { craft: '6-link bench craft', collateral: 'seller', materials: 'buyer', item: 'Body armour' }
  });
  assert.equal(crafting.status, 201, JSON.stringify(crafting.body));
  assert.equal(crafting.body.listing.categoryLabel, 'Crafting services');

  const bulk = await createListing(app, seller, {
    category: 'bulk',
    subtype: 'bulk',
    title: 'Bulk fragments',
    details: {
      bulkType: 'fragments',
      quantity: 40,
      unit: 'sets',
      minQuantity: 5,
      preview: '40x full boss fragment sets',
      regex: 'T1[0-9]'
    }
  });
  assert.equal(bulk.status, 201, JSON.stringify(bulk.body));
  assert.equal(bulk.body.listing.details.quantity, 40);

  // PoE1 Bestiary bulk posts use their own "beasts" bulk type; long beast
  // names (previously cut off by the 24-char unit cap) must be accepted.
  const beastSeller = await setupSeller(app, { heartbeat: false, name: 'BeastSeller' });
  const beasts = await createListing(app, beastSeller, {
    game: 'poe1',
    league: 'Standard',
    category: 'bulk',
    subtype: 'bulk',
    title: 'Bestiary bulk',
    details: {
      bulkType: 'beasts',
      quantity: 5,
      unit: 'Farric Flame Hellion Alpha'
    }
  });
  assert.equal(beasts.status, 201, JSON.stringify(beasts.body));
  assert.equal(beasts.body.listing.details.bulkType, 'beasts');
  assert.equal(beasts.body.listing.details.unit, 'Farric Flame Hellion Alpha');

  // Invalid details/text/price.
  const invalidCases = [
    { category: 'carries', subtype: 'boss', title: 'Bad', details: { target: 'Maven' } },
    {
      category: 'carries',
      subtype: 'leveling',
      title: 'Bad',
      details: { target: 'Acts', lootRule: 'your_loot' }
    },
    {
      category: 'crafting',
      subtype: 'crafting',
      title: 'Bad',
      details: { craft: 'x', collateral: 'seller', materials: 'buyer', accountAccess: true }
    },
    {
      category: 'bulk',
      subtype: 'bulk',
      title: 'Bad',
      details: { bulkType: 'maps', quantity: 0, unit: 'maps' }
    },
    {
      category: 'bulk',
      subtype: 'bulk',
      title: 'Bad link',
      details: { bulkType: 'maps', quantity: 1, unit: 'maps' },
      description: 'Join https://discord.gg/example for this'
    },
    {
      category: 'carries',
      subtype: 'boss',
      title: 'Bad <b>title</b>',
      details: { target: 'Maven', lootRule: 'your_loot' }
    },
    { category: 'carries', subtype: 'boss', title: 'Bad price', priceAmount: -1, details: { target: 'Maven', lootRule: 'your_loot' } },
    { category: 'carries', subtype: 'nope', title: 'Bad subtype', details: { target: 'Maven', lootRule: 'your_loot' } }
  ];
  for (const item of invalidCases) {
    const response = await createListing(app, seller, item);
    assert.equal(response.status, 400, `${item.title}: ${JSON.stringify(response.body)}`);
  }

  // Bump cooldown.
  const bump1 = await api(app, 'POST', `/listings/${bulk.body.listing.id}/bump`, { token: seller.token });
  assert.equal(bump1.status, 429);
  advance(3601);
  const bump2 = await api(app, 'POST', `/listings/${bulk.body.listing.id}/bump`, { token: seller.token });
  assert.equal(bump2.status, 200);
});

test('presence heartbeat drives online, AFK, availability and board filters', async () => {
  const { app, advance } = makeEnv();
  const seller = await setupSeller(app, { heartbeat: false });
  const boss = await createListing(app, seller);
  assert.equal(boss.status, 201);
  const bulk = await createListing(app, seller, {
    category: 'bulk',
    subtype: 'bulk',
    title: 'Bulk maps',
    details: { bulkType: 'maps', quantity: 20, unit: 'maps' },
    region: 'NA'
  });
  assert.equal(bulk.status, 201);

  const before = await api(app, 'GET', '/board', { ip: null });
  assert.equal(before.status, 200);
  assert.equal(before.body.listings.length, 0);

  await heartbeat(app, seller, { character: 'CarryChar', accepting: true, level: 95 });
  let board = await api(app, 'GET', `/board?game=poe2&league=${encodeURIComponent(LEAGUE)}&category=carries&subtype=boss`, { ip: null });
  assert.equal(board.status, 200);
  assert.equal(board.body.listings.length, 1);
  let listing = board.body.listings[0];
  assert.equal(listing.id, boss.body.listing.id);
  assert.equal(listing.seller.available, true);
  assert.equal(listing.seller.online, true);
  assert.equal(listing.seller.character, 'CarryChar');
  assert.equal(listing.seller.level, 95);
  assert.equal(listing.seller.characterClass, 'Monk');
  assert.equal(listing.reviews.completedRequests, 0);

  // Unavailable filters exclude AFK, not accepting, stale and offline sellers.
  await heartbeat(app, seller, { character: 'CarryChar', accepting: true, afk: true });
  board = await api(app, 'GET', '/board?available=1', { ip: null });
  assert.equal(board.body.listings.length, 0);
  board = await api(app, 'GET', '/board?available=0', { ip: null });
  assert.equal(board.body.listings.length, 2);
  assert.equal(board.body.listings[0].seller.afk, true);
  assert.equal(board.body.listings[0].seller.available, false);

  await heartbeat(app, seller, { character: 'CarryChar', accepting: false, afk: false });
  board = await api(app, 'GET', '/board?available=1', { ip: null });
  assert.equal(board.body.listings.length, 0);

  await heartbeat(app, seller, { character: 'CarryChar', accepting: true });
  advance(181);
  board = await api(app, 'GET', '/board?available=1', { ip: null });
  assert.equal(board.body.listings.length, 0);
  board = await api(app, 'GET', '/board?available=0', { ip: null });
  assert.equal(board.body.listings.length, 2);
  assert.equal(board.body.listings[0].seller.online, false);
  assert.ok(board.body.listings[0].seller.lastSeenAt > 0);

  // Offline heartbeat is immediate.
  await heartbeat(app, seller, { character: 'CarryChar', accepting: true, inGame: true });
  await heartbeat(app, seller, { character: 'CarryChar', accepting: false, inGame: false });
  board = await api(app, 'GET', '/board?available=0', { ip: null });
  assert.equal(board.body.listings.some((item) => item.seller.online), false);

  // Filters: region/category/bulk and q.
  board = await api(app, 'GET', '/board?available=0&category=bulk&region=NA&q=bulk%20maps', { ip: null });
  assert.equal(board.body.listings.length, 1);
  assert.equal(board.body.listings[0].id, bulk.body.listing.id);

  // Hide level when the seller opts out; character is still shown for whisper.
  const patched = await api(app, 'PATCH', '/me', { token: seller.token, body: { showLevel: false } });
  assert.equal(patched.status, 200);
  await heartbeat(app, seller, { character: 'CarryChar', accepting: true, level: 95 });
  board = await api(app, 'GET', '/board?available=1', { ip: null });
  assert.equal(board.body.listings[0].seller.level, null);
  assert.equal(board.body.listings[0].seller.character, 'CarryChar');
});

test('request -> accept -> invite -> done -> buyer complete -> review', async () => {
  const { app, advance } = makeEnv();
  const seller = await setupSeller(app, { character: 'CarryChar', account: 'CarryAccount' });
  const buyer = await setupBuyer(app, { character: 'BuyerChar', account: 'BuyerAccount' });
  const listing = await createListing(app, seller);
  assert.equal(listing.status, 201);
  const listingId = listing.body.listing.id;

  // Buyer must be in game; seller must be available.
  const req = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(req.status, 201, JSON.stringify(req.body));
  const request = req.body.request;
  assert.match(request.code, /^NX-[A-Z0-9]{8}$/);
  assert.equal(request.status, 'pending');
  assert.equal(request.buyerCharacter, 'BuyerChar');
  assert.equal(request.sellerCharacter, 'CarryChar');
  // Initial whisper has no code: `requests: <summary>` only.
  assert.equal(req.body.whisperText, 'requests: Boss carry — Maven — 80 divine');
  assert.equal(req.body.whisperText.includes(request.code), false);
  assert.equal(req.body.whisperText.includes('Nyxih'), false);
  assert.equal(parseRequestCode(req.body.whisperText), null);
  assert.equal(request.actions.canAccept, false);
  assert.equal(request.role, 'buyer');

  // Duplicate active request is refused; a different buyer is fine.
  const dup = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'already_requested');

  // Seller sees it by code and marks it seen.
  const incoming = await api(app, 'GET', `/requests/code/${request.code}`, { token: seller.token });
  assert.equal(incoming.status, 200);
  assert.equal(incoming.body.request.status, 'seen');
  assert.equal(incoming.body.request.actions.canAccept, true);
  assert.equal(incoming.body.request.buyer.character, 'BuyerChar');

  // Buyer cannot accept, non-participant cannot read.
  const buyerAccept = await api(app, 'POST', `/requests/${request.id}/accept`, { token: buyer.token });
  assert.equal(buyerAccept.status, 403);
  const stranger = await setupBuyer(app, { heartbeat: false });
  const strangerGet = await api(app, 'GET', `/requests/${request.id}`, { token: stranger.token });
  assert.equal(strangerGet.status, 404);

  // Accept (one reply whisper candidate), then invite (separate click).
  const accepted = await api(app, 'POST', `/requests/${request.id}/accept`, { token: seller.token });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.request.status, 'accepted');
  assert.equal(accepted.body.replyWhisper, `Nyxih #${request.code} accepted — invite coming`);
  // Seller reply whispers carry the code and must parse back to it.
  assert.equal(parseRequestCode(accepted.body.replyWhisper), request.code);
  assert.equal(accepted.body.request.actions.canInvite, true);

  const invited = await api(app, 'POST', `/requests/${request.id}/invite`, { token: seller.token });
  assert.equal(invited.status, 200);
  assert.equal(invited.body.request.status, 'invited');
  assert.equal(invited.body.inviteCommand, '/invite BuyerChar');

  // Buyer polling sees accepted/invited; can complete; seller marks done.
  let mine = await api(app, 'GET', '/requests/mine?role=buyer', { token: buyer.token });
  assert.equal(mine.body.requests[0].status, 'invited');
  assert.equal(mine.body.requests[0].actions.canComplete, true);
  const done = await api(app, 'POST', `/requests/${request.id}/done`, { token: seller.token });
  assert.equal(done.status, 200);
  assert.equal(done.body.request.sellerDone, true);

  // Review is not allowed before buyer confirmation.
  const earlyReview = await api(app, 'POST', `/requests/${request.id}/review`, {
    token: buyer.token,
    body: { value: 1, body: 'Too early' }
  });
  assert.equal(earlyReview.status, 409);

  const completed = await api(app, 'POST', `/requests/${request.id}/complete`, { token: buyer.token });
  assert.equal(completed.status, 200);
  assert.equal(completed.body.request.status, 'completed');
  assert.equal(completed.body.request.actions.canReview, true);

  // Seller cannot review; buyer reviews once with optional text.
  const sellerReview = await api(app, 'POST', `/requests/${request.id}/review`, {
    token: seller.token,
    body: { value: 1 }
  });
  assert.equal(sellerReview.status, 403);
  const review = await api(app, 'POST', `/requests/${request.id}/review`, {
    token: buyer.token,
    body: { value: 1, body: 'Fast and friendly run.' }
  });
  assert.equal(review.status, 201, JSON.stringify(review.body));
  assert.equal(review.body.request.review.value, 1);
  assert.equal(review.body.request.review.body, 'Fast and friendly run.');
  assert.equal(review.body.request.actions.canReview, false);
  assert.equal(review.body.sellerReviews.positive, 1);
  assert.equal(review.body.sellerReviews.positivePct, 100);
  assert.equal(review.body.sellerReviews.completedRequests, 1);

  const dupReview = await api(app, 'POST', `/requests/${request.id}/review`, {
    token: buyer.token,
    body: { value: 1 }
  });
  assert.equal(dupReview.status, 409);

  // Public seller reviews + board summary.
  const reviews = await api(app, 'GET', `/sellers/${seller.user.id}/reviews`, { ip: null });
  assert.equal(reviews.status, 200);
  assert.equal(reviews.body.reviews.length, 1);
  assert.equal(reviews.body.reviews[0].buyerCharacter, 'BuyerChar');
  assert.equal(reviews.body.reviews[0].body, 'Fast and friendly run.');
  const board = await api(app, 'GET', `/board?available=1&game=poe2&league=${encodeURIComponent(LEAGUE)}`, { ip: null });
  const card = board.body.listings.find((item) => item.id === listingId);
  assert.ok(card);
  assert.equal(card.reviews.positive, 1);
  assert.equal(card.reviews.completedRequests, 1);

  // Buyer can edit/delete their own review within the window.
  const reviewId = review.body.request.review.id;
  const edited = await api(app, 'PATCH', `/reviews/${reviewId}`, {
    token: buyer.token,
    body: { body: 'Updated review text.' }
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.request.review.body, 'Updated review text.');

  // Complete a second request from another buyer to exercise seller voting summary.
  const buyer2 = await setupBuyer(app, { character: 'BuyerTwo', account: 'BuyerTwoAccount' });
  advance(11);
  const req2 = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer2.token });
  assert.equal(req2.status, 201, JSON.stringify(req2.body));
  await api(app, 'POST', `/requests/${req2.body.request.id}/accept`, { token: seller.token });
  await api(app, 'POST', `/requests/${req2.body.request.id}/invite`, { token: seller.token });
  await api(app, 'POST', `/requests/${req2.body.request.id}/complete`, { token: buyer2.token });
  const review2 = await api(app, 'POST', `/requests/${req2.body.request.id}/review`, {
    token: buyer2.token,
    body: { value: -1, body: 'Long wait.' }
  });
  assert.equal(review2.status, 201, JSON.stringify(review2.body));
  assert.equal(review2.body.sellerReviews.positive, 1);
  assert.equal(review2.body.sellerReviews.negative, 1);
  assert.equal(review2.body.sellerReviews.positivePct, 50);
});

test('whisper text carries no code; request codes parse from replies and legacy text', () => {
  const summary = 'Boss carry — Maven — 80 divine';
  assert.equal(whisperText(summary), `requests: ${summary}`);
  assert.equal(whisperText('x'.repeat(300)).length, 220);

  // The code-free initial whisper is not a code-bearing message.
  assert.equal(parseRequestCode(`requests: ${summary}`), null);
  assert.equal(parseRequestCode('Boss carry — Maven — 80 divine'), null);
  assert.equal(parseRequestCode('chat with NX-AB12CD34 in it'), null);

  // Seller replies (`Nyxih #… accepted|declined`) parse to the request code.
  assert.equal(parseRequestCode('Nyxih #NX-AB12CD34 accepted — invite coming'), 'NX-AB12CD34');
  assert.equal(parseRequestCode('Nyxih #NX-AB12CD34 declined'), 'NX-AB12CD34');
  assert.equal(parseRequestCode('nyxih #nx-ab12cd34 accepted'), 'NX-AB12CD34');
  // The legacy initial format still parses for old logs/queued whispers.
  assert.equal(
    parseRequestCode('Nyxih request #NX-AB12CD34: Boss carry — Maven — 80 divine'),
    'NX-AB12CD34'
  );
  assert.equal(parseRequestCode(null), null);
});

test('pause and resume: seller-only, board visibility, expiry and removed guards', async () => {
  const { app, advance } = makeEnv();
  const seller = await setupSeller(app, { character: 'PauseSeller' });
  const buyer = await setupBuyer(app, { character: 'PauseBuyer' });
  const listing = await createListing(app, seller, { title: 'Pausable carry' });
  assert.equal(listing.status, 201);
  const listingId = listing.body.listing.id;

  // Seller-only: unauthenticated (401), buyer/stranger (403), admin token is not a service token.
  const noAuth = await api(app, 'POST', `/listings/${listingId}/pause`, { ip: null });
  assert.equal(noAuth.status, 401);
  const buyerPause = await api(app, 'POST', `/listings/${listingId}/pause`, { token: buyer.token });
  assert.equal(buyerPause.status, 403);
  const stranger = await setupBuyer(app, { heartbeat: false });
  const strangerResume = await api(app, 'POST', `/listings/${listingId}/resume`, { token: stranger.token });
  assert.equal(strangerResume.status, 403);
  const adminPause = await api(app, 'POST', `/listings/${listingId}/pause`, { token: ADMIN, ip: null });
  assert.equal(adminPause.status, 401);
  const missing = await api(app, 'POST', '/listings/lst_missing/pause', { token: seller.token });
  assert.equal(missing.status, 404);

  // open -> paused: leaves the board and rejects new requests; repeat pause is a no-op.
  let board = await api(app, 'GET', '/board?available=1', { ip: null });
  assert.equal(board.body.listings.some((item) => item.id === listingId), true);
  const paused = await api(app, 'POST', `/listings/${listingId}/pause`, { token: seller.token });
  assert.equal(paused.status, 200);
  assert.equal(paused.body.ok, true);
  assert.equal(paused.body.listing.id, listingId);
  assert.equal(paused.body.listing.status, 'paused');
  const pausedAgain = await api(app, 'POST', `/listings/${listingId}/pause`, { token: seller.token });
  assert.equal(pausedAgain.status, 200);
  assert.equal(pausedAgain.body.listing.status, 'paused');
  board = await api(app, 'GET', '/board?available=1', { ip: null });
  assert.equal(board.body.listings.some((item) => item.id === listingId), false);
  board = await api(app, 'GET', '/board?available=0', { ip: null });
  assert.equal(board.body.listings.some((item) => item.id === listingId), false);
  const whilePaused = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(whilePaused.status, 409);
  assert.equal(whilePaused.body.error.code, 'listing_unavailable');
  const bumpPaused = await api(app, 'POST', `/listings/${listingId}/bump`, { token: seller.token });
  assert.equal(bumpPaused.status, 409);
  assert.equal(bumpPaused.body.error.code, 'listing_not_open');

  // paused -> open: back on the board and requestable; repeat resume is a no-op.
  const resumed = await api(app, 'POST', `/listings/${listingId}/resume`, { token: seller.token });
  assert.equal(resumed.status, 200);
  assert.equal(resumed.body.listing.status, 'open');
  const resumedAgain = await api(app, 'POST', `/listings/${listingId}/resume`, { token: seller.token });
  assert.equal(resumedAgain.status, 200);
  assert.equal(resumedAgain.body.listing.status, 'open');
  board = await api(app, 'GET', '/board?available=1', { ip: null });
  assert.equal(board.body.listings.some((item) => item.id === listingId), true);
  const request = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(request.status, 201, JSON.stringify(request.body));

  // Pausing later keeps existing requests (the seller can still accept/decline).
  const pausedWithRequest = await api(app, 'POST', `/listings/${listingId}/pause`, { token: seller.token });
  assert.equal(pausedWithRequest.status, 200);
  const mine = await api(app, 'GET', '/requests/mine?role=buyer', { token: buyer.token });
  assert.equal(mine.body.requests[0].status, 'pending');

  // Paused listings still expire after 48h: /me/listings reports expired and resume/pause are refused.
  advance(48 * 60 * 60 + 1);
  const mineListings = await api(app, 'GET', '/me/listings', { token: seller.token });
  assert.equal(mineListings.body.listings.find((item) => item.id === listingId).status, 'expired');
  const resumeExpired = await api(app, 'POST', `/listings/${listingId}/resume`, { token: seller.token });
  assert.equal(resumeExpired.status, 409);
  assert.equal(resumeExpired.body.error.code, 'listing_expired');
  const pauseExpired = await api(app, 'POST', `/listings/${listingId}/pause`, { token: seller.token });
  assert.equal(pauseExpired.status, 409);
  assert.equal(pauseExpired.body.error.code, 'listing_expired');

  // Removed listings reject both pause and resume.
  const second = await createListing(app, seller, { title: 'Removable carry' });
  assert.equal(second.status, 201);
  const secondId = second.body.listing.id;
  assert.equal((await api(app, 'DELETE', `/listings/${secondId}`, { token: seller.token })).status, 200);
  const pauseRemoved = await api(app, 'POST', `/listings/${secondId}/pause`, { token: seller.token });
  assert.equal(pauseRemoved.status, 409);
  assert.equal(pauseRemoved.body.error.code, 'listing_removed');
  const resumeRemoved = await api(app, 'POST', `/listings/${secondId}/resume`, { token: seller.token });
  assert.equal(resumeRemoved.status, 409);
  assert.equal(resumeRemoved.body.error.code, 'listing_removed');
});

test('DELETE /me removes identity data and per-user rate-limit rows', async () => {
  const { app, db } = makeEnv();
  const seller = await setupSeller(app, { character: 'CleanupSeller' });
  const buyer = await setupBuyer(app, { character: 'CleanupBuyer' });
  const listing = await createListing(app, seller);
  assert.equal(listing.status, 201);
  const listingId = listing.body.listing.id;
  const request = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(request.status, 201);
  const requestId = request.body.request.id;
  await api(app, 'POST', `/requests/${requestId}/accept`, { token: seller.token });
  await api(app, 'POST', `/requests/${requestId}/invite`, { token: seller.token });
  await api(app, 'POST', `/requests/${requestId}/complete`, { token: buyer.token });
  const review = await api(app, 'POST', `/requests/${requestId}/review`, {
    token: buyer.token,
    body: { value: 1, body: 'Cleanup review.' }
  });
  assert.equal(review.status, 201);
  const report = await api(app, 'POST', '/reports', {
    token: buyer.token,
    body: { targetType: 'listing', targetId: listingId, reason: 'other', note: 'Cleanup check.' }
  });
  assert.equal(report.status, 201);

  const count = (sql, ...params) => db._raw.prepare(sql).get(...params).n;
  assert.ok(count("SELECT COUNT(*) AS n FROM rate_limits WHERE key NOT LIKE 'link:%'") >= 4);

  const deletedSeller = await api(app, 'DELETE', '/me', { token: seller.token });
  assert.equal(deletedSeller.status, 200);
  assert.equal(deletedSeller.body.deleted, true);
  const deletedBuyer = await api(app, 'DELETE', '/me', { token: buyer.token });
  assert.equal(deletedBuyer.status, 200);
  assert.equal(deletedBuyer.body.deleted, true);

  for (const token of [seller.token, buyer.token]) {
    const me = await api(app, 'GET', '/me', { token });
    assert.equal(me.status, 401);
    const write = await api(app, 'POST', '/presence', {
      token,
      body: {
        game: 'poe2',
        league: LEAGUE,
        character: 'GoneChar',
        class: 'Monk',
        level: 90,
        inGame: true,
        accepting: true,
        afk: false
      }
    });
    assert.equal(write.status, 401);
  }
  for (const table of ['users', 'listings', 'presence', 'requests', 'reviews', 'reports']) {
    assert.equal(count(`SELECT COUNT(*) AS n FROM ${table}`), 0, `${table} should be empty`);
  }
  // Link throttling is per IP hash and intentionally survives; per-user keys do not.
  assert.equal(count("SELECT COUNT(*) AS n FROM rate_limits WHERE key NOT LIKE 'link:%'"), 0);
  const board = await api(app, 'GET', '/board?available=0', { ip: null });
  assert.equal(board.body.total, 0);
  assert.equal(board.body.listings.length, 0);
});

test('request guards: own listing, offline/afk buyer/seller, expiry and cooldown', async () => {
  const { app, advance } = makeEnv();
  const seller = await setupSeller(app, { character: 'SellerOne' });
  const buyer = await setupBuyer(app, { character: 'BuyerOne' });
  const listing = await createListing(app, seller);
  const listingId = listing.body.listing.id;

  const own = await api(app, 'POST', `/listings/${listingId}/request`, { token: seller.token });
  assert.equal(own.status, 409);
  assert.equal(own.body.error.code, 'own_listing');

  // Seller AFK: no request.
  await heartbeat(app, seller, { character: 'SellerOne', accepting: true, afk: true });
  let res = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'seller_unavailable');
  await heartbeat(app, seller, { character: 'SellerOne', accepting: true, afk: false });

  // Buyer offline: no request.
  await heartbeat(app, buyer, { character: 'BuyerOne', accepting: false, inGame: false });
  res = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'buyer_not_in_game');
  await heartbeat(app, buyer, { character: 'BuyerOne', accepting: false });

  // Pending request expires after 5 minutes; seller cannot accept afterwards.
  const created = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(created.status, 201);
  advance(301);
  const stale = await api(app, 'POST', `/requests/${created.body.request.id}/accept`, { token: seller.token });
  assert.equal(stale.status, 409);
  let mine = await api(app, 'GET', '/requests/mine?role=buyer', { token: buyer.token });
  assert.equal(mine.body.requests[0].status, 'expired');

  // New request after cooldown; buyer cancels.
  advance(11);
  await heartbeat(app, seller, { character: 'SellerOne', accepting: true });
  await heartbeat(app, buyer, { character: 'BuyerOne', accepting: false });
  const second = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(second.status, 201);
  const cancelled = await api(app, 'POST', `/requests/${second.body.request.id}/cancel`, { token: buyer.token });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.request.status, 'cancelled');

  // Accepted request that is never completed closes after 24h and review is unavailable.
  advance(11);
  await heartbeat(app, seller, { character: 'SellerOne', accepting: true });
  await heartbeat(app, buyer, { character: 'BuyerOne', accepting: false });
  const third = await api(app, 'POST', `/listings/${listingId}/request`, { token: buyer.token });
  assert.equal(third.status, 201);
  await api(app, 'POST', `/requests/${third.body.request.id}/accept`, { token: seller.token });
  await api(app, 'POST', `/requests/${third.body.request.id}/invite`, { token: seller.token });
  advance(24 * 60 * 60 + 1);
  const lateComplete = await api(app, 'POST', `/requests/${third.body.request.id}/complete`, { token: buyer.token });
  assert.equal(lateComplete.status, 409);
  mine = await api(app, 'GET', '/requests/mine?role=buyer', { token: buyer.token });
  assert.equal(mine.body.requests.find((item) => item.id === third.body.request.id).status, 'expired');
});

test('reports, admin moderation and bans', async () => {
  const { app, advance } = makeEnv();
  const seller = await setupSeller(app, { character: 'ReportedSeller', account: 'ReportedAccount' });
  const buyer = await setupBuyer(app, { character: 'ReporterBuyer', account: 'ReporterAccount' });
  const listing = await createListing(app, seller);
  const listingId = listing.body.listing.id;

  const report = await api(app, 'POST', '/reports', {
    token: buyer.token,
    body: { targetType: 'listing', targetId: listingId, reason: 'fake_listing', note: 'Not what was listed.' }
  });
  assert.equal(report.status, 201, JSON.stringify(report.body));

  const forced = await api(app, 'GET', '/admin/reports', { token: 'wrong-token' });
  assert.equal(forced.status, 403);
  const reports = await api(app, 'GET', '/admin/reports?status=open', { token: ADMIN, ip: null });
  assert.equal(reports.status, 200);
  assert.equal(reports.body.reports.length, 1);
  const reportId = reports.body.reports[0].id;
  const resolved = await api(app, 'POST', `/admin/reports/${reportId}/resolve`, {
    token: ADMIN,
    body: { action: 'removed', note: 'Confirmed fake.' }
  });
  assert.equal(resolved.status, 200);

  // Admin removes the listing; it disappears from the public board.
  const removed = await api(app, 'POST', `/admin/listings/${listingId}/remove`, {
    token: ADMIN,
    body: {}
  });
  assert.equal(removed.status, 200);
  let board = await api(app, 'GET', '/board?available=0', { ip: null });
  assert.equal(board.body.listings.length, 0);

  // Ban seller; token writes are rejected, /me still reports the ban.
  const banned = await api(app, 'POST', `/admin/users/${seller.user.id}/ban`, {
    token: ADMIN,
    body: { banned: true, reason: 'Fake listing' }
  });
  assert.equal(banned.status, 200);
  const bannedPost = await createListing(app, seller, { heartbeat: false });
  assert.equal(bannedPost.status, 403);
  const bannedMe = await api(app, 'GET', '/me', { token: seller.token });
  assert.equal(bannedMe.status, 200);
  assert.equal(bannedMe.body.user.banned, true);

  // Admin review removal.
  const seller2 = await setupSeller(app, { character: 'GoodSeller', account: 'GoodSellerAccount' });
  const buyer2 = await setupBuyer(app, { character: 'GoodBuyer', account: 'GoodBuyerAccount' });
  const listing2 = await createListing(app, seller2);
  advance(11);
  const request = await api(app, 'POST', `/listings/${listing2.body.listing.id}/request`, { token: buyer2.token });
  assert.equal(request.status, 201);
  await api(app, 'POST', `/requests/${request.body.request.id}/accept`, { token: seller2.token });
  await api(app, 'POST', `/requests/${request.body.request.id}/invite`, { token: seller2.token });
  await api(app, 'POST', `/requests/${request.body.request.id}/complete`, { token: buyer2.token });
  const review = await api(app, 'POST', `/requests/${request.body.request.id}/review`, {
    token: buyer2.token,
    body: { value: 1, body: 'Nice.' }
  });
  assert.equal(review.status, 201);
  const reviewId = review.body.request.review.id;
  const removeReview = await api(app, 'POST', `/admin/reviews/${reviewId}/remove`, {
    token: ADMIN,
    body: { reason: 'Test removal' }
  });
  assert.equal(removeReview.status, 200);
  const reviews = await api(app, 'GET', `/sellers/${seller2.user.id}/reviews`, { ip: null });
  assert.equal(reviews.body.reviews.length, 0);
  assert.equal(reviews.body.summary.positive, 0);
});
