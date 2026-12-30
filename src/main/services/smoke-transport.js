'use strict';

/**
 * Deterministic in-process Services transport for `--smoke`.
 *
 * Zero network, zero real game input, zero real token/userData writes:
 *   - `fetchImpl` is an in-memory fake of the Worker API (v0.1.1 routes),
 *   - `game` records focuses / game sends / clipboard copies instead of typing,
 *   - the service token is injected into a memory-only token store and never
 *     written to disk.
 *
 * Seed: 5 sellers/listings across PoE 1 and PoE 2, one own open listing, one
 * pending incoming request for the linked seller, one active outgoing buyer
 * request (invited) and one completed-unreviewed outgoing request, plus reviews
 * and a fake request history for stats.
 *
 * Smoke hooks (see main.js `createServicesRuntime` / `installServicesRuntime`):
 *   const smoke = servicesSmoke;                 // { transport, game }
 *   smoke.transport.ids                           // stable seed ids
 *   smoke.transport.requestIncomingWhisper()      // log event for the whisper matcher
 *   smoke.transport.requestReplyWhisper(id)       // seller reply whisper event
 *   smoke.transport.areaEvent('join', id)         // party/area span event
 *   smoke.transport.snapshot()                    // deep copy of fake server state
 *   smoke.game.state.sends / copies / focuses     // recorded game actions
 *   smoke.game.state.failSends = true             // exercise clipboard fallback
 */

const CATEGORY_TREE = {
  carries: {
    label: 'Carries',
    subtypes: {
      boss: 'Boss carry',
      trial: 'Trial carry',
      leveling: 'Leveling carry',
      map: 'Map carry',
      challenges: 'Challenges',
      other: 'Other'
    }
  },
  crafting: { label: 'Crafting services', subtypes: { crafting: 'Crafting service' } },
  bulk: { label: 'Bulk exchange', subtypes: { bulk: 'Bulk exchange' } }
};

const REPORT_REASONS = [
  'scam',
  'banned_service',
  'rmt',
  'abusive',
  'abusive_review',
  'spam',
  'fake_listing',
  'other'
];
const REVIEW_WINDOW_SEC = 24 * 60 * 60;
const LISTING_TTL_BY_CATEGORY = { carries: 60 * 60, crafting: 24 * 60 * 60, bulk: 24 * 60 * 60 };
const listingTtlSeconds = (category) => LISTING_TTL_BY_CATEGORY[category] || 24 * 60 * 60;
const PENDING_TTL_SEC = 5 * 60;
const ACTIVE_TTL_SEC = 24 * 60 * 60;
const PRESENCE_TTL_SEC = 180;
const MAX_ACTIVE_LISTINGS = 5;

// A realistic-looking fixed token (`nxs_` + 64 hex chars), memory only.
const SMOKE_TOKEN = `nxs_${'5c0ffe'.repeat(10)}abcd`;
const SEED_TOKENS = {
  buyerAstra: `nxs_${'a57a'.repeat(16)}`,
  buyerKael: `nxs_${'ca31'.repeat(16)}`,
  sellerVaal: `nxs_${'faa1'.repeat(16)}`,
  sellerWarden: `nxs_${'0a2d'.repeat(16)}`,
  sellerBench: `nxs_${'beac'.repeat(16)}`
};
const SMOKE_PROFILE = {
  game: 'poe2',
  league: 'Conquerors of Wraeclast',
  character: 'NyxihTester',
  className: 'Stormweaver',
  level: 87
};
const SMOKE_IDS = {
  user: 'usr_smoke_self',
  ownListing: 'lst_smoke_own',
  incomingRequest: 'req_smoke_in',
  incomingRequest2: 'req_smoke_in_kael',
  outgoingRequest: 'req_smoke_out',
  completedRequest: 'req_smoke_out_done',
  bossListing: 'lst_smoke_boss',
  trialListing: 'lst_smoke_trial',
  poe1Listing: 'lst_smoke_poe1',
  craftListing: 'lst_smoke_craft',
  sellerVaal: 'usr_smoke_vaal',
  sellerWarden: 'usr_smoke_warden',
  sellerBench: 'usr_smoke_bench',
  buyerAstra: 'usr_smoke_astra',
  buyerKael: 'usr_smoke_kael'
};
const SMOKE_INCOMING_SUMMARY = 'Map carry — T16 Waystones (5 runs) — 30 chaos';
const SMOKE_OUTGOING_SUMMARY = 'Boss carry — The Arbiter & Xesht (T15+) — 2 divine';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function categoryMeta(category, subtype) {
  const group = CATEGORY_TREE[category] || CATEGORY_TREE.carries;
  const key = subtype && group.subtypes[subtype] ? subtype : Object.keys(group.subtypes)[0];
  return { category: category in CATEGORY_TREE ? category : 'carries', subtype: key, categoryLabel: group.label, subtypeLabel: group.subtypes[key] };
}

function priceLabel(amount, currency) {
  const number = Number(amount);
  if (!Number.isFinite(number) || number <= 0) return 'free';
  const rounded = Number.isInteger(number) ? String(number) : number.toFixed(2);
  return `${rounded} ${String(currency || '').toLowerCase()}`;
}

function listingSummary(listing) {
  const details = listing.details || {};
  const info = categoryMeta(listing.category, listing.subtype);
  let focus = '';
  if (listing.category === 'carries') focus = details.target || listing.title;
  else if (listing.category === 'crafting') focus = details.craft || listing.title;
  else focus = `${details.bulkType || 'bulk'} x${details.quantity ?? '?'} ${details.unit || ''}`.trim();
  const base = `${info.subtypeLabel} — ${focus || listing.title} — ${priceLabel(
    listing.priceAmount,
    listing.priceCurrency
  )}`;
  return base.length > 140 ? `${base.slice(0, 137)}…` : base;
}

function createSmokeGameAdapter() {
  const state = { focuses: 0, sends: [], copies: [], failSends: false, failCopies: false };
  return {
    state,
    focus: async () => {
      state.focuses += 1;
      return { ok: true };
    },
    send: async (text) => {
      state.sends.push(String(text));
      if (state.failSends) return { ok: false, reason: 'smoke-send-failed' };
      return { ok: true };
    },
    copy: (text) => {
      state.copies.push(String(text));
      return !state.failCopies;
    },
    reset() {
      state.focuses = 0;
      state.sends = [];
      state.copies = [];
      state.failSends = false;
      state.failCopies = false;
    }
  };
}

/** Reject a promise with a fake API error response (kept as a value). */
function errorPayload(status, code, message, field) {
  return {
    status,
    body: {
      ok: false,
      error: { code, message, ...(field ? { field } : {}) }
    }
  };
}

function createSeed(nowMs) {
  const now = Math.floor(nowMs / 1000);
  const user = (id, data) => ({
    id,
    createdAt: now - 3 * 86400,
    updatedAt: now - 3600,
    contactDiscord: null,
    contactIgn: null,
    // Legacy backend-only field: the desktop client neither sends nor shows it.
    region: 'EU',
    showLevel: true,
    banned: false,
    ...data
  });
  const presence = (data) => ({
    inGame: true,
    afk: false,
    accepting: true,
    updatedAt: now - 10,
    expiresAt: now + PRESENCE_TTL_SEC,
    ...data
  });
  const users = {
    [SMOKE_IDS.user]: user(SMOKE_IDS.user, {
      displayName: 'NyxihTester',
      poeCharacter: 'NyxihTester',
      poeAccount: 'NyxihTester',
      contactDiscord: 'nyxihtester',
      contactIgn: 'NyxihTester'
    }),
    [SMOKE_IDS.buyerAstra]: user(SMOKE_IDS.buyerAstra, {
      displayName: 'AstraVale',
      poeCharacter: 'Astra',
      poeAccount: 'AstraVale',
      contactDiscord: 'astra#0001',
      contactIgn: 'Astra'
    }),
    [SMOKE_IDS.buyerKael]: user(SMOKE_IDS.buyerKael, {
      displayName: 'Kaelen',
      poeCharacter: 'Kael',
      poeAccount: 'Kaelen',
      contactDiscord: 'kaelen',
      contactIgn: 'Kael'
    }),
    [SMOKE_IDS.sellerVaal]: user(SMOKE_IDS.sellerVaal, {
      displayName: 'VaalQueen',
      poeCharacter: 'VaalQueen',
      contactDiscord: 'vaalqueen',
      contactIgn: 'VaalQueen'
    }),
    [SMOKE_IDS.sellerWarden]: user(SMOKE_IDS.sellerWarden, {
      displayName: 'WardenOfMaps',
      poeCharacter: 'Warden',
      region: 'NA',
      contactDiscord: 'warden',
      contactIgn: 'Warden'
    }),
    [SMOKE_IDS.sellerBench]: user(SMOKE_IDS.sellerBench, {
      displayName: 'BenchMark',
      poeCharacter: 'BenchMark',
      contactDiscord: 'benchmark',
      contactIgn: 'BenchMark'
    })
  };
  const presenceRows = {
    [SMOKE_IDS.user]: presence({
      game: SMOKE_PROFILE.game,
      league: SMOKE_PROFILE.league,
      character: SMOKE_PROFILE.character,
      class: SMOKE_PROFILE.className,
      level: SMOKE_PROFILE.level
    }),
    [SMOKE_IDS.buyerAstra]: presence({
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      character: 'Astra',
      class: 'Deadeye',
      level: 88
    }),
    [SMOKE_IDS.buyerKael]: presence({
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      character: 'Kael',
      class: 'Invoker',
      level: 85
    }),
    [SMOKE_IDS.sellerVaal]: presence({
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      character: 'VaalQueen',
      class: 'Stormweaver',
      level: 88
    }),
    [SMOKE_IDS.sellerWarden]: presence({
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      character: 'Warden',
      class: 'Pathfinder',
      level: 92
    }),
    [SMOKE_IDS.sellerBench]: presence({
      game: 'poe1',
      league: 'Standard',
      character: 'BenchMark',
      class: 'Necromancer',
      level: 95
    })
  };
  const listing = (id, userId, data) => ({
    id,
    userId,
    status: 'open',
    // Legacy backend-only field, kept in the fixture so region-free UI is tested.
    region: 'EU',
    createdAt: now - 3600,
    updatedAt: now - 300,
    bumpedAt: now - 300,
    expiresAt: now + listingTtlSeconds(data.category),
    ...data
  });
  const listings = [
    listing(SMOKE_IDS.ownListing, SMOKE_IDS.user, {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'map',
      title: 'T16 Waystone carry — 5 runs',
      description:
        'Fast T16 waystone runs, 5 maps per batch. I clear; you follow and pick up loot. Whisper for the next batch.',
      priceAmount: 30,
      priceCurrency: 'chaos',
      priceLabel: '30 Chaos',
      details: { target: 'T16 Waystones (5 runs)', lootRule: 'not_applicable', spots: 2 },
      bumpedAt: now - 240,
      updatedAt: now - 240
    }),
    listing(SMOKE_IDS.bossListing, SMOKE_IDS.sellerVaal, {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'boss',
      title: 'Boss carry — The Arbiter & Xesht (T15+)',
      description:
        'Fast duo boss carry. I tank and damage; you stay alive and take the loot. Two spots per run — whisper for the next one.',
      priceAmount: 2,
      priceCurrency: 'divine',
      priceLabel: '2 divine',
      details: { target: 'The Arbiter & Xesht (T15+)', lootRule: 'your_loot', spots: 2 },
      bumpedAt: now - 120,
      updatedAt: now - 120
    }),
    listing(SMOKE_IDS.trialListing, SMOKE_IDS.sellerWarden, {
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'trial',
      title: 'Sekhemas trial carry — 4 floors',
      description:
        'Full Sekhemas run to the fourth floor. Loot is yours; one open spot per run, ready when you are.',
      priceAmount: 5,
      priceCurrency: 'exalted',
      priceLabel: '5 exalted',
      region: 'NA',
      details: { target: 'Sekhemas, Trial of the Sekhemas (4 floors)', lootRule: 'your_loot', spots: 1 },
      bumpedAt: now - 360,
      updatedAt: now - 360
    }),
    listing(SMOKE_IDS.poe1Listing, SMOKE_IDS.sellerBench, {
      game: 'poe1',
      league: 'Standard',
      category: 'carries',
      subtype: 'boss',
      title: 'Uber Shaper carry — Standard',
      description: 'Uber Shaper carry for PoE 1. Loot is yours; one spot per run, ready in Standard.',
      priceAmount: 40,
      priceCurrency: 'chaos',
      priceLabel: '40 chaos',
      region: 'NA',
      details: { target: 'Uber Shaper', lootRule: 'your_loot', spots: 1 },
      bumpedAt: now - 600,
      updatedAt: now - 600
    }),
    listing(SMOKE_IDS.craftListing, SMOKE_IDS.sellerBench, {
      game: 'poe1',
      league: 'Standard',
      category: 'crafting',
      subtype: 'crafting',
      title: 'Essence + prefix craft for +2 skill amulet',
      description:
        'Bring the amulet and materials; I provide collateral and do the craft in game. No account access ever.',
      priceAmount: 3,
      priceCurrency: 'divine',
      priceLabel: '3 divine',
      details: {
        craft: '+2 skill amulet (Essence + prefix)',
        collateral: 'seller',
        materials: 'buyer',
        item: 'Crimson Amulet (ilvl 82)'
      },
      bumpedAt: now - 900,
      updatedAt: now - 900
    })
  ];
  for (const row of listings) {
    if (row.category === 'carries' && row.baseSpots == null && row.details?.spots !== undefined) {
      row.baseSpots = Math.max(0, Math.min(5, Number(row.details.spots) || 0));
    }
  }
  const request = (id, data) => ({
    id,
    status: 'pending',
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    summary: SMOKE_OUTGOING_SUMMARY,
    createdAt: now - 600,
    expiresAt: now + PENDING_TTL_SEC,
    seenAt: null,
    acceptedAt: null,
    invitedAt: null,
    sellerDoneAt: null,
    completedAt: null,
    closedAt: null,
    ...data
  });
  const requests = [
    request(SMOKE_IDS.incomingRequest, {
      code: 'NX-7K3F2AB9',
      buyerUserId: SMOKE_IDS.buyerAstra,
      sellerUserId: SMOKE_IDS.user,
      listingId: SMOKE_IDS.ownListing,
      buyerCharacter: 'Astra',
      sellerCharacter: 'NyxihTester',
      summary: SMOKE_INCOMING_SUMMARY,
      status: 'pending',
      createdAt: now - 60,
      // Long enough for a full smoke run (the real backend pending TTL is 5 min).
      expiresAt: now + 60 * 60
    }),
    request(SMOKE_IDS.incomingRequest2, {
      code: 'NX-KAEL0001',
      buyerUserId: SMOKE_IDS.buyerKael,
      sellerUserId: SMOKE_IDS.user,
      listingId: SMOKE_IDS.ownListing,
      buyerCharacter: 'Kael',
      sellerCharacter: 'NyxihTester',
      summary: SMOKE_INCOMING_SUMMARY,
      status: 'pending',
      createdAt: now - 90,
      expiresAt: now + 60 * 60
    }),
    request(SMOKE_IDS.outgoingRequest, {
      code: 'NX-OUT00001',
      buyerUserId: SMOKE_IDS.user,
      sellerUserId: SMOKE_IDS.sellerWarden,
      listingId: SMOKE_IDS.trialListing,
      buyerCharacter: 'NyxihTester',
      sellerCharacter: 'Warden',
      summary: 'Trial carry — Sekhemas, Trial of the Sekhemas (4 floors) — 5 exalted',
      status: 'invited',
      createdAt: now - 900,
      acceptedAt: now - 800,
      invitedAt: now - 700,
      expiresAt: now + ACTIVE_TTL_SEC
    }),
    request(SMOKE_IDS.completedRequest, {
      code: 'NX-DONE0001',
      buyerUserId: SMOKE_IDS.user,
      sellerUserId: SMOKE_IDS.sellerVaal,
      listingId: SMOKE_IDS.bossListing,
      buyerCharacter: 'NyxihTester',
      sellerCharacter: 'VaalQueen',
      summary: SMOKE_OUTGOING_SUMMARY,
      status: 'completed',
      createdAt: now - 7200,
      acceptedAt: now - 6800,
      invitedAt: now - 6700,
      sellerDoneAt: now - 3600,
      completedAt: now - 300,
      expiresAt: now - 300 + REVIEW_WINDOW_SEC
    }),
    request('req_smoke_past1', {
      code: 'NX-PAST0001',
      buyerUserId: SMOKE_IDS.buyerAstra,
      sellerUserId: SMOKE_IDS.sellerVaal,
      listingId: SMOKE_IDS.bossListing,
      buyerCharacter: 'Astra',
      sellerCharacter: 'VaalQueen',
      summary: 'Boss carry — The Arbiter & Xesht (T15+) — 2 divine',
      status: 'completed',
      createdAt: now - 90000,
      acceptedAt: now - 89700,
      invitedAt: now - 89600,
      sellerDoneAt: now - 89000,
      completedAt: now - 88800,
      expiresAt: now - 88800 + REVIEW_WINDOW_SEC
    }),
    request('req_smoke_past2', {
      code: 'NX-PAST0002',
      buyerUserId: SMOKE_IDS.sellerWarden,
      sellerUserId: SMOKE_IDS.sellerVaal,
      listingId: SMOKE_IDS.bossListing,
      buyerCharacter: 'Warden',
      sellerCharacter: 'VaalQueen',
      summary: 'Boss carry — The Arbiter & Xesht (T15+) — 2 divine',
      status: 'completed',
      createdAt: now - 180000,
      acceptedAt: now - 179700,
      invitedAt: now - 179600,
      sellerDoneAt: now - 179000,
      completedAt: now - 178800,
      expiresAt: now - 178800 + REVIEW_WINDOW_SEC
    }),
    request('req_smoke_past3', {
      code: 'NX-PAST0003',
      buyerUserId: SMOKE_IDS.buyerAstra,
      sellerUserId: SMOKE_IDS.sellerWarden,
      listingId: SMOKE_IDS.trialListing,
      buyerCharacter: 'Astra',
      sellerCharacter: 'Warden',
      summary: 'Trial carry — Sekhemas, Trial of the Sekhemas (4 floors) — 5 exalted',
      status: 'completed',
      createdAt: now - 210000,
      acceptedAt: now - 209700,
      invitedAt: now - 209600,
      sellerDoneAt: now - 209000,
      completedAt: now - 208800,
      expiresAt: now - 208800 + REVIEW_WINDOW_SEC
    })
  ];
  const reviews = [
    {
      id: 'rev_smoke_1',
      requestId: 'req_smoke_past1',
      buyerUserId: SMOKE_IDS.buyerAstra,
      sellerUserId: SMOKE_IDS.sellerVaal,
      listingId: SMOKE_IDS.bossListing,
      value: 1,
      body: 'Fast and clean — would book again.',
      createdAt: now - 86400,
      updatedAt: now - 86400,
      removedAt: null
    },
    {
      id: 'rev_smoke_2',
      requestId: 'req_smoke_past2',
      buyerUserId: SMOKE_IDS.sellerWarden,
      sellerUserId: SMOKE_IDS.sellerVaal,
      listingId: SMOKE_IDS.bossListing,
      value: 1,
      body: 'Smooth run, clear instructions.',
      createdAt: now - 172800,
      updatedAt: now - 172800,
      removedAt: null
    },
    {
      id: 'rev_smoke_3',
      requestId: 'req_smoke_past3',
      buyerUserId: SMOKE_IDS.buyerAstra,
      sellerUserId: SMOKE_IDS.sellerWarden,
      listingId: SMOKE_IDS.trialListing,
      value: 1,
      body: 'Great trial run.',
      createdAt: now - 200000,
      updatedAt: now - 200000,
      removedAt: null
    }
  ];
  return {
    users,
    tokens: {
      [SMOKE_TOKEN]: SMOKE_IDS.user,
      [SEED_TOKENS.buyerAstra]: SMOKE_IDS.buyerAstra,
      [SEED_TOKENS.buyerKael]: SMOKE_IDS.buyerKael,
      [SEED_TOKENS.sellerVaal]: SMOKE_IDS.sellerVaal,
      [SEED_TOKENS.sellerWarden]: SMOKE_IDS.sellerWarden,
      [SEED_TOKENS.sellerBench]: SMOKE_IDS.sellerBench
    },
    presence: presenceRows,
    listings,
    partyMembers: [],
    requests,
    reviews,
    reports: [],
    warnings: [],
    counters: { listing: 0, request: 0, review: 0, report: 0, user: 0, linkToken: 0 }
  };
}

function createSmokeTransport({ now = () => Date.now() } = {}) {
  let db = createSeed(now());
  let transport = null;
  const transportState = { offline: false };

  function nowSec() {
    return Math.floor(now() / 1000);
  }

  function reset() {
    transportState.offline = false;
    db = createSeed(now());
    return transport;
  }

  function snapshot() {
    return clone(db);
  }

  function clearPoeAccountForTest(userId = SMOKE_IDS.user) {
    const row = db.users[String(userId || '')];
    if (!row) return false;
    row.poeAccount = null;
    return true;
  }

  function authUser(init) {
    const headers = (init && init.headers) || {};
    let header = '';
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === 'authorization') header = String(headers[key] || '');
    }
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (!match) return null;
    const userId = db.tokens[match[1].trim()];
    return userId && db.users[userId] ? db.users[userId] : null;
  }

  function userById(id) {
    return db.users[id] || null;
  }

  function presenceOf(userId) {
    return db.presence[userId] || null;
  }

  function presenceFresh(userId) {
    const row = presenceOf(userId);
    return Boolean(row && Number(row.expiresAt) > nowSec() && row.inGame === true);
  }

  function publicUser(user, { self = false } = {}) {
    return {
      id: user.id,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      displayName: user.displayName,
      poeCharacter: user.poeCharacter || null,
      ...(self ? { poeAccount: user.poeAccount || null } : {}),
      contactDiscord: user.contactDiscord || null,
      contactIgn: user.contactIgn || null,
      region: user.region || null,
      showLevel: Boolean(user.showLevel),
      banned: false
    };
  }

  function reviewSummary(sellerUserId) {
    let positive = 0;
    let negative = 0;
    for (const review of db.reviews) {
      if (review.sellerUserId !== sellerUserId || review.removedAt) continue;
      if (Number(review.value) > 0) positive += 1;
      else if (Number(review.value) < 0) negative += 1;
    }
    const total = positive + negative;
    const completedRequests = db.requests.filter(
      (entry) => entry.sellerUserId === sellerUserId && entry.status === 'completed'
    ).length;
    return {
      positive,
      negative,
      total,
      positivePct: total ? Math.round((positive / total) * 100) : null,
      completedRequests
    };
  }

  function sellerPresence(user, listing, ts) {
    const row = presenceOf(user.id);
    const fresh = Boolean(row && Number(row.expiresAt) > ts);
    const online = fresh && row.inGame === true;
    const afk = online && row.afk === true;
    const sameGame = fresh && row.game === listing.game;
    const sameLeague = sameGame && row.league === listing.league;
    const available =
      online && !afk && row.accepting === true && sameGame && sameLeague && Boolean(row.character);
    return {
      online,
      afk,
      available,
      accepting: online && row.accepting === true,
      inGame: online,
      character: row ? row.character || null : null,
      characterClass: row && row.class && user.showLevel ? row.class : null,
      level: row && user.showLevel && row.level != null ? Number(row.level) : null,
      league: row ? row.league || null : null,
      lastSeenAt: row ? row.updatedAt || null : null,
      afkSince: afk ? row.afkSince || null : null
    };
  }

  function serializeListing(row, ts = nowSec()) {
    const user = userById(row.userId) || {
      id: row.userId,
      displayName: 'Unknown',
      region: null,
      contactDiscord: null,
      contactIgn: null,
      showLevel: false
    };
    const meta = categoryMeta(row.category, row.subtype);
    const effectiveStatus = row.status === 'open' && row.expiresAt <= ts ? 'expired' : row.status;
    return {
      id: row.id,
      userId: row.userId,
      game: row.game,
      league: row.league,
      category: meta.category,
      categoryLabel: meta.categoryLabel,
      subtype: meta.subtype,
      subtypeLabel: meta.subtypeLabel,
      title: row.title,
      description: row.description,
      price: { amount: Number(row.priceAmount) || 0, currency: row.priceCurrency },
      priceLabel: row.priceLabel || priceLabel(row.priceAmount, row.priceCurrency),
      region: row.region || user.region || null,
      details: clone(row.details || {}),
      status: effectiveStatus,
      baseSpots: row.baseSpots == null ? null : Number(row.baseSpots),
      partyJoined: (db.partyMembers || []).filter((entry) => entry.listingId === row.id).length,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      bumpedAt: row.bumpedAt,
      expiresAt: row.expiresAt,
      seller: {
        id: user.id,
        displayName: user.displayName,
        region: user.region || null,
        contact: { discord: user.contactDiscord || null, ign: user.contactIgn || null },
        ...sellerPresence(user, row, ts)
      },
      reviews: reviewSummary(row.userId)
    };
  }

  function listingById(id) {
    return db.listings.find((entry) => entry.id === id) || null;
  }

  function recalcCarrySpots(row, ts = nowSec()) {
    if (!row || row.category !== 'carries' || row.baseSpots == null) return;
    const joined = (db.partyMembers || []).filter((entry) => entry.listingId === row.id).length;
    row.details = {
      ...(row.details || {}),
      spots: Math.max(0, Math.min(5, Number(row.baseSpots) - joined))
    };
    if (row.details.spots === 0 && ['open', 'paused'].includes(row.status)) row.status = 'full';
    row.updatedAt = ts;
  }

  function userRequests() {
    return db.requests;
  }

  function requestById(id) {
    return db.requests.find((entry) => entry.id === id) || null;
  }

  function reviewFor(requestId) {
    return db.reviews.find((entry) => entry.requestId === requestId && !entry.removedAt) || null;
  }

  function effectiveStatus(row, ts = nowSec()) {
    if (['pending', 'seen', 'accepted', 'invited'].includes(row.status) && Number(row.expiresAt) <= ts) {
      return 'expired';
    }
    return row.status;
  }

  function actionsFor(row, viewerId, ts = nowSec()) {
    const status = effectiveStatus(row, ts);
    const isBuyer = row.buyerUserId === viewerId;
    const isSeller = row.sellerUserId === viewerId;
    const review = reviewFor(row.id);
    return {
      canAccept: isSeller && ['pending', 'seen'].includes(status),
      canDecline: isSeller && ['pending', 'seen', 'accepted'].includes(status),
      canInvite: isSeller && status === 'accepted',
      canMarkDone: isSeller && ['accepted', 'invited'].includes(status) && !row.sellerDoneAt,
      canComplete: isBuyer && ['accepted', 'invited'].includes(status),
      canCancel: isBuyer && ['pending', 'seen', 'accepted', 'invited'].includes(status),
      canReview:
        isBuyer &&
        status === 'completed' &&
        !review &&
        row.completedAt != null &&
        ts <= Number(row.completedAt) + REVIEW_WINDOW_SEC,
      canEditReview:
        isBuyer &&
        Boolean(review) &&
        row.createdAt != null &&
        ts <= Number(review.createdAt || 0) + REVIEW_WINDOW_SEC
    };
  }

  function serializeRequest(row, viewerId) {
    const ts = nowSec();
    const status = effectiveStatus(row, ts);
    const buyerUser = userById(row.buyerUserId) || { id: row.buyerUserId, displayName: 'Buyer' };
    const sellerUser = userById(row.sellerUserId) || { id: row.sellerUserId, displayName: 'Seller' };
    const buyerPresence = presenceOf(row.buyerUserId);
    const sellerPresence = presenceOf(row.sellerUserId);
    const review = reviewFor(row.id);
    const isSeller = viewerId === row.sellerUserId;
    const isBuyer = viewerId === row.buyerUserId;
    const buyer = {
      id: buyerUser.id,
      displayName: buyerUser.displayName,
      character: row.buyerCharacter || (buyerPresence && buyerPresence.character) || null,
      characterClass: buyerUser.showLevel && buyerPresence ? buyerPresence.class || null : null,
      level: buyerUser.showLevel && buyerPresence && buyerPresence.level != null ? Number(buyerPresence.level) : null,
      contact: { discord: buyerUser.contactDiscord || null, ign: buyerUser.contactIgn || null }
    };
    const seller = {
      id: sellerUser.id,
      displayName: sellerUser.displayName,
      character: row.sellerCharacter || (sellerPresence && sellerPresence.character) || null,
      characterClass: sellerUser.showLevel && sellerPresence ? sellerPresence.class || null : null,
      level: sellerUser.showLevel && sellerPresence && sellerPresence.level != null ? Number(sellerPresence.level) : null,
      contact: { discord: sellerUser.contactDiscord || null, ign: sellerUser.contactIgn || null }
    };
    return {
      id: row.id,
      code: row.code,
      status,
      summary: row.summary,
      game: row.game,
      league: row.league,
      listingId: row.listingId,
      buyerCharacter: buyer.character,
      sellerCharacter: seller.character,
      sellerDone: Boolean(row.sellerDoneAt),
      createdAt: row.createdAt,
      seenAt: row.seenAt,
      acceptedAt: row.acceptedAt,
      invitedAt: row.invitedAt,
      sellerDoneAt: row.sellerDoneAt,
      completedAt: row.completedAt,
      closedAt: row.closedAt,
      expiresAt: row.expiresAt,
      role: isSeller ? 'seller' : isBuyer ? 'buyer' : null,
      buyer,
      seller,
      review: review
        ? {
            id: review.id,
            value: Number(review.value),
            body: review.body || '',
            createdAt: review.createdAt,
            updatedAt: review.updatedAt || review.createdAt,
            removed: false
          }
        : null,
      actions: actionsFor(row, viewerId)
    };
  }

  function expireStale(row) {
    const ts = nowSec();
    if (['pending', 'seen', 'accepted', 'invited'].includes(row.status) && Number(row.expiresAt) <= ts) {
      row.status = 'expired';
      row.closedAt = row.closedAt || ts;
    }
    return row;
  }

  function json(status, body, headers = {}) {
    return {
      ok: status >= 200 && status < 300,
      status,
      headers,
      text: async () => JSON.stringify(body)
    };
  }

  function ok(body, status = 200) {
    return json(status, body);
  }

  function fail(status, code, message, field) {
    const { body } = errorPayload(status, code, message, field);
    return json(status, body);
  }

  function readBody(init) {
    if (!init || init.body == null || init.body === '') return {};
    try {
      const parsed = JSON.parse(String(init.body));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function requireUser(init) {
    const user = authUser(init);
    if (!user) return { error: fail(401, 'unauthorized', 'Missing or invalid service token.') };
    return { user };
  }

  function nextId(prefix, counterKey) {
    db.counters[counterKey] = (db.counters[counterKey] || 0) + 1;
    return `${prefix}_smoke_new_${db.counters[counterKey]}`;
  }

  function activeRequestFor(buyerUserId, listingId) {
    return (
      db.requests.find(
        (entry) =>
          entry.buyerUserId === buyerUserId &&
          entry.listingId === listingId &&
          ['pending', 'seen', 'accepted', 'invited'].includes(effectiveStatus(entry))
      ) || null
    );
  }

  function acceptRequest(row) {
    const ts = nowSec();
    row.status = 'accepted';
    row.acceptedAt = row.acceptedAt || ts;
    row.expiresAt = ts + ACTIVE_TTL_SEC;
    return row;
  }

  function handleRequestAction(method, id, action, init, user) {
    const row = requestById(id);
    if (!row) return fail(404, 'not_found', 'Request not found.');
    if (row.buyerUserId !== user.id && row.sellerUserId !== user.id) {
      return fail(404, 'not_found', 'Request not found.');
    }
    expireStale(row);
    const ts = nowSec();
    const isBuyer = row.buyerUserId === user.id;
    const isSeller = row.sellerUserId === user.id;
    const finish = (extra = {}) => ok({ ok: true, request: serializeRequest(row, user.id), ...extra });

    if (action === 'seen') {
      if (!isSeller) return fail(403, 'forbidden', 'Only the seller can mark a request seen.');
      if (row.status === 'pending') {
        row.status = 'seen';
        row.seenAt = ts;
      }
      return finish();
    }
    if (action === 'accept') {
      if (!isSeller) return fail(403, 'forbidden', 'Only the seller can accept a request.');
      if (['accepted', 'invited'].includes(row.status)) {
        return finish({ replyWhisper: `Nyxih #${row.code} accepted — invite coming` });
      }
      if (!['pending', 'seen'].includes(row.status)) {
        return fail(409, 'invalid_state', `Cannot accept a ${row.status} request.`);
      }
      acceptRequest(row);
      return finish({ replyWhisper: `Nyxih #${row.code} accepted — invite coming` });
    }
    if (action === 'decline') {
      if (!isSeller) return fail(403, 'forbidden', 'Only the seller can decline a request.');
      if (row.status === 'declined') {
        return finish({ replyWhisper: `Nyxih #${row.code} declined` });
      }
      if (!['pending', 'seen', 'accepted'].includes(row.status)) {
        return fail(409, 'invalid_state', `Cannot decline a ${row.status} request.`);
      }
      row.status = 'declined';
      row.closedAt = ts;
      row.expiresAt = ts;
      return finish({ replyWhisper: `Nyxih #${row.code} declined` });
    }
    if (action === 'invite') {
      if (!isSeller) return fail(403, 'forbidden', 'Only the seller can invite the buyer.');
      if (row.status === 'invited') {
        return finish({ inviteCommand: `/invite ${row.buyerCharacter}` });
      }
      if (row.status === 'completed') return fail(409, 'invalid_state', 'This request is already completed.');
      if (row.status !== 'accepted') {
        return fail(409, 'invalid_state', 'Accept the request before inviting the buyer.');
      }
      row.status = 'invited';
      row.invitedAt = ts;
      row.expiresAt = ts + ACTIVE_TTL_SEC;
      return finish({ inviteCommand: `/invite ${row.buyerCharacter}` });
    }
    if (action === 'done') {
      if (!isSeller) return fail(403, 'forbidden', 'Only the seller can mark a request done.');
      if (!['accepted', 'invited'].includes(row.status)) {
        return fail(409, 'invalid_state', 'Only accepted/invited requests can be marked done.');
      }
      row.sellerDoneAt = row.sellerDoneAt || ts;
      return finish();
    }
    if (action === 'complete') {
      if (!isBuyer) return fail(403, 'forbidden', 'Only the buyer can confirm the service was received.');
      if (row.status === 'completed') return finish();
      if (!['accepted', 'invited'].includes(row.status)) {
        return fail(409, 'invalid_state', 'Only accepted/invited requests can be completed.');
      }
      row.status = 'completed';
      row.completedAt = ts;
      row.expiresAt = ts + REVIEW_WINDOW_SEC;
      return finish();
    }
    if (action === 'cancel') {
      if (!isBuyer) return fail(403, 'forbidden', 'Only the buyer can cancel a request.');
      if (row.status === 'cancelled') return finish();
      if (!['pending', 'seen', 'accepted', 'invited'].includes(row.status)) {
        return fail(409, 'invalid_state', `Cannot cancel a ${row.status} request.`);
      }
      row.status = 'cancelled';
      row.closedAt = ts;
      row.expiresAt = ts;
      return finish();
    }
    if (action === 'review') {
      if (!isBuyer) return fail(403, 'forbidden', 'Only the buyer can review this service.');
      if (row.status !== 'completed') return fail(409, 'not_completed', 'Only completed requests can be reviewed.');
      if (row.completedAt == null || ts > row.completedAt + REVIEW_WINDOW_SEC) {
        return fail(409, 'review_window_closed', 'The review window for this request has closed.');
      }
      if (reviewFor(row.id)) return fail(409, 'already_reviewed', 'This request already has a review.');
      const body = readBody(init);
      const value = Number(body.value);
      if (value !== 1 && value !== -1) return fail(400, 'invalid_request', 'Review value must be 1 or -1', 'value');
      const text = String(body.body || '').trim().slice(0, 200);
      const review = {
        id: nextId('rev', 'review'),
        requestId: row.id,
        buyerUserId: user.id,
        sellerUserId: row.sellerUserId,
        listingId: row.listingId,
        value,
        body: text,
        createdAt: ts,
        updatedAt: ts,
        removedAt: null
      };
      db.reviews.push(review);
      return ok(
        {
          ok: true,
          request: serializeRequest(row, user.id),
          sellerReviews: reviewSummary(row.sellerUserId)
        },
        201
      );
    }
    return fail(404, 'not_found', 'Unknown request action.');
  }

  async function route(url, init) {
    const method = String((init && init.method) || 'GET').toUpperCase();
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const ts = nowSec();
    const body = readBody(init);

    if (method === 'GET' && path === '/health') {
      return ok({ ok: true, service: 'nyxih-services-smoke', version: 'smoke', now: ts });
    }
    if (method === 'POST' && path === '/auth/link') {
      const displayName = String(body.displayName || '').trim();
      if (!displayName) return fail(400, 'invalid_request', 'displayName is required', 'displayName');
      db.counters.user += 1;
      db.counters.linkToken += 1;
      const userId = `usr_smoke_link_${db.counters.user}`;
      const token = `nxs_${String(db.counters.linkToken).padStart(2, '0')}${'ab'.repeat(31)}`;
      const user = {
        id: userId,
        createdAt: ts,
        updatedAt: ts,
        displayName,
        poeCharacter: String(body.poeCharacter || '').trim() || null,
        poeAccount: String(body.poeAccount || '').trim() || null,
        contactDiscord: String(body.contactDiscord || '').trim() || null,
        contactIgn: String(body.contactIgn || '').trim() || null,
        // Older clients may still send this; the current desktop client does not.
        region: String(body.region || '').trim().toUpperCase() || null,
        showLevel: body.showLevel !== false,
        banned: false
      };
      db.users[userId] = user;
      db.tokens[token] = userId;
      return ok({ ok: true, user: publicUser(user, { self: true }), token, note: 'Store this token securely in Nyxih. It is shown only once.' }, 201);
    }

    if (method === 'POST' && path === '/presence') {
      const { user, error } = requireUser(init);
      if (error) return error;
      const inGame = Boolean(body.inGame);
      const game = String(body.game || '').trim().toLowerCase();
      if (game !== 'poe1' && game !== 'poe2') return fail(400, 'invalid_request', 'game must be poe1 or poe2', 'game');
      if (inGame) {
        if (!String(body.character || '').trim()) {
          return fail(400, 'invalid_request', 'character is required while in game', 'character');
        }
        const level = Number(body.level);
        if (!Number.isInteger(level) || level < 1 || level > 100) {
          return fail(400, 'invalid_request', 'level is required while in game', 'level');
        }
        if (!String(body.league || '').trim()) {
          return fail(400, 'invalid_request', 'league is required while in game', 'league');
        }
      }
      const afk = inGame && Boolean(body.afk);
      db.presence[user.id] = {
        game,
        league: String(body.league || '').trim() || null,
        character: String(body.character || '').trim() || null,
        class: String(body.class || '').trim() || null,
        level: body.level == null || body.level === '' ? null : Number(body.level),
        inGame,
        afk,
        afkSince: afk ? Number(body.afkSince) || ts : null,
        accepting: inGame && Boolean(body.accepting),
        updatedAt: ts,
        expiresAt: inGame ? ts + PRESENCE_TTL_SEC : ts
      };
      return ok({ ok: true, now: ts, ttlSeconds: inGame ? PRESENCE_TTL_SEC : 0, online: inGame, accepting: inGame && Boolean(body.accepting) });
    }

    if (method === 'GET' && path === '/board') {
      const params = url.searchParams;
      const game = params.get('game');
      const league = params.get('league');
      const category = params.get('category');
      const subtype = params.get('subtype');
      const region = params.get('region');
      const q = params.get('q');
      const availableOnly = !['0', 'false', 'no'].includes(String(params.get('available') ?? '1').toLowerCase());
      const limit = Math.min(50, Math.max(1, Math.floor(Number(params.get('limit') || 30)) || 30));
      const offset = Math.max(0, Math.floor(Number(params.get('offset') || 0)) || 0);
      let listings = db.listings
        .filter((row) => row.status === 'open' && row.expiresAt > ts)
        .filter((row) => !game || row.game === game)
        .filter((row) => !league || row.league === league)
        .filter((row) => !category || row.category === category)
        .filter((row) => !subtype || row.subtype === subtype)
        .filter((row) => !region || (row.region || (userById(row.userId) || {}).region || 'OTHER') === region)
        .map((row) => serializeListing(row, ts));
      if (q) {
        const needle = String(q).toLowerCase();
        listings = listings.filter(
          (entry) =>
            entry.title.toLowerCase().includes(needle) ||
            entry.description.toLowerCase().includes(needle) ||
            JSON.stringify(entry.details || {}).toLowerCase().includes(needle)
        );
      }
      if (availableOnly) listings = listings.filter((entry) => entry.seller.available);
      listings.sort(
        (a, b) => Number(b.seller.available) - Number(a.seller.available) || Number(b.bumpedAt) - Number(a.bumpedAt)
      );
      const total = listings.length;
      const page = listings.slice(offset, offset + limit);
      return ok({
        ok: true,
        now: ts,
        listings: page,
        total,
        offset,
        limit,
        nextOffset: offset + page.length < total ? offset + page.length : null
      });
    }

    // Everything below needs a valid bearer token.
    // Public seller reviews stay readable while unlinked (same as the Worker).
    let match = /^\/sellers\/([^/]+)\/reviews$/.exec(path);
    if (method === 'GET' && match) {
      const seller = userById(match[1]);
      if (!seller) return fail(404, 'not_found', 'Seller not found.');
      const list = db.reviews
        .filter((review) => review.sellerUserId === seller.id && !review.removedAt)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((review) => {
          const request = requestById(review.requestId);
          return {
            id: review.id,
            requestId: review.requestId,
            value: Number(review.value),
            body: review.body || '',
            createdAt: review.createdAt,
            updatedAt: review.updatedAt || review.createdAt,
            buyerCharacter: request ? request.buyerCharacter || null : null,
            summary: request ? request.summary || '' : ''
          };
        });
      return ok({
        ok: true,
        seller: { id: seller.id, displayName: seller.displayName },
        summary: reviewSummary(seller.id),
        reviews: list
      });
    }

    const auth = requireUser(init);
    if (auth.error) return auth.error;
    const user = auth.user;

    let warningMatch = /^\/me\/warnings\/([^/]+)\/ack$/.exec(path);
    if (method === 'POST' && warningMatch) {
      const warning = db.warnings.find((entry) => entry.id === warningMatch[1] && entry.userId === user.id);
      if (!warning) return fail(404, 'not_found', 'Warning not found.');
      if (warning.acknowledgedAt == null) warning.acknowledgedAt = ts;
      return ok({ ok: true });
    }

    if (path === '/me') {
      if (method === 'GET') {
        const row = presenceOf(user.id);
        return ok({
          ok: true,
          user: publicUser(user, { self: true }),
          warnings: db.warnings
            .filter((entry) => entry.userId === user.id)
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((entry) => ({
              id: entry.id,
              reportId: entry.reportId || null,
              message: entry.message,
              createdAt: entry.createdAt,
              acknowledgedAt: entry.acknowledgedAt || null
            })),
          presence: row
            ? {
                game: row.game,
                league: row.league,
                character: row.character,
                class: row.class,
                level: row.level,
                inGame: row.inGame,
                afk: row.afk,
                accepting: row.accepting,
                updatedAt: row.updatedAt,
                expiresAt: row.expiresAt,
                fresh: row.expiresAt > ts
              }
            : null
        });
      }
      if (method === 'PATCH') {
        for (const key of ['displayName', 'poeCharacter', 'poeAccount', 'contactDiscord', 'contactIgn', 'region']) {
          if (key in body) {
            const value = body[key];
            user[key] = value == null || value === '' ? (key === 'displayName' ? user[key] : null) : String(value).trim();
          }
        }
        if ('showLevel' in body) user.showLevel = Boolean(body.showLevel);
        user.updatedAt = ts;
        return ok({ ok: true, user: publicUser(user, { self: true }) });
      }
      if (method === 'DELETE') {
        delete db.tokens[SMOKE_TOKEN];
        for (const token of Object.keys(db.tokens)) {
          if (db.tokens[token] === user.id) delete db.tokens[token];
        }
        delete db.users[user.id];
        delete db.presence[user.id];
        db.listings = db.listings.filter((entry) => entry.userId !== user.id);
        for (const entry of db.requests) {
          if (entry.buyerUserId === user.id || entry.sellerUserId === user.id) {
            if (['pending', 'seen', 'accepted', 'invited'].includes(entry.status)) {
              entry.status = 'cancelled';
              entry.closedAt = ts;
              entry.expiresAt = ts;
            }
          }
        }
        return ok({ ok: true, deleted: true });
      }
      return fail(405, 'method_not_allowed', 'Method not allowed.');
    }

    if (method === 'GET' && path === '/me/listings') {
      return ok({
        ok: true,
        listings: db.listings
          .filter((row) => row.userId === user.id)
          .sort((a, b) => b.createdAt - a.createdAt)
          .map((row) => serializeListing(row, ts))
      });
    }

    if (method === 'POST' && path === '/listings') {
      const active = db.listings.filter(
        (row) => row.userId === user.id && row.status === 'open' && row.expiresAt > ts
      ).length;
      if (active >= MAX_ACTIVE_LISTINGS) {
        return fail(409, 'listing_limit', `You can have at most ${MAX_ACTIVE_LISTINGS} active listings.`);
      }
      const category = String(body.category || '').trim();
      const subtype = String(body.subtype || '').trim() || (CATEGORY_TREE[category] ? Object.keys(CATEGORY_TREE[category].subtypes)[0] : '');
      if (!CATEGORY_TREE[category]) return fail(400, 'invalid_request', 'category is invalid', 'category');
      if (!CATEGORY_TREE[category].subtypes[subtype]) return fail(400, 'invalid_request', 'subtype is invalid for this category', 'subtype');
      const title = String(body.title || '').trim();
      if (!title) return fail(400, 'invalid_request', 'title is required', 'title');
      const description = String(body.description || '').trim();
      if (!description) return fail(400, 'invalid_request', 'description is required', 'description');
      const id = nextId('lst', 'listing');
      const row = {
        id,
        userId: user.id,
        game: body.game === 'poe1' ? 'poe1' : 'poe2',
        league: String(body.league || '').trim() || 'Standard',
        category,
        subtype,
        title: title.slice(0, 80),
        description: description.slice(0, 500),
        priceAmount: Number(body.priceAmount) || 0,
        priceCurrency: String(body.priceCurrency || 'free').toLowerCase(),
        priceLabel: undefined,
        region: String(body.region || user.region || 'EU').toUpperCase(),
        details: body.details && typeof body.details === 'object' ? clone(body.details) : {},
        status: 'open',
        createdAt: ts,
        updatedAt: ts,
        bumpedAt: ts,
        expiresAt: ts + listingTtlSeconds(category)
      };
      if (row.details.spots !== undefined) row.details.spots = Math.max(0, Math.min(5, Math.trunc(Number(row.details.spots) || 0)));
      if (category === 'carries' && body.details && body.details.spots !== undefined) {
        row.baseSpots = row.details.spots;
        recalcCarrySpots(row, ts);
      }
      db.listings.push(row);
      return ok({ ok: true, listing: serializeListing(row, ts) }, 201);
    }

    match = /^\/listings\/([^/]+)\/pause$/.exec(path);
    if (method === 'POST' && match) {
      const row = listingById(match[1]);
      if (!row) return fail(404, 'not_found', 'Listing not found.');
      if (row.userId !== user.id) return fail(403, 'forbidden', 'Not your listing.');
      if (row.status === 'removed') return fail(409, 'listing_removed', 'This listing was removed.');
      if (row.status === 'full') return fail(409, 'listing_full', 'This carry is full and hidden. Use Repost when a party spot opens.');
      if (row.status === 'open' && row.expiresAt <= ts) {
        return fail(409, 'listing_expired', 'This listing has expired.');
      }
      if (row.status === 'open') {
        row.status = 'paused';
        row.updatedAt = ts;
      }
      return ok({ ok: true, listing: serializeListing(row, ts) });
    }
    match = /^\/listings\/([^/]+)\/resume$/.exec(path);
    if (method === 'POST' && match) {
      const row = listingById(match[1]);
      if (!row) return fail(404, 'not_found', 'Listing not found.');
      if (row.userId !== user.id) return fail(403, 'forbidden', 'Not your listing.');
      if (row.status === 'removed') return fail(409, 'listing_removed', 'This listing was removed.');
      if (row.status === 'full') return fail(409, 'listing_full', 'This carry has no open party spot yet.');
      if (row.expiresAt <= ts) return fail(409, 'listing_expired', 'This listing has expired.');
      if (row.status === 'paused') {
        row.status = 'open';
        row.updatedAt = ts;
      }
      return ok({ ok: true, listing: serializeListing(row, ts) });
    }
    match = /^\/listings\/([^/]+)\/bump$/.exec(path);
    if (method === 'POST' && match) {
      const row = listingById(match[1]);
      if (!row) return fail(404, 'not_found', 'Listing not found.');
      if (row.userId !== user.id) return fail(403, 'forbidden', 'Not your listing.');
      if (row.status !== 'open') return fail(409, 'listing_not_open', 'Listing is not open.');
      if (row.expiresAt <= ts) return fail(409, 'listing_expired', 'Listing has expired.');
      row.bumpedAt = ts;
      row.expiresAt = ts + listingTtlSeconds(row.category);
      row.updatedAt = ts;
      return ok({ ok: true, listing: serializeListing(row, ts) });
    }
    match = /^\/listings\/([^/]+)\/repost$/.exec(path);
    if (method === 'POST' && match) {
      const row = listingById(match[1]);
      if (!row) return fail(404, 'not_found', 'Listing not found.');
      if (row.userId !== user.id) return fail(403, 'forbidden', 'Not your listing.');
      if (row.category !== 'carries' || row.baseSpots == null) {
        return fail(409, 'not_repostable', 'Only carry listings can be reposted.');
      }
      if (row.status !== 'full') {
        return fail(409, 'listing_not_full', 'Only a hidden full carry can be reposted.');
      }
      if (Number(row.details?.spots) <= 0) {
        return fail(409, 'listing_full', 'No party spot is open yet. Wait for someone to leave the party.');
      }
      row.status = 'open';
      row.bumpedAt = ts;
      row.expiresAt = ts + listingTtlSeconds('carries');
      row.updatedAt = ts;
      return ok({ ok: true, listing: serializeListing(row, ts) });
    }
    if (method === 'POST' && path === '/listings/party-event') {
      const action = String(body.action || '');
      if (!['join', 'leave'].includes(action)) return fail(400, 'invalid_request', 'Party action must be join or leave');
      const character = String(body.character || '').trim();
      if (!character) return fail(400, 'invalid_request', 'Character name is required.');
      const characterKey = character.toLowerCase();
      let row = null;
      if (action === 'join') {
        const requests = db.requests
          .filter(
            (entry) =>
              entry.sellerUserId === user.id &&
              ['accepted', 'invited'].includes(effectiveStatus(entry, ts)) &&
              Number(entry.expiresAt) > ts &&
              String(entry.buyerCharacter || '').toLowerCase() === characterKey
          )
          .sort((a, b) => b.createdAt - a.createdAt);
        for (const request of requests) {
          const candidate = listingById(request.listingId);
          if (
            candidate &&
            candidate.userId === user.id &&
            candidate.category === 'carries' &&
            candidate.baseSpots != null &&
            ['open', 'full', 'paused'].includes(candidate.status)
          ) {
            row = candidate;
            break;
          }
        }
        if (!row) return ok({ ok: true, changed: false, ignored: true });
        const exists = db.partyMembers.some(
          (entry) => entry.listingId === row.id && entry.characterKey === characterKey
        );
        if (exists) return ok({ ok: true, changed: false, ignored: true, listing: serializeListing(row, ts) });
        db.partyMembers.push({ listingId: row.id, characterKey, characterName: character, joinedAt: ts });
      } else {
        const index = db.partyMembers.findIndex((entry) => {
          if (entry.characterKey !== characterKey) return false;
          const candidate = listingById(entry.listingId);
          return Boolean(
            candidate &&
              candidate.userId === user.id &&
              candidate.category === 'carries' &&
              candidate.baseSpots != null &&
              ['open', 'full', 'paused'].includes(candidate.status)
          );
        });
        if (index < 0) return ok({ ok: true, changed: false, ignored: true });
        row = listingById(db.partyMembers[index].listingId);
        db.partyMembers.splice(index, 1);
      }
      recalcCarrySpots(row, ts);
      return ok({ ok: true, changed: true, listing: serializeListing(row, ts) });
    }
    match = /^\/listings\/([^/]+)\/request$/.exec(path);
    if (method === 'POST' && match) {
      const listing = listingById(match[1]);
      if (!listing) return fail(404, 'not_found', 'Listing not found.');
      if (listing.status !== 'open' || listing.expiresAt <= ts) {
        return fail(409, 'listing_unavailable', 'This listing is no longer available.');
      }
      if (listing.userId === user.id) return fail(409, 'own_listing', 'You cannot request your own listing.');
      const buyerPresence = presenceOf(user.id);
      const buyerFresh =
        buyerPresence &&
        buyerPresence.expiresAt > ts &&
        buyerPresence.inGame === true &&
        buyerPresence.character &&
        buyerPresence.game === listing.game &&
        buyerPresence.league === listing.league;
      if (!buyerFresh) {
        return fail(409, 'buyer_not_in_game', 'You need to be in game (same league) with Nyxih running to send a service request.');
      }
      const seller = userById(listing.userId);
      const sellerPresence = presenceOf(listing.userId);
      const sellerFresh =
        seller &&
        !seller.banned &&
        sellerPresence &&
        sellerPresence.expiresAt > ts &&
        sellerPresence.inGame === true &&
        sellerPresence.afk !== true &&
        sellerPresence.accepting === true &&
        sellerPresence.game === listing.game &&
        sellerPresence.league === listing.league &&
        sellerPresence.character;
      if (!sellerFresh) {
        return fail(409, 'seller_unavailable', 'The seller is offline, AFK or not accepting services right now.');
      }
      const existing = activeRequestFor(user.id, listing.id);
      if (existing) {
        return fail(409, 'already_requested', `You already have an active request for this listing (${existing.code}).`);
      }
      const summary = listingSummary(listing);
      db.counters.request += 1;
      const row = {
        id: `req_smoke_new_${db.counters.request}`,
        code: `NX-SMOKE${String(db.counters.request).padStart(3, '0')}`,
        buyerUserId: user.id,
        sellerUserId: listing.userId,
        listingId: listing.id,
        buyerCharacter: buyerPresence.character,
        sellerCharacter: sellerPresence.character,
        game: listing.game,
        league: listing.league,
        summary,
        status: 'pending',
        createdAt: ts,
        expiresAt: ts + PENDING_TTL_SEC,
        seenAt: null,
        acceptedAt: null,
        invitedAt: null,
        sellerDoneAt: null,
        completedAt: null,
        closedAt: null
      };
      db.requests.push(row);
      return ok(
        {
          ok: true,
          request: serializeRequest(row, user.id),
          whisperText: `requests: ${summary}`,
          sellerCharacter: row.sellerCharacter,
          buyerCharacter: row.buyerCharacter
        },
        201
      );
    }
    match = /^\/listings\/([^/]+)$/.exec(path);
    if ((method === 'PATCH' || method === 'DELETE') && match) {
      const row = listingById(match[1]);
      if (!row) return fail(404, 'not_found', 'Listing not found.');
      if (row.userId !== user.id) return fail(403, 'forbidden', 'Not your listing.');
      if (method === 'DELETE') {
        row.status = 'removed';
        row.removedAt = ts;
        row.updatedAt = ts;
        db.partyMembers = db.partyMembers.filter((entry) => entry.listingId !== row.id);
        for (const entry of db.requests) {
          if (entry.listingId === row.id && ['pending', 'seen', 'accepted', 'invited'].includes(effectiveStatus(entry))) {
            entry.status = 'cancelled';
            entry.closedAt = ts;
            entry.expiresAt = ts;
          }
        }
        return ok({ ok: true, deleted: true });
      }
      if (row.status === 'removed') return fail(409, 'listing_removed', 'This listing was removed.');
      for (const key of ['game', 'league', 'category', 'subtype', 'title', 'description', 'priceAmount', 'priceCurrency', 'region']) {
        if (key in body) row[key] = body[key];
      }
      if (body.details && typeof body.details === 'object') row.details = clone(body.details);
      if (row.category === 'carries') {
        if (body.details && body.details.spots !== undefined) {
          row.baseSpots = Math.max(0, Math.min(5, Math.trunc(Number(body.details.spots) || 0)));
        }
        if (row.baseSpots != null) recalcCarrySpots(row, ts);
      }
      row.updatedAt = ts;
      return ok({ ok: true, listing: serializeListing(row, ts) });
    }

    if (method === 'GET' && path === '/requests/mine') {
      const role = url.searchParams.get('role');
      const list = db.requests
        .filter((entry) => {
          if (role === 'buyer') return entry.buyerUserId === user.id;
          if (role === 'seller') return entry.sellerUserId === user.id;
          return entry.buyerUserId === user.id || entry.sellerUserId === user.id;
        })
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((entry) => serializeRequest(entry, user.id));
      return ok({ ok: true, requests: list });
    }

    if (method === 'GET' && path === '/requests/incoming') {
      const list = db.requests
        .filter((entry) => entry.sellerUserId === user.id && ['pending', 'seen', 'accepted', 'invited'].includes(effectiveStatus(entry)))
        .filter((entry) => Number(entry.expiresAt) > ts)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((entry) => serializeRequest(entry, user.id));
      return ok({ ok: true, requests: list });
    }

    match = /^\/requests\/code\/([^/]+)$/.exec(path);
    if (method === 'GET' && match) {
      const code = String(match[1] || '').trim().toUpperCase();
      const row = db.requests.find((entry) => entry.code === code);
      if (!row || (row.buyerUserId !== user.id && row.sellerUserId !== user.id)) {
        return fail(404, 'not_found', 'Request not found.');
      }
      if (row.sellerUserId === user.id && row.status === 'pending' && effectiveStatus(row) !== 'expired') {
        row.status = 'seen';
        row.seenAt = row.seenAt || ts;
      }
      return ok({ ok: true, request: serializeRequest(row, user.id) });
    }

    match = /^\/requests\/([^/]+)\/(seen|accept|decline|invite|done|complete|cancel|review)$/.exec(path);
    if (method === 'POST' && match) {
      return handleRequestAction(method, match[1], match[2], init, user);
    }

    match = /^\/requests\/([^/]+)$/.exec(path);
    if (method === 'GET' && match) {
      const row = requestById(match[1]);
      if (!row || (row.buyerUserId !== user.id && row.sellerUserId !== user.id)) {
        return fail(404, 'not_found', 'Request not found.');
      }
      return ok({ ok: true, request: serializeRequest(row, user.id) });
    }

    if (method === 'POST' && path === '/reports') {
      const targetType = String(body.targetType || '').trim();
      if (!['listing', 'user', 'review', 'request'].includes(targetType)) {
        return fail(400, 'invalid_request', 'targetType is invalid', 'targetType');
      }
      const targetId = String(body.targetId || '').trim();
      const exists =
        (targetType === 'listing' && listingById(targetId)) ||
        (targetType === 'user' && userById(targetId)) ||
        (targetType === 'review' && db.reviews.some((entry) => entry.id === targetId)) ||
        (targetType === 'request' && requestById(targetId));
      if (!exists) return fail(404, 'not_found', 'Report target not found.');
      const reason = String(body.reason || '').trim();
      if (!REPORT_REASONS.includes(reason)) return fail(400, 'invalid_request', 'reason is invalid', 'reason');
      const id = nextId('rpt', 'report');
      db.reports.push({
        id,
        targetType,
        targetId,
        reporterUserId: user.id,
        reason,
        note: String(body.note || '').trim().slice(0, 300) || null,
        createdAt: ts
      });
      return ok({ ok: true, id }, 201);
    }

    return fail(404, 'not_found', 'Not found.');
  }

  async function fetchImpl(input, init = {}) {
    const url = new URL(String(input));
    if (transportState.offline) {
      // Shaped like a real DNS/connection failure so the bridge and renderer
      // exercise the offline path exactly as with a dead network.
      const error = new TypeError('fetch failed');
      error.cause = { code: 'ECONNREFUSED' };
      throw error;
    }
    try {
      return await route(url, init);
    } catch (error) {
      return fail(500, 'internal_error', `Smoke transport error: ${error && error.message ? error.message : 'unknown'}`);
    }
  }

  function requestFor(id) {
    return requestById(id || SMOKE_IDS.incomingRequest) || null;
  }

  function requestIncomingWhisper(requestId = SMOKE_IDS.incomingRequest) {
    const row = requestFor(requestId);
    if (!row) return null;
    return {
      type: 'whisper',
      from: row.buyerCharacter,
      message: `requests: ${row.summary}`,
      outgoing: false,
      at: now()
    };
  }

  function requestReplyWhisper(requestId = SMOKE_IDS.outgoingRequest) {
    const row = requestFor(requestId);
    if (!row) return null;
    return {
      type: 'whisper',
      from: row.sellerCharacter,
      message: `Nyxih #${row.code} accepted — invite coming`,
      outgoing: false,
      at: now()
    };
  }

  function areaEvent(action = 'join', requestId = SMOKE_IDS.incomingRequest, player) {
    const row = requestFor(requestId);
    const name = player || (row ? row.buyerCharacter : 'Astra');
    return { type: 'area', action, player: name, at: now() };
  }

  function partyEvent(action = 'join', requestId = SMOKE_IDS.incomingRequest, player) {
    const row = requestFor(requestId);
    const name = player || (row ? row.buyerCharacter : 'Astra');
    return { type: 'party', action, player: name, at: now() };
  }

  function addWarning(userId, message, reportId = null) {
    const id = `wrn_smoke_${db.warnings.length + 1}`;
    db.warnings.push({
      id,
      userId,
      reportId,
      moderatorId: 'mod_smoke',
      message: String(message || 'Smoke moderation warning.'),
      createdAt: nowSec(),
      acknowledgedAt: null
    });
    return id;
  }

  transport = {
    token: SMOKE_TOKEN,
    tokens: SEED_TOKENS,
    profile: SMOKE_PROFILE,
    ids: SMOKE_IDS,
    incomingSummary: SMOKE_INCOMING_SUMMARY,
    outgoingSummary: SMOKE_OUTGOING_SUMMARY,
    state: transportState,
    get offline() {
      return transportState.offline;
    },
    /** Fault injection for the offline/retry smoke check; reset() clears it. */
    setOffline(value) {
      transportState.offline = Boolean(value);
      return transportState.offline;
    },
    isOffline() {
      return transportState.offline;
    },
    fetchImpl,
    reset,
    snapshot,
    clearPoeAccountForTest,
    requestFor,
    requestIncomingWhisper,
    requestReplyWhisper,
    areaEvent,
    partyEvent,
    addWarning
  };
  return transport;
}

module.exports = {
  SMOKE_TOKEN,
  SMOKE_PROFILE,
  SMOKE_IDS,
  SMOKE_INCOMING_SUMMARY,
  SMOKE_OUTGOING_SUMMARY,
  createSmokeTransport,
  createSmokeGameAdapter
};
